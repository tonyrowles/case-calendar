---
phase: 07-polish-quick-wins
verified: 2026-05-24T23:05:00Z
status: human_needed
score: 4/4 must-haves verified
overrides_applied: 0
human_verification:
  - test: "Subscribe to webcal://localhost:3747/api/deadlines.ics from Outlook"
    expected: "Upcoming deadlines appear in Outlook as all-day events; case filter (?case=Smith%20v.%20Jones) narrows the feed to one matter"
    why_human: "Outlook/Apple Calendar subscription behavior cannot be verified without a live calendar client. jsdom cannot open a webcal:// URL or assert that the ICS feed renders as calendar events in an external app."
  - test: "Verify density badge appears on a packed calendar day in the browser"
    expected: "When 5+ deadlines share a date, a '+N' grey badge appears in the cell corner; clicking it opens FullCalendar's built-in popover listing all hidden events styled via EventPill"
    why_human: "jsdom returns 0 for clientHeight — FullCalendar's dynamic dayMaxEvents={true} height-measurement overflow cannot be triggered in a headless environment. The badge component and moreLinkContent wiring are verified by tests, but the overflow rendering requires a real browser with non-zero cell height."
  - test: "Verify g shortcut flashes the target day cell amber after navigation"
    expected: "After pressing g and selecting June 15 in the dialog, the calendar navigates to June and the June 15 cell flashes with an amber outline for ~1.5 seconds"
    why_human: "The fc-date-flash CSS animation requires a painted browser frame. The setTimeout(0) + querySelector + classList toggle is unit-tested, but the visual amber flash on the correct cell after a real gotoDate navigation requires a real browser."
  - test: "Verify Duplicate action from EventPopover pre-fills all four form fields"
    expected: "Clicking 'Duplicate Deadline' in the event popover closes the popover and opens the New Deadline form with date, caseLabel, typeId, and description pre-filled from the source; the form heading stays 'New Deadline' with no '(copy)' annotation"
    why_human: "The EventPopover is anchored to a real FC event element via a Radix PopoverAnchor virtualRef — this interaction requires a real browser render with FullCalendar painting events into the DOM."
  - test: "Verify DeadlineRow Duplicate button is visible to keyboard-only users via Tab navigation"
    expected: "Tabbing through list rows makes the Duplicate icon button visible (focus-visible:opacity-100 fires) without requiring hover; pressing Enter/Space triggers the duplicate"
    why_human: "Tailwind focus-visible:opacity-100 requires a real browser with :focus-visible CSS pseudo-class support. jsdom's fireEvent does not trigger CSS pseudo-class transitions."
---

# Phase 7: Polish & Quick Wins Verification Report

**Phase Goal:** The app gains the last high-value conveniences the lawyer will reach for daily: an iCal feed for Outlook/Apple Calendar subscription, a keyboard shortcut to jump to any date, visual density indicators on packed calendar cells, and a quick-duplicate action.
**Verified:** 2026-05-24T23:05:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| #  | Truth                                                                                                                                                                          | Status     | Evidence                                                                                                                                     |
|----|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|------------|----------------------------------------------------------------------------------------------------------------------------------------------|
| 1  | The lawyer can subscribe to `webcal://localhost:3747/api/deadlines.ics` from Outlook or Apple Calendar and see their upcoming deadlines appear, filtered by case or type via query params. | ? UNCERTAIN | Server handler fully implemented and all 13 integration tests pass (headers, VCALENDAR shape, filters, ETag 304, UID stability, RFC 5545 line folding). Subscription URL surfaced in settings panel. External calendar client behavior requires human verification. |
| 2  | Pressing `g` opens a date input; pressing Enter jumps the calendar to that date.                                                                                               | ✓ VERIFIED | `useKeyboardShortcuts.ts` has `case 'g':` → `onJumpToDate()`. KBD-08 typing guard applies. `JumpToDateDialog` opens (App.layout.test passes: "pressing g opens JumpToDateDialog"). `CalendarView.jumpToDate()` calls `gotoDate(isoDateStr)`. Unit and integration tests all green. |
| 3  | When multiple deadlines share a date and do not all fit in the calendar cell, a density badge shows the overflow count.                                                         | ? UNCERTAIN | `DensityBadge` component exists with correct Tailwind classes and singular/plural aria-label. `CalendarView` passes `dayMaxEvents={true}` and `moreLinkContent={(arg) => <DensityBadge count={arg.num} />}`. 7/7 density tests pass. Real-browser overflow rendering requires human verification. |
| 4  | The lawyer can duplicate an existing deadline; the new-deadline form opens pre-filled with the source values, ready to save or adjust.                                          | ✓ VERIFIED | `DeadlineForm.prefillValues` prop implemented and guarded by `!isEdit`. `EventPopover` has Duplicate Deadline button (conditionally rendered). `DeadlineRow` has hover-reveal Duplicate icon button with `focus-visible:opacity-100`. App.tsx wires `duplicateSource` state and threads `prefillValues` to DeadlineForm. All 7 prefill tests + 4 EventPopover/DeadlineRow tests pass. POST not PATCH verified by test PF4. |

