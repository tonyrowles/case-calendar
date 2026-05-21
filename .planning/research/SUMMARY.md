# Project Research Summary

**Project:** Case Calendar
**Domain:** Self-hosted single-user legal deadline tracker (solo practitioner, local-first)
**Researched:** 2026-05-20
**Confidence:** HIGH

---

## Reconciliation Note: Stack vs. Architecture Conflict

ARCHITECTURE.md was written assuming Next.js (App Router, Route Handlers, Server Actions, `instrumentation.ts`, `/wallpaper` as a Next page). STACK.md explicitly ruled out Next.js and selected Hono + Vite + React SPA. **STACK.md governs.** All architecture insights are ported to the Hono/Vite world throughout this summary:

| ARCHITECTURE.md (Next.js) | Translated to Hono + Vite |
|---------------------------|---------------------------|
| `app/api/**/route.ts` Route Handlers | Hono route files in `src/server/routes/` |
| Server Actions | Not applicable; all mutations go through the Hono JSON API |
| `instrumentation.ts` init hook | Startup code in `src/server/index.ts`; workers initialized there |
| `next start` binding | `@hono/node-server` adapter; bind to `127.0.0.1:3747` |
| `app/wallpaper/page.tsx` | React route `/wallpaper` in the Vite SPA; served by the same Hono static-file handler |
| Cron workers in `lib/workers/` | `src/server/workers/wallpaper.ts`, `src/server/workers/email.ts`; imported and started in `src/server/index.ts` |

No architecture insights are dropped. Schema (TEXT ISO dates, denormalized case_label, PRAGMAs), Tailscale Serve for Phase 2 remote access, Playwright for wallpaper screenshot, the case-as-label to case-as-entity migration path, and all anti-patterns carry forward unchanged.

---

## Executive Summary

Case Calendar is a self-hosted, single-user legal deadline tracker: a focused CRUD tool with a calendar view, a date-grouped list view, and a typed/color-coded deadline model. The domain is high-stakes. Missed court deadlines are the leading cause of legal malpractice claims, which means correctness and visibility must be treated as safety requirements, not UX polish. The app's core value — "never lose a deadline" — demands that the tool be always-on, always-accurate, and instantly readable. This shapes every architecture, UX, and deployment decision.

The recommended approach is a Hono 4.12 JSON API backend (Node 22 LTS, `@hono/node-server`) serving a Vite 7 + React 19 SPA frontend, with SQLite via Drizzle ORM and `better-sqlite3`. This stack is deliberately lightweight: one SQLite file, no Docker in Phase 1, no cloud dependencies, no mandatory auth. The app runs with `npm run dev` during development and under NSSM (Windows service) for always-on production use. Phase 2 hooks — the `/wallpaper` React route stub, `src/server/workers/` directory, `127.0.0.1` binding, explicit CORS origin, and a `req.user` placeholder — are planted in Phase 1 code so no Phase 1 files need to change when remote access, wallpaper generation, or email digest are wired up.

The three highest risks are all preventable at Phase 1: (1) UTC midnight drift silently shifting deadlines one day earlier in US timezones — a malpractice-level bug if undetected; (2) silent save failures where a toast dismisses before the user notices a write error, causing a deadline to be believed-saved but unwritten to disk; and (3) the app dying at reboot because it was started with `npm run dev` instead of being registered as a Windows service. All three must be resolved before the app handles real client data.

---

## Key Findings

### Recommended Stack

The stack is entirely local-first and avoids any runtime dependency that requires cloud connectivity. Hono was chosen over Express (no native TypeScript, slow benchmarks), Fastify (heavier), and Next.js (App Router complexity brings zero return for a local single-page tool). Bun was considered but rejected for Windows: prebuilt-binary reliability issues and the fatal flaw that `bun build --compile` embeds SQLite read-only — all writes are lost on exit, which is catastrophic for a deadline tracker.

