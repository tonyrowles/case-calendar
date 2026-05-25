---
phase: 04-crud-completions-type-management
verified: 2026-05-23T12:15:00Z
status: human_needed
score: 5/5 must-haves verified
overrides_applied: 0
human_verification:
  - test: "Open app, click a deadline row in List view, edit the date/case/type/description, click Save Changes, then switch to Calendar view and confirm both views reflect the updated values."
    expected: "Form enters edit mode showing '(editing)' badge; all fields prefilled; Save calls PATCH; both List and Calendar immediately show updated values."
    why_human: "Data-flow from PATCH response → TanStack Query invalidation → re-render in both views requires browser + live server; jsdom tests mock the API layer and only assert the PATCH is called."
  - test: "Check the completed event visual in both views: mark a deadline complete, verify it disappears from the default list and calendar; toggle 'Show completed' in FilterBar, verify the deadline reappears in both views with opacity-50 and line-through on the case label."
    expected: "Default view: deadline hidden. With ?completed=1: deadline shows greyed (opacity-50) in list, opacity-50 + ✓ icon + line-through in calendar pill."
    why_human: "opacity-50 / line-through / calendar.css .fc-completed require visual inspection; the automated tests verify the data-completed attribute and Switch state but not the rendered pixel appearance."
  - test: "Navigate to /settings, add a new type 'Test Statute' with a custom color, then create a deadline using that type and confirm it appears in the selected color on both the Calendar and List views."
    expected: "New type is saved, appears in the type dropdown for deadline creation, and deadlines of that type render with the user-chosen color in both views."
    why_human: "Color rendering in FullCalendar EventPill (borderLeft style) and DeadlineRow dot (backgroundColor style) requires a live browser to confirm the DB color flows through useTypeColors into the rendered style attribute."
  - test: "In /settings, attempt to delete a type that has existing deadlines. Confirm the inline error shows the count message. Then try to delete the 'Other' type and confirm it cannot be deleted."
    expected: "Type-in-use shows: 'Cannot delete: N deadlines use this type. Reassign them first.' Other type shows: 'The \"Other\" type cannot be deleted.' Neither type is removed from the list."
    why_human: "The 409 error message display in TypeListItem's inline role=alert banner requires browser interaction to confirm the exact rendered text and that the type row is still present after dismissal."
---

# Phase 4: CRUD Completions & Type Management Verification Report

