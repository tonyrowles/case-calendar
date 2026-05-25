# Phase 8: Remote Access - Research

**Researched:** 2026-05-23
**Domain:** Tailscale Serve proxy, Hono CORS exact-match, NSSM env var syntax, Windows identity header middleware
**Confidence:** MEDIUM-HIGH (Tailscale docs verified; header injection behavior on owning-device path is partially documented)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- `TAILSCALE_HOSTNAME` env var (optional string, no scheme, no port) read at module load in `src/server/cors.ts`; appends `http://${value}` AND `https://${value}` to PROD_ORIGINS when non-empty
- Exact-string CORS match only — no wildcards, no prefix matching
- `Tailscale-User-Login` header read in `userContextMiddleware`; falls back to `'local'` when absent or empty (preserves SAFE-10)
- No header validation — Tailscale Serve handles spoofing prevention; app trusts the header on the loopback path
- New GET `/api/identity` debug endpoint returns `{ user: c.get('user') }` only
- `DEPLOYMENT.md` gains "Remote Access via Tailscale" section with `tailscale serve --bg http://127.0.0.1:3747`
- TLS optional — WireGuard tunnel is the encryption boundary; `--https=443` upgrade path documented but not required
- Hono server bind stays `127.0.0.1:3747` — never changes (SAFE-07 sacrosanct)

### Claude's Discretion

- Whether to add a startup log line announcing `TAILSCALE_HOSTNAME` is active (recommended yes — operability)
- Whether to allow CSV `TAILSCALE_HOSTNAME=host1,host2` (recommended NO — simple is correct; single hostname)
- Whether to add `/api/identity` debug endpoint (recommended yes — small, useful, GET-only)

### Deferred Ideas (OUT OF SCOPE)

- Per-user ACL enforcement (different tailnet users, different deadline subsets) — v3+
- App-layer read-only mode on phone — v3 if requested
- Mobile-optimized UI — out of v1/v2
- HTTPS via `tailscale cert` — documented as optional upgrade path only
- Tailscale-User-Profile-Pic header (avatar in UI) — no UI consumer
- WebSocket push for live updates across devices
- Audit log of which tailnet user made which mutation
- Tailscale Funnel (public internet exposure) — explicitly out; defeats privacy stance
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| REMOTE-01 | App reachable from phone and travel laptop via Tailscale Serve over the user's tailnet | Tailscale Serve with `--bg` flag persists across reboots; no app code change needed for reachability |
| REMOTE-02 | Tailscale Serve config documented; setup is a single `tailscale serve` command, no app code changes | CLI syntax verified; `--bg` and `--http` flags confirmed; verification via `tailscale serve status` |
| REMOTE-03 | CORS origin list updated to include Tailscale hostname | Hono `cors()` array uses `.includes()` exact-match; env-var-driven PROD_ORIGINS extension confirmed safe |
| REMOTE-04 | `req.user` optionally populated from a Tailscale identity header (no full auth UI) | `Tailscale-User-Login` confirmed as the correct header; `c.req.header()` is case-insensitive; fallback to `'local'` preserves SAFE-10 |
</phase_requirements>

---

## Summary

Phase 8 adds Tailscale remote access with minimal app code changes. The architecture relies on Tailscale Serve acting as a loopback-only reverse proxy: the Hono server's bind (`127.0.0.1:3747`) never changes. Remote clients reach the app via their tailnet hostname, which Tailscale Serve forwards to loopback. This means CORS must whitelist the tailnet origin so browsers on remote devices can make cross-origin API requests.

The two code changes are small: (1) `cors.ts` reads `TAILSCALE_HOSTNAME` at module load and appends `http://` and `https://` variants to `PROD_ORIGINS`; (2) `user-context.ts` reads `Tailscale-User-Login` header and falls back to `'local'`. Both changes are easily unit-tested with `vi.resetModules()` (already the pattern in `cors.test.ts`) and direct `Hono` test app construction (already the pattern in `user-middleware.test.ts`). No new packages are required.

The most important operational subtlety is that `tailscale serve --bg` stores the serve config in tailscaled's state and **automatically resumes after device reboots and tailscaled restarts** — it does NOT need to be re-run after each reboot. The DEPLOYMENT.md operator must know that the serve config survives reboot but NSSM service env vars do not propagate to tailscaled; each system is independent.

