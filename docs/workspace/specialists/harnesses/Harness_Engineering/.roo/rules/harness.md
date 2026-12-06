# Harness Engineering — Roo Code Rules

Read `AGENTS.md` at the project root first. This file extends it for Roo Code.

## Session protocol
1. `bash init.sh` — verify environment
2. Read `claude-progress.txt` (last 30 lines) and `features.json`
3. Check `agents.json` — mark yourself active on the assigned feature
4. Implement exactly one feature; update `agents.json` heartbeat every session

## Skills
Use `@skill-name` in chat. Skills in `skills/*.skill.md`:
`@session-start` `@session-end` `@implement-feature` `@new-feature` `@run-tests`
`@create-issue` `@delegate-subagent` `@entropy-check` `@write-adr` `@assign-agent`

## Constraints
- No WIP on `main`. Layer order: `Types → Config → Repo → Service → Runtime → UI`
- Blocked commands: `rm`, `del`, `rmdir`, `kill`, `sudo`, `&&`, `||`
- Update `agents.json` and `claude-progress.txt` at session end
