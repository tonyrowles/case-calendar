# Phase 3: List View & Filters - Context

**Gathered:** 2026-05-23
**Status:** Ready for planning
**Mode:** Smart discuss (autonomous)

<domain>
## Phase Boundary

The lawyer can switch to a date-grouped list that organizes deadlines into Overdue / Today / This Week / Next Week / Later buckets, apply case/type/date filters, bookmark a filtered view, and see the deadline count in the browser tab at a glance.

This phase delivers:
- A bucketed `ListView` (VIEW-03 Overdue/Today/ThisWeek/NextWeek/Later), with row-level color shift for Overdue (red) and Today (amber) — color shift, not only a badge (VIEW-04)
- A filter bar (case combobox, type multi-select, date-range preset, Clear) — FILT-01..05
- Single source of truth: filter state lives in URL via `useSearchParams`; BOTH calendar and list render the same filtered dataset (VIEW-05)
- Dynamic browser tab title `Case Calendar (N due today)` (VIEW-08)
- A new `classifyDeadline` + `groupByBucket` pure util in `src/shared/lib/buckets.ts` consumed by ListView, CalendarView overdue logic, WallpaperView overdue column

NOT in this phase:
- Edit/delete/complete deadlines → Phase 4 (CRUD-03..07)
- Type management UI → Phase 4 (TYPE-01..06)
- Three-pane ultrawide resizable layout + keyboard shortcuts → Phase 5
- iCal feed (POLISH-01) / quick-duplicate (POLISH-04) / density indicators → Phase 7
- Server-side filtering — client-side only in v1 (under 200 deadlines)
- Mobile-first editing — out of v1 scope

</domain>

<decisions>
## Implementation Decisions

### List Layout & Buckets

- **Bucket sections** — One `<section>` per non-empty bucket, ordered `Overdue → Today → This Week → Next Week → Later`. Header is `<button>` (toggles open/closed) showing the bucket name + count (`Overdue (3)`).
- **Empty buckets** — Hidden entirely. If today is Tuesday and "Today" has zero deadlines, no `Today` header renders. Reduces visual noise on the daily glance.
- **Collapse persistence** — Bucket open/closed state is component-local React state; NOT persisted to localStorage. Default = all open. Phase 5 may revisit if the ultrawide layout demands it.
- **Sticky filter bar** — Filter bar lives at the top of the list-view section with `position: sticky; top: 0` and a small Tailwind backdrop blur. Buckets scroll under it.
- **Week boundaries** — "This Week" = Sunday-of-this-week through Saturday-of-this-week (matches VIEW-02 Sunday week start). "Next Week" = following Sun–Sat. "Later" = everything after that Saturday. "Today" is its own bucket so it never duplicates inside This Week.
- **Sort within bucket** — Chronological ascending by `date` then `createdAt` (deterministic tie-break). No user-controlled sort in Phase 3.

### Filter Bar Design

- **Case filter** — shadcn `Command` (cmdk) inside `Popover` as a combobox autocomplete. Source: `useQuery(['case-labels'])` against a new `GET /api/case-labels` endpoint (Phase 1 has nothing equivalent; the endpoint returns `SELECT DISTINCT case_label FROM deadlines ORDER BY case_label`). Empty input shows all labels; typing filters cmdk's match list. A single value at a time (per FILT-01 — multi-case is not in requirements).
- **Type filter** — `Popover` with a checkbox list, one row per type from `useTypeColors().types`. Each row: color dot + type name + checkbox. Multi-select. Trigger button label: `Types` when empty, `Types (N)` when N selected. Apply on close (no Apply button — closing the popover commits the selection back to URL).
- **Date range preset** — shadcn `Select` with 5 fixed options: `Overdue`, `Today`, `This Week`, `This Month`, `All`. Single value. (FILT-03 lists exactly these five.)
- **Clear filters** — A `Clear` button appears in the filter bar ONLY when at least one filter is non-default. Clicking restores the default view: `range=this-week`, no case, no types. Default state means a bare URL (no query params).

### URL State & Cross-View Sync

- **Mechanism** — `useSearchParams()` from react-router-dom (already installed in Phase 2). URL is the single source of truth.
  - `?case=Smith%20v.%20Jones` — exact case label (URL-encoded)
  - `?type=1,3,7` — comma-separated type IDs
  - `?range=overdue|today|this-week|this-month|all`
