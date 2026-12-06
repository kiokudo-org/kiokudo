# feat-002 — Requirements

**Feature name:** Session coding agent
**Priority:** 2
**Status:** failing

## Acceptance criteria

A feature is `"passing"` when all of the following are true:

- [ ] AC-1: `skills/session-start.skill.md` guides the agent through all 7 "Get Bearing" steps without ambiguity
- [ ] AC-2: `skills/session-end.skill.md` produces a clean handoff: committed code, updated `features.json`, `agents.json`, and a new `claude-progress.txt` entry
- [ ] AC-3: `harness/session/prompt.md` system prompt provides sufficient context for a cold-start agent to implement one feature without human intervention
- [ ] AC-4: `agents.json` is correctly updated at session start (register) and session end (deregister) by following the skill

## Out of scope

- Orchestrator assignment logic — handled by `feat-001` / `assign-agent` skill
- Multi-session parallelism — addressed by `delegate-subagent` skill

## Non-functional requirements

### Performance

- [ ] Session start sequence (init.sh + state reads) completes in < 10 seconds

### Security

- [ ] Session end commit never includes secrets (hook `pre_bash_guard.py` enforced)
- [ ] No shell injection in any skill step

### Observability

- [ ] `claude-progress.txt` entry format is machine-parseable (starts with `--- SESSION`)
- [ ] Every skill step that modifies a state file logs the change

## Test command

```bash
bash tests/test_session_agent.sh
```

## Definition of done

- [ ] All acceptance criteria checked
- [ ] `test_command` exits 0
- [ ] `docs/features/feat-002/verification.md` contains evidence
- [ ] Code committed with `feat(feat-002): ...` messages
- [ ] `claude-progress.txt` updated
