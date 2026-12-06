import { useRef, type ReactNode } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import { groundAt, pointOnMap, type MapRef } from './ground'
import { pointerHit } from './selection'
import type { Pos } from '../table/types'

// o que Scene passa pra todo item arrastável (token ou objeto)
export interface DragProps {
  mapRef: MapRef
  snap: boolean
  canDrag: boolean
  interactive: boolean // false na ferramenta Mover: o item não reage ao mouse (nem arrasta, nem abre painel)
  setDragging: (v: boolean) => void
  onSelect: (shift: boolean) => void // clique sem arrastar (shift = somar/tirar da seleção)
  onDrag: (pos: Pos | null) => void // pré-visualização (null = cancelou)
  onDrop: (pos: Pos) => void // posição final
}

interface Props extends DragProps {
  item: Pos & { rot?: number }
  children: ReactNode
}

// Wrapper que deixa qualquer coisa arrastável sobre o mapa, com snap na grade ao soltar.
// Clique (soltar sem arrastar) seleciona e abre o painel; arrastar só move, sem abrir painel.
// Durante o arrasto só avisa onDrag (pré-visualização); ao soltar chama onDrop com a posição final.
const CLICK_TOLERANCE_PX = 5 // tremida do mouse menor que isso ainda conta como clique

export default function Draggable({ item, mapRef, snap, canDrag, interactive, onSelect, onDrag, onDrop, setDragging, children }: Props) {
  const drag = useRef<{ moved: boolean; last: Pos | null; sx: number; sy: number; captured: boolean } | null>(null)
  const down = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    if (e.nativeEvent.button !== 0) return // direito e meio ficam com a câmera
    pointerHit.current = true
    drag.current = { moved: false, last: null, sx: e.nativeEvent.clientX, sy: e.nativeEvent.clientY, captured: canDrag }
    if (!canDrag) return
    ;(e.target as Element).setPointerCapture(e.pointerId)
    setDragging(true)
  }
  const move = (e: ThreeEvent<PointerEvent>) => {
    const d = drag.current
    if (!d || !d.captured) return
    e.stopPropagation()
    if (!d.moved && Math.hypot(e.nativeEvent.clientX - d.sx, e.nativeEvent.clientY - d.sy) < CLICK_TOLERANCE_PX) return
    const p = pointOnMap(e, mapRef)
    if (!p) return
    d.moved = true
    d.last = { x: p.x, y: p.y, z: p.z }
    onDrag(d.last)
  }
  const up = (e: ThreeEvent<PointerEvent>) => {
    if (!drag.current) return
    e.stopPropagation()
    const { moved, last, captured } = drag.current
    const shift = e.nativeEvent.shiftKey
    drag.current = null
    if (captured) {
      ;(e.target as Element).releasePointerCapture(e.pointerId)
      setDragging(false)
    }
    if (!moved || !last) { onDrag(null); onSelect(shift); return } // foi um clique
    let pos = last
    if (snap) {
      const x = Math.floor(last.x) + 0.5, z = Math.floor(last.z) + 0.5
      pos = { x, z, y: groundAt(mapRef, x, z) }
    }
    onDrop(pos)
  }
  const place = { position: [item.x, item.y, item.z] as const, rotation: [0, item.rot || 0, 0] as const }
  // sem eventos o clique passa direto pra câmera
  if (!interactive) return <group {...place}>{children}</group>
  return (
    <group {...place}
      onPointerDown={down} onPointerMove={move} onPointerUp={up}
      onPointerOver={e => { e.stopPropagation(); document.body.style.cursor = canDrag ? 'grab' : 'pointer' }}
      onPointerOut={() => { document.body.style.cursor = '' }}>
      {children}
    </group>
  )
}
