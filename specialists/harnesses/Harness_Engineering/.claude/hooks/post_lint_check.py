#!/usr/bin/env python3
"""
post_lint_check.py — PostToolUse hook for Write/Edit.
Runs an appropriate linter on the file that was just modified.
Exits non-zero to signal a violation to Claude Code (which will surface it).

Claude Code passes tool result context as JSON on stdin:
  {"tool_name": "Write", "tool_input": {"file_path": "..."}, "tool_response": {...}}
"""
import json
import os
import subprocess
import sys

LINTER_MAP = {
    ".py":   ["python3", "-m", "py_compile"],   # basic syntax; swap for ruff/flake8
    ".js":   ["node", "--check"],
    ".ts":   ["npx", "--yes", "tsc", "--noEmit", "--allowJs"],
    ".sh":   ["bash", "-n"],
    ".json": ["python3", "-c", "import json,sys; json.load(open(sys.argv[1]))", "__FILE__"],
    ".md":   [],  # no linter for markdown in this hook; markdownlint runs in CI
}


def main():
    try:
        data = json.load(sys.stdin)
    except json.JSONDecodeError:
        sys.exit(0)

    file_path = (
        data.get("tool_input", {}).get("file_path")
        or data.get("tool_input", {}).get("path")
    )
    if not file_path or not os.path.isfile(file_path):
        sys.exit(0)

    _, ext = os.path.splitext(file_path)
    linter_cmd = LINTER_MAP.get(ext.lower())

    if linter_cmd is None or linter_cmd == []:
        sys.exit(0)

    cmd = [c if c != "__FILE__" else file_path for c in linter_cmd]
    if "__FILE__" not in linter_cmd:
        cmd.append(file_path)

    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        print(f"LINT VIOLATION in {file_path}:", file=sys.stderr)
        print(result.stderr or result.stdout, file=sys.stderr)
        sys.exit(1)

    sys.exit(0)


if __name__ == "__main__":
    main()
