#!/usr/bin/env python3
"""
pre_bash_guard.py — PreToolUse hook for Bash commands.
Reads the proposed command from stdin (JSON), blocks PTY-listed dangerous
commands, and exits non-zero to abort or zero to allow.

Claude Code passes tool input as JSON on stdin:
  {"tool_name": "Bash", "tool_input": {"command": "..."}}
"""
import json
import sys
import re

BLOCKED_COMMANDS = {
    "del", "erase", "rmdir", "rm", "format",
    "kill", "taskkill", "su", "sudo",
    "restart", "reboot", "shutdown",
}

BLOCKED_SEQUENCES = ["&&", "||", ".."]

def main():
    try:
        data = json.load(sys.stdin)
    except json.JSONDecodeError:
        # If we can't parse, allow and let Claude handle it
        sys.exit(0)

    command = data.get("tool_input", {}).get("command", "")

    # Check blocked sequences
    for seq in BLOCKED_SEQUENCES:
        if seq in command:
            print(f"BLOCKED: command contains forbidden sequence '{seq}'", file=sys.stderr)
            sys.exit(1)

    # Tokenise and check first token of each pipeline stage
    # Split on pipes, semicolons to check each sub-command
    sub_commands = re.split(r"[|;]", command)
    for sub in sub_commands:
        tokens = sub.strip().split()
        if not tokens:
            continue
        # Strip path prefixes: /usr/bin/rm -> rm
        cmd_name = tokens[0].split("/")[-1].split("\\")[-1].lower()
        if cmd_name in BLOCKED_COMMANDS:
            print(
                f"BLOCKED: '{cmd_name}' is on the PTY safety blocklist. "
                f"See .vscode/pty-mcp-server.yaml for the full list.",
                file=sys.stderr,
            )
            sys.exit(1)

    sys.exit(0)


if __name__ == "__main__":
    main()
