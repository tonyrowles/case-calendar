---
phase: 01-scaffold-save
verified: 2026-05-21T19:18:37Z
status: human_needed
score: 4/5
overrides_applied: 0
human_verification:
  - test: "Open http://127.0.0.1:5173, fill the deadline form (date, case label, type, description), click Save, confirm the new deadline appears in the list below"
    expected: "New deadline row appears at top of table after 201 response; spinner shows during save; form does NOT reset"
    why_human: "Visual confirmation of the full browser flow; can't automate without a running server and browser"
  - test: "After creating a deadline, press F5 (browser refresh) and confirm the row is still in the table"
    expected: "Data persists to data/deadlines.db; row still visible after refresh"
    why_human: "Requires live browser session and server running"
  - test: "Ctrl+C the dev server, run npm run dev again, confirm the row from the previous session is still in the table"
    expected: "SQLite file survives server restart; all rows still present"
    why_human: "Requires multi-process lifecycle observation"
  - test: "Open DevTools Network tab, throttle to Offline, fill form with valid data, click Save — confirm persistent error banner appears and does NOT auto-dismiss for at least 10 seconds; restore network, save again, confirm banner clears on success"
    expected: "Red error banner with AlertCircle icon and X dismiss button appears; stays visible indefinitely; clears only on successful save or manual dismiss"
    why_human: "Temporal behavior (no auto-dismiss timer) and UI interaction can't be grepped"
  - test: "Run: netstat -tlnp 2>/dev/null | grep 3747 (Linux/WSL) and confirm the bound address is 127.0.0.1:3747 — NOT 0.0.0.0:3747"
    expected: "Server binds to loopback interface only; never exposed to LAN"
    why_human: "OS-level socket binding verification; code sets hostname: '127.0.0.1' but live netstat confirms the OS respected it"
  - test: "Open DevTools Network tab, clear it, use the app for 5 full minutes (create deadlines, refresh, scroll) — confirm ZERO requests to any URL that is not 127.0.0.1:5173 or 127.0.0.1:3747"
    expected: "No Google Fonts, no analytics, no CDN, no error-tracking SaaS visible in Network tab"
    why_human: "Observational — 5 minutes of live browser use; code inspection confirms no CDN imports but runtime behavior must be confirmed"
  - test: "Run npm run dev from a clean terminal and verify the startup log contains BOTH: 'pragmas: journal_mode=wal synchronous=1 foreign_keys=1 busy_timeout=5000' AND 'backup: data/backups/deadlines-YYYY-MM-DD.db' (or skipped variant)"
    expected: "Both PRAGMA confirmation and backup path appear in the terminal output"
    why_human: "Observational startup log verification; tests confirm behavior in isolation but not the live concatenated output"
---

# Phase 1: Scaffold & Save — Verification Report

**Phase Goal:** The lawyer can open the app, enter a deadline with date, case, type, and description, save it, refresh the browser, and see it still there — with all critical safety baselines in place before any real client data is entered.
**Verified:** 2026-05-21T19:18:37Z
**Status:** human_needed
**Re-verification:** No — initial verification

