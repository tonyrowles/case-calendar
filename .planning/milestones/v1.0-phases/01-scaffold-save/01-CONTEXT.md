# Phase 1: Scaffold & Save - Context

**Gathered:** 2026-05-21
**Status:** Ready for planning
**Mode:** Smart discuss (autonomous)

<domain>
## Phase Boundary

The lawyer can open the app, enter a deadline with date, case, type, and description, save it, refresh the browser, and see it still there — with all critical safety baselines in place before any real client data is entered.

This phase delivers the foundational project skeleton, database schema + seeded types, the `POST /api/deadlines` and `GET /api/deadlines` endpoints, a single-pane create-form + saved-deadlines table UI, and the SAFE-04/05/06/07/08/09/10 + OPS-01 + OPS-05 safety baselines. No calendar view, no filtering, no list grouping, no edit/delete, no type management, no keyboard shortcuts — those are Phases 2–5.

</domain>

<decisions>
## Implementation Decisions

### Project Structure & Build

- **Repo layout** — Single `package.json` at root with `src/server/` + `src/client/` subfolders. Matches CLAUDE.md (`tsx watch src/server/index.ts` + `vite` from root). No workspaces in v1.
- **Drizzle migrations** — `drizzle-kit push` (no migration files in Phase 1) for fast iteration during MVP. Switch to versioned migrations when schema stabilizes (Phase 6 or later).
- **TypeScript config** — Root `tsconfig.json` with shared compiler defaults, plus `tsconfig.server.json` and `tsconfig.client.json` extending it (separate `moduleResolution` / `jsx` per side).
- **Shared types/schemas location** — `src/shared/schemas/` for Zod schemas, `src/shared/lib/` for shared utilities (e.g. `date.ts`). Both client and server import from here — single source of truth.

### Phase 1 UI Scope

