# feat-005 — Design

**Feature name:** CI structural layer tests

## Architecture decision

Layer constraint enforcement is implemented as a Bash test script (`tests/test_layer_constraints.sh`) that scans `src/` for import statements and verifies no module imports from a higher layer. The layer order is: `Types → Config → Repo → Service → Runtime → UI`.

The CI job `layer-order` in `harness-checks.yml` runs this script on every push and PR, failing the build if any upward import is detected. This provides mechanical enforcement of the architecture invariant.

## Data flow

```text
test_layer_constraints.sh
  → scan src/ for .py, .ts, .js files
  → for each file: determine its layer from directory path
  → extract import statements
  → resolve imported module's layer
  → if imported layer > current layer: report violation
  → exit 0 (no violations) or exit 1 (violations found)
```

## Key interfaces

```text
tests/test_layer_constraints.sh   # The layer constraint scanner
src/README.md                     # Documents layer order for humans and agents
.github/workflows/harness-checks.yml  # CI job: layer-order
```

## Layer placement

This feature operates at the **CI** layer (test + workflow).

- **Defines types in:** (none)
- **Reads from:** src/ (source files)
- **Writes to:** stdout (test results)

No layer violations.

## External dependencies

| Dependency | Version | Purpose |
| ---------- | ------- | ------- |
| bash | 4.0+ | Test script runtime |
| grep | — | Import pattern matching |

## Open questions

(none — design is settled)
