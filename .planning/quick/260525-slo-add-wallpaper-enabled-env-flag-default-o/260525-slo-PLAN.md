---
phase: 260525-slo
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - src/server/index.ts
  - .env.example
  - scripts/setup.ps1
autonomous: true
requirements:
  - SLO-01
  - SLO-02
  - SLO-03
must_haves:
  truths:
    - "Server boot without WALLPAPER_ENABLED=true skips startWallpaperWorker() and logs a disabled message"
    - "Server boot WITH WALLPAPER_ENABLED=true calls startWallpaperWorker() normally (existing behavior preserved)"
    - ".env.example documents WALLPAPER_ENABLED=false as the default with an ASCII-only comment block"
    - "scripts/setup.ps1 Step 6 skips Playwright Chromium install when WALLPAPER_ENABLED!=true in .env.local"
    - "scripts/setup.ps1 still skips Playwright when -SkipPlaywright flag passed (existing behavior preserved)"
    - "Existing email.ts EMAIL_DIGEST_ENABLED gate is untouched"
    - "Existing test suite still passes (npm test green)"
  artifacts:
    - path: "src/server/index.ts"
      provides: "Boot-time gate around startWallpaperWorker()"
      contains: "WALLPAPER_ENABLED === 'true'"
    - path: ".env.example"
      provides: "User-facing documentation of the new flag, default off"
      contains: "WALLPAPER_ENABLED=false"
    - path: "scripts/setup.ps1"
      provides: "Install-time gate so Playwright Chromium download is skipped by default"
      contains: "WALLPAPER_ENABLED"
  key_links:
    - from: "src/server/index.ts:109 (gate)"
      to: "src/server/workers/wallpaper.ts startWallpaperWorker()"
      via: "conditional call; worker module itself unchanged"
      pattern: "WALLPAPER_ENABLED === 'true'"
    - from: "scripts/setup.ps1 Step 6"
      to: ".env.local WALLPAPER_ENABLED line"
      via: "Select-String -Pattern '^WALLPAPER_ENABLED=true$'"
      pattern: "WALLPAPER_ENABLED=true"
---

<objective>
Gate the Phase 9 wallpaper functionality behind a new `WALLPAPER_ENABLED` env flag (default `false`), at two enforcement points: server boot (`src/server/index.ts`) and install-time Playwright download (`scripts/setup.ps1`). Document the flag in `.env.example`. Mirror the existing `EMAIL_DIGEST_ENABLED` pattern exactly so the codebase stays consistent.

Purpose: Allow the core app (calendar + list + email digest + NL parser) to run on vanilla NSSM-as-LocalSystem with no Playwright, no interactive-user logon, and no background PNG generation. Phase 9 code stays in the repo, just opt-in.

Output: One atomic commit landing three file edits and (if needed) test fixups, with all 9 grep gates passing.
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/STATE.md
@./CLAUDE.md

<!-- Authoritative pattern to mirror. Do not paraphrase the log string -- copy its shape exactly. -->
@src/server/workers/email.ts

<!-- Target file 1: the boot-time gate goes here, around the existing line 109 call. -->
@src/server/index.ts

<!-- Target file 2: the docs block goes between the email block and the ANTHROPIC_API_KEY block. -->
@.env.example

<!-- Target file 3: the install-time gate goes inside Step 6's existing `if (-not $SkipPlaywright)` branch. -->
@scripts/setup.ps1

<interfaces>
<!-- The pattern to mirror, extracted from src/server/workers/email.ts:168-172 -->

```ts
// 3. Graceful no-op when not configured (EMAIL-02: env-only config)
if (process.env.EMAIL_DIGEST_ENABLED !== 'true') {
  logger.info('email digest disabled (set EMAIL_DIGEST_ENABLED=true in .env.local)')
  return
}
```

Notes for the executor:
- email.ts uses `!== 'true'` because it's a guard-early pattern.
- For index.ts the spec asks for the inverted shape (`=== 'true'` wrapping the call, else logs). Both are symmetric -- "anything other than the string 'true' is off".
- The log message text MUST match the email pattern exactly: lowercase "disabled (set X=true in .env.local)".

