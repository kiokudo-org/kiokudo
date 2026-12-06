# feat-004 — Implementation Tasks

**Feature name:** PTY MCP server tool definitions

Tasks are ordered by dependency. Implement top to bottom. Check each box after
committing the code for that task.

---

- [x] **Task 1:** Write `.vscode/pty-mcp-server.yaml` with blocklist, timeout, and log config
  - Commit: `feat(feat-004): PTY sandbox config`
  - Test: YAML parses; blocklist includes all required commands

- [x] **Task 2:** Write `.vscode/pty-mcp-server/tools/tools-list.json` with MCP tool declarations
  - Commit: `feat(feat-004): PTY tool declarations`
  - Test: JSON parses; tool names are valid MCP tool definitions

- [x] **Task 3:** Write Claude Code hooks (`pre_bash_guard.py`, `post_lint_check.py`, `stop_progress_check.py`)
  - Commit: `feat(feat-004): Claude Code hooks`
  - Test: All three Python files exist and are syntactically valid

- [x] **Task 4:** Wire hooks in `.claude/settings.json`
  - Commit: `feat(feat-004): hook wiring`
  - Test: settings.json references all three hooks

- [ ] **Task 5 — Integration test:** Run `bash tests/test_pty_tools.sh`. Must exit 0.
  - Commit: `feat(feat-004): integration test passing`

- [ ] **Task 6 — Verification:** Write `docs/features/feat-004/verification.md` with evidence.
  - Commit: `feat(feat-004): add verification evidence`

---

*Keep tasks atomic — one logical change per commit.*
*If a task is unexpectedly complex, split it and update this file before continuing.*
