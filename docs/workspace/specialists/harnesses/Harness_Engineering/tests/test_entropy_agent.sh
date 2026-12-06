#!/usr/bin/env bash
# tests/test_entropy_agent.sh
# Validates entropy agent deliverables: skill file, prompt, workflow, and scan preconditions.
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
PASS=0; FAIL=0
ok()   { echo "  PASS: $*"; PASS=$((PASS + 1)); }
warn() { echo "  WARN: $*"; }
fail() { echo "  FAIL: $*"; FAIL=$((FAIL + 1)); }

echo "── Entropy agent validation ────────────────────────────────────"

# No features stuck in_progress for more than expected
IN_PROG=$(python3 -c "
import json
d = json.load(open('features.json'))
stuck = [f['id'] for f in d['features'] if f['status'] == 'in_progress']
print(' '.join(stuck))
" 2>/dev/null)
if [ -z "$IN_PROG" ]; then
  ok "No in_progress features (all features have clear status)"
else
  warn "Features still in_progress: $IN_PROG (may be intentional)"
fi

# No TODO/FIXME in src/ (committed code must be clean)
if [ -d "src" ] && find src \( -name "*.py" -o -name "*.ts" -o -name "*.js" -o -name "*.go" \) -print -quit 2>/dev/null | grep -q .; then
  TODOS=$(grep -r "TODO\|FIXME\|HACK\|XXX" src/ --include="*.py" --include="*.ts" --include="*.js" --include="*.go" -l 2>/dev/null | wc -l)
  if [ "$TODOS" -eq 0 ]; then ok "No TODO/FIXME in src/"; else fail "$TODOS file(s) with TODO/FIXME in src/"; fi
else
  ok "src/ has no implementation files yet (template state)"
fi

# AC-1: entropy-check skill must exist with required scan categories
ENTROPY_SKILL="skills/entropy-check.skill.md"
if [ -f "$ENTROPY_SKILL" ]; then
  ok "entropy-check.skill.md exists"
  for keyword in "layer" "drift" "dead code" "broken reference" "progress log"; do
    if grep -qi "$keyword" "$ENTROPY_SKILL" 2>/dev/null; then
      ok "entropy skill covers: $keyword"
    else
      fail "entropy skill missing scan category: $keyword"
    fi
  done
else
  fail "entropy-check.skill.md MISSING"
fi

# AC-2: entropy system prompt must exist
if [ -f "harness/entropy/prompt.md" ]; then ok "harness/entropy/prompt.md exists"; else fail "harness/entropy/prompt.md MISSING"; fi

# AC-3: entropy skill must reference create-issue for reporting findings
if grep -q "create-issue" "$ENTROPY_SKILL" 2>/dev/null; then
  ok "entropy skill references create-issue for issue reporting"
else
  fail "entropy skill does not reference create-issue"
fi

# AC-4: entropy workflow must exist with cron schedule
ENTROPY_WF=".github/workflows/entropy-agent.yml"
if [ -f "$ENTROPY_WF" ]; then
  ok "entropy-agent.yml workflow exists"
  if grep -q "cron\|schedule" "$ENTROPY_WF" 2>/dev/null; then
    ok "entropy workflow has cron/schedule trigger"
  else
    fail "entropy workflow missing cron schedule"
  fi
else
  fail "entropy-agent.yml MISSING"
fi

# Governance doc exists and is non-empty
if [ -s "docs/governance.md" ]; then ok "docs/governance.md exists"; else fail "docs/governance.md MISSING or empty"; fi

# Each passing feature must have a verification.md
if python3 -c "
import json, os, sys
d = json.load(open('features.json'))
missing = []
for f in d['features']:
    if f['status'] == 'passing':
        v = os.path.join(f['spec'].rstrip('/'), 'verification.md')
        if not os.path.exists(v):
            missing.append(f['id'])
if missing:
    sys.exit(1)
" 2>/dev/null; then
  ok "verification.md check passed"
else
  fail "verification.md check failed"
fi

echo "────────────────────────────────────────────────────────────────"
echo "  Passed: $PASS  |  Failed: $FAIL"
[ "$FAIL" -eq 0 ] && exit 0 || exit 1
