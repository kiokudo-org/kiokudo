---
name: run-tests
description: Run the narrowest possible test scope for the current feature, using at most 3 attempts before opening a blocker issue.
tier: T3
allowed-tools:
  - bash
  - read_file
  - github
---

# Skill: run-tests

## Purpose
Run the narrowest possible test set that covers your changes. Never run the full suite when a focused command exists.

## Invocation
- Claude Code: `/run-tests`
- All others: `@run-tests`

## Decision tree

```text
Did you change a single function / class?
  → pytest tests/test_<module>.py -k "<function_name>"

Did you change a whole module?
  → pytest tests/test_<module>.py

Did you change cross-module logic or interfaces?
  → pytest tests/ -k "<feature_id>"

Did you fix a bug reported in issues.json?
  → run the reproduction steps first, then run the targeted test

Is this a final verification before marking a feature "passing"?
  → run the feature's test_command from features.json exactly
```

## Steps

1. Identify the narrowest test scope for the change just made.
2. Run the focused command. Record exit code and any failure output.
3. If failing: read the error, fix the root cause, re-run. Max 3 attempts.
4. After 3 failed attempts: open a blocker issue (`@create-issue`) and stop.
5. If passing: confirm the feature's full `test_command` also passes before marking `"passing"`.
6. Run the linter: `<linter_command> <changed_files>`. Fix all violations.

## Never do

- `pytest` with no arguments during feature implementation (runs everything)
- `npm run build` / `next build` in a dev session (corrupts HMR)
- Skip linting after moving files or modifying imports

## Validation
Tests are complete when:
- Focused tests pass
- Full `test_command` from `features.json` exits 0
- Linter exits 0 on all modified files
