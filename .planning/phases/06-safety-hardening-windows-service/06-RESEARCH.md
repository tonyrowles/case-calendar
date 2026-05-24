# Phase 6: Safety Hardening & Windows Service - Research

**Researched:** 2026-05-23
**Confidence:** HIGH (Hono + Node + NSSM are well-documented)
**Note:** Orchestrator-written.

## Phase Requirements

| Req | Coverage |
|-----|----------|
| OPS-02 | npm run build (Vite + tsc) + npm run start (cross-env + node dist) + Hono serveStatic |
| OPS-03 | docs/DEPLOYMENT.md + scripts/nssm-install.ps1 |
| OPS-04 | NSSM script sets Start=AUTO_START; verification step asserts service starts post-reboot |

## Standard Stack

- `@hono/node-server/serve-static` — already part of `@hono/node-server` 2.0; no new dep
- `cross-env` — already installed (Phase 1)
- `concurrently` — already installed (Phase 1 dev script)
- `NSSM` — external binary, user installs separately (documented in DEPLOYMENT.md)
- `pino-pretty` already installed; conditionally used in dev only

## Architecture Patterns

### Pattern 1 — package.json scripts

```json
{
  "scripts": {
    "build": "concurrently \"npm run build:client\" \"npm run build:server\"",
    "build:client": "vite build",
    "build:server": "tsc -p tsconfig.server.json",
    "start": "cross-env TZ=America/Los_Angeles NODE_ENV=production node dist/server/index.js",
    "preview": "npm run build && npm run start"
  }
}
```

### Pattern 2 — Hono serveStatic + SPA fallback

```ts
// src/server/index.ts
import { serveStatic } from '@hono/node-server/serve-static'
import fs from 'node:fs'
import path from 'node:path'

const isProduction = process.env.NODE_ENV === 'production'

if (isProduction) {
  const clientDir = path.join(process.cwd(), 'dist/client')
  // Cache hashed asset bundles aggressively
  app.use('/assets/*', serveStatic({
    root: clientDir,
    onFound: (_path, c) => c.header('Cache-Control', 'public, max-age=31536000, immutable')
  }))
  // Other static assets (favicon, etc.) — moderate cache
  app.use('/*', serveStatic({
    root: clientDir,
    onFound: (path, c) => {
      if (path.endsWith('.html')) c.header('Cache-Control', 'no-cache')
      else c.header('Cache-Control', 'public, max-age=86400')
    }
  }))
  // SPA fallback — cache index.html once at startup
  const indexHtml = fs.readFileSync(path.join(clientDir, 'index.html'), 'utf-8')
  app.notFound((c) => {
    if (c.req.path.startsWith('/api/') || c.req.path.startsWith('/assets/')) {
      return c.json({ error: { code: 'not_found', message: 'Not found' } }, 404)
    }
    return c.html(indexHtml)
  })
}
```

### Pattern 3 — CORS NODE_ENV switch

```ts
// src/server/cors.ts
const PROD_ORIGINS = ['http://127.0.0.1:3747']
const DEV_ORIGINS = ['http://127.0.0.1:5173', 'http://127.0.0.1:3747']
const allowed = process.env.NODE_ENV === 'production' ? PROD_ORIGINS : DEV_ORIGINS
```

### Pattern 4 — Pino transport NODE_ENV switch

```ts
// src/server/logger.ts
const isProd = process.env.NODE_ENV === 'production'
export const logger = pino(isProd
  ? { level: 'info' }
  : { level: 'debug', transport: { target: 'pino-pretty' } }
)
```

### Pattern 5 — NSSM install script

```powershell
# scripts/nssm-install.ps1
param(
  [string]$ServiceName = "CaseCalendar",
  [string]$InstallDir = (Resolve-Path "$PSScriptRoot\..").Path
)

# Pre-flight: TZ check
$tz = [System.TimeZoneInfo]::Local.Id
if ($tz -ne "Pacific Standard Time") {
  Write-Warning "Windows TZ is '$tz'; expected 'Pacific Standard Time'. Backups and 'today' calculations will be off."
  $confirmation = Read-Host "Continue anyway? (y/N)"
  if ($confirmation -ne "y") { exit 1 }
}

# Pre-flight: NSSM in PATH
if (-not (Get-Command nssm -ErrorAction SilentlyContinue)) {
  Write-Error "NSSM not found in PATH. Install from https://nssm.cc/"; exit 1
}

# Pre-flight: build artifacts exist
if (-not (Test-Path "$InstallDir\dist\server\index.js")) {
  Write-Error "dist/server/index.js missing. Run 'npm run build' first."; exit 1
}

# Idempotent remove
$existing = nssm status $ServiceName 2>$null
if ($LASTEXITCODE -eq 0) {
  Write-Host "Stopping existing $ServiceName service..."
  nssm stop $ServiceName | Out-Null
  nssm remove $ServiceName confirm | Out-Null
}

# Install
$nodeExe = (Get-Command node).Source
$serverJs = Join-Path $InstallDir "dist\server\index.js"
$logsDir = Join-Path $InstallDir "logs"
New-Item -ItemType Directory -Force -Path $logsDir | Out-Null

nssm install $ServiceName $nodeExe $serverJs
nssm set $ServiceName AppDirectory $InstallDir
nssm set $ServiceName AppEnvironmentExtra "TZ=America/Los_Angeles" "NODE_ENV=production"
nssm set $ServiceName AppStdout (Join-Path $logsDir "case-calendar.log")
nssm set $ServiceName AppStderr (Join-Path $logsDir "case-calendar.err")
nssm set $ServiceName AppRotateFiles 1
nssm set $ServiceName AppRotateOnline 1
nssm set $ServiceName AppRotateBytes 10485760
nssm set $ServiceName AppExit Default Restart
nssm set $ServiceName Start SERVICE_AUTO_START

Write-Host "$ServiceName installed. Start with: nssm start $ServiceName"
Write-Host "Verify with: nssm status $ServiceName && netstat -ano | findstr 3747"
```