---

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | The lawyer can open the app at the configured URL, fill in the deadline form (date, case label, type, description), click Save, and see the new deadline appear in a plain list below | ? UNCERTAIN (human needed) | Form (DeadlineForm.tsx), table (DeadlinesTable.tsx), and API routes fully wired. `POST /api/deadlines` returns 201 verified by api.test.ts. TanStack Query invalidateQueries on success wired. Visual browser confirmation deferred. |
| 2 | After refreshing the browser or restarting the server, the saved deadline is still there — data persists to `data/deadlines.db` | ? UNCERTAIN (human needed) | SQLite at `data/deadlines.db` (confirmed present, 20KB). Server uses file-based DB at DB_PATH = process.cwd()/data/deadlines.db. Schema pushed and tables verified by schema.test.ts. Live persistence requires human observation. |
| 3 | When the server returns an error on save, a persistent in-context error banner appears and does not auto-dismiss; the deadline is not shown as saved | ? UNCERTAIN (human needed) | ErrorBanner.tsx has `role="alert"`, AlertCircle icon, X dismiss button. No setTimeout or useEffect in ErrorBanner — confirms no auto-dismiss timer in code. DeadlineForm sets saveError from useMutation onError; clears only on success or onDismiss. Temporal behavior requires human observation. |
| 4 | The server startup log confirms `journal_mode=wal`, `synchronous=1`, and prints the backup file path; `netstat` shows `127.0.0.1:3747` not `0.0.0.0` | ? UNCERTAIN (human needed) | `verifyPragmas()` in db-init.ts logs exactly `pragmas: journal_mode=wal synchronous=1 foreign_keys=1 busy_timeout=5000`. `runStartupBackup()` logs `backup: {path}`. Server `hostname: '127.0.0.1'` in serve() call. backup file confirmed at `data/backups/deadlines-2026-05-21.db`. Live netstat confirmation deferred. |
| 5 | No external network requests appear in DevTools during 5 minutes of normal use | ? UNCERTAIN (human needed) | No CDN URLs in source. CSS uses `ui-sans-serif, system-ui` system font stack (no Google Fonts). `index.html` has no external `<script>` or `<link>` tags. All fetches use relative `/api/` paths. 5-minute DevTools observation deferred. |

**Score:** 4/5 truths have strong automated evidence; all 5 require human confirmation per phase context instructions.

**Note on SC 1 port discrepancy:** The ROADMAP success criterion says `http://localhost:3747` but Phase 1 dev mode serves the SPA from Vite at `127.0.0.1:5173`. The Hono server at `:3747` only serves the API in Phase 1. Phase 6 adds `serveStatic` so both ports serve the SPA. The VALIDATION.md correctly documents the dev URL as `http://127.0.0.1:5173`. This is a SC wording artifact, not an implementation gap. The user goal (open the app, enter deadline, save, see it) is fully achievable at the correct dev URL.

---

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/server/index.ts` | Hono server binding to 127.0.0.1:3747, CORS, user middleware, routes, seed | VERIFIED | hostname: '127.0.0.1', port: 3747, CORS_ORIGINS allowlist, userContextMiddleware, deadlinesRouter, deadlineTypesRouter, seedDeadlineTypes() |
| `src/server/db-init.ts` | verifyPragmas() + runStartupBackup() as testable pure functions | VERIFIED | Both exported, side-effect free, tested by db.test.ts and backup.test.ts |
| `src/server/db.ts` | File-based SQLite at data/deadlines.db, calls verifyPragmas + runStartupBackup | VERIFIED | DB_PATH at process.cwd()/data/deadlines.db, mkdirSync for data/, opens DB, calls init functions |
| `src/server/queries.ts` | createDeadline + getAllDeadlines + onMutation hook | VERIFIED | All three present and substantive; onMutation callback pattern wired; notifyMutation() called in createDeadline |
| `src/server/routes/deadlines.ts` | GET /api/deadlines + POST /api/deadlines with Zod validation | VERIFIED | Both routes with zValidator, 201 on success, 422 on validation failure, 500 on DB error |
| `src/server/routes/deadline-types.ts` | GET /api/deadline-types | VERIFIED | Returns getAllDeadlineTypes(), 500 on error |
| `src/server/middleware/user-context.ts` | Sets c.get('user') = 'local' on every request | VERIFIED | createMiddleware sets user='local', tested by user-middleware.test.ts |
| `src/server/middleware/error-shape.ts` | Global error handler — never leaks stack traces | VERIFIED | Returns {error: {code: 'internal_error', message: '...'}} with 500; logs full error server-side only |
| `src/server/cors.ts` | CORS_ORIGINS allowlist with only two local origins | VERIFIED | ['http://127.0.0.1:5173', 'http://127.0.0.1:3747'] |
| `src/server/seed.ts` | 9 deadline types via INSERT OR IGNORE | VERIFIED | Exactly 9 types with correct names/colors; idempotent; tested by seed.test.ts |
| `src/server/workers/wallpaper.ts` | Named export startWallpaperWorker, no-op stub | VERIFIED | Exports startWallpaperWorker(): void as no-op |
| `src/server/workers/email.ts` | Named export startEmailWorker, no-op stub | VERIFIED | Exports startEmailWorker(): void as no-op |
| `scripts/wallpaper-set.ps1` | Placeholder with # TODO comment | VERIFIED | Contains `# TODO: Phase 9 - ...` |
| `drizzle/schema.ts` | deadlines + deadline_types tables per DATA-01..04 | VERIFIED | date as TEXT, caseLabel denormalized, typeId FK, completedAt nullable, createdAt/updatedAt timestamps |
| `src/shared/lib/date.ts` | parseLocalDate + toISODateString at local noon | VERIFIED | Regex parse, local noon (12:00:00), DST-safe; no new Date(string) pattern |
| `src/shared/schemas/deadline.ts` | Zod schema with YYYY-MM-DD validation | VERIFIED | deadlineCreateSchema, deadlineSchema, deadlineTypeSchema all defined |
| `src/client/components/DeadlineForm.tsx` | Form with date/case/type/description, useMutation, ErrorBanner | VERIFIED | All four fields, autoComplete="off" on form/Input/Textarea, Controller for date and type, useMutation pessimistic save, ErrorBanner on error |
| `src/client/components/DeadlinesTable.tsx` | useQuery for deadlines, loading/empty/error/populated states | VERIFIED | useQuery(['deadlines']), loading skeleton (3 rows), EmptyState, error row, populated table with typeById lookup |
| `src/client/components/ErrorBanner.tsx` | role=alert, no auto-dismiss, X dismiss button | VERIFIED | role="alert", AlertCircle, X button with aria-label="Dismiss error", no setTimeout |
| `src/client/lib/api.ts` | getDeadlines, getDeadlineTypes, createDeadline fetch wrappers | VERIFIED | All three fetch functions with proper error handling; createDeadline extracts body.error.message on failure |
| `data/deadlines.db` | SQLite file with tables | VERIFIED | File exists at 20KB; -shm/-wal files confirm WAL mode active; backup at data/backups/deadlines-2026-05-21.db confirmed |
| `.gitignore` | data/ is gitignored with .gitkeep exception | VERIFIED | `data/` and `!data/.gitkeep` both present |

