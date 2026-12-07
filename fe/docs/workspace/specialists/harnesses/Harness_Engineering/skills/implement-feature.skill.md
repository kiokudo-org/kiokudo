---
name: implement-feature
description: Implement a spec-driven feature by reading requirements/design/tasks, building task-by-task, and producing a verification.md artifact.
tier: T2
allowed-tools:
  - bash
  - read_file
  - write_file
  - git_commit
  - git_diff
---

# Skill: implement-feature

## Purpose
Implement exactly one feature from specification through to a passing test, following the spec-driven pipeline.

## Invocation
- Claude Code: `/implement-feature`
- All others: `@implement-feature`

## Preconditions
- `session-start` has been run and a feature is identified
- `docs/features/<id>/` contains at minimum `requirements.md` and `design.md`

## Steps

### Stage 1 — Verify spec completeness
Read `docs/features/<id>/` and confirm these files exist:

| File | Required content |
| ---- | ---------------- |
| `requirements.md` | Acceptance criteria as a checklist |
| `design.md` | Architecture decision, data flow, interfaces |
| `tasks.md` | Ordered implementation tasks with checkboxes |

If any file is missing, write it before touching code.

### Stage 2 — Implement task by task
For each unchecked task in `tasks.md`:
1. Write the code.
2. Run the test command: `<feature.test_command>`.
3. If failing, fix before moving to the next task.
4. Check the task off in `tasks.md`.
5. Make an atomic commit per task.

### Stage 3 — Verify
1. Run the full test suite.
2. Run the linter.
3. Confirm all acceptance criteria in `requirements.md` are met.
4. Take an observation (screenshot / log snippet) as evidence and write it to `docs/features/<id>/verification.md`.

### Stage 4 — Hand off
Run `@session-end` / `/session-end`.

## Constraints
- Implement tasks in the order listed in `tasks.md` — do not reorder without updating the file.
- Each commit message must reference the feature id: `feat(<id>): ...`
- Do not implement any work outside the current feature's spec.

## Validation
Feature is done when:
- `test_command` exits 0
- All checkboxes in `tasks.md` are checked
- `verification.md` exists with evidence
