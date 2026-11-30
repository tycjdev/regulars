// @vitest-environment node
/**
 * M9: AI requests cost real money, so the database decides whether one may run. Daily caps per workspace and
 * for the whole app, an off switch, and nobody can reserve or record AI use through the API.
 */
import { freshDb, addUser, as, type Db } from './harness'

const MAYA = '00000000-0000-0000-0000-00000000000a'
const LEO = '00000000-0000-0000-0000-00000000000b'

let db: Db
let cafe: string
let bakery: string
const rows = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as Record<string, unknown>[]
const one = async (sql: string, params: unknown[] = []) => (await rows(sql, params))[0]
/** What the AI edge function does (as the server) before each request. */
const take = (ws: string, uid = MAYA, act = 'summary') => one('select public.ai_take($1, $2, $3) as id', [ws, uid, act]).then((r) => r.id as number)
const quota = (ws: string, user = MAYA) => as(db, user, async () => (await one('select public.ai_quota($1) as q', [ws])).q as { used: number; limit: number; left: number })

beforeEach(async () => {
  db = await freshDb()
  await addUser(db, MAYA, 'maya@cafe.test'); await addUser(db, LEO, 'leo@bakery.test')
  cafe = await as(db, MAYA, async () => (await one("select (public.create_workspace('The Corner Café')).id as id")).id as string)
  bakery = await as(db, LEO, async () => (await one("select (public.create_workspace('Leo''s Bakery')).id as id")).id as string)
}, 30_000)

