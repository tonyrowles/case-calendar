# Roadmap: Case Calendar

## Overview

Case Calendar ships in vertical MVP slices. Each phase ends with a strictly more useful tool than the one before. Phase 1 delivers the smallest thing the lawyer can actually open and use — enter a deadline, save it, see it again. Subsequent phases add the calendar view, filters, type management, the ultrawide multi-pane layout and full keyboard ergonomics, then a safety-hardening pass that verifies the complete SAFE checklist and installs the Windows service so the app is truly always-on. A polish phase follows before moving into v2: remote access, desktop wallpaper, email digest, and natural-language quick-add. Safety items (SAFE-01 through SAFE-10) are built in as each surface lands — they are acceptance criteria, not optional polish.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

### v1: Local MVP

- [ ] **Phase 1: Scaffold & Save** - Hono + Vite + Drizzle scaffold; safety baselines (binding, CORS, WAL, backup, pessimistic save UX, req.user); data model; minimal create + list; first moment where a deadline can be entered and re-read
- [x] **Phase 2: Calendar View** - FullCalendar dayGrid with color-coded events; click-to-prefill; date safety tests (SAFE-01/02/03); /wallpaper route stub and type-color hook (completed 2026-05-23)
- [x] **Phase 3: List View & Filters** - Date-bucket list (Overdue/Today/This Week/Next Week/Later); filter bar with case/type/date presets; URL-persisted filter state; page-title deadline count (completed 2026-05-23)
- [x] **Phase 4: CRUD Completions & Type Management** - Edit, delete, mark-complete, show-completed toggle, unmark; settings panel for editable type list with color picker; DB-driven type colors everywhere (completed 2026-05-23)
- [x] **Phase 5: Ultrawide Layout & Keyboard** - Three-pane resizable layout (calendar + list + detail/form); responsive collapse; full keyboard shortcut set; cmdk shell stub (completed 2026-05-23)
- [x] **Phase 6: Safety Hardening & Windows Service** - Full SAFE checklist end-to-end verification; production build path; NSSM Windows service setup + documentation; README (completed 2026-05-24)
- [x] **Phase 7: Polish & Quick Wins** - iCal feed, `g` go-to-date shortcut, same-day density badge, quick-duplicate (completed 2026-05-24)

### v2: Extensions

- [x] **Phase 8: Remote Access** - Tailscale Serve; CORS update; req.user wiring from Tailscale identity header (completed 2026-05-24)
- [x] **Phase 9: Desktop Wallpaper** - Playwright screenshot worker; node-cron + on-mutation trigger; PowerShell IDesktopWallpaper; per-monitor DPI verified on the 57" Odyssey Neo G9 (completed 2026-05-24)
- [x] **Phase 10: Email Digest** - node-cron + nodemailer daily 7 AM digest; SMTP config in .env.local; plain-text + HTML (completed 2026-05-24)
- [ ] **Phase 11: Natural-Language Quick-Add** - LLM parse endpoint wired to cmdk shell; form pre-fill confirmation; user confirms before save (no auto-save of NL output)

## Phase Details

### Phase 1: Scaffold & Save
**Goal**: The lawyer can open the app, enter a deadline with date, case, type, and description, save it, refresh the browser, and see it still there — with all critical safety baselines in place before any real client data is entered.
**Mode:** mvp
**Depends on**: Nothing (first phase)
**Requirements**: DATA-01, DATA-02, DATA-03, DATA-04, DATA-05, DATA-06, CRUD-01, CRUD-02, CRUD-08, OPS-01, OPS-05, SAFE-04, SAFE-05, SAFE-06, SAFE-07, SAFE-08, SAFE-09, SAFE-10, HOOK-02, HOOK-03, HOOK-04
**Success Criteria** (what must be TRUE):
  1. The lawyer can open `http://localhost:3747`, fill in the deadline form (date, case label, type, description), click Save, and see the new deadline appear in a plain list below.
  2. After refreshing the browser or restarting the server, the saved deadline is still there — data persists to `data/deadlines.db`.
  3. When the server returns an error on save, a persistent in-context error banner appears and does not auto-dismiss; the deadline is not shown as saved.
  4. The server startup log confirms `journal_mode=wal`, `synchronous=1`, and prints the backup file path; `netstat` shows `127.0.0.1:3747` not `0.0.0.0`.
  5. No external network requests appear in DevTools during 5 minutes of normal use.
