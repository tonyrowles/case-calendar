---
phase: 7
slug: polish-quick-wins
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-23
---

# Phase 7 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 4.1.7 |
| **Config file** | `vitest.config.ts` (root) |
| **Quick run command** | `cross-env TZ=America/Los_Angeles vitest run --reporter=verbose` |
| **Full suite command** | `cross-env TZ=America/Los_Angeles vitest run` |
| **Estimated runtime** | ~25 seconds (full suite) |

---

## Sampling Rate

- **After every task commit:** Run the task-specific test file (sub-second feedback)
- **After every plan wave:** Run `cross-env TZ=America/Los_Angeles vitest run` (full suite)
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** 30 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 7-01-01 | 01 | 1 | POLISH-01 | T-7-01 | iCal endpoint GET-only on loopback | integration | `vitest run src/server/routes/deadlines.ics.test.ts` | ❌ W0 | ⬜ pending |
| 7-01-02 | 01 | 1 | POLISH-01 | T-7-02 | Drizzle parameterized queries reject SQLi | integration | `vitest run src/server/routes/deadlines.ics.test.ts` | ❌ W0 | ⬜ pending |
| 7-01-03 | 01 | 1 | POLISH-01 | T-7-03 | typeIds CSV capped at 50 items | integration | `vitest run src/server/routes/deadlines.ics.test.ts` | ❌ W0 | ⬜ pending |
| 7-01-04 | 01 | 1 | POLISH-01 | — | UID stability across edits | unit (snapshot) | `vitest run src/server/routes/deadlines.ics.test.ts` | ❌ W0 | ⬜ pending |
| 7-01-05 | 01 | 1 | POLISH-01 | — | ETag 304 round-trip | integration | `vitest run src/server/routes/deadlines.ics.test.ts` | ❌ W0 | ⬜ pending |
| 7-01-06 | 01 | 1 | POLISH-01 | — | Subscribe-iCal item copies URL to clipboard | unit (jsdom) | `vitest run src/client/components/settings/SubscribeIcalItem.test.tsx` | ❌ W0 | ⬜ pending |
| 7-02-01 | 02 | 1 | POLISH-02 | — | `g` opens JumpToDateDialog | unit (jsdom) | `vitest run src/client/components/JumpToDateDialog.test.tsx` | ❌ W0 | ⬜ pending |
| 7-02-02 | 02 | 1 | POLISH-02 | — | Date select navigates calendar to month | unit (jsdom) | `vitest run src/client/components/calendar/CalendarView.test.tsx` | ✅ | ⬜ pending |
| 7-02-03 | 02 | 1 | POLISH-02 | — | Esc closes dialog without navigating | unit (jsdom) | `vitest run src/client/components/JumpToDateDialog.test.tsx` | ❌ W0 | ⬜ pending |
| 7-02-04 | 02 | 1 | POLISH-02 | — | fc-date-flash class applied after navigation | unit (jsdom) | `vitest run src/client/components/calendar/CalendarView.test.tsx` | ✅ | ⬜ pending |
| 7-03-01 | 03 | 2 | POLISH-03 | — | `dayMaxEvents={true}` configured on FC | unit | `vitest run src/client/components/calendar/CalendarView.density.test.tsx` | ❌ W0 | ⬜ pending |
| 7-03-02 | 03 | 2 | POLISH-03 | — | DensityBadge renders `+N` for hidden events | unit (jsdom) | `vitest run src/client/components/calendar/CalendarView.density.test.tsx` | ❌ W0 | ⬜ pending |
| 7-03-03 | 03 | 2 | POLISH-03 | — | moreLink popover renders EventPill items | unit (jsdom) | `vitest run src/client/components/calendar/CalendarView.density.test.tsx` | ❌ W0 | ⬜ pending |
| 7-04-01 | 04 | 3 | POLISH-04 | — | prefillValues populates all four fields | unit (jsdom) | `vitest run src/client/components/DeadlineForm.prefill.test.tsx` | ❌ W0 | ⬜ pending |
| 7-04-02 | 04 | 3 | POLISH-04 | — | Submit after prefill fires POST not PATCH | unit (jsdom) | `vitest run src/client/components/DeadlineForm.prefill.test.tsx` | ❌ W0 | ⬜ pending |
| 7-04-03 | 04 | 3 | POLISH-04 | — | Cancel clears prefillValues state | unit (jsdom) | `vitest run src/client/components/DeadlineForm.prefill.test.tsx` | ❌ W0 | ⬜ pending |
| 7-04-04 | 04 | 3 | POLISH-04 | — | When `deadline` AND `prefillValues` set, `deadline` wins | unit (jsdom) | `vitest run src/client/components/DeadlineForm.prefill.test.tsx` | ❌ W0 | ⬜ pending |
| 7-04-05 | 04 | 3 | POLISH-04 | — | EventPopover "Duplicate Deadline" button calls onDuplicate | unit (jsdom) | `vitest run src/client/components/calendar/EventPopover.test.tsx` | ❌ W0 (Plan 04 creates) | ⬜ pending |
| 7-04-06 | 04 | 3 | POLISH-04 | — | DeadlineRow (inside ListView — App.tsx renders ListView, not DeadlinesTable) row Duplicate action calls onDuplicate | unit (jsdom) | `vitest run src/client/components/list/DeadlineRow.test.tsx` | ✅ (extend) | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

