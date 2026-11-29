import type { Deal, Stage } from './types'

/** Deals in one stage, top to bottom. */
export const inStage = (deals: Deal[], stageId: string) =>
  deals.filter((d) => d.stage_id === stageId).sort((a, b) => a.position - b.position)

/**
 * Where a dragged deal lands. Dropped on a card: just above that card. Dropped on a column: at the bottom.
 * Positions are plain numbers, so moving one deal never renumbers the others: we pick a number between
 * its new neighbours.
 */
export function placeDeal(deals: Deal[], dealId: string, stageId: string, beforeId: string | null): number {
  const column = inStage(deals, stageId).filter((d) => d.id !== dealId)
  if (column.length === 0) return 1000
  const i = beforeId ? column.findIndex((d) => d.id === beforeId) : -1
  if (i === -1) return column[column.length - 1].position + 1000
  const above = i === 0 ? column[0].position - 2000 : column[i - 1].position
  return (above + column[i].position) / 2
}

/** Total value per stage, and the open / won sums shown above the board. */
export function totals(deals: Deal[], stages: Stage[]) {
  const byStage = new Map<string, { count: number; sum: number }>()
  for (const s of stages) byStage.set(s.id, { count: 0, sum: 0 })
  for (const d of deals) {
    const t = byStage.get(d.stage_id)
    if (t) { t.count += 1; t.sum += d.value ?? 0 }
  }
  const kindOf = new Map(stages.map((s) => [s.id, s.kind]))
  const sumWhere = (kind: Stage['kind']) => deals.filter((d) => kindOf.get(d.stage_id) === kind).reduce((s, d) => s + (d.value ?? 0), 0)
  return { byStage, open: sumWhere('open'), won: sumWhere('won') }
}

/** Apply a live change from another teammate to the board. */
export function applyChange(deals: Deal[], change: { type: 'upsert'; deal: Deal } | { type: 'delete'; id: string }): Deal[] {
  if (change.type === 'delete') return deals.filter((d) => d.id !== change.id)
  const rest = deals.filter((d) => d.id !== change.deal.id)
  return [...rest, change.deal]
}
