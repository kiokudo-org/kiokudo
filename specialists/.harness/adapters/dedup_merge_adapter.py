#!/usr/bin/env python3
"""13-column RBL-1 deduplication, DOI-conflict guard, and SQLite ingestion adapter (fixes ISS-03).

Wraps EXT-01 `dedupe_records.py` readers/normalizers and local union-find `CONFLICTING_DOI` detection
to emit exact 13-column `01_all_records.csv`, `dedup_summary.json`, `conflict_report.csv`, and `records` rows.
"""
from __future__ import annotations

import argparse
from collections import defaultdict
import csv
import importlib.util
import io
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _common import (  # noqa: E402
    DEFAULT_AUDIT_LOG,
    DEFAULT_DB_PATH,
    RBL1_13_COLS,
    SPECIALISTS_DIR,
    append_audit,
    atomic_write_json,
    atomic_write_text,
    connect_ledger,
)


def _load_ext01_dedupe():
    script = SPECIALISTS_DIR / "research-agent-skills" / "skills" / "systematic-review-prisma" / "scripts" / "dedupe_records.py"
    spec = importlib.util.spec_from_file_location("ext01_dedupe", script)
    mod = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    spec.loader.exec_module(mod)
    return mod


def _read_raw_input(path: Path, ext01, defaults: dict[str, str]) -> list[dict[str, str]]:
    suf = path.suffix.lower()
    out: list[dict[str, str]] = []
    if suf == ".json":
        payload = json.loads(path.read_text(encoding="utf-8"))
        run_id = payload.get("run_id") or defaults["run_id"]
        query = payload.get("query_verbatim") or defaults["query"]
        rdate = payload.get("retrieved_date") or defaults["retrieved_date"]
        src_branch = payload.get("source_branch") or defaults["source"]
        seed = payload.get("seed") or defaults["seed"]
        for r in payload.get("records", []):
            out.append({
                "run_id": run_id,
                "database": (r.get("database") or payload.get("source") or defaults["database"]).strip(),
                "source": (r.get("source") or src_branch).strip(),
                "title": (r.get("title") or "").strip(),
                "authors": (r.get("authors") or "").strip(),
                "year": str(r.get("year") or "").strip()[:4],
                "venue": (r.get("venue") or "").strip(),
                "doi": (r.get("doi") or "").strip(),
                "abstract": (r.get("abstract") or "").strip(),
                "url": (r.get("url") or "").strip(),
                "query": (r.get("query") or query).strip(),
                "retrieved_date": (r.get("retrieved_date") or rdate).strip(),
                "seed": (r.get("seed") or seed).strip(),
            })
        return out
    if suf in (".ris", ".txt", ".bib"):
        raw_rows = ext01.read_ris(path) if suf in (".ris", ".txt") else ext01.read_bib(path)
        for r in raw_rows:
            out.append({
                "run_id": defaults["run_id"],
                "database": defaults["database"],
                "source": defaults["source"],
                "title": (r.get("title") or "").strip(),
                "authors": (r.get("authors") or "").strip(),
                "year": str(r.get("year") or "").strip()[:4],
                "venue": (r.get("journal") or "").strip(),
                "doi": (r.get("doi") or "").strip(),
                "abstract": (r.get("abstract") or "").strip(),
                "url": (r.get("url") or (f"https://doi.org/{r['doi']}" if r.get("doi") else "")).strip(),
                "query": defaults["query"],
                "retrieved_date": defaults["retrieved_date"],
                "seed": defaults["seed"],
            })
        return out
    if suf == ".csv":
        with path.open(encoding="utf-8-sig", errors="replace", newline="") as fh:
            for r in csv.DictReader(fh):
                low = {k.strip().lower(): (v or "").strip() for k, v in r.items() if k}
                pick = lambda *ks: next((low[k] for k in ks if low.get(k)), "")  # noqa: E731
                out.append({
                    "run_id": pick("run_id") or defaults["run_id"],
                    "database": pick("database", "db") or defaults["database"],
                    "source": pick("source") or defaults["source"],
                    "title": pick("title", "article title", "document title"),
                    "authors": pick("authors", "author"),
                    "year": pick("year", "publication_year", "py")[:4],
                    "venue": pick("venue", "journal", "source title"),
                    "doi": pick("doi"),
                    "abstract": pick("abstract"),
                    "url": pick("url"),
                    "query": pick("query", "query_id") or defaults["query"],
                    "retrieved_date": pick("retrieved_date") or defaults["retrieved_date"],
                    "seed": pick("seed") or defaults["seed"],
                })
        return out
    raise ValueError(f"Unsupported input format: {path}")