**Primary recommendation:** Implement exactly as locked in CONTEXT.md. No alternatives needed; the scope is deliberately minimal.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Tailscale Serve proxy | Network/OS layer (tailscaled) | — | Tailscale daemon manages TLS termination, identity headers, and routing; the app is unaware of this layer |
| CORS allowlist extension | API / Backend (`cors.ts`) | — | CORS headers are a server responsibility; the extension is an env-var-driven list expansion in existing module |
| Identity header reading | API / Backend (`user-context.ts` middleware) | — | Middleware layer reads Tailscale-injected headers before routes execute; fallback ensures backward compatibility |
| Debug identity endpoint | API / Backend (`/api/identity` route) | — | GET endpoint echoing `c.get('user')` — server state, not client state |
| Operator documentation | DEPLOYMENT.md | README.md link | Runbook update is a documentation task; README gets a one-liner pointing to the section |

---

## Standard Stack

### Core (no new packages required)

Phase 8 installs zero new npm packages. All capability is built on existing stack.

| Library | Current Version | Purpose in Phase 8 |
|---------|----------------|---------------------|
| hono | 4.12.22 [VERIFIED: npm registry] | `cors()` middleware with array origin; `c.req.header()` for identity header reading |
| `hono/factory` `createMiddleware` | same | `userContextMiddleware` extension — same pattern as existing code |

### External Dependency (not npm)

| Tool | Purpose | Install |
|------|---------|---------|
| Tailscale (Windows client) | Serve proxy daemon | User must install from tailscale.com — not npm |

**Installation:** None — no new npm packages.

---

## Package Legitimacy Audit

> No new npm packages are installed in Phase 8. This section is N/A.

**Packages removed due to slopcheck:** none
**Packages flagged as suspicious:** none

---

## Architecture Patterns

### System Architecture Diagram

```
[Phone/Travel Laptop Browser]
        |
        | (tailnet WireGuard — encrypted)
        v
[tailscaled on host Windows machine]
  Tailscale Serve listens on tailnet IP:443 or :80
  - Injects Tailscale-User-Login header
  - Strips incoming spoofed identity headers
  - Forwards to loopback
        |
        | http://127.0.0.1:3747 (SAFE-07 preserved)
        v
[Hono server]
  - cors() middleware: checks Origin vs PROD_ORIGINS
    (includes http://${TAILSCALE_HOSTNAME} + https://${TAILSCALE_HOSTNAME})
  - userContextMiddleware: reads Tailscale-User-Login header → c.set('user', email || 'local')
  - /api/identity: returns { user: c.get('user') }
  - All other existing routes unchanged
        |
        v
[SQLite via better-sqlite3]
```

Direct localhost access (no Tailscale path):
```
[Host Browser at http://127.0.0.1:3747]
  - Origin: http://127.0.0.1:3747 (already in PROD_ORIGINS — no CORS headers needed for same-origin)
  - No Tailscale-User-Login header present
  - userContextMiddleware falls back: c.set('user', 'local')
```

### Recommended Project Structure

No new directories. All changes are in-place modifications:

```
src/server/
├── cors.ts                     -- MODIFIED: read TAILSCALE_HOSTNAME, extend PROD_ORIGINS
├── cors.test.ts                -- MODIFIED: add env-var present/absent/empty test cases
├── middleware/
│   └── user-context.ts         -- MODIFIED: read Tailscale-User-Login header
├── user-middleware.test.ts     -- MODIFIED: add header-present/absent/empty cases
└── index.ts                    -- MODIFIED: startup log + mount /api/identity
docs/
└── DEPLOYMENT.md               -- MODIFIED: new "Remote Access via Tailscale" section
README.md                       -- MODIFIED: "Remote Access" subsection link
```

### Pattern 1: Env-var-driven PROD_ORIGINS extension

**What:** Read `TAILSCALE_HOSTNAME` at module load; conditionally append two entries to `PROD_ORIGINS` before freezing the `CORS_ORIGINS` export.

**When to use:** When a new trusted origin is known only at deploy time (not build time).

**Example:**
```typescript
// src/server/cors.ts (Phase 8 extension)
// Source: existing cors.ts pattern + locked CONTEXT.md decision

const TAILSCALE_HOSTNAME = process.env.TAILSCALE_HOSTNAME?.trim() ?? ''

// Base prod origins — always present
const BASE_PROD_ORIGINS = ['http://127.0.0.1:3747'] as const

// Extend with Tailscale origins if env var is set
const PROD_ORIGINS: string[] = [...BASE_PROD_ORIGINS]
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

// Exported for logging and testing
export const TAILSCALE_CORS_HOSTNAME = TAILSCALE_HOSTNAME
```

**Test approach:** Use `vi.resetModules()` + `process.env.TAILSCALE_HOSTNAME` mutation — identical to the production branch test already in `cors.test.ts`. Must reset `TAILSCALE_HOSTNAME` in `afterAll`.

### Pattern 2: Tailscale-User-Login header in middleware

**What:** `c.req.header('Tailscale-User-Login')` returns `string | undefined`. Treat undefined and empty string as absent → fall back to `'local'`.

