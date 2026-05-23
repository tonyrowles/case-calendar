# Phase 3 — UI Review

**Audited:** 2026-05-23
**Baseline:** 03-UI-SPEC.md (APPROVED 6/6)
**Screenshots:** Not captured (no dev server detected on ports 3000 or 5173)

---

## Pillar Scores

| Pillar | Score | Key Finding |
|--------|-------|-------------|
| 1. Copywriting | 3/4 | "Clear filters" CTA missing from filtered empty state; all spec copy present elsewhere |
| 2. Visuals | 3/4 | Filter triggers render semibold (not normal weight) due to Button base class; bucket header and color-shift rows correctly implemented |
| 3. Color | 4/4 | Zero accent overuse; no hardcoded hex in production components; all bucket color tokens match spec |
| 4. Typography | 3/4 | Filter trigger labels inherit `font-semibold` from Button base class instead of spec-required `font-normal` |
| 5. Spacing | 3/4 | `gap-3` (12px) used in filtered empty state container — off declared 7-token scale |
| 6. Experience Design | 3/4 | TypeFilter rows missing `role="menuitemcheckbox"` + `aria-checked`; filtered empty state loses "Clear filters" recovery action |

**Overall: 19/24**

---

## Top 3 Priority Fixes

1. **"Clear filters" button absent from filtered empty state** — User sees "No deadlines match your filters." with no path to recovery except manually navigating the filter bar; the spec mandates a `Button variant="outline" size="sm"` with label "Clear filters" inside the filtered empty `<div>`. `ListView.tsx:88-100` renders only the `<p>` element; add the conditional `{filtersActive && <Button ...>Clear filters</Button>}` inside that block.

2. **Filter trigger buttons render `font-semibold` instead of `font-normal`** — The shadcn Button base class (`button.tsx:8`) includes `font-semibold` by default. `CaseCombobox.tsx:41-44` and `TypeFilter.tsx:30-33` pass no `font-normal` override to the `cn()` call, making all three filter trigger labels visually heavier than the spec's `text-sm font-normal` contract. Add `font-normal` to the className strings in each filter trigger Button.

3. **TypeFilter rows missing ARIA semantics for checkable menu items** — Spec requires `role="menuitemcheckbox"` with `aria-checked` on each row; the implementation uses `<label>` elements with no ARIA role override (`TypeFilter.tsx:42`). Screen readers will not announce these as checkable items. Add `role="menuitemcheckbox" aria-checked={filters.typeIds.includes(t.id)}` to each `<label>`.

---

## Detailed Findings

### Pillar 1: Copywriting (3/4)

**PASS — exact copy matches:**

- `FilterBar.tsx:21` — Clear button: `"Clear all filters"` aria-label — exact match
- `FilterBar.tsx:22` — `>Clear<` visible label — exact match
- `CaseCombobox.tsx:52` — `placeholder="Search cases…"` — exact match including Unicode ellipsis (…)
- `CaseCombobox.tsx:55` — `'Loading…' : 'No cases found.'` — exact matches
- `BucketSection.tsx:41` — bucket labels rendered via `BUCKET_LABELS` map in ListView: "Overdue", "Today", "This Week", "Next Week", "Later" — all match
- `ListView.tsx:96` — `"No deadlines match your filters."` — exact match
- `DateRangeSelect.tsx:26-30` — "Overdue", "Today", "This Week", "This Month", "All" — all five match

**WARNING — "Clear filters" CTA missing:**

- `ListView.tsx:88-100` — The filtered empty state renders only the `<p>No deadlines match your filters.</p>` element. The spec (`03-UI-SPEC.md:424-429`) mandates a `<Button variant="outline" size="sm" onClick={clearFilters}>Clear filters</Button>` rendered conditionally when `filtersActive` is true. The CTA is missing entirely. The `filtersActive` prop is received by `ListView` (line 23) but never consumed inside the filtered empty block. This is a contract violation on a named locked copy string.

**Minor — bucket count format:**

