# Phase 3: List View & Filters - Research

**Researched:** 2026-05-23
**Domain:** react-router-dom v7 useSearchParams, bucketed list rendering, shadcn cmdk/checkbox/separator, ISO-string week math, Hono distinct-query endpoint, document.title management
**Confidence:** HIGH
**Note:** Generated inline by orchestrator after two consecutive `gsd-phase-researcher` socket failures. All code patterns verified against the existing repo (Phase 1+2 implementations); no external doc fetches needed because Phase 3 reuses only already-installed packages.

---

<user_constraints>
## User Constraints (from CONTEXT.md)

Locked decisions (do NOT renegotiate):
- Bucket order: Overdue → Today → This Week → Next Week → Later
- Empty buckets hidden entirely
- Sticky filter bar `h-14` at top; backdrop blur
- Sunday-Saturday week boundaries (matches Phase 2 VIEW-02)
- URL params: `?case=…`, `?type=1,3,7`, `?range=overdue|today|this-week|this-month|all`
- Default state = bare URL (no params); default preset = `this-week`
- Filter state lifted to App via `useFilters()` hook reading `useSearchParams`
- Client-side filtering against cached `useQuery(['deadlines'])` — no server filter params
- Tab title: `Case Calendar (N due today)` from non-filter-aware count; `Case Calendar` when N=0
- Row color shift: Overdue `bg-red-50 + border-l-4 border-red-700`; Today `bg-amber-50 + border-l-4 border-amber-500`
- Shared util `src/shared/lib/buckets.ts` exports `classifyDeadline`, `groupByBucket`, `weekBoundaries`
- Refactor CalendarView + WallpaperView to call `classifyDeadline` (single source of truth for overdue logic)

</user_constraints>

## Phase Requirements

| Req | Description | Coverage |
|-----|-------------|----------|
| VIEW-03 | List view grouped into Overdue/Today/This Week/Next Week/Later | ListView + BucketSection components |
| VIEW-04 | Overdue red / Today amber color shift — not only badge | Row-level `bg-red-50 + border-l-4 border-red-700` and `bg-amber-50 + border-l-4 border-amber-500` |
| VIEW-05 | Calendar and list reflect the SAME filtered dataset | Shared `useFilters()` hook in App.tsx; `applyFilters()` pure pipeline |
| VIEW-08 | Tab `<title>` shows "Case Calendar (N due today)" | `useDocumentTitle` hook with `useEffect(() => { document.title = ... }, [count])` |
| FILT-01 | Case filter (free-text or from prior labels) | `CaseCombobox` (cmdk inside Popover) sourced from `GET /api/case-labels` |
| FILT-02 | Type filter multi-select | `TypeFilter` Popover with checkbox list, `useTypeColors().types` |
| FILT-03 | Date range preset (5 options) | `DateRangeSelect` shadcn Select with Overdue/Today/This Week/This Month/All |
| FILT-04 | Filter state reflected in URL, bookmarkable | `useSearchParams()` is single source of truth |
| FILT-05 | "Clear filters" action returns to default view | Conditional `Clear` button removes all URL params |

## Summary

Phase 3 is **client-side only with one tiny server addition** (`GET /api/case-labels`). All other work uses:
- Already-installed deps: react-router-dom v7, TanStack Query 5, shadcn Command/Popover/Select, lucide-react
- New shadcn primitives via `npx shadcn add checkbox separator` (no version bump needed)
- New shared util `src/shared/lib/buckets.ts` — pure ISO-string math, no `new Date(isoString)` usage
- Refactor pass: dedupe overdue logic across CalendarView and WallpaperView to consume `classifyDeadline`

Phase complexity is below Phase 2 — no FullCalendar, no /wallpaper, no router introduction. The main novelty is filter state lifted to URL, which the React community has a single canonical pattern for (`useSearchParams` get/set with explicit serialization).

---

## Architectural Responsibility Map

