# feat-001 — Requirements

**Feature name:** Harness initializer agent
**Priority:** 1
**Status:** failing

## Acceptance criteria

A feature is `"passing"` when all of the following are true:

- [ ] AC-1: `init.sh` exits 0 on a clean repo; prints environment summary, feature registry, and swarm state
- [ ] AC-2: `init.sh` detects stalled agents (heartbeat > 2 hours) and prints a warning
- [ ] AC-3: `init.sh` verifies all required harness files are present; exits non-zero if any are missing
- [ ] AC-4: The initializer prompt (`harness/initializer/prompt.md`) correctly bootstraps `features.json`, `agents.json`, and `claude-progress.txt` on a fresh fork

## Out of scope

- Writing implementation code for any feature — the initializer only scaffolds state files
- Modifying `docs/constitution.md` — that is an ADR-gated operation

## Non-functional requirements

### Performance

- [ ] `init.sh` completes in < 5 seconds on a standard development machine

### Security

- [ ] No credentials, tokens, or PII in any committed file or log output
- [ ] No shell injection surface in `init.sh` (no raw variable interpolation into eval)

### Observability

- [ ] `init.sh` prints a structured summary: environment OK / FAIL, feature count, active agents, stalled agents
- [ ] Errors produce a clear `FAIL: <reason>` line and non-zero exit code

## Test command

```bash
bash tests/test_initializer.sh
```

## Definition of done

- [ ] All acceptance criteria checked
- [ ] `test_command` exits 0
- [ ] `docs/features/feat-001/verification.md` contains evidence
- [ ] Code committed with `feat(feat-001): ...` messages
- [ ] `claude-progress.txt` updated
