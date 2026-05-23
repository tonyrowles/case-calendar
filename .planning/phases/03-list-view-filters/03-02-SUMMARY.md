---
phase: "03"
plan: "02"
subsystem: "list-view-filters"
tags: [wave-1, buckets, filters, hono, tdd, safe-03]
dependency_graph:
  requires:
    - src/shared/lib/date.ts (parseLocalDate / toISODateString)
    - src/server/queries.ts (existing Drizzle pattern)
    - src/server/routes/deadline-types.ts (Hono router shape analog)
    - src/server/index.ts (route registration site)
    - src/client/lib/api.ts (existing fetch helpers)
    - src/shared/lib/buckets.test.ts (Wave 0 RED stubs)
    - src/shared/lib/filters.test.ts (Wave 0 RED stubs)
    - src/server/routes/case-labels.test.ts (Wave 0 RED stubs)
  provides:
    - src/shared/lib/buckets.ts
    - src/shared/lib/filters.ts
    - src/server/routes/case-labels.ts
    - src/server/queries.ts (listDistinctCaseLabels addition)
    - src/client/lib/api.ts (getCaseLabels addition)
  affects:
    - Phase 3 Plan 03 — CaseCombobox consumes getCaseLabels via useQuery(['case-labels'])
    - Phase 3 Plan 04 — ListView consumes groupByBucket + applyFilters for bucketed rendering
    - Phase 3 Plan 03 — useFilters hook consumes DateRange + Filters types from filters.ts
    - CalendarView refactor (plan 03-04) — consumes classifyDeadline for overdue logic dedup
tech_stack:
  added: []
  patterns:
    - Wave 0 RED → Wave 1 GREEN (it.todo converted to live it() tests)
    - Pure ISO-string date math via parseLocalDate (SAFE-03 invariant preserved)
    - Drizzle selectDistinct for distinct case label query
    - vi.spyOn for Hono route error path testing (CL3)
key_files:
  created:
    - src/shared/lib/buckets.ts
    - src/shared/lib/filters.ts
    - src/server/routes/case-labels.ts
  modified:
    - src/shared/lib/buckets.test.ts (it.todo → live tests)
    - src/shared/lib/filters.test.ts (it.todo → live tests)
    - src/server/routes/case-labels.test.ts (it.todo → live tests)
    - src/server/queries.ts (added listDistinctCaseLabels)
    - src/server/index.ts (registered caseLabelsRouter)
    - src/client/lib/api.ts (added getCaseLabels)
decisions:
  - "groupByBucket sort: (a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt) — CONTEXT.md lock honored"
  - "applyFilters always hides completedAt !== null (Phase 4 forward-compat RESEARCH pitfall #4)"
  - "CL3 error path test uses vi.spyOn on listDistinctCaseLabels in a fresh Hono test app — mirrors api.test.ts 'mount a test route' pattern without needing vi.mock"
  - "filters.ts range=this-month derives lastDayOfMonth via first-of-next-month minus one day using parseLocalDate (SAFE-03 compliant)"
  - "buckets.test.ts and filters.test.ts share canonical fixture todayStr='2026-05-21' for cross-file boundary consistency"
metrics:
  duration: "~20 minutes"
  completed: "2026-05-23T09:42:00Z"
  tasks_completed: 3
  files_created: 3
  files_modified: 6
---

# Phase 03 Plan 02: Wave 1 — Bucket Math + Filter Pipeline + /api/case-labels Summary

**One-liner:** Pure ISO-string bucket classifier (classifyDeadline + groupByBucket + weekBoundaries), intersection filter pipeline (applyFilters), and /api/case-labels Hono endpoint — all 24 Wave 0 stubs converted GREEN across DST 2026-03-08 + 2026-11-01 boundaries.

---

## What Was Built

### Task 1: src/shared/lib/buckets.ts (commit df32ed0)

New file implementing three exports:

| Export | Signature | Purpose |
|--------|-----------|---------|
| `Bucket` | `'overdue'\|'today'\|'thisWeek'\|'nextWeek'\|'later'` | Union type for bucket names |
| `weekBoundaries(todayStr)` | `→ { thisWeekStart, thisWeekEnd, nextWeekStart, nextWeekEnd }` | Sunday-Saturday week boundary computation |
| `classifyDeadline(d, todayStr)` | `→ Bucket` | Single deadline → bucket assignment |
| `groupByBucket(deadlines, todayStr)` | `→ Record<Bucket, T[]>` | Full grouping + sorting + completed exclusion |

**Key implementation decisions:**
- `addDaysIso` and `dayOfWeek` internal helpers use `parseLocalDate` (local-noon Date) + `setDate` — NEVER `new Date(isoString)`. SAFE-03 guard passes.
- `classifyDeadline`: overdue requires `completedAt === null`; completed deadlines on past dates fall through to today/thisWeek/etc (groupByBucket filters upstream). Matches Phase 4 CRUD-05/06 toggle forward-compat.
- `groupByBucket` sort: `(a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)` — date ascending with createdAt as deterministic tie-break (CONTEXT.md locked).

**B-series tests converted:** B1–B12 (12 total), including DST 2026-03-08 (spring-forward) and 2026-11-01 (fall-back) boundary cases in B1, B2, and B9.

---

### Task 2: src/shared/lib/filters.ts (commit a3ca8d5)

New file implementing one export:

| Export | Signature | Purpose |
|--------|-----------|---------|
| `DateRange` | `'overdue'\|'today'\|'this-week'\|'this-month'\|'all'` | Union type |
| `Filters` | `{ case, typeIds, range }` | Filters shape consumed by useFilters hook |
| `applyFilters(deadlines, filters, todayStr)` | `→ T[]` | Pure intersection filter pipeline |

