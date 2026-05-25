---
phase: 1
slug: scaffold-save
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-21
---

# Phase 1 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Derived from `01-RESEARCH.md` §Validation Architecture.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 4.x |
| **Config file** | `vitest.config.ts` (created in Wave 0) |
| **Quick run command** | `npm test -- --run` |
| **Full suite command** | `cross-env TZ=America/Los_Angeles npm test -- --run` |
| **Estimated runtime** | ~10 seconds (unit only); ~15 seconds (full + TZ) |

---

## Sampling Rate

- **After every task commit:** Run `npm test -- --run`
- **After every plan wave:** Run `cross-env TZ=America/Los_Angeles npm test -- --run`
- **Before `/gsd:verify-work`:** Full suite must be green AND manual smoke checklist (below) executed
- **Max feedback latency:** ~10 seconds (unit suite)

---

## Per-Task Verification Map

| Req ID | Behavior | Test Type | Automated Command | File Exists | Status |
|--------|----------|-----------|-------------------|-------------|--------|
| SAFE-03 | No raw `new Date(` outside `src/shared/lib/date.ts` | Static grep test | `npm test` (date-guard.test.ts) | ❌ W0 | ⬜ pending |
| SAFE-04 | PRAGMA verify asserts correct values + fails on mismatch | Unit (in-memory DB) | `npm test` (db.test.ts) | ❌ W0 | ⬜ pending |
| SAFE-05 | `VACUUM INTO` creates backup; 30-day cleanup works; same-day re-run is no-op | Unit (temp dir) | `npm test` (backup.test.ts) | ❌ W0 | ⬜ pending |
| DATA-01 | Deadline schema columns: date, case_label, type_id (FK), description, completed_at, timestamps | Unit (schema introspection) | `npm test` (schema.test.ts) | ❌ W0 | ⬜ pending |
| DATA-02 | Date stored as ISO 8601 TEXT, round-trips unchanged | Unit + API smoke | `npm test` (deadlines.test.ts) | ❌ W0 | ⬜ pending |
| DATA-03 | `case_label` is a denormalized string column; no `cases` table | Unit (schema introspection) | `npm test` (schema.test.ts) | ❌ W0 | ⬜ pending |
| DATA-04 | `deadline_types` table with `name` + `color` columns | Unit (schema introspection) | `npm test` (schema.test.ts) | ❌ W0 | ⬜ pending |
| DATA-05 | Seed inserts exactly 9 types with correct names/colors; re-seed is idempotent | Unit | `npm test` (seed.test.ts) | ❌ W0 | ⬜ pending |
| DATA-06 | `process.env.TZ` set to `America/Los_Angeles` before any date-dependent module loads | Unit (env assertion) | `npm test` (tz.test.ts) | ❌ W0 | ⬜ pending |
| CRUD-01 | `POST /api/deadlines` with valid payload returns 201 + new row | HTTP unit (Hono `app.request`) | `npm test` (api.test.ts) | ❌ W0 | ⬜ pending |
| CRUD-02 | `POST` returns 4xx on invalid → no row created; CRUD-02 banner behavior tested manually | HTTP unit + manual smoke | `npm test` + smoke | ❌ W0 | ⬜ pending |
| CRUD-08 | Form fields all carry `autocomplete="off"` | Unit (DOM snapshot in component test) | `npm test` (DeadlineForm.test.tsx) | ❌ W0 | ⬜ pending |
| OPS-01 | `npm run dev` starts both processes; API responds at `127.0.0.1:3747` and Vite at `127.0.0.1:5173` | Manual smoke | — | — | ⬜ pending |
| OPS-05 | `data/` exists at runtime + is gitignored; `data/deadlines.db` is the SQLite file | Manual + grep `.gitignore` | — | — | ⬜ pending |
| SAFE-06 | Simulated server 500 → persistent error banner, no auto-dismiss | Manual smoke | — | — | ⬜ pending |
| SAFE-07 | Server binds to `127.0.0.1:3747` only (not `0.0.0.0`) | Manual: `netstat` | — | — | ⬜ pending |
| SAFE-08 | CORS allows only `http://127.0.0.1:5173` and `http://127.0.0.1:3747` | HTTP unit + Manual DevTools | `npm test` (cors.test.ts) | ❌ W0 | ⬜ pending |
| SAFE-09 | Zero external network requests during 5 min of normal use | Manual: DevTools Network | — | — | ⬜ pending |
| SAFE-10 | Every route handler has access to `c.get('user') === 'local'` via global middleware | HTTP unit | `npm test` (user-middleware.test.ts) | ❌ W0 | ⬜ pending |
| HOOK-02 | `src/server/workers/wallpaper.ts` + `email.ts` exist as empty named-export stubs | Static file check | `npm test` (hooks.test.ts) | ❌ W0 | ⬜ pending |
| HOOK-03 | `scripts/wallpaper-set.ps1` placeholder exists | Static file check | `npm test` (hooks.test.ts) | ❌ W0 | ⬜ pending |
| HOOK-04 | Single `createDeadline` mutation function calls a stub `onMutation()` hook | Unit (spy on hook call) | `npm test` (mutation-hook.test.ts) | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `vitest.config.ts` — base config, `globals: true`, env loads `TZ=America/Los_Angeles`
- [ ] `src/shared/lib/date.test.ts` — `parseLocalDate` + `toISODateString` round-trip tests; DST boundary cases
- [ ] `tests/date-guard.test.ts` — greps `src/` for `new Date\(` outside `src/shared/lib/date.ts` and `*.test.*` (SAFE-03)
- [ ] `src/server/db.test.ts` — PRAGMA verification with in-memory DB; assertion fails on deliberate mismatch (SAFE-04)
- [ ] `src/server/backup.test.ts` — `VACUUM INTO` to a temp dir, 30-day retention sweep, same-day no-op (SAFE-05)
- [ ] `src/server/schema.test.ts` — schema introspection: `deadlines` columns + `deadline_types` columns (DATA-01..04)
- [ ] `src/server/seed.test.ts` — 9 types seeded, idempotent re-seed (DATA-05)
- [ ] `src/server/tz.test.ts` — process.env.TZ assertion (DATA-06)
- [ ] `src/server/api.test.ts` — Hono `app.request('/api/deadlines', { method: 'POST', ... })` POST + GET roundtrip (CRUD-01, CRUD-02)
- [ ] `src/server/cors.test.ts` — disallowed origin returns no CORS headers; allowed origin returns them (SAFE-08)
- [ ] `src/server/user-middleware.test.ts` — handler can `c.get('user')` and gets `'local'` (SAFE-10)
- [ ] `src/server/hooks.test.ts` — `workers/wallpaper.ts`, `workers/email.ts`, `scripts/wallpaper-set.ps1` exist (HOOK-02/03)
- [ ] `src/server/mutation-hook.test.ts` — `createDeadline` calls `onMutation()` with new row payload (HOOK-04)
- [ ] `src/client/DeadlineForm.test.tsx` — form fields carry `autocomplete="off"` (CRUD-08)
- [ ] vitest install (per stack lockdown above)
- [ ] `cross-env` install (TZ portable on Windows)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Both `npm run dev` processes start and stay running | OPS-01 | Long-running spawn; observed in terminal | Run `npm run dev`. Confirm `tsx watch` and `vite` start; open `http://127.0.0.1:5173`. |
| App data persists across browser refresh AND server restart | Phase Goal #2 | Multi-process behavior | After creating a deadline, refresh; then `Ctrl+C` server, `npm run dev` again, confirm row still in table. |
| Persistent error banner on server 500 — no auto-dismiss | SAFE-06, CRUD-02 | UI behavior over time | DevTools → throttle network to Offline → click Save → confirm banner appears, persists, has × dismiss. Restore network → submit → banner clears on success. |
| Server bound to `127.0.0.1:3747` only | SAFE-07 | OS-level verification | `netstat -tlnp \| grep 3747` shows `127.0.0.1:3747`, NOT `0.0.0.0:3747`. |
| Zero external network requests during 5 minutes of normal use | SAFE-09 | Observational | DevTools → Network → use the app for 5 minutes → no requests to non-`127.0.0.1` origins. |
| Startup log content | SAFE-04, SAFE-05, SAFE-07 | Observational | Terminal output of `npm run dev` contains: `pragmas: journal_mode=wal synchronous=1 foreign_keys=1 busy_timeout=5000`, `backup: data/backups/deadlines-YYYY-MM-DD.db`, `Server listening on http://127.0.0.1:3747`. |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 15s
- [ ] `nyquist_compliant: true` set in frontmatter (after planning is complete and all tests are mapped to tasks)

**Approval:** pending
