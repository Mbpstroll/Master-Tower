// Paredes da mesa (B-35). Leve de propósito: todos os trechos são um InstancedMesh só (uma chamada de desenho,
// mais uma da sombra), sem textura, e a conta de rebaixar só roda quando a câmera ou as paredes mudam.
// Visualização, como no The Sims: inteiras (padrão, Miguel), baixas de perto ('cut': a câmera chega perto e as da
// frente abaixam, ver lowersNear) ou todas baixas. É só visual e de cada pessoa: nada disso vai pela rede.
import { useCallback, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import type { OrbitControls } from 'three-stdlib'
import { useFrame, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { lowersNear, roomSides, wallKey } from '../table/walls'
import type { Wall, WallSpan } from '../table/types'

const T = 0.2 // grossura
const LOW_H = 0.25 // altura da parede rebaixada
const ANIM = 14 // velocidade de subir e descer (maior = mais rápido)

export type WallView = 'up' | 'cut' | 'down'
// parede sob o mouse: ponto da tela -> pedaço de 1 quadrado (Apagar)
export type WallPickRef = RefObject<((x: number, y: number) => WallSpan | null) | null>
// o que a ferramenta Construir está mostrando agora
export interface BuildView {
  hover: { x: number; y: number; z: number } | null // cruzamento da grade onde a parede começaria
  ghost: Wall[] // parede sendo puxada
  erase: Wall[] // pedaços marcados pra apagar
  label: string
}

const box = new THREE.BoxGeometry(1, 1, 1)
const noRay = () => null

interface Run { key: string; w: Wall; x0: number; x1: number; z0: number; z1: number }

// caixa de cada trecho no chão. As pontas passam meia grossura pra fechar os cantos, menos quando
// a mesma linha continua em outro trecho (senão os dois ficariam um dentro do outro, piscando)
function toRuns(walls: Wall[]): Run[] {
  const starts = new Set(walls.map(wallKey))
  const ends = new Set(walls.map(w => wallKey(w.d === 'x' ? { ...w, x: w.x + w.len } : { ...w, z: w.z + w.len })))
  return walls.map(w => {
    // nos cantos a parede 'z' fica um fio menor que a 'x': duas faces no mesmo lugar piscariam
    const half = w.d === 'x' ? T / 2 : T / 2 - 0.002
    const end = w.d === 'x' ? { ...w, x: w.x + w.len } : { ...w, z: w.z + w.len }
    const a = ends.has(wallKey(w)) ? 0 : half, b = starts.has(wallKey(end)) ? 0 : half
    return w.d === 'x'
      ? { key: wallKey(w), w, x0: w.x - a, x1: w.x + w.len + b, z0: w.z - half, z1: w.z + half }
      : { key: wallKey(w), w, x0: w.x - half, x1: w.x + half, z0: w.z - a, z1: w.z + w.len + b }
  })
}

export default function Walls({ walls, view, pickRef }: { walls: Wall[]; view: WallView; pickRef: WallPickRef }) {
  const camera = useThree(s => s.camera), size = useThree(s => s.size), gl = useThree(s => s.gl)
  const controls = useThree(s => s.controls) as unknown as OrbitControls | null
  const invalidate = useThree(s => s.invalidate)
  const mesh = useRef<THREE.InstancedMesh>(null)
  // no jogador a lista chega nova a cada ação da mesa, mesmo igual: só refaz se o conteúdo mudou
  const sig = JSON.stringify(walls)
  const runs = useMemo(() => toRuns(JSON.parse(sig) as Wall[]), [sig])
  const rooms = useMemo(() => roomSides(runs.map(r => r.w)), [runs])
  const low = useRef(new Set<string>()) // trechos rebaixados
  const height = useRef(new Map<string, number>()) // altura na tela agora (pra animar)
  const moving = useRef(false)
  const stats = useRef({ calc: 0, low: 0, runs: 0, info: () => ({ calls: gl.info.render.calls, triangles: gl.info.render.triangles }) })
  const cap = Math.max(32, 2 ** Math.ceil(Math.log2(runs.length || 1))) // sobra de espaço: não recria a cada parede nova

  const goal = (r: Run) => (low.current.has(r.key) ? Math.min(r.w.h, LOW_H) : r.w.h)

  // escreve as caixas na placa de vídeo, na altura que cada uma está agora
  const write = useCallback(() => {
    const m = mesh.current
    if (!m) return
    const mat = new THREE.Matrix4()
    runs.forEach((r, i) => {
      const h = Math.max(0.01, (height.current.get(r.key) ?? r.w.h) - (r.w.d === 'z' ? 0.002 : 0))
      mat.makeScale(r.x1 - r.x0, h, r.z1 - r.z0)
      mat.setPosition((r.x0 + r.x1) / 2, r.w.y + h / 2, (r.z0 + r.z1) / 2)
      m.setMatrixAt(i, mat)
    })
    m.count = runs.length
    m.instanceMatrix.needsUpdate = true
    m.boundingSphere = null // o raycast do Apagar recalcula
    invalidate()
  }, [runs, invalidate])

  // decide quem rebaixa; só anima se alguém mudou
  const check = useCallback(() => {
    if (!controls) return
    const next = new Set<string>()
    runs.forEach((r, i) => { if (view === 'down' || (view === 'cut' && lowersNear(r.w, rooms[i], camera.position, controls.target, low.current.has(r.key)))) next.add(r.key) })
    low.current = next
    stats.current.calc++
    stats.current.low = next.size
    if (runs.some(r => height.current.get(r.key) !== goal(r))) { moving.current = true; invalidate() }
  }, [runs, rooms, view, controls, camera, invalidate])

  useLayoutEffect(() => {
    const keep = new Map<string, number>()
    check() // parede nova já nasce na altura certa; a que já existia continua de onde está
    for (const r of runs) { const cur = height.current.get(r.key); keep.set(r.key, cur === undefined ? goal(r) : Math.min(cur, r.w.h)) }
    height.current = keep
    const m = mesh.current
    if (m) {
      const c = new THREE.Color()
      runs.forEach((r, i) => m.setColorAt(i, c.set(r.w.color)))
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
    write()
    stats.current.runs = runs.length
    ;(globalThis as unknown as { __mesaWalls?: object }).__mesaWalls = stats.current // números pros testes
  }, [runs, check, write, cap])

  useLayoutEffect(() => {
    if (view !== 'cut' || !controls || !runs.length) return // só o 'cut' depende da câmera
    controls.addEventListener('change', check)
    return () => controls.removeEventListener('change', check)
  }, [view, controls, check, runs.length])

  useFrame((_, dt) => {
    if (!moving.current) return
    let busy = false
    for (const r of runs) {
      const to = goal(r), cur = height.current.get(r.key) ?? to
      if (cur === to) continue
      const next = cur + (to - cur) * Math.min(1, dt * ANIM)
      const done = Math.abs(to - next) < 0.01
      height.current.set(r.key, done ? to : next)
      if (!done) busy = true
    }
    moving.current = busy
    write()
  })

  useLayoutEffect(() => {
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2()
    pickRef.current = (x, y) => {
      const m = mesh.current
      if (!m || !runs.length) return null
      ndc.set(x / size.width * 2 - 1, -(y / size.height) * 2 + 1)
      ray.setFromCamera(ndc, camera)
      const hit = ray.intersectObject(m)[0]
      const w = hit?.instanceId === undefined ? undefined : runs[hit.instanceId]?.w
      if (!w) return null
      const from = w.d === 'x' ? w.x : w.z
      const at = Math.max(from, Math.min(from + w.len - 1, Math.floor(w.d === 'x' ? hit.point.x : hit.point.z)))
      return { d: w.d, x: w.d === 'x' ? at : w.x, z: w.d === 'z' ? at : w.z, len: 1 }
    }
    return () => { pickRef.current = null }
  }, [runs, camera, size, pickRef])

  if (!runs.length) return null
  return (
    <instancedMesh key={cap} ref={mesh} args={[box, undefined, cap]} castShadow receiveShadow frustumCulled={false}>
      <meshStandardMaterial roughness={0.95} />
    </instancedMesh>
  )
}

// o que está sendo puxado ou marcado agora (só o mestre vê)
export function BuildPreview({ b }: { b: BuildView }) {
  const last = b.ghost[b.ghost.length - 1]
  return (
    <group>
      {b.hover && (
        <mesh position={[b.hover.x, b.hover.y + 0.06, b.hover.z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={10} raycast={noRay}>
          <circleGeometry args={[0.16, 20]} />
          <meshBasicMaterial color="#f2c14e" transparent depthTest={false} toneMapped={false} />
        </mesh>
      )}
      {toRuns(b.ghost).map(r => <Bar key={r.key} r={r} color={r.w.color} opacity={0.7} />)}
      {toRuns(b.erase).map(r => <Bar key={r.key} r={r} color="#ff4d3d" opacity={0.55} grow={0.04} />)}
      {last && b.label && (
        <Html position={[last.x + (last.d === 'x' ? last.len / 2 : 0), last.y + last.h + 0.3, last.z + (last.d === 'z' ? last.len / 2 : 0)]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div className="ruler-label wall-label">{b.label}</div>
        </Html>
      )}
    </group>
  )
}

function Bar({ r, color, opacity, grow = 0 }: { r: Run; color: string; opacity: number; grow?: number }) {
  return (
    <mesh geometry={box} raycast={noRay} position={[(r.x0 + r.x1) / 2, r.w.y + r.w.h / 2, (r.z0 + r.z1) / 2]}
      scale={[r.x1 - r.x0 + grow, r.w.h + grow, r.z1 - r.z0 + grow]}>
      <meshStandardMaterial color={color} transparent opacity={opacity} roughness={0.95} depthWrite={false} />
    </mesh>
  )
}
