---
phase: quick-260525-szi
plan: 01
subsystem: tests/ops/build-pipeline
tags: [bug-fix, test-isolation, build-pipeline, vitest, powershell, setup-script]
status: complete
dependency-graph:
  requires: []
  provides:
    - "Test no longer corrupts dist/client/index.html, so re-running setup.ps1 after npm test won't serve a fixture as production HTML"
    - "setup.ps1 build-skip optimization fails closed when the cached artifact doesn't reference a hashed asset bundle"
  affects:
    - tests/serve-static.test.ts
    - scripts/setup.ps1
tech-stack:
  added: []
  patterns:
    - "Backup-and-restore for fixtures that share a real-build artifact path"
    - "Content-pattern sanity check (not size) as defense-in-depth for build-skip caches"
key-files:
  created: []
  modified:
    - tests/serve-static.test.ts
    - scripts/setup.ps1
decisions:
  - "Backup-and-restore (Option A) chosen over temp-dir mounts (Option B) and exists-skip (Option C). A keeps the test exercising the real production code path with no index.ts refactor; B was over-invasive; C risked false negatives if the real build happened to lack a `<div id=\"root\">`."
  - "Setup.ps1 sanity check uses ONLY the `/assets/index-` pattern, not a size threshold. A real Vite build is ~400 bytes on this project (HTML references hashed bundles in /assets/, doesn't inline them); the executor's initial 1024-byte threshold would have wrongly flagged every real build as a stub. The asset-reference pattern is the unambiguous distinguishing feature: the fixture has no script tag at all, real builds always do."
  - "Variable name `originalIndexHtml` standardized via verification gate so the backup pattern is greppable."
metrics:
  duration_minutes: 30
  task_count: 1
  files_modified_count: 2
  completed: 2026-05-26
---

# Quick Task 260525-szi: Stop serve-static test from clobbering dist/client/index.html

**One-liner:** Backup-and-restore the real `dist/client/index.html` in `tests/serve-static.test.ts`'s beforeAll/afterAll, and harden `scripts/setup.ps1`'s build-skip check to require a `/assets/index-` reference (catching any stub that sneaks past the mtime check).

## Root Cause

Two layers of fragility allowed a 97-byte test fixture to be served as the production frontend:

1. `tests/serve-static.test.ts` unconditionally overwrote `dist/client/index.html` with a stub HTML in `beforeAll` and left it there in `afterAll`. The file-header comment explicitly acknowledged this ("index.html is part of the real build and left") but the author's intent ("leave real build alone if it exists") was never actually implemented.
2. `scripts/setup.ps1`'s build-skip optimization checked file mtimes only. After `npm test`, the fresh-mtime fixture passed the mtime check and `npm run build` was skipped — the fixture got served as the production SPA, leading to a blank-page browser session.

## What Changed

### `tests/serve-static.test.ts`

- Added describe-scoped `let originalIndexHtml: Buffer | null = null`
- `beforeAll`: if `dist/client/index.html` exists, save its bytes to `originalIndexHtml` before writing the fixture
- `afterAll`: if `originalIndexHtml` is non-null, restore the original bytes; otherwise unlink the fixture
- Rewrote the misleading file-header comment to describe the new backup-and-restore behavior accurately
- ASCII cleanup: replaced 5 em-dashes in test descriptions and the cleanup comment with `--`

### `scripts/setup.ps1`

- Inside the existing `(Test-Path $distServer) -and (Test-Path $distClient)` block, after the mtime check
- If mtimes say "fresh", verify `dist/client/index.html` contains `/assets/index-` (the hashed bundle reference Vite always generates)
- If the pattern is missing, set `$buildStale = $true` with a clear warning so the next `npm run build` regenerates real artifacts

**Why pattern-only, not size + pattern:** A real Vite build on this project is ~400 bytes (the HTML references bundles in /assets/, doesn't inline them). The initial `size -lt 1024` check would have wrongly flagged every real build as a stub. The pattern alone is sufficient — fixtures have no script tag, real builds always do.

## Verification

### Autonomous gates (this Linux WSL host)

| # | Gate | Expected | Actual |
|---|------|----------|--------|
| 1 | ASCII-only across both files | empty | empty (PASS) |
| 2 | `originalIndexHtml` count in test file | >= 3 | 4 (PASS) |
| 3 | `indexSize` count in setup.ps1 | >= 2 | 2 (PASS) |
| 4 | `/assets/index-` count in setup.ps1 | >= 1 | 3 (PASS) |
| 5 | Full `npm test` suite | 613 passed | 613 passed, 1 skipped, 0 failed (PASS) |
| 6 | SHA256 of `dist/client/index.html` stable across `npm test` | unchanged | `737708df...` before AND after (PASS) |
| 7 | pwsh parse-check on setup.ps1 | OK or SKIP | SKIP (pwsh unavailable on this host) |

Gate 6 is the load-bearing proof: before this patch, `npm test` left `dist/client/index.html` as the 97-byte fixture and the SHA256 always changed. With the backup-and-restore in place, the file is byte-identical before and after the test run.

### Deferred to user (Windows end-to-end)

- After pulling: `git pull`, no need to delete `dist/`. Re-run `npm test`. The cached real build should remain intact.
- Re-run `setup.ps1`. Build-skip now requires the `/assets/index-` pattern; if anything ever writes a stub, the warning fires and `npm run build` runs to regenerate.

## Session-limit recovery note

The original executor agent (worktree `agent-a55c2c07cf5297389`) hit the session limit after applying the file edits but before committing or writing this SUMMARY. The orchestrator resumed by copying the modified files from the worktree to main, cleaning up the abandoned worktree (no commits to merge), fixing one bug in the executor's patch (the over-aggressive size check that would have rejected real builds), running verification on main, and committing directly on main.

## Files

- `tests/serve-static.test.ts` (+11 / -7)
- `scripts/setup.ps1` (+14)
