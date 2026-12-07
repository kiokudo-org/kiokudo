#!/usr/bin/env python3
"""Deterministic quality-gate & integrity verifier (`.harness/adapters/verify_gate_runner.py`).

Checks:
- `--check-locks`: Immutable SHA-256 digests + SQLite integrity/foreign-key checks.
- `--check-secrets`: Confirms zero hardcoded `AQ.A...` API keys or plaintext DB passwords in properties files.
- `--check-corpus`: QG-03 13-column RBL-1 schema, unique `record_id`, `<50%` blank abstract rate, dedup conservation.
- `--check-evidence-table`: QG-09/QG-11 10-column RBL-1 Step 9 schema & RBL-2 Gates P1..P5 on SQLite or Markdown table.
- `--run-tool`: Executes ONLY approved deterministic tools in `.harness/registry/tools.yaml` (blocks `BLOCKED-*` / `REF-*`).
"""
from __future__ import annotations

import argparse
from collections import defaultdict
import csv
import json
from pathlib import Path
import re
import subprocess
import sys
import yaml

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _common import (  # noqa: E402
    DEFAULT_AUDIT_LOG,
    DEFAULT_DB_PATH,
    HARNESS_DIR,
    RBL1_13_COLS,
    ROOT_DIR,
    append_audit,
    connect_ledger,
    sha256_file,
)


def check_locks(db_path: Path) -> tuple[bool, dict]:
    state = json.loads((HARNESS_DIR / "state" / "current_state.json").read_text(encoding="utf-8"))
    errors: list[str] = []
    verified = 0
    for rel_or_abs, expected in state.get("verified_immutable_digests", {}).items():
        p = Path(rel_or_abs) if Path(rel_or_abs).is_absolute() else (ROOT_DIR / rel_or_abs)
        verified += 1
        if not p.exists():
            errors.append(f"Missing immutable file: {p}")
        elif sha256_file(p) != expected:
            errors.append(f"SHA-256 mismatch on {p}")
    with connect_ledger(db_path) as conn:
        if conn.execute("PRAGMA integrity_check;").fetchone()[0] != "ok":
            errors.append("SQLite integrity_check failed")
        if conn.execute("PRAGMA foreign_key_check;").fetchall():
            errors.append("SQLite foreign_key_check failed")
    return not errors, {"verified_digests": verified, "errors": errors, "verdict": "PASS" if not errors else "FAIL"}


def check_secrets() -> tuple[bool, dict]:
    targets = [
        ROOT_DIR / "backend" / "src" / "main" / "resources" / "application.properties",
        ROOT_DIR / "archive" / "cultural-museum-legacy" / "src" / "main" / "resources" / "application.properties",
        ROOT_DIR / "backend" / "target" / "classes" / "application.properties",
    ]
    hits: list[str] = []
    scanned = 0
    for p in targets:
        if not p.exists():
            continue
        scanned += 1
        txt = p.read_text(encoding="utf-8", errors="replace")
        if "AQ.A" in txt:
            hits.append(f"{p}: hardcoded AQ.A token prefix detected")
        for line in txt.splitlines():
            s = line.strip()
            if s.startswith("spring.datasource.password=") and not s.split("=", 1)[1].startswith("${"):
                hits.append(f"{p}: plaintext spring.datasource.password")
            if s.startswith("spring.ai.openai.api-key=") and not s.split("=", 1)[1].startswith("${"):
                hits.append(f"{p}: plaintext spring.ai.openai.api-key")
    return not hits, {"scanned_files": scanned, "hits": hits, "verdict": "PASS" if not hits else "FAIL"}


def check_corpus(corpus_csv: Path, summary_json: Path | None) -> tuple[bool, dict]:
    errors: list[str] = []
    with corpus_csv.open(encoding="utf-8-sig", newline="") as fh:
        reader = csv.DictReader(fh)
        cols = reader.fieldnames or []
        rows = list(reader)
    if cols != RBL1_13_COLS:
        errors.append(f"Column mismatch: got {cols}, expected {RBL1_13_COLS}")
    ids = [r.get("record_id", "") for r in rows]
    if not rows or "" in ids or len(ids) != len(set(ids)):
        errors.append("Non-unique or empty record_id values detected")
    per_db_tot: dict[str, int] = defaultdict(int)
    per_db_blank: dict[str, int] = defaultdict(int)
    for r in rows:
        for db in (r.get("database") or "Unknown").split(";"):
            per_db_tot[db] += 1
            if not (r.get("abstract") or "").strip():
                per_db_blank[db] += 1
    blank_rates = {db: round(per_db_blank[db] / n, 4) for db, n in per_db_tot.items()}
    for db, rate in blank_rates.items():
        if rate >= 0.50:
            errors.append(f"Blank abstract rate >= 50% for {db}: {rate}")
    if summary_json and summary_json.exists():
        s = json.loads(summary_json.read_text(encoding="utf-8"))
        if s.get("raw_records_total", 0) - s.get("ec_d_duplicates_removed", 0) != len(rows):
            errors.append("Arithmetic mismatch between dedup_summary.json and 01_all_records.csv")
    return not errors, {"row_count": len(rows), "blank_abstract_rates": blank_rates, "errors": errors, "verdict": "PASS" if not errors else "FAIL"}


