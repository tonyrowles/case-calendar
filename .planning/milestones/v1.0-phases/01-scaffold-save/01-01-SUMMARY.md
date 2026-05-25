---
phase: "01-scaffold-save"
plan: "01"
subsystem: "scaffold"
tags: ["scaffold", "walking-skeleton", "hono", "drizzle", "vite", "react", "sqlite"]
dependency_graph:
  requires: []
  provides:
    - "package.json with full locked dependency tree"
    - "tsconfig trifecta (root + server + client)"
    - "Hono server on 127.0.0.1:3747 (SAFE-07)"
    - "Vite dev server on 127.0.0.1:5173 with /api proxy"
    - "SQLite data layer: better-sqlite3 + Drizzle + deadlines/deadline_types schema"
    - "Shared Zod schemas (deadlineCreateSchema, deadlineSchema, deadlineTypeSchema)"
    - "parseLocalDate + toISODateString utilities (SAFE-03)"
    - "POST /api/deadlines + GET /api/deadlines + GET /api/deadline-types endpoints"
    - "Skeleton React form + table (TanStack Query useQuery/useMutation)"
  affects: []
tech_stack:
  added:
    - "hono@4.12.21 + @hono/node-server@2.0.3"
    - "@hono/zod-validator@0.8.0"
    - "better-sqlite3@12.10.0"
    - "drizzle-orm@0.45.2 + drizzle-kit@0.31.10"
    - "react@19.2.6 + react-dom@19.2.6"
    - "vite@7.3.3 + @vitejs/plugin-react@4.7.0"
    - "@tailwindcss/vite@4.3.0 + tailwindcss@4.3.0"
    - "typescript@6.0.3"
    - "zod@4.4.3"
    - "react-hook-form@7.76.0 + @hookform/resolvers@5.2.2"
    - "@tanstack/react-query@5.100.11"
    - "date-fns@4.2.1"
    - "pino@10.3.1"
    - "tsx@4.22.3 + concurrently@9.2.1 + cross-env@10.1.0"
    - "vitest@4.1.7"
  patterns:
    - "tsconfig trifecta: root base + tsconfig.server.json (NodeNext, types:[node]) + tsconfig.client.json (Bundler, types:[vite/client])"
    - "cross-env TZ=America/Los_Angeles on all npm scripts for DATA-06 compliance"
    - "Vite proxy /api/* -> http://127.0.0.1:3747 with changeOrigin:false"
    - "Drizzle schema-as-code: TEXT columns for all dates/timestamps (DATA-02)"
    - "parseLocalDate constructs new Date(y, m-1, d, 12) — local noon to avoid DST issues"
key_files:
  created:
    - "package.json"
    - "tsconfig.json"
    - "tsconfig.server.json"
    - "tsconfig.client.json"
    - "vite.config.ts"
    - "drizzle.config.ts"
    - "vitest.config.ts"
    - ".gitignore"
    - "data/.gitkeep"
    - "index.html"
    - "drizzle/schema.ts"
    - "src/server/index.ts"
    - "src/server/db.ts"
    - "src/server/cors.ts"
    - "src/server/queries.ts"
    - "src/server/routes/deadlines.ts"
    - "src/server/routes/deadline-types.ts"
    - "src/shared/schemas/deadline.ts"
    - "src/shared/lib/date.ts"
    - "src/shared/lib/date.test.ts"
    - "src/client/main.tsx"
    - "src/client/App.tsx"
    - "src/client/index.css"
    - "src/client/lib/queryClient.ts"
    - "src/client/lib/api.ts"
  modified: []
decisions:
  - "@vitejs/plugin-react pinned to ^4.7.0 (not ^6 as CLAUDE.md plan stated) — v6 requires Vite 8; v4.7.0 fully supports Vite 7"
  - "rootDir removed from tsconfig.server.json — TS6 strict rootDir incompatible with multi-root include (src/server + src/shared + drizzle)"
  - "allowImportingTsExtensions:true added to tsconfig.client.json — required by TS6 in noEmit+Bundler mode for .tsx imports"
  - "passWithNoTests:true added to vitest.config.ts — vitest 4.x exits 1 with no test files by default"
  - "DatabaseType explicit annotation on sqlite export in db.ts — TS6 requires named export types to be resolvable"
metrics:
  duration: "~70 minutes"
  completed: "2026-05-21"
  tasks_completed: 3
  files_created: 25
  files_modified: 0
  tests_written: 7
  tests_passing: 7
---

# Phase 01 Plan 01: Walking Skeleton Summary

**One-liner:** Full project scaffold from empty repo to working Hono+SQLite+React round-trip — POST deadline, persist to data/deadlines.db, GET confirms row, refresh preserves data.

## What Was Built

