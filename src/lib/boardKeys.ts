/**
 * Moving a deal with the keyboard. dnd-kit's default moves the card 25 px per arrow press, so crossing four columns
 * took about forty presses. Here each press is one meaningful step:
 *   left / right  the same spot in the next column
 *   up / down     past one card, landing on its upper or lower half (so the drop goes before or after it),
 *                 and below the last card means "the bottom of the column".
 */
export type Box = { left: number; top: number; width: number; height: number }
export type Delta = { dx: number; dy: number }

const midX = (b: Box) => b.left + b.width / 2
const midY = (b: Box) => b.top + b.height / 2

/** How far to move the dragged card for one key press, or null when the key isn't an arrow. */
export function keyStep(key: string, dragged: Box, columns: Box[], cards: Box[]): Delta | null {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(key)) return null
  const cx = midX(dragged), cy = midY(dragged)
  const cols = [...columns].sort((a, b) => a.left - b.left)
  const here = cols.findIndex((c) => cx >= c.left && cx <= c.left + c.width)
  const col = cols[here]
  if (!col) return { dx: 0, dy: 0 }

  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    const next = cols[here + (key === 'ArrowRight' ? 1 : -1)]
    if (!next) return { dx: 0, dy: 0 }
    // keep the same height on the board, but never above the next column's first card
    const y = Math.max(cy, next.top + 80)
    return { dx: midX(next) - cx, dy: y - cy }
  }

  const inCol = cards.filter((c) => midX(c) >= col.left && midX(c) <= col.left + col.width).sort((a, b) => a.top - b.top)
  if (key === 'ArrowDown') {
    const next = inCol.find((c) => c.top + c.height * 0.75 > cy + 4)
    const y = next ? next.top + next.height * 0.75 : col.top + col.height - 20
    return { dx: 0, dy: Math.min(y, col.top + col.height - 20) - cy }
  }
  const prev = [...inCol].reverse().find((c) => c.top + c.height * 0.25 < cy - 4)
  return { dx: 0, dy: (prev ? prev.top + prev.height * 0.25 : col.top + 80) - cy }
}
