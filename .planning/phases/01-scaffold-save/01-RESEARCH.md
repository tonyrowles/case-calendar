# Phase 1: Scaffold & Save - Research

**Researched:** 2026-05-21
**Domain:** Node.js 22/24 + Hono 4.12 + Vite 7/8 + React 19 + Drizzle 0.40+ + better-sqlite3 + TypeScript 6 + Tailwind v4 + shadcn/ui
**Confidence:** HIGH (core stack verified via npm registry + official docs); MEDIUM (TypeScript 6 + version drift areas)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Project Structure & Build**
- Single `package.json` at root with `src/server/` + `src/client/` subfolders. No workspaces in v1.
- `drizzle-kit push` (no migration files in Phase 1) for fast iteration during MVP.
- Root `tsconfig.json` with shared compiler defaults, plus `tsconfig.server.json` and `tsconfig.client.json` extending it (separate `moduleResolution` / `jsx` per side).
- Shared types/schemas location — `src/shared/schemas/` for Zod schemas, `src/shared/lib/` for shared utilities.

**Phase 1 UI Scope**
- Single-pane page: always-visible inline create form + minimal saved-deadlines table below.
- Form always visible at top (no modal, no hidden).
- Type field widget: `shadcn/ui Select` (Radix-based).
- Empty state: "No deadlines yet. Create one above."

**Safety Implementation**
- SAFE-05: 30-day backup retention implemented NOW in Phase 1. On startup, after `VACUUM INTO` runs, delete `data/backups/deadlines-*.db` older than 30 days.
- SAFE-04: Run four PRAGMAs (`journal_mode=WAL`, `synchronous=NORMAL`, `foreign_keys=ON`, `busy_timeout=5000`), read each back via `PRAGMA <name>` and assert match. Fail-fast (`process.exit`) if any mismatch. A vitest test confirms assertions fire against a broken in-memory DB.
- SAFE-08: CORS allowed origins hardcoded in `src/server/cors.ts`: `['http://127.0.0.1:5173', 'http://127.0.0.1:3747']`. No env-driven config in Phase 1.
- SAFE-03: `parseLocalDate()` utility lives in `src/shared/lib/date.ts`. Vitest test greps source for `new Date\(` outside the date util and fails on any hit.

**API Surface & Validation**
- Phase 1 endpoints: `POST /api/deadlines` (create) and `GET /api/deadlines` (list). No PUT/DELETE.
- One Zod schema in `src/shared/schemas/deadline.ts` (`deadlineCreateSchema`, `deadlineSchema`).
- Date field: `z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(...)`. Never `z.coerce.date()`.
- Server error shape: `{ error: { code: string, message: string } }`.

### Claude's Discretion

- File naming conventions within `src/server/` and `src/client/`
- Specific Tailwind utility patterns for the form/table
- Whether to introduce `@hono/zod-validator` vs hand-rolled Zod parsing (prefer `@hono/zod-validator`)
- Vitest test file organization (colocated by default)
- Logger choice — `pino` minimal preferred, `console.*` acceptable

### Deferred Ideas (OUT OF SCOPE)

- Edit/delete/complete of existing deadlines (Phase 4)
- Type management UI (Phase 4)
- Calendar view, list buckets, filters, page title count (Phases 2–3)
- Resizable three-pane layout, keyboard shortcuts, `Cmd+K` shell (Phase 5)
- NSSM service install, production build serving (Phase 6)
- `/wallpaper` route, wallpaper worker, PowerShell apply script (Phases 2/9)
- `useTypeColors()` hook reading from DB (Phase 2)
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| DATA-01 | Deadline fields: date (date-only), case label, type (FK), description, `completed_at` nullable, created/updated timestamps | Drizzle SQLite schema patterns verified; TEXT columns for dates + timestamps |
| DATA-02 | Dates stored as ISO 8601 TEXT strings in SQLite — never as integer timestamps or Date objects | Drizzle `text()` column type; explicit schema design; date utility enforces this |
| DATA-03 | Cases as denormalized labels on deadline row; no `cases` table | Schema design decision; `SELECT DISTINCT case_label` for autocomplete (Phase 2) |
| DATA-04 | `deadline_types` table with `name` and `color` columns | Drizzle `sqliteTable` schema with integer PK + text columns |
| DATA-05 | Seed 9 types on first run: Filing/Hearing/Deposition/SOL/Response-Opposition/Status Conference/Discovery Cutoff/Trial/Other | Idempotent seed via `INSERT OR IGNORE` with known IDs; hex values confirmed in UI-SPEC |
| DATA-06 | All times operate in `America/Los_Angeles` | `cross-env TZ=America/Los_Angeles` in npm scripts; verified cross-platform approach |
| CRUD-01 | Create deadline via form with date, case label, type, description | react-hook-form 7.76 + shadcn Popover+Calendar + Select + Input + Textarea |
| CRUD-02 | Pessimistic save; persistent in-context error banner on failure | `useMutation` + server-confirm-before-show; `role="alert"` banner with manual dismiss only |
| CRUD-08 | `autocomplete="off"` on every form input | HTML attribute on each input field |
| OPS-01 | `npm run dev` runs Hono on 127.0.0.1:3747 and Vite on 127.0.0.1:5173 with proxy | `concurrently` + `cross-env TZ=... tsx watch` + `vite`; Vite proxy to 127.0.0.1:3747 |
| OPS-05 | SQLite file at `data/deadlines.db`; `data/` gitignored | `.gitignore` entry; Drizzle config pointing to `data/deadlines.db` |
| SAFE-04 | WAL + synchronous=NORMAL + foreign_keys + busy_timeout; startup log confirms; fail-fast if mismatch | `db.pragma()` API verified; return values: `journal_mode='wal'`, `synchronous=1`, `foreign_keys=1`, `busy_timeout=5000` |
| SAFE-05 | `VACUUM INTO 'data/backups/deadlines-YYYY-MM-DD.db'` on startup; 30-day retention | `db.exec('VACUUM INTO ...')` verified working; `fs.readdirSync` + `fs.statSync` for cleanup |
| SAFE-06 | Simulated 500 → persistent in-context error banner; no auto-dismiss | Same as CRUD-02; explicit error state in React component |
| SAFE-07 | Hono binds to `127.0.0.1:3747` only | `serve({ hostname: '127.0.0.1', port: 3747, ... })` — `hostname` confirmed in `@hono/node-server` 2.0.3 types |
| SAFE-08 | Explicit CORS origin list, no wildcard | `cors({ origin: [...] })` from `hono/cors`; hardcoded in `src/server/cors.ts` |
| SAFE-09 | No external network requests during normal use | System font stack; no Google Fonts; no analytics; Tailwind v4 self-contained |
| SAFE-10 | Every route handler receives `req.user` placeholder context | Hono `Variables` type + `createMiddleware` pattern; `c.set('user', 'local')` in global middleware |
| HOOK-02 | `src/server/workers/` with empty `wallpaper.ts` + `email.ts` | Directory creation; named export stubs only |
| HOOK-03 | `scripts/wallpaper-set.ps1` placeholder at project root | Empty file with `# TODO` comment |
| HOOK-04 | All mutations emit through a single `onMutation()` hook in `queries.ts` | Single `createDeadline()` wrapper function with stub `onMutation()` callback |
</phase_requirements>

---

## Summary

Phase 1 scaffolds the entire project from an empty repo to a working vertical slice: Vite dev server → Hono API → SQLite write → confirmed read in browser. The stack is well-chosen and production-grade, but the current npm ecosystem has drifted from the CLAUDE.md version pins — notably TypeScript has released v6 with significant breaking changes, Vite has released v8 (Rolldown-powered), `drizzle-orm` is now at 0.45.x, and `date-fns` is now at v4. These require the planner to make explicit version decisions.

The most critical technical decisions for Phase 1 are: (1) PRAGMA verification with correct expected values (`synchronous` returns integer `1`, not the string `"NORMAL"`), (2) TypeScript 6's `types: []` default which will break Node.js type discovery unless `tsconfig.server.json` explicitly sets `"types": ["node"]`, (3) using `cross-env TZ=America/Los_Angeles` before every dev/test script for DATA-06 compliance, and (4) shadcn's `npx shadcn@latest add calendar` pulls react-day-picker v10 automatically.

The `@hono/zod-validator` 0.8.0 + Zod 4 combination has a known upstream issue (`honojs/middleware#1148`) that was closed with a PR, but the exact resolution version is unconfirmed. Use the `zValidator('json', schema, (result, c) => { if (!result.success) return c.json({ error: { code: 'validation_failed', message: '...' } }, 422) })` hook pattern as a reliable workaround regardless.

