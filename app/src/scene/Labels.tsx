import type { RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Token } from '../table/types'

export type LabelRefs = RefObject<Record<string, HTMLDivElement>>

// Posiciona as etiquetas HTML (nome + barras) sobre cada token, todo frame. A que está embaixo do mouse (ela ou o token)
// ganha a classe `hover`, que mostra os números; as etiquetas não pegam o mouse, porque o clique é da mesa
const pv = new THREE.Vector3()
export default function Labels({ tokens, labelRefs }: { tokens: Token[]; labelRefs: LabelRefs }) {
  useFrame(({ camera, size, pointer, gl }) => {
    const over = gl.domElement.matches(':hover'), mx = ((pointer.x + 1) / 2) * size.width, my = ((1 - pointer.y) / 2) * size.height
    let hot: HTMLDivElement | null = null, hotZ = Infinity
    for (const t of tokens) {
      const el = labelRefs.current[t.id]
      if (!el) continue
      pv.set(t.x, t.y + 1.45, t.z).project(camera)
      if (pv.z > 1) { el.style.display = 'none'; continue }
      const x = ((pv.x + 1) / 2) * size.width, y = ((1 - pv.y) / 2) * size.height, z = pv.z
      el.style.display = ''
      el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`
      el.style.zIndex = String(Math.round((1 - z) * 100000))
      if (!over || z > hotZ) continue
      const foot = ((1 - pv.set(t.x, t.y, t.z).project(camera).y) / 2) * size.height
      const half = my < y ? el.offsetWidth / 2 : (foot - y) * 0.35 // no token, a largura do retrato
      if (Math.abs(mx - x) < half && my > y - el.offsetHeight && my < foot) { hot = el; hotZ = z }
    }
    for (const t of tokens) { const el = labelRefs.current[t.id]; el?.classList.toggle('hover', el === hot) }
  })
  return null
}
