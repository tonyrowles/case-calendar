---
phase: 03-list-view-filters
verified: 2026-05-23T10:30:00Z
status: human_needed
score: 5/5 must-haves verified
overrides_applied: 0
human_verification:
  - test: "Bucket color shift visual confirmation (SC-2)"
    expected: "Overdue rows show red-tinted background + thick red left border + red case-label text; Today rows show amber background + thick amber left border + amber case-label text"
    why_human: "Tailwind classes exist in DeadlineRow.tsx (bg-red-50 border-l-4 border-l-red-700 text-red-700; bg-amber-50 border-l-4 border-l-amber-500 text-amber-700) and DR1/DR2 tests verify the class strings in jsdom, but actual visual paint on a real browser requires eyes — jsdom does not render CSS"
  - test: "Bookmark + URL restore full round-trip (SC-4)"
    expected: "Navigate to /?case=Smith%20v.%20Jones&type=1&range=overdue in a real browser tab, copy the URL, open a new tab with it, confirm the FilterBar shows Case='Smith v. Jones', Types(1), Overdue selected, and the list matches"
    why_human: "useFilters URL-roundtrip is unit-tested (U1-U6 pass), but browser persistence across real tab boundaries (localStorage, history, actual BrowserRouter vs MemoryRouter) cannot be verified by grep or jsdom tests"
  - test: "Cross-tab browser title visibility (SC-5)"
    expected: "Browser tab title reads 'Case Calendar (N due today)' where N is today's deadline count — confirm it is visible in the Chrome tab strip when multiple tabs are open"
    why_human: "document.title is set correctly (T1-T4 + I5 + I5b pass in jsdom) but Chrome tab-strip rendering of the title string is a browser UI artifact not verifiable by automation"
  - test: "Filter bar + calendar event count parity (SC-3 VIEW-05 complete proof)"
    expected: "Apply a case or type filter, count the list rows, toggle to Calendar view, confirm the count of colored fc-event elements on the calendar equals the list row count"
    why_human: "App.filters.test.tsx I3 verifies the filter state is preserved across view-toggle and that filteredDeadlines is passed to CalendarView props (both proven via code reading + test), but FullCalendar does not render real DOM events in jsdom — fc-event counting requires a real browser"
  - test: "DateRangeSelect functional smoke in real browser (DRS unhandled errors)"
    expected: "Open DateRangeSelect (Date Range dropdown), change from 'This Week' to 'Overdue', confirm URL updates to ?range=overdue; change to 'This Week', confirm ?range= is removed from URL"
    why_human: "DRS2/DRS3 tests PASS assertions but generate 3 unhandled async exceptions from Radix UI's pointer-event handling in jsdom (target.hasPointerCapture is not a function). The exceptions fire post-assertion and do not fail the 174 tests, but Vitest exits 1 when run directly (npm test exits 0 via shell masking). Real browser behavior must be confirmed to ensure the component functions correctly"
---

# Phase 3: List View & Filters Verification Report

**Phase Goal:** The lawyer can switch to a date-grouped list (Overdue/Today/ThisWeek/NextWeek/Later), apply case/type/date filters, bookmark filtered URLs, and see "Case Calendar (N due today)" in the browser tab.
**Verified:** 2026-05-23T10:30:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | List groups deadlines into Overdue, Today, This Week, Next Week, Later in that order, chronological within | VERIFIED | `BUCKET_ORDER = ['overdue', 'today', 'thisWeek', 'nextWeek', 'later']` in ListView.tsx; groupByBucket sorts by `date.localeCompare || createdAt.localeCompare`; L1 test confirms ordering; 12 B-series tests green |
| 2 | Overdue red shift, Today amber shift — not only badge | VERIFIED (human paint check needed) | DeadlineRow.tsx line 29-30: `bg-red-50 border-l-4 border-l-red-700 pl-3 pr-4` (overdue), `bg-amber-50 border-l-4 border-l-amber-500 pl-3 pr-4` (today); DR1/DR2 tests verify class strings |
| 3 | Filter bar: case, types (multi), date-range preset; calendar and list both update to same matching data | VERIFIED (calendar event count needs browser) | CaseCombobox/TypeFilter/DateRangeSelect exist and are wired to useFilters + URL; App.tsx passes filteredDeadlines to both ListView and CalendarView; App.filters.test.tsx I3 proves filter state persists through view-toggle; code-level VIEW-05 proof is complete |
| 4 | URL reflects filter state; copy URL → new tab restores exact view | VERIFIED (real browser restore needs human) | useFilters reads useSearchParams and returns typed Filters; setters use functional URLSearchParams merge; clearAll writes bare URLSearchParams(); U1-U6 tests cover all URL injection clamps and default-elision |
| 5 | Tab title "Case Calendar (N due today)" visible across tabs | VERIFIED (tab strip visibility needs human) | useDocumentTitle writes document.title when N>0 and 'Case Calendar' when N=0; useDocumentTitle(deadlinesQuery.data, todayStr) called in App.tsx with unfiltered data; T1-T4 + I5 + I5b tests all pass |

