import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import {
  DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, closestCorners, pointerWithin, useDraggable, useDroppable, useSensor, useSensors,
  type CollisionDetection, type DragEndEvent, type DragOverEvent, type DragStartEvent, type KeyboardCoordinateGetter,
} from '@dnd-kit/core'
import { CalendarDays, Download, Moon, Plus, SquareKanban, X } from 'lucide-react'
import { listContacts, listDeals, listOrganizations, listStages, listTasks, moveDeal, setLostReason, subscribeDeals } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import {
  LOST_REASONS, STALE_DAYS, canEdit, daysInStage, daysQuiet, lostReasonLabel,
  type Contact, type Deal, type LostReason, type Member, type Organization, type Stage, type Task,
} from '../../lib/types'
import { applyChange, inStage, placeDeal, totals } from '../../lib/pipeline'
import { keyStep } from '../../lib/boardKeys'
import { money, moneyShort, shortDate } from '../../lib/format'
import { downloadCsv } from '../../lib/csv'
import { Alert, Avatar, EmptyState, PageHeader, Spinner, buttonClass, messageOf } from '../../components/ui'
import { useWorkspace } from './WorkspaceLayout'
import { HelpLink } from '../../components/HelpLink'

const DOT: Record<number, string> = { 0: 'bg-slate-400', 1: 'bg-brand', 2: 'bg-amber' }
const dotFor = (s: Stage) => (s.kind === 'won' ? 'bg-won' : s.kind === 'lost' ? 'bg-red-500' : DOT[s.position] ?? 'bg-brand')

type Lookup = { contact: Map<string, Contact>; org: Map<string, Organization>; member: Map<string, Member>; kind: Map<string, Stage['kind']>; next: Map<string, Task> }

const ownerName = (m: Member | undefined) => (m ? m.email.split('@')[0] : 'No owner')

/** What a deal card shows. Used on the board and as the "ghost" that follows your pointer while dragging. */
function CardBody({ deal, currency, lookup }: { deal: Deal; currency: string; lookup: Lookup }) {
  const { workspace } = useWorkspace()
  const person = deal.contact_id ? lookup.contact.get(deal.contact_id)?.name : null
  const company = deal.organization_id ? lookup.org.get(deal.organization_id)?.name : null
  const who = [person, company].filter(Boolean).join(' · ')
  const owner = deal.owner_id ? lookup.member.get(deal.owner_id) : undefined
  const open = lookup.kind.get(deal.stage_id) === 'open'
  const days = daysInStage(deal)
  const quietDays = daysQuiet(deal)
  const quiet = open && quietDays >= STALE_DAYS
  return (
    <>
      <Link to={`/app/w/${workspace.id}/deals/${deal.id}`} className="block text-sm font-semibold leading-snug text-ink outline-none hover:text-brand focus-visible:underline">{deal.title}</Link>
      {who && <p className="mt-1 truncate text-xs text-mute">{who}</p>}
      {lookup.next.get(deal.id) && (
        <p className="mt-1.5 truncate text-xs font-semibold text-brand" title="Next follow-up">
          → {lookup.next.get(deal.id)!.title}{lookup.next.get(deal.id)!.due_on ? ` · ${shortDate(lookup.next.get(deal.id)!.due_on!).replace(/, \d{4}$/, '')}` : ''}
        </p>
      )}
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="font-mono text-[13px] font-semibold text-ink">{money(deal.value, currency)}</span>
        {deal.expected_close && (
          <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-mute"><CalendarDays size={12} aria-hidden="true" />{shortDate(deal.expected_close).replace(/, \d{4}$/, '')}</span>
        )}
      </div>
      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-line pt-2.5">
        <span className="flex min-w-0 items-center gap-1.5" title={`Owner: ${owner?.email ?? 'nobody'}`}>
          {owner ? <Avatar email={owner.email} size={20} /> : <span aria-hidden="true" className="h-5 w-5 shrink-0 rounded-md border-2 border-dashed border-ink/15" />}
          <span className={`truncate text-[11px] font-semibold text-sub ${quiet ? 'sr-only' : ''}`}><span className="sr-only">Owner: </span>{ownerName(owner)}</span>
        </span>
        {quiet ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-amber/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-dark" title={`Nothing has changed for ${quietDays} days`}>
            <Moon size={11} aria-hidden="true" />QUIET {quietDays}D
          </span>
        ) : open ? (
          <span className="shrink-0 font-mono text-[10px] font-semibold text-mute" title={`In this stage for ${days} ${days === 1 ? 'day' : 'days'}`}>{days}D IN STAGE</span>
        ) : deal.lost_reason ? (
          <span className="truncate font-mono text-[10px] font-semibold uppercase text-mute">{lostReasonLabel(deal.lost_reason)}</span>
        ) : null}
      </div>
    </>
  )
}