Existing imports/values in src/server/index.ts (do NOT re-import):
- `logger` is already in scope and used at line 102.
- `startWallpaperWorker` is already imported (called at line 109).
- `startEmailWorker` call on line 110 must remain untouched.

Existing values in scripts/setup.ps1 (do NOT re-declare):
- `$envLocal` is defined at line 207 (`Join-Path $ProjectRoot ".env.local"`).
- `$SkipPlaywright` is a top-level param.
- `Write-Step`, `Write-Ok`, `Write-Skip`, `Write-Warning`, `Confirm-Continue` helpers are all defined earlier in the file.
- Step 6 currently spans lines 297-317.
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: Land the WALLPAPER_ENABLED gate across all three files in one pass</name>
  <files>src/server/index.ts, .env.example, scripts/setup.ps1</files>
  <action>
Implement the env-flag gate in exactly three places, mirroring the existing EMAIL_DIGEST_ENABLED pattern. Do NOT modify src/server/workers/wallpaper.ts, src/server/workers/email.ts, package.json, ROADMAP.md, docs/DEPLOYMENT.md, or any test file unless step (D) below triggers.

(A) src/server/index.ts -- replace the single line that currently reads:
    startWallpaperWorker()   // WALL-01/02/04/05: fire-and-forget; non-blocking

with the conditional:
    if (process.env.WALLPAPER_ENABLED === 'true') {
      startWallpaperWorker()   // WALL-01/02/04/05: fire-and-forget; non-blocking
    } else {
      logger.info('wallpaper disabled (set WALLPAPER_ENABLED=true in .env.local)')
    }

Rules:
- Preserve the existing inline comment `// WALL-01/02/04/05: fire-and-forget; non-blocking` on the same line as `startWallpaperWorker()` inside the if-branch.
- Use `=== 'true'` (truthy gate around the call), NOT `!== 'true'` (which would invert which branch fires).
- Log message string MUST read exactly: `wallpaper disabled (set WALLPAPER_ENABLED=true in .env.local)` -- lowercase, same parens, same tone as email.ts:170.
- The adjacent `void startEmailWorker()` line and the `logger.info(\`Server listening...\`)` line must NOT be touched.
- `logger` and `startWallpaperWorker` are already in scope -- do not add or change imports.

(B) .env.example -- insert a new section between the existing Phase 10 email block (currently ends at line 15 with `EMAIL_DIGEST_ENABLED=true`) and the Phase 11 ANTHROPIC_API_KEY block (currently starts at line 17). The exact block to insert (ASCII-only, double-dash not em-dash):

```
# Phase 9: Desktop Wallpaper (optional) -- set to enable Playwright-based wallpaper generation + apply.
# When 'false' (default), the wallpaper worker is skipped entirely: no PNGs generated, no PowerShell spawn attempts.
# Enabling requires: Playwright Chromium installed (npx playwright install chromium), and the service running
# in Session 1+ (not LocalSystem) for IDesktopWallpaper to reach the visible desktop. See docs/DEPLOYMENT.md#desktop-wallpaper-phase-9
WALLPAPER_ENABLED=false

```

Leave one blank line between the new block and the Phase 11 comment that begins `# Phase 11: NL Quick-Add ...`. Result should read top-to-bottom: header -> Phase 10 block (unchanged) -> blank line -> new Phase 9 block -> blank line -> Phase 11 block (unchanged).

(C) scripts/setup.ps1 -- modify ONLY Step 6 (currently lines 297-317). Keep the existing `if (-not $SkipPlaywright) { ... } else { Write-Skip "Playwright Chromium (per -SkipPlaywright)" }` outer structure. INSIDE the `if (-not $SkipPlaywright)` block, before the existing `Write-Step "Playwright Chromium install (Phase 9 wallpaper worker)"` line, insert a new `$wallpaperEnabled` check that wraps the existing body.

Final structure of Step 6 must be:

