# Phase 6: Safety Hardening & Windows Service - Context

**Gathered:** 2026-05-23
**Status:** Ready for planning
**Mode:** Smart discuss (autonomous)

<domain>
## Phase Boundary

Production deployment story for self-hosted Windows: `npm run build` produces dist/, `npm run start` serves it from Hono on `127.0.0.1:3747` with production-mode CORS + logging, NSSM service installs and survives Windows reboot. The full SAFE checklist is catalogued and verifiable.

Delivers:
- `npm run build`: Vite SPA → `dist/client/`; tsc → `dist/server/`
- `npm run start`: `cross-env TZ=America/Los_Angeles NODE_ENV=production node dist/server/index.js`
- Hono `serveStatic` middleware mounted AFTER API routes; SPA fallback to `dist/client/index.html`
- NODE_ENV=production tightens CORS (only `127.0.0.1:3747`) and switches pino to JSON output
- `scripts/nssm-install.ps1` — idempotent PowerShell install script
- `docs/DEPLOYMENT.md` — runbook for cold-install on Windows
- README "Self-host on Windows" section linking to DEPLOYMENT.md
- `tests/safe-checklist.test.ts` — catalogs SAFE-01..10 and points to existing proof tests
- `tests/build-output.test.ts` — asserts production build artifacts
- SAFE-09 grep guard test (external hostnames)
- SAFE-07 in-process address assertion test

NOT in this phase:
- Tailscale remote access → Phase 8
- Wallpaper image generation → Phase 9
- Email digest → Phase 10
- Polish features → Phase 7
- Docker packaging → not in v1
- TypeScript strict mode upgrades — out of scope

</domain>

<decisions>
## Implementation Decisions

### Production Build (OPS-02)

- **Two-step build** — `npm run build` runs `vite build` + `tsc -p tsconfig.server.json` (parallel via `concurrently` or sequential — recommend parallel). Vite outputs to `dist/client/`; tsc outputs to `dist/server/`.
- **Server compilation** — `tsconfig.server.json` already exists from Phase 1. Add `outDir: "dist/server"` if not present. Node 22 runs the emitted ES modules directly; no bundler required for the server.
- **dist/ gitignored** — already in .gitignore via Phase 1 OPS-05.
- **`npm run start`** — `cross-env TZ=America/Los_Angeles NODE_ENV=production node dist/server/index.js`. The TZ env var is essential (DATA-06); NODE_ENV=production tightens behavior.

### Hono Static Serving

- **serveStatic mount** — `app.use('/*', serveStatic({ root: './dist/client' }))` mounted AFTER all `/api/*` routes (so API routing wins precedence).
- **SPA fallback** — Hono `notFoundHandler` returns `dist/client/index.html` for non-API non-asset paths so client-side routes (`/`, `/wallpaper`, `/settings`) all resolve. Asset paths (`/assets/*`) return 404 if missing (do NOT fall back to index for those).
- **Caching headers** — Hashed asset bundles get `Cache-Control: public, max-age=31536000, immutable`; `index.html` gets `Cache-Control: no-cache`.

### Production Mode Behavior

- **CORS tightening** — `src/server/cors.ts` reads `NODE_ENV`; when `production`, allowlist is `['http://127.0.0.1:3747']` only. In development, current Phase 1 list (`5173 + 3747`) stays.
- **Pino transport** — `src/server/logger.ts` reads `NODE_ENV`; production uses JSON stdout (no pretty-print). Dev uses pino-pretty. This matches NSSM stdout redirection to log files.
- **No new env vars** — only `NODE_ENV` and the existing `TZ` matter for Phase 6.

### NSSM Windows Service (OPS-03/04)

- **`scripts/nssm-install.ps1`** — idempotent script. Steps:
  1. Check if `CaseCalendar` service exists; if yes, `nssm stop CaseCalendar; nssm remove CaseCalendar confirm`
  2. `nssm install CaseCalendar "C:\Program Files\nodejs\node.exe" "<install-dir>\dist\server\index.js"`
  3. Set `AppDirectory` to install dir
  4. Set `AppEnvironmentExtra` to `TZ=America/Los_Angeles NODE_ENV=production`
  5. Set `AppStdout`/`AppStderr` to `<install-dir>\logs\case-calendar.log` / `.err`
  6. Set `AppRotateFiles` to 1; `AppRotateOnline` to 1; `AppRotateBytes` to 10485760 (10MB)
  7. Set `AppExit Default Restart` (NSSM-restarts on crash)
  8. Set `Start SERVICE_AUTO_START` (boot-time auto-start)
  9. `nssm start CaseCalendar`
- **`docs/DEPLOYMENT.md`** — full runbook with prerequisites (Node 22+, NSSM 2.24+, Windows admin rights, Windows system TZ confirmed as Pacific Standard Time), step-by-step install, verification checklist, log-tail commands, uninstall procedure.
- **README addition** — new "Self-host on Windows" subsection links to DEPLOYMENT.md with one-line summary.
- **Pre-install TZ verification** — DEPLOYMENT.md prerequisite step: `[System.TimeZoneInfo]::Local.Id` must equal `Pacific Standard Time`. The note in STATE.md is satisfied by documenting this clearly.

### SAFE Checklist E2E (success criterion #4)

