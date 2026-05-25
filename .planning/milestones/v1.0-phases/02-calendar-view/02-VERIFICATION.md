---
phase: 02-calendar-view
verified: 2026-05-23T23:50:00Z
status: human_needed
score: 5/5
overrides_applied: 0
re_verification: false
human_verification:
  - test: "Toggle to Calendar view, open app in browser, confirm the month grid renders with deadline events on their correct dates, each event shows a colored left border matching its type (e.g., Filing in blue, Hearing in red), and typing the URL directly shows the calendar"
    expected: "Month grid visible with colored events on correct dates; type colors match database values"
    why_human: "FullCalendar rendering and dynamic type-color assignment requires a real browser; automated tests verified the wiring but not the visual render at runtime"
  - test: "In the Calendar view, verify today's cell has an amber (#FEF3C7) background tint and shows a 'Today' label in the upper-right corner; also verify at least one deadline with a past date shows a red left border and red case label text"
    expected: "Today cell: amber background + 'Today' label visible. Overdue event: red-700 border + red text on case label. Regular future events: type-color border + normal text."
    why_human: "Visual color rendering (amber today, red overdue) requires real browser; jsdom tests verified classNames and CSS text but not painted colors"
  - test: "Click an empty calendar cell (not on an existing event). Verify the view switches to List, the DeadlineForm date field shows the clicked date formatted as 'MMMM d, yyyy', the form scrolls into view, and the case-label input has focus"
    expected: "View switches to List; date field pre-filled; form scrolled to top of viewport; case-label input cursor blinking"
    why_human: "scrollIntoView and focus behavior require a real browser; jsdom does not implement scrollIntoView (confirmed by the scrollIntoView typeof guard in DeadlineForm.tsx)"
  - test: "Open the app with TZ=America/New_York (e.g., launch Chrome with environment override or test on a machine set to Eastern time). Create a deadline for 2026-06-15 and verify it appears on June 15 in the calendar, never June 14"
    expected: "Deadline on June 15 stays on June 15 in any US timezone"
    why_human: "Automated tests (M1-M11) verify the pure mapDeadlinesToEvents function passes start: d.date verbatim; a real-browser TZ test confirms end-to-end browser rendering does not introduce UTC-midnight drift in the calendar grid"
  - test: "Navigate browser to http://127.0.0.1:5173/wallpaper and verify the page renders a 7680x2160 layout (may need browser zoom-out to see it), the header reads 'Case Calendar Deadlines', and event pills display colors matching the calendar"
    expected: "Standalone wallpaper page loads (no main App shell); 15 columns visible (1 Overdue + 14 day columns); header and timestamp present; same type colors as main calendar"
    why_human: "Visual 7680x2160 wallpaper rendering requires a real browser to confirm the CSS layout, color rendering, and that no App shell elements appear; automated tests verified DOM structure and data, not visual presentation"
---

# Phase 2: Calendar View — Verification Report

