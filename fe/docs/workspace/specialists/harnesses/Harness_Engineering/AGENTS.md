# AGENTS.md

Universal agent instructions for the **Harness Engineering** project.

**Natively read by:** GitHub Copilot, Cursor, Codex, Aider, Antigravity, VS Code, Windsurf, Warp, Zed, opencode, Cline, Roo, Goose, Factory.
**Claude Code:** loaded via `@AGENTS.md` import in `CLAUDE.md`.
**Gemini CLI:** loaded via `context.fileName` in `.gemini/settings.json`.

---

## Project

A provider-agnostic template for coordinating long-running agentic AI coding swarms. Read `docs/constitution.md` for project identity and values. Read `llms.txt` for the full file index.

---

## Environment Setup

```bash
bash init.sh          # Verify environment, parse feature registry, show swarm state
git status            # Confirm clean working tree
```

---

## Session Protocol

**Before writing any code — "Get Bearing" sequence:**

1. `bash init.sh` — verify environment and swarm state
2. `git log --oneline -10` — understand recent history
3. Read last 30 lines of `claude-progress.txt`
4. Read `features.json` — pick highest-priority `"failing"` feature
5. Read `issues.json` — check for open `critical` or `high` issues first
6. Read `agents.json` — confirm target feature is unassigned; register yourself
7. Confirm exactly one feature is in scope; state your plan

**After completing work:**

1. Run `test_command` and linter — fix everything before committing
2. Write `docs/features/<id>/verification.md` with test evidence
3. Commit with `feat(<id>): <description>`
4. Update `features.json` status and `issues.json`
5. Update `agents.json`: set `status = "done"`, clear `feature`, set `session_end`
6. Append handoff entry to `claude-progress.txt`

**Heartbeat:** Update `last_heartbeat` in `agents.json` every 30 minutes. Heartbeat older than 2 hours = stalled; orchestrator may reassign your feature.

---

## Feature Flow

```text
Requirements → Design → Tasks → Implementation → Verification
```

Spec files: `docs/features/<id>/requirements.md`, `design.md`, `tasks.md`, `verification.md`. Do not skip stages. See `docs/features/TEMPLATE/` for templates.

---

## Issue Pipeline

Track bugs and blockers in `issues.json` and GitHub Issues. Open an issue for anything outside your current feature scope. Use `@create-issue` / `/create-issue` for the full workflow.

Critical / high issues must be addressed before new features. Security issues: stop immediately, open a `critical` GitHub Issue, escalate to human.

---

## Agent Manifest (`agents.json`)

Register at session start; deregister at session end. Before claiming a feature, check for any `"active"` entry with the same `feature` field and a heartbeat within 2 hours — if found, pick the next priority feature instead.

Tiers: `heavy` (T1 — architecture, ADRs) · `standard` (T2 — implementation) · `fast` (T3 — search, lint, entropy)

See `docs/decisions/004-cost-tiered-model-selection.md` for model routing rules.

---

## Boundaries

**Always** (do without asking):

- Run `test_command` and linter before every commit
- Update `agents.json` heartbeat every 30 minutes
- Open an issue for anything outside your current feature scope
- Query `deepwiki` or `context7` before using any unfamiliar library API

**Ask first** (stop and escalate to human):

- Irreversible actions (data deletion, production writes, force-push)
- Adding a new dependency not in the approved spec
- Three consecutive failed attempts on the same task
- Any action that touches files outside `src/`, `tests/`, `docs/features/`

**Never** (hard blocks — CI and hooks enforce these):

- No WIP commits on `main` — every commit must be buildable
- No scope expansion: one feature per session, period
- No upward imports: `Types → Config → Repo → Service → Runtime → UI`
- No blocked commands: `rm`, `del`, `kill`, `sudo`, `&&`, `||`
- No secrets in git history — `.env` is gitignored; use `.env.example`
- `AGENTS.md` must stay under 200 lines (CI enforced)

Security issues: stop immediately, open a `critical` GitHub Issue, log to `issues.json`.
See `docs/governance.md` for OWASP Agentic Top 10 and full escalation rules.

---

## Orchestration

The **orchestrator** reads swarm state and assigns work by cost tier. It never writes implementation code. Use `@assign-agent` / `/assign-agent` for the full protocol. See `harness/orchestrator/prompt.md`.

Subagent delegation: `@delegate-subagent` / `/delegate-subagent` — creates git worktree + BRIEF.md. See `harness/orchestrator/assignments/` for active briefs.

---

## Skills

| Skill | Invocation | Purpose | Tier |
| ----- | ---------- | ------- | ---- |
| `session-start` | `@session-start` / `/session-start` | Orient session, register in agents.json | T2 |
| `session-end` | `@session-end` / `/session-end` | Test → verification.md → commit → handoff | T2 |
| `implement-feature` | `@implement-feature` | Spec-driven implementation | T2 |
| `new-feature` | `@new-feature` | Scaffold feature + spec files | T2 |
| `run-tests` | `@run-tests` | Narrowest-scope test run | T2/T3 |
| `create-issue` | `@create-issue` | Log to issues.json + GitHub | T3 |
| `delegate-subagent` | `@delegate-subagent` | Spawn subagent in worktree | T1 |
| `entropy-check` | `@entropy-check` | Find drift and dead code | T3 |
| `write-adr` | `@write-adr` | Record architecture decision | T1 |
| `assign-agent` | `@assign-agent` | **Orchestrator only** — assign from backlog | T1 |

---

## MCP Servers

**Execution:** `filesystem` · `git` · `github` · `memory` · `playwright` · `fetch` · `sequential-thinking`

**Grounding** (query before any library call — prevents API hallucination):
`deepwiki` (`https://mcp.deepwiki.com/mcp`) · `context7` (`https://mcp.context7.com/mcp`)

**Sandboxed shell:** `.vscode/pty-mcp-server.yaml` — blocklist (`rm`, `del`, `kill`, `sudo`, etc.) enforced.

MCP config key name varies by provider: `mcpServers` (Claude Code, Cursor, Gemini, Roo) · `servers` (VS Code/Copilot) · `context_servers` (Zed) · `mcp` (OpenCode).

---

## PR Instructions

Branch: `feat/<id>-<short-description>`. Before opening a PR:

- `test_command` exits 0 and `verification.md` exists
- `features.json` status is `"passing"`
- No open `critical` issues in `issues.json`
- `claude-progress.txt` updated
- GitHub Issues updated or closed
