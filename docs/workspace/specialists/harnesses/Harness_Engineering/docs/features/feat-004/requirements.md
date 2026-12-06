# feat-004 — Requirements

**Feature name:** PTY MCP server tool definitions
**Priority:** 4
**Status:** failing

## Acceptance criteria

A feature is `"passing"` when all of the following are true:

- [ ] AC-1: `.vscode/pty-mcp-server.yaml` exists and declares a complete blocklist covering all dangerous shell operations
- [ ] AC-2: `.vscode/pty-mcp-server/tools/tools-list.json` declares at least the tools: `run_command`, `read_output`, `list_processes`
- [ ] AC-3: All three Claude Code hooks exist and are wired in `.claude/settings.json`: `pre_bash_guard.py`, `post_lint_check.py`, `stop_progress_check.py`
- [ ] AC-4: The PTY sandbox blocklist covers: `rm`, `del`, `kill`, `sudo`, `format`, `reboot`, `shutdown`, `taskkill`, `&&`, `||`, `..`

## Out of scope

- Implementing the PTY server binary itself — this feature configures and validates the existing server
- Hook logic improvements — limited to verifying hooks exist and are correctly wired

## Non-functional requirements

### Performance

- [ ] PTY sandbox timeout is ≤ 5 seconds per command (prevents runaway agents)

### Security

- [ ] Blocklist is complete — no shell escape via substitution or chaining
- [ ] Hooks cannot be bypassed via `--no-verify` (enforced by `pre_bash_guard.py`)

### Observability

- [ ] Each blocked command produces a clear `BLOCKED: <reason>` message
- [ ] Hook execution is logged in `.claude/` directory

## Test command

```bash
bash tests/test_pty_tools.sh
```

## Definition of done

- [ ] All acceptance criteria checked
- [ ] `test_command` exits 0
- [ ] `docs/features/feat-004/verification.md` contains evidence
- [ ] Code committed with `feat(feat-004): ...` messages
- [ ] `claude-progress.txt` updated
