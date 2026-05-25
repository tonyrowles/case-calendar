---
phase: quick-260525-jev
plan: 01
type: execute
wave: 1
depends_on: []
files_modified: [scripts/nssm-install.ps1]
autonomous: true
requirements: [QUICK-260525-jev]

must_haves:
  truths:
    - "scripts/nssm-install.ps1 contains only ASCII bytes (0x20-0x7E plus CR/LF/TAB)"
    - "scripts/nssm-install.ps1 still parses as valid PowerShell with all original behavior preserved"
    - "All four em-dashes that broke Windows PowerShell 5.1 parsing (lines 8, 18, 108, 116) are replaced with the project's established ASCII convention ( -- )"
  artifacts:
    - path: "scripts/nssm-install.ps1"
      provides: "PowerShell 5.1-parseable NSSM service installer"
      contains: "nssm install"
  key_links:
    - from: "scripts/nssm-install.ps1"
      to: "Windows PowerShell 5.1 parser"
      via: "ASCII-only source bytes (no UTF-8 mojibake when read as Windows-1252)"
      pattern: "no bytes outside 0x00-0x7F"
---

<objective>
Fix Windows PowerShell 5.1 parse error in scripts/nssm-install.ps1.

Purpose: Windows PowerShell 5.1 (powershell.exe, not pwsh) reads non-BOM UTF-8 files as
Windows-1252. The four em-dashes (—, U+2014, UTF-8 bytes E2 80 94) on lines 8, 18, 108,
and 116 become mojibake `â€"` (3 bytes) under that misinterpretation. At line 108 this
desynchronizes the closing `"` of the `Write-Host` string, producing the misleading
"Missing closing '}' in statement block" error reported at line 100. This is the exact
same root cause as commit 1c11fe2 which fixed scripts/setup.ps1.

Output: scripts/nssm-install.ps1 with every non-ASCII byte replaced by an ASCII
equivalent, matching the convention established by 1c11fe2 (em-dash -> ` -- `).
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@./CLAUDE.md
@scripts/nssm-install.ps1
@scripts/setup.ps1

<interfaces>
<!-- No code interfaces. This is a mechanical text replacement in a PowerShell file. -->
<!-- Reference: commit 1c11fe2 established the project convention for ASCII-fying
     PowerShell scripts that must parse under Windows PowerShell 5.1. -->

Convention from commit 1c11fe2 (scripts/setup.ps1 fix):
- em-dash `—` (U+2014) in prose  -->  ` -- ` (space, double-dash, space)
- Curly/smart quotes (`"` `"` `'` `'`) --> straight ASCII quotes (`"` and `'`)
- Ellipsis `…` (U+2026) --> `...`
- En-dash `–` (U+2013) --> `-`

Verified non-ASCII occurrences in scripts/nssm-install.ps1 (LC_ALL=C grep -nP '[^\x00-\x7F]'):
  Line   8: "Re-running is safe — idempotent: stops and removes the prior service before"
  Line  18: '  [string]$LogonUser = "",          # e.g. ".\yourusername" — required for wallpaper apply (Phase 9 Session 0 fix)'
  Line 108: '  Write-Host "Service account set to: $LogonUser (Session 1+ — wallpaper apply enabled)"'
  Line 116: '# Instructions — do NOT auto-start; let the operator verify first'

