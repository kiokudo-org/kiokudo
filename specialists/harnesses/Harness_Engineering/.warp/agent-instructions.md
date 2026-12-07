# Harness Engineering — Warp Agent Instructions

Read AGENTS.md first — it is the universal spec for this project.

## Session start

Run `bash init.sh` before any other action. Then follow the "Get Bearing" sequence in AGENTS.md.

## Skills

Invoke skills by typing `@<skill-name>` in the Warp AI panel:

- `@session-start` — orient the session (always first)
- `@session-end` — clean handoff (always last)
- `@implement-feature` — spec-driven implementation
- `@new-feature` — scaffold a new feature
- `@run-tests` — focused test run
- `@create-issue` — log bug or blocker
- `@delegate-subagent` — spawn a subagent in a worktree
- `@entropy-check` — cleanup scan
- `@write-adr` — record architecture decision
- `@assign-agent` — orchestrator-only: assign from backlog

## Constraints

- One feature per session
- No WIP commits on `main`
- Update `agents.json` at session start and end
- Layer order: Types → Config → Repo → Service → Runtime → UI