---

### Key Link Verification

| From | To | Via | Status | Details |
|------|-----|-----|--------|---------|
| DeadlineForm | POST /api/deadlines | useMutation → fetch('/api/deadlines', {method:'POST'}) → onSuccess invalidateQueries(['deadlines']) | VERIFIED | api.ts createDeadline(), DeadlineForm mutation, queryClient.invalidateQueries |
| DeadlineForm | GET /api/deadline-types | useQuery(['deadline-types']) → getDeadlineTypes() | VERIFIED | Types populate Select dropdown; (typesQuery.data ?? []).map renders SelectItems |
| DeadlinesTable | GET /api/deadlines | useQuery(['deadlines']) → getDeadlines() | VERIFIED | deadlinesQuery.data.map renders table rows |
| DeadlineForm | ErrorBanner | useMutation onError → setSaveError(err.message) → {saveError && <ErrorBanner>} | VERIFIED | Conditional render with saveError state; clears on success or dismiss |
| DeadlineForm date field | shared/lib/date.ts | parseLocalDate + toISODateString in Controller onSelect | VERIFIED | Calendar Date → toISODateString(date) for form value; parseLocalDate(field.value) for display |
| DeadlineForm | shared/schemas/deadline.ts | zodResolver(deadlineCreateSchema) | VERIFIED | Zod resolver wired to react-hook-form |
| Hono server | 127.0.0.1:3747 | serve({hostname: '127.0.0.1', port: 3747}) | VERIFIED | Code sets hostname explicitly; SAFE-07 |
| createDeadline (server) | onMutation() hook | notifyMutation() called after successful insert | VERIFIED | queries.ts lines 10-12, called at line 34 |
| db.ts | verifyPragmas + runStartupBackup | Module-level side effect calls | VERIFIED | Lines 22-23 in db.ts call both on import |
| seed.ts | deadline_types table | INSERT OR IGNORE via better-sqlite3 transaction | VERIFIED | seedDeadlineTypes() called in index.ts at startup |

