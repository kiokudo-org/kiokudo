# Project Structure Rules

Mandatory conventions for every project using this harness. Agents must enforce these from session zero.

---

## 1. Scaffold before code — always

No implementation code may exist before this structure is in place:

```text
AGENTS.md              ← universal agent spec (created by initializer)
CLAUDE.md              ← Claude Code config
features.json          ← feature registry
issues.json            ← issue registry
agents.json            ← agent manifest
claude-progress.txt    ← session handoff log
init.sh                ← bootstrap script
.gitignore             ← committed, covers secrets and build artefacts

docs/
  decisions/           ← ADRs (at least ADR-001 before any code)
  features/            ← spec pipeline per feature
  governance.md        ← autonomy scope and security rules

src/                   ← all implementation code lives here
  types/               ← layer 1
  config/              ← layer 2
  repo/                ← layer 3
  service/             ← layer 4
  runtime/             ← layer 5
  ui/                  ← layer 6 (if applicable)

tests/                 ← all test files mirror src/ structure

skills/                ← universal skill files
harness/               ← agent system prompts
```

Nothing goes in the **root directory** except:
- Harness state files (`AGENTS.md`, `CLAUDE.md`, `features.json`, `issues.json`, `agents.json`, `claude-progress.txt`, `init.sh`, `llms.txt`, `README.md`, `opencode.json`, `.aider.conf.yml`)
- Provider config files (`.roo/`, `.clinerules`, `.windsurf/`, `.windsurfrules`, `.rules`, `.goosehints`, `.mcp.json`, `.gitignore`, `.gitattributes`)
- Language manifests (`package.json`, `pyproject.toml`, `Cargo.toml`, `go.mod`)

**No blob code in root.** If a file does not have a clear home, create a directory for it.

---

## 2. Naming conventions

| Artefact | Convention | Example |
| -------- | ---------- | ------- |
| Feature branches | `feat/<id>-<kebab-name>` | `feat/feat-003-entropy-agent` |
| Commits | `<type>(<scope>): <description>` | `feat(feat-001): add session initializer` |
| Worktrees | `.worktrees/<feat-id>/` | `.worktrees/feat-003/` |
| ADRs | `NNN-<kebab-title>.md` | `003-spec-kit-alignment.md` |
| Skills | `<kebab-name>.skill.md` | `run-tests.skill.md` |
| Assignments | `<feat-id>.md` inside `harness/orchestrator/assignments/` | `feat-003.md` |

---

## 3. Secrets management

**The golden rule: secrets never enter the git history.**

### Where secrets live

| Secret type | Location | How agents access it |
| ----------- | -------- | -------------------- |
| API keys, tokens | `.env` (gitignored) or OS keyring | Read at runtime via `os.getenv()` / `process.env` |
| SSH keys | `~/.ssh/` (never in the repo) | Standard SSH agent / `GIT_SSH_COMMAND` |
| Database credentials | `.env` or a secrets manager (Vault, AWS Secrets Manager, Doppler) | Via MCP server env config or runtime env injection |
| Container registry auth | `~/.docker/config.json` (never in repo) | Docker credential helper |
| GitHub token | `GITHUB_TOKEN` env var (set in CI as secret, locally in `.env`) | Referenced as `${GITHUB_TOKEN}` in MCP configs |
| VM / server SSH | SSH agent or `~/.ssh/id_*` | Never embedded in scripts — always `ssh -i $KEY_PATH` |

### `.env` file conventions

```bash
# .env — NEVER commit this file
# Keep .env.example committed with all keys but no values

GITHUB_TOKEN=
ANTHROPIC_API_KEY=
DATABASE_URL=
SUPABASE_KEY=
```

`.env.example` is committed. `.env` is gitignored. Agents read `.env.example` to know what credentials are required, then check for the actual `.env` at runtime.

### MCP server secret injection

In MCP config files, always reference secrets as environment variables:

```json
"github": {
  "type": "http",
  "url": "https://api.githubcopilot.com/mcp/",
  "headers": { "Authorization": "Bearer ${GITHUB_TOKEN}" }
}
```

