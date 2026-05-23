---
phase: 05-ultrawide-layout-keyboard
verified: 2026-05-23T20:24:27Z
status: human_needed
score: 5/5
overrides_applied: 0
human_verification:
  - test: "Open app on 32:9 ultrawide (7680x2160) and verify all three panes visible simultaneously with intentional layout — nothing stretched or empty"
    expected: "Calendar pane, list pane, and detail/form pane all visible side-by-side; ResizablePanelGroup dividers draggable"
    why_human: "useBreakpoint fires at 1920px breakpoint for tier=three; real ultrawide monitor required to confirm visual intent at 7680×2160; jsdom tests prove structural correctness only"
  - test: "Resize browser window from 7680px down to 360px and verify no broken or overlapping elements at any intermediate width"
    expected: "At ≥1920px: three panes. At 1280-1919px: two panes with view toggle. At <1280px: single column, form on top. No layout breaks at any width."
    why_human: "Responsive collapse behavior depends on real matchMedia events; jsdom cannot fire real window resize events"
  - test: "Press n, fill form with keyboard, press Esc to cancel — all without mouse"
    expected: "n opens form and focuses case-label input; Esc closes the dialog (Radix Dialog handles Esc natively)"
    why_human: "Focus management and Radix Dialog Esc handling can only be confirmed in a real browser; jsdom partial coverage"
  - test: "Press j and k to navigate the deadline list, press t to jump calendar to today"
    expected: "j highlights next row; k highlights previous row; t fires FullCalendar today() and calendar scrolls to current month"
    why_human: "FullCalendar today() DOM behavior requires a real browser; calendarRef.current is null in jsdom due to FullCalendar not mounting"
  - test: "Press ? to open the shortcuts overlay; verify all 9 shortcut keys are listed"
    expected: "ShortcutsDialog opens with n, e, Delete, t, j/k, ?, Cmd+K/Ctrl+K, Esc in a readable table"
    why_human: "Dialog open/visible state can be tested in jsdom but full visual inspection requires a real browser"
---

# Phase 5: Ultrawide Layout & Keyboard — Verification Report

**Phase Goal:** The lawyer can use the app on the 57" Odyssey Neo G9 with a three-pane layout (calendar, list, and detail/form panel all visible simultaneously) that collapses gracefully on a laptop, and can perform every core action without touching the mouse.
**Verified:** 2026-05-23T20:24:27Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | At 7680×2160: 3 panes visible simultaneously, layout intentional | ? UNCERTAIN (human) | `PaneLayout.tsx` returns `ResizablePanelGroup` with 3 `ResizablePanel` slots when `useBreakpoint` returns `'three'` (triggered at ≥1920px). App.layout.test "at tier=three, both ListView and CalendarView render simultaneously" passes. Visual intent at actual 7680×2160 requires real browser. |
| 2 | At 1280px: collapses to single-pane; no broken/overlapping elements 360px–7680px | ? UNCERTAIN (human) | `useBreakpoint` tier logic: `<1280 → 'one'` (single column), `1280-1919 → 'two'` (content+form side-by-side), `≥1920 → 'three'` (3-pane). Tests confirm structural correctness at each tier via mocked breakpoints. Real resize behavior unverifiable without browser. |
| 3 | n=new, Esc=cancel, j/k=move, t=today — all keyboard | ✓ VERIFIED | `useKeyboardShortcuts` implements all handlers; wired to App.tsx with real callbacks. Tests: KBD-01 (n fires onNewDeadline), KBD-04 (t fires onJumpToday), KBD-05 (j/k fire onMoveNext/onMovePrev). All 14 hook tests pass. App.layout "pressing n" and "pressing j" integration tests pass. Esc delegated to Radix Dialog (verified by dedicated test asserting all 8 handlers uncalled on Escape). |
| 4 | ? opens shortcut help overlay | ✓ VERIFIED | `useKeyboardShortcuts` `'?'` case calls `handlers.onOpenHelp()`. In App.tsx: `onOpenHelp → setHelpOpen(true)`. `ShortcutsDialog` receives `open={helpOpen} onOpenChange={setHelpOpen}`. `ShortcutsDialog.tsx` renders 8 rows with 9 `<kbd>` elements (n, e, Delete, t, j, k, ?, Cmd+K/Ctrl+K, Esc). All 3 ShortcutsDialog tests pass. |
| 5 | Shortcuts don't fire while typing in text fields | ✓ VERIFIED | `useKeyboardShortcuts` TYPING_TAGS guard (`INPUT`, `TEXTAREA`, `SELECT`) + `isContentEditable` check blocks all shortcuts (except Cmd+K). Tests: "no handler fires when active element is INPUT", "TEXTAREA", "contenteditable" — all pass. Cmd+K exception confirmed in dedicated test. |

