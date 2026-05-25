# Phase 02 — UI Review

**Audited:** 2026-05-23
**Baseline:** 02-UI-SPEC.md (locked design contract)
**Screenshots:** not captured (no dev server detected)

---

## Pillar Scores

| Pillar | Score | Key Finding |
|--------|-------|-------------|
| 1. Copywriting | 3/4 | All Phase 2 copy strings present; `aria-labelledby` on PopoverContent uses `aria-label` instead — spec required the former |
| 2. Visuals | 3/4 | Today-cell indicator and overdue pills implemented correctly; dayCellContent wrapper class deviates from spec pattern |
| 3. Color | 3/4 | All spec colors applied correctly; wallpaper error state falls back to raw `text-red-700 p-8` div outside the design system |
| 4. Typography | 3/4 | App-scope 4-size / 2-weight scale maintained; wallpaper timestamp uses `toLocaleString` instead of date-fns (format inconsistency risk) |
| 5. Spacing | 3/4 | Spec spacing scale observed; wallpaper overdue column missing `-m-4 mb-2` classes specified in design contract |
| 6. Experience Design | 3/4 | Loading, error, and empty states all present; popover lacks a dedicated close affordance; wallpaper error state is a bare div, not ErrorBanner |

**Overall: 18/24**

---

## Top 3 Priority Fixes

1. **PopoverContent uses `aria-label` instead of `aria-labelledby`** — Screen reader users hear "Event details" (a generic label) rather than the case name read from `#event-popover-title`. The spec explicitly requires `aria-labelledby="event-popover-title"` on `PopoverContent`. Fix: replace `aria-label="Event details"` with `aria-labelledby="event-popover-title"` on the `<PopoverContent>` in `CalendarView.tsx:143`.

2. **Wallpaper overdue column missing `-m-4 mb-2` negative-margin bleed** — The spec calls for `bg-red-100 rounded-lg p-4 -m-4 mb-2` on the overdue column container to extend the red tint to the column edges within the grid gap. The implementation applies only `bg-red-100 rounded-lg p-4`, so the red region does not bleed to the gutter — the visual weight of the overdue indicator at 7680×2160 is weaker than intended. Fix: add `-m-4 mb-2` to `wallpaper.tsx:113`.

3. **dayCellContent wrapper class missing `fc-daygrid-day-number-wrapper`** — The spec provides a concrete `className="fc-daygrid-day-number-wrapper relative"` pattern. The implementation uses `className="relative w-full h-full"`, omitting the FullCalendar semantic class. This may interact with FullCalendar's internal layout calculations for the date-number positioning and breaks the CSS specificity expectation set in the spec. Fix: change `CalendarView.tsx:62` to `className="fc-daygrid-day-number-wrapper relative"` (remove `w-full h-full`).

---

## Detailed Findings

### Pillar 1: Copywriting (3/4)

All Phase 2 copywriting strings from the spec are present and verbatim-correct:

- View toggle: `List` / `Calendar` — PASS
- Calendar loading skeleton `aria-label="Loading deadlines"` — PASS
- Calendar error: `"Couldn't load deadlines. Refresh the page."` — PASS
- Event popover empty description: `"(No description)"` in italic — PASS
- Today cell label: `"Today"` — PASS
- Wallpaper title: `"Case Calendar Deadlines"` — PASS
- Wallpaper timestamp label: `"Last updated: {timestamp}"` — PASS
- Wallpaper overdue header: `"OVERDUE"` — PASS
- Wallpaper empty overdue: `"No overdue deadlines."` in italic — PASS

**WARNING:** The spec declares `aria-label="Close deadline details"` as the close button label on the event popover. No close button element exists in `EventPopover.tsx` or `CalendarView.tsx`. Radix Popover does close on click-outside and Escape (spec notes this as the intended mechanism), so the omission is acceptable per the spec text ("Close trigger: Clicking outside the popover closes it — Radix Popover default behavior"). However, the `aria-label` copy string in the spec contract is unimplemented. This is low severity since there is no close button element to label, but the spec line item is unresolved.

