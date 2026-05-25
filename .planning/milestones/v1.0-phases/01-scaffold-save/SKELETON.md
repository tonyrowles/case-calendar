# Walking Skeleton — Case Calendar

**Phase:** 1
**Generated:** 2026-05-21

## Capability Proven End-to-End

The lawyer can POST a deadline to `http://127.0.0.1:3747/api/deadlines` from a barebones React form served by Vite on `http://127.0.0.1:5173`, see it stored in `data/deadlines.db`, refresh the browser, and see the row come back via `GET /api/deadlines` — all in one running `npm run dev`.

Plan 01-01 is the only plan that ships this thinnest-possible end-to-end slice. Plans 01-02, 01-03, and 01-04 add safety hardening, schema/seed/hooks, and the production-quality UI on top of the working skeleton without changing its architectural decisions.

## Architectural Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Runtime | Node.js 22 LTS (works on Node 24) | CLAUDE.md pin; better-sqlite3 12.x prebuilds available for Windows x64 + Node 22. |
| Backend framework | Hono 4.12 + `@hono/node-server` 2.0 | Locked stack. Web Standards + minimal; supports `hostname` option for SAFE-07 127.0.0.1 bind. |
| Frontend framework | React 19.2 | Locked stack. Stable, concurrent rendering, universal ecosystem. |
| Build tool | Vite 7.3.x (NOT Vite 8) | RESEARCH.md §Standard Stack: Vite 7 is conservative for scaffold; Vite 8 (Rolldown) is brand new in 2026. Same Node requirements either way. |
| TypeScript | 6.0.3 | RESEARCH.md §State of the Art: drift from CLAUDE.md (5.8+) — TS 6 requires `"types": ["node"]` in `tsconfig.server.json`. Deviation called out in 01-01 notes. |
| Database | SQLite via better-sqlite3 12.x | Locked stack; CLAUDE.md drift from 11.x → 12.x is API-compatible. |
| ORM | Drizzle 0.45.x + drizzle-kit 0.31.x | Locked stack; CLAUDE.md drift from 0.40 → 0.45 is additive. |
| Schema lifecycle | `drizzle-kit push` (no migration files in Phase 1) | CONTEXT.md D-Drizzle migrations: fast iteration during MVP; switch to versioned migrations in Phase 6. |
| Styling | Tailwind v4 via `@tailwindcss/vite` | Locked stack; CSS-first config (no PostCSS, no `tailwind.config.js`). |
| UI library | shadcn/ui (Radix primitives, copy-paste) | Locked stack; initialized via `npx shadcn@latest init` in Plan 01-04. |
| Date layer | `date-fns` 4.x + local `parseLocalDate`/`toISODateString` utilities | RESEARCH.md drift from v3 → v4 (additive, format/parse APIs unchanged); SAFE-03 requires local-noon parsing. |
| Forms | react-hook-form 7.76 + `@hookform/resolvers` 5.2 (Zod v4 support) | Locked stack. |
| Validation | Zod 4 (`@hono/zod-validator` 0.8 on server, `zodResolver` on client) | Locked stack. Single shared schema in `src/shared/schemas/deadline.ts`. |
| Data fetching | TanStack Query 5 | Locked stack; `useQuery` + `useMutation` + `invalidateQueries`. |
| Logging | `pino` (minimal) | CONTEXT.md Discretion: pino preferred over `console.*`; structured startup log lines required by SAFE-04/05/07. |
| Auth | None (placeholder `req.user='local'` middleware, SAFE-10) | Single-user; Phase 8 wires real identity. |
| HTTP bind | `127.0.0.1:3747` only | SAFE-07 non-negotiable; never `0.0.0.0`. |
| Vite dev server | `127.0.0.1:5173` with `/api` proxy to `127.0.0.1:3747` | OPS-01. `changeOrigin: false` (CORS allowlist contains both origins). |
| Process model | `concurrently` runs `tsx watch` (server) + `vite` (client) under a single `npm run dev`, with `cross-env TZ=America/Los_Angeles` prefixed | OPS-01 + DATA-06. WSL2 ignores Windows TZ; cross-env is the only portable way to set `process.env.TZ` before Node loads. |
| Deployment target | Local-only in v1 — `npm run dev` against a file on disk. Production build path (`npm run build` + `start`) deferred to Phase 6 (OPS-02/03/04 + NSSM service). | PROJECT.md constraint: "Avoid mandatory cloud services". Phase 6 ships the NSSM Windows service. |
| Directory layout | Single `package.json` at root with `src/server/`, `src/client/`, `src/shared/`, `drizzle/schema.ts`, `scripts/`, `data/` (gitignored) | CONTEXT.md D-Repo layout (no workspaces); RESEARCH.md §Recommended Project Structure. |

