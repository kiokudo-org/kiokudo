#!/usr/bin/env bash
# init.sh — Harness Engineering environment bootstrap
# Run at the start of every agent session: bash init.sh
# Exits non-zero on any failure so the agent knows the environment is broken.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"
PROGRESS_FILE="claude-progress.txt"
FEATURES_FILE="features.json"
AGENTS_FILE="agents.json"

# ── Colours ──────────────────────────────────────────────────────────────────
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

ok()   { printf "${GREEN}  ✓ %s${NC}\n" "$*"; }
warn() { printf "${YELLOW}  ⚠ %s${NC}\n" "$*"; }
fail() { printf "${RED}  ✗ %s${NC}\n" "$*"; exit 1; }

echo ""
echo "═══════════════════════════════════════════"
echo "  Harness Engineering — Session Bootstrap  "
echo "═══════════════════════════════════════════"
echo ""

# ── 1. Git sanity ─────────────────────────────────────────────────────────────
echo "▸ Git state"
git rev-parse --git-dir > /dev/null 2>&1 || fail "Not a git repository"
BRANCH=$(git branch --show-current)
ok "Branch: $BRANCH"
DIRTY=$(git status --porcelain)
if [ -n "$DIRTY" ]; then
  warn "Uncommitted changes present — review before starting"
else
  ok "Working tree clean"
fi
echo ""

# ── 2. Required files ─────────────────────────────────────────────────────────
echo "▸ Required harness files"
REQUIRED=("AGENTS.md" "CLAUDE.md" "features.json" "agents.json" "issues.json")
for f in "${REQUIRED[@]}"; do
  [ -f "./$f" ] && ok "$f" || fail "Missing: $f — run harness initializer first"
done
echo ""

# ── 3. Progress log ───────────────────────────────────────────────────────────
echo "▸ Progress log"
if [ -f "$PROGRESS_FILE" ]; then
  ok "claude-progress.txt exists"
  LINES=$(wc -l < "$PROGRESS_FILE")
  echo "    Last 5 entries:"
  tail -n 20 "$PROGRESS_FILE" | grep "^---" | tail -5 | sed 's/^/    /'
else
  warn "No claude-progress.txt found — creating empty log"
  {
    echo "# claude-progress.txt"
    echo "# Append-only session handoff log."
    echo "# Format: --- SESSION <ISO-DATE> | Agent: <provider> | Feature: <id>"
    echo ""
  } > "$PROGRESS_FILE"
fi
echo ""

# ── 4. Feature registry ───────────────────────────────────────────────────────
echo "▸ Feature registry"
if command -v python3 &>/dev/null; then
  FAILING=$(python3 -c "
import json, sys
data = json.load(open('$FEATURES_FILE'))
failing = [f for f in data['features'] if f['status'] == 'failing']
passing = [f for f in data['features'] if f['status'] == 'passing']
in_prog = [f for f in data['features'] if f['status'] == 'in_progress']
print(f'  Failing:     {len(failing)}')
print(f'  In progress: {len(in_prog)}')
print(f'  Passing:     {len(passing)}')
if failing:
    top = sorted(failing, key=lambda x: x['priority'])[0]
    print(f'  Next target: [{top[\"id\"]}] {top[\"name\"]} (priority {top[\"priority\"]})')
elif in_prog:
    top = in_prog[0]
    print(f'  Resume:      [{top[\"id\"]}] {top[\"name\"]}')
else:
    print('  All features passing!')
" 2>/dev/null)
  echo "$FAILING"
  ok "features.json parsed"
else
  warn "python3 not found — skipping feature registry parse"
fi
echo ""

# ── 5. Agent manifest ─────────────────────────────────────────────────────────
echo "▸ Agent manifest"
if [ -f "$AGENTS_FILE" ]; then
  if command -v python3 &>/dev/null; then
    SWARM=$(python3 -c "
import json, sys
from datetime import datetime, timezone, timedelta
data = json.load(open('$AGENTS_FILE'))
agents = data.get('agents', [])
active = [a for a in agents if a.get('status') == 'active']
stale_threshold = datetime.now(timezone.utc) - timedelta(hours=2)
stalled = []
for a in active:
    hb = a.get('last_heartbeat')
    if hb:
        try:
            hb_dt = datetime.fromisoformat(hb.replace('Z', '+00:00'))
            if hb_dt < stale_threshold:
                stalled.append(a)
        except Exception:
            pass
print(f'  Active agents:  {len(active)}')
if active:
    for a in active:
        feat = a.get(\"feature\") or \"(none)\"
        print(f'    [{a[\"tier\"]}] {a[\"provider\"]} / {a[\"model\"]} → {feat}')
if stalled:
    print(f'  STALLED (>2h):  {len(stalled)} — orchestrator attention needed')
    for a in stalled:
        print(f'    {a[\"id\"]} last heartbeat: {a[\"last_heartbeat\"]}')
" 2>/dev/null)
    echo "$SWARM"
    ok "agents.json parsed"
  else
    warn "python3 not found — skipping agent manifest parse"
  fi
else
  warn "No agents.json found — create it before starting multi-agent work"
fi
echo ""

# ── 6. Language runtime checks ────────────────────────────────────────────────
echo "▸ Runtime availability"
command -v python3 &>/dev/null && ok "python3 $(python3 --version 2>&1 | awk '{print $2}')" || warn "python3 not found"
command -v node   &>/dev/null && ok "node $(node --version)"   || warn "node not found"
command -v git    &>/dev/null && ok "git $(git --version | awk '{print $3}')" || fail "git not found"
echo ""

# ── 7. Recent git log ─────────────────────────────────────────────────────────
echo "▸ Recent commits"
git log --oneline -5 | sed 's/^/    /'
echo ""

echo "═══════════════════════════════════════════"
echo "  Bootstrap complete. Ready to work.       "
echo "═══════════════════════════════════════════"
echo ""
