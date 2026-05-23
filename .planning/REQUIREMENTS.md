# Requirements: Case Calendar

**Defined:** 2026-05-20
**Core Value:** Never lose a deadline — every upcoming case deadline visible at a glance, editable in seconds, reachable without hunting through tabs.

## v1 Requirements

Requirements for initial release (Phase 1: Local MVP). Each maps to a roadmap phase via the Traceability table.

### Data Model (DATA)

- [x] **DATA-01**: A deadline has exactly these fields — date (date-only, no time-of-day), case label (free-text string), type (reference to a row in the types table), description (free-text), `completed_at` timestamp nullable, created/updated timestamps
- [x] **DATA-02**: Dates are stored as ISO 8601 TEXT strings (`"YYYY-MM-DD"`) in SQLite — never as integer timestamps or `Date` objects
- [x] **DATA-03**: Cases are represented as labels (denormalized strings on the deadline row). No `cases` table in v1; case autocomplete is sourced from `SELECT DISTINCT case_label FROM deadlines`
- [x] **DATA-04**: Deadline types are stored in a `deadline_types` table with `name` and `color` columns — editable at runtime, not hard-coded
- [x] **DATA-05**: On first run, the types table is seeded with: Filing, Hearing, Deposition, Statute of Limitations, Response/Opposition, Status Conference, Discovery Cutoff, Trial, Other (palette: blue/red/orange/purple/green/teal/yellow-orange/crimson/gray)
- [x] **DATA-06**: All times in the application — "today," service `TZ` env var, log timestamps — operate in `America/Los_Angeles`

### Deadline CRUD (CRUD)

- [ ] **CRUD-01**: User can create a deadline via a form with fields: date, case label (autocomplete from prior labels), type (dropdown), description
- [x] **CRUD-02**: Form save is pessimistic — UI does not show "saved" until the server confirms write; failed saves show a persistent in-context error banner that survives until the user dismisses or retries (no auto-dismiss toast as sole confirmation)
- [ ] **CRUD-03**: User can edit any field of an existing deadline; edit happens in place (no audit history)
- [ ] **CRUD-04**: User can delete a deadline with one confirmation
- [ ] **CRUD-05**: User can mark a deadline complete; completed deadlines hide from the default view immediately
- [ ] **CRUD-06**: A "Show completed" toggle reveals completed deadlines (greyed/struck-through) in both calendar and list views
- [ ] **CRUD-07**: User can unmark a completed deadline (revert to active)
- [ ] **CRUD-08**: Form field `autocomplete="off"` on every input to prevent browser autofill from leaking deadline text

### Type Management (TYPE)

- [ ] **TYPE-01**: User can add a new deadline type (name + color picker) in a settings panel
- [ ] **TYPE-02**: User can rename an existing deadline type
- [ ] **TYPE-03**: User can change the color of an existing deadline type
- [ ] **TYPE-04**: User can delete a type that has zero associated deadlines; deletion of a type with deadlines is blocked with a clear message
- [ ] **TYPE-05**: The "Other" type is mandatory and cannot be deleted (catch-all)
- [ ] **TYPE-06**: Type colors are read from the database wherever colors render (calendar events, list badges, Phase 2 wallpaper) — no hard-coded color constants in source

### Views (VIEW)

- [x] **VIEW-01**: Calendar view shows a month grid with events placed on their dates, color-coded by type, with a clear visual distinction for today and overdue
- [ ] **VIEW-02**: Calendar week starts on **Sunday**
- [x] **VIEW-03**: List view groups deadlines into buckets — Overdue, Today, This Week, Next Week, Later — in that order; chronological within each bucket
- [x] **VIEW-04**: Today and overdue deadlines are visually distinguished by color shift (not only by badge): overdue red, today amber
- [x] **VIEW-05**: Calendar and list views always reflect the same filtered dataset (single source of truth)
- [ ] **VIEW-06**: Layout is multi-pane on wide screens — calendar pane, list pane, detail/form pane visible simultaneously — using resizable panels
- [ ] **VIEW-07**: Layout is responsive: collapses to single-pane on laptop/phone widths gracefully (no broken state at any width between 360px and 7680px)
- [x] **VIEW-08**: Page `<title>` reflects a deadline count (e.g., "Case Calendar (3 due today)") so the count is visible across browser tabs