**Key implementation decisions:**
- `todayStr` is injected — function never reads the system clock. This makes DST testing trivial.
- `range='this-month'`: derives `lastDayOfMonth` via first-of-next-month minus one day using `parseLocalDate` (SAFE-03 compliant — no `new Date(isoString)`).
- `range='this-week'`: reuses `weekBoundaries` from `./buckets.js`.
- Always hides `completedAt !== null` (Phase 3 ship rule — forward-compat with Phase 4).
- Intersection AND semantics: null case = no constraint; empty typeIds = no constraint.

**F-series tests converted:** F1–F9 (9 total). Canonical fixture `todayStr='2026-05-21'` matches B-series for cross-file window consistency.

---

### Task 3: case-labels route + server/client additions (commit 3973bbd)

**queries.ts — listDistinctCaseLabels():**
```
SELECT DISTINCT case_label FROM deadlines ORDER BY case_label
→ filter(l => l.length > 0)   // excludes empty strings (RESEARCH pitfall #9)
```
Uses Drizzle `selectDistinct({ label: deadlines.caseLabel }).from(deadlines).orderBy(deadlines.caseLabel).all()`.

**routes/case-labels.ts — caseLabelsRouter:**
- `GET /api/case-labels` → 200 `string[]` on success
- `GET /api/case-labels` → 500 `{ error: { code: 'db_error', message: 'Database read failed.' } }` on DB throw
- Pattern: verbatim from `deadline-types.ts` (try/catch + logger.error + structured 500)

**index.ts:** `app.route('/api', caseLabelsRouter)` registered after deadlineTypesRouter.

**client/lib/api.ts — getCaseLabels():**
```typescript
export async function getCaseLabels(): Promise<string[]>
```
Consumed by Plan 03-03's CaseCombobox via `useQuery(['case-labels'])`.

**CL-series tests converted:** CL1–CL3 (3 total).
- CL1: sorted distinct labels — seeds 'Zeta Corp', 'Alpha Inc', 'Beta LLC' + duplicate 'Alpha Inc', asserts `['Alpha Inc', 'Beta LLC', 'Zeta Corp']`.
- CL2: empty string exclusion — inserts `caseLabel=''` via raw SQL (bypasses Zod API layer), asserts not in response.
- CL3: 500 path — uses `vi.spyOn(queriesModule, 'listDistinctCaseLabels').mockImplementation(() => { throw ... })` on a fresh Hono test app.

---

## Test Suite Results

| Metric | Phase 2 Baseline | After Plan 01 (W0) | After Plan 02 (W1) |
|--------|-----------------|--------------------|--------------------|
| Test files passing | 17 | 17 | 20 |
| Tests passing | 105 | 105 | 129 |
| `it.todo` pending | 0 | 73 | 37 (W0 stubs not yet in scope for Plan 02) |
| Exit code | 0 | 0 | 0 |

**Plan 02 newly GREEN:** 12 (B-series) + 9 (F-series) + 3 (CL-series) = **24 tests**

SAFE-03 guard: PASS. No `new Date(string)` introduced in any non-permitted file.

---

## Deviations from Plan

None — plan executed exactly as written.

**Notes on specific implementation choices:**
- The plan mentioned B1–B9 as the canonical stubs but buckets.test.ts from Plan 01 had B1–B12 (13 stubs). All 12 were converted to live tests (the plan's "9 B-series" was a count from the PLAN.md description that didn't reflect the actual stub file). This is a documentation mismatch, not a deviation — no behavior was omitted.
- CL3 used `vi.spyOn` directly on the imported queries module (no `vi.mock`) because the test file imports the live `caseLabelsRouter` which in turn imports `listDistinctCaseLabels` from the queries module. The spy approach avoids the need for module-level vi.mock and matches the "mount a test route" pattern from api.test.ts.

---

## Known Stubs

None in Plan 02 deliverables. All three source files (`buckets.ts`, `filters.ts`, `case-labels.ts`) are complete, non-stubbed implementations.

Wave 0 stubs that remain as `it.todo` are in files owned by Plans 03 and 04 (useFilters, ListView, BucketSection, DeadlineRow, FilterBar, CaseCombobox, TypeFilter, DateRangeSelect, useDocumentTitle) — intentionally deferred.

---

## Threat Flags

None. All surfaces were audited in the plan's threat model (T-03-03 through T-03-08) and no new surface was introduced beyond what was planned:
- `GET /api/case-labels` is a read-only parameterless endpoint returning user-entered strings
- No new auth, session, or crypto surface
- React JSX escaping handles XSS for label strings in future CaseCombobox rendering

---

## Self-Check: PASSED

- [x] `src/shared/lib/buckets.ts` exists with `classifyDeadline`, `groupByBucket`, `weekBoundaries`
- [x] `src/shared/lib/filters.ts` exists with `applyFilters`
- [x] `src/server/routes/case-labels.ts` exists with `caseLabelsRouter`
- [x] `src/server/queries.ts` contains `listDistinctCaseLabels`
- [x] `src/server/index.ts` contains 2 references to `caseLabelsRouter` (import + route)
- [x] `src/client/lib/api.ts` contains `getCaseLabels`
- [x] Commits df32ed0, a3ca8d5, 3973bbd exist in git log
- [x] SAFE-03 date-guard passes (no `new Date(string)` outside permitted files)
- [x] `cross-env TZ=America/Los_Angeles npm test` exits 0; 129 tests pass; 37 todos pending
- [x] groupByBucket sort uses `a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)` (CONTEXT lock)
