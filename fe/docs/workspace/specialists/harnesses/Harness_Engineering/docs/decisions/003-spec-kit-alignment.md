# 003. Alignment with spec-kit specification-driven methodology

**Date:** 2026-02-28
**Status:** Accepted

## Context

GitHub's spec-kit (github/spec-kit) implements Spec-Driven Development — a methodology
that makes specifications executable before any code is written. It uses constitution
files, spec documents, technical plans, and task lists. It supports 20+ platforms
including Claude Code, Copilot, Cursor, and Windsurf via slash commands
(`/speckit.specify`, `/speckit.plan`, `/speckit.implement`).

Our harness independently arrived at the same pattern: `docs/features/<id>/` contains
`requirements.md`, `design.md`, and `tasks.md` — mapping directly to spec-kit's
specification → plan → tasks pipeline.

## Decision

This harness is **spec-kit compatible**. Projects adopting the harness may optionally
install spec-kit to get its CLI tooling and slash commands:

```bash
uvx specify init
```

spec-kit's `.speckit/` directory (constitution + specification artifacts) should be
treated as an additional source of truth alongside `docs/features/`. When both exist:

- spec-kit's **constitution** = our `docs/decisions/` (governing principles)
- spec-kit's **specification** = our `docs/features/<id>/requirements.md`
- spec-kit's **plan** = our `docs/features/<id>/design.md` + `tasks.md`
- spec-kit's **tasks** = our `features.json` entries

## Consequences

**Positive:**

- Users familiar with spec-kit can adopt this harness immediately
- spec-kit's `/speckit.*` slash commands work alongside our `@session-*` skills
- Additional tooling (spec-kit CLI, multi-platform support) is available at zero migration cost

**Negative / trade-offs:**

- Two overlapping spec systems if both are used without alignment
- spec-kit uses `SPECIFY_FEATURE` env var for git branching; our harness uses `feat/<id>-*` naming — keep our convention

## Alternatives considered

| Option | Why rejected |
| ------ | ------------ |
| Replace our pipeline with spec-kit entirely | spec-kit does not manage `features.json`, `issues.json`, or `claude-progress.txt` — these are unique to our harness |
| Ignore spec-kit | Missed opportunity for tooling compatibility and community alignment |
