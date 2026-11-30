import { useState } from 'react'
import { Link } from 'react-router'
import { Combine, Users } from 'lucide-react'
import type { Contact } from '../lib/types'
import type { Duplicate } from '../lib/duplicates'
import { buttonClass } from './ui'

/** "This might be someone you already have", with a link to each match, and Merge on an existing contact. */
export function DuplicateWarning({ dupes, base, canMerge, onMerge }:
  { dupes: Duplicate[]; base: string; canMerge: boolean; onMerge?: (other: Contact) => void }) {
  if (dupes.length === 0) return null
  return (
    <div role="status" className="rounded-2xl border-2 border-amber/50 bg-amber/10 p-4 sm:p-5">
      <p className="flex items-center gap-2 font-bold text-amber-dark"><Users size={18} aria-hidden="true" />
        {dupes.length === 1 ? 'This might be someone you already have' : 'These might be people you already have'}</p>
      <ul className="mt-3 space-y-2">
        {dupes.map(({ contact, reason }) => (
          <li key={contact.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <Link to={`${base}/contacts/${contact.id}`} className="font-semibold text-ink underline decoration-amber/60 underline-offset-2 hover:text-brand">{contact.name}</Link>
            <span className="font-mono text-xs font-semibold uppercase text-amber-dark">{reason}</span>
            {contact.email && <span className="truncate text-sub">{contact.email}</span>}
            {canMerge && onMerge && (
              <button type="button" onClick={() => onMerge(contact)} className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm font-bold text-ink ring-2 ring-amber/50 hover:bg-amber/20">
                <Combine size={14} aria-hidden="true" />Merge into this one
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** On an existing contact: pick any other contact and fold it into this one. */
export function MergePicker({ current, others, busy, onMerge }: { current: Contact; others: Contact[]; busy: boolean; onMerge: (other: Contact) => void }) {
  const [pick, setPick] = useState('')
  const choice = others.find((o) => o.id === pick)
  return (
    <section aria-labelledby="merge-h" className="card p-6 sm:p-8">
      <h2 id="merge-h" className="flex items-center gap-2 font-bold"><Combine size={18} aria-hidden="true" />Same person twice?</h2>
      <p className="mt-1 text-sm text-sub">Merge another contact into {current.name}. Their timeline, tasks and deals move here, empty details are filled in, tags and notes are combined, and the other contact is deleted.</p>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="min-w-0 flex-1">
          <span className="mb-2 block text-sm font-semibold">Contact to merge in</span>
          <select value={pick} onChange={(e) => setPick(e.target.value)}
            className="w-full rounded-xl border-2 border-line bg-white px-3 py-2.5 text-[15px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/15">
            <option value="">Choose…</option>
            {others.map((o) => <option key={o.id} value={o.id}>{o.name}{o.email ? ` (${o.email})` : ''}</option>)}
          </select>
        </label>
        <button type="button" disabled={!choice || busy} onClick={() => choice && onMerge(choice)} className={buttonClass('secondary')}>
          {busy ? 'Merging…' : 'Merge'}
        </button>
      </div>
    </section>
  )
}
