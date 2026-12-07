# 002. Subagent delegation via git worktrees (A2A pattern)

**Date:** 2026-02-28
**Status:** Accepted

## Context

Long-running features that exceed a single context window need to be delegated to
subsequent agent sessions. When multiple features can progress in parallel, we need
isolated execution environments to prevent interference between concurrent agents.

Google's Agent2Agent (A2A) protocol (now Linux Foundation) provides a standard for
agent-to-agent task delegation using Agent Cards, task lifecycle states, and
peer-to-peer handoff. We need a low-infrastructure implementation of this pattern
that works across all providers without requiring a running A2A server.

## Decision

We implement the delegation half of A2A using **git worktrees as isolation boundaries**
and **BRIEF.md as a lightweight Agent Card**.

- Each delegated task gets its own git worktree at `.worktrees/<feat-id>/`
- A `BRIEF.md` in the worktree root defines scope, acceptance criteria, and handoff protocol (functioning as the A2A Agent Card)
- The parent agent logs the delegation in `claude-progress.txt`
- The subagent merges back to `main` via PR when the feature is `"passing"`
- Cleanup: `git worktree remove .worktrees/<feat-id>` after merge

## Consequences

**Positive:**

- Zero infrastructure — no A2A server required, works with any git-aware agent
- Full isolation — subagent changes cannot pollute the parent branch
- Auditable — git history shows exactly what each subagent did
- Provider-agnostic — any agent on any provider can pick up a worktree

**Negative / trade-offs:**

- No real-time A2A messaging between agents — asynchronous only (via files)
- Subagent cannot signal completion to parent in real time; parent must check PR/branch
- Worktrees require the parent agent to manage cleanup

## Alternatives considered

| Option | Why rejected |
| ------ | ------------ |
| Full A2A server implementation | Requires running infrastructure, far exceeds current scope |
| Separate git repos per agent | No shared history; merging is much harder |
| Single branch, file-locking | Race conditions when multiple agents run concurrently |
| Message queue (Redis, etc.) | Requires infrastructure; overkill for session handoffs |