**WARNING:** `PopoverContent` at `CalendarView.tsx:143` uses `aria-label="Event details"` where the spec requires `aria-labelledby="event-popover-title"`. The `h3#event-popover-title` element exists in `EventPopover.tsx:28`. The correct association is missing.

---

### Pillar 2: Visuals (3/4)

**PASS items:**
- EventPill anatomy matches spec exactly: 4px left border + truncated case label (`flex-1 text-xs truncate`) + right-aligned type abbreviation (`text-xs font-semibold text-muted-foreground shrink-0 ml-auto pl-1`)
- Overdue visual state: `#B91C1C` border + `text-red-700` case label — correct
- Today cell: `bg-amber-100` via `dayCellClassNames` + "Today" label in `text-amber-700` — correct
- EventPopover visual anatomy: case label heading, Badge with inline background color, date, separator `border-t border-border mt-2 pt-2`, description — all match spec
- FullCalendar toolbar props all match: `firstDay={0}`, `dayMaxEvents={3}`, `moreLinkClick="popover"`, `editable={false}`, `fixedWeekCount={false}`, `headerToolbar` shape

**WARNING — dayCellContent wrapper class:** The spec specifies `className="fc-daygrid-day-number-wrapper relative"` as the wrapper on the `dayCellContent` return. The implementation uses `className="relative w-full h-full"` (`CalendarView.tsx:62`). FullCalendar's `fc-daygrid-day-number-wrapper` is a semantic hook its internal CSS uses for positioning. Without it, the "Today" label's `absolute top-0 right-0` positioning anchors to the wrong containing block at certain cell heights. The label still renders, but its position relative to the day number may drift from spec intent.

**WARNING — Wallpaper loading state:** The wallpaper route renders a single `<div className="animate-pulse bg-muted rounded h-4 w-40" />` when loading. This is a tiny 160×16px placeholder that gives no indication of the 7680×2160 layout structure. The spec does not define a detailed loading skeleton for `/wallpaper`, so this is technically within discretion, but the visual result is jarring compared to the full layout.

**INFO — Wallpaper overdue column visual weight:** As noted in Priority Fix #2, the missing `-m-4 mb-2` means the overdue column's red tint does not fill the gutter. At 7680×2160 viewing distance this creates a visually undersized red region compared to the spec diagram.

---

### Pillar 3: Color (3/4)

**PASS items:**
- Accent `bg-primary` appears only in shadcn UI primitives (Badge default variant, Button default variant, calendar day selection) — not applied to any custom element outside of the Save button flow. Phase 2 view toggle correctly uses `bg-secondary` not `bg-primary`.
- Overdue: `#B91C1C` (red-700) applied consistently across EventPill border and wallpaper pill border.
- Today cell: `#FEF3C7` (amber-100) in calendar.css with `!important` — correct FullCalendar override strategy.
- "Today" label: `text-amber-700` — matches spec `#B45309`.
- Wallpaper overdue column header: `text-red-700` on `OVERDUE` heading — correct.
- `bg-red-100` on overdue column — correct.
- Type color plumbing: `getColor(typeId)` used everywhere; no hardcoded type hex in components (EventPill, EventPopover, WallpaperPill all call `getColor`).

**WARNING — Hardcoded hex in component files:**
- `EventPill.tsx:18`: `OVERDUE_BORDER_COLOR = '#B91C1C'` — This is an exported constant, not an inline literal. The spec approves this hex as a locked design token for overdue state. The constant name makes the intent clear. Score impact: none.
- `EventPopover.tsx:34`: `color: '#fff'` inline on Badge — spec says `color: '#fff'` (white text on all type colors). This hardcoded white is intentional and spec-approved. No issue.
- `wallpaper.tsx:18,20`: `'#B91C1C'` repeated twice in `WallpaperPill` rather than importing `OVERDUE_BORDER_COLOR` from `EventPill.tsx`. Minor cohesion issue — if the overdue color ever changes, it must be updated in two files. Score impact: minor.
- `wallpaper.tsx:94`: `background: '#FFFFFF'` — spec approves white background; could use `var(--background)` for future dark-mode compatibility, but spec does not require it.

