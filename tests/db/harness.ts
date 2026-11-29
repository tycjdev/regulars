/**
 * A throwaway Postgres (PGlite, runs inside the test process) that mimics the parts of
 * Supabase our migrations rely on: the auth schema, auth.uid(), and the anon/authenticated roles.
 * Then every migration in supabase/migrations is applied, in order, exactly as written.
 */
import { PGlite } from '@electric-sql/pglite'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const SUPABASE_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  grant usage on schema auth to anon, authenticated;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
`

export async function freshDb() {
  const db = new PGlite()
  await db.exec(SUPABASE_STUB)
  const dir = join(process.cwd(), 'supabase', 'migrations')
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(join(dir, f), 'utf8'))
  }
  return db
}

export type Db = PGlite

/** Create an account the way Supabase Auth would. */
export async function addUser(db: Db, id: string, email: string) {
  await db.query('insert into auth.users (id, email) values ($1, $2)', [id, email])
}

/** Run queries as a signed-in user (or as a signed-out visitor when id is null), like the API does. */
export async function as<T>(db: Db, id: string | null, fn: () => Promise<T>): Promise<T> {
  await db.exec(id ? 'set role authenticated' : 'set role anon')
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [id ?? ''])
  try {
    return await fn()
  } finally {
    await db.exec('reset role')
    await db.query(`select set_config('request.jwt.claim.sub', '', false)`)
  }
}