**Phase Goal:** The lawyer can edit or delete any deadline, mark it complete to hide it from the default view, reveal completed deadlines with a toggle, and manage the full list of deadline types (add, rename, recolor, delete) from a settings panel — with all colors driven from the database.
**Verified:** 2026-05-23T12:15:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | The lawyer can click any deadline, edit any field, save, and see the change reflected in both the calendar and list. | VERIFIED | `DeadlineRow` `onRowClick` calls `setSelectedDeadlineId`; `App.tsx` passes `selectedDeadline` to `DeadlineForm` as `deadline` prop; `DeadlineForm` enters edit mode (`isEdit = deadline != null`), shows "Edit Deadline" heading + "(editing)" badge, prefills all fields, routes submit to `mutations.update.mutateAsync(PATCH)`; on success invalidates `['deadlines']` so both `ListView` and `CalendarView` (via `filteredDeadlines` prop) re-render. `App.crud.test.tsx` test "saving an edit patches the deadline and the update is reflected in both list and calendar" PASSES. |
| 2 | The lawyer can mark a deadline complete; it disappears from the default view; "Show completed" reveals it greyed/struck-through in both views. | VERIFIED | `onComplete` in `App.tsx` calls `mutations.update.mutate({ id, patch: { completedAt: ISO_timestamp } })`; `applyFilters` excludes `completedAt !== null` when `filters.showCompleted === false`; `FilterBar` has `Switch id="show-completed"`; `useFilters` reads `?completed=1`; `DeadlineRow` applies `opacity-50` + `line-through` when `isCompleted`; `EventPill` applies `line-through` + `✓` icon + `fc-completed` class → `calendar.css` `.fc-completed .fc-event-main { opacity: 0.5 }`. Tests: `App.crud.test.tsx` SC2 cases PASS; `filters.showCompleted.test.ts` 6 passing; `FilterBar.showCompleted.test.tsx` 7 passing. CRUD-07 (unmark): `patch: { completedAt: null }` when `completed=false` confirmed in `App.tsx:124`. |
| 3 | In settings panel, lawyer can add a new type (name + color); new deadlines can use it; it appears in that color. | VERIFIED | `/settings` route exists in `main.tsx`; `SettingsPage` fetches `['deadline-types']`; `AddTypeRow` calls `useDeadlineTypeMutations().create.mutate({ name, color })`; `POST /api/deadline-types` creates via `createDeadlineType()`; `onSuccess` invalidates `['deadline-types']`; `DeadlineForm` type dropdown fetches `['deadline-types']` so new type appears immediately; `useTypeColors` provides `getColor(typeId)` reading from DB; both `EventPill` (`borderLeft: borderColor`) and `DeadlineRow` dot (`backgroundColor: getColor(...)`) use `getColor`. Tests: `AddTypeRow.test.tsx` 6 passing; `settings.test.tsx` 7 passing. |
| 4 | Attempting to delete a type with existing deadlines shows a clear blocking message; "Other" type can NEVER be deleted. | VERIFIED | `DELETE /api/deadline-types/:id` route in `deadline-types.ts`: (1) `type.name.toLowerCase() === 'other'` → 409 `type_protected` with exact message `'The "Other" type cannot be deleted.'`; (2) `countDeadlinesByType(id) > 0` → 409 `type_in_use` with message `Cannot delete: ${count} deadlines use this type. Reassign them first.`; `TypeListItem.handleDelete` catches `ApiError` and sets inline error banner via `role="alert"`. Tests: `deadline-types.test.ts` — all 3 "Other" variants (Other/OTHER/other) → 409 type_protected PASS; in-use count guard PASSES. |
| 5 | All type colors everywhere (calendar events, list badges, /wallpaper) come from the database — no color hardcoded in source. | VERIFIED | `useTypeColors()` fetches `['deadline-types']` from `GET /api/deadline-types` (Drizzle `db.select().from(deadlineTypes).all()`); `getColor(typeId)` returns `t.color` from DB; `EventPill` uses `getColor(typeId)` for `borderLeft`; `DeadlineRow` uses `getColor(deadline.typeId)` for dot `backgroundColor`; `wallpaper.tsx` uses same `getColor` from `useTypeColors()`. TYPE-06 grep test (`tests/type-color-source.test.ts`) scans all `src/client/**/*.{ts,tsx}` — only `ALLOWED_HEX` set (`#374151` fallback, `#B91C1C` overdue border) plus `// allow-hex:` tagged swatch palette and wallpaper canvas background are permitted. Test PASSES (273/273 confirms live). |