**WARNING — Wallpaper error state color:** `wallpaper.tsx:84` returns `<div className="text-red-700 p-8">Failed to load deadlines...</div>`. This uses `text-red-700` (a Tailwind utility) rather than `text-destructive` (the design system token). Spec defines `--destructive: #DC2626` as the error color, not `red-700` (#B91C1C). These are different hex values. Should be `text-destructive`.

---

### Pillar 4: Typography (3/4)

**App-scope scale (4 sizes, 2 weights) — PASS:**
- `text-xs` (12px): EventPill case label, type abbreviation, Today label — all correct
- `text-sm` (14px): EventPopover case label, date, description; view toggle buttons — correct
- `text-xl` (20px): FullCalendar toolbar title (via `.fc-toolbar-title` CSS override) — correct
- `text-2xl` (24px): App `h1` — correct per Phase 1 spec (Display role)
- `font-semibold` and `font-normal` only — no `font-medium` found — PASS

**Wallpaper scale (4 sizes: 20, 24, 28, 36px) — PASS with one deviation:**
- `text-xl` (20px): timestamp and empty overdue copy — PASS
- `text-2xl` (24px): WallpaperPill case label — PASS
- `fontSize: '28px'` inline: day-of-week and type name — PASS
- `text-4xl` (36px): page title, OVERDUE header, column month+day — PASS

**WARNING — Wallpaper timestamp format method:** The spec states the timestamp should be formatted via date-fns as `MMMM d, yyyy 'at' h:mm a`. The implementation uses `new Date().toLocaleString('en-US', { timeZone: 'America/Los_Angeles', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })`. The output format differs:
  - date-fns `'MMMM d, yyyy \'at\' h:mm a'` → `"May 23, 2026 at 11:00 AM"`
  - `toLocaleString` → `"May 23, 2026 at 11:00 AM"` (likely identical text output in en-US locale)
  
  The spec prescribes date-fns for consistency with all other date formatting in the codebase. `toLocaleString` locale-string output varies by environment and OS locale settings, which is a risk for the Playwright screenshot worker (Phase 9). The deviation is functionally acceptable in dev but may produce different output in the Phase 9 screenshot environment.

---

### Pillar 5: Spacing (3/4)

All spacing within the spec scale. No arbitrary `[Npx]` or `[Nrem]` values found in component source files.

**PASS items:**
- EventPill: `px-1 py-1 gap-1` (xs scale) — correct
- EventPopover inner spacing: `gap-2 mb-1 mt-2 pt-2` — all standard scale
- App shell: `px-4 py-12 mt-2 mb-6` — matches spec (`mt-2 mb-6` for view toggle)
- View toggle: `h-9 px-4` — spec explicitly documents h-9 as the allowed exception to the 44px touch target rule
- Calendar section: `p-4` — spec says "4px less padding than form (calendar has internal padding)" — PASS
- Form section: `p-6` — PASS
- Table section: `mt-8` — PASS
- Wallpaper page padding: `p-16` (64px = 3xl token) — PASS
- Wallpaper column gap: `gap: '16px'` (md token = 16px) — PASS
- Wallpaper pill: `px-4 py-2 mb-2 gap-1` — PASS

**WARNING — Wallpaper overdue column missing `-m-4 mb-2`:** The spec defines `bg-red-100 rounded-lg p-4 -m-4 mb-2` on the overdue column. The implementation applies `bg-red-100 rounded-lg p-4` only (`wallpaper.tsx:113`). The negative margin `-m-4` is a deliberate design decision to bleed the red background beyond the column's content box into the surrounding grid gap, creating a full-bleed column tint effect. Without it, the overdue column has a standard-size red background that does not fill the gutter. This is a spacing spec violation.

**INFO — Wallpaper page container layout:** The spec defines the page container as a CSS Grid with `grid-template-rows: 80px 1fr; grid-template-columns: 1fr`. The implementation uses a `p-16` div with an inline `<header>` flex row followed by a separate inline-style grid for the columns. The outer container is not a grid. The visual result is equivalent (header auto-sizes, columns fill remaining space via `height: calc(...)`) but the structural approach differs from the spec diagram. This is within implementer discretion and does not affect the visual output.

---

### Pillar 6: Experience Design (3/4)

**PASS items:**
- Calendar loading state: `h-2 animate-pulse bg-muted rounded mb-4 mx-4` skeleton above the calendar with `aria-label="Loading deadlines"` — matches spec exactly
- Calendar error state: `<ErrorBanner message="Couldn't load deadlines. Refresh the page." onDismiss={() => deadlinesQuery.refetch()} />` — uses design system component with correct copy and dismiss/refetch behavior
- Wallpaper loading state: `animate-pulse bg-muted rounded h-4 w-40` — functional, within discretion
- Empty overdue column: `"No overdue deadlines."` italic — PASS
- Empty calendar (no deadlines): no custom treatment specified in spec; FullCalendar natural empty grid — PASS
- Calendar empty month navigation: overdue pills correctly apply `date < today` regardless of displayed month — correct per spec
- LocalStorage persistence: lazy initializer with `stored === 'calendar' ? 'calendar' : 'list'` guard — correct
- `dateClick` guard against event-click bubbling: `.fc-event` closest check — PASS
- DeadlineForm `selectedDate` wiring: `useEffect` with `setValue` + `scrollIntoView` typeof guard + `setFocus('caseLabel')` — PASS
- React 19 batching: `setSelectedDate` + `setView` in one handler — PASS

**WARNING — EventPopover missing close affordance for keyboard users:** The popover closes on click-outside (Radix default) and Escape key (Radix default), but there is no explicit close button. The spec's `aria-label="Close deadline details"` copy entry implies a close button was considered. For a modal-like surface, no explicit close button means keyboard-only users must know to press Escape. The spec says `modal={false}` (non-modal) so the calendar remains visible and Tab navigation works, but the UX pattern without a close button is below standard for popovers that contain interactive-looking content. This is a WARNING, not a BLOCKER, because Radix handles the keyboard contract.

**WARNING — PopoverContent `aria-label` vs `aria-labelledby`:** `CalendarView.tsx:143` uses `aria-label="Event details"` instead of `aria-labelledby="event-popover-title"`. The `id="event-popover-title"` is set on the `<h3>` in `EventPopover.tsx:28`. The spec requires `aria-labelledby` to connect the popover to its semantic heading. With `aria-label`, screen readers announce "Event details" as the dialog name rather than the actual case name (e.g., "Smith v. Jones"). This reduces the information density for screen reader users.

**WARNING — Wallpaper error state uses bare div instead of design system component:** `wallpaper.tsx:84` returns `<div className="text-red-700 p-8">Failed to load deadlines. Refresh the page.</div>`. No `ErrorBanner` usage, no `role="alert"`, no dismiss button. The spec does not define a full error state for the wallpaper route, but the pattern is inconsistent with the design system. The wallpaper route is screenshot-only (Phase 9) so a human rarely sees this state, mitigating the severity.

---

## Registry Safety

No third-party shadcn registries declared in Phase 2 UI-SPEC.md. `components.json` `registries` field is empty `{}`. Only official shadcn components used (Popover, Badge — already installed in Phase 1). No registry audit required.

Registry audit: 0 third-party blocks, audit skipped per spec.

---

## Files Audited

- `src/client/App.tsx`
- `src/client/components/calendar/CalendarView.tsx`
- `src/client/components/calendar/EventPill.tsx`
- `src/client/components/calendar/EventPopover.tsx`
- `src/client/components/calendar/calendar.css`
- `src/client/routes/wallpaper.tsx`
- `src/client/main.tsx`
- `src/client/hooks/useTypeColors.ts` (via grep)
- `src/client/components/DeadlineForm.tsx` (Phase 2 modifications)
- `src/client/components/ui/popover.tsx` (shadcn primitive, sizing check)
- `.planning/phases/02-calendar-view/02-UI-SPEC.md`
- `.planning/phases/01-scaffold-save/01-UI-SPEC.md`
- `.planning/phases/02-calendar-view/02-CONTEXT.md`
- `.planning/phases/02-calendar-view/02-01-SUMMARY.md` through `02-04-SUMMARY.md`
