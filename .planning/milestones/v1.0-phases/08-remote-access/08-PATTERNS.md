# Phase 8: Remote Access - Pattern Map

**Mapped:** 2026-05-23
**Files analyzed:** 8 modified files (0 new files)
**Analogs found:** 8 / 8 (all files are self-analogs — each file is its own closest match because it already exists and is being extended, not replaced)

---

## File Classification

| Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---------------|------|-----------|----------------|---------------|
| `src/server/cors.ts` | config/module | request-response | `src/server/cors.ts` (lines 1-28 — self) | exact |
| `src/server/cors.test.ts` | test | request-response | `src/server/cors.test.ts` lines 61-101 (production branch pattern) | exact |
| `src/server/middleware/user-context.ts` | middleware | request-response | `src/server/middleware/user-context.ts` (lines 1-10 — self) | exact |
| `src/server/user-middleware.test.ts` | test | request-response | `src/server/user-middleware.test.ts` lines 1-18 (self) | exact |
| `src/server/index.ts` | entrypoint | request-response | `src/server/index.ts` lines 89-100 (serve() callback — self) | exact |
| `src/server/api.test.ts` | test | request-response | `src/server/api.test.ts` lines 1-88 (GET endpoint test pattern) | exact |
| `docs/DEPLOYMENT.md` | documentation | — | `docs/DEPLOYMENT.md` lines 104-158 (Troubleshoot + SAFE sections) | structure-match |
| `README.md` | documentation | — | `README.md` lines 17-22 ("Self-host on Windows" subsection) | structure-match |

---

## Pattern Assignments

### `src/server/cors.ts` (config/module, request-response)

**Analog:** Self — `src/server/cors.ts` (full file, 28 lines)

**Current shape** (lines 1-28 — read entire file, reproduce in full):
```typescript
// SAFE-08: Phase 6 — CORS allowlist tightens in production to the single
// loopback-served origin. ...
const PROD_ORIGINS = ['http://127.0.0.1:3747'] as const

const DEV_ORIGINS = [
  'http://127.0.0.1:5173',  // Vite dev server via IP
  'http://localhost:5173',   // Vite dev server via hostname
  'http://127.0.0.1:3747',  // Production self-serve via IP
  'http://localhost:3747',   // Production self-serve via hostname (dev only)
] as const

export const CORS_ORIGINS: readonly string[] =
  process.env.NODE_ENV === 'production' ? PROD_ORIGINS : DEV_ORIGINS
```

**What changes:**
- `PROD_ORIGINS` changes from `const` (tuple literal) to a mutable `string[]` so `.push()` can append entries.
- Read `process.env.TAILSCALE_HOSTNAME?.trim() ?? ''` at module load (before the PROD_ORIGINS array is built).
- Conditionally push `http://${TAILSCALE_HOSTNAME}` and `https://${TAILSCALE_HOSTNAME}` when the value is non-empty.
- Add `export const TAILSCALE_CORS_HOSTNAME = TAILSCALE_HOSTNAME` for use in `index.ts` startup log.

**Concrete replacement pattern** (from 08-RESEARCH.md lines 476-493):
```typescript
const TAILSCALE_HOSTNAME = process.env.TAILSCALE_HOSTNAME?.trim() ?? ''

const PROD_ORIGINS: string[] = ['http://127.0.0.1:3747']
if (TAILSCALE_HOSTNAME) {
  PROD_ORIGINS.push(`http://${TAILSCALE_HOSTNAME}`)
  PROD_ORIGINS.push(`https://${TAILSCALE_HOSTNAME}`)
}

const DEV_ORIGINS = [
  'http://127.0.0.1:5173',
  'http://localhost:5173',
  'http://127.0.0.1:3747',
  'http://localhost:3747',
] as const

export const CORS_ORIGINS: readonly string[] =
  process.env.NODE_ENV === 'production' ? PROD_ORIGINS : DEV_ORIGINS