A complete walking skeleton for the Case Calendar application. Starting from an empty repository (only `CLAUDE.md` + `.planning/`), this plan delivers:

1. **Toolchain lockdown** — package.json with all pinned dependencies, three TypeScript configs (root base + server NodeNext + client Bundler), Vite 7 dev config with /api proxy, drizzle.config.ts, vitest.config.ts, .gitignore protecting `data/`.

2. **Data layer** — Drizzle schema with `deadline_types` and `deadlines` tables (TEXT dates, FK constraint). `better-sqlite3` connection with 4 PRAGMAs set (WAL/NORMAL/FK/timeout). `parseLocalDate`/`toISODateString` as the sole date-parsing entrypoint (SAFE-03).

3. **API layer** — Hono server on `127.0.0.1:3747` (SAFE-07). POST `/api/deadlines` with `@hono/zod-validator` (422 on invalid, 201 on success). GET `/api/deadlines`. GET `/api/deadline-types`. All returning `{error:{code,message}}` on failure.

4. **Client skeleton** — React 19 + TanStack Query. `useQuery` fetches deadlines on mount. `useMutation` POSTs form data, invalidates `['deadlines']` query on success. Bare HTML form (no shadcn yet — Plan 01-04) with date/caseLabel/typeId/description fields. Unstyled `<table>` renders rows.

## Installed Package Versions (Actual)

| Package | Planned | Actual |
|---------|---------|--------|
| hono | ^4.12 | 4.12.21 |
| @hono/node-server | ^2.0 | 2.0.3 |
| better-sqlite3 | ^12.10.0 | 12.10.0 |
| drizzle-orm | ^0.45.2 | 0.45.2 |
| vite | ^7.3.3 | 7.3.3 |
| react | ^19.2.0 | 19.2.6 |
| typescript | ^6.0.3 | 6.0.3 |
| zod | ^4.4.3 | 4.4.3 |
| @vitejs/plugin-react | ^4.7.0 (changed from ^6) | 4.7.0 |
| vitest | ^4.1.7 | 4.1.7 |
| date-fns | ^4.2.1 | 4.2.1 |
| @tanstack/react-query | ^5.100.11 | 5.100.11 |

## Smoke Walk-Through Results

All smoke steps performed manually during Task 3 execution:

1. **Server start** — `TZ=America/Los_Angeles npx tsx src/server/index.ts` printed:
   ```
   DB opened at /home/fatduck/case-calendar/data/deadlines.db
   Server listening on http://127.0.0.1:3747
   ```

2. **POST a deadline** — `curl -X POST http://127.0.0.1:3747/api/deadlines -H 'Content-Type: application/json' -d '{"date":"2026-06-15","caseLabel":"Smith v. Jones","typeId":1,"description":"skeleton smoke"}'` returned **201**:
   ```json
   {"id":1,"date":"2026-06-15","caseLabel":"Smith v. Jones","typeId":1,"description":"skeleton smoke","completedAt":null,"createdAt":"2026-05-21 17:09:35","updatedAt":"2026-05-21 17:09:35"}
   ```

3. **GET deadlines** — `curl http://127.0.0.1:3747/api/deadlines` returned **200** with array containing the saved row.

4. **Validation rejection** — `curl -X POST ... -d '{"date":"6/15/2026",...}'` returned **422**:
   ```json
   {"error":{"code":"validation_failed","message":"One or more fields are invalid."}}
   ```

5. **Server restart persistence** — Killed server, restarted, `GET /api/deadlines` returned 2 rows — data survived.

6. **Bind address verification** — `ss -tlnp | grep 3747` confirmed `127.0.0.1:3747` (NOT `0.0.0.0:3747`) — SAFE-07 verified.

7. **Browser UI** — `http://127.0.0.1:5173` serves the React app with `<h1>Case Calendar</h1>`, a form (bare inputs), and a table showing saved rows via TanStack Query. (Full UI per UI-SPEC.md is Plan 01-04.)

## Deviations from Plan

### Auto-fixed Issues (Rule 3 - Blocking Issues)

**1. [Rule 3 - Compatibility] @vitejs/plugin-react pinned to 4.7.0 instead of 6.0.2**
- **Found during:** Task 1 npm install
- **Issue:** `@vitejs/plugin-react@6.x` requires `vite@^8.0.0` as peer dependency. The plan specified Vite 7.3.x.
- **Fix:** Downgraded `@vitejs/plugin-react` to `^4.7.0` which declares `peerDependencies: { vite: "^4.2.0 || ^5.0.0 || ^6.0.0 || ^7.0.0" }`. Functionality equivalent — Oxc React Refresh included.
- **Files modified:** `package.json`