No other non-ASCII bytes detected. Only em-dashes need replacement.
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: Replace em-dashes in scripts/nssm-install.ps1 with ASCII per project convention</name>
  <files>scripts/nssm-install.ps1</files>
  <action>
    Edit scripts/nssm-install.ps1 to replace every em-dash (U+2014, the `—` character) with the project-established ASCII equivalent ` -- ` (space, two hyphens, space), matching the convention from commit 1c11fe2 which fixed scripts/setup.ps1 for the same root cause.

    Required edits (the em-dash byte sequence E2 80 94 must be removed from each line):
    - Line   8: `# Re-running is safe — idempotent: stops and removes the prior service before`  becomes  `# Re-running is safe -- idempotent: stops and removes the prior service before`
    - Line  18: `  [string]$LogonUser = "",          # e.g. ".\yourusername" — required for wallpaper apply (Phase 9 Session 0 fix)`  becomes  `  [string]$LogonUser = "",          # e.g. ".\yourusername" -- required for wallpaper apply (Phase 9 Session 0 fix)`
    - Line 108: `  Write-Host "Service account set to: $LogonUser (Session 1+ — wallpaper apply enabled)"`  becomes  `  Write-Host "Service account set to: $LogonUser (Session 1+ -- wallpaper apply enabled)"`
    - Line 116: `# Instructions — do NOT auto-start; let the operator verify first`  becomes  `# Instructions -- do NOT auto-start; let the operator verify first`

    Before completing, sweep the entire file once more for any other non-ASCII bytes (curly quotes, ellipsis, en-dash, non-breaking space, etc.) and replace them using the same mapping documented in the `<interfaces>` block. The verification grep will catch anything missed.

    Constraints:
    - Use the Edit tool (not Bash heredoc or sed) so the change is reviewable as a diff.
    - DO NOT modify any other line. Behavior, indentation, parameter defaults, and NSSM command sequence must be byte-identical to the original except for the em-dash replacements.
    - DO NOT modify scripts/setup.ps1 (already fixed; only used as a reference for the convention).
    - DO NOT add a BOM. Keep the file as plain UTF-8 (which is now identical to ASCII since all bytes are <= 0x7E).
    - DO NOT add any new comments, headers, or documentation about the fix; the commit message will record the rationale.
  </action>
  <verify>
    <automated>test -z "$(LC_ALL=C grep -P '[^\x00-\x7F\r\n\t]' scripts/nssm-install.ps1)" &amp;&amp; echo OK_ASCII || (echo FAIL_NON_ASCII; LC_ALL=C grep -nP '[^\x00-\x7F\r\n\t]' scripts/nssm-install.ps1; exit 1)</automated>
    <automated>diff <(git show HEAD:scripts/nssm-install.ps1 | wc -l) <(wc -l &lt; scripts/nssm-install.ps1) &amp;&amp; echo OK_LINE_COUNT || (echo FAIL_LINE_COUNT_CHANGED; exit 1)</automated>
    <automated>grep -c 'nssm install $ServiceName $nodeExe $serverJs' scripts/nssm-install.ps1 | grep -q '^1$' &amp;&amp; echo OK_NSSM_INSTALL_PRESERVED || (echo FAIL_NSSM_LINE_MISSING; exit 1)</automated>
    <automated>grep -c '^if ($LogonUser -ne "") {' scripts/nssm-install.ps1 | grep -q '^1$' &amp;&amp; echo OK_LOGONUSER_BLOCK_PRESERVED || (echo FAIL_LOGONUSER_BLOCK_CHANGED; exit 1)</automated>
  </verify>
  <done>
    All four `<verify>` gates emit OK_*. Specifically:
    1. `LC_ALL=C grep -P '[^\x00-\x7F\r\n\t]' scripts/nssm-install.ps1` returns no matches (file is pure ASCII + CR/LF/TAB).
    2. Line count is identical to the pre-edit version (no lines added or removed).
    3. The canonical `nssm install` invocation line is intact.
    4. The `if ($LogonUser -ne "") {` branch that previously held the broken Write-Host on line 108 is structurally intact.
  </done>
</task>

</tasks>

<verification>
- File parses as ASCII-only (Linux-side proxy for "Windows PowerShell 5.1 will not mojibake it").
- File length unchanged (only in-place character substitutions occurred).
- Critical NSSM command lines and control-flow blocks preserved verbatim except for the documented em-dash replacements.
- Manual cross-platform parse check is not possible from this Linux host; correctness rests on the byte-level guarantee (zero high bytes => Windows-1252 and UTF-8 produce identical character streams => no mojibake => no parse error).
</verification>

<success_criteria>
- scripts/nssm-install.ps1 contains zero bytes outside [0x09, 0x0A, 0x0D, 0x20-0x7E].
- No semantic changes: every NSSM command, parameter default, control-flow branch, and Write-Host message is preserved (with em-dashes swapped for ` -- `).
- The fix uses the same convention as commit 1c11fe2 (the scripts/setup.ps1 fix), keeping the codebase consistent.
</success_criteria>

<output>
Create `.planning/quick/260525-jev-fix-powershell-5-1-parse-error-in-nssm-i/260525-jev-01-SUMMARY.md` when done, documenting:
- Which lines were modified (8, 18, 108, 116)
- The exact replacement used (`—` -> ` -- `)
- Verification commands that passed
- Reference to commit 1c11fe2 as the convention source
</output>
