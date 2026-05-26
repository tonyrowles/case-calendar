---
phase: quick-260525-szi
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - tests/serve-static.test.ts
  - scripts/setup.ps1
autonomous: true
requirements:
  - QUICK-260525-szi
must_haves:
  truths:
    - "Running `npm test` no longer mutates dist/client/index.html (SHA256 stable before/after)"
    - "tests/serve-static.test.ts still passes all 5 cases against a fixture index.html"
    - "scripts/setup.ps1 will rebuild instead of skip when dist/client/index.html is a stub (<1024 bytes or missing /assets/index- reference)"
    - "Both modified files remain ASCII-only (no em-dashes, no smart quotes)"
  artifacts:
    - path: "tests/serve-static.test.ts"
      provides: "Backup-and-restore of real dist/client/index.html across the test run"
      contains: "originalIndexHtml"
    - path: "scripts/setup.ps1"
      provides: "Content-sanity gate on the build-skip optimization"
      contains: "indexSize"
  key_links:
    - from: "tests/serve-static.test.ts beforeAll"
      to: "tests/serve-static.test.ts afterAll"
      via: "describe-scoped `originalIndexHtml: Buffer | null` capturing the real file before fixture write and restoring it after the suite"
      pattern: "originalIndexHtml"
    - from: "scripts/setup.ps1 build-skip block"
      to: "dist/client/index.html content"
      via: "size + `/assets/index-` substring check that forces $buildStale=$true when the artifact looks like a stub"
      pattern: "/assets/index-"
---

<objective>
Fix the regression where `tests/serve-static.test.ts` corrupts `dist/client/index.html` with a 97-byte fixture and `scripts/setup.ps1`'s mtime-only build-skip then happily serves that fixture as the production frontend. Two minimal edits, ASCII-only, single atomic commit:

1. `tests/serve-static.test.ts` — back up the real `dist/client/index.html` in `beforeAll` and restore it in `afterAll` (or remove the fixture if no original existed).
2. `scripts/setup.ps1` — after the existing mtime check, add a defense-in-depth content sanity check (size >= 1024 bytes AND content references `/assets/index-`); if it looks like a stub, force `$buildStale = $true` so the next `setup.ps1` invocation rebuilds.

Purpose: the user just shipped a blank-page production bug because of this exact interaction. The brute-force `rm -rf dist && npm run build` unblocked them, but the bug recurs every time tests run after a successful build. This plan removes both the cause (test leakage) and adds a guardrail (setup.ps1 rejects stub artifacts).

Output: a single commit modifying the two files; SHA256 of `dist/client/index.html` is stable across `npm test`; all 613 tests still pass.
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@CLAUDE.md
@.planning/STATE.md

<interfaces>
<!-- Current state of the two files being modified. -->
<!-- Read these line ranges directly; do not re-explore the codebase. -->

From tests/serve-static.test.ts (current, lines 13-56):
- File header comment at line 13-14 currently says: `index.html is part of the real build and left` (this is the lie that justified the bug — must be rewritten or removed).
- describe block starts at line 22.
- Inside describe scope, lines 23-25 declare: `clientDir`, `indexPath`, `assetPath`.
- Lines 26-28 declare: `app: Hono<...>` and `prevNodeEnv: string | undefined`.
- `beforeAll(async () => {` at line 30.
  - Line 33: `fs.mkdirSync(path.join(clientDir, 'assets'), { recursive: true })`
  - Lines 34-38: `fs.writeFileSync(indexPath, '<!doctype html>...<div id="root"></div></body></html>', 'utf-8')` — unconditional overwrite.
  - Line 39: `fs.writeFileSync(assetPath, 'console.log("fixture")', 'utf-8')`
  - Lines 42-43: NODE_ENV swap.
  - Lines 48-49: dynamic import of `../src/server/index.js` and `app = mod.app`.
- `afterAll(() => {` at line 52.
  - Lines 53-54: restore prevNodeEnv.
  - Line 55: `try { fs.unlinkSync(assetPath) } catch { /* fixture cleanup — ignore if missing */ }` — NOTE: this line contains an em-dash (non-ASCII). The replacement must use ASCII.
- Lines 58-97: the 5 tests. Do not touch them. Their assertions:
  - `/assets/test-fixture.js` returns 200 with immutable Cache-Control
  - `/settings` falls back to index.html (asserts body contains `<div id="root"></div>` — fixture HTML satisfies this)
  - `/api/...unknown` returns 404 JSON
  - `/api` (no trailing slash) returns 404 JSON (CR-03)
  - Production CORS rejects `localhost:3747` (WR-02)