def check_evidence_gates(db_path: Path) -> tuple[bool, dict]:
    with connect_ledger(db_path) as conn:
        rows = [dict(r) for r in conn.execute("SELECT * FROM evidence_rows ORDER BY record_id")]
    n = len(rows)
    if n == 0:
        return False, {"verdict": "FAIL", "reason": "0 rows in evidence_rows", "gates": {"P1": False}}
    non_na = lambda v: bool((v or "").strip()) and (v or "").strip().upper() != "N/A"  # noqa: E731
    has_num = lambda v: bool(re.search(r"\d", v or "")) and (v or "").strip().upper() != "N/A"  # noqa: E731
    generic_metrics = {"good", "better", "improved", "high", "n/a", ""}

    p1 = n >= 12
    p2_rate = sum(1 for r in rows if non_na(r["tool_llm"])) / n
    p3_rate = sum(1 for r in rows if has_num(r["results"])) / n
    p4_rate = sum(1 for r in rows if non_na(r["limitations"])) / n
    p5 = all((r["metric"] or "").strip().lower() not in generic_metrics for r in rows)
    ten_cols_ok = all(
        all((r.get(k) or "").strip() != "" for k in ("paper", "tool_llm", "dataset", "metric", "comparator", "results", "code_url", "limitations", "near_rq", "credibility_tier"))
        for r in rows
    )
    gates = {
        "10_columns_populated": ten_cols_ok,
        "P1_min_12_papers": p1,
        "P2_tool_llm_gte_90pct": p2_rate >= 0.90,
        "P3_numeric_results_gte_50pct": p3_rate >= 0.50,
        "P4_limitations_gte_50pct": p4_rate >= 0.50,
        "P5_specific_metrics": p5,
    }
    ok = all(gates.values())
    return ok, {"included_rows": n, "rates": {"P2": round(p2_rate, 4), "P3": round(p3_rate, 4), "P4": round(p4_rate, 4)}, "gates": gates, "verdict": "PASS" if ok else "FAIL"}


def run_approved_tool(tool_id: str, tool_args: list[str]) -> int:
    reg = yaml.safe_load((HARNESS_DIR / "registry" / "tools.yaml").read_text(encoding="utf-8"))
    approved = {t["id"]: t for t in reg.get("approved_deterministic_tools", [])}
    if tool_id not in approved:
        print(f"BLOCKED_OR_UNKNOWN_TOOL: '{tool_id}' is not in approved_deterministic_tools.", file=sys.stderr)
        return 2
    entry = approved[tool_id]
    if entry.get("permissions") == "wrap_via_search_ta_adapter_only":
        print(f"BLOCKED_RAW_INVOCATION: '{tool_id}' must ONLY be called via search_ta_adapter.py.", file=sys.stderr)
        return 2
    cmd = [sys.executable, "-B", "-X", "utf8", entry["path"], *tool_args]
    return subprocess.run(cmd).returncode


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--db", type=Path, default=DEFAULT_DB_PATH)
    ap.add_argument("--audit-log", type=Path, default=DEFAULT_AUDIT_LOG)
    ap.add_argument("--check-locks", action="store_true", help="Verify immutable SHA-256 digests & SQLite integrity")
    ap.add_argument("--check-secrets", action="store_true", help="Verify zero plaintext secrets in application.properties")
    ap.add_argument("--check-corpus", type=Path, help="Run QG-03 check on 01_all_records.csv")
    ap.add_argument("--summary", type=Path, help="Optional dedup_summary.json for --check-corpus")
    ap.add_argument("--check-evidence-db", action="store_true", help="Run QG-09/QG-11 10-col + P1..P5 check on evidence_rows")
    ap.add_argument("--run-tool", metavar="TOOL_ID", help="Safely invoke an approved tool ID from tools.yaml")
    ap.add_argument("tool_args", nargs=argparse.REMAINDER, help="Arguments passed after '--' to --run-tool")
    args = ap.parse_args()

    if args.run_tool:
        extra = args.tool_args[1:] if args.tool_args and args.tool_args[0] == "--" else args.tool_args
        return run_approved_tool(args.run_tool, extra)

    overall_ok = True
    results: dict[str, dict] = {}
    if args.check_locks:
        ok, res = check_locks(args.db)
        overall_ok &= ok
        results["locks"] = res
    if args.check_secrets:
        ok, res = check_secrets()
        overall_ok &= ok
        results["secrets"] = res
    if args.check_corpus:
        ok, res = check_corpus(args.check_corpus, args.summary)
        overall_ok &= ok
        results["corpus_qg03"] = res
    if args.check_evidence_db:
        ok, res = check_evidence_gates(args.db)
        overall_ok &= ok
        results["evidence_p1_p5"] = res

    if not results:
        ap.error("Select at least one check flag (--check-locks, --check-secrets, --check-corpus, --check-evidence-db, or --run-tool)")

    append_audit("gate_verification", "cross_cutting", "PASS" if overall_ok else "FAIL", json.dumps(results), gate_id="VERIFY", log_path=args.audit_log)
    print(json.dumps(results, indent=2))
    return 0 if overall_ok else 1


if __name__ == "__main__":
    sys.exit(main())