### Filtering (FILT)

- [ ] **FILT-01**: User can filter by case label (free-text or pick from prior labels)
- [ ] **FILT-02**: User can filter by deadline type (multi-select)
- [ ] **FILT-03**: User can filter by date range with quick-filter presets (Overdue / Today / This Week / This Month / All)
- [ ] **FILT-04**: All filter state is reflected in the URL query string and is bookmarkable; reloading the URL restores the same view
- [ ] **FILT-05**: A "Clear filters" action returns to the default view (This Week)

### Keyboard (KBD)

- [ ] **KBD-01**: `n` opens the new-deadline form with focus on the case label field
- [ ] **KBD-02**: `e` edits the currently selected deadline
- [ ] **KBD-03**: `Delete` deletes the currently selected deadline (with confirmation)
- [ ] **KBD-04**: `t` jumps the calendar view to today
- [ ] **KBD-05**: `j` / `k` navigate forward / backward through the current list (or calendar dates)
- [ ] **KBD-06**: `Esc` closes any open modal or form
- [ ] **KBD-07**: `?` opens a keyboard-shortcut help overlay
- [ ] **KBD-08**: Keyboard shortcuts are disabled while a text input or contenteditable element is focused (no firing 'n' while typing in a description)
- [ ] **KBD-09**: A `Cmd+K` / `Ctrl+K` command bar opens an empty shell (cmdk component) — no NL parsing in v1, but the trigger and dialog exist so Phase 4 wires it without UI rework

### Safety (SAFE)

These are non-negotiable acceptance criteria. Each maps to a malpractice-class failure mode surfaced in `.planning/research/PITFALLS.md` and must pass before the app handles real client data.

- [ ] **SAFE-01**: Date round-trip test: a deadline created with date `2026-06-15` displays as `2026-06-15` everywhere in the app when run with `TZ=America/Los_Angeles` and `TZ=America/Chicago` and `TZ=America/New_York` — never as `2026-06-14`
- [ ] **SAFE-02**: DST boundary test: deadlines on the day before, day of, and day after both DST transitions (last Sunday in March, first Sunday in November) display on the correct date with no off-by-one
- [x] **SAFE-03**: No date-only string is ever passed to `new Date(str)` in the codebase; date parsing uses a `parseLocalDate(y, m, d)` utility that constructs at local noon
- [x] **SAFE-04**: SQLite is configured with `journal_mode=WAL`, `synchronous=NORMAL`, `foreign_keys=ON`, `busy_timeout=5000`; startup log line confirms the active PRAGMA values
- [x] **SAFE-05**: On every server startup, a backup is produced via `VACUUM INTO 'data/backups/deadlines-{YYYY-MM-DD}.db'`; the last 30 days of backups are retained; the backup path is logged prominently
- [x] **SAFE-06**: A simulated server 500 on save produces a persistent in-context error banner; the banner remains until the user dismisses or retries; no toast auto-dismiss is the sole save indicator
- [x] **SAFE-07**: Hono server binds to `127.0.0.1:3747` only — never `0.0.0.0`; verified via `netstat`
- [x] **SAFE-08**: CORS origin is set explicitly (not `*`); only the Vite dev server origin and the local served origin are allowed
- [ ] **SAFE-09**: No external network requests during 5 minutes of normal use (verified via DevTools Network tab) — no analytics, no error-reporting SaaS, no font CDN, no fetched dependency at runtime
- [x] **SAFE-10**: Every Hono route handler receives a `req.user` placeholder context (set to a constant `'local'` value in v1) so Phase 2 can inject real identity without modifying route signatures

