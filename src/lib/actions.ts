import { getAuthToken } from 'deepspace'

/**
 * Call a server action (src/actions/index.ts) with the signed-in user's JWT.
 * Throws with the action's own error message so pages can toast it.
 */
export async function callAction<T = unknown>(name: string, params: Record<string, unknown>): Promise<T> {
  const token = await getAuthToken()
  if (!token) throw new Error('Sign in first.')
  const res = await fetch(`/api/actions/${encodeURIComponent(name)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(params),
  })
  let body: { success?: boolean; data?: T; error?: string } | null = null
  try {
    body = await res.json()
  } catch {
    // fall through to the generic error below
  }
  if (!res.ok || !body?.success) {
    throw new Error(body?.error ?? `Request failed (${res.status})`)
  }
  return body.data as T
}
