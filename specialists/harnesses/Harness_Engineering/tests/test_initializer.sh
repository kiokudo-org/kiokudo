#!/usr/bin/env bash
# tests/test_initializer.sh
# Validates that the harness initializer agent correctly scaffolded the project.
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
PASS=0; FAIL=0
ok()   { echo "  PASS: $*"; PASS=$((PASS + 1)); }
fail() { echo "  FAIL: $*"; FAIL=$((FAIL + 1)); }

echo "── Initializer validation ──────────────────────────────────────"

# AC-1: init.sh exits 0 on a clean repo
if bash init.sh > /dev/null 2>&1; then
  ok "init.sh exits 0"
else
  fail "init.sh exits non-zero on a clean repo"
fi

# Core harness state files must exist
for f in AGENTS.md CLAUDE.md features.json issues.json agents.json claude-progress.txt init.sh; do
  if [ -f "$f" ]; then ok "$f exists"; else fail "$f MISSING"; fi
done

# At least one feature must be registered
COUNT=$(python3 -c "import json; d=json.load(open('features.json')); print(len(d['features']))" 2>/dev/null || echo 0)
if [ "$COUNT" -gt 0 ]; then ok "features.json has $COUNT feature(s)"; else fail "features.json has no features"; fi

# Progress log must be non-empty
if [ -s "claude-progress.txt" ]; then ok "claude-progress.txt is non-empty"; else fail "claude-progress.txt is empty"; fi

# ADR-001 must exist (first architectural decision)
if [ -f "docs/decisions/001-provider-agnostic-harness.md" ]; then ok "ADR-001 exists"; else fail "ADR-001 MISSING"; fi

# Skills directory must have at least 5 skills
SKILL_COUNT=$(ls skills/*.skill.md 2>/dev/null | wc -l)
if [ "$SKILL_COUNT" -ge 5 ]; then ok "$SKILL_COUNT skills found"; else fail "Expected >=5 skills, found $SKILL_COUNT"; fi

# AC-2: init.sh detects stalled agents (validated by checking stall-detection code exists)
if grep -q "stale_threshold\|stalled\|STALLED" init.sh 2>/dev/null; then
  ok "init.sh has stalled-agent detection logic"
else
  fail "init.sh missing stalled-agent detection"
fi

# AC-3: init.sh checks required files (REQUIRED array must include key files)
if grep -q "agents.json" init.sh 2>/dev/null && grep -q "issues.json" init.sh 2>/dev/null; then
  ok "init.sh validates agents.json and issues.json"
else
  fail "init.sh REQUIRED array incomplete (missing agents.json or issues.json)"
fi

# Feature spec directories must exist for all registered features
if python3 -c "
import json, os, sys
d = json.load(open('features.json'))
missing = []
for f in d['features']:
    spec = f['spec'].rstrip('/')
    req = os.path.join(spec, 'requirements.md')
    if not os.path.exists(req):
        missing.append(f['id'])
if missing:
    sys.exit(1)
" 2>/dev/null; then
  ok "All features have requirements.md"
else
  fail "Some features missing requirements.md"
fi

echo "────────────────────────────────────────────────────────────────"
echo "  Passed: $PASS  |  Failed: $FAIL"
[ "$FAIL" -eq 0 ] && exit 0 || exit 1