### Ops / Deployment (OPS)

- [x] **OPS-01**: `npm run dev` runs Hono server on `127.0.0.1:3747` and Vite SPA on `127.0.0.1:5173` with API proxy
- [ ] **OPS-02**: `npm run build` produces a `dist/` SPA bundle; `npm run start` runs Hono in production mode serving `dist/` via `serveStatic`
- [ ] **OPS-03**: A README section documents NSSM installation as the supported always-on deployment, including the `TZ=America/Los_Angeles` environment variable, `AppStdout`/`AppStderr` log paths, and a post-install verification checklist
- [ ] **OPS-04**: The app survives a Windows reboot: after `nssm install` + reboot, the server is listening on `127.0.0.1:3747` without manual intervention
- [x] **OPS-05**: SQLite file lives at `data/deadlines.db`; `data/` is gitignored

### Phase 2+ Hooks (HOOK)

These deliverables sit in v1 but exist to make later phases cheap. They have no user-visible behavior in v1.

- [ ] **HOOK-01**: A React route exists at `/wallpaper` that renders the next 14 days of deadlines (plus overdue) in a 7680×2160 CSS layout using the same color palette as the main app; the route is reachable in the browser but not linked from the main UI
- [x] **HOOK-02**: A `src/server/workers/` directory exists with empty `wallpaper.ts` and `email.ts` files (named exports only, no logic); the directory structure is in place so Phase 2/3 fills it without restructuring
- [x] **HOOK-03**: A `scripts/wallpaper-set.ps1` placeholder file exists at the project root (empty or a `# TODO` comment) so Phase 2 has a known location for the Windows wallpaper-apply script
- [x] **HOOK-04**: All mutation paths (create/update/delete deadline) emit through a single mutation function in `queries.ts` that has a stub `onMutation()` hook point — Phase 2 wallpaper worker subscribes here without modifying CRUD code
- [x] **HOOK-05**: Type color values flow from the database via a single `useTypeColors()` hook (or equivalent server constant export) — the `/wallpaper` route reads the same source

## v2 Requirements

Deferred. Tracked but not in v1 scope. Reordered roughly by the order in which they'll ship.

### Phase 1.x — Polish & Quick Wins (POLISH)