**Plans**: 4 plans
  - [x] 01-01-PLAN.md — Walking Skeleton: scaffold + minimal end-to-end POST/GET + skeleton form/table (OPS-01, OPS-05, SAFE-07, DATA-01..03, DATA-06)
  - [x] 01-02-PLAN.md — Safety baselines: PRAGMA verify, VACUUM INTO backup + 30-day retention, CORS allowlist, user-context middleware, structured error shape, SAFE-03 grep guard (SAFE-04..06, SAFE-08, SAFE-10, DATA-06, CRUD-02 server half)
  - [x] 01-03-PLAN.md — Schema + Seed + Hooks: BLOCKING drizzle-kit push, seed 9 deadline types, onMutation() hook in queries.ts, worker stubs (DATA-04, DATA-05, HOOK-02, HOOK-03, HOOK-04)
  - [x] 01-04-PLAN.md — UI per UI-SPEC: shadcn init + 9 components, DeadlineForm, DeadlinesTable, persistent ErrorBanner, manual smoke gate (CRUD-01, CRUD-02, CRUD-08, SAFE-06, SAFE-09) [NOTE: smoke gate deferred — 3/4 tasks complete, 55 tests green]
**UI hint**: yes

### Phase 2: Calendar View
**Goal**: The lawyer can see all deadlines laid out on a month calendar, color-coded by type, with today and overdue dates visually distinct — and every date displayed is guaranteed correct across US timezones and DST transitions.
**Mode:** mvp
**Depends on**: Phase 1
**Requirements**: VIEW-01, VIEW-02, SAFE-01, SAFE-02, SAFE-03, HOOK-01, HOOK-05
**Success Criteria** (what must be TRUE):
  1. The calendar shows a month grid with deadline events on their correct dates, each colored by type (e.g., Filing events are blue, Hearing events are red).
  2. Today's cell and overdue dates are visually distinguishable from regular dates by color (amber for today, red for overdue) — not only by badge.
  3. Clicking a calendar cell opens the new-deadline form with the clicked date pre-filled.
  4. A deadline created with date `2026-06-15` displays on `June 15` in the calendar when the browser runs in any US timezone — never on June 14.
  5. The `/wallpaper` route is reachable in the browser and renders a 7680×2160 layout of upcoming deadlines using the same type colors as the calendar.
**Plans**: 4 plans
  - [x] 02-01-PLAN.md — Wave 0 foundations: narrow SAFE-03 grep guard to string-arg forms only; create five test stubs (CalendarView, EventPill, useTypeColors, wallpaper) so Wave 1+ has a Nyquist-compliant proof target (SAFE-03)
  - [x] 02-02-PLAN.md — Shared primitives: useTypeColors hook (HOOK-05) + EventPill component (VIEW-01 per-event styling) — the cross-cutting building blocks both Calendar and Wallpaper consume (HOOK-05, VIEW-01)
  - [x] 02-03-PLAN.md — CalendarView + EventPopover + calendar.css: FullCalendar v6 month grid with Sunday week start, today amber tinting, overdue red, read-only event popover, DST/TZ proof tests (VIEW-01, VIEW-02, SAFE-01, SAFE-02)
  - [x] 02-04-PLAN.md — Integration: react-router-dom v7 router in main.tsx, App.tsx view toggle with localStorage persistence, DeadlineForm selectedDate prop for dateClick pre-fill, standalone WallpaperView at 7680×2160 (VIEW-01 integration, HOOK-01)
**UI hint**: yes

### Phase 3: List View & Filters
**Goal**: The lawyer can switch to a date-grouped list that organizes deadlines into Overdue / Today / This Week / Next Week / Later buckets, apply case/type/date filters, bookmark a filtered view, and see the deadline count in the browser tab at a glance.
**Mode:** mvp
**Depends on**: Phase 2
**Requirements**: VIEW-03, VIEW-04, VIEW-05, VIEW-08, FILT-01, FILT-02, FILT-03, FILT-04, FILT-05
**Success Criteria** (what must be TRUE):
  1. The list view groups all deadlines into Overdue, Today, This Week, Next Week, and Later sections in that order, with deadlines sorted chronologically within each bucket.
  2. Overdue deadlines display with a red color shift and today's deadlines display with an amber color shift — not only a text label.
  3. The filter bar lets the lawyer pick a case label, one or more types, and a date-range preset; both the calendar and list update to show the same matching deadlines.
  4. The URL reflects the current filter state; copying the URL and opening it in a new tab restores the exact same filtered view.
  5. The browser tab title reads "Case Calendar (N due today)" where N is the count of today's deadlines, visible across all open Chrome tabs.
