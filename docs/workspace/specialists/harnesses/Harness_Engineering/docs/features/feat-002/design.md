# feat-002 — Design

**Feature name:** Session coding agent

## Architecture decision

The session coding agent is defined by a system prompt (`harness/session/prompt.md`) plus two bookend skills (`session-start` and `session-end`). This three-file structure ensures any provider can run a complete session without provider-specific logic. The system prompt provides context; the skills provide step-by-step procedures.

See [ADR-001: Provider-agnostic harness](../../decisions/001-provider-agnostic-harness.md) for the multi-provider design rationale.

## Data flow

```text
Session start:
  session-start.skill.md
    → bash init.sh
    → read claude-progress.txt, features.json, issues.json, agents.json
    → write agents.json (register self)
    → write features.json (mark in_progress)

Implementation phase:
  harness/session/prompt.md guides the agent through:
    → read requirements.md → design.md → tasks.md
    → implement code in src/
    → run tests per task

Session end:
  session-end.skill.md
    → run test_command
    → write verification.md
    → update features.json, agents.json
    → append claude-progress.txt
    → git commit
```

## Key interfaces

```text
session-start.skill.md     # 9-step orientation procedure
session-end.skill.md       # 8-step clean-shutdown procedure
harness/session/prompt.md  # System prompt for the coding agent
```

## Layer placement

This feature operates at the **Cognitive** layer — it defines agent behaviour, not application code.

- **Defines types in:** (none — markdown skill files)
- **Reads from:** Config (state files), Runtime (git)
- **Writes to:** Config (state files)

No layer violations.

## External dependencies

| Dependency | Version | Purpose |
| ---------- | ------- | ------- |
| (none) | — | Pure markdown; no runtime dependencies |

## Open questions

(none — design is settled)
