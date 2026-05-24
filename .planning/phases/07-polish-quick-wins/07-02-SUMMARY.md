---
phase: 07-polish-quick-wins
plan: "02"
subsystem: client
tags: [keyboard, jump-to-date, fullcalendar, dialog, fc-date-flash, kbd-08, polish]
dependency_graph:
  requires: []
  provides:
    - JumpToDateDialog component (shadcn Dialog + Calendar)
    - CalendarViewHandle.jumpToDate(isoDateStr) imperative method
    - fc-date-flash CSS animation
    - g shortcut in useKeyboardShortcuts
  affects:
    - src/client/App.tsx
    - src/client/components/calendar/CalendarView.tsx
    - src/client/components/calendar/calendar.css
    - src/client/hooks/useKeyboardShortcuts.ts
    - src/client/components/help/ShortcutsDialog.tsx
tech_stack:
  added: []
  patterns:
    - TDD Red/Green per task
    - shadcn Dialog wrapping shadcn Calendar for date picker modal
    - useImperativeHandle extending CalendarViewHandle with jumpToDate
    - setTimeout(0) -> querySelector -> classList toggle for post-navigation flash
    - CSS @keyframes for declarative animation (JSDOM-friendly)
key_files:
  created:
    - src/client/components/JumpToDateDialog.tsx
    - src/client/components/JumpToDateDialog.test.tsx
  modified:
    - src/client/hooks/useKeyboardShortcuts.ts
    - src/client/hooks/useKeyboardShortcuts.test.ts
    - src/client/components/help/ShortcutsDialog.tsx
    - src/client/components/help/ShortcutsDialog.test.tsx
    - src/client/components/calendar/CalendarView.tsx
    - src/client/components/calendar/CalendarView.test.tsx
    - src/client/components/calendar/calendar.css
    - src/client/App.tsx
    - src/client/App.layout.test.tsx
decisions:
  - "gotoDate receives ISO string directly (no new Date() wrapper) — RESEARCH Finding 2, SAFE-03 compliant"
  - "setTimeout(0) before DOM query ensures FC re-renders new month before querySelector runs — Pitfall 4"
  - "CSS @keyframes chosen over JS animation — declarative, JSDOM-friendly for tests"
  - "Calendar mock strategy in JumpToDateDialog.test.tsx: vi.mock the shadcn Calendar to expose a stub button, avoiding react-day-picker internal navigation in jsdom"
  - "ShortcutsDialog.test.tsx row/key count updated from 8/9 to 9/10 to reflect new g-row (Rule 1 auto-fix)"
metrics:
  duration: "~25 minutes"
  completed: "2026-05-24T05:24:43Z"
  tasks_completed: 2
  files_changed: 10
---

# Phase 7 Plan 02: Jump-to-Date Dialog + g Shortcut Summary

**One-liner:** `g` keyboard shortcut opens a shadcn Dialog+Calendar date picker; selecting a date calls `CalendarView.jumpToDate(isoStr)` which navigates FC via `gotoDate` and flashes the target cell with a 1.5s amber CSS animation.

## Tasks Completed

| Task | Description | Commits |
|------|-------------|---------|
| 1 | JumpToDateDialog + g shortcut + ShortcutsDialog g-row | df76717 (RED), 6216585 (GREEN) |
| 2 | CalendarView.jumpToDate + fc-date-flash + App.tsx wiring | 2200409 (RED), b5d4ee6 (GREEN) |

## What Was Built

### JumpToDateDialog (`src/client/components/JumpToDateDialog.tsx`)
New component wrapping `shadcn Dialog` with `shadcn Calendar (react-day-picker v10)`. Props: `open`, `onOpenChange`, `onDateSelect(isoDateStr)`. The `onSelect` callback converts the selected `Date` to `YYYY-MM-DD` via `toISODateString` (SAFE-03 compliant — uses local getters, not `toISOString().slice(0,10)`). Esc-to-close handled entirely by Radix Dialog built-in. No footer buttons. `max-w-sm` sizing per UI-SPEC.

### CalendarView.jumpToDate
Extended `CalendarViewHandle` interface with `jumpToDate(isoDateStr: string)`. Implementation:
1. Calls `calendarApiRef.current?.getApi().gotoDate(isoDateStr)` — ISO string passed directly as `DateInput` (RESEARCH Finding 2)
2. `setTimeout(0)` yields so FC re-renders the new month before DOM query (Pitfall 4)
3. Queries `[data-date="${isoDateStr}"]`, removes `fc-date-flash`, forces reflow via `offsetHeight`, re-adds `fc-date-flash` for rapid re-trigger support
4. Second `setTimeout(1500)` removes the class to end animation

