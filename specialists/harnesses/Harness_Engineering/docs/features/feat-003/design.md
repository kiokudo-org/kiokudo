# feat-003 — Design

**Feature name:** Entropy / cleanup agent

## Architecture decision

The entropy agent is a T3 (fast, cheap) agent that runs on a weekly cron via GitHub Actions. It scans for documentation drift, dead cross-references, stale features, and layer violations. It reports findings as GitHub Issues via the `create-issue` skill but never fixes them — that is left to a coding agent.

This separation (detect vs. fix) follows the principle of least privilege: a T3 model should not make architectural changes.

See [ADR-004: Cost-tiered model selection](../../decisions/004-cost-tiered-model-selection.md) for tier routing rules.

## Data flow

```text
entropy-check.skill.md
  → read features.json, issues.json, agents.json, claude-progress.txt
  → run tests/test_layer_constraints.sh
  → scan docs/ for broken cross-references
  → scan src/ for dead imports and TODO markers
  → for each finding: call create-issue skill
  → append ENTROPY RUN entry to claude-progress.txt
  → git commit
```

## Key interfaces

```text
entropy-check.skill.md          # 7-step scan procedure
harness/entropy/prompt.md       # System prompt for the entropy agent
.github/workflows/entropy-agent.yml  # Weekly cron trigger
```

## Layer placement

This feature operates at the **Cognitive** layer (skill + prompt) and **CI** layer (workflow).

- **Defines types in:** (none)
- **Reads from:** All state files, src/, docs/
- **Writes to:** issues.json, claude-progress.txt, GitHub Issues

No layer violations: entropy agent is read-heavy with minimal writes.

## External dependencies

| Dependency | Version | Purpose |
| ---------- | ------- | ------- |
| (none) | — | Pure markdown + YAML workflow |

## Open questions

(none — design is settled)