**When to use:** Any request going through the Tailscale Serve path; requests from localhost bypass Tailscale so the header is absent.

**Example:**
```typescript
// src/server/middleware/user-context.ts (Phase 8 extension)
// Source: CONTEXT.md locked decision + Hono docs (c.req.header is case-insensitive)

import { createMiddleware } from 'hono/factory'

export type AppVariables = { user: string }

export const userContextMiddleware = createMiddleware<{ Variables: AppVariables }>(
  async (c, next) => {
    const tailscaleLogin = c.req.header('Tailscale-User-Login')?.trim()
    c.set('user', tailscaleLogin || 'local')  // SAFE-10 + REMOTE-04
    await next()
  }
)
```

**Test approach:** Construct a bare `new Hono()` app with the middleware (existing pattern in `user-middleware.test.ts`). Pass `Request` objects with and without the header via `app.request()`.

### Pattern 3: Startup log announcement

**What:** Emit a pino `logger.info` line at startup when `TAILSCALE_HOSTNAME` is set, so the operator knows the extended CORS allowlist is active.

**Example:**
```typescript
// src/server/index.ts — inside the serve() callback or just before it
// Source: existing logger pattern in index.ts

import { TAILSCALE_CORS_HOSTNAME } from './cors.js'

// ... existing serve() call ...
serve(
  { fetch: app.fetch, hostname: '127.0.0.1', port: 3747 },
  (info) => {
    logger.info(`Server listening on http://${info.address}:${info.port}`)
    if (TAILSCALE_CORS_HOSTNAME) {
      logger.info(
        { hostname: TAILSCALE_CORS_HOSTNAME },
        'cors: tailscale origins allowed (http + https)'
      )
    }
  }
)
```

### Pattern 4: /api/identity debug endpoint

**What:** GET endpoint returning the resolved user from context. Useful for operators to verify the Tailscale header path from a phone.

**Example:**
```typescript
// src/server/index.ts
app.get('/api/identity', (c) => {
  return c.json({ user: c.get('user') })
})
```

Mount this BEFORE the route-level routers but AFTER the middleware stack, so `userContextMiddleware` has already populated `c.get('user')`.

### Anti-Patterns to Avoid

- **Reading `TAILSCALE_HOSTNAME` at request time:** All env vars in this codebase are read at module load (established pattern). Reading at request time would allow race conditions if env vars changed and is inconsistent.
- **Using `c.req.header()` with no argument then indexing by key:** Returns lowercase-normalized keys. `c.req.header('Tailscale-User-Login')` with the name argument works case-insensitively and is the correct approach. [VERIFIED: github.com/honojs/hono issue #3416 — lowercase normalization confirmed]
- **Wildcard CORS origin:** `cors({ origin: '*' })` would neutralize SAFE-08. The exact-match array is locked.
- **Putting the /api/identity mount after `app.route('/api', ...)` calls:** Hono matches routes in registration order. Mount `/api/identity` before or inline with other `/api` routes to avoid potential shadowing (unlikely but safe practice).
- **Trusting `Tailscale-User-Login` on a non-loopback bind:** The no-validation decision is safe ONLY because the server binds `127.0.0.1` (SAFE-07). If the bind ever changes to `0.0.0.0`, this header becomes spoofable from the LAN.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| TLS certificate management | Manual cert generation/rotation | `tailscale serve --https=443` | Tailscale auto-provisions and renews Let's Encrypt certs tied to tailnet hostname — zero operator burden |
| Identity verification | JWT parsing, session cookies, custom auth | Trust `Tailscale-User-Login` on loopback path | Tailscale Serve strips incoming spoofed headers and injects verified ones; the WireGuard tunnel + loopback binding makes this safe |
| Multi-origin CORS matching | Custom regex or prefix matching | Hono `cors({ origin: [...array] })` with `.includes()` | Hono's exact-match is already correct; custom matchers introduce wildcard bugs |

**Key insight:** Tailscale handles the hard parts (encryption, identity, certificate management). The app code changes are purely mechanical wiring.

---

## Tailscale Serve Mechanics

### `--bg` Flag Persistence

`tailscale serve --bg http://127.0.0.1:3747` stores the serve config in tailscaled's persistent state. The official documentation states: "When you reboot the device or restart Tailscale from the command line using `tailscale down` and `tailscale up`, Serve automatically resumes sharing." [CITED: tailscale.com/kb/1312/serve]

This means:
- **After Windows reboot:** Tailscale starts as a Windows service (auto-start), reads its persisted serve config, and begins proxying — no manual re-run needed.
- **After `tailscale down`/`tailscale up`:** Serve config is restored automatically.
- **To disable:** Run `tailscale serve off` explicitly (or the inverse of the original command).