**Score:** 5/5 truths verified (3 require browser smoke for complete confirmation)

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/shared/lib/buckets.ts` | classifyDeadline + groupByBucket + weekBoundaries | VERIFIED | 113 lines; exports classifyDeadline, groupByBucket, weekBoundaries; imports from ./date.js; no new Date(string) |
| `src/shared/lib/filters.ts` | applyFilters pure pipeline | VERIFIED | 92 lines; exports applyFilters; imports weekBoundaries from ./buckets.js; intersection semantics for case+typeIds+range |
| `src/client/hooks/useFilters.ts` | URL ↔ Filters state machine | VERIFIED | 79 lines; uses useSearchParams from react-router-dom; Number.isInteger clamp; VALID_RANGES clamp; default-elision for this-week |
| `src/client/hooks/useDocumentTitle.ts` | document.title side-effect | VERIFIED | 25 lines; guards undefined deadlines; filter-agnostic count |
| `src/client/components/filters/CaseCombobox.tsx` | FILT-01 case combobox | VERIFIED | Command-in-Popover; getCaseLabels via useQuery; toggle deselect; max-w-[180px] truncate |
| `src/client/components/filters/TypeFilter.tsx` | FILT-02 type multi-select | VERIFIED | Popover + Checkbox; useTypeColors().types; getColor() inline style — no hardcoded hex |
| `src/client/components/filters/DateRangeSelect.tsx` | FILT-03 date range preset | VERIFIED | shadcn Select; 5 SelectItems (overdue/today/this-week/this-month/all); default-elision via setRange |
| `src/client/components/filters/FilterBar.tsx` | Composed FilterBar shell | VERIFIED | sticky top-0 z-10; CaseCombobox + TypeFilter + DateRangeSelect; Clear only when !isDefault |
| `src/client/components/list/ListView.tsx` | Bucketed list view | VERIFIED | groupByBucket → BUCKET_ORDER; empty buckets hidden; loading/error/empty states; role="table" |
| `src/client/components/list/BucketSection.tsx` | Collapsible bucket header | VERIFIED | useState(true) isOpen; useEffect reset on deadlines.length; aria-expanded; rowgroup body |
| `src/client/components/list/DeadlineRow.tsx` | Row with bucket-aware color | VERIFIED | bg-red-50 + border-l-4 + border-l-red-700 for overdue; bg-amber-50 + border-l-4 + border-l-amber-500 for today; getColor() inline style |
| `src/client/App.tsx` | FilterBar + filter pipeline + useDocumentTitle | VERIFIED | FilterBar above view-toggle; useFilters + applyFilters + useMemo(filteredDeadlines); useDocumentTitle(deadlinesQuery.data); filteredDeadlines to both ListView and CalendarView |
| `src/client/App.filters.test.tsx` | App-level VIEW-05 integration | VERIFIED | I1-I5b pass; proves filter pipeline, FILT-05 Clear, VIEW-08 title, VIEW-05 dataset sharing |
| `src/server/routes/case-labels.ts` | GET /api/case-labels | VERIFIED | caseLabelsRouter; listDistinctCaseLabels(); structured 500 on error |
| `src/client/lib/api.ts` | getCaseLabels client helper | VERIFIED | `export async function getCaseLabels(): Promise<string[]>` |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| buckets.ts | date.ts | import | WIRED | `import { parseLocalDate, toISODateString } from './date.js'` — confirmed |
| filters.ts | buckets.ts | import weekBoundaries | WIRED | `import { weekBoundaries } from './buckets.js'` — confirmed |
| case-labels.ts | queries.ts | import listDistinctCaseLabels | WIRED | import + usage confirmed |
| index.ts | case-labels.ts | app.route('/api', caseLabelsRouter) | WIRED | 2 lines in index.ts confirmed (import + route) |
| useFilters.ts | react-router-dom | useSearchParams | WIRED | `import { useSearchParams } from 'react-router-dom'` — confirmed |
| FilterBar.tsx | useFilters.ts | hook | WIRED | `useFilters()` destructured for isDefault + clearAll |
| CaseCombobox.tsx | api.ts getCaseLabels | useQuery(['case-labels']) | WIRED | `useQuery({ queryKey: ['case-labels'], queryFn: getCaseLabels })` |
| TypeFilter.tsx | useTypeColors.ts | import types + getColor | WIRED | `useTypeColors()` called; `getColor(t.id)` inline-style |
| App.tsx | FilterBar.tsx | import + render | WIRED | `import { FilterBar }` + `<FilterBar />` in JSX — confirmed |
| App.tsx | useFilters.ts | hook | WIRED | `const { filters, clearAll, isDefault } = useFilters()` |
| App.tsx | filters.ts | import applyFilters | WIRED | `import { applyFilters } from '@/shared/lib/filters.js'`; `applyFilters(deadlinesQuery.data ?? [], filters, todayStr)` |
| ListView.tsx | buckets.ts | import groupByBucket | WIRED | `import { groupByBucket } from '@/shared/lib/buckets.js'` — confirmed |
| CalendarView.tsx | buckets.ts | import classifyDeadline | WIRED | `import { classifyDeadline } from '@/shared/lib/buckets.js'`; used in mapDeadlinesToEvents isOverdue |
| wallpaper.tsx | buckets.ts | import groupByBucket | WIRED | `import { groupByBucket } from '@/shared/lib/buckets.js'`; `groupByBucket(deadlines, todayStr).overdue` |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| ListView.tsx | deadlines prop | App.tsx via applyFilters(deadlinesQuery.data) | Yes — TanStack Query fetches from GET /api/deadlines | FLOWING |
| DeadlineRow.tsx | deadline prop | ListView via groupByBucket buckets | Yes — propagated from real data | FLOWING |
| CaseCombobox.tsx | labelsQuery.data | useQuery(['case-labels']) → GET /api/case-labels → listDistinctCaseLabels() → SQLite SELECT DISTINCT | Yes — real DB query | FLOWING |
| TypeFilter.tsx | types | useTypeColors().types → useQuery(['deadline-types']) → GET /api/deadline-types | Yes — real DB query | FLOWING |
| useDocumentTitle | deadlines param | App.tsx passes deadlinesQuery.data (unfiltered) | Yes — full dataset including completedAt null check | FLOWING |
| CalendarView.tsx | deadlinesProp | App.tsx filteredDeadlines | Yes — same pipeline as ListView | FLOWING |
| wallpaper.tsx | overdue | groupByBucket(deadlinesQuery.data).overdue | Yes — real DB-sourced deadlines | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| All 174 tests pass | `npm test` (TZ=America/Los_Angeles) | 30 files, 174 tests passed | PASS |
| SAFE-03 guard | `npm test -- tests/date-guard.test.ts` | 1/1 passed | PASS |
| buckets.ts exports present | `grep -c "export function classifyDeadline" src/shared/lib/buckets.ts` | 1 | PASS |
| groupByBucket in ListView | `grep -c "groupByBucket" src/client/components/list/ListView.tsx` | 1 | PASS |
| FilterBar in App.tsx | `grep -c "<FilterBar" src/client/App.tsx` | 1 | PASS |
| DeadlinesTable removed from App | `grep "DeadlinesTable" src/client/App.tsx` | empty — no match | PASS |
| No hardcoded hex in list/filter components | `grep -E '#[0-9A-Fa-f]{6}' src/client/components/{list,filters}/*.tsx` | empty | PASS |
| No dangerouslySetInnerHTML in list/filter | `grep -rn "dangerouslySetInnerHTML" src/client/components/{list,filters}/` | empty | PASS |
| caseLabelsRouter wired in index.ts | `grep -c "caseLabelsRouter" src/server/index.ts` | 2 (import + app.route) | PASS |
| Phase 2 CalendarView tests | `npm test -- CalendarView.test.tsx` | 22/22 passed | PASS |
| Phase 2 wallpaper tests | `npm test -- wallpaper.test.tsx` | 11/11 passed | PASS |

### Probe Execution

Step 7c: SKIPPED — No probe scripts defined for Phase 3. Phase 3 is a client UI + pure-utility phase; no `scripts/*/tests/probe-*.sh` declared in PLAN or SUMMARY.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|---------|
| VIEW-03 | 03-02, 03-04 | List groups into Overdue/Today/This Week/Next Week/Later | SATISFIED | BUCKET_ORDER in ListView.tsx; B1-B12 + L1-L6 tests |
| VIEW-04 | 03-04 | Color shift for overdue (red) + today (amber) | SATISFIED | DeadlineRow.tsx bg-red-50+border-l-4+border-l-red-700; DR1-DR2 tests; human visual check pending |
| VIEW-05 | 03-04 | Same filtered dataset to calendar and list | SATISFIED | App.tsx filteredDeadlines → both views; App.filters.test.tsx I3; fc-event count in real browser pending |
| VIEW-08 | 03-03, 03-04 | Tab title "Case Calendar (N due today)" | SATISFIED | useDocumentTitle hook; T1-T4 + I5 + I5b tests all pass |
| FILT-01 | 03-02, 03-03 | Filter by case label | SATISFIED | CaseCombobox with getCaseLabels/GET /api/case-labels; CC1-CC4 tests |
| FILT-02 | 03-03 | Filter by deadline type (multi) | SATISFIED | TypeFilter with useTypeColors().types; TF1-TF4 tests |
| FILT-03 | 03-03 | Date-range presets (5 options) | SATISFIED | DateRangeSelect with 5 SelectItems; DRS1-DRS4 tests pass; see WARNING below |
| FILT-04 | 03-03 | URL reflects filter state; bookmarkable | SATISFIED | useFilters with useSearchParams; URL injection clamps; U1-U6 tests; real browser roundtrip pending |
| FILT-05 | 03-03, 03-04 | Clear filters → default view | SATISFIED | FilterBar clearAll; I4 test passes |

**Note on REQUIREMENTS.md tracking:** The REQUIREMENTS.md checkbox list shows FILT-01..05 as `[ ]` (not checked) and status "Pending" in the tracking table, while VIEW-03/04/05/08 are `[x]` and "Complete". This appears to be an incomplete REQUIREMENTS.md update by the executor — the implementations are fully present in code and tested. This is a documentation artifact, not a functional gap.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `src/client/routes/wallpaper.tsx` | 19, 21 | Hardcoded hex `#B91C1C` for overdue status color | Info | This is the overdue *status* color (not a type color), so it does not violate TYPE-06 (which prohibits hardcoded *type* colors). The pattern is intentional — overdue gets red regardless of type. The wallpaper phase 2 tests (W6, W9) continue to pass. |
| `src/client/components/filters/DateRangeSelect.test.tsx` | DRS2-DRS4 | 3 unhandled async exceptions from `target.hasPointerCapture is not a function` | Warning | All 174 test assertions pass. The errors are post-test async cleanup side effects from Radix UI's pointer-event handling in jsdom (jsdom does not implement `hasPointerCapture`). `npm test` exits 0 (shell masks vitest exit); `vitest run` directly exits 1. This could mask future real failures in this test file. A `hasPointerCapture` polyfill in beforeAll would suppress it. |

