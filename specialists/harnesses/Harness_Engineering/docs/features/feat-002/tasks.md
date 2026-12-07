# feat-002 — Implementation Tasks

**Feature name:** Session coding agent

Tasks are ordered by dependency. Implement top to bottom. Check each box after
committing the code for that task.

---

- [x] **Task 1:** Write `skills/session-start.skill.md` with all "Get Bearing" steps from AGENTS.md
  - Commit: `feat(feat-002): session-start skill`
  - Test: Skill file exists, YAML frontmatter parses, steps match AGENTS.md

- [x] **Task 2:** Write `skills/session-end.skill.md` with test → verify → commit → handoff steps
  - Commit: `feat(feat-002): session-end skill`
  - Test: Skill file exists, YAML frontmatter parses, covers all 8 steps

- [x] **Task 3:** Write `harness/session/prompt.md` system prompt for cold-start coding agents
  - Commit: `feat(feat-002): session agent system prompt`
  - Test: Prompt references AGENTS.md, features.json, session skills

- [x] **Task 4:** Write remaining session-level skills (`implement-feature`, `new-feature`, `run-tests`, `create-issue`)
  - Commit: `feat(feat-002): session-level skills`
  - Test: All skill files exist with valid YAML frontmatter

- [ ] **Task 5 — Integration test:** Run `bash tests/test_session_agent.sh`. Must exit 0.
  - Commit: `feat(feat-002): integration test passing`

- [ ] **Task 6 — Verification:** Write `docs/features/feat-002/verification.md` with evidence.
  - Commit: `feat(feat-002): add verification evidence`

---

*Keep tasks atomic — one logical change per commit.*
*If a task is unexpectedly complex, split it and update this file before continuing.*