**Core technologies:**
- **Node.js 22 LTS** — runtime; required by Vite 7 (dropped Node 18); reliable Windows prebuilt binaries
- **Hono 4.12 + `@hono/node-server` 2.0** — API server; 14 KB, Web Standards base; serves the built SPA via `serveStatic`
- **React 19.2 + Vite 7** — SPA frontend; Oxc-powered HMR (no Babel); native ES module dev experience
- **TypeScript 5.8+** — both client and server; end-to-end type safety from DB schema to React component
- **SQLite via `better-sqlite3` 11.x** — one file, zero server, synchronous (no event-loop complexity at single-user scale)
- **Drizzle ORM 0.40.x + drizzle-kit 0.31.x** — 7.4 KB, zero external binary (unlike Prisma); `drizzle-kit push` for rapid schema iteration
- **Tailwind CSS v4 + `@tailwindcss/vite` plugin** — CSS-first config (no `tailwind.config.js`), 5x faster builds, Vite-native
- **shadcn/ui** — code-owned components (not a dependency); Resizable (react-resizable-panels), Command (cmdk), Calendar (react-day-picker v9), Dialog, Popover
- **FullCalendar 6.x (MIT plugins only)** — only open-source calendar with production-grade month/week views, JSX event rendering, React integration; MIT tier covers 100% of Phase 1 needs; do NOT use react-big-calendar (stagnant, last release 1+ year ago)
- **react-hook-form 7.76 + Zod 4** — shared schema; one Zod definition drives server-side API validation (Hono middleware) and client-side form validation
- **TanStack Query 5.x** — server-state cache; `useQuery` / `useMutation` / `invalidateQueries` pattern
- **date-fns 3.x** — tree-shakable; used internally by react-day-picker; consistent date utility across the stack

**Deployment story:**
- Dev: `concurrently` runs `tsx watch src/server/index.ts` (Hono on `:3747`) and `vite` (SPA on `:5173` with proxy to `:3747`)
- Production: `vite build` to `dist/`; Hono serves `dist/` via `serveStatic`; NSSM registers the Node process as a Windows service with auto-restart on boot

**What NOT to use:** Next.js, Prisma, react-big-calendar, Moment.js, Electron, Docker (Phase 1), Redux Toolkit, Bun (Phase 1 Windows), FullCalendar Premium.

### Expected Features

The legal domain is unambiguous about table stakes: every competitor (MyCase, PracticePanther, LawToolBox, Smokeball, Clio) provides calendar views, typed deadlines, color-coding, case filtering, and overdue visual states. Missing any of these makes the tool feel untrustworthy to a lawyer. The ultrawide multi-pane layout and strong keyboard shortcuts are genuine differentiators — no legal tool reviewed was designed for 32:9 or invested in keyboard navigation.

**Must have (table stakes — Phase 1):**
- Deadline CRUD via modal form (four fields: date, case label, type, description)
- Typed deadlines with color-coding (~8 core types — see vocabulary below)
- Overdue and today visual differentiation (color shift, not just a badge — red for overdue, amber for today)
- Calendar month view (FullCalendar dayGrid)
- Date-grouped list view (Today / This Week / Next Week / Later buckets)
- Filter by case label, deadline type, and date range
- Quick-filter chips (Overdue / Today / This Week / This Month / All)
- Ultrawide multi-pane layout: calendar (left) + list (center) + detail/form (right), collapsing gracefully to smaller screens
- Keyboard shortcuts: `n` new, `e` edit, `Delete` delete, `t` today, `j`/`k` forward/back, `Esc` close modal, `?` help
- Case label autocomplete (from `SELECT DISTINCT case_label FROM deadlines`)
- Mark complete toggle (keeps list clean; overdue = past + not complete)
- Page title deadline count ("Case Calendar (3 due today)" — visible across Chrome tabs)

**Should have (Phase 1.x, after stability):**
- iCal / webcal feed export — low cost, high value; one-way export, no sync complexity; CosmoLex and LawToolBox both offer this
- URL deep-linking to date/case — SPA routing; makes bookmarking and filter-sharing work
- `g` go-to-date shortcut — Google Calendar pattern
- Same-day density badge on calendar cells
- Quick-duplicate deadline — simpler than recurring events

**Defer (Phase 2+):**
- Remote access — Phase 2; requires network exposure and Tailscale Serve
- Wallpaper render endpoint (full feature) — Phase 2; Playwright screenshot of `/wallpaper` React route
- Email digest — Phase 3; node-cron + nodemailer
- Natural-language quick-add — Phase 4; cmdk (`Command` from shadcn) is already included as the shell

**Locked decisions:**

*Deadline type vocabulary:* Launch with ~8 core types. Color discrimination degrades above 10 categories. The color palette is a Phase 1 lock — the Phase 2 wallpaper renderer inherits it directly and must not require changes.

