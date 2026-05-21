---
phase: 1
slug: scaffold-save
review_date: 2026-05-21
auditor: ui-review agent
baseline: 01-UI-SPEC.md (approved)
screenshots: not captured (no dev server detected)
status: resolved
resolved_at: 2026-05-21
resolved_commits:
  UI-typography-font-medium: 4b3f8d5  # button.tsx, label.tsx, table.tsx: font-medium → font-semibold
  UI-save-error-copy: 4b3f8d5         # api.ts: full spec error fallback copy
  UI-gap-1.5: 4b3f8d5                 # DeadlineForm: gap-1.5 → gap-2 (all 4 instances)
  UI-table-p6: 4b3f8d5                # App.tsx: remove p-6 from table container
  UI-opacity-cursor: 4b3f8d5          # button.tsx: opacity-50 → opacity-70; pointer-events-none → cursor-not-allowed
  UI-type06-hex: 6284220              # DeadlinesTable: '#374151' → var(--muted-foreground)
  UI-error-boundary: 43b237a          # main.tsx: top-level ErrorBoundary added
  UI-types-query-error: 43b237a       # DeadlineForm: isError branch for typesQuery (IN-03)
---

# Phase 1 — UI Review

**Audited:** 2026-05-21
**Baseline:** 01-UI-SPEC.md (approved, 6/6 dimensions)
**Screenshots:** Not captured — no dev server at localhost:3000 or localhost:5173

---

## Pillar Scores

| Pillar | Score | Key Finding |
|--------|-------|-------------|
| 1. Copywriting | 3/4 | Fallback save-error copy truncated; all other strings exact-match spec |
| 2. Visuals | 3/4 | Table container gains unspecified p-6 padding; no shadow-sm gap between table card border and table head |
| 3. Color | 3/4 | Hardcoded fallback hex `#374151` in DeadlinesTable; destructive CSS var is #DC2626 not #B91C1C as noted in spec prose |
| 4. Typography | 2/4 | shadcn Button primitive base class uses `font-medium` (500) — banned weight per spec — and Save Deadline button does not override it |
| 5. Spacing | 3/4 | `gap-1.5` (6px) used on all four label-input wrappers — not in the declared 4px-multiple scale |
| 6. Experience Design | 3/4 | No top-level ErrorBoundary; Save button submitting uses `opacity-50` not spec-declared `opacity-70`; cursor-not-allowed absent |

**Overall: 17/24**

---

## Top 3 Priority Fixes

1. **Button base class uses `font-medium` (500) on Save Deadline button** — Spec explicitly bans font-medium; the primary CTA renders at the wrong weight, breaking the two-weight typography contract (400/600 only). Fix: add `font-semibold` to the Save Deadline button's className in `DeadlineForm.tsx` to override the primitive's base. Consider patching `button.tsx` base to use `font-semibold` globally since every visible button in this app should be 600.

2. **Fallback save-error copy is truncated** — `api.ts` throws `'Save failed'` when the server response body is null/unparseable. Spec requires `'Save failed. Check your connection and try again.'`. A lawyer seeing a truncated generic error will not know what to do next. Fix: change the fallback string in `src/client/lib/api.ts` line 25 to the full spec copy.

3. **`gap-1.5` (6px) on all four label-input wrappers is off the declared spacing scale** — The spec defines xs=4px (gap-1) and sm=8px (gap-2); 6px sits between them and was not declared as a scale token. The same value appears in `DeadlineForm.tsx` at lines 83, 130, 150, and 194. Fix: change all four `gap-1.5` to `gap-2` (8px / sm token). The visual difference is 2px but the principle of scale adherence matters for future phases that will extend this system.

---

## Detailed Findings

### Pillar 1: Copywriting (3/4)

