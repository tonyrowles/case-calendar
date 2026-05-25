# Phase 8: Remote Access - Context

**Gathered:** 2026-05-23
**Status:** Ready for planning
**Mode:** Smart discuss (autonomous)

<domain>
## Phase Boundary

Tailscale Serve makes the app reachable from the user's phone and travel laptop over the user's tailnet. App code changes are minimal:

1. Optional `TAILSCALE_HOSTNAME` env var extends the production CORS allowlist with `http://${value}` and `https://${value}`.
2. `userContextMiddleware` reads optional `Tailscale-User-Login` header to populate `c.get('user')`; falls back to `'local'` when absent (preserves SAFE-10).
3. Documentation in `docs/DEPLOYMENT.md` gains a "Remote Access via Tailscale" section.

NO change to:
- Hono server binding (still 127.0.0.1:3747 per SAFE-07 — Tailscale Serve proxies tailnet → loopback)
- Database schema, queries, or routes
- Frontend SPA (works as-is over Tailscale Serve)
- Auth model (still single-user; Tailscale tailnet membership is the access boundary)

NOT in this phase:
- Per-user ACLs (Tailscale grants config) — v3 if needed
- HTTPS via `tailscale cert` — documented as optional, not required (WireGuard tunnel is the encryption boundary)
- App-layer read-only mode on phone — documented as a v3 hardening item; phones get the full app
- Desktop wallpaper → Phase 9
- Email digest → Phase 10
- NL Cmd+K → Phase 11

</domain>

<decisions>
## Implementation Decisions

### CORS Tailscale Origin Configuration (REMOTE-03)

- **Env var name** — `TAILSCALE_HOSTNAME` (string, optional). Read at module load in `src/server/cors.ts`. Example value: `lawyer-laptop.tail-scale.ts.net`.
- **Origin format** — Two entries appended to PROD_ORIGINS when set: `http://${TAILSCALE_HOSTNAME}` AND `https://${TAILSCALE_HOSTNAME}`. Both schemes because Tailscale Serve can run either depending on whether the user opts into `--https=443`.
- **Match semantics** — Exact-string match against the Origin header (consistent with existing CORS_ORIGINS pattern). NO wildcard subdomain — would be a security regression (any tailnet device could spoof).
- **Behavior when env var unset/empty** — No change to PROD_ORIGINS; existing behavior preserved. Safe default.
- **Dev mode** — env var ignored (DEV_ORIGINS path unaffected). Tailscale isn't used in dev.

### Tailscale Identity Header for req.user (REMOTE-04)

- **Header read** — `Tailscale-User-Login` (Tailscale Serve's documented header, contains the tailnet user's login email).
- **Middleware update** — `src/server/middleware/user-context.ts` reads the header via `c.req.header('Tailscale-User-Login')`. If present and non-empty, set `user` to that value. Otherwise fall back to `'local'` (preserves existing SAFE-10 behavior).
- **No validation** — Tailscale Serve injects the header on its trusted forward path; the request never traverses untrusted hops (loopback binding SAFE-07 enforces this). Treating the header as authoritative is safe given the tailnet trust model.
- **No new types** — `AppVariables` is already `{ user: string }`; the value is just sometimes an email instead of `'local'`. No schema changes downstream.
- **Test coverage** — extend `src/server/user-middleware.test.ts`:
  - With header `Tailscale-User-Login: lawyer@example.com` → `c.get('user') === 'lawyer@example.com'`
  - Without header → `c.get('user') === 'local'`
  - With empty-string header → `'local'` fallback (treat empty as absent)

### Tailscale Serve Documentation & Read-Only (REMOTE-01, REMOTE-02)

