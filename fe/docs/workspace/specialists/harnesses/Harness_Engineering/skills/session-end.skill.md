---
name: session-end
description: Close a session cleanly by running tests, committing, updating all state files, and appending a handoff entry to claude-progress.txt.
tier: T2
allowed-tools:
  - bash
  - read_file
  - write_file
  - git_commit
  - git_status
  - git_diff
---

# Skill: session-end

## Purpose
Leave the codebase in a clean, fully documented state so the next agent session — on any provider — can resume without confusion.

## Invocation
- Claude Code: `/session-end`
- All others: `@session-end`

## Steps

1. Run the feature's `test_command` from `features.json`. Record pass or fail.
2. Run the linter. Fix any violations before continuing.
3. Write `docs/features/<id>/verification.md` — paste the exact test output, fill in the AC checklist, and note any NFR findings. CI will reject a `"passing"` feature that lacks this file.
4. Stage and commit all changes:
   ```bash
   git add <specific files>
   git commit -m "feat(<id>): <what was done>"
   ```
5. Update `features.json`: set `status` to `"passing"` or `"failing"` based on step 1.
6. Update your `agents.json` entry: set `status` to `"done"`, clear `feature`, set `session_end`.
7. Append a handoff block to `claude-progress.txt`:

   ```text
   --- SESSION <ISO-8601> | Agent: <provider/model> | Feature: <id>
   DONE:  <what was completed in this session>
   NEXT:  <exact first action for the next session>
   NOTES: <anything the next agent must know — blockers, assumptions, edge cases>
   ---
   ```
8. Push the branch if on a feature worktree.

## Constraints
- Never commit with `--no-verify`.
- Never mark a feature `"passing"` without a `verification.md` in its spec directory.
- Never leave `status: "in_progress"` without a `NEXT` entry explaining why it's incomplete.
- `claude-progress.txt` must be the last file committed.

## Validation
The session is cleanly closed when:
- `git status` shows a clean working tree
- `docs/features/<id>/verification.md` exists and contains test evidence
- `features.json` status reflects reality
- `agents.json` entry is marked `"done"`
- `claude-progress.txt` has a new entry dated today
