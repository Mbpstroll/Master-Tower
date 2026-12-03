import type { RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Token } from '../table/types'

export type LabelRefs = RefObject<Record<string, HTMLDivElement>>

// Posiciona as etiquetas HTML (nome + barras) sobre cada token, todo frame
const pv = new THREE.Vector3()
export default function Labels({ tokens, labelRefs }: { tokens: Token[]; labelRefs: LabelRefs }) {
  useFrame(({ camera, size }) => {
    for (const t of tokens) {
      const el = labelRefs.current[t.id]
      if (!el) continue
      pv.set(t.x, t.y + 1.45, t.z).project(camera)
      if (pv.z > 1) { el.style.display = 'none'; continue }
      el.style.display = ''
      el.style.transform = `translate(${((pv.x + 1) / 2) * size.width}px, ${((1 - pv.y) / 2) * size.height}px) translate(-50%, -100%)`
      el.style.zIndex = String(Math.round((1 - pv.z) * 100000))
    }
  })
  return null
}
