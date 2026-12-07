# feat-001 — Implementation Tasks

**Feature name:** Harness initializer agent

Tasks are ordered by dependency. Implement top to bottom. Check each box after
committing the code for that task.

---

- [x] **Task 1:** Write `init.sh` with git sanity check, required-file validation, and colour-coded output
  - Commit: `feat(feat-001): init.sh bootstrap script`
  - Test: `bash init.sh` exits 0 on a clean repo

- [x] **Task 2:** Add feature registry parsing via embedded Python (with graceful fallback if python3 missing)
  - Commit: `feat(feat-001): feature registry parse in init.sh`
  - Test: `bash init.sh` prints feature count and next target

- [x] **Task 3:** Add agent manifest parsing with stalled-agent detection (heartbeat > 2 hours)
  - Commit: `feat(feat-001): stalled agent detection in init.sh`
  - Test: Insert a stale agent entry in agents.json; verify init.sh prints STALLED warning

- [x] **Task 4:** Write the initializer prompt (`harness/initializer/prompt.md`) for fresh-fork bootstrapping
  - Commit: `feat(feat-001): initializer agent system prompt`
  - Test: Read prompt.md; verify it covers features.json, agents.json, claude-progress.txt setup

- [ ] **Task 5 — Integration test:** Run `bash tests/test_initializer.sh`. Must exit 0.
  - Commit: `feat(feat-001): integration test passing`

- [ ] **Task 6 — Verification:** Write `docs/features/feat-001/verification.md` with evidence.
  - Commit: `feat(feat-001): add verification evidence`

---

*Keep tasks atomic — one logical change per commit.*
*If a task is unexpectedly complex, split it and update this file before continuing.*
