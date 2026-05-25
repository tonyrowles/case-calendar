---
phase: 9
slug: desktop-wallpaper
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-24
---

# Phase 9 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 4.1.7 |
| **Config file** | `vitest.config.ts` (root) |
| **Quick run command** | `cross-env TZ=America/Los_Angeles npx vitest run src/server/workers/wallpaper.test.ts` |
| **Full suite command** | `npm test` |
| **Estimated runtime** | ~13s (full suite + new wallpaper tests with fake timers) |

---

## Sampling Rate

- **After every task commit:** Run the task-specific test file
- **After every plan wave:** Run `npm test`
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** 15s

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 9-01-01 | 01 | 1 | WALL-01 | — | Playwright called with 7680×2160 + scale=1 + networkidle | unit (mock) | `npx vitest run src/server/workers/wallpaper.test.ts` | ❌ W0 | ⬜ pending |
| 9-01-02 | 01 | 1 | WALL-02 | — | Filename uses ISO timestamp (no colons) | unit | same file | ❌ W0 | ⬜ pending |
| 9-01-03 | 01 | 1 | WALL-02 | — | Retention prunes to 10 newest PNGs | unit (mock fs) | same file | ❌ W0 | ⬜ pending |
| 9-01-04 | 01 | 1 | WALL-03 | — | PS1 spawn NOT called when `process.platform !== 'win32'` | unit | same file | ❌ W0 | ⬜ pending |
| 9-01-05 | 01 | 1 | WALL-04 | — | cron.schedule called with `*/30 * * * *` + TZ option | unit (mock node-cron) | same file | ❌ W0 | ⬜ pending |
| 9-01-06 | 01 | 1 | WALL-05 | — | Trailing-edge debounce: 3 mutations in 10s → 1 screenshot | unit (vi.useFakeTimers) | same file | ❌ W0 | ⬜ pending |
| 9-01-07 | 01 | 1 | WALL-05 | — | onMutation subscriber registered on startWallpaperWorker() | unit | same file | ❌ W0 | ⬜ pending |
| 9-02-01 | 02 | 2 | WALL-06 | — | /wallpaper renders timestamp when `?t=<unix-ms>` provided | unit (RTL) | `npx vitest run src/client/routes/wallpaper.test.tsx` | ✅ (extend) | ⬜ pending |
| 9-02-02 | 02 | 2 | WALL-06 | — | Timestamp falls back to `new Date()` when `?t=` absent | unit (RTL) | same file | ✅ (extend) | ⬜ pending |
| 9-02-03 | 02 | 2 | WALL-06 | — | 3-column layout (overdue/today \| this+next week \| later) | unit (RTL) | same file | ✅ (extend) | ⬜ pending |
| 9-02-04 | 02 | 2 | WALL-06 | — | Empty state renders when no upcoming deadlines | unit (RTL) | same file | ✅ (extend) | ⬜ pending |
| 9-03-01 | 03 | 2 | WALL-03 | — | PS1 syntax valid (no parse errors) | static | `pwsh -NoProfile -Command "[ScriptBlock]::Create((Get-Content scripts/wallpaper-set.ps1 -Raw)).Ast.GetType()"` OR docs-exist anchor | ❌ W0 | ⬜ pending |
| 9-04-01 | 04 | 3 | WALL-03, WALL-07 | — | DEPLOYMENT.md has `## Phase 9: Desktop Wallpaper` section + DPI scaling note + NSSM ObjectName note | docs-exist | `npx vitest run tests/docs-exist.test.ts` | ✅ (extend) | ⬜ pending |
| 9-04-02 | 04 | 3 | WALL-03 | — | scripts/nssm-install.ps1 contains `ObjectName` line | docs-exist | extend tests/docs-exist.test.ts OR new install-script test | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

New test files:
- `src/server/workers/wallpaper.test.ts` (CREATE — covers WALL-01 through WALL-05 via dependency-injected mocks)

Tests to extend:
- `src/client/routes/wallpaper.test.tsx` — add timestamp + 3-col layout cases (WALL-06)
- `tests/docs-exist.test.ts` — add anchors for Phase 9 DEPLOYMENT.md + nssm-install.ps1 ObjectName line

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Wallpaper renders correctly on the 57" Odyssey Neo G9 at native resolution | WALL-07 | Requires the actual hardware | After running the worker in production, log in to Windows, press Win+D, verify the PNG renders edge-to-edge with no resampling artifacts. Confirm display scaling is 100%. |
| Wallpaper updates within ~10s of saving a deadline | WALL-05 | End-to-end timing test requires real Playwright + NSSM | Save a deadline in the app. Watch `data/` for a new `wallpaper-*.png` within 10-12s of the save. Confirm Win+D shows the updated image. |
| 30-min schedule fires even with no activity | WALL-04 | Requires waiting 30+ minutes | Note `data/` mtime of newest wallpaper-*.png. Wait 30+ min with no app activity. Confirm a new file appears. |
| NSSM service runs as user, not LocalSystem | WALL-03 deployment | Verifies the Session 0 fix | After install, run `Get-WmiObject Win32_Service -Filter "Name='CaseCalendar'" \| Select-Object StartName`. Should show `.\<your-username>`, NOT `LocalSystem`. |
| IDesktopWallpaper COM actually applies the wallpaper | WALL-03 | Real COM call cannot be unit-tested | Run `npm run wallpaper:once`. Confirm wallpaper visually updates within seconds. |
| Persistent Chromium memory stays bounded | WALL-01 perf | Long-running observation | Let the worker run for 24h+. Confirm Task Manager shows the node process resident memory plateaus (no leak). |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or manual procedure
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references (wallpaper.test.ts CREATE)
- [ ] No watch-mode flags
- [ ] Feedback latency < 15s
- [ ] `nyquist_compliant: true` set in frontmatter (after Wave 0 wallpaper.test.ts is scaffolded)

**Approval:** pending