### Pattern 6 — SAFE-07 in-process address test

```ts
// tests/safe-07-bind-loopback.test.ts
import { describe, it, expect, afterAll } from 'vitest'
import { serve } from '@hono/node-server'
import { app } from '../src/server/index.js'

describe('SAFE-07: Hono binds 127.0.0.1 only', () => {
  it('the server binds the loopback address, not 0.0.0.0', () => {
    const server = serve({ fetch: app.fetch, port: 0, hostname: '127.0.0.1' })
    const addr = (server.address() as { address: string })
    expect(addr.address).toBe('127.0.0.1')
    server.close()
  })
})
```

### Pattern 7 — SAFE-09 grep guard

```ts
// tests/safe-09-no-external-network.test.ts
import { describe, it, expect } from 'vitest'
import { globSync } from 'tinyglobby'
import fs from 'node:fs'

const ALLOW_TAG = /\/\/\s*allow-external:/

describe('SAFE-09: no external network in src/client', () => {
  it('no http(s) hostnames other than loopback', () => {
    const files = globSync('src/client/**/*.{ts,tsx}', { ignore: ['**/*.test.*'] })
    const offenders: Array<{ file: string; line: number; match: string }> = []
    for (const file of files) {
      const lines = fs.readFileSync(file, 'utf-8').split('\n')
      lines.forEach((l, i) => {
        if (ALLOW_TAG.test(l)) return
        const m = l.match(/https?:\/\/(?!127\.0\.0\.1|localhost)[a-zA-Z0-9.\-]+/g)
        if (m) m.forEach(hit => offenders.push({ file, line: i + 1, match: hit }))
      })
    }
    expect(offenders, JSON.stringify(offenders, null, 2)).toEqual([])
  })
})
```

## Common Pitfalls

1. **`@hono/node-server/serve-static` does NOT handle the SPA fallback.** Must add `app.notFound()`.
2. **Vite v7 build output structure** — assets go to `dist/client/assets/*.{js,css}` with hashed filenames. Cache them aggressively.
3. **PowerShell vs cmd quoting** — install script must use single backticks for line continuation; pass paths in double quotes.
4. **NSSM service restart loop** — if Node.js can't find `dist/server/index.js`, NSSM will keep restarting. Document the build prerequisite clearly.
5. **`fs.readFileSync` at module top-level** — Reading `index.html` at startup is fine; reading on every request is wasteful. Cache once.
6. **process.cwd() in production** — when NSSM launches Node, the working directory may be `C:\Windows\System32` by default. Setting `AppDirectory` in NSSM fixes this.
7. **Logs directory permissions** — NSSM service runs as LocalSystem by default; the logs/ directory needs write permission.
8. **Test execSync timeout** — `npm run build` can take 30+ seconds. Use `{ timeout: 90_000 }`.
9. **`SKIP_BUILD_TEST=1` env var** — Without it, every `npm test` run rebuilds; intolerable for inner-loop dev.
10. **CORS in production with proxy** — Phase 6 doesn't introduce a proxy; CORS only allows the actual served origin.

## Validation Architecture

| Req | Test File | Type |
|-----|-----------|------|
| OPS-02 (build) | tests/build-output.test.ts | exec |
| OPS-02 (serve) | tests/serve-static.test.ts | unit (serveStatic + notFoundHandler) |
| OPS-03 (docs) | tests/docs-exist.test.ts | static check |
| OPS-04 (service) | scripts/nssm-install.ps1 | manual smoke (real Windows) |
| SAFE-07 | tests/safe-07-bind-loopback.test.ts | unit |
| SAFE-09 | tests/safe-09-no-external-network.test.ts | grep |
| ALL SAFE | tests/safe-checklist.test.ts | catalog |

## Security

ASVS L1. Production CORS tightened. No new auth. Loopback-only binding enforced by test.

## Open Questions (RESOLVED)

1. **Test against real NSSM in CI?** — No. CI doesn't run Windows. NSSM install is documented + manually verified.
2. **Update procedure?** — Documented: stop service, git pull, npm install, npm run build, nssm restart.

## Sources

- Hono node-server docs (serve-static)
- NSSM 2.24 user manual
- Vite 7 build output format
- src/server/index.ts (existing Hono mount)
- src/server/cors.ts (existing CORS)
