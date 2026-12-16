// Paredes da mesa (B-35). Leve de propósito: paredes, portas e janelas são um InstancedMesh só (uma chamada
// de desenho, mais uma da sombra; as caixas saem do wallPieces.ts), sem textura, e a conta de rebaixar só roda quando a câmera ou as paredes mudam.
// Visualização, como no The Sims: inteiras (padrão, Miguel), baixas de perto ('cut': a câmera chega perto e as da
// frente abaixam, ver lowersNear) ou todas baixas. É só visual e de cada pessoa: nada disso vai pela rede.
import { useCallback, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import type { OrbitControls } from 'three-stdlib'
import { useFrame, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { lowersNear, roomSides, wallKey } from '../table/walls'
import { wallAt } from '../table/openings'
import { openingPieces, openLeafBox, pieceMatrix, toPieces, toRuns, type Piece, type Run } from './wallPieces'
import type { Opening, OpeningKind, Wall, WallEdge } from '../table/types'

const LOW_H = 0.25 // altura da parede rebaixada
const ANIM = 14 // velocidade de subir e descer (maior = mais rápido)

export type WallView = 'up' | 'cut' | 'down'
// parede sob o mouse: ponto da tela -> quadrado de parede (o vão de uma porta ou janela também conta)
export type WallPickRef = RefObject<((x: number, y: number) => WallEdge | null) | null>
// o que a ferramenta Construir está mostrando agora
export interface BuildView {
  hover: { x: number; y: number; z: number } | null // cruzamento da grade onde a parede começaria
  ghost: Wall[] // parede sendo puxada
  erase: Wall[] // pedaços marcados pra apagar
  erasePieces: Opening[] // portas e janelas marcadas pra apagar
  piece: { at: WallEdge; kind: OpeningKind; ok: boolean } | null // porta ou janela que vai ser posta
  label: string
}

const box = new THREE.BoxGeometry(1, 1, 1)
const noRay = () => null

export default function Walls({ walls, openings, view, pickRef }: { walls: Wall[]; openings: Opening[]; view: WallView; pickRef: WallPickRef }) {
  const camera = useThree(s => s.camera), size = useThree(s => s.size), gl = useThree(s => s.gl)
  const controls = useThree(s => s.controls) as unknown as OrbitControls | null
  const invalidate = useThree(s => s.invalidate)
  const mesh = useRef<THREE.InstancedMesh>(null)
  // no jogador a lista chega nova a cada ação da mesa, mesmo igual: só refaz se o conteúdo mudou
  const sig = JSON.stringify(walls)
  const runs = useMemo(() => toRuns(JSON.parse(sig) as Wall[]), [sig])
  const sigO = JSON.stringify(openings)
  const opens = useMemo(() => JSON.parse(sigO) as Opening[], [sigO])
  const pieces = useMemo(() => toPieces(runs, opens), [runs, opens])
  const rooms = useMemo(() => roomSides(runs.map(r => r.w)), [runs])
  const low = useRef(new Set<string>()) // trechos rebaixados
  const height = useRef(new Map<string, number>()) // altura na tela agora (pra animar)
  const turn = useRef(new Map<string, number>()) // quanto cada porta está aberta na tela agora (0 a 1)
  const moving = useRef(false)
  const stats = useRef({ calc: 0, low: 0, runs: 0, pieces: 0, info: () => ({ calls: gl.info.render.calls, triangles: gl.info.render.triangles }) })
  const cap = Math.max(32, 2 ** Math.ceil(Math.log2(pieces.length || 1))) // sobra de espaço: não recria a cada parede nova

  const goal = (r: Run) => (low.current.has(r.key) ? Math.min(r.w.h, LOW_H) : r.w.h)

  // escreve as caixas na placa de vídeo, na altura que cada uma está agora
  const write = useCallback(() => {
    const m = mesh.current
    if (!m) return
    const mat = new THREE.Matrix4()
    pieces.forEach((p, i) => {
      const r = runs[p.run], cut = (height.current.get(r.key) ?? r.w.h) - (r.w.d === 'z' ? 0.002 : 0)
      m.setMatrixAt(i, pieceMatrix(p, r, cut, p.door ? turn.current.get(p.door) ?? 0 : 0, mat))
    })
    m.count = pieces.length
    m.instanceMatrix.needsUpdate = true
    invalidate()
  }, [runs, pieces, invalidate])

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
    // porta nova já nasce do jeito que está; a que mudou gira até lá
    const doors = new Map<string, number>()
    for (const o of opens) if (o.kind === 'door') {
      const k = wallKey(o), cur = turn.current.get(k) ?? Number(o.open)
      doors.set(k, cur)
      if (cur !== Number(o.open)) moving.current = true
    }
    turn.current = doors
    const m = mesh.current
    if (m) {
      const c = new THREE.Color()
      pieces.forEach((p, i) => m.setColorAt(i, c.set(p.color)))
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
    write()
    stats.current.runs = runs.length
    stats.current.pieces = pieces.length
    ;(globalThis as unknown as { __mesaWalls?: object }).__mesaWalls = stats.current // números pros testes
  }, [runs, opens, pieces, check, write, cap])

  useLayoutEffect(() => {
    if (view !== 'cut' || !controls || !runs.length) return // só o 'cut' depende da câmera
    controls.addEventListener('change', check)
    return () => controls.removeEventListener('change', check)
  }, [view, controls, check, runs.length])

  useFrame((_, dt) => {
    if (!moving.current) return
    let busy = false
    const step = (map: Map<string, number>, key: string, to: number) => {
      const cur = map.get(key) ?? to
      if (cur === to) return
      const next = cur + (to - cur) * Math.min(1, dt * ANIM), done = Math.abs(to - next) < 0.01
      map.set(key, done ? to : next)
      if (!done) busy = true
    }
    for (const r of runs) step(height.current, r.key, goal(r))
    for (const o of opens) if (o.kind === 'door') step(turn.current, wallKey(o), Number(o.open))
    moving.current = busy
    write()
  })

  useLayoutEffect(() => {
    // conta direta com a caixa de cada trecho, na altura em que ela está: vale também pelo vão das portas e janelas
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), b = new THREE.Box3(), hit = new THREE.Vector3()
    pickRef.current = (x, y) => {
      ndc.set(x / size.width * 2 - 1, -(y / size.height) * 2 + 1)
      ray.setFromCamera(ndc, camera)
      let best: WallEdge | null = null, near = Infinity
      const test = (edge: () => WallEdge) => {
        if (!ray.ray.intersectBox(b, hit)) return
        const d = hit.distanceToSquared(ray.ray.origin)
        if (d < near) { near = d; best = edge() }
      }
      const cut = (r: Run) => height.current.get(r.key) ?? r.w.h
      for (const r of runs) {
        const { w } = r, z = w.d === 'z', from = z ? w.z : w.x
        b.min.set(z ? w.x - r.half : r.a0, w.y, z ? r.a0 : w.z - r.half)
        b.max.set(z ? w.x + r.half : r.a1, w.y + cut(r), z ? r.a1 : w.z + r.half)
        test(() => {
          const at = Math.max(from, Math.min(from + w.len - 1, Math.floor(z ? hit.z : hit.x)))
          return { d: w.d, x: z ? w.x : at, z: z ? at : w.z }
        })
      }
      for (const o of opens) {
        const r = o.kind === 'door' && o.open && runs.find(it => wallAt([it.w], o))
        if (!r) continue
        openLeafBox(o, r.w, cut(r), b)
        test(() => ({ d: o.d, x: o.x, z: o.z }))
      }
      return best
    }
    return () => { pickRef.current = null }
  }, [runs, opens, camera, size, pickRef])

  if (!runs.length) return null
  return (
    <instancedMesh key={cap} ref={mesh} args={[box, undefined, cap]} castShadow receiveShadow frustumCulled={false}>
      <meshStandardMaterial roughness={0.95} />
    </instancedMesh>
  )
}