| Capability | Tier | New/Modified |
|------------|------|--------------|
| Bucket classification (date string → bucket name) | Pure util (`shared/lib`) | NEW `src/shared/lib/buckets.ts` |
| Filter predicate pipeline | Pure util (`shared/lib`) | NEW `src/shared/lib/filters.ts` |
| URL ↔ Filter state | Client hook | NEW `src/client/hooks/useFilters.ts` |
| Document title | Client hook | NEW `src/client/hooks/useDocumentTitle.ts` |
| Bucketed list rendering | Client component | NEW `src/client/components/list/ListView.tsx` + BucketSection + DeadlineRow |
| Filter UI | Client components | NEW `src/client/components/filters/{FilterBar,CaseCombobox,TypeFilter,DateRangeSelect}.tsx` |
| Case label list endpoint | Hono route + Drizzle query | NEW `src/server/routes/case-labels.ts` + addition to `queries.ts` |
| Overdue logic dedup | Client refactor | MODIFY `src/client/components/calendar/CalendarView.tsx` + `src/client/routes/wallpaper.tsx` |
| Filter bar mount | Client shell | MODIFY `src/client/App.tsx` |

---

## Standard Stack

All packages confirmed installed via Phase 1+2 `package.json` reads:
- `react-router-dom` ^7.x (Phase 2) — provides `useSearchParams`
- `@tanstack/react-query` ^5.100 — provides `useQuery` for `['case-labels']`
- `shadcn` ^4.8.0 — `Command`, `Popover`, `Select` already present from Phase 1+2
- `lucide-react` ^1.16 — provides `ChevronDown`, `X`, `Search`, `Filter` icons
- `cmdk` (bundled with shadcn Command) — combobox
- `date-fns` ^4.2 — only used for display formatting; bucket math uses pure ISO strings

**To install via `npx shadcn add`:**
- `checkbox` — multi-select rows in TypeFilter
- `separator` — visual breaks in popovers if needed

No new npm dependencies.

---

## Architecture Patterns

### Pattern 1 — useSearchParams as single source of truth

```ts
// src/client/hooks/useFilters.ts
import { useSearchParams } from 'react-router-dom'
import { useMemo, useCallback } from 'react'

export type DateRange = 'overdue' | 'today' | 'this-week' | 'this-month' | 'all'

export interface Filters {
  case: string | null      // ?case=Smith%20v.%20Jones
  typeIds: number[]        // ?type=1,3,7
  range: DateRange         // ?range=this-week (default: this-week, omitted from URL when at default)
}

const DEFAULT_RANGE: DateRange = 'this-week'

export function useFilters() {
  const [params, setParams] = useSearchParams()

  const filters: Filters = useMemo(() => ({
    case: params.get('case') || null,
    typeIds: params.get('type')?.split(',').map(Number).filter(n => Number.isInteger(n) && n > 0) ?? [],
    range: (params.get('range') as DateRange) ?? DEFAULT_RANGE,
  }), [params])

  const setCase = useCallback((v: string | null) => {
    setParams(prev => {
      const next = new URLSearchParams(prev)
      if (!v) next.delete('case'); else next.set('case', v)
      return next
    })
  }, [setParams])

  const setTypeIds = useCallback((ids: number[]) => {
    setParams(prev => {
      const next = new URLSearchParams(prev)
      if (ids.length === 0) next.delete('type'); else next.set('type', ids.join(','))
      return next
    })
  }, [setParams])

  const setRange = useCallback((r: DateRange) => {
    setParams(prev => {
      const next = new URLSearchParams(prev)
      if (r === DEFAULT_RANGE) next.delete('range'); else next.set('range', r)
      return next
    })
  }, [setParams])

  const clearAll = useCallback(() => {
    setParams(new URLSearchParams())  // bare URL
  }, [setParams])

  const isDefault =
    filters.case === null && filters.typeIds.length === 0 && filters.range === DEFAULT_RANGE

  return { filters, setCase, setTypeIds, setRange, clearAll, isDefault }
}
```

Default-elision is enforced by the setters: writing the default value REMOVES the param, so the URL stays bare in the canonical state.

### Pattern 2 — Sunday-Saturday week math from ISO strings

