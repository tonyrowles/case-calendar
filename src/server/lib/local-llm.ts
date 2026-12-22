/**
 * Local / LAN OpenAI-compatible LLM client with automatic fallback.
 *
 * Mirrors the time-entry local LLM backend:
 *   1. Primary endpoint: WSL muse-inference (default http://127.0.0.1:8000/v1,
 *      model 'auto' -> detects loaded Muse Glimmer model from /v1/models),
 *      fast 2s connect timeout.
 *   2. Fallback endpoint: LAN Ollama (default http://192.168.1.100:11434/v1,
 *      model 'gpt-oss:20b'), 4s connect timeout.
 *
 * Security notes:
 * - Only loopback, RFC 1918 private LAN IPs, link-local, Tailscale CGNAT,
 *   .local/.lan, or single-label hostnames are allowed (SSRF protection).
 * - Raw document/prompt text is never logged.
 */
import { isIPv4, isIPv6 } from 'node:net'
import { zodTextFormat } from 'openai/helpers/zod'
import type { z } from 'zod'
import { logger } from '../logger.js'

export type LocalReasoningEffort = 'low' | 'medium' | 'high' | 'none'

export const DEFAULT_LOCAL_LLM_URL = 'http://127.0.0.1:8000/v1'
export const DEFAULT_LOCAL_LLM_MODEL = 'auto'
export const DEFAULT_LOCAL_LLM_FALLBACK_URL = 'http://192.168.1.100:11434/v1'
export const DEFAULT_LOCAL_LLM_FALLBACK_MODEL = 'gpt-oss:20b'
export const DEFAULT_LOCAL_LLM_REASONING_EFFORT: LocalReasoningEffort = 'low'

const PRIMARY_CONNECT_TIMEOUT_MS = 2_000
const FALLBACK_CONNECT_TIMEOUT_MS = 4_000
const LIST_MODELS_TIMEOUT_MS = 3_000
const LOCAL_TEMPERATURE = 0.2

export interface LocalLlmEndpoint {
  baseUrl: string
  model: string
}

export interface LocalLlmConfig {
  primary: LocalLlmEndpoint | null
  fallback: LocalLlmEndpoint | null
  reasoningEffort: LocalReasoningEffort
}

export interface LocalLlmParseRequest<T> {
  instructions: string
  input: string
  schema: z.ZodType<T>
  schemaName: string
  timeoutMs: number
}

export type LocalLlmFetchFn = typeof fetch

let fetchImpl: LocalLlmFetchFn = globalThis.fetch
export function __setLocalLlmFetch(fn: LocalLlmFetchFn): void { fetchImpl = fn }
export function __resetLocalLlmFetch(): void { fetchImpl = globalThis.fetch }

/** Thrown when all configured local/LAN endpoints are unreachable or failed. */
export class LocalLlmUnavailableError extends Error {
  name = 'LocalLlmUnavailableError'
}

export function isDisabledEndpointValue(raw: string | undefined): boolean {
  const v = raw?.trim().toLowerCase()
  return v === 'none' || v === 'off'
}

export function isLocalReasoningEffort(v: string): v is LocalReasoningEffort {
  return v === 'low' || v === 'medium' || v === 'high' || v === 'none'
}

export function localLlmConfig(env: NodeJS.ProcessEnv = process.env): LocalLlmConfig {
  const primary = isDisabledEndpointValue(env.LOCAL_LLM_URL)
    ? null
    : {
        baseUrl: env.LOCAL_LLM_URL?.trim() || DEFAULT_LOCAL_LLM_URL,
        model: env.LOCAL_LLM_MODEL?.trim() || DEFAULT_LOCAL_LLM_MODEL,
      }
  const fallback = isDisabledEndpointValue(env.LOCAL_LLM_FALLBACK_URL)
    ? null
    : {
        baseUrl: env.LOCAL_LLM_FALLBACK_URL?.trim() || DEFAULT_LOCAL_LLM_FALLBACK_URL,
        model: env.LOCAL_LLM_FALLBACK_MODEL?.trim() || DEFAULT_LOCAL_LLM_FALLBACK_MODEL,
      }
  const rawEffort = env.LOCAL_LLM_REASONING_EFFORT?.trim().toLowerCase() ?? ''
  const reasoningEffort: LocalReasoningEffort = isLocalReasoningEffort(rawEffort)
    ? rawEffort
    : DEFAULT_LOCAL_LLM_REASONING_EFFORT
  return { primary, fallback, reasoningEffort }
}

function isAllowedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number)
  if (parts.length !== 4 || parts.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return false
  const [a, b] = parts
  if (a === 127) return true                              // loopback 127.0.0.0/8
  if (a === 10) return true                               // private 10.0.0.0/8
  if (a === 172 && b >= 16 && b <= 31) return true        // private 172.16.0.0/12
  if (a === 192 && b === 168) return true                 // private 192.168.0.0/16
  if (a === 169 && b === 254) return true                 // link-local 169.254.0.0/16
  if (a === 100 && (b & 0b1100_0000) === 64) return true  // Tailscale / CGNAT 100.64.0.0/10
  return false
}

function isAllowedIpv6(ip: string): boolean {
  const lower = ip.toLowerCase()
  if (lower === '::1') return true
  const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
  if (mapped) return isAllowedIpv4(mapped[1])
  const firstGroup = lower.split(':')[0] ?? ''
  if (firstGroup.length > 0 && /^[0-9a-f]{1,4}$/.test(firstGroup)) {
    const val = parseInt(firstGroup, 16)
    if ((val & 0xfe00) === 0xfc00) return true            // ULA fc00::/7
    if ((val & 0xffc0) === 0xfe80) return true            // link-local fe80::/10
  }
  return false
}

function isAllowedLanHost(host: string): boolean {
  const lower = host.toLowerCase()
  if (!lower) return false
  if (lower === 'localhost' || lower.endsWith('.local') || lower.endsWith('.lan')) return true
  // Single-label LAN hostnames (e.g. "dev" or "workstation")
  if (!lower.includes('.') && !lower.includes(':') && /^[a-z0-9-]+$/.test(lower)) return true
  if (isIPv4(lower)) return isAllowedIpv4(lower)
  if (isIPv6(lower)) return isAllowedIpv6(lower)
  return false
}

/**
 * Validate that `raw` is an http(s):// URL targeting loopback or a private LAN host.
 * Returns the normalized URL with trailing slashes stripped, or throws an Error.
 */
export function validateLanBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '')
  let afterScheme: string
  if (trimmed.startsWith('http://')) {
    afterScheme = trimmed.slice('http://'.length)
  } else if (trimmed.startsWith('https://')) {
    afterScheme = trimmed.slice('https://'.length)
  } else {
    throw new Error(`Invalid LLM endpoint URL '${raw}': must start with http:// or https://`)
  }

  const authority = afterScheme.split('/')[0] ?? ''
  if (!authority || authority.includes('@')) {
    throw new Error(`Invalid LLM endpoint authority in '${raw}'`)
  }

  let host: string
  if (authority.startsWith('[')) {
    const closeIdx = authority.indexOf(']')
    if (closeIdx === -1) throw new Error(`Malformed IPv6 host in '${raw}'`)
    host = authority.slice(1, closeIdx)
  } else {
    host = authority.split(':')[0] ?? ''
  }

  if (!isAllowedLanHost(host)) {
    throw new Error(
      `Refusing non-LAN LLM host '${host}': only localhost, private LAN IPs, or .local/.lan hostnames are permitted`
    )
  }

  return trimmed
}

/**
 * Strip `<think>...</think>` blocks emitted by reasoning models (e.g. Muse Glimmer / Qwen3)
 * before parsing JSON.
 */
export function stripThinkBlocks(raw: string): string {
  let s = raw
  while (true) {
    const start = s.indexOf('<think>')
    if (start === -1) break
    const relEnd = s.slice(start).indexOf('</think>')
    if (relEnd === -1) break
    const end = start + relEnd + '</think>'.length
    s = s.slice(0, start) + s.slice(end)
  }
  return s.trim()
}

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim()
  const match = trimmed.match(/^```(?:json)?\s*\n?([\s\S]*?)\n?```$/)
  return match ? match[1].trim() : trimmed
}

