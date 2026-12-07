---
applyTo: "**"
---

# Harness Engineering — Universal Instructions

These instructions apply to all files in this repository.

## Always

- Implement exactly one feature per session (identified in `features.json`)
- Follow the spec pipeline: `Requirements → Design → Tasks → Implementation → Verification`
- Make atomic commits per task with message format `feat(<id>): <what>`
- Update `claude-progress.txt` at session end

## Never

- Skip writing a spec file before writing code
- Leave `features.json` with `status: "in_progress"` without a progress note
- Introduce dependencies that violate layer order: `Types → Config → Repo → Service → Runtime → UI`
- Use shell command sequences with `&&`, `||`, or path traversal `..`