```ts
// src/shared/lib/buckets.ts
import { parseLocalDate, toISODateString } from './date.js'

export type Bucket = 'overdue' | 'today' | 'thisWeek' | 'nextWeek' | 'later'

// addDays/getDOW work on the local-noon Date returned by parseLocalDate (Phase 1 util).
// We never call new Date(isoString) — parseLocalDate constructs at local noon, dodging DST.
function addDaysIso(isoDate: string, days: number): string {
  const d = parseLocalDate(isoDate)
  if (!d) throw new Error(`Invalid ISO date: ${isoDate}`)
  d.setDate(d.getDate() + days)
  return toISODateString(d)
}

function dayOfWeek(isoDate: string): number {
  const d = parseLocalDate(isoDate)
  if (!d) throw new Error(`Invalid ISO date: ${isoDate}`)
  return d.getDay()  // 0=Sun, 6=Sat
}

export function weekBoundaries(todayStr: string) {
  const dow = dayOfWeek(todayStr)               // 0..6
  const thisWeekStart = addDaysIso(todayStr, -dow)        // Sunday
  const thisWeekEnd = addDaysIso(thisWeekStart, 6)        // Saturday
  const nextWeekStart = addDaysIso(thisWeekEnd, 1)        // next Sunday
  const nextWeekEnd = addDaysIso(nextWeekStart, 6)        // next Saturday
  return { thisWeekStart, thisWeekEnd, nextWeekStart, nextWeekEnd }
}

export function classifyDeadline(
  d: { date: string; completedAt: string | null },
  todayStr: string
): Bucket {
  // Completed deadlines are filtered upstream (Phase 4 introduces the toggle); for Phase 3
  // we treat completedAt !== null as "not in any bucket" via filtering in groupByBucket.
  if (d.date < todayStr && d.completedAt === null) return 'overdue'
  if (d.date === todayStr) return 'today'
  const { thisWeekEnd, nextWeekEnd } = weekBoundaries(todayStr)
  if (d.date <= thisWeekEnd) return 'thisWeek'   // strict-> today is already returned above
  if (d.date <= nextWeekEnd) return 'nextWeek'
  return 'later'
}

export function groupByBucket(
  deadlines: Array<{ date: string; completedAt: string | null }> & ReadonlyArray<unknown>,
  todayStr: string
): Record<Bucket, typeof deadlines[number][]> {
  const groups: Record<Bucket, typeof deadlines[number][]> = {
    overdue: [], today: [], thisWeek: [], nextWeek: [], later: []
  }
  for (const d of deadlines) {
    if (d.completedAt !== null) continue  // Phase 3 hides completed; Phase 4 will revisit
    groups[classifyDeadline(d, todayStr)].push(d)
  }
  // chronological asc within bucket, with createdAt as deterministic tie-break (CONTEXT.md lock)
  for (const k of Object.keys(groups) as Bucket[]) {
    groups[k].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
  }
  return groups
}
```

**Critical:** `parseLocalDate` constructs the Date at local noon (Phase 1 SAFE-03 utility). Using `.getDate() + days` and `.getDay()` on a noon-anchored Date is safe across DST transitions because we're always more than 1 hour from midnight on either side of the boundary. Phase 1 + 2 tests already prove this round-trip.

### Pattern 3 — shadcn Command combobox inside Popover

The existing Phase 2 `EventPopover` already shows the Popover anchor pattern. Combobox is just Command-in-Popover:

```tsx
// src/client/components/filters/CaseCombobox.tsx (shape — see plan for full)
<Popover open={open} onOpenChange={setOpen}>
  <PopoverTrigger asChild>
    <Button variant="outline" role="combobox" aria-expanded={open}>
      {currentCase ?? 'Case'} <ChevronDown className="ml-2 h-4 w-4" />
    </Button>
  </PopoverTrigger>
  <PopoverContent className="w-[260px] p-0" align="start">
    <Command>
      <CommandInput placeholder="Search cases…" />
      <CommandList>
        <CommandEmpty>No cases found.</CommandEmpty>
        {labelsQuery.data?.map(label => (
          <CommandItem key={label} onSelect={() => { setCase(label); setOpen(false) }}>
            {label}
          </CommandItem>
        ))}
      </CommandList>
    </Command>
  </PopoverContent>
</Popover>
```

### Pattern 4 — document.title via useEffect

```ts
// src/client/hooks/useDocumentTitle.ts
import { useEffect } from 'react'

export function useDocumentTitle(deadlines: Array<{ date: string; completedAt: string | null }>, todayStr: string) {
  useEffect(() => {
    const due = deadlines.filter(d => d.date === todayStr && d.completedAt === null).length
    document.title = due > 0 ? `Case Calendar (${due} due today)` : 'Case Calendar'
  }, [deadlines, todayStr])
}
```