// o que está sendo puxado ou marcado agora (só o mestre vê)
export function BuildPreview({ b, walls }: { b: BuildView; walls: Wall[] }) {
  const tint = (at: WallEdge, kind: OpeningKind, color?: string) => {
    const w = wallAt(walls, at)
    if (!w) return null
    // numa parede baixa demais mostra a peça na altura mínima, em vermelho
    const cell = toRuns([{ ...w, ...at, len: 1 }])[0]
    return openingPieces(0, kind, at.d === 'x' ? at.x : at.z, Math.max(w.h, 1.2)).map((p, i) => <PieceBox key={i} p={p} r={cell} color={color} />)
  }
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
      {b.erasePieces.map(o => <group key={wallKey(o)}>{tint(o, o.kind, '#ff4d3d')}</group>)}
      {b.piece && tint(b.piece.at, b.piece.kind, b.piece.ok ? '#f2c14e' : '#ff4d3d')}
      {last && b.label && (
        <Html position={[last.x + (last.d === 'x' ? last.len / 2 : 0), last.y + last.h + 0.3, last.z + (last.d === 'z' ? last.len / 2 : 0)]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div className="ruler-label wall-label">{b.label}</div>
        </Html>
      )}
    </group>
  )
}

function Bar({ r, color, opacity, grow = 0 }: { r: Run; color: string; opacity: number; grow?: number }) {
  const { w } = r, long = r.a1 - r.a0 + grow, wide = r.half * 2 + grow, mid = (r.a0 + r.a1) / 2
  return (
    <mesh geometry={box} raycast={noRay} position={[w.d === 'x' ? mid : w.x, w.y + w.h / 2, w.d === 'x' ? w.z : mid]}
      scale={w.d === 'x' ? [long, w.h + grow, wide] : [wide, w.h + grow, long]}>
      <meshStandardMaterial color={color} transparent opacity={opacity} roughness={0.95} depthWrite={false} />
    </mesh>
  )
}

// uma caixa da peça em prévia: por cima de tudo, porque ela aparece dentro da parede ainda inteira
function PieceBox({ p, r, color = p.color }: { p: Piece; r: Run; color?: string }) {
  const matrix = useMemo(() => pieceMatrix(p, r, 99, 0, new THREE.Matrix4()), [p, r])
  return (
    <mesh geometry={box} raycast={noRay} matrixAutoUpdate={false} matrix={matrix} renderOrder={11}>
      <meshBasicMaterial color={color} transparent opacity={0.6} depthTest={false} toneMapped={false} />
    </mesh>
  )
}
