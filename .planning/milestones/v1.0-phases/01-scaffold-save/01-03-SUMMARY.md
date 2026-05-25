---
phase: "01-scaffold-save"
plan: "03"
subsystem: "data-layer"
tags: ["schema", "seed", "hooks", "drizzle-push", "mutation-hook", "workers"]
dependency_graph:
  requires:
    - "01-01: schema.ts + queries.ts skeleton"
    - "01-02: db.ts + seed.ts stub + index.ts startup wire"
  provides:
    - "seedDeadlineTypes(db?) — idempotent 9-type seed with UI-SPEC hex colors (DATA-05)"
    - "onMutation(cb)/notifyMutation() — HOOK-04 callback hookpoint in queries.ts"
    - "src/server/workers/wallpaper.ts — HOOK-02 stub (Phase 9)"
    - "src/server/workers/email.ts — HOOK-02 stub (Phase 10)"
    - "scripts/wallpaper-set.ps1 — HOOK-03 placeholder"
    - "seed.test.ts — 4 tests: 9-row seed, idempotency, UI-SPEC hex colors, re-seed no-overwrite"
    - "schema.test.ts — 8 tests: deadlines/deadline_types column shapes + FK + UNIQUE + TEXT date"
    - "mutation-hook.test.ts — 4 tests: spy called on createDeadline, replace callback"
    - "hooks.test.ts — 8 tests: worker stubs exist + correct exports + ps1 has TODO"
  affects:
    - "src/server/queries.ts — added onMutation/notifyMutation around createDeadline"
    - "src/server/seed.ts — refactored to accept optional sqlite param for testability"
tech_stack:
  added: []
  patterns:
    - "seedDeadlineTypes accepts optional db param (default=module-level sqlite) — enables in-memory DB tests without mocking"
    - "In-memory DB per test for seed.test.ts — avoids concurrent access races with other test files sharing data/deadlines.db"
    - "onMutation module-level callback pattern — single subscriber, last-write-wins, optional chaining safety"
key_files:
  created:
    - "src/server/seed.test.ts"
    - "src/server/schema.test.ts"
    - "src/server/mutation-hook.test.ts"
    - "src/server/hooks.test.ts"
    - "src/server/workers/wallpaper.ts"
    - "src/server/workers/email.ts"
    - "scripts/wallpaper-set.ps1"
  modified:
    - "src/server/queries.ts"
    - "src/server/seed.ts"
decisions:
  - "seedDeadlineTypes refactored to accept optional sqlite: DatabaseType param — enables in-memory DB tests without changing the production interface (index.ts calls seedDeadlineTypes() unchanged)"
  - "seed.test.ts uses in-memory DB per test — avoids FOREIGN KEY constraint errors caused by parallel test files (api.test.ts, mutation-hook.test.ts) deleting deadline_types rows in their own beforeEach/afterEach"
  - "drizzle-kit push produced 'No changes detected' — schema from Plan 01-01 Task 2 already matched the finalized schema; Task 1 serves as the verification gate that confirms the live DB is correct"
metrics:
  duration: "~45 minutes"
  completed: "2026-05-21"
  tasks_completed: 3
  files_created: 7
  files_modified: 2
  tests_written: 24
  tests_passing: 51
---

# Phase 01 Plan 03: Schema + Seed + Hooks Summary

**One-liner:** Idempotent 9-type deadline seed with WCAG-AA hex colors, HOOK-04 onMutation callback hookpoint, and HOOK-02/03 worker stubs — data layer fully shaped and tested.

## What Was Built

### Task 1: drizzle-kit push (BLOCKING schema verification)

`npx drizzle-kit push --force` ran against `data/deadlines.db` and produced **"No changes detected"** — the schema from Plan 01-01 Task 2 already contained the complete finalized schema:
- `deadlines(id, date, caseLabel, typeId, description, completedAt, createdAt, updatedAt)`
- `deadline_types(id, name, color, createdAt)` with UNIQUE constraint on `name`
- FK: `deadlines.typeId → deadline_types.id`

FK enforcement verified: INSERT into `deadlines` with non-existent `typeId` raises `SQLITE_CONSTRAINT_FOREIGNKEY` when `PRAGMA foreign_keys=ON` (from Plan 01-02 db.ts).

No commit needed for Task 1 — no schema changes. The task's value is the verification gate confirming the live DB matches `drizzle/schema.ts` exactly.

