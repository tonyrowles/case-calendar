---
phase: 01-scaffold-save
reviewed: 2026-05-21T00:00:00Z
depth: deep
files_reviewed: 22
files_reviewed_list:
  - src/server/db.ts
  - src/server/db-init.ts
  - src/server/index.ts
  - src/server/cors.ts
  - src/server/middleware/user-context.ts
  - src/server/middleware/error-shape.ts
  - src/server/routes/deadlines.ts
  - src/server/routes/deadline-types.ts
  - src/server/queries.ts
  - src/server/seed.ts
  - src/server/logger.ts
  - src/server/workers/wallpaper.ts
  - src/server/workers/email.ts
  - src/shared/schemas/deadline.ts
  - src/shared/lib/date.ts
  - src/client/components/DeadlineForm.tsx
  - src/client/components/DeadlinesTable.tsx
  - src/client/components/ErrorBanner.tsx
  - src/client/components/EmptyState.tsx
  - src/client/App.tsx
  - src/client/main.tsx
  - drizzle/schema.ts
  - package.json
  - vite.config.ts
  - vitest.config.ts
  - drizzle.config.ts
  - tests/date-guard.test.ts
  - src/server/api.test.ts
  - src/server/backup.test.ts
  - src/server/db.test.ts
  - src/server/mutation-hook.test.ts
  - src/server/schema.test.ts
  - src/server/seed.test.ts
findings:
  critical: 2
  warning: 5
  info: 3
  total: 10
status: resolved
resolved_at: 2026-05-21
resolved_commits:
  CR-01: 5334fe1  # isolate test DB to prevent prod data wipe
  CR-02: b257ebc  # gate save button on mutation.isPending; reset form on success
  WR-01: b6d9c23  # harden server safety baselines
  WR-02: b257ebc  # form reset on success (same commit as CR-02)
  WR-03: b6d9c23  # CORS localhost variants
  WR-04: b6d9c23  # log errors in catch blocks
  WR-05: b6d9c23  # updatedAt trigger
  IN-01: 6684379  # remove duplicate DST test
  IN-02: deferred  # date-fns v4 vs CLAUDE.md v3 — no functional impact; update CLAUDE.md separately
  IN-03: 43b237a  # types-query error handling
---

# Phase 01: Code Review Report

**Reviewed:** 2026-05-21
**Depth:** deep
**Files Reviewed:** 22 source files + 8 test files
**Status:** issues_found

## Summary

Phase 1 delivers a well-structured scaffold that hits most of its safety targets: PRAGMA verification compares `synchronous` as integer 1 (not string 'NORMAL'), the VACUUM INTO backup correctly guards same-day re-runs with `fs.existsSync`, the server binds exclusively to 127.0.0.1, CORS is a hardcoded allowlist with no wildcard, the error handler never leaks stack traces, and all date parsing is routed through the shared `date.ts` utility. The 55 automated tests pass and the critical SAFE-03/04/05/07/08 requirements are met.

Two blockers require fixes before real case data is committed: the test suite opens the production database with no isolation, so `npm test` will delete every row in `deadlines` and `deadline_types`; and the Save button uses the wrong loading-state signal, allowing rapid double-clicks to create duplicate deadlines. Three warnings address operationally significant gaps, and three info items cover minor code quality issues.

## Critical Issues

### CR-01: Test suite destroys production data — no DB isolation

**File:** `src/server/db.ts:12` / `src/server/api.test.ts:14-15` / `src/server/mutation-hook.test.ts:12-13`

**Issue:** `db.ts` opens `data/deadlines.db` unconditionally — no `VITEST` or `NODE_ENV` branch switches the path to a test database. Three test files (`api.test.ts`, `mutation-hook.test.ts`, `schema.test.ts`) import the live `sqlite` connection. `api.test.ts` and `mutation-hook.test.ts` each call `DELETE FROM deadlines` and `DELETE FROM deadline_types` in `beforeEach`. Any lawyer who has seeded real deadlines and runs `npm test` will silently lose all their data. `schema.test.ts` only reads via PRAGMA so is safe, but the two DELETE-using suites are not.

The server correctly skips HTTP binding when `VITEST=true` (line 38 of `index.ts`), but the DB module has no equivalent guard.

**Fix:** Switch the DB path based on the `VITEST` env variable in `db.ts`:

```typescript
// src/server/db.ts
const DB_PATH = process.env.VITEST === 'true'
  ? path.join(process.cwd(), 'data', 'deadlines-test.db')
  : path.join(process.cwd(), 'data', 'deadlines.db')
```

Alternatively, accept the DB path as an environment variable (`DATABASE_URL`) and default to `data/deadlines.db`. The test scripts already set `VITEST=true` implicitly through the Vitest runner. This ensures `npm test` operates on `deadlines-test.db`, never the production file.

---

### CR-02: Save button re-enables before POST completes — duplicate deadline risk

**File:** `src/client/components/DeadlineForm.tsx:68-69` / `DeadlineForm.tsx:224`

