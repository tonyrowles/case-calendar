---
phase: 8
slug: remote-access
status: draft
nyquist_compliant: false
wave_0_complete: true
created: 2026-05-23
---

# Phase 8 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 4.1.7 |
| **Config file** | `vitest.config.ts` (root) |
| **Quick run command** | `cross-env TZ=America/Los_Angeles npx vitest run src/server/cors.test.ts src/server/user-middleware.test.ts` |
| **Full suite command** | `npm test` |
| **Estimated runtime** | ~12 seconds (full suite) |

---

## Sampling Rate

- **After every task commit:** Run the task-specific test file (sub-second feedback)
- **After every plan wave:** Run `npm test` (full suite)
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** 15 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 8-01-01 | 01 | 1 | REMOTE-03 | T-8-CORS | TAILSCALE_HOSTNAME extends PROD_ORIGINS with http+https schemes | unit | `npx vitest run src/server/cors.test.ts` | ✅ (extend) | ⬜ pending |
| 8-01-02 | 01 | 1 | REMOTE-03 | — | empty/unset env var leaves PROD_ORIGINS unchanged | unit | same file | ✅ (extend) | ⬜ pending |
| 8-01-03 | 01 | 1 | REMOTE-03 | — | DEV_ORIGINS unaffected when env var set | unit | same file | ✅ (extend) | ⬜ pending |
| 8-02-01 | 02 | 1 | REMOTE-04 | T-8-IDENTITY | Tailscale-User-Login header populates c.get('user') | unit | `npx vitest run src/server/user-middleware.test.ts` | ✅ (extend) | ⬜ pending |
| 8-02-02 | 02 | 1 | REMOTE-04 | — | Absent header → 'local' fallback (SAFE-10 preserved) | unit | same file | ✅ (extend) | ⬜ pending |
| 8-02-03 | 02 | 1 | REMOTE-04 | — | Empty-string header → 'local' fallback | unit | same file | ✅ (extend) | ⬜ pending |
| 8-02-04 | 02 | 1 | REMOTE-04 | — | `/api/identity` returns `{ user: ... }` echoing resolved user | unit | `npx vitest run src/server/api.test.ts` | ✅ (extend) | ⬜ pending |
| 8-03-01 | 03 | 2 | REMOTE-01, REMOTE-02 | — | DEPLOYMENT.md contains "Remote Access via Tailscale" heading with `tailscale serve --bg` command | docs-exist | `grep -q "tailscale serve --bg http://127.0.0.1:3747" docs/DEPLOYMENT.md` | ❌ (doc Wave 0) | ⬜ pending |
| 8-03-02 | 03 | 2 | REMOTE-01, REMOTE-02 | — | README.md links to DEPLOYMENT.md Remote Access section | docs-exist | `grep -q "Remote Access" README.md` | ❌ (doc Wave 0) | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

All automated test infrastructure already exists. No new test files needed.

Tests to extend:
- `src/server/cors.test.ts` — add 3 cases for TAILSCALE_HOSTNAME env var
- `src/server/user-middleware.test.ts` — add 3 cases for Tailscale-User-Login header
- `src/server/api.test.ts` — add `/api/identity` endpoint test

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| App reachable from phone via tailnet | REMOTE-01 | Requires real Tailscale-installed phone on user's tailnet | (1) Run `tailscale serve --bg http://127.0.0.1:3747` on host. (2) Run `tailscale serve status` — note the exposed URL. (3) From phone (also on tailnet), open the URL in Safari/Chrome. (4) Verify deadlines list loads. |
| `tailscale serve --bg` persists across reboot | REMOTE-02 | Requires physical Windows reboot | (1) Run serve setup. (2) Reboot Windows. (3) After login + tailscaled starts, run `tailscale serve status` — assert config still active. |
| Tailscale-User-Login header reaches the app from real tailnet device | REMOTE-04 | Requires real Tailscale Serve proxy injecting the header | (1) From a tailnet device (NOT the host itself), open `http://<tailnet-hostname>/api/identity`. (2) Verify response shows your tailnet email, not 'local'. |
| Host-machine direct access still returns 'local' | REMOTE-04 | Verifies SAFE-10 fallback path | (1) On the host machine, open `http://127.0.0.1:3747/api/identity` directly. (2) Verify response shows `{ user: "local" }`. |
| CORS rejects requests with non-allowlisted origin | REMOTE-03 | Requires browser dev tools or curl with crafted Origin | `curl -H "Origin: http://evil.example" -i http://127.0.0.1:3747/api/deadlines | grep -i 'access-control-allow-origin'` — assert response does NOT include the evil origin. |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or manual procedure
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references (none needed — existing files extend)
- [ ] No watch-mode flags
- [ ] Feedback latency < 15s
- [ ] `nyquist_compliant: true` set in frontmatter (after extended tests are added)

**Approval:** pending