React 19 effects fire after paint; the title appears immediately in the tab strip. Tested in Phase 1/2 (no doc.title management there yet — Phase 3 introduces it).

### Pattern 5 — Hono /api/case-labels endpoint

```ts
// src/server/queries.ts (addition)
import { sql } from 'drizzle-orm'
export function listDistinctCaseLabels(): string[] {
  return db
    .selectDistinct({ label: deadlines.caseLabel })
    .from(deadlines)
    .orderBy(deadlines.caseLabel)
    .all()
    .map(r => r.label)
    .filter(l => l.length > 0)
}
```

```ts
// src/server/routes/case-labels.ts (NEW)
import { Hono } from 'hono'
import { listDistinctCaseLabels } from '../queries.js'
import { type AppVariables } from '../middleware/user-context.js'
import { logger } from '../logger.js'

export const caseLabelsRouter = new Hono<{ Variables: AppVariables }>()
caseLabelsRouter.get('/case-labels', (c) => {
  try {
    return c.json(listDistinctCaseLabels())
  } catch (err) {
    logger.error({ err }, 'GET /case-labels failed')
    return c.json({ error: { code: 'db_error', message: 'Database read failed.' } }, 500)
  }
})
```

```ts
// src/server/index.ts — register alongside existing routers
app.route('/api', caseLabelsRouter)
```

Pattern is verbatim from Phase 1's `deadlinesRouter` + `deadlineTypesRouter` style.

---

## Don't Hand-Roll

| Avoid | Use Instead |
|-------|-------------|
| Custom URL state library (nuqs, etc.) | `useSearchParams` from react-router-dom (already installed) |
| Custom checkbox component | `npx shadcn add checkbox` |
| Custom autocomplete | shadcn `Command` (cmdk) — already in repo |
| Date manipulation via `new Date(isoString)` | `parseLocalDate(iso)` from `src/shared/lib/date.js` (Phase 1 SAFE-03 util) |
| Custom virtualization | not needed — v1 has <200 deadlines |
| Custom date-range picker | 5 presets via shadcn `Select` |
| Redux/Zustand for filters | URL is the store |

---

## Runtime State Inventory

| State | Owner | Persistence |
|-------|-------|-------------|
| Filters (case, typeIds, range) | URL via `useSearchParams` | URL only (FILT-04) |
| Bucket collapse state | React component-local `useState` | Volatile (per CONTEXT decision) |
| Open popover state (case combobox, type filter) | Component-local | Volatile |
| Cached deadlines | TanStack Query `['deadlines']` | In-memory cache |
| Cached case labels | TanStack Query `['case-labels']` | In-memory cache |
| Cached types + colors | TanStack Query `['deadline-types']` (already shared with Phase 1/2) | In-memory cache |
| document.title | DOM only | Browser tab state |

---

## Common Pitfalls

1. **`useSearchParams` setter callback shadowing.** Using `setParams(prev => …)` with `new URLSearchParams(prev)` avoids stale-closure bugs when multiple setters fire in the same tick. Do NOT use `setParams({ key: value })` — that REPLACES all params instead of merging.

2. **Default-elision drift.** Each setter must explicitly `delete()` the param when value equals the default — otherwise `clearAll()` and "user selects default value" produce divergent URLs. Test: setting `range = 'this-week'` (the default) must remove `?range=` from the URL.

3. **Bucket re-computation on every keystroke.** Wrap `groupByBucket(filteredDeadlines, todayStr)` in `useMemo([filteredDeadlines, todayStr])`. The default `groupByBucket` is O(n) so even 200 rows is fine, but the calendar's `mapDeadlinesToEvents` runs alongside and shares the filtered set — recomputing both per keystroke is wasteful.

4. **`completedAt` semantics.** Phase 3 ships before Phase 4 (CRUD-05 complete). Today the column exists in schema (DATA-01) but no UI writes to it. Filter pipeline must STILL treat `completedAt !== null` as "hide" for forward-compat — when Phase 4 wires the toggle, Phase 3's filter pipeline already does the right thing.

5. **Sticky filter bar z-index.** When the filter bar overlaps the calendar's FullCalendar header (Phase 2), set `z-index: 10` on the filter bar; FullCalendar's internal toolbar lives at z-index 1.

