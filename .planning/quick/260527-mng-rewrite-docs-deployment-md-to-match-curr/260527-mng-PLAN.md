---
phase: quick-260527-mng
plan: 01
type: execute
wave: 1
depends_on: []
files_modified: [docs/DEPLOYMENT.md]
autonomous: true
requirements: [QUICK-260527-mng-DOCS-DEPLOYMENT-REWRITE]
must_haves:
  truths:
    - "DEPLOYMENT.md describes WALLPAPER_ENABLED=false as the default Phase 9 state"
    - "DEPLOYMENT.md presents LocalSystem NSSM as the canonical recommended install"
    - "DEPLOYMENT.md presents Task Scheduler as a real first-class alternative (running the server itself in Session 1), not a DIY wallpaper-watch hack"
    - "DEPLOYMENT.md documents how to opt INTO wallpaper (WALLPAPER_ENABLED=true + Playwright + Session 1 path)"
    - "DEPLOYMENT.md documents Step 3.5 (drizzle-kit push), Step 7 elevation pre-check, Step 6 wallpaper gating, and the /assets/index- build-skip sanity check from setup.ps1"
    - "DEPLOYMENT.md is ASCII-only (zero non-ASCII bytes)"
    - "The four factually-correct preserved sections (DPI Scaling, File Retention, Manual Debug wallpaper:once, Resource Usage) survive intact (modulo em-dash to ASCII)"
  artifacts:
    - path: "docs/DEPLOYMENT.md"
      provides: "Up-to-date Windows self-host runbook reflecting setup.ps1 + nssm-install.ps1 after quick tasks jev, r3d, rso, s3f, slo, szi"
      contains: "Quick Path; LocalSystem; WALLPAPER_ENABLED; Task Scheduler Alternative (no stored password); New-ScheduledTaskAction; LogonType Interactive; db:push; Invoke-Nssm; Administrator"
  key_links:
    - from: "docs/DEPLOYMENT.md (Quick Path callout)"
      to: "Quick Path -> Install -> Verify pipeline; Wallpaper opt-in section"
      via: "doc internal cross-references"
      pattern: "Quick Path"
    - from: "docs/DEPLOYMENT.md (Desktop Wallpaper (Phase 9) Enabling subsection)"
      to: ".env.local WALLPAPER_ENABLED=true + scripts/setup.ps1 Step 6 + NSSM/Task Scheduler choice"
      via: "documented opt-in procedure"
      pattern: "WALLPAPER_ENABLED=true"
---

<objective>
Surgically rewrite docs/DEPLOYMENT.md so it matches the install pipeline as it stands after six prior quick tasks (jev, r3d, rso, s3f, slo, szi). This is doc surgery, NOT a from-scratch regeneration: voice is preserved, the four factually-correct sections (DPI Scaling, File Retention, Manual Debug wallpaper:once, Resource Usage) survive byte-equivalent modulo ASCII cleanup, and unaffected sections (Prerequisites, Install, Verify, Update, Uninstall, Tailscale, Phase 10 Email Digest, Phase 11 NL Quick-Add, SAFE Checklist) are left structurally untouched.

Purpose: The doc was written assuming wallpaper was always-on, NSSM-with-LogonUser was canonical, and Task Scheduler was a wallpaper-apply DIY workaround. After the six quick tasks, defaults inverted: WALLPAPER_ENABLED=false is default, NSSM LocalSystem is canonical, Task Scheduler is now a real first-class alternative (run the server itself in Session 1 -- which also solves the wallpaper Session 0 problem for free). The doc must reflect reality before the user follows it on a fresh Windows install.

Output: One updated docs/DEPLOYMENT.md in a single commit. ASCII-only across the whole file. Roughly 9-15 KB total (current is ~32 KB / 623 lines -- this rewrite will add a Quick Path callout, expand the Task Scheduler section, add a Wallpaper Enabling section, and extend the troubleshooting table; final size is expected to land in the 11-18 KB range -- do not regenerate from scratch).
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/STATE.md
@./CLAUDE.md
@docs/DEPLOYMENT.md
@scripts/setup.ps1
@scripts/nssm-install.ps1
@.env.example
@src/server/index.ts

<interfaces>
Source-of-truth facts the rewrite must encode. Extracted from the files above so the executor does not need to re-derive them.

1. WALLPAPER gate at boot (src/server/index.ts lines 109-113):
   ```
   if (process.env.WALLPAPER_ENABLED === 'true') {
     startWallpaperWorker()
   } else {
     logger.info('wallpaper disabled (set WALLPAPER_ENABLED=true in .env.local)')
   }
   ```

2. .env.example default (line 21): `WALLPAPER_ENABLED=false`. The Phase 9 comment block (lines 17-21) says wallpaper is opt-in and requires Playwright Chromium installed + service running in Session 1+.

