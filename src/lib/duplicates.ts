import type { Contact, ContactInput } from './types'

export type Duplicate = { contact: Contact; reason: string }

const normName = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const normEmail = (s: string | null) => (s ?? '').trim().toLowerCase()
/** The last 9 digits, so "+63 917 555 0100" and "0917-555-0100" match. Short numbers don't count. */
const normPhone = (s: string | null) => { const d = (s ?? '').replace(/\D/g, ''); return d.length >= 7 ? d.slice(-9) : '' }

/**
 * Contacts that look like the same person as the one being typed: same email, same phone number, or the same name
 * (ignoring capitals, accents and punctuation). Most certain first, at most five.
 */
export function findDuplicates(form: Pick<ContactInput, 'name' | 'email' | 'phone'>, all: Contact[], exceptId?: string): Duplicate[] {
  const email = normEmail(form.email)
  const phone = normPhone(form.phone)
  const name = normName(form.name)
  const out: (Duplicate & { rank: number })[] = []
  for (const c of all) {
    if (c.id === exceptId) continue
    if (email && normEmail(c.email) === email) out.push({ contact: c, reason: 'same email', rank: 0 })
    else if (phone && normPhone(c.phone) === phone) out.push({ contact: c, reason: 'same phone', rank: 1 })
    else if (name.length >= 3 && normName(c.name) === name) out.push({ contact: c, reason: 'same name', rank: 2 })
  }
  return out.sort((a, b) => a.rank - b.rank || a.contact.name.localeCompare(b.contact.name)).slice(0, 5).map(({ contact, reason }) => ({ contact, reason }))
}