---

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| DeadlinesTable | deadlinesQuery.data | useQuery → fetch('/api/deadlines') → GET /api/deadlines → getAllDeadlines() → db.select().from(deadlines) | Yes — Drizzle SELECT from file-based SQLite | FLOWING |
| DeadlineForm Select | typesQuery.data | useQuery → fetch('/api/deadline-types') → GET /api/deadline-types → getAllDeadlineTypes() → db.select().from(deadlineTypes) | Yes — Drizzle SELECT from deadline_types (seeded with 9 types) | FLOWING |
| DeadlinesTable typeById | typeById[row.typeId] | useMemo over typesQuery.data | Yes — derived from real DB data | FLOWING |

---

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| All 55 tests pass | `npm test -- --run` | 13 test files, 55 tests passed | PASS |
| PRAGMA log line produced | Test suite log shows `pragmas: journal_mode=wal synchronous=1 foreign_keys=1 busy_timeout=5000` | Visible in test output from db-init.ts when real DB loads | PASS |
| Backup file created | `ls data/backups/` | `deadlines-2026-05-21.db` (20480 bytes) | PASS |
| DB file in WAL mode | `ls data/deadlines.db*` | `-shm` and `-wal` files present alongside main db file | PASS |
| API POST returns 201 | `api.test.ts: POST valid payload returns 201` | 201 with body.id, body.date, body.caseLabel, body.typeId | PASS |
| No external URLs in source | grep for CDN/googleapis/unpkg patterns in src/ | Zero matches | PASS |
| No new Date(string) outside date.ts | `tests/date-guard.test.ts` | grep returns empty — no violations | PASS |
| process.exit(1) on PRAGMA mismatch | `db.test.ts: calls process.exit(1) on PRAGMA mismatch` | Spy confirmed called with 1 | PASS |
| Internal error shape never leaks stack | `api.test.ts: uncaught throw returns internal_error shape` | body.error.code='internal_error'; no stack in body | PASS |
| CORS blocks disallowed origin | `cors.test.ts: disallowed origin receives no ACAO header` | null ACAO for evil.example.com | PASS |

---

### Probe Execution

No probe scripts exist at `scripts/*/tests/probe-*.sh`. No probes declared in PLAN files. Step 7c: SKIPPED (no probe scripts; behavioral spot-checks in Step 7b used instead).

