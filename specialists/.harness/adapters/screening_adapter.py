#!/usr/bin/env python3
"""Checkpointed V1 screening & 20% ALL-V1 crosscheck adapter (fixes ISS-02 & ISS-04).

Enforces:
- Atomic lockfile (`.run.lock`), SQLite batch checkpoints, and idempotent resume.
- Hard guard: blank abstract => `UNSURE` (`MISSING_ABSTRACT`), NEVER `EXCLUDE`.
- 2-stream schema (`domain` IC-P museum QA vs `method` IC-I general RAG sufficiency/citation/conflict/abstention)
  with verbatim quote substring verification (`INVALID` after <=3 bad attempts, never fabricated).
- Strict column separation: AI writes ONLY `ai_recommendation`; human owns `human_decision` & `final_adjudicated_decision`.
- Seeded 20% stratified crosscheck across BOTH `INCLUDE/UNSURE` and `EXCLUDE` (fixing ISS-02).
"""
from __future__ import annotations

import argparse
from collections import Counter
import csv
import io
import json
import math
from pathlib import Path
import random
import re
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _common import (  # noqa: E402
    DEFAULT_AUDIT_LOG,
    DEFAULT_DB_PATH,
    RBL1_13_COLS,
    append_audit,
    atomic_write_json,
    atomic_write_text,
    connect_ledger,
    file_lock,
    sha256_bytes,
    sha256_file,
    utc_now,
)

VALID_DECISIONS = {"INCLUDE", "EXCLUDE", "UNSURE"}
VALID_CODES = {"IC-P", "IC-I", "IC-L", "IC-T", "IC-Y", "IC-E", "EC-D", "EC-O", "EC-S", "EC-N", "MISSING_ABSTRACT"}
EXCL_CODES = {"EC-D", "EC-O", "EC-S", "EC-N", "IC-L", "IC-T", "IC-Y"}

TWO_STREAM_PROMPT_SPEC = (
    "Evaluate each record under the 2-stream Museum Paper 1 eligibility framework:\n"
    "1) Stream 'domain' (IC-P): QA, retrieval, chatbots, or knowledge grounding for museums / cultural heritage.\n"
    "2) Stream 'method' (IC-I): Evidence-grounded RAG methodology (context sufficiency, citation verification/ALCE, "
    "conflict detection, abstention/unanswerable QA) even when evaluated outside museum datasets.\n"
    "Hard rules: Missing abstract => UNSURE (MISSING_ABSTRACT). Never exclude at V1 for missing metrics in abstract. "
    "Every non-missing recommendation must include an exact verbatim quote from title or abstract."
)


def _norm_decision(val: str) -> str:
    u = (val or "").strip().upper()
    if u not in VALID_DECISIONS:
        raise ValueError(f"Invalid decision '{val}' (expected INCLUDE, EXCLUDE, or UNSURE)")
    return u


def _validate_reason(decision: str, reason: str, has_abstract: bool) -> str:
    if not has_abstract:
        if decision == "EXCLUDE":
            raise ValueError("Missing abstract CANNOT be coded EXCLUDE; must be UNSURE or INCLUDE")
        return reason.strip() or "MISSING_ABSTRACT"
    tokens = [t for t in re.split(r"[,/\s;]+", (reason or "").strip()) if t]
    if not tokens or not set(tokens) <= VALID_CODES:
        raise ValueError(f"Invalid criterion code(s): '{reason}'")
    if decision == "INCLUDE" and any(t.startswith("EC-") for t in tokens):
        raise ValueError(f"INCLUDE incompatible with exclusion code '{reason}'")
    if decision == "EXCLUDE" and not (set(tokens) & EXCL_CODES):
        raise ValueError(f"EXCLUDE requires an EC-* or IC-L/IC-T/IC-Y code, got '{reason}'")
    return ",".join(tokens)