New test files that must be created before or during Wave 1 (so per-task verification commands run green):

- [ ] `src/server/routes/deadlines.ics.test.ts` — iCal endpoint integration tests (POLISH-01)
- [ ] `src/client/components/JumpToDateDialog.test.tsx` — dialog open/close, date select (POLISH-02)
- [ ] `src/client/components/calendar/CalendarView.density.test.tsx` — dayMaxEvents + DensityBadge (POLISH-03)
- [ ] `src/client/components/DeadlineForm.prefill.test.tsx` — prefillValues prop semantics (POLISH-04)
- [ ] `src/client/components/settings/SubscribeIcalItem.test.tsx` — clipboard copy success/failure paths
- [ ] `tests/fixtures/sample-calendar.ics` — reference fixture for VCALENDAR snapshot assertions

Existing test files to extend:

- `src/client/components/calendar/EventPopover.test.tsx` — add Duplicate Deadline button case
- `src/client/components/list/DeadlineRow.test.tsx` — add row Duplicate action case (App.tsx uses ListView, not standalone DeadlinesTable)
- `src/client/components/calendar/CalendarView.test.tsx` — add jumpToDate imperative method + fc-date-flash test

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Outlook 365 subscription via webcal:// renders all-day deadline events | POLISH-01 | Requires Outlook installed; protocol handler invocation cannot be automated | (1) Copy `webcal://localhost:3747/api/deadlines.ics` from settings. (2) Outlook → Account Settings → Internet Calendars → New → paste URL. (3) Verify deadlines appear in correct dates, color-coded as separate calendar. |
| Apple Calendar subscription via webcal:// renders all-day deadline events | POLISH-01 | Requires macOS Calendar.app; not in CI | (1) Copy webcal URL. (2) Calendar.app → File → New Calendar Subscription → paste. (3) Verify deadlines appear; refresh frequency = Every 15 min. |
| `g` keyboard shortcut works in ultrawide three-pane layout without focus stealing | POLISH-02 | Layout interaction with real browser focus model; jsdom doesn't model layout panes | (1) Run `npm run dev`. (2) Click on list pane. (3) Press `g` — dialog should open. (4) Select date in dialog — calendar pane should scroll to that month and flash the day. |
| Density badge appears when actual calendar cell overflow occurs (depends on cell height) | POLISH-03 | FC's dayMaxEvents uses live DOM measurement; jsdom returns 0 for clientHeight | (1) Run `npm run dev`. (2) Add 6+ deadlines on same date. (3) Verify `+N` badge appears in cell corner. (4) Click badge — popover lists hidden events with EventPill rendering. |
| Quick-duplicate end-to-end: click Duplicate → edit caseLabel → save → both rows appear | POLISH-04 | Verifies the full user flow including mutation cascade | (1) Run `npm run dev`. (2) Open EventPopover for any deadline. (3) Click "Duplicate Deadline". (4) Form pre-fills with all source values. (5) Edit caseLabel only. (6) Save. (7) Verify both source and new row visible in list view. |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 30s
- [ ] `nyquist_compliant: true` set in frontmatter (after Wave 0 files are scaffolded)

**Approval:** pending