- **Default state** — When at defaults (range=this-week, no case, no types), the URL is bare (`/`). Sharing `/` means sharing the default view. The Clear-filters button removes all params from the URL.
- **State location** — A small `useFilters()` hook in `src/client/hooks/useFilters.ts` reads URL params and returns a typed `Filters` object plus setters. Both `CalendarView` and `ListView` call this hook; they pass the SAME filtered dataset to their renderers.
- **Filter pipeline** — Pure function `applyFilters(deadlines, filters, todayStr): Deadline[]` in `src/shared/lib/filters.ts`. Unit-tested. Calendar consumes its output for `mapDeadlinesToEvents`; ListView consumes its output for `groupByBucket`.
- **Filtering location** — Client-side, against the existing `useQuery(['deadlines'])` cache. No new API filter params on `GET /api/deadlines`. (Server-side filtering deferred indefinitely; v1 has <200 deadlines and SQLite over loopback is sub-millisecond.)
- **Filter ↔ filter interactions** — All filters intersect (AND). Empty case = no case constraint. Empty type = no type constraint. Range applies a date window.

### Bucket Color Shift (VIEW-04)

- **Overdue rows** — `bg-red-50` background + `border-l-4 border-red-700` left edge. Sufficient color shift that an overdue row is visually distinct from a default row even without reading the badge.
- **Today rows** — `bg-amber-50` background + `border-l-4 border-amber-500` left edge. Same color-shift rule.
- **Other rows** — Default `bg-card` from Phase 1 design tokens; no left border.

### Browser Tab Title (VIEW-08)