| Type | Color |
|------|-------|
| Filing / Submission | Blue |
| Hearing | Red |
| Deposition | Orange |
| Statute of Limitations (SOL) | Purple |
| Response / Opposition | Green |
| Status Conference | Teal |
| Discovery Cutoff | Yellow-Orange |
| Trial | Dark Red / Crimson |
| Other | Gray (mandatory catch-all) |

User finalizes this list during requirements. Keep "Other" as a mandatory catch-all. Do not exceed ~9 types — more categories degrade color discrimination.

*Cases are labels, not entities:* Phase 1 stores `case_label` as a denormalized TEXT column on the `deadlines` table. No `cases` table. Autocomplete is `SELECT DISTINCT case_label`. The migration path to a normalized `cases` table (when docket number or client metadata is wanted) is fully scripted in ARCHITECTURE.md and is a two-file Drizzle change. Trigger: "I want to add metadata to cases." If that never happens, the denormalized model is correct indefinitely.

*iCal export:* Low-cost Phase 1.x candidate. Data model is stable after Phase 1; the endpoint is a read-only projection. User should confirm during requirements whether they want this in Phase 1 or 1.x.

### Architecture Approach

The system is a Hono JSON API backed by a single SQLite file, with a React SPA frontend built by Vite. All components live in one Node.js process. There is no server rendering, no serverless functions, and no external services. The SQLite singleton (`src/server/db.ts`) is instantiated once at startup with WAL mode and `SYNCHRONOUS = NORMAL`; all route handlers and workers import from it. The React SPA communicates with Hono exclusively through `fetch` calls managed by TanStack Query.

**Translated project structure (Hono + Vite):**
```
case-calendar/
├── src/
│   ├── server/
│   │   ├── index.ts          # Hono app; @hono/node-server; binds 127.0.0.1:3747; starts workers (Phase 2)
│   │   ├── db.ts             # Singleton better-sqlite3 + Drizzle; WAL PRAGMAs here
│   │   ├── schema.ts         # Drizzle table definitions (single source of truth)
│   │   ├── queries.ts        # getDeadlines, createDeadline, updateDeadline, deleteDeadline
│   │   ├── routes/
│   │   │   ├── deadlines.ts  # GET /api/deadlines, POST /api/deadlines
│   │   │   ├── deadline.ts   # GET/PUT/DELETE /api/deadlines/:id
│   │   │   └── wallpaper.ts  # POST /api/wallpaper/regenerate (Phase 2 stub)
│   │   └── workers/          # Phase 2+ — directory exists; no wiring in Phase 1
│   │       ├── wallpaper.ts  # Playwright screenshot job (empty in Phase 1)
│   │       └── email.ts      # node-cron + nodemailer digest (empty in Phase 1)
│   └── client/
│       ├── main.tsx
│       ├── App.tsx
│       ├── routes/
│       │   ├── Home.tsx      # Three-pane main view
│       │   └── Wallpaper.tsx # /wallpaper route — Phase 1 stub; 7680x2160 CSS layout
│       ├── components/
│       │   ├── CalendarPane.tsx
│       │   ├── ListPane.tsx
│       │   ├── DeadlineDetail.tsx
│       │   ├── DeadlineForm.tsx
│       │   └── FilterBar.tsx
│       └── hooks/
│           └── useDeadlines.ts  # TanStack Query wrapper
├── scripts/
│   └── wallpaper-set.ps1     # Phase 2+: PowerShell to apply PNG as wallpaper (stub in Phase 1)
├── drizzle.config.ts
└── data/
    └── deadlines.db          # SQLite file (gitignored)
```

**Major components:**
1. **Hono server (`src/server/index.ts`)** — API routes + static file serving (`serveStatic` for `dist/`); binds to `127.0.0.1:3747`; initializes DB singleton and workers on startup
2. **SQLite data layer (`src/server/db.ts` + `schema.ts` + `queries.ts`)** — single `better-sqlite3` instance; WAL + `SYNCHRONOUS = NORMAL` + `foreign_keys = ON` + `busy_timeout = 5000`; all queries through named functions in `queries.ts`
3. **React SPA (`src/client/`)** — three-pane ultrawide layout via `react-resizable-panels`; TanStack Query for server state; FullCalendar for the calendar pane; shadcn/ui throughout
4. **`/wallpaper` React route** — stub in Phase 1; full-page component styled at 7680×2160 showing next 14 days with overdue deadlines; same color palette as the main app; Phase 2 adds Playwright to screenshot this URL
5. **Background workers (`src/server/workers/`)** — directory stubbed in Phase 1; Phase 2 fills in `wallpaper.ts` and `email.ts` and adds import calls to `server/index.ts`

