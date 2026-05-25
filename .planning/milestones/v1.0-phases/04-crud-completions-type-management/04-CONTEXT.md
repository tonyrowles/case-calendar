# Phase 4: CRUD Completions & Type Management - Context

**Gathered:** 2026-05-23
**Status:** Ready for planning
**Mode:** Smart discuss (autonomous)

<domain>
## Phase Boundary

The lawyer can edit or delete any deadline, mark it complete (hiding from default view), reveal completed deadlines with a toggle, and manage the full list of deadline types (add, rename, recolor, delete) from a settings panel — with all colors driven from the database (machine-enforced).

This phase delivers:
- `PATCH /api/deadlines/:id` and `DELETE /api/deadlines/:id` (CRUD-03/04/05/07)
- `POST /api/deadline-types`, `PATCH /api/deadline-types/:id`, `DELETE /api/deadline-types/:id` (TYPE-01..04)
- Dual-mode `DeadlineForm` (create vs edit) reusing the existing component
- Per-row checkbox to mark/unmark complete + 50% opacity + strikethrough styling
- FilterBar "Show completed" switch persisted via `?completed=1` URL param
- Dedicated `/settings` route with inline type editor (add row, rename in place, click dot to recolor, hover Delete)
- Inline 2-step delete confirmation for deadlines (no modal)
- Machine-enforced TYPE-06 grep audit test that fails when source contains hardcoded type-color hex outside the allowed system constants
- Calendar + Wallpaper consume the new `?completed=1` filter; completed events render with the same opacity/strikethrough treatment

NOT in this phase:
- Three-pane ultrawide resizable layout → Phase 5 (VIEW-06/07)
- Keyboard shortcuts (n/e/Delete/t/j/k/Esc/?/Cmd+K) → Phase 5 (KBD-01..09)
- Cascading reassign on type delete (the locked behavior is "block with message; user manually reassigns") — NOT a UX flow we're building
- Bulk deadline operations
- Soft-delete / undo for deadlines (delete is permanent, matches CRUD-04 wording: "delete a deadline with one confirmation")
- Quick-duplicate (POLISH-04) → Phase 7
- iCal export (POLISH-01) → Phase 7

</domain>

<decisions>
## Implementation Decisions

### Edit & Delete UX (CRUD-03/04)

- **Edit mount** — Reuse `DeadlineForm` in dual mode. Component accepts optional `deadline?: Deadline` prop. When present: edit mode (heading "Edit Deadline" + small "(editing)" badge, button label "Save Changes"); when absent: create mode (heading "Add Deadline", button "Save Deadline").
- **Edit trigger** — Clicking anywhere on a `DeadlineRow` or calendar `EventPill` loads the deadline into the form (via App-level `selectedDeadlineId` state). The form scrolls into view + focuses the case-label input. Re-clicking the same row (or pressing Escape on form) clears the selection and returns to create mode. Cancel button labeled "Cancel" appears in edit mode beside Save.
- **Delete confirmation** — Inline 2-step pattern. The row's Delete button (visible only on hover) toggles: first click → label changes to "Are you sure?"; second click → label changes to "Confirm Delete" + executes the DELETE. Clicking outside the button or pressing Escape resets to "Delete". No modal dialog. (Keyboard `Delete` key is Phase 5.)
- **Update style** — Pessimistic across the board (matches Phase 1 CRUD-02 lock). UI doesn't show "saved" until server confirms; failed updates show the persistent ErrorBanner.

### Complete & Show-Completed (CRUD-05/06/07)

- **Mark complete UI** — Per-row checkbox at the left edge of `DeadlineRow`, before the date column. Calendar `EventPill` adds a small ✓ icon (12px) when the deadline is completed.
- **Completion action** — Clicking the checkbox calls `PATCH /api/deadlines/:id { completedAt: <ISO timestamp> }`. Clicking again on a completed row unmarks via `PATCH /api/deadlines/:id { completedAt: null }`. Pessimistic update.
- **Default visibility** — Completed deadlines are hidden from list AND calendar by default. The wallpaper's overdue column always excludes completed deadlines (an overdue+completed item is informationally not actionable).
- **Show-completed toggle** — Lives in `FilterBar` as a shadcn `Switch` labeled "Show completed", positioned to the right of the Date Range select. Off by default. Reflected in URL as `?completed=1` (absent = hidden; present = shown). Bookmarkable per FILT-04.
- **Completed styling when revealed** — `opacity: 0.5` on the entire row + `text-decoration: line-through` on the case label span. Applied via `data-completed="true"` attribute on `DeadlineRow` with a CSS rule. Calendar pills get the same treatment.
- **Phase 3 forward-compat fulfilled** — Phase 3 already filtered `completedAt !== null` out of buckets and the wallpaper overdue column. Phase 4 surfaces the toggle and the visual treatment without changing Phase 3's filter pipeline shape.