- **Setup command** — `tailscale serve --bg http://127.0.0.1:3747` — daemonizes via tailscaled (persists across reboots). Verification: `tailscale serve status` shows active service.
- **Read-only on phone** — NOT enforced at app layer in v1. The Tailscale ACL on the user's tailnet is the appropriate access-control boundary. The phone gets the full read-write app. Document as a v3 hardening item if the user later wants read-only enforcement.
- **TLS** — Optional, not required. The Tailscale tailnet is encrypted end-to-end via WireGuard; plain HTTP across the tunnel is fine. Document the `tailscale serve --https=443` upgrade path (auto-fetches Let's Encrypt cert via Tailscale) for users who want HTTPS in the browser address bar.
- **DEPLOYMENT.md addition** — New "Phase 8: Remote Access via Tailscale" section covering:
  1. Prerequisites (Tailscale installed on host + client devices on same tailnet)
  2. Enable Tailscale Serve: `tailscale serve --bg http://127.0.0.1:3747`
  3. Verify: `tailscale serve status` + visit `http://${tailnet-hostname}:443` from another tailnet device
  4. Set NSSM env var `TAILSCALE_HOSTNAME=<your-tailnet-hostname>` (via `nssm set CaseCalendar AppEnvironmentExtra "TZ=America/Los_Angeles NODE_ENV=production TAILSCALE_HOSTNAME=<value>"`)
  5. Restart NSSM service: `nssm restart CaseCalendar`
  6. Optional HTTPS: `tailscale serve --bg --https=443 http://127.0.0.1:3747` + Tailscale handles cert
  7. Troubleshooting: CORS errors → confirm TAILSCALE_HOSTNAME matches exactly, restart service after env var change
- **README.md addition** — One-line "Remote Access" subsection linking to DEPLOYMENT.md (mirrors the Phase 6 NSSM link pattern).

### Claude's Discretion

- Whether to add a startup log line announcing `TAILSCALE_HOSTNAME` is active (recommend yes — operability)
- Whether to allow CSV `TAILSCALE_HOSTNAME=host1,host2` for multi-tailnet support (recommend NO — keeps it simple; if needed later, single string array)
- Whether to add a tiny `/api/identity` health-check endpoint that echoes `c.get('user')` for debugging the header path (recommend yes — small, useful, GET-only)

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/server/cors.ts` — current PROD_ORIGINS / DEV_ORIGINS split. Phase 8 appends to PROD_ORIGINS when `TAILSCALE_HOSTNAME` is set.
- `src/server/cors.test.ts` — pattern for prod-vs-dev origin assertions; extend with TAILSCALE_HOSTNAME cases.
- `src/server/middleware/user-context.ts` — current `c.set('user', 'local')`. Phase 8 reads `Tailscale-User-Login` header first.
- `src/server/user-middleware.test.ts` — existing test file; add header-present and header-absent cases.
- `docs/DEPLOYMENT.md` — Phase 6 runbook; Phase 8 adds a new top-level section after the NSSM section.
- `README.md` — Phase 6 "Self-host on Windows" subsection; Phase 8 adds "Remote Access" beside it.

### Established Patterns
- Environment variables read at module load (not request-time) — matches Phase 6 NODE_ENV pattern in cors.ts
- pino logger announces resolved config at server startup
- Tests live alongside source: `*.test.ts` next to `*.ts`
- Cross-platform env handling via `cross-env` in npm scripts
- DEPLOYMENT.md is the canonical operator runbook

### Integration Points

NEW:
- (None) — no new files

MODIFIED:
- `src/server/cors.ts` — read `TAILSCALE_HOSTNAME`, append to PROD_ORIGINS when set + non-empty
- `src/server/cors.test.ts` — extend with: env-set → origin allowed; env-empty → no change; env-unset → no change
- `src/server/middleware/user-context.ts` — read `Tailscale-User-Login`, set `user` to that or 'local'
- `src/server/user-middleware.test.ts` — extend with header-present + header-absent cases
- `src/server/index.ts` — add optional startup log line: `if (TAILSCALE_HOSTNAME) logger.info({ hostname: TAILSCALE_HOSTNAME }, 'cors: tailscale origin allowed')` AND optionally mount `/api/identity` debug endpoint
- `docs/DEPLOYMENT.md` — new "Remote Access via Tailscale" section
- `README.md` — new "Remote Access" subsection linking to the DEPLOYMENT.md section

</code_context>

<specifics>
## Specific Ideas

- The TAILSCALE_HOSTNAME env var should NOT include scheme/port. Document exactly: "Set to your tailnet hostname only, e.g., `lawyer-laptop.tail-scale.ts.net` — no `http://` prefix, no port suffix." The code appends scheme and the default ports (80/443) come from the URL itself.
- The Phase 8 changes must NOT touch the `127.0.0.1:3747` Hono bind (SAFE-07 is sacrosanct). Add an explicit assertion in DEPLOYMENT.md that Tailscale Serve is a proxy — the Hono server's bind never changes.
- The `/api/identity` debug endpoint (if added) returns `{ user: c.get('user') }` only — no other data. Useful for the user to verify their tailnet identity header is flowing correctly from the phone.
- DEPLOYMENT.md should explicitly warn: "If you ever stop using Tailscale, restart the NSSM service WITHOUT the TAILSCALE_HOSTNAME env var so CORS doesn't include a stale allowlist entry." (Defensive; even with a stale entry the practical risk is near-zero, but cleanliness matters.)

</specifics>

<deferred>
## Deferred Ideas

- **Per-user ACL enforcement** (different tailnet users get different deadline subsets) — v3+; would require a real auth/users table and break the single-user core model
- **App-layer read-only mode on phone** — v3 if requested; would need a user-agent sniff or per-device toggle
- **Mobile-optimized UI** — Phone access is read-mostly; explicit mobile UX is out of v1/v2 per PROJECT.md
- **HTTPS via tailscale cert** — Documented as optional one-line upgrade in DEPLOYMENT.md but not required for v2
- **Tailscale-User-Profile-Pic header (avatar in UI)** — No UI consumes user identity in v2; defer
- **WebSocket push for live deadline updates across devices** — Out of v2 scope; periodic refetch via TanStack Query is sufficient
- **Audit log of which tailnet user made which mutation** — Tied to deferred audit-history feature in PROJECT.md
- **Tailscale Funnel (public internet exposure)** — Explicitly out — defeats the privacy stance in PROJECT.md

</deferred>