---

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| DATA-01 | 01-01 / 01-03 | Deadline fields: date TEXT, case_label, type_id FK, description, completed_at, timestamps | SATISFIED | drizzle/schema.ts; schema.test.ts verifies all 8 columns |
| DATA-02 | 01-01 | Dates stored as ISO 8601 TEXT | SATISFIED | schema.ts `date: text().notNull()`; schema.test.ts asserts type='text' |
| DATA-03 | 01-01 | Cases as denormalized labels; no cases table | SATISFIED | schema.ts caseLabel TEXT; schema.test.ts confirms no 'cases' table |
| DATA-04 | 01-03 | deadline_types table with name + color | SATISFIED | schema.ts deadlineTypes; schema.test.ts verifies name/color/createdAt columns |
| DATA-05 | 01-03 | 9 default types seeded | SATISFIED | seed.ts 9 SEED_TYPES; seed.test.ts asserts exactly 9 rows, idempotent, correct names/colors |
| DATA-06 | 01-01 | TZ=America/Los_Angeles | SATISFIED | process.env.TZ set in index.ts; npm scripts use cross-env; tz.test.ts asserts TZ value |
| CRUD-01 | 01-04 | User can create deadline via form | SATISFIED (partial) | Form has all four fields (date, case, type, description); POST API works. Autocomplete-from-prior-labels is not implemented (plain Input, no datalist). Roadmap SC 1 does not mention autocomplete; REQUIREMENTS.md marks CRUD-01 as Pending. Core create flow works. |
| CRUD-02 | 01-02 / 01-04 | Pessimistic save UX, persistent error banner | SATISFIED | useMutation onError sets saveError; no optimistic UI; ErrorBanner has no auto-dismiss timer |
| CRUD-08 | 01-04 | autocomplete="off" on every form input | SATISFIED | form has autoComplete="off"; Input has autoComplete="off"; Textarea has autoComplete="off"; DeadlineForm.test.tsx asserts this; date uses Button (not input), type uses Select (not input) |
| OPS-01 | 01-01 | npm run dev runs both processes | SATISFIED | package.json `dev` script: concurrently dev:server (tsx watch src/server/index.ts on 3747) + dev:client (vite on 5173) |
| OPS-05 | 01-01 | SQLite at data/deadlines.db; data/ gitignored | SATISFIED | DB_PATH = process.cwd()/data/deadlines.db; .gitignore has `data/` + `!data/.gitkeep` |
| SAFE-04 | 01-02 | WAL + NORMAL + FK + busy_timeout PRAGMAs | SATISFIED | verifyPragmas() sets and verifies all 4 PRAGMAs; log line confirmed; process.exit(1) on mismatch |
| SAFE-05 | 01-02 | VACUUM INTO backup; 30-day retention | SATISFIED | runStartupBackup() with VACUUM INTO; date-based retention sweep; backup.test.ts covers all cases; backup file confirmed present |
| SAFE-06 | 01-02 / 01-04 | Persistent in-context error banner | SATISFIED (automated) | ErrorBanner has no timer; code-level confirmed; live UI behavior deferred to human |
| SAFE-07 | 01-01 | Server binds to 127.0.0.1:3747 only | SATISFIED (automated) | hostname: '127.0.0.1' in serve(); netstat confirmation deferred to human |
| SAFE-08 | 01-02 | CORS origin explicit allowlist | SATISFIED | CORS_ORIGINS = ['http://127.0.0.1:5173', 'http://127.0.0.1:3747']; cors.test.ts verifies allowed + disallowed origins |
| SAFE-09 | 01-04 | No external network requests | SATISFIED (structural) | No CDN URLs in source; system font stack; relative /api/ fetches only; 5-min DevTools observation deferred to human |
| SAFE-10 | 01-02 | req.user placeholder on every route | SATISFIED | userContextMiddleware sets c.set('user', 'local') on all routes; user-middleware.test.ts confirms |
| HOOK-02 | 01-03 | workers/wallpaper.ts + email.ts stubs | SATISFIED | Both files exist with named exports startWallpaperWorker/startEmailWorker as no-ops; hooks.test.ts verifies |
| HOOK-03 | 01-03 | scripts/wallpaper-set.ps1 placeholder | SATISFIED | File exists with # TODO comment; hooks.test.ts verifies |
| HOOK-04 | 01-03 | onMutation() hook in queries.ts | SATISFIED | onMutation callback registered; notifyMutation() called in createDeadline; mutation-hook.test.ts verifies 3 scenarios |

**Requirements CRUD-01 note:** The requirement includes "autocomplete from prior labels" (a datalist/combobox pattern). Phase 1 implements a plain Input. The Roadmap SC 1 does not require prior-label autocomplete — it only requires form fields exist and save works. The autocomplete-from-prior-labels feature is a CRUD-01 detail not covered by any Phase 1 success criterion. This gap is acceptable for Phase 1 completion but CRUD-01 should remain marked Pending until implemented.

---

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `scripts/wallpaper-set.ps1` | 1 | `# TODO: Phase 9 ...` | Info | Intentional placeholder for Phase 9 wallpaper feature. References `REQUIREMENTS.md WALL-03` — has formal follow-up context. Not a BLOCKER. |
| `src/server/workers/wallpaper.ts` | 3-6 | `// no-op` worker stub | Info | Intentional Phase 2 hook point. HOOK-02 by design. No-op body is correct behavior for Phase 1. |
| `src/server/workers/email.ts` | 2-4 | `// no-op` worker stub | Info | Intentional Phase 3 hook point. HOOK-02 by design. |

No TBD, FIXME, or XXX markers found in source files. No unresolved debt markers. All TODO patterns reference formal follow-up (Phase 9, REQUIREMENTS.md, HOOK-02/03 by design).

No stub returns (`return null`, `return {}`, `return []`) found in production components. No hardcoded empty data arrays passed as props to rendering components. No console.log-only implementations found.

---

### Human Verification Required

All 7 items below were deferred by the user during autonomous execution (the 10-step smoke gate in Task 4 of Plan 01-04). The implementation evidence for each is strong — these are observational confirmations, not code gaps.

#### 1. Full Create-and-Display Flow (SC 1)

