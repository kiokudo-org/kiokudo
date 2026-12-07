---
name: new-feature
description: Scaffold a new feature entry in features.json and create its spec directory with requirements.md, design.md, tasks.md, and verification.md.
tier: T2
allowed-tools:
  - bash
  - read_file
  - write_file
  - git_commit
---

# Skill: new-feature

## Purpose
Scaffold a new feature entry: register it in `features.json` and create the full spec pipeline under `docs/features/<id>/`.

## Invocation
- Claude Code: `/new-feature`
- All others: `@new-feature`

## Steps

1. Determine the next feature id:
   ```bash
   python3 -c "import json; d=json.load(open('features.json')); print(f\"feat-{len(d['features'])+1:03d}\")"
   ```

2. Add the entry to `features.json`:
   ```json
   {
     "id": "feat-NNN",
     "name": "<short name>",
     "status": "failing",
     "priority": <next integer>,
     "spec": "docs/features/feat-NNN/",
     "test_command": "<shell command to verify>",
     "owner_session": null
   }
   ```

3. Create the spec directory:
   ```bash
   mkdir -p docs/features/feat-NNN
   ```

4. Write `docs/features/feat-NNN/requirements.md` with acceptance criteria as a checklist.
5. Write `docs/features/feat-NNN/design.md` with architecture decision, data flow, and interfaces.
6. Write `docs/features/feat-NNN/tasks.md` with ordered implementation tasks as checkboxes.
7. Commit:
   ```bash
   git commit -m "feat(feat-NNN): scaffold spec for <name>"
   ```

## Validation
Feature is correctly scaffolded when:
- `features.json` contains the new entry with `status: "failing"`
- `docs/features/feat-NNN/` has `requirements.md`, `design.md`, `tasks.md`
- `bash init.sh` runs without error and reports the new feature as next target