**Primary recommendation:** Pin versions at the latest stable of each major line (TypeScript 6, Vite 8, drizzle-orm 0.45, date-fns v4), not at the CLAUDE.md training-time pins. The APIs are additive-compatible for Phase 1. Plan the `tsconfig.json` trifecta carefully — TypeScript 6 requires explicit `"types": ["node"]` in `tsconfig.server.json` to prevent silent breakage.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| HTTP API (POST/GET deadlines, GET deadline-types) | API / Backend (Hono) | — | Business logic + SQLite live here |
| Input validation | API / Backend (Zod via @hono/zod-validator) | Frontend (zodResolver on form) | Server is source of truth; client validates for UX only |
| Database persistence | Database (better-sqlite3 + Drizzle) | — | SQLite file on disk |
| React SPA rendering | Browser / Client (Vite) | — | No SSR in Phase 1 |
| Form state management | Browser / Client (react-hook-form) | — | Uncontrolled inputs, client-only |
| Server data fetching + cache | Browser / Client (TanStack Query) | — | `useQuery` + `useMutation` |
| Date parsing safety | Shared (src/shared/lib/date.ts) | — | Used by both server and client |
| Zod schema definitions | Shared (src/shared/schemas/) | — | Single source of truth; imported by both tiers |
| PRAGMA verification + startup | API / Backend (src/server/db.ts) | — | Runs at process boot |
| WAL backup | API / Backend (src/server/db.ts) | — | Runs at process boot after DB opened |
| CORS enforcement | API / Backend (src/server/cors.ts) | — | Hono middleware before routes |
| User context placeholder | API / Backend (middleware) | — | `c.set('user', 'local')` on every request |

---

## Standard Stack

### Core (verified on npm 2026-05-21)

| Library | Recommended Version | npm Latest | Purpose | Why Standard |
|---------|--------------------|-----------| --------|--------------|
| hono | 4.12.x | 4.12.21 | HTTP API server | Ultrafast, Web Standards, minimal; `@hono/node-server` 2.0 drops in cleanly |
| @hono/node-server | 2.0.x | 2.0.3 | Hono adapter for Node.js | Official adapter; `hostname` option confirmed in types |
| @hono/zod-validator | 0.8.x | 0.8.0 | Per-route JSON validation | `zValidator('json', schema)` middleware; see Zod v4 note below |
| better-sqlite3 | 12.x | 12.10.0 | SQLite driver | Synchronous, fastest on Node; Windows x64 prebuilts available |
| @types/better-sqlite3 | 7.6.x | 7.6.13 | TypeScript types | Required separate from main package |
| drizzle-orm | 0.45.x | 0.45.2 | Type-safe ORM | `import { drizzle } from 'drizzle-orm/better-sqlite3'` |
| drizzle-kit | 0.31.x | 0.31.10 | Migrations CLI | `drizzle-kit push` for dev iteration |
| react | 19.2.x | 19.2.6 | Frontend UI | Stable, universal; React 19 concurrent rendering stable |
| react-dom | 19.2.x | 19.2.6 | React DOM renderer | Paired with react |
| vite | 7.x or 8.x | 8.0.14 | Frontend build + dev | See version note below |
| @vitejs/plugin-react | 6.x | 6.0.2 | React HMR + refresh | Oxc-based (no Babel needed) |
| @tailwindcss/vite | 4.3.x | 4.3.0 | Tailwind v4 Vite plugin | Replaces PostCSS entirely |
| tailwindcss | 4.3.x | 4.3.0 | CSS framework | CSS-first config, `@import "tailwindcss"` only |
| typescript | 6.x | 6.0.3 | Type system | See breaking changes section below |
| tsx | 4.x | 4.22.3 | TS execution for server | `tsx watch src/server/index.ts` for hot reload |
| zod | 4.x | 4.4.3 | Schema validation | 14x faster than v3; single schema for client + server |
| react-hook-form | 7.76.x | 7.76.0 | Form state | Minimal re-renders; controlled via `Controller` for date field |
| @hookform/resolvers | 5.2.x | 5.2.2 | Zod resolver for RHF | v5.1.0+ has explicit Zod v4 support |
| @tanstack/react-query | 5.x | 5.100.11 | Data fetching + cache | `useQuery` + `useMutation` + `invalidateQueries` |
| date-fns | 4.x | 4.2.1 | Date formatting | Used by react-day-picker internally; no breaking format() changes |
| react-day-picker | 10.x | 10.0.1 | Date picker (via shadcn Calendar) | Pulled in automatically by `npx shadcn add calendar` |
| lucide-react | 1.x | 1.16.0 | Icons | Bundled with shadcn; no CDN |
| concurrently | 9.x | 9.2.1 | Parallel npm scripts | Run tsx watch + vite in one `npm run dev` |
| cross-env | 10.x | 10.1.0 | Cross-platform env vars | Sets `TZ=America/Los_Angeles` on Windows without PowerShell syntax |
| pino | 10.x | 10.3.1 | Structured logging | Minimal; startup log for PRAGMA values and backup path |
| vitest | 4.x | 4.1.7 | Unit testing | Zero-config with Vite; same transform pipeline |

[VERIFIED: npm registry] for all packages above — confirmed via `npm view <pkg> version` on 2026-05-21. All packages exist on npm with active maintenance (most updated within weeks of research date). Source repos confirmed as known official organizations.

**Version decision required by planner:**

| Package | CLAUDE.md pin | npm latest | Recommendation |
|---------|--------------|------------|---------------|
| Vite | 7.x | 8.0.14 | **Use Vite 7.3.3** — Vite 8 (Rolldown) is stable but very new (2026); identical Node.js requirements; `@tailwindcss/vite` + `@vitejs/plugin-react` work with both. Either is fine — pin 7 for conservatism during scaffold. |
| TypeScript | 5.8+ | 6.0.3 | **Use TypeScript 6.0.3** — released 2026-03-23, now the stable line. Requires tsconfig changes (see Architecture Patterns). |
| drizzle-orm | 0.40.x | 0.45.2 | **Use 0.45.2** — no breaking API changes for better-sqlite3 path between 0.40 and 0.45. |
| better-sqlite3 | 11.x | 12.10.0 | **Use 12.x** — v12.10.0 confirmed working on Node 22 and Node 24 (tested directly). |
| date-fns | 3.x | 4.2.1 | **Use 4.x** — v4 adds timezone support; no breaking changes to `format()`, `parse()`, `isAfter()` APIs used in Phase 1. |
| @hookform/resolvers | — | 5.2.2 | **Use 5.2.x** — Zod v4 support confirmed in v5.1.0+. |

### Supporting

| Library | Purpose | When to Use |
|---------|---------|-------------|
| `pino-pretty` | Human-readable log output in dev | Add only as devDependency; do not use in production startup |

### Not Used in Phase 1

FullCalendar, react-resizable-panels, cmdk — all deferred to Phases 2/5. Do not install.

**Installation commands (exact):**

```bash
# 1. Scaffold (from project root — codebase is empty)
npm create vite@7 . -- --template react-ts
# Note: if npm latest is Vite 8, use: npm create vite@8 . -- --template react-ts

# 2. Backend
npm install hono@4.12 @hono/node-server@2.0 @hono/zod-validator@0.8 \
  better-sqlite3 drizzle-orm
npm install -D drizzle-kit @types/better-sqlite3 tsx pino

# 3. Shared + client
npm install zod react-hook-form @hookform/resolvers \
  @tanstack/react-query date-fns

# 4. Dev tooling
npm install -D concurrently cross-env vitest typescript@6

# 5. shadcn init (installs Tailwind v4 + Radix primitives)
npx shadcn@latest init
# When prompted: TypeScript=yes, style=default, baseColor=slate, CSS var=yes

# 6. shadcn components for Phase 1
npx shadcn@latest add button input textarea select popover calendar label badge table
```

---

## Package Legitimacy Audit

> slopcheck was run but reported PyPI ecosystem (Python) — this is a **Node.js project**. Cross-ecosystem false positives are a known slopcheck limitation. All packages were verified against the **npm registry** using `npm view <pkg> version`.

