# BUG-002: Core staging tests fail during SQLite cleanup on Windows

- Reported: 2026-11-14
- Status: Resolved in test harness (native driver issue remains upstream)
- Severity: Medium (blocks the local Core test quality gate)
- Scope: kiokudo-core staging identity and seed tests

## Symptoms

`npm test` exits 1: 22 tests, 19 pass, 3 fail. All reported failures are
`EBUSY: resource busy or locked, unlink` for temporary SQLite files.

Affected tests:

- `actual Core startup fails before request serving when local staging marker is wrong`
- `rejects remote and existing destinations for fixture import`
- `Git JSON rehearsal creates audited SQLite without exposing a flashcard API`

## Steps to reproduce

On the inspected Windows environment (Node v24.15.0, npm 11.12.1), from
`D:\project\kikoku-organization\kiokudo-core`:

```powershell
npm test
node --import tsx --test tests/staging-identity.test.ts tests/staging-seed.test.ts
```

Both runs reproduce the same three cleanup failures. The targeted run reports
5 tests, 2 pass, 3 fail, exit 1. Temporary database names differ per run.

## Root cause analysis

Confirmed failure location: recursive removal of temporary directories in test
`finally` blocks, while Windows still considers `test.db`, `local.db`, or
`seed.db` locked. The same three failures reproduce outside the sandbox.

A minimal reproduction using `@libsql/client` 0.18.0 / `libsql` 0.5.29 opens a
temporary file, executes CREATE TABLE, closes the client, and attempts removal.
Removal fails with EBUSY after delays of 0, 100, 500 and 1,000 ms, then succeeds
after explicit GC and an event-loop turn. This matches the native prepared
statement lifetime defect described in
[upstream issue #228](https://github.com/tursodatabase/libsql-js/issues/228).
Ordinary timing retries alone do not resolve this reproduction.

The shared fixture cleanup also previously swallowed removal exceptions, hiding
the same Windows problem in other test modules.

## Resolution strategy

Implemented `kiokudo-core/tests/temp-database.ts`:

- Require a direct child of `tmpdir()` with the `kiokudo-` fixture prefix before
  any recursive removal.
- Call only after clients and Fastify apps close.
- Only for Windows EBUSY, collect native statement finalizers and yield one
  event-loop turn before retrying, at most three times.
- Surface persistent locks, other errors, and missing test GC support.

Core test scripts now pass `--expose-gc`; application startup does not. Shared
fixtures and staging tests use this helper, and cleanup errors are no longer
silently discarded. Business assertions, API behavior and fidelity hashes were
not weakened. No native dependency or application database was changed.

Two regression tests verify refusal of paths outside the fixture boundary and
that an actually open database still fails cleanup, then can be removed after
close. The latter verifies directory absence after successful removal.

Remove this test-only workaround when upstream provides deterministic native
statement finalization. Recovery of failed application seed operations is outside
this test-harness fix.

## Verification evidence

Before the fix on 2026-11-14:

- Core `npm run check`: exit 0, no TypeScript errors.
- Web `npm run check`: exit 0, no TypeScript errors.
- Web `npm test`: 32 pass, 0 fail, exit 0.
- Core `npm test`: 19 pass, 3 fail, exit 1.
- Targeted reproduction: 2 pass, 3 fail, exit 1.

After the fix on 2026-11-14:

- Core `npm run check`: exit 0, no TypeScript errors.
- Core `npm test`: 24 tests, 24 pass, 0 fail, 0 skipped, exit 0; includes the
  original three failures and both new regressions.
- Core `npm run build`: exit 0.
- Web `npm run check`: exit 0, no TypeScript errors.
- Web `npm test`: 32 tests, 32 pass, 0 fail, exit 0.
- Web `npm run build`: exit 0 outside the sandbox. The sandbox attempt failed
  on Google Fonts DNS resolution and writing `.next/types/app/content` (EPERM).
- Actual Core HTTP: `/api/v1/health` 200; authenticated `/api/v1/status` 200;
  anonymous `/api/v1/content/overview` 401.
- Actual dev BFF HTTP on loopback: content overview, vocab pagination, grammar
  and IELTS dashboard all return 200. Vocabulary total is 316 fixture records.
- Browser verification: `/content` renders the overview with 316 vocabulary
  records, two fixture decks, one grammar pattern and one exercise, without
  the data-loading error.

Production-mode BFF returns `503 staging_preview_disabled` with the local-only
configuration, as designed; dev-mode verification uses the existing staging
gates. Core status still declares `businessApisReady: false` and
`productionCutoverAllowed: false`. This evidence is local staging verification,
not production acceptance.
