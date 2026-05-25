---
phase: 05-ultrawide-layout-keyboard
plan: 02
subsystem: hooks
tags: [useBreakpoint, useKeyboardShortcuts, matchMedia, keyboard-shortcuts, tdd, wave-1]
dependency_graph:
  requires:
    - react-resizable-panels v2 installed (05-01)
    - 6 Nyquist W0 stub files (05-01)
  provides:
    - src/client/hooks/useBreakpoint.ts (Tier type + useBreakpoint hook)
    - src/client/hooks/useKeyboardShortcuts.ts (ShortcutHandlers interface + useKeyboardShortcuts hook)
    - 21 live tests (7 breakpoint + 14 keyboard shortcuts)
  affects:
    - Plan 03 (PaneLayout consumes useBreakpoint)
    - Plan 04 (App.tsx integration mounts useKeyboardShortcuts)
tech_stack:
  added: []
  patterns:
    - matchMedia-based breakpoint detection via two separate MediaQueryList objects
    - Single window keydown listener with Cmd+K-first dispatch order
    - contentEditable attribute fallback for jsdom compatibility
key_files:
  created:
    - src/client/hooks/useBreakpoint.ts
    - src/client/hooks/useKeyboardShortcuts.ts
  modified:
    - src/client/hooks/useBreakpoint.test.ts (7 it.todo → live tests)
    - src/client/hooks/useKeyboardShortcuts.test.ts (14 it.todo → live tests)
decisions:
  - useBreakpoint seeds state from window.innerWidth in the useState initializer (lazy init avoids SSR concern; Vite SPA only per RESEARCH Pitfall 2)
  - useKeyboardShortcuts checks Cmd+K BEFORE the no-typing guard so the command palette can be opened from any input field
  - contentEditable detection uses attribute string fallback ('true') in addition to isContentEditable because jsdom 22 returns undefined for isContentEditable even when the attribute is set
  - Esc is deliberately not intercepted — Radix overlays consume it themselves (RESEARCH Pitfall 8)
metrics:
  duration: ~12m
  completed: 2026-05-23
  tasks_completed: 2
  files_created: 2
  files_modified: 2
  commits: 2
---

# Phase 05 Plan 02: useBreakpoint + useKeyboardShortcuts Hooks Summary

Two pure leaf hooks implemented with TDD — useBreakpoint (matchMedia-driven 1280/1920px tier detection) and useKeyboardShortcuts (single window keydown listener with Cmd+K-first dispatch and no-typing guard for 8 handlers).

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Implement useBreakpoint + flip 7 W0 todos | 218d2da | useBreakpoint.ts, useBreakpoint.test.ts |
| 2 | Implement useKeyboardShortcuts + flip 14 W0 todos | b75da2e | useKeyboardShortcuts.ts, useKeyboardShortcuts.test.ts |

## Verification Results

- `useBreakpoint.ts` exports `Tier` type and `useBreakpoint()` function — PASS
- `useKeyboardShortcuts.ts` exports `ShortcutHandlers` interface and `useKeyboardShortcuts()` function — PASS
- All 7 useBreakpoint tests pass (width boundaries at 360, 1279, 1280, 1919, 1920, 7680, change event) — PASS
- All 14 useKeyboardShortcuts tests pass (n/e/Delete/t/j/k/?/Cmd+K/Ctrl+K + 4 KBD-08 guard tests) — PASS
- Full suite: 305 passing, 19 todo (up from 284/40 at Plan 01 baseline), 0 failures — PASS
- TYPE-06 grep guard (tests/type-color-source.test.ts) — PASS
- SAFE-03 date guard (tests/date-guard.test.ts) — PASS
- Esc NOT intercepted: verified by dedicated test asserting all 8 handlers uncalled on Escape key — PASS
- Cmd+K fires in INPUT context: verified by dedicated test asserting onOpenCommandK called despite typing guard — PASS

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] jsdom isContentEditable returns undefined**
- **Found during:** Task 2 GREEN phase (contenteditable KBD-08 test failed)
- **Issue:** jsdom 22 returns `undefined` (not `true`) for `element.isContentEditable` even when `contentEditable = 'true'` is set on the element. The implementation check `target.isContentEditable` evaluated as falsy, allowing shortcuts to fire when a contenteditable element had focus.
- **Fix:** Added `target.contentEditable === 'true'` as a second OR condition in the isTyping check. This mirrors the exact attribute value that jsdom does expose (the string 'true'), and in real browsers `isContentEditable` returns `true` so both conditions cover all environments.
- **Files modified:** src/client/hooks/useKeyboardShortcuts.ts
- **Commit:** b75da2e

## Known Stubs

None. Both hooks are fully implemented with no placeholder values or deferred wiring.

## Threat Flags

None. No new network endpoints, auth paths, file access patterns, or schema changes introduced. Both hooks are pure client-side utilities operating on DOM events and window dimensions only.

## TDD Gate Compliance

Both tasks used TDD:
- Task 1: RED — import error (useBreakpoint.ts did not exist) confirmed tests fail; GREEN — all 7 pass after implementation
- Task 2: RED — import error (useKeyboardShortcuts.ts did not exist) confirmed tests fail; GREEN — 13/14 pass after initial implementation; Rule 1 fix resolves contenteditable test; all 14 pass

## Self-Check: PASSED

- [x] src/client/hooks/useBreakpoint.ts — FOUND
- [x] src/client/hooks/useKeyboardShortcuts.ts — FOUND
- [x] src/client/hooks/useBreakpoint.test.ts — FOUND (7 live tests, 0 todos)
- [x] src/client/hooks/useKeyboardShortcuts.test.ts — FOUND (14 live tests, 0 todos)
- [x] Commit 218d2da — FOUND
- [x] Commit b75da2e — FOUND
- [x] 305 passing tests, 19 todos, 0 failures
- [x] TYPE-06 — PASS
- [x] SAFE-03 — PASS