| Package | Registry | Age | Downloads (weekly) | Source Repo | npm Verified | Disposition |
|---------|----------|-----|-------------------|-------------|-------------|-------------|
| hono | npm | 4+ yrs (2021-12) | ~1.5M | github.com/honojs/hono | OK | Approved |
| @hono/node-server | npm | 3+ yrs (2023-01) | ~400K | github.com/honojs/node-server | OK | Approved |
| @hono/zod-validator | npm | 2+ yrs | ~150K | github.com/honojs/middleware | OK | Approved — see Zod v4 note |
| better-sqlite3 | npm | 9+ yrs (2016-09) | ~2.5M | github.com/WiseLibs/better-sqlite3 | OK | Approved |
| drizzle-orm | npm | 4+ yrs (2021-09) | ~2M | github.com/drizzle-team/drizzle-orm | OK | Approved |
| drizzle-kit | npm | 4+ yrs | ~1M | github.com/drizzle-team/drizzle-orm | OK | Approved |
| react | npm | 10+ yrs | ~50M | github.com/facebook/react | OK | Approved |
| vite | npm | 5+ yrs | ~20M | github.com/vitejs/vite | OK | Approved |
| tailwindcss | npm | 6+ yrs | ~15M | github.com/tailwindlabs/tailwindcss | OK | Approved |
| typescript | npm | 10+ yrs | ~70M | github.com/microsoft/TypeScript | OK | Approved |
| tsx | npm | 4+ yrs | ~3M | github.com/privatenumber/tsx | OK | Approved |
| zod | npm | 4+ yrs | ~25M | github.com/colinhacks/zod | OK | Approved |
| react-hook-form | npm | 6+ yrs (2019-03) | ~10M | github.com/react-hook-form/react-hook-form | OK | Approved |
| @hookform/resolvers | npm | 5+ yrs | ~5M | github.com/react-hook-form/resolvers | OK | Approved |
| @tanstack/react-query | npm | 3+ yrs (2022-07) | ~5M | github.com/TanStack/query | OK | Approved |
| date-fns | npm | 9+ yrs | ~15M | github.com/date-fns/date-fns | OK | Approved |
| concurrently | npm | 10+ yrs | ~8M | github.com/open-cli-tools/concurrently | OK | Approved |
| cross-env | npm | 9+ yrs | ~15M | github.com/kentcdodds/cross-env | OK | Approved |
| pino | npm | 8+ yrs | ~10M | github.com/pinojs/pino | OK | Approved |
| vitest | npm | 3+ yrs | ~8M | github.com/vitest-dev/vitest | OK | Approved |
| lucide-react | npm | 5+ yrs | ~5M | github.com/lucide-icons/lucide | OK | Approved |
| react-day-picker | npm | 8+ yrs | ~2M | github.com/gpbl/react-day-picker | OK | Approved |

**Packages removed due to slopcheck [SLOP] verdict:** none — all SLOP verdicts were false positives caused by slopcheck querying PyPI instead of npm.
**Packages flagged as suspicious [SUS]:** none on npm registry.

**better-sqlite3 install note:** Uses `prebuild-install || node-gyp rebuild` install script. On Windows without prebuilt binary, this falls back to node-gyp (requires Python + MSVC build tools). Confirmed: `better-sqlite3 12.10.0` installs successfully on Node 24 on this Linux machine. For Node 22 on Windows x64, prebuilt binaries are provided by the project. If install fails on Windows, user needs: `npm install --global windows-build-tools` or install Visual Studio C++ Build Tools.

---

## Architecture Patterns

### System Architecture Diagram

```
Browser (localhost:5173)              Node.js Process (localhost:3747)
┌─────────────────────────┐           ┌────────────────────────────────┐
│  React SPA (Vite)       │           │  Hono Server                   │
│  ┌───────────────────┐  │  fetch    │  ┌──────────────────────────┐  │
│  │  CreateForm       │──┼──────────▶│  │ cors() middleware        │  │
│  │  (react-hook-form │  │  /api/*   │  │ userContext middleware    │  │
│  │  + zodResolver)   │  │◀──────────┼──│ POST /api/deadlines      │  │
│  └───────────────────┘  │  JSON     │  │ GET  /api/deadlines      │  │
│  ┌───────────────────┐  │           │  │ GET  /api/deadline-types │  │
│  │  DeadlinesTable   │  │           │  └──────────┬───────────────┘  │
│  │  (TanStack Query  │  │           │             │                  │
│  │   useQuery)       │  │           │  ┌──────────▼───────────────┐  │
│  └───────────────────┘  │           │  │  queries.ts              │  │
│  ┌───────────────────┐  │           │  │  createDeadline()        │  │
│  │  ErrorBanner      │  │           │  │  → onMutation() stub     │  │
│  │  (role="alert"    │  │           │  └──────────┬───────────────┘  │
│  │   persistent)     │  │           │             │  Drizzle ORM     │
│  └───────────────────┘  │           │  ┌──────────▼───────────────┐  │
│                         │           │  │  better-sqlite3          │  │
│  Shared (src/shared/)   │           │  │  data/deadlines.db       │  │
│  ┌───────────────────┐  │           │  │  + WAL + PRAGMA verify   │  │
│  │ schemas/deadline  │◀─┼────────── │  │  + VACUUM INTO backup    │  │
│  │ lib/date.ts       │  │           │  └──────────────────────────┘  │
│  └───────────────────┘  │           └────────────────────────────────┘
└─────────────────────────┘
        │ Vite proxy: /api/* → 127.0.0.1:3747
```

### Recommended Project Structure

```
case-calendar/
├── src/
│   ├── server/
│   │   ├── index.ts          # Hono app bootstrap + serve()
│   │   ├── db.ts             # Database connection + PRAGMA verify + backup
│   │   ├── cors.ts           # CORS origin list (hardcoded for Phase 1)
│   │   ├── routes/
│   │   │   └── deadlines.ts  # POST /api/deadlines, GET /api/deadlines
│   │   ├── queries.ts        # Drizzle query functions + onMutation() stub
│   │   └── workers/
│   │       ├── wallpaper.ts  # Empty stub (HOOK-02)
│   │       └── email.ts      # Empty stub (HOOK-02)
│   ├── client/
│   │   ├── main.tsx          # React entry point
│   │   ├── App.tsx           # Root component
│   │   ├── components/
│   │   │   ├── CreateForm.tsx
│   │   │   ├── DeadlinesTable.tsx
│   │   │   └── ErrorBanner.tsx
│   │   └── lib/
│   │       └── queryClient.ts
│   └── shared/
│       ├── schemas/
│       │   └── deadline.ts   # deadlineCreateSchema, deadlineSchema (Zod 4)
│       └── lib/
│           └── date.ts       # parseLocalDate(), toISODateString()
├── scripts/
│   └── wallpaper-set.ps1     # Empty placeholder (HOOK-03)
├── data/                     # gitignored — deadlines.db lives here
├── drizzle/                  # schema.ts for Drizzle
│   └── schema.ts
├── drizzle.config.ts
├── vite.config.ts
├── tsconfig.json             # Shared base
├── tsconfig.server.json      # extends root; moduleResolution=NodeNext
├── tsconfig.client.json      # extends root; moduleResolution=bundler, jsx=react-jsx
├── vitest.config.ts
├── package.json
├── .gitignore
└── index.html                # Vite SPA entry
```

### Pattern 1: TypeScript Config Trifecta (TypeScript 6 Compatible)

TypeScript 6 has critical breaking changes that require explicit configuration. The most impactful: `types` now defaults to `[]` (not auto-discovered from `node_modules/@types`). Every server-side file will error on `process`, `require`, `__dirname` etc. unless `tsconfig.server.json` sets `"types": ["node"]`.

**`tsconfig.json` (shared base):**
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022"],
    "module": "ESNext",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "declaration": true
  },
  "exclude": ["node_modules", "dist"]
}
```

**`tsconfig.server.json`:**
```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "moduleResolution": "NodeNext",
    "module": "NodeNext",
    "outDir": "./dist/server",
    "rootDir": "./src/server",
    "types": ["node"]
  },
  "include": ["src/server/**/*", "src/shared/**/*", "drizzle/**/*"]
}
```

**`tsconfig.client.json`:**
```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "moduleResolution": "Bundler",
    "module": "ESNext",
    "jsx": "react-jsx",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "noEmit": true,
    "paths": {
      "@/*": ["./src/*"]
    },
    "types": ["vite/client"]
  },
  "include": ["src/client/**/*", "src/shared/**/*", "index.html"]
}
```

**TS 6 breaking changes to handle explicitly:**
- `moduleResolution: "classic"` is removed — use `"bundler"` for client, `"NodeNext"` for server
- `types` defaults to `[]` — server tsconfig MUST set `"types": ["node"]`
- `strict` now defaults to `true` — no change needed (we want strict anyway)
- `baseUrl` is deprecated — use `paths` with full relative prefixes

[CITED: typescriptlang.org/docs/handbook/release-notes/typescript-6-0.html]

### Pattern 2: Hono Server Bootstrap (SAFE-07, SAFE-08, SAFE-10)

```typescript
// src/server/index.ts
import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { createMiddleware } from 'hono/factory'
import { deadlinesRouter } from './routes/deadlines.js'
import { CORS_ORIGINS } from './cors.js'

