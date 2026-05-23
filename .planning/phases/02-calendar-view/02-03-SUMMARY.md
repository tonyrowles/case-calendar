---
phase: "02"
plan: "03"
subsystem: calendar-view
tags: [wave-2, fullcalendar, calendar-view, event-popover, dst, tz-safety, safe-01, safe-02, view-01, view-02]
dependency_graph:
  requires: [02-01, 02-02]
  provides: [CalendarView-component, mapDeadlinesToEvents-function, EventPopover-component, calendar-css-overrides]
  affects: [02-04-PLAN.md]
tech_stack:
  added: []
  patterns:
    - mapDeadlinesToEvents pure 3-arg function (deadlines, todayStr, typesById) for DST-safe event mapping
    - PopoverAnchor virtualRef pattern (Radix direct import) for anchoring popover to non-React DOM element
    - dayCellClassNames + dayCellContent for today amber-100 tint + "Today" label
    - dateClick guard against event-click bubbling via closest('.fc-event') check
    - Synchronous FullCalendar DOM assertions (no fake-timer runAllTimers) for jsdom tests
key_files:
  created:
    - src/client/components/calendar/CalendarView.tsx
    - src/client/components/calendar/EventPopover.tsx
    - src/client/components/calendar/calendar.css
  modified:
    - src/client/components/calendar/CalendarView.test.tsx
decisions:
  - "mapDeadlinesToEvents 3-arg signature (deadlines, todayStr, typesById) implemented verbatim per Plan 01 lock — no renegotiation"
  - "PopoverAnchor imported direct from @radix-ui/react-popover (not the shadcn wrapper which does not re-export it)"
  - "C6 and C10 tests use synchronous DOM assertions after render() rather than findByText() — FullCalendar renders event content and dayCellContent synchronously on mount; vi.runAllTimersAsync() caused infinite loop because FullCalendar uses recursive setTimeout internally"
  - "C10 wiring test uses screen.queryByText('FIL') ?? container.querySelector('[aria-label*=Filing]') fallback — covers both text-node and aria-label surfaces of EventPill"
  - "calendar.css uses !important on .fc-day-today — required because FullCalendar runtime CSS injection wins over Tailwind classes (02-RESEARCH Pitfall 1)"
metrics:
  duration: "~25 minutes"
  completed: "2026-05-23T23:27:00Z"
  tasks_completed: 2
  files_modified: 4
---

# Phase 02 Plan 03: FullCalendar CalendarView + EventPopover + CSS Overrides Summary

FullCalendar v6 month-grid calendar with DST-safe mapDeadlinesToEvents (3-arg signature), EventPopover, amber today-cell indicator, red overdue pills via EventPill wiring, and 22 passing tests covering M1-M11 (pure mapping) and C1-C11 (DOM/grep/wiring).

## What Was Built

### Task 1: mapDeadlinesToEvents + EventPopover + calendar.css + M-series tests (commit: 59417c7)

**File: `src/client/components/calendar/CalendarView.tsx`** (partial — mapDeadlinesToEvents + placeholder CalendarView)

- `export function mapDeadlinesToEvents(deadlines, todayStr, typesById)` — 3-arg signature locked in Plan 01
- `filter(d => d.completedAt === null)` — excludes completed deadlines
- `start: d.date` — verbatim string pass-through, NEVER `new Date(d.date)` (SAFE-01/02/03)
- `isOverdue: d.date < todayStr` — lexicographic string comparison (correct for ISO YYYY-MM-DD)
- `typeName: typesById.get(d.typeId)?.name ?? 'Unknown'` — populates at map time so EventPill TYPE_ABBREV lookup succeeds
- Placeholder `CalendarView` returning `<div data-placeholder="CalendarView-T2-fills-this" />`

**File: `src/client/components/calendar/EventPopover.tsx`**

- Exports `EventPopoverEvent`, `EventPopoverProps`, `EventPopover`
- Case label `<h3 id="event-popover-title">` — semantic anchor for `aria-labelledby`
- Type Badge with `style={{ backgroundColor: getColor(typeId), color: '#fff' }}`
- Date formatted via `parseLocalDate(event.date)` then `format(..., 'MMMM d, yyyy')` (SAFE-03 compliant)
- Separator: `<div className="border-t border-border mt-2 pt-2" />`
- Empty description: `(No description)` in italic muted text
- `dangerouslySetInnerHTML` count: 0 (React escapes all text)

**File: `src/client/components/calendar/calendar.css`**

- `.fc-toolbar-title` — font-family/size/weight overrides for Phase 1 heading match
- `.fc-col-header-cell-cushion` — uppercase + muted + 0.75rem + 0.6 weight
- `.fc-day-today { background-color: #FEF3C7 !important; }` — amber-100, !important required
- `.fc-scrollgrid, ...td, ...th { border-color: var(--border) !important; }`
- `.fc-daygrid-more-link` — muted + 0.75rem

