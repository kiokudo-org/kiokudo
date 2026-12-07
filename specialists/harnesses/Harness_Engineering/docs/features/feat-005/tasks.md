# feat-005 — Implementation Tasks

**Feature name:** CI structural layer tests

Tasks are ordered by dependency. Implement top to bottom. Check each box after
committing the code for that task.

---

- [x] **Task 1:** Write `tests/test_layer_constraints.sh` with import scanning logic for Python and TypeScript
  - Commit: `feat(feat-005): layer constraint test script`
  - Test: Script runs without errors on empty src/ directory

- [x] **Task 2:** Write `src/README.md` documenting the layer order and how to add a new layer
  - Commit: `feat(feat-005): src layer documentation`
  - Test: File exists and lists all 6 layers in order

- [x] **Task 3:** Add the `layer-order` CI job to `.github/workflows/harness-checks.yml`
  - Commit: `feat(feat-005): layer-order CI job`
  - Test: CI workflow YAML parses; job references test_layer_constraints.sh

- [ ] **Task 4:** Add a synthetic violation test fixture in `tests/fixtures/` that introduces an upward import
  - Commit: `feat(feat-005): synthetic violation fixture`
  - Test: `test_layer_constraints.sh tests/fixtures/` detects the violation

- [ ] **Task 5 — Integration test:** Run `bash tests/test_layer_constraints.sh`. Must exit 0.
  - Commit: `feat(feat-005): integration test passing`

- [ ] **Task 6 — Verification:** Write `docs/features/feat-005/verification.md` with evidence.
  - Commit: `feat(feat-005): add verification evidence`

---

*Keep tasks atomic — one logical change per commit.*
*If a task is unexpectedly complex, split it and update this file before continuing.*