def deduplicate_and_merge(raw_rows: list[dict[str, str]], ext01) -> tuple[list[dict], list[dict], list[dict], dict]:
    rows = [r for r in raw_rows if r["title"].strip()]
    if not rows:
        raise ValueError("Zero valid records with non-empty title.")
    n = len(rows)
    parent = list(range(n))

    def find(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    doi_owner: dict[str, int] = {}
    bib_buckets: dict[tuple[str, str, str], list[int]] = defaultdict(list)
    norm_dois: list[str] = []
    norm_titles: list[str] = []

    for i, r in enumerate(rows):
        nd = ext01.norm_doi(r["doi"])
        nt = ext01.norm_title(r["title"])
        norm_dois.append(nd)
        norm_titles.append(nt)
        if nd:
            first = doi_owner.setdefault(nd, i)
            parent[find(i)] = find(first)
        if nt and r["year"]:
            bib_buckets[(nt, r["year"], ext01.surname(r["authors"]))].append(i)

    cluster_dois: dict[int, set[str]] = defaultdict(set)
    for i, nd in enumerate(norm_dois):
        if nd:
            cluster_dois[find(i)].add(nd)

    conflict_indices: set[int] = set()
    for _, bucket in bib_buckets.items():
        if len(bucket) < 2:
            continue
        groups = sorted({find(i) for i in bucket})
        distinct_dois = set().union(*(cluster_dois[g] for g in groups))
        if len(distinct_dois) > 1:
            conflict_indices.update(bucket)
        else:
            head = groups[0]
            for g in groups[1:]:
                parent[g] = head
            cluster_dois[head] = distinct_dois

    clusters: dict[int, list[int]] = defaultdict(list)
    for i in range(n):
        clusters[find(i)].append(i)

    ordered_clusters = sorted(
        clusters.values(),
        key=lambda idxs: (norm_dois[idxs[0]] or norm_titles[idxs[0]], rows[idxs[0]]["year"], rows[idxs[0]]["database"]),
    )

    unique_rows: list[dict] = []
    dup_rows_db: list[dict] = []
    conflict_rows: list[dict] = []
    dup_seq = 0

    for seq, idxs in enumerate(ordered_clusters, 1):
        rid = f"R{seq:04d}"
        ranked = sorted(idxs, key=lambda i: (-len(rows[i]["abstract"]), -bool(norm_dois[i]), -len(rows[i]["authors"]), i))
        best_i = ranked[0]
        merged = dict(rows[best_i])
        for i in ranked[1:]:
            for field in ("doi", "abstract", "venue", "authors", "url"):
                if not merged[field] and rows[i][field]:
                    merged[field] = rows[i][field]
        dbs = ";".join(sorted({rows[i]["database"] for i in idxs}))
        is_conflict = any(i in conflict_indices for i in idxs)
        status = "CONFLICTING_DOI" if is_conflict else "UNIQUE"
        csv_src = "search" if merged["source"] in ("main", "search", "") else merged["source"]
        rec_entry = {
            **merged,
            "record_id": rid,
            "database": dbs,
            "source": csv_src,
            "norm_doi": ext01.norm_doi(merged["doi"]),
            "norm_title": ext01.norm_title(merged["title"]),
            "dedup_status": status,
            "canonical_record_id": rid,
        }
        unique_rows.append(rec_entry)
        if is_conflict:
            conflict_rows.append(rec_entry)
        for dup_i in ranked[1:]:
            dup_seq += 1
            dup_rows_db.append({
                **rows[dup_i],
                "record_id": f"DUP{dup_seq:04d}",
                "norm_doi": norm_dois[dup_i],
                "norm_title": norm_titles[dup_i],
                "dedup_status": "EC-D",
                "canonical_record_id": rid,
            })

    per_db_totals: dict[str, int] = defaultdict(int)
    per_db_blank_abs: dict[str, int] = defaultdict(int)
    for r in rows:
        per_db_totals[r["database"]] += 1
        if not r["abstract"].strip():
            per_db_blank_abs[r["database"]] += 1

    blank_rates = {db: round(per_db_blank_abs[db] / cnt, 4) for db, cnt in per_db_totals.items()}
    summary = {
        "raw_records_total": len(rows),
        "ec_d_duplicates_removed": len(dup_rows_db),
        "unique_records_emitted": len(unique_rows),
        "arithmetic_conserved": (len(rows) - len(dup_rows_db)) == len(unique_rows),
        "conflicting_doi_count": len(conflict_rows),
        "per_database_raw_counts": dict(per_db_totals),
        "per_database_blank_abstract_rate": blank_rates,
        "blank_abstract_gate_pass": all(rate < 0.50 for rate in blank_rates.values()),
    }
    return unique_rows, dup_rows_db, conflict_rows, summary


def _render_csv(rows: list[dict], cols: list[str]) -> str:
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=cols, extrasaction="ignore", lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
    return buf.getvalue()


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("inputs", nargs="+", type=Path, help="Raw .json, .csv, .bib, or .ris files")
    ap.add_argument("-o", "--output", type=Path, required=True, help="Output 13-column 01_all_records.csv")
    ap.add_argument("--summary", type=Path, required=True, help="Output dedup_summary.json")
    ap.add_argument("--conflicts", type=Path, required=True, help="Output conflict_report.csv")
    ap.add_argument("--default-run-id", default="RUN-MANUAL")
    ap.add_argument("--default-database", default="UnknownDB")
    ap.add_argument("--default-source", default="search", choices=["main", "search", "snowball-back", "snowball-fwd", "manual-seed"])
    ap.add_argument("--default-query", default="manual_import")
    ap.add_argument("--default-date", default="2026-12-06")
    ap.add_argument("--default-seed", default="")
    ap.add_argument("--db", type=Path, default=DEFAULT_DB_PATH)
    ap.add_argument("--no-db", action="store_true", help="Skip SQLite insertion (CSV/JSON output only)")
    ap.add_argument("--audit-log", type=Path, default=DEFAULT_AUDIT_LOG)
    args = ap.parse_args()

    ext01 = _load_ext01_dedupe()
    defaults = {
        "run_id": args.default_run_id,
        "database": args.default_database,
        "source": args.default_source,
        "query": args.default_query,
        "retrieved_date": args.default_date,
        "seed": args.default_seed,
    }
    raw_rows: list[dict[str, str]] = []
    for p in args.inputs:
        raw_rows.extend(_read_raw_input(p, ext01, defaults))

    unique_rows, dup_rows_db, conflict_rows, summary = deduplicate_and_merge(raw_rows, ext01)
    if not summary["arithmetic_conserved"]:
        raise RuntimeError("Dedup arithmetic mismatch!")

    atomic_write_text(args.output, _render_csv(unique_rows, RBL1_13_COLS))
    atomic_write_text(args.conflicts, _render_csv(conflict_rows, RBL1_13_COLS + ["dedup_status"]))
    atomic_write_json(args.summary, summary)

    if not args.no_db:
        with connect_ledger(args.db) as conn:
            for r in unique_rows + dup_rows_db:
                db_src = "main" if r["source"] in ("main", "search", "") else r["source"]
                conn.execute(
                    """INSERT OR REPLACE INTO records
                       (record_id, run_id, database, source, title, authors, year, venue, doi, abstract,
                        url, query, retrieved_date, seed, norm_doi, norm_title, dedup_status, canonical_record_id)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (r["record_id"], r["run_id"], r["database"], db_src, r["title"], r["authors"], r["year"],
                     r["venue"], r["doi"], r["abstract"], r["url"], r["query"], r["retrieved_date"], r["seed"],
                     r["norm_doi"], r["norm_title"], r["dedup_status"], r["canonical_record_id"]),
                )
            conn.commit()
    append_audit("corpus_deduplicated", "stage_03_corpus_management", "PASS" if summary["blank_abstract_gate_pass"] else "WARN_BLANK_ABSTRACTS",
                 f"Raw={summary['raw_records_total']} EC-D={summary['ec_d_duplicates_removed']} Unique={summary['unique_records_emitted']} Conflicts={summary['conflicting_doi_count']}",
                 gate_id="QG-03", evidence_path=str(args.output), log_path=args.audit_log)
    print(json.dumps(summary, indent=2))
    return 0 if summary["blank_abstract_gate_pass"] else 1


if __name__ == "__main__":
    sys.exit(main())