- `BucketSection.tsx:42` — renders `{deadlines.length}` as a bare number beside the bucket name. The spec header diagram shows `Overdue 3 (count)` and the copy contract shows the count as a separate span beside the label, which matches the implementation. The diagram parenthetical is diagram notation, not a literal rendering requirement. No defect.

---

### Pillar 2: Visuals (3/4)

**PASS — visual structure:**

- FilterBar anatomy matches spec: `h-14 sticky top-0 z-10` correct; child order CaseCombobox → TypeFilter → DateRangeSelect → Clear correct (`FilterBar.tsx:13-27`)
- BucketSection header: `h-10 px-4 gap-2 border-b border-border hover:bg-muted/50 transition-colors` — exact spec classes (`BucketSection.tsx:39`)
- Bucket name: `text-xl font-semibold text-foreground` — exact (`BucketSection.tsx:41`)
- Count: `text-sm text-muted-foreground` — exact (`BucketSection.tsx:42`)
- Chevron rotation: `${isOpen ? '' : ' -rotate-90'}` — correct: open = no rotation, closed = -90deg (`BucketSection.tsx:44`)
- DeadlineRow color-shift: overdue = `bg-red-50 border-l-4 border-l-red-700 pl-3 pr-4 hover:bg-red-100`; today = `bg-amber-50 border-l-4 border-l-amber-500 pl-3 pr-4 hover:bg-amber-100` — exact spec (`DeadlineRow.tsx:29-30`)
- Left-border offset `pl-3` applied for overdue/today rows to maintain text alignment — spec note honored
- ListView container: `rounded-lg border bg-card mt-8 overflow-hidden` — exact (`ListView.tsx:106`)
- Loading skeleton: 3 skeleton rows with `animate-pulse bg-muted` — spec-compliant (`ListView.tsx:44-50`)

**WARNING — filter trigger visual weight:**

- CaseCombobox and TypeFilter trigger buttons inherit `font-semibold` from the Button base class. The spec requires `text-sm font-normal` on all three filter triggers. This creates a visual inconsistency: the "Case", "Types", and date range labels appear bolder than intended, which also makes them visually heavier than the muted inactive state for the view toggle. No `font-normal` override is present in `CaseCombobox.tsx:41-44`, `TypeFilter.tsx:30-33`, or `DateRangeSelect.tsx:20-21` (SelectTrigger also has `font-semibold` in its shadcn base at `select.tsx:106`).

**Minor — selected item check icon position:**

- `CaseCombobox.tsx:65` — the `<Check>` icon renders with `mr-2` but no left-side padding offset. The spec says `size-4` left of item text. cmdk CommandItem likely handles visual alignment, but this is not verified without screenshots. Flag as `needs_human_review`.

---

### Pillar 3: Color (4/4)

**PASS — zero accent violations:**

- `grep "text-primary|bg-primary|border-primary"` returns 0 across all Phase 3 production files
- Accent blue (`--primary`) is not used anywhere in Phase 3 surfaces — correctly reserved for the Save button only (Phase 1)
- No hardcoded hex values in production source files. Test fixtures use hex (e.g., `BucketSection.test.tsx:14`) but those are test-only — correct pattern

**PASS — bucket color tokens exact:**

- `DeadlineRow.tsx:29` — overdue: `bg-red-50 border-l-red-700` — matches spec
- `DeadlineRow.tsx:30` — today: `bg-amber-50 border-l-amber-500` — matches spec
- `DeadlineRow.tsx:39-43` — case label colors: `text-red-700` (overdue) / `text-amber-700` (today) — matches spec

**PASS — TYPE-06 compliance:**

- Type color dots use `style={{ backgroundColor: getColor(deadline.typeId) }}` at `DeadlineRow.tsx:67` — no hardcoded hex in component source

**PASS — 60/30/10 distribution maintained:**

- FilterBar uses `bg-card/80` (secondary palette) — correct
- Filter trigger buttons use `variant="outline"` — no accent blue
- Clear button uses `variant="ghost"` — no accent blue