export const TAILSCALE_CORS_HOSTNAME = TAILSCALE_HOSTNAME
```

**Env-var read timing:** Module load only — consistent with existing `process.env.NODE_ENV` read on line 27 of the current file. Never read at request time.

**Type change note:** `PROD_ORIGINS` must change from `as const` (readonly tuple) to `string[]` so `.push()` is valid. `CORS_ORIGINS` retains `readonly string[]` signature — the type is unchanged from the consumer's perspective.

---

### `src/server/cors.test.ts` (test, request-response)

**Analog:** Self — `src/server/cors.test.ts` lines 61-101 (the `SAFE-08 (production)` describe block)

**Current production-branch test pattern** (lines 61-101):
```typescript
describe('SAFE-08 (production): CORS allowlist locked to loopback-served origin', () => {
  let prodOrigins: readonly string[]
  let prevNodeEnv: string | undefined

  beforeAll(async () => {
    prevNodeEnv = process.env.NODE_ENV
    process.env.NODE_ENV = 'production'

    vi.resetModules()
    const mod = await import('./cors.js')
    prodOrigins = mod.CORS_ORIGINS
  })

  afterAll(async () => {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = prevNodeEnv
    vi.resetModules()
  })

  it('production allowlist contains exactly one origin', () => {
    expect(prodOrigins).toHaveLength(1)
  })
  // ...
})
```

**Key pattern details:**
- `vi.resetModules()` + `await import('./cors.js')` inside `beforeAll` — this is the mandatory approach to re-evaluate module-level env var reads. Do not use dynamic import with query strings.
- `afterAll` restores both `process.env.NODE_ENV` and calls `vi.resetModules()` again to restore dev state for subsequent test files.
- Import from `'./cors.js'` (`.js` extension even in TypeScript source — this is the established project convention for ESM).

**What to add — three new `describe` blocks** (copy the `beforeAll`/`afterAll` shell from lines 61-80, then change the env var setup):

Block 1 — `TAILSCALE_HOSTNAME` set:
```typescript
describe('REMOTE-03: CORS extends with TAILSCALE_HOSTNAME set', () => {
  let prodOrigins: readonly string[]
  let prevNodeEnv: string | undefined
  let prevHostname: string | undefined

  beforeAll(async () => {
    prevNodeEnv = process.env.NODE_ENV
    prevHostname = process.env.TAILSCALE_HOSTNAME
    process.env.NODE_ENV = 'production'
    process.env.TAILSCALE_HOSTNAME = 'lawyer-laptop.tail-scale.ts.net'

    vi.resetModules()
    const mod = await import('./cors.js')
    prodOrigins = mod.CORS_ORIGINS
  })

  afterAll(async () => {
    process.env.NODE_ENV = prevNodeEnv
    if (prevHostname === undefined) delete process.env.TAILSCALE_HOSTNAME
    else process.env.TAILSCALE_HOSTNAME = prevHostname
    vi.resetModules()
  })

  it('includes http variant of TAILSCALE_HOSTNAME', () => {
    expect(prodOrigins).toContain('http://lawyer-laptop.tail-scale.ts.net')
  })
  it('includes https variant of TAILSCALE_HOSTNAME', () => {
    expect(prodOrigins).toContain('https://lawyer-laptop.tail-scale.ts.net')
  })
  it('still includes loopback origin', () => {
    expect(prodOrigins).toContain('http://127.0.0.1:3747')
  })
})
```

Block 2 — `TAILSCALE_HOSTNAME` empty string: same shell, set `process.env.TAILSCALE_HOSTNAME = ''`, assert `prodOrigins` has length 1 (unchanged).

Block 3 — `TAILSCALE_HOSTNAME` unset: same shell, `delete process.env.TAILSCALE_HOSTNAME`, assert length 1.

**Existing `SAFE-08 (production)` assertion to update:** The test on line 82 (`'production allowlist contains exactly one origin'`) asserts `toHaveLength(1)`. That describe block does NOT set `TAILSCALE_HOSTNAME`, so if a prior test leaks the env var, the count could be 3. The `afterAll` in each new block already calls `vi.resetModules()` and restores `process.env.TAILSCALE_HOSTNAME` — this prevents leakage. No change needed to the existing block as long as new blocks restore state correctly.

---

### `src/server/middleware/user-context.ts` (middleware, request-response)

**Analog:** Self — full file, lines 1-10

**Current shape** (lines 1-10):
```typescript
import { createMiddleware } from 'hono/factory'

export type AppVariables = { user: string }

