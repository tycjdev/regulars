/**
 * Paddle helpers shared by the edge functions. Plain Web Crypto, so the same code runs in Deno (Supabase) and in
 * the Node tests.
 */

const enc = new TextEncoder()

function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Compare without leaking where the first difference is. */
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

/**
 * Check a webhook really came from Paddle. The `Paddle-Signature` header looks like `ts=1700000000;h1=<hex>`,
 * where h1 is an HMAC-SHA256 of `ts:rawBody` made with our webhook secret. Old timestamps are refused so a captured
 * request can't be replayed later.
 */
export async function verifyPaddleSignature(rawBody: string, header: string | null, secret: string, nowSeconds = Math.floor(Date.now() / 1000), toleranceSeconds = 300): Promise<boolean> {
  if (!header || !secret) return false
  const parts = Object.fromEntries(header.split(';').map((p) => p.split('=', 2) as [string, string]))
  const ts = Number(parts.ts)
  const h1 = parts.h1
  if (!Number.isFinite(ts) || !h1) return false
  if (Math.abs(nowSeconds - ts) > toleranceSeconds) return false
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = await crypto.subtle.sign('HMAC', key, enc.encode(`${parts.ts}:${rawBody}`))
  return sameText(toHex(mac), h1)
}

/** The Paddle API for the sandbox or live environment. */
export function paddleApiBase(env: string | undefined): string {
  return env === 'production' ? 'https://api.paddle.com' : 'https://sandbox-api.paddle.com'
}
