---
name: harness-triage
description: Triage new GitHub Issues — label them, link to features.json, and route to the agent pipeline.
on:
  issues: [opened, reopened]
permissions:
  issues: write
  contents: read
safe-outputs:
  labels: true
  comments: true
tools:
  github:
---

When a new issue is opened:

1. Read the issue title and body.

2. Apply labels based on content:
   - If the body contains "blocker" or "cannot proceed" → add label `blocker`
   - If the body contains "security" or "vulnerability" or "injection" → add label `security`
   - If the body contains "entropy" or "drift" or "dead code" → add label `entropy`
   - If the body was opened by an automated agent (check for "agent-reported" in body) → add label `agent-reported`
   - Add a priority label based on keywords: "critical", "high", "medium", or "low"

3. If the issue body references a feature ID (feat-NNN format), add a comment:
   "This issue has been linked to [feat-NNN]. The agent working on that feature will address it."

4. If the issue is labeled `security`, add a comment:
   "Security issue detected. This has been escalated. No agent will proceed until a human reviews this issue."
   Then add label `security` and `critical`.

5. Post a triage summary comment confirming what labels were applied and next steps.
