"""Mid-run steering inbox — push from one process, drain in the running loop."""
from __future__ import annotations

import pytest

_SIDS = [
    "test_steer_order", "test_steer_empty", "test_steer_clear",
    "test_steer_current",
]


@pytest.fixture(autouse=True)
def _isolated_inboxes(tmp_path, monkeypatch):
    from research_harness import steering

    def _steer_dir(session_id):
        path = tmp_path / session_id / "steering"
        path.mkdir(parents=True, exist_ok=True)
        return str(path)

    monkeypatch.setattr(steering, "_steer_dir", _steer_dir)
    for sid in _SIDS:
        steering.clear(sid)
    steering.set_current_session(None)
    yield
    for sid in _SIDS:
        steering.clear(sid)
    steering.set_current_session(None)


def test_push_pending_drain_order():
    from research_harness import steering
    sid = "test_steer_order"
    assert steering.pending(sid) is False
    assert steering.push(sid, "skip experiments, fill literature first")
    assert steering.push(sid, "and target NeurIPS")
    assert steering.pending(sid) is True
    msgs = steering.drain(sid)
    assert msgs == ["skip experiments, fill literature first", "and target NeurIPS"]
    assert steering.pending(sid) is False  # drain removed them


def test_empty_message_ignored():
    from research_harness import steering
    sid = "test_steer_empty"
    assert steering.push(sid, "   ") is False
    assert steering.pending(sid) is False


def test_clear():
    from research_harness import steering
    sid = "test_steer_clear"
    steering.push(sid, "x")
    steering.clear(sid)
    assert steering.pending(sid) is False


def test_pending_current_for_orchestrator_loops():
    """Long orchestrators (run_literature/experiments/review) poll
    pending_current() with no session_id and break their inner loop so a
    mid-run steer isn't swallowed for minutes."""
    from research_harness import steering
    sid = "test_steer_current"
    steering.set_current_session(sid)
    assert steering.pending_current() is False
    steering.push(sid, "change direction")
    assert steering.pending_current() is True
    steering.set_current_session(None)
    # No current session registered → never reports pending.
    assert steering.pending_current() is False
