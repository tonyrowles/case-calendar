---
phase: 07
plan: 03
subsystem: frontend/calendar
tags: [fullcalendar, density-badge, more-link, moreLinkContent, accessibility, tdd, polish]
dependency_graph:
  requires: ["07-02"]
  provides: [DensityBadge, moreLinkContent-wiring, calendar-density-overflow]
  affects: [CalendarView.tsx, calendar.css]
tech_stack:
  added: []
  patterns: [moreLinkContent-render-prop, TDD-RED-GREEN]
key_files:
  created:
    - src/client/components/calendar/DensityBadge.tsx
    - src/client/components/calendar/CalendarView.density.test.tsx
  modified:
    - src/client/components/calendar/CalendarView.tsx
    - src/client/components/calendar/CalendarView.test.tsx
    - src/client/components/calendar/calendar.css
decisions:
  - "DensityBadge accepts only count:number — no date prop (MoreLinkContentArg has no date per RESEARCH Finding 1)"
  - "aria-label simplified to '{N} more deadline{s}' without date string — FC day cell context sufficient for screen readers"
  - "dayMaxEvents changed from 3 to boolean true — dynamic height measurement per CONTEXT.md D-14"
  - "moreLinkClick left at FC default 'popover' — existing EventPill renders inside popover without extra wiring"
metrics:
  duration: "~8 minutes"
  completed: "2026-05-23"
  tasks_completed: 1
  tasks_total: 1
  files_changed: 5
requirements: [POLISH-03]
---

# Phase 7 Plan 03: DensityBadge for FullCalendar dayMaxEvents — POLISH-03 Summary

DensityBadge component + CalendarView moreLinkContent wiring: FC's overflow indicator replaced with a styled `+N` span using Tailwind tokens `density-badge bg-muted text-muted-foreground rounded-full px-2 py-1 text-xs font-semibold`, with singular/plural aria-label and `.fc-more-link` CSS reset.

## What Was Built

- `DensityBadge.tsx` — presentational component receiving `count: number`, rendering `+{N}` with locked Tailwind class string and `aria-label="{N} more deadline[s]"` (singular/plural)
- `CalendarView.density.test.tsx` — 7 tests: 4 DensityBadge unit tests (text, plural aria-label, singular aria-label, class tokens) + 3 integration tests (dayMaxEvents={true} grep, moreLinkContent wiring, CSS rules)
- `CalendarView.tsx` — `dayMaxEvents={3}` changed to `dayMaxEvents={true}`; `moreLinkContent={(arg) => <DensityBadge count={arg.num} />}` added; `DensityBadge` import added
- `CalendarView.test.tsx` — C2 assertion updated from `dayMaxEvents={3}` to `dayMaxEvents={true}`
- `calendar.css` — `.fc-more-link` reset (color: inherit, text-decoration: none, display: inline-flex) and `.fc-more-link:hover .density-badge` hover rule appended after Plan 02's `@keyframes fc-date-flash` block

## Tasks

| # | Name | Commit | Files |
|---|------|--------|-------|
| 1 | DensityBadge component + CalendarView density tests + wiring | a78cbd1 | DensityBadge.tsx (CREATE), CalendarView.density.test.tsx (CREATE), CalendarView.tsx (MODIFY), CalendarView.test.tsx (MODIFY), calendar.css (MODIFY) |

## Test Results

All tests green:
- `CalendarView.density.test.tsx`: 7/7 passed
- `CalendarView.test.tsx`: 26/26 passed (including updated C2)
- Full calendar suite: 42/42 passed

## Deviations from Plan

### RESEARCH Finding 1 — DensityBadge aria-label simplified (documented in plan)

**Type:** Planned deviation (pre-documented in RESEARCH.md and 07-03-PLAN.md)
**Found during:** Planning phase (confirmed before task execution)
**Issue:** `MoreLinkContentArg` has `{ num, text, shortText, view }` — no `date` property. UI-SPEC §3 planned `aria-label="{N} more deadlines on {Month D, YYYY}"` which requires `arg.date`.
**Fix:** `DensityBadge` takes only `count: number`. `aria-label` simplified to `"{N} more deadline[s]"` without date string. FC's day-cell structure provides implicit date context for screen readers.
**Files modified:** `DensityBadge.tsx` (interface has no `date` prop)
**Commit:** a78cbd1

None — plan executed exactly as written (the Research Finding 1 deviation was pre-planned).

## Known Stubs

None. `DensityBadge` renders real data from FC's own `arg.num` overflow count. CSS hover rule uses `var(--border)` — already defined in `src/client/index.css`.

## Threat Flags

None. `arg.num` originates from FC's internal overflow computation — no user input. `aria-label` count mirrors the visually displayed `+N` text; no new information surface.

## Self-Check: PASSED

- DensityBadge.tsx: FOUND
- CalendarView.density.test.tsx: FOUND
- CalendarView.tsx modified: FOUND (dayMaxEvents={true} + moreLinkContent)
- CalendarView.test.tsx modified: FOUND (C2 updated)
- calendar.css modified: FOUND (.fc-more-link + .fc-more-link:hover .density-badge)
- Commit a78cbd1: FOUND
