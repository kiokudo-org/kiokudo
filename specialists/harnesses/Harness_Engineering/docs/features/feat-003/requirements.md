# feat-003 — Requirements

**Feature name:** Entropy / cleanup agent
**Priority:** 3
**Status:** failing

## Acceptance criteria

A feature is `"passing"` when all of the following are true:

- [ ] AC-1: `skills/entropy-check.skill.md` produces a structured report of: dead cross-references, TODO/FIXME markers in `src/`, passing features missing `verification.md`, and stalled agents
- [ ] AC-2: `harness/entropy/prompt.md` system prompt is sufficient for a T3 (fast) agent to run the full entropy scan autonomously
- [ ] AC-3: The entropy agent opens a GitHub Issue for each finding via the `create-issue` skill
- [ ] AC-4: `.github/workflows/entropy-agent.yml` runs on the weekly cron schedule and logs its findings

## Out of scope

- Fixing the issues found during an entropy scan — the entropy agent only reports
- Code refactoring — entropy agent must not modify implementation files

## Non-functional requirements

### Performance

- [ ] Full entropy scan completes in < 60 seconds on a repo with ≤ 200 files

### Security

- [ ] Entropy agent uses T3 (fast) model — no architecture-level decisions
- [ ] No shell injection in scan scripts

### Observability

- [ ] Entropy report printed to stdout in structured format; each finding on its own line
- [ ] Exit code 0 if no critical findings; exit code 1 if any critical findings

## Test command

```bash
bash tests/test_entropy_agent.sh
```

## Definition of done

- [ ] All acceptance criteria checked
- [ ] `test_command` exits 0
- [ ] `docs/features/feat-003/verification.md` contains evidence
- [ ] Code committed with `feat(feat-003): ...` messages
- [ ] `claude-progress.txt` updated
