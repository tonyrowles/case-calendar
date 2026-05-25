# Phase 2: Calendar View - Context

**Gathered:** 2026-05-22
**Status:** Ready for planning
**Mode:** Smart discuss (autonomous)

<domain>
## Phase Boundary

The lawyer can see all deadlines laid out on a month calendar, color-coded by type, with today and overdue dates visually distinct — and every date displayed is guaranteed correct across US timezones and DST transitions.

This phase delivers:
- A month-grid FullCalendar view of all deadlines (VIEW-01, VIEW-02)
- Color-coding driven by the `deadline_types.color` DB column (no hardcoded hex)
- Today/overdue visual distinction (amber/red cell tinting)
- Click-empty-cell → pre-fill new-deadline form
- Read-only popover on event click (hover/click tooltip)
- Wallpaper hook route `/wallpaper` rendering 14-day + overdue at 7680×2160 (HOOK-01)
- Shared `useTypeColors()` hook consumed by both calendar and `/wallpaper` (HOOK-05)
- Timezone/DST correctness guards (SAFE-01, SAFE-02, SAFE-03)

NOT in this phase:
- List view with Overdue/Today/This Week/Next Week/Later buckets → Phase 3 (VIEW-03/04)
- Filters by case/type/date range → Phase 3 (FILT-01..05)
- Edit/delete/complete deadlines → Phase 4 (CRUD-03..07)
- Three-pane ultrawide resizable layout + keyboard shortcuts → Phase 5 (VIEW-06/07, KBD-01..09)
- Drag-and-drop / event resize → never in this milestone (CRUD-03 covers reschedule via edit)
- Week view, agenda view → not in requirements
- Actual wallpaper image generation → Phase 9 (WALL-01..07)

</domain>

<decisions>
## Implementation Decisions

### Calendar Event Display

- **Event rendering** — Custom `eventContent` slot rendering a pill: 8px left border in the type color + truncated case label + small type abbreviation. Block height fits ~3 events per cell.
- **Density limit** — `dayMaxEvents: 3` per cell with FullCalendar's `+N more` link.
- **Overflow behavior** — Built-in FullCalendar `dayPopover` (`moreLinkClick: 'popover'`) showing the full day's events. No jump to a different view.
- **Today indicator** — Amber background tint on today's cell (`bg-amber-100` style via custom `dayCellClassNames`) plus a small `Today` label rendered in the cell's upper-right corner via `dayCellContent`. Color alone is insufficient when the cell is packed with events.
- **Overdue indicator** — Red text + red 4px left border on event pills with `date < today` AND `completed_at IS NULL`. Calendar cells themselves are not tinted (only events are — the cell may also hold non-overdue items if the user is browsing past months).

### Date Click & Edit Interactions

- **Empty cell click** — `dateClick` handler sets the form's `date` field (via shared form state or a TanStack Query-cached `selectedDate`), scrolls the form section into view, and focuses the case-label input. Phase 5 will move the form to a side panel — the same handler will keep working.
- **Event click** — Opens a FullCalendar-rendered popover (or shadcn `Popover` anchored to the event element) showing case + type + description + date. Read-only in Phase 2. Phase 4 attaches edit/delete buttons here without UI rework.
- **Drag-and-drop** — Disabled. `editable: false` on the FullCalendar instance. CRUD-03 (edit) lands in Phase 4.
- **Views** — `dayGridMonth` only. No week toggle. The view-toggle UI in App.tsx is a stepping stone for Phase 3's filter chrome; week view never enters this milestone's scope.

### `/wallpaper` Route (HOOK-01)

- **Content scope** — Next 14 days + all overdue (completed_at IS NULL, date < today). Matches Phase 9 WALL-01..07 expectations and Phase 10 EMAIL-01 (14-day window).
- **Layout** — Date-stacked columns at 7680×2160. One column per day for the next 14 days; one leading "Overdue" column listing every overdue deadline. Each column shows deadlines as colored pills (same component as the main calendar event pills, sized up for 32:9 viewing).
- **Last-updated timestamp** — Rendered in the top-right corner using `new Date().toLocaleString('en-US', { timeZone: 'America/Los_Angeles' })`. WALL-06 ultimately requires this; baking it in now means Phase 9's screenshot worker captures it for free.
- **Styling** — Light background. Uses the same Tailwind v4 + shadcn tokens as the main app so type colors match exactly. Type colors come from `useTypeColors()` (HOOK-05) so the wallpaper and the main calendar can never drift.
- **Routing** — A React Router route at `/wallpaper` (introducing react-router-dom if not yet present, or a simple `window.location.pathname` switch — research will pick). Not linked from the main UI per HOOK-01.

