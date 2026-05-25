---
phase: 11-natural-language-quick-add
plan: "01"
subsystem: server/lib
tags: [nl-parser, anthropic, di-seam, tool-use, NL-02]
requirements: [NL-02]

dependency_graph:
  requires:
    - src/shared/lib/date.ts (parseLocalDate — SAFE-03 date validation)
    - src/server/logger.ts (pino structured logging)
    - "@anthropic-ai/sdk (0.98.0 — messages.create with tool_choice)"
  provides:
    - parseDeadline(text, typeNames, today): ParsedDeadline
    - setAnthropicImpl(fn) — DI seam for test isolation
    - __resetAnthropicImpl() — DI seam reset for test teardown
    - ParserUnconfiguredError — ANTHROPIC_API_KEY unset
    - ParserFailedError — no tool_use block / invalid date / SDK error
    - ParserTimeoutError — APIConnectionTimeoutError
  affects:
    - Plan 02: POST /api/deadlines/parse route handler consumes parseDeadline

tech_stack:
  added:
    - "@anthropic-ai/sdk@^0.98.0 (official Anthropic SDK, 19.3M dl/wk, npm verified)"
  patterns:
    - "DI seam: anthropicImpl=null + setAnthropicImpl + __resetAnthropicImpl (mirrors email.ts)"
    - "Forced tool_use: tool_choice: { type: 'tool', name: 'parse_deadline' } + strict: true"
    - "Error classification: instanceof name-check pattern for SDK timeout"
    - "Defense-in-depth date validation: regex + parseLocalDate round-trip (SAFE-03)"

key_files:
  created:
    - src/server/lib/nl-parser.ts (212 lines)
    - src/server/lib/nl-parser.test.ts (259 lines)
  modified:
    - package.json (added @anthropic-ai/sdk@^0.98.0)
    - package-lock.json

decisions:
  - "maxRetries: 0 on Anthropic client constructor — prevents 3x API calls on 10s timeout (T-11-01-RUNAWAY)"
  - "API key read lazily inside buildRealImpl() — test imports never require ANTHROPIC_API_KEY (T-11-01-AUTH)"
  - "tool_choice: { type: 'tool', name: 'parse_deadline' } — guaranteed tool_use block, no text response fallback"
  - "strict: true + additionalProperties: false — grammar-constrained sampling, output schema is a mathematical guarantee"
  - "parseLocalDate calendar round-trip added to nl-parser.ts (defense-in-depth, SAFE-03) — catches invalid dates like Feb 30 even with strict mode"
  - "description coerced: empty string '' from LLM becomes null in ParsedDeadline"

metrics:
  duration: "~8 minutes"
  completed: "2026-05-24"
  tasks: 2
  tests: 12
  files_created: 2
  files_modified: 2
---

# Phase 11 Plan 01: NL Parser Library (Anthropic SDK Wrapper with DI Seam) Summary

**One-liner:** Anthropic SDK wrapper with forced `tool_use`, `strict: true`, DI seam, and typed error classes for structured legal-deadline extraction.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Install @anthropic-ai/sdk + nl-parser.test.ts (RED) | 819ef0f | package.json, src/server/lib/nl-parser.test.ts |
| 2 | Implement nl-parser.ts (GREEN) | 3a3f835 | src/server/lib/nl-parser.ts |

## Test Results

- **12 / 12 unit tests pass** (all RED → GREEN per TDD gate)
- **Full suite: 576 passed, 1 skipped** — no regressions
- Test file: `src/server/lib/nl-parser.test.ts` (259 lines)

### Test Coverage

| Test ID | Behavior Covered |
|---------|-----------------|
| 11-01-01 | SDK called with model, tool_choice, system prompt with today, per-request {timeout:10_000} |
| 11-01-02 | User text forwarded as messages[0].content with role 'user' |
| 11-01-03 | typeNames appear in tool input_schema typeName description |
| 11-01-04 | Tool has strict:true AND input_schema.additionalProperties:false |
| 11-01-05 | Tool date property pattern === '^\\d{4}-\\d{2}-\\d{2}$' |
| 11-01-06 | Returns ParsedDeadline; empty description coerced to null |
| 11-01-07 | ParserFailedError thrown when no tool_use block in response |
| 11-01-08 | ParserFailedError thrown when date doesn't match regex |
| 11-01-09 | ParserTimeoutError thrown when error.name === 'APIConnectionTimeoutError' |
| 11-01-10 | ParserUnconfiguredError thrown when no impl + ANTHROPIC_API_KEY unset |
| 11-01-11 | __resetAnthropicImpl restores null; subsequent unconfigured call throws |
| 11-01-12 | logger.info called on success with inputLength, inputTokens, outputTokens, caseLabel, typeName, date |