## Stack Touched in Phase 1

- [x] **Project scaffold** — `npm create vite@7 . -- --template react-ts`, then add Hono, better-sqlite3, Drizzle, vitest, pino, concurrently, cross-env. Three `tsconfig.json` files (root + server + client) with TS 6 explicit `"types": ["node"]` / `["vite/client"]`. `.gitignore` includes `data/`, `node_modules/`, `dist/`, `*.log`.
- [x] **Routing** — Hono `POST /api/deadlines` and `GET /api/deadlines` both reachable via `app.request()` and via browser through the Vite proxy.
- [x] **Database** — `data/deadlines.db` opened by better-sqlite3 at server boot. One real write (`createDeadline()` via Drizzle `insert`) and one real read (`getAllDeadlines()` via Drizzle `select`). `drizzle-kit push` syncs the schema before the first run.
- [x] **UI** — A React form (initially hardcoded fields, polished to shadcn components in Plan 01-04) submits to `POST /api/deadlines` via TanStack Query `useMutation`; a table below renders the result of `GET /api/deadlines` via `useQuery` and is invalidated on successful save.
- [x] **Documented local full-stack run command** — `npm run dev` boots both processes; the manual smoke checklist in `01-VALIDATION.md` walks through the round-trip verification.

## Out of Scope (Deferred to Later Slices)

These items are explicitly NOT in the skeleton. Plans 01-02 through 01-04 add safety, hooks, and UI polish on top, but no later phase may renegotiate the architectural decisions in the table above.

- **Edit / delete / mark-complete / unmark on existing deadlines** — Phase 4 (CRUD-03/04/05/06/07).
- **Type management UI (add/rename/recolor/delete types)** — Phase 4 (TYPE-01..06).
- **Calendar view, list buckets, filters, page-title deadline count** — Phases 2 and 3.
- **Resizable three-pane layout, keyboard shortcuts, `Cmd/Ctrl+K` command shell** — Phase 5.
- **NSSM Windows service, production build (`npm run build` + `npm run start`)** — Phase 6 (OPS-02/03/04).
- **`/wallpaper` React route + Playwright screenshot worker + PowerShell apply script** — Phase 2 (HOOK-01) and Phase 9 (WALL-01..07). Phase 1 only ships empty stubs at `src/server/workers/wallpaper.ts`, `src/server/workers/email.ts`, and `scripts/wallpaper-set.ps1` (HOOK-02/03).
- **`useTypeColors()` hook reading from DB** — Phase 2 (HOOK-05). Phase 1's table renders a color dot inline from the GET-fetched types but does NOT extract a reusable hook.
- **SAFE-01/02/03 timezone round-trip + DST boundary acceptance tests across multiple US timezones** — Phase 2 (the calendar view is the surface that exercises these). Phase 1 only ships the `parseLocalDate` utility and the static `new Date(` grep guard (SAFE-03 prerequisite).
- **Versioned migration files** — Phase 6 or later. Phase 1 uses `drizzle-kit push`.
- **Remote access, Tailscale, email digest, NL command bar** — Phases 8/9/10/11.

## Subsequent Slice Plan

Each later phase adds one vertical slice on top of this skeleton without altering its architectural decisions:

- **Phase 2: Calendar View** — FullCalendar dayGrid; click-to-prefill; SAFE-01/02/03 date round-trip and DST boundary tests; `/wallpaper` route stub; `useTypeColors()` hook.
- **Phase 3: List View & Filters** — Date-bucket list (Overdue/Today/This Week/Next Week/Later); filter bar with case/type/date presets; URL-persisted filter state; page-title deadline count.
- **Phase 4: CRUD Completions & Type Management** — Edit, delete, mark-complete, unmark; settings panel for editable type list; DB-driven type colors everywhere.
- **Phase 5: Ultrawide Layout & Keyboard** — Three-pane resizable layout; responsive collapse; keyboard shortcuts; cmdk shell stub.
- **Phase 6: Safety Hardening & Windows Service** — Full SAFE checklist; `npm run build` + `npm run start`; NSSM install + README.
- **Phase 7: Polish & Quick Wins** — iCal feed; `g` go-to-date; same-day density badge; quick-duplicate.
- **Phase 8: Remote Access (v2)** — Tailscale Serve; CORS update; req.user wired from Tailscale identity header.
- **Phase 9: Desktop Wallpaper (v2)** — Playwright screenshot worker; node-cron + on-mutation trigger; PowerShell IDesktopWallpaper.
- **Phase 10: Email Digest (v2)** — node-cron + nodemailer 7 AM daily digest; SMTP config in `.env.local`.
- **Phase 11: Natural-Language Quick-Add (v2)** — LLM parse endpoint wired to cmdk shell; form pre-fill confirmation.
