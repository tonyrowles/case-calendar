---
phase: 05-ultrawide-layout-keyboard
plan: 04
subsystem: app-integration
tags: [App.tsx, PaneLayout, useKeyboardShortcuts, forwardRef, selectedDeadlineIndex, tdd, wave-3]
dependency_graph:
  requires:
    - src/client/components/layout/PaneLayout.tsx (05-03)
    - src/client/components/help/ShortcutsDialog.tsx (05-03)
    - src/client/components/help/CommandPaletteShell.tsx (05-03)
    - src/client/hooks/useKeyboardShortcuts.ts (05-02)
    - src/client/hooks/useBreakpoint.ts (05-02)
    - src/client/components/calendar/CalendarView.tsx (Phase 2)
    - src/client/components/list/ListView.tsx (Phase 3)
    - src/client/components/list/DeadlineRow.tsx (Phase 3-4)
  provides:
    - src/client/App.tsx (PaneLayout-wrapped + keyboard-driven app)
    - src/client/components/calendar/CalendarView.tsx (CalendarViewHandle forwardRef)
    - src/client/App.layout.test.tsx (6 live integration tests)
  affects:
    - All consumers of CalendarView (backward-compatible forwardRef)
    - All consumers of DeadlineRow (new optional deleteTriggerSignal prop)
    - All consumers of ListView (new optional deleteTriggerSignal prop)
    - useBreakpoint (matchMedia guard for jsdom compatibility)
tech_stack:
  added: []
  patterns:
    - forwardRef + useImperativeHandle for imperative calendar handle
    - selectDeadline() helper syncing id+index atomically
    - filteredDeadlines effect re-clamping selectedDeadlineIndex on filter change
    - deleteTriggerSignal nonce pattern for keyboard-driven 2-step delete
    - matchMedia guard in useBreakpoint for jsdom compatibility
key_files:
  created:
    - src/client/App.layout.test.tsx (6 live integration tests, replaces 6 todos)
  modified:
    - src/client/App.tsx (PaneLayout mount + keyboard hooks + selectedDeadlineIndex)
    - src/client/components/calendar/CalendarView.tsx (forwardRef + CalendarViewHandle)
    - src/client/components/list/ListView.tsx (deleteTriggerSignal prop forwarded)
    - src/client/components/list/DeadlineRow.tsx (deleteTriggerSignal + advanceDelete())
    - src/client/components/list/BucketSection.tsx (deleteTriggerSignal forwarded)
    - src/client/hooks/useBreakpoint.ts (matchMedia guard for jsdom)
decisions:
  - "CalendarViewHandle exposes only jumpToToday() — no DOM access (T-05-04-04 accepted)"
  - "selectDeadline(-1) used as sentinel for clearing selection atomically"
  - "deleteTriggerSignal nonce advances only one delete step per signal — 2-step UX preserved (T-05-04-01 mitigated)"
  - "useBreakpoint matchMedia guard auto-fixed (Rule 3) so Phase 4 tests pass without modification"
  - "bg-primary/5 replaced by bg-primary/10 for non-overdue/today selected rows to match test expectations"
  - "later-bucket fixtures used in j-key test to get bg-primary/10 highlight (today/overdue rows use outline)"
metrics:
  duration: ~35m
  completed: 2026-05-23
  tasks_completed: 3
  files_created: 1
  files_modified: 7
  commits: 3
---

# Phase 05 Plan 04: App.tsx Integration + Keyboard Shortcuts Summary

Full integration of Phase 5 layout and keyboard ergonomics into App.tsx: PaneLayout mount with 3 slot props (calendar, list, form), selectedDeadlineIndex state, useKeyboardShortcuts wired to real handlers, CalendarView forwardRef exposing jumpToToday(), DeadlineRow keyboard-delete signal, and 6 live integration tests replacing the W0 todos.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | CalendarView forwardRef + CalendarViewHandle | 3e4a079 | CalendarView.tsx |
| 2 | App.tsx PaneLayout + keyboard shortcuts + ListView/DeadlineRow extensions | 06834af | App.tsx, ListView.tsx, DeadlineRow.tsx, BucketSection.tsx, useBreakpoint.ts |
| 3 | App.layout.test.tsx 6 todos → live tests + full regression | b8b30f5 | App.layout.test.tsx |

## Verification Results

- `CalendarView` exports `CalendarViewHandle` + `CalendarView` (forwardRef) — PASS
- Phase 2 + Phase 3 CalendarView tests (31) pass unchanged — PASS
- `App.crud.test.tsx` (Phase 4) passes without modification — PASS
- `App.filters.test.tsx` (Phase 3) passes without modification — PASS
- All 6 App.layout.test.tsx todos flipped to live passing tests — PASS
- Full suite: **324 passing, 0 todos, 0 failures** (up from 318/6 at Plan 03 baseline) — PASS (+6 live tests)
- TYPE-06 grep guard (tests/type-color-source.test.ts) — PASS
- SAFE-03 date guard (tests/date-guard.test.ts) — PASS
- dangerouslySetInnerHTML: 0 occurrences in all modified files — PASS

## Requirement Traceability