function schemaToOpenAIJsonSchema(schema: z.ZodType, schemaName: string): Record<string, unknown> {
  const formatted = zodTextFormat(schema, schemaName)
  const rawSchema = { ...(formatted.schema as Record<string, unknown>) }
  delete rawSchema.$schema
  return rawSchema
}

function buildChatBody(opts: {
  model: string
  instructions: string
  input: string
  schemaName: string
  jsonSchema: Record<string, unknown>
  reasoningEffort: LocalReasoningEffort
  strictSchema: boolean
}): Record<string, unknown> {
  const systemContent = opts.strictSchema
    ? `${opts.instructions}\n\nReturn ONLY a valid JSON object matching the response schema.`
    : `${opts.instructions}\n\nReturn ONLY a valid JSON object matching this JSON Schema:\n${JSON.stringify(opts.jsonSchema)}`

  const response_format = opts.strictSchema
    ? {
        type: 'json_schema',
        json_schema: {
          name: opts.schemaName,
          strict: true,
          schema: opts.jsonSchema,
        },
      }
    : { type: 'json_object' }

  const body: Record<string, unknown> = {
    model: opts.model,
    messages: [
      { role: 'system', content: systemContent },
      { role: 'user', content: opts.input },
    ],
    temperature: LOCAL_TEMPERATURE,
    response_format,
    stream: false,
  }

  if (opts.strictSchema && opts.reasoningEffort !== 'none') {
    body.reasoning_effort = opts.reasoningEffort
  }

  return body
}

interface ModelsListResponse {
  data?: Array<{ id?: unknown }>
}

interface ChatCompletionResponse {
  model?: string
  choices?: Array<{
    finish_reason?: string | null
    message?: { content?: string | null }
  }>
  usage?: {
    prompt_tokens?: number
    completion_tokens?: number
  }
}

/** List available models from a local/LAN OpenAI-compatible `/v1/models` endpoint. */
export async function listLocalModels(baseUrl: string, timeoutMs = LIST_MODELS_TIMEOUT_MS): Promise<string[]> {
  const normalized = validateLanBaseUrl(baseUrl)
  const url = `${normalized}/models`
  const resp = await fetchImpl(url, {
    method: 'GET',
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!resp.ok) {
    throw new Error(`GET ${url} HTTP ${resp.status}`)
  }
  const parsed = await resp.json() as ModelsListResponse
  if (!parsed || !Array.isArray(parsed.data)) {
    throw new Error(`GET ${url} returned invalid models payload`)
  }
  return parsed.data
    .map(m => (typeof m?.id === 'string' ? m.id : ''))
    .filter(Boolean)
    .sort()
}

async function probeReachable(baseUrl: string, connectTimeoutMs: number): Promise<void> {
  // Fast reachability check so a powered-off LAN host fails in connectTimeoutMs
  // rather than waiting for the full inference timeout. Any HTTP response (even 404)
  // proves the server accepted TCP/HTTP.
  await fetchImpl(`${baseUrl}/models`, {
    method: 'GET',
    signal: AbortSignal.timeout(connectTimeoutMs),
  })
}

async function callSingleEndpoint<T>(
  endpoint: LocalLlmEndpoint,
  req: LocalLlmParseRequest<T>,
  reasoningEffort: LocalReasoningEffort,
  connectTimeoutMs: number,
): Promise<{ parsed: T; model: string; inputTokens?: number; outputTokens?: number }> {
  const baseUrl = validateLanBaseUrl(endpoint.baseUrl)

  let model = endpoint.model.trim()
  if (!model || model.toLowerCase() === 'auto') {
    const models = await listLocalModels(baseUrl, connectTimeoutMs)
    if (models.length === 0) {
      throw new Error(`No models loaded at ${baseUrl}`)
    }
    model = models[0]
  } else {
    await probeReachable(baseUrl, connectTimeoutMs)
  }

  const jsonSchema = schemaToOpenAIJsonSchema(req.schema, req.schemaName)
  const url = `${baseUrl}/chat/completions`

  const postChat = (strictSchema: boolean) =>
    fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildChatBody({
        model,
        instructions: req.instructions,
        input: req.input,
        schemaName: req.schemaName,
        jsonSchema,
        reasoningEffort,
        strictSchema,
      })),
      signal: AbortSignal.timeout(req.timeoutMs),
    })

  let resp = await postChat(true)

  // Compatibility retry: if server rejects strict json_schema or reasoning_effort
  // with 400/422, retry once with json_object and no reasoning_effort.
  if (resp.status === 400 || resp.status === 422) {
    logger.warn(
      { url, status: resp.status },
      'local-llm: endpoint rejected strict json_schema/reasoning_effort; retrying with json_object'
    )
    resp = await postChat(false)
  }

  if (!resp.ok) {
    throw new Error(`POST ${url} HTTP ${resp.status}`)
  }

  const data = await resp.json() as ChatCompletionResponse
  const choice = data.choices?.[0]
  const rawContent = choice?.message?.content
  if (typeof rawContent !== 'string' || !rawContent.trim()) {
    throw new Error('Empty choices/content in local LLM response')
  }

  const cleaned = stripCodeFences(stripThinkBlocks(rawContent))
  let json: unknown
  try {
    json = JSON.parse(cleaned)
  } catch {
    if (choice?.finish_reason === 'length') {
      throw new Error('Local LLM response was truncated before completing JSON output')
    }
    throw new Error('Local LLM returned non-JSON content')
  }

  const validated = req.schema.safeParse(json)
  if (!validated.success) {
    throw new Error(`Local LLM JSON did not match schema: ${validated.error.issues[0]?.message ?? 'invalid shape'}`)
  }

  return {
    parsed: validated.data,
    model: data.model || model,
    inputTokens: data.usage?.prompt_tokens,
    outputTokens: data.usage?.completion_tokens,
  }
}