### Type Management Settings Panel (TYPE-01..06)

- **Location** — Dedicated `/settings` route, registered in `main.tsx` alongside `/` and `/wallpaper`. App.tsx top-right header gets a "Settings" link (text link, not button — matches the muted-link style from Phase 1).
- **Panel layout** — Single-column page titled "Settings". A "Deadline Types" section lists existing types one per row (color dot + name + Delete button + hover affordance). Below the list: an inline "Add type" row with `<Input placeholder="Type name…">` + a swatch trigger button (8 swatches across 4 rows visually styled as colored circles) + an `Add` button. Native `<input type="color">` is hidden behind a "Custom color…" link in the swatch palette popover for the edge case where the lawyer wants a non-palette color.
- **Add type** — Click `Add` → `POST /api/deadline-types {name, color}`. On 201, the inline row clears; the new type appears at the bottom of the list and is immediately available in the form Select.
- **Rename** — Click the name → it becomes an `<Input>` (controlled, autofocus); blur or Enter triggers `PATCH /api/deadline-types/:id {name}`. Escape cancels. Pessimistic.
- **Recolor** — Click the color dot → opens the swatch palette popover (same 8x4 grid as Add). Pick a color → `PATCH /api/deadline-types/:id {color}`. Pessimistic.
- **Delete UX** — Each row has a Delete button visible only on row hover. Click → `DELETE /api/deadline-types/:id`. On 409, an inline error banner appears adjacent to the row with the structured server error message; banner persists until the user dismisses or successfully reassigns deadlines elsewhere. On 204, the row disappears.
- **"Other" type protected** — Server returns 409 `{ code: 'type_protected', message: 'The "Other" type cannot be deleted.' }` when targeting the "Other" type. UI shows the message verbatim.
- **In-use blocked** — Server returns 409 `{ code: 'type_in_use', message: 'Cannot delete: N deadlines use this type. Reassign them first.' }`. N is the actual count from `SELECT COUNT(*) FROM deadlines WHERE typeId = ?`.

### Server Routes & Schemas

- **New endpoints (5):**
  - `PATCH /api/deadlines/:id` — accepts partial Zod schema (any of date/caseLabel/typeId/description/completedAt). Returns 200 + updated row.
  - `DELETE /api/deadlines/:id` — hard delete. Returns 204 no content.
  - `POST /api/deadline-types` — full create. Returns 201 + new type. Body: `{ name: string, color: string }` validated by `/^#[0-9A-Fa-f]{6}$/` on color and `min(1).max(64)` on name; unique-name constraint surfaced as 409 `{ code: 'type_name_taken' }`.
  - `PATCH /api/deadline-types/:id` — partial update (name and/or color). 200 + updated row. Name uniqueness check same as POST.
  - `DELETE /api/deadline-types/:id` — protected against "Other" (409 type_protected) and in-use (409 type_in_use). 204 on success.
- **Schemas** — New `src/shared/schemas/deadlineType.ts` with `deadlineTypeCreateSchema` and `deadlineTypeUpdateSchema` (partial). The existing `src/shared/schemas/deadline.ts` already supports the full deadline shape; add a `deadlineUpdateSchema = deadlineSchema.partial()` for the PATCH validator.
- **Error response shape** — Continues the Phase 1 convention `{ error: { code: string, message: string } }`. Codes used by Phase 4: `validation_failed`, `not_found`, `db_error`, `type_in_use`, `type_protected`, `type_name_taken`.
- **No SAFE invariant regressions** — All new endpoints continue to bind to `127.0.0.1:3747` (SAFE-07), use `req.user = 'local'` (SAFE-10), and write to data via Drizzle parameterized queries (no SQL injection).

### TYPE-06 Machine Enforcement

- **New test file** — `tests/type-color-source.test.ts`. Greps `src/client/**/*.{ts,tsx}` for the regex `/#[0-9A-Fa-f]{3,8}/` and asserts the only matches are:
  - `#374151` (gray fallback in `useTypeColors.ts`)
  - `#B91C1C` (overdue border in `EventPill.tsx`)
  - any hex inside a `*.css` file (CSS files are allowed — calendar.css has `#FEF3C7` for today amber tint)
