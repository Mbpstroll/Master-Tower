// Arrasto de um retângulo de quadrados da grade: usado pelo Chão do Construir (B-54) e pela Névoa (B-30).
import { useCallback, useRef, useState } from 'react'
import { floorCell, rectBetween } from '../../table/floors'
import type { GroundPickRef } from '../../scene/selection'
import type { FloorRect } from '../../table/types'

type Pt = { x: number; y: number }
type Cell = { x: number; z: number; y: number }

export function useCellRect(pick: GroundPickRef) {
  // from = quadrado onde começou, plane = altura em que o mouse anda durante o arrasto
  const drag = useRef<{ from: Cell; plane: number; rect: FloorRect } | null>(null)
  const [rect, setRect] = useState<{ r: FloorRect; drag: boolean } | null>(null)

  const cellAt = (s: Pt, plane?: number): Cell | null => {
    const p = pick.current?.(s.x, s.y, plane)
    return p ? { x: floorCell(p.x), z: floorCell(p.z), y: p.y } : null
  }
  const down = (s: Pt): boolean => {
    const c = cellAt(s)
    if (!c) return false
    const r = rectBetween(c, c)
    drag.current = { from: c, plane: c.y, rect: r }
    setRect({ r, drag: true })
    return true
  }
  const move = (s: Pt) => {
    const d = drag.current
    if (!d) return
    const c = cellAt(s, d.plane), r = c && rectBetween(d.from, c)
    if (!r || JSON.stringify(r) === JSON.stringify(d.rect)) return
    d.rect = r
    setRect({ r, drag: true })
  }
  // botão solto: mostra o quadrado embaixo do mouse
  const hover = (s: Pt, show: (c: Cell) => boolean = () => true) => {
    const c = cellAt(s)
    setRect(cur => (c && show(c) ? (cur && cur.r.x === c.x && cur.r.z === c.z ? cur : { r: rectBetween(c, c), drag: false }) : null))
  }
  const cancel = useCallback(() => { drag.current = null; setRect(null) }, [])
  return { rect, down, move, hover, cancel, busy: () => !!drag.current, current: () => drag.current?.rect ?? null }
}
