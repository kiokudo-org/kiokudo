---
name: assign-agent
description: Orchestrator-only — read swarm state, select the next unassigned feature, route it to the correct cost tier, and write an assignment brief.
tier: T1
allowed-tools:
  - read_file
  - write_file
  - git_commit
  - github
---

# Skill: assign-agent

## Purpose
Orchestrator-only. Assign a feature or task to an agent at the correct cost tier,
update `agents.json`, and write the delegation brief.

## Invocation
- Claude Code: `/assign-agent`
- All others: `@assign-agent`

## Only the orchestrator runs this skill.
Coding agents do not call this skill. They call `@session-start` instead.

## Steps

### 1. Read current state

```text
cat features.json        → find unassigned failing features by priority
cat issues.json          → check for critical/high open issues first
cat agents.json          → find idle agents and their tiers
tail -30 claude-progress.txt
```

### 2. Select the task

Priority order:
1. Open `critical` issues in `issues.json`
2. Open `high` issues
3. `"failing"` features by `priority` field (lowest number = highest priority)

### 3. Assess task tier

Ask: what is the hardest subtask in this feature's `tasks.md`?

- Subtask is mechanical (search, lint, test run) → **T3 Fast**
- Subtask is standard implementation → **T2 Standard**
- Subtask requires an architectural decision or the spec is missing → **T1 Heavy** (write the ADR first)

### 4. Find an available agent

From `agents.json`, find an agent where:
- `status: "idle"` or no entry yet
- `tier` matches the required tier

If no agent matches: log in `claude-progress.txt` that work is queued.

### 5. Write the assignment brief

Create `harness/orchestrator/assignments/<feat-id>.md`:
```markdown
# Assignment — <feat-id>

**Assigned to:** <provider> / <model> / <tier>
**Assigned at:** <ISO-8601>
**Role:** coder

## Task
<what to implement>

## Acceptance
<test_command>

## Constraints
<what NOT to touch>

## Grounding
Before implementing: query context7 or deepwiki for any library you will use.
```

### 6. Update `agents.json`

Add or update the agent entry:
```json
{
  "id": "<provider>-<model>-<YYYYMMDD-HHMM>",
  "provider": "<provider>",
  "model": "<model>",
  "tier": "<tier>",
  "role": "coder",
  "status": "active",
  "feature": "<feat-id>",
  "worktree": ".worktrees/<feat-id> or null",
  "session_start": "<ISO-8601>",
  "last_heartbeat": "<ISO-8601>",
  "session_end": null,
  "notes": "Assigned by orchestrator"
}
```

### 7. Also update `features.json`

Set `status: "in_progress"` and `owner_session` on the assigned feature.

### 8. Commit and log
```bash
git add agents.json features.json harness/orchestrator/assignments/
git commit -m "chore(orchestrator): assign <feat-id> to <tier> agent"
```

Append to `claude-progress.txt`:

```text
--- ORCHESTRATION <ISO-8601>
ASSIGNED: <feat-id> → <provider>/<model> (T<1|2|3>)
REASON:   <why this tier was chosen>
---
```

## Validation
Assignment is complete when:
- `harness/orchestrator/assignments/<feat-id>.md` exists
- `agents.json` has the agent entry with `status: "active"`
- `features.json` shows `status: "in_progress"`
- Commit exists in git log