/**
 * Call the primary local LLM (WSL Muse Glimmer) and automatically fall back to
 * the LAN Ollama endpoint (192.168.1.100, gpt-oss:20b) if the primary fails.
 * Throws LocalLlmUnavailableError if all configured local endpoints fail.
 */
export async function localLlmParse<T>(
  req: LocalLlmParseRequest<T>,
  logLabel: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<T> {
  const cfg = localLlmConfig(env)
  const errors: string[] = []

  if (cfg.primary) {
    try {
      const res = await callSingleEndpoint(cfg.primary, req, cfg.reasoningEffort, PRIMARY_CONNECT_TIMEOUT_MS)
      logger.info(
        {
          endpoint: 'primary',
          model: res.model,
          inputLength: req.input.length,
          inputTokens: res.inputTokens,
          outputTokens: res.outputTokens,
        },
        `${logLabel}: local LLM success`
      )
      return res.parsed
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      errors.push(`primary (${cfg.primary.baseUrl}): ${msg}`)
      logger.warn(
        { err: msg, baseUrl: cfg.primary.baseUrl },
        `${logLabel}: primary local LLM failed; attempting LAN fallback`
      )
    }
  }

  if (cfg.fallback) {
    try {
      const res = await callSingleEndpoint(cfg.fallback, req, cfg.reasoningEffort, FALLBACK_CONNECT_TIMEOUT_MS)
      logger.info(
        {
          endpoint: 'fallback',
          model: res.model,
          inputLength: req.input.length,
          inputTokens: res.inputTokens,
          outputTokens: res.outputTokens,
        },
        `${logLabel}: fallback LAN LLM success`
      )
      return res.parsed
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      errors.push(`fallback (${cfg.fallback.baseUrl}): ${msg}`)
      logger.warn(
        { err: msg, baseUrl: cfg.fallback.baseUrl },
        `${logLabel}: fallback LAN LLM failed`
      )
    }
  }

  throw new LocalLlmUnavailableError(
    errors.length > 0
      ? `Could not reach local or LAN LLM (${errors.join('; ')}).`
      : 'No local or LAN LLM endpoints are configured.'
  )
}