No `TBD`, `FIXME`, or `XXX` markers found in Phase 3 source files.

### Human Verification Required

All automated checks pass (174/174 tests, SAFE-03 green, TYPE-06 hex-source clean, all artifacts substantive and wired, all key links confirmed). The following items require a real browser to complete the verification protocol:

#### 1. Bucket Color Shift Visual Paint

**Test:** Start `npm run dev`; seed deadlines spanning overdue / today / this-week. View the List tab.
**Expected:** Overdue rows show visually distinct red background + thick red left border + red case-label text. Today rows show amber background + thick amber left border + amber case-label text. Other rows show neutral background with no left border.
**Why human:** Tailwind utility classes exist in code and DR1/DR2 verify class strings in jsdom, but CSS rendering requires a real browser — jsdom does not paint pixels.

#### 2. URL Bookmark Restore

**Test:** Apply filters in the browser (e.g., select a case, select 1 type, select "Overdue" range). Copy the URL from the address bar. Open a new Chrome tab. Paste the URL and press Enter.
**Expected:** The new tab opens with FilterBar showing the same case, same type(s) selected, same range preset — and the list displays the same filtered deadlines.
**Why human:** useFilters URL-roundtrip is unit-tested (U1-U6 pass in jsdom with MemoryRouter), but real BrowserRouter + browser history + address-bar persistence across independent tabs cannot be verified without an actual browser session.

