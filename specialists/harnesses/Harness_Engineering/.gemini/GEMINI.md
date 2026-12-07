# GEMINI.md — Harness Engineering

Gemini CLI configuration. Read `AGENTS.md` for the full universal spec.

## Session startup

```bash
bash init.sh
```

Then follow the full "Get Bearing" sequence from AGENTS.md:

1. Read `claude-progress.txt` (last 30 lines)
2. Read `features.json` — pick highest-priority failing feature
3. Read `issues.json` — address critical/high issues first
4. Read `agents.json` — confirm target feature is unassigned; register yourself
5. State your plan in one sentence before writing code

## Skills

Skills are in `skills/*.skill.md`. Reference with `@skill-name` in prompts:
`@session-start`, `@session-end`, `@implement-feature`, `@new-feature`, `@run-tests`,
`@create-issue`, `@delegate-subagent`, `@entropy-check`, `@write-adr`, `@assign-agent`

## MCP servers

Grounding servers (query before any library call):

- `deepwiki` — Q&A about any public GitHub repository
- `context7` — Current library docs, indexed daily

Execution servers: `filesystem`, `git`, `github`, `memory`, `playwright`, `fetch`, `sequential-thinking`

## Key constraints

- One feature per session (from `features.json`, highest priority `"failing"`)
- Update `agents.json` at session start (register) and session end (deregister)
- Update `claude-progress.txt` before ending the session
- Never use blocked shell commands: `rm`, `del`, `kill`, `sudo`, `&&`, `||`
- Dependency layer order: `Types → Config → Repo → Service → Runtime → UI`

## Commit format

```text
feat(<id>): <description>
fix(<id>): <description>
chore(entropy): <description>
docs(adr): <NNN> <title>
```