export const userContextMiddleware = createMiddleware<{ Variables: AppVariables }>(
  async (c, next) => {
    c.set('user', 'local')  // SAFE-10: placeholder for Phase 8 auth
    await next()
  }
)
```

**What changes:** Replace the single `c.set('user', 'local')` line with header-reading logic. All other structure is preserved: same import, same exported type, same `createMiddleware` signature.

**Concrete replacement for the middleware body** (from 08-RESEARCH.md lines 207-221):
```typescript
export const userContextMiddleware = createMiddleware<{ Variables: AppVariables }>(
  async (c, next) => {
    const tailscaleLogin = c.req.header('Tailscale-User-Login')?.trim()
    c.set('user', tailscaleLogin || 'local')  // SAFE-10 + REMOTE-04
    await next()
  }
)
```

**Implementation notes:**
- `c.req.header('Tailscale-User-Login')` returns `string | undefined` — the `?.trim()` handles the undefined case.
- `tailscaleLogin || 'local'` treats both `undefined` and `''` (empty after trim) as absent — satisfies all three test cases (present, absent, empty-string).
- `c.req.header()` with a name argument is case-insensitive in Hono (verified per 08-RESEARCH.md lines 386-389).
- Update the inline comment: remove `// SAFE-10: placeholder for Phase 8 auth` (the placeholder comment no longer applies; this IS Phase 8 auth).

---

### `src/server/user-middleware.test.ts` (test, request-response)

**Analog:** Self — lines 1-18 (full file)

**Current shape** (lines 1-18):
```typescript
import { describe, it, expect } from 'vitest'
import { Hono } from 'hono'
import { userContextMiddleware, type AppVariables } from './middleware/user-context.js'

describe('SAFE-10: user context middleware', () => {
  it('c.get("user") returns "local" inside a handler', async () => {
    const app = new Hono<{ Variables: AppVariables }>()
    app.use('*', userContextMiddleware)
    app.get('/', (c) => {
      return c.json({ user: c.get('user') })
    })

    const res = await app.request('/')
    expect(res.status).toBe(200)
    const body = await res.json() as { user: string }
    expect(body.user).toBe('local')
  })
})
```

**Pattern:** `new Hono<{ Variables: AppVariables }>()` + `app.use('*', userContextMiddleware)` + `app.request('/', { headers: {...} })`. This construct is the established test pattern — copy it directly for each new test case.

**What to add:** Append a new `describe` block after the existing one. Do NOT modify the existing SAFE-10 describe block (the no-header → 'local' case is already covered there).

**New describe block to append:**
```typescript
describe('REMOTE-04: user context middleware — Tailscale identity', () => {
  it('Tailscale-User-Login header present → c.get("user") returns header value', async () => {
    const app = new Hono<{ Variables: AppVariables }>()
    app.use('*', userContextMiddleware)
    app.get('/', (c) => c.json({ user: c.get('user') }))

    const res = await app.request('/', {
      headers: { 'Tailscale-User-Login': 'lawyer@example.com' }
    })
    const body = await res.json() as { user: string }
    expect(body.user).toBe('lawyer@example.com')
  })

  it('Tailscale-User-Login header absent → c.get("user") returns "local"', async () => {
    const app = new Hono<{ Variables: AppVariables }>()
    app.use('*', userContextMiddleware)
    app.get('/', (c) => c.json({ user: c.get('user') }))

    const res = await app.request('/')
    const body = await res.json() as { user: string }
    expect(body.user).toBe('local')
  })

  it('empty-string Tailscale-User-Login header → c.get("user") falls back to "local"', async () => {
    const app = new Hono<{ Variables: AppVariables }>()
    app.use('*', userContextMiddleware)
    app.get('/', (c) => c.json({ user: c.get('user') }))

    const res = await app.request('/', {
      headers: { 'Tailscale-User-Login': '' }
    })
    const body = await res.json() as { user: string }
    expect(body.user).toBe('local')
  })
})
```

**No new imports needed** — `Hono`, `describe`, `it`, `expect`, `userContextMiddleware`, `AppVariables` are all already imported on lines 1-3.

---

### `src/server/index.ts` (entrypoint, request-response)

**Analog:** Self — lines 89-100 (`serve()` call and callback)

**Current serve() block** (lines 89-100):
```typescript
if (process.env.VITEST !== 'true') {
  serve(
    {
      fetch: app.fetch,
      hostname: '127.0.0.1',   // SAFE-07: never 0.0.0.0
      port: 3747,
    },
    (info) => {
      logger.info(`Server listening on http://${info.address}:${info.port}`)
    }
  )
}
```

**What changes — two additions:**

Addition 1: Import `TAILSCALE_CORS_HOSTNAME` from `'./cors.js'` at the top of the file, alongside the existing `CORS_ORIGINS` import (line 23):
```typescript
import { CORS_ORIGINS, TAILSCALE_CORS_HOSTNAME } from './cors.js'
```

Addition 2: Extend the `serve()` callback to log the Tailscale hostname when active:
```typescript
  (info) => {
    logger.info(`Server listening on http://${info.address}:${info.port}`)
    if (TAILSCALE_CORS_HOSTNAME) {
      logger.info(
        { hostname: TAILSCALE_CORS_HOSTNAME },
        'cors: tailscale origins allowed (http + https)'
      )
    }
  }
