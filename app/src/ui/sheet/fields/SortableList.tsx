// Lista que se reordena arrastando pela alça (⋮⋮). Funciona com mouse e com toque,
// em lista (um embaixo do outro), em duas colunas (a lista continua na coluna da direita) ou em blocos (grade).
// Enquanto arrasta, só muda a tela: o item segue o ponteiro e os outros vão pro lugar novo.
// Ao soltar, chama onMove(id, novaPosição) uma vez.
// Pelo teclado: foco na alça e setas (cima/baixo na lista; também esquerda/direita nos blocos).
// Depois de soltar, mostra a ordem nova na hora (por até 3 s) enquanto o pedido vai ao mestre e volta.
import { useEffect, useRef, useState, type ReactNode } from 'react'

const HOLD_MS = 3000

export type SortLayout = 'list' | 'columns' | 'grid'

interface Props<T extends { id: string }> {
  items: T[]
  onMove: (id: string, to: number) => void
  render: (item: T, handle: ReactNode) => ReactNode
  label: (item: T) => string // nome do item pro leitor de tela
  layout?: SortLayout
}

interface Box { x: number; y: number; cx: number; cy: number } // canto e centro de cada item quando o arrasto começou
interface DragState { id: string; from: number; to: number; dx: number; dy: number; boxes: Box[] }

export default function SortableList<T extends { id: string }>({ items, onMove, render, label, layout = 'list' }: Props<T>) {
  const rows = useRef<Record<string, HTMLLIElement | null>>({})
  const start = useRef<{ px: number; py: number } | null>(null)
  const [drag, setDrag] = useState<DragState | null>(null)
  const [held, setHeld] = useState<string[] | null>(null) // ordem mostrada enquanto o mestre não confirma
  useEffect(() => {
    if (!held) return
    const t = setTimeout(() => setHeld(null), HOLD_MS)
    return () => clearTimeout(t)
  }, [held])

  // a ordem segurada só vale se tiver exatamente os mesmos itens
  const byId = new Map(items.map(it => [it.id, it]))
  const shown = held && held.length === items.length && held.every(id => byId.has(id)) ? held.map(id => byId.get(id)!) : items

  const reorder = (id: string, to: number) => {
    const ids = shown.map(it => it.id)
    ids.splice(ids.indexOf(id), 1)
    ids.splice(to, 0, id)
    setHeld(ids)
    onMove(id, to)
  }

  const begin = (e: React.PointerEvent, id: string, from: number) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    const boxes = shown.map(it => {
      const r = rows.current[it.id]?.getBoundingClientRect()
      return r ? { x: r.left, y: r.top, cx: r.left + r.width / 2, cy: r.top + r.height / 2 } : { x: 0, y: 0, cx: 0, cy: 0 }
    })
    start.current = { px: e.clientX, py: e.clientY }
    setDrag({ id, from, to: from, dx: 0, dy: 0, boxes })
  }
  const move = (e: React.PointerEvent) => {
    if (!drag || !start.current) return
    const { boxes } = drag
    const dx = layout === 'list' ? 0 : e.clientX - start.current.px // em colunas e blocos o arrasto é em 2D
    const dy = e.clientY - start.current.py
    // nova posição = o lugar cujo centro está mais perto do centro do item arrastado
    const cx = boxes[drag.from].cx + dx, cy = boxes[drag.from].cy + dy
    let to = drag.from, best = Infinity
    boxes.forEach((b, i) => { const d = (b.cx - cx) ** 2 + (b.cy - cy) ** 2; if (d < best) { best = d; to = i } })
    setDrag({ ...drag, dx, dy, to })
  }
  const end = () => {
    if (drag && drag.to !== drag.from) reorder(drag.id, drag.to)
    start.current = null
    setDrag(null)
  }

  // posição de cada item durante o arrasto: os outros vão pro canto do lugar que passam a ocupar
  const offset = (i: number): [number, number] => {
    if (!drag) return [0, 0]
    if (i === drag.from) return [drag.dx, drag.dy]
    let j = i
    if (drag.from < drag.to && i > drag.from && i <= drag.to) j = i - 1
    if (drag.from > drag.to && i >= drag.to && i < drag.from) j = i + 1
    const { boxes } = drag
    return [boxes[j].x - boxes[i].x, boxes[j].y - boxes[i].y]
  }

  const keyMove = (e: React.KeyboardEvent, id: string, i: number) => {
    const back = e.key === 'ArrowUp' || (layout === 'grid' && e.key === 'ArrowLeft')
    const fwd = e.key === 'ArrowDown' || (layout === 'grid' && e.key === 'ArrowRight')
    if (back && i > 0) { e.preventDefault(); reorder(id, i - 1) }
    if (fwd && i < shown.length - 1) { e.preventDefault(); reorder(id, i + 1) }
  }

  const lis = shown.map((it, i) => {
        const [x, y] = offset(i)
        const handle = (
          <button className="sheet-handle" aria-label={`Arrastar ${label(it)}`} title="Arraste pra reordenar"
            onPointerDown={e => begin(e, it.id, i)} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
            onKeyDown={e => keyMove(e, it.id, i)}>⋮⋮</button>
        )
        return (
          <li key={it.id} ref={el => { rows.current[it.id] = el }} data-id={it.id}
            className={drag?.id === it.id ? 'lifted' : ''}
            style={{ transform: `translate(${x}px, ${y}px)` }}>
            {render(it, handle)}
          </li>
        )
      })

  // duas colunas: a primeira metade na esquerda, o resto na direita (no celular uma embaixo da outra)
  if (layout === 'columns') {
    const half = Math.ceil(lis.length / 2)
    return (
      <div className={`sheet-sortable columns ${drag ? 'dragging' : ''}`}>
        <ol>{lis.slice(0, half)}</ol>
        <ol>{lis.slice(half)}</ol>
      </div>
    )
  }
  return <ol className={`sheet-sortable ${layout} ${drag ? 'dragging' : ''}`}>{lis}</ol>
}