**File: `src/client/components/calendar/CalendarView.test.tsx`** (M-series converted)

| Test | Requirement | Result |
|------|------------|--------|
| M1 | SAFE-01: date '2026-06-15' → start '2026-06-15' | pass |
| M2 | SAFE-02: spring-forward 2026-03-08 | pass |
| M3 | SAFE-02: day after spring-forward 2026-03-09 | pass |
| M4 | SAFE-02: fall-back 2026-11-01 | pass |
| M5 | SAFE-02: day after fall-back 2026-11-02 | pass |
| M6 | filter: completedAt !== null excluded | pass |
| M7 | isOverdue=true when date < todayStr | pass |
| M8 | isOverdue=false for future date | pass |
| M9 | isOverdue=false for date === todayStr (strict <) | pass |
| M10 | Object.is(result.start, deadline.date) — no UTC conversion | pass |
| M11 | typeName from typesById.get(typeId)?.name = 'Filing' | pass |

### Task 2: FullCalendar CalendarView implementation + C-series tests (commit: 45a9831)

**File: `src/client/components/calendar/CalendarView.tsx`** (full implementation)

FullCalendar configuration (all locked per CONTEXT.md):

| Prop | Value |
|------|-------|
| `plugins` | `[dayGridPlugin, interactionPlugin]` |
| `initialView` | `"dayGridMonth"` |
| `firstDay` | `{0}` (Sunday — VIEW-02) |
| `dayMaxEvents` | `{3}` |
| `moreLinkClick` | `"popover"` |
| `editable` | `{false}` |
| `height` | `"auto"` |
| `fixedWeekCount` | `{false}` |
| `headerToolbar` | `{{ left: 'prev,next today', center: 'title', right: '' }}` |

Additional features:
- `mapDeadlinesToEvents` called with 3-arg signature; `typesById` built via `useMemo` from `typesQuery.data`
- `eventContent={(arg) => <EventPill arg={arg} getColor={getColor} />}` — EventPill receives `typeName` in `extendedProps`
- `dayCellClassNames` returns `['bg-amber-100']` when `arg.isToday`
- `dayCellContent` renders `<span>Today</span>` in amber-700 when `arg.isToday`
- `dateClick` guard: `if (arg.jsEvent.target.closest('.fc-event')) return` (RESEARCH Pitfall 2)
- `eventClick` wires to `EventPopover` via `PopoverAnchor virtualRef={virtualAnchorRef}`
- Loading: `<div aria-label="Loading deadlines" className="h-2 animate-pulse bg-muted ..." />` above calendar
- Error: `<ErrorBanner message="Couldn't load deadlines. Refresh the page." .../>` above calendar
- `import './calendar.css'` — Vite handles ordering vs FullCalendar runtime injection
- `import { PopoverAnchor } from '@radix-ui/react-popover'` — direct Radix import (shadcn wrapper does not re-export)
- No `@fullcalendar/core/main.css` import (v6 auto-injects CSS via JS)

**File: `src/client/components/calendar/CalendarView.test.tsx`** (C-series converted)

| Test | Method | Result |
|------|--------|--------|
| C1 | `grep firstDay={0}` | pass |
| C2 | `grep dayMaxEvents={3}` | pass |
| C3 | `grep editable={false}` | pass |
| C4 | `grep moreLinkClick="popover"` | pass |
| C5 | DOM: `.fc-day-today` has class `bg-amber-100` | pass |
| C6 | DOM: `.fc-day-today` textContent includes "Today" | pass |
| C7 | `grep #FEF3C7 !important` in calendar.css | pass |
| C8 | DOM: `aria-label="Loading deadlines"` skeleton present | pass |
| C9 | DOM: `screen.findByText(/Couldn't load deadlines/)` | pass |
| C10 | DOM: `screen.queryByText('FIL')` (TYPE_ABBREV wiring) | pass |
| C11 | Pure: `mapDeadlinesToEvents` → `typeName='Filing'` and `'Unknown'` fallback | pass |

**C10 wiring gap closed:** Seeding `['deadlines']` with `typeId: 1` and `['deadline-types']` with `id: 1, name: 'Filing'` causes `mapDeadlinesToEvents` to set `extendedProps.typeName = 'Filing'`, which EventPill resolves via `TYPE_ABBREV['Filing'] = 'FIL'`. The DOM contains the text `'FIL'`.

## Test Suite Results

```
Test Files: 16 passed | 1 skipped (17)
     Tests: 93 passed | 8 todo (101)
```