### Type Color Plumbing (HOOK-05)

- **Hook** — New `src/client/hooks/useTypeColors.ts`. Wraps the existing `GET /api/deadline-types` TanStack Query. Returns `{ colors: Map<typeId, hex>, getColor(typeId): string, isLoading: boolean, isError: boolean }`. Calendar, wallpaper, and any future consumer use this single source.
- **Fallback** — When a type id is missing from the map (race condition / stale event), `getColor` returns `#374151` ("Other" gray) and emits one `console.warn`. No hardcoded color elsewhere — TYPE-06 stays satisfied.
- **Existing query reuse** — Phase 1 already fetches `/api/deadline-types` via TanStack Query for the form's `Select`. `useTypeColors()` reads the same query key (`['deadline-types']`); no duplicate network calls.

### Date Safety in Calendar Context

- **All events `allDay: true`** — `start: "YYYY-MM-DD"` string passed verbatim to FullCalendar. FullCalendar parses this as a local-date allDay event (no UTC conversion).
- **No `new Date(string)`** — The existing `parseLocalDate` utility (from Phase 1) is used anywhere we need a `Date` object. The Phase 1 grep guard test continues to pass.
- **TZ proof** — A new vitest test mounts the calendar component with FakeTimers + a fake `Intl.DateTimeFormat` resolvedOptions().timeZone of `America/New_York`. Asserts that an event with `date: "2026-06-15"` renders on the cell labeled `15` in the `June 2026` grid (not `14`). Repeat for `America/Chicago` and `Pacific/Honolulu`. Covers SAFE-01.
- **DST proof** — Vitest tests for events on March 8 2026 (spring forward), March 9, November 1 2026 (fall back), November 2. All must land on their correct cells in both `America/Los_Angeles` and `America/New_York`. Covers SAFE-02.
- **Server unchanged** — No DB schema changes, no API changes. Phase 2 is purely client-side.

### App.tsx View Toggle

- **Toggle UI** — A small two-button toggle ("List" | "Calendar") below the page title. Persists selection in localStorage so reload preserves the user's choice. No URL state in Phase 2 (Phase 3 introduces URL state alongside filters).
- **Mount behavior** — Only the active view is mounted (to avoid running FullCalendar layout in the background when on List view).
- **Phase 5 evolution** — This toggle is throwaway. Phase 5 replaces it with the three-pane layout where both views are visible simultaneously. The same `<CalendarView />` and `<ListView />` (Phase 3) components are reused as pane contents.

### Claude's Discretion

Items not explicitly decided above are at Claude's discretion during planning:
- Exact FullCalendar plugin set (`@fullcalendar/react` + `@fullcalendar/daygrid` + `@fullcalendar/interaction` confirmed needed; choose whether to add `@fullcalendar/core` import explicitly)
- File naming inside `src/client/components/calendar/`
- Whether the event popover uses FullCalendar's built-in `eventDidMount` to attach a Radix `HoverCard` or uses FullCalendar's native tooltip
- Whether to introduce `react-router-dom` (cleaner) or a minimal pathname switch for the `/wallpaper` route — research recommends; planner decides
- Specific Tailwind utility patterns for cell tinting / event pills (within the locked design tokens)
- Test file locations (continue colocated convention from Phase 1)

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets

- `src/client/components/DeadlineForm.tsx` — existing create form. Phase 2 wires `dateClick` to set its `date` field and focus the case-label input.
- `src/client/components/DeadlinesTable.tsx` — existing list. Stays the default until user toggles to Calendar. Reused unchanged.
- `src/client/components/ErrorBanner.tsx` — existing persistent error banner. Calendar reuses for "failed to load deadlines" cases.
- `src/client/components/ErrorBoundary.tsx` — top-level error boundary already wrapping App. Calendar mount errors are captured here.
- `src/shared/lib/date.ts` — `parseLocalDate` and `toISODateString` utilities. Calendar code uses these wherever ISO ↔ Date crossing is needed.
- `src/shared/schemas/deadline.ts` — existing Zod schemas. No changes required.
- TanStack Query is already set up with `QueryClientProvider` in `main.tsx`. `useQuery(['deadlines'])` and `useQuery(['deadline-types'])` are already wired in Phase 1 components.

