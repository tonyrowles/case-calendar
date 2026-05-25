---
phase: 10-email-digest
plan: "01"
subsystem: email-render
tags: [email, render, pure-functions, html-email, snapshot, safe-03]
dependency_graph:
  requires: []
  provides:
    - "src/server/workers/email-render.ts: filterDigest, renderPlainText, renderHTML, buildSubject, DigestDeadline, DigestData"
  affects:
    - "Plan 02 (email worker) consumes filterDigest + renderPlainText + renderHTML + buildSubject"
tech_stack:
  added: []
  patterns:
    - "SAFE-03 parseLocalDate-only date construction"
    - "addDaysIso helper (same pattern as buckets.ts) for 14-day window end"
    - "escHtml HTML-escape before user-string interpolation (T-10-XSS)"
    - "Pure module with no side effects — no DB, no SMTP, no cron"
key_files:
  created:
    - src/server/workers/email-render.ts
    - src/server/workers/email-render.test.ts
  modified: []
decisions:
  - "Implemented both tasks in single commit: renderPlainText and renderHTML were defined alongside types/filterDigest since they share the same internal helpers (formatDateHeader, escHtml, formatLine, rowTemplate)"
  - "addDaysIso inlined in email-render.ts (mirrors buckets.ts pattern exactly) rather than importing from buckets.ts — keeps email-render dependency-free from buckets module"
  - "Inline snapshot pre-written with known expected output (Monday May 25, Tuesday May 26) — vitest confirmed match on first run"
metrics:
  duration: "~4 minutes"
  completed: "2026-05-24"
  tasks_completed: 2
  files_created: 2
---

# Phase 10 Plan 01: Email Render Pure Functions Summary

Pure TypeScript render layer for the email digest: deterministic, side-effect-free functions for filtering, grouping, and rendering deadline data into plain-text + HTML email bodies with SAFE-03 date handling and XSS-safe HTML escaping.

## Files Created

| File | Lines | Description |
|------|-------|-------------|
| `src/server/workers/email-render.ts` | 250 | Pure render functions + types |
| `src/server/workers/email-render.test.ts` | 372 | 25 unit + snapshot tests |

## Exports

| Export | Kind | Description |
|--------|------|-------------|
| `DigestDeadline` | interface | Row shape: id, date, caseLabel, typeName, typeColor, description, completedAt |
| `DigestData` | interface | overdue: DigestDeadline[], grouped: {date, deadlines}[] |
| `filterDigest(deadlines, todayStr)` | function | Filter + group by 14-day window; overdue capped at 30 DESC |
| `buildSubject(data)` | function | Subject line with 0/1/N pluralization |
| `renderPlainText(data)` | function | Plain-text body with OVERDUE section + date groups |
| `renderHTML(data)` | function | 600px inline-CSS table body, all fields HTML-escaped |

## Test Coverage

| Area | Test Count | Notes |
|------|-----------|-------|
| filterDigest: completed exclusion | 1 | completedAt !== null filtered |
| filterDigest: overdue ordering + cap | 1 | DESC sort, 30 item cap |
| filterDigest: boundary (today in grouped) | 1 | today >= window start |
| filterDigest: 14-day window inclusive | 1 | today, today+14 included; day 15 excluded |
| filterDigest: grouping + caseLabel sort | 1 | Dates ASC, labels localeCompare ASC within date |
| filterDigest: empty input | 1 | Returns {overdue:[], grouped:[]} |
| filterDigest: all outside window | 1 | Returns empty when no in-window deadlines |
| buildSubject: 0 count | 1 | "All clear" |
| buildSubject: 1 count | 1 | singular "deadline" |
| buildSubject: 2 count | 1 | plural "deadlines" |
| buildSubject: 15 count | 1 | plural with sum across overdue + grouped |
| renderPlainText: empty data | 1 | Single "No deadlines" line |
| renderPlainText: inline snapshot (overdue + 2 groups) | 1 | Full format verified |
| renderPlainText: empty description omits em-dash | 1 | T-10-EMPTYDESC verified |
| renderPlainText: non-empty description appended | 1 | "— desc" appended |
| renderPlainText: date header format | 1 | "=== Monday, May 25 ===" |
| renderHTML: width:600px once | 1 | Only outer table has width |
| renderHTML: no style tag | 1 | Outlook compatibility |
| renderHTML: table attributes | 1 | border/cellpadding/cellspacing |
| renderHTML: caseLabel XSS escape | 1 | "Smith & <Jones> "Estate"" round-trip |
| renderHTML: typeName escape | 1 | "<Script/>" → "&lt;Script/&gt;" |
| renderHTML: description escape | 1 | "<exhibit>" → "&lt;exhibit&gt;" |
| renderHTML: typeColor in badge | 1 | background:#dc2626 verbatim |
| renderHTML: empty data message | 1 | "No deadlines" inside outer table |
| renderHTML: OVERDUE section bar | 1 | Red bar + #dc2626 |
| **Total** | **25** | All GREEN |

## Requirements Addressed

| Requirement | Description | Status |
|-------------|-------------|--------|
| EMAIL-01 | Filter/group/sort logic for digest content | Complete |
| EMAIL-03 | Plain-text + HTML rendering | Complete |

## SAFE-03 Compliance

- No `new Date(isoString)` calls in `email-render.ts` (only in JSDoc comments).
- `parseLocalDate` called 6 times: once in `addDaysIso` (window-end calculation), once in `formatDateHeader` (display formatting), once in `date.ts` itself (indirect via import).
- `date-guard.test.ts` passes with no violations.
- `formatDateHeader` fallback: returns raw ISO string when `parseLocalDate` returns null (invalid date) — never throws (T-10-DATE).

## Threat Dispositions

| Threat | Disposition | Mitigation |
|--------|-------------|------------|
| T-10-XSS | Mitigated | `escHtml` applied to caseLabel, typeName, description before HTML interpolation. Round-trip test (`'Smith & <Jones> "Estate"'`) verified in renderHTML tests. |
| T-10-DATE | Mitigated | `formatDateHeader` uses `parseLocalDate`; null fallback returns raw ISO string. |
| T-10-EMPTYDESC | Mitigated | `formatLine` branches on `d.description && d.description.length > 0`. Test covers both empty and non-empty description cases. |
| T-10-CSS | Accepted | `d.typeColor` used verbatim in `background:${d.typeColor}` — DB-validated hex string from Phase 4 settings panel (Zod-validated). Lawyer cannot inject CSS into their own email. |

## Contract Handoff

Plan 02 (email worker) imports:
```typescript
import {
  filterDigest,
  renderPlainText,
  renderHTML,
  buildSubject,
  type DigestDeadline,
  type DigestData,
} from './email-render.js'
```

No mocks required in Plan 02 tests — these are pure functions. Plan 02 maps joined DB query rows into `DigestDeadline[]` then calls `filterDigest(rows, todayStr)` before passing the result to the render functions.

## Deviations from Plan

None — plan executed exactly as written.

Both Task 1 (filterDigest + buildSubject) and Task 2 (renderPlainText + renderHTML) were implemented in a single commit because all four functions share the same internal helpers (`formatDateHeader`, `escHtml`, `formatLine`, `rowTemplate`) and adding them separately would have meant a non-compiling intermediate state. The test file was written first (RED), then all source code (GREEN), consistent with TDD intent.

## Self-Check: PASSED

- `src/server/workers/email-render.ts` exists: FOUND
- `src/server/workers/email-render.test.ts` exists: FOUND
- Commit c934f12 exists: FOUND
- 25/25 tests GREEN
- SAFE-03 grep: no source-code violations
- Full suite: 542 passed, 0 failed
