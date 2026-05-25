---
phase: "02"
plan: "01"
subsystem: test-infrastructure
tags: [wave-0, test-stubs, safe-03, nyquist, foundations]
dependency_graph:
  requires: [01-scaffold-save]
  provides: [wave-0-test-stubs, narrowed-safe-03-guard]
  affects: [02-02-PLAN.md, 02-03-PLAN.md, 02-04-PLAN.md]
tech_stack:
  added: []
  patterns: [it.todo stubs, two-grep SAFE-03 guard, jsdom-per-file directive]
key_files:
  created:
    - src/client/components/calendar/CalendarView.test.tsx
    - src/client/components/calendar/EventPill.test.tsx
    - src/client/hooks/useTypeColors.test.ts
    - src/client/routes/wallpaper.test.tsx
  modified:
    - tests/date-guard.test.ts
decisions:
  - "SAFE-03 guard uses two fixed-string greps (double-quote and single-quote) rather than a Perl-mode regex — portable across GNU and BSD grep"
  - "CalendarView 3-arg mapDeadlinesToEvents(deadlines, todayStr, typesById) signature locked in this plan; Plan 03 implements against it without renegotiation"
  - "App.test.tsx intentionally NOT created — App-level integration tests deferred to Phase 2 verify-phase manual smoke gate (brittle against Phase 5 layout churn)"
  - "useTypeColors.test.ts has no jsdom directive — pure logic hook test runs in Node environment"
metrics:
  duration: "~15 minutes"
  completed: "2026-05-23T06:10:09Z"
  tasks_completed: 2
  files_modified: 5
---

# Phase 02 Plan 01: Wave 0 Test Foundations Summary

Wave 0 test infrastructure: narrowed SAFE-03 grep guard to string-arg-only forms and created four `it.todo` stub files covering every Phase 2 requirement before implementation begins.

## What Was Built

### Task 1: Narrow SAFE-03 Grep Guard (commit: 51dee09)

**File:** `tests/date-guard.test.ts`

The existing broad grep `new Date(` was replaced with two separate fixed-string greps:
- `grep -rn 'new Date("'` — catches double-quote string-arg form
- `grep -rn "grep -rn \"new Date('"` — catches single-quote string-arg form

The combined output is asserted empty. This allows the safe bare `new Date()` (no args, returns current time) that CalendarView and WallpaperView need for `toISODateString(new Date())`, while still blocking the dangerous `new Date(dateString)` form that causes DST off-by-one bugs.

All four exclusions are preserved: `*date.ts`, `*.test.ts`, `*.test.tsx`, `*db-init.ts`.

The JSDoc comment was updated to explicitly state: "Pattern matches `new Date("...")` and `new Date('...')` only — bare `new Date()` is allowed everywhere because it returns the current time and carries no off-by-one risk."

**Result:** 1 passing test. The guard continues to cover all of `src/` including the new Phase 2 directories `src/client/components/calendar/**` and `src/client/routes/`.

### Task 2: Wave 0 Test Stubs (commit: c196498)

Four new colocated test stub files created. All stubs use `it.todo(...)` exclusively — no imports from not-yet-existing implementation files. The test suite reports them as pending (yellow todo) without failing CI.

| File | Environment | it.todo Count | Requirements Covered |
|------|-------------|---------------|----------------------|
| `src/client/components/calendar/CalendarView.test.tsx` | jsdom | 22 | VIEW-01, VIEW-02, SAFE-01, SAFE-02 |
| `src/client/components/calendar/EventPill.test.tsx` | jsdom | 7 | VIEW-01 |
| `src/client/hooks/useTypeColors.test.ts` | Node (no jsdom) | 5 | HOOK-05 |
| `src/client/routes/wallpaper.test.tsx` | jsdom | 8 | HOOK-01 |

**CalendarView.test.tsx describes:**
- `mapDeadlinesToEvents` (M1-M11): ISO date round-trip, DST boundary dates (2026-03-08, 2026-03-09, 2026-11-01, 2026-11-02), completedAt filtering, isOverdue logic, typeName resolution from 3-arg typesById Map
- FullCalendar props (C1-C4): firstDay:0, dayMaxEvents:3, editable:false, moreLinkClick:"popover"
- Today cell (C5-C7): amber-100 background, "Today" label, CSS override
- States (C8-C9): loading skeleton, ErrorBanner
- EventPill wiring (C10-C11): TYPE_ABBREV lookup, typeName populated at map time

**3-arg signature locked:**
```typescript
mapDeadlinesToEvents(
  deadlines: Deadline[],
  todayStr: string,
  typesById: Map<number, DeadlineType>
): Array<{ id, start, allDay, extendedProps: { caseLabel, typeId, typeName, description, isOverdue } }>
```

**Explicit omission:** `src/client/App.test.tsx` was NOT created. The App-level integration (toggle → calendar mount → dateClick → form pre-fill) is deferred to the Phase 2 verify-phase manual smoke gate. Plan 04 tests the `DeadlineForm selectedDate` prop wiring at the component level instead.

## Test Suite Results

```
Test Files: 13 passed | 4 skipped (17)
     Tests: 56 passed | 42 todo (98)
```

- Phase 1 baseline (55 passing tests) preserved — 56 passed means 1 additional test was already in the suite
- 42 new `it.todo` stubs visible in vitest output as pending (yellow)
- 0 failing tests
- Exit code 0

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

The four test stub files (`it.todo` entries) are intentional Wave 0 stubs. They do not prevent any plan goal from being achieved — their purpose IS to be stubs. Each downstream plan (02-02, 02-03, 02-04) converts its assigned `it.todo` entries to live `it()` tests as it implements the corresponding feature.

## Threat Flags

None. This plan modifies test code only — no new runtime trust boundaries, no network endpoints, no auth paths, no schema changes.

## Self-Check: PASSED

- [x] `tests/date-guard.test.ts` exists and modified
- [x] `src/client/components/calendar/CalendarView.test.tsx` exists (22 it.todo)
- [x] `src/client/components/calendar/EventPill.test.tsx` exists (7 it.todo)
- [x] `src/client/hooks/useTypeColors.test.ts` exists (5 it.todo)
- [x] `src/client/routes/wallpaper.test.tsx` exists (8 it.todo)
- [x] `src/client/App.test.tsx` does NOT exist
- [x] Commit 51dee09 exists (Task 1)
- [x] Commit c196498 exists (Task 2)
- [x] `npm test` exits 0 with 56 passed, 42 todo, 0 failing
- [x] Nyquist contract satisfied: every Phase 2 requirement has a named `it.todo` stub
