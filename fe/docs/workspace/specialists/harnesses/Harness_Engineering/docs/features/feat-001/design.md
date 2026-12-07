# feat-001 — Design

**Feature name:** Harness initializer agent

## Architecture decision

The initializer is a single Bash script (`init.sh`) that validates the harness environment at session start. It is intentionally not a Python or Node program — Bash is the only runtime guaranteed across all agent environments (macOS, Linux, Git Bash on Windows). The script produces structured, colour-coded output for human readability while maintaining machine-parseable exit codes.

See [ADR-001: Provider-agnostic harness](../../decisions/001-provider-agnostic-harness.md) for the portability rationale.

## Data flow

```text
init.sh
  → reads: AGENTS.md, CLAUDE.md, features.json, agents.json, issues.json
  → reads: claude-progress.txt (tail)
  → calls: python3 (optional, for JSON parsing)
  → calls: git (branch, status, log)
  → outputs: structured terminal summary
  → exits: 0 (OK) or 1 (missing file / broken environment)
```

## Key interfaces

```text
init.sh                            # No arguments. Reads $ROOT-relative files.
  ok(message)   → green ✓ line     # printf-based, portable
  warn(message) → yellow ⚠ line
  fail(message) → red ✗ line + exit 1
```

## Layer placement

This feature operates at the **Runtime** layer — it is a bootstrap script, not a library.

- **Defines types in:** (none — pure shell script)
- **Reads from:** Config (features.json, agents.json), Runtime (git)
- **Writes to:** Config (creates claude-progress.txt if missing)

No layer violations: Runtime may read Config.

## External dependencies

| Dependency | Version | Purpose |
| ---------- | ------- | ------- |
| bash | 4.0+ | Shell runtime |
| python3 | 3.8+ | JSON parsing (optional — graceful fallback) |
| git | 2.0+ | Branch/status/log checks |

## Open questions

(none — design is settled)
