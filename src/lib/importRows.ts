import type { ImportRow } from './api'
import { splitTags } from './csv'

const looksLikeEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
const cut = (v: string | undefined, n: number) => (v ?? '').trim().slice(0, n)

export type Parsed = { file: string; headers: string[]; rows: string[][] }

/** Turn spreadsheet rows into contacts using the chosen column for each field. */
export function buildRows(p: Parsed, map: string[]) {
  const col = (key: string) => map.indexOf(key)
  const at = (r: string[], key: string) => (col(key) >= 0 ? r[col(key)] ?? '' : '')
  const out: ImportRow[] = []
  let noName = 0, badEmail = 0
  for (const r of p.rows) {
    const name = cut(at(r, 'name'), 120)
    if (!name) { noName++; continue }
    const rawEmail = cut(at(r, 'email'), 200)
    const email = rawEmail && looksLikeEmail(rawEmail) ? rawEmail : undefined
    if (rawEmail && !email) badEmail++
    const custom: Record<string, string> = {}
    map.forEach((m, i) => { if (m.startsWith('custom:') && (r[i] ?? '').trim()) custom[m.slice(7)] = cut(r[i], 200) })
    out.push({
      name, email, phone: cut(at(r, 'phone'), 40) || undefined, title: cut(at(r, 'title'), 120) || undefined,
      company: cut(at(r, 'company'), 120) || undefined, tags: splitTags(at(r, 'tags')), notes: cut(at(r, 'notes'), 5000) || undefined, custom,
    })
  }
  return { rows: out, noName, badEmail }
}

