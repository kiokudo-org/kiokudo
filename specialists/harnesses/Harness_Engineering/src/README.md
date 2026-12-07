# src/

All implementation code for this project lives here, organized by dependency layer.

## Layer Order (strictly enforced by CI)

```text
types/      layer 1 — pure type definitions; no imports from other layers
config/     layer 2 — may import from: types/
repo/       layer 3 — may import from: types/, config/
service/    layer 4 — may import from: types/, config/, repo/
runtime/    layer 5 — may import from: types/, config/, repo/, service/
ui/         layer 6 — may import from all layers above (if applicable)
```

A layer may **never** import from a layer above it. The CI job `layer-order` in `.github/workflows/harness-checks.yml` enforces this on every push.

## Creating a new layer directory

```bash
mkdir src/<layer-name>
touch src/<layer-name>/.gitkeep
```

Then update `tests/test_layer_constraints.sh` to include the new layer in the `LAYERS` array.

## Language conventions

This template is language-agnostic. Follow your project's conventions for:

- Module naming (`snake_case.py`, `camelCase.ts`, `PascalCase.go`)
- Package files (`__init__.py`, `index.ts`, `mod.rs`)
- Test file location (mirror this structure under `tests/`)
