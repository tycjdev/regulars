/**
 * The AI helpers, as the signed-in user:
 *   - summary:   a short summary of one contact, from their timeline, tasks and deals
 *   - draft:     a follow-up email to one contact, with an optional goal ("chase the proposal")
 *   - call_list: up to 5 people worth calling today, with a reason each
 *
 * The data is read with the caller's own rights (row level security), so the AI only ever sees what that person can
 * see. Before every request the database reserves one from the workspace's daily allowance and the app-wide
 * ceiling (ai_take); afterwards the real token cost is recorded (ai_done).
 *
 * Secrets (Supabase → Edge Functions → Secrets): ANTHROPIC_API_KEY. Without it, the AI helpers say they're resting.
 * The Anthropic account is prepaid with auto-reload off: when the balance is empty, requests fail and nothing is billed.
 */
import Anthropic from 'npm:@anthropic-ai/sdk@1.14.0'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { publishableKey, secretKey } from '../_shared/keys.ts'
import {
  AI_ACTIONS, CALL_LIST_SCHEMA, DRAFT_SCHEMA, MAX_ACTIVITIES, MAX_OUTPUT_TOKENS, MODEL,
  type AiAction, type Candidate, type ContactFacts, callListRequest, cleanPicks, draftRequest, summaryRequest,
} from '../_shared/ai.ts'

const ORIGINS = ['https://crm.tycj.dev', 'http://localhost:5174']
const RESTING = 'AI helpers are resting for now. Everything else works as usual; please try again later.'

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

const dayIn = (tz: string) => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date())

