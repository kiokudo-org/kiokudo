# Project Constitution

The constitution defines what this project is, what it values, and what it must never become. It is loaded by the initializer agent on first session and referenced by the orchestrator before making any architectural decision.

**Updated only via `@write-adr` / `/write-adr`.** Changes to this document require an ADR entry in `docs/decisions/`.

---

## Identity

This is a **provider-agnostic harness template** for long-running, multi-agent AI coding projects. Its output is not software features — it is the scaffold that allows software features to be built reliably, by any combination of AI agents, across any number of sessions.

**Primary users:**
1. AI agents that read `AGENTS.md` and execute skill files
2. Human engineers who oversee and resume agent sessions
3. Projects that fork this template and adapt `features.json` to their domain

---

## Values (non-negotiable)

### 1. Mechanical over verbal

Rules that can be verified by CI must be verified by CI. A principle written only in a markdown file is advisory. A principle enforced by a failing CI job is mandatory.

### 2. Provider neutrality

No instruction, skill, or configuration may work correctly on only one provider. If a feature requires a provider-specific mechanism, it must have a provider-agnostic fallback. `AGENTS.md` is the universal spec; provider files are addenda only.

### 3. Least cost, least privilege

- Least cost: use the cheapest agent tier that can complete the task (T3 Fast by default; T2 Standard for implementation; T1 Heavy only for architecture)
- Least privilege: each agent session has access to exactly the tools its assigned skill declares in `allowed-tools`

### 4. Append, don't rewrite

State files (`claude-progress.txt`, `issues.json`, `agents.json`) are append-or-update, never overwritten from scratch. History is evidence. Evidence is recoverable from a clean git history. `git log` is the audit trail.

### 5. Every session leaves the codebase better

A session that does nothing is better than a session that commits broken code. If a feature cannot be marked `"passing"`, the session must end with the state exactly documented — `NEXT`, `NOTES`, and a blocker issue.

---

## Architecture non-negotiables

These are invariants. They cannot be changed by an individual agent session without an ADR.

| Invariant | Enforcement |
| --------- | ----------- |
| `src/` layers never import upward | CI `layer-order` job (fails PR) |
| No secrets in git history | `.gitignore` + `.env.example` pattern |
| `AGENTS.md` under 200 lines | CI lint step (fails PR) |
| Every `"passing"` feature has `verification.md` | CI `feature-specs` job |
| Every agent session produces a `claude-progress.txt` entry | Claude Code Stop hook |
| Agents never exceed their `allowed-tools` in skill files | YAML frontmatter declaration |

---

## What this project is not

- It is not a specific application — it is a template for any application
- It is not a single-provider tool — every decision must work across Claude Code, Copilot, Gemini CLI, Cursor, Roo, Cline, Windsurf, and others
- It is not a one-session project — it is designed to run for months across dozens of sessions and multiple swarm members
- It is not complete — the template evolves; features in `features.json` are the active improvement backlog

---

## Adapting this template to a new project

When forking:

1. Replace `features.json` with your project's actual feature backlog
2. Update this constitution's **Identity** section to reflect your project's domain
3. Keep all **Values** and **Architecture non-negotiables** intact unless you add an ADR explaining a justified exception
4. Replace seed `issues.json` entries with your project's initial issues
5. Update `README.md` with your project's name and purpose

The harness infrastructure (skills, CI, hooks, MCP configs) requires no modification — it works for any domain.
