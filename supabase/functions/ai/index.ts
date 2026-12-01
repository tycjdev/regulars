/**
 * The AI helpers, as the signed-in user:
 *   - summary:   a short summary of one contact, from their timeline, tasks and deals
 *   - draft:     a follow-up email to one contact, with an optional goal ("chase the proposal")
 *   - ask:       a question about the business in your own words; the AI answers using read-only lookups. Chats are
 *                saved (private to the person) until they delete them, and a follow-up continues the saved chat.
 *
 * The data is read with the caller's own rights (row level security), so the AI only ever sees what that person can
 * see, and it can never change anything. Before every request the database reserves one from the workspace's daily
 * allowance and the app-wide ceiling (ai_take); afterwards the real token cost is recorded (ai_done).
 *
 * Secrets (Supabase → Edge Functions → Secrets): ANTHROPIC_API_KEY. Without it, the AI helpers say they're resting.
 * The Anthropic account is prepaid with auto-reload off: when the balance is empty, requests fail and nothing is billed.
 */
import Anthropic from 'npm:@anthropic-ai/sdk@1.14.0'
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { publishableKey, secretKey } from '../_shared/keys.ts'
import {
  AI_ACTIONS, DRAFT_SCHEMA, MAX_ACTIVITIES, MAX_OUTPUT_TOKENS, MODEL,
  type AiAction, type ContactFacts, draftRequest, summaryRequest, trimFacts,
} from '../_shared/ai.ts'
import {
  ASK_TOOLS, MAX_QUESTION, MAX_ROUNDS, MAX_ROWS, MAX_TURNS, askSystem, chatTitle, cleanHistory, cleanQuery, filterDeals, filterTasks, isAskTool, mentioned, toolResult,
  type DealRow, type Seen, type TaskRow,
} from '../_shared/ask.ts'

// APP_URL: the app's public address (a function secret); self-hosters set their own.
const ORIGINS = [Deno.env.get('APP_URL') ?? 'https://crm.tycj.dev', 'http://localhost:5174']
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
type Ws = { name: string; timezone: string; currency: string }