```powershell
if (-not $SkipPlaywright) {
  $wallpaperEnabled = $false
  if (Test-Path $envLocal) {
    $wallpaperEnabled = (Select-String -Path $envLocal -Pattern '^WALLPAPER_ENABLED=true$' -Quiet)
  }
  if (-not $wallpaperEnabled) {
    Write-Step "Playwright Chromium install (Phase 9 wallpaper worker)"
    Write-Skip "Wallpaper disabled (set WALLPAPER_ENABLED=true in .env.local to enable)"
  } else {
    Write-Step "Playwright Chromium install (Phase 9 wallpaper worker)"
    $playwrightCacheDir = Join-Path $env:USERPROFILE "AppData\Local\ms-playwright"
    if (Test-Path $playwrightCacheDir) {
      Write-Skip "Playwright cache already present at $playwrightCacheDir"
    } elseif (Confirm-Continue "Download Chromium for wallpaper rendering? (~120MB)") {
      npx playwright install chromium
      if ($LASTEXITCODE -ne 0) {
        Write-Warning "Playwright install failed. Wallpaper worker will fail to launch until you run: npx playwright install --with-deps chromium"
      } else {
        Write-Ok "Chromium installed"
      }
    } else {
      Write-Skip "Playwright Chromium (wallpaper worker will be disabled until installed)"
    }
  }
} else {
  Write-Skip "Playwright Chromium (per -SkipPlaywright)"
}
```

Rules:
- ASCII-only. No em-dashes. Use `--` in any strings if needed (none of the new strings need them).
- The `Write-Step "Playwright Chromium install (Phase 9 wallpaper worker)"` banner must print exactly once per run when reached -- in both the disabled-branch and the enabled-branch, but never both, because the if/else is mutually exclusive.
- `$envLocal` is already declared earlier (line 207). Do NOT redeclare.
- The `-SkipPlaywright` outer branch wording stays exactly as the existing `Write-Skip "Playwright Chromium (per -SkipPlaywright)"`.
- Hierarchy of skip conditions (most-specific first): (1) `-SkipPlaywright`, (2) WALLPAPER_ENABLED!=true, (3) cache already present, (4) Confirm-Continue rejected.

(D) Test handling -- after edits, run `npm test`. The boot-flag gate is in index.ts (NOT in workers/wallpaper.ts), so:
- src/server/workers/wallpaper.test.ts and src/server/hooks.test.ts should pass unchanged.
- If a test fails because it implicitly relied on the wallpaper worker auto-starting (unlikely given the worker module itself is untouched), set `process.env.WALLPAPER_ENABLED = 'true'` in that test's `beforeEach` (or equivalent setup). Do NOT add new tests for the gate -- verification is by grep, per quick-task scope.
- Document any test fixup in the SUMMARY.md.
  </action>
  <verify>
    <automated>
# All 9 verification gates as one shell pipeline. Each line must succeed.
set -e

# Gate 1: ASCII-only across all touched files
test -z "$(grep -nP '[^\x00-\x7F]' src/server/index.ts .env.example scripts/setup.ps1 src/server/workers/wallpaper.test.ts 2>/dev/null)"

# Gate 2: index.ts conditional present exactly once
[ "$(grep -c \"WALLPAPER_ENABLED === 'true'\" src/server/index.ts)" -eq 1 ]

# Gate 3: index.ts log message matches the email-pattern shape exactly
[ "$(grep -c 'wallpaper disabled (set WALLPAPER_ENABLED=true in .env.local)' src/server/index.ts)" -eq 1 ]

# Gate 4: .env.example has WALLPAPER_ENABLED=false exactly once, and zero other WALLPAPER_ENABLED= lines
[ "$(grep -c '^WALLPAPER_ENABLED=' .env.example)" -eq 1 ]
[ "$(grep -c '^WALLPAPER_ENABLED=false$' .env.example)" -eq 1 ]

