/**
 * One place that talks to the LLM, through the DeepSpace integration proxy
 * (`openai/chat-completion`, billed to the app owner, server-side only).
 *
 * The first deploy used a model id the endpoint didn't accept (404
 * model_not_found). Rather than hard-code one guess, this tries a short list
 * of request shapes, fastest first, and remembers which one worked for the
 * life of the worker isolate. The last candidate sends no model at all and
 * takes the endpoint's default.
 */
import type { ActionTools } from 'deepspace/worker'

const ENDPOINT = 'openai/chat-completion'

const CANDIDATES: Array<Record<string, unknown>> = [
  { model: 'gpt-6-luna', reasoning_effort: 'none' },
  { model: 'gpt-6-luna' },
  {},
]

let working: Record<string, unknown> | null = null

export type ChatMessage = { role: 'system' | 'user'; content: string }

/** Pull the model's text out of whatever envelope the proxy returns. */
export function extractText(v: unknown, depth = 0): string {
  if (v == null || depth > 6) return ''
  if (typeof v === 'string') return v
  if (Array.isArray(v)) return v.map((x) => extractText(x, depth + 1)).join('')
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>
    for (const k of ['data', 'choices', 'message', 'content', 'output_text', 'output', 'text']) {
      if (k in o) {
        const t = extractText(o[k], depth + 1)
        if (t) return t
      }
    }
  }
  return ''
}

/** Errors that mean "this request shape is wrong", worth trying the next one. */
const isConfigError = (e: string) => /model|reasoning|param|unsupported|unrecognized|invalid_request|40[04]/i.test(e)

export async function chat(
  tools: ActionTools,
  messages: ChatMessage[],
): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  const order = working ? [working, ...CANDIDATES.filter((c) => c !== working)] : CANDIDATES
  let lastError = 'no reply'
  for (const extra of order) {
    try {
      const res = await tools.integration<unknown>(ENDPOINT, { ...extra, messages })
      if (res.success) {
        working = extra
        const text = extractText(res.data)
        if (text) return { ok: true, text }
        lastError = 'empty reply'
        continue
      }
      lastError = res.error
      if (!isConfigError(res.error)) break // credits, network, etc.: another shape won't help
    } catch (err) {
      lastError = String(err)
      break
    }
  }
  console.warn(`[llm] failed: ${lastError}`)
  return { ok: false, error: lastError }
}

/** Parse the first {...} block in a reply. */
export function parseJsonObject(raw: string): Record<string, unknown> | null {
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    const v = JSON.parse(raw.slice(start, end + 1))
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : null
  } catch {
    return null
  }
}