Registry audit: all Phase 3 shadcn components (Command, Checkbox, Separator) are from the official `ui.shadcn.com` registry. No third-party registries declared. Audit skipped per spec ("not required — official registry").

---

### Pillar 4: Typography (3/4)

**Font sizes in use (production components only):**

- `text-sm` (14px) — body, dates, counts, filter labels, type names, descriptions — dominant
- `text-xl` (20px) — bucket section headers (`BucketSection.tsx:41`)
- `text-2xl` (28px) — app heading h1 (`App.tsx:56`)

All three sizes are within the declared 4-size scale (12, 14, 20, 28px). `text-xs` (12px) does not appear in Phase 3 production components — it would appear on TypeFilter count badge if the badge were rendered separately, but the count is embedded in the button label string. This is acceptable.

**Font weights in use (production components):**

- `font-semibold` — h1 (`App.tsx:56`), bucket headers (`BucketSection.tsx:41`), active view toggle (`App.tsx:68, 76`) — correct per spec
- `font-normal` — inactive view toggle (`App.tsx:69, 77`) — correct

**WARNING — filter trigger font-semibold violation:**

- The shadcn Button base class (`button.tsx:8`) declares `font-semibold` as a default. All three filter trigger Buttons inherit this. The spec (`03-UI-SPEC.md` Filter Trigger Visual Contract) requires `text-sm font-normal` on filter triggers. No override is applied in `CaseCombobox.tsx`, `TypeFilter.tsx`. The SelectTrigger in `DateRangeSelect.tsx` also inherits `font-semibold` from its shadcn base (`select.tsx:106`). This is a weight scale violation on all three filter components.
- Fix: Add `font-normal` to `className` prop in each filter trigger, which will override via Tailwind's specificity order.

---

### Pillar 5: Spacing (3/4)

**Spacing tokens in use (Phase 3 production components):**

| Class | px | In declared scale? |
|-------|----|--------------------|
| `gap-1` | 4 | Yes (xs) |
| `gap-2` | 8 | Yes (sm) |
| `gap-3` | 12 | NO — off-scale |
| `gap-4` | 16 | Yes (md) |
| `p-0` | 0 | Acceptable layout reset |
| `p-2` | 8 | Yes (sm) |
| `px-2` | 8 | Yes (sm) |
| `px-4` | 16 | Yes (md) |
| `py-2` | 8 | Yes (sm) |
| `py-8` | 32 | Yes (xl) |
| `py-12` | 48 | Yes (2xl) |

**WARNING — `gap-3` off declared 7-token scale:**

- `ListView.tsx:95` — `"flex flex-col items-center py-12 px-4 gap-3"` — the gap between the empty state `<p>` and the (absent) "Clear filters" button uses `gap-3` (12px). This value has no token in the Phase 1/3 spacing scale. The closest in-scale options are `gap-2` (8px/sm) or `gap-4` (16px/md). The spec empty state block (`03-UI-SPEC.md:419`) specifies `gap-3` directly, making this an unusual case where the spec itself prescribes an off-scale value. Flagged as WARNING because the spec contract is technically met but the token is not in the declared scale, which may create maintenance confusion.

**PASS — arbitrary px/rem values:**

- Arbitrary bracket values found: `w-[120px]`, `w-[180px]` (column widths in DeadlineRow), `h-9`, `min-w-[90px]`, `min-w-[120px]`, `max-w-[180px]`, `w-[240px]`, `w-[220px]` (component dimension constraints). These are all dimensional constraints (widths, heights), not spacing tokens. The spec explicitly documents each as locked dimension values, not spacing scale violations. Correct use.

- `h-14` (FilterBar), `h-10` (BucketSection header), `h-12` (DeadlineRow) — height constraints per locked spec values. Not spacing scale violations.

---

### Pillar 6: Experience Design (3/4)

**PASS — loading states:**

- `ListView.tsx:36-54` — loading skeleton renders 3 rows of `animate-pulse bg-muted` skeletons with correct column widths matching live rows — good pattern
- `CaseCombobox.tsx:55` — shows "Loading…" text inside `<CommandEmpty>` while `labelsQuery.isLoading` — correct

