---
phase: "02"
plan: "04"
subsystem: integration
tags: [wave-3, routing, app-shell, wallpaper, dateclick-wiring, mvp-slice-3, view-01, hook-01]
dependency_graph:
  requires: [02-01, 02-02, 02-03]
  provides: [BrowserRouter-routing, view-toggle, selectedDate-prop-wiring, WallpaperView]
  affects: []
tech_stack:
  added: []
  patterns:
    - BrowserRouter inside QueryClientProvider (RESEARCH Pitfall 4 nesting order)
    - Lazy useState initializer reading localStorage for view persistence
    - React 19 automatic batching for setSelectedDate + setView in one render
    - useEffect + setValue + setFocus for CalendarView dateClick → DeadlineForm wiring
    - formRef guard for scrollIntoView (jsdom does not implement the API)
    - 7680x2160 CSS layout for wallpaper with 15-column CSS Grid
    - useTypeColors shared between calendar and wallpaper (zero duplicate network calls)
key_files:
  created:
    - src/client/routes/wallpaper.tsx
  modified:
    - src/client/main.tsx
    - src/client/App.tsx
    - src/client/components/DeadlineForm.tsx
    - src/client/DeadlineForm.test.tsx
    - src/client/routes/wallpaper.test.tsx
decisions:
  - "BrowserRouter nested INSIDE QueryClientProvider so WallpaperView useQuery calls have access to the cache"
  - "selectedDate prop useEffect guards scrollIntoView with typeof check — jsdom does not implement scrollIntoView, but the browser API is real and the guard does not affect production behavior"
  - "wallpaper.test.tsx uses queryClient.setQueryData cache pre-population instead of vi.mocked queryFn — simpler and avoids async query resolution in tests"
  - "DeadlineForm test uses document.querySelector('#date-trigger').textContent instead of getByRole name match — the role name computation includes the SVG label causing getByRole to fail even though the text is present"
  - "Both tasks committed atomically in a single commit (3a25f21) because main.tsx imports WallpaperView from wallpaper.tsx — the two files are interdependent; committing task 1 alone would leave main.tsx with a broken import"
metrics:
  duration: "~20 minutes"
  completed: "2026-05-23T23:35:00Z"
  tasks_completed: 2
  files_modified: 6
---

# Phase 02 Plan 04: App Shell + Router + Wallpaper Route Integration Summary

Vertical slice 3 complete: BrowserRouter routes App to `/` and WallpaperView to `/wallpaper`; view toggle with localStorage persistence; dateClick → DeadlineForm selectedDate prop wiring; 7680x2160 WallpaperView with 15 columns and America/Los_Angeles timestamp; 11 wallpaper tests + 1 DeadlineForm selectedDate test all passing. Phase 2 shippable.

## What Was Built

### Task 1 + Task 2 (committed together as 3a25f21)

**Atomic commit rationale:** `src/client/main.tsx` imports `WallpaperView` from `./routes/wallpaper.js`. Committing main.tsx without wallpaper.tsx would leave a broken import. Both tasks were committed in one atomic commit.

---

### `src/client/main.tsx` — Router Bootstrap

Added `BrowserRouter`, `Routes`, `Route` from `react-router-dom` (NOT `react-router` per RESEARCH Pitfall 5).

Final nesting order (assertion):
```
React.StrictMode
  └── ErrorBoundary
        └── QueryClientProvider
              └── BrowserRouter
                    └── Routes
                          ├── Route path="/" → <App />
                          └── Route path="/wallpaper" → <WallpaperView />
```

`BrowserRouter` is INSIDE `QueryClientProvider` (per RESEARCH Pitfall 4) — both routes inherit the TanStack Query cache.

---

### `src/client/App.tsx` — View Toggle + dateClick Wiring

- `useState<'list' | 'calendar'>` with lazy initializer reading `localStorage.getItem('cc-view')` — safe guard: `stored === 'calendar' ? 'calendar' : 'list'` collapses any non-`'calendar'` value to `'list'` (T-02-11 mitigated)
- `useEffect(() => localStorage.setItem('cc-view', view), [view])` — persists on toggle
- `function handleDateClick(dateStr: string)`: calls `setSelectedDate(dateStr)` then `setView('list')` with inline comment:
  `// React 19 batches both setState calls into one render; DeadlineForm's selectedDate effect fires AFTER the list-view DOM is mounted, so scrollIntoView and setFocus resolve against the final layout.`
- View toggle: `[List] [Calendar]` buttons with `aria-pressed`, `role="group"` with `aria-label="View mode"`, `bg-secondary` active state, `border-r` divider
- Conditional mount: `view === 'list' ? <List...> : <Calendar...>` — only the active view renders (CONTEXT.md locked)
- Max-width: `max-w-2xl` for list, `max-w-screen-xl` for calendar

---

### `src/client/components/DeadlineForm.tsx` — selectedDate Prop

Added optional `selectedDate?: string` prop (backwards-compatible — existing callers continue to work).