**Score:** 5/5 (3 VERIFIED + 2 UNCERTAIN pending human confirmation)

### Deferred Items

None.

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/client/hooks/useBreakpoint.ts` | Tier type + hook; matchMedia-based | ✓ VERIFIED | Exports `Tier` type and `useBreakpoint()`. Two `matchMedia` listeners at 1280/1920px. jsdom guard present. 29 LOC, fully substantive. |
| `src/client/hooks/useKeyboardShortcuts.ts` | `ShortcutHandlers` interface + single keydown listener | ✓ VERIFIED | Exports `ShortcutHandlers` and `useKeyboardShortcuts()`. Single `window.addEventListener('keydown', ...)` with Cmd+K-first dispatch and typing guard. 75 LOC, fully substantive. |
| `src/client/components/layout/PaneLayout.tsx` | 3-tier responsive shell | ✓ VERIFIED | Exports `PaneLayoutProps` and `PaneLayout`. Three conditional render paths (one/two/three). `ViewToggle` sub-component included. Uses `useBreakpoint()` and `ResizablePanelGroup`. 133 LOC, fully substantive. |
| `src/client/components/help/ShortcutsDialog.tsx` | `?` overlay with 9 keys | ✓ VERIFIED | Exports `ShortcutsDialogProps` and `ShortcutsDialog`. 8 rows / 9 `<kbd>` elements rendered inside `Dialog`. 70 LOC. |
| `src/client/components/help/CommandPaletteShell.tsx` | Cmd+K shell (Phase 11 stub) | ✓ VERIFIED (intentional shell) | Exports `CommandPaletteShellProps` and `CommandPaletteShell`. Dialog + Command + CommandInput + CommandEmpty. KBD-09 wired, NL parsing deferred to Phase 11 by design per ROADMAP. |
| `src/client/components/ui/resizable.tsx` | shadcn resizable primitive (react-resizable-panels v2) | ✓ VERIFIED | Exports `ResizablePanelGroup`, `ResizablePanel`, `ResizableHandle`. Updated to v2 API (`Group`/`Panel`/`Separator`). `autoSaveId` mapped to `id` prop. |
| `src/client/components/calendar/CalendarView.tsx` | forwardRef + CalendarViewHandle | ✓ VERIFIED | Exports `CalendarViewHandle` interface with `jumpToToday()`. `forwardRef<CalendarViewHandle, CalendarViewProps>` with `useImperativeHandle`. Calls `calendarApiRef.current?.getApi().today()`. |
| `src/client/App.tsx` | PaneLayout mount + keyboard wired | ✓ VERIFIED | Imports and mounts `PaneLayout`, `ShortcutsDialog`, `CommandPaletteShell`, `useKeyboardShortcuts`. All 8 handlers wired. `calendarRef` attached to `CalendarView`. `deleteTriggerSignal` pattern for KBD-03. |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `App.tsx` | `PaneLayout` | slot props (filterBar, calendar, list, form) | ✓ WIRED | `<PaneLayout filterBar={<FilterBar/>} view={view} onViewChange={setView} calendar={calendarSlot} list={listSlot} form={formSlot} />` at line 255 |
| `App.tsx` | `useKeyboardShortcuts` | `useKeyboardShortcuts({...8 handlers...})` at line 176 | ✓ WIRED | All 8 handlers defined as `useCallback`s above and passed |
| `App.tsx` | `ShortcutsDialog` | `open={helpOpen} onOpenChange={setHelpOpen}` | ✓ WIRED | Mounts unconditionally; Radix portals content only when open |
| `App.tsx` | `CommandPaletteShell` | `open={commandKOpen} onOpenChange={setCommandKOpen}` | ✓ WIRED | Mounts unconditionally; Radix portals content only when open |
| `App.tsx` | `CalendarView` | `ref={calendarRef}` | ✓ WIRED | `calendarRef = useRef<CalendarViewHandle>(null)`; `jumpToToday()` called in `onJumpToday` handler |
| `useKeyboardShortcuts` `?` handler | `ShortcutsDialog` open state | `onOpenHelp → setHelpOpen(true)` | ✓ WIRED | Line 167 in App.tsx |
| `useKeyboardShortcuts` Cmd+K handler | `CommandPaletteShell` open state | `onOpenCommandK → setCommandKOpen(true)` | ✓ WIRED | Line 172 in App.tsx |
| `useKeyboardShortcuts` Delete handler | `DeadlineRow.advanceDelete()` | `deleteTriggerSignal` nonce pattern | ✓ WIRED | `onDeleteSelected` sets `{ id, nonce: Date.now() }` in App; `DeadlineRow` `useEffect` on `deleteTriggerSignal?.nonce` calls `advanceDelete()` |
| `PaneLayout` | `useBreakpoint` | hook call at component top | ✓ WIRED | Line 61 in PaneLayout.tsx |

### Data-Flow Trace (Level 4)

Not applicable to this phase. Phase 5 deliverables are layout/keyboard orchestration — no new data-rendering components that need independent data source verification. `PaneLayout` receives real deadline data via slot props from `App.tsx` which continues to use the same `useQuery(['deadlines'])` pipeline established in Phase 3.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| 324 tests pass via npm test | `npm test -- --reporter=verbose 2>&1 \| tail -5` | "324 passed (324)" | ✓ PASS |
| TZ test passes when run via npm script | `npm test` (includes `cross-env TZ=America/Los_Angeles`) | 324/324, 0 failures | ✓ PASS |
| TZ test fails with bare vitest (no TZ env) | `npx vitest run` | 323/324, 1 failure in tz.test.ts | INFO — expected; npm test wraps with TZ env; not a Phase 5 regression |
| All Phase 5 commit hashes exist in git | `git cat-file -t e0cf1fc b75da2e 218d2da 15a40c5 9276fa2 3e4a079 06834af b8b30f5` | All return `commit` | ✓ PASS |

### Probe Execution

Not applicable. No `scripts/*/tests/probe-*.sh` files declared for Phase 5.

### Requirements Coverage

| Requirement | Description | Status | Evidence |
|-------------|-------------|--------|----------|
| VIEW-06 | Layout is multi-pane on wide screens | ✓ SATISFIED | `PaneLayout` tier=three renders 3-panel `ResizablePanelGroup`; App.layout test "tier=three, both ListView and CalendarView render simultaneously" passes |
| VIEW-07 | Layout responsive: collapses to single-pane | ? NEEDS HUMAN (visual) | tier=one/two structural logic verified via tests; real resize smoke deferred to human |
| KBD-01 | `n` opens new-deadline form with focus on case label | ✓ SATISFIED | `useKeyboardShortcuts` fires `onNewDeadline`; App.tsx handler clears selectedDeadlineId; integration test "pressing n opens DeadlineForm with focus on caseLabel input" passes |
| KBD-02 | `e` edits currently selected deadline | ✓ SATISFIED | `useKeyboardShortcuts` fires `onEditSelected`; test "e calls onEditSelected" passes; form already shows selected deadline when non-null |
| KBD-03 | `Delete` deletes selected (with confirmation) | ✓ SATISFIED | `onDeleteSelected` sets `deleteTriggerSignal`; `DeadlineRow.advanceDelete()` advances idle→confirm→executing 2-step; dedicated test passes |
| KBD-04 | `t` jumps calendar to today | ✓ SATISFIED | `onJumpToday` calls `calendarRef.current.jumpToToday()`; CalendarView forwardRef calls `calendarApiRef.current?.getApi().today()`; hook test passes |
| KBD-05 | `j`/`k` navigate list | ✓ SATISFIED | `onMoveNext`/`onMovePrev` clamp `selectedDeadlineIndex`; integration test "pressing j highlights the next deadline" passes |
| KBD-06 | `Esc` closes any open modal or form | ✓ SATISFIED | Not intercepted by `useKeyboardShortcuts` (confirmed by dedicated test). `ShortcutsDialog` and `CommandPaletteShell` use Radix `Dialog` which handles Esc natively via `onOpenChange`. `DeadlineRow` also has its own `Escape` handler for the delete confirm state. |
| KBD-07 | `?` opens shortcut help overlay | ✓ SATISFIED | `useKeyboardShortcuts` `'?'` → `onOpenHelp` → `setHelpOpen(true)` → `ShortcutsDialog open={true}`; 3 ShortcutsDialog tests pass |
| KBD-08 | Shortcuts disabled while typing in text fields | ✓ SATISFIED | `TYPING_TAGS` guard + `isContentEditable` check; 4 dedicated guard tests pass (INPUT, TEXTAREA, contenteditable, Cmd+K exception) |
| KBD-09 | Cmd+K / Ctrl+K opens command bar shell | ✓ SATISFIED | `useKeyboardShortcuts` intercepts Cmd+K before typing guard; `CommandPaletteShell` mounts; 3 tests pass (Cmd+K, Ctrl+K, fires-in-input) |

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `src/client/components/help/CommandPaletteShell.tsx` | 28 | `placeholder="Quick command…"` on `CommandInput` | INFO | This is an HTML input placeholder attribute, not a stub marker — not a debt anti-pattern |

No TBD, FIXME, or XXX markers found in any Phase 5 source file. No stub returns (return null / return {} / return []) in production code paths. No hardcoded color hex literals (TYPE-06 compliant). No dangerouslySetInnerHTML.

### Human Verification Required

#### 1. Three-Pane Ultrawide Layout at 7680×2160

**Test:** Open the app in a browser at 7680×2160 (32:9 Odyssey Neo G9) or simulate with browser DevTools device emulation at that resolution.
**Expected:** Calendar, list, and form/detail panes are all visible simultaneously side-by-side. Resize handles are draggable. The layout looks intentional — not stretched or awkwardly empty.
**Why human:** jsdom tests mock `useBreakpoint` to return `'three'` and assert structural rendering. The visual layout quality and intentionality at actual ultrawide resolution can only be confirmed in a real browser.

#### 2. Responsive Collapse (360px to 7680px)

**Test:** Drag browser window width from wide to narrow across 1920px and 1280px breakpoints, then down to 360px.
**Expected:** At ≥1920px three panes. At 1280-1919px two panes with List/Calendar toggle. Below 1280px single column with form on top of view. No broken or overlapping elements at any intermediate width.
**Why human:** matchMedia events require a real browser with a real CSS layout engine. jsdom's `window.innerWidth` is static.

#### 3. Keyboard Navigation End-to-End

**Test:** Without touching the mouse: press `n` (form should open, caseLabel focused), fill in the form fields with Tab, press `Esc` (form should close/cancel). Press `j` twice (second deadline highlighted). Press `k` once (first highlighted). Press `t` (calendar jumps to today's month).
**Expected:** Each key fires its documented action. Focus lands on caseLabel after `n`. Esc closes dialogs/form. j/k move the highlight. Calendar navigates to current month on `t`.
**Why human:** FullCalendar's `today()` API and focus management require a real browser. calendarRef.current is null in jsdom tests (FullCalendar does not mount).

#### 4. Shortcut Help Overlay

**Test:** Press `?`. Inspect the overlay content.
**Expected:** Modal opens with title "Keyboard Shortcuts" and lists n, e, Delete, t, j/k, ?, Cmd+K/Ctrl+K, Esc in a readable table. Press `Esc` to close.
**Expected:** Overlay is readable at both 1280px laptop width and ultrawide width.
**Why human:** Visual readability and Esc-close real-browser behavior require real browser.

#### 5. Typing Guard in Real Text Fields

**Test:** Click into the deadline Description field. Type `n`, `j`, `k`, `t`, `?`. None should trigger shortcuts. Then press `Cmd+K` — command palette should open despite being in a text field.
**Expected:** Characters are typed normally in the description box for n/j/k/t/?. Cmd+K opens the command palette from within the input.
**Why human:** Real browser focus model and keyboard event bubbling differ from jsdom; real-browser confirmation of the typing guard and Cmd+K exception is warranted.

---

## Gaps Summary

No structural gaps. All 5 observable truths have supporting implementation that is substantive, wired, and carries data correctly. The 2 uncertain truths (SC-1 and SC-2) are uncertain only because they require visual/real-browser confirmation, not because implementation is missing or hollow.

The `CommandPaletteShell` is intentionally an empty shell per ROADMAP Phase 5 plan ("Cmd+K shell stub") and Phase 11 wires NL parsing. This is not a gap.

The TZ test failure observed with bare `npx vitest run` is an environment issue — the test passes when run via `npm test` which includes `cross-env TZ=America/Los_Angeles`. This pre-dates Phase 5 (created in Phase 1, commit 40731c0).

---

_Verified: 2026-05-23T20:24:27Z_
_Verifier: Claude (gsd-verifier)_