Never write literal token values into `.mcp.json`, `.cursor/mcp.json`, or any committed config.

### Pre-commit secret scan

The Claude Code hook at `.claude/hooks/pre_bash_guard.py` blocks dangerous commands.
Add a secret scan to the CI workflow (`harness-checks.yml`) that rejects commits containing patterns like:
- `sk-ant-`, `sk-`, `ghp_`, `gho_`, `AKIA` (AWS), `eyJ` (raw JWT), `BEGIN RSA PRIVATE KEY`

---

## 4. Version control hygiene

Every session must leave git in a clean state. Agents must:

1. **Commit atomically** — one logical change per commit, not one commit per session
2. **Never force-push** to `main` or shared branches
3. **Never amend published commits** — create new commits to fix mistakes
4. **Tag releases** — `v<major>.<minor>.<patch>` on `main` after each milestone
5. **Clean up worktrees** after merge: `git worktree remove .worktrees/<feat-id>`
6. **Do not accumulate stale branches** — merged branches are deleted

---

## 5. Cleanup after iterations

After each feature is marked `"passing"`:

```text
- [ ] Worktree removed (git worktree remove)
- [ ] Branch deleted (git branch -d)
- [ ] Any temp files in /tmp or /sandbox removed
- [ ] Log files rotated (.vscode/pty-mcp-server/logs/ — gitignored)
- [ ] docs/features/<id>/drift.md checked (entropy notes addressed or deferred)
```

The entropy agent runs `@entropy-check` after every 5 completions and catches anything missed.

---

## 6. `src/` layer import rules (enforced by CI)

```text
types/    → may only import from: nothing (pure definitions)
config/   → may only import from: types/
repo/     → may only import from: types/, config/
service/  → may only import from: types/, config/, repo/
runtime/  → may only import from: types/, config/, repo/, service/
ui/       → may import from: all layers above
```

A layer may never import from a layer above it. The CI job `layer-order` in `harness-checks.yml` enforces this on every push.

---

## 7. Concurrency model — multi-agent access to state files

When multiple agents work concurrently, they share three state files: `features.json`, `agents.json`, and `issues.json`. This section documents how conflicts are avoided.

### Isolation boundary: git worktrees

Each concurrent agent operates in its own git worktree (`.worktrees/<feat-id>/`). The worktree contains a full copy of the repo, so agents can read and modify files without interfering with each other.

### State file update protocol

State file updates happen at **session boundaries only** (start and end), not during implementation:

```text
Session start:
  1. Agent checks out main or creates a worktree from main
  2. Agent reads features.json — picks an unassigned feature
  3. Agent writes agents.json — registers itself with feature claim
  4. Agent commits agents.json immediately (before any other work)

Session end:
  1. Agent merges worktree to main (via PR or direct merge)
  2. Agent updates features.json, agents.json, issues.json on main
  3. Agent commits state file updates atomically
```

### Conflict resolution

If two agents modify the same state file and a merge conflict arises:

- **`agents.json`**: Each agent only modifies its own entry. Conflicts are resolved by keeping both entries (array merge).
- **`features.json`**: Each agent only modifies the feature it owns. Conflicts are resolved by keeping both changes.
- **`issues.json`**: New issues are appended. Conflicts are resolved by keeping all entries (append-only policy).
- **`claude-progress.txt`**: Append-only. Conflicts are resolved by keeping both entries in chronological order.

### Heartbeat-based collision avoidance

Before claiming a feature, agents **must** check `agents.json` for any `"active"` entry with the same `feature` field and a `last_heartbeat` within 2 hours. If found, the feature is already claimed — pick the next priority feature instead.

The orchestrator detects stalls (heartbeat > 2 hours) and reassigns stuck features. See `harness/orchestrator/prompt.md` for the full protocol.

### Recovery from corruption

If a state file becomes unparseable (invalid JSON):

1. Check `git log` for the last known good version
2. Restore with `git checkout HEAD~1 -- <file>` (or the appropriate commit)
3. Open a `critical` issue in GitHub Issues documenting what happened
4. Re-apply any lost state changes manually based on `claude-progress.txt` entries
