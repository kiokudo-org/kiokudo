---
name: write-adr
description: Record an architecture decision in docs/decisions/ using the ADR template, then commit and reference it from the relevant code or spec.
tier: T1
allowed-tools:
  - bash
  - read_file
  - write_file
  - git_commit
  - list_directory
---

# Skill: write-adr

## Purpose
Record an architecture decision as an ADR (Architecture Decision Record) so future agents understand why the codebase is shaped the way it is.

## Invocation
- Claude Code: `/write-adr`
- All others: `@write-adr`

## When to use
Before making any decision that affects:
- Dependency structure or layer boundaries
- Choice of external library or service
- Data model design
- Agent coordination patterns
- Security or sandboxing constraints

## Steps

1. Find the next ADR number:
   ```bash
   ls docs/decisions/ | grep "^[0-9]" | sort | tail -1
   ```
2. Create `docs/decisions/<NNN>-<kebab-title>.md` using the template below.
3. Fill in all sections. Do not leave any section blank.
4. Commit:
   ```bash
   git commit -m "docs(adr): <NNN> <title>"
   ```

## ADR Template

```markdown
# <NNN>. <Title>

**Date:** <YYYY-MM-DD>
**Status:** Proposed | Accepted | Deprecated | Superseded by ADR-<NNN>

## Context

<What situation, constraint, or problem forced this decision?>

## Decision

<What was decided, stated as a clear declarative sentence.>

## Consequences

**Positive:**
- <benefit>

**Negative / trade-offs:**
- <cost or limitation>

## Alternatives considered

| Option | Why rejected |
| ------ | ------------ |
| <alt> | <reason> |
```

## Validation
ADR is complete when:
- All template sections are filled
- File is committed to `docs/decisions/`
- If it supersedes an existing ADR, that ADR's status is updated