Deno.serve(async (req) => {
  const headers = cors(req)
  const reply = (body: unknown, status = 200) => Response.json(body, { status, headers })
  if (req.method === 'OPTIONS') return new Response(null, { headers })
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405)

  const url = Deno.env.get('SUPABASE_URL')!
  const asUser = createClient(url, publishableKey(), {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  })
  const { data: auth } = await asUser.auth.getUser()
  if (!auth.user) return reply({ error: 'Please log in again.' }, 401)

  let body: { action?: string; workspace_id?: string; contact_id?: string; goal?: string }
  try { body = await req.json() } catch { return reply({ error: 'Bad request' }, 400) }
  const action = body.action as AiAction
  if (!AI_ACTIONS.includes(action)) return reply({ error: 'Unknown AI action.' }, 400)
  const ws = body.workspace_id ?? ''

  // ---- gather the data, as the user (row level security applies)
  const { data: workspace } = await asUser.from('workspaces').select('name, timezone, currency').eq('id', ws).maybeSingle()
  if (!workspace) return reply({ error: 'Workspace not found.' }, 404)
  const today = dayIn(workspace.timezone)

  let request: { system: string; user: string }
  let candidates: Candidate[] = []
  if (action === 'call_list') {
    const { data, error } = await asUser.rpc('call_candidates', { ws })
    if (error) return reply({ error: 'Could not read your contacts. Please try again.' }, 500)
    candidates = (data ?? []) as Candidate[]
    if (!candidates.length) return reply({ picks: [], note: 'Nobody needs a call today: no tasks due and no open deals waiting.' })
    request = callListRequest(workspace.name, today, workspace.currency, candidates)
  } else {
    const id = body.contact_id ?? ''
    const { data: c } = await asUser.from('contacts')
      .select('id, name, title, email, notes, tags, created_at, organizations(name)').eq('id', id).eq('workspace_id', ws).maybeSingle()
    if (!c) return reply({ error: 'Contact not found.' }, 404)
    const [acts, count, tasks, deals] = await Promise.all([
      asUser.from('activities').select('kind, body, occurred_at').eq('contact_id', id).order('occurred_at', { ascending: false }).limit(MAX_ACTIVITIES),
      asUser.from('activities').select('id', { count: 'exact', head: true }).eq('contact_id', id),
      asUser.from('tasks').select('title, due_on, done_at').eq('contact_id', id).order('due_on', { nullsFirst: false }).limit(20),
      asUser.from('deals').select('title, value, expected_close, pipeline_stages(name, kind)').eq('contact_id', id).limit(10),
    ])
    const org = c.organizations as unknown as { name: string } | null
    const facts: ContactFacts = {
      workspace: workspace.name, today, currency: workspace.currency,
      contact: { name: c.name, title: c.title, email: c.email, company: org?.name ?? null, tags: c.tags ?? [], notes: c.notes, added: String(c.created_at).slice(0, 10) },
      activities: (acts.data ?? []).map((a) => ({ kind: a.kind, body: a.body, occurred_at: String(a.occurred_at).slice(0, 10) })),
      activityCount: count.count ?? 0,
      tasks: (tasks.data ?? []).map((t) => ({ title: t.title, due_on: t.due_on, done: !!t.done_at })),
      deals: (deals.data ?? []).map((d) => {
        const s = d.pipeline_stages as unknown as { name: string; kind: string } | null
        return { title: d.title, value: d.value === null ? null : Number(d.value), stage: s?.name ?? '', status: s?.kind ?? 'open', expected_close: d.expected_close }
      }),
    }
    request = action === 'summary' ? summaryRequest(facts) : draftRequest(facts, body.goal ?? null)
  }

  // ---- reserve one request from the daily allowance (the database says no when the cap is reached)
  const admin = createClient(url, secretKey(), { auth: { persistSession: false } })
  const { data: reqId, error: capError } = await admin.rpc('ai_take', { ws, uid: auth.user.id, act: action })
  if (capError) return reply({ error: capError.message }, 429)
  const done = (ok: boolean, inTok = 0, outTok = 0) =>
    admin.rpc('ai_done', { req: reqId, success: ok, mdl: MODEL, tokens_in: inTok, tokens_out: outTok })

  const apiKey = Deno.env.get('ANTHROPIC_API_KEY')
  if (!apiKey) { await done(false); return reply({ error: RESTING }, 503) }

  // ---- ask the model
  const client = new Anthropic({ apiKey, maxRetries: 1, timeout: 45_000 })
  const format = action === 'draft' ? DRAFT_SCHEMA : action === 'call_list' ? CALL_LIST_SCHEMA : null
  let msg: Anthropic.Message
  try {
    msg = await client.messages.create({
      model: MODEL,
      max_tokens: MAX_OUTPUT_TOKENS,
      output_config: format ? { effort: 'low', format: { type: 'json_schema', schema: format } } : { effort: 'low' },
      system: request.system,
      messages: [{ role: 'user', content: request.user }],
    })
  } catch (err) {
    // An empty prepaid balance, an outage or a timeout all end here. Not counted against the workspace.
    if (err instanceof Anthropic.APIError) console.error('AI request failed', err.status, err.message)
    else console.error('AI request failed', err)
    await done(false)
    return reply({ error: RESTING }, 503)
  }

  const usedIn = msg.usage.input_tokens
  const usedOut = msg.usage.output_tokens
  if (msg.stop_reason === 'refusal') {
    await done(false, usedIn, usedOut)
    return reply({ error: 'The AI could not help with this one. Try rewording the goal.' }, 422)
  }
  const text = msg.content.filter((b) => b.type === 'text').map((b) => (b as Anthropic.TextBlock).text).join('').trim()
  await done(true, usedIn, usedOut)
  const { data: quota } = await asUser.rpc('ai_quota', { ws })

  if (action === 'summary') return reply({ text, quota })
  let parsed: unknown = null
  try { parsed = JSON.parse(text) } catch { /* handled below */ }
  if (action === 'draft') {
    const d = parsed as { subject?: unknown; body?: unknown } | null
    if (typeof d?.subject !== 'string' || typeof d?.body !== 'string') return reply({ error: 'The AI reply came back incomplete. Please try again.' }, 502)
    return reply({ subject: d.subject, body: d.body, quota })
  }
  return reply({ picks: cleanPicks(parsed, candidates), quota })
})