def cmd_stage_ai(args: argparse.Namespace) -> int:
    lock = args.db.parent / f".screen_{args.run_tag}.run.lock"
    proto_sha = sha256_file(args.protocol) if args.protocol else sha256_bytes(TWO_STREAM_PROMPT_SPEC.encode("utf-8"))
    proposals: dict[str, list[dict]] = {}
    if args.proposals_jsonl and args.proposals_jsonl.exists():
        for line in args.proposals_jsonl.read_text(encoding="utf-8").splitlines():
            if line.strip():
                obj = json.loads(line)
                proposals.setdefault(obj["record_id"], []).append(obj)

    with file_lock(lock), connect_ledger(args.db) as conn:
        done_ids = {
            r["record_id"]
            for r in conn.execute("SELECT record_id FROM screening_v1 WHERE run_tag = ? AND ai_recommendation IS NOT NULL", (args.run_tag,))
        }
        todo = conn.execute(
            """SELECT record_id, title, abstract FROM records
               WHERE dedup_status IN ('UNIQUE', 'CONFLICTING_DOI') AND source = 'main'
               ORDER BY record_id"""
        ).fetchall()
        pending = [r for r in todo if r["record_id"] not in done_ids]
        if args.max_records:
            pending = pending[: args.max_records]

        staged_counts: Counter[str] = Counter()
        batch_size = max(1, args.batch_size)
        for b_idx in range(0, len(pending), batch_size):
            batch = pending[b_idx : b_idx + batch_size]
            for r in batch:
                rid, title, abstract = r["record_id"], r["title"], r["abstract"] or ""
                has_abs = int(bool(abstract.strip()))
                if not has_abs:
                    rec_dec, rec_code, stream, quote = "UNSURE", "MISSING_ABSTRACT", "none", title
                else:
                    cand_list = proposals.get(rid, [])[:3]
                    rec_dec, rec_code, stream, quote = "INVALID", "SCHEMA_OR_QUOTE_INVALID", "none", ""
                    for cand in cand_list:
                        try:
                            d = _norm_decision(cand.get("ai_recommendation", ""))
                            c = _validate_reason(d, cand.get("ai_reason_code", ""), True)
                            st = (cand.get("ai_stream") or "none").strip().lower()
                            q = (cand.get("ai_quote_verbatim") or "").strip()
                            if st not in ("domain", "method", "none"):
                                raise ValueError("Invalid ai_stream")
                            if not q or (q not in title and q not in abstract):
                                raise ValueError("Non-verbatim quote")
                            rec_dec, rec_code, stream, quote = d, c, st, q
                            break
                        except ValueError:
                            continue
                conn.execute(
                    """INSERT INTO screening_v1
                       (record_id, run_tag, abstract_present, ai_recommendation, ai_reason_code,
                        ai_stream, ai_quote_verbatim, ai_model, prompt_sha256)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                       ON CONFLICT(record_id, run_tag) DO UPDATE SET
                         ai_recommendation=excluded.ai_recommendation,
                         ai_reason_code=excluded.ai_reason_code,
                         ai_stream=excluded.ai_stream,
                         ai_quote_verbatim=excluded.ai_quote_verbatim,
                         ai_model=excluded.ai_model,
                         prompt_sha256=excluded.prompt_sha256""",
                    (rid, args.run_tag, has_abs, rec_dec, rec_code, stream, quote, args.model_tag, proto_sha),
                )
                staged_counts[rec_dec] += 1
            ckpt_id = f"screen_ai:{args.run_tag}"
            conn.execute(
                """INSERT INTO checkpoints
                   (checkpoint_id, pipeline_name, batch_index, last_record_id, input_sha256, protocol_sha256, status, retry_count, updated_at)
                   VALUES (?, 'screening_v1_ai', ?, ?, ?, ?, 'in_progress', 0, ?)
                   ON CONFLICT(checkpoint_id) DO UPDATE SET
                     batch_index=excluded.batch_index, last_record_id=excluded.last_record_id, status='in_progress', updated_at=excluded.updated_at""",
                (ckpt_id, b_idx // batch_size, batch[-1]["record_id"], proto_sha, proto_sha, utc_now()),
            )
            conn.commit()
        if pending:
            conn.execute("UPDATE checkpoints SET status = 'completed', updated_at = ? WHERE checkpoint_id = ?",
                         (utc_now(), f"screen_ai:{args.run_tag}"))
            conn.commit()

    out = {"run_tag": args.run_tag, "skipped_already_staged": len(done_ids), "newly_staged": dict(staged_counts)}
    append_audit("v1_ai_staged", "stage_04_screening_pilot", "PASS", json.dumps(out), gate_id="QG-04", log_path=args.audit_log)
    print(json.dumps(out, indent=2))
    return 0


def cmd_record_human(args: argparse.Namespace) -> int:
    with args.human_csv.open(encoding="utf-8-sig", newline="") as fh:
        in_rows = list(csv.DictReader(fh))
    now = utc_now()
    with connect_ledger(args.db) as conn:
        rec_map = {
            r["record_id"]: r
            for r in conn.execute("SELECT * FROM records WHERE dedup_status IN ('UNIQUE', 'CONFLICTING_DOI') AND source = 'main'")
        }
        updated = 0
        for r in in_rows:
            rid = (r.get("record_id") or "").strip()
            raw_dec = (r.get("human_decision") or "").strip()
            if not raw_dec:
                continue  # Unread records stay NULL, NEVER defaulted to EXCLUDE!
            if rid not in rec_map:
                raise ValueError(f"Unknown record_id in human CSV: {rid}")
            has_abs = bool((rec_map[rid]["abstract"] or "").strip())
            dec = _norm_decision(raw_dec)
            code = _validate_reason(dec, r.get("human_reason_code") or "", has_abs)
            conn.execute(
                """INSERT INTO screening_v1
                   (record_id, run_tag, abstract_present, human_decision, human_reason_code, human_reviewed_at,
                    final_adjudicated_decision, final_reason_code)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                   ON CONFLICT(record_id, run_tag) DO UPDATE SET
                     human_decision=excluded.human_decision,
                     human_reason_code=excluded.human_reason_code,
                     human_reviewed_at=excluded.human_reviewed_at,
                     final_adjudicated_decision=excluded.final_adjudicated_decision,
                     final_reason_code=excluded.final_reason_code""",
                (rid, args.run_tag, int(has_abs), dec, code, now, dec, code),
            )
            updated += 1
        conn.commit()

        if args.export_v1:
            joined = conn.execute(
                """SELECT r.*, s.ai_recommendation, s.human_decision, s.final_adjudicated_decision, s.final_reason_code
                   FROM records r
                   LEFT JOIN screening_v1 s ON r.record_id = s.record_id AND s.run_tag = ?
                   WHERE r.dedup_status IN ('UNIQUE', 'CONFLICTING_DOI') AND r.source = 'main'
                   ORDER BY r.record_id""",
                (args.run_tag,),
            ).fetchall()
            unscreened = [j["record_id"] for j in joined if not j["final_adjudicated_decision"]]
            if unscreened:
                print(json.dumps({"verdict": "FAIL_UNSCREENED_RECORDS", "unscreened_count": len(unscreened), "sample": unscreened[:10]}), file=sys.stderr)
                return 1
            cols = RBL1_13_COLS + ["ai_recommendation", "human_decision", "final_adjudicated_decision", "final_reason_code"]
            buf = io.StringIO()
            w = csv.DictWriter(buf, fieldnames=cols, extrasaction="ignore", lineterminator="\n")
            w.writeheader()
            w.writerows([{**dict(j), "source": "search" if j["source"] == "main" else j["source"]} for j in joined])
            atomic_write_text(args.export_v1, buf.getvalue())

    print(json.dumps({"run_tag": args.run_tag, "human_decisions_recorded": updated, "exported_v1": str(args.export_v1 or "")}, indent=2))
    return 0


def cmd_sample_crosscheck(args: argparse.Namespace) -> int:
    with connect_ledger(args.db) as conn:
        rows = conn.execute(
            """SELECT r.record_id, r.title, r.authors, r.year, r.venue, r.doi, r.abstract, s.final_adjudicated_decision
               FROM records r
               JOIN screening_v1 s ON r.record_id = s.record_id AND s.run_tag = ?
               WHERE r.dedup_status IN ('UNIQUE', 'CONFLICTING_DOI') AND r.source = 'main'
                 AND s.final_adjudicated_decision IS NOT NULL
               ORDER BY r.record_id""",
            (args.run_tag,),
        ).fetchall()
    if not rows:
        raise ValueError("No adjudicated V1 records found to sample.")
    pos = [dict(r) for r in rows if r["final_adjudicated_decision"] in ("INCLUDE", "UNSURE")]
    neg = [dict(r) for r in rows if r["final_adjudicated_decision"] == "EXCLUDE"]
    rng = random.Random(args.seed)
    rng.shuffle(pos)
    rng.shuffle(neg)
    total = len(rows)
    target = max(1, math.ceil(0.20 * total))
    if pos and neg and total >= 2:
        target = max(2, target)
        n_pos = min(len(pos), max(1, round(target * len(pos) / total)))
        n_neg = min(len(neg), max(1, target - n_pos))
        while n_pos + n_neg < target:
            if n_pos < len(pos):
                n_pos += 1
            elif n_neg < len(neg):
                n_neg += 1
            else:
                break
        picked = pos[:n_pos] + neg[:n_neg]
    else:
        picked = (pos + neg)[:target]
    picked.sort(key=lambda r: r["record_id"])

    cols = ["record_id", "title", "authors", "year", "venue", "doi", "abstract", "crosscheck_decision", "crosscheck_reason_code"]
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=cols, lineterminator="\n")
    w.writeheader()
    for p in picked:
        w.writerow({k: p.get(k, "") for k in cols})
    atomic_write_text(args.output, buf.getvalue())
    meta = {
        "run_tag": args.run_tag,
        "seed": args.seed,
        "total_v1_records": total,
        "sampled_count": len(picked),
        "sampled_fraction": round(len(picked) / total, 4),
        "sampled_include_or_unsure": sum(1 for p in picked if p["final_adjudicated_decision"] in ("INCLUDE", "UNSURE")),
        "sampled_exclude": sum(1 for p in picked if p["final_adjudicated_decision"] == "EXCLUDE"),
    }
    print(json.dumps(meta, indent=2))
    return 0