**Score:** 5/5 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/server/routes/deadlines.ts` | PATCH + DELETE endpoints | VERIFIED | PATCH `/deadlines/:id` (200/400/404/422/500) + DELETE `/deadlines/:id` (204/400/404/500) implemented |
| `src/server/routes/deadline-types.ts` | POST + PATCH + DELETE endpoints + guards | VERIFIED | POST (201/409/422/500) + PATCH (200/400/404/409/422/500) + DELETE with Other+in-use guards (204/400/404/409/500) |
| `src/server/queries.ts` | 7 new query functions | VERIFIED | `updateDeadline`, `deleteDeadline`, `countDeadlinesByType`, `getDeadlineTypeById`, `createDeadlineType`, `updateDeadlineType`, `deleteDeadlineType` all present with `notifyMutation()` calls |
| `src/shared/schemas/deadlineType.ts` | Zod schemas for type create/update | VERIFIED | Created in Plan 02; `deadlineTypeCreateSchema` + `deadlineTypeUpdateSchema` + inferred types |
| `src/client/hooks/useDeadlineMutations.ts` | Centralized deadline mutations hook | VERIFIED | `update` (PATCH) + `remove` (DELETE) useMutation; both invalidate `['deadlines']` AND `['case-labels']` |
| `src/client/hooks/useDeadlineTypeMutations.ts` | Centralized type mutations hook | VERIFIED | `create` / `update` / `remove`; update+remove invalidate both `['deadline-types']` AND `['deadlines']` |
| `src/client/components/DeadlineForm.tsx` | Dual-mode form (create + edit) | VERIFIED | `isEdit = deadline != null`; `prevDeadlineIdRef` guards against initial-mount clobber; routes submit to PATCH vs POST |
| `src/client/components/list/DeadlineRow.tsx` | Checkbox + 2-step delete + completed styling | VERIFIED | `Checkbox` (stopPropagation); `DeleteStep` state machine (idle→confirm→executing) with 8s timeout + Escape reset; `opacity-50` + `line-through` when `isCompleted`; `data-completed` attribute |
| `src/client/components/filters/FilterBar.tsx` | Show completed Switch | VERIFIED | `<Switch id="show-completed">` with `aria-label`, `checked={filters.showCompleted}`, `onCheckedChange={setShowCompleted}` |
| `src/shared/lib/filters.ts` | showCompleted in Filters + applyFilters | VERIFIED | `showCompleted: boolean` in `Filters`; `applyFilters` excludes `completedAt !== null` when `!filters.showCompleted` |
| `src/client/hooks/useFilters.ts` | showCompleted URL param + setShowCompleted | VERIFIED | `params.get('completed') === '1'` (strict); default-elision (absent when false, `?completed=1` when true) |
| `src/client/routes/settings.tsx` | Settings page with type list | VERIFIED | `useQuery(['deadline-types'])`; renders `TypeListItem` per type + `AddTypeRow`; loading skeleton; error state; back link to `/` |
| `src/client/components/settings/TypeListItem.tsx` | Rename + recolor + delete per type row | VERIFIED | Click name → inline Input with autoFocus + Enter/Escape; click dot → Popover with ColorSwatchPicker → PATCH color; hover Delete (single-click with 409 friction); inline `role="alert"` error banner |
| `src/client/components/settings/AddTypeRow.tsx` | Add new type inline row | VERIFIED | Name input + color swatch Popover + Add button; `mutations.create.mutate`; 409 `type_name_taken` → inline error |
| `src/client/components/settings/ColorSwatchPicker.tsx` | 8-swatch palette + custom color input | VERIFIED | `SWATCHES` const with `// allow-hex: swatch palette` on each hex-containing line; 4×2 grid; `<input type="color">` for custom |
| `src/client/components/calendar/EventPill.tsx` | Completed treatment (✓ + line-through + opacity class) | VERIFIED | `isCompleted = completedAt != null`; ✓ span prepended; `line-through` on case label; `OVERDUE_BORDER_COLOR` in `ALLOWED_HEX` |
| `src/client/components/calendar/calendar.css` | `.fc-completed` opacity rule | VERIFIED | `.fc-completed .fc-event-main { opacity: 0.5; }` present |
| `tests/type-color-source.test.ts` | TYPE-06 live grep guard | VERIFIED | Active assertion; `ALLOWED_HEX` set + `ALLOW_TAG` regex; scans `src/client/**/*.{ts,tsx}` excluding tests; PASSES in 273/273 suite |
| `src/client/App.tsx` | Settings link + selectedDeadlineId wiring | VERIFIED | `<Link to="/settings">Settings</Link>` in header; `selectedDeadlineId` state; `mutations.update/remove`; `onRowClick`, `onComplete`, `onDelete`, `onEventClick` all wired |
| `src/client/main.tsx` | `/settings` route registered | VERIFIED | `<Route path="/settings" element={<SettingsPage />} />` present |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `DeadlineRow.onRowClick` | `DeadlineForm` edit mode | `App.tsx setSelectedDeadlineId` → `selectedDeadline` memo → `deadline` prop | WIRED | `App.tsx:121` → `App.tsx:57-60` → `App.tsx:108` |
| `DeadlineForm.onSubmit` (edit) | `PATCH /api/deadlines/:id` | `mutations.update.mutateAsync` → `updateDeadline(id, patch)` in `api.ts` | WIRED | `DeadlineForm.tsx:148` → `useDeadlineMutations.ts:25` → `api.ts` |
| `DeadlineRow.onComplete` | `PATCH /api/deadlines/:id` (completedAt) | `App.tsx mutations.update.mutate` | WIRED | `App.tsx:122-125` sets `completedAt: ISO | null` |
| `DeadlineRow.onDelete` | `DELETE /api/deadlines/:id` | `App.tsx mutations.remove.mutate` | WIRED | `App.tsx:126-129` |
| `applyFilters` | excludes completed by default | `filters.showCompleted` from `useFilters` | WIRED | `filters.ts:61`: `if (!filters.showCompleted && d.completedAt !== null) return false` |
| `FilterBar Switch` | `?completed=1` URL param | `setShowCompleted(v)` → `setParams` | WIRED | `FilterBar.tsx:28-30` → `useFilters.ts:74-79` |
| `AddTypeRow` | `POST /api/deadline-types` | `useDeadlineTypeMutations().create.mutate` → `createDeadlineType()` in `api.ts` | WIRED | `AddTypeRow.tsx:27` |
| `TypeListItem rename` | `PATCH /api/deadline-types/:id` | `mutations.update.mutate({ id, patch: { name } })` | WIRED | `TypeListItem.tsx:46` |
| `TypeListItem recolor` | `PATCH /api/deadline-types/:id` | `mutations.update.mutate({ id, patch: { color } })` | WIRED | `TypeListItem.tsx:70` |
| `TypeListItem delete` | `DELETE /api/deadline-types/:id` (409 guarded) | `mutations.remove.mutate(id)` → server guards | WIRED | `TypeListItem.tsx:85`; 409 error surfaced as `ApiError.message` in inline alert |
| `useTypeColors` | DB type colors | `getDeadlineTypes()` → `GET /api/deadline-types` → `getAllDeadlineTypes()` Drizzle | WIRED | `useTypeColors.ts:22-26`; `getColor(typeId)` returns `t.color` from DB |
| `EventPill getColor` | DB color for border | `getColor(typeId)` from `CalendarView` prop | WIRED | `CalendarView.tsx:143` passes `getColor`; `EventPill.tsx:46` uses it for `borderLeft` |
| `DeadlineRow getColor` | DB color for dot | `getColor` prop from `BucketSection` → `ListView` → `App` implicit via `useTypeColors` | WIRED | `DeadlineRow.tsx:146` `style={{ backgroundColor: getColor(deadline.typeId) }}` |
| `wallpaper.tsx getColor` | DB color for WallpaperPill border | `useTypeColors().getColor` | WIRED | `wallpaper.tsx:20-22` uses `getColor(deadline.typeId)` |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| `SettingsPage` | `typesQuery.data` | `GET /api/deadline-types` → `getAllDeadlineTypes()` → `db.select().from(deadlineTypes).all()` | Yes — Drizzle select from `deadlineTypes` table | FLOWING |
| `DeadlineForm` (edit) | `deadline` prop | `deadlinesQuery.data?.find(d => d.id === selectedDeadlineId)` | Yes — from `GET /api/deadlines` live query | FLOWING |
| `FilterBar` showCompleted | `filters.showCompleted` | `useSearchParams()` reads `?completed=1` URL param | Yes — URL param is real browser state | FLOWING |
| `useTypeColors.getColor` | `colors` map | `useQuery(['deadline-types'])` → `getAllDeadlineTypes()` → DB | Yes — colors from `deadlineTypes.color` column | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| 273/273 tests pass | `npm test` (run during verification) | 273 passed, 0 failed, 0 todos, 43 test files | PASS |
| TYPE-06 no unauthorized hex literals | `tests/type-color-source.test.ts` (live assertion) | 0 offenders found | PASS |
| PATCH endpoint exists and validates | `src/server/routes/deadlines.ts` PATCH handler | Zod `deadlineUpdateSchema` + 400/404/422/500 responses confirmed | PASS |
| DELETE type Other-guard | `deadline-types.ts` `type.name.toLowerCase() === 'other'` | Case-insensitive guard for Other/OTHER/other confirmed; 3-variant test passes | PASS |
| Unmark complete (CRUD-07) | `App.tsx:124` `completedAt: completed ? new Date().toISOString() : null` | `null` sent when `completed=false` — wired to DeadlineRow Checkbox `onCheckedChange` | PASS |