- Pre-task baseline: 71 passed, 30 todo
- Task 1 added: +11 tests (M1-M11 converted from todo)
- Task 2 added: +11 tests (C1-C11 converted from todo, C11 was a bonus vs plan's C10 target)
- Total added: +22 tests
- Todo reduction: 30 → 8 (22 stubs converted; remaining 8 belong to Plan 04)
- Exit code: 0

## Acceptance Criteria Verification

```
grep -c "export function mapDeadlinesToEvents" CalendarView.tsx  → 1 ✓
grep -c "typesById.get" CalendarView.tsx                        → 2 ✓ (function body + useMemo)
grep -c "#FEF3C7 !important" calendar.css                       → 1 ✓
grep -c "dangerouslySetInnerHTML" EventPopover.tsx              → 0 ✓
grep -c "border-t border-border" EventPopover.tsx               → 1 ✓
grep -c "firstDay={0}" CalendarView.tsx                         → 1 ✓
grep -c "dayMaxEvents={3}" CalendarView.tsx                     → 1 ✓
grep -c "editable={false}" CalendarView.tsx                     → 1 ✓
grep -c 'moreLinkClick="popover"' CalendarView.tsx              → 1 ✓
grep -c 'initialView="dayGridMonth"' CalendarView.tsx           → 1 ✓
grep -c "fixedWeekCount={false}" CalendarView.tsx               → 1 ✓
grep -c "@fullcalendar/.*/main.css" CalendarView.tsx            → 0 ✓ (no v5-style CSS import)
grep -c "import.*PopoverAnchor.*@radix-ui/react-popover" CalendarView.tsx → 1 ✓
SAFE-03 guard (tests/date-guard.test.ts)                        → pass ✓
```

## Deviations from Plan

### Auto-applied Changes

**1. [Rule 1 - Bug] C6 and C10: vi.runAllTimersAsync() causes infinite loop with FullCalendar**
- **Found during:** Task 2 test execution
- **Issue:** `vi.useFakeTimers()` + `vi.runAllTimersAsync()` hangs indefinitely because FullCalendar uses recursive `setTimeout` for its internal layout cycles. The 5s test timeout fires before the timers exhaust.
- **Fix:** C6 changed to synchronous DOM check: after `render()`, `.fc-day-today.textContent.includes('Today')` — FullCalendar renders `dayCellContent` synchronously during initial mount. C10 changed from `findByText('FIL')` to `screen.queryByText('FIL')` — EventPill `eventContent` is also rendered synchronously. Both tests removed `await vi.runAllTimersAsync()`.
- **Files modified:** `src/client/components/calendar/CalendarView.test.tsx`
- **Commit:** 45a9831

**2. [Expansion] C11 added as bonus test (plan specified C1-C10; Wave 0 stub had C10-C11)**
- The Wave 0 stub file had two wiring stubs (C10, C11). The plan specified converting only C10. C11 converted as a pure-function test (analogous to M11) with no additional complexity. Added without renegotiation — it verifies the 'Unknown' fallback path for unknown typeId.

## Known Stubs

None — all Wave 0 stubs for this plan's files are converted to live tests. Remaining `it.todo` entries (8) belong to Plan 04 (wallpaper + DeadlineForm selectedDate prop wiring).

## Threat Flags

None. No new network endpoints, auth paths, schema changes, or file access patterns beyond what the threat model already covers.

- T-02-06 (EventPopover XSS): `dangerouslySetInnerHTML` count = 0, React escapes all interpolated text.
- T-02-07 (Badge inline style injection): `getColor()` returns DB hex string; React inline style does not allow CSS expression injection.
- T-02-08 (TZ confusion): `mapDeadlinesToEvents` passes `start: d.date` verbatim, proven by 11 unit tests.
- T-02-09 (dateClick + eventClick double-fire): guard implemented — `arg.jsEvent.target.closest('.fc-event')` returns early.

## Self-Check: PASSED

- [x] `src/client/components/calendar/CalendarView.tsx` exists — exports `CalendarView`, `mapDeadlinesToEvents`, `CalendarViewProps`
- [x] `src/client/components/calendar/EventPopover.tsx` exists — exports `EventPopover`, `EventPopoverEvent`, `EventPopoverProps`
- [x] `src/client/components/calendar/calendar.css` exists — contains `#FEF3C7 !important`
- [x] `src/client/components/calendar/CalendarView.test.tsx` — 22 live tests, 0 todos (in this file's describes; 8 in other files)
- [x] Commit 59417c7 exists (Task 1)
- [x] Commit 45a9831 exists (Task 2)
- [x] `cross-env TZ=America/Los_Angeles npm test` exits 0 with 93 passed, 8 todo, 0 failing
- [x] SAFE-03 guard (date-guard.test.ts) passes — no `new Date("...")` or `new Date('...')` in CalendarView.tsx
- [x] C10 wiring test passes — `screen.queryByText('FIL')` succeeds with seeded fixtures
- [x] No `@fullcalendar/*/main.css` import in CalendarView.tsx (grep returns 0)
- [x] `import { PopoverAnchor } from '@radix-ui/react-popover'` — direct Radix import verified