### fc-date-flash CSS (calendar.css)
`@keyframes fc-date-flash` uses amber outline (#B45309, matching `text-amber-700` / today-cell treatment). 1.5s duration with fade-in at 20%, hold at 80%, fade-out at 100%. `.fc-date-flash` class applies the animation with `ease-in-out forwards`.

### useKeyboardShortcuts.ts
Extended `ShortcutHandlers` interface with `onJumpToDate: () => void`. Added `case 'g':` between `case 't':` and `case 'j':` in the keydown switch. KBD-08 typing guard auto-applies (existing infrastructure, no changes needed).

### ShortcutsDialog.tsx
Added `g` → "Jump to date" row immediately after the `t`/jump-to-today row, per plan spec.

### App.tsx
- Import `JumpToDateDialog`
- `[jumpDialogOpen, setJumpDialogOpen]` state alongside other dialog state
- `onJumpToDate` useCallback handler sets `jumpDialogOpen(true)`
- Wired to `useKeyboardShortcuts` alongside other handlers
- `<JumpToDateDialog>` mounted unconditionally with `onDateSelect` that calls `setJumpDialogOpen(false)` then `calendarRef.current?.jumpToDate(isoDateStr)`

## Tests Written

| File | Tests | Coverage |
|------|-------|----------|
| JumpToDateDialog.test.tsx | 5 (Tests 1-5) | open/close, date-select ISO conversion, Esc behavior, sr-only description |
| useKeyboardShortcuts.test.ts | 2 (Tests 6-7) | g fires onJumpToDate, KBD-08 guard blocks g in INPUT |
| CalendarView.test.tsx | 4 (JD1-JD4) | handle exposure, no-throw on call, classList flash sequence, no-op on null cell |
| App.layout.test.tsx | 1 | g opens JumpToDateDialog by title (full wiring integration) |

**Total new tests: 12**. Full suite: 415 passed, 1 skipped (pre-existing skip).

## Verification

- All 12 new tests green under `TZ=America/Los_Angeles`
- All pre-existing tests remain green (full suite 415 passed)
- SAFE-03 grep gate: no `new Date(isoDateString)` introduced in `JumpToDateDialog.tsx` or `CalendarView.tsx`
- ShortcutsDialog lists `g` → "Jump to date" row (verified by ShortcutsDialog.test.tsx key assertion)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] ShortcutsDialog.test.tsx row/key count assertions were outdated**
- **Found during:** Task 2 verification (full suite run)
- **Issue:** Existing test asserted 8 rows and 9 keys. Adding the `g` row increased to 9 rows and 10 keys, causing a test failure.
- **Fix:** Updated assertions to `toHaveLength(9)` and added `'g'` to `expectedKeys` array. Comment updated to reflect 10 keys.
- **Files modified:** `src/client/components/help/ShortcutsDialog.test.tsx`
- **Commit:** b5d4ee6 (bundled with Task 2 GREEN commit)

## TDD Gate Compliance

Both tasks followed RED/GREEN pattern:

1. Task 1: `test(07-02)` commit df76717 (RED) → `feat(07-02)` commit 6216585 (GREEN)
2. Task 2: `test(07-02)` commit 2200409 (RED) → `feat(07-02)` commit b5d4ee6 (GREEN)

No REFACTOR phase needed — implementation was clean on first pass.

## Known Stubs

None. All implemented features are fully wired end-to-end.

## Threat Flags

No new trust boundaries introduced beyond what the plan's `<threat_model>` already covered:

- T-7-06 (Tampering): `isoDateStr` in querySelector template literal originates exclusively from `toISODateString(date)` which enforces `YYYY-MM-DD` format. Structurally guaranteed — no user-controlled string interpolation.
- T-7-07 (DoS): Rapid re-trigger handled by `classList.remove + offsetHeight reflow + add` pattern before each animation. Orphan timeouts are no-ops.

## Self-Check: PASSED

Files created/modified:
- [x] `src/client/components/JumpToDateDialog.tsx` — FOUND
- [x] `src/client/components/JumpToDateDialog.test.tsx` — FOUND
- [x] `src/client/components/calendar/CalendarView.tsx` — FOUND (jumpToDate method)
- [x] `src/client/components/calendar/calendar.css` — FOUND (@keyframes fc-date-flash)
- [x] `src/client/hooks/useKeyboardShortcuts.ts` — FOUND (onJumpToDate)
- [x] `src/client/components/help/ShortcutsDialog.tsx` — FOUND (g row)
- [x] `src/client/App.tsx` — FOUND (jumpDialogOpen, JumpToDateDialog mount)

Commits verified:
- [x] df76717 — RED tests Task 1
- [x] 6216585 — GREEN implementation Task 1
- [x] 2200409 — RED tests Task 2
- [x] b5d4ee6 — GREEN implementation Task 2
