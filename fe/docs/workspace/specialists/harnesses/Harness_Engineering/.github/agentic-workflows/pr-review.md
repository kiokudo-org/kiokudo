---
name: harness-pr-review
description: Validate agent-submitted PRs against harness rules — feature references, state files, test evidence.
on:
  pull_request: [opened, synchronize]
permissions:
  pull-requests: write
  contents: read
safe-outputs:
  comments: true
  reviews: true
tools:
  github:
---

When a pull request is opened or updated:

1. Read the PR title and body.

2. Check that the PR references a feature ID (feat-NNN format) in the title or body.
   - If missing: post a comment "This PR does not reference a feature ID. Add `feat-NNN` to the title or body." and request changes.

3. Check that `claude-progress.txt` was updated in this PR's commits.
   - If missing: post a comment "claude-progress.txt was not updated. Run @session-end before opening a PR." and request changes.

4. Check that `features.json` was updated in this PR's commits and the referenced feature status is "passing".
   - If the feature is still "in_progress" or "failing": post a comment "The feature is not marked passing. Run the test_command and update features.json before merging." and request changes.

5. Check that no open `critical` issues in `issues.json` are unresolved.
   - If found: post a comment listing the critical issues that must be resolved before merging.

6. If all checks pass: post an approval comment "Harness validation passed. Feature is passing, state files updated, no critical blockers. Ready to merge."