const CARD = 'rounded-[14px] border-2 bg-white p-3.5 text-left outline-none'

/** Where a dragged deal would land: in this stage, just before that deal (or at the bottom when null). */
type Slot = { stageId: string; beforeId: string | null }

/**
 * With a mouse or finger, the card under the pointer wins, then the column under it (including the empty space below
 * its last card, which means "at the bottom"). With the keyboard there's no pointer, so the nearest spot wins.
 */
const boardCollision: CollisionDetection = (args) => {
  const hits = pointerWithin(args)
  const cards = hits.filter((h) => String(h.id).startsWith('card:'))
  if (cards.length) return cards
  const columns = hits.filter((h) => String(h.id).startsWith('stage:'))
  if (columns.length) return columns
  return closestCorners(args)
}

/** Arrow keys move a picked-up card one column, or one card, per press (see lib/boardKeys). */
const boardKeys: KeyboardCoordinateGetter = (event, { active, currentCoordinates, context }) => {
  const dragged = context.collisionRect
  if (!dragged) return undefined
  const columns = [...context.droppableRects.entries()].filter(([id]) => String(id).startsWith('stage:')).map(([, r]) => r)
  const cards = [...context.droppableRects.entries()].filter(([id]) => String(id).startsWith('card:') && String(id) !== `card:${active}`).map(([, r]) => r)
  const step = keyStep(event.code, dragged, columns, cards)
  if (!step) return undefined
  event.preventDefault()
  return { x: currentCoordinates.x + step.dx, y: currentCoordinates.y + step.dy }
}

function DealCard({ deal, currency, lookup, editable, marker }: { deal: Deal; currency: string; lookup: Lookup; editable: boolean; marker: boolean }) {
  const { workspace } = useWorkspace()
  const navigate = useNavigate()
  const drag = useDraggable({ id: deal.id, disabled: !editable })
  const drop = useDroppable({ id: `card:${deal.id}` })
  return (
    <li ref={drop.setNodeRef} className="relative">
      {marker && <span className="absolute -top-[7px] left-1 right-1 h-[3px] rounded-full bg-brand" aria-hidden="true" />}
      <div
        ref={drag.setNodeRef} {...drag.listeners} {...drag.attributes}
        aria-roledescription={editable ? 'draggable deal' : undefined}
        aria-label={editable ? `${deal.title}. Press space to pick up and move it.` : deal.title}
        onClick={(e) => { if (!(e.target as HTMLElement).closest('a')) navigate(`/app/w/${workspace.id}/deals/${deal.id}`) }}
        className={`${CARD} transition-[border-color,box-shadow,opacity] focus-visible:border-brand focus-visible:ring-4 focus-visible:ring-brand/15 border-line hover:border-ink/20 hover:shadow-card ${
          drag.isDragging ? 'opacity-30' : ''} ${editable ? 'cursor-grab select-none active:cursor-grabbing' : 'cursor-pointer'}`}
      >
        <CardBody deal={deal} currency={currency} lookup={lookup} />
      </div>
    </li>
  )
}

