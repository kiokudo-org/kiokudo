---
name: delegate-subagent
description: Spawn an isolated subagent in a dedicated git worktree by creating a BRIEF.md assignment card and logging the delegation.
tier: T1
allowed-tools:
  - bash
  - read_file
  - write_file
  - git_commit
---

# Skill: delegate-subagent

## Purpose
Spawn an isolated subagent in its own git worktree to work on a parallel task.
Implements the A2A (Agent-to-Agent) delegation pattern using git worktrees as isolation boundaries.

## Invocation
- Claude Code: `/delegate-subagent`
- All others: `@delegate-subagent`

## When to delegate

- A feature is too large to complete in one context window
- A task can run in parallel with your current work (independent features)
- You need a specialist agent (e.g. a testing agent, a security reviewer)
- An entropy run should not block feature work

## Steps

### 1. Confirm the delegation target

Identify:
- Feature ID or task being delegated (must be in `features.json`)
- What the subagent must NOT do (scope boundary)
- Acceptance criteria (the `test_command`)

### 2. Create the worktree

```bash
git worktree add .worktrees/<feat-id> -b feat/<feat-id>-<short-name>
```

### 3. Write the delegation brief

Create `.worktrees/<feat-id>/BRIEF.md`:

```markdown
# Delegation Brief — <feat-id>

**Delegated by:** <ISO-8601> | <parent agent / provider>
**Branch:** feat/<feat-id>-<short-name>
**Worktree:** .worktrees/<feat-id>/

## Scope

Implement exactly: <feature name>

Do NOT touch: <list of out-of-scope areas>

## Acceptance criteria

Run: <test_command from features.json>
This must exit 0 for the feature to be marked "passing".

## Spec

Read docs/features/<feat-id>/ before writing any code.

## Handoff back

When done:
1. Mark features.json[<feat-id>].status = "passing" or "failing"
2. Append to claude-progress.txt (in the root, not the worktree)
3. Open a PR from branch feat/<feat-id>-<short-name> to main
4. Comment the PR URL in issues.json if there is a related issue
```

### 4. Log the delegation

Append to `claude-progress.txt`:

```text
--- DELEGATION <ISO-8601> | Delegator: <provider> | To: subagent
DELEGATED:  <feat-id> — <feature name>
WORKTREE:   .worktrees/<feat-id>/
BRANCH:     feat/<feat-id>-<short-name>
BRIEF:      .worktrees/<feat-id>/BRIEF.md
RESUME:     subagent must run @session-start in worktree root
---
```

### 5. Start the subagent

The subagent's first actions in the worktree:
1. Read `BRIEF.md`
2. Run `bash init.sh` (from repo root, not worktree)
3. Run `@session-start`

## Merging back

The parent agent (or human) merges the subagent's branch to `main` after:
- Feature is `"passing"` in `features.json`
- All tests pass
- PR has been reviewed (or auto-merged if CI passes)
- Worktree is cleaned up: `git worktree remove .worktrees/<feat-id>`

## A2A protocol note

This skill implements the delegation half of Google's A2A (Agent2Agent) protocol (Linux Foundation standard). The `BRIEF.md` functions as an Agent Card describing the subagent's task scope, and the worktree branch is the task execution context. See `docs/decisions/002-a2a-subagent-delegation.md`.

## Validation
Delegation is complete when:
- `.worktrees/<feat-id>/BRIEF.md` exists
- `claude-progress.txt` has the delegation entry
- The subagent branch exists in git