From scripts/setup.ps1 (current, lines 155-170):
- Line 156: `$distServer = Join-Path $ProjectRoot "dist\server\src\server\index.js"`
- Line 157: `$distClient = Join-Path $ProjectRoot "dist\client\index.html"`
- Line 158: `$buildStale = $true`
- Lines 159-163: existing mtime block — keep as-is.
- Line 164: `if ($buildStale) { ... }` — the consumer.
- The new content-sanity check must be inserted between line 162's closing brace (`if ($newestSource -lt $oldestArtifact) { $buildStale = $false }`) and line 163's closing brace of the outer `if ((Test-Path $distServer) -and (Test-Path $distClient))`, so the size+pattern check runs only when both artifacts exist.
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: Patch test backup/restore and setup.ps1 content-sanity gate (single commit)</name>
  <files>tests/serve-static.test.ts, scripts/setup.ps1</files>
  <action>
Two edits in one task, one commit at the end. ASCII-only across both files (six prior quick tasks established this; em-dashes in PowerShell trigger parse errors and the project convention extends the rule to all touched files).

EDIT 1 — tests/serve-static.test.ts

(a) Rewrite the file-header docstring lines 13-14. The current text reads `Fixtures: a minimal dist/client/ tree is created in beforeAll and the asset file is cleaned up in afterAll (index.html is part of the real build and left).` Replace with a brief honest one-liner such as: `Fixtures: a minimal dist/client/ tree is created in beforeAll; afterAll restores the real index.html (if any was backed up) and removes the test-owned asset file.` Use ASCII only.

(b) Inside the `describe` block, immediately after the existing declarations (`prevNodeEnv: string | undefined` on line 28), add a new describe-scoped declaration:

  let originalIndexHtml: Buffer | null = null

(MUST be at describe block scope, not module scope, so each test run starts fresh. MUST be named exactly `originalIndexHtml` — verification gate greps this token.)

(c) In `beforeAll`, before the existing `fs.writeFileSync(indexPath, ...)` call (currently lines 34-38), add a backup step that captures the real file's contents if it exists. Keep the existing mkdirSync first. Insert between mkdirSync and the indexPath writeFileSync:

  if (fs.existsSync(indexPath)) {
    originalIndexHtml = fs.readFileSync(indexPath)
  }

Add a brief ASCII comment on the line above explaining: backing up the real index.html so afterAll can restore it (previously the 97-byte fixture leaked into dist/client/ and was served as the production page).

(d) In `afterAll`, after the existing `try { fs.unlinkSync(assetPath) } catch { ... }` line, add restore logic. Also rewrite the existing catch comment to use ASCII (`/* test-owned, ignore */` instead of the current em-dashed `/* fixture cleanup — ignore if missing */`).

  if (originalIndexHtml !== null) {
    fs.writeFileSync(indexPath, originalIndexHtml)
  } else {
    try { fs.unlinkSync(indexPath) } catch { /* nothing to restore */ }
  }

Do NOT change anything else in the file — leave all 5 tests, the NODE_ENV swap, and the dynamic import exactly as they are.

EDIT 2 — scripts/setup.ps1

After the existing mtime check (currently line 162: `if ($newestSource -lt $oldestArtifact) { $buildStale = $false }`) and BEFORE the closing brace of the outer `if ((Test-Path $distServer) -and (Test-Path $distClient))` block (currently line 163), insert a content-sanity check:

  # Defense in depth: even if mtimes say fresh, a real Vite build must look like one.
  # tests/serve-static.test.ts used to leave a 97-byte fixture in dist/client/index.html;
  # that would otherwise sneak past the mtime check and be served as the production page.
  # A real Vite-generated index.html is ~1-5 KB and references hashed asset bundles.
  if (-not $buildStale) {
    $indexSize    = (Get-Item $distClient).Length
    $indexContent = Get-Content $distClient -Raw -ErrorAction SilentlyContinue
    if ($indexSize -lt 1024 -or ($indexContent -notmatch '/assets/index-')) {
      Write-Warning "dist/client/index.html looks like a stub or fixture ($indexSize bytes, no /assets/index- reference). Rebuilding."
      $buildStale = $true
    }
  }

ASCII only. No em-dashes, no smart quotes, no curly apostrophes. Re-read the inserted block to confirm.

Out of scope (do NOT modify): src/server/index.ts, any other test file, ROADMAP.md, package.json, docs/, .env.example, .env.local, nssm-install.ps1, other scripts.

After both edits, run the verification gates in `<verify>` below. If all pass, stage exactly these two files and create a single commit with message: `fix(quick-260525-szi): stop test from corrupting dist/client/index.html`.
  </action>
  <verify>
    <automated>
# Gate 1 — ASCII-only across both touched files
test -z "$(grep -nP '[^\x00-\x7F]' tests/serve-static.test.ts scripts/setup.ps1)" || { echo "FAIL gate 1: non-ASCII bytes present"; grep -nP '[^\x00-\x7F]' tests/serve-static.test.ts scripts/setup.ps1; exit 1; }