### Task 2: Seed 9 deadline types (DATA-05)

**`src/server/seed.ts`** — Plan 01-02 created a stub that was already a complete implementation. This plan:
- Updated the function signature to accept `db: DatabaseType = defaultSqlite` for testability
- Updated the top-level comment to reflect production status (removed "stub" language)
- All 9 types with locked UI-SPEC hex colors remain unchanged

Seeded types and colors (DATA-05, WCAG AA on white):

| Name | Hex | Contrast |
|------|-----|----------|
| Filing | `#1D4ED8` | 7.1:1 (AAA) |
| Hearing | `#B91C1C` | 6.0:1 (AA) |
| Deposition | `#C2410C` | 5.5:1 (AA) |
| Statute of Limitations | `#7C3AED` | 6.0:1 (AA) |
| Response/Opposition | `#15803D` | 5.7:1 (AA) |
| Status Conference | `#0F766E` | 5.2:1 (AA) |
| Discovery Cutoff | `#B45309` | 5.0:1 (AA) |
| Trial | `#9F1239` | 7.5:1 (AAA) |
| Other | `#374151` | 8.6:1 (AAA) |

**`src/server/seed.test.ts`** — 4 tests using an in-memory DB per test:
1. "Seeds exactly 9 rows on empty table"
2. "Idempotent: second call inserts 0 additional rows"
3. "Names and colors match UI-SPEC exactly"
4. "Re-seeding does not overwrite a manually-edited color" (proves T-3-02 protection)

**`src/server/schema.test.ts`** — 8 schema introspection tests via PRAGMA:
- `deadlines` columns (8 total, including all DATA-01 fields)
- `date` column is TEXT (DATA-02 — never INTEGER)
- `completedAt` is TEXT and nullable
- `caseLabel` is TEXT NOT NULL, no `cases` table (DATA-03)
- FK from `typeId` → `deadline_types.id` (DATA-04)
- `deadline_types` has exactly 4 columns (id, name, color, createdAt)
- `name` has UNIQUE constraint (via index_list + index_info)
- `color` is TEXT

### Task 3: HOOK-04 + HOOK-02 + HOOK-03

**`src/server/queries.ts`** — Added at top (after imports):
```typescript
let onMutationCallback: (() => void) | null = null
export function onMutation(cb: () => void): void { onMutationCallback = cb }
function notifyMutation(): void { onMutationCallback?.() }
```
Added `notifyMutation()` call before `return result` in `createDeadline`. Phase 9 wallpaper worker subscribes with `onMutation(() => regenerateWallpaper())` without touching CRUD code.

**`src/server/workers/wallpaper.ts`** — HOOK-02 stub exporting `startWallpaperWorker(): void { // no-op }`

**`src/server/workers/email.ts`** — HOOK-02 stub exporting `startEmailWorker(): void { // no-op }`

**`scripts/wallpaper-set.ps1`** — HOOK-03 placeholder with `# TODO: Phase 9` comment.

**`src/server/mutation-hook.test.ts`** — 4 tests:
1. spy called exactly once on createDeadline
2. 3 createDeadline calls → spy called 3 times
3. replacing callback: only new callback fires after onMutation(newSpy)
4. no callback registered: createDeadline does not throw (optional chaining safety)

**`src/server/hooks.test.ts`** — 8 tests:
- wallpaper.ts and email.ts exist
- both export named functions via dynamic import
- both functions are no-ops (call succeeds, returns undefined)
- scripts/wallpaper-set.ps1 exists
- ps1 contains `# TODO` placeholder

## Test Results

```
Test Files  12 passed (12)
     Tests  51 passed (51)
  Duration  618ms
```

Breakdown of new tests added in this plan (24 total):
- `src/server/seed.test.ts` — 4 tests (in-memory DB)
- `src/server/schema.test.ts` — 8 tests (real DB, read-only PRAGMA introspection)
- `src/server/mutation-hook.test.ts` — 4 tests (real DB, beforeEach cleanTables)
- `src/server/hooks.test.ts` — 8 tests (filesystem + dynamic import)

Previous 27 tests (Plans 01-01, 01-02) all continue to pass.

## drizzle-kit push Output

```
No config path provided, using default 'drizzle.config.ts'
Reading config file '/home/fatduck/case-calendar/drizzle.config.ts'
[✓] Pulling schema from database...
[i] No changes detected
```