function Column({ stage, deals, currency, lookup, editable, total, slot }:
  { stage: Stage; deals: Deal[]; currency: string; lookup: Lookup; editable: boolean; total: { count: number; sum: number }; slot: Slot | null }) {
  // The whole column is the drop zone, so the space under the last card means "put it at the bottom".
  const { setNodeRef, isOver } = useDroppable({ id: `stage:${stage.id}` })
  const here = slot?.stageId === stage.id
  return (
    <section ref={setNodeRef} aria-label={stage.name} className={`flex min-w-0 flex-col rounded-[20px] border-2 p-2.5 transition-colors ${isOver || here ? 'border-brand/40 bg-brand-tint' : 'border-transparent bg-white/70'}`}>
      <header className="flex items-center justify-between gap-2 px-1.5 pb-3 pt-1.5">
        <span className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-sub">
          <span className={`h-2.5 w-2.5 rounded-full ${dotFor(stage)}`} aria-hidden="true" />{stage.name}
          <span className="rounded-md bg-soft px-1.5 py-0.5 text-[11px] text-mute">{total.count}</span>
        </span>
        <span className="font-mono text-base font-bold text-ink" title={money(total.sum, currency)}>{moneyShort(total.sum, currency)}</span>
      </header>
      <ul className="flex min-h-24 flex-1 flex-col gap-2.5 pb-1">
        {deals.map((d) => <DealCard key={d.id} deal={d} currency={currency} lookup={lookup} editable={editable} marker={here && slot?.beforeId === d.id} />)}
        {here && slot?.beforeId === null && deals.length > 0 && <li aria-hidden="true" className="h-[3px] rounded-full bg-brand" />}
        {deals.length === 0 && <li className="rounded-[14px] border-2 border-dashed border-ink/10 px-3 py-6 text-center text-xs text-mute">Drop a deal here</li>}
      </ul>
    </section>
  )
}