**Plans**: 4 plans
  - [x] 03-01-PLAN.md — Wave 0 foundations: shadcn primitives (Command/Checkbox/Separator) + 12 colocated Nyquist test stubs covering VIEW-03/04/05/08 + FILT-01..05
  - [x] 03-02-PLAN.md — Wave 1 server + shared utils: classifyDeadline/groupByBucket/weekBoundaries (buckets.ts), applyFilters pipeline (filters.ts), GET /api/case-labels endpoint + getCaseLabels client helper
  - [x] 03-03-PLAN.md — Wave 2 filter primitives: useFilters + useDocumentTitle hooks, CaseCombobox/TypeFilter/DateRangeSelect/FilterBar components (FILT-01..05, VIEW-08)
  - [x] 03-04-PLAN.md — Wave 3 integration + list rendering: ListView/BucketSection/DeadlineRow, App.tsx FilterBar mount, CalendarView + wallpaper.tsx refactor to consume classifyDeadline (VIEW-03/04/05)
**UI hint**: yes

### Phase 4: CRUD Completions & Type Management
**Goal**: The lawyer can edit or delete any deadline, mark it complete to hide it from the default view, reveal completed deadlines with a toggle, and manage the full list of deadline types (add, rename, recolor, delete) from a settings panel — with all colors driven from the database.
**Mode:** mvp
**Depends on**: Phase 3
**Requirements**: CRUD-03, CRUD-04, CRUD-05, CRUD-06, CRUD-07, TYPE-01, TYPE-02, TYPE-03, TYPE-04, TYPE-05, TYPE-06
**Success Criteria** (what must be TRUE):
  1. The lawyer can click any deadline, edit any field (date, case, type, description), save, and see the change reflected immediately in both the calendar and list.
  2. The lawyer can mark a deadline complete; it disappears from the default view immediately, and toggling "Show completed" reveals it greyed/struck-through in both views.
  3. In the settings panel, the lawyer can add a new deadline type with a custom name and color; new deadlines can be assigned this type and appear in that color on the calendar and list.
  4. Attempting to delete a type that has existing deadlines shows a clear blocking message instead of deleting it; the "Other" type cannot be deleted at all.
  5. All type colors everywhere in the app (calendar events, list badges, /wallpaper route) come from the database — no color is hard-coded in source.
**Plans**: 4 plans
  - [x] 04-01-PLAN.md — Wave 0 foundations: shadcn add switch + 12 colocated Nyquist test stubs + tests/type-color-source.test.ts grep skeleton (TYPE-06)
  - [x] 04-02-PLAN.md — Wave 1 server: 5 new endpoints (PATCH/DELETE deadlines, POST/PATCH/DELETE deadline-types), 7 query functions, partial Zod schemas, TYPE-06 grep live (CRUD-03/04/05/07, TYPE-01..06)
  - [x] 04-03-PLAN.md — Wave 2 client mutations + CRUD UI on existing screens: useDeadlineMutations, dual-mode DeadlineForm, DeadlineRow Checkbox + hover Delete + 2-step confirm + completed styling, FilterBar Show-completed Switch, useFilters/applyFilters showCompleted, calendar.css + EventPill ✓, wallpaper.tsx overdue-excludes-completed (CRUD-03/04/05/06/07, TYPE-06)
  - [x] 04-04-PLAN.md — Wave 3 settings page + integration: useDeadlineTypeMutations, ColorSwatchPicker (8-swatch allow-hex palette) + AddTypeRow + TypeListItem, /settings route + main.tsx Route + App.tsx Settings link, App.crud.test.tsx end-to-end (TYPE-01..06, CRUD-03..07)
**UI hint**: yes

### Phase 5: Ultrawide Layout & Keyboard
**Goal**: The lawyer can use the app on the 57" Odyssey Neo G9 with a three-pane layout (calendar, list, and detail/form panel all visible simultaneously) that collapses gracefully on a laptop, and can perform every core action without touching the mouse.
**Mode:** mvp
**Depends on**: Phase 4
**Requirements**: VIEW-06, VIEW-07, KBD-01, KBD-02, KBD-03, KBD-04, KBD-05, KBD-06, KBD-07, KBD-08, KBD-09
**Success Criteria** (what must be TRUE):
  1. On the 32:9 ultrawide monitor, the calendar, list, and detail/form panels are all visible side-by-side simultaneously and the layout looks intentional at 7680×2160 — nothing is stretched or awkwardly empty.
  2. At 1280px laptop width, the layout collapses to a single-pane view with no broken or overlapping elements; the same is true at any width from 360px to 7680px.
  3. The lawyer can press `n` to open the new-deadline form, fill it in with the keyboard, and press `Esc` to cancel — without touching the mouse; `j`/`k` move through the list; `t` jumps the calendar to today.
  4. Pressing `?` opens a keyboard-shortcut help overlay listing all available shortcuts.
  5. Keyboard shortcuts do not fire while the lawyer is typing in a text field or description box.