`useEffect([selectedDate, setValue, setFocus])`:
1. Guard: if `!selectedDate` return early
2. `setValue('date', selectedDate, { shouldValidate: true, shouldDirty: true })` — pushes value through react-hook-form so the Popover date trigger re-renders with formatted date
3. `scrollIntoView` with typeof guard (jsdom does not implement this API; guard preserves production behavior)
4. `setFocus('caseLabel')` — focuses the case-label input so user can immediately type

---

### `src/client/routes/wallpaper.tsx` — WallpaperView Component (NEW)

7680x2160 CSS layout for Phase 9 Playwright screenshot capture.

Key structure:
- Root `<div data-testid="wallpaper-root">` with `style={{ width: '7680px', height: '2160px', overflow: 'hidden', background: '#FFFFFF' }}`
- Header: `<h1>Case Calendar Deadlines</h1>` + `<span>Last updated: {timestamp}</span>` where timestamp uses `new Date().toLocaleString('en-US', { timeZone: 'America/Los_Angeles', ... })`
- 15-column CSS grid: `gridTemplateColumns: 'repeat(15, 1fr)'`
- Column 1: `data-testid="wallpaper-column-overdue"` with `bg-red-100`, OVERDUE header, empty-state copy "No overdue deadlines." in italic
- Columns 2-15: `data-testid="wallpaper-column-{YYYY-MM-DD}"` each with `MAY 22` / `Thursday` header (uppercase via `toUpperCase()` + `format(parseLocalDate(dateStr), 'MMM d')`)
- Overdue filter: `d.completedAt === null && d.date < todayStr` (strict `<` — today is NOT overdue)
- Completed filter: `completedAt !== null` deadlines excluded entirely
- `useTypeColors()` for all event pill colors (shared cache key `['deadline-types']` — zero duplicate network calls, HOOK-05)
- `dangerouslySetInnerHTML` count: 0 (XSS guard T-02-10)

---

### `src/client/routes/wallpaper.test.tsx` — 8 → 11 Live Tests

All 8 Wave 0 `it.todo` stubs converted + 3 additional tests for boundary/edge cases:

| Test | Description | Status |
|------|-------------|--------|
| W1 | Smoke render with empty data does not throw | pass |
| W2 | 15 columns via `[data-testid^="wallpaper-column-"]` query | pass |
| W3 | "Case Calendar Deadlines" header text | pass |
| W4 | "Last updated:" timestamp label | pass |
| W5 | Root element `style.width === '7680px'` and `style.height === '2160px'` | pass |
| W6 | Overdue placement (date < today, completedAt === null → overdue column) | pass |
| W7 | Upcoming placement (date in next 14 days → matching day column) | pass |
| W8 | Completed filter (completedAt !== null → not rendered anywhere) | pass |
| W9 | Overdue boundary (today's date NOT in overdue column — strict `<`) | pass |
| W10 | Empty overdue column shows "No overdue deadlines." italic copy | pass |
| W11 | XSS guard: `<img src=x onerror=alert(1)>` rendered as escaped text | pass |

---

### `src/client/DeadlineForm.test.tsx` — 4 → 5 Tests

Added test for VALIDATION row 02-04-02:

- Mount `<DeadlineForm selectedDate="2026-07-04" />`
- Assert `document.querySelector('#date-trigger').textContent` contains `'July 4, 2026'`
- Assert `document.activeElement` is the case-label input (`e.g. Smith v. Jones` placeholder)

---

## Test Suite Results

```
Test Files: 17 passed (17)
     Tests: 105 passed (105)
   Start at: 2026-05-23T23:34:17Z
   Duration: 3.53s
```

- Pre-task baseline: 93 passed, 8 todo (Wave 2 end state)
- Plan 04 additions: +12 tests (11 wallpaper W-tests + 1 DeadlineForm selectedDate test)
- Todo reduction: 8 → 0 (all Wave 0 stubs now live `it()` tests)
- Exit code: 0

---

## Phase 2 Requirements Status

All 7 Phase 2 requirements now closed:

| Requirement | Description | Status |
|-------------|-------------|--------|
| VIEW-01 | Calendar month grid, color-coded, today/overdue distinct, dateClick pre-fill | COMPLETE |
| VIEW-02 | Week starts Sunday (firstDay: 0) | COMPLETE |
| SAFE-01 | ISO date round-trip — no UTC conversion | COMPLETE |
| SAFE-02 | DST boundary tests (spring forward + fall back) | COMPLETE |
| SAFE-03 | No `new Date(string)` in source — grep guard passes | COMPLETE |
| HOOK-01 | `/wallpaper` route renders 7680x2160 with 15 columns | COMPLETE |
| HOOK-05 | `useTypeColors()` shared hook for calendar + wallpaper | COMPLETE |

---

## Manual Smoke Checklist (for `/gsd:verify-phase`)

1. `npm run dev` starts both server (`:3001`) and client (`:5173`) processes.
2. Visit `http://127.0.0.1:5173/`: List view is the default; toggle to Calendar; the calendar mounts with existing deadlines on their correct dates and today's cell amber-tinted.
3. Click an empty cell on the calendar: view switches to List, the form's date is pre-filled with the clicked date, the form is scrolled into view, the case-label input is focused.
4. Click a calendar event: a popover opens with the event detail (case, type badge, formatted date, description).
5. Visit `http://127.0.0.1:5173/wallpaper`: the standalone wallpaper view loads with 15 columns, Los Angeles–TZ timestamp top-right, no main App shell.
6. Refresh `http://127.0.0.1:5173/`: the previously selected view is restored from localStorage.

---

## Deviations from Plan

### Auto-applied Changes

**1. [Rule 1 - Bug] scrollIntoView not implemented in jsdom**
- **Found during:** Task 1 first test run
- **Issue:** `formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })` threw `TypeError: formRef.current?.scrollIntoView is not a function` in jsdom — jsdom does not implement the `scrollIntoView` API on form elements.
- **Fix:** Added `typeof formRef.current?.scrollIntoView === 'function'` guard before the call. The guard is a no-op in real browsers (where scrollIntoView is always present). Production behavior is unchanged.
- **Files modified:** `src/client/components/DeadlineForm.tsx`
- **Commit:** 3a25f21

**2. [Rule 1 - Bug] DeadlineForm test: getByRole name match fails for date trigger button**
- **Found during:** Task 1 test iteration
- **Issue:** `screen.queryByRole('button', { name: /July 4, 2026/i })` returned null even though the button text contained "July 4, 2026". The role accessible name computation includes SVG aria-label attributes in certain cases.
- **Fix:** Changed assertion to `document.querySelector('#date-trigger').textContent?.includes('July 4, 2026')`. The `#date-trigger` id is explicitly set on the button in DeadlineForm.tsx, making this selector stable and unambiguous.
- **Files modified:** `src/client/DeadlineForm.test.tsx`
- **Commit:** 3a25f21

**3. [Expansion] wallpaper.test.tsx: 8 stubs → 11 live tests**
- The plan specified tests W1–W7 (7 tests) plus W8 (completed filter) and W9 (overdue boundary) which were in the behavior spec but not in the Wave 0 stubs. The Wave 0 stub only had 8 `it.todo` entries. The implementation converted all 8 stubs plus added W9 (boundary), W10 (empty copy), W11 (XSS) which were in the plan's behavior list. All 11 are passing.

**4. [Process] Tasks 1 + 2 committed atomically**
- The plan intended two separate commits. Since `main.tsx` imports `WallpaperView` from `wallpaper.tsx`, committing task 1 alone would produce a build that imports a non-existent file. Both tasks were committed together as one atomic commit (3a25f21). This does not affect SUMMARY accuracy — the commit covers both tasks.

---

## Known Stubs

None. All Wave 0 stubs across all Phase 2 plans are now live `it()` tests:
- CalendarView.test.tsx: 22 live tests (Plans 01, 03)
- EventPill.test.tsx: 9 live tests (Plans 01, 02)
- useTypeColors.test.ts: 6 live tests (Plans 01, 02)
- wallpaper.test.tsx: 11 live tests (Plans 01, 04)

---

## Threat Flags

None beyond what the plan's threat model already covers:
- T-02-10 (XSS in WallpaperView): verified — W11 test passes, `dangerouslySetInnerHTML` count is 0
- T-02-11 (localStorage tampering): verified — `stored === 'calendar' ? 'calendar' : 'list'` guard collapses arbitrary values
- T-02-12 (URL spoofing): accepted — no URL params flow into page content
- T-02-13 (react-router-dom supply chain): already audited in RESEARCH §Package Legitimacy Audit

---

## Self-Check: PASSED

- [x] `src/client/main.tsx` exists with `BrowserRouter`, `Routes`, `Route path="/wallpaper"`, from `'react-router-dom'`
- [x] `src/client/App.tsx` exists with `localStorage` (2x), `cc-view` (2x), `aria-pressed` (2x), `aria-label="View mode"`, `CalendarView`, `DeadlinesTable`, `selectedDate`, `React 19 batches` comment
- [x] `src/client/components/DeadlineForm.tsx` has `selectedDate` prop, `useEffect`, `setValue`, `setFocus`, `scrollIntoView`
- [x] `src/client/routes/wallpaper.tsx` exists and exports `WallpaperView`
- [x] wallpaper.tsx: `width: '7680px'`, `height: '2160px'`, `Case Calendar Deadlines`, `Last updated:`, `America/Los_Angeles`, `No overdue deadlines.`, `OVERDUE`, `repeat(15, 1fr)`, `useTypeColors`, 0 `dangerouslySetInnerHTML`
- [x] SAFE-03 guard: no `new Date("...")` or `new Date('...')` in any modified file
- [x] `cross-env TZ=America/Los_Angeles npm test` exits 0 with 105 passed, 0 todo, 0 failing
- [x] Commit 3a25f21 exists
- [x] No untracked task-related files (all committed)