- **What the lawyer sees** — A single-pane page with the create form + a minimal saved-deadlines table below it. The table is the verification surface for "refresh browser, see it still there." No calendar, no buckets, no filters in Phase 1.
- **Form location** — Always-visible inline panel at the top of the page (single column for Phase 1, but positioned so Phase 5's three-pane layout can slot it into the right pane without UI rework).
- **Type field widget** — `shadcn/ui Select` (Radix-based). Accessible, themed, works in Phase 5 ultrawide. No native `<select>`.
- **Empty state** — Friendly placeholder ("No deadlines yet. Create one above.") below the table when zero rows.

### Safety Implementation

- **Backup retention (SAFE-05)** — Implement 30-day retention NOW in Phase 1. On server startup, after the `VACUUM INTO` backup runs, delete any `data/backups/deadlines-*.db` older than 30 days. Acceptance gate.
- **PRAGMA verification (SAFE-04)** — On server startup, run the four PRAGMAs (`journal_mode=WAL`, `synchronous=NORMAL`, `foreign_keys=ON`, `busy_timeout=5000`), then read each back via `PRAGMA <name>` and assert the value matches expected. Log the four values prominently. Fail-fast (process.exit) if any mismatch. A vitest test invokes this code path against an in-memory DB and confirms the assertions fire correctly on a deliberately-broken pragma.
- **CORS allowed origins (SAFE-08)** — Hardcoded list in `src/server/cors.ts`: `['http://127.0.0.1:5173', 'http://127.0.0.1:3747']`. No env-driven config in Phase 1; Phase 8 (Tailscale) adds env-driven Tailscale hostnames at that time.
- **Date safety guard (SAFE-03)** — `parseLocalDate(yearOrIsoString)` utility lives in `src/shared/lib/date.ts`. Imported anywhere a date-only string crosses into a `Date` object. A vitest test greps source for `new Date\(` outside the date util and fails on any hit (cheap regression guard). No ESLint custom rule in Phase 1.

### API Surface & Validation

- **Phase 1 endpoints** — `POST /api/deadlines` (create) and `GET /api/deadlines` (list — used by the saved-deadlines table). No PUT/DELETE in Phase 1 (those are Phase 4, CRUD-03/04).
- **Validation wiring** — One Zod schema in `src/shared/schemas/deadline.ts` (`deadlineCreateSchema`, `deadlineSchema`). Server uses it via `@hono/zod-validator`. Client form uses it via `@hookform/resolvers/zod`. Single source of truth — no schema duplication.
- **Date field validation** — In the Zod schema, the `date` field is `z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD").refine((s) => parseLocalDate(s) !== null, "Invalid calendar date")`. Both layers catch malformed input AND impossible calendar dates (Feb 30, etc.). Never `z.coerce.date()` (would violate SAFE-03).
- **Server error response shape** — Structured: `{ error: { code: string, message: string } }`. Codes are short strings like `"validation_failed"`, `"db_error"`, `"not_found"`. CRUD-02's persistent error banner reads `error.message` for display; Phase 8 remote retry logic can branch on `error.code`.

### Claude's Discretion

Items not explicitly decided above are at Claude's discretion during planning:
- File naming conventions within `src/server/` and `src/client/` (e.g. `deadlines.routes.ts` vs `routes/deadlines.ts`)
- Specific Tailwind utility patterns for the form/table (within shadcn/ui defaults)
- Whether to introduce `@hono/zod-validator` vs hand-rolled Zod parsing in route handlers (prefer `@hono/zod-validator` for consistency)
- Vitest test file organization (`*.test.ts` colocated vs `tests/` directory — pick colocated by default)
- Logger choice — recommend `pino` minimal, but free to use `console.*` if pino feels heavy for Phase 1; revisit in Phase 6

</decisions>

<code_context>
## Existing Code Insights

The repository currently contains only `CLAUDE.md`. There is no source code, no `package.json`, no `tsconfig.json`, no `src/` directory. This phase scaffolds the project from scratch.

### Reusable Assets

None yet — Phase 1 creates the first source files.

### Established Patterns

The locked stack from PROJECT.md / CLAUDE.md establishes:
- **Runtime:** Node 22 LTS, single `package.json` at root
- **Backend:** Hono 4.12 + `@hono/node-server` 2.0, `127.0.0.1:3747`
- **Frontend:** Vite 7 + React 19 + Tailwind v4 (via `@tailwindcss/vite`)
- **DB:** SQLite via `better-sqlite3` 11.x, Drizzle ORM 0.40.x + drizzle-kit 0.31.x
- **UI primitives:** shadcn/ui (Radix-based) — copy-paste, not npm-versioned
- **Forms:** react-hook-form 7.76 + Zod 4 + `@hookform/resolvers`
- **Data fetching:** TanStack Query 5 (for the saved-deadlines table)
- **Dates:** `date-fns` 3 + a local `parseLocalDate` utility (SAFE-03)
- **Time zone:** `TZ=America/Los_Angeles` baked into npm scripts (DATA-06)

### Integration Points

This phase creates the integration points that later phases extend:
- `src/server/index.ts` — Hono bootstrap (Phases 8/10 add middleware here)
- `src/server/db.ts` — Drizzle + better-sqlite3 connection + PRAGMA verification (no changes expected in later phases)
- `src/server/cors.ts` — CORS origin list (Phase 8 adds Tailscale)
- `src/server/routes/deadlines.ts` — CRUD endpoints (Phase 4 adds PUT/DELETE/complete; Phase 11 adds /parse)
- `src/server/queries.ts` — Drizzle queries with a single mutation function for create (HOOK-04: stub `onMutation()` hook — Phase 9 wallpaper worker subscribes here)
- `src/server/workers/wallpaper.ts` + `src/server/workers/email.ts` — empty stubs (HOOK-02; filled in Phase 9 and Phase 10)
- `scripts/wallpaper-set.ps1` — empty placeholder (HOOK-03; filled in Phase 9)
- `src/client/main.tsx` + `src/client/App.tsx` — React entry; Phase 5 introduces resizable panels here
- `src/client/routes/wallpaper.tsx` — NOT created in Phase 1 (HOOK-01 is mapped to Phase 2)
- `src/shared/schemas/deadline.ts` — Zod schemas (Phase 4 extends with `completed_at`, Phase 11 extends with parse output)
- `src/shared/lib/date.ts` — `parseLocalDate`, `toISODateString` (Phase 2 calendar view consumes these)

</code_context>

<specifics>
## Specific Ideas

- The 9 deadline types seeded on first run come straight from DATA-05: **Filing (blue), Hearing (red), Deposition (orange), Statute of Limitations (purple), Response/Opposition (green), Status Conference (teal), Discovery Cutoff (yellow-orange), Trial (crimson), Other (gray)**. Seed colors are TBD hex values — pick from a Tailwind v4 palette that is visually distinct on both white and dark backgrounds. Final hex values to be chosen during planning research.
- `OPS-05` requires `data/` to be gitignored. Include `data/`, `node_modules/`, `dist/`, and `*.log` in `.gitignore`.
- `SAFE-09` (no external network during normal use) implies: no Google Fonts CDN, no analytics, no error-reporting SaaS. Use system fonts or self-hosted via Vite asset pipeline. Tailwind v4 + shadcn use no external fonts by default — keep it that way.
- `KBD-09` (Cmd/Ctrl+K command bar shell) is mapped to Phase 5 per REQUIREMENTS, NOT Phase 1.
- The Hono server in Phase 1 dev mode does NOT serve the SPA — Vite handles that on `:5173`. Production mode (Phase 6, `npm run start`) serves `dist/` via `serveStatic`. Phase 1 only needs to ensure the API + Vite proxy works.

</specifics>

<deferred>
## Deferred Ideas

- **Edit/delete/complete** of existing deadlines → Phase 4 (CRUD-03/04/05/06/07).
- **Type management UI** (add/rename/recolor/delete types) → Phase 4 (TYPE-01..06).
- **Calendar view, list buckets, filters, page title count** → Phases 2–3.
- **Resizable three-pane layout, keyboard shortcuts, `Cmd+K` shell** → Phase 5.
- **NSSM service install, production build serving** → Phase 6 (OPS-02/03/04).
- **`/wallpaper` route, wallpaper worker, PowerShell apply script** → Phase 2 hooks (HOOK-01) and Phase 9 (WALL-01..07).
- **`useTypeColors()` hook reading from DB** → Phase 2 (HOOK-05) — Phase 1 may inline-render types but should not hardcode color constants in the form/table.

</deferred>
