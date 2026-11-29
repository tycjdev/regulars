/**
 * Paddle calls this URL whenever a subscription changes. We check the signature, then let the database decide what
 * the event means (public.billing_apply). Deploy with --no-verify-jwt: Paddle doesn't have a Supabase login, the
 * signature is the proof.
 *
 * Secrets (Supabase → Edge Functions → Secrets): PADDLE_WEBHOOK_SECRET.
 * SUPABASE_URL and the project's secret key are provided by Supabase automatically.
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import { verifyPaddleSignature } from '../_shared/paddle.ts'
import { secretKey } from '../_shared/keys.ts'

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  const raw = await req.text()
  const ok = await verifyPaddleSignature(raw, req.headers.get('paddle-signature'), Deno.env.get('PADDLE_WEBHOOK_SECRET') ?? '')
  if (!ok) return new Response('Bad signature', { status: 401 })

  let evt: unknown
  try {
    evt = JSON.parse(raw)
  } catch {
    return new Response('Bad JSON', { status: 400 })
  }
  const db = createClient(Deno.env.get('SUPABASE_URL')!, secretKey(), { auth: { persistSession: false } })
  const { data, error } = await db.rpc('billing_apply', { evt })
  if (error) {
    console.error('billing_apply failed', error.message)
    return new Response('Try again', { status: 500 }) // Paddle retries on non-2xx
  }
  return Response.json({ result: data })
})