**PASS items:**
- Page `<title>`: "Case Calendar" — exact match (index.html line 6)
- App h1: "Case Calendar" — exact match (App.tsx line 9)
- Form heading: "Add Deadline" — exact match (DeadlineForm.tsx line 78)
- All field labels: "Date", "Case", "Type", "Description" — exact match
- Date placeholder span: "Pick a date" — exact match (DeadlineForm.tsx line 104)
- Case placeholder: "e.g. Smith v. Jones" — exact match (DeadlineForm.tsx line 136)
- Type placeholder: "Select type" — exact match (DeadlineForm.tsx line 167)
- Description placeholder: "Hearing time, motion number, filing notes…" — exact match with U+2026 (DeadlineForm.tsx line 200)
- Save button idle: "Save Deadline" — exact match (DeadlineForm.tsx line 235)
- Save button submitting: "Saving…" with U+2026 — exact match (DeadlineForm.tsx line 232)
- Table heading: "Saved Deadlines" — exact match (App.tsx line 16)
- Table column headers: DATE, CASE, TYPE, DESCRIPTION (uppercase) — exact match
- Empty state heading: "No deadlines yet." — exact match (EmptyState.tsx line 6)
- Empty state body: "Create one above." — exact match (EmptyState.tsx line 7)
- Table fetch error: "Couldn't load deadlines. Refresh the page." — exact match (DeadlinesTable.tsx line 65)
- Error banner dismiss aria-label: "Dismiss error" — exact match (ErrorBanner.tsx line 19)

**WARNING — Fallback save error copy truncated:**
- `src/client/lib/api.ts` line 25: `throw new Error(body?.error?.message ?? 'Save failed')`
- Spec requires: `'Save failed. Check your connection and try again.'`
- The fallback fires when `res.json()` throws (network error, non-JSON body). A lawyer hitting a dead backend sees "Save failed" with no guidance. The specific server-side codes (validation_failed, db_error) flow through correctly via `body?.error?.message`, but the unparseable-response path is wrong.

---

### Pillar 2: Visuals (3/4)

**PASS items:**
- Primary focal point: Save Deadline button is the only `bg-primary` element in the page — accent dominance maintained
- Type color dots appear in both the Select dropdown options AND the Type table column — dual placement per spec
- Color dots are `aria-hidden="true"` with adjacent text — accessible
- CalendarIcon on date trigger button has `aria-hidden="true"`
- Error banner uses AlertCircle icon left-aligned inline — correct per spec
- Loading state shows three skeleton rows with animate-pulse — correct

**WARNING — Table container gains unspecified `p-6` padding:**
- `App.tsx` line 15: `<section className="rounded-lg border bg-card mt-8 p-6">`
- Spec layout table specifies: `rounded-lg border bg-card` — no padding on the table container itself
- The `p-6` (24px) wrapping the entire `<DeadlinesTable>` creates a padding collar around the table that the spec did not specify. The result is 24px of card padding before the table header row, inconsistent with a flush-edge table design.
- The form section correctly has `p-6` per spec. The table section should not.

**WARNING — Table container missing `shadow-sm`:**
- Spec says table card "Matches form card elevation" but the implementation explicitly omits `shadow-sm` from the table section while the form section has it. This creates an unintended visual hierarchy difference — the form card floats, the table card does not. The spec's intent ("matches form card elevation") is ambiguous on whether shadow-sm should be repeated; the current choice of asymmetry should be deliberate.

---

### Pillar 3: Color (3/4)

**PASS items:**
- CSS custom properties in `index.css` match spec values: `--background: #FFFFFF`, `--card: #F9FAFB`, `--primary: #1D4ED8`, `--foreground: #111827`, `--muted-foreground: #6B7280`, `--border: #E5E7EB`
- 60/30/10 distribution enforced: bg-primary appears only on the Save Deadline button (via default Button variant)
- No hardcoded color in the primary rendering path for type dots — `style={{ backgroundColor: type.color }}` pulls from the DB record as required by TYPE-06
- `registries: {}` in components.json — no third-party shadcn registry used
- Badge default variant uses `bg-primary` but Badge component is imported (installed) and not rendered anywhere in the implemented components — zero instances of accent misuse

**WARNING — Hardcoded fallback hex in DeadlinesTable:**
- `src/client/components/DeadlinesTable.tsx` line 106: `style={{ backgroundColor: type?.color ?? '#374151' }}`
- `#374151` is the "Other" type color (gray-700), hard-coded as a fallback when `type` is undefined (e.g., typeId references a deleted type). Spec requires TYPE-06: no hardcoded colors in React components beyond the seed script.
- Fix: replace `'#374151'` with a CSS variable reference or an empty/transparent value, or load the fallback from a constant shared with the seed script.

