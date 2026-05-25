# Phase 7: Polish & Quick Wins - Context

**Gathered:** 2026-05-23
**Status:** Ready for planning
**Mode:** Smart discuss (autonomous)

<domain>
## Phase Boundary

Four daily-conveniences ship together: iCal subscription feed (Outlook/Apple Calendar), `g` keyboard shortcut for jump-to-date, density badge for packed calendar cells, and quick-duplicate action on existing deadlines.

Delivers:
- `GET /api/deadlines.ics` — RFC 5545 VCALENDAR with all active (or filtered) deadlines as all-day VEVENTs; query params `?case=` and `?type=` mirror main filters; `?showCompleted=1` opt-in
- `webcal://localhost:3747/api/deadlines.ics` subscription link, surfaced in the UI (settings or footer corner)
- `g` keyboard shortcut → shadcn Dialog with shadcn Calendar (react-day-picker); on date select → navigate FullCalendar to that month + brief day-cell flash
- FullCalendar `dayMaxEvents: true` + custom `moreLinkContent` → muted gray `+N` density badge in cell corner; default popover lists hidden events using existing EventPill
- Duplicate button in `EventPopover` and a row action in `DeadlinesTable`; on click → `DeadlineForm` opens prefilled with ALL source fields (date included); focus caseLabel input
- New `prefillValues?: Partial<DeadlineCreate>` prop on `DeadlineForm`

NOT in this phase:
- Tailscale remote access → Phase 8
- Wallpaper image generation → Phase 9
- Email digest → Phase 10
- Natural-language Cmd+K parser → Phase 11
- Free-text date parsing in jump-to-date (intentionally deferred to Phase 11 NL work)
- Wallpaper-route changes (read-only consumer; not affected by Phase 7)

</domain>

<decisions>
## Implementation Decisions

### iCal Feed (POLISH-01)

- **Library** — `ics` npm package. Sync API (matches Hono handler style), small (~10KB), RFC 5545 compliant, actively maintained. Add to `dependencies` (production code).
- **Route** — `GET /api/deadlines.ics` mounted on the existing `deadlinesRouter`. Returns `Content-Type: text/calendar; charset=utf-8` with `Content-Disposition: inline; filename="case-calendar.ics"`.
- **Query param filters** — `?case=<exact label>` and `?type=<csv of typeIds>`. Both optional; AND semantics when both present. No date-range filter (calendar apps own the date window of subscription rendering).
- **Completed deadlines** — Excluded by default to match the app's default view. Opt-in via `?showCompleted=1` (when set, included with `STATUS:CONFIRMED`; do NOT use `STATUS:CANCELLED` — many calendar clients hide cancelled events entirely, defeating the toggle).
- **VEVENT shape** — All-day VEVENT per RFC 5545: `DTSTART;VALUE=DATE:YYYYMMDD`, `DTEND;VALUE=DATE:YYYYMMDD` (next day per iCal half-open interval convention). `SUMMARY:{caseLabel} — {typeName}`. `DESCRIPTION:{description}` (only if non-empty). No `LOCATION`.
- **UID** — `{deadlineId}@case-calendar.local` — stable across edits so calendar clients update rather than duplicate events.
- **Timestamps** — `DTSTAMP` = now (UTC); `LAST-MODIFIED` = deadline.updatedAt converted to UTC; `CREATED` = deadline.createdAt converted to UTC.
- **Caching** — Compute SHA1 hash of the response body, expose as `ETag` header. Honor `If-None-Match` and return 304 when matched. Calendar clients re-poll every 15min–24h depending on platform; this keeps re-fetches cheap.
- **Subscription URL surfacing** — Add a small "Subscribe (iCal)" item in the existing settings panel that copies the `webcal://localhost:3747/api/deadlines.ics` link to clipboard with a one-shot inline confirmation. No new modal needed.

### Jump-to-Date Shortcut (POLISH-02)

- **Trigger** — Add `g` to `useKeyboardShortcuts` as new `onJumpToDate` handler (alongside existing `t`, `n`, etc.). Standard KBD-08 typing guard already applies.
- **Picker UI** — New `JumpToDateDialog` component using shadcn `Dialog` wrapping shadcn `Calendar` (react-day-picker). Matches the visual language of `DeadlineForm`'s date picker, but in a centered modal rather than an anchored popover.
- **Open state** — Owned in `App.tsx` as `[jumpDialogOpen, setJumpDialogOpen]` (parallel to existing `selectedDeadlineId` pattern). `useKeyboardShortcuts` handler flips the state.
- **On date select** — Close the dialog, call `calendarRef.current?.jumpToDate(isoDateStr)` via a new method on the `CalendarViewHandle` imperative interface. Inside CalendarView, `getApi().gotoDate(isoDateStr)` performs the navigation.
- **Flash effect** — After navigation, add a CSS class `fc-date-flash` to the matching `[data-date]` cell for ~1.5s (use `setTimeout` + classList toggle). Outline color uses an accessible amber tone matching the existing today-highlight.
- **No free-text** — Picker only. Typing dates is deferred to Phase 11's NL parser.