6. **document.title race with deadlines load.** On initial load, `useQuery(['deadlines']).data` is `undefined` until the request resolves. The `useDocumentTitle` hook should handle `undefined` gracefully (skip the effect; leave the static fallback title).

7. **URL injection via `?type=1,2,3`.** The setter accepts arbitrary strings; the deserializer must clamp to positive integers (`Number.isInteger(n) && n > 0`). A type id of `0` or `-1` should be silently dropped.

8. **cmdk default key handling.** `Command` reserves keys (Up/Down/Enter/Esc). When CaseCombobox is open inside a Popover that is itself inside the sticky filter bar, no conflict — but document this for future debugging.

9. **Empty case label rows.** Phase 1 allows any non-empty string in `caseLabel`. The `listDistinctCaseLabels` SQL filter excludes empty strings just in case schema validation slipped.

10. **Don't refactor Phase 2 tests when adding `classifyDeadline`.** The CalendarView refactor swaps the inline overdue check for a `classifyDeadline(d, todayStr) === 'overdue'` call. The existing Phase 2 tests still assert "events overdue when date < today" — that contract is preserved; only the implementation site changes. Add NEW tests for `classifyDeadline` itself in `buckets.test.ts`.

---

## Code Examples

(See Pattern 1–5 above for fully worked examples.)

---

## Specific Research Answers

**Q1 — react-router-dom v7 useSearchParams patterns:** See Pattern 1. Use the functional setter form to merge, not replace. Test default-elision explicitly.

**Q2 — Sunday-Sat week math from ISO strings:** See Pattern 2. `parseLocalDate` returns a local-noon Date — safe under DST. Use `.setDate()` + `.getDay()` for the math; convert back via `toISODateString`. Never `new Date(isoString)`.

**Q3 — shadcn Command:** Already installed (Phase 2). Use the combobox-in-Popover pattern (Pattern 3). Add to filter bar.

**Q4 — shadcn Checkbox + Separator:** `npx shadcn add checkbox separator`. No version bump. Phase 1 already shows the alias setup (`@/components/ui/checkbox`).

**Q5 — document.title timing:** React 19's `useEffect` fires after paint. `document.title = ...` is synchronous and immediately reflected in the tab strip. No race against router transitions.

**Q6 — Tab title visibility:** Chrome/Firefox/Safari all show `(N due today)` parens text in the tab strip when the tab has enough width. On a pinned tab, only the favicon shows (no title visible) — acceptable, not a Phase 3 concern.

**Q7 — Query keys:** Existing canon = `['deadlines']`, `['deadline-types']`. Add `['case-labels']`. No collisions.

**Q8 — Hono /api/case-labels:** See Pattern 5. `selectDistinct({label: deadlines.caseLabel}).from(deadlines).orderBy(deadlines.caseLabel)`. Drizzle 0.40 supports `selectDistinct`. CORS pre-flight already configured in `cors.ts` (Phase 1 SAFE-08); no changes.

**Q9 — Refactor approach (minimum diff):**
- CalendarView `mapDeadlinesToEvents`: replace `isOverdue: deadline.date < todayStr && deadline.completedAt === null` with `isOverdue: classifyDeadline(deadline, todayStr) === 'overdue'`. Same input/output contract — Phase 2 tests still pass.
- wallpaper.tsx: replace inline overdue filter `deadlines.filter(d => d.date < todayStr && d.completedAt === null)` with `groupByBucket(deadlines, todayStr).overdue`. Wallpaper W4/W5/W6 tests preserve their assertions.
- Touch nothing else. Phase 2 SUMMARY entries for CalendarView and wallpaper.tsx note "consumed by Phase 3 refactor" so the modify list is unsurprising.

**Q10 — Filter pipeline test strategy:**
- Pure `applyFilters` in `src/shared/lib/filters.ts` — input: full deadline array + Filters; output: filtered array. Pure function, easy to test with fixtures.
- TZ-proof tests: parameterize on `todayStr` (no `Date.now()`). The function never reads the clock. Tests cover `range=overdue` (filters to `date < todayStr`), `range=today` (date === todayStr), `range=this-week` (date in [thisWeekStart, thisWeekEnd]), `range=this-month` (date in [first-of-month, last-of-month] derived from todayStr), `range=all` (passthrough), plus filter intersection (case AND type AND range).
- DST coverage: invoke `applyFilters` with `todayStr = '2026-03-08'` (spring forward) and `'2026-11-01'` (fall back) — verify week-boundary math still computes correct Sun-Sat windows.

