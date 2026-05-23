---
phase: 3
slug: list-view-filters
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-23
---

# Phase 3 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 4.1.7 |
| **Config file** | `vitest.config.ts` (existing) |
| **Quick run command** | `npm test` |
| **Full suite command** | `cross-env TZ=America/Los_Angeles npm test` |
| **Estimated runtime** | ~20–30 seconds (Phase 2 baseline 17 test files; Phase 3 adds ~8 more) |

---

## Sampling Rate

- **After every task commit:** `npm test`
- **After every plan wave:** `cross-env TZ=America/Los_Angeles npm test`
- **Phase gate:** Full suite green
- **Max feedback latency:** ~30s

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 03-01-01 | 01 | 0 | VIEW-03, VIEW-04 | — | buckets.test.ts stub: classifyDeadline + weekBoundaries + groupByBucket — DST 2026-03-08 + 2026-11-01 round trips | unit | `npm test -- src/shared/lib/buckets.test.ts` | ❌ W0 | ⬜ pending |
| 03-01-02 | 01 | 0 | FILT-01, FILT-02, FILT-03 | URL injection | filters.test.ts stub: applyFilters intersection (case AND type AND range); type-id clamping | unit | `npm test -- src/shared/lib/filters.test.ts` | ❌ W0 | ⬜ pending |
| 03-01-03 | 01 | 0 | FILT-04 | URL injection | useFilters.test.ts stub: URL roundtrip; default-elision (this-week ⇒ no `?range=`) | unit | `npm test -- src/client/hooks/useFilters.test.ts` | ❌ W0 | ⬜ pending |
| 03-01-04 | 01 | 0 | VIEW-08 | — | useDocumentTitle.test.ts stub: "Case Calendar (3 due today)" / "Case Calendar" when N=0 | unit | `npm test -- src/client/hooks/useDocumentTitle.test.ts` | ❌ W0 | ⬜ pending |
| 03-01-05 | 01 | 0 | VIEW-03/04, VIEW-05, FILT-05 | — | ListView/DeadlineRow/FilterBar/CaseCombobox/TypeFilter/DateRangeSelect test stubs | unit | `npm test -- src/client/components/{list,filters}/*.test.tsx` | ❌ W0 | ⬜ pending |
| 03-01-06 | 01 | 0 | — (route) | — | case-labels.test.ts stub: GET /api/case-labels returns sorted distinct labels | unit (Hono) | `npm test -- src/server/routes/case-labels.test.ts` | ❌ W0 | ⬜ pending |
| 03-02-01 | 02 | 1 | VIEW-03 / VIEW-04 | — | buckets.ts live: classifyDeadline + groupByBucket return correct bucket for each test fixture; weekBoundaries returns Sun-Sat windows | unit | `npm test -- src/shared/lib/buckets.test.ts` | (covered by W0) | ⬜ pending |
| 03-02-02 | 02 | 1 | FILT-01..03 | URL injection | filters.ts live: applyFilters intersects correctly; range presets compute correct date windows | unit | `npm test -- src/shared/lib/filters.test.ts` | (covered by W0) | ⬜ pending |
| 03-02-03 | 02 | 1 | (route) | DB read error → 500 | GET /api/case-labels live; returns string[]; empty labels excluded; DB error returns structured 500 | unit (Hono) | `npm test -- src/server/routes/case-labels.test.ts` | (covered by W0) | ⬜ pending |
| 03-03-01 | 03 | 2 | FILT-04 | URL injection | useFilters live: round-trip URL; default-elision; setter merging | unit | `npm test -- src/client/hooks/useFilters.test.ts` | (covered by W0) | ⬜ pending |
| 03-03-02 | 03 | 2 | VIEW-08 | — | useDocumentTitle live; resets to "Case Calendar" when count=0 | unit | `npm test -- src/client/hooks/useDocumentTitle.test.ts` | (covered by W0) | ⬜ pending |
| 03-03-03 | 03 | 2 | FILT-01..03, FILT-05 | URL injection | FilterBar + CaseCombobox + TypeFilter + DateRangeSelect: write URL params on user action; Clear removes all params; conditional render | unit (DOM) | `npm test -- src/client/components/filters/` | (covered by W0) | ⬜ pending |
| 03-04-01 | 04 | 3 | VIEW-03, VIEW-04 | — | ListView/BucketSection/DeadlineRow live: bucket ordering, hidden empty buckets, color shift on overdue/today rows | unit (DOM) | `npm test -- src/client/components/list/` | (covered by W0) | ⬜ pending |
| 03-04-02 | 04 | 3 | VIEW-05 | — | App-level integration: changing FilterBar values updates BOTH calendar event count and list row count (same dataset) | unit (App integration) | `npm test -- src/client/App.filters.test.tsx` | ❌ W3 | ⬜ pending |
| 03-04-03 | 04 | 3 | (refactor) | — | CalendarView.tsx and wallpaper.tsx use classifyDeadline; existing Phase 2 tests still pass (no regressions) | regression | `cross-env TZ=America/Los_Angeles npm test` | (existing tests) | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `src/shared/lib/buckets.test.ts` — stubs for VIEW-03/04 (classifyDeadline + DST coverage)
- [ ] `src/shared/lib/filters.test.ts` — stubs for FILT-01..03 (applyFilters)
- [ ] `src/client/hooks/useFilters.test.ts` — stubs for FILT-04 (URL ↔ Filters)
- [ ] `src/client/hooks/useDocumentTitle.test.ts` — stubs for VIEW-08
- [ ] `src/client/components/list/ListView.test.tsx` — stubs for VIEW-03/05
- [ ] `src/client/components/list/DeadlineRow.test.tsx` — stubs for VIEW-04
- [ ] `src/client/components/list/BucketSection.test.tsx` — stubs for VIEW-03 (collapse/empty hiding)
- [ ] `src/client/components/filters/FilterBar.test.tsx` — stubs for FILT-05 (Clear conditional)
- [ ] `src/client/components/filters/CaseCombobox.test.tsx` — stubs for FILT-01
- [ ] `src/client/components/filters/TypeFilter.test.tsx` — stubs for FILT-02
- [ ] `src/client/components/filters/DateRangeSelect.test.tsx` — stubs for FILT-03
- [ ] `src/server/routes/case-labels.test.ts` — stubs for /api/case-labels

---

## Nyquist Compliance

| Check | Pass? |
|-------|-------|
| Every requirement (`phase_req_ids`) has at least one row in the verification map | ✅ |
| Every row has an automated command | ✅ |
| Every row links to a concrete test file path | ✅ |
| Wave 0 stubs exist for every requirement before Wave 1 implementation | ✅ (Plan 01 creates them) |
| All threats from RESEARCH.md Security Domain have a referenced test or mitigation | ✅ (URL injection clamped in `useFilters` + applyFilters tests) |

Status flips to `nyquist_compliant: true` once Wave 0 stubs are on disk.