export default function Deals() {
  const { workspace, myRole, members } = useWorkspace()
  const { user } = useAuth()
  const [stages, setStages] = useState<Stage[] | null>(null)
  const [deals, setDeals] = useState<Deal[]>([])
  const [people, setPeople] = useState<Pick<Lookup, 'contact' | 'org'>>({ contact: new Map(), org: new Map() })
  const [next, setNext] = useState<Map<string, Task>>(new Map())
  const [mine, setMine] = useState(false)
  const [askWhy, setAskWhy] = useState<Deal | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState<Deal | null>(null)
  const [slot, setSlot] = useState<Slot | null>(null)
  const editable = canEdit(myRole)
  const currency = workspace.currency

  useEffect(() => {
    Promise.all([listStages(workspace.id), listDeals(workspace.id), listContacts(workspace.id), listOrganizations(workspace.id)])
      .then(([s, d, c, o]) => {
        setStages(s)
        setDeals(d)
        setPeople({ contact: new Map(c.map((x) => [x.id, x])), org: new Map(o.map((x) => [x.id, x])) })
      })
      .catch((e) => setError(messageOf(e)))
    // Each deal's next open follow-up (earliest due first), shown on its card.
    listTasks(workspace.id).then((all) => {
      const m = new Map<string, Task>()
      for (const t of all.filter((x) => x.deal_id && !x.done_at).sort((a, b) => (a.due_on ?? '9999').localeCompare(b.due_on ?? '9999'))) {
        if (!m.has(t.deal_id!)) m.set(t.deal_id!, t)
      }
      setNext(m)
    }).catch(() => setNext(new Map()))
    return subscribeDeals(workspace.id, (change) => setDeals((all) => applyChange(all, change)))
  }, [workspace.id])

  // Mouse: a small move picks a card up. Touch: press and hold, so a quick swipe still scrolls the page. Keyboard: Space.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: boardKeys }),
  )
  const lookup: Lookup = useMemo(() => ({ ...people, next, member: new Map(members.map((m) => [m.user_id, m])), kind: new Map((stages ?? []).map((s) => [s.id, s.kind])) }),
    [people, next, members, stages])
  const shown = useMemo(() => (mine ? deals.filter((d) => d.owner_id === user?.id) : deals), [deals, mine, user?.id])
  const sums = useMemo(() => totals(shown, stages ?? []), [shown, stages])

  function onDragStart(e: DragStartEvent) {
    setDragging(deals.find((d) => d.id === e.active.id) ?? null)
  }

  /** Over a card: its upper half means "before it", its lower half "after it". Over a column's empty space: the bottom. */
  function slotFor(e: DragOverEvent | DragEndEvent): Slot | null {
    const over = e.over?.id ? String(e.over.id) : null
    if (!over) return null
    if (over.startsWith('stage:')) return { stageId: over.slice(6), beforeId: null }
    const target = deals.find((d) => d.id === over.slice(5))
    if (!target) return null
    if (target.id === e.active.id) return { stageId: target.stage_id, beforeId: target.id }
    // Judge by where the pointer is, not the middle of the dragged card (which depends on where you grabbed it).
    // The keyboard has no pointer, so it falls back to the card's middle.
    const start = e.activatorEvent as PointerEvent | null
    const dragged = e.active.rect.current.translated
    const y = start && 'clientY' in start ? start.clientY + e.delta.y : dragged ? dragged.top + dragged.height / 2 : null
    const below = y !== null && e.over ? y > e.over.rect.top + e.over.rect.height / 2 : false
    if (!below) return { stageId: target.stage_id, beforeId: target.id }
    const column = inStage(shown, target.stage_id).filter((d) => d.id !== e.active.id)
    const next = column[column.findIndex((d) => d.id === target.id) + 1]
    return { stageId: target.stage_id, beforeId: next?.id ?? null }
  }

  function onDragOver(e: DragOverEvent) {
    const s = slotFor(e)
    setSlot((cur) => (cur?.stageId === s?.stageId && cur?.beforeId === s?.beforeId ? cur : s))
  }

  async function onDragEnd(e: DragEndEvent) {
    setDragging(null)
    setSlot(null)
    const deal = deals.find((d) => d.id === e.active.id)
    const target = slotFor(e)
    if (!deal || !target) return
    const { stageId, beforeId } = target
    if (beforeId === deal.id) return   // dropped on itself
    const position = placeDeal(deals, deal.id, stageId, beforeId)
    const before = deals
    setDeals((all) => all.map((d) => (d.id === deal.id ? { ...d, stage_id: stageId, position } : d)))
    try {
      setError(null)
      await moveDeal(deal.id, stageId, position)
      // Just lost? Ask why, while it's fresh. It's optional, and the answers feed the report on Home.
      if (deal.stage_id !== stageId && lookup.kind.get(stageId) === 'lost') setAskWhy(deal)
    } catch (err) {
      setDeals(before)
      setError(messageOf(err))
    }
  }

  async function giveReason(reason: LostReason) {
    const d = askWhy
    setAskWhy(null)
    if (!d) return
    setDeals((all) => all.map((x) => (x.id === d.id ? { ...x, lost_reason: reason } : x)))
    try { await setLostReason(d.id, reason) } catch (err) { setError(messageOf(err)) }
  }

  if (!stages && !error) return <Spinner label="Loading your pipeline" />

  const stageName = new Map((stages ?? []).map((s) => [s.id, s.name]))
  const exportCsv = () => downloadCsv(`${workspace.name} deals.csv`, [
    ['Deal', 'Value', 'Currency', 'Stage', 'Owner', 'Contact', 'Company', 'Expected close', 'Lost reason', 'Notes', 'Added'],
    ...shown.map((d) => [d.title, d.value, currency, stageName.get(d.stage_id), d.owner_id ? lookup.member.get(d.owner_id)?.email : '',
      d.contact_id ? lookup.contact.get(d.contact_id)?.name : '', d.organization_id ? lookup.org.get(d.organization_id)?.name : '',
      d.expected_close, d.lost_reason ? lostReasonLabel(d.lost_reason) : '', d.notes, d.created_at.slice(0, 10)]),
  ])
  const addButton = editable && (
    <Link to={`/app/w/${workspace.id}/deals/new`} className={buttonClass()}><Plus size={18} strokeWidth={2.5} aria-hidden="true" />Add deal</Link>
  )

  return (
    <div>
      <PageHeader eyebrow="// Pipeline" title="Deals" help={<HelpLink topic="deals" label="deals" />}
        subtitle={editable
          ? <>Drag a card to another column. With a keyboard: focus a card, press Space, use the arrows (left and right move a column, up and down move a card), then Space again. Open deals with no change for {STALE_DAYS} days are marked quiet.</>
          : <>Every deal your team is working on, by stage. Open deals with no change for {STALE_DAYS} days are marked quiet.</>} />

      {/* The toolbar stays in view while you scroll a long board. On phones it wraps tall, so there it scrolls with the page; on tablets it sits under the pinned menu bar. */}
      <div className="z-20 -mx-4 mb-6 sm:sticky sm:top-[58px] flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b-2 border-line bg-soft/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:top-0 lg:-mx-10 lg:px-10 xl:-mx-12 xl:px-12">
        <span className="flex flex-wrap items-baseline gap-x-8 gap-y-1">
          <span className="flex items-baseline gap-2"><span className="font-mono text-xs font-semibold tracking-wider text-sub">OPEN</span>
            <span className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">{money(sums.open, currency)}</span></span>
          <span className="flex items-baseline gap-2"><span className="font-mono text-xs font-semibold tracking-wider text-sub">WON</span>
            <span className="text-2xl font-extrabold tracking-tight text-won sm:text-3xl">{money(sums.won, currency)}</span></span>
          <span className="font-mono text-xs font-semibold text-mute">{currency}</span>
        </span>
        <div className="flex flex-wrap gap-2">
          {deals.length > 0 && (
            <div className="flex rounded-xl bg-white p-1 ring-2 ring-line" role="group" aria-label="Whose deals">
              {([['Everyone', false], ['My deals', true]] as const).map(([label, value]) => (
                <button key={label} type="button" aria-pressed={mine === value} onClick={() => setMine(value)}
                  className={`rounded-lg px-4 py-2 text-sm font-bold transition-colors ${mine === value ? 'bg-ink text-white' : 'text-sub hover:text-ink'}`}>{label}</button>
              ))}
            </div>
          )}
          {deals.length > 0 && <button type="button" onClick={exportCsv} className={buttonClass('secondary')}><Download size={18} aria-hidden="true" />Export</button>}{addButton}
        </div>
      </div>

      {error && <div className="mb-6"><Alert>{error}</Alert></div>}

      {stages && deals.length === 0 && (
        <div className="mb-8">
          <EmptyState icon={<SquareKanban size={26} aria-hidden="true" />} title="Your pipeline is empty" action={addButton}>
            A deal is anything you hope to sell: a catering order, a monthly office delivery, a wholesale account. Add one, then drag it along as it moves.
          </EmptyState>
        </div>
      )}

      {stages && (
        <DndContext sensors={sensors} collisionDetection={boardCollision} onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd}
          onDragCancel={() => { setDragging(null); setSlot(null) }}>
          <div className="-mx-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6">
            <div className="grid auto-cols-[minmax(176px,1fr)] grid-flow-col gap-3">
              {stages.map((s) => (
                <Column key={s.id} stage={s} deals={inStage(shown, s.id)} currency={currency} lookup={lookup} editable={editable} slot={slot}
                  total={sums.byStage.get(s.id) ?? { count: 0, sum: 0 }} />
              ))}
            </div>
          </div>
          <DragOverlay dropAnimation={null}>
            {dragging && <div className={`${CARD} w-[248px] rotate-[1.5deg] border-brand shadow-card-hover`}><CardBody deal={dragging} currency={currency} lookup={lookup} /></div>}
          </DragOverlay>
        </DndContext>
      )}

      {askWhy && (
        <div role="dialog" aria-labelledby="why-lost" className="fixed inset-x-4 bottom-4 z-40 mx-auto max-w-xl rounded-2xl border-2 border-line bg-white p-5 shadow-card-hover">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p id="why-lost" className="font-bold text-ink">Why was “{askWhy.title}” lost?</p>
              <p className="mt-0.5 text-sm text-mute">Optional. The answers show up on Home, so you can spot a pattern.</p>
            </div>
            <button type="button" onClick={() => setAskWhy(null)} aria-label="Skip" className="rounded-lg p-1.5 text-mute hover:bg-soft hover:text-ink"><X size={18} aria-hidden="true" /></button>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {LOST_REASONS.map((r) => (
              <button key={r.value} type="button" onClick={() => giveReason(r.value)} className={buttonClass('secondary', 'sm')}>{r.label}</button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
