# feat-004 — Design

**Feature name:** PTY MCP server tool definitions

## Architecture decision

The PTY sandbox is configured via `.vscode/pty-mcp-server.yaml` and provides a command-execution layer that enforces a blocklist of dangerous shell operations. This is the execution-layer counterpart to the cognitive-layer hooks in `.claude/hooks/`. Both layers must agree on what is blocked.

Tool declarations live in `.vscode/pty-mcp-server/tools/tools-list.json` as MCP tool definitions, making them discoverable by any MCP-aware agent.

## Data flow

```text
Agent request
  → MCP client sends tool call (e.g. run_command)
  → PTY server checks blocklist in pty-mcp-server.yaml
  → if blocked: return BLOCKED error
  → if allowed: execute in sandboxed shell with timeout
  → return stdout/stderr to agent
```

## Key interfaces

```text
.vscode/pty-mcp-server.yaml                    # Config: blocklist, timeout, logDir
.vscode/pty-mcp-server/tools/tools-list.json   # MCP tool declarations
.claude/hooks/pre_bash_guard.py                 # Claude Code pre-tool hook (parallel enforcement)
.claude/hooks/post_lint_check.py                # Post-edit linting hook
.claude/hooks/stop_progress_check.py            # Session-end progress check
.claude/settings.json                           # Hook wiring
```

## Layer placement

This feature operates at the **Execution** layer (MCP tool config) and **Runtime** layer (hooks).

- **Defines types in:** (none — configuration files)
- **Reads from:** Runtime (shell commands)
- **Writes to:** Runtime (shell output), Config (log files)

No layer violations.

## External dependencies

| Dependency | Version | Purpose |
| ---------- | ------- | ------- |
| VS Code PTY MCP Server | — | Provides the sandboxed shell runtime |
| Python 3.8+ | — | Hook scripts |

## Open questions

(none — design is settled)