def _cohens_kappa(pairs: list[tuple[str, str]], labels: tuple[str, ...]) -> float:
    n = len(pairs)
    if n == 0:
        return 0.0
    po = sum(1 for a, b in pairs if a == b) / n
    ca = Counter(a for a, _ in pairs)
    cb = Counter(b for _, b in pairs)
    pe = sum((ca[lbl] / n) * (cb[lbl] / n) for lbl in labels)
    if abs(1.0 - pe) < 1e-12:
        return 1.0 if abs(1.0 - po) < 1e-12 else 0.0
    return round((po - pe) / (1.0 - pe), 4)


def cmd_eval_crosscheck(args: argparse.Namespace) -> int:
    with args.crosscheck_csv.open(encoding="utf-8-sig", newline="") as fh:
        cc_rows = list(csv.DictReader(fh))
    with connect_ledger(args.db) as conn:
        v1_all = {
            r["record_id"]: (r["final_adjudicated_decision"], r["abstract_present"])
            for r in conn.execute(
                "SELECT record_id, final_adjudicated_decision, abstract_present FROM screening_v1 WHERE run_tag = ? AND final_adjudicated_decision IS NOT NULL",
                (args.run_tag,),
            )
        }
        total = len(v1_all)
        min_req = math.ceil(0.20 * total)
        if len(cc_rows) < min_req:
            print(json.dumps({"verdict": "FAIL_SAMPLE_TOO_SMALL", "sampled": len(cc_rows), "required": min_req}), file=sys.stderr)
            return 1

        has_pos_pop = any(d in ("INCLUDE", "UNSURE") for d, _ in v1_all.values())
        has_neg_pop = any(d == "EXCLUDE" for d, _ in v1_all.values())
        sampled_v1_decs = {v1_all[r["record_id"]][0] for r in cc_rows if r["record_id"] in v1_all}
        if has_pos_pop and has_neg_pop:
            if not (sampled_v1_decs & {"INCLUDE", "UNSURE"}) or "EXCLUDE" not in sampled_v1_decs:
                print(json.dumps({"verdict": "FAIL_ISS02_EXCLUDE_ONLY_SAMPLE", "sampled_strata": sorted(sampled_v1_decs)}), file=sys.stderr)
                return 1

        pairs_bin: list[tuple[str, str]] = []
        pairs_3: list[tuple[str, str]] = []
        disagreements: list[str] = []
        for r in cc_rows:
            rid = r["record_id"].strip()
            v1_dec, abs_pres = v1_all[rid]
            cc_dec = _norm_decision(r["crosscheck_decision"])
            _validate_reason(cc_dec, r.get("crosscheck_reason_code") or "", bool(abs_pres))
            conn.execute(
                "UPDATE screening_v1 SET crosscheck_decision = ?, crosscheck_reviewer_type = ? WHERE record_id = ? AND run_tag = ?",
                (cc_dec, args.reviewer_type, rid, args.run_tag),
            )
            b1 = "PASS_V1" if v1_dec in ("INCLUDE", "UNSURE") else "EXCLUDE"
            b2 = "PASS_V1" if cc_dec in ("INCLUDE", "UNSURE") else "EXCLUDE"
            pairs_bin.append((b1, b2))
            pairs_3.append((v1_dec, cc_dec))
            if b1 != b2 and not (r.get("adjudicated_decision") or "").strip():
                disagreements.append(rid)
        conn.commit()

    kappa_bin = _cohens_kappa(pairs_bin, ("PASS_V1", "EXCLUDE"))
    kappa_3 = _cohens_kappa(pairs_3, ("INCLUDE", "UNSURE", "EXCLUDE"))
    passed = (kappa_bin >= 0.70) and (len(disagreements) == 0)
    report = {
        "run_tag": args.run_tag,
        "sampled_count": len(cc_rows),
        "total_v1_count": total,
        "reviewer_type": args.reviewer_type,
        "independent_human_review": "NOT_MET (solo researcher)" if args.reviewer_type == "solo_blinded_self" else "MET",
        "exact_agreement_3class": round(sum(1 for a, b in pairs_3 if a == b) / len(pairs_3), 4),
        "cohens_kappa_binary_pass_vs_exclude": kappa_bin,
        "cohens_kappa_3class": kappa_3,
        "unresolved_disagreements": disagreements,
        "verdict": "PASS" if passed else "FAIL",
    }
    atomic_write_json(args.metrics_out, report)
    append_audit("v1_crosscheck_evaluated", "stage_06_crosschecking", report["verdict"], json.dumps(report), gate_id="QG-06", evidence_path=str(args.metrics_out), log_path=args.audit_log)
    print(json.dumps(report, indent=2))
    return 0 if passed else 1


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    sub = ap.add_subparsers(dest="cmd", required=True)

    p_ai = sub.add_parser("stage-ai", help="Stage AI screening recommendations into screening_v1 (never writes human_decision)")
    p_ai.add_argument("--run-tag", default="v1")
    p_ai.add_argument("--proposals-jsonl", type=Path)
    p_ai.add_argument("--protocol", type=Path)
    p_ai.add_argument("--model-tag", default="rule_or_bounded_llm")
    p_ai.add_argument("--batch-size", type=int, default=25)
    p_ai.add_argument("--max-records", type=int, default=0)
    p_ai.add_argument("--db", type=Path, default=DEFAULT_DB_PATH)
    p_ai.add_argument("--audit-log", type=Path, default=DEFAULT_AUDIT_LOG)

    p_hu = sub.add_parser("record-human", help="Record verified human decisions and optionally export 02_after_screening_v1.csv")
    p_hu.add_argument("--run-tag", default="v1")
    p_hu.add_argument("--human-csv", type=Path, required=True)
    p_hu.add_argument("--export-v1", type=Path)
    p_hu.add_argument("--db", type=Path, default=DEFAULT_DB_PATH)
    p_hu.add_argument("--audit-log", type=Path, default=DEFAULT_AUDIT_LOG)

    p_sc = sub.add_parser("sample-crosscheck", help="Draw seeded 20%% ALL-V1 (INCLUDE+UNSURE & EXCLUDE) blinded sample")
    p_sc.add_argument("--run-tag", default="v1")
    p_sc.add_argument("--seed", type=int, default=20261206)
    p_sc.add_argument("-o", "--output", type=Path, required=True)
    p_sc.add_argument("--db", type=Path, default=DEFAULT_DB_PATH)

    p_ec = sub.add_parser("eval-crosscheck", help="Evaluate 20%% crosscheck agreement & Cohen's kappa with solo-mode disclosure")
    p_ec.add_argument("--run-tag", default="v1")
    p_ec.add_argument("--crosscheck-csv", type=Path, required=True)
    p_ec.add_argument("--metrics-out", type=Path, required=True)
    p_ec.add_argument("--reviewer-type", choices=["solo_blinded_self", "independent_human"], default="solo_blinded_self")
    p_ec.add_argument("--db", type=Path, default=DEFAULT_DB_PATH)
    p_ec.add_argument("--audit-log", type=Path, default=DEFAULT_AUDIT_LOG)

    args = ap.parse_args()
    dispatch = {
        "stage-ai": cmd_stage_ai,
        "record-human": cmd_record_human,
        "sample-crosscheck": cmd_sample_crosscheck,
        "eval-crosscheck": cmd_eval_crosscheck,
    }
    return dispatch[args.cmd](args)


if __name__ == "__main__":
    sys.exit(main())
