// Local/LAN OpenAI-compatible LLM backend (WSL Muse Glimmer -> LAN Ollama gpt-oss:20b -> optional cloud fallback).
// All HTTP calls use the injected fetch seam: no network.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { z } from 'zod'
import {
  __resetLocalLlmFetch,
  __setLocalLlmFetch,
  DEFAULT_LOCAL_LLM_FALLBACK_MODEL,
  DEFAULT_LOCAL_LLM_FALLBACK_URL,
  DEFAULT_LOCAL_LLM_MODEL,
  DEFAULT_LOCAL_LLM_URL,
  listLocalModels,
  localLlmConfig,
  localLlmParse,
  LocalLlmUnavailableError,
  stripThinkBlocks,
  validateLanBaseUrl,
} from './local-llm.js'
import { __resetOpenAIParse, __setOpenAIParse, type OpenAIParsedResult } from './llm.js'
import { parseDeadline, ParserFailedError, ParserUnreachableError } from './nl-parser.js'
import { extractDeadlines, ExtractorUnavailableError } from './deadline-extractor.js'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('validateLanBaseUrl', () => {
  it('accepts loopback, private LAN, Tailscale, .local/.lan, and single-label hostnames', () => {
    expect(validateLanBaseUrl('http://127.0.0.1:8000/v1/')).toBe('http://127.0.0.1:8000/v1')
    expect(validateLanBaseUrl('http://localhost:11434/v1')).toBe('http://localhost:11434/v1')
    expect(validateLanBaseUrl('http://192.168.1.100:11434/v1')).toBe('http://192.168.1.100:11434/v1')
    expect(validateLanBaseUrl('http://10.0.0.5:8000/v1')).toBe('http://10.0.0.5:8000/v1')
    expect(validateLanBaseUrl('http://172.16.4.2:8000/v1')).toBe('http://172.16.4.2:8000/v1')
    expect(validateLanBaseUrl('http://100.64.1.2:8000/v1')).toBe('http://100.64.1.2:8000/v1')
    expect(validateLanBaseUrl('http://dev.local:11434/v1')).toBe('http://dev.local:11434/v1')
    expect(validateLanBaseUrl('http://workstation:11434/v1')).toBe('http://workstation:11434/v1')
    expect(validateLanBaseUrl('http://[::1]:8000/v1')).toBe('http://[::1]:8000/v1')
  })

  it('rejects public hosts, bad schemes, and credentials in authority', () => {
    expect(() => validateLanBaseUrl('https://api.openai.com/v1')).toThrow(/Refusing non-LAN/)
    expect(() => validateLanBaseUrl('http://8.8.8.8:8000/v1')).toThrow(/Refusing non-LAN/)
    expect(() => validateLanBaseUrl('file:///etc/passwd')).toThrow(/must start with http/)
    expect(() => validateLanBaseUrl('http://user:pass@127.0.0.1:8000/v1')).toThrow(/Invalid LLM endpoint authority/)
  })
})

describe('stripThinkBlocks', () => {
  it('removes inline reasoning blocks from Muse Glimmer / Qwen3 responses', () => {
    expect(stripThinkBlocks('<think>checking date math...</think>\n{"a":"b"}')).toBe('{"a":"b"}')
    expect(stripThinkBlocks('<think>one</think>{"a":1}<think>two</think>')).toBe('{"a":1}')
  })
})

describe('localLlmConfig', () => {
  it('defaults to WSL Muse Glimmer primary and LAN Ollama gpt-oss:20b fallback', () => {
    expect(localLlmConfig({})).toEqual({
      primary: { baseUrl: DEFAULT_LOCAL_LLM_URL, model: DEFAULT_LOCAL_LLM_MODEL },
      fallback: { baseUrl: DEFAULT_LOCAL_LLM_FALLBACK_URL, model: DEFAULT_LOCAL_LLM_FALLBACK_MODEL },
      reasoningEffort: 'low',
    })
  })

  it('supports disabling primary or fallback with "none" / "off" and custom overrides', () => {
    expect(localLlmConfig({
      LOCAL_LLM_URL: 'http://localhost:9000/v1',
      LOCAL_LLM_MODEL: 'glimmer_1_5',
      LOCAL_LLM_FALLBACK_URL: 'none',
      LOCAL_LLM_REASONING_EFFORT: 'none',
    })).toEqual({
      primary: { baseUrl: 'http://localhost:9000/v1', model: 'glimmer_1_5' },
      fallback: null,
      reasoningEffort: 'none',
    })
  })
})