- **`tests/safe-checklist.test.ts`** — descriptive vitest that uses `it.each([...])` to enumerate SAFE-01..10 with a short description, the requirement source, and either:
  - The path to the existing proof test (asserted to exist via `fs.existsSync`)
  - A "manual smoke" tag for items not automatable (SAFE-09 in-app network use)
- The test imports the SAFE rows from REQUIREMENTS.md (via a small grep helper or hand-maintained list) and asserts every SAFE-XX has either a test file or a documented smoke procedure.
- **`tests/safe-09-no-external-network.test.ts`** — grep guard that scans `src/client/**/*.{ts,tsx}` for `fetch(`, `XMLHttpRequest`, and hardcoded URLs containing protocol+hostname (e.g., `https://`, `http://`), and asserts all hostnames are `127.0.0.1` or `localhost`. Allowlist with `// allow-external:` escape hatch for future Phase 8 Tailscale work.
- **`tests/safe-07-bind-loopback.test.ts`** — boots `app.fetch` test client AND uses `serve()` from `@hono/node-server` to actually bind a port, then asserts the bound address is `127.0.0.1` (not `0.0.0.0` or `::`). Closes the server immediately.
- **`tests/build-output.test.ts`** — Vitest test that runs `npm run build` (via execSync, with a 90-second timeout) and asserts: `dist/client/index.html` exists; `dist/client/assets/` directory exists and contains at least one `*.js` file with a content-hash in the filename; `dist/server/index.js` exists. Skips if `SKIP_BUILD_TEST=1` env var is set (for fast local cycles).

### Doc Updates

- `README.md` — already exists from Phase 1. Add "Self-host on Windows" section linking to DEPLOYMENT.md. Add a brief "SAFE Checklist" subsection summarizing the 10 items with status.
- `docs/DEPLOYMENT.md` — NEW. Sections: Prerequisites, Install Node, Install NSSM, Build the App, Run the Service, Verify, Troubleshoot, Uninstall.
- `docs/` directory may need to be created.

### Claude's Discretion

- Whether to use `concurrently` for parallel build or sequential `&&` (recommend concurrently for speed)
- Exact NSSM service name (`CaseCalendar` recommended; configurable via PS1 param)
- Whether to add a `npm run preview` script as a shortcut for the build+start sequence (recommend yes)
- Whether `safe-checklist.test.ts` parses REQUIREMENTS.md or hardcodes the SAFE rows (recommend parses to stay DRY)
- Whether the Hono notFoundHandler reads index.html on every request or caches it once at startup (recommend cache once)

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/server/index.ts` — Hono app entry. Phase 6 adds serveStatic mount + notFoundHandler.
- `src/server/cors.ts` — Phase 1 CORS config. Phase 6 extends to read NODE_ENV.
- `src/server/logger.ts` — Phase 1 pino. Phase 6 swaps transport based on NODE_ENV.
- `src/server/db.ts` — already has IS_TEST detection; production behavior unchanged.
- `tsconfig.server.json` — Phase 1.
- `package.json` — has `start` script already; Phase 6 updates it.
- `vite.config.ts` — Vite already configured for build.

### Established Patterns
- `.js` ESM imports + Node 22 native ESM
- `cross-env` for cross-platform env var setting
- pino + pino-pretty (dev) / pino (prod) pattern is standard
- Hono's serveStatic from `@hono/node-server/serve-static` (per Phase 1 stack)

### Integration Points
NEW:
- `scripts/nssm-install.ps1`
- `docs/DEPLOYMENT.md`
- `tests/safe-checklist.test.ts`
- `tests/safe-09-no-external-network.test.ts`
- `tests/safe-07-bind-loopback.test.ts`
- `tests/build-output.test.ts`

MODIFIED:
- `package.json` — `build` script split + dependencies (no new deps)
- `src/server/index.ts` — serveStatic mount + notFoundHandler for SPA fallback
- `src/server/cors.ts` — NODE_ENV check
- `src/server/logger.ts` — NODE_ENV transport switch
- `tsconfig.server.json` — `outDir` if not set
- `README.md` — Self-host on Windows section + SAFE Checklist summary

</code_context>

<specifics>
## Specific Ideas

- The NSSM service should NOT start automatically until verification. After install, the runbook says "verify with `nssm status CaseCalendar` and `netstat -ano | findstr 3747` before rebooting."
- `Cache-Control: immutable` only for hashed assets (filename ending in `-[hash].js`/`.css`). For unmangled assets like `favicon.ico`, use `Cache-Control: public, max-age=86400` (1 day).
- The grep test for SAFE-09 should EXCLUDE test files (the existing per-worker test DB code uses fake paths) and node_modules.
- For Windows users without admin rights, document that they can run the app manually via `npm run start` in a terminal as a fallback (no service, no auto-restart, but works).
- The `docs/` directory should include a brief README pointing to DEPLOYMENT.md (Phase 8+ may add more docs there).

</specifics>

<deferred>
## Deferred Ideas

- **Docker packaging** — Out of v1 (CLAUDE.md alternatives table explicitly warns against it on Windows).
- **macOS launchd service** — Not in requirements. v2 if asked.
- **Linux systemd service** — Same as macOS.
- **HTTPS / self-signed cert** — Local-only loopback doesn't need TLS.
- **Health-check endpoint** — Not in v1; NSSM checks process liveness via PID.
- **Update / rollback automation** — Manual `git pull && npm install && npm run build && nssm restart CaseCalendar`.
- **Metrics / observability** — Out of scope.

</deferred>
