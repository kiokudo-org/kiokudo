# feat-003 — Implementation Tasks

**Feature name:** Entropy / cleanup agent

Tasks are ordered by dependency. Implement top to bottom. Check each box after
committing the code for that task.

---

- [x] **Task 1:** Write `skills/entropy-check.skill.md` with the 7-step scan procedure
  - Commit: `feat(feat-003): entropy-check skill`
  - Test: Skill file exists with valid YAML frontmatter and covers all scan categories

- [x] **Task 2:** Write `harness/entropy/prompt.md` system prompt for T3 entropy agents
  - Commit: `feat(feat-003): entropy agent system prompt`
  - Test: Prompt references entropy-check skill, create-issue skill, and T3 tier constraints

- [x] **Task 3:** Write `.github/workflows/entropy-agent.yml` with weekly cron schedule
  - Commit: `feat(feat-003): entropy workflow`
  - Test: Workflow YAML parses; cron schedule is present

- [x] **Task 4:** Write `.github/agentic-workflows/entropy.md` agentic workflow definition
  - Commit: `feat(feat-003): entropy agentic workflow`
  - Test: File exists with valid YAML frontmatter, `on:` trigger, `safe-outputs:` structure

- [ ] **Task 5 — Integration test:** Run `bash tests/test_entropy_agent.sh`. Must exit 0.
  - Commit: `feat(feat-003): integration test passing`

- [ ] **Task 6 — Verification:** Write `docs/features/feat-003/verification.md` with evidence.
  - Commit: `feat(feat-003): add verification evidence`

---

*Keep tasks atomic — one logical change per commit.*
*If a task is unexpectedly complex, split it and update this file before continuing.*
