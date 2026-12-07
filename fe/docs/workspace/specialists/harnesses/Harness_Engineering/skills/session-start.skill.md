---
name: session-start
description: Orient a new agent session by loading swarm state, picking the highest-priority failing feature, and registering in agents.json before writing any code.
tier: T2
allowed-tools:
  - bash
  - read_file
  - write_file
  - git_status
  - git_log
---

# Skill: session-start

## Purpose
Orient a new agent session to the current project state in the minimum number of tool calls.

## Invocation
- Claude Code: `/session-start`
- All others: `@session-start`

## Steps

1. Run `bash init.sh` and read its output.
2. Read the last 30 lines of `claude-progress.txt`.
3. Read `features.json`. Identify the highest-priority feature where `status != "passing"`.
4. Read `issues.json`. Check for open `critical` or `high` issues — address those first.
5. Read `agents.json`. Confirm the target feature is unassigned (no active agent with heartbeat < 2 hours).
6. Read `docs/features/<id>/requirements.md` and `tasks.md` for that feature.
7. Run `git log --oneline -10`.
8. Confirm your plan in one sentence: *"I will implement [feature name] by [approach]."*
9. Register yourself in `agents.json` and mark the feature `"in_progress"` in `features.json` with `owner_session` set to the current ISO timestamp.

## Constraints
- Do not write any code during this skill. Orient only.
- If `init.sh` exits non-zero, stop and report the error.
- If two features are `"in_progress"`, resolve the conflict before picking new work.

## Validation
You are ready to work when you can answer:
- What is the current branch?
- What feature am I implementing?
- What does success look like (test command)?