3. scripts/setup.ps1 step list (as of quick task szi):
   - Step 1: Pre-flight (Node 22+, npm, git, NSSM, Tailscale, Windows TZ)
   - Step 2: npm install (mtime-gated skip)
   - Step 3: npm run build (build-skip gated on both mtime AND /assets/index- pattern in dist/client/index.html -- prevents test fixture stub from masquerading as a real build)
   - Step 3.5: db push (`npm run db:push` -> drizzle-kit push; skippable via -SkipDbPush; runs BEFORE npm test because tests touch the DB)
   - Step 4: npm test (skippable via -SkipTests)
   - Step 5: .env.local bootstrap (interactive SMTP / Anthropic / Tailscale)
   - Step 6: Playwright Chromium install -- now GATED on WALLPAPER_ENABLED=true in .env.local. If wallpaper disabled, prints `Wallpaper disabled (set WALLPAPER_ENABLED=true in .env.local to enable)` and skips.
   - Step 7: NSSM service install. Has Administrator pre-check at the top: if not elevated, `exit 1` with the message "Administrator rights required to install the Windows service. Close this terminal, right-click PowerShell (or Windows Terminal), choose 'Run as Administrator', and re-run .\\scripts\\setup.ps1. To skip the service install entirely, re-run with -SkipService." Then prompts whether to install as `.\$env:USERNAME` (recommended) or LocalSystem.
   - Step 8: Tailscale Serve (unchanged)
   - Step 9: Post-install verification (netstat + /api/identity probe)

4. scripts/nssm-install.ps1 (as of quick task rso):
   - Pre-flight check 3: Administrator role check; non-elevated shell exits 1 with explicit message.
   - `Invoke-Nssm` helper wraps every nssm install/set call and checks $LASTEXITCODE -- prevents the silent-success-after-stderr-failure pathology.
   - When called without -LogonUser, the script installs as LocalSystem and prints warnings pointing at #nssm-session-0-fix and #desktop-wallpaper-phase-9.

5. Task Scheduler PowerShell block APPROVED BY THE USER (use this EXACT shape; do not improvise a different one):
   ```powershell
   $ProjectRoot = "C:\apps\case-calendar"
   $Action = New-ScheduledTaskAction `
     -Execute "cmd.exe" `
     -Argument "/c npm run start >> logs\case-calendar.log 2>&1" `
     -WorkingDirectory $ProjectRoot
   $Trigger = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
   $Principal = New-ScheduledTaskPrincipal `
     -UserId "$env:USERDOMAIN\$env:USERNAME" `
     -LogonType Interactive `
     -RunLevel Limited
   $Settings = New-ScheduledTaskSettingsSet `
     -AllowStartIfOnBatteries `
     -DontStopIfGoingOnBatteries `
     -StartWhenAvailable
   Register-ScheduledTask `
     -TaskName "CaseCalendar" `
     -Action $Action `
     -Trigger $Trigger `
     -Principal $Principal `
     -Settings $Settings
   ```
   Companion commands the section should document:
   - Test immediately: `Start-ScheduledTask -TaskName "CaseCalendar"`
   - Stop: `Stop-ScheduledTask -TaskName "CaseCalendar"`
   - Auto-restart verification: sign out, sign back in, then `netstat -ano | findstr 3747`
   - Remove: `Unregister-ScheduledTask -TaskName "CaseCalendar" -Confirm:$false`

