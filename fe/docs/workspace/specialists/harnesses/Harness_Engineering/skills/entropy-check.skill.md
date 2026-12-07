---
name: entropy-check
description: Scan the codebase for doc drift, dead references, layer violations, and stale features; commit a clean-up and report findings.
tier: T3
allowed-tools:
  - bash
  - read_file
  - write_file
  - git_commit
  - list_directory
---

# Skill: entropy-check

## Purpose
Detect and fix entropy: documentation drift, dead code, linter violations, broken links, and architectural boundary violations accumulated across agent sessions.

## Invocation
- Claude Code: `/entropy-check`
- All others: `@entropy-check`

## When to run
- After every 5 feature completions
- Before any major refactor
- When tests start failing for unclear reasons
- On a scheduled cadence (see `.github/workflows/entropy-agent.yml`)

## Steps

### 1. Architectural layer check
Verify the dependency layer order: `Types → Config → Repo → Service → Runtime → UI`

Scan for violations:
```bash
bash tests/test_layer_constraints.sh
```

Fix any violations found before proceeding.

### 2. Documentation drift
For each `"passing"` feature in `features.json`:
- Open `docs/features/<id>/requirements.md`
- Verify the described behaviour still matches the code
- Mark any discrepancies in a `drift.md` file inside the feature dir

### 3. Dead code scan
Search for:
- Functions defined but never called
- Imported modules not referenced
- TODO comments older than 30 days (check git blame)

Remove confirmed dead code. Update tests if needed.

### 4. Linter pass
Run the linter across the full repo. Fix all violations. Commit the fixes.

### 5. Broken reference scan
Check `AGENTS.md`, `CLAUDE.md`, `features.json`, and all spec files for:
- References to files that do not exist
- Test commands that cannot be found
- Skill references that have no matching `.skill.md`

### 6. Progress log coherence
Read `claude-progress.txt` in full. Confirm:
- No feature is stuck `"in_progress"` for more than 3 sessions
- All `NEXT` entries are still valid

### 7. Open issues for findings

For each finding that cannot be auto-fixed, use `@create-issue` to log it in `issues.json` and open a GitHub Issue with the `entropy` label.

### 8. Commit and report
```bash
git add -p   # stage only intentional changes
git commit -m "chore(entropy): <summary of what was cleaned>"
```

Append a report to `claude-progress.txt`:

```text
--- ENTROPY RUN <ISO-8601> | Agent: <provider>
FIXED:   <list of issues fixed>
DEFERRED: <list of issues noted but not fixed, with reason>
---
```

## Validation
Entropy check is complete when the linter and structural tests both exit 0.