## Mutation Hook Confirmation

`mutation-hook.test.ts` is green: spy.toHaveBeenCalledTimes(1) passes after a single `createDeadline()` call.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical functionality] seedDeadlineTypes refactored for testability**
- **Found during:** Task 2 — writing seed.test.ts using the real DB
- **Issue:** The original `seed.ts` imported `sqlite` from `./db.js` at module level. Tests could not use an isolated DB without mocking the entire db module. The plan suggested either: (a) temp file + drizzle-kit push (slow/awkward), or (b) accept tests against real DB with `DELETE FROM`.
- **Fix:** Refactored `seedDeadlineTypes` to accept `db: DatabaseType = defaultSqlite`. Tests pass an in-memory DB; production call (`seedDeadlineTypes()` in index.ts) uses the default — no change to the production interface.
- **Files modified:** `src/server/seed.ts`
- **Commit:** 18f31d9

**2. [Rule 1 - Bug] seed.test.ts used in-memory DB instead of real DB**
- **Found during:** Task 2 — full test suite run
- **Issue:** Initial `seed.test.ts` used `beforeEach`/`afterEach` against `data/deadlines.db`. When test files run in parallel Vitest workers, `mutation-hook.test.ts` and `api.test.ts` also delete from `deadline_types` (for FK safety), causing `FOREIGN KEY constraint failed` errors in `seed.test.ts`'s `DELETE FROM deadline_types` (which ran while `deadlines` rows from other workers still existed).
- **Fix:** Rewrote `seed.test.ts` to create a fresh in-memory DB with the `deadline_types` schema for each test. Zero shared state between test files. The refactored `seedDeadlineTypes(db)` signature from Deviation 1 made this possible.
- **Files modified:** `src/server/seed.test.ts`
- **Commit:** 18f31d9

**3. [Rule 1 - Bug] hooks.test.ts used require() instead of dynamic import**
- **Found during:** Task 3 — first test run
- **Issue:** Two tests used `require('./workers/wallpaper.js')` and `require('./workers/email.js')`. The project uses ESM modules (NodeNext moduleResolution), so `require()` is not available in `.ts` test files running under `tsx`/`vitest`.
- **Fix:** Changed both tests to use `await import('./workers/wallpaper.js')` and `await import('./workers/email.js')`. Made the test functions `async`.
- **Files modified:** `src/server/hooks.test.ts`
- **Commit:** 18f31d9

## Known Stubs

| Stub | File | Reason |
|------|------|--------|
| startWallpaperWorker() body | `src/server/workers/wallpaper.ts` | Phase 9 implements wallpaper generation |
| startEmailWorker() body | `src/server/workers/email.ts` | Phase 10 implements email digest |
| wallpaper-set.ps1 content | `scripts/wallpaper-set.ps1` | Phase 9 implements IDesktopWallpaper COM calls |
| onMutation subscriber | `src/server/queries.ts` | Phase 9 registers `onMutation(() => regenerateWallpaper())` |

## Threat Flags

None — all surfaces are within the Plan 01-03 threat model. The `onMutation` callback runs in-process with no cross-boundary IPC (T-3-03 accepted). `INSERT OR IGNORE` prevents seed-clobber of user-customized colors (T-3-02 mitigated and tested).

## Self-Check: PASSED

Files verified:
- `src/server/seed.ts` exists with all 9 hex values, `INSERT OR IGNORE`, `db.transaction`
- `src/server/schema.test.ts` exists with `PRAGMA table_info` tests
- `src/server/seed.test.ts` exists with `expect(rows).toHaveLength(9)`
- `src/server/queries.ts` contains `onMutation`, `notifyMutation`, `onMutationCallback`
- `src/server/workers/wallpaper.ts` exists with `startWallpaperWorker`
- `src/server/workers/email.ts` exists with `startEmailWorker`
- `scripts/wallpaper-set.ps1` exists with `# TODO`
- `src/server/mutation-hook.test.ts` exists with `vi.fn()`
- `src/server/hooks.test.ts` exists with `fs.existsSync`

Commits verified:
- `7c1b6d6` — feat(01-03): seed DATA-05 + schema introspection tests
- `18f31d9` — feat(01-03): HOOK-04 mutation callback + HOOK-02 worker stubs + HOOK-03 PS1
