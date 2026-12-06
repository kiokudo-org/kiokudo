# 001. Provider-agnostic harness using AGENTS.md as canonical spec

**Date:** 2026-02-28
**Status:** Accepted

## Context

This project must coordinate AI coding agents across multiple providers (Claude Code,
GitHub Copilot, Gemini CLI, Antigravity, Cursor, Codex). Each provider has its own
primary configuration file format. Without a single source of truth, instructions
drift between providers and agents produce inconsistent behaviour.

## Decision

We will use `AGENTS.md` (Agentic AI Foundation / Linux Foundation standard) as the
single canonical spec read by all agents. Provider-specific files (`CLAUDE.md`,
`.github/copilot-instructions.md`, `.gemini/GEMINI.md`, `.cursor/rules/harness.mdc`)
extend it with provider-specific configuration only, never duplicate the core rules.

## Consequences

**Positive:**

- Any AGENTS.md-compatible agent can onboard from a single file
- Core rules have one maintenance point — `AGENTS.md`
- New providers can be added by creating one config file that points to `AGENTS.md`

**Negative / trade-offs:**

- Agents that do not support AGENTS.md natively must be explicitly pointed to it
- Two-file onboarding (AGENTS.md + provider file) rather than one

## Alternatives considered

| Option | Why rejected |
| ------ | ------------ |
| Put all rules in CLAUDE.md only | Locks the harness to Claude Code; other providers get no guidance |
| Duplicate rules in each provider file | Drift between files is guaranteed over long runs |
| Single README.md | Not machine-readable; no standardised discovery path for agents |