- **POLISH-01**: iCal / webcal feed export at `GET /api/deadlines.ics`; filtered by case/type via query params; subscribable from Outlook/Apple Calendar
- **POLISH-02**: `g` keyboard shortcut opens a date input; pressing Enter jumps the calendar to that date
- **POLISH-03**: Same-day density badge on calendar cells (count of deadlines that don't fit visually)
- **POLISH-04**: Quick-duplicate action on a deadline (pre-fills new-deadline form with the source values)

### Phase 2 — Remote Access (REMOTE)

- **REMOTE-01**: App is reachable from the user's phone (read-only OK) and travel laptop via Tailscale Serve over the user's tailnet
- **REMOTE-02**: Tailscale Serve config documented; setup is a single `tailscale serve` command, no app code changes
- **REMOTE-03**: CORS origin list updated to include the Tailscale hostname
- **REMOTE-04**: `req.user` placeholder optionally populated from a Tailscale identity header (no full auth UI required for v2)

### Phase 2 — Desktop Wallpaper (WALL)

- **WALL-01**: A background worker generates a PNG screenshot of the `/wallpaper` route at 7680×2160 using Playwright headless Chromium
- **WALL-02**: Worker writes the PNG to `data/wallpaper-{timestamp}.png` (new filename each run; never overwrite — Windows caches by path)
- **WALL-03**: A PowerShell helper script applies the latest PNG as the Windows desktop wallpaper using the `IDesktopWallpaper` COM interface (not `SystemParametersInfo`)
- **WALL-04**: Wallpaper regenerates on a 30-minute `node-cron` schedule
- **WALL-05**: Wallpaper regenerates (debounced) within ~10 seconds of any deadline mutation
- **WALL-06**: Wallpaper renders a "last updated" timestamp visible somewhere on the image so staleness is detectable at a glance
- **WALL-07**: Per-monitor DPI handling verified on the user's 57" Odyssey Neo G9

### Phase 3 — Email Digest (EMAIL)

- **EMAIL-01**: A daily 7:00 AM digest sent via SMTP listing deadlines for the next 14 days, grouped by date with type and case label
- **EMAIL-02**: SMTP config (host/port/from/to) lives in `.env.local`, never committed
- **EMAIL-03**: Digest is sent as both plain-text and HTML parts

### Phase 4 — Natural-Language Quick-Add (NL)

- **NL-01**: The `Cmd/Ctrl+K` command bar (shell from v1) accepts free-text input
- **NL-02**: `POST /api/deadlines/parse` returns a structured `{ caseLabel, type, date, description }` from a free-text string
- **NL-03**: Parsed output pre-fills the new-deadline form; user must confirm before save (no auto-save of NL output — hallucinated dates are a malpractice risk)
- **NL-04**: Parser model choice (local Ollama vs hosted) documented in PROJECT.md Key Decisions after Phase 4 research

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
|---------|--------|
| Multi-user / firm-wide / sharing | Solo practitioner; auth and access control would dominate v1 complexity for no benefit |
| Full matter management (notes, documents, parties, contacts) | Owned by existing tools (Clio, MyCase); competing there is out of scope for a focused deadline tracker |
| Court-rules auto date math (compute deadlines from triggers, jurisdiction holidays, local rules) | High value but separate-product scope; competitors literally acquired companies to add this. Deadlines are entered manually in this tool. |
| Time-of-day on deadlines | Date-only matches legal-deadline mental model. Hearing times live in the description field. |
| Audit history / change tracking / version revert | User edits in place and trusts themselves to recall changes. Versioning adds significant complexity. |
| Real-time wallpaper updates (Wallpaper Engine integration, live HTML wallpaper) | Periodic refresh (Phase 2) is sufficient. Real-time pushes scope too far. |
| Mobile-first editing UX | Phone access is read-only per Phase 2 requirements; full editing on phone is not a goal. |
| Proactive in-app alerts / browser push / SMS in Phase 1 | Wallpaper (Phase 2) and email digest (Phase 3) cover the proactive-awareness need. |
| Multi-user-style auth (login pages, user accounts) | Tool is single-user; Tailscale tailnet membership (Phase 2) is the only access boundary needed. |
| Telemetry / analytics / error-reporting SaaS | Client data is privileged; no third-party data collection of any kind. |
| Cloud hosting in Phase 1 | Local-first by deliberate privacy choice; cloud is not a goal even later. Remote access is achieved via Tailscale to the local machine. |
| Mark-complete with grace period (deadlines visible after completion) | User chose "hide immediately + 'Show completed' toggle"; grace-period semantics are not built. |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| DATA-01 | Phase 1 | Complete |
| DATA-02 | Phase 1 | Complete |
| DATA-03 | Phase 1 | Complete |
| DATA-04 | Phase 1 | Complete |
| DATA-05 | Phase 1 | Complete |
| DATA-06 | Phase 1 | Complete |
| CRUD-01 | Phase 1 | Pending |
| CRUD-02 | Phase 1 | Complete |
| CRUD-03 | Phase 4 | Pending |
| CRUD-04 | Phase 4 | Pending |
| CRUD-05 | Phase 4 | Pending |
| CRUD-06 | Phase 4 | Pending |
| CRUD-07 | Phase 4 | Pending |
| CRUD-08 | Phase 1 | Pending |
| TYPE-01 | Phase 4 | Pending |
| TYPE-02 | Phase 4 | Pending |
| TYPE-03 | Phase 4 | Pending |
| TYPE-04 | Phase 4 | Pending |
| TYPE-05 | Phase 4 | Pending |
| TYPE-06 | Phase 4 | Pending |
| VIEW-01 | Phase 2 | Complete |
| VIEW-02 | Phase 2 | Pending |
| VIEW-03 | Phase 3 | Complete |
| VIEW-04 | Phase 3 | Complete |
| VIEW-05 | Phase 3 | Complete |
| VIEW-06 | Phase 5 | Pending |
| VIEW-07 | Phase 5 | Pending |
| VIEW-08 | Phase 3 | Complete |
| FILT-01 | Phase 3 | Pending |
| FILT-02 | Phase 3 | Pending |
| FILT-03 | Phase 3 | Pending |
| FILT-04 | Phase 3 | Pending |
| FILT-05 | Phase 3 | Pending |
| KBD-01 | Phase 5 | Pending |
| KBD-02 | Phase 5 | Pending |
| KBD-03 | Phase 5 | Pending |
| KBD-04 | Phase 5 | Pending |
| KBD-05 | Phase 5 | Pending |
| KBD-06 | Phase 5 | Pending |
| KBD-07 | Phase 5 | Pending |
| KBD-08 | Phase 5 | Pending |
| KBD-09 | Phase 5 | Pending |
| SAFE-01 | Phase 2 | Pending |
| SAFE-02 | Phase 2 | Pending |
| SAFE-03 | Phase 2 | Complete |
| SAFE-04 | Phase 1 | Complete |
| SAFE-05 | Phase 1 | Complete |
| SAFE-06 | Phase 1 | Complete |
| SAFE-07 | Phase 1 | Complete |
| SAFE-08 | Phase 1 | Complete |
| SAFE-09 | Phase 1 | Pending |
| SAFE-10 | Phase 1 | Complete |
| OPS-01 | Phase 1 | Complete |
| OPS-02 | Phase 6 | Pending |
| OPS-03 | Phase 6 | Pending |
| OPS-04 | Phase 6 | Pending |
| OPS-05 | Phase 1 | Complete |
| HOOK-01 | Phase 2 | Pending |
| HOOK-02 | Phase 1 | Complete |
| HOOK-03 | Phase 1 | Complete |
| HOOK-04 | Phase 1 | Complete |
| HOOK-05 | Phase 2 | Complete |
| POLISH-01 | Phase 7 | Pending |
| POLISH-02 | Phase 7 | Pending |
| POLISH-03 | Phase 7 | Pending |
| POLISH-04 | Phase 7 | Pending |
| REMOTE-01 | Phase 8 | Pending |
| REMOTE-02 | Phase 8 | Pending |
| REMOTE-03 | Phase 8 | Pending |
| REMOTE-04 | Phase 8 | Pending |
| WALL-01 | Phase 9 | Pending |
| WALL-02 | Phase 9 | Pending |
| WALL-03 | Phase 9 | Pending |
| WALL-04 | Phase 9 | Pending |
| WALL-05 | Phase 9 | Pending |
| WALL-06 | Phase 9 | Pending |
| WALL-07 | Phase 9 | Pending |
| EMAIL-01 | Phase 10 | Pending |
| EMAIL-02 | Phase 10 | Pending |
| EMAIL-03 | Phase 10 | Pending |
| NL-01 | Phase 11 | Pending |
| NL-02 | Phase 11 | Pending |
| NL-03 | Phase 11 | Pending |
| NL-04 | Phase 11 | Pending |

**Coverage:**
- v1 requirements: 62 total (DATA×6, CRUD×8, TYPE×6, VIEW×8, FILT×5, KBD×9, SAFE×10, OPS×5, HOOK×5)
- v2 requirements: 22 total (POLISH×4, REMOTE×4, WALL×7, EMAIL×3, NL×4)
- Total mapped: 84/84 ✓
- Unmapped: 0 ✓

---
*Requirements defined: 2026-05-20*
*Last updated: 2026-05-21 — traceability populated after roadmap creation*
