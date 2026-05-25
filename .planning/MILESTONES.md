# Milestones

## v1.0 Local Self-Hosted MVP (Shipped: 2026-05-25)

**Phases completed:** 11 phases, 42 plans, 67 tasks

**Key accomplishments:**

- One-liner:
- One-liner:
- One-liner:
- shadcn/ui initialized with 9 components, DeadlineForm + DeadlinesTable + ErrorBanner built to UI-SPEC verbatim, 55 automated tests green; manual smoke gate deferred by user
- File:
- File:
- File: `src/client/components/calendar/CalendarView.tsx`
- Atomic commit rationale:
- One-liner:
- One-liner:
- One-liner:
- Bucketed ListView (Overdue/Today/This Week/Next Week/Later) with color-shift rows, FilterBar wired into App.tsx driving a single filtered-dataset pipeline to both list and calendar views, document.title counting today's deadlines, and overdue logic deduped to a single classifyDeadline source in buckets.ts
- shadcn Switch primitive installed (@radix-ui/react-switch@1.2.6) and 13 Nyquist-compliant Wave 0 test stubs created covering all 11 Phase 4 requirements
- 5 new HTTP endpoints (PATCH/DELETE deadlines, POST/PATCH/DELETE deadline-types), 7 Drizzle query functions, 20 live route tests, and TYPE-06 grep enforcement activated
- One-liner:
- One-liner:
- 1. [Rule 1 - Bug] jsdom isContentEditable returns undefined
- 1. [Rule 3 - Blocking] react-resizable-panels v2 API mismatch in resizable.tsx
- 1. [Rule 3 - Blocking] useBreakpoint matchMedia guard for jsdom
- Five Vitest RED stubs created in tests/ covering OPS-02 build artifacts, serveStatic/SPA fallback, SAFE-07 loopback bind, SAFE-09 external hostname grep guard, and SAFE-01..10 catalog — 333 existing tests unaffected
- Split build pipeline, Hono production SPA serving with correct cache headers, and four Wave 0 RED stubs turned GREEN — 338 tests passing (up from 333)
- Production CORS allowlist tightened to single loopback origin; pino transport gated to JSON-only in production — 349 tests passing (up from 338)
- NSSM install script + DEPLOYMENT.md runbook + SAFE-01..10 catalog test wired live — 401 tests passing (up from 349); Windows smoke gate deferred
- RFC 5545 iCal feed at GET /api/deadlines.ics with Drizzle filters, ETag 304 caching, and a webcal:// clipboard copy item in the settings panel
- One-liner:
- Type:
- Status:
- One-liner:
- One-liner:
- One-liner:
- Playwright-based wallpaper worker with 30-min cron + trailing-edge 10s mutation debounce, Windows-safe filename generation, mtime-sorted 10-file retention, and a setApplyWallpaper DI seam for Plan 03's PowerShell spawn
- 3-column ultrawide layout (priority|current|later) replacing 15-column day grid, with ?t=<unix-ms> bottom-right timestamp footer and "All caught up" empty state — WALL-06 complete
- One-liner:
- README.md entry (+2 anchors):
- One-liner:
- One-liner:
- One-liner:
- End-to-end NL quick-add: Cmd+K palette captures Enter, fires parseDeadline mutation, closes on success and opens DeadlineForm prefilled via nlSource state with amber Review & save banner enforcing NL-03
- One-liner:

---
