// Celular: sobe o desenho da mesa quando uma folha cobre o token (o do cartão ou, com a lista do combate, o da vez),
// e devolve quando ela fecha. A câmera da pessoa não sai do lugar: só o enquadramento anda, e o toque e as etiquetas vão junto
import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Token } from '../table/types'

const BAR = 64, TURNS = 68, LABEL = 48, FOOT = 40 // barra de cima, fila de turnos, etiqueta do token e folga embaixo dele
const p = new THREE.Vector3()

export default function Lift({ item, still }: { item: Token | undefined; still: boolean }) {
  const camera = useThree(s => s.camera) as THREE.PerspectiveCamera
  const now = useRef({ next: 0, key: '', id: '', to: 0, y: 0, size: '' })
  useEffect(() => () => camera.clearViewOffset(), [camera])
  useFrame(({ size }, dt) => {
    const s = now.current, t = performance.now()
    // só refaz a conta quando o token, a folha ou a tela mudam: arrastar a câmera ou o token não briga com ela
    if (t > s.next && !still) {
      s.next = t + 200
      const sheet = item && (document.querySelector('.token-card') ?? document.querySelector('section.combat:not(.full)'))
      const top = sheet ? sheet.getBoundingClientRect().top : 0
      const key = sheet ? [item.id, item.x, item.y, item.z, top, size.width, size.height].join() : ''
      if (key !== s.key) {
        s.key = key
        const at = (y: number) => (1 - p.set(item!.x, item!.y + y, item!.z).project(camera).y) / 2 * size.height + s.y
        // o mesmo token não desce de volta com a folha aberta, senão a mesa andaria debaixo do dedo
        s.to = key ? Math.max(0, Math.min(Math.max(at(0) + FOOT - top, s.id === item!.id ? s.to : 0), at(1.45) - LABEL - BAR - (document.querySelector('.turns') ? TURNS : 0))) : 0
        s.id = key && item!.id
      }
    }
    const tela = `${size.width}x${size.height}`
    if (s.y === s.to && s.size === tela) return
    s.size = tela
    s.y = Math.abs(s.to - s.y) < 0.5 ? s.to : THREE.MathUtils.damp(s.y, s.to, 12, dt)
    if (s.y) camera.setViewOffset(size.width, size.height, 0, s.y, size.width, size.height)
    else camera.clearViewOffset()
  })
  return null
}