```

Addition 3: Mount `/api/identity` debug endpoint. Insert BEFORE the `app.route('/api', ...)` block (lines 40-42) but AFTER middleware registration (lines 31-37), so `userContextMiddleware` has already set `c.get('user')`:
```typescript
// REMOTE-04 debug: echoes resolved user identity — useful for verifying Tailscale header path
app.get('/api/identity', (c) => {
  return c.json({ user: c.get('user') })
})
```

**Route registration order matters:** In the current file, `app.route('/api', deadlinesRouter)` etc. follow middleware registration. The new `app.get('/api/identity', ...)` must be placed inline with the other route registrations — ideally first among `/api` routes so there is no shadowing risk.

---

### `src/server/api.test.ts` (test, request-response)

**Analog:** Self — lines 1-88; pattern for GET-only endpoint test is lines 37-50:
```typescript
it('GET /api/deadlines returns array containing inserted row', async () => {
  // ...
  const res = await app.request('/api/deadlines')
  expect(res.status).toBe(200)
  const body = await res.json() as unknown[]
  // ...
})
```

**What to add:** A new `describe` block for the `/api/identity` endpoint. No DB seeding needed (identity endpoint reads only `c.get('user')`, no DB access).

**New describe block to append:**
```typescript
describe('REMOTE-04: GET /api/identity', () => {
  it('returns 200 with { user: "local" } when no Tailscale header present', async () => {
    const res = await app.request('/api/identity')
    expect(res.status).toBe(200)
    const body = await res.json() as { user: string }
    expect(body.user).toBe('local')
  })

  it('returns the Tailscale-User-Login header value when present', async () => {
    const res = await app.request('/api/identity', {
      headers: { 'Tailscale-User-Login': 'lawyer@example.com' }
    })
    expect(res.status).toBe(200)
    const body = await res.json() as { user: string }
    expect(body.user).toBe('lawyer@example.com')
  })
})
```

**No new imports needed** — `app` (line 2), `describe`, `it`, `expect` (line 1) are already imported. `sqlite` import (line 3) is already present but unused by these new tests — leave it in place.

**No `beforeEach` needed** — the identity endpoint touches no DB tables, so `cleanTables()`/`seedOneType()` are irrelevant for this describe block.

---

### `docs/DEPLOYMENT.md` (documentation)

**Analog:** Self — existing section structure. The closest structural match is the "Troubleshoot" section (lines 104-123) which introduces a new top-level heading and contains subsections with PowerShell code blocks.

**Current document end** (lines 140-158 — SAFE Checklist section):
The document ends at line 159. The new section inserts BEFORE the "SAFE Checklist Summary" section (so the checklist stays last as a quick reference).

**Section to insert — "Remote Access via Tailscale"**

Insert between line 138 (end of Uninstall section) and line 140 (SAFE Checklist header). Mirror the structural pattern of the Troubleshoot section: top-level `##` heading, numbered prose steps, PowerShell code blocks, subsections for optional/troubleshooting topics.

Content requirements (from 08-CONTEXT.md lines 59-67, 115-117):
1. Prerequisites subsection: Tailscale installed on host + client devices on same tailnet.
2. Enable Tailscale Serve (single command, persists across reboots): `tailscale serve --bg http://127.0.0.1:3747`
3. Verify: `tailscale serve status` + visit `http://${tailnet-hostname}` from another tailnet device
4. Set NSSM env var via `nssm set CaseCalendar AppEnvironmentExtra` with the three variables (TZ, NODE_ENV, TAILSCALE_HOSTNAME).
5. Restart NSSM service: `nssm restart CaseCalendar`
6. Optional HTTPS subsection: `tailscale serve --bg --https=443 http://127.0.0.1:3747`
7. Troubleshooting subsection: CORS errors → confirm TAILSCALE_HOSTNAME matches exactly (no scheme, no port), restart service after env var change.
8. Warning: if Tailscale is later removed, restart service WITHOUT TAILSCALE_HOSTNAME env var.
9. Warning: Tailscale Serve may take up to 30 seconds after boot before it becomes reachable (tailscaled reconnect).
10. Explicit note: Hono server bind stays `127.0.0.1:3747` — Tailscale Serve is a proxy, the Hono bind NEVER changes (SAFE-07 preserved).