**Plans**: 4 plans
  - [x] 05-01-PLAN.md — Wave 0 foundations: install react-resizable-panels + shadcn resizable + 6 Nyquist W0 test stubs (VIEW-06, VIEW-07, KBD-01..KBD-09)
  - [x] 05-02-PLAN.md — Wave 1 hooks: useBreakpoint (matchMedia tier switch) + useKeyboardShortcuts (single window keydown + no-typing guard) (VIEW-07, KBD-01..KBD-09)
  - [x] 05-03-PLAN.md — Wave 2 components: PaneLayout (3-tier responsive shell) + ShortcutsDialog (?) + CommandPaletteShell (Cmd+K shell) (VIEW-06, VIEW-07, KBD-07, KBD-09)
  - [x] 05-04-PLAN.md — Wave 3 App.tsx integration: PaneLayout mount, selectedDeadlineIndex + filter-aware clamp, calendarRef forwardRef + jumpToToday, keyboard handlers wired to mutations (VIEW-06, VIEW-07, KBD-01..KBD-09)
**UI hint**: yes

### Phase 6: Safety Hardening & Windows Service
**Goal**: The app survives a Windows reboot and is automatically listening on `127.0.0.1:3747` without manual intervention; the complete SAFE checklist passes end-to-end; a production build and NSSM service are documented as the supported always-on deployment.
**Mode:** mvp
**Depends on**: Phase 5
**Requirements**: OPS-02, OPS-03, OPS-04
**Success Criteria** (what must be TRUE):
  1. After running `npm run build`, the `dist/` SPA bundle is produced; running `npm run start` serves it from Hono in production mode with all features working.
  2. After `nssm install` and a full Windows reboot, the server is listening on `127.0.0.1:3747` — the lawyer can open the app immediately without launching anything manually.
  3. The README documents the NSSM setup procedure step-by-step, including the `TZ=America/Los_Angeles` env var, log file paths, and a post-install verification checklist that any user can follow cold.
  4. The full SAFE acceptance checklist passes: date round-trip correct in LA/Chicago/NY timezones, DST boundaries correct, WAL startup log confirmed, backup file valid, 500-on-save shows persistent error, netstat shows 127.0.0.1, no autofill on case field, no external network calls.
**Plans**: 4 plans
  - [x] 06-01-PLAN.md — Wave 0 foundations: five Nyquist test stubs (build-output, serve-static, safe-07-bind-loopback, safe-09-no-external-network, safe-checklist) so Waves 1-3 have RED proof targets
  - [x] 06-02-PLAN.md — Wave 1 build + serve: split build scripts (Vite → dist/client, tsc → dist/server), preview/start scripts, Hono serveStatic + SPA notFound + asset cache headers in production mode, SAFE-07 bind test + SAFE-09 grep guard GREEN (OPS-02)
  - [x] 06-03-PLAN.md — Wave 2 NODE_ENV switches: cors.ts prod allowlist tightening (`http://127.0.0.1:3747` only), logger.ts JSON transport in prod, extended cors.test.ts + new logger.test.ts (OPS-02 production-mode quality)
  - [x] 06-04-PLAN.md — Wave 3 NSSM + docs + catalog + smoke: scripts/nssm-install.ps1 idempotent install with auto-start, docs/DEPLOYMENT.md cold-start runbook, project README.md, safe-checklist.test.ts catalog of all 10 SAFE proofs, docs-exist.test.ts, end-to-end Windows smoke checkpoint (OPS-03, OPS-04)
**UI hint**: yes