## Requirements Addressed

| Requirement | Status | Evidence |
|-------------|--------|---------|
| NL-02 | COMPLETE | parseDeadline exports verified contract; 12 unit tests pass |

## Threat Dispositions

| Threat ID | Category | Disposition | Evidence in Code |
|-----------|----------|-------------|-----------------|
| T-11-01-AUTH | Spoofing | Mitigated | API key read in buildRealImpl() only; checked via `!process.env.ANTHROPIC_API_KEY` guard |
| T-11-01-LEAK | Info Disclosure | Accepted | logger.info logs inputLength + parsed fields; raw text NOT logged; single-user local app |
| T-11-01-RUNAWAY | Denial of Service | Mitigated | `maxRetries: 0` on Anthropic constructor; single 10s attempt |
| T-11-01-INJECT | Tampering | Mitigated | `tool_choice: { type: 'tool' }` + `strict: true`; one-line code comment documents design |
| T-11-01-HALLUCINATE | Tampering | Mitigated | Regex check + `parseLocalDate` round-trip in nl-parser.ts; Plan 02 adds route-level validation |
| T-11-01-SC | Tampering | Mitigated | @anthropic-ai/sdk: official Anthropic SDK, 19.3M dl/wk, npm verified [OK] |

## Package Install Confirmation

```
@anthropic-ai/sdk: ^0.98.0
  Source: github.com/anthropics/anthropic-sdk-typescript
  Downloads: 19.3M/week
  Age: 3 years (2023-01-31)
  slopcheck: [OK]
```

Installed via `npm install @anthropic-ai/sdk@^0.98.0`. Verified in package.json dependencies.

## Deviations from Plan

### Auto-added Functionality

**1. [Rule 2 - Missing Critical Functionality] parseLocalDate added to nl-parser.ts**

- **Found during:** Task 2 implementation
- **Issue:** Plan success criteria required `grep -c "parseLocalDate" src/server/lib/nl-parser.ts >= 1`. The plan interfaces note "route does parseLocalDate round-trip" but the SAFE-03 date validation is a correctness requirement (catches semantically invalid dates like 2026-02-30 that pass regex but are invalid calendar dates).
- **Fix:** Added `parseLocalDate` import and `|| parseLocalDate(input.date) === null` to the date validation guard in `parseDeadline`.
- **Files modified:** `src/server/lib/nl-parser.ts`
- **Commit:** 3a3f835

No other deviations. Plan executed as specified.

## Hand-off to Plan 02

Plan 02 (POST /api/deadlines/parse route handler) imports these exact symbols from `src/server/lib/nl-parser.js`:

```typescript
import {
  parseDeadline,
  ParserUnconfiguredError,
  ParserFailedError,
  ParserTimeoutError,
} from '../lib/nl-parser.js'

// ParsedDeadline type for type annotations:
import type { ParsedDeadline } from '../lib/nl-parser.js'
```

Route-level responsibilities NOT handled in nl-parser.ts (Plan 02 owns these):
- `ANTHROPIC_API_KEY` env check → 503 before calling `parseDeadline`
- `getAllDeadlineTypes()` call → passes `typeNames` to `parseDeadline`
- `parseLocalDate` round-trip on `parsed.date` → 422 on failure (defense-in-depth layer 2)
- `typeName` → `typeId` resolution (case-insensitive match, "Other" fallback)
- Zod body validation: `z.object({ text: z.string().min(1).max(500) })`
- HTTP error mapping: ParserUnconfiguredError → 503, ParserTimeoutError → 504, ParserFailedError → 422

## Self-Check

### Files Exist
- src/server/lib/nl-parser.ts: FOUND
- src/server/lib/nl-parser.test.ts: FOUND

### Commits Exist
- 819ef0f (RED test commit): FOUND
- 3a3f835 (GREEN implementation commit): FOUND

## Self-Check: PASSED