#### 3. Cross-Tab Title Visibility

**Test:** Open at least two browser tabs pointing to the app. Seed deadlines with some due today. Check the Chrome tab strip.
**Expected:** The tab shows "Case Calendar (N due today)" — the title is visible across both tabs in the strip simultaneously.
**Why human:** document.title is correctly set by useDocumentTitle (T1-T4 + I5/I5b pass), but whether Chrome renders it in the tab strip requires a real browser view.

#### 4. Calendar Event Count Parity (VIEW-05 Complete)

**Test:** In List view with all range, apply a case filter (e.g., ?case=Smith%20v.%20Jones&range=all). Count the list rows. Toggle to Calendar view.
**Expected:** The calendar shows colored event pills totaling the same count as the list rows — proving both views consume the exact same filteredDeadlines.
**Why human:** FullCalendar does not render real `.fc-event` DOM nodes in jsdom. App.filters.test.tsx I3 proves the filter state persists through view-toggle at the code/data level, but the actual fc-event rendering parity requires a real browser.

#### 5. DateRangeSelect Functional Smoke

**Test:** In a real browser, open the Date Range dropdown. Change it from "This Week" to "Overdue". Observe the URL. Change back to "This Week". Observe the URL again.
**Expected:** Selecting "Overdue" updates URL to include `?range=overdue`. Selecting "This Week" removes `?range=` from URL (default-elision). The list updates each time.
**Why human:** DRS2/DRS3 tests assert the correct URL mutations and pass their assertions, but generate 3 unhandled async exceptions from `target.hasPointerCapture is not a function` in jsdom. Real browser smoke will confirm the component functions correctly without jsdom's pointer-event limitation.