`tailscale serve status` shows the active proxy configuration and is the verification command for DEPLOYMENT.md.

### Exact CLI Syntax (verified against tailscale.com/docs/reference/tailscale-cli/serve)

```powershell
# Enable serve (run once, persists across reboots):
tailscale serve --bg http://127.0.0.1:3747

# Verify:
tailscale serve status

# Disable:
tailscale serve off

# Optional: HTTPS with auto-cert (tailnet must have HTTPS enabled):
tailscale serve --bg --https=443 http://127.0.0.1:3747
```

On Windows, run in an Administrator terminal (no `sudo` needed). [CITED: tailscale.com/kb/1313/serve-examples]

### Identity Headers Injected by Tailscale Serve

Tailscale Serve injects these headers on every proxied request: [CITED: tailscale.com/kb/1312/serve]

| Header | Content | Reliable? |
|--------|---------|-----------|
| `Tailscale-User-Login` | Requester's login email (e.g. `alice@example.com`) | YES — for human users |
| `Tailscale-User-Name` | Requester's display name | YES — for human users |
| `Tailscale-User-Profile-Pic` | Profile picture URL (if IdP provides one) | Conditional |

**Security behavior:** If Tailscale Serve finds any of these headers on an *incoming* client request, it **strips them** before forwarding, preventing spoofing. [CITED: tailscale.com/docs/features/tailscale-serve]

**Critical caveat — tagged devices:** Headers are NOT populated for traffic from tagged devices (non-person devices). In a single-user personal tailnet this is unlikely to matter, but document the behavior. [CITED: github.com/tailscale/tailscale/issues/11723]

### Device Owner Access — Header Injection Ambiguity

**[ASSUMED]** When the device owner accesses the Tailscale Serve URL (`http://their-machine.tail-scale.ts.net`) from a browser running on the *same machine*, the traffic goes through tailscaled's proxy and identity headers ARE injected (because the request traverses the Tailscale Serve path, not the direct loopback path). This is the expected behavior based on how Tailscale Serve works (all traffic flows through tailscaled), but the official docs do not explicitly address this scenario.

**What this means for the app:** The `'local'` fallback handles the direct-loopback path (browser at `http://127.0.0.1:3747`) where no proxy is involved. If the same user visits via their tailnet hostname on the same machine, they'd get their email as `user`. Both paths are correct.

### Origin Header Behavior Through Tailscale Serve

Tailscale Serve is a transparent HTTP reverse proxy. The browser sends an `Origin` header based on the URL in the address bar — e.g., `http://lawyer-laptop.tail-scale.ts.net`. Tailscale Serve passes this `Origin` header through to Hono unchanged. [ASSUMED: consistent with standard reverse proxy behavior; official docs do not address Origin specifically]

This means:
- Browser at `http://lawyer-laptop.tail-scale.ts.net` → Origin header = `http://lawyer-laptop.tail-scale.ts.net`
- This origin must be in `CORS_ORIGINS` for API requests to succeed
- The `TAILSCALE_HOSTNAME` env var adds exactly this value (both http and https variants)

### HTTP vs HTTPS — Browser Implications

Using `tailscale serve --bg http://127.0.0.1:3747` (HTTP, not HTTPS) over a tailnet:

**What works:** All standard HTTP requests, `fetch()`, `XMLHttpRequest`, cookies (without `Secure` flag), localStorage, all app functionality.

**What is restricted** on a non-`localhost` HTTP origin (browser secure context rules): [CITED: MDN Web Docs — Secure Contexts]
- `navigator.clipboard` (Clipboard API) — not available
- Service Workers — not available
- WebCrypto — not available
- `getUserMedia()` / camera/mic — not available

**Impact on Case Calendar:** Near zero. The app uses none of these APIs. It is a CRUD tool with `fetch()` calls. The HTTP path is safe for this use case.

**When to use `--https=443`:** If the user wants the HTTPS padlock in the browser, or if future phases add Service Workers (Phase 9 wallpaper does not; Phase 10 email digest does not). Document as an optional one-liner upgrade.

**Browser warning:** Browsers may show a "Not Secure" indicator on HTTP tailnet URLs. This is cosmetic for a private tailnet with WireGuard encryption. Tailscale's own documentation acknowledges this. [CITED: tailscale.com/kb/1153/enabling-https]

---

## Hono CORS Middleware — Verified Behavior

### Array Origin Matching

When `cors({ origin: [...array] })` receives a request, the middleware runs: [VERIFIED: github.com/honojs/hono source cors/index.ts]

```typescript
// Hono cors source (paraphrased):
return (origin: string) => (optsOrigin.includes(origin) ? origin : null)
```

- Exact string match via `Array.includes()`
- If matched: sets `Access-Control-Allow-Origin: <matched origin>` (not `*`)
- If not matched: no `Access-Control-Allow-Origin` header is set