describe('AI requests have a daily cap', () => {
  it('a free workspace gets 10 a day, then a plain message saying when they reset', async () => {
    for (let i = 0; i < 10; i++) await take(cafe)
    expect(await quota(cafe)).toEqual({ used: 10, limit: 10, left: 0 })
    await expect(take(cafe)).rejects.toThrow(/used today's 10 AI requests/)
    // another business is not affected
    expect(await take(bakery, LEO)).toBeGreaterThan(0)
  })

  it('a Pro workspace gets 50', async () => {
    await db.query("insert into public.subscriptions (workspace_id, paddle_subscription_id, paddle_customer_id, status, last_event_at) values ($1, 'sub_1', 'ctm_1', 'active', now())", [cafe])
    expect((await quota(cafe)).limit).toBe(50)
  })

  it('a request that failed (say, the AI was down) is not counted', async () => {
    const id = await take(cafe)
    await db.query("select public.ai_done($1, false, 'claude-haiku-5-5', 0, 0)", [id])
    expect((await quota(cafe)).used).toBe(0)
  })

  it('records the real token cost of each request', async () => {
    const id = await take(cafe)
    await db.query("select public.ai_done($1, true, 'claude-haiku-5-5', 2900, 410)", [id])
    expect(await one('select model, input_tokens, output_tokens, ok from public.ai_usage where id = $1', [id]))
      .toEqual({ model: 'claude-haiku-5-5', input_tokens: 2900, output_tokens: 410, ok: true })
  })

  it('the whole app stops at its daily ceiling, so a flood of visitors cannot drain the AI budget', async () => {
    await db.query('update public.ai_settings set daily_ceiling = 3')
    await take(cafe); await take(cafe); await take(bakery, LEO)
    await expect(take(cafe)).rejects.toThrow(/daily limit is reached/)
  })

  it('one switch turns AI off for everyone', async () => {
    await db.query('update public.ai_settings set enabled = false')
    await expect(take(cafe)).rejects.toThrow(/resting/)
  })
})

describe('nobody can get around the cap', () => {
  it('only the server can reserve or record AI use; the app can only read its own quota', async () => {
    await expect(as(db, MAYA, () => rows('select public.ai_take($1, $2, $3)', [cafe, MAYA, 'summary']))).rejects.toThrow(/permission denied/)
    await expect(as(db, MAYA, () => rows("select public.ai_done(1, true, 'x', 0, 0)"))).rejects.toThrow(/permission denied/)
    await expect(as(db, MAYA, () => rows('insert into public.ai_usage (workspace_id, action) values ($1, $2)', [cafe, 'summary']))).rejects.toThrow(/permission denied/)
    await expect(as(db, MAYA, () => rows('update public.ai_settings set daily_ceiling = 999999'))).rejects.toThrow(/permission denied/)
  })

  it('you can only spend your own workspace\'s requests, and only see its quota', async () => {
    await expect(take(cafe, LEO)).rejects.toThrow(/not in this workspace/)
    await expect(quota(cafe, LEO)).rejects.toThrow(/not found/i)
  })
})

describe('saved AI chats', () => {
  const chat = async (ws: string, uid: string, title = 'Who should I call today?') =>
    (await one('insert into public.ai_chats (workspace_id, user_id, title) values ($1, $2, $3) returning id', [ws, uid, title])).id as string

  it('each person sees only their own chats, not even the owner sees a teammate’s', async () => {
    await db.query("insert into public.members (workspace_id, user_id, role, email) values ($1, $2, 'member', 'leo@bakery.test') on conflict do nothing", [cafe, LEO])
    const mine = await chat(cafe, MAYA)
    await db.query("insert into public.ai_messages (chat_id, role, text) values ($1, 'user', 'Hi'), ($1, 'assistant', 'Hello')", [mine])
    await chat(cafe, LEO, 'Leo’s question')
    const seen = await as(db, MAYA, () => rows('select title from public.ai_chats'))
    expect(seen.map((r) => r.title)).toEqual(['Who should I call today?'])
    expect(await as(db, LEO, () => rows('select * from public.ai_messages where chat_id = $1', [mine]))).toHaveLength(0)
    expect(await as(db, MAYA, () => rows('select text from public.ai_messages where chat_id = $1 order by id', [mine]))).toHaveLength(2)
  })

  it('people can delete their own chats (and its messages), but never write or edit them directly', async () => {
    const mine = await chat(cafe, MAYA)
    await db.query("insert into public.ai_messages (chat_id, role, text) values ($1, 'user', 'Hi')", [mine])
    await expect(as(db, MAYA, () => rows("insert into public.ai_chats (workspace_id, user_id, title) values ($1, $2, 'x')", [cafe, MAYA]))).rejects.toThrow(/permission denied/)
    await expect(as(db, MAYA, () => rows("update public.ai_chats set title = 'x' where id = $1", [mine]))).rejects.toThrow(/permission denied/)
    await expect(as(db, MAYA, () => rows("insert into public.ai_messages (chat_id, role, text) values ($1, 'assistant', 'fake')", [mine]))).rejects.toThrow(/permission denied/)
    await as(db, LEO, () => rows('delete from public.ai_chats where id = $1', [mine]))
    expect(await one('select count(*)::int as n from public.ai_chats where id = $1', [mine])).toEqual({ n: 1 })   // Leo can't
    await as(db, MAYA, () => rows('delete from public.ai_chats where id = $1', [mine]))
    expect(await one('select count(*)::int as n from public.ai_messages where chat_id = $1', [mine])).toEqual({ n: 0 })
  })

  it('keeps each person’s 10 most recent chats: a new one replaces the oldest', async () => {
    await db.query("insert into public.ai_chats (workspace_id, user_id, title, updated_at) select $1, $2, 'q' || g, now() - make_interval(hours => 20 - g) from generate_series(1, 10) g", [cafe, MAYA])
    await chat(cafe, MAYA, 'The newest')
    const titles = (await rows('select title from public.ai_chats where user_id = $1 order by updated_at', [MAYA])).map((r) => r.title)
    expect(titles).toHaveLength(10)
    expect(titles).not.toContain('q1')          // the oldest went
    expect(titles[titles.length - 1]).toBe('The newest')
    await chat(cafe, LEO, 'Leo is not affected')
    expect(await one('select count(*)::int as n from public.ai_chats where user_id = $1', [MAYA])).toEqual({ n: 10 })
  })

  it('a chat holds at most 50 messages (25 questions)', async () => {
    const c = await chat(cafe, MAYA)
    await db.query("insert into public.ai_messages (chat_id, role, text) select $1, case when g % 2 = 1 then 'user' else 'assistant' end, 'm' || g from generate_series(1, 50) g", [c])
    await expect(db.query("insert into public.ai_messages (chat_id, role, text) values ($1, 'user', 'one more')", [c])).rejects.toThrow(/This chat is full/)
  })

  it('every night, chats unused for 10 days are deleted; with no limit set, nothing is', async () => {
    const old = await chat(cafe, MAYA, 'Old')
    await chat(cafe, MAYA, 'Recent')
    await db.query("update public.ai_chats set updated_at = now() - interval '11 days' where id = $1", [old])
    expect(await one('select public.clean_old_ai_chats() as n')).toEqual({ n: 1 })
    expect((await rows('select title from public.ai_chats')).map((r) => r.title)).toEqual(['Recent'])
    await db.query("update public.ai_chats set updated_at = now() - interval '400 days'")
    await db.query('update public.ai_settings set chat_days = null')
    expect(await one('select public.clean_old_ai_chats() as n')).toEqual({ n: 0 })
  })

  it('anyone signed in can read the rules, nobody can change them', async () => {
    expect(await as(db, MAYA, async () => (await one('select public.ai_chat_rules() as r')).r)).toEqual({ chats: 10, messages: 50, days: 10 })
    await expect(as(db, MAYA, () => rows('update public.ai_settings set chats_per_person = 999'))).rejects.toThrow(/permission denied/)
    await expect(as(db, MAYA, () => rows('select public.clean_old_ai_chats()'))).rejects.toThrow(/permission denied/)
  })

  it('a question is one AI request, the same as any other', async () => {
    expect(await take(cafe, MAYA, 'ask')).toBeGreaterThan(0)
    expect((await quota(cafe)).used).toBe(1)
  })
})