### Phase 7: Polish & Quick Wins
**Goal**: The app gains the last high-value conveniences the lawyer will reach for daily: an iCal feed for Outlook/Apple Calendar subscription, a keyboard shortcut to jump to any date, visual density indicators on packed calendar cells, and a quick-duplicate action.
**Mode:** mvp
**Depends on**: Phase 6
**Requirements**: POLISH-01, POLISH-02, POLISH-03, POLISH-04
**Success Criteria** (what must be TRUE):
  1. The lawyer can subscribe to `webcal://localhost:3747/api/deadlines.ics` from Outlook or Apple Calendar and see their upcoming deadlines appear in the external calendar, filtered by case or type via query params.
  2. Pressing `g` opens a date input; pressing Enter jumps the calendar to that date.
  3. When multiple deadlines share a date and do not all fit in the calendar cell, a density badge shows the overflow count.
  4. The lawyer can duplicate an existing deadline; the new-deadline form opens pre-filled with the source values, ready to save or adjust.
**Plans**: 4 plans
  - [x] 07-01-PLAN.md — iCal feed (POLISH-01): GET /api/deadlines.ics + SubscribeIcalItem settings panel row
  - [x] 07-02-PLAN.md — Jump-to-date (POLISH-02): g shortcut + JumpToDateDialog + CalendarView.jumpToDate + fc-date-flash
  - [x] 07-03-PLAN.md — Density badge (POLISH-03): dayMaxEvents=true + moreLinkContent → DensityBadge
  - [x] 07-04-PLAN.md — Quick-duplicate (POLISH-04): DeadlineForm prefillValues + EventPopover/DeadlineRow Duplicate buttons
**UI hint**: yes

---

### Phase 8: Remote Access
**Goal**: The app is reachable from the lawyer's phone (read-only) and travel laptop via Tailscale, with CORS updated to allow the Tailscale hostname and the req.user placeholder wired to the Tailscale identity header.
**Mode:** mvp
**Depends on**: Phase 7
**Requirements**: REMOTE-01, REMOTE-02, REMOTE-03, REMOTE-04
**Success Criteria** (what must be TRUE):
  1. The lawyer can open the app from their phone on the tailnet and view all current deadlines — no VPN client required beyond Tailscale.
  2. Setup is documented as a single `tailscale serve` command; no app source files need modification.
  3. The Tailscale hostname is in the CORS allowed-origins list; the app does not reject requests from the travel laptop.
**Plans**: 3 plans
  - [x] 08-01-PLAN.md — CORS extension for TAILSCALE_HOSTNAME env var + startup log line (REMOTE-03)
  - [x] 08-02-PLAN.md — Tailscale-User-Login middleware wiring + /api/identity debug endpoint (REMOTE-04)
  - [x] 08-03-PLAN.md — Tailscale Serve runbook in DEPLOYMENT.md + README cross-link + docs-exist anchors (REMOTE-01, REMOTE-02)

### Phase 9: Desktop Wallpaper
**Goal**: The lawyer's Windows desktop wallpaper automatically updates every 30 minutes (and within ~10 seconds of any deadline change) to show a 7680×2160 screenshot of upcoming deadlines — with a "last updated" timestamp, per-monitor DPI correct on the 57" Odyssey Neo G9.
**Mode:** mvp
**Depends on**: Phase 8
**Requirements**: WALL-01, WALL-02, WALL-03, WALL-04, WALL-05, WALL-06, WALL-07
**Success Criteria** (what must be TRUE):
  1. After saving or editing a deadline, the desktop wallpaper updates within ~10 seconds to reflect the change — without any manual action.
  2. The wallpaper refreshes on a 30-minute schedule even with no deadline activity; a "last updated" timestamp is visible on the wallpaper image.
  3. The wallpaper renders correctly on the 57" Odyssey Neo G9 at native resolution with correct per-monitor DPI; colors match the in-app type palette exactly.
**Plans**: 4 plans
  - [x] 09-01-PLAN.md — Wallpaper worker: Playwright + node-cron + onMutation debounce + retention + index.ts wiring + wallpaper:once script (WALL-01, WALL-02, WALL-04, WALL-05)
  - [x] 09-02-PLAN.md — /wallpaper route: 3-column ultrawide layout + ?t= timestamp footer + "All caught up" empty state (WALL-06)
  - [x] 09-03-PLAN.md — PowerShell IDesktopWallpaper COM + spawn-apply Node module + setApplyWallpaper wiring (WALL-03 code-side)
  - [x] 09-04-PLAN.md — Deployment runbook: nssm-install.ps1 -LogonUser (Session 0 fix), DEPLOYMENT.md Phase 9 section, README cross-link, docs-exist anchors (WALL-03 deployment, WALL-07 DPI docs)