**Score:** 4/4 truths verified (2 have automated proof; 2 require human confirmation for real-browser/real-client behavior)

### Required Artifacts

| Artifact                                                                   | Expected                                            | Status     | Details                                                                        |
|---------------------------------------------------------------------------|-----------------------------------------------------|------------|--------------------------------------------------------------------------------|
| `src/server/routes/deadlines.ics.ts`                                       | iCal feed handler with Drizzle filters, ETag        | ✓ VERIFIED | Substantive: `registerIcsRoute()`, Drizzle filter conditions, `createEvents()`, per-route `etag()` |
| `src/server/routes/deadlines.ics.test.ts`                                  | 13 integration tests                                | ✓ VERIFIED | All 13 tests pass under TZ=America/Los_Angeles                                 |
| `src/client/components/settings/SubscribeIcalItem.tsx`                     | Clipboard copy state machine for webcal URL         | ✓ VERIFIED | Contains `navigator.clipboard.writeText(WEBCAL_URL)`, idle/copied/failed state |
| `tests/fixtures/sample-calendar.ics`                                       | RFC 5545 snapshot fixture with MASKED timestamps    | ✓ VERIFIED | File exists; VCALENDAR format with DTSTART;VALUE=DATE, UID, SUMMARY            |
| `src/client/components/JumpToDateDialog.tsx`                               | shadcn Dialog + shadcn Calendar                     | ✓ VERIFIED | `max-w-sm` Dialog, Calendar `mode="single"`, SAFE-03 `toISODateString` usage   |
| `src/client/components/calendar/CalendarView.tsx` (jumpToDate)             | Extended CalendarViewHandle + fc-date-flash trigger | ✓ VERIFIED | `jumpToDate` in `useImperativeHandle`, gotoDate ISO string, setTimeout flash    |
| `src/client/components/calendar/calendar.css`                              | @keyframes fc-date-flash + .fc-more-link reset      | ✓ VERIFIED | Both `@keyframes fc-date-flash` and `.fc-more-link` reset present              |
| `src/client/components/calendar/DensityBadge.tsx`                          | Presentational `+N` badge with locked Tailwind      | ✓ VERIFIED | `density-badge bg-muted text-muted-foreground rounded-full px-2 py-1 text-xs font-semibold` |
| `src/client/components/calendar/CalendarView.density.test.tsx`             | Density badge integration tests                     | ✓ VERIFIED | 7/7 tests pass                                                                 |
| `src/client/components/DeadlineForm.tsx` (prefillValues prop)              | `prefillValues?: Partial<DeadlineCreate>` + effect  | ✓ VERIFIED | Effect guarded by `!isEdit`, setValue for all 4 fields, setFocus('caseLabel')  |
| `src/client/components/DeadlineForm.prefill.test.tsx`                      | 7 prefill semantics tests                           | ✓ VERIFIED | PF1–PF7 all pass including `deadline` wins conflict and POST-not-PATCH          |
| `src/client/components/calendar/EventPopover.tsx` (Duplicate button)       | Conditional Duplicate button + `onDuplicate` prop   | ✓ VERIFIED | `id: number` in `EventPopoverEvent`, `onDuplicate?` prop, Copy icon button     |
| `src/client/components/calendar/EventPopover.test.tsx`                     | 2 EventPopover Duplicate tests                      | ✓ VERIFIED | EP1 (no button without prop), EP2 (click calls onDuplicate with id)            |
| `src/client/components/list/DeadlineRow.tsx` (Duplicate button)            | Hover-reveal Duplicate button + Pitfall 7 fix        | ✓ VERIFIED | `focus-visible:opacity-100` present 2× (Duplicate and Delete buttons)          |

### Key Link Verification