### Density Badge (POLISH-03)

- **FullCalendar configuration** — Set `dayMaxEvents: true` (string `true`, NOT a number) on the FC instance so FC measures available cell height dynamically and overflows the rest into "more".
- **moreLinkContent** — Provide a custom render prop returning a `<span class="density-badge">+{N}</span>` element. Tailwind classes: `bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-xs font-medium`.
- **moreLinkClick** — Leave at FC default (`'popover'`) so clicking the badge opens FC's built-in popover. The popover items will use `eventContent` so they render with the existing `EventPill` component — consistent with non-overflowed events.
- **CSS** — Extend `calendar.css` with a `.fc-more-link { ... }` rule that strips FC default styling and lets the badge component own its appearance. Add a small hover state.
- **Accessibility** — `aria-label="{N} more deadlines on {date}"` on the badge for screen readers.

### Quick-Duplicate (POLISH-04)

- **UI placement** —
  - `EventPopover` (calendar view): add a "Duplicate" button next to existing Edit/Delete.
  - `DeadlinesTable` (list view): add a row-level action (icon button or kebab menu item; match the existing edit/delete row affordances).
- **Behavior** — On duplicate click: lift a `duplicateSource: Deadline | null` state to `App.tsx`, set it, and pass `prefillValues={duplicateSource && { date, caseLabel, typeId, description: duplicateSource.description }}` to `DeadlineForm`. Clear after submit/cancel.
- **Form prop** — Add new `prefillValues?: Partial<DeadlineCreate>` to `DeadlineForm`. Effect logic mirrors the existing `deadline` (edit-mode) effect: on prefillValues change → setValue each field + scroll form into view + focus `caseLabel`. Does NOT enter edit mode — this is a CREATE with prefilled fields (no `id`, so `createMutation` fires).
- **Conflict handling** — If `prefillValues` and `deadline` are both passed, `deadline` wins (edit mode is more specific). Document in the prop JSDoc.
- **Tests** — Vitest cases for: duplicate from popover prefills all four fields verbatim; date is included; submitting creates a new row with a new id (mutation hits POST not PATCH); cancel clears prefillValues; conflict resolution (deadline wins).

### Claude's Discretion