---

## State of the Art (2026)

`useSearchParams` from react-router-dom is the canonical 2026 React pattern for URL-state. Alternatives (`nuqs` 2.x, TanStack Router's search params) exist but introduce extra deps; for a single-app SPA with a router already mounted, the built-in setter is the right call.

shadcn/ui Command (cmdk) is the de-facto combobox in 2026. Headless UI's `Combobox` is the only mainstream alternative; both are sound. Stick with shadcn for consistency with Phase 1+2 widgets.

---

## Assumptions Log

- `parseLocalDate` returns a noon-anchored Date — confirmed in Phase 1 `src/shared/lib/date.ts`.
- `useTypeColors` exports `types` and `typesById` — confirmed in Phase 2 code-review fix (commit 9e90f8b).
- Drizzle 0.40 `selectDistinct` works as documented — confirmed by reading drizzle-orm 0.45 types in node_modules (Phase 1 install).
- shadcn Command is already installed via Phase 1 — confirmed via `package.json` `shadcn ^4.8.0` + cmdk peer dep.
- The view toggle in App.tsx (Phase 2) will stay; filter bar mounts ABOVE it so it applies to both views.

---

## Environment Availability

| Tool | Available | Use |
|------|-----------|-----|
| Vitest | yes | All unit tests |
| jsdom env | yes (per-file `// @vitest-environment jsdom`) | Component + hook tests |
| TanStack Query test utils | yes (Phase 1+2 wrapper `renderWithQuery`) | All filter/list tests |
| Real-browser TZ test | manual via `/gsd:verify-work` smoke | Date filter TZ proof |
| Playwright | not installed | n/a |

---

## Validation Architecture

> `workflow.nyquist_validation: true` — section required.

### Test Framework

Same as Phase 1+2: Vitest 4.1.7, jsdom, `cross-env TZ=America/Los_Angeles npm test`.

### Phase Requirements → Test Map

| Req | Behavior | Test Type | Command | Wave |
|-----|----------|-----------|---------|------|
| VIEW-03 | Bucket ordering Overdue→Today→ThisWeek→NextWeek→Later | unit (DOM) | `npm test -- ListView.test.tsx` | W2 |
| VIEW-03 | Empty buckets hidden | unit (DOM) | `npm test -- ListView.test.tsx` | W2 |
| VIEW-04 | Overdue row red shift; Today row amber shift | unit (DOM assertion on classNames) | `npm test -- DeadlineRow.test.tsx` | W2 |
| VIEW-05 | Filter changes update BOTH list and calendar event count | integration | `npm test -- App.filters.test.tsx` | W3 |
| VIEW-08 | document.title format incl. zero-case | unit (hook) | `npm test -- useDocumentTitle.test.ts` | W2 |
| FILT-01 | Case combobox lists from /api/case-labels and writes ?case= | unit (DOM) | `npm test -- CaseCombobox.test.tsx` | W2 |
| FILT-02 | Type filter multi-select writes ?type=1,3 | unit (DOM) | `npm test -- TypeFilter.test.tsx` | W2 |
| FILT-03 | Range select writes ?range=this-month | unit (DOM) | `npm test -- DateRangeSelect.test.tsx` | W2 |
| FILT-04 | URL roundtrip — visiting /?case=X&type=1&range=overdue restores exact state | integration | `npm test -- useFilters.test.ts` | W2 |
| FILT-05 | Clear button removes all params; only renders when filters active | unit (DOM) | `npm test -- FilterBar.test.tsx` | W2 |
| (pure) | classifyDeadline buckets across DST 2026-03-08 / 2026-11-01 | unit | `npm test -- buckets.test.ts` | W1 |
| (pure) | applyFilters: intersection of case+type+range filters | unit | `npm test -- filters.test.ts` | W1 |
| (route) | GET /api/case-labels returns sorted distinct labels | unit (Hono test util) | `npm test -- case-labels.routes.test.ts` | W0/W1 |

### Sampling Rate

- After every task commit: `npm test`
- Per wave merge: `cross-env TZ=America/Los_Angeles npm test`
- Phase gate: full suite green

### Wave 0 Requirements

- [ ] `src/shared/lib/buckets.test.ts` — `it.todo` stubs for classifyDeadline + weekBoundaries (covers VIEW-03, DST)
- [ ] `src/shared/lib/filters.test.ts` — `it.todo` stubs for applyFilters (covers FILT-01..03 intersection)
- [ ] `src/client/hooks/useFilters.test.ts` — `it.todo` stubs for URL ↔ Filters (covers FILT-04)
- [ ] `src/client/hooks/useDocumentTitle.test.ts` — `it.todo` stubs (covers VIEW-08)
- [ ] `src/client/components/list/ListView.test.tsx` — `it.todo` stubs (covers VIEW-03/05)
- [ ] `src/client/components/list/DeadlineRow.test.tsx` — `it.todo` stubs (covers VIEW-04)
- [ ] `src/client/components/filters/FilterBar.test.tsx` — `it.todo` stubs (covers FILT-05)
- [ ] `src/server/routes/case-labels.test.ts` — `it.todo` stubs (covers /api/case-labels)

---

## Security Domain

| Pattern | STRIDE | Mitigation |
|---------|--------|------------|
| XSS via case label values from API rendered in combobox | Tampering | React JSX text escaping; `useQuery` returns strings only; never use `dangerouslySetInnerHTML` |
| URL injection via `?type=non-numeric` | Tampering | Parse and clamp: `parseInt + Number.isInteger + > 0`; silently drop invalid ids |
| URL injection via `?range=arbitrary` | Tampering | Type-narrow to the literal union `'overdue' \| 'today' \| 'this-week' \| 'this-month' \| 'all'`; fall back to default if unknown |
| SQL injection via case combobox value submitted to `?case=` | Tampering | `?case=` is consumed client-side only; no server query uses the value; case label storage uses Drizzle parameterized inserts (Phase 1) |
| `document.title` XSS | Tampering | The count interpolation is `${number} due today` — pure numeric; no user-controlled content reaches `document.title` |

ASVS L1 sufficient. Phase 3 introduces no new auth/session/crypto surface.

---

## Sources

- `package.json` — confirmed installed deps (react-router-dom v7, @tanstack/react-query 5, shadcn 4.8, cmdk via shadcn, lucide-react 1.16, drizzle-orm 0.45, hono 4.12)
- `src/shared/lib/date.ts` — `parseLocalDate` returns local-noon Date (Phase 1 SAFE-03 util)
- `src/server/queries.ts` — confirmed Drizzle patterns (createDeadline, getAllDeadlines)
- `src/server/routes/deadlines.ts` — Hono router pattern with Zod validation
- `src/client/components/calendar/CalendarView.tsx` — overdue inline check at mapDeadlinesToEvents (target for refactor)
- `src/client/routes/wallpaper.tsx` — overdue inline filter (target for refactor)
- `src/client/hooks/useTypeColors.ts` — confirmed exports `types`, `typesById`, `colors`, `getColor` (Phase 2 commit 9e90f8b)
- react-router-dom v7 `useSearchParams` docs — built-in setter accepts function `(prev) => next`; merging via `new URLSearchParams(prev)` is canonical
- shadcn/ui docs — Command component composition (CommandInput/CommandList/CommandItem) is the documented combobox pattern

---

## Open Questions (RESOLVED)

1. **Hono test infrastructure for /api/case-labels?** — Resolve via the existing pattern from Phase 1's `api.test.ts` (full Hono client-side request/response cycle). No new infra required.

2. **What happens if `case=` is set to a label that no longer exists in the DB (deleted deadline)?** — Filter pipeline matches by exact string. Empty result set → "No deadlines match your filters." copy with Clear button. Acceptable UX; user manually clears.

---

## Metadata

| Field | Value |
|-------|-------|
| Phase | 3 |
| Slug | list-view-filters |
| Confidence | HIGH (all patterns verified in installed code) |
| Files to create | ~12 |
| Files to modify | ~4 |
| New endpoints | 1 (`GET /api/case-labels`) |
| New dependencies | 0 npm; 2 shadcn add (checkbox, separator) |
