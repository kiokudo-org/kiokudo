#!/usr/bin/env python3
"""Minimal deterministic router & path/integrity checker (.harness/router.py, <150 LOC)."""
from __future__ import annotations

from contextlib import closing
import argparse, hashlib, json, sqlite3, sys
from pathlib import Path
import yaml

HARNESS_DIR = Path(__file__).resolve().parent
ROOT_DIR = HARNESS_DIR.parent
REG_DIR = HARNESS_DIR / "registry"
GOV_FILE = HARNESS_DIR / "governance" / "QUALITY_GATES.yaml"
STATE_FILE = HARNESS_DIR / "state" / "current_state.json"
DB_FILE = HARNESS_DIR / "state" / "slr_ledger.sqlite"
REG_NAMES = ("repositories", "capabilities", "agents", "skills", "workflows", "tools", "artifacts")


def _load_regs() -> dict[str, dict]:
    regs = {n: yaml.safe_load((REG_DIR / f"{n}.yaml").read_text(encoding="utf-8")) or {} for n in REG_NAMES}
    regs["gates"] = yaml.safe_load(GOV_FILE.read_text(encoding="utf-8")) or {}
    return regs


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def cmd_status() -> int:
    s = json.loads(STATE_FILE.read_text(encoding="utf-8"))
    counts = {}
    if DB_FILE.exists():
        with closing(sqlite3.connect(DB_FILE)) as c:
            counts = {t: c.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
                      for t in ("search_runs", "records", "screening_v1", "fulltext_v2", "evidence_rows", "checkpoints")}
    print(json.dumps({k: s[k] for k in ("project_id", "research_mode", "independent_human_review", "active_stage",
                      "active_task_id", "protocol_version", "harness_milestone")} | {"sqlite_table_counts": counts},
                     indent=2, ensure_ascii=False))
    return 0


def cmd_route(target: str) -> int:
    regs, q = _load_regs(), target.strip().lower()
    hit = lambda items: [x for x in items if q in str(x.get("id", "")).lower() or q in str(x.get("name", "")).lower()
                         or any(q in st.lower() for st in (x.get("research_stage") or []))]
    gates = [g for g in regs["gates"].get("gates", [])
             if q in g["gate_id"].lower() or q in g["stage"].lower() or q in g["name"].lower()]
    print(json.dumps({
        "query": target,
        "workflows": [{"id": w["id"], "name": w["name"], "role_profile": w["role_profile"], "exit_gate": w["exit_gate"]}
                      for w in hit(regs["workflows"].get("workflows", []))],
        "capabilities": [{"id": c["id"], "mode": c["implementation_mode"], "name": c["name"]}
                         for c in hit(regs["capabilities"].get("capabilities", []))],
        "approved_tools": [{"id": t["id"], "name": t["name"], "path": t["path"]}
                           for t in hit(regs["tools"].get("approved_deterministic_tools", []))],
        "agent_profiles": [{"id": a["id"], "mode": a["execution_mode"]} for a in hit(regs["agents"].get("profiles", []))],
        "quality_gates": [{"gate_id": g["gate_id"], "stage": g["stage"], "required_approval": g["required_approval"]}
                          for g in gates],
    }, indent=2, ensure_ascii=False))
    return 0


def cmd_context(stage: str) -> int:
    regs, q = _load_regs(), stage.strip().lower()
    arts = [{"id": a["id"], "path": a["path"], "cost": a["estimated_context_cost"], "immutable": a["immutable"]}
            for a in regs["artifacts"].get("artifacts", [])
            if any(q in s.lower() or s == "all_stages" for s in a.get("research_stage", []))]
    skills = [{"id": s["id"], "name": s["name"], "path": s["path"]}
              for s in regs["skills"].get("skills", [])
              if any(q in st.lower() or st == "all_stages" for st in s.get("research_stage", []))]
    print(json.dumps({
        "stage": stage,
        "tier_0_always": [str(ROOT_DIR / "AGENTS.md")],
        "tier_1_state": [str(STATE_FILE), str(ROOT_DIR / "task_plan.md"), str(ROOT_DIR / "progress.md")],
        "tier_2_selective_skills": skills,
        "stage_artifacts_load_read_only": [a for a in arts if a["cost"] != "high"],
        "high_cost_script_only_never_dump_in_prompt": [a for a in arts if a["cost"] == "high"],
    }, indent=2, ensure_ascii=False))
    return 0


def cmd_check_paths() -> int:
    regs, state = _load_regs(), json.loads(STATE_FILE.read_text(encoding="utf-8"))
    errors, checked = [], 0
    for grp, key in (("repositories", "source_path"), ("skills", "path"), ("tools", "path")):
        items = regs[grp].get("approved_deterministic_tools" if grp == "tools" else grp, [])
        for it in items:
            checked += 1
            if not Path(it[key]).exists():
                errors.append(f"Missing {grp[:-1]} {it['id']}: {it[key]}")
    for a in regs["artifacts"].get("artifacts", []):
        if a.get("status") == "not_created_awaiting_approval":
            continue
        p = Path(a["path"])
        checked += 1
        if not p.exists():
            errors.append(f"Missing artifact {a['id']}: {p}")
        elif a.get("sha256") and _sha256(p) != a["sha256"]:
            errors.append(f"SHA-256 drift on {a['id']} ({p})")
    for rel_or_abs, expected in state.get("verified_immutable_digests", {}).items():
        p = Path(rel_or_abs) if Path(rel_or_abs).is_absolute() else (ROOT_DIR / rel_or_abs)
        checked += 1
        if not p.exists() or _sha256(p) != expected:
            errors.append(f"State digest mismatch: {p}")
    with closing(sqlite3.connect(DB_FILE)) as c:
        if c.execute("PRAGMA integrity_check;").fetchone()[0] != "ok":
            errors.append("SQLite integrity_check failed")
        if c.execute("PRAGMA foreign_key_check;").fetchall():
            errors.append("SQLite foreign_key_check failed")
    print(json.dumps({"checked_items": checked, "errors": errors, "verdict": "PASS" if not errors else "FAIL"}, indent=2))
    return 0 if not errors else 1


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--status", action="store_true")
    g.add_argument("--route", metavar="STAGE_OR_TASK")
    g.add_argument("--context", metavar="STAGE")
    g.add_argument("--check-paths", action="store_true")
    a = ap.parse_args()
    return cmd_status() if a.status else cmd_route(a.route) if a.route else cmd_context(a.context) if a.context else cmd_check_paths()


if __name__ == "__main__":
    sys.exit(main())