---

## Summary

All 5 success criteria are satisfied in code:

1. **SC-1 (Bucket order):** BUCKET_ORDER=['overdue','today','thisWeek','nextWeek','later'] enforced in ListView.tsx; 12 B-series + L1-L6 tests prove correct ordering, empty-bucket hiding, and chronological sort with createdAt tie-break.

2. **SC-2 (Color shift):** DeadlineRow.tsx applies `bg-red-50 border-l-4 border-l-red-700 text-red-700` for overdue and `bg-amber-50 border-l-4 border-l-amber-500 text-amber-700` for today at the class level. DR1/DR2 tests verify the class strings. Visual paint confirmation needs a browser.

3. **SC-3 (Filter bar + single dataset):** CaseCombobox + TypeFilter + DateRangeSelect are mounted in FilterBar; FilterBar is in App.tsx above the view-toggle; `applyFilters(deadlinesQuery.data, filters, todayStr)` produces `filteredDeadlines`; both `<ListView deadlines={filteredDeadlines}>` and `<CalendarView deadlines={filteredDeadlines}>` receive the same data. App.filters.test.tsx I3 proves dataset-sharing at code level. Calendar event count in real browser is the remaining proof.

4. **SC-4 (URL state):** useFilters uses useSearchParams; all setters use functional URLSearchParams merge; clearAll writes `new URLSearchParams()`; URL injection clamped (Number.isInteger + VALID_RANGES). U1-U6 unit tests cover all URL cases. Real browser tab-restoration needs human.

5. **SC-5 (Tab title):** useDocumentTitle writes `Case Calendar (N due today)` when N>0 and `Case Calendar` when N=0; called with unfiltered `deadlinesQuery.data` (filter-agnostic). T1-T4 + I5 + I5b all pass. Chrome tab strip display needs human.

**One warning item:** The Vitest suite exits 1 (via direct `vitest run`) due to 3 unhandled async exceptions from `target.hasPointerCapture is not a function` in `DateRangeSelect.test.tsx`. All 174 test assertions pass; the exceptions are Radix UI jsdom pointer-event cleanup artifacts that fire post-assertion. `npm test` exits 0 (shell masks the code). A `hasPointerCapture` jsdom polyfill would clean this up.

---

_Verified: 2026-05-23T10:30:00Z_
_Verifier: Claude (gsd-verifier)_