# Gate 5: setup.ps1 references WALLPAPER_ENABLED at least twice (Select-String pattern + skip message)
[ "$(grep -c 'WALLPAPER_ENABLED' scripts/setup.ps1)" -ge 2 ]

# Gate 6: setup.ps1 ordering -- $wallpaperEnabled check appears AFTER `if (-not $SkipPlaywright)` AND BEFORE `npx playwright install chromium`
SKIP_LINE=$(grep -n 'if (-not $SkipPlaywright)' scripts/setup.ps1 | head -1 | cut -d: -f1)
WALL_LINE=$(grep -n '\$wallpaperEnabled = \$false' scripts/setup.ps1 | head -1 | cut -d: -f1)
NPX_LINE=$(grep -n 'npx playwright install chromium' scripts/setup.ps1 | head -1 | cut -d: -f1)
[ -n "$SKIP_LINE" ] && [ -n "$WALL_LINE" ] && [ -n "$NPX_LINE" ]
[ "$SKIP_LINE" -lt "$WALL_LINE" ] && [ "$WALL_LINE" -lt "$NPX_LINE" ]

# Gate 7: email.ts EMAIL_DIGEST_ENABLED unchanged -- still 4 occurrences (was 4 at planning time)
[ "$(grep -c 'EMAIL_DIGEST_ENABLED' src/server/workers/email.ts)" -eq 4 ]

# Gate 8: full test suite green
npm test

# Gate 9: optional pwsh parse-check on setup.ps1
if command -v pwsh >/dev/null 2>&1; then
  pwsh -NoProfile -Command "[void][System.Management.Automation.PSParser]::Tokenize((Get-Content -Raw scripts/setup.ps1), [ref]\$null)"
else
  echo "pwsh not available on this host -- Windows parse check deferred to user"
fi

echo "ALL 9 GATES PASSED"
    </automated>
  </verify>
  <done>
    All 9 verification gates pass. One atomic commit lands all three file edits (plus any test fixup if D triggered). The email.ts EMAIL_DIGEST_ENABLED pattern is byte-for-byte untouched. SUMMARY.md records the change and lists any test fixups (likely none).
  </done>
</task>

</tasks>

<verification>
The 9 gates in Task 1's `<automated>` block are exhaustive. No additional phase-level verification needed.

Windows end-to-end checks (deferred to user, NOT executor-blocking):
- With WALLPAPER_ENABLED unset/false in .env.local: server boot logs `wallpaper disabled...`, setup.ps1 Step 6 skips Playwright with `Wallpaper disabled (set WALLPAPER_ENABLED=true in .env.local to enable)`.
- With WALLPAPER_ENABLED=true in .env.local: server boot calls startWallpaperWorker() normally, setup.ps1 Step 6 prompts for Chromium download.
</verification>

<success_criteria>
- src/server/index.ts wraps `startWallpaperWorker()` in `if (process.env.WALLPAPER_ENABLED === 'true')` with an else-branch that logs the disabled message in the exact email-pattern shape.
- .env.example documents the flag with the spec'd comment block and `WALLPAPER_ENABLED=false` default, in the correct position (after Phase 10 block, before Phase 11 block).
- scripts/setup.ps1 Step 6 reads .env.local and skips Playwright install when WALLPAPER_ENABLED!=true, while preserving the existing -SkipPlaywright outer branch and the cache/Confirm-Continue inner branches.
- src/server/workers/wallpaper.ts and src/server/workers/email.ts are byte-for-byte unchanged.
- npm test passes (with at most a beforeEach env-set fixup in one test file, documented in SUMMARY.md).
- One atomic git commit lands all changes.
</success_criteria>

<output>
Create `.planning/quick/260525-slo-add-wallpaper-enabled-env-flag-default-o/260525-slo-SUMMARY.md` recording:
- Files touched and the exact diff shape (3-line conditional in index.ts, 5-line block in .env.example, ~15-line restructure in setup.ps1).
- Whether any test required a beforeEach env-set fixup (and which test, if so).
- Confirmation that all 9 grep gates passed.
- Note that Windows end-to-end verification is deferred to the user.
</output>