- **Seed module excluded** — `src/server/seed.ts` is server code that seeds DB rows; TYPE-06's intent is "no hardcoded color in React render paths," not "no hex anywhere." The grep test scopes to `src/client/**` only.
- **Adding a hex** — If a future phase needs a new system color (e.g., a "warning" semantic), it must be added to the allowed list with a code-review comment explaining why. The test makes the rule visible.

### Completed Visibility in Calendar & Wallpaper

- **Calendar** — When `?completed=1` is in the URL, the filter pipeline (Phase 3's `applyFilters`) stops excluding completed deadlines. Completed events render with `opacity: 0.5` + strikethrough on the case label (applied via `eventClassNames` callback returning `'fc-completed'` when `event.extendedProps.completedAt !== null`; CSS rule in `calendar.css`).
- **WallpaperView** — Same rule: when `?completed=1` is present, completed deadlines appear in the day columns with the same opacity/strikethrough. The overdue column ALWAYS excludes completed deadlines regardless of the URL flag.
- **Phase 3's `useFilters`** — Extended to expose a new `showCompleted: boolean` field reading `?completed=1`. Setting it toggles the URL param via the same default-elision pattern (absence = false = the default; presence with `1` = true).

### Claude's Discretion

- Exact swatch palette colors for the type-creator (suggest a curated 8-color palette spanning the existing 9 seed colors + a few neutrals; recommend research nails this down)
- Whether the inline rename uses an explicit "Done" button or relies on blur — recommend blur-to-commit
- Whether the Add Type swatch popover is a shadcn `Popover` or a custom flyout — recommend Popover for consistency
- Exact route name: `/settings` vs `/settings/types` — recommend `/settings` (a single page for v1)
- ARIA labels for the inline rename input — recommend `aria-label={\`Rename type \${name}\`}`
- Test file organization (continue colocated)
- Whether the per-row checkbox uses the shadcn Checkbox or a plain styled `<input type="checkbox">` — recommend shadcn for consistency

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets

- `src/client/components/DeadlineForm.tsx` — Phase 1 form. Phase 4 extends it for edit mode via an optional `deadline?: Deadline` prop. The `selectedDate` prop wiring (Phase 2) generalizes naturally — the same form now accepts a full `deadline` object.
- `src/client/components/list/DeadlineRow.tsx` — Phase 3 row. Phase 4 adds: a click handler (whole-row), a hover-visible Delete button, and a per-row Checkbox. The existing color-shift rules survive unchanged.
- `src/client/components/calendar/EventPill.tsx` — gets a small ✓ icon (12px) when completed.
- `src/client/components/filters/FilterBar.tsx` — gets a Switch "Show completed" between DateRangeSelect and Clear.
- `src/client/hooks/useFilters.ts` — extended with `showCompleted: boolean` and `setShowCompleted(v)`.
- `src/client/hooks/useTypeColors.ts` — unchanged; new types automatically flow through since it wraps the same `['deadline-types']` query.
- `src/shared/lib/filters.ts` — `applyFilters` extended to respect `showCompleted`: when false, exclude `completedAt !== null`; when true, include them.
- `src/server/queries.ts` — gains `updateDeadline`, `deleteDeadline`, `createDeadlineType`, `updateDeadlineType`, `deleteDeadlineType` (with in-use guard via SELECT COUNT and "Other" protection by name match).
- `src/server/routes/deadlines.ts` — gains PATCH/DELETE handlers.
- `src/server/routes/deadline-types.ts` (NEW or extend if Phase 1 already created it) — gains POST/PATCH/DELETE handlers.

### Established Patterns

- `.js` ESM imports
- Pessimistic UX everywhere
- TanStack Query mutation pattern: `useMutation({ mutationFn, onSuccess: () => queryClient.invalidateQueries(...) })`
- Lexicographic ISO date string comparison; no `new Date(string)`
- Inline `style={{ backgroundColor: color }}` for DB-driven hex
- Drizzle parameterized queries (Phase 1 SAFE-08 confirmed)
- Hono router pattern: each resource gets its own router file; registered via `app.route('/api', router)` in `src/server/index.ts`
- Per-worker test DB (Phase 3 fix in `src/server/db.ts`) — new server tests will inherit this isolation

### Integration Points

NEW files:
- `src/client/routes/settings.tsx` (settings page shell)
- `src/client/components/settings/TypeListItem.tsx` (one type row — color dot + name + delete)
- `src/client/components/settings/AddTypeRow.tsx` (inline add row)
- `src/client/components/settings/ColorSwatchPicker.tsx` (popover with 8x4 swatch palette)
- `src/client/hooks/useDeadlineMutations.ts` (centralized mutations: update, delete, complete, uncomplete)
- `src/client/hooks/useDeadlineTypeMutations.ts` (centralized mutations: create, rename, recolor, delete)
- `src/shared/schemas/deadlineType.ts` (Zod create + update schemas)
- `tests/type-color-source.test.ts` (TYPE-06 enforcement grep)

MODIFIED files:
- `src/client/App.tsx` — adds top-right "Settings" link; passes selectedDeadlineId state to DeadlineForm
- `src/client/main.tsx` — adds `/settings` Route
- `src/client/components/DeadlineForm.tsx` — accepts `deadline?: Deadline`; renders dual-mode; calls PATCH on edit, POST on create
- `src/client/components/list/DeadlineRow.tsx` — adds Checkbox + click handler + hover Delete
- `src/client/components/list/ListView.tsx` — passes click handler through
- `src/client/components/calendar/CalendarView.tsx` — adds eventClassNames returning 'fc-completed' for completed events; clicking event still opens popover but adds an "Edit" affordance that lifts selectedDeadlineId
- `src/client/components/filters/FilterBar.tsx` — adds Show-completed Switch
- `src/client/hooks/useFilters.ts` — adds showCompleted + setShowCompleted
- `src/shared/lib/filters.ts` — applyFilters respects showCompleted
- `src/server/queries.ts` — 5 new query functions
- `src/server/routes/deadlines.ts` — PATCH + DELETE handlers
- `src/server/routes/deadline-types.ts` — POST + PATCH + DELETE handlers (may need creation if Phase 1 had only GET)
- `src/shared/schemas/deadline.ts` — adds deadlineUpdateSchema (partial)
- `src/client/components/calendar/calendar.css` — adds `.fc-completed { opacity: 0.5; }` + strikethrough on `.fc-event-title`

</code_context>

<specifics>
## Specific Ideas

- Suggested swatch palette (8 colors): the 9 seed colors minus duplicates of the type names already in use, narrowed to 8 distinct values that cover the visible spectrum. Recommend research nails down the exact list.
- DeadlineRow Delete button: small `<button>` with X icon at row's right edge; visible only when row is hovered (`group-hover:opacity-100 opacity-0 transition-opacity`). The 2-step confirm UX is implemented as local state in the row component.
- The PATCH endpoint accepts a partial body and applies via Drizzle's `.set({ ...partial })`. Validation: empty body → 400 with `{ code: 'no_fields_to_update' }`.
- Test for the 2-step delete: vitest with `@testing-library/user-event` — click Delete → assert button text becomes "Are you sure?"; click again → assert DELETE call fires.
- The settings link in App.tsx top-right uses `<Link to="/settings" className="text-sm text-muted-foreground hover:text-foreground underline-offset-4 hover:underline">Settings</Link>`. Phase 5's three-pane layout will reposition this; for Phase 4 it sits in the page header.
- The `/settings` route does NOT show the FilterBar or view toggle — it's a separate page. Back to main: same "Case Calendar" h1 (linked back to `/`) at the top of /settings.
- TYPE-06 enforcement test grep regex: include hex literals inside backticks, double quotes, and single quotes. Exclude lines containing `// allow-hex:` (escape hatch with mandatory comment justifying the exception).
- A completed deadline that's also overdue (date < today AND completedAt !== null) should NOT appear in the wallpaper overdue column even when `?completed=1` is on. Test this case.

</specifics>

<deferred>
## Deferred Ideas

- **Bulk operations** (mark multiple complete, delete multiple) — Not in requirements; v2 if asked.
- **Cascading reassign on type delete** — Locked behavior is "block; user reassigns manually." A cascading reassign UX is out of scope.
- **Undo for deletes** — Delete is permanent. Backup files (SAFE-05) are the safety net.
- **Soft-delete with a hidden flag** — Hard delete only.
- **Audit history for edits** — Not in v1 (PROJECT.md Out of Scope).
- **Type reordering / drag-to-sort in settings** — Not in requirements.
- **Bulk import of types from JSON/CSV** — Not in requirements.
- **Per-type icon or emoji** — Not in requirements.
- **Keyboard shortcuts** (n/e/Delete/?) — Phase 5.
- **Three-pane settings layout** — Phase 5 reshapes `/settings` if needed.

</deferred>