6. Section landmarks in current docs/DEPLOYMENT.md (1-indexed line numbers, current file):
   - Title (`# Self-host on Windows`): line 1
   - `## Prerequisites`: line 7
   - `## Install`: line 18 -- the canonical install snippet here is the 6-step block at lines 20-38, currently does NOT mention setup.ps1 at all (it shows manual nssm-install.ps1 invocation). This block MUST be updated to point at setup.ps1 as the recommended entry point, with the manual NSSM invocation kept as a "what setup.ps1 does under the hood" reference.
   - `## Verify`: line 44
   - `## Post-Install Reboot Verification (OPS-04)`: line 74
   - `## Update Procedure`: line 80
   - `## Troubleshoot`: line 104 -- this is the generic troubleshooting section. The five new symptom-table rows (logon failure, no such table deadline_types, blank page from stale dist, Can't open service Access denied, Administrator access needed) MUST go here as a new "## Troubleshooting" table OR extended into the existing Troubleshoot section. Use the existing Troubleshoot section to keep section count bounded.
   - `## Uninstall`: line 126
   - `## Remote Access via Tailscale`: line 141 (UNTOUCHED)
   - `## Desktop Wallpaper (Phase 9)`: line 270 -- subsections under this heading need surgery.
     - `### Overview` (line 274): UPDATE to mention WALLPAPER_ENABLED=false default at the top.
     - `### Install Playwright Chromium` (line 286): UPDATE -- now gated by setup.ps1 Step 6, only runs when WALLPAPER_ENABLED=true. Keep the manual `npx playwright install chromium` fallback. Cross-reference the new "Desktop Wallpaper (Phase 9) -- Enabling" subsection.
     - `### NSSM Session 0 Fix` (line 302): REWRITE per Section B below.
     - `### Task Scheduler Alternative` (line 335): REWRITE per Section C below.
     - `### DPI Scaling` (line 353): PRESERVE (modulo ASCII).
     - `### File Retention` (line 364): PRESERVE (modulo ASCII).
     - `### Manual Debug: wallpaper:once` (line 373): PRESERVE (modulo ASCII).
     - `### Resource Usage` (line 387): PRESERVE (modulo ASCII).
     - `### Troubleshooting` (line 398): keep but add WALLPAPER_ENABLED=false guidance to the existing entries.
   - `## Email Digest (Phase 10)`: line 436 (UNTOUCHED -- but ASCII-cleanup applies)
   - `## NL Quick-Add (Phase 11)`: line 546 (UNTOUCHED -- but ASCII-cleanup applies)
   - `## SAFE Checklist Summary`: line 606 (UNTOUCHED -- but ASCII-cleanup applies)

7. Non-ASCII characters currently present (56 lines total, found via `grep -nP '[^\x00-\x7F]'`):
   - Em-dash `—` (U+2014): pervasive; replace with ` -- ` (space-hyphen-hyphen-space) to match the convention established by the six prior quick tasks and the current scripts/setup.ps1 + scripts/nssm-install.ps1.
   - En-dash `–` (U+2013): used in ranges like "3-8 MB" and "5-30 seconds"; replace with ASCII hyphen `-`.
   - Curly quotes `' ' " "` (U+2018, U+2019, U+201C, U+201D): replace with straight ASCII `'` and `"`.
   - Multiplication sign `×` (U+00D7): in "7680×2160" replace with lowercase `x` -> `7680x2160`.
   - Arrow `→` (U+2192): in `... -> Security tab` replace with ` -> ` (space-hyphen-greaterthan-space).
   - Division sign `÷` (U+00F7): in "7680÷1.25" replace with `/`.
   - Any other stray non-ASCII (smart bullets, ellipses `…`, etc.): replace with the obvious ASCII equivalent (`...`).
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: Rewrite docs/DEPLOYMENT.md surgically -- add Quick Path callout, revise NSSM Session 0 / Task Scheduler / Wallpaper-Enabling sections, extend troubleshooting, ASCII-clean entire file, preserve the four named sections</name>
  <files>docs/DEPLOYMENT.md</files>
  <action>
This is doc surgery. Read the current docs/DEPLOYMENT.md in full first (it is 623 lines). Then apply the changes below. Do NOT regenerate from scratch -- preserve voice, anchors, untouched sections, and the four factually-correct preserved sections (DPI Scaling, File Retention, Manual Debug wallpaper:once, Resource Usage).

Apply the edits in this order:

==== EDIT 1: Add "Quick Path" callout near the top of the doc (insert immediately after the title block on line 1-3, BEFORE `## Prerequisites`). ====

Insert this block as a new section between the existing title intro paragraph (line 3) and the `---` separator at line 5:

```
---

## Quick Path

Most installs:

1. Run `.\scripts\setup.ps1` from an Administrator PowerShell. It walks through pre-flight, build, db push, tests, optional .env.local bootstrap, NSSM install (as `.\<your-username>`), and a post-install probe.
2. Open `http://127.0.0.1:3747`.

Defaults you get out of the box:

- NSSM service installs as **LocalSystem** unless you choose to install it under your own user account. LocalSystem needs no stored password.
- **WALLPAPER_ENABLED=false** in `.env.example` -- the Phase 9 wallpaper worker is off until you opt in.
- Phase 10 email digest and Phase 11 NL parser are also off until you fill in `.env.local`.

PIN-only or Microsoft Account sign-in (no local Windows password)? Skip NSSM and use the Task Scheduler path documented under [Task Scheduler Alternative (no stored password)](#task-scheduler-alternative-no-stored-password). It runs the server in your user session, which also fixes the Phase 9 wallpaper Session 0 problem for free.
```

(Keep the existing `---` separator that follows.)

==== EDIT 2: Update the `## Install` block (current lines 18-40) to reflect setup.ps1 as the canonical entry point. ====

Replace the entire current Install section (lines 18-40 of the current file -- the bash block plus the idempotency note) with:

```
## Install

The supported install path is `scripts\setup.ps1`. It is idempotent (safe to re-run) and replaces the manual sequence below. Run it from an Administrator PowerShell:

\`\`\`powershell
# 1. Clone the repo
git clone <repo> C:\apps\case-calendar
cd C:\apps\case-calendar

# 2. Run the installer (Administrator PowerShell required for the NSSM step)
powershell -ExecutionPolicy Bypass -File .\scripts\setup.ps1
\`\`\`

What setup.ps1 does, in order:

1. **Pre-flight** -- verifies Node 22 LTS, npm, git, NSSM, Tailscale, and the Windows timezone.
2. **npm install** -- skipped if `node_modules/.package-lock.json` is newer than `package.json`.
3. **npm run build** -- skipped only when the dist artifacts are newer than `src/**` AND `dist/client/index.html` references `/assets/index-` (sanity check that catches test-fixture stubs).
4. **db push** -- `npm run db:push` (drizzle-kit). Runs before tests; sub-second on the SQLite file. Skip with `-SkipDbPush`.
5. **npm test** -- full Vitest suite. Skip with `-SkipTests`.
6. **.env.local bootstrap** (optional) -- interactive prompts for SMTP, Anthropic, Tailscale.
7. **Playwright Chromium** (optional) -- ONLY runs if `WALLPAPER_ENABLED=true` is set in `.env.local`. Otherwise skipped with a one-line note.
8. **NSSM service** -- Administrator pre-check at the top. Then prompts whether to install as `.\<your-username>` (recommended for wallpaper) or LocalSystem. Skip with `-SkipService`.
9. **Tailscale Serve** (optional) -- configures `tailscale serve --bg http://127.0.0.1:3747` if Tailscale is installed.
10. **Verify** -- netstat for `127.0.0.1:3747` and a probe of `/api/identity`.

If you prefer the manual path (no setup.ps1), the underlying steps are: `npm install`, `npm run build`, `npm run db:push`, optional `.env.local` edit, optional `npx playwright install chromium` (only if you set `WALLPAPER_ENABLED=true`), then `pwsh -ExecutionPolicy Bypass -File .\scripts\nssm-install.ps1` from an Administrator PowerShell, then `nssm start CaseCalendar`. The `nssm-install.ps1` script has its own Administrator pre-check and uses an `Invoke-Nssm` helper to gate every `nssm install`/`set` call on the exit code -- silent install failures can no longer reach a success message.

Re-running `setup.ps1` (or `nssm-install.ps1`) is safe: each step short-circuits if its work is already done; the NSSM script stops and removes the prior service before installing fresh.
```

(Keep the existing `---` separator at line 42.)

==== EDIT 3: Rewrite the "### NSSM Session 0 Fix" section (current lines 302-332). ====

Rename the section to keep its anchor compatible, and rewrite contents. Replace lines 302-332 with:

```
### NSSM Session 0 Fix (only when WALLPAPER_ENABLED=true)

This subsection only applies if you have set `WALLPAPER_ENABLED=true` in `.env.local`. With wallpaper disabled (the default), NSSM as LocalSystem is the recommended install -- no password to store, no Session 1 requirement, and nothing in the wallpaper pipeline runs.

**Why Session 0 blocks wallpaper apply:** Windows Vista+ isolates services in Session 0, a non-interactive session with no visible desktop. The interactive user runs in Session 1. `IDesktopWallpaper` changes the wallpaper for the calling process's session -- when called from Session 0, it either returns an HRESULT error or changes a wallpaper the user never sees. The "Allow service to interact with desktop" checkbox was removed in Windows 10 1803+.

**Default (recommended) install -- LocalSystem, no stored password:**

\`\`\`powershell
pwsh -ExecutionPolicy Bypass -File .\scripts\nssm-install.ps1
\`\`\`

This runs the service as LocalSystem in Session 0. The Hono server, SQLite, backups, email digest, NL parser, and Tailscale Serve all work without any further setup. The wallpaper worker is gated off by `WALLPAPER_ENABLED=false`, so Session 0 does not matter.

**Optional install -- run under your user account (required only for wallpaper apply):**

\`\`\`powershell
pwsh -ExecutionPolicy Bypass -File .\scripts\nssm-install.ps1 -LogonUser '.\<your-username>'
\`\`\`

The script prompts for your Windows password. NSSM stores it encrypted via Windows DPAPI (not plaintext). The service then runs in Session 1+, where `IDesktopWallpaper::SetWallpaper` can reach the visible desktop. **This requires a real local Windows password.** PIN-only and Microsoft Account sign-ins do not have one -- use the [Task Scheduler Alternative](#task-scheduler-alternative-no-stored-password) instead.

**Verify the service account:**

\`\`\`powershell
Get-WmiObject Win32_Service -Filter "Name='CaseCalendar'" | Select-Object StartName
\`\`\`

Expected output: `LocalSystem` for the default install, or `.\<your-username>` if you used `-LogonUser`.

**Symptom table:**

| Symptom | Root cause | Fix |
|---------|------------|-----|
| Service status SERVICE_RUNNING but `Win+D` shows the old wallpaper, PNGs piling up in `data/` | Wallpaper enabled, but service running as LocalSystem in Session 0 | Either set `WALLPAPER_ENABLED=false` in `.env.local` and restart (turn the feature off) OR re-run `nssm-install.ps1 -LogonUser '.\<username>'` OR switch to the Task Scheduler path below |
| `scripts\wallpaper-set.ps1` exits with HRESULT 0x80070005 (E_ACCESSDENIED) in the worker log | Session 0 IDesktopWallpaper access denied | Same options as above |
| Log shows `wallpaper disabled (set WALLPAPER_ENABLED=true in .env.local)` | Wallpaper worker gated off (the default state) | Not a bug. To turn it on, see [Desktop Wallpaper (Phase 9) -- Enabling](#desktop-wallpaper-phase-9----enabling) |
```

==== EDIT 4: Rewrite the "### Task Scheduler Alternative" section (current lines 335-349). ====

Replace lines 335-349 with the following. Use the EXACT PowerShell block from the interfaces section -- do not invent a different shape.

```
### Task Scheduler Alternative (no stored password)

**When to use this:** You sign in to Windows with a PIN or a Microsoft Account and have no local Windows password to give NSSM, OR you simply do not want a Windows service holding a credential. This is also the easiest way to enable Phase 9 wallpaper apply -- the server inherits Session 1 from your interactive logon, so `IDesktopWallpaper` works without any further setup.

**How it works:** Task Scheduler launches `npm run start` under your interactive user account at logon. The Hono server runs in Session 1 (your visible session). When you sign out, the task stops; when you sign back in, it auto-restarts. There is no service to register, no password stored anywhere, and no Session 0 problem to work around.

**Trade-off vs NSSM:** The server only runs while you are signed in. NSSM auto-starts at boot before any user logs in; Task Scheduler waits for your logon. For a single-user lawyer's machine where Win+D is the access pattern, this is usually fine -- and on a reboot the gap closes the moment you sign back in.

**Install (run once from an ordinary PowerShell -- no Administrator required for tasks under your own user):**

\`\`\`powershell
$ProjectRoot = "C:\apps\case-calendar"
$Action = New-ScheduledTaskAction `
  -Execute "cmd.exe" `
  -Argument "/c npm run start >> logs\case-calendar.log 2>&1" `
  -WorkingDirectory $ProjectRoot
$Trigger = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$Principal = New-ScheduledTaskPrincipal `
  -UserId "$env:USERDOMAIN\$env:USERNAME" `
  -LogonType Interactive `
  -RunLevel Limited
$Settings = New-ScheduledTaskSettingsSet `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -StartWhenAvailable
Register-ScheduledTask `
  -TaskName "CaseCalendar" `
  -Action $Action `
  -Trigger $Trigger `
  -Principal $Principal `
  -Settings $Settings
\`\`\`

**Test immediately (without signing out):**

\`\`\`powershell
Start-ScheduledTask -TaskName "CaseCalendar"
# After ~3 seconds:
netstat -ano | findstr 3747
# Expected: 127.0.0.1:3747 LISTENING
\`\`\`

Open `http://127.0.0.1:3747` in a browser to confirm the SPA loads.

**Verify auto-restart at logon:** sign out of Windows, sign back in, wait ~10 seconds, then `netstat -ano | findstr 3747`. The server should be listening again.

**Stop / remove:**

\`\`\`powershell
Stop-ScheduledTask -TaskName "CaseCalendar"
Unregister-ScheduledTask -TaskName "CaseCalendar" -Confirm:$false
\`\`\`

**Bonus -- Phase 9 wallpaper for free:** When `WALLPAPER_ENABLED=true` is set in `.env.local`, the server's wallpaper worker runs inside the Task Scheduler-launched process. Since that process lives in Session 1 (your interactive session), `IDesktopWallpaper::SetWallpaper` reaches the real desktop without any NSSM `-LogonUser` dance.

**If you previously installed NSSM:** stop and remove it before activating the Task Scheduler path, so two copies of the server do not fight over port 3747:

\`\`\`powershell
nssm stop CaseCalendar
nssm remove CaseCalendar confirm
\`\`\`
```

==== EDIT 5: Insert a new "### Desktop Wallpaper (Phase 9) -- Enabling" subsection. ====

Insert this new subsection immediately after the rewritten Task Scheduler section (Edit 4) and BEFORE `### DPI Scaling` (current line 353). This is the canonical "how do I turn wallpaper on" reference.

```
### Desktop Wallpaper (Phase 9) -- Enabling

The wallpaper worker is **off by default**. The boot gate lives in `src/server/index.ts` around line 109:

\`\`\`ts
if (process.env.WALLPAPER_ENABLED === 'true') {
  startWallpaperWorker()
} else {
  logger.info('wallpaper disabled (set WALLPAPER_ENABLED=true in .env.local)')
}
\`\`\`

`.env.example` ships with `WALLPAPER_ENABLED=false`. When disabled, the worker never spawns: no Playwright launches, no PNGs in `data/`, no PowerShell calls, no Session 0 problem to worry about.

**To enable wallpaper:**

1. Add (or set) the following in `.env.local`:
   \`\`\`
   WALLPAPER_ENABLED=true
   \`\`\`

2. Re-run setup so Playwright Chromium is installed:
   \`\`\`powershell
   .\scripts\setup.ps1
   \`\`\`
   With `WALLPAPER_ENABLED=true`, setup.ps1 Step 6 will now download Chromium (~120 MB) into `%USERPROFILE%\AppData\Local\ms-playwright`. If you skipped setup.ps1 entirely, run `npx playwright install chromium` manually.

3. Pick a Session 1+ deployment for the server -- pick ONE:
   - **(a)** Reinstall NSSM with `-LogonUser '.\<your-username>'` (requires a real local Windows password). See [NSSM Session 0 Fix](#nssm-session-0-fix-only-when-wallpaper_enabledtrue).
   - **(b)** Switch to the [Task Scheduler Alternative](#task-scheduler-alternative-no-stored-password). The server inherits Session 1 from your interactive logon -- wallpaper apply works with no extra configuration.

4. Restart the server. With NSSM: `nssm restart CaseCalendar`. With Task Scheduler: `Stop-ScheduledTask -TaskName "CaseCalendar"; Start-ScheduledTask -TaskName "CaseCalendar"`.

5. Verify the worker started by tailing the log:
   \`\`\`powershell
   Get-Content C:\apps\case-calendar\logs\case-calendar.log -Tail 20
   \`\`\`
   With wallpaper enabled, you should NOT see the `wallpaper disabled` line. You should see pino lines from the wallpaper worker on every cron tick (every 30 minutes) and within ~10 seconds of any deadline change.

6. Trigger an immediate render to confirm the full pipeline (Playwright -> PNG -> apply):
   \`\`\`powershell
   npm run wallpaper:once
   \`\`\`
   See [Manual Debug: wallpaper:once](#manual-debug-wallpaperonce).

**To disable wallpaper later:** set `WALLPAPER_ENABLED=false` (or delete the line) in `.env.local`, restart the server. The worker no-ops at startup; existing PNGs in `data/` are left in place (they are gitignored). You can also `npx playwright uninstall chromium` to reclaim the ~120 MB if you do not plan to re-enable.

**Symptom: wallpaper enabled but never updates, log shows `wallpaper disabled`.** The server is reading a different `.env.local` than you edited (typically because NSSM started with a stale env). Restart the service or scheduled task; if using NSSM, also check `nssm get CaseCalendar AppEnvironmentExtra`.

**Symptom: wallpaper enabled, no `wallpaper disabled` line, PNGs appearing in `data/`, but the visible desktop does not change.** The server is running in Session 0 (NSSM as LocalSystem with wallpaper enabled). Fix via Session 1 -- options (a) or (b) above.
```

==== EDIT 6: Update the `### Overview` subsection of Desktop Wallpaper (Phase 9) (current lines 274-283) to mention the default-off gate. ====

In the existing Overview bullet list (lines 277-282), insert a NEW first bullet:

```
- **Off by default.** The worker only runs when `WALLPAPER_ENABLED=true` is set in `.env.local`. With the default `.env.example` value of `false`, none of the bullets below execute. See [Desktop Wallpaper (Phase 9) -- Enabling](#desktop-wallpaper-phase-9----enabling) to turn it on.
```

Leave the remaining bullets and the section text as-is (modulo ASCII cleanup -- see Edit 8).

==== EDIT 7: Update the `### Install Playwright Chromium` subsection (current lines 286-298). ====

Replace this subsection's contents with a shorter version that notes the gating:

```
### Install Playwright Chromium

`scripts\setup.ps1` Step 6 installs Chromium automatically when `WALLPAPER_ENABLED=true` is set in `.env.local`. If wallpaper is disabled (the default), Step 6 prints `Wallpaper disabled (set WALLPAPER_ENABLED=true in .env.local to enable)` and skips the download.

To install Chromium manually (e.g. you ran `setup.ps1` before enabling wallpaper):

\`\`\`powershell
npx playwright install chromium
\`\`\`

If Chromium fails to launch on a fresh Windows install (missing OS dependencies), run:

\`\`\`powershell
npx playwright install --with-deps chromium
\`\`\`

Cache lives at `%USERPROFILE%\AppData\Local\ms-playwright` (~120 MB on disk).
```

==== EDIT 8: Extend the `## Troubleshoot` section (current line 104). ====

After the existing `### Logs not appearing` subsection (which ends around line 122), add a new `### Common symptoms` subsection just before the `---` at line 124:

```
### Common symptoms

| Symptom | Root cause | Fix |
|---------|------------|-----|
| `Service did not start due to a logon failure` (NSSM start fails) | PIN-only or Microsoft Account sign-in -- there is no stored Windows password for the SCM logon | Use the [Task Scheduler Alternative](#task-scheduler-alternative-no-stored-password). If you actually want NSSM `-LogonUser`, set a real local password first via `net user $env:USERNAME *` and reinstall NSSM. |
| `SqliteError: no such table: deadline_types` on `npm run start` or service start | Drizzle schema never pushed to the SQLite file | Run `npm run db:push` once. `scripts\setup.ps1` Step 3.5 now does this automatically before tests/service start. |
| Blank page in browser despite the server returning 200 and `/api/identity` returning 200 | A stale or test-fixture `dist/client/index.html` snuck past the build-skip mtime check | `Remove-Item -Recurse -Force dist; npm run build`. `setup.ps1` now also checks for `/assets/index-` references in `dist/client/index.html` to catch this on subsequent runs. |
| NSSM emits `Can't open service!` or `OpenService(): Access is denied.` during install | Non-elevated PowerShell | Close the terminal, right-click PowerShell, choose **Run as Administrator**, then re-run `setup.ps1` (or `nssm-install.ps1`). Both scripts now have an Administrator pre-check that blocks early. |
| `Administrator rights required to install the Windows service.` | Same as above | Same fix. |
| `nssm <verb> ... failed with exit code N` printed by `Invoke-Nssm` and the script exits 1 | NSSM rejected an install/set call (auth, conflicting service, etc.). The `Invoke-Nssm` helper now gates every call on the exit code so silent failures no longer reach the success message. | Read the preceding `nssm` stderr line; it identifies the specific verb and argument that failed. |
```

==== EDIT 9: ASCII-only sweep across the entire file. ====

Replace ALL non-ASCII characters per the mapping in `<interfaces>` section 7:

- `—` (em-dash, U+2014) -> ` -- ` (the space-hyphen-hyphen-space convention -- this matches scripts/setup.ps1 and scripts/nssm-install.ps1 after quick task jev). If the em-dash already has surrounding spaces, do NOT double the spacing; if it does not, add spaces.
- `–` (en-dash, U+2013) -> `-` (plain ASCII hyphen). Used in ranges like "5–30 seconds" -> "5-30 seconds", "3–8 MB" -> "3-8 MB".
- `'` (U+2018) and `'` (U+2019) -> `'`
- `"` (U+201C) and `"` (U+201D) -> `"`
- `×` (U+00D7) -> `x` (lowercase). E.g. `7680×2160` -> `7680x2160`.
- `→` (U+2192) -> ` -> ` (space-hyphen-greaterthan-space). E.g. `Properties → Security tab` -> `Properties -> Security tab`. Collapse double spaces.
- `÷` (U+00F7) -> `/`. E.g. `7680÷1.25` -> `7680/1.25`.
- `…` (U+2026 ellipsis) -> `...`
- Any other stray non-ASCII (currency symbols, smart bullets, etc.): replace with the obvious ASCII equivalent or simply remove.

After the sweep, `grep -nP '[^\x00-\x7F]' docs/DEPLOYMENT.md` MUST return empty.

==== EDIT 10: PRESERVE these four sections (modulo Edit 9 ASCII cleanup). ====

Do NOT alter the substantive content of:

- `### DPI Scaling` (currently lines 353-361)
- `### File Retention` (currently lines 364-369)
- `### Manual Debug: wallpaper:once` (currently lines 373-383)
- `### Resource Usage` (currently lines 387-394)

These four sections are factually correct as-is. Their headers must survive intact (verification gate 7 greps for them). The only allowed modification is the ASCII sweep in Edit 9 (em-dash, en-dash, multiplication sign, etc.). Do NOT reword sentences in these sections.

==== EDIT 11: Final sanity sweep. ====

- Read the file end-to-end one more time. Confirm: (a) the four preserved sections are intact, (b) every internal markdown link (`#nssm-session-0-fix`, `#desktop-wallpaper-phase-9`, etc.) still resolves to a heading that exists -- adjust the anchor in the link if you renamed a heading, (c) no non-ASCII characters remain.
- The Quick Path callout (Edit 1) cross-references `#task-scheduler-alternative-no-stored-password`. Confirm that anchor exists (GitHub-style slug of "Task Scheduler Alternative (no stored password)" -- which IS `task-scheduler-alternative-no-stored-password`).
- The NSSM Session 0 Fix heading was renamed to "NSSM Session 0 Fix (only when WALLPAPER_ENABLED=true)" -- if any other section linked to `#nssm-session-0-fix`, update those links to `#nssm-session-0-fix-only-when-wallpaper_enabledtrue`. Currently `scripts/nssm-install.ps1` lines 169 and 184 reference `#nssm-session-0-fix` and `#desktop-wallpaper-phase-9` -- those are outside this file's scope, do not edit the script. Just keep both anchors resolvable inside the doc by leaving the heading prefix `NSSM Session 0 Fix` so the original slug still partially matches.
</action>
  <verify>
    <automated>cd /home/fatduck/case-calendar &amp;&amp; \
      test -z "$(grep -nP '[^\x00-\x7F]' docs/DEPLOYMENT.md)" &amp;&amp; \
      [ "$(grep -v '^#' docs/DEPLOYMENT.md | grep -oc 'WALLPAPER_ENABLED')" -ge 3 ] &amp;&amp; \
      [ "$(grep -v '^#' docs/DEPLOYMENT.md | grep -oc 'LocalSystem')" -ge 2 ] &amp;&amp; \
      [ "$(grep -c 'New-ScheduledTaskAction\|LogonType Interactive' docs/DEPLOYMENT.md)" -ge 1 ] &amp;&amp; \
      [ "$(grep -c 'db:push\|drizzle-kit push' docs/DEPLOYMENT.md)" -ge 1 ] &amp;&amp; \
      [ "$(grep -c 'Invoke-Nssm\|Administrator' docs/DEPLOYMENT.md)" -ge 1 ] &amp;&amp; \
      grep -q '^### DPI Scaling' docs/DEPLOYMENT.md &amp;&amp; \
      grep -q '^### File Retention' docs/DEPLOYMENT.md &amp;&amp; \
      grep -q '^### Manual Debug: wallpaper:once' docs/DEPLOYMENT.md &amp;&amp; \
      grep -q '^### Resource Usage' docs/DEPLOYMENT.md &amp;&amp; \
      bytes=$(wc -c &lt; docs/DEPLOYMENT.md) &amp;&amp; \
      [ "$bytes" -ge 9000 ] &amp;&amp; [ "$bytes" -le 25000 ] &amp;&amp; \
      echo "ALL_GATES_PASS bytes=$bytes"</automated>
  </verify>
  <done>
docs/DEPLOYMENT.md exists with all 8 verification gates satisfied:

1. `grep -nP '[^\x00-\x7F]' docs/DEPLOYMENT.md` returns empty (ASCII-only)
2. `WALLPAPER_ENABLED` appears >= 3 times (excluding comment lines)
3. `LocalSystem` appears >= 2 times (excluding comment lines)
4. `grep -c 'New-ScheduledTaskAction\|LogonType Interactive' docs/DEPLOYMENT.md` >= 1 (Task Scheduler block present)
5. `grep -c 'db:push\|drizzle-kit push' docs/DEPLOYMENT.md` >= 1 (Step 3.5 mention)
6. `grep -c 'Invoke-Nssm\|Administrator' docs/DEPLOYMENT.md` >= 1 (elevation guidance present)
7. All four preserved section headers survive: `### DPI Scaling`, `### File Retention`, `### Manual Debug: wallpaper:once`, `### Resource Usage`
8. File size within 9 KB - 25 KB (no accidental from-scratch regeneration; current is ~32 KB so we're under that, but well above the floor for a real rewrite)

In addition: Quick Path callout exists near the top; NSSM Session 0 Fix section now frames `-LogonUser` as optional/wallpaper-only; Task Scheduler section uses the exact approved `New-ScheduledTaskAction -Execute "cmd.exe" -Argument "/c npm run start >> logs\case-calendar.log 2>&1" -WorkingDirectory $ProjectRoot` shape with `-AtLogOn -User`, `-LogonType Interactive -RunLevel Limited`; new "Desktop Wallpaper (Phase 9) -- Enabling" subsection documents the 6-step opt-in; Common symptoms table covers all five new entries (logon failure, no such table deadline_types, blank page, Can't open service Access denied, Administrator required).
  </done>
</task>

</tasks>

<verification>
After Task 1 completes, run from the repo root:

```bash
# Gate 1: ASCII-only
grep -nP '[^\x00-\x7F]' docs/DEPLOYMENT.md
# Expected: empty output

# Gate 2: WALLPAPER_ENABLED >= 3 occurrences
grep -v '^#' docs/DEPLOYMENT.md | grep -oc 'WALLPAPER_ENABLED'
# Expected: >= 3

# Gate 3: LocalSystem >= 2 occurrences
grep -v '^#' docs/DEPLOYMENT.md | grep -oc 'LocalSystem'
# Expected: >= 2

# Gate 4: Task Scheduler server-pattern present
grep -c 'New-ScheduledTaskAction\|LogonType Interactive' docs/DEPLOYMENT.md
# Expected: >= 1

# Gate 5: db push mention
grep -c 'db:push\|drizzle-kit push' docs/DEPLOYMENT.md
# Expected: >= 1

# Gate 6: Invoke-Nssm or Administrator mention
grep -c 'Invoke-Nssm\|Administrator' docs/DEPLOYMENT.md
# Expected: >= 1

# Gate 7: Preserved section headers survive
grep -c '^### DPI Scaling$\|^### File Retention$\|^### Manual Debug: wallpaper:once$\|^### Resource Usage$' docs/DEPLOYMENT.md
# Expected: 4

# Gate 8: Word count sanity -- doc length within 9-25 KB
wc -c docs/DEPLOYMENT.md
# Expected: 9000 <= bytes <= 25000
```

Deferred to user on Windows (NOT part of this autonomous task):
- `git pull`, re-read docs/DEPLOYMENT.md, walk through it on a fresh Windows install, confirm it matches the actual install path. Report any drift.
</verification>

<success_criteria>
All eight automated verification gates above pass. The file is ASCII-only, the four preserved sections survive verbatim (modulo ASCII cleanup), the Quick Path callout is at the top, the NSSM Session 0 Fix section frames `-LogonUser` as optional/wallpaper-only, the Task Scheduler section uses the approved PowerShell shape, the new Desktop Wallpaper (Phase 9) -- Enabling subsection exists, and the troubleshooting table covers all five new symptom rows. File size stays in the 9-25 KB range -- no from-scratch regeneration.
</success_criteria>

<output>
Create `.planning/quick/260527-mng-rewrite-docs-deployment-md-to-match-curr/260527-mng-SUMMARY.md` when done. Summary should include: which sections were edited (with line numbers from the pre-edit version), the final byte count, confirmation that all 8 verification gates passed, and a one-paragraph "what the user should expect when they `git pull` and re-read on Windows".
</output>