**Issue:** `onSubmit` calls `mutation.mutate(data)`, which is fire-and-forget. `react-hook-form`'s `isSubmitting` flag is `true` only while `handleSubmit` executes synchronously — it becomes `false` the instant `onSubmit()` returns, which is before any network response arrives. The Save button's `disabled={isSubmitting}` guard therefore drops while the POST is still in flight. A user can click Save a second time and create a duplicate deadline.

For a legal deadline tracker, duplicate entries for the same deadline are a silent data integrity hazard (a lawyer might delete one copy assuming both are gone).

```tsx
// Current (broken):
function onSubmit(data: DeadlineCreate) {
  mutation.mutate(data)              // fire-and-forget; isSubmitting = false immediately
}
// ...
<Button type="submit" disabled={isSubmitting} ...>
```

**Fix:** Use `mutation.isPending` (TanStack Query v5 API) instead of `isSubmitting`:

```tsx
// src/client/components/DeadlineForm.tsx

const isPending = mutation.isPending

// ...
<Button
  type="submit"
  disabled={isPending}
  aria-busy={isPending}
  aria-label={isPending ? 'Saving deadline' : undefined}
  className="w-full min-h-[44px]"
>
  {isPending ? (
    <>
      <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden="true" />
      Saving…
    </>
  ) : (
    'Save Deadline'
  )}
</Button>
```

Also change `onSubmit` to call `mutation.mutateAsync` and make it `async` so that if you ever need `isSubmitting` for other reasons, it stays accurate:

```tsx
async function onSubmit(data: DeadlineCreate) {
  await mutation.mutateAsync(data)
}
```

---

## Warnings

### WR-01: VACUUM INTO path injection if install directory contains a single quote

**File:** `src/server/db-init.ts:57`

**Issue:** The backup path is assembled via string interpolation and executed as raw SQL:

```typescript
sqlite.exec(`VACUUM INTO '${backupFile}'`)
```

`backupFile` is derived from `process.cwd()` plus a date string. If the project is installed in a directory whose path contains a single quote — e.g., `C:\Users\O'Brien\Documents\case-calendar` on Windows — the SQL becomes syntactically invalid: `VACUUM INTO 'C:\Users\O'Brien\...'`. SQLite will throw a parse error and the server will crash at startup before serving any requests.

VACUUM INTO does not support parameterized statements (it is DDL), so the fix is to escape the path:

**Fix:**
```typescript
// src/server/db-init.ts
const escapedPath = backupFile.replace(/'/g, "''")  // SQLite string literal escaping
sqlite.exec(`VACUUM INTO '${escapedPath}'`)
```

---

### WR-02: Form does not reset after successful submission

**File:** `src/client/components/DeadlineForm.tsx:59-62`

**Issue:** The `onSuccess` handler only clears the error banner and invalidates the query cache:

```typescript
onSuccess: () => {
  setSaveError(null)
  queryClient.invalidateQueries({ queryKey: ['deadlines'] })
},
```

After a successful save the form retains all entered values (date, case label, type, description). The user must manually clear each field before entering the next deadline. For a tool designed for fast deadline entry, this is a significant friction point. More seriously, a user who misreads the table update as a failure might edit and resubmit the same data, creating a duplicate.

**Fix:** Call `reset()` from `useForm` in `onSuccess`:

```typescript
const { register, handleSubmit, control, reset, formState: { errors } } = useForm<DeadlineCreate>({...})

// ...
onSuccess: () => {
  setSaveError(null)
  reset()
  queryClient.invalidateQueries({ queryKey: ['deadlines'] })
},
```

---

### WR-03: CORS allowlist missing `http://localhost:5173` — dev server unreachable via localhost

**File:** `src/server/cors.ts:1-4`

**Issue:** The CORS allowlist contains only `http://127.0.0.1:5173`. The Vite dev server binds to `host: '127.0.0.1'`, so when the browser loads the app at `http://127.0.0.1:5173` the Origin header matches and XHR/fetch succeed. However, if the user opens `http://localhost:5173` in their browser — the most natural URL to type — the browser sends `Origin: http://localhost:5173`, which is not in the allowlist. All API calls will fail with CORS errors, producing a blank table and form submit failures with no clear error message.

`localhost` and `127.0.0.1` are semantically identical on every OS but browsers treat them as distinct origins for CORS purposes.

**Fix:** Add the localhost variant to the allowlist:

```typescript
// src/server/cors.ts
export const CORS_ORIGINS = [
  'http://127.0.0.1:5173',  // Vite dev server (accessed via IP)
  'http://localhost:5173',   // Vite dev server (accessed via hostname) — same machine, different origin string
  'http://127.0.0.1:3747',  // Production self-serve
  'http://localhost:3747',   // Production self-serve (hostname variant)
]
```

---

### WR-04: `deadlinesRouter` — local route-level `try/catch` shadows the global error handler

