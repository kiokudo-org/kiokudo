# feat-NNN — Requirements

**Feature name:** [Name]
**Priority:** [1–N]
**Status:** failing

## Acceptance criteria

A feature is `"passing"` when all of the following are true:

- [ ] AC-1: [Specific, testable criterion]
- [ ] AC-2: [Specific, testable criterion]
- [ ] AC-3: [Specific, testable criterion]

## Out of scope

List explicitly what this feature does NOT include, to prevent scope creep:

- [Not in scope item]

## Non-functional requirements

These must be addressed during implementation — not deferred. Agents that skip NFRs will have the feature rejected at entropy check.

### Performance

- [ ] [Specific metric, e.g. "completes in < 500 ms under normal load" or "N/A — no user-facing latency"]

### Security

- [ ] No credentials, tokens, or PII in any committed file or log output
- [ ] No shell injection surface (no raw string interpolation into shell commands)
- [ ] [Any additional security constraint, or "N/A"]

### Observability

- [ ] Key state transitions produce a log line or progress entry
- [ ] Errors are caught and produce a structured message (not a raw stack trace)
- [ ] [Any additional observability requirement, or "N/A"]

## Test command

```bash
# This exact command must exit 0 for the feature to be marked passing
<test_command>
```

## Definition of done

- [ ] All acceptance criteria checked
- [ ] `test_command` exits 0
- [ ] `docs/features/feat-NNN/verification.md` contains evidence (log output or screenshot path)
- [ ] Code committed with `feat(feat-NNN): ...` messages
- [ ] `claude-progress.txt` updated