| From                                          | To                                            | Via                                        | Status     | Details                                                    |
|-----------------------------------------------|-----------------------------------------------|--------------------------------------------|------------|------------------------------------------------------------|
| `src/server/routes/deadlines.ts`              | `src/server/routes/deadlines.ics.ts`          | `registerIcsRoute(deadlinesRouter)`         | ✓ WIRED    | Line 7 import + line 96 call confirmed via grep            |
| `src/client/routes/settings.tsx`              | `src/client/components/settings/SubscribeIcalItem.tsx` | Import + render in Calendar Subscription section | ✓ WIRED | Import at line 7; `<SubscribeIcalItem />` at line 64       |
| `src/client/hooks/useKeyboardShortcuts.ts`    | `src/client/App.tsx` `onJumpToDate` handler   | `ShortcutHandlers.onJumpToDate` + `case 'g':` | ✓ WIRED | `onJumpToDate: () => void` in interface; `case 'g':` in switch; wired in App useKeyboardShortcuts call |
| `src/client/App.tsx`                          | `src/client/components/calendar/CalendarView.tsx` `jumpToDate` | `calendarRef.current?.jumpToDate(isoDateStr)` | ✓ WIRED | Lines 299–302 in App.tsx confirmed                         |
| `src/client/components/calendar/CalendarView.tsx` | `src/client/components/calendar/DensityBadge.tsx` | `moreLinkContent={(arg) => <DensityBadge count={arg.num} />}` | ✓ WIRED | Lines 167–168 in CalendarView.tsx confirmed          |
| `src/client/App.tsx`                          | `src/client/components/DeadlineForm.tsx` `prefillValues` | `duplicateSource` state → `prefillValues` prop | ✓ WIRED | Lines 251–256 in App.tsx; `setDuplicateSource` on cancel/success |
| `src/client/components/calendar/EventPopover.tsx` `onDuplicate` | `src/client/App.tsx` `onDuplicate` handler | CalendarView `onDuplicate` prop closure      | ✓ WIRED    | CalendarView line 213 passes `onDuplicate` + `setPopoverOpen(false)` to EventPopover |
| `src/client/components/list/DeadlineRow.tsx` `onDuplicate` | `src/client/App.tsx` `onDuplicate` handler | ListView → BucketSection → DeadlineRow      | ✓ WIRED    | ListView line 133, BucketSection line 77 both thread `onDuplicate` |

### Data-Flow Trace (Level 4)

| Artifact                          | Data Variable    | Source                              | Produces Real Data                                  | Status      |
|-----------------------------------|------------------|-------------------------------------|------------------------------------------------------|-------------|
| `deadlines.ics.ts`                | `rows`           | `db.select().from(deadlines).all()` | Real Drizzle + better-sqlite3 query against live DB  | ✓ FLOWING   |
| `SubscribeIcalItem.tsx`           | `WEBCAL_URL`     | Hardcoded module constant (SAFE-07) | Constant (intentional — not a data stub)             | ✓ FLOWING   |
| `DensityBadge.tsx`                | `count`          | `arg.num` from FullCalendar         | FC overflow count from real event set                | ✓ FLOWING   |
| `DeadlineForm.tsx` prefillValues  | Form field values | `duplicateSource` from `deadlinesQuery.data` | Server-loaded Deadline from TanStack Query cache | ✓ FLOWING |

### Behavioral Spot-Checks

| Behavior                                   | Command                                                                    | Result                             | Status  |
|--------------------------------------------|----------------------------------------------------------------------------|------------------------------------|---------|
| `GET /api/deadlines.ics` returns valid ICS | All 13 server integration tests run via vitest + app.request()             | 13/13 pass                         | ✓ PASS  |
| ETag 304 round-trip                        | Test 11 in deadlines.ics.test.ts                                           | If-None-Match returns 304          | ✓ PASS  |
| `g` opens JumpToDateDialog                 | App.layout.test.tsx "pressing g opens JumpToDateDialog"                    | PASS                               | ✓ PASS  |
| Duplicate POST not PATCH                   | DeadlineForm.prefill.test.tsx PF4 (createDeadline called, updateDeadline not) | PASS                            | ✓ PASS  |
| Outlook/Apple Calendar subscription        | Requires live calendar client                                              | N/A                                | ? SKIP  |
| Density badge overflow in browser          | Requires real browser clientHeight measurement                             | N/A                                | ? SKIP  |

### Probe Execution

No probe scripts exist for this phase. Step 7c: SKIPPED (no `scripts/*/tests/probe-*.sh` declared or found for Phase 7).

### Requirements Coverage

| Requirement | Source Plan | Description                                      | Status        | Evidence                                                  |
|-------------|-------------|--------------------------------------------------|---------------|-----------------------------------------------------------|
| POLISH-01   | 07-01-PLAN  | iCal/webcal feed at GET /api/deadlines.ics       | ✓ SATISFIED   | Handler, 13 tests, ETag, filters, settings panel item all implemented |
| POLISH-02   | 07-02-PLAN  | `g` shortcut opens date picker, jumps calendar   | ✓ SATISFIED   | Case 'g' in switch, JumpToDateDialog, CalendarView.jumpToDate, App wiring |
| POLISH-03   | 07-03-PLAN  | Density badge on packed calendar cells           | ✓ SATISFIED   | DensityBadge, dayMaxEvents={true}, moreLinkContent, CSS reset |
| POLISH-04   | 07-04-PLAN  | Quick-duplicate opens form pre-filled            | ✓ SATISFIED   | DeadlineForm.prefillValues, EventPopover/DeadlineRow buttons, App wiring |

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| None | — | — | — | No TBD/FIXME/XXX/HACK/PLACEHOLDER/empty-return anti-patterns found in any Phase 7 files |

