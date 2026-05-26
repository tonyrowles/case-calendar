---
phase: quick-260525-rso
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - scripts/nssm-install.ps1
  - scripts/setup.ps1
autonomous: true
requirements:
  - OPS-03
  - OPS-04
tags: [bug-fix, powershell, nssm, windows, elevation, error-handling]

must_haves:
  truths:
    - "Running scripts/nssm-install.ps1 without Administrator rights aborts immediately with a clear, actionable error message (no nssm install/set calls are attempted)."
    - "Running scripts/setup.ps1 without -SkipService and without Administrator rights aborts BEFORE the LogonUser/password prompts in Step 7, with a clear error message naming -SkipService as an alternative."
    - "Running scripts/setup.ps1 with -SkipService from a non-elevated shell completes Steps 1-6 and 8-9 successfully (no elevation required)."
    - "When nssm install OR any nssm set call fails (non-zero exit code), nssm-install.ps1 aborts with a non-zero exit, propagating failure to setup.ps1 so the `[ok] Service installed` line is never reached on a real failure."
    - "260525-r3d's three scoped `ErrorActionPreference = \"Continue\"` try/finally blocks around nssm status/stop probes remain byte-identical and untouched."
    - "Both scripts remain ASCII-only (no em-dashes, smart quotes, or other non-ASCII) -- regression guard for commits 722be17 and 36af4d6."
  artifacts:
    - path: "scripts/nssm-install.ps1"
      provides: "Elevated-only NSSM installer with strict exit-code gating on every install/set call"
      contains: "IsInRole.*Administrator, Invoke-Nssm"
    - path: "scripts/setup.ps1"
      provides: "Setup wrapper that elevation-checks at Step 7 entry (after -SkipService bypass)"
      contains: "IsInRole.*Administrator"
  key_links:
    - from: "scripts/setup.ps1 (Step 7)"
      to: "scripts/nssm-install.ps1"
      via: "& $PsExe with -ExecutionPolicy Bypass -File"
      pattern: "nssm-install\\.ps1"
    - from: "scripts/nssm-install.ps1 (Invoke-Nssm helper)"
      to: "each `nssm install` and `nssm set` call site"
      via: "Invoke-Nssm install ... / Invoke-Nssm set ..."
      pattern: "Invoke-Nssm"
---

<objective>
Fix the silent service-install failure where running `scripts\setup.ps1` (or `scripts\nssm-install.ps1` directly) without Administrator rights produced a false-success exit. Add elevation pre-checks to both scripts and gate every `nssm install`/`nssm set` call on `$LASTEXITCODE` via a small `Invoke-Nssm` helper.

Purpose: Eliminate the failure mode where NSSM emits `Access is denied.` ten times and the wrapper reports `[ok] Service CaseCalendar installed (not yet started)`. Real installs only; loud aborts on missing elevation.

Output:
- `scripts/nssm-install.ps1` with a 4th pre-flight elevation check + an `Invoke-Nssm` helper used at every install/set call site.
- `scripts/setup.ps1` with an elevation pre-check at the top of Step 7 (after `-SkipService` short-circuit, before the LogonUser prompt).
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/STATE.md
@CLAUDE.md
@scripts/nssm-install.ps1
@scripts/setup.ps1
@.planning/quick/260525-r3d-fix-nssm-install-ps1-first-run-failure-i/260525-r3d-SUMMARY.md

<critical_preserved_regions>
Quick task 260525-r3d (commit f740423) added three scoped `$ErrorActionPreference = "Continue"` try/finally blocks in `scripts/nssm-install.ps1`. These MUST remain byte-identical:

- **Lines 70-77** -- scoped Continue around the `nssm status` existence probe (writes `$serviceExists`).
- **Lines 81-87** -- scoped Continue around the `nssm stop $ServiceName confirm 2>&1 | Out-Null` call.
- **Lines 91-103** -- scoped Continue around the polling `while ($waited -lt 30)` loop that re-runs `nssm status` waiting for SERVICE_STOPPED.
- **Line 104** -- the bare `nssm remove $ServiceName confirm | Out-Null` is INTENTIONALLY unwrapped; a real remove failure SHOULD abort the script. Do NOT wrap it in Invoke-Nssm or any exit-code gate.

If your edit touches any of these line ranges (other than to renumber after inserting the new pre-flight check above line 46), revert and re-apply only the additive changes.
</critical_preserved_regions>

<implementation_pattern>
The preferred pattern (chosen during planning, not a discretion call) is a top-of-script helper function:

```powershell
function Invoke-Nssm {
  & nssm @args
  if ($LASTEXITCODE -ne 0) {
    Write-Error "nssm $($args -join ' ') failed with exit code $LASTEXITCODE"
    exit 1
  }
}
```

Place the helper definition AFTER the param block and AFTER `Set-StrictMode` / `$ErrorActionPreference = "Stop"`, but BEFORE the pre-flight checks (so the helper is available everywhere). Recommended placement: a new block between line 23 and line 25.

Then convert each of the following call sites:
- Line 114: `nssm install $ServiceName $nodeExe $serverJs` -> `Invoke-Nssm install $ServiceName $nodeExe $serverJs`
- Lines 115-123 (nine `nssm set ...` lines) -> `Invoke-Nssm set ...` each
- Line 139 (conditional `nssm set $ServiceName ObjectName $LogonUser $LogonPassword`) -> `Invoke-Nssm set $ServiceName ObjectName $LogonUser $LogonPassword`

Total Invoke-Nssm call sites after the edit: **1 install + 10 set = 11** (the ObjectName set is conditional on `$LogonUser -ne ""`, but it still counts as a call site for the grep gate).

DO NOT convert the preserved probe calls (lines 73, 84, 96, 104) -- those are inside (or just after) the scoped-Continue blocks and have intentional non-strict semantics.
</implementation_pattern>
</context>

<tasks>

<task type="auto">
  <name>Task 1: Add elevation check + Invoke-Nssm helper + gate every install/set call in nssm-install.ps1</name>
  <files>scripts/nssm-install.ps1</files>
  <action>
Make three additive edits to `scripts/nssm-install.ps1`:

**Edit A -- Add `Invoke-Nssm` helper after the strict-mode header.**
Insert a new block immediately after line 23 (`$ErrorActionPreference = "Stop"`) and before line 25 (the start of pre-flight check 1). The helper invokes nssm with splatted args and exits 1 on any non-zero exit code. Use the exact body shown in `<implementation_pattern>` above. Add a one-line comment above it explaining its purpose ("# Helper: gate every nssm install/set on $LASTEXITCODE -- prevents silent install failures from reaching the success footer.").

**Edit B -- Add pre-flight check 3/4 (elevation) between current line 44 and current line 46.**
Use the exact idiom from the required_fix (with the actionable error message). The block goes after the NSSM-on-PATH check (currently ending at line 44) and before the build-artifact check (currently starting at line 46). Adjust the comment header numbering: rename the existing "Pre-flight check 3: build artifacts must exist" to "Pre-flight check 4: build artifacts must exist". The new check uses the standard PS 5.1-compatible WindowsPrincipal/WindowsBuiltInRole.Administrator pattern. Error message must literally include the phrase "Right-click PowerShell or Windows Terminal, choose 'Run as Administrator', then re-run this script." (use straight ASCII apostrophes, no smart quotes).

