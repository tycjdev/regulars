import { Download, Tag, Trash2 } from 'lucide-react'

/** What to do with the ticked rows of a list: tag, untag, export or delete them. Pinned while you scroll. */
export function BulkBar({ count, tags, tag, onTag, busy, onAddTag, onRemoveTag, onExport, onDelete, onClear }:
  { count: number; tags: string[]; tag: string; onTag: (t: string) => void; busy: boolean
    onAddTag: () => void; onRemoveTag: () => void; onExport: () => void; onDelete: () => void; onClear: () => void }) {
  return (
    <div role="region" aria-label="Bulk actions" className="sticky top-[58px] z-20 mb-4 flex flex-wrap items-center gap-2 rounded-2xl bg-ink px-4 py-3 text-white shadow-card-hover lg:top-3">
      <span className="mr-2 font-mono text-sm font-semibold">{count} SELECTED</span>
      <label htmlFor="bulk-tag" className="sr-only">Tag</label>
      <span className="relative">
        <Tag size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-white/50" aria-hidden="true" />
        <input id="bulk-tag" list="bulk-tags" maxLength={30} value={tag} onChange={(e) => onTag(e.target.value)} placeholder="tag"
          className="w-36 rounded-lg border-2 border-white/15 bg-white/10 py-1.5 pl-8 pr-2 text-sm text-white outline-none placeholder:text-white/40 focus:border-white/40" />
        <datalist id="bulk-tags">{tags.map((t) => <option key={t} value={t} />)}</datalist>
      </span>
      <button type="button" disabled={busy || !tag.trim()} onClick={onAddTag} className="rounded-lg bg-white px-3 py-1.5 text-sm font-bold text-ink hover:bg-white/90 disabled:opacity-40">Add tag</button>
      <button type="button" disabled={busy || !tag.trim()} onClick={onRemoveTag} className="rounded-lg px-3 py-1.5 text-sm font-bold text-white ring-2 ring-white/25 hover:bg-white/10 disabled:opacity-40">Remove tag</button>
      <button type="button" disabled={busy} onClick={onExport} className="rounded-lg px-3 py-1.5 text-sm font-bold text-white ring-2 ring-white/25 hover:bg-white/10"><Download size={14} className="mr-1 inline" aria-hidden="true" />Export</button>
      <button type="button" disabled={busy} onClick={onDelete} className="rounded-lg px-3 py-1.5 text-sm font-bold text-red-300 ring-2 ring-red-300/40 hover:bg-red-500/15"><Trash2 size={14} className="mr-1 inline" aria-hidden="true" />Delete</button>
      <button type="button" onClick={onClear} className="ml-auto text-sm font-semibold text-white/70 hover:text-white">Clear</button>
    </div>
  )
}
