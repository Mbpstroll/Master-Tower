// Onde abrir o cartão de um item da mesa: ao lado dele, desviando do que já está na tela (painel, fila, chat, barra e outros tokens). Puro.
export interface Box { x: number; y: number; w: number; h: number }

const GAP = 12, EDGE = 16
const span = (a0: number, a1: number, b0: number, b1: number) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0))
const overlap = (a: Box, b: Box) => span(a.x, a.x + a.w, b.x, b.x + b.w) * span(a.y, a.y + a.h, b.y, b.y + b.h)
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))

// last: o lugar escolhido da outra vez. Só troca se o novo for bem melhor, senão o cartão pularia de lado a lado
export function placeCard(item: Box, size: { w: number; h: number }, screen: { w: number; h: number }, top: number, avoid: readonly Box[], last = '') {
  const low = Math.max(top, screen.h - EDGE - size.h)
  const mid = clamp(item.y + (item.h - size.h) / 2, top, low)
  const fit = (x: number) => clamp(x, EDGE, Math.max(EDGE, screen.w - EDGE - size.w))
  const right = fit(item.x + item.w + GAP), left = fit(item.x - GAP - size.w)
  let best = { x: EDGE, y: top, spot: '', cost: Infinity }
  // colado no item, dos dois lados, ou encostado na beirada do que está em volta
  const edges = avoid.flatMap((b, i) => [[`${i}<`, fit(b.x - GAP - size.w)], [`${i}>`, fit(b.x + b.w + GAP)]] as const)
  for (const [side, x] of [['right', right], ['left', left], ...edges] as const) {
    const away = x > item.x ? Math.abs(x - right) : Math.abs(x - left)
    for (const [at, y] of [['mid', mid], ['top', top], ['low', low]] as const) {
      const box = { x, y, ...size }, spot = `${side}-${at}`
      const cost = avoid.reduce((s, b) => s + overlap(box, b), 4 * overlap(box, item)) + (Math.abs(y - mid) + away) * 30 - (spot === last ? 8000 : 0)
      if (cost < best.cost) best = { x, y, spot, cost }
    }
  }
  return best
}
