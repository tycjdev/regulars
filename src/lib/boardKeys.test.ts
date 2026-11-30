import { keyStep, type Box } from './boardKeys'

// Three columns 200 px wide; the first has two cards, the second one card, the third none.
const col = (i: number): Box => ({ left: i * 220, top: 100, width: 200, height: 600 })
const card = (i: number, row: number): Box => ({ left: i * 220 + 10, top: 160 + row * 110, width: 180, height: 100 })
const columns = [col(0), col(1), col(2)]
const cards = [card(0, 0), card(0, 1), card(1, 0)]
const centerOf = (b: Box) => ({ x: b.left + b.width / 2, y: b.top + b.height / 2 })
const move = (b: Box, d: { dx: number; dy: number }): Box => ({ ...b, left: b.left + d.dx, top: b.top + d.dy })

it('ignores keys that are not arrows', () => {
  expect(keyStep('Space', card(0, 0), columns, cards)).toBeNull()
})

it('left and right jump a whole column, and stop at the edges', () => {
  const dragged = card(0, 0)
  const right = move(dragged, keyStep('ArrowRight', dragged, columns, cards)!)
  expect(centerOf(right).x).toBe(centerOf(col(1)).x)
  const right2 = move(right, keyStep('ArrowRight', right, columns, cards)!)
  expect(centerOf(right2).x).toBe(centerOf(col(2)).x)
  expect(keyStep('ArrowRight', right2, columns, cards)).toEqual({ dx: 0, dy: 0 })
  expect(keyStep('ArrowLeft', dragged, columns, cards)).toEqual({ dx: 0, dy: 0 })
})

it('down passes one card at a time, landing on its lower half, then reaches the bottom of the column', () => {
  let d: Box = { ...card(0, 0), top: 120 }   // picked up above the first card
  d = move(d, keyStep('ArrowDown', d, columns, cards)!)
  expect(centerOf(d).y).toBe(card(0, 0).top + 75)            // lower half of card 1: "after it"
  d = move(d, keyStep('ArrowDown', d, columns, cards)!)
  expect(centerOf(d).y).toBe(card(0, 1).top + 75)            // lower half of card 2
  d = move(d, keyStep('ArrowDown', d, columns, cards)!)
  expect(centerOf(d).y).toBe(col(0).top + col(0).height - 20) // the bottom of the column
})

it('up lands on the upper half of the card above ("before it")', () => {
  let d: Box = { ...card(0, 1), top: card(0, 1).top + 30 }
  d = move(d, keyStep('ArrowUp', d, columns, cards)!)
  expect(centerOf(d).y).toBe(card(0, 1).top + 25)
  d = move(d, keyStep('ArrowUp', d, columns, cards)!)
  expect(centerOf(d).y).toBe(card(0, 0).top + 25)
})
