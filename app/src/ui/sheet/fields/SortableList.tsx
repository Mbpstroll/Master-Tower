// Lista que se reordena arrastando pela alça (⋮⋮). Funciona com mouse e com toque.
// Enquanto arrasta, só muda a tela; ao soltar, chama onMove(id, novaPosição) uma vez.
// Pelo teclado: foco na alça e setas pra cima/baixo.
// Depois de soltar, mostra a ordem nova na hora (por até 3 s) enquanto o pedido vai ao mestre e volta.
import { useEffect, useRef, useState, type ReactNode } from 'react'

const HOLD_MS = 3000

interface Props<T extends { id: string }> {
  items: T[]
  onMove: (id: string, to: number) => void
  render: (item: T, handle: ReactNode) => ReactNode
  label: (item: T) => string // nome do item pro leitor de tela
}

interface DragState { id: string; from: number; to: number; dy: number; height: number }

export default function SortableList<T extends { id: string }>({ items, onMove, render, label }: Props<T>) {
  const rows = useRef<Record<string, HTMLLIElement | null>>({})
  const start = useRef<{ y: number; centers: number[] } | null>(null)
  const [drag, setDrag] = useState<DragState | null>(null)
  const [held, setHeld] = useState<string[] | null>(null) // ordem mostrada enquanto o mestre não confirma
  useEffect(() => {
    if (!held) return
    const t = setTimeout(() => setHeld(null), HOLD_MS)
    return () => clearTimeout(t)
  }, [held])

  const reorder = (id: string, to: number) => {
    const ids = shown.map(it => it.id)
    ids.splice(ids.indexOf(id), 1)
    ids.splice(to, 0, id)
    setHeld(ids)
    onMove(id, to)
  }
  // a ordem segurada só vale se tiver exatamente os mesmos itens
  const byId = new Map(items.map(it => [it.id, it]))
  const shown = held && held.length === items.length && held.every(id => byId.has(id)) ? held.map(id => byId.get(id)!) : items

  const begin = (e: React.PointerEvent, id: string, from: number) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    const centers = shown.map(it => { const r = rows.current[it.id]?.getBoundingClientRect(); return r ? r.top + r.height / 2 : 0 })
    const height = rows.current[id]?.getBoundingClientRect().height ?? 0
    start.current = { y: e.clientY, centers }
    setDrag({ id, from, to: from, dy: 0, height })
  }
  const move = (e: React.PointerEvent) => {
    if (!drag || !start.current) return
    const dy = e.clientY - start.current.y
    const center = start.current.centers[drag.from] + dy
    // nova posição = quantos outros itens ficam acima do centro do que está sendo arrastado
    const to = start.current.centers.filter((c, i) => i !== drag.from && c < center).length
    setDrag({ ...drag, dy, to })
  }
  const end = () => {
    if (drag && drag.to !== drag.from) reorder(drag.id, drag.to)
    start.current = null
    setDrag(null)
  }

  // quanto cada item se desloca enquanto outro é arrastado
  const shift = (i: number) => {
    if (!drag || i === drag.from) return 0
    if (drag.from < drag.to && i > drag.from && i <= drag.to) return -drag.height
    if (drag.from > drag.to && i >= drag.to && i < drag.from) return drag.height
    return 0
  }

  return (
    <ol className={`sheet-sortable ${drag ? 'dragging' : ''}`}>
      {shown.map((it, i) => {
        const isDragged = drag?.id === it.id
        const handle = (
          <button className="sheet-handle" aria-label={`Arrastar ${label(it)}`} title="Arraste pra reordenar"
            onPointerDown={e => begin(e, it.id, i)} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
            onKeyDown={e => {
              if (e.key === 'ArrowUp' && i > 0) { e.preventDefault(); reorder(it.id, i - 1) }
              if (e.key === 'ArrowDown' && i < shown.length - 1) { e.preventDefault(); reorder(it.id, i + 1) }
            }}>⋮⋮</button>
        )
        return (
          <li key={it.id} ref={el => { rows.current[it.id] = el }} data-id={it.id}
            className={isDragged ? 'lifted' : ''}
            style={{ transform: `translateY(${isDragged ? drag.dy : shift(i)}px)` }}>
            {render(it, handle)}
          </li>
        )
      })}
    </ol>
  )
}
