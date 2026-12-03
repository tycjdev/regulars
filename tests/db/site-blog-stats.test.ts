// @vitest-environment node
/**
 * tycj.dev blog stats (not part of the CRM): anyone can add a view and vote through the three functions,
 * a reader's second vote changes their vote instead of adding one, bad slugs are refused,
 * and nobody can read or write the site tables directly.
 */
import { freshDb, as, type Db } from './harness'

let db: Db
const V1 = '11111111-1111-4111-8111-111111111111'
const V2 = '22222222-2222-4222-8222-222222222222'
const anon = <T>(sql: string, params: unknown[] = []) =>
  as(db, null, async () => (await db.query(sql, params)).rows as T[])

beforeEach(async () => { db = await freshDb() })

it('counts views', async () => {
  await anon("select * from public.site_view('redis-explained-simply')")
  const [r] = await anon<{ views: number }>("select * from public.site_view('redis-explained-simply')")
  expect(Number(r.views)).toBe(2)
})

it('keeps one vote per reader, and a second vote changes it', async () => {
  await anon('select * from public.site_vote($1, $2, true)', ['owasp', V1])
  await anon('select * from public.site_vote($1, $2, true)', ['owasp', V2])
  const [r] = await anon<{ helpful: number; not_helpful: number }>('select * from public.site_vote($1, $2, false)', ['owasp', V1])
  expect([r.helpful, r.not_helpful]).toEqual([1, 1])
  const [s] = await anon<{ slug: string; helpful: number }>("select * from public.site_stats(array['owasp'])")
  expect(s.helpful).toBe(1)
})

it('refuses a slug that is not a blog slug', async () => {
  await expect(anon("select * from public.site_view('<script>')")).rejects.toThrow()
})

it('gives no direct access to the site tables', async () => {
  await expect(anon('select * from site.post_stats')).rejects.toThrow()
  await expect(anon("insert into site.votes (slug, voter, helpful) values ('x', $1, true)", [V1])).rejects.toThrow()
})