### Established Patterns

- **Components import via `.js` extension** (matches Phase 1 — TS NodeNext ESM module resolution).
- **shadcn alias `@/client/components/ui/...`** for primitives.
- **No hardcoded hex** in React source — colors flow from the DB via TanStack Query (TYPE-06).
- **Pessimistic UX** — anything that hits the DB shows a state change only after server confirmation.
- **Colocated tests** — `Foo.test.tsx` sits beside `Foo.tsx`. Server-side tests live in `src/server/*.test.ts`.
- **TZ env var** — All test/dev/start scripts set `TZ=America/Los_Angeles` via `cross-env`. SAFE-01/02 tests override this via vitest hooks (FakeTimers can also help).

### Integration Points

- `src/client/App.tsx` — current Phase 1 single-pane page. Adds the view toggle and renders one of `<DeadlinesTable />` or `<CalendarView />`.
- `src/client/components/calendar/CalendarView.tsx` (NEW) — FullCalendar wrapper, owns `dayMaxEvents`, `eventContent`, `dateClick`, `eventClick`.
- `src/client/components/calendar/EventPill.tsx` (NEW) — the per-event content renderer (left-border + truncated case + type abbreviation).
- `src/client/components/calendar/EventPopover.tsx` (NEW) — read-only event detail popover used on event click.
- `src/client/hooks/useTypeColors.ts` (NEW) — color lookup hook.
- `src/client/routes/wallpaper.tsx` (NEW) — 7680×2160 layout component for `/wallpaper`. Mounts independently of the main app shell (no view toggle, no header).
- `src/client/main.tsx` — adds routing logic (router or pathname switch) to mount either `<App />` or `<WallpaperView />` based on `/wallpaper`.
- Vitest test files alongside each new component.
- `package.json` — adds `@fullcalendar/react`, `@fullcalendar/daygrid`, `@fullcalendar/interaction` (and possibly `@fullcalendar/core`).

</code_context>

<specifics>
## Specific Ideas

- The amber for "today" should be Tailwind v4 `amber-100` (`#fef3c7`) — soft enough to read text over, distinct enough from the white card background.
- Overdue pill border: Tailwind v4 `red-700` (`#b91c1c`) — same as the Hearing type color, but used only as an event-state indicator, not a type color (no collision in practice; an overdue Hearing event will look correctly red, which is the desired affordance).
- Wallpaper page font size: ~28-32px body text at 7680×2160 (the lawyer sits ~3-4 feet from the monitor). Type names in headers can be 24-28px. Day-of-week column headers can be 36px.
- FullCalendar's `dayCellClassNames` and `eventClassNames` are the cleanest hooks for color tinting; avoid inline styles where Tailwind classes work.
- For HOOK-05 verification: a test in `useTypeColors.test.ts` asserting that the hook reads from the same query key `['deadline-types']` as the form's `Select`.
- For SAFE-03 verification: extend the Phase 1 grep guard to cover `src/client/components/calendar/**` and `src/client/routes/wallpaper.tsx`.

</specifics>

<deferred>
## Deferred Ideas

- **Week and agenda views** — Not in v1 requirements. The view toggle in App.tsx is intentionally limited to List/Calendar; multi-view dropdown is out of scope.
- **Drag-to-reschedule** — CRUD-03 in Phase 4 handles edit-in-place via the form. Drag/resize in the calendar is explicitly deferred forever (would require touching schema validation, audit trail considerations, and the malpractice-class date-correctness invariants).
- **Hover preview** on date numbers — Could show "3 deadlines: 2 Filing, 1 Hearing" — not in requirements; skip.
- **Year view / mini-calendar nav** — Not in requirements; FullCalendar's built-in prev/next month nav is sufficient.
- **`+N more` deep-link** — Just the popover for Phase 2. Deep-linking from the calendar to a filtered list view is a Phase 3+ enhancement.
- **Wallpaper PNG generation, debounce, cron schedule, COM apply script** — All Phase 9 (WALL-01..07).
- **Email digest, NL quick-add, iCal feed, jump-to-date** — Phases 10, 11, 7 respectively.
- **Dark mode for `/wallpaper`** — Phase 9 can decide based on monitor environment if needed.

</deferred>
