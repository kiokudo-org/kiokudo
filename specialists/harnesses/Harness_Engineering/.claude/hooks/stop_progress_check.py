#!/usr/bin/env python3
"""
stop_progress_check.py — Stop hook.
Warns if claude-progress.txt was not updated during this session.
Exits 0 always (warning only — we don't block session end).
"""
import os
import sys
import time

PROGRESS_FILE = "claude-progress.txt"
WARN_THRESHOLD_SECONDS = 60  # session must have touched the file within a run


def main():
    if not os.path.isfile(PROGRESS_FILE):
        print(
            "WARNING: claude-progress.txt does not exist. "
            "Run /session-end to create a handoff entry before closing.",
            file=sys.stderr,
        )
        sys.exit(0)

    mtime = os.path.getmtime(PROGRESS_FILE)
    age = time.time() - mtime

    # If the file hasn't been touched in more than 10 minutes and
    # it was last modified before this process started, warn.
    # (Heuristic: process start ≈ now minus session length)
    if age > 600:
        print(
            "WARNING: claude-progress.txt has not been updated this session. "
            "Run /session-end to append a handoff entry before closing.",
            file=sys.stderr,
        )

    sys.exit(0)


if __name__ == "__main__":
    main()