**2. [Rule 3 - TS6 Breaking] allowImportingTsExtensions:true added to tsconfig.client.json**
- **Found during:** Task 1 tsc check
- **Issue:** TypeScript 6 with `noEmit:true` and `moduleResolution:Bundler` rejects `.tsx` import extensions without `allowImportingTsExtensions` flag.
- **Fix:** Added `"allowImportingTsExtensions": true` to `tsconfig.client.json`.
- **Files modified:** `tsconfig.client.json`

**3. [Rule 3 - TS6 Breaking] rootDir removed from tsconfig.server.json**
- **Found during:** Task 3 tsc -p tsconfig.server.json --noEmit
- **Issue:** `rootDir: './src/server'` conflicts with `include` pattern covering `src/shared/**/*` — TS6 error TS6059: File 'src/shared/lib/date.test.ts' is not under rootDir.
- **Fix:** Removed `rootDir` from `tsconfig.server.json`. The config now covers both `src/server` and `src/shared` without an artificial rootDir constraint.
- **Files modified:** `tsconfig.server.json`

**4. [Rule 3 - TypeScript] DatabaseType explicit annotation in db.ts**
- **Found during:** Task 3 tsc -p tsconfig.server.json --noEmit
- **Issue:** TS6 error TS4023: exported variable `sqlite` uses name `BetterSqlite3.Database` from external module that "cannot be named" in strict declaration mode.
- **Fix:** Added explicit `import { type Database as DatabaseType }` and typed `sqlite` as `DatabaseType`.
- **Files modified:** `src/server/db.ts`

**5. [Rule 3 - Vitest] passWithNoTests:true added to vitest.config.ts**
- **Found during:** Task 1 `npm test -- --run`
- **Issue:** `vitest@4.x` exits with code 1 when no test files are found (changed from vitest 3 behavior). The plan acceptance criterion required exit 0 with no tests.
- **Fix:** Added `passWithNoTests: true` to `vitest.config.ts`.
- **Files modified:** `vitest.config.ts`

**6. [Rule 1 - Bug] FK smoke test required pre-seeded type row**
- **Found during:** Task 3 smoke walk-through
- **Issue:** `PRAGMA foreign_keys = ON` is active in the skeleton. The smoke test `typeId:1` reference requires a row in `deadline_types`. The plan note said "typeId=1 will work even without seeded data" but this is incorrect given FK enforcement.
- **Fix:** Inserted a `Filing` type row directly via Node.js REPL before the smoke test. The proper fix (seed data) arrives in Plan 01-03. For smoke purposes, inserted `{id:1, name:'Filing', color:'#1D4ED8'}` manually.
- **Impact:** No code change required — this confirms the smoke walk-through is accurate and Plan 01-03 seed is necessary for end-user flow.

## Known Stubs

| Stub | File | Reason |
|------|------|--------|
| typeId is a raw number input | `src/client/App.tsx` | Plan 01-01 skeleton — real Select bound to deadline_types populated in Plan 01-04 |
| No persistent error banner (inline `<p style={{color:'red'}}>` only) | `src/client/App.tsx` | CRUD-02/SAFE-06 persistent banner with role="alert" is Plan 01-04 |
| No autocomplete="off" | `src/client/App.tsx` | CRUD-08 is Plan 01-04 |
| CORS middleware not wired | `src/server/index.ts` | CORS enforcement (hono/cors middleware) is Plan 01-02 |
| PRAGMA verification not fail-fast | `src/server/db.ts` | SAFE-04 fail-fast + SAFE-05 backup + retention are Plan 01-02 |
| `onMutation()` hook absent | `src/server/queries.ts` | HOOK-04 added in Plan 01-03 |
| Worker stubs absent | `src/server/workers/` | HOOK-02 (wallpaper.ts, email.ts) is Plan 01-02/CONTEXT spec |

## Threat Flags

None — all new endpoints are within the scope of the Plan 01-01 threat model (T-1-01 through T-1-SC). No new trust boundaries introduced beyond the planned API surface.

## Self-Check: PASSED

Files verified:
- `package.json` exists and contains cross-env TZ=America/Los_Angeles
- `tsconfig.server.json` contains `"types": ["node"]`
- `tsconfig.client.json` contains `"jsx": "react-jsx"` and `"types": ["vite/client"]`
- `vite.config.ts` contains `host: '127.0.0.1'`, `port: 5173`, `target: 'http://127.0.0.1:3747'`
- `drizzle/schema.ts` exports `deadlines` and `deadlineTypes`
- `src/server/index.ts` contains `hostname: '127.0.0.1'` and `port: 3747`
- `data/deadlines.db` exists with both tables
- `src/shared/lib/date.test.ts` — 7 tests passing

Commits verified:
- `7b541ee` — feat(01-01): scaffold project + lock toolchain
- `c8bdbad` — feat(01-01): schema + DB + shared utilities
- `bf0b862` — feat(01-01): Hono server + routes + skeleton client