**Phase Goal:** The lawyer can see all deadlines laid out on a month calendar, color-coded by type, with today and overdue dates visually distinct — and every date displayed is guaranteed correct across US timezones and DST transitions.
**Verified:** 2026-05-23T23:50:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Month grid with deadline events on correct dates, each colored by type | VERIFIED | CalendarView.tsx: FullCalendar with dayGridPlugin, eventContent renders EventPill with type-color border from useTypeColors; C10 wiring test confirms FIL abbreviation reaches the DOM with seeded fixtures; mapDeadlinesToEvents passes start: d.date verbatim (M1-M11 all pass) |
| 2 | Today/overdue visually distinguishable by color — amber today, red overdue — not only badge | VERIFIED (automated) + HUMAN NEEDED (visual) | CalendarView.tsx: dayCellClassNames returns ['bg-amber-100'] when arg.isToday; calendar.css: .fc-day-today { background-color: #FEF3C7 !important; }; EventPill: isOverdue ? OVERDUE_BORDER_COLOR (#B91C1C) : getColor(typeId); C5/C6 DOM tests pass; visual confirmation requires browser |
| 3 | Click empty cell opens form pre-filled with that date | VERIFIED (automated) + HUMAN NEEDED (scroll/focus) | CalendarView.tsx dateClick fires onDateClick(arg.dateStr) with .fc-event guard; App.tsx handleDateClick calls setSelectedDate + setView('list'); DeadlineForm selectedDate prop useEffect calls setValue + setFocus('caseLabel') + scrollIntoView; DeadlineForm.test.tsx selectedDate test passes (date trigger shows 'July 4, 2026', activeElement is case-label input); scrollIntoView requires real browser |
| 4 | 2026-06-15 displays on June 15 in any US timezone, never June 14 | VERIFIED (automated) + HUMAN NEEDED (end-to-end browser) | mapDeadlinesToEvents: start: d.date verbatim, no new Date(d.date) anywhere in source; M1 passes (start === '2026-06-15'); M2-M5 pass for all 2026 DST boundaries; SAFE-03 grep guard passes (0 occurrences of new Date("...") or new Date('...') outside exclusions); real-browser TZ verification is human smoke item |
| 5 | /wallpaper route reachable, renders 7680x2160 with same type colors | VERIFIED (automated) + HUMAN NEEDED (visual) | main.tsx: Route path="/wallpaper" element={WallpaperView} exists, BrowserRouter inside QueryClientProvider; wallpaper.tsx: style width:'7680px' height:'2160px' confirmed; repeat(15, 1fr) grid; useTypeColors shared cache key ['deadline-types']; W1-W11 all 11 tests pass; visual render requires browser |

**Score:** 5/5 truths have automated evidence. 4 of 5 have human visual/behavioral verification items.

### Deferred Items

None.

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/client/components/calendar/CalendarView.tsx` | FullCalendar month grid, mapDeadlinesToEvents export, onDateClick prop | VERIFIED | Exists, 166 lines; exports CalendarView + mapDeadlinesToEvents; firstDay={0}, dayMaxEvents={3}, editable={false}, moreLinkClick="popover"; no new Date(string) calls |
| `src/client/components/calendar/EventPill.tsx` | Event renderer with type-color border, TYPE_ABBREV map, overdue red treatment | VERIFIED | Exists, 65 lines; exports EventPill, TYPE_ABBREV (9 entries), OVERDUE_BORDER_COLOR; 0 dangerouslySetInnerHTML; borderLeft inline style |
| `src/client/components/calendar/EventPopover.tsx` | Read-only event detail popover | VERIFIED | Exists, 48 lines; border-t border-border separator; 0 dangerouslySetInnerHTML; date formatted via parseLocalDate |
| `src/client/components/calendar/calendar.css` | FullCalendar CSS overrides including #FEF3C7 !important today cell | VERIFIED | Exists; .fc-day-today { background-color: #FEF3C7 !important; } confirmed |
| `src/client/hooks/useTypeColors.ts` | Hook returning {colors, getColor, isLoading, isError} with DEADLINE_TYPES_QUERY_KEY | VERIFIED | Exists, 51 lines; exports useTypeColors + DEADLINE_TYPES_QUERY_KEY = ['deadline-types']; fallback '#374151'; per-id console.warn dedup via useRef Set |
| `src/client/routes/wallpaper.tsx` | Standalone 7680x2160 wallpaper layout, 15 columns, LA-TZ timestamp | VERIFIED | Exists, 163 lines; width:'7680px', height:'2160px'; repeat(15,1fr); America/Los_Angeles timestamp; 0 dangerouslySetInnerHTML; useTypeColors shared |
| `src/client/App.tsx` | View toggle with localStorage persistence, dateClick wiring, conditional mount | VERIFIED | Exists; localStorage 'cc-view' read+write; aria-pressed×2; aria-label="View mode"; React 19 batching comment; CalendarView + DeadlinesTable conditional |
| `src/client/main.tsx` | BrowserRouter routing with QueryClientProvider wrapping BrowserRouter | VERIFIED | Exists; nesting order: StrictMode→ErrorBoundary→QueryClientProvider→BrowserRouter→Routes→Route; Route path="/wallpaper" present |
| `src/client/components/DeadlineForm.tsx` | Accepts selectedDate prop, useEffect drives setValue+setFocus+scrollIntoView | VERIFIED | Exists; selectedDate prop×9 occurrences; setValue + setFocus + scrollIntoView guard present |
| `tests/date-guard.test.ts` | Narrowed SAFE-03 grep: two fixed-string greps for string-arg forms only | VERIFIED | Two execSync calls (double-quote + single-quote forms); all four exclusions preserved; 1 passing test |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| CalendarView.tsx | FullCalendar v6 + dayGridPlugin + interactionPlugin | import statements + plugins prop | WIRED | `import FullCalendar from '@fullcalendar/react'`, `plugins={[dayGridPlugin, interactionPlugin]}` both present |
| CalendarView.tsx | useTypeColors.ts | `const { getColor } = useTypeColors()` | WIRED | useTypeColors imported and called; getColor passed to EventPill |
| CalendarView.tsx | EventPill.tsx | `eventContent={(arg) => <EventPill arg={arg} getColor={getColor} />}` | WIRED | EventPill imported; mapDeadlinesToEvents populates extendedProps.typeName; C10 test proves FIL reaches DOM |
| CalendarView.tsx | EventPopover.tsx | eventClick → setSelectedEvent → PopoverContent renders EventPopover | WIRED | PopoverAnchor direct from @radix-ui/react-popover (not shadcn wrapper); EventPopover imported |
| CalendarView.tsx | shared/lib/date.ts | toISODateString(new Date()) for todayStr | WIRED | SAFE-03 compliant; no-arg new Date allowed |
| App.tsx | CalendarView.tsx | `view === 'calendar' && <CalendarView onDateClick={handleDateClick} />` | WIRED | Conditional mount; onDateClick prop passed |
| App.tsx | DeadlineForm.tsx | `selectedDate={selectedDate}` prop | WIRED | handleDateClick sets selectedDate; DeadlineForm receives and acts on it via useEffect |
| main.tsx | App.tsx + wallpaper.tsx | Route path="/" + Route path="/wallpaper" | WIRED | Both routes registered; QueryClientProvider wraps BrowserRouter |
| wallpaper.tsx | useTypeColors.ts | `const { getColor } = useTypeColors()` | WIRED | Shared cache key ['deadline-types'] — zero duplicate network calls |
| useTypeColors.ts | TanStack Query cache key ['deadline-types'] | `queryKey: DEADLINE_TYPES_QUERY_KEY` | WIRED | DEADLINE_TYPES_QUERY_KEY = ['deadline-types'] as const is single source of truth |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|--------------|--------|-------------------|--------|
| CalendarView.tsx | events (FC events array) | mapDeadlinesToEvents(deadlinesQuery.data, todayStr, typesById) | Yes — deadlinesQuery from getDeadlines() API call; typesById from typesQuery.data; start: d.date verbatim | FLOWING |
| wallpaper.tsx | overdue, byDay | deadlinesQuery.data filtered by completedAt + date comparisons | Yes — deadlinesQuery from getDeadlines(); filter logic verified by W6-W9 tests | FLOWING |
| EventPill.tsx | borderColor, abbreviation | getColor(typeId) from parent + TYPE_ABBREV[typeName] from extendedProps | Yes — getColor reads from useTypeColors Map built from DB types; typeName populated by mapDeadlinesToEvents at map time | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| mapDeadlinesToEvents passes date string verbatim (SAFE-01) | `npm test -- src/client/components/calendar/CalendarView.test.tsx` (M1-M11) | 11 tests pass — start === '2026-06-15', Object.is confirms no conversion | PASS |
| DST boundary dates correct (SAFE-02) | Same test file, M2-M5 | spring-forward 2026-03-08/09, fall-back 2026-11-01/02 all === source string | PASS |
| Wallpaper 15 columns + correct data placement | `npm test -- src/client/routes/wallpaper.test.tsx` (W1-W11) | 11 tests pass; querySelectorAll('[data-testid^="wallpaper-column-"]').length === 15 | PASS |
| Full test suite (105 tests, 0 todo) | `npm test` | 105 passed, 0 todo, 0 failing, exit code 0 | PASS |

### Probe Execution

No probe scripts declared for this phase. Step 7c: SKIPPED (no `scripts/*/tests/probe-*.sh` for Phase 2).

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|---------|
| VIEW-01 | 02-02, 02-03, 02-04 | Calendar month grid with events color-coded by type, today/overdue distinct | SATISFIED | CalendarView.tsx + EventPill.tsx; firstDay={0}, dayCellClassNames amber, EventPill red overdue; C1-C11 tests pass |
| VIEW-02 | 02-03 | Calendar week starts on Sunday | SATISFIED | firstDay={0} in CalendarView.tsx; C1 grep test confirms |
| SAFE-01 | 02-03 | Date round-trip: 2026-06-15 displays as 2026-06-15 in any US timezone | SATISFIED (automated) | mapDeadlinesToEvents start: d.date verbatim; M1 + M10 (Object.is) confirm no conversion; SAFE-03 grep guard blocks regressions |
| SAFE-02 | 02-03 | DST boundary test: dates on spring-forward and fall-back display correctly | SATISFIED (automated) | M2-M5 test both 2026 DST transitions (2026-03-08, 2026-03-09, 2026-11-01, 2026-11-02) |
| SAFE-03 | 02-01 | No new Date(string) outside date util | SATISFIED | Narrowed grep guard passes (date-guard.test.ts, 1 passing); 0 occurrences in all Phase 2 src files |
| HOOK-01 | 02-04 | /wallpaper route renders 7680x2160 with same type colors | SATISFIED (automated) + HUMAN VISUAL NEEDED | Route registered in main.tsx; wallpaper.tsx renders 7680x2160 CSS; useTypeColors shared; W1-W11 pass |
| HOOK-05 | 02-02 | useTypeColors() hook for calendar + wallpaper with shared cache key | SATISFIED | DEADLINE_TYPES_QUERY_KEY = ['deadline-types'] as const; used by CalendarView + WallpaperView; 6 live hook tests pass |

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| (none) | — | — | — | — |

No TBD, FIXME, or XXX markers found in any Phase 2 modified source file. No dangerouslySetInnerHTML in any calendar or wallpaper component. No hardcoded type-color hex values beyond the two permitted constants (#374151 gray fallback in useTypeColors.ts and #B91C1C overdue red in EventPill.tsx). No return null / empty stub implementations. The SAFE-03 grep guard passes with 0 matches.

Note on `wallpaper.tsx` line 142/145: `parseLocalDate(dateStr) ?? new Date()` uses no-arg `new Date()` as a fallback when parseLocalDate returns null (which cannot happen for valid YYYY-MM-DD strings produced by toISODateString). This is SAFE-03 compliant (no-arg form allowed).

### Human Verification Required

**Per the verification protocol, success criteria 3 (scrollIntoView + focus), 4 (real-browser TZ), and 5 (visual 7680x2160 wallpaper) are classified as human_needed. Criteria 1 and 2 have full automated coverage for all behavioral logic but require browser smoke for visual confirmation.**

### 1. Calendar Events on Correct Dates with Type Colors

**Test:** Run `npm run dev`, navigate to `http://127.0.0.1:5173/`, toggle to Calendar view. Add a few deadlines of different types (Filing, Hearing, etc.) if none exist. Observe the calendar.
**Expected:** Deadline events appear on their correct dates; each event shows a colored left border matching the database type color; the type abbreviation (FIL, HRG, etc.) appears inside the event pill; clicking an event opens a popover with case label, type badge, date, and description.
**Why human:** FullCalendar rendering, dynamic type-color assignment from DB, and popover anchoring require a real browser.

### 2. Today Amber / Overdue Red Visual Distinction

**Test:** In the Calendar view, observe today's cell and any past-date events.
**Expected:** Today's cell has a clearly amber/gold background tint (#FEF3C7) and shows "Today" text in the upper-right corner. Events with dates before today display with a red left border (#B91C1C) and red case-label text. Future events use their type color for the border with normal text color.
**Why human:** CSS color rendering and visual distinction between amber/red/normal requires a real browser; automated tests verified CSS class assignment and inline style values but not painted pixel colors.

### 3. Empty Cell Click Pre-fills Form + scrollIntoView + Focus

**Test:** In Calendar view, click an empty cell (not on an existing event). Observe behavior.
**Expected:** View switches to List; DeadlineForm date field shows the clicked date (e.g., "June 15, 2026"); the form section scrolls into viewport; the case-label input has keyboard focus (cursor blinking).
**Why human:** scrollIntoView behavior requires a real browser (jsdom does not implement it; a typeof guard preserves production behavior without covering it in tests). Focus behavior in the context of view-switch + scroll is a compound interaction.

### 4. Real-Browser TZ Test for 2026-06-15

**Test:** Open Chrome with a non-Pacific timezone (e.g., Eastern — set OS timezone or launch with TZ=America/New_York in the environment). Navigate to the Calendar view. Create or observe a deadline for 2026-06-15.
**Expected:** The deadline appears on June 15 in the calendar, not June 14.
**Why human:** The automated M1 test confirms mapDeadlinesToEvents passes the date string verbatim in the Node test environment (TZ=America/Los_Angeles). A real browser with a different TZ setting confirms the FullCalendar grid does not introduce UTC-midnight drift when rendering the allDay event with start: '2026-06-15'.

### 5. /wallpaper Route Visual Render at 7680x2160

**Test:** Navigate to `http://127.0.0.1:5173/wallpaper` in the browser. Zoom out to see the full layout (browser zoom 5-10%).
**Expected:** Standalone page with no App shell elements (no view toggle, no form, no deadlines table). Header row shows "Case Calendar Deadlines" on the left and "Last updated: [date in LA time]" on the right. Below: 15 columns in a grid — first column labeled "OVERDUE" with red background, followed by 14 day columns each showing date/weekday headers. Event pills use the same type colors as the main calendar. No broken layout.
**Why human:** Visual confirmation of the 7680x2160 CSS layout, column proportions, color accuracy, and absence of App shell elements requires a real browser at runtime.

### Gaps Summary

No gaps. All 7 Phase 2 requirements have automated test coverage. All 5 success criteria have wiring-level automated verification. The automated test suite reaches 105 passing tests with 0 todos and 0 failures.

Five human verification items are required for visual/browser-behavior confirmation. These are not blockers in the `gaps_found` sense — the implementation is complete and wired correctly as confirmed by automated evidence. They are standard end-of-phase smoke tests for interactions and visual rendering that cannot be verified by grep or jsdom.

Status is `human_needed` per the decision tree: all automated truths are VERIFIED, human verification section is non-empty.

---

_Verified: 2026-05-23T23:50:00Z_
_Verifier: Claude (gsd-verifier)_