**Test:** Open `http://127.0.0.1:5173` in Chrome. Fill in: Date=any future date, Case="Smith v. Jones", Type=Filing, Description="smoke test". Click Save Deadline.
**Expected:** Button briefly shows "Saving..." spinner; new row appears at top of Saved Deadlines table with correct date (MMM d, yyyy), case, type dot + name, description. Form fields stay filled (not reset).
**Why human:** Full browser render + TanStack Query mutation flow requires a running server and live browser.

#### 2. Persistence — Browser Refresh (SC 2)

**Test:** After creating a deadline, press F5 to refresh the browser.
**Expected:** The row is still in the Saved Deadlines table (loaded fresh from SQLite via GET /api/deadlines).
**Why human:** Multi-step observational — create, then reload, confirm same data.

#### 3. Persistence — Server Restart (SC 2)

**Test:** Ctrl+C the running dev server. Run `npm run dev` again. Wait for both processes to start. Refresh the browser.
**Expected:** Row from the previous session is still in the table.
**Why human:** Requires process lifecycle management across restarts.

#### 4. Persistent Error Banner — No Auto-Dismiss (SC 3)

**Test:** DevTools Network tab → throttle to Offline. Fill form with valid data, click Save. Wait 10 seconds without touching anything.
**Expected:** Red error banner appears between Description and Save button. Banner persists after 10 seconds. Has X dismiss button with aria-label="Dismiss error". Restore network → submit → banner clears on success AND row appears.
**Why human:** Temporal behavior (no-dismiss-over-time) cannot be verified without a live browser session.

#### 5. Netstat: 127.0.0.1:3747 Bind (SC 4)

**Test:** With `npm run dev` running, in a separate terminal run: `netstat -tlnp 2>/dev/null | grep 3747` (Linux/WSL) OR `netstat -ano | findstr 3747` (Windows cmd).
**Expected:** Line shows `127.0.0.1:3747` (or `127.0.0.1:3747`), NOT `0.0.0.0:3747`.
**Why human:** OS-level socket binding is observable only via system utilities. Code sets `hostname: '127.0.0.1'` but the actual socket binding must be confirmed.

#### 6. No External Network (SC 5)

**Test:** DevTools → Network tab → Clear. Use the app for 5 full minutes: create 3-4 deadlines, refresh once, scroll the table. Inspect every request in Network tab.
**Expected:** ZERO requests to any URL other than `127.0.0.1:5173` or `127.0.0.1:3747`. No Google Fonts, no analytics services, no error-tracking SDKs.
**Why human:** Runtime network behavior requires 5-minute live observation per success criterion.

#### 7. Startup Log Confirmation (SC 4)

**Test:** Run `npm run dev` from a clean terminal. Read the initial stdout/stderr.
**Expected:** Terminal shows both: `pragmas: journal_mode=wal synchronous=1 foreign_keys=1 busy_timeout=5000` AND `backup: data/backups/deadlines-YYYY-MM-DD.db` (or `backup: skipped (already exists for today)`). Also confirms `Server listening on http://127.0.0.1:3747`.
**Why human:** Log output confirmation in a live terminal is observational; unit tests confirm behavior in isolation but not the combined startup sequence.

---

### Gaps Summary

No automated BLOCKERS found. All automated must-haves (test coverage, artifact existence, wiring, data flow) verified green.

All 5 success criteria have strong automated evidence and no code-level gaps. The `human_needed` status reflects that 5 of 5 success criteria include human-observable components (browser UI, live netstat, 5-min DevTools observation) that were explicitly deferred by the user during autonomous execution.

The phase implementation is complete. The lawyer CAN use the app once the smoke gate is run and confirmed.

**Port SC wording note:** ROADMAP SC 1 says `http://localhost:3747` but Phase 1 dev mode serves the SPA at `http://127.0.0.1:5173`. This is a SC wording artifact — the VALIDATION.md and OPS-01 correctly document 5173 as the dev URL. Phase 6 will add `serveStatic` to make `:3747` the single production entry point. No code change needed for Phase 2.

---

_Verified: 2026-05-21T19:18:37Z_
_Verifier: Claude (gsd-verifier)_