### Probe Execution

Step 7c: SKIPPED — no `scripts/*/tests/probe-*.sh` conventional probes; no probe paths declared in PLAN or SUMMARY files.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| CRUD-03 | 04-02, 04-03 | Edit any field of an existing deadline | SATISFIED | `PATCH /api/deadlines/:id` + dual-mode `DeadlineForm` + `DeadlineForm.edit.test.tsx` (11 tests) |
| CRUD-04 | 04-02, 04-03 | Delete a deadline with one confirmation | SATISFIED | `DELETE /api/deadlines/:id` + 2-step confirm state machine in `DeadlineRow` + `DeadlineRow.delete.test.tsx` (7 tests) |
| CRUD-05 | 04-02, 04-03 | Mark deadline complete; hides from default view | SATISFIED | `completedAt` PATCH + `applyFilters` exclusion + `DeadlineRow.checkbox.test.tsx` (10 tests) |
| CRUD-06 | 04-03 | "Show completed" toggle reveals greyed/struck-through in both views | SATISFIED | `FilterBar` Switch + `useFilters` + `applyFilters` + `EventPill` + `calendar.css` + `FilterBar.showCompleted.test.tsx` (7 tests) |
| CRUD-07 | 04-03 | Unmark a completed deadline | SATISFIED | `patch: { completedAt: null }` in `App.tsx:124`; Checkbox `onCheckedChange` toggling; `DeadlineRow.checkbox.test.tsx` |
| TYPE-01 | 04-02, 04-04 | Add a new deadline type (name + color picker) in settings panel | SATISFIED | `POST /api/deadline-types` + `AddTypeRow` + `ColorSwatchPicker` + `settings.test.tsx` (7 tests) |
| TYPE-02 | 04-04 | Rename an existing deadline type | SATISFIED | `PATCH /api/deadline-types/:id` + `TypeListItem` inline rename Input (Enter/blur commit, Escape cancel) |
| TYPE-03 | 04-04 | Change the color of an existing deadline type | SATISFIED | `PATCH /api/deadline-types/:id` (color field) + `TypeListItem` color dot → `ColorSwatchPicker` Popover + `ColorSwatchPicker.test.tsx` (5 tests) |
| TYPE-04 | 04-02, 04-04 | Delete zero-use type; blocked with clear message if in use | SATISFIED | `countDeadlinesByType` guard + 409 `type_in_use` message + `TypeListItem` `role="alert"` inline banner + `deadline-types.test.ts` |
| TYPE-05 | 04-02 | "Other" type cannot be deleted | SATISFIED | Case-insensitive `type.name.toLowerCase() === 'other'` guard in `deadline-types.ts:110`; 3-variant test (Other/OTHER/other) passes |
| TYPE-06 | 04-01, 04-02, 04-04 | Type colors from DB; no hardcoded colors in source | SATISFIED | `useTypeColors()` reads from `GET /api/deadline-types` (DB); `ALLOWED_HEX` set with only structural constants; TYPE-06 grep test PASSES |

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `.planning/ROADMAP.md` | 201 | Phase 4 status: "0/4 Not started" — stale; all 4 plans committed | WARNING | Documentation only; no code impact |
| `.planning/ROADMAP.md` | 100-103 | Four `[ ]` plan checkboxes unchecked — stale | WARNING | Documentation only; no code impact |
| `.planning/REQUIREMENTS.md` | (table rows) | CRUD-03..07, TYPE-01..06 status shows "Pending" — stale | WARNING | Documentation only; no code impact |

