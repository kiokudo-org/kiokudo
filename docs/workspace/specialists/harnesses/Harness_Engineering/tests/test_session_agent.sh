#!/usr/bin/env bash
# tests/test_session_agent.sh
# Validates the session agent harness: skills, state file validity, prompt existence,
# and session protocol alignment.
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
PASS=0; FAIL=0
ok()   { echo "  PASS: $*"; PASS=$((PASS + 1)); }
fail() { echo "  FAIL: $*"; FAIL=$((FAIL + 1)); }

echo "── Session agent validation ────────────────────────────────────"

# claude-progress.txt must contain at least one SESSION entry
if grep -q "^--- SESSION" claude-progress.txt 2>/dev/null; then
  ok "claude-progress.txt has at least one SESSION entry"
else
  fail "claude-progress.txt has no SESSION entries"
fi

# features.json must be valid JSON with required structure
if python3 -c "import json; d=json.load(open('features.json')); assert 'features' in d" 2>/dev/null; then
  ok "features.json is valid JSON with 'features' key"
else
  fail "features.json is invalid or missing 'features' key"
fi

# agents.json must be valid JSON with required structure
if python3 -c "import json; d=json.load(open('agents.json')); assert 'agents' in d" 2>/dev/null; then
  ok "agents.json is valid JSON with 'agents' key"
else
  fail "agents.json is invalid or missing 'agents' key"
fi

# issues.json must be valid JSON with required structure
if python3 -c "import json; d=json.load(open('issues.json')); assert 'issues' in d" 2>/dev/null; then
  ok "issues.json is valid JSON with 'issues' key"
else
  fail "issues.json is invalid or missing 'issues' key"
fi

# No WIP commits: check that there are no staged changes
STAGED=$(git diff --cached --name-only 2>/dev/null)
if [ -z "$STAGED" ]; then ok "No staged changes (clean session end)"; else fail "Staged changes found"; fi

# AC-1 + AC-2: All session skills must exist with valid YAML frontmatter
for skill in session-start session-end implement-feature new-feature run-tests create-issue; do
  SKILL_FILE="skills/${skill}.skill.md"
  if [ -f "$SKILL_FILE" ]; then
    ok "skill exists: $skill"
    # Verify YAML frontmatter has 'tier' field
    if head -20 "$SKILL_FILE" | grep -q "^tier:" 2>/dev/null; then
      ok "skill $skill has tier field"
    else
      fail "skill $skill missing tier field in frontmatter"
    fi
  else
    fail "skill MISSING: $skill"
  fi
done

# AC-3: Session system prompt must exist and reference key files
SESSION_PROMPT="harness/session/prompt.md"
if [ -f "$SESSION_PROMPT" ]; then
  ok "harness/session/prompt.md exists"
  if grep -q "AGENTS.md" "$SESSION_PROMPT" 2>/dev/null; then
    ok "session prompt references AGENTS.md"
  else
    fail "session prompt does not reference AGENTS.md"
  fi
  if grep -q "features.json" "$SESSION_PROMPT" 2>/dev/null; then
    ok "session prompt references features.json"
  else
    fail "session prompt does not reference features.json"
  fi
else
  fail "harness/session/prompt.md MISSING"
fi

# AC-4: session-start skill must include agents.json registration step
if grep -q "agents.json" skills/session-start.skill.md 2>/dev/null; then
  ok "session-start skill references agents.json registration"
else
  fail "session-start skill missing agents.json registration"
fi

# session-start must include issues.json check (synced with AGENTS.md)
if grep -q "issues.json" skills/session-start.skill.md 2>/dev/null; then
  ok "session-start skill includes issues.json check"
else
  fail "session-start skill missing issues.json check"
fi

echo "────────────────────────────────────────────────────────────────"
echo "  Passed: $PASS  |  Failed: $FAIL"
[ "$FAIL" -eq 0 ] && exit 0 || exit 1
