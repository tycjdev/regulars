import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCorners, useDraggable, useDroppable, useSensor, useSensors,
  type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core'
import { CalendarDays, Download, Plus, SquareKanban } from 'lucide-react'
import { listContacts, listDeals, listOrganizations, listStages, moveDeal, subscribeDeals } from '../../lib/api'
import { canEdit, type Contact, type Deal, type Organization, type Stage } from '../../lib/types'
import { applyChange, inStage, placeDeal, totals } from '../../lib/pipeline'
import { money, moneyShort, shortDate } from '../../lib/format'
import { downloadCsv } from '../../lib/csv'
import { Alert, EmptyState, PageHeader, Spinner, buttonClass, messageOf } from '../../components/ui'
import { useWorkspace } from './WorkspaceLayout'

const DOT: Record<number, string> = { 0: 'bg-slate-400', 1: 'bg-brand', 2: 'bg-amber' }
const dotFor = (s: Stage) => (s.kind === 'won' ? 'bg-won' : s.kind === 'lost' ? 'bg-red-500' : DOT[s.position] ?? 'bg-brand')

type Lookup = { contact: Map<string, Contact>; org: Map<string, Organization> }

/** What a deal card shows. Used on the board and as the "ghost" that follows your pointer while dragging. */
function CardBody({ deal, currency, lookup }: { deal: Deal; currency: string; lookup: Lookup }) {
  const { workspace } = useWorkspace()
  const person = deal.contact_id ? lookup.contact.get(deal.contact_id)?.name : null
  const company = deal.organization_id ? lookup.org.get(deal.organization_id)?.name : null
  const who = [person, company].filter(Boolean).join(' · ')
  return (
    <>
      <Link to={`/app/w/${workspace.id}/deals/${deal.id}`} className="block text-sm font-semibold leading-snug text-ink outline-none hover:text-brand focus-visible:underline">{deal.title}</Link>
      {who && <p className="mt-1 truncate text-xs text-mute">{who}</p>}
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="font-mono text-[13px] font-semibold text-ink">{money(deal.value, currency)}</span>
        {deal.expected_close && (
          <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-mute"><CalendarDays size={12} aria-hidden="true" />{shortDate(deal.expected_close).replace(/, \d{4}$/, '')}</span>
        )}
      </div>
    </>
  )
}

const CARD = 'rounded-[14px] border-2 bg-white p-3.5 text-left outline-none'

function DealCard({ deal, currency, lookup, editable }: { deal: Deal; currency: string; lookup: Lookup; editable: boolean }) {
  const { workspace } = useWorkspace()
  const navigate = useNavigate()
  const drag = useDraggable({ id: deal.id, disabled: !editable })
  const drop = useDroppable({ id: `card:${deal.id}` })
  return (
    <li ref={drop.setNodeRef} className="relative">
      {drop.isOver && <span className="absolute -top-1.5 left-2 right-2 h-[3px] rounded-full bg-brand" aria-hidden="true" />}
      <div
        ref={drag.setNodeRef} {...drag.listeners} {...drag.attributes}
        aria-roledescription={editable ? 'draggable deal' : undefined}
        aria-label={editable ? `${deal.title}. Press space to pick up and move it.` : deal.title}
        onClick={(e) => { if (!(e.target as HTMLElement).closest('a')) navigate(`/app/w/${workspace.id}/deals/${deal.id}`) }}
        className={`${CARD} transition-[border-color,box-shadow,opacity] focus-visible:border-brand focus-visible:ring-4 focus-visible:ring-brand/15 border-line hover:border-ink/20 hover:shadow-card ${
          drag.isDragging ? 'opacity-30' : ''} ${editable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}`}
      >
        <CardBody deal={deal} currency={currency} lookup={lookup} />
      </div>
    </li>
  )
}

function Column({ stage, deals, currency, lookup, editable, total }:
  { stage: Stage; deals: Deal[]; currency: string; lookup: Lookup; editable: boolean; total: { count: number; sum: number } }) {
  const { workspace } = useWorkspace()
  const { setNodeRef, isOver } = useDroppable({ id: `stage:${stage.id}` })
  return (
    <section aria-label={stage.name} className={`flex min-w-0 flex-col rounded-[20px] border-2 p-2.5 transition-colors ${isOver ? 'border-brand/40 bg-brand-tint' : 'border-transparent bg-white/70'}`}>
      <header className="flex items-center justify-between gap-2 px-1.5 pb-3 pt-1.5">
        <span className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-sub">
          <span className={`h-2.5 w-2.5 rounded-full ${dotFor(stage)}`} aria-hidden="true" />{stage.name}
          <span className="rounded-md bg-soft px-1.5 py-0.5 text-[11px] text-mute">{total.count}</span>
        </span>
        <span className="font-mono text-xs font-semibold text-ink" title={money(total.sum, currency)}>{moneyShort(total.sum, currency)}</span>
      </header>
      <ul ref={setNodeRef} className="flex min-h-24 flex-1 flex-col gap-2.5 pb-1">
        {deals.map((d) => <DealCard key={d.id} deal={d} currency={currency} lookup={lookup} editable={editable} />)}
        {deals.length === 0 && <li className="rounded-[14px] border-2 border-dashed border-ink/10 px-3 py-6 text-center text-xs text-mute">Drop a deal here</li>}
      </ul>
      {editable && stage.kind === 'open' && (
        <Link to={`/app/w/${workspace.id}/deals/new?stage=${stage.id}`} className="mt-1 flex items-center justify-center gap-1.5 rounded-xl py-2 text-sm font-semibold text-mute hover:bg-white hover:text-brand">
          <Plus size={16} aria-hidden="true" />Add deal
        </Link>
      )}
    </section>
  )
}