**PASS — error state:**

- `ListView.tsx:56-68` — error state: `text-destructive text-sm text-center py-8 px-4` with copy "Couldn't load deadlines. Refresh the page." — exact spec match

**PASS — empty state (no deadlines, no filters):**

- `ListView.tsx:75-85` — delegates to `<EmptyState />` (Phase 1 component) — correct

**WARNING — filtered empty state missing recovery action:**

- `ListView.tsx:88-100` — the filtered empty state renders the paragraph but no CTA. `filtersActive` is received as a prop and correctly read for the no-deadlines/no-filters condition check at line 75, but it is never consumed inside the `nonEmptyBuckets.length === 0` block. A user who applies filters and sees no results has no in-context recovery button. This directly degrades the filter workflow — the user must discover the FilterBar Clear button separately. Spec mandates the inline `<Button>Clear filters</Button>`.

**WARNING — TypeFilter row ARIA semantics:**

- `TypeFilter.tsx:42-56` — each type row is a `<label>` element with no `role` attribute. The spec (`03-UI-SPEC.md:323-324`) requires `role="menuitemcheckbox"` with `aria-checked` on each row container. The current implementation relies on the `<Checkbox>` component's internal `role="checkbox"` attribute (Radix UI), which is technically accessible but does not match the spec's `menuitemcheckbox` pattern. Screen readers will announce each row as a form checkbox rather than a menu item, which is inconsistent with the popover menu semantics.
- The spec also requires `aria-label="Deadline type filter"` on `<PopoverContent>` — this IS correctly present at `TypeFilter.tsx:39`.

**PASS — BucketSection collapse/expand:**

- `BucketSection.tsx:22` — default open (`useState(true)`) — correct
- `BucketSection.tsx:26-28` — resets to open when `deadlines.length` changes (filter change) — correct spec behavior
- `aria-expanded` on header button at `BucketSection.tsx:36` — correct
- `aria-controls` pointing to body div id at `BucketSection.tsx:37` — correct

**PASS — filter state persistence:**

- URL param-based state via `useFilters()` — both views consume same URL state (VIEW-05 satisfied)
- `isDefault` correctly triggers/hides Clear button in FilterBar

**PASS — document title:**

- `App.tsx:49` — `useDocumentTitle(deadlinesQuery.data, todayStr)` receives raw (unfiltered) data — VIEW-08 compliant, filter-agnostic

**Minor — no focus management in TypeFilter:**

- Spec requires first Checkbox to auto-focus on popover open. No `autoFocus` or focus management code is present in `TypeFilter.tsx`. cmdk in CaseCombobox handles auto-focus natively; TypeFilter's Radix Popover does not. Low-impact but a spec deviation.

---

## Files Audited

- `/home/fatduck/case-calendar/src/client/App.tsx`
- `/home/fatduck/case-calendar/src/client/components/list/ListView.tsx`
- `/home/fatduck/case-calendar/src/client/components/list/BucketSection.tsx`
- `/home/fatduck/case-calendar/src/client/components/list/DeadlineRow.tsx`
- `/home/fatduck/case-calendar/src/client/components/filters/FilterBar.tsx`
- `/home/fatduck/case-calendar/src/client/components/filters/CaseCombobox.tsx`
- `/home/fatduck/case-calendar/src/client/components/filters/TypeFilter.tsx`
- `/home/fatduck/case-calendar/src/client/components/filters/DateRangeSelect.tsx`
- `/home/fatduck/case-calendar/src/client/components/ui/button.tsx` (base class audit)
- `/home/fatduck/case-calendar/src/client/components/ui/select.tsx` (base class audit)
- `.planning/phases/03-list-view-filters/03-UI-SPEC.md` (design contract baseline)
- `.planning/phases/03-list-view-filters/03-CONTEXT.md` (locked decisions reference)
- `.planning/phases/03-list-view-filters/03-01-SUMMARY.md` through `03-04-SUMMARY.md`
