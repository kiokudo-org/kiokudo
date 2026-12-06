#!/usr/bin/env bash
# tests/test_pty_tools.sh
# Validates the PTY MCP server configuration, tool declarations, and hook wiring.
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
PASS=0; FAIL=0
ok()   { echo "  PASS: $*"; PASS=$((PASS + 1)); }
fail() { echo "  FAIL: $*"; FAIL=$((FAIL + 1)); }

echo "── PTY MCP server validation ───────────────────────────────────"

PTY_CONFIG=".vscode/pty-mcp-server.yaml"

# AC-1: Config file must exist
if [ -f "$PTY_CONFIG" ]; then ok "pty-mcp-server.yaml exists"; else fail "pty-mcp-server.yaml MISSING"; fi

# AC-4: Blocklist must include dangerous commands
for cmd in rm del kill sudo restart reboot shutdown taskkill; do
  if grep -q "$cmd" "$PTY_CONFIG" 2>/dev/null; then
    ok "blocklist includes: $cmd"
  else
    fail "blocklist MISSING: $cmd"
  fi
done

# Blocklist must also include chaining operators
for op in '&&' '||'; do
  if grep -q "$op" "$PTY_CONFIG" 2>/dev/null; then
    ok "blocklist includes operator: $op"
  else
    fail "blocklist MISSING operator: $op"
  fi
done

# AC-2: Tool definitions must exist and be valid JSON
TOOLS_FILE=".vscode/pty-mcp-server/tools/tools-list.json"
if [ -f "$TOOLS_FILE" ]; then
  ok "tools-list.json exists"
  if python3 -c "import json; json.load(open('$TOOLS_FILE'))" 2>/dev/null; then
    ok "tools-list.json is valid JSON"
  else
    fail "tools-list.json is invalid JSON"
  fi
else
  fail "tools-list.json MISSING"
fi

# AC-3: Hooks must be present with valid Python syntax
for hook in pre_bash_guard post_lint_check stop_progress_check; do
  hook_file=".claude/hooks/${hook}.py"
  if [ -f "$hook_file" ]; then
    ok "hook exists: ${hook}.py"
    if python3 -c "import ast; ast.parse(open('$hook_file').read())" 2>/dev/null; then
      ok "hook ${hook}.py has valid Python syntax"
    else
      fail "hook ${hook}.py has invalid Python syntax"
    fi
  else
    fail "hook MISSING: ${hook}.py"
  fi
done

# Claude Code settings must reference all three hooks
SETTINGS=".claude/settings.json"
if [ -f "$SETTINGS" ]; then
  ok ".claude/settings.json exists"
  if python3 -c "
import json
s = json.load(open('$SETTINGS'))
hooks = json.dumps(s)
for h in ['pre_bash_guard', 'post_lint_check', 'stop_progress_check']:
    assert h in hooks, f'Hook not referenced: {h}'
" 2>/dev/null; then
    ok "All hooks referenced in settings.json"
  else
    fail "settings.json missing hook references"
  fi
else
  fail ".claude/settings.json MISSING"
fi

# NFR: PTY timeout must be configured
if grep -qi "timeout" "$PTY_CONFIG" 2>/dev/null; then
  ok "PTY config has timeout setting"
else
  fail "PTY config missing timeout setting"
fi

echo "────────────────────────────────────────────────────────────────"
echo "  Passed: $PASS  |  Failed: $FAIL"
[ "$FAIL" -eq 0 ] && exit 0 || exit 1