**Edit C -- Convert every nssm install/set call site to Invoke-Nssm.**
Replace each of the following 11 call sites:
- Line 114: `nssm install $ServiceName $nodeExe $serverJs`
- Line 115: `nssm set $ServiceName AppDirectory $InstallDir`
- Line 116: `nssm set $ServiceName AppEnvironmentExtra "TZ=America/Los_Angeles" "NODE_ENV=production"`
- Line 117: `nssm set $ServiceName AppStdout (Join-Path $logsDir "case-calendar.log")`
- Line 118: `nssm set $ServiceName AppStderr (Join-Path $logsDir "case-calendar.err")`
- Line 119: `nssm set $ServiceName AppRotateFiles 1`
- Line 120: `nssm set $ServiceName AppRotateOnline 1`
- Line 121: `nssm set $ServiceName AppRotateBytes 10485760`
- Line 122: `nssm set $ServiceName AppExit Default Restart`
- Line 123: `nssm set $ServiceName Start SERVICE_AUTO_START`
- Line 139: `nssm set $ServiceName ObjectName $LogonUser $LogonPassword` (inside the `if ($LogonUser -ne "")` block)

Each becomes `Invoke-Nssm <args-as-before>` with identical positional arguments.

**Hard constraints (failure to respect any of these is a regression):**
- DO NOT modify lines 70-77, 81-87, 91-103, or line 104 (260525-r3d's preserved blocks; see `<critical_preserved_regions>`). Their line numbers will shift due to inserted code above them; verify by content, not by line number.
- DO NOT introduce non-ASCII characters. Use straight quotes (`'` U+0027 and `"` U+0022) and ASCII hyphens (`-` U+002D). No em-dashes (U+2014), en-dashes (U+2013), or smart quotes.
- DO NOT change any Write-Host instructional output at the bottom of the file (current lines 150-160).
- DO NOT alter the `New-Item -ItemType Directory -Force -Path $logsDir | Out-Null` line (current line 112). That is not an nssm call; leave it bare.
  </action>
  <verify>
    <automated>
# All gates from a Linux WSL shell at repo root /home/fatduck/case-calendar.
# Each line is a single shell command; treat failure of any one as task failure.

# 1. ASCII-only across both files.
if grep -nP '[^\x00-\x7F]' scripts/nssm-install.ps1 scripts/setup.ps1; then echo FAIL: non-ASCII present; exit 1; fi

# 2. Elevation check present in nssm-install.ps1.
test "$(grep -c 'IsInRole.*Administrator' scripts/nssm-install.ps1)" -ge 1 || { echo FAIL: elevation check missing in nssm-install.ps1; exit 1; }

# 3. Invoke-Nssm helper defined and used 11 times in nssm-install.ps1
#    (1 definition + 11 call sites = 12 occurrences of the token).
test "$(grep -c 'Invoke-Nssm' scripts/nssm-install.ps1)" -eq 12 || { echo FAIL: expected 12 Invoke-Nssm occurrences (1 def + 11 calls), got $(grep -c 'Invoke-Nssm' scripts/nssm-install.ps1); exit 1; }

# 4. No raw `nssm install` or `nssm set` calls remain outside Invoke-Nssm body / comments.
#    Strip the helper definition line and comment lines, then count.
test "$(grep -v '^#' scripts/nssm-install.ps1 | grep -v 'function Invoke-Nssm' | grep -v '& nssm @args' | grep -cE '^[^#]*\bnssm (install|set)\b')" -eq 0 || { echo FAIL: unguarded nssm install/set call still present; exit 1; }

# 5. 260525-r3d preserved blocks intact: at least 3 scoped Continue blocks
#    AND at least 3 corresponding restorations.
test "$(grep -c 'ErrorActionPreference = "Continue"' scripts/nssm-install.ps1)" -ge 3 || { echo FAIL: r3d Continue blocks regressed; exit 1; }
test "$(grep -c 'ErrorActionPreference = \$prevEAP' scripts/nssm-install.ps1)" -ge 3 || { echo FAIL: r3d restoration blocks regressed; exit 1; }

# 6. The bare nssm remove call is still present (intentionally unguarded per r3d).
grep -q 'nssm remove \$ServiceName confirm | Out-Null' scripts/nssm-install.ps1 || { echo FAIL: r3d intentional bare nssm remove call missing; exit 1; }

# 7. Pre-flight section still has all four checks in order.
grep -q 'Pre-flight check 1' scripts/nssm-install.ps1 && grep -q 'Pre-flight check 2' scripts/nssm-install.ps1 && grep -q 'Pre-flight check 3' scripts/nssm-install.ps1 && grep -q 'Pre-flight check 4' scripts/nssm-install.ps1 || { echo FAIL: pre-flight check numbering broken; exit 1; }

# 8. Optional pwsh parse-check.
if command -v pwsh >/dev/null 2>&1; then pwsh -NoProfile -Command "try { [void][System.Management.Automation.Language.Parser]::ParseFile('scripts/nssm-install.ps1', [ref]\$null, [ref]\$null); 'OK: parse' } catch { Write-Error \$_; exit 1 }"; else echo "SKIP: pwsh not installed (parse-check deferred to user's Windows host)"; fi

echo "OK: all nssm-install.ps1 gates pass"
    </automated>
  </verify>
  <done>
- `Invoke-Nssm` helper function defined exactly once near the top of the script.
- Pre-flight check 3 (elevation) inserted between NSSM-PATH check and build-artifact check; build-artifact check renumbered to 4.
- All 11 `nssm install` / `nssm set` call sites now use `Invoke-Nssm`.
- All 8 automated gates pass; gate 9 (pwsh parse) either passes or documents "SKIP: pwsh not installed".
- 260525-r3d's three scoped Continue blocks and the bare `nssm remove` are unchanged.
- File remains ASCII-only.
  </done>
</task>

<task type="auto">
  <name>Task 2: Add elevation pre-check to setup.ps1 Step 7 (inside -SkipService bypass, before LogonUser prompt)</name>
  <files>scripts/setup.ps1</files>
  <action>
Make a single additive edit to `scripts/setup.ps1`:

**Edit -- Insert elevation pre-check between current line 304 and current line 305.**

After the `Write-Step "NSSM service install"` line (current line 304) and before `if ($LogonUser -eq "") {` (current line 305), insert exactly this block:

```powershell
  $principal = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
  if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Write-Error "Administrator rights required to install the Windows service. Close this terminal, right-click PowerShell (or Windows Terminal), choose 'Run as Administrator', and re-run .\scripts\setup.ps1. To skip the service install entirely, re-run with -SkipService."
    exit 1
  }
```

Indentation: two spaces, matching the rest of the `if (-not $SkipService)` block body.

**Placement rationale (do NOT relocate):**
- Inside the `if (-not $SkipService)` block, so `-SkipService` users skip the elevation requirement entirely (matches the comment at line 18: admin needed only for NSSM steps).
- After `Write-Step "NSSM service install"`, so the user gets the visual "==> NSSM service install" header before the error -- otherwise the error appears with no breadcrumb of which step failed.
- BEFORE the `if ($LogonUser -eq "")` prompt at line 305 -- elevation failure must happen BEFORE the user types their username and password into the secure prompt, only to watch nssm-install.ps1 deny everything.

**Hard constraints:**
- DO NOT modify Steps 1-6 or Steps 8-9.
- DO NOT modify the existing `[ok] Service $ServiceName installed (not yet started)` line at current line 323. With the elevation check + Invoke-Nssm gating in place, that line is now reached only on a real success.
- DO NOT modify the "Start CaseCalendar now?" branch (current lines 325-334).
- ASCII-only. Use straight quotes and ASCII hyphens.
  </action>
  <verify>
    <automated>
# 1. ASCII-only.
if grep -nP '[^\x00-\x7F]' scripts/setup.ps1; then echo FAIL: non-ASCII in setup.ps1; exit 1; fi

# 2. Elevation check present.
test "$(grep -c 'IsInRole.*Administrator' scripts/setup.ps1)" -ge 1 || { echo FAIL: elevation check missing in setup.ps1; exit 1; }

# 3. Error message mentions -SkipService as the escape hatch.
grep -q 'Administrator rights required to install the Windows service' scripts/setup.ps1 || { echo FAIL: required error message missing; exit 1; }
grep -q -- '-SkipService' scripts/setup.ps1 || { echo FAIL: -SkipService reference missing from error; exit 1; }

# 4. Block placement: elevation check appears AFTER "NSSM service install" Write-Step
#    AND BEFORE the LogonUser prompt. Use awk to assert ordering of three anchors.
awk '
  /Write-Step "NSSM service install"/ { step_line = NR }
  /IsInRole.*Administrator/             { elev_line = NR }
  /if \(\$LogonUser -eq ""\)/           { prompt_line = NR }
  END {
    if (step_line && elev_line && prompt_line && step_line < elev_line && elev_line < prompt_line) {
      print "OK: ordering correct (step="step_line", elev="elev_line", prompt="prompt_line")"
      exit 0
    } else {
      print "FAIL: ordering wrong or anchor missing (step="step_line", elev="elev_line", prompt="prompt_line")"
      exit 1
    }
  }
' scripts/setup.ps1 || exit 1

# 5. Elevation check is inside the `if (-not $SkipService)` block.
#    Anchor: the elevation block line number must be AFTER the `if (-not $SkipService) {` line
#    AND BEFORE the next unindented closing brace at column 1 that closes that block (Step 7 end).
awk '
  /^if \(-not \$SkipService\) \{/ { open_line = NR }
  open_line && /^\}/ && NR > open_line && !close_line { close_line = NR }
  /IsInRole.*Administrator/      { elev_line = NR }
  END {
    if (open_line && close_line && elev_line && open_line < elev_line && elev_line < close_line) {
      print "OK: elevation check inside Step 7 block (open="open_line", elev="elev_line", close="close_line")"
      exit 0
    } else {
      print "FAIL: elevation check NOT inside Step 7 -SkipService block (open="open_line", elev="elev_line", close="close_line")"
      exit 1
    }
  }
' scripts/setup.ps1 || exit 1

# 6. The post-install success line is unchanged (regression guard for the "false success" path).
grep -q 'Service \$ServiceName installed (not yet started)' scripts/setup.ps1 || { echo FAIL: post-install message altered; exit 1; }

# 7. Optional pwsh parse-check.
if command -v pwsh >/dev/null 2>&1; then pwsh -NoProfile -Command "try { [void][System.Management.Automation.Language.Parser]::ParseFile('scripts/setup.ps1', [ref]\$null, [ref]\$null); 'OK: parse' } catch { Write-Error \$_; exit 1 }"; else echo "SKIP: pwsh not installed (parse-check deferred to user's Windows host)"; fi

echo "OK: all setup.ps1 gates pass"
    </automated>
  </verify>
  <done>
- Elevation pre-check inserted at the top of Step 7, inside the `if (-not $SkipService)` block, after `Write-Step` and before the LogonUser prompt.
- All 6 automated gates pass; gate 7 (pwsh parse) either passes or documents "SKIP".
- ASCII-only.
- The `[ok] Service ... installed` line on current line 323 is unchanged (no longer a lie because the upstream elevation check now ensures it only fires on a real success).
- `-SkipService` users are unaffected (the elevation check is gated by the `if (-not $SkipService)` block).
  </done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| user shell -> Windows SCM (Service Control Manager) | NSSM invokes Windows service APIs that require Administrator. The boundary's auth check was previously absent; this plan adds an explicit pre-check on the user-shell side of the boundary. |
| setup.ps1 -> nssm-install.ps1 sub-script | Wrapper trusted to surface failures of the sub-script via `$LASTEXITCODE`. Previously the sub-script returned 0 on swallowed install failures, defeating this trust. Plan restores it via per-call `$LASTEXITCODE` gating. |

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation Plan |
|-----------|----------|-----------|-------------|-----------------|
| T-rso-01 | Tampering | Windows SCM via nssm CLI | mitigate | Elevation pre-check refuses to attempt SCM writes from a non-Administrator context, eliminating the partial-state risk where some `nssm set` calls succeed while others fail. |
| T-rso-02 | Repudiation | nssm install/set failure swallowed by sub-script | mitigate | `Invoke-Nssm` helper gates each call on `$LASTEXITCODE`; first failure causes `exit 1` with a Write-Error citing the failed args, surfacing in setup.ps1's wrapper failure path. |
| T-rso-03 | Information Disclosure | Error message text | accept | Error messages name the script and remediation steps but do not expose credentials, secrets, or system paths beyond what Windows itself prints. Low risk; no PII. |
| T-rso-04 | Denial of Service | Aborting on elevation failure | accept | Intentional abort with actionable remediation. The previous false-success path was the actual harm; loud abort is the correct posture. |
| T-rso-05 | Elevation of Privilege | The elevation check itself | mitigate | Uses the standard `WindowsPrincipal.IsInRole(WindowsBuiltInRole::Administrator)` API. This is the read-only OS-provided check; it does not request, grant, or impersonate elevation. No new privilege surface is introduced. |
</threat_model>

<verification>
After both tasks complete, run from repo root:

```sh
# Combined sanity sweep across both files.
grep -nP '[^\x00-\x7F]' scripts/nssm-install.ps1 scripts/setup.ps1 || echo "OK: ASCII only across both files"
echo "Invoke-Nssm count (expect 12): $(grep -c 'Invoke-Nssm' scripts/nssm-install.ps1)"
echo "Elevation checks (expect >=1 each):"
echo "  nssm-install.ps1: $(grep -c 'IsInRole.*Administrator' scripts/nssm-install.ps1)"
echo "  setup.ps1:        $(grep -c 'IsInRole.*Administrator' scripts/setup.ps1)"
echo "r3d preserved (expect >=3 each):"
echo "  scoped Continue:  $(grep -c 'ErrorActionPreference = "Continue"' scripts/nssm-install.ps1)"
echo "  prevEAP restore:  $(grep -c 'ErrorActionPreference = \$prevEAP' scripts/nssm-install.ps1)"
echo "Unguarded nssm install/set in nssm-install.ps1 (expect 0):"
grep -v '^#' scripts/nssm-install.ps1 | grep -v 'function Invoke-Nssm' | grep -v '& nssm @args' | grep -cE '^[^#]*\bnssm (install|set)\b'
```

Expected output: all counts match. Any non-zero unguarded count or any non-ASCII match indicates a regression.
</verification>

<success_criteria>
- `scripts/nssm-install.ps1` has an `Invoke-Nssm` helper definition near the top, 11 `Invoke-Nssm` call sites (1 install + 10 set), and a pre-flight elevation check between the NSSM-PATH and build-artifact checks.
- `scripts/setup.ps1` has an elevation check at the top of Step 7, inside the `if (-not $SkipService)` block, after `Write-Step "NSSM service install"` and before the `if ($LogonUser -eq "")` prompt.
- 260525-r3d's three scoped Continue blocks and the bare `nssm remove` call are byte-identical to commit f740423.
- Both files remain ASCII-only (no em-dashes, smart quotes, or any non-ASCII characters).
- All verification gates in both Task 1 and Task 2 `<verify>` blocks pass.
- A non-elevated `pwsh -ExecutionPolicy Bypass -File .\scripts\nssm-install.ps1` invocation now exits non-zero with the Administrator-required error message BEFORE any nssm install/set call is attempted (manual Windows verification, deferred to user).
- A non-elevated `.\scripts\setup.ps1 -SkipService` invocation still completes Steps 1-6 and 8-9 without error (manual Windows verification, deferred to user).
</success_criteria>

<output>
Create `.planning/quick/260525-rso-fix-silent-service-install-failure-add-a/260525-rso-SUMMARY.md` when done.
</output>
