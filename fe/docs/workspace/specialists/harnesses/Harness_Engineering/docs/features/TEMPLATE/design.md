# feat-NNN — Design

**Feature name:** [Name]

## Architecture decision

[One paragraph describing the chosen approach and why. If a trade-off was made,
link to the relevant ADR in `docs/decisions/`.]

## Data flow

```text
[Input] → [Component A] → [Component B] → [Output]
```

## Key interfaces

```text
# Pseudocode / type signatures for the main interfaces this feature exposes or consumes

ComponentA.method(param: Type) → ReturnType
```

## Layer placement

Which layers does this feature touch? (Types / Config / Repo / Service / Runtime / UI)

- **Defines types in:** [layer]
- **Reads from:** [layer]
- **Writes to:** [layer]

Confirm this does not violate the layer order: `Types → Config → Repo → Service → Runtime → UI`

## External dependencies

| Dependency | Version | Purpose |
| ---------- | ------- | ------- |
| [lib] | [ver] | [why] |

## Open questions

- [ ] [Question that must be resolved before implementation starts]
