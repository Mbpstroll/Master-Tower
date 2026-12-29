// Prende o cartão do item selecionado ao lado dele na tela, todo frame (no celular o cartão é uma folha embaixo: Lift).
import { useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Pos } from '../table/types'
import { placeCard, type Box } from '../ui/placeCard'

export type CardRef = RefObject<HTMLElement | null>

const TOP = 68, HALF = 55, LABEL = 48, BODY = 70 // barra de cima; meia largura do item; altura da etiqueta e do corpo do token
const AVOID = '.rail > .win, .sheet, .turns > :not(.queue), .queue button, .panel.chat, .dock > *, .tag'
const p = new THREE.Vector3()

export default function CardAnchor({ item, cardRef }: { item: Pos; cardRef: CardRef }) {
  const now = useRef({ spot: '', next: 0, avoid: [] as Box[] })
  useFrame(({ camera, size }) => {
    const el = cardRef.current, s = now.current
    if (!el) return
    // digitando no cartão: ele fica parado, mesmo que alguém mova o token
    if (s.spot && el.contains(document.activeElement) && document.activeElement?.matches('input:not([type=range])')) return
    const t = performance.now()
    if (t > s.next) { // medir a tela pesa: 5 vezes por segundo basta
      s.next = t + 200
      s.avoid = [...document.querySelectorAll(AVOID)].map(e => {
        const r = e.getBoundingClientRect()
        // outro token: a etiqueta e o corpo embaixo dela, pra continuar dando pra clicar nele
        return e.matches('.tag') ? { x: r.x + r.width / 2 - 40, y: r.y, w: 80, h: r.height + BODY } : { x: r.x, y: r.y, w: r.width, h: r.height }
      })
    }
    p.set(item.x, item.y + 1.45, item.z).project(camera)
    if (p.z > 1) return
    const x = ((p.x + 1) / 2) * size.width, y0 = ((1 - p.y) / 2) * size.height
    const y1 = ((1 - p.set(item.x, item.y, item.z).project(camera).y) / 2) * size.height
    const at = placeCard({ x: x - HALF, y: y0 - LABEL, w: 2 * HALF, h: y1 - y0 + LABEL }, { w: el.offsetWidth, h: el.offsetHeight }, { w: size.width, h: size.height }, TOP, s.avoid, s.spot)
    s.spot = at.spot
    el.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px)`
    el.style.visibility = 'visible'
  })
  return null
}
