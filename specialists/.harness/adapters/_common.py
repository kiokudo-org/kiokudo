#!/usr/bin/env python3
"""Shared stdlib atomic-IO, lockfile, SHA-256, and SQLite helpers for .harness/adapters."""
from __future__ import annotations

from contextlib import contextmanager
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import tempfile

ADAPTERS_DIR = Path(__file__).resolve().parent
HARNESS_DIR = ADAPTERS_DIR.parent
ROOT_DIR = HARNESS_DIR.parent
SPECIALISTS_DIR = Path(r"D:\reseach\specialists")
DEFAULT_DB_PATH = HARNESS_DIR / "state" / "slr_ledger.sqlite"
DEFAULT_AUDIT_LOG = HARNESS_DIR / "state" / "audit_log.jsonl"

RBL1_13_COLS = [
    "record_id", "database", "source", "title", "authors", "year",
    "venue", "doi", "abstract", "url", "query", "retrieved_date", "seed",
]


def utc_now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def atomic_write_text(path: Path, text: str, encoding: str = "utf-8") -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(dir=str(path.parent), prefix=f".{path.name}.", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding=encoding, newline="") as fh:
            fh.write(text)
            fh.flush()
            os.fsync(fh.fileno())
        os.replace(tmp_name, path)
    except Exception:
        if os.path.exists(tmp_name):
            os.unlink(tmp_name)
        raise


def atomic_write_json(path: Path, payload: object) -> None:
    atomic_write_text(path, json.dumps(payload, indent=2, ensure_ascii=False) + "\n")


@contextmanager
def file_lock(lock_path: Path):
    lock_path.parent.mkdir(parents=True, exist_ok=True)
    try:
        fd = os.open(str(lock_path), os.O_CREAT | os.O_EXCL | os.O_WRONLY)
    except FileExistsError as exc:
        raise RuntimeError(f"Concurrent run blocked by existing lock: {lock_path}") from exc
    try:
        os.write(fd, f"pid={os.getpid()} started={utc_now()}\n".encode("utf-8"))
        os.close(fd)
        yield
    finally:
        if lock_path.exists():
            lock_path.unlink()


@contextmanager
def connect_ledger(db_path: Path = DEFAULT_DB_PATH):
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA journal_mode = WAL;")
        conn.execute("PRAGMA foreign_keys = ON;")
        yield conn
    finally:
        conn.close()


def append_audit(
    event_type: str,
    stage: str,
    verdict: str,
    details: str,
    *,
    gate_id: str = "-",
    actor: str = "harness-adapter",
    evidence_path: str = "",
    inputs_sha256: dict | None = None,
    log_path: Path = DEFAULT_AUDIT_LOG,
) -> None:
    log_path.parent.mkdir(parents=True, exist_ok=True)
    row = {
        "timestamp_utc": utc_now(),
        "event_type": event_type,
        "stage": stage,
        "gate_id": gate_id,
        "actor": actor,
        "inputs_sha256": inputs_sha256 or {},
        "verdict": verdict,
        "details": details,
        "evidence_path": evidence_path,
    }
    with log_path.open("a", encoding="utf-8") as fh:
        fh.write(json.dumps(row, ensure_ascii=False) + "\n")