No TBD, FIXME, or XXX markers found in Phase 4 source files. No stub return values or empty implementations in production code.

### Human Verification Required

#### 1. Edit Deadline — Both Views Reflect Change

**Test:** Open app in browser, switch to List view, click any deadline row. Confirm form enters edit mode showing "Edit Deadline" heading with "(editing)" badge and all fields prefilled. Change the case label and date. Click "Save Changes". Confirm the updated values appear in the list immediately. Switch to Calendar view and confirm the event shows the updated date.
**Expected:** PATCH is sent; both list and calendar update without page reload; form returns to "Add Deadline" create mode.
**Why human:** API call → TanStack Query invalidation → re-render in both views requires a live browser + running server. jsdom tests mock `updateDeadline` and only assert PATCH is called, not that the rendered output changes.

#### 2. Completed Deadline Visual Treatment

**Test:** Mark a deadline complete via the checkbox in List view. Confirm it disappears from the default list and calendar (with `?completed=0` or no param). Click "Show completed" toggle in FilterBar. Confirm the deadline reappears in both views — in the list it should have `opacity-50` + strikethrough on the case label; in the calendar, the EventPill should show `✓` prefix, strikethrough, and reduced opacity.
**Expected:** Visually greyed/struck-through in both views when Show Completed is on; completely absent from both views when off.
**Why human:** CSS `opacity-50`, `line-through`, and `.fc-completed` styles require visual pixel inspection. Automated tests verify `data-completed="true"` attribute and Switch state but not rendered visual appearance.

