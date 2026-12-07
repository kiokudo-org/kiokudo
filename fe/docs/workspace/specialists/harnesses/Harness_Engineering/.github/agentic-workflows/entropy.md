---
name: harness-entropy
description: Scheduled weekly entropy scan — detect drift, stale features, broken references, and open issues for findings.
on:
  schedule: "0 2 * * 0"
  workflow_dispatch: {}
permissions:
  issues: write
  contents: read
safe-outputs:
  issues: true
  labels: true
tools:
  github:
---

Run a weekly entropy check on the repository:

1. Check `features.json` for features stuck in `"in_progress"` for more than 7 days (based on `owner_session`).
   - For each stale feature: open a GitHub Issue titled "Entropy: feat-NNN stuck in_progress" with label `entropy` and `high`.

2. Check `docs/features/` for features that have `"passing"` status in `features.json` but are missing `verification.md`.
   - For each: open an Issue titled "Entropy: feat-NNN missing verification.md" with label `entropy` and `medium`.

3. Check all Markdown files for references to files that do not exist (broken links).
   - For each broken reference found: open an Issue titled "Entropy: broken reference in [filename]" with label `entropy` and `low`.

4. Check `agents.json` for any agent entries with `status: "active"` and `last_heartbeat` older than 24 hours.
   - For each stalled agent: open an Issue titled "Entropy: stalled agent [id]" with label `entropy` and `high`.

5. Post a summary comment on the most recent open `entropy` issue (or create one) with the full scan results.