**Key patterns:**
- Single DB singleton — `better-sqlite3` is synchronous; multiple instances cause WAL write-lock contention
- Server-side filter API — pass `?case=&type=&from=&to=` to Drizzle WHERE; never fetch all rows and filter client-side
- All date grouping in the browser — "today," "this week," "overdue" computed on the client using `Intl.DateTimeFormat('en-CA').format(new Date())`; never server-side (WSL defaults to UTC, causing off-by-one during evening hours)
- Pessimistic mutations — wait for server confirmation before updating the UI; SQLite writes on localhost are sub-10ms

### Critical Pitfalls

The following are non-negotiable safety items. Each must surface as an explicit acceptance criterion in Phase 1, not as optional polish.

1. **UTC midnight drift — store dates as TEXT ISO strings; never pass through `new Date()`** — The ECMAScript spec treats bare `YYYY-MM-DD` strings as UTC midnight. In any US timezone (UTC-5 to UTC-8), `new Date("2026-06-15")` is the previous day at 7–10 PM local time. The calendar renders the deadline one day early. This is a malpractice-level bug. Store as `TEXT` in SQLite; transport as strings over the API; parse on the client with `const [y,m,d] = str.split('-').map(Number); new Date(y, m-1, d, 12, 0, 0)` (local noon). Test with `TZ=America/Chicago`; assert dates round-trip without shifting. All calendar grid placement must use string-split arithmetic, never `new Date(str).getDay()`.

2. **SQLite WAL backup — use `VACUUM INTO`, never copy the `.db` file while the server is running** — WAL mode splits live data across `deadlines.db` and `deadlines.db-wal`. Copying only the `.db` file produces a snapshot missing all uncheckpointed writes. Run `VACUUM INTO 'data/backups/deadlines-YYYY-MM-DD.db'` on startup; keep 30 days; log the backup path prominently. "Copy the .db file" is not a valid backup procedure.

3. **Pessimistic save UX — no auto-dismissing toasts as sole save confirmation** — If a mutation fails, an auto-dismiss toast disappears while the user is focused on the form. They believe the deadline was saved; it was not. Wait for server confirmation before updating the UI. Error state must be persistent and in-context (inline "Save failed — retry?" banner that stays until dismissed or retry succeeds). A "last saved" timestamp below the submit button gives the user ground truth. Auto-dismiss is acceptable only for success; never for failure.

4. **Windows service for production use — not `npm run dev`** — `npm run dev` disappears at reboot. The tool has one job: be there when the lawyer opens it. Configure NSSM as a Windows service before the app handles real client data. Document this as a mandatory first-run setup step, not an optional convenience. Recommended port: `3747` (memorable, unlikely to conflict with anything).

5. **`127.0.0.1` binding and explicit CORS origin from day one** — Node.js defaults to `0.0.0.0`, making the app reachable on the entire local network with zero auth. Bind Hono to `127.0.0.1:3747` in Phase 1. Set CORS origin explicitly. Phase 2 remote access works via Tailscale Serve routing to localhost — the binding does not need to change. Add a `req.user` placeholder in every route handler context so Phase 2 can insert real identity without touching route logic.

---

## Implications for Roadmap

### Phase 1: Local MVP — Core CRUD + Views + Safety Baseline

**Rationale:** The entire app's value rests on this phase. Safety items (date accuracy, WAL backup, pessimistic save UX, NSSM service) are acceptance criteria, not polish — they cannot slip because the first time real client data is entered, correctness matters.

**Delivers:** Fully functional local deadline tracker — create, edit, delete deadlines; calendar view; date-grouped list view; filtering; ultrawide multi-pane layout; keyboard shortcuts; always-on Windows service.

**Build order (synthesized from all four researchers):**