- Exact NSSM/Hono content-encoding for the ICS body (recommend uncompressed; size is small).
- Whether to commit `case-calendar.ics` test fixtures in `tests/fixtures/` — recommend yes for snapshot stability.
- Whether the duplicate icon is a Lucide `Copy` glyph or text label — recommend `Copy` glyph + aria-label.
- Whether `fc-date-flash` is implemented via CSS animation or sequential class add/remove — recommend CSS keyframes (declarative, JSDOM-friendly for tests).
- Whether to add a tiny "Subscribe" affordance in the wallpaper-route too — recommend NOT (keeps wallpaper read-only and uncluttered).

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/server/routes/deadlines.ts` — Hono router with existing GET/POST/PATCH/DELETE on `/deadlines`. Add `GET /deadlines.ics` here.
- `src/server/queries.ts` — `getAllDeadlines()` plus deadline-types getter; the iCal handler joins by typeId to get type names for the SUMMARY field.
- `src/server/middleware/user-context.ts` — `AppVariables`; pattern already established for all routes.
- `src/server/logger.ts` — pino logger; iCal handler uses it for error paths.
- `src/client/hooks/useKeyboardShortcuts.ts` — extend `ShortcutHandlers` with `onJumpToDate`; add `case 'g':` to the keydown switch.
- `src/client/components/calendar/CalendarView.tsx` — `CalendarViewHandle` already exposes `jumpToToday()`; add `jumpToDate(iso: string)`. The FC `gotoDate` API call goes inside.
- `src/client/components/calendar/EventPopover.tsx` — add Duplicate button here.
- `src/client/components/DeadlinesTable.tsx` — add row Duplicate action here.
- `src/client/components/DeadlineForm.tsx` — add `prefillValues` prop + effect.
- `src/client/components/ui/dialog.tsx`, `calendar.tsx` — shadcn primitives already installed, used by the JumpToDateDialog.
- `src/shared/schemas/deadline.ts` — `Deadline`, `DeadlineCreate` types; reuse for prefillValues typing.
- `src/shared/lib/date.ts` — `parseLocalDate`, `toISODateString`; used for date conversions and the YYYY-MM-DD → YYYYMMDD ICS format mapping (strip dashes).
- `src/client/lib/api.ts` — add no-op import path stability; the iCal feed isn't consumed via TanStack Query (calendar apps consume directly), so no client API method needed.
- `src/client/components/settings/` — existing settings panel; add Subscribe-iCal item here.
- `src/client/components/ui/popover.tsx` — already used in EventPopover.

### Established Patterns
- Hono handlers return JSON or use `c.text()` for non-JSON; for iCal, use `c.body(ics, 200, { 'Content-Type': 'text/calendar; charset=utf-8' })`.
- TanStack Query for client data fetching; not needed for iCal (server-direct).
- Pessimistic save pattern (form does not reset on success until server confirms) — applies equally to duplicates.
- Tests live alongside source: `src/server/routes/deadlines.ics.test.ts`, `src/client/components/calendar/CalendarView.density.test.tsx`, etc.
- Tailwind v4 + shadcn for all visual components; do NOT introduce a non-shadcn dialog/calendar.
- Date handling: NEVER `new Date(isoDateString)` — always `parseLocalDate(...)` (SAFE-01/02/03 invariant).

### Integration Points

NEW files:
- `src/server/routes/deadlines.ics.ts` — small module containing the ICS handler (keeps `deadlines.ts` focused on JSON CRUD); mount on `deadlinesRouter` in `deadlines.ts` or directly in `index.ts`.
- `src/server/routes/deadlines.ics.test.ts` — vitest, mocks queries, asserts headers, body shape, filter semantics, ETag behavior, completed-deadline opt-in.
- `src/client/components/JumpToDateDialog.tsx` + `.test.tsx`.
- `src/client/components/calendar/DensityBadge.tsx` (or inline in CalendarView if trivial) + tests via CalendarView.
- `src/client/components/SubscribeIcalItem.tsx` (within settings panel) + test.
- `tests/fixtures/sample-calendar.ics` — snapshot fixture.

MODIFIED files:
- `src/server/routes/deadlines.ts` — mount the new ICS handler.
- `src/client/components/calendar/CalendarView.tsx` — `dayMaxEvents: true`, `moreLinkContent` render prop, expose `jumpToDate(iso)` on the handle, add `fc-date-flash` class hook.
- `src/client/components/calendar/calendar.css` — `.fc-more-link` reset, `.density-badge` styling, `@keyframes fc-date-flash`.
- `src/client/components/calendar/EventPopover.tsx` — Duplicate button + `onDuplicate` callback prop.
- `src/client/components/DeadlinesTable.tsx` — Duplicate row action + `onDuplicate` callback prop.
- `src/client/components/DeadlineForm.tsx` — `prefillValues` prop + effect that calls setValue for each provided field + scrolls into view + focuses caseLabel.
- `src/client/hooks/useKeyboardShortcuts.ts` — extend `ShortcutHandlers` with `onJumpToDate`, add `case 'g'` to keydown switch.
- `src/client/App.tsx` — `jumpDialogOpen`/`duplicateSource` state, wire `onJumpToDate` and `onDuplicate` handlers, pass `prefillValues` to DeadlineForm, pass `onDuplicate` to EventPopover + DeadlinesTable.
- `src/client/components/help/HelpDialog.tsx` (or wherever the `?` overlay lives) — add `g` row to shortcut list.
- `src/client/components/settings/` index — include SubscribeIcalItem.
- `package.json` — add `ics` to dependencies; add `@types/ics` to devDependencies if not bundled.
- `README.md` — short "Subscribe to deadlines (iCal)" subsection.

</code_context>

<specifics>
## Specific Ideas

- The webcal URL must use port 3747 (locked SAFE-07). Document the exact subscription URL in README so the user can paste into Outlook/Apple Calendar without guessing.
- For Apple Calendar / Outlook subscription, the response must include `BEGIN:VCALENDAR` / `END:VCALENDAR` wrapping and `VERSION:2.0` / `PRODID:-//Case Calendar//Deadlines//EN`. The `ics` package handles this when given an array of events plus calendar metadata.
- Line folding (RFC 5545 §3.1) for long descriptions: `ics` package handles 75-octet folding automatically. Verify with a fixture test that long descriptions don't cause clients to break.
- The density badge's `+N` count must match the FullCalendar default popover count (FC computes both from the same overflow set).
- The duplicate button should NOT show "(copy)" or any annotation in the prefilled caseLabel — duplicate means "same as source until I edit it". The user is the editor.
- ETag must hash the canonical body (post-folding, post-formatting) so identical filter+state produces identical ETags across requests.
- Jump-to-date dialog should NOT change the selected deadline or filter state — purely a navigation aid.

</specifics>

<deferred>
## Deferred Ideas

- **Free-text date parsing in jump-to-date** — Reserved for Phase 11 NL parser to avoid duplicating LLM-or-regex logic across two features.
- **VTODO export** for completed deadlines as tasks — RFC 5545 supports it but no current need; the app's `completedAt` already hides done items.
- **Per-case .ics feeds** (e.g., `/api/deadlines.ics?case=Smith` linked from a per-case page) — query param already supports this; no separate route needed yet, and there's no per-case page in v1.
- **Drag-to-duplicate** on calendar pills — would conflict with FC's drag-to-move; defer until drag UX is reconsidered post-MVP.
- **Bulk duplicate** (select N, duplicate all) — list view doesn't have multi-select yet; out of v1 scope.
- **Custom moreLink click handler** to open a filtered list view of that date — interesting but adds a second navigation pattern; default FC popover is sufficient.

</deferred>
