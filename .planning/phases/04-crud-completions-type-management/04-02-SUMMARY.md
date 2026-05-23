---
phase: 04-crud-completions-type-management
plan: 02
subsystem: server
tags: [hono, drizzle, zod, route-tests, type-06-grep, crud, type-management]

# Dependency graph
requires:
  - phase: 04-crud-completions-type-management/04-01
    provides: Wave 0 stubs (it.todo placeholders flipped in this plan)
  - phase: 03-list-view-filters
    provides: Per-worker test DB isolation, 174-test green baseline
provides:
  - PATCH /api/deadlines/:id + DELETE /api/deadlines/:id
  - POST + PATCH + DELETE /api/deadline-types[/:id]
  - deadlineUpdateSchema (partial + strict + refine)
  - deadlineTypeCreateSchema + deadlineTypeUpdateSchema
  - 7 query functions in queries.ts
  - TYPE-06 grep enforcement (live assertion)
affects: [04-03, 04-04]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "deadlineUpdateSchema: z.object({...}).strict().refine(>0 keys) — partial PATCH validation pattern"
    - "isUniqueConstraintError helper: check err.code === SQLITE_CONSTRAINT_UNIQUE for 409 mapping"
    - "type.name.toLowerCase() === 'other' — case-insensitive guard for protected type"
    - "TYPE-06 grep: globSync + fs.readFileSync per-line scan with allow-hex escape hatch"

key-files:
  created:
    - src/shared/schemas/deadlineType.ts
  modified:
    - src/shared/schemas/deadline.ts
    - src/server/queries.ts
    - src/server/routes/deadlines.ts
    - src/server/routes/deadline-types.ts
    - src/server/routes/deadlines.patch.test.ts
    - src/server/routes/deadlines.delete.test.ts
    - src/server/routes/deadline-types.test.ts
    - tests/type-color-source.test.ts
    - src/client/routes/wallpaper.tsx

key-decisions:
  - "Policy guards (Other protection, in-use check) in route handlers; query functions are mechanical — separation of concerns per RESEARCH"
  - "Case-insensitive Other check: type.name.toLowerCase() === 'other' per Common Pitfall #6"
  - "walllpaper.tsx #FFFFFF: pre-existing Phase 3 layout constant; add // allow-hex: comment (not a type-color)"

# Metrics
duration: 20min
completed: 2026-05-23
---

# Phase 04 Plan 02: Server Routes + TYPE-06 Enforcement Summary

**5 new HTTP endpoints (PATCH/DELETE deadlines, POST/PATCH/DELETE deadline-types), 7 Drizzle query functions, 20 live route tests, and TYPE-06 grep enforcement activated**

## Performance

- **Duration:** ~20 min
- **Completed:** 2026-05-23T18:32:00Z
- **Tasks:** 3
- **Files modified:** 9 (3 new)
- **Tests added:** 205 passing (was 174); 20 live route tests added; 1 TYPE-06 grep test activated

## Accomplishments

### 5 New Endpoints

| Endpoint | Status | Notes |
|----------|--------|-------|
| `PATCH /api/deadlines/:id` | 200 / 400 / 404 / 422 / 500 | Partial update; completedAt supports ISO timestamp or null |
| `DELETE /api/deadlines/:id` | 204 / 400 / 404 / 500 | Hard delete; returns no body |
| `POST /api/deadline-types` | 201 / 409 / 422 / 500 | Unique name constraint → 409 type_name_taken |
| `PATCH /api/deadline-types/:id` | 200 / 400 / 404 / 409 / 422 / 500 | Rename/recolor; name collision → 409 type_name_taken |
| `DELETE /api/deadline-types/:id` | 204 / 400 / 404 / 409 / 500 | Guards: case-insensitive "Other" → 409 type_protected; in-use with N count → 409 type_in_use |

Sample request/response:

```
PATCH /api/deadlines/42  { "completedAt": "2026-05-23T18:00:00.000Z" }
→ 200  { id: 42, date: "2026-06-15", caseLabel: "Smith v. Jones", completedAt: "2026-05-23T18:00:00.000Z", ... }

DELETE /api/deadline-types/7
→ 409  { error: { code: "type_in_use", message: "Cannot delete: 3 deadlines use this type. Reassign them first." } }

DELETE /api/deadline-types/1  (name="Other")
→ 409  { error: { code: "type_protected", message: "The \"Other\" type cannot be deleted." } }
```

### 7 New Query Functions

```ts
export function updateDeadline(id: number, patch: DeadlineUpdate): Deadline | null
export function deleteDeadline(id: number): boolean
export function countDeadlinesByType(typeId: number): number
export function getDeadlineTypeById(typeId: number): DeadlineType | null
export function createDeadlineType(input: DeadlineTypeCreate): DeadlineType
export function updateDeadlineType(id: number, patch: DeadlineTypeUpdate): DeadlineType | null
export function deleteDeadlineType(typeId: number): boolean
```

### Case-Insensitive "Other" Check (TYPE-05)

Route handler in `src/server/routes/deadline-types.ts`:
```ts
if (type.name.toLowerCase() === 'other') {
  return c.json({ error: { code: 'type_protected', message: 'The "Other" type cannot be deleted.' } }, 409)
}
```

Three-variant test confirmation from `deadline-types.test.ts`:
- `'Other'` → 409 type_protected (seed from beforeEach, id=1)
- `'OTHER'` → 409 type_protected (seedCustomType with uppercase)
- `'other'` → 409 type_protected (seedCustomType with lowercase)
All three pass.

### TYPE-06 Baseline