export default function Deals() {
  const { workspace, myRole } = useWorkspace()
  const [stages, setStages] = useState<Stage[] | null>(null)
  const [deals, setDeals] = useState<Deal[]>([])
  const [lookup, setLookup] = useState<Lookup>({ contact: new Map(), org: new Map() })
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState<Deal | null>(null)
  const editable = canEdit(myRole)
  const currency = workspace.currency

  useEffect(() => {
    Promise.all([listStages(workspace.id), listDeals(workspace.id), listContacts(workspace.id), listOrganizations(workspace.id)])
      .then(([s, d, c, o]) => {
        setStages(s)
        setDeals(d)
        setLookup({ contact: new Map(c.map((x) => [x.id, x])), org: new Map(o.map((x) => [x.id, x])) })
      })
      .catch((e) => setError(messageOf(e)))
    return subscribeDeals(workspace.id, (change) => setDeals((all) => applyChange(all, change)))
  }, [workspace.id])

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor))
  const sums = useMemo(() => totals(deals, stages ?? []), [deals, stages])

  function onDragStart(e: DragStartEvent) {
    setDragging(deals.find((d) => d.id === e.active.id) ?? null)
  }

  async function onDragEnd(e: DragEndEvent) {
    setDragging(null)
    const deal = deals.find((d) => d.id === e.active.id)
    const over = e.over?.id ? String(e.over.id) : null
    if (!deal || !over) return
    let stageId: string
    let beforeId: string | null = null
    if (over.startsWith('stage:')) stageId = over.slice(6)
    else {
      beforeId = over.slice(5)
      if (beforeId === deal.id) return
      const target = deals.find((d) => d.id === beforeId)
      if (!target) return
      stageId = target.stage_id
    }
    const position = placeDeal(deals, deal.id, stageId, beforeId)
    const before = deals
    setDeals((all) => all.map((d) => (d.id === deal.id ? { ...d, stage_id: stageId, position } : d)))
    try {
      setError(null)
      await moveDeal(deal.id, stageId, position)
    } catch (err) {
      setDeals(before)
      setError(messageOf(err))
    }
  }

  if (!stages && !error) return <Spinner label="Loading your pipeline" />

  const stageName = new Map((stages ?? []).map((s) => [s.id, s.name]))
  const exportCsv = () => downloadCsv(`${workspace.name} deals.csv`, [
    ['Deal', 'Value', 'Currency', 'Stage', 'Contact', 'Company', 'Expected close', 'Notes', 'Added'],
    ...deals.map((d) => [d.title, d.value, currency, stageName.get(d.stage_id), d.contact_id ? lookup.contact.get(d.contact_id)?.name : '',
      d.organization_id ? lookup.org.get(d.organization_id)?.name : '', d.expected_close, d.notes, d.created_at.slice(0, 10)]),
  ])
  const addButton = editable && (
    <Link to={`/app/w/${workspace.id}/deals/new`} className={buttonClass()}><Plus size={18} strokeWidth={2.5} aria-hidden="true" />Add deal</Link>
  )

  return (
    <div>
      <PageHeader eyebrow="// Pipeline" title="Deals"
        actions={<div className="flex flex-wrap gap-2">{deals.length > 0 && <button type="button" onClick={exportCsv} className={buttonClass('secondary')}><Download size={18} aria-hidden="true" />Export</button>}{addButton}</div>}
        subtitle={
          <span className="flex flex-wrap gap-x-6 gap-y-1 font-mono text-sm font-semibold">
            <span>OPEN <span className="text-ink">{money(sums.open, currency)}</span></span>
            <span>WON <span className="text-won">{money(sums.won, currency)}</span></span>
            <span className="text-mute">{currency}</span>
          </span>
        } />

      {error && <div className="mb-6"><Alert>{error}</Alert></div>}

      {stages && deals.length === 0 && (
        <div className="mb-8">
          <EmptyState icon={<SquareKanban size={26} aria-hidden="true" />} title="Your pipeline is empty" action={addButton}>
            A deal is anything you hope to sell: a catering order, a monthly office delivery, a wholesale account. Add one, then drag it along as it moves.
          </EmptyState>
        </div>
      )}

      {stages && (
        <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragging(null)}>
          <div className="-mx-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6">
            <div className="grid auto-cols-[minmax(176px,1fr)] grid-flow-col gap-3">
              {stages.map((s) => (
                <Column key={s.id} stage={s} deals={inStage(deals, s.id)} currency={currency} lookup={lookup} editable={editable}
                  total={sums.byStage.get(s.id) ?? { count: 0, sum: 0 }} />
              ))}
            </div>
          </div>
          <DragOverlay dropAnimation={null}>
            {dragging && <div className={`${CARD} w-[248px] rotate-[1.5deg] border-brand shadow-card-hover`}><CardBody deal={dragging} currency={currency} lookup={lookup} /></div>}
          </DragOverlay>
        </DndContext>
      )}
      {editable && deals.length > 0 && <p className="mt-2 text-xs text-mute">Tip: drag a card to another column, or focus a card and press Space, then the arrow keys.</p>}
    </div>
  )
}