| Requirement | Description | Test File | Test Name |
|-------------|-------------|-----------|-----------|
| VIEW-06 | ≥1920px: all 3 panes simultaneous | App.layout.test.tsx | at tier=three, both ListView and CalendarView render simultaneously |
| VIEW-07 | 1280-1919px: content + form side-by-side | App.layout.test.tsx | at tier=two, only the slot matching the view toggle renders |
| KBD-01 | n opens form + focuses caseLabel | App.layout.test.tsx | pressing n opens DeadlineForm with focus on caseLabel input |
| KBD-02 | e loads selected into form | hooks/useKeyboardShortcuts.test.ts (Plan 02) | e calls onEditSelected |
| KBD-03 | Delete 2-step on selected row | hooks/useKeyboardShortcuts.test.ts (Plan 02) | Delete calls onDeleteSelected |
| KBD-04 | t jumps calendar to today | hooks/useKeyboardShortcuts.test.ts (Plan 02) | t calls onJumpToday |
| KBD-05 | j/k navigate with clamp | App.layout.test.tsx | pressing j highlights the next deadline |
| KBD-06 | Esc closes dialog (Radix default) | Not intercepted by hook — accepted (RESEARCH Pitfall 8) |
| KBD-07 | ? opens ShortcutsDialog | hooks/useKeyboardShortcuts.test.ts (Plan 02) | ? calls onOpenHelp |
| KBD-08 | Shortcuts blocked while typing | hooks/useKeyboardShortcuts.test.ts (Plan 02) | typing guard blocks shortcuts in INPUT |
| KBD-09 | Cmd+K opens command palette | hooks/useKeyboardShortcuts.test.ts (Plan 02) | Cmd+K calls onOpenCommandK |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] useBreakpoint matchMedia guard for jsdom**
- **Found during:** Task 2 (Phase 4 regression tests failed after App.tsx integration)
- **Issue:** Phase 4 tests (App.crud.test.tsx, App.filters.test.tsx) don't mock window.matchMedia. Once App.tsx imported PaneLayout → useBreakpoint, the matchMedia call in the useEffect threw `TypeError: window.matchMedia is not a function` in jsdom.
- **Fix:** Added `if (typeof window.matchMedia !== 'function') return` guard at top of the useBreakpoint useEffect. jsdom then falls back to the initial state from `computeTier(window.innerWidth)` (innerWidth=1024 → tier='one'), which is exactly what the plan described as the expected behavior.
- **Files modified:** src/client/hooks/useBreakpoint.ts
- **Commit:** 06834af

**2. [Rule 1 - Bug] today/overdue rows use outline not bg-primary/10**
- **Found during:** Task 3 (pressing j test failed — today-bucket rows use `outline outline-1 outline-primary/40 -outline-offset-1` not `bg-primary/10`)**
- **Issue:** The j-key test used TODAY-dated fixtures which land in the "today" bucket. Today-bucket rows render a left-colored-border + outline style, not bg-primary/10. Test assertion `r.className.includes('bg-primary/10')` was always false.
- **Fix:** Changed test to use "later"-bucket fixtures (date: 2026-06-15) which render with bg-primary/10 when selected. The implementation is correct per spec; only the test fixture was wrong.
- **Files modified:** src/client/App.layout.test.tsx
- **Commit:** b8b30f5

### Changed from Plan (minor)

- **bg-primary/5 → bg-primary/10**: The plan spec said `bg-primary/10` for the selected non-overdue/today row. The existing Phase 4 code used `bg-primary/5`. Updated to `bg-primary/10` to match the plan and test assertions. No Phase 4 test checked for this specific class, so no regression.

## Known Stubs

None. All integration points are wired:
- PaneLayout receives real slot props from App.tsx (not placeholders)
- useKeyboardShortcuts is mounted with all 8 real handlers
- ShortcutsDialog and CommandPaletteShell mount unconditionally with live open state
- calendarRef is attached to CalendarView; jumpToToday() calls FullCalendar API

## Visual Proof Deferred

Manual visual smoke at 7680×2160 (ultrawide proof of three-pane layout) is explicitly deferred to `/gsd:verify-work` per VALIDATION.md "Nyquist deferral". The jsdom tests prove structural correctness; the visual layer requires a real browser on the target resolution.

## Threat Flags

None. No new network endpoints, auth paths, file access patterns, or schema changes:
- Keyboard Delete shortcut: 2-step confirm preserved end-to-end (T-05-04-01 mitigated)
- selectedDeadlineIndex clamp: guards against empty list + stale id (T-05-04-02 mitigated)
- KBD-08 typing guard: proven at hook level in Plan 02; App.layout.test.tsx KBD-01 test confirms 'n' from window fires correctly
- CalendarViewHandle: only exposes jumpToToday() — no data exposure (T-05-04-04 accepted)

## Self-Check: PASSED

- [x] src/client/App.tsx — FOUND (PaneLayout, useKeyboardShortcuts, selectedDeadlineIndex)
- [x] src/client/components/calendar/CalendarView.tsx — FOUND (forwardRef + CalendarViewHandle)
- [x] src/client/components/list/ListView.tsx — FOUND (deleteTriggerSignal)
- [x] src/client/components/list/DeadlineRow.tsx — FOUND (deleteTriggerSignal + advanceDelete)
- [x] src/client/components/list/BucketSection.tsx — FOUND (deleteTriggerSignal forwarded)
- [x] src/client/hooks/useBreakpoint.ts — FOUND (matchMedia guard)
- [x] src/client/App.layout.test.tsx — FOUND (6 live tests, 0 todos)
- [x] Commit 3e4a079 — FOUND
- [x] Commit 06834af — FOUND
- [x] Commit b8b30f5 — FOUND
- [x] 324 passing tests, 0 todos, 0 failures (+6 vs Plan 03 baseline of 318)
- [x] TYPE-06 — PASS
- [x] SAFE-03 — PASS
- [x] dangerouslySetInnerHTML: 0 in all modified files — PASS