#### 3. New Type Color Flow

**Test:** Navigate to /settings (via Settings link in header). Add a new type "Test Statute" with a distinctive color (e.g., purple from the swatch). Create a new deadline of that type. Open the calendar view. Confirm the EventPill for that deadline uses the purple border color. Switch to list view and confirm the type color dot is purple.
**Expected:** New type's color flows from DB → `useTypeColors.getColor` → `EventPill borderLeft` and `DeadlineRow dot backgroundColor` — all purple without page refresh.
**Why human:** CSS `style={{ backgroundColor: hex }}` requires browser rendering. `useTypeColors` is a live React hook; verifying the DB-to-rendered-style pipeline needs a running app.

#### 4. Type Delete Guards (In-Use + Other)

**Test:** In /settings, identify a type that has deadlines (e.g., "Filing"). Click its Delete button. Confirm an inline error banner appears below the row with the exact text "Cannot delete: N deadlines use this type. Reassign them first." Verify the type row is still present. Next, try to delete the "Other" type and confirm the banner reads "The 'Other' type cannot be deleted."
**Expected:** Inline `role="alert"` banner appears in the correct position (below the row, pushing list down). Type is not removed from the list in either case.
**Why human:** Inline error banner positioning and text rendering require visual confirmation. The 409 response → `ApiError.message` → `setError` → `role="alert"` text pipeline is tested in unit tests, but the visual layout (banner below row, not overlapping) and exact rendered text can only be confirmed in a browser.

---

## Tracking Document Gaps (WARNING — Not Code Gaps)

The following planning documents still reflect pre-Phase-4 state. They should be updated to mark Phase 4 complete:

1. `.planning/ROADMAP.md` line 201: Progress table shows "0/4 Not started" — should be "4/4 Complete"
2. `.planning/ROADMAP.md` lines 100-103: Plan checkboxes `[ ]` should be `[x]`
3. `.planning/REQUIREMENTS.md`: CRUD-03..07 and TYPE-01..06 status should be "Complete" not "Pending"

These are documentation staleness issues only. All 11 Phase 4 requirements have verified implementations in committed code (commits `dd6f271` through `324a316`).

---

_Verified: 2026-05-23T12:15:00Z_
_Verifier: Claude (gsd-verifier)_
