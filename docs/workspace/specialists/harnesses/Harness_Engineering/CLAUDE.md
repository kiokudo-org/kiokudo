# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

> **Note:** Claude Code does not natively read `AGENTS.md` (feature request [#6235](https://github.com/anthropics/claude-code/issues/6235)). The `@AGENTS.md` import above loads it explicitly. All other agents (Copilot, Gemini CLI, Cursor, Codex) read `AGENTS.md` natively.

---

## Project Purpose

**Harness Engineering** is a provider-agnostic template for building and running long-running agentic AI coding swarms. It coordinates multiple AI agents — across Claude Code, GitHub Copilot, Gemini CLI, Antigravity, and others — across multiple context windows, sessions, and providers.

> A harness is the tool shell that lets an AI agent affect the real world. If the model is the brain, the harness is the hands and feet.

---

## Governing Principles

These principles apply to **all agents on all providers**. They are rules, not suggestions.

### 1. What the Agent Can't See Doesn't Exist

All decisions, specs, and execution plans live **inside the repository**. If it matters, it is a file.

- Architecture decisions → `docs/decisions/`
- Feature specs → `docs/features/<id>/`
- Execution plans → `<task>.plan.md` alongside the code

### 2. Mechanical Enforcement Over Documentation

Written guidelines erode. Lock invariants into verifiable rules:

- CI fails on dependency layer violations: `Types → Config → Repo → Service → Runtime → UI`
- Linters run on every modified file — no exceptions
- Structural tests catch architectural drift before merge

### 3. One Feature at a Time

Every session targets exactly one feature from `features.json`. Agents that attempt more exhaust context mid-implementation and produce broken handoffs.

### 4. Maintain a Clean State Between Sessions

Every session ends with:

- All code committed with a descriptive message (no WIP on `main`)
- `claude-progress.txt` updated with what was done and what is next
- `features.json` updated with current `passing` / `failing` / `in_progress` status

The next agent — on any provider — must reach working state within its first 5 tool calls.

### 5. Ask What Capability Is Missing, Not Why the Agent Failed

When a task stalls: what tool, context, or guardrail is absent? Build it, then retry.

### 6. Give the Agent Eyes

Agents that cannot verify their own output loop on wrong assumptions:

- Browser automation (Playwright) for UI verification
- Log access for backend verification
- Snapshot/screenshot tools for visual confirmation

### 7. A Map, Not a Manual

`AGENTS.md` and this file are maps. They stay concise and point to deeper docs. Agents spend minimal tokens on orientation.

---

## Canonical Spec: AGENTS.md

`AGENTS.md` is the **single source of truth** for all agents. Governed by the Agentic AI Foundation (Linux Foundation).

**Natively supported by:** Copilot, Cursor, Codex, Aider, Antigravity, VS Code, Windsurf, Warp, Zed, opencode, Factory, Sourcegraph.

**Claude Code:** no native support ([feature request #6235](https://github.com/anthropics/claude-code/issues/6235)). Loaded via `@AGENTS.md` import at the top of this file.

**Gemini CLI:** reads `GEMINI.md` by default. AGENTS.md is added to `context.fileName` in `.gemini/settings.json`.

Subprojects can ship their own `AGENTS.md` — the nearest one in the directory tree takes precedence.

---

## Provider Configuration Map

| Provider | Reads AGENTS.md | Instructions config | MCP config | Skill syntax |
| -------- | --------------- | ------------------- | ---------- | ------------ |
| **Claude Code** | via `@AGENTS.md` import | `CLAUDE.md` | `.mcp.json` | `/skill-name` |
| **GitHub Copilot** | natively | `.github/copilot-instructions.md` | `.vscode/mcp.json` (key: `servers`) | `@skill-name` |
| **Gemini CLI** | via `contextFileName` | `.gemini/GEMINI.md` | `.gemini/settings.json` | `@skill-name` |
| **Cursor** | natively | `.cursor/rules/harness.mdc` | `.cursor/mcp.json` | `@skill-name` |
| **Roo Code** | natively | `.roo/rules/harness.md` | `.roo/mcp.json` | `@skill-name` |
| **Cline** | natively | `.clinerules` | VS Code globalStorage | `@skill-name` |
| **Windsurf** | natively | `.windsurf/rules/harness.md` | `~/.codeium/windsurf/mcp_config.json` | `@skill-name` |
| **OpenCode** | natively | `opencode.json` | `opencode.json` (key: `mcp`) | `@skill-name` |
| **Aider** | via `read:` | `.aider.conf.yml` | — | `@skill-name` |
| **Goose** | natively | `.goosehints` | `~/.config/goose/config.yaml` | `@skill-name` |
| **Zed** | natively | `.rules` | `.zed/settings.json` (key: `context_servers`) | `@skill-name` |
| **Warp** | natively | `.warp/agent-instructions.md` | UI-managed | `@skill-name` |
| **Antigravity** | natively | `AGENTS.md` | via AGENTS.md | `@skill-name` |
| **OpenAI Codex** | natively | `AGENTS.md` | — | `@skill-name` |

**Rule:** Universal instructions → `AGENTS.md`. Provider-specific → provider's own file only.

---

## Skill / Instruction File Conventions

Skills are small markdown files that teach agents how to perform specific tasks. Format is universal (Antigravity's SKILL.md spec, also compatible with Claude slash commands and Copilot instructions):

```markdown
# Skill: <name>

## Purpose
One sentence.

## Steps
1. ...
2. ...

## Validation
How to confirm success.
```

Invoke by provider:

- Claude Code: `/skill-name`
- Gemini CLI / Antigravity: `@skill-name` or natural language reference
- Copilot: `@skill-name` in chat
- Cursor: `@skill-name`

Skills live in `skills/` at the repo root. Provider symlinks point there.

---

## MCP Servers — Two Layers

Skills teach agents *how* to act. MCP servers give agents *tools* to act with. Both are required.

```text
Agent prompt
  → loads skill: session-start.skill.md     ← cognitive layer (what to do)
  → calls MCP:   git_status                 ← execution layer (actually does it)
  → calls MCP:   read_file(features.json)
  → loads skill: implement-feature.skill.md
  → calls MCP:   bash(pytest ...)           ← via PTY sandbox
  → calls MCP:   write_file(progress.txt)
```

**Core MCP servers in this harness:**

| Server | Tool examples | Config |
| ------ | ------------- | ------ |
| `filesystem` | `read_file`, `write_file`, `list_directory` | `.mcp.json` |
| `git` | `git_log`, `git_diff`, `git_commit`, `git_status` | `.mcp.json` |
| `memory` | `create_entities`, `search_nodes` — cross-session state | `.mcp.json` |
| `playwright` | `navigate`, `screenshot`, `click` — UI verification | `.mcp.json` |
| `fetch` | `fetch` — docs, APIs, reference pages | `.mcp.json` |
| `sequential-thinking` | `sequentialthinking` — externalised planning | `.mcp.json` |
| `pty-sandbox` | Sandboxed shell (blocklist enforced) | `.vscode/pty-mcp-server.yaml` |

**MCP config files by provider** (wire protocol is identical — only filenames and top-level key differ):

| Provider | File | Top-level key |
| -------- | ---- | ------------- |
| Claude Code | `.mcp.json` | `mcpServers` |
| VS Code / Copilot | `.vscode/mcp.json` | `servers` |
| Gemini CLI | `.gemini/settings.json` | `mcpServers` |
| Cursor | `.cursor/mcp.json` | `mcpServers` |

---

## Repository Structure

```text
AGENTS.md                        # Universal agent spec (all providers; < 200 lines CI enforced)
CLAUDE.md                        # Claude Code-specific (this file, imports AGENTS.md)
agents.json                      # Live swarm manifest — who is doing what
features.json                    # Feature registry with pass/fail status
issues.json                      # Bug/blocker registry (mirrors GitHub Issues)
claude-progress.txt              # Session handoff log (append-only)
init.sh                          # Environment bootstrap (run at session start)
llms.txt                         # Machine-readable index for agents landing cold
opencode.json                    # OpenCode config (mcp key)
.aider.conf.yml                  # Aider config (read: AGENTS.md)
.clinerules                      # Cline rules
.rules                           # Zed / universal fallback
.windsurfrules                   # Windsurf legacy single-file
.goosehints                      # Goose hints

skills/                          # Universal skill definitions (YAML frontmatter + steps)
  session-start.skill.md
  session-end.skill.md
  implement-feature.skill.md
  new-feature.skill.md
  run-tests.skill.md
  create-issue.skill.md
  delegate-subagent.skill.md
  entropy-check.skill.md
  write-adr.skill.md
  assign-agent.skill.md          # Orchestrator-only assignment workflow

schemas/                         # JSON Schema validation
  features.schema.json           # Validates features.json
  agents.schema.json             # Validates agents.json
  issues.schema.json             # Validates issues.json

docs/
  constitution.md                # Project identity, values, architecture invariants
  decisions/                     # Architecture decision records (ADRs)
    001-provider-agnostic-harness.md
    002-a2a-subagent-delegation.md
    003-spec-kit-alignment.md
    004-cost-tiered-model-selection.md
  features/<id>/                 # Spec pipeline: requirements.md, design.md, tasks.md, verification.md
  governance.md                  # Autonomy scope, OWASP top 10, guardrails
  project-structure.md           # Scaffold rules, naming conventions, secrets

harness/
  initializer/prompt.md          # First-session agent
  session/prompt.md              # Per-session coding agent
  entropy/prompt.md              # Weekly cleanup agent
  orchestrator/
    prompt.md                    # Orchestrator system prompt
    assignments/                 # Per-feature delegation briefs

.well-known/
  agent-card.json                # A2A agent card v0.3 (Google A2A / Linux Foundation protocol)

.mcp.json                        # Claude Code MCP servers (key: mcpServers)

.claude/
  settings.json                  # Claude Code hooks
  hooks/                         # pre_bash_guard.py, post_lint_check.py, stop_progress_check.py

.github/
  copilot-instructions.md        # Copilot baseline
  instructions/harness.instructions.md  # File-scoped Copilot instructions
  agents/harness-coding-agent.agent.md  # Copilot Coding Agent persona
  agentic-workflows/             # GitHub Agentic Workflows (Feb 2026 format)
    triage.md                    # Auto-label issues, link feat-NNN references
    pr-review.md                 # Validate PRs for spec compliance
    entropy.md                   # Weekly cron entropy scan
  workflows/
    harness-checks.yml           # CI: structural integrity, schema validation, layer order
    entropy-agent.yml            # Scheduled weekly entropy scan
    agentic-code-review.yml      # PR validation (feature ref, issues, progress log)

.gemini/
  GEMINI.md                      # Gemini CLI instructions
  settings.json                  # contextFileName (reads AGENTS.md) + mcpServers

.cursor/
  rules/harness.mdc              # Cursor rules (alwaysApply: true)
  mcp.json                       # Cursor MCP servers (key: mcpServers)

.roo/
  rules/harness.md               # Roo Code rules
  mcp.json                       # Roo Code MCP servers

.windsurf/
  rules/harness.md               # Windsurf Wave 8+ rules

.warp/
  agent-instructions.md          # Warp AI agent panel instructions

.zed/
  settings.json                  # Zed MCP config (key: context_servers ← different!)

.vscode/
  mcp.json                       # VS Code / Copilot MCP servers (key: "servers" ← different!)
  pty-mcp-server.yaml            # PTY sandbox config (shell blocklist)

tests/
  test_initializer.sh            # feat-001: validates harness structural files
  test_session_agent.sh          # feat-002: validates session state and skills
  test_entropy_agent.sh          # feat-003: validates entropy agent preconditions
  test_pty_tools.sh              # feat-004: validates PTY sandbox config and hooks
  test_layer_constraints.sh      # feat-005: validates src/ layer dependency order
```

---

## Session Startup Protocol

Run before writing any code:

1. Run `init.sh` — verifies environment baseline
2. Read `claude-progress.txt` (last 50 lines) — current state
3. Read `features.json` — find highest-priority `"failing"` feature
4. `git status` — confirm clean working tree
5. Confirm exactly one feature is in scope

---

## Spec-Driven Feature Flow

```text
Requirements → Design → Tasks → Implementation → Verification
```

Each stage produces a file under `docs/features/<id>/`. Agents must not skip stages — if a spec file is missing, write it before writing code.

---

## Parallel Agent Isolation

Each agent working concurrently gets its own git worktree:

```bash
git worktree add .worktrees/feat-001 -b feat/feat-001
```

Worktrees merge to `main` only after `features.json` marks the feature `"passing"`.

---

## Hook-Based Quality Gates

Hooks enforce gates without agent intervention. Standard gates for Claude Code (`.claude/settings.json`):

- **PreToolUse (Bash):** Reject PTY-blocklisted commands before execution
- **PostToolUse (Edit/Write):** Run linter on modified files; block on violations
- **Stop:** Verify `claude-progress.txt` was updated before session ends

GitHub Copilot supports custom hooks (`sessionStart`, `sessionEnd`, `userPromptSubmitted`) — configure via `.github/copilot-instructions.md`.

---

## PTY MCP Server Sandbox

Agents shell access goes exclusively through `.vscode/pty-mcp-server.yaml`.

**Blocked commands:** `del`, `erase`, `rmdir`, `rm`, `format`, `kill`, `taskkill`, `su`, `sudo`, `restart`, `reboot`, `shutdown`

**Blocked sequences:** `&&`, `||`, `..`

**Timeout:** 1 second per command. Background long-running processes.

New tools in `pty-mcp-server/tools/` must not circumvent this blocklist.

---

## Agent Roles

| Agent | Tier | Trigger | Responsibility |
| ----- | ---- | ------- | -------------- |
| **Initializer** | T1 | First session only | Creates `features.json`, `claude-progress.txt`, `init.sh`, scaffold |
| **Orchestrator** | T1 | On demand / scheduled | Reads swarm state, assigns features, detects stalls |
| **Coding Agent** | T2 | Per assignment | Implements one feature, commits, updates progress |
| **Entropy Agent** | T3 | Scheduled weekly | Finds doc drift, linter violations, dead code |

See `harness/*/prompt.md` for each agent's full system prompt.

---

## Multi-Agent Orchestration

The orchestrator is the traffic controller of the swarm. It never writes implementation code.

**Cost tier routing** (see `docs/decisions/004-cost-tiered-model-selection.md`):

| Tier | Models | Use for |
| ---- | ------ | ------- |
| **T1 Heavy** | Claude Opus 4.6, Gemini 2.5 Pro | Orchestration, ADRs, architecture, complex debug |
| **T2 Standard** | Claude Sonnet 4.6, GPT-4o, Gemini Flash | Normal implementation, tests, refactoring |
| **T3 Fast** | Claude Haiku 4.5, Kimi 2.5, Grok fast, GPT-4o-mini | Search, grounding, linting, entropy scan |

**Agent manifest** — `agents.json`:

Every agent registers at session start and deregisters at session end. The orchestrator reads this to prevent feature collision and detect stalls (heartbeat > 2 hours = stalled).

**Orchestrator workflow:**

1. Read `features.json` + `issues.json` + `agents.json` + `claude-progress.txt`
2. Select the highest-priority unassigned feature
3. Route to the appropriate tier based on task complexity
4. Write assignment brief to `harness/orchestrator/assignments/<feat-id>.md`
5. Update `agents.json` and log in `claude-progress.txt`

Use `/assign-agent` for the full orchestrator protocol.

---

## Feature Registry (`features.json`)

```json
{
  "features": [
    {
      "id": "feat-001",
      "name": "PTY session manager",
      "status": "failing",
      "priority": 1,
      "spec": "docs/features/feat-001/",
      "test_command": "pytest tests/test_pty_session.py"
    }
  ]
}
```

Status values: `"failing"` | `"passing"` | `"in_progress"`

---

## Git Identity

```ini
user.name  = ArtemisAI
user.email = daniel@artemis-ai.ca
```

Remote: `https://github.com/ArtemisAI/Harness_Engineering.git`

---

## References

- [AGENTS.md Specification — Agentic AI Foundation](https://agents.md/)
- [How to Write a Great AGENTS.md — GitHub Blog](https://github.blog/ai-and-ml/github-copilot/how-to-write-a-great-agents-md-lessons-from-over-2500-repositories/)
- [Anthropic: Effective Harnesses for Long-Running Agents](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)
- [OpenAI: Harness Engineering](https://openai.com/index/harness-engineering/)
- [Martin Fowler: Harness Engineering](https://martinfowler.com/articles/exploring-gen-ai/harness-engineering.html)
- [A2A Protocol — Agent-to-Agent Interoperability](https://a2a-protocol.org/)
- [GitHub spec-kit — Spec-Driven Development](https://github.com/github/spec-kit)
- [GitHub: Awesome Copilot](https://github.com/github/awesome-copilot)
- [Antigravity: Awesome Skills](https://github.com/sickn33/antigravity-awesome-skills)
- [Awesome Claude Code](https://github.com/hesreallyhim/awesome-claude-code)