**File:** `src/server/routes/deadlines.ts:11-16` and `32-37`

**Issue:** Both route handlers catch errors locally and return hardcoded error responses. This is intentional for control, but the local catch blocks swallow `_err` entirely without logging it:

```typescript
} catch (_err) {
  return c.json({ error: { code: 'db_error', message: 'Database read failed.' } }, 500)
}
```

The `_err` is discarded. When a SQLite error occurs (FK violation, locked DB, corrupted WAL), the DBA has no log entry to investigate. The global `onError` handler (which logs to pino) is bypassed by these local catches.

**Fix:** Log the error before returning the response in each catch block:

```typescript
// src/server/routes/deadlines.ts
import { logger } from '../logger.js'

} catch (err) {
  logger.error({ err }, 'GET /deadlines failed')
  return c.json({ error: { code: 'db_error', message: 'Database read failed.' } }, 500)
}
```

Apply the same fix to the POST handler and to `deadline-types.ts`.

---

### WR-05: `updatedAt` column has no UPDATE trigger — will always reflect `createdAt` after edits

**File:** `drizzle/schema.ts:19`

**Issue:** The `updatedAt` column uses `DEFAULT (CURRENT_TIMESTAMP)`. This default applies only on `INSERT`. When a deadline is updated (Phase 2+: edit deadline), `updatedAt` will never be refreshed unless the UPDATE statement explicitly includes `SET updatedAt = CURRENT_TIMESTAMP`. There is no SQLite trigger in the schema to do this automatically, and Drizzle ORM does not inject an automatic timestamp update.

This has no effect in Phase 1 (no UPDATE endpoint exists), but the column exists and is surfaced in the API response (`deadlineSchema.updatedAt`). Any Phase 2 code that adds an edit endpoint and forgets to include `updatedAt` in the SET clause will silently return stale timestamps.

**Fix:** Add a trigger in the Drizzle schema or in a raw SQL migration:

```typescript
// drizzle/schema.ts — add after deadlines table definition
export const deadlinesUpdatedAtTrigger = sql`
  CREATE TRIGGER IF NOT EXISTS set_deadlines_updated_at
  AFTER UPDATE ON deadlines
  FOR EACH ROW
  BEGIN
    UPDATE deadlines SET updatedAt = CURRENT_TIMESTAMP WHERE id = NEW.id;
  END
`
```

Or document in a code comment that every UPDATE query must include `updatedAt: sql\`CURRENT_TIMESTAMP\`` in the set clause.

---

## Info

### IN-01: Duplicate DST test cases in `date.test.ts`

**File:** `src/shared/lib/date.test.ts:26-33` and `39-46`

**Issue:** Two separate `it()` blocks both test `parseLocalDate('2026-03-08')` with the same assertions. The first is titled `'handles DST boundary correctly (2026-03-08 in America/Los_Angeles)'` (line 26) and the second `'DST forward boundary: 2026-03-08 (spring forward in America/Los_Angeles)'` (line 39). They are bit-for-bit identical in assertions. One of them should be removed.

**Fix:** Delete the duplicate block (lines 39-46). The fall-back test at line 48 for `2026-11-01` is distinct and correct.

---

### IN-02: `date-fns` version is `^4.2.1` — CLAUDE.md specifies `3.x`

**File:** `package.json:33`

**Issue:** The stack specification in CLAUDE.md lists `date-fns 3.x`. The installed version is `^4.2.1`. date-fns v4 dropped some deprecated APIs and changed the `format` token behavior for weekdays. The `format()` calls in `DeadlineForm.tsx` and `DeadlinesTable.tsx` use `'MMMM d, yyyy'` and `'MMM d, yyyy'` which are stable across v3 and v4. However, the mismatch between the documented stack and the installed version will cause confusion for future maintainers.

**Fix:** Either align `package.json` to `"date-fns": "^3.6.0"` to match the documented spec, or update CLAUDE.md to reflect that v4 is in use. No functional change is required — the specific format tokens used here behave identically in v3 and v4.

---

### IN-03: `typesQuery` fetch failure is silently ignored in `DeadlineForm`

**File:** `src/client/components/DeadlineForm.tsx:37-40` / `170`

**Issue:** If the `/api/deadline-types` request fails, `typesQuery.data` is `undefined`. The form falls back to an empty array (`typesQuery.data ?? []`), so the Type dropdown silently shows no options. The user cannot select a type and Zod validation will reject the form with a generic "One or more fields are invalid" message with no indication that the type list failed to load. There is no `typesQuery.isError` branch.

**Fix:** Add an error state to the type selector:

```tsx
{typesQuery.isError && (
  <p className="text-destructive text-xs">
    Could not load deadline types. Refresh the page.
  </p>
)}
```

And disable the submit button when types are unavailable:

```tsx
<Button
  type="submit"
  disabled={isPending || typesQuery.isError || typesQuery.isLoading}
  ...
>
```

---

_Reviewed: 2026-05-21_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: deep_
