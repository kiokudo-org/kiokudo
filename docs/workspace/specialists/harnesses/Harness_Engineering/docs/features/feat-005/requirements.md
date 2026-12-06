# feat-005 — Requirements

**Feature name:** CI structural layer tests
**Priority:** 5
**Status:** failing

## Acceptance criteria

A feature is `"passing"` when all of the following are true:

- [ ] AC-1: `tests/test_layer_constraints.sh` exits 0 and verifies the `src/` layer dependency order: `Types → Config → Repo → Service → Runtime → UI`
- [ ] AC-2: CI job `layer-order` in `harness-checks.yml` runs `test_layer_constraints.sh` and fails the PR if any upward import is detected
- [ ] AC-3: The test script detects at least one synthetic violation when a test fixture introduces an upward import
- [ ] AC-4: `src/README.md` documents the layer order and explains how to add a new layer correctly

## Out of scope

- Implementing `src/` application code — this feature only validates layer constraints
- Linting or formatting checks — those are handled by `post_lint_check.py` hook

## Non-functional requirements

### Performance

- [ ] Layer constraint check completes in < 10 seconds

### Security

- [ ] No shell injection in test scripts (variables quoted throughout)

### Observability

- [ ] Test script prints `PASS: layer-order` or `FAIL: <file> imports upward from <layer>`
- [ ] CI step output is machine-readable for future tooling

## Test command

```bash
bash tests/test_layer_constraints.sh
```

## Definition of done

- [ ] All acceptance criteria checked
- [ ] `test_command` exits 0
- [ ] `docs/features/feat-005/verification.md` contains evidence
- [ ] Code committed with `feat(feat-005): ...` messages
- [ ] `claude-progress.txt` updated
