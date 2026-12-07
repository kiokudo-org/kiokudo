# 004. Cost-tiered model selection for multi-agent swarms

**Date:** 2026-02-28
**Status:** Accepted

## Context

Running every agent task on the most capable (most expensive) model wastes budget
and slows throughput. A documentation scrape or a linting pass does not need
Claude Opus 4.6. An architectural decision that shapes the whole codebase should
not be delegated to the cheapest fast model.

The harness orchestrator must route tasks to the cheapest model capable of doing
them correctly, without human micro-management of model selection.

## Decision

We define three tiers. The orchestrator assigns tiers to tasks based on complexity.
Agents self-report their tier in `agents.json`.

### Tier definitions

| Tier | Label | Representative models | When to use |
| ---- | ----- | --------------------- | ----------- |
| **T1** | Heavy | Claude Opus 4.6, Gemini 2.5 Pro | Architecture decisions requiring an ADR, debugging with no clear root cause after 2 Standard attempts, writing initial feature specs from scratch, orchestrator role itself |
| **T2** | Standard | Claude Sonnet 4.6, GPT-4o, Gemini 2.5 Flash, GitHub Copilot (default) | All normal feature implementation, code review, integration tests, security analysis |
| **T3** | Fast | Claude Haiku 4.5, Kimi 2.5, Grok fast, GPT-4o-mini, Gemini Flash Lite | Documentation scraping (deepwiki/context7 queries), web search, linting runs, test execution reporting, entropy scans, simple find-and-replace tasks |

### Routing rules

1. **All search and grounding tasks → T3.** Before a T2 coder calls an external API or library, a T3 agent queries `context7` or `deepwiki` and writes the result to a file. The T2 agent reads that file — it never does the search itself.

2. **All normal implementation → T2.** The default session model is Standard tier.

3. **Only escalate to T1 when:** a T2 agent has failed 3 times on the same task, OR a new architectural decision must be made, OR the orchestrator itself is running.

4. **Entropy → T3.** Entropy scans (linting, dead code, broken references) are purely mechanical and require no reasoning depth.

5. **Code review → T2.** The agentic-code-review CI job runs at T2.

### Implementation

- The orchestrator writes the assigned tier to `harness/orchestrator/assignments/<feat-id>.md`
- Each agent records its tier in `agents.json` at session start
- Provider-specific model selection: set via the provider's model configuration before launching the session. For Claude Code: `ANTHROPIC_MODEL` env var. For Copilot: model selector in VS Code. For Gemini CLI: `--model` flag.

## Consequences

**Positive:**

- Significant cost reduction on large swarms (T3 is 10-50× cheaper than T1)
- Faster throughput — T3 agents complete search tasks in seconds vs. minutes
- Orchestrator maintains explicit record of why each model was chosen

**Negative / trade-offs:**

- Adds coordination overhead — orchestrator must route before workers can start
- T3 models may produce lower-quality output for tasks at the edge of their capability; orchestrator must monitor and re-escalate

## Alternatives considered

| Option | Why rejected |
| ------ | ------------ |
| Always use best model | Prohibitively expensive at scale; no quality gain for mechanical tasks |
| Let each agent choose its own model | No consistency; agents tend to request the best model regardless of task |
| Fixed model per provider | Ignores that all major providers now offer tiered pricing |