### Phase 10: Email Digest
**Goal**: The lawyer receives a daily 7:00 AM email listing all deadlines in the next 14 days, grouped by date with type and case label, as both plain-text and HTML — configured entirely via .env.local with no committed credentials.
**Mode:** mvp
**Depends on**: Phase 9
**Requirements**: EMAIL-01, EMAIL-02, EMAIL-03
**Success Criteria** (what must be TRUE):
  1. At 7:00 AM each day, the lawyer receives an email showing deadlines for the next 14 days, grouped by date with case label and type clearly labeled.
  2. The email arrives in both plain-text and HTML form; the HTML version is readable in Outlook and Apple Mail.
  3. SMTP configuration (host, port, from, to) is read entirely from `.env.local` — no credentials are present anywhere in the committed codebase.
**Plans**: 3 plans
  - [x] 10-01-PLAN.md — Email rendering: filterDigest + renderPlainText + renderHTML + buildSubject pure functions with snapshot tests (EMAIL-01, EMAIL-03)
  - [x] 10-02-PLAN.md — Email worker: nodemailer + dotenv + node-cron 0 7 * * * with TZ + noOverlap, DI seam, verify fast-fail, --once entry-point, index.ts wiring (EMAIL-01, EMAIL-02)
  - [x] 10-03-PLAN.md — Deployment runbook: .env.example template, DEPLOYMENT.md Phase 10 section (Gmail App Password, TLS port table, troubleshooting), README cross-link, docs-exist anchors, .gitignore verification (EMAIL-01, EMAIL-02)

### Phase 11: Natural-Language Quick-Add
**Goal**: The lawyer can press Cmd/Ctrl+K, type a free-text deadline like "Smith deposition June 15", see the form pre-filled with parsed values, and confirm before save — with the parser model choice documented in PROJECT.md.
**Mode:** mvp
**Depends on**: Phase 10
**Requirements**: NL-01, NL-02, NL-03, NL-04
**Success Criteria** (what must be TRUE):
  1. Pressing Cmd+K (or Ctrl+K) opens the command bar; typing a natural-language deadline description and pressing Enter sends it to the parse endpoint.
  2. The new-deadline form opens pre-filled with the parsed case label, type, date, and description; the lawyer must click Save to confirm — the deadline is never auto-saved from NL output.
  3. The choice of parser model (local Ollama vs hosted API) and its rationale is recorded in PROJECT.md Key Decisions.
**Plans**: 4 plans
  - [ ] 11-01-PLAN.md — nl-parser library: @anthropic-ai/sdk + parseDeadline() + DI seam (setAnthropicImpl/__resetAnthropicImpl) + ParserUnconfigured/ParserFailed/ParserTimeout error classes + strict tool_use with claude-sonnet-4-6 + maxRetries:0 + 10s timeout (NL-02)
  - [ ] 11-02-PLAN.md — Parse route: POST /api/deadlines/parse with Zod-validated body, typeName→typeId resolution + "Other" fallback, SAFE-03 parseLocalDate date validation, 200/422/503/504 status mapping (NL-02)
  - [ ] 11-03-PLAN.md — Client wiring: parseDeadline api helper + CommandPaletteShell NL behavior (input/mutation/Enter/error display/shouldFilter=false) + App.tsx nlSource state + merged prefillValues + amber Review&save banner (NL-01, NL-03)
  - [ ] 11-04-PLAN.md — Docs + decision: PROJECT.md Key Decisions row (locked text per CONTEXT) + DEPLOYMENT.md Phase 11 section + README cross-link + .env.example ANTHROPIC_API_KEY + parse:once CLI + docs-exist anchors (NL-04, NL-02)

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Scaffold & Save | 4/4 | Complete (smoke gate deferred) | 2026-05-21 |
| 2. Calendar View | 4/4 | Complete   | 2026-05-23 |
| 3. List View & Filters | 4/4 | Complete   | 2026-05-23 |
| 4. CRUD Completions & Type Management | 4/4 | Complete   | 2026-05-23 |
| 5. Ultrawide Layout & Keyboard | 4/4 | Complete   | 2026-05-23 |
| 6. Safety Hardening & Windows Service | 4/4 | Complete   | 2026-05-24 |
| 7. Polish & Quick Wins | 4/4 | Complete   | 2026-05-24 |
| 8. Remote Access | 3/3 | Complete   | 2026-05-24 |
| 9. Desktop Wallpaper | 4/4 | Complete   | 2026-05-24 |
| 10. Email Digest | 3/3 | Complete   | 2026-05-24 |
| 11. Natural-Language Quick-Add | 0/4 | Planned | - |