/** One contact's details, timeline, tasks and deals, read as the user. */
async function contactFacts(db: SupabaseClient, ws: string, workspace: Ws, today: string, id: string): Promise<ContactFacts | null> {
  const { data: c } = await db.from('contacts')
    .select('id, name, title, email, notes, tags, created_at, organizations(name)').eq('id', id).eq('workspace_id', ws).maybeSingle()
  if (!c) return null
  const [acts, count, tasks, deals] = await Promise.all([
    db.from('activities').select('kind, body, occurred_at').eq('contact_id', id).order('occurred_at', { ascending: false }).limit(MAX_ACTIVITIES),
    db.from('activities').select('id', { count: 'exact', head: true }).eq('contact_id', id),
    db.from('tasks').select('title, due_on, done_at').eq('contact_id', id).order('due_on', { nullsFirst: false }).limit(20),
    db.from('deals').select('title, value, expected_close, pipeline_stages(name, kind)').eq('contact_id', id).limit(10),
  ])
  const org = c.organizations as unknown as { name: string } | null
  return {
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
}

/** Run one read-only lookup for "Ask Regulars". Returns what the model sees, and remembers names for links. */
async function runLookup(db: SupabaseClient, ws: string, workspace: Ws, today: string, me: string, name: string, input: Record<string, unknown>, seen: Seen[]): Promise<unknown> {
  if (name === 'search_contacts') {
    const q = cleanQuery(input.query)
    if (!q) return { error: 'Give a name, company, email or tag to search for.' }
    const like = `%${q}%`
    const [people, orgs, tagged] = await Promise.all([
      db.from('contacts').select('id, name, title, email, tags, organizations(name)').eq('workspace_id', ws)
        .or(`name.ilike.${like},email.ilike.${like},title.ilike.${like}`).limit(MAX_ROWS),
      db.from('organizations').select('id').eq('workspace_id', ws).ilike('name', like).limit(10),
      db.from('contacts').select('id, name, title, email, tags, organizations(name)').eq('workspace_id', ws).contains('tags', [q.toLowerCase()]).limit(MAX_ROWS),
    ])
    const orgIds = (orgs.data ?? []).map((o) => o.id)
    const atOrgs = orgIds.length
      ? (await db.from('contacts').select('id, name, title, email, tags, organizations(name)').eq('workspace_id', ws).in('organization_id', orgIds).limit(MAX_ROWS)).data ?? []
      : []
    const all = new Map<string, Record<string, unknown>>()
    for (const c of [...(people.data ?? []), ...atOrgs, ...(tagged.data ?? [])]) {
      if (all.size >= MAX_ROWS || all.has(c.id)) continue
      const org = c.organizations as unknown as { name: string } | null
      all.set(c.id, { id: c.id, name: c.name, title: c.title, email: c.email, company: org?.name ?? null, tags: c.tags })
      seen.push({ kind: 'contact', id: c.id, name: c.name })
    }
    return { found: all.size, contacts: [...all.values()] }
  }
  if (name === 'get_contact') {
    const f = await contactFacts(db, ws, workspace, today, String(input.contact_id ?? ''))
    if (!f) return { error: 'No contact with that id. Use search_contacts to find the right id.' }
    seen.push({ kind: 'contact', id: String(input.contact_id), name: f.contact.name })
    const t = trimFacts(f)
    return { contact: t.contact, timeline: t.activities, timeline_total: f.activityCount, tasks: t.tasks, deals: t.deals }
  }
  if (name === 'list_deals') {
    const { data } = await db.from('deals')
      .select('id, title, value, expected_close, closed_at, updated_at, pipeline_stages(name, kind), contacts(name), organizations(name)')
      .eq('workspace_id', ws).order('updated_at', { ascending: false }).limit(1000)
    const rows: DealRow[] = (data ?? []).map((d) => {
      const s = d.pipeline_stages as unknown as { name: string; kind: 'open' | 'won' | 'lost' } | null
      return {
        id: d.id, title: d.title, value: d.value === null ? null : Number(d.value), stage: s?.name ?? '', kind: s?.kind ?? 'open',
        contact: (d.contacts as unknown as { name: string } | null)?.name ?? null, company: (d.organizations as unknown as { name: string } | null)?.name ?? null,
        expected_close: d.expected_close, closed_at: d.closed_at, updated_at: d.updated_at,
      }
    })
    const result = filterDeals(rows, input, today)
    for (const d of result.deals) seen.push({ kind: 'deal', id: d.id, name: d.title })
    return result
  }
  if (name === 'list_tasks') {
    const { data } = await db.from('tasks').select('title, due_on, done_at, assignee_id, contacts(name)').eq('workspace_id', ws)
      .order('due_on', { nullsFirst: false }).limit(1000)
    const rows: TaskRow[] = (data ?? []).map((t) => ({
      title: t.title, due_on: t.due_on, done_at: t.done_at, contact: (t.contacts as unknown as { name: string } | null)?.name ?? null,
      assignee: t.assignee_id === null ? null : t.assignee_id === me ? 'you' : 'a teammate',
    }))
    return filterTasks(rows, String(input.when ?? 'all'), today)
  }
  if (name === 'people_to_call') {
    const { data, error } = await db.rpc('call_candidates', { ws })
    if (error) return { error: 'That lookup is not available right now.' }
    const people = (data ?? []) as { id: string; name: string }[]
    for (const c of people) seen.push({ kind: 'contact', id: c.id, name: c.name })
    return { people }
  }
  // business_report
  const { data, error } = await db.rpc('workspace_report', { ws })
  return error ? { error: 'The report is not available right now.' } : data
}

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
  const me = auth.user.id

  let body: { action?: string; workspace_id?: string; contact_id?: string; goal?: string; chat_id?: string | null; question?: string }
  try { body = await req.json() } catch { return reply({ error: 'Bad request' }, 400) }
  const action = body.action as AiAction
  if (!AI_ACTIONS.includes(action)) return reply({ error: 'Unknown AI action.' }, 400)
  const ws = body.workspace_id ?? ''

  // ---- gather the data, as the user (row level security applies)
  const { data: workspace } = await asUser.from('workspaces').select('name, timezone, currency').eq('id', ws).maybeSingle()
  if (!workspace) return reply({ error: 'Workspace not found.' }, 404)
  const today = dayIn(workspace.timezone)

  const admin = createClient(url, secretKey(), { auth: { persistSession: false } })
  let request: { system: string; user: string } | null = null
  let history: { role: 'user' | 'assistant'; text: string }[] | null = null
  let chatId: string | null = null
  if (action === 'ask') {
    const question = String(body.question ?? '').trim().slice(0, MAX_QUESTION)
    if (!question) return reply({ error: 'Type a question first.' }, 400)
    let previous: { role: 'user' | 'assistant'; text: string }[] = []
    if (body.chat_id) {
      // A saved chat: only its owner, in this workspace, can continue it. The history comes from the database.
      const { data: chat } = await admin.from('ai_chats').select('id').eq('id', body.chat_id).eq('workspace_id', ws).eq('user_id', me).maybeSingle()
      if (!chat) return reply({ error: 'That chat was not found. Start a new one.' }, 404)
      chatId = chat.id
      // A full chat takes no more questions: say so before spending anything on the AI.
      const [{ count }, { data: rules }] = await Promise.all([
        admin.from('ai_messages').select('id', { count: 'exact', head: true }).eq('chat_id', chatId),
        admin.rpc('ai_chat_rules'),
      ])
      if ((count ?? 0) + 2 > ((rules as { messages?: number } | null)?.messages ?? 50)) {
        return reply({ error: 'This chat is full. Start a new chat to keep going.', full: true }, 409)
      }
      const { data: msgs } = await admin.from('ai_messages').select('role, text').eq('chat_id', chatId).order('id', { ascending: false }).limit(MAX_TURNS)
      previous = ((msgs ?? []) as { role: 'user' | 'assistant'; text: string }[]).reverse()
    }
    // A new chat needs no check: when someone is at their limit, the database replaces their oldest chat.
    history = cleanHistory([...previous, { role: 'user', text: question }]) ?? [{ role: 'user', text: question }]
  } else {
    const facts = await contactFacts(asUser, ws, workspace, today, body.contact_id ?? '')
    if (!facts) return reply({ error: 'Contact not found.' }, 404)
    request = action === 'summary' ? summaryRequest(facts) : draftRequest(facts, body.goal ?? null)
  }

  // ---- reserve one request from the daily allowance (the database says no when the cap is reached)
  const { data: reqId, error: capError } = await admin.rpc('ai_take', { ws, uid: me, act: action })
  if (capError) return reply({ error: capError.message }, 429)
  let usedIn = 0
  let usedOut = 0
  let cacheRead = 0
  let cacheWrite = 0
  const done = (ok: boolean) => admin.rpc('ai_done', {
    req: reqId, success: ok, mdl: MODEL, tokens_in: usedIn, tokens_out: usedOut, cache_read: cacheRead, cache_write: cacheWrite,
  })

  const apiKey = Deno.env.get('ANTHROPIC_API_KEY')
  if (!apiKey) { await done(false); return reply({ error: RESTING }, 503) }
  const client = new Anthropic({ apiKey, maxRetries: 1, timeout: 45_000 })

  try {
    // ---- "Ask Regulars": the model asks for lookups, Regulars runs them read-only, at most MAX_ROUNDS times
    if (action === 'ask') {
      const messages: Anthropic.MessageParam[] = history!.map((t) => ({ role: t.role, content: t.text }))
      const seen: Seen[] = []
      let answer = ''
      for (let round = 0; ; round++) {
        const last = round >= MAX_ROUNDS
        const msg = await client.messages.create({
          model: MODEL,
          max_tokens: MAX_OUTPUT_TOKENS,
          output_config: { effort: 'low' },
          system: askSystem(workspace.name, today, workspace.currency),
          tools: ASK_TOOLS as unknown as Anthropic.Tool[],
          tool_choice: last ? { type: 'none' } : { type: 'auto' },   // the last round must answer with what it has
          messages,
          // Each round re-sends everything before it; caching lets the next round read that part back cheaply.
          cache_control: { type: 'ephemeral' },
        })
        usedIn += msg.usage.input_tokens
        usedOut += msg.usage.output_tokens
        cacheRead += msg.usage.cache_read_input_tokens ?? 0
        cacheWrite += msg.usage.cache_creation_input_tokens ?? 0
        if (msg.stop_reason === 'refusal') {
          await done(false)
          return reply({ error: 'The AI could not help with this question. Try asking it another way.' }, 422)
        }
        const calls = msg.content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use')
        if (msg.stop_reason !== 'tool_use' || !calls.length || last) {
          answer = msg.content.filter((b): b is Anthropic.TextBlock => b.type === 'text').map((b) => b.text).join('').trim()
          break
        }
        messages.push({ role: 'assistant', content: msg.content })
        const results: Anthropic.ToolResultBlockParam[] = []
        for (const call of calls.slice(0, 4)) {
          const input = (call.input ?? {}) as Record<string, unknown>
          const out = isAskTool(call.name)
            ? await runLookup(asUser, ws, workspace, today, me, call.name, input, seen).catch(() => ({ error: 'That lookup failed.' }))
            : { error: 'Unknown lookup.' }
          results.push({ type: 'tool_result', tool_use_id: call.id, content: toolResult(out) })
        }
        // Every tool_use needs a result, even ones past the per-round limit.
        for (const call of calls.slice(4)) results.push({ type: 'tool_result', tool_use_id: call.id, content: 'Skipped: too many lookups at once.', is_error: true })
        messages.push({ role: 'user', content: results })
      }
      await done(true)
      const { data: quota } = await asUser.rpc('ai_quota', { ws })
      if (!answer) return reply({ error: 'The AI came back without an answer. Please try asking again.' }, 502)
      const links = mentioned(answer, seen)
      // Save the question and answer to the person's chat (a new chat is named after its first question).
      const question = history![history!.length - 1].text
      if (!chatId) {
        const { data: chat, error } = await admin.from('ai_chats').insert({ workspace_id: ws, user_id: me, title: chatTitle(question) }).select('id').single()
        if (error) console.error('chat save failed', error.message)
        chatId = chat?.id ?? null
      }
      if (chatId) {
        // Both rows carry every column: in a multi-row insert, a column one row leaves out is sent as null.
        const { error } = await admin.from('ai_messages').insert([
          { chat_id: chatId, role: 'user', text: question, links: [] },
          { chat_id: chatId, role: 'assistant', text: answer.slice(0, 4000), links },
        ])
        if (error) console.error('chat messages save failed', error.message)
        await admin.from('ai_chats').update({ updated_at: new Date().toISOString() }).eq('id', chatId)
      }
      return reply({ chat_id: chatId, answer, links, quota })
    }

    // ---- summary and draft: one request each
    const format = action === 'draft' ? DRAFT_SCHEMA : null
    const msg = await client.messages.create({
      model: MODEL,
      max_tokens: MAX_OUTPUT_TOKENS,
      output_config: format ? { effort: 'low', format: { type: 'json_schema', schema: format } } : { effort: 'low' },
      system: request!.system,
      messages: [{ role: 'user', content: request!.user }],
    })
    usedIn = msg.usage.input_tokens
    usedOut = msg.usage.output_tokens
    if (msg.stop_reason === 'refusal') {
      await done(false)
      return reply({ error: 'The AI could not help with this one. Try rewording the goal.' }, 422)
    }
    const text = msg.content.filter((b): b is Anthropic.TextBlock => b.type === 'text').map((b) => b.text).join('').trim()
    await done(true)
    const { data: quota } = await asUser.rpc('ai_quota', { ws })

    if (action === 'summary') return reply({ text, quota })
    let parsed: unknown = null
    try { parsed = JSON.parse(text) } catch { /* handled below */ }
    const d = parsed as { subject?: unknown; body?: unknown } | null
    if (typeof d?.subject !== 'string' || typeof d?.body !== 'string') return reply({ error: 'The AI reply came back incomplete. Please try again.' }, 502)
    return reply({ subject: d.subject, body: d.body, quota })
  } catch (err) {
    // An empty prepaid balance, an outage or a timeout all end here. Not counted against the workspace.
    if (err instanceof Anthropic.APIError) console.error('AI request failed', err.status, err.message)
    else console.error('AI request failed', err)
    await done(false)
    return reply({ error: RESTING }, 503)
  }
})
