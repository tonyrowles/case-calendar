---
phase: 2
slug: calendar-view
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-22
---

# Phase 2 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 4.1.7 |
| **Config file** | `vitest.config.ts` (exists; `src/**/*.test.{ts,tsx}` glob; jsdom env via per-file `// @vitest-environment jsdom`) |
| **Quick run command** | `npm test` |
| **Full suite command** | `cross-env TZ=America/Los_Angeles npm test` |
| **Estimated runtime** | ~15–25 seconds |

---

## Sampling Rate

- **After every task commit:** Run `npm test`
- **After every plan wave:** Run `cross-env TZ=America/Los_Angeles npm test`
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** ~25 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 02-01-01 | 01 | 0 | SAFE-03 | — | Narrow `new Date(...)` grep guard to string-arg forms only; calendar/wallpaper code passes | static grep | `npm test -- tests/date-guard.test.ts` | ✅ exists — needs update | ⬜ pending |
| 02-01-02 | 01 | 0 | VIEW-01, VIEW-02, SAFE-01, SAFE-02 | — | CalendarView events-mapping stub asserts `date: 'YYYY-MM-DD'` → `start: 'YYYY-MM-DD'` (no UTC shift), `firstDay: 0` | unit | `npm test -- src/client/components/calendar/CalendarView.test.tsx` | ❌ W0 | ⬜ pending |
| 02-01-03 | 01 | 0 | HOOK-05 | — | `useTypeColors` uses query key `['deadline-types']` (no duplicate network call) | unit | `npm test -- src/client/hooks/useTypeColors.test.ts` | ❌ W0 | ⬜ pending |
| 02-01-04 | 01 | 0 | HOOK-01 | — | `/wallpaper` route smoke render does not throw | unit | `npm test -- src/client/routes/wallpaper.test.tsx` | ❌ W0 | ⬜ pending |
| 02-02-01 | 02 | 1 | HOOK-05 | — | `useTypeColors` returns map; missing-id fallback returns gray `#374151` + warn | unit | `npm test -- src/client/hooks/useTypeColors.test.ts` | (covered by W0 stub) | ⬜ pending |
| 02-02-02 | 02 | 1 | VIEW-01 | XSS via extendedProps | EventPill renders type color from DB, escapes JSX text, no dangerouslySetInnerHTML | unit | `npm test -- src/client/components/calendar/EventPill.test.tsx` | ❌ W1 | ⬜ pending |
| 02-03-01 | 03 | 2 | VIEW-01, VIEW-02 | — | CalendarView shows events on correct dates with Sunday week-start | unit + integration | `npm test -- src/client/components/calendar/CalendarView.test.tsx` | (covered by W0 stub) | ⬜ pending |
| 02-03-02 | 03 | 2 | SAFE-01 | — | Event with `date: '2026-06-15'` lands on the `15` cell of June 2026 (Intl mock NY/Chicago/Honolulu) | unit (TZ-mapped) | `npm test -- src/client/components/calendar/CalendarView.test.tsx` | (covered by W0 stub) | ⬜ pending |
| 02-03-03 | 03 | 2 | SAFE-02 | — | Events on 2026-03-08 (spring forward), 2026-03-09, 2026-11-01 (fall back), 2026-11-02 land on correct cells | unit (DST) | `npm test -- src/client/components/calendar/CalendarView.test.tsx` | (covered by W0 stub) | ⬜ pending |
| 02-03-04 | 03 | 2 | VIEW-01 | — | Today cell has amber-100 bg + "Today" label; overdue events have red-700 left border | unit (DOM assertion) | `npm test -- src/client/components/calendar/CalendarView.test.tsx` | (covered by W0 stub) | ⬜ pending |
| 02-03-05 | 03 | 2 | VIEW-01 | — | C10 wiring: EventPill TYPE_ABBREV lookup succeeds because mapDeadlinesToEvents populates extendedProps.typeName (closes the mapDeadlinesToEvents ↔ EventPill wiring gap automatically) | unit (DOM assertion) | `npm test -- src/client/components/calendar/CalendarView.test.tsx` | (covered by W0 stub) | ⬜ pending |
| 02-04-01 | 04 | 3 | HOOK-01 | — | `/wallpaper` route renders date columns + overdue column + last-updated timestamp at 7680×2160 styles | unit (DOM smoke) | `npm test -- src/client/routes/wallpaper.test.tsx` | (covered by W0 stub) | ⬜ pending |
| 02-04-02 | 04 | 3 | VIEW-01 (date click prop wiring) | — | `<DeadlineForm selectedDate="..." />` prop drives form date field via setValue + focuses case-label input | unit | `npm test -- src/client/DeadlineForm.test.tsx` | ✅ exists (Phase 1) — Plan 04 adds 1 new test | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `tests/date-guard.test.ts` — UPDATE: narrow grep pattern from `new Date(` to `new Date(['"]` so `new Date()` (no-arg) is allowed in calendar/wallpaper code
- [ ] `src/client/components/calendar/CalendarView.test.tsx` — stubs for VIEW-01, VIEW-02, SAFE-01, SAFE-02 (events mapping, firstDay prop, ISO round-trip, EventPill TYPE_ABBREV wiring via C10)
- [ ] `src/client/components/calendar/EventPill.test.tsx` — stub for VIEW-01 (color, abbreviation, overdue state)
- [ ] `src/client/hooks/useTypeColors.test.ts` — stub for HOOK-05 (query key reuse)
- [ ] `src/client/routes/wallpaper.test.tsx` — stub for HOOK-01 (smoke render)

---

## Nyquist Compliance

| Check | Pass? |
|-------|-------|
| Every requirement (`phase_req_ids`) has at least one row in the verification map | ✅ |
| Every row has an automated command (no manual-only acceptance) | ✅ |
| Every row links to a concrete test file path | ✅ |
| Wave 0 stubs exist for every requirement before Wave 1 implementation | ✅ |
| All threats from RESEARCH.md Security Domain have a referenced test or mitigation | ✅ |

Status flips to `nyquist_compliant: true` after Wave 0 stubs exist on disk and run (red is acceptable).

---

## Deferred Validation

**App.test.tsx (full App mount + dateClick simulation) is deferred to Phase verify-phase manual smoke — full-app mount tests are brittle against layout churn that Phase 5 will introduce (three-pane resizable layout). Plan 04 instead tests prop wiring in `DeadlineForm.test.tsx` (selectedDate prop drives the date field + focuses case-label input — see row 02-04-02), which is the structural part of the dateClick wiring. The App-level orchestration (CalendarView mount → empty-cell click → setState batching → DeadlineForm useEffect → scrollIntoView) is the part that should be verified by hand in the dev server during `/gsd:verify-phase`, not asserted in jsdom where layout primitives like `scrollIntoView` are stubbed.**