SAFE-03 gate confirmed: the only `new Date(...)` calls in Phase 7 files are:
- `deadlines.ics.ts` line 19: `new Date(ts.replace(' ', 'T') + 'Z')` — UTC ISO string, not bare date string (COMPLIANT)
- `deadlines.ics.ts` line 72: `new Date(y, m - 1, day + 1)` — three-argument local-time constructor for date arithmetic (COMPLIANT)

SAFE-07 gate confirmed: `WEBCAL_URL = 'webcal://localhost:3747/api/deadlines.ics'` is a hardcoded module constant with a JSDoc comment explicitly prohibiting parameterization.

### Human Verification Required

#### 1. Outlook / Apple Calendar Subscription

**Test:** Open Outlook or Apple Calendar. Add a new internet calendar subscription using the URL `webcal://localhost:3747/api/deadlines.ics` (with the app running via `npm run dev`). Wait for the calendar client to fetch the feed.
**Expected:** All active deadlines appear as all-day events in the external calendar. Event titles are in the format "Smith v. Jones — Filing" (em-dash). Completed deadlines do not appear unless `?showCompleted=1` is appended. Adding `?case=Smith%20v.%20Jones` narrows the feed to one matter.
**Why human:** An external calendar client (Outlook, Apple Calendar) cannot be automated in a test environment. The ICS body is fully verified via 13 server tests, but the rendering in an actual calendar subscription is an integration milestone that only a human can confirm.

#### 2. Density Badge Overflow in Real Browser

**Test:** Run `npm run dev`. Add 6 or more deadlines with the same date. Navigate to the calendar month view. Observe the day cell that has all 6 deadlines.
**Expected:** The day cell shows a styled `+N` grey badge (e.g., "+4") instead of FullCalendar's default "+N more" text. Clicking the badge opens FullCalendar's default popover listing the hidden events, with each event rendered via the existing EventPill (color dot + case label + type).
**Why human:** FullCalendar's `dayMaxEvents={true}` computes overflow based on measured cell height (`clientHeight` from the rendered DOM). jsdom returns 0 for all layout measurements, so the overflow trigger cannot fire in a headless test. The DensityBadge component and moreLinkContent wiring are fully verified by unit tests; only the real-browser overflow invocation needs human confirmation.

#### 3. fc-date-flash Visual Effect After Jump

**Test:** Run `npm run dev`. Press `g`. Select any date in the dialog (e.g., next month, June 15). Click the date to close the dialog and navigate.
**Expected:** The calendar navigates to that month and the target day cell (June 15) briefly flashes with an amber outline for approximately 1.5 seconds before fading.
**Why human:** CSS animations (the `@keyframes fc-date-flash` block in `calendar.css`) require a painted browser frame to execute. The setTimeout(0) + querySelector + classList toggle chain is unit-tested in CalendarView.test.tsx (JD3 confirms `classList.add` is called), but the visual amber amber outline animation requires a real browser.

#### 4. Duplicate from EventPopover — Full Visual Verification

**Test:** Run `npm run dev`. Click any deadline event in the calendar view. In the EventPopover, click "Duplicate Deadline".
**Expected:** The popover closes and the New Deadline form (right panel) opens with the source deadline's date, case label, type, and description pre-filled. The form heading still reads "New Deadline" (no "(copy)" annotation). Submit the form to confirm a new row appears in the list with a different id.
**Why human:** The EventPopover is anchored to an FC event DOM element via a Radix PopoverAnchor `virtualRef`. In jsdom, FullCalendar does not paint event elements into the DOM, so the popover cannot be triggered through FC's event click in tests. The EP1/EP2 unit tests and PF1–PF7 prefill tests confirm the components individually; the end-to-end visual flow requires a real browser.

#### 5. Keyboard Accessibility: Duplicate Button Focus-Visible

**Test:** Run `npm run dev`. In the list view, Tab through deadline rows (without hovering).
**Expected:** When a row receives focus via keyboard Tab, the Duplicate icon button (and Delete button) become visible — the `focus-visible:opacity-100` Tailwind class activates. Pressing Enter/Space on the Duplicate button triggers the duplicate flow.
**Why human:** Tailwind's `focus-visible:` variant requires real browser `:focus-visible` CSS pseudo-class support. jsdom does not trigger CSS transitions or opacity changes in response to keyboard focus events.

### Gaps Summary

No gaps identified. All four phase success criteria have full implementation and automated test coverage. The five human verification items are behavioral/visual checks that cannot be automated without a live browser or external calendar client — they are structural limitations of the test environment, not implementation deficiencies.

---

_Verified: 2026-05-24T23:05:00Z_
_Verifier: Claude (gsd-verifier)_
