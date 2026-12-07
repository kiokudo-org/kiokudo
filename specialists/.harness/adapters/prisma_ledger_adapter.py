#!/usr/bin/env python3
"""Deterministic SQLite-to-PRISMA 2020 adapter invoking EXT-01 `prisma_flow.py` without `--allow-unlogged`."""
from __future__ import annotations

import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
import subprocess
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _common import (  # noqa: E402
    DEFAULT_AUDIT_LOG,
    DEFAULT_DB_PATH,
    SPECIALISTS_DIR,
    append_audit,
    atomic_write_json,
    connect_ledger,
)

PRISMA_FLOW_SCRIPT = SPECIALISTS_DIR / "research-agent-skills" / "skills" / "systematic-review-prisma" / "scripts" / "prisma_flow.py"


def build_prisma_counts(db_path: Path, run_tag: str) -> tuple[dict, list[str]]:
    problems: list[str] = []
    with connect_ledger(db_path) as conn:
        runs = conn.execute("SELECT * FROM search_runs WHERE status = 'completed' ORDER BY run_id").fetchall()
        if not runs:
            problems.append("Zero completed search_runs in slr_ledger.sqlite")

        db_counts: dict[str, int] = defaultdict(int)
        search_log: list[dict] = []
        for r in runs:
            if r["field_scope"] == "citation_snowball":
                continue
            db_counts[r["database"]] += int(r["exported_hits"])
            search_log.append({
                "source": r["database"],
                "platform": r["field_scope"],
                "query": r["query_verbatim"],
                "date_run": r["retrieved_date"],
                "hits": int(r["exported_hits"]),
                "limits": r["date_filter"],
            })

        main_recs = conn.execute("SELECT * FROM records WHERE source = 'main'").fetchall()
        if len(main_recs) != sum(db_counts.values()):
            problems.append(f"main records ({len(main_recs)}) != sum of search_runs exported_hits ({sum(db_counts.values())})")

        dups_main = sum(1 for r in main_recs if r["dedup_status"] == "EC-D")
        uniq_main_ids = [r["record_id"] for r in main_recs if r["dedup_status"] in ("UNIQUE", "CONFLICTING_DOI")]

        v1_map = {
            r["record_id"]: r["final_adjudicated_decision"]
            for r in conn.execute("SELECT record_id, final_adjudicated_decision FROM screening_v1 WHERE run_tag = ?", (run_tag,))
        }
        v2_map = {
            r["record_id"]: r
            for r in conn.execute("SELECT * FROM fulltext_v2")
        }

        unscreened_v1 = [rid for rid in uniq_main_ids if not v1_map.get(rid)]
        if unscreened_v1:
            problems.append(f"{len(unscreened_v1)} unique main records lack final_adjudicated_decision")

        v1_excluded = sum(1 for rid in uniq_main_ids if v1_map.get(rid) == "EXCLUDE")
        sought_main = [rid for rid in uniq_main_ids if v1_map.get(rid) in ("INCLUDE", "UNSURE")]

        not_retrieved_main = 0
        v2_excl_reasons: Counter[str] = Counter()
        v2_included_main = 0
        for rid in sought_main:
            v2 = v2_map.get(rid)
            if not v2:
                problems.append(f"Record {rid} passed V1 but has no fulltext_v2 row")
                continue
            if v2["oa_status"] == "EC-A":
                not_retrieved_main += 1
            elif v2["v2_human_decision"] == "EXCLUDE":
                v2_excl_reasons[v2["v2_reason_code"] or "EC-O"] += 1
            elif v2["v2_human_decision"] == "INCLUDE":
                v2_included_main += 1
            else:
                problems.append(f"Record {rid} retrieved at V2 but lacks v2_human_decision")

        # Snowball / other_sources branch
        other_recs = conn.execute(
            "SELECT * FROM records WHERE source IN ('snowball-back', 'snowball-fwd') AND dedup_status IN ('UNIQUE', 'CONFLICTING_DOI')"
        ).fetchall()
        other_not_ret = 0
        other_excl: Counter[str] = Counter()
        other_incl = 0
        for r in other_recs:
            rid = r["record_id"]
            v2 = v2_map.get(rid)
            if v1_map.get(rid) == "EXCLUDE":
                other_excl["V1_EXCLUDE"] += 1
            elif not v2:
                problems.append(f"Snowball record {rid} missing fulltext_v2 outcome")
            elif v2["oa_status"] == "EC-A":
                other_not_ret += 1
            elif v2["v2_human_decision"] == "EXCLUDE":
                other_excl[v2["v2_reason_code"] or "EC-O"] += 1
            elif v2["v2_human_decision"] == "INCLUDE":
                other_incl += 1
            else:
                problems.append(f"Snowball record {rid} unresolved at V2")

        total_included = v2_included_main + other_incl
        counts = {
            "identification": {
                "databases": dict(db_counts),
                "registers": {},
                "other_sources": {"citation searching": len(other_recs)} if other_recs else {},
            },
            "removed_before_screening": {"duplicates": dups_main, "automation_ineligible": 0, "other": 0},
            "records_excluded_screening": v1_excluded,
            "reports_not_retrieved": not_retrieved_main,
            "reports_excluded": dict(v2_excl_reasons),
            "other_sources_not_retrieved": other_not_ret,
            "other_sources_excluded": dict(other_excl),
            "studies_included": total_included,
            "reports_included": total_included,
            "search_log": search_log,
        }
        return counts, problems


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--db", type=Path, default=DEFAULT_DB_PATH)
    ap.add_argument("--run-tag", default="v1")
    ap.add_argument("--counts-out", type=Path, required=True, help="Output prisma_counts.json")
    ap.add_argument("--diagram-out", type=Path, required=True, help="Output Mermaid diagram file")
    ap.add_argument("--search-table-out", type=Path, required=True, help="Output search-strategy.md table")
    ap.add_argument("--audit-log", type=Path, default=DEFAULT_AUDIT_LOG)
    args = ap.parse_args()

    counts, problems = build_prisma_counts(args.db, args.run_tag)
    atomic_write_json(args.counts_out, counts)
    if problems:
        for p in problems:
            print(f"PRISMA_LEDGER_ERROR: {p}", file=sys.stderr)
        append_audit("prisma_reconcile", "stage_10_prisma", "FAIL", "; ".join(problems), gate_id="QG-10", log_path=args.audit_log)
        return 1

    args.diagram_out.parent.mkdir(parents=True, exist_ok=True)
    args.search_table_out.parent.mkdir(parents=True, exist_ok=True)
    # NEVER pass --allow-unlogged!
    proc = subprocess.run(
        [sys.executable, "-B", "-X", "utf8", str(PRISMA_FLOW_SCRIPT), str(args.counts_out),
         "-o", str(args.diagram_out), "--search-table", str(args.search_table_out)],
        capture_output=True,
        text=True,
        encoding="utf-8",
    )
    if proc.returncode != 0:
        sys.stderr.write(proc.stderr)
        append_audit("prisma_reconcile", "stage_10_prisma", "FAIL", proc.stderr.strip(), gate_id="QG-10", log_path=args.audit_log)
        return proc.returncode

    append_audit("prisma_reconcile", "stage_10_prisma", "PASS", f"studies_included={counts['studies_included']}", gate_id="QG-10", evidence_path=str(args.diagram_out), log_path=args.audit_log)
    print(json.dumps({"verdict": "PASS", "studies_included": counts["studies_included"], "diagram": str(args.diagram_out)}, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