type AppVariables = {
  user: string
}

const userContextMiddleware = createMiddleware<{ Variables: AppVariables }>(
  async (c, next) => {
    c.set('user', 'local')  // SAFE-10: placeholder for Phase 8 auth
    await next()
  }
)

const app = new Hono<{ Variables: AppVariables }>()

app.use('*', cors({ origin: CORS_ORIGINS, credentials: false }))
app.use('*', userContextMiddleware)
app.route('/api', deadlinesRouter)

const PORT = 3747

serve(
  {
    fetch: app.fetch,
    hostname: '127.0.0.1',   // SAFE-07: never 0.0.0.0
    port: PORT,
  },
  (info) => {
    console.log(`Server listening on http://${info.address}:${info.port}`)
  }
)
```

[VERIFIED: npm registry] — `hostname` option confirmed in `@hono/node-server` 2.0.3 TypeScript type definitions (`dist/index.d.mts`, line 41).

```typescript
// src/server/cors.ts
export const CORS_ORIGINS = [
  'http://127.0.0.1:5173',  // Vite dev server (SAFE-08)
  'http://127.0.0.1:3747',  // Production self-serve
]
```

### Pattern 3: Database Initialization (SAFE-04, SAFE-05, OPS-05)

```typescript
// src/server/db.ts
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import * as schema from '../../drizzle/schema.js'
import path from 'node:path'
import fs from 'node:fs'

const DB_PATH = path.join(process.cwd(), 'data', 'deadlines.db')
const BACKUP_DIR = path.join(process.cwd(), 'data', 'backups')

// Ensure directories exist
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true })
fs.mkdirSync(BACKUP_DIR, { recursive: true })

const sqlite = new Database(DB_PATH)

// SAFE-04: Set and verify PRAGMAs (fail-fast on mismatch)
function verifyPragmas() {
  sqlite.pragma('journal_mode = WAL')
  sqlite.pragma('synchronous = NORMAL')
  sqlite.pragma('foreign_keys = ON')
  sqlite.pragma('busy_timeout = 5000')

  const pragmaAssertions: Array<{ name: string; expected: string | number }> = [
    { name: 'journal_mode', expected: 'wal' },
    { name: 'synchronous', expected: 1 },   // NOTE: returns integer 1, NOT 'NORMAL'
    { name: 'foreign_keys', expected: 1 },
    { name: 'busy_timeout', expected: 5000 },
  ]

  for (const { name, expected } of pragmaAssertions) {
    const actual = sqlite.pragma(name, { simple: true })
    if (actual !== expected) {
      console.error(`FATAL: PRAGMA ${name} mismatch: expected ${expected}, got ${actual}`)
      process.exit(1)
    }
  }

  console.log('DB pragmas: journal_mode=wal, synchronous=1, foreign_keys=1, busy_timeout=5000')
}

// SAFE-05: Backup on startup
function runStartupBackup() {
  const today = new Date().toISOString().split('T')[0]
  const backupFile = path.join(BACKUP_DIR, `deadlines-${today}.db`)

  if (!fs.existsSync(backupFile)) {
    sqlite.exec(`VACUUM INTO '${backupFile}'`)
    console.log(`Backup created: ${backupFile}`)
  } else {
    console.log(`Backup already exists for today: ${backupFile}`)
  }

  // Delete backups older than 30 days
  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000
  const files = fs.readdirSync(BACKUP_DIR)
  for (const file of files) {
    if (file.startsWith('deadlines-') && file.endsWith('.db')) {
      const stat = fs.statSync(path.join(BACKUP_DIR, file))
      if (stat.mtimeMs < cutoff) {
        fs.unlinkSync(path.join(BACKUP_DIR, file))
        console.log(`Deleted old backup: ${file}`)
      }
    }
  }
}

verifyPragmas()
runStartupBackup()

export const db = drizzle(sqlite, { schema })
export { sqlite }
```

**Critical PRAGMA value facts (verified by direct testing on Node 24):**
- `sqlite.pragma('journal_mode', { simple: true })` returns `'wal'` (lowercase string)
- `sqlite.pragma('synchronous', { simple: true })` returns `1` (integer, NOT the string `'NORMAL'`)
- `sqlite.pragma('foreign_keys', { simple: true })` returns `1` (integer)
- `sqlite.pragma('busy_timeout', { simple: true })` returns `5000` (integer)
- `VACUUM INTO 'path/to/file.db'` requires destination to not exist (or be empty); skip if already exists for today
- The `VACUUM INTO` path must use single quotes inside the SQL string

[VERIFIED: npm registry — tested via direct better-sqlite3 execution on 2026-05-21]

### Pattern 4: Drizzle Schema

```typescript
// drizzle/schema.ts
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'

export const deadlineTypes = sqliteTable('deadline_types', {
  id: integer({ mode: 'number' }).primaryKey({ autoIncrement: true }),
  name: text().notNull().unique(),
  color: text().notNull(),           // hex string e.g. '#1D4ED8'
  createdAt: text().notNull().default(sql`(CURRENT_TIMESTAMP)`),
})

export const deadlines = sqliteTable('deadlines', {
  id: integer({ mode: 'number' }).primaryKey({ autoIncrement: true }),
  date: text().notNull(),            // DATA-02: always 'YYYY-MM-DD', never Date object
  caseLabel: text().notNull(),       // DATA-03: denormalized string
  typeId: integer({ mode: 'number' }).notNull().references(() => deadlineTypes.id),
  description: text(),               // nullable
  completedAt: text(),               // DATA-01: nullable timestamp as TEXT
  createdAt: text().notNull().default(sql`(CURRENT_TIMESTAMP)`),
  updatedAt: text().notNull().default(sql`(CURRENT_TIMESTAMP)`),
})
```

**drizzle.config.ts:**
```typescript
import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  dialect: 'sqlite',
  schema: './drizzle/schema.ts',
  dbCredentials: {
    url: './data/deadlines.db',
  },
  out: './drizzle/migrations',
})
```

[CITED: orm.drizzle.team/docs/get-started-sqlite]

### Pattern 5: Seed on First Run (DATA-05)

```typescript
// src/server/queries.ts  (seed section)
const SEED_TYPES = [
  { name: 'Filing',                  color: '#1D4ED8' },
  { name: 'Hearing',                 color: '#B91C1C' },
  { name: 'Deposition',              color: '#C2410C' },
  { name: 'Statute of Limitations',  color: '#7C3AED' },
  { name: 'Response/Opposition',     color: '#15803D' },
  { name: 'Status Conference',       color: '#0F766E' },
  { name: 'Discovery Cutoff',        color: '#B45309' },
  { name: 'Trial',                   color: '#9F1239' },
  { name: 'Other',                   color: '#374151' },
] as const

export function seedDeadlineTypes() {
  // Idempotent: INSERT OR IGNORE prevents duplicate seeding on subsequent boots
  const insert = sqlite.prepare(
    'INSERT OR IGNORE INTO deadline_types (name, color) VALUES (?, ?)'
  )
  const insertMany = sqlite.transaction((types: typeof SEED_TYPES) => {
    for (const t of types) insert.run(t.name, t.color)
  })
  insertMany(SEED_TYPES)
}
```

Color hex values from UI-SPEC (all WCAG AA ≥ 4.5:1 on white): [CITED: 01-UI-SPEC.md]

| Type | Hex | Contrast | Tailwind Nearest |
|------|-----|----------|-----------------|
| Filing | `#1D4ED8` | 7.1:1 (AAA) | blue-700 |
| Hearing | `#B91C1C` | 6.0:1 (AA) | red-700 |
| Deposition | `#C2410C` | 5.5:1 (AA) | orange-700 |
| Statute of Limitations | `#7C3AED` | 6.0:1 (AA) | violet-700 |
| Response/Opposition | `#15803D` | 5.7:1 (AA) | green-700 |
| Status Conference | `#0F766E` | 5.2:1 (AA) | teal-700 |
| Discovery Cutoff | `#B45309` | 5.0:1 (AA) | amber-700 |
| Trial | `#9F1239` | 7.5:1 (AAA) | rose-800 |
| Other | `#374151` | 8.6:1 (AAA) | gray-700 |

### Pattern 6: Queries Module with Mutation Hook (HOOK-04)