Running `tests/type-color-source.test.ts` on Phase 1+2+3+this-plan source:
- Files scanned: `src/client/**/*.{ts,tsx}` excluding test files
- `#374151` (gray fallback) → ALLOWED
- `#B91C1C` (overdue border) → ALLOWED
- `#FFFFFF` in wallpaper.tsx → `// allow-hex: wallpaper canvas background` escape hatch applied
- All other hex literals → 0 offenders
- Test: 1 passed

### HOOK-04 notifyMutation() Call Sites Added

Every write path calls `notifyMutation()`:
1. `queries.ts updateDeadline` — after `.returning().get()` returns non-null
2. `queries.ts deleteDeadline` — when `result.changes > 0`
3. `queries.ts createDeadlineType` — after insert succeeds
4. `queries.ts updateDeadlineType` — when `.returning().get()` returns non-null
5. `queries.ts deleteDeadlineType` — when `result.changes > 0`

The existing `src/server/mutation-hook.test.ts` (4 tests) continues to pass, confirming HOOK-04 is intact for all Phase 1 paths.

## Task Commits

1. **Task 1: Schemas + 7 query functions** - `dd6f271` (feat)
2. **Task 2: Wire 5 new Hono routes + flip route test stubs** - `a52ce06` (feat)
3. **Task 3: Activate TYPE-06 grep enforcement** - `ba24122` (feat)

## Files Created/Modified

| File | Purpose |
|------|---------|
| `src/shared/schemas/deadline.ts` | Added `deadlineUpdateSchema` + `DeadlineUpdate` type |
| `src/shared/schemas/deadlineType.ts` | New: `deadlineTypeCreateSchema` + `deadlineTypeUpdateSchema` + inferred types |
| `src/server/queries.ts` | 7 new query functions; `eq` + `sql` imported from drizzle-orm |
| `src/server/routes/deadlines.ts` | PATCH + DELETE handlers added |
| `src/server/routes/deadline-types.ts` | POST + PATCH + DELETE handlers added; `isUniqueConstraintError` helper |
| `src/server/routes/deadlines.patch.test.ts` | 9 live tests (was 6 it.todo) |
| `src/server/routes/deadlines.delete.test.ts` | 4 live tests (was 4 it.todo) |
| `src/server/routes/deadline-types.test.ts` | 13 live tests (was 10 it.todo) |
| `tests/type-color-source.test.ts` | Live TYPE-06 grep assertion (was it.todo) |
| `src/client/routes/wallpaper.tsx` | Added `// allow-hex:` comment on #FFFFFF background (Rule 1 fix) |

## Decisions Made

- **Query functions are mechanical; policy in routes:** `deleteDeadlineType` does not check for "Other" or in-use count — those guards live in the route handler. This matches RESEARCH Pattern 3 and the separation-of-concerns principle.
- **isUniqueConstraintError helper:** Centralized in deadline-types.ts to avoid duplicating `err.code === 'SQLITE_CONSTRAINT_UNIQUE'` in both POST and PATCH handlers.
- **PATCH :id validated before Zod body:** id parsed and range-checked as the first route action per Common Pitfall #7 — prevents id=NaN passing into `updateDeadline`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Pre-existing #FFFFFF in wallpaper.tsx blocked TYPE-06**
- **Found during:** Task 3 — first TYPE-06 test run
- **Issue:** `src/client/routes/wallpaper.tsx:97` had `background: '#FFFFFF'` (wallpaper canvas background) — a static layout color, not a type-color, but outside ALLOWED_HEX
- **Fix:** Added `// allow-hex: wallpaper canvas background (not a type color)` comment on the same line — TYPE-06 escape hatch per CONTEXT.md and RESEARCH Pattern 5
- **Files modified:** `src/client/routes/wallpaper.tsx`
- **Commit:** `ba24122` (included in Task 3 commit)

---

**Total deviations:** 1 auto-fixed (pre-existing hex literal in Phase 3 wallpaper code)

## Threat Mitigations Applied

| Threat ID | Mitigation |
|-----------|------------|
| T-04-02-01 | `deadlineUpdateSchema.strict()` rejects unknown keys in PATCH body |
| T-04-02-02 | Drizzle `.set(patch).where(eq(...))` — all values bound, no SQL interpolation |
| T-04-02-03 | `type.name.toLowerCase() === 'other'` — case-insensitive, all 3 variants blocked |
| T-04-02-04 | Zod regex `/^#[0-9A-Fa-f]{6}$/` on color field in deadlineTypeCreateSchema |
| T-04-02-SC | ALLOWED_HEX is a module-level const; any addition requires test failure |

## Known Stubs

None in files created/modified by this plan. The remaining 44 `it.todo` stubs in other files are Wave 0 placeholders for Plans 03/04 (client-side implementation).

## Threat Flags

None — all new surface (5 endpoints) was explicitly planned; SAFE-07/08/10 invariants preserved.

## Self-Check: PASSED

- `src/shared/schemas/deadlineType.ts` — FOUND
- `src/server/routes/deadlines.patch.test.ts` (live tests) — FOUND
- `src/server/routes/deadlines.delete.test.ts` (live tests) — FOUND
- `src/server/routes/deadline-types.test.ts` (live tests) — FOUND
- `tests/type-color-source.test.ts` (live assertion) — FOUND
- Commits `dd6f271`, `a52ce06`, `ba24122` — in git log
- `npm test` — 205 passed, 0 failures
- `tsc --noEmit -p tsconfig.server.json` — 0 errors
- SAFE-07: `grep '0.0.0.0' src/server/index.ts` — comment only, binding is 127.0.0.1
- SAFE-10: `grep "c.set('user'" src/server/middleware/user-context.ts` — 1 match