1. **Project scaffold** — Vite + React SPA + Hono server; `concurrently` dev script; TypeScript for both; port `3747` locked; `127.0.0.1` binding; explicit CORS origin set from day one
2. **SQLite setup** — `data/deadlines.db`; WAL + `SYNCHRONOUS = NORMAL` + `foreign_keys = ON` + `busy_timeout = 5000` in `src/server/db.ts`; `VACUUM INTO` backup on startup; startup log confirms PRAGMA values
3. **Drizzle schema + migrations** — `deadlines` table: `date TEXT NOT NULL` (never integer/timestamp), `case_label TEXT`, `type TEXT` (enum, ~8 types), `description TEXT`, `color TEXT NULL`, `completed_at TEXT NULL`; indexes on `date`, `case_label`, `type`; `drizzle-kit push`
4. **Data layer** — `src/server/queries.ts`: `getDeadlines(filters)`, `createDeadline`, `updateDeadline`, `deleteDeadline`; filter params go to Drizzle WHERE; no client-side filtering of all-rows responses
5. **Hono API routes** — thin wrappers over query functions; Zod 4 request validation via Hono middleware; verify with curl before any UI work
6. **`parseLocalDate` utility + date tests** — `const [y,m,d] = str.split('-').map(Number); return new Date(y, m-1, d, 12, 0, 0)`; tests run with `TZ=America/Chicago` and `TZ=America/New_York`; assert no date shift; DST boundary cases (last Sunday in March, first Sunday in November)
7. **TanStack Query setup + `useDeadlines` hook** — `useQuery` for list; `useMutation` + `invalidateQueries(['deadlines'])` for mutations; pessimistic update (wait for server response)
8. **List view** — simplest useful UI; date-grouped display (Today / This Week / Next Week / Later) computed client-side via `Intl.DateTimeFormat('en-CA').format(new Date())`; overdue visual state; quick-filter chips
9. **Deadline form** — react-hook-form + Zod 4; `autocomplete="off"` on form element; date-only picker (react-day-picker via shadcn Calendar); case label autocomplete from `SELECT DISTINCT`; type dropdown with locked vocabulary; pessimistic save with persistent error state + "last saved" timestamp; **first shippable moment: user can add a deadline and see it in the list**
10. **Calendar view** — FullCalendar dayGrid; color-coded events by type using the locked palette; click cell pre-fills date in form; `parseLocalDate` for all grid placement
11. **Filter bar** — case label dropdown, type checkboxes, date range presets; filter state persisted in URL query params
12. **Ultrawide multi-pane layout** — `react-resizable-panels` (shadcn Resizable); three columns: calendar / list / detail-form; responsive collapse for smaller screens
13. **Keyboard shortcuts** — global `keydown` listener; disabled when modal/input is focused; `n` new, `e` edit, `Delete` delete, `t` today, `j`/`k` nav, `Esc` close, `?` help modal
14. **Page title deadline count** — `document.title` updated dynamically; visible across Chrome tabs
15. **`/wallpaper` React route stub** — React route at `/wallpaper`; renders next 14 days at 7680×2160 CSS; same color palette; no worker code; route exists so Phase 2 adds Playwright without any Phase 1 file changes
16. **`src/server/workers/` directory stub** — empty `wallpaper.ts` and `email.ts` files; no imports wired yet; directory structure ready; `scripts/wallpaper-set.ps1` placeholder
17. **NSSM Windows service setup** — documented as mandatory first-run step; `AppEnvironmentExtra TZ=America/New_York` (user's actual timezone); `AppStdout`/`AppStderr` log paths; startup verification checklist

**Avoids:** UTC midnight drift, WAL backup corruption, silent save failure, `0.0.0.0` exposure, browser autofill privacy leak, `npm run dev` as production startup, `SYNCHRONOUS = OFF`.

**Phase 1 acceptance checklist (from PITFALLS.md):**
- [ ] Date round-trip test passes with `TZ=America/Chicago`
- [ ] DST boundary test passes (last Sunday in March, first Sunday in November)
- [ ] Startup log shows `journal_mode=wal` and `synchronous=1` (NORMAL)
- [ ] Backup file validates: `sqlite3 backup.db "SELECT COUNT(*) FROM deadlines;"`
- [ ] Simulate 500 on save — persistent error UI appears, not an auto-dismiss toast
- [ ] `netstat` shows `127.0.0.1:3747`, not `0.0.0.0`
- [ ] No autofill dropdown on case label field (DevTools check)
- [ ] No external network calls in 5 minutes of normal use (DevTools Network tab)
- [ ] Machine rebooted — app running without manual intervention

---

### Phase 1.x: Polish + Low-Cost Differentiators

**Rationale:** After Phase 1 data model is stable and the app is in daily use, low-cost features can be added with minimal risk of churn.

**Delivers:** iCal export, URL deep-linking, `g` go-to-date shortcut, same-day density badge, quick-duplicate.

**Key items:**
- iCal / webcal feed — `GET /api/deadlines.ics`; static `.ics` generation from the Hono route; filtered by case/type; `webcal://` URL for Outlook/Apple Calendar subscription
- URL deep-linking — React Router params for `?case=&from=&to=&type=`; filter state survives bookmarks and sharing
- `g` shortcut — date-picker popover; navigate calendar to entered date
- Same-day density badge — FullCalendar `moreLinkContent` or custom event count per day cell
- Quick-duplicate — copy deadline form pre-filled from selected deadline

**Research flag:** No deeper research needed — all standard web patterns.

---

### Phase 2: Remote Access + Desktop Wallpaper

**Rationale:** Two independent but architecturally complementary features — both make the app's data visible outside the primary browser session. Neither requires schema changes. Phase 1 stubs make both cheap to add.

**Delivers:** App reachable from phone and travel laptop via Tailscale; dynamic desktop wallpaper showing next 14 days, updated on deadline save and on a 30-minute cron.

**Remote access (Tailscale Serve):**
- `tailscale serve https / --bg http://localhost:3747` — zero app code change
- Tailscale ACLs are the access control layer; peer-to-peer (client data never transits Cloudflare servers); recommended over Cloudflare Tunnel for legal confidentiality
- Phase 1's `127.0.0.1` binding + Tailscale's own network interface means Windows Firewall rule unchanged
- The `req.user` placeholder from Phase 1 makes adding identity checks additive, not a refactor

**Wallpaper generation:**
- Wire up `src/server/workers/wallpaper.ts` and import it in `server/index.ts`
- Playwright screenshots the `/wallpaper` React route at `{ width: 7680, height: 2160 }`
- Write to a new filename each generation (`wallpaper-{timestamp}.png`) — never overwrite in place; Windows caches by path
- Trigger: `node-cron` every 30 minutes + immediate debounced re-render on any deadline mutation (hook point stubbed in Phase 1 mutation path)
- Use `IDesktopWallpaper` COM interface (not `SystemParametersInfo`) — Windows 11 broke `WM_SETTINGCHANGE` broadcast; `IDesktopWallpaper` supports per-monitor assignment and handles the user's primary ultrawide correctly
- Wallpaper image includes a "last updated" timestamp in a corner

**Research flag:** Wallpaper pipeline needs a research phase during planning. `IDesktopWallpaper` COM interface from PowerShell/Node, per-monitor DPI query for the 57" Odyssey Neo G9, and Windows 11 wallpaper-setting API changes are documented pitfalls with non-obvious correct approaches. Remote access (Tailscale Serve) is well-documented and does not need a research phase.

---

### Phase 3: Email Digest

**Rationale:** Proactive ambient awareness. The user does not have to remember to open the app. Fully additive — zero schema changes; one new worker file and one SMTP config.

**Delivers:** Daily digest at 7:00 AM listing deadlines for the next 14 days, grouped by date with type and case label.

**Implementation:**
- `src/server/workers/email.ts`: `node-cron` `'0 7 * * *'`; calls `getDeadlines({ from: today, to: daysFromNow(14) })`; builds plain-text + HTML digest
- SMTP config in `.env.local` (host, port, from, to); local relay or personal SMTP
- NL quick-add Phase 4 hook: the `Command` (cmdk) shell from shadcn is already in Phase 1; Phase 4 wires `POST /api/deadlines/parse`

**Research flag:** No research phase needed — nodemailer + node-cron is extremely well-documented. SMTP relay configuration is the only friction point and is user-specific.

---

### Phase 4: Natural-Language Quick-Add

**Rationale:** Power-user shortcut for faster deadline entry. The cmdk shell is already present. Phase 4 wires it to an NL parser.

**Delivers:** `Cmd/Ctrl+K` opens a command bar; user types "Smith deposition June 15"; `POST /api/deadlines/parse` returns structured `{ caseLabel, type, date, description }`; form pre-fills for user confirmation before save.

**Safety constraint (non-negotiable):** User must always confirm parsed output before save. Never auto-save NL output. Hallucinated dates are a malpractice risk.

**Research flag:** LLM integration and local Ollama setup need a research phase during planning.

---

### Phase Ordering Rationale

- Phase 1 first because nothing downstream is meaningful without a reliable, accurate, always-on local app
- Safety items are Phase 1 acceptance criteria — they cannot slip to "we'll fix it later" because the first time real client data is entered, correctness matters absolutely
- Phase 1.x before Phase 2 because the data model should stabilize before iCal export format is locked in
- Phase 2 bundles remote access and wallpaper because Phase 1 stubs (the `/wallpaper` route, the `127.0.0.1` binding, the `req.user` placeholder, the workers directory) make both cheap to add together
- Phase 3 (email) before Phase 4 (NL) because email is simpler and immediately valuable; NL parsing carries hallucination risk that warrants a later, better-informed design

### Phase 2+ Hooks Planted in Phase 1

These stubs and conventions make Phase 2 cheap. The roadmap must track them explicitly as deliverables within Phase 1.

| Hook | Phase 1 Location | Phase 2+ Purpose |
|------|-----------------|------------------|
| `/wallpaper` React route | `src/client/routes/Wallpaper.tsx` | Playwright screenshots this URL; route exists so Phase 2 adds no new routes |
| `src/server/workers/` directory | Empty `wallpaper.ts` and `email.ts` | Phase 2 fills in; `server/index.ts` is already structured to import them |
| `127.0.0.1:3747` binding | `src/server/index.ts` | Tailscale Serve routes to localhost; binding does not change in Phase 2 |
| `req.user` placeholder | Every Hono route handler context | Phase 2 inserts real identity check without touching route logic |
| Explicit CORS origin | `src/server/index.ts` | Phase 2 adds the Tailscale hostname to the allowed origins list |
| Mutation hook point | `src/server/queries.ts` mutation functions | Phase 2 wallpaper worker subscribes; on-save invalidation without modifying query functions |
| `DEADLINE_TYPE_COLORS` constant | Shared client constant | Wallpaper renderer uses the same map; palette locked in Phase 1 |
| `scripts/wallpaper-set.ps1` | Project root | File exists from Phase 1; Phase 2 calls it from the worker |

### Research Flags

**Needs research phase during planning:**
- **Phase 2 (Wallpaper generation):** `IDesktopWallpaper` COM interface from PowerShell/Node.js; per-monitor DPI query for the 57" Odyssey Neo G9 physical pixels; Windows 11 wallpaper API changes; Playwright viewport/screenshot at 7680×2160; debounce pattern for on-save invalidation
- **Phase 4 (NL quick-add):** Local Ollama setup and model selection; OpenAI API integration; hallucination risk mitigation for date parsing; command palette UX with confirmation flow

**Standard patterns (skip research phase):**
- **Phase 1:** Hono + Vite + Drizzle + SQLite + shadcn/ui + TanStack Query — all well-documented; verified against official sources
- **Phase 1.x:** iCal generation, URL deep-linking, keyboard shortcuts — standard web patterns
- **Phase 2 (Tailscale remote access):** Official Tailscale Serve docs are complete and the pattern is straightforward
- **Phase 3 (Email digest):** nodemailer + node-cron — extensive documentation

---

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | Verified via Context7, official docs (hono.dev, vite.dev, orm.drizzle.team, ui.shadcn.com), and live npm for version compatibility. All version compatibility cross-checked. |
| Features | HIGH | Competitor analysis across 10 legal practice management tools. Table-stakes features well-established in the domain. |
| Architecture | HIGH (patterns) / MEDIUM (Phase 2 wallpaper) | Core patterns are well-established. Phase 2 wallpaper pipeline requires hands-on validation on the actual hardware. |
| Pitfalls | HIGH (date/TZ, SQLite, security) / MEDIUM (wallpaper Windows API) | UTC midnight drift and WAL backup issues are spec-documented with concrete test cases. Windows wallpaper API pitfalls are documented but hardware-specific. |

**Overall confidence:** HIGH for Phase 1. MEDIUM for Phase 2 wallpaper specifics (hardware-dependent; needs research phase during planning).

### Gaps to Address

- **User's actual timezone:** NSSM service config and `TZ` environment variable need the user's specific Windows timezone string (e.g., `America/New_York`). Confirm during requirements.
- **Deadline type vocabulary finalization:** Research recommends 8 core types with a specific color palette. User must confirm or adjust during requirements. This is a Phase 1 lock — the wallpaper renderer inherits the palette.
- **iCal export timing:** Research rates it low-cost and high-value as Phase 1.x. User may want it in Phase 1 proper. Flag for requirements discussion.
- **Port selection:** `3747` is the recommendation. User should confirm no other local service uses it.
- **Wallpaper layout intent:** Phase 1 stubs the `/wallpaper` route. The information density and layout for the 7680×2160 render should be sketched in Phase 1 requirements — what does the user want to see on the wallpaper?
- **Email SMTP setup:** Phase 3 needs a relay or local mail server. User should have a preference before Phase 3 planning.
- **Week start day:** US legal work week is Monday–Friday; FullCalendar defaults to Sunday. Confirm user preference during requirements.

### Open Questions (For Requirements Discussion — Not Blocking Phase 1 Planning)

1. What is the exact list of ~8 deadline types and their confirmed colors?
2. Should iCal export be in Phase 1 or Phase 1.x?
3. What should the wallpaper view show — next 14 days, next 30 days, overdue section?
4. Is there a secondary monitor attached to the ultrawide? (Affects Phase 2 per-monitor wallpaper assignment.)
5. What SMTP setup is available for Phase 3 email digest?
6. Should "mark complete" hide deadlines from the default view immediately, or after a grace period?
7. Should filter state persist across sessions (localStorage/URL) or reset to "This Week" on each load?
8. Should the color palette be user-configurable per type, or is the locked palette sufficient for the foreseeable future?

---

## Sources

### Primary (HIGH confidence)

- Context7 `/llmstxt/hono_dev_llms_txt` — Hono Node.js adapter, `serveStatic`, `@hono/node-server` 2.0
- Context7 `/llmstxt/orm_drizzle_team_llms_txt` — Drizzle SQLite + better-sqlite3 integration
- Context7 `/fullcalendar/fullcalendar-docs` — React integration, plugin architecture, MIT license scope
- Context7 `/react-hook-form/react-hook-form` — `useForm`, `handleSubmit` patterns
- https://hono.dev/docs/getting-started/nodejs — official Node.js adapter docs
- https://vite.dev/blog/announcing-vite7 — Node 22 requirement, Oxc React Refresh
- https://orm.drizzle.team/docs/get-started/sqlite-new — better-sqlite3 setup, official
- https://ui.shadcn.com/docs/changelog/2025-06-calendar — Calendar component react-day-picker v9 upgrade
- https://fullcalendar.io/license — MIT vs Premium plugin split, official
- https://bun.com/docs/bundler/executables — SQLite embedding limitation (read-only in compiled binary), official
- https://tc39.es/ecma262/#sec-date-time-string-format — ECMAScript spec: date-only strings treated as UTC midnight
- https://sqlite.org/wal.html — WAL mode documentation, official
- https://tailscale.com/kb/1242/tailscale-serve — Tailscale Serve, official
- https://playwright.dev/docs/screenshots — Playwright screenshot API, official
- https://learn.microsoft.com/en-us/answers/questions/5771029/windows-11-changing-wallpaper-in-the-settings-app — Windows 11 `WM_SETTINGCHANGE` breaking change

### Secondary (MEDIUM confidence)

- https://sqlite.work/ensuring-consistent-backups-in-sqlite-wal-mode-without-disrupting-writers/ — WAL backup safety, `VACUUM INTO`
- https://oneuptime.com/blog/post/2026-02-02-sqlite-production-setup/view — SQLite production PRAGMA recommendations
- https://www.ankri.de/nssm/ — NSSM Windows service configuration
- https://caretlegal.com/blog/malpractice-for-missed-deadlines-a-litigators-constant-fear-how-to-curb-it/ — legal malpractice deadline statistics
- https://intellizu.com/articles/cloudflare-tunnel-vs-tailscale/ — Tailscale vs Cloudflare Tunnel comparison
- Legal calendar competitor feature analysis: MyCase, PracticePanther, LawToolBox, CosmoLex, Tabs3, CARET Legal (official feature pages)
- npm-compare.com — react-big-calendar last release date (confirmed stagnant)
- Zod v4 release (14x faster): InfoQ Aug 2025, cross-referenced against zod.dev

### Tertiary (LOW confidence)

- Windows DPI/per-monitor wallpaper via `IDesktopWallpaper` — documented in PITFALLS.md; requires validation on the user's actual hardware
- Playwright cold-start time estimate (~2–5s for wallpaper generation) — community estimate; measure on target machine

---

*Research completed: 2026-05-20*
*Ready for roadmap: yes*
