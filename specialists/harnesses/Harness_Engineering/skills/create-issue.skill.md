---
name: create-issue
description: Log a bug, blocker, or security concern to issues.json and open a corresponding GitHub Issue with the correct labels.
tier: T3
allowed-tools:
  - read_file
  - write_file
  - github
---

# Skill: create-issue

## Purpose
Log a bug, blocker, or improvement in both `issues.json` (local state) and as a GitHub Issue (remote pipeline). Keeps agent work visible and creates a development pipeline through GitHub Issues.

## Invocation
- Claude Code: `/create-issue`
- All others: `@create-issue`

## When to use
- You discover a bug that is not your current feature's scope
- You hit a blocker that requires human decision or a future session
- You identify a security concern or entropy that warrants tracking
- You need to hand off incomplete work with visibility

## Steps

### 1. Determine the next local issue ID
```python
import json
data = json.load(open("issues.json"))
ids = [int(i["id"].replace("ISS-","")) for i in data["issues"] if i["id"].startswith("ISS-")]
next_id = f"ISS-{max(ids)+1:03d}" if ids else "ISS-001"
```

### 2. Write the local entry in `issues.json`

Add to the `"issues"` array:
```json
{
  "id": "<next-id>",
  "title": "<one-line title>",
  "type": "bug | feature | security | entropy | blocker | improvement | question",
  "status": "open",
  "priority": "critical | high | medium | low",
  "feature_ref": "<feat-NNN or null>",
  "github_issue": null,
  "github_url": null,
  "reported_session": "<ISO-8601>",
  "closed_session": null,
  "description": "<what is wrong or needed>",
  "reproduction": "<steps to reproduce, or null>",
  "notes": "<what you tried, what you know>"
}
```

### 3. Create the GitHub Issue (via `github` MCP server)

```text
Create a GitHub issue with:
- title: <same as local title>
- body:
  ## Description
  <description>

  ## Reproduction
  <reproduction steps or N/A>

  ## Context
  - Local ID: <ISS-NNN>
  - Feature: <feat-NNN or N/A>
  - Priority: <priority>
  - Session: <ISO-8601>

  ## Notes
  <notes>

- labels: ["agent-reported", "<type>", "<priority>"]
```

### 4. Update `issues.json` with the GitHub issue number and URL

After the issue is created, fill in:
```json
"github_issue": <integer>,
"github_url": "<full URL>"
```

### 5. Commit
```bash
git add issues.json
git commit -m "chore(issues): open ISS-NNN — <title>"
```

## Closing an issue

When a bug is fixed or a blocker is resolved:

1. Set `"status": "resolved"` (or `"wontfix"`) and `"closed_session": "<ISO-8601>"` in `issues.json`
2. Close the GitHub Issue via the `github` MCP server with a comment explaining the resolution
3. Commit: `git commit -m "chore(issues): close ISS-NNN — <reason>"`

## Validation
Issue is correctly tracked when:
- `issues.json` has the entry with both local ID and GitHub issue number
- GitHub Issue exists with `agent-reported` label
- Commit references the issue ID