This is what the existing `cors.test.ts` tests confirm: exact match returns the origin, non-match returns `null` header.

### c.req.header() Case Sensitivity

`c.req.header('Tailscale-User-Login')` is case-insensitive for the name argument — it will correctly retrieve the header regardless of how Tailscale sends it (which is mixed-case). [VERIFIED: github.com/honojs/hono issue #3416; hono.dev/docs/api/request]

Return type: `string | undefined`. If the header is absent, returns `undefined`.

---

## NSSM AppEnvironmentExtra Syntax

The existing `nssm-install.ps1` uses space-separated arguments: [VERIFIED: reading nssm-install.ps1 line 82]

```powershell
nssm set $ServiceName AppEnvironmentExtra "TZ=America/Los_Angeles" "NODE_ENV=production"
```

Each `KEY=VALUE` pair is a **separate quoted argument**. NSSM stores these as a `REG_MULTI_SZ` (newline-separated) in the registry. Adding `TAILSCALE_HOSTNAME` follows the same pattern:

```powershell
nssm set CaseCalendar AppEnvironmentExtra "TZ=America/Los_Angeles" "NODE_ENV=production" "TAILSCALE_HOSTNAME=lawyer-laptop.tail-scale.ts.net"
```

[CITED: nssm.cc/usage — each KEY=VALUE is a separate argument]

**Important:** After changing `AppEnvironmentExtra`, the service must be restarted for the new env var to take effect. The existing NSSM service reads env vars only at startup. Document this explicitly in DEPLOYMENT.md.

**Hostname format:** `TAILSCALE_HOSTNAME` must contain the hostname ONLY — no `http://` prefix, no port suffix, no trailing slash. Example: `lawyer-laptop.tail-scale.ts.net`. The code appends the scheme.

---

## Common Pitfalls

### Pitfall 1: Stale CORS allowlist after env var change without service restart

**What goes wrong:** Operator sets `TAILSCALE_HOSTNAME` via NSSM but forgets to restart the service. The old `CORS_ORIGINS` (without the tailscale origin) remains in memory. Remote browser requests get CORS errors.

**Why it happens:** `cors.ts` reads `process.env.TAILSCALE_HOSTNAME` at module load — changes to env vars in NSSM do not take effect until the process restarts.

**How to avoid:** DEPLOYMENT.md must explicitly state: "After setting or changing `TAILSCALE_HOSTNAME`, restart the NSSM service: `nssm restart CaseCalendar`."

**Warning signs:** CORS errors in browser console from the tailnet device; `Access-Control-Allow-Origin` header absent on API responses from the tailnet URL.

### Pitfall 2: Wrong TAILSCALE_HOSTNAME format

**What goes wrong:** Operator includes `http://` prefix, trailing slash, or port number (e.g. `http://hostname.ts.net:443`). The CORS check gets `http://http://hostname.ts.net:443` which never matches.

**Why it happens:** `cors.ts` unconditionally prepends `http://` and `https://`.

**How to avoid:** DEPLOYMENT.md must be explicit: "Set to the hostname ONLY — no `http://` prefix, no port, no slash. Example: `lawyer-laptop.tail-scale.ts.net`."

**Warning signs:** CORS errors even after service restart with `TAILSCALE_HOSTNAME` set.

### Pitfall 3: Tailscale Serve race with tailscaled on reboot

**What goes wrong:** The `--bg` serve config is stored in tailscaled state, but tailscaled needs to fully start before serving. If the user checks immediately after reboot before Tailscale has reconnected to the control plane, reachability may not be instant.

**Why it happens:** Tailscale must reconnect the WireGuard tunnel and validate the node key before serve proxying works. This takes 5-30 seconds on reboot depending on network availability.

**How to avoid:** Document in DEPLOYMENT.md: "Tailscale Serve may take up to 30 seconds after boot to become reachable as tailscaled reconnects to the tailnet. The NSSM service starts independently and is available on loopback immediately."

**Warning signs:** Phone can't reach the app right after host reboot but can 30 seconds later.

### Pitfall 4: Header absent when accessing via direct loopback (not Tailscale path)

**What goes wrong:** Browser on the host machine goes to `http://127.0.0.1:3747` directly (bypassing Tailscale Serve). No `Tailscale-User-Login` header. If the middleware requires the header, this breaks.

**Why it happens:** Direct loopback access never passes through tailscaled's proxy.

**How to avoid:** The locked decision correctly handles this: fall back to `'local'` when header is absent or empty. This is the primary local-access path and must always work.

**Warning signs:** This is not a bug if `'local'` fallback is implemented — it's expected behavior.

### Pitfall 5: `/api/identity` exposes sensitive info

**What goes wrong:** `/api/identity` leaks the user's login email to any origin that can make a cross-origin request.

**Why this is contained:** The CORS allowlist already limits which origins get `Access-Control-Allow-Origin`. An origin NOT in the allowlist will get the response body but the browser will block JS from reading it (standard CORS behavior). The data exposed (`{ user: "email@example.com" }`) is low-sensitivity — it's the tailnet user's own identity.

**How to avoid:** The endpoint is fine as-is. Document it as a debug endpoint. If the user later hardens the app, they can delete it.

---

## Code Examples

### Extending cors.ts with TAILSCALE_HOSTNAME

```typescript
// Source: Locked decision in 08-CONTEXT.md + existing cors.ts pattern
// [VERIFIED: matches existing module-load-time env var pattern in codebase]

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

export const TAILSCALE_CORS_HOSTNAME = TAILSCALE_HOSTNAME  // for index.ts log
```

### Test pattern for TAILSCALE_HOSTNAME in cors.test.ts

```typescript
// Source: existing cors.test.ts describe('SAFE-08 (production)...) pattern

describe('REMOTE-03: CORS extends with TAILSCALE_HOSTNAME', () => {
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

describe('REMOTE-03: CORS unchanged when TAILSCALE_HOSTNAME empty', () => {
  // ... similar structure, set TAILSCALE_HOSTNAME='' → expect length 1
})

describe('REMOTE-03: CORS unchanged when TAILSCALE_HOSTNAME unset', () => {
  // ... similar structure, delete process.env.TAILSCALE_HOSTNAME → expect length 1
})
```

### Middleware test pattern for Tailscale-User-Login

```typescript
// Source: existing user-middleware.test.ts pattern — direct Hono app construction

describe('REMOTE-04: user context middleware — Tailscale identity', () => {
  it('header present → c.get("user") returns header value', async () => {
    const app = new Hono<{ Variables: AppVariables }>()
    app.use('*', userContextMiddleware)
    app.get('/', (c) => c.json({ user: c.get('user') }))

    const res = await app.request('/', {
      headers: { 'Tailscale-User-Login': 'lawyer@example.com' }
    })
    const body = await res.json() as { user: string }
    expect(body.user).toBe('lawyer@example.com')
  })

  it('header absent → c.get("user") returns "local"', async () => {
    const app = new Hono<{ Variables: AppVariables }>()
    app.use('*', userContextMiddleware)
    app.get('/', (c) => c.json({ user: c.get('user') }))

    const res = await app.request('/')
    const body = await res.json() as { user: string }
    expect(body.user).toBe('local')
  })

  it('empty-string header → c.get("user") falls back to "local"', async () => {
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

---

## Threat Model

### New Attack Surface Analysis

Phase 8 introduces one new trust boundary: remote devices on the tailnet can reach the app. The trust model analysis:

| Threat | Severity | Mitigated By |
|--------|---------|--------------|
| Malicious tailnet device spoofing `Tailscale-User-Login` header | LOW (single-user tailnet) | Tailscale Serve strips incoming identity headers before forwarding (CITED: Tailscale docs); header injection is only possible from another process on the same host machine (`127.0.0.1`) |
| A compromised tailnet device reading all deadlines | ACCEPTED (single-user) | Any device on the tailnet can already reach the app; this matches the intended use case. Per-device ACLs are deferred to v3 |
| CORS bypass via header crafting | NOT POSSIBLE | Browser CORS is enforced client-side; CORS headers on the response don't prevent direct `curl`/non-browser access, which was already true before Phase 8 |
| DNS rebinding attack | LOW | Hono binds `127.0.0.1` (SAFE-07); DNS rebinding attacks target services on `0.0.0.0`. Additionally, Tailscale's docs note this risk specifically for HTTP tailnet services but it requires a compromised tailnet device |
| Tailscale Funnel (public exposure) | OUT OF SCOPE | Locked out in CONTEXT.md deferred items; use `tailscale serve` not `tailscale funnel` |

**Bottom line:** The single-user tailnet is a trusted network. The `127.0.0.1` bind (SAFE-07) remains the primary security boundary. Adding a trusted remote peer (phone, travel laptop) does not materially expand the attack surface beyond "another trusted device on the same private network."

---

## State of the Art

| Old Approach | Current Approach | Notes |
|--------------|------------------|-------|
| Self-hosted VPN (WireGuard manual config) | Tailscale (managed WireGuard) | Tailscale handles key exchange, routing, NAT traversal — zero manual config |
| Custom auth middleware | Tailscale identity headers | Tailscale handles authentication at the network layer; app reads the result |
| Self-signed certs + cert pinning | `tailscale serve --https=443` with Let's Encrypt | Tailscale auto-renews certs tied to tailnet DNS |

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | When the device owner accesses via their tailnet hostname from the same machine, Tailscale Serve injects identity headers (just like a remote device would) | Tailscale Serve Mechanics | Low — the `'local'` fallback handles the no-header case anyway. The only risk is the `/api/identity` endpoint returns `'local'` when the user expected their email. Not a correctness issue. |
| A2 | Tailscale Serve passes the browser's `Origin` header through unchanged to Hono | Architecture Patterns / CORS | Medium — if Tailscale rewrites the Origin header, CORS would fail on the tailnet. Mitigation: document in DEPLOYMENT.md that CORS errors after correct env var setup may indicate Origin header rewriting; advise `tailscale serve status` and checking browser dev tools. |
| A3 | `tailscale serve --bg http://127.0.0.1:3747` (without `--http=` explicit flag) starts an HTTP server, not HTTPS | Tailscale Serve Mechanics | Low — the CLI reference shows the bare-target form accepts a localhost URL as the proxy target and defaults to HTTP expose; `--https` is explicit. If wrong, the command fails visibly. |

---

## Open Questions (RESOLVED)

> Both questions below are noted for operator awareness but do not gate any plan deliverable — both have mitigations baked into the plans.



1. **Does Tailscale Serve inject identity headers when the device owner visits their own tailnet hostname from the same machine?**
   - What we know: Headers are injected for remote tailnet users. Direct loopback (`127.0.0.1:3747`) bypasses Tailscale entirely.
   - What's unclear: The "same machine via tailnet hostname" path. Traffic goes through tailscaled even locally when using the tailnet hostname.
   - Recommendation: The `'local'` fallback handles both cases correctly regardless. Document in DEPLOYMENT.md that `/api/identity` can be used to verify the actual behavior.

2. **Does `tailscale serve --bg http://127.0.0.1:3747` (HTTP target) expose HTTP or HTTPS on the tailnet?**
   - What we know: `--http=<port>` exposes HTTP; `--https=<port>` exposes HTTPS with auto-cert.
   - What's unclear: What port does the bare form `tailscale serve --bg http://127.0.0.1:3747` expose — does it default to 80 (HTTP) or 443 (HTTPS)?
   - Recommendation: `tailscale serve status` after running the command reveals the exposed URL. DEPLOYMENT.md should instruct the operator to run `tailscale serve status` immediately after setup to confirm the exposed URL and copy it into `TAILSCALE_HOSTNAME`.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Tailscale client | REMOTE-01/02 | Unknown — user must install | Latest (1.78+ as of late 2025) | None — required for remote access |
| Node.js 22 | All server code | Assumed installed (Phase 6 deployed) | v22.x | — |
| NSSM | OPS service env vars | Assumed installed (Phase 6 deployed) | 2.24+ | `cross-env` in npm scripts |
| Hono 4.12.22 | CORS + middleware | Already installed [VERIFIED: npm registry + package.json] | 4.12.22 | — |

**Missing dependencies with no fallback:**
- Tailscale client must be installed on the host machine before Phase 8 is functional. This is a user prerequisite, not an npm task.

**Missing dependencies with fallback:**
- None.

---

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Vitest 4.1.7 |
| Config file | `vitest.config.ts` |
| Quick run command | `cross-env TZ=America/Los_Angeles npm test -- --testPathPattern='cors\|user-middleware'` |
| Full suite command | `cross-env TZ=America/Los_Angeles npm test` |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| REMOTE-03 | `TAILSCALE_HOSTNAME` set → http+https origins in CORS_ORIGINS | unit | `npm test -- src/server/cors.test.ts` | Already exists — extend |
| REMOTE-03 | `TAILSCALE_HOSTNAME` empty → no change to CORS_ORIGINS | unit | `npm test -- src/server/cors.test.ts` | Already exists — extend |
| REMOTE-03 | `TAILSCALE_HOSTNAME` unset → no change to CORS_ORIGINS | unit | `npm test -- src/server/cors.test.ts` | Already exists — extend |
| REMOTE-04 | Header `Tailscale-User-Login: x@y.com` → `c.get('user') === 'x@y.com'` | unit | `npm test -- src/server/user-middleware.test.ts` | Already exists — extend |
| REMOTE-04 | No header → `c.get('user') === 'local'` | unit | `npm test -- src/server/user-middleware.test.ts` | Already exists — extend |
| REMOTE-04 | Empty-string header → `c.get('user') === 'local'` | unit | `npm test -- src/server/user-middleware.test.ts` | Already exists — extend |
| REMOTE-01/02 | App reachable from phone via tailnet | manual smoke | N/A — requires real tailnet device | Manual |
| REMOTE-01 | `/api/identity` returns `{ user: "..." }` | unit | `npm test -- src/server/api.test.ts` or inline | Likely extend api.test.ts |

### What Requires Manual Smoke (cannot be automated in vitest)

- Actual phone-to-tailnet reachability (requires physical Tailscale connection)
- Verifying the `Tailscale-User-Login` header is injected (requires real Tailscale Serve proxy)
- HTTPS certificate provisioning (if `--https=443` is used)
- Confirming `tailscale serve status` shows the correct exposed URL

### Sampling Rate

- Per task commit: `cross-env TZ=America/Los_Angeles npm test -- src/server/cors.test.ts src/server/user-middleware.test.ts`
- Per wave merge: `cross-env TZ=America/Los_Angeles npm test`
- Phase gate: Full suite green before `/gsd:verify-work`

### Wave 0 Gaps

None — existing test infrastructure covers all automated requirements. Both test files to extend already exist. No new test infrastructure needed.

---

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | Partial | Tailscale tailnet membership is the auth boundary; `Tailscale-User-Login` identifies the user but is not validated beyond trusting the proxy |
| V3 Session Management | No | No sessions; stateless API |
| V4 Access Control | No | Single-user; all tailnet members get full access |
| V5 Input Validation | Yes | `TAILSCALE_HOSTNAME` trimmed at module load; header value used as-is (string) since identity, not for SQL or HTML output |
| V6 Cryptography | No | No cryptographic operations added; WireGuard handles transport security |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Header spoofing of `Tailscale-User-Login` | Spoofing | Tailscale Serve strips incoming identity headers; loopback bind (SAFE-07) limits risk to same-machine processes only |
| CORS bypass via unchecked origin | Tampering | Hono `cors()` exact-match array; confirmed with `.includes()` check in source |
| Tailscale hostname format injection | Tampering | `TAILSCALE_HOSTNAME` is only used as a CORS origin string — no SQL, no shell execution, no path traversal possible |
| Stale CORS allowlist | Tampering | Documented in pitfalls; operator must restart service after env var change |

---

## Sources

### Primary (HIGH confidence)
- [tailscale.com/kb/1312/serve](https://tailscale.com/kb/1312/serve) — identity headers, header stripping, Tailscale Serve behavior
- [tailscale.com/docs/reference/tailscale-cli/serve](https://tailscale.com/docs/reference/tailscale-cli/serve) — `--bg` flag, CLI syntax, persistence behavior
- [github.com/honojs/hono — cors/index.ts](https://github.com/honojs/hono/blob/main/src/middleware/cors/index.ts) — exact-match `.includes()` confirmed in source
- [hono.dev/docs/api/request](https://hono.dev/docs/api/request) — `c.req.header()` case-insensitivity, `string | undefined` return type
- [github.com/honojs/hono/issues/3416](https://github.com/honojs/hono/issues/3416) — lowercase normalization when calling `c.req.header()` with no args
- Existing codebase: `src/server/cors.ts`, `cors.test.ts`, `user-context.ts`, `user-middleware.test.ts`, `nssm-install.ps1` — patterns directly observed

### Secondary (MEDIUM confidence)
- [tailscale.com/docs/features/tailscale-serve](https://tailscale.com/docs/features/tailscale-serve) — header injection behavior, spoofing protection
- [tailscale.com/kb/1313/serve-examples](https://tailscale.com/kb/1313/serve-examples) — Windows admin terminal, `--bg` examples
- [nssm.cc/usage](https://nssm.cc/usage) — `AppEnvironmentExtra` multiple-arg syntax (503 on fetch; confirmed via community docs + existing nssm-install.ps1 pattern)
- [MDN Web Docs — Secure Contexts](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts) — browser API restrictions on HTTP non-localhost

### Tertiary (LOW confidence — [ASSUMED])
- Device owner same-machine tailnet header injection behavior — not documented; assumed based on how proxy works
- `Origin` header passthrough behavior through Tailscale Serve — not documented; assumed standard proxy behavior

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — no new packages; existing Hono confirmed 4.12.22 on npm
- Architecture: HIGH — locked in CONTEXT.md; patterns verified against existing codebase
- Tailscale Serve persistence: HIGH — official docs explicitly state `--bg` survives reboots
- Identity headers: HIGH — official docs list the three headers and stripping behavior
- Device-owner header injection: LOW — not explicitly documented (marked [ASSUMED])
- Origin header passthrough: LOW — not documented by Tailscale (marked [ASSUMED])
- NSSM AppEnvironmentExtra syntax: HIGH — verified in existing nssm-install.ps1 and NSSM docs

**Research date:** 2026-05-23
**Valid until:** 2026-08-23 (Tailscale CLI flags evolve; verify `tailscale serve --help` before executing)