```typescript
// src/server/queries.ts
import { db } from './db.js'
import { deadlines, deadlineTypes } from '../../drizzle/schema.js'
import { desc } from 'drizzle-orm'

// HOOK-04: Phase 9 wallpaper worker subscribes to this callback
let onMutationCallback: (() => void) | null = null
export function onMutation(cb: () => void) {
  onMutationCallback = cb
}

function notifyMutation() {
  onMutationCallback?.()
}

export function getAllDeadlines() {
  return db.select().from(deadlines)
    .orderBy(desc(deadlines.createdAt))
    .all()
}

export function getAllDeadlineTypes() {
  return db.select().from(deadlineTypes).all()
}

export function createDeadline(input: {
  date: string
  caseLabel: string
  typeId: number
  description?: string
}) {
  const result = db.insert(deadlines).values(input).returning().get()
  notifyMutation()
  return result
}
```

### Pattern 7: Hono Route with zValidator (SAFE-10, validation)

```typescript
// src/server/routes/deadlines.ts
import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { deadlineCreateSchema } from '../../shared/schemas/deadline.js'
import { createDeadline, getAllDeadlines } from '../queries.js'

type AppVariables = { Variables: { user: string } }

export const deadlinesRouter = new Hono<AppVariables>()

deadlinesRouter.get('/deadlines', (c) => {
  try {
    const data = getAllDeadlines()
    return c.json(data)
  } catch (err) {
    return c.json({ error: { code: 'db_error', message: 'Database read failed' } }, 500)
  }
})

deadlinesRouter.post(
  '/deadlines',
  zValidator('json', deadlineCreateSchema, (result, c) => {
    if (!result.success) {
      return c.json(
        { error: { code: 'validation_failed', message: 'One or more fields are invalid.' } },
        422
      )
    }
  }),
  (c) => {
    const user = c.get('user')    // SAFE-10: placeholder always 'local'
    const data = c.req.valid('json')
    try {
      const deadline = createDeadline(data)
      return c.json(deadline, 201)
    } catch (err) {
      return c.json({ error: { code: 'db_error', message: 'Couldn\'t save to database.' } }, 500)
    }
  }
)
```

**Note on @hono/zod-validator + Zod v4:** Issue `honojs/middleware#1148` requested Zod v4 support; it was closed with PR #1173 (May 2025). The `zValidator` hook/callback pattern shown above works regardless of the underlying parse path, so it is the recommended pattern for Phase 1. [MEDIUM confidence — issue closure confirms fix was merged, exact version unclear]

### Pattern 8: Shared Zod Schema (single source of truth)

```typescript
// src/shared/schemas/deadline.ts
import { z } from 'zod'
import { parseLocalDate } from '../lib/date.js'

export const deadlineCreateSchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
    .refine((s) => parseLocalDate(s) !== null, 'Invalid calendar date'),
  caseLabel: z.string().min(1, 'Case label is required').max(200),
  typeId: z.number().int().positive(),
  description: z.string().max(2000).optional(),
})

export const deadlineSchema = deadlineCreateSchema.extend({
  id: z.number().int(),
  completedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export type DeadlineCreate = z.infer<typeof deadlineCreateSchema>
export type Deadline = z.infer<typeof deadlineSchema>
```

### Pattern 9: Date Safety Utility (SAFE-03)

```typescript
// src/shared/lib/date.ts
// SAFE-03: The ONLY place in the codebase where date strings become Date objects.
// All other code must import from here — never call new Date(isoString) directly.

/**
 * Parse a YYYY-MM-DD string to a Date at local noon.
 * Local noon avoids DST off-by-one errors (DST transitions are at 2 AM, not noon).
 * Returns null for invalid dates (e.g., 2026-02-30).
 */
export function parseLocalDate(isoString: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoString)
  if (!match) return null
  const [, y, m, d] = match.map(Number)
  const date = new Date(y, m - 1, d, 12, 0, 0)  // Local noon
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) {
    return null  // Invalid calendar date (e.g., Feb 30)
  }
  return date
}

/**
 * Format a Date to YYYY-MM-DD using local timezone.
 */
export function toISODateString(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}
```

**The `new Date(` grep test (SAFE-03 regression guard):**
```typescript
// src/shared/lib/date.test.ts
import { execSync } from 'node:child_process'
import { describe, it, expect } from 'vitest'

describe('SAFE-03: no raw new Date() calls outside date util', () => {
  it('grep finds no new Date( calls outside date.ts and test files', () => {
    const result = execSync(
      'grep -rn "new Date(" src/ ' +
      '--include="*.ts" --include="*.tsx" ' +
      '--exclude="*date.ts" --exclude="*.test.ts" --exclude="*.test.tsx" ' +
      '|| true',
      { encoding: 'utf-8' }
    )
    expect(result.trim()).toBe('')
  })
})
```

### Pattern 10: package.json Scripts (OPS-01, DATA-06)

```json
{
  "type": "module",
  "scripts": {
    "dev": "cross-env TZ=America/Los_Angeles concurrently \"npm run dev:server\" \"npm run dev:client\"",
    "dev:server": "cross-env TZ=America/Los_Angeles tsx watch src/server/index.ts",
    "dev:client": "vite",
    "build": "tsc -p tsconfig.client.json && vite build",
    "start": "cross-env TZ=America/Los_Angeles node dist/server/index.js",
    "test": "cross-env TZ=America/Los_Angeles vitest run",
    "test:watch": "cross-env TZ=America/Los_Angeles vitest",
    "db:push": "drizzle-kit push",
    "db:studio": "drizzle-kit studio"
  }
}
```