describe('localLlmParse & listLocalModels', () => {
  const saved = { ...process.env }

  beforeEach(() => {
    delete process.env.LLM_PROVIDER
    delete process.env.LOCAL_LLM_URL
    delete process.env.LOCAL_LLM_MODEL
    delete process.env.LOCAL_LLM_FALLBACK_URL
    delete process.env.LOCAL_LLM_FALLBACK_MODEL
    delete process.env.LOCAL_LLM_REASONING_EFFORT
    delete process.env.OPENAI_API_KEY
    delete process.env.ANTHROPIC_API_KEY
  })

  afterEach(() => {
    __resetLocalLlmFetch()
    __resetOpenAIParse()
    process.env = { ...saved }
  })

  it('listLocalModels returns sorted model IDs from /v1/models', async () => {
    __setLocalLlmFetch(vi.fn(async (url) => {
      expect(String(url)).toBe('http://127.0.0.1:8000/v1/models')
      return jsonResponse({ data: [{ id: 'glimmer_1_5' }, { id: 'alpha_model' }] })
    }) as typeof fetch)
    expect(await listLocalModels('http://127.0.0.1:8000/v1/')).toEqual(['alpha_model', 'glimmer_1_5'])
  })

  it('uses primary WSL endpoint (auto model detection), strips <think> and code fences', async () => {
    const calls: Array<{ url: string; method: string; body?: Record<string, unknown> }> = []
    __setLocalLlmFetch(vi.fn(async (url, init) => {
      const method = init?.method ?? 'GET'
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
      calls.push({ url: String(url), method, body })
      if (String(url).endsWith('/models')) {
        return jsonResponse({ data: [{ id: 'glimmer_1_5' }] })
      }
      return jsonResponse({
        model: 'glimmer_1_5',
        choices: [{
          finish_reason: 'stop',
          message: {
            content: '<think>reasoning...</think>\n```json\n{"ok":true,"name":"glimmer"}\n```',
          },
        }],
        usage: { prompt_tokens: 100, completion_tokens: 40 },
      })
    }) as typeof fetch)

    const schema = z.object({ ok: z.boolean(), name: z.string() })
    const out = await localLlmParse({
      instructions: 'Extract',
      input: 'hello',
      schema,
      schemaName: 'sample',
      timeoutMs: 10_000,
    }, 'test')

    expect(out).toEqual({ ok: true, name: 'glimmer' })
    expect(calls).toHaveLength(2)
    expect(calls[0]).toEqual({ url: 'http://127.0.0.1:8000/v1/models', method: 'GET', body: undefined })
    expect(calls[1].url).toBe('http://127.0.0.1:8000/v1/chat/completions')
    expect(calls[1].body?.model).toBe('glimmer_1_5')
    expect(calls[1].body?.reasoning_effort).toBe('low')
    expect((calls[1].body?.response_format as Record<string, unknown>)?.type).toBe('json_schema')
  })

  it('falls back to LAN Ollama (192.168.1.100, gpt-oss:20b) when primary WSL is unreachable', async () => {
    const urls: string[] = []
    const bodies: Array<Record<string, unknown>> = []
    __setLocalLlmFetch(vi.fn(async (url, init) => {
      const u = String(url)
      urls.push(u)
      if (u.startsWith('http://127.0.0.1:8000')) {
        throw new Error('connect ECONNREFUSED 127.0.0.1:8000')
      }
      if (u.endsWith('/models')) {
        return jsonResponse({ data: [{ id: 'gpt-oss:20b' }] })
      }
      bodies.push(JSON.parse(String(init?.body)))
      return jsonResponse({
        model: 'gpt-oss:20b',
        choices: [{
          finish_reason: 'stop',
          message: { content: JSON.stringify({ caseLabel: 'Smith v. Jones', typeName: 'Hearing', date: '2026-11-20', description: '' }) },
        }],
      })
    }) as typeof fetch)

    const parsed = await parseDeadline('Smith hearing Nov 20, 2026', ['Hearing', 'Other'], '2026-09-30')
    expect(parsed).toEqual({ caseLabel: 'Smith v. Jones', typeName: 'Hearing', date: '2026-11-20', description: null })
    expect(urls[0]).toBe('http://127.0.0.1:8000/v1/models')
    expect(urls).toContain('http://192.168.1.100:11434/v1/chat/completions')
    expect(bodies[0].model).toBe('gpt-oss:20b')
  })

  it('retries once with json_object and no reasoning_effort when endpoint returns 400/422', async () => {
    let chatCalls = 0
    const seenBodies: Array<Record<string, unknown>> = []
    __setLocalLlmFetch(vi.fn(async (url, init) => {
      if (String(url).endsWith('/models')) {
        return jsonResponse({ data: [{ id: 'glimmer_1_5' }] })
      }
      chatCalls++
      seenBodies.push(JSON.parse(String(init?.body)))
      if (chatCalls === 1) return jsonResponse({ error: 'unsupported reasoning_effort' }, 400)
      return jsonResponse({
        model: 'glimmer_1_5',
        choices: [{ finish_reason: 'stop', message: { content: '{"ok":true}' } }],
      })
    }) as typeof fetch)

    const out = await localLlmParse({
      instructions: 'Test',
      input: 'hi',
      schema: z.object({ ok: z.boolean() }),
      schemaName: 'test',
      timeoutMs: 10_000,
    }, 'test')

    expect(out).toEqual({ ok: true })
    expect(chatCalls).toBe(2)
    expect(seenBodies[0].reasoning_effort).toBe('low')
    expect((seenBodies[0].response_format as Record<string, unknown>).type).toBe('json_schema')
    expect(seenBodies[1].reasoning_effort).toBeUndefined()
    expect((seenBodies[1].response_format as Record<string, unknown>).type).toBe('json_object')
  })

  it('falls back to cloud OpenAI in local-first mode when WSL + LAN fail and OPENAI_API_KEY is set', async () => {
    process.env.OPENAI_API_KEY = 'sk-test'
    __setLocalLlmFetch(vi.fn(async () => {
      throw new Error('ECONNREFUSED')
    }) as typeof fetch)
    __setOpenAIParse(async (): Promise<OpenAIParsedResult<unknown>> => ({
      status: 'completed',
      output_parsed: {
        deadlines: [{
          date: '2026-11-20',
          caseLabel: 'Smith v. Jones',
          typeName: 'Hearing',
          title: 'MSJ Hearing',
          notes: '',
          dateBasis: 'stated',
          basis: '',
          sourceText: 'Hearing Nov 20, 2026.',
        }],
      },
      output: [{ type: 'message', content: [{ type: 'output_text' }] }],
    }))

    const extracted = await extractDeadlines({
      text: 'ORDER: Hearing Nov 20, 2026.',
      typeNames: ['Hearing'],
      knownCases: [],
      caseHint: null,
      today: '2026-09-30',
    })
    expect(extracted).toHaveLength(1)
    expect(extracted[0].title).toBe('MSJ Hearing')
  })

  it('local-only never falls back to cloud even when OPENAI_API_KEY is set', async () => {
    process.env.LLM_PROVIDER = 'local-only'
    process.env.OPENAI_API_KEY = 'sk-test'
    const cloudSpy = vi.fn()
    __setOpenAIParse(cloudSpy)
    __setLocalLlmFetch(vi.fn(async () => {
      throw new Error('ECONNREFUSED')
    }) as typeof fetch)

    await expect(parseDeadline('Smith hearing Nov 20', ['Hearing'], '2026-09-30'))
      .rejects.toBeInstanceOf(ParserUnreachableError)
    await expect(extractDeadlines({
      text: 'Hearing Nov 20',
      typeNames: ['Hearing'],
      knownCases: [],
      caseHint: null,
      today: '2026-09-30',
    })).rejects.toBeInstanceOf(ExtractorUnavailableError)
    expect(cloudSpy).not.toHaveBeenCalled()
  })

  it('enforces SAFE-03 date validation on local LLM quick-add results', async () => {
    __setLocalLlmFetch(vi.fn(async (url) => {
      if (String(url).endsWith('/models')) return jsonResponse({ data: [{ id: 'glimmer_1_5' }] })
      return jsonResponse({
        model: 'glimmer_1_5',
        choices: [{
          finish_reason: 'stop',
          message: { content: JSON.stringify({ caseLabel: 'X', typeName: 'Filing', date: '2026-02-30', description: '' }) },
        }],
      })
    }) as typeof fetch)

    await expect(parseDeadline('x', ['Filing'], '2026-09-30')).rejects.toBeInstanceOf(ParserFailedError)
  })

  it('throws LocalLlmUnavailableError when both primary and fallback fail', async () => {
    __setLocalLlmFetch(vi.fn(async () => {
      throw new Error('network down')
    }) as typeof fetch)

    await expect(localLlmParse({
      instructions: 'Extract',
      input: 'x',
      schema: z.object({ ok: z.boolean() }),
      schemaName: 'test',
      timeoutMs: 5_000,
    }, 'test')).rejects.toBeInstanceOf(LocalLlmUnavailableError)
  })
})