**WARNING — Destructive color value discrepancy:**
- `index.css` line 56: `--destructive: #DC2626` (red-600)
- Spec error banner description reads: "Text color: `text-destructive` (dark red, #B91C1C)" where #B91C1C is red-700
- The color table in the spec lists `#DC2626` under the Destructive row — this is the governing value and the CSS matches it. However, the spec prose contradicts itself. At runtime, error text renders at red-600 (#DC2626), not red-700 (#B91C1C). The spec's own color table wins; the prose note is wrong. The implementation is consistent with the color table but the prose discrepancy should be resolved in the spec.

---

### Pillar 4: Typography (2/4)

**PASS items:**
- Font sizes in use across custom components: `text-xs` (12px), `text-sm` (14px), `text-xl` (20px), `text-2xl` (28px) — exactly the four sizes declared in the spec
- Font weights in custom component source: `font-semibold` (600) and `font-normal` (400) — matching the spec's two-weight contract at the JSX layer
- Label overrides in DeadlineForm use `font-semibold` which supersedes label.tsx's base `font-medium` via Tailwind class merge
- TableHead overrides in DeadlinesTable use `font-semibold` which supersedes table.tsx's base `font-medium` via Tailwind class merge
- System font stack confirmed in index.css and @theme block — no Google Fonts (SAFE-09)

**BLOCKER — `button.tsx` base class applies `font-medium` (500) to all Button instances:**
- `src/client/components/ui/button.tsx` line 8: base CVA string contains `font-medium`
- The Save Deadline button (`DeadlineForm.tsx` line 222–237) has `className="w-full min-h-[44px]"` — no font weight override
- At render time, the primary CTA renders at font-weight 500, not 600 as specified
- The date picker trigger button (line 99) does override with `font-normal` — correct for that button's idle/unselected display text
- The spec explicitly states: "NO font-medium (500) anywhere" — this is a direct violation on the most prominent interactive element

**WARNING — `label.tsx` base applies `font-medium` to labels:**
- `src/client/components/ui/label.tsx` line 8: `text-sm font-medium leading-none`
- Every DeadlineForm label passes `className="text-sm font-semibold"`, which overrides `font-medium` via cn() appending — labels render correctly at 600 weight
- However, any future Label usage that forgets the `font-semibold` override will silently render at 500 weight
- The shadcn primitive base should be patched to `font-semibold` to make the correct weight the default

**WARNING — `table.tsx` TableHead applies `font-medium` as base:**
- `src/client/components/ui/table.tsx` line 76: base includes `font-medium`
- All TableHead usages in DeadlinesTable provide `font-semibold` override — currently correct
- Same latent risk as label.tsx: future columns without the override will break

---

### Pillar 5: Spacing (3/4)

**PASS items:**
- Page container: `px-4 py-12` (16px sides, 48px top) — exact spec match (App.tsx line 8)
- Form card: `p-6` (24px) — exact spec match (App.tsx line 11)
- Form-to-table gap: `mt-8` (32px) — exact spec match (App.tsx line 15)
- Form field row: `gap-4` (16px) — matches spec md token (DeadlineForm.tsx line 81)
- Form sections: `space-y-4` (16px vertical between fields) — within spec scale
- Touch target minimums: `min-h-[44px]` on date trigger, SelectTrigger, and Save button — spec-compliant (WCAG 2.5.5 exception explicitly declared)
- EmptyState: `py-20` (80px) — matches spec "80px vertical padding" requirement
- ErrorBanner: `p-3` (12px) — exact spec match
- Column widths: `w-[120px]` and `w-[180px]` in table headers — exact spec match

**WARNING — `gap-1.5` (6px) on all four label-input wrapper divs is off-scale:**
- `DeadlineForm.tsx` lines 83, 130, 150, 194: `flex flex-col gap-1.5`
- The declared spacing scale uses 4px multiples: xs=4px (gap-1), sm=8px (gap-2). The value 6px (gap-1.5) is not on the scale.
- This is the spacing between each field label and its input widget. It appears consistent (all four fields use gap-1.5), suggesting a deliberate choice, but it violates the spec contract. The nearest scale tokens are gap-1 (4px, too tight) or gap-2 (8px, correct choice).
- `mt-0.5` on AlertCircle in ErrorBanner (line 15) is also off-scale at 2px, used as a micro-alignment tweak. This is a shadcn idiom and visually necessary.

---

### Pillar 6: Experience Design (3/4)

**PASS items:**
- Table loading state: three skeleton rows with `animate-pulse bg-muted rounded h-4` — matches spec exactly (DeadlinesTable.tsx lines 47–53)
- Table error state: single spanning row "Couldn't load deadlines. Refresh the page." in `text-destructive text-sm` — exact spec match (DeadlinesTable.tsx lines 59–71)
- Table empty state: EmptyState component rendered — correct
- Form submit error: ErrorBanner renders above Save button, inside form card, only on mutation error — correct placement
- Error banner: `role="alert"` for screen reader announcement (ErrorBanner.tsx line 12)
- Error banner: manual dismiss only with × button, no auto-dismiss — correct (CRUD-02)
- Double-submit prevention: `disabled={isSubmitting}` on Save button (DeadlineForm.tsx line 224)
- `aria-busy={isSubmitting}` on Save button (DeadlineForm.tsx line 225)
- Form does NOT reset on successful save — correct per spec
- All four fields have `aria-describedby` pointing to error message id — correct (CRUD field validation)
- Type color dots carry `aria-hidden="true"` with visible text label alongside — accessible
- All form inputs have visible labels wired via `htmlFor`/`id` pairs
- `autocomplete="off"` at form level (DeadlineForm.tsx line 75)
- Keyboard navigation provided by Radix primitives

**WARNING — Save button submitting state uses `opacity-50` not spec-declared `opacity-70`:**
- `button.tsx` line 8: `disabled:opacity-50`
- Spec save button table: submitting state = `opacity-70 cursor-not-allowed`
- At 50% opacity the button is more visually suppressed than the spec intended (70%). Minor but a spec deviation.
- `cursor-not-allowed` is also absent — `button.tsx` uses `disabled:pointer-events-none` which removes cursor interaction entirely rather than showing the not-allowed cursor.

**WARNING — No top-level ErrorBoundary:**
- `main.tsx` renders `<App>` directly with no `<ErrorBoundary>` wrapper
- A runtime React error (e.g., unexpected null in component tree) will crash the entire app with a blank white screen and no user-facing message
- The spec's States Reference table does not explicitly require an ErrorBoundary, but it is standard practice for production-grade React apps. Low severity for Phase 1 since failure modes are narrow.

---

## Registry Audit

`components.json` exists with `"registries": {}`. No third-party registries declared in UI-SPEC.md or used in components.json. All shadcn components are from the official registry only. No registry safety audit required.

---

## Files Audited

- `/home/fatduck/case-calendar/src/client/App.tsx`
- `/home/fatduck/case-calendar/src/client/main.tsx`
- `/home/fatduck/case-calendar/src/client/index.css`
- `/home/fatduck/case-calendar/src/client/components/DeadlineForm.tsx`
- `/home/fatduck/case-calendar/src/client/components/DeadlinesTable.tsx`
- `/home/fatduck/case-calendar/src/client/components/ErrorBanner.tsx`
- `/home/fatduck/case-calendar/src/client/components/EmptyState.tsx`
- `/home/fatduck/case-calendar/src/client/components/ui/button.tsx`
- `/home/fatduck/case-calendar/src/client/components/ui/table.tsx`
- `/home/fatduck/case-calendar/src/client/components/ui/badge.tsx`
- `/home/fatduck/case-calendar/src/client/components/ui/label.tsx`
- `/home/fatduck/case-calendar/src/client/components/ui/input.tsx`
- `/home/fatduck/case-calendar/src/client/components/ui/select.tsx`
- `/home/fatduck/case-calendar/src/client/lib/api.ts`
- `/home/fatduck/case-calendar/components.json`
- `/home/fatduck/case-calendar/index.html`
- `/home/fatduck/case-calendar/.planning/phases/01-scaffold-save/01-UI-SPEC.md`