# Gate 2 — backup variable named exactly originalIndexHtml appears >= 3 times (decl + write in beforeAll + read in afterAll restore)
N=$(grep -c 'originalIndexHtml' tests/serve-static.test.ts); [ "$N" -ge 3 ] || { echo "FAIL gate 2: originalIndexHtml count=$N (<3)"; exit 1; }

# Gate 3 — setup.ps1 has the size check (the variable + the warning message both mention indexSize)
N=$(grep -c 'indexSize' scripts/setup.ps1); [ "$N" -ge 2 ] || { echo "FAIL gate 3: indexSize count=$N (<2)"; exit 1; }

# Gate 4 — setup.ps1 asset-pattern check present
N=$(grep -c '/assets/index-' scripts/setup.ps1); [ "$N" -ge 1 ] || { echo "FAIL gate 4: /assets/index- count=$N (<1)"; exit 1; }

# Gate 5 — full test suite green (613 passed, 1 skipped, 0 failures from STATE baseline)
npm test 2>&1 | tee /tmp/szi-test.log
grep -qE 'Tests +([0-9]+ skipped[^|]*\| *)?613 passed' /tmp/szi-test.log || grep -qE '613 passed' /tmp/szi-test.log || { echo "FAIL gate 5: expected 613 passed"; exit 1; }
grep -qE 'failed' /tmp/szi-test.log && grep -qE '[1-9][0-9]* failed' /tmp/szi-test.log && { echo "FAIL gate 5: failures present"; exit 1; } || true

# Gate 6 — THE KEY TEST: SHA256 of dist/client/index.html stable across npm test
if [ ! -f dist/client/index.html ] || [ "$(stat -c%s dist/client/index.html)" -lt 1024 ]; then
  echo "Pre-build: dist/client/index.html missing or stub-sized, running npm run build first"
  npm run build || { echo "FAIL gate 6 prereq: npm run build failed"; exit 1; }
fi
BEFORE=$(sha256sum dist/client/index.html | cut -d' ' -f1)
npm test >/dev/null 2>&1
AFTER=$(sha256sum dist/client/index.html | cut -d' ' -f1)
[ "$BEFORE" = "$AFTER" ] && echo "PASS gate 6: index.html SHA256 stable across test run ($BEFORE)" || { echo "FAIL gate 6: SHA256 changed BEFORE=$BEFORE AFTER=$AFTER"; exit 1; }

# Gate 7 — OPTIONAL pwsh parse-check (skip if not installed; this Linux WSL host typically has no pwsh)
if command -v pwsh >/dev/null 2>&1; then
  pwsh -NoProfile -Command "try { [void]([System.Management.Automation.Language.Parser]::ParseFile('scripts/setup.ps1', [ref]$null, [ref]$null)); 'PASS gate 7: pwsh parsed setup.ps1' } catch { Write-Error \$_; exit 1 }"
else
  echo "SKIP gate 7: pwsh not installed on this host"
fi
    </automated>
  </verify>
  <done>
All 7 gates pass (gate 7 may skip):
- Gate 1: zero non-ASCII bytes in both files
- Gate 2: `originalIndexHtml` appears >= 3 times in tests/serve-static.test.ts
- Gate 3: `indexSize` appears >= 2 times in scripts/setup.ps1
- Gate 4: `/assets/index-` appears >= 1 time in scripts/setup.ps1
- Gate 5: `npm test` reports 613 passed, 0 failed
- Gate 6: SHA256 of dist/client/index.html is byte-identical before and after `npm test` (this is the proof the bug is dead)
- Gate 7: skipped on Linux WSL if pwsh not present, otherwise parses clean

Single commit `fix(quick-260525-szi): stop test from corrupting dist/client/index.html` exists touching only `tests/serve-static.test.ts` and `scripts/setup.ps1`.
  </done>
</task>

</tasks>

<verification>
The 7 gates above are the phase-level verification. Gate 6 (SHA256 stability) is the load-bearing one — it directly proves the test no longer corrupts the real build artifact, which is the bug the user just hit.
</verification>

<success_criteria>
- Single atomic commit covering both files
- All 7 grep/test gates pass on this Linux WSL host (gate 7 may skip)
- Test suite still 613 passed / 1 skipped / 0 failed
- `dist/client/index.html` SHA256 is identical before and after `npm test`
- Both files remain ASCII-only
- Variable named exactly `originalIndexHtml` at describe scope
- setup.ps1 build-skip block now has both the existing mtime check AND the new size+pattern check, in that order, both inside the outer `if ((Test-Path $distServer) -and (Test-Path $distClient))` block
- No edits outside `tests/serve-static.test.ts` and `scripts/setup.ps1`
</success_criteria>

<output>
Create `.planning/quick/260525-szi-fix-serve-static-test-ts-overwriting-dis/260525-szi-SUMMARY.md` when done, recording: the two files modified, gate 6 BEFORE/AFTER SHA256 values, npm test counts, and the commit SHA.
</output>
