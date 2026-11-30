import { useEffect, useState, type FormEvent } from 'react'
import { ArrowDown, ArrowUp, Plus, SquareKanban, Trash2 } from 'lucide-react'
import { addStage, listStages, moveStage, removeStage, updateStage } from '../lib/api'
import type { Stage } from '../lib/types'
import { Alert, Button, messageOf } from './ui'

const INPUT = 'rounded-xl border-2 border-line bg-white px-3 py-2 text-[15px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/15 disabled:bg-soft'

/** One stage: its name and chance of winning save when you leave the field. Open stages can move and be removed. */
function StageRow({ stage, first, last, busy, onRename, onChance, onMove, onRemove }:
  { stage: Stage; first: boolean; last: boolean; busy: boolean; onRename: (name: string) => void; onChance: (n: number) => void; onMove: (d: -1 | 1) => void; onRemove: () => void }) {
  const [name, setName] = useState(stage.name)
  const [chance, setChance] = useState(String(stage.win_chance ?? 0))
  const open = stage.kind === 'open'
  useEffect(() => { setName(stage.name); setChance(String(stage.win_chance ?? 0)) }, [stage.name, stage.win_chance])
  return (
    <li className="flex flex-wrap items-center gap-2 py-3">
      <label className="min-w-0 flex-1">
        <span className="sr-only">Name of the {stage.name} stage</span>
        <input value={name} maxLength={40} disabled={busy} onChange={(e) => setName(e.target.value)}
          onBlur={() => { if (name.trim() && name.trim() !== stage.name) onRename(name.trim()) }} className={`${INPUT} w-full`} />
      </label>
      <label className="flex items-center gap-1.5 text-sm text-sub">
        <span className="sr-only">Chance of winning for {stage.name}</span>
        <input type="number" min={0} max={100} value={open ? chance : stage.kind === 'won' ? '100' : '0'} disabled={busy || !open}
          onChange={(e) => setChance(e.target.value)}
          onBlur={() => { const n = Math.round(Number(chance)); if (open && Number.isFinite(n) && n >= 0 && n <= 100 && n !== stage.win_chance) onChance(n) }}
          className={`${INPUT} w-20 text-right font-mono`} />%
      </label>
      {open ? (
        <span className="flex items-center gap-1">
          <button type="button" disabled={busy || first} onClick={() => onMove(-1)} aria-label={`Move ${stage.name} earlier`} className="rounded-lg p-2 text-sub hover:bg-soft hover:text-ink disabled:opacity-30"><ArrowUp size={16} aria-hidden="true" /></button>
          <button type="button" disabled={busy || last} onClick={() => onMove(1)} aria-label={`Move ${stage.name} later`} className="rounded-lg p-2 text-sub hover:bg-soft hover:text-ink disabled:opacity-30"><ArrowDown size={16} aria-hidden="true" /></button>
          <button type="button" disabled={busy} onClick={onRemove} aria-label={`Remove ${stage.name}`} className="rounded-lg p-2 text-sub hover:bg-red-50 hover:text-red-700"><Trash2 size={16} aria-hidden="true" /></button>
        </span>
      ) : (
        <span className="w-[108px] text-right font-mono text-[11px] font-semibold uppercase text-mute">Always last</span>
      )}
    </li>
  )
}

/** Settings → the stages of the deals board. Owners and admins only. */
export function StageEditor({ workspaceId }: { workspaceId: string }) {
  const [stages, setStages] = useState<Stage[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [newName, setNewName] = useState('')
  const [newChance, setNewChance] = useState('50')

  const reload = () => listStages(workspaceId).then(setStages)
  useEffect(() => { reload().catch((e) => setError(messageOf(e))) }, [workspaceId]) // eslint-disable-line react-hooks/exhaustive-deps

  async function run(fn: () => Promise<void>) {
    setBusy(true); setError(null)
    try { await fn(); await reload() } catch (e) { setError(messageOf(e)); await reload().catch(() => {}) } finally { setBusy(false) }
  }

  function add(e: FormEvent) {
    e.preventDefault()
    const n = Math.round(Number(newChance))
    void run(async () => { await addStage(workspaceId, newName.trim(), Number.isFinite(n) ? n : 50); setNewName('') })
  }

  const open = (stages ?? []).filter((s) => s.kind === 'open')
  return (
    <section aria-labelledby="stages-h" className="card mt-8 p-6 sm:p-8">
      <div className="flex items-start gap-4">
        <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-ink text-amber sm:inline-flex"><SquareKanban size={24} aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          <h2 id="stages-h" className="text-lg font-bold">Deal stages</h2>
          <p className="mt-1 text-sm leading-relaxed text-sub">
            The columns of your deals board, in order. Name them the way your business works. The chance of winning feeds the monthly forecast on Home. Won and Lost always come last.
          </p>
        </div>
      </div>
      {error && <div className="mt-5"><Alert>{error}</Alert></div>}
      {stages && (
        <ul className="mt-4 divide-y-2 divide-line">
          {stages.map((s) => (
            <StageRow key={s.id} stage={s} busy={busy}
              first={open[0]?.id === s.id} last={open[open.length - 1]?.id === s.id}
              onRename={(name) => void run(() => updateStage(s.id, { name }))}
              onChance={(win_chance) => void run(() => updateStage(s.id, { win_chance }))}
              onMove={(d) => void run(() => moveStage(workspaceId, s.id, d))}
              onRemove={() => { if (window.confirm(`Remove the ${s.name} stage?`)) void run(() => removeStage(workspaceId, s.id)) }} />
          ))}
        </ul>
      )}
      {stages && open.length < 8 && (
        <form onSubmit={add} className="mt-4 flex flex-wrap items-center gap-2 border-t-2 border-line pt-4">
          <label className="min-w-0 flex-1">
            <span className="sr-only">New stage name</span>
            <input value={newName} maxLength={40} onChange={(e) => setNewName(e.target.value)} placeholder="New stage, like “Tasting booked”" className={`${INPUT} w-full`} />
          </label>
          <label className="flex items-center gap-1.5 text-sm text-sub">
            <span className="sr-only">Chance of winning for the new stage</span>
            <input type="number" min={0} max={100} value={newChance} onChange={(e) => setNewChance(e.target.value)} className={`${INPUT} w-20 text-right font-mono`} />%
          </label>
          <Button type="submit" size="sm" disabled={busy || !newName.trim()}><Plus size={15} aria-hidden="true" />Add stage</Button>
        </form>
      )}
    </section>
  )
}
