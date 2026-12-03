import { useRef } from 'react'
import { groundAt, pointOnMap } from './ground'

// Wrapper que deixa qualquer coisa arrastável sobre o mapa, com snap na grade ao soltar.
// Durante o arrasto só avisa onDrag (pré-visualização); ao soltar chama onDrop com a posição final.
export default function Draggable({ item, mapRef, snap, canDrag, onSelect, onDrag, onDrop, setDragging, children }) {
  const drag = useRef(null)
  const down = e => {
    e.stopPropagation()
    onSelect()
    if (!canDrag) return
    drag.current = { moved: false, last: null }
    e.target.setPointerCapture(e.pointerId)
    setDragging(true)
  }
  const move = e => {
    if (!drag.current) return
    e.stopPropagation()
    const p = pointOnMap(e, mapRef)
    if (!p) return
    drag.current.moved = true
    drag.current.last = { x: p.x, y: p.y, z: p.z }
    onDrag(drag.current.last)
  }
  const up = e => {
    if (!drag.current) return
    e.stopPropagation()
    const { moved, last } = drag.current
    drag.current = null
    e.target.releasePointerCapture(e.pointerId)
    setDragging(false)
    if (!moved || !last) { onDrag(null); return }
    let pos = last
    if (snap) {
      const x = Math.floor(last.x) + 0.5, z = Math.floor(last.z) + 0.5
      pos = { x, z, y: groundAt(mapRef, x, z) }
    }
    onDrop(pos)
  }
  return (
    <group position={[item.x, item.y, item.z]} rotation={[0, item.rot || 0, 0]}
      onPointerDown={down} onPointerMove={move} onPointerUp={up}
      onPointerOver={e => { e.stopPropagation(); document.body.style.cursor = canDrag ? 'grab' : 'pointer' }}
      onPointerOut={() => { document.body.style.cursor = '' }}>
      {children}
    </group>
  )
}
