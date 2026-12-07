#!/usr/bin/env bash
# tests/test_layer_constraints.sh
# Enforces the dependency layer order: Types → Config → Repo → Service → Runtime → UI
#
# Extend the LAYER_DIRS array below to match your project's actual directory structure.
# Exit 0 = no violations. Exit 1 = violations found.

set -euo pipefail

VIOLATIONS=0

# ── Layer definitions ─────────────────────────────────────────────────────────
# Map each layer to a glob pattern that identifies files in that layer.
# Lower index = lower layer (may not import from higher index layers).
declare -a LAYERS=(
  "types"
  "config"
  "repo"
  "service"
  "runtime"
  "ui"
)

# ── Helper: find imports in a file ────────────────────────────────────────────
get_imports() {
  local file="$1"
  local ext="${file##*.}"
  case "$ext" in
    py)  grep -E "^(import|from) " "$file" 2>/dev/null | awk '{print $2}' | tr -d ',' ;;
    js|ts|mjs|cjs)  grep -E "^(import|require)" "$file" 2>/dev/null | grep -oP "['\"]\K[^'\"]+(?=['\"])" ;;
    *)   echo "" ;;
  esac
}

# ── Layer index lookup ────────────────────────────────────────────────────────
layer_index() {
  local name="$1"
  for i in "${!LAYERS[@]}"; do
    if [[ "${LAYERS[$i]}" == "$name" ]]; then
      echo "$i"
      return
    fi
  done
  echo "-1"
}

# ── Scan ─────────────────────────────────────────────────────────────────────
echo "Checking dependency layer order: ${LAYERS[*]}"
echo ""

# This is a placeholder scan — extend with real path patterns for your project.
# For now we check that files in 'types/' don't import from 'service/', etc.

for src_layer_idx in "${!LAYERS[@]}"; do
  src_layer="${LAYERS[$src_layer_idx]}"
  src_dir="src/$src_layer"

  [ -d "$src_dir" ] || continue

  while IFS= read -r -d '' file; do
    while IFS= read -r import; do
      [ -z "$import" ] && continue

      for target_layer_idx in "${!LAYERS[@]}"; do
        target_layer="${LAYERS[$target_layer_idx]}"
        # Violation: lower layer imports from higher layer
        if [[ "$import" == *"$target_layer"* ]] && (( target_layer_idx > src_layer_idx )); then
          echo "VIOLATION: $file (layer: $src_layer) imports from higher layer '$target_layer'"
          VIOLATIONS=$((VIOLATIONS + 1))
        fi
      done
    done < <(get_imports "$file")
  done < <(find "$src_dir" -type f \( -name "*.py" -o -name "*.ts" -o -name "*.js" \) -print0 2>/dev/null)
done

echo ""
if [ "$VIOLATIONS" -eq 0 ]; then
  echo "✓ No layer violations found."
  exit 0
else
  echo "✗ $VIOLATIONS layer violation(s) found."
  exit 1
fi