**NSSM env var syntax analog** (from `src/server/index.ts` + 08-RESEARCH.md lines 398-404):
```powershell
nssm set CaseCalendar AppEnvironmentExtra "TZ=America/Los_Angeles" "NODE_ENV=production" "TAILSCALE_HOSTNAME=lawyer-laptop.tail-scale.ts.net"
nssm restart CaseCalendar
```

---

### `README.md` (documentation)

**Analog:** Self — lines 17-22 ("Self-host on Windows" subsection). That subsection follows the pattern: one sentence of context + `See [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) for...`.

**Current "Self-host on Windows" block** (lines 17-22):
```markdown
## Self-host on Windows

Production deployment model: run `npm run build` once, then either `npm run start` for an ad-hoc foreground process or install as a persistent Windows service with NSSM for always-on operation.

See [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) for the cold-start Windows runbook — prerequisites, NSSM install, post-reboot verification, update procedure, and uninstall.

Stack at a glance: Node.js 22 LTS, Hono 4 + Vite 7 + React 19, SQLite via better-sqlite3, NSSM 2.24+.
```

**What to add:** A new `## Remote Access` subsection immediately after the "Self-host on Windows" section (after line 22, before the `---` separator on line 23). Copy the "one line + DEPLOYMENT.md link" pattern:

```markdown
## Remote Access

Access Case Calendar from your phone or travel laptop over a private Tailscale network.

See [docs/DEPLOYMENT.md — Remote Access via Tailscale](./docs/DEPLOYMENT.md#remote-access-via-tailscale) for the setup runbook.
```

**Heading anchor:** The DEPLOYMENT.md section heading will be `## Remote Access via Tailscale` — GitHub Markdown auto-generates the anchor `#remote-access-via-tailscale`.

---

## Shared Patterns

### Module-load env var reading
**Source:** `src/server/cors.ts` line 27 (`process.env.NODE_ENV === 'production'`)
**Apply to:** The `TAILSCALE_HOSTNAME` read in `cors.ts`
```typescript
// Read at module load — consistent with existing NODE_ENV pattern
const TAILSCALE_HOSTNAME = process.env.TAILSCALE_HOSTNAME?.trim() ?? ''
```
This pattern is established: env vars are read once when the module is first imported, not on each request. The `?.trim()` guards against whitespace-only values being treated as set.

### Pino structured logging
**Source:** `src/server/index.ts` line 97
```typescript
logger.info(`Server listening on http://${info.address}:${info.port}`)
```
**Apply to:** The startup log for `TAILSCALE_CORS_HOSTNAME` in `index.ts`. Use the two-arg form `logger.info({ key: value }, 'message')` for structured fields:
```typescript
logger.info({ hostname: TAILSCALE_CORS_HOSTNAME }, 'cors: tailscale origins allowed (http + https)')
```

### Vitest module cache reset
**Source:** `src/server/cors.test.ts` lines 69-73
```typescript
vi.resetModules()
const mod = await import('./cors.js')
prodOrigins = mod.CORS_ORIGINS
```
**Apply to:** All new `cors.test.ts` describe blocks that test env-var-driven module state. Each block must call `vi.resetModules()` in both `beforeAll` (before re-import) and `afterAll` (to restore dev state for subsequent test files).

### Hono direct app test construction
**Source:** `src/server/user-middleware.test.ts` lines 7-16
```typescript
const app = new Hono<{ Variables: AppVariables }>()
app.use('*', userContextMiddleware)
app.get('/', (c) => c.json({ user: c.get('user') }))
const res = await app.request('/', { headers: { ... } })
```
**Apply to:** All new `user-middleware.test.ts` cases. Construct a fresh `app` per `it()` block — this avoids state leakage between test cases and is the existing pattern.

### ESM `.js` extension on local imports
**Source:** `src/server/cors.test.ts` line 71, `src/server/user-middleware.test.ts` line 3
```typescript
await import('./cors.js')        // NOT './cors' or './cors.ts'
import { ... } from './middleware/user-context.js'
```
**Apply to:** Any new import added in `index.ts` or test files. All local imports use `.js` extension in TypeScript source (ESM convention established project-wide).

---

## No Analog Found

None — all 8 modified files already exist in the codebase and serve as their own analogs.

---

## Metadata

**Analog search scope:** `src/server/`, `src/server/middleware/`, `docs/`, project root
**Files read:** 9 (cors.ts, cors.test.ts, user-context.ts, user-middleware.test.ts, index.ts, api.test.ts, logger.ts, DEPLOYMENT.md, README.md)
**Pattern extraction date:** 2026-05-23
