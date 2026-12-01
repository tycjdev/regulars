/**
 * Billing actions the app asks for, as the signed-in user:
 *   - sync-seats: Pro is priced per user, so when people join or leave, tell Paddle the new number of seats.
 *   - portal:     open Paddle's customer portal (change card, see invoices, cancel). Owners and admins only.
 *
 * Secrets (Supabase → Edge Functions → Secrets): PADDLE_API_KEY, PADDLE_ENV ('sandbox' or 'production').
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import { paddleApiBase } from '../_shared/paddle.ts'
import { publishableKey, secretKey } from '../_shared/keys.ts'

// APP_URL: the app's public address (a function secret); self-hosters set their own.
const ORIGINS = [Deno.env.get('APP_URL') ?? 'https://crm.tycj.dev', 'http://localhost:5174']

function cors(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') ?? ''
  const allowed = ORIGINS.includes(origin) || /^https:\/\/[a-z0-9-]+\.regulars-1qg\.pages\.dev$/.test(origin)
  return {
    'Access-Control-Allow-Origin': allowed ? origin : ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
}

const PAID = ['active', 'trialing', 'past_due']

Deno.serve(async (req) => {
  const headers = cors(req)
  const reply = (body: unknown, status = 200) => Response.json(body, { status, headers })
  if (req.method === 'OPTIONS') return new Response(null, { headers })
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405)

  const url = Deno.env.get('SUPABASE_URL')!
  // The caller's own client: row level security decides what they may see, exactly as in the app.
  const asUser = createClient(url, publishableKey(), {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  })
  const { data: auth } = await asUser.auth.getUser()
  if (!auth.user) return reply({ error: 'Please log in again.' }, 401)

  let body: { action?: string; workspace_id?: string }
  try { body = await req.json() } catch { return reply({ error: 'Bad request' }, 400) }
  const ws = body.workspace_id ?? ''

  const { data: me } = await asUser.from('members').select('role').eq('workspace_id', ws).eq('user_id', auth.user.id).maybeSingle()
  if (!me) return reply({ error: 'You are not in this workspace.' }, 403)

  const admin = createClient(url, secretKey(), { auth: { persistSession: false } })
  const { data: sub } = await admin.from('subscriptions').select('*').eq('workspace_id', ws).maybeSingle()
  const api = paddleApiBase(Deno.env.get('PADDLE_ENV'))
  const paddle = (path: string, method: string, payload: unknown) => fetch(`${api}${path}`, {
    method,
    headers: { Authorization: `Bearer ${Deno.env.get('PADDLE_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })

  if (body.action === 'sync-seats') {
    const { data: seats } = await admin.rpc('billing_seats', { ws })
    if (!sub || !PAID.includes(sub.status) || sub.seats === seats) return reply({ seats, changed: false })
    const res = await paddle(`/subscriptions/${sub.paddle_subscription_id}`, 'PATCH', {
      items: [{ price_id: sub.price_id, quantity: seats }],
      proration_billing_mode: 'prorated_immediately',
    })
    if (!res.ok) {
      console.error('seat sync failed', res.status, await res.text())
      return reply({ error: 'Could not update the number of seats. Please try again.' }, 502)
    }
    return reply({ seats, changed: true }) // Paddle's subscription.updated webhook records the new count
  }

  if (body.action === 'portal') {
    if (!['owner', 'admin'].includes(me.role)) return reply({ error: 'Only owners and admins can manage billing.' }, 403)
    if (!sub) return reply({ error: 'This workspace has no subscription yet.' }, 404)
    const res = await paddle(`/customers/${sub.paddle_customer_id}/portal-sessions`, 'POST', { subscription_ids: [sub.paddle_subscription_id] })
    if (!res.ok) {
      console.error('portal failed', res.status, await res.text())
      return reply({ error: 'Could not open the billing portal. Please try again.' }, 502)
    }
    const json = await res.json()
    return reply({ url: json.data?.urls?.general?.overview })
  }

  return reply({ error: 'Unknown action' }, 400)
})