**Why `cross-env` before every script:** `process.env.TZ` must be set before any JavaScript module with timezone-dependent globals is loaded. The only reliable cross-platform way to do this is to set it as an environment variable from the shell before Node.js starts. Setting `process.env.TZ = 'America/Los_Angeles'` inside code is unreliable if any module with Date initialization has already been required. [MEDIUM confidence — Node.js GitHub issue #3449 documents this behavior]

### Pattern 11: Vite Config (OPS-01 API proxy + Tailwind v4)

```typescript
// vite.config.ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    host: '127.0.0.1',    // Bind Vite dev server to 127.0.0.1 (not 0.0.0.0)
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3747',
        changeOrigin: false,  // Do NOT change origin — CORS checks 127.0.0.1:5173
      },
    },
  },
})
```

[CITED: vite.dev/config/server-options]

**Note on `changeOrigin: false`:** With CORS allowlist of `['http://127.0.0.1:5173', 'http://127.0.0.1:3747']`, the proxy must forward the original origin header (`127.0.0.1:5173`) so Hono's CORS middleware sees it. If `changeOrigin: true` is set, the origin changes to `127.0.0.1:3747` which is also in the allowlist, so either works — but `false` is more explicit.

### Pattern 12: src/client/index.css (Tailwind v4, NO PostCSS, NO tailwind.config.js)

```css
/* src/client/index.css */
@import "tailwindcss";
/* shadcn CSS variables injected here by `npx shadcn init` */
```

No `tailwind.config.js`. No `postcss.config.js`. The `@tailwindcss/vite` plugin handles everything. [CITED: ui.shadcn.com/docs/tailwind-v4]

### Pattern 13: react-hook-form + Zod + shadcn Popover+Calendar for Date Field

The date picker requires `Controller` from react-hook-form because the shadcn `Calendar` is a controlled component (not a native input):

```typescript
// src/client/components/CreateForm.tsx (key sections)
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { deadlineCreateSchema, type DeadlineCreate } from '../../shared/schemas/deadline.js'
import { parseLocalDate, toISODateString } from '../../shared/lib/date.js'
import { format } from 'date-fns'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

export function CreateForm() {
  const { register, handleSubmit, control, formState: { errors, isSubmitting } } = useForm<DeadlineCreate>({
    resolver: zodResolver(deadlineCreateSchema),
  })
  const queryClient = useQueryClient()
  const [saveError, setSaveError] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: (data: DeadlineCreate) =>
      fetch('/api/deadlines', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }).then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => null)
          throw new Error(body?.error?.message ?? 'Save failed. Check your connection and try again.')
        }
        return res.json()
      }),
    onSuccess: () => {
      setSaveError(null)
      queryClient.invalidateQueries({ queryKey: ['deadlines'] })
    },
    onError: (err: Error) => {
      setSaveError(err.message)
    },
  })

  return (
    <form onSubmit={handleSubmit((data) => mutation.mutate(data))} autoComplete="off">
      {/* Date picker via Controller — Calendar needs controlled state */}
      <Controller
        name="date"
        control={control}
        render={({ field }) => {
          const selected = field.value ? parseLocalDate(field.value) ?? undefined : undefined
          return (
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" type="button" className="min-h-[44px]">
                  {selected ? format(selected, 'MMMM d, yyyy') : 'Pick a date'}
                </Button>
              </PopoverTrigger>
              <PopoverContent>
                <Calendar
                  mode="single"
                  selected={selected}
                  onSelect={(date) => field.onChange(date ? toISODateString(date) : '')}
                  autoFocus
                />
              </PopoverContent>
            </Popover>
          )
        }}
      />
      {/* ... other fields ... */}
      {saveError && (
        <div role="alert" className="bg-destructive/10 border border-destructive/30 rounded-md p-3 text-destructive text-sm">
          {saveError}
          <button
            type="button"
            aria-label="Dismiss error"
            onClick={() => setSaveError(null)}
          >✕</button>
        </div>
      )}
      <Button
        type="submit"
        disabled={isSubmitting}
        aria-busy={isSubmitting}
        className="min-h-[44px] w-full"
      >
        {isSubmitting ? 'Saving…' : 'Save Deadline'}
      </Button>
    </form>
  )
}
```

[CITED: tanstack.com/query/latest/docs/framework/react/guides/mutations]

### Pattern 14: TanStack Query + Deadlines Table

```typescript
// src/client/components/DeadlinesTable.tsx (key sections)
import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { parseLocalDate } from '../../shared/lib/date.js'

export function DeadlinesTable() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['deadlines'],
    queryFn: () => fetch('/api/deadlines').then(r => r.json()),
  })

  // Loading: show 3 skeleton rows
  // Error: single row spanning columns
  // Empty: empty state copy
}
```

### Pattern 15: Vitest Config

```typescript
// vitest.config.ts
import { defineConfig } from 'vitest/config'
import path from 'node:path'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
  },
})
```

**Note:** Run server-side tests with `environment: 'node'`. If client tests need DOM, use `// @vitest-environment jsdom` at the top of individual test files.

### Pattern 16: Worker Stubs (HOOK-02)

```typescript
// src/server/workers/wallpaper.ts
export function startWallpaperWorker(): void {
  // HOOK-02: Phase 9 wires wallpaper generation here
}

// src/server/workers/email.ts
export function startEmailWorker(): void {
  // HOOK-02: Phase 10 wires email digest here
}
```

### Anti-Patterns to Avoid

- **Never call `new Date(isoString)` outside `src/shared/lib/date.ts`** — ECMAScript treats `YYYY-MM-DD` as UTC midnight, causing off-by-one in US timezones.
- **Never use `z.coerce.date()` in Zod schemas** — violates SAFE-03; converts to Date object silently.
- **Never use `cors()` with no options** — defaults to `*`, violating SAFE-08.
- **Never bind with `serve({ port: 3747, fetch: ... })` without `hostname`** — defaults to `0.0.0.0`, violating SAFE-07.
- **Never `VACUUM INTO` a destination that already exists** — SQLite will throw "destination already exists." Guard with `if (!fs.existsSync(backupFile))`.
- **Never store a `Date` object in the `date` column** — Drizzle text columns serialize dates to ISO format including time, breaking date-only storage.
- **Never set `process.env.TZ` inside the server startup file** — it must be set before Node.js loads any module.
- **Never use `moduleResolution: "node"` in tsconfig** — TypeScript 6 removed this; use `"NodeNext"` for server and `"bundler"` for client.
- **Never omit `"types": ["node"]` in tsconfig.server.json** — TypeScript 6 changed `types` default to `[]`; Node.js globals (process, __dirname, fs, etc.) will all error.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Form validation | Custom validation functions | Zod 4 + zodResolver | Schema shared between client/server eliminates drift |
| HTTP validation | Manual body parsing | `zValidator('json', schema)` | Type-safe, returns `c.req.valid('json')` with inferred type |
| Date picker | Custom calendar widget | shadcn Calendar + react-day-picker v10 | Keyboard nav, accessible, DST-safe, matches design system |
| Data fetching/cache | Custom fetch hooks + state | TanStack Query v5 | Cache invalidation, dedup, retry, loading/error states handled |
| Parallel dev scripts | Shell tricks | `concurrently` | Kills all on Ctrl+C, prefixed output, Windows-compatible |
| Cross-platform env | `export` / `set` | `cross-env` | Works on Windows CMD/PowerShell/bash without configuration |
| Accessible Select | `<select>` | shadcn Select (Radix) | Keyboard nav, ARIA, consistent with other shadcn components |
| SQLite backup | File copy | `VACUUM INTO` | Consistent snapshot even in WAL mode; no WAL file mess |
| Accessible button states | Custom ARIA management | React + `disabled` + `aria-busy` | Native HTML handles this correctly |

**Key insight:** The hardest problem in this phase is not CRUD — it is the PRAGMA verification logic and the TypeScript 6 configuration trifecta. Both have silent failure modes (wrong numeric type comparison for pragmas; missing `types: ["node"]` for TypeScript). Get these right in Wave 0.

---

## Common Pitfalls

### Pitfall 1: `synchronous` pragma returns `1` not `"NORMAL"`

**What goes wrong:** Startup assertion compares `db.pragma('synchronous', { simple: true })` against the string `'NORMAL'`. The value is actually the integer `1`. The assertion always fails, the server does `process.exit(1)`, app never starts.
**Why it happens:** SQLite stores PRAGMA values as integers internally; `NORMAL` is just a human-readable alias for `1`.
**How to avoid:** Assert against `1` (integer). Verified via direct test: `synchronous=1`, `foreign_keys=1`, `busy_timeout=5000`, `journal_mode='wal'` (lowercase string).
**Warning signs:** Server exits on startup with "PRAGMA mismatch" even after setting the pragma correctly.

### Pitfall 2: TypeScript 6 `types` default breaks Node.js

**What goes wrong:** `tsconfig.server.json` doesn't set `"types": ["node"]`. TypeScript 6 defaulted `types` to `[]`, so `process`, `Buffer`, `__dirname`, `require`, `fs`, `path` all produce "Cannot find name" errors.
**Why it happens:** TypeScript 6 (2026-03-23) changed the default. CLAUDE.md was written before this release and specified `typescript 5.8+`.
**How to avoid:** Always include `"types": ["node"]` in `tsconfig.server.json`. Also `"types": ["vite/client"]` in `tsconfig.client.json`.
**Warning signs:** `Cannot find name 'process'` or `Cannot find module 'node:fs'` errors in server TypeScript files.

### Pitfall 3: `VACUUM INTO` destination file already exists

**What goes wrong:** Server restarts twice in the same day. Second startup tries `VACUUM INTO 'data/backups/deadlines-2026-05-21.db'` but the file was created in the first run. SQLite throws `SQLITE_ERROR: destination already exists`.
**Why it happens:** VACUUM INTO requires a non-existent destination.
**How to avoid:** Check `fs.existsSync(backupFile)` before running VACUUM INTO. Skip if backup already exists for today (which is correct behavior — we already have today's backup).
**Warning signs:** Server crash on second startup; `SQLITE_ERROR` in logs.

### Pitfall 4: WSL2 timezone is UTC, breaks `TZ=America/Los_Angeles`

**What goes wrong:** On WSL2, `process.env.TZ` is read from the Linux environment which defaults to UTC regardless of Windows timezone. The `cross-env TZ=America/Los_Angeles` in npm scripts overrides this correctly, but only if `cross-env` is actually in the PATH and runs before tsx/node.
**Why it happens:** WSL2 has its own timezone (usually UTC) independent of Windows. Node.js respects the POSIX `TZ` environment variable.
**How to avoid:** Use `cross-env TZ=America/Los_Angeles` in EVERY dev/test/start script. Verify with a quick `node -e "console.log(new Date().toLocaleString('en-US', {timeZone: process.env.TZ ?? 'UTC'}))"`.
**Warning signs:** "Today" grouping in the list view shows wrong date in the evening; PRAGMA log shows timezone as UTC.

### Pitfall 5: Hono CORS blocks Vite proxy requests

**What goes wrong:** Vite proxy sets `changeOrigin: true` which changes the `Origin` header from `http://127.0.0.1:5173` to `http://127.0.0.1:3747`. Since CORS middleware on the Hono server checks the `Origin` header, this can cause unexpected behavior.
**Why it happens:** The proxy normally spoofs the origin for CORS bypass, but our CORS allowlist covers both origins so either works. However, disabling `changeOrigin` is cleaner and more transparent.
**How to avoid:** Set `changeOrigin: false` in Vite proxy config (or omit it — false is default). With our CORS allowlist containing both origins, either setting works.
**Warning signs:** API calls from the browser dev server fail with CORS error in the Network tab.

### Pitfall 6: shadcn init fails on Tailwind v4 with old templates

**What goes wrong:** `npm create vite@latest` generates a project with a `postcss.config.js` and `tailwind.config.js`. Running `npx shadcn@latest init` on top of this creates a conflict: two Tailwind configuration mechanisms.
**Why it happens:** Vite's react-ts template (as of 2025) does not pre-install Tailwind. shadcn init adds Tailwind v4 CSS-first. But if you separately install Tailwind v3 first (from a tutorial), there's a config conflict.
**How to avoid:** Do NOT install Tailwind manually before `npx shadcn@latest init`. Let shadcn handle the Tailwind v4 install. The only CSS needed is `@import "tailwindcss";` in the main CSS file. No `tailwind.config.js`, no `postcss.config.js`.
**Warning signs:** Two Tailwind config files; build warnings about conflicting plugins; styles not applying.

### Pitfall 7: better-sqlite3 native binary missing on first install

**What goes wrong:** On Windows without Visual Studio Build Tools, `npm install better-sqlite3` fails during `node-gyp rebuild`. The error message is cryptic: `gyp ERR! stack Error: Could not find any Visual Studio installation`.
**Why it happens:** better-sqlite3 is a native addon (C++ binding). It ships prebuilt binaries for common platforms/Node versions, but falls back to compiling if the prebuilt doesn't match.
**How to avoid:** The prebuilt binary for Windows x64 + Node 22 LTS exists in better-sqlite3 12.x. Installation should succeed without build tools on Node 22. If on Node 24 (non-LTS), install `npm install -g node-gyp windows-build-tools` as a fallback. Document this in the README.
**Warning signs:** `npm install` output shows `prebuild-install WARN install No prebuilt binaries found` followed by `node-gyp rebuild` failing.

### Pitfall 8: @hono/zod-validator + Zod v4 type errors

**What goes wrong:** `@hono/zod-validator` 0.8.0 may produce TypeScript type errors when used with Zod v4 schemas. The runtime behavior (validation) works correctly; only the TypeScript types may complain.
**Why it happens:** The package was updated for Zod v4 support (issue #1148, closed May 2025), but the exact compatibility details depend on the final release.
**How to avoid:** Use the hook/callback pattern `zValidator('json', schema, (result, c) => { ... })` which is well-typed regardless of Zod version. If TypeScript errors persist, add `// @ts-expect-error zod v4 compatibility` as a temporary suppression and file an issue.
**Warning signs:** TypeScript errors mentioning `ZodType`, `ZodObject`, or `ZodError` in route files.

---

## Code Examples

### Complete db.ts Pattern (Copy-Ready)
```typescript
// Source: verified via direct better-sqlite3 testing on 2026-05-21
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import * as schema from '../../drizzle/schema.js'
import path from 'node:path'
import fs from 'node:fs'

const DB_PATH = path.join(process.cwd(), 'data', 'deadlines.db')
const BACKUP_DIR = path.join(process.cwd(), 'data', 'backups')

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true })
fs.mkdirSync(BACKUP_DIR, { recursive: true })

export const sqlite = new Database(DB_PATH)

// Set PRAGMAs
sqlite.pragma('journal_mode = WAL')
sqlite.pragma('synchronous = NORMAL')
sqlite.pragma('foreign_keys = ON')
sqlite.pragma('busy_timeout = 5000')

// Verify PRAGMAs (synchronous = 1 NOT 'NORMAL')
const expected = { journal_mode: 'wal', synchronous: 1, foreign_keys: 1, busy_timeout: 5000 }
for (const [name, value] of Object.entries(expected)) {
  const actual = sqlite.pragma(name, { simple: true })
  if (actual !== value) {
    process.exit(1)
  }
}
console.log('pragmas: journal_mode=wal synchronous=1 foreign_keys=1 busy_timeout=5000')

// Backup
const today = new Date().toISOString().split('T')[0]
const backupFile = path.join(BACKUP_DIR, `deadlines-${today}.db`)
if (!fs.existsSync(backupFile)) {
  sqlite.exec(`VACUUM INTO '${backupFile}'`)
  console.log(`backup: ${backupFile}`)
}

// Retention cleanup (30 days)
const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000
for (const f of fs.readdirSync(BACKUP_DIR)) {
  if (f.startsWith('deadlines-') && f.endsWith('.db')) {
    const stat = fs.statSync(path.join(BACKUP_DIR, f))
    if (stat.mtimeMs < cutoff) fs.unlinkSync(path.join(BACKUP_DIR, f))
  }
}

export const db = drizzle(sqlite, { schema })
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `moduleResolution: "node"` | `moduleResolution: "NodeNext"` or `"bundler"` | TypeScript 6.0 (2026-03) | Must update all tsconfigs |
| `types` auto-discovered from node_modules | `"types": []` default — must be explicit | TypeScript 6.0 (2026-03) | Breaking: Node.js server needs `"types": ["node"]` |
| Vite 7 (Rollup) | Vite 8 (Rolldown, Rust-based) | Vite 8.0 (2026-05) | 10-30x faster builds; same config shape |
| drizzle-orm 0.40 | drizzle-orm 0.45 | March 2026 | Additive; same better-sqlite3 path |
| date-fns v3 | date-fns v4 | 2024 | Adds TZ support; format/parse API unchanged |
| react-day-picker v9 | react-day-picker v10 | 2025 | shadcn Calendar uses v10 via `npx shadcn add calendar` |
| @hookform/resolvers v3 | @hookform/resolvers v5 | 2025 | v5.1.0+ adds explicit Zod v4 support |

**Deprecated/outdated in this stack:**
- `tailwind.config.js` — Tailwind v4 CSS-first config; not needed
- `postcss.config.js` — replaced by `@tailwindcss/vite` plugin
- `jest` — replaced by Vitest for Vite projects
- `moduleResolution: "classic"` or `"node"` — removed in TypeScript 6
- `baseUrl` in tsconfig — deprecated in TypeScript 6; use explicit `paths`

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `@hono/zod-validator` 0.8.0 works with Zod v4 at runtime (types may error) | Pattern 7 | Validation fails silently or TypeScript build breaks; workaround: use hook callback pattern |
| A2 | better-sqlite3 12.x has prebuilt Windows x64 binary for Node 22 LTS | Package Audit | npm install fails on user's Windows machine; requires Build Tools |
| A3 | Vite 7.3.x is the right conservative choice over Vite 8 for this scaffold | Standard Stack | If user's Node version is incompatible with Vite 7, they'd need Vite 8 anyway (same Node req) |
| A4 | date-fns v4 `format()` and `parse()` APIs used in Phase 1 are compatible with v3 usage | Standard Stack | Type errors on format/parse calls; fix: consult v4 migration guide |
| A5 | The Hono factory / Variables pattern works identically in Hono 4.12 as shown | Pattern 2 | c.get('user') returns undefined instead of 'local'; Phase 8 SAFE-10 compliance fails |

**If this table is empty:** All claims in this research were verified or cited — no user confirmation needed. (It is not empty — A1 and A2 need monitoring.)

---

## Open Questions

1. **Node.js version: 22 LTS vs 24 LTS**
   - What we know: CLAUDE.md specifies Node 22 LTS (April 2027 support). This machine runs Node 24. better-sqlite3 12.x confirmed working on both. Vite 7 and 8 both require Node 20.19+ or 22.12+.
   - What's unclear: Whether the user's Windows machine has Node 22 or Node 24 installed.
   - Recommendation: Target Node 22 LTS per CLAUDE.md. Note in README: "requires Node 22.12+ LTS." If user has Node 24, everything still works.

2. **Vite 7 vs Vite 8**
   - What we know: Both work with the stack. Vite 8 is newer (Rolldown) but very fresh.
   - What's unclear: Whether `@tailwindcss/vite` 4.3.0 is compatible with Vite 8.
   - Recommendation: Start with Vite 7.3.x for stability; upgrading to 8 later is low-risk.

3. **shadcn `npx shadcn init` prompts**
   - What we know: The CLI prompts for TypeScript, style, baseColor, CSS variables.
   - What's unclear: Whether `npx shadcn@latest init` in 2026-05 produces different output than documented.
   - Recommendation: Document the expected answers in the plan: TypeScript=yes, style=default, baseColor=slate, includeCSSVariables=yes.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | All | ✓ | 24.11.1 (this machine); user has Node 22+ | — |
| npm | Package management | ✓ | 11.6.2 | — |
| Python / MSVC Build Tools | better-sqlite3 (if prebuilt fails) | Unknown on user's Windows | — | User installs windows-build-tools |
| Git | Version control | Unknown | — | — |

**Missing dependencies with no fallback:** None identified for Phase 1 code execution.
**Note:** This machine is WSL2/Linux; the actual runtime is the user's Windows machine. The Windows environment has not been probed. The README must document Node 22 LTS as the requirement and better-sqlite3 build tool fallback.

---

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Vitest 4.x |
| Config file | `vitest.config.ts` (create in Wave 0) |
| Quick run command | `npm test -- --run` |
| Full suite command | `cross-env TZ=America/Los_Angeles npm test -- --run` |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| SAFE-03 | No raw `new Date()` outside date.ts | Static grep | `npm test` (see date.test.ts) | ❌ Wave 0 |
| SAFE-04 | PRAGMA verify asserts correct values + fails on mismatch | Unit (in-memory DB) | `npm test` | ❌ Wave 0 |
| SAFE-05 | VACUUM INTO creates backup; 30-day cleanup works | Unit (temp file) | `npm test` | ❌ Wave 0 |
| DATA-01/02 | Deadline round-trips with YYYY-MM-DD date unchanged | Unit + API smoke | `npm test` | ❌ Wave 0 |
| DATA-05 | Seed inserts exactly 9 types; re-seeding is idempotent | Unit | `npm test` | ❌ Wave 0 |
| CRUD-01/02 | Form submits → POST 201 → table shows row | Manual smoke | — | — |
| SAFE-06 | Simulated server 500 → persistent error banner | Manual smoke | — | — |
| SAFE-07 | Server binds to 127.0.0.1:3747 | Manual: `netstat` | — | — |
| SAFE-09 | No external network in DevTools | Manual: DevTools Network | — | — |
| OPS-01 | `npm run dev` starts both processes | Manual smoke | — | — |

### Sampling Rate
- **Per task commit:** `npm test -- --run` (unit tests only, < 10s)
- **Per wave merge:** `cross-env TZ=America/Los_Angeles npm test -- --run` (all tests + TZ set)
- **Phase gate:** Full suite green + manual smoke checklist before `/gsd:verify-work`

### Wave 0 Gaps (must create before implementation)
- [ ] `vitest.config.ts` — base config
- [ ] `src/shared/lib/date.test.ts` — parseLocalDate tests + `new Date(` grep test (SAFE-03)
- [ ] `src/server/db.test.ts` — PRAGMA verification test with in-memory DB (SAFE-04)
- [ ] `src/server/db.test.ts` — VACUUM INTO backup test with temp dir (SAFE-05)
- [ ] `src/server/queries.test.ts` — seed idempotency test + createDeadline test (DATA-05)

### Manual Smoke Checklist (Phase Gate)
```
□ 1. Open http://localhost:3747 (WAIT for both dev processes to start)
□    Fill form: Date=pick any date, Case="Smith v. Jones", Type=Filing, Description="test"
□    Click Save Deadline
□    Verify row appears in Saved Deadlines table below form
□ 2. Refresh the browser
□    Verify the row is still there (DATA persistence confirmed)
□ 3. Stop the server (Ctrl+C in terminal)
□    Restart: npm run dev
□    Verify the row is still there (server restart persistence confirmed)
□ 4. Using browser DevTools: open Network tab, use app for 5 minutes
□    Verify no requests to external domains (SAFE-09)
□ 5. Check terminal startup log for:
□    "pragmas: journal_mode=wal synchronous=1 foreign_keys=1 busy_timeout=5000" (SAFE-04)
□    "backup: data/backups/deadlines-YYYY-MM-DD.db" (SAFE-05)
□    "Server listening on http://127.0.0.1:3747" (SAFE-07)
□ 6. In a new terminal: netstat -tlnp | grep 3747
□    Verify output shows 127.0.0.1:3747, NOT 0.0.0.0:3747 (SAFE-07)
□ 7. In browser, fill the form and click Save but with DevTools → Network → throttle to "Offline"
□    Verify a persistent error banner appears with dismiss (×) button (SAFE-06/CRUD-02)
□    Verify the banner does NOT auto-dismiss
□    Restore network, submit again — verify banner clears on success
```

---

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | No (Phase 1 single user, local only) | `req.user = 'local'` placeholder |
| V3 Session Management | No | No sessions in Phase 1 |
| V4 Access Control | No | No multi-user access control |
| V5 Input Validation | Yes | Zod 4 + `@hono/zod-validator` per route |
| V6 Cryptography | No | No encryption in Phase 1 |
| V7 Error Handling | Yes | Structured `{ error: { code, message } }` responses; no stack traces to client |
| V8 Data Protection | Partial | No external data transmission (SAFE-09); `autocomplete="off"` (CRUD-08) |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Unauthorized network access to API | Elevation of Privilege | 127.0.0.1 binding (SAFE-07); CORS allowlist (SAFE-08) |
| Browser autofill leaking case names | Information Disclosure | `autocomplete="off"` on all form fields (CRUD-08) |
| SQL injection via deadline fields | Tampering | Drizzle ORM parameterized queries (never string concatenation) |
| Error responses leaking stack traces | Information Disclosure | Structured error shape; never `message: err.stack` |
| External telemetry calling home | Information Disclosure | No analytics/error-tracking packages (SAFE-09); verified via DevTools |

---

## Sources

### Primary (HIGH confidence)
- `npm view <pkg> version` — all 26 packages verified on npm 2026-05-21
- Direct execution test — `better-sqlite3` PRAGMA values and VACUUM INTO syntax confirmed on Node 24
- `/home/fatduck/case-calendar/.planning/research/PITFALLS.md` — project-specific pitfalls (prior research session)
- `/home/fatduck/case-calendar/.planning/research/STACK.md` — prior stack research
- `@hono/node-server/dist/index.d.mts` — `hostname` option confirmed in TypeScript types
- [hono.dev/docs/middleware/builtin/cors](https://hono.dev/docs/middleware/builtin/cors) — CORS middleware syntax
- [hono.dev/docs/api/context](https://hono.dev/docs/api/context) — c.set/c.get Variables type
- [orm.drizzle.team/docs/get-started-sqlite](https://orm.drizzle.team/docs/get-started-sqlite) — better-sqlite3 + drizzle setup
- [orm.drizzle.team/docs/column-types/sqlite](https://orm.drizzle.team/docs/column-types/sqlite) — text(), integer() column definitions
- [vite.dev/config/server-options](https://vite.dev/config/server-options) — proxy configuration
- [typescriptlang.org/docs/handbook/release-notes/typescript-6-0.html](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-6-0.html) — TypeScript 6 breaking changes
- [ui.shadcn.com/docs/tailwind-v4](https://ui.shadcn.com/docs/tailwind-v4) — shadcn Tailwind v4 guide

### Secondary (MEDIUM confidence)
- [vite.dev/blog/announcing-vite8](https://vite.dev/blog/announcing-vite8) — Vite 8 changes (same Node.js reqs as 7)
- [github.com/react-hook-form/resolvers/releases](https://github.com/react-hook-form/resolvers/releases) — @hookform/resolvers v5.1.0 Zod v4 support
- [github.com/honojs/middleware/issues/1148](https://github.com/honojs/middleware/issues/1148) — @hono/zod-validator Zod v4 issue (closed)
- [blog.date-fns.org/v40-with-time-zone-support](https://blog.date-fns.org/v40-with-time-zone-support/) — date-fns v4 release notes

### Tertiary (LOW confidence)
- Various WebSearch results on better-sqlite3 Windows prebuilt status — conflicting signals; confirmed working via direct install test on Linux

---

## Metadata

**Confidence breakdown:**
- Standard stack versions: HIGH — confirmed via `npm view` on all 26 packages
- PRAGMA verification logic: HIGH — confirmed via direct better-sqlite3 execution
- TypeScript 6 breaking changes: HIGH — confirmed via official TS docs
- @hono/zod-validator + Zod v4: MEDIUM — issue closed but exact support version unconfirmed
- Windows better-sqlite3 prebuilt: MEDIUM — prebuilts exist for Node 22 per community reports; Node 24 confirmed working on Linux
- shadcn init flow: MEDIUM — documented on official site but exact CLI prompts change frequently

**Research date:** 2026-05-21
**Valid until:** 2026-06-20 (30 days — stable-ish ecosystem)
**High-churn areas:** `@hono/zod-validator` (active Zod v4 work), `drizzle-orm` (frequent minor releases), shadcn component updates