- **Format** — `Case Calendar (N due today)` where N = count of deadlines where `date === todayStr && completedAt === null`. Note: this count is NOT filter-aware — it always reflects all deadlines due today (the lawyer wants the tab-glance number regardless of which case/type they're currently filtering on).
- **N = 0** — Tab reads `Case Calendar` (no parens, no "(0 due today)"). Cleaner glance signal.
- **Implementation** — `useEffect` in App.tsx that writes `document.title` whenever the deadlines cache changes. Tests via vitest assertion on `document.title` after mounting App with seeded data.

### View Toggle Integration & Util Reuse

- **Filter bar location** — Lives in App.tsx ABOVE both views. Toggling List ↔ Calendar preserves filter state because they share the same `useFilters()` hook reading URL. Phase 5 will keep the filter bar in the page chrome above the three-pane layout.
- **Bucket util** — `src/shared/lib/buckets.ts` exports:
  - `classifyDeadline(d: Deadline, todayStr: string): Bucket` returning `'overdue'|'today'|'thisWeek'|'nextWeek'|'later'`
  - `groupByBucket(deadlines: Deadline[], todayStr: string): Record<Bucket, Deadline[]>`
  - `weekBoundaries(todayStr: string): { thisWeekStart, thisWeekEnd, nextWeekStart, nextWeekEnd }` — pure date-string math, no `Date` objects
- **SAFE invariants preserved** — All bucket/filter math uses lexicographic string comparison on ISO date strings. No `new Date(string)` introduced. The Phase 2 SAFE-03 grep guard continues to pass.
- **Overdue logic dedup** — Both CalendarView (overdue pill border) and WallpaperView (overdue column) currently inline `date < todayStr && completedAt === null`. Refactor them to call `classifyDeadline(d, todayStr) === 'overdue'` for a single source of truth.

### Claude's Discretion

- Exact filter-bar Tailwind utility patterns within the locked UI-SPEC tokens
- Whether the case combobox uses `Command` directly or wraps it in a `Combobox` primitive — both work
- Test file organization (continue colocated pattern from Phase 1/2)
- Whether `GET /api/case-labels` returns `string[]` or `{ label: string }[]` — recommend `string[]` for simplicity
- Naming: `ListView` vs `BucketedList` vs `GroupedListView`; recommend `ListView`
- Filter persistence-while-editing — when an open popover is interrupted by an external state change (e.g. cache refresh), the popover should not close itself; close on Escape or outside-click only

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets

- `src/client/components/DeadlinesTable.tsx` — Phase 1 flat table. ListView reuses the per-row layout (date / case / type-dot+name / description) and overrides the container to be bucket-grouped instead of flat. Heavily inspirable.
- `src/client/components/calendar/CalendarView.tsx` — already inlines lexicographic overdue check; refactor to consume `classifyDeadline` (Phase 3 deliverable).
- `src/client/routes/wallpaper.tsx` — same overdue logic; same refactor.
- `src/client/hooks/useTypeColors.ts` — already exports `types`, `typesById`, `colors`, `getColor` (extended in Phase 2 code-review fixes). Filter bar's type list consumes `types`.
- `src/client/components/ui/popover.tsx` — shadcn primitive used by EventPopover. Phase 3 type-filter popover and case combobox reuse it.
- `src/shared/lib/date.ts` — `parseLocalDate`, `toISODateString`. Bucket math uses string-only comparisons so this is mostly for display formatting.
- TanStack Query is wired and the `['deadlines']` cache key is canonical.
- react-router-dom v7 is installed and BrowserRouter mounted in main.tsx.

### Established Patterns

- `.js` ESM imports throughout
- Inline `style={{ backgroundColor: color }}` for DB-driven hex (TYPE-06 — no hardcoded type-color hex in source); shadcn CSS variables for everything else
- Colocated tests (`Foo.test.tsx` beside `Foo.tsx`)
- Pessimistic data shape — what you see on screen is what came from the server
- `cross-env TZ=America/Los_Angeles npm test` is the canonical full-suite command
- Lexicographic ISO-string date comparison instead of Date arithmetic (SAFE-01/02/03 invariant)

### Integration Points

- `src/client/App.tsx` — adds the filter bar component above the view-toggle area. Toggling views does not affect filter bar.
- `src/client/components/list/ListView.tsx` (NEW) — bucketed deadline list.
- `src/client/components/list/BucketSection.tsx` (NEW) — one bucket header + collapsible body.
- `src/client/components/list/DeadlineRow.tsx` (NEW) — single row (date / case / type / description); the visual unit consumed by BucketSection. Replaces the Phase 1 inline `<tr>` markup.
- `src/client/components/filters/FilterBar.tsx` (NEW) — case combobox + type multi-select + date-range preset + Clear button.
- `src/client/components/filters/CaseCombobox.tsx` (NEW).
- `src/client/components/filters/TypeFilter.tsx` (NEW).
- `src/client/components/filters/DateRangeSelect.tsx` (NEW).
- `src/client/hooks/useFilters.ts` (NEW) — URL ↔ Filters state hook.
- `src/client/hooks/useDocumentTitle.ts` (NEW) — sets `Case Calendar (N due today)`.
- `src/shared/lib/buckets.ts` (NEW) — `classifyDeadline`, `groupByBucket`, `weekBoundaries`.
- `src/shared/lib/filters.ts` (NEW) — `applyFilters` pure pipeline.
- `src/server/routes/case-labels.ts` (NEW) — `GET /api/case-labels` → distinct case labels from deadlines table.
- `src/server/queries.ts` (MODIFIED) — add `listDistinctCaseLabels()` query.
- `src/client/components/calendar/CalendarView.tsx` (MODIFIED) — consume `classifyDeadline` and applied-filter dataset.
- `src/client/routes/wallpaper.tsx` (MODIFIED) — consume `classifyDeadline` for the overdue column.
- Vitest test files for each new module.

</code_context>

<specifics>
## Specific Ideas

- Filter bar height target: 56px (`h-14`) on laptop widths; can grow vertical at < 480px (responsive). Sticky with `bg-card/80 backdrop-blur supports-backdrop-filter:bg-card/60`.
- Bucket header height: 40px (`h-10`); name in `text-lg font-semibold` (matches existing 20px scale); count in `text-sm text-muted-foreground` next to the name.
- Empty-state when ALL buckets are empty after filtering: `<p>No deadlines match your filters.</p>` (`text-muted-foreground text-sm py-12 text-center`) with a `<button>Clear filters</button>` (only when filters are active).
- Document title test: `it('writes "Case Calendar (3 due today)" to document.title when 3 deadlines are due today')` — mount App with 3 deadlines dated today + 5 dated future + 2 dated past, assert `document.title` equals expected after the effect runs.
- `GET /api/case-labels` should respect TYPE-06's principle: NOT cache colors with the labels (that's `useTypeColors()`'s job). Pure string list.
- For SAFE-09 (no external network), confirm cmdk does NOT fetch fonts/icons over the network. Already verified in Phase 1's shadcn audit — cmdk uses lucide-react bundled icons.
- The bucket classifier's `weekBoundaries` should be implementable purely as string math: derive the Sunday using a small modulo-on-weekday function applied to `parseLocalDate(todayStr)` at local noon (matches `toISODateString` round-trip semantics).

</specifics>

<deferred>
## Deferred Ideas

- **Server-side filtering & pagination** — Not needed for v1. If we ever exceed ~5,000 deadlines we'd revisit.
- **Saved/named filters** — "My weekly Smith review filter" — not in requirements.
- **Custom date range picker** — Only the 5 presets (FILT-03). A full date-range picker would land as POLISH-XX in Phase 7+ if requested.
- **Multi-case filter** — REQUIREMENTS only requires single-case (FILT-01). Multi-case is a possible v2 enhancement.
- **Sort options inside buckets** — Chronological-only in v1; user-controlled sort is deferred.
- **List virtualization** — Not needed under 200 rows.
- **Filter persistence across browser sessions when no URL state** — URL IS the persistence layer (FILT-04). No localStorage involvement.
- **Drag-reorder for buckets** — Not in scope.

</deferred>
