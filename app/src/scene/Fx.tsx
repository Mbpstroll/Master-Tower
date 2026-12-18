// Régua (B-26), ping (B-27), desenho (B-28) e área de efeito (B-29) na cena, na cor de quem fez.
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Html, Line } from '@react-three/drei'
import { cellDistance, METERS_PER_CELL } from '../table/grid'
import { areaLabel, areaPolygon } from '../table/draw'
import type { AreaDraft } from '../net/types'
import type { Pos } from '../table/types'

export const PING_MS = 3000 // quanto tempo o sinal fica pulsando

export interface RulerView { key: string; a: Pos; b: Pos; color: string; nick?: string }
export interface PingView { id: string; pos: Pos; color: string; t0: number }
// desenho (B-28) e área (B-29) como a cena desenha: os salvos na mesa e os que alguém está puxando agora
export interface StrokeView { key: string; pts: number[]; color: string; live?: boolean }
export interface AreaView extends AreaDraft { key: string; color: string; draft?: boolean; picked?: boolean }

const LIFT = 0.06 // um pouco acima do chão, pra não brigar com a grade

const fmtMeters = (m: number) => m.toLocaleString('pt-BR', { maximumFractionDigits: 1 })

export function Ruler({ r }: { r: RulerView }) {
  const n = cellDistance(r.a, r.b)
  const a: [number, number, number] = [r.a.x, r.a.y + LIFT, r.a.z]
  const b: [number, number, number] = [r.b.x, r.b.y + LIFT, r.b.z]
  return (
    <group>
      <Line points={[a, b]} color={r.color} lineWidth={3} dashed dashSize={0.35} gapSize={0.18} depthTest={false} renderOrder={10} />
      {[a, b].map((p, i) => (
        <mesh key={i} position={p} rotation={[-Math.PI / 2, 0, 0]} renderOrder={10}>
          <circleGeometry args={[0.14, 20]} />
          <meshBasicMaterial color={r.color} depthTest={false} transparent toneMapped={false} />
        </mesh>
      ))}
      <Html position={b} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
        <div className="ruler-label" style={{ borderColor: r.color }} data-cells={n}>
          {n} {n === 1 ? 'quadrado' : 'quadrados'} · {fmtMeters(n * METERS_PER_CELL)} m
          {r.nick && <small>{r.nick}</small>}
        </div>
      </Html>
    </group>
  )
}

// sinal pulsando: dois anéis que crescem e somem, e um ponto no meio
export function Ping({ p }: { p: PingView }) {
  const group = useRef<THREE.Group>(null)
  const dot = useRef<THREE.MeshBasicMaterial>(null)
  const beam = useRef<THREE.MeshBasicMaterial>(null)
  useFrame(() => {
    const age = Date.now() - p.t0
    const fade = Math.max(0, 1 - age / PING_MS)
    group.current?.children.forEach((m, i) => {
      if (!(m instanceof THREE.Mesh) || !m.userData.ring) return
      const ph = ((age / 900) + i * 0.5) % 1
      m.scale.setScalar(0.4 + ph * 2.2)
      ;(m.material as THREE.MeshBasicMaterial).opacity = (1 - ph) * fade
    })
    if (dot.current) dot.current.opacity = 0.4 + 0.6 * fade
    if (beam.current) beam.current.opacity = 0.55 * fade
  })
  const pos: [number, number, number] = [p.pos.x, p.pos.y + LIFT, p.pos.z]
  return (
    <group position={pos} ref={group}>
      {[0, 1].map(i => (
        <mesh key={i} userData={{ ring: true }} rotation={[-Math.PI / 2, 0, 0]} renderOrder={11}>
          <ringGeometry args={[0.36, 0.5, 40]} />
          <meshBasicMaterial color={p.color} transparent depthTest={false} toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <mesh position={[0, 0.9, 0]} renderOrder={11}>
        <cylinderGeometry args={[0.05, 0.05, 1.8, 10]} />
        <meshBasicMaterial ref={beam} color={p.color} transparent depthTest={false} toneMapped={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={11}>
        <circleGeometry args={[0.16, 20]} />
        <meshBasicMaterial ref={dot} color={p.color} transparent depthTest={false} toneMapped={false} />
      </mesh>
    </group>
  )
}

// ---- desenho (B-28) e área de efeito (B-29) ----
// traço: segue o chão (y de cada ponto), um pouco acima e por cima de tudo
export function StrokeLine({ s }: { s: StrokeView }) {
  const points = useMemo(() => {
    const out: [number, number, number][] = []
    for (let i = 0; i + 2 < s.pts.length; i += 3) out.push([s.pts[i], s.pts[i + 1] + LIFT, s.pts[i + 2]])
    return out
  }, [s.pts])
  if (points.length < 2) return null
  return <Line points={points} color={s.color} lineWidth={4} depthTest={false} renderOrder={9} transparent opacity={s.live ? 0.75 : 1} />
}

// área: preenchida em leque (o contorno é sempre convexo), contorno por cima; semitransparente
export function AreaMesh({ a }: { a: AreaView }) {
  const poly = useMemo(() => areaPolygon(a), [a])
  const y = a.o.y + LIFT * 0.6
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const cx = poly.reduce((t, p) => t + p[0], 0) / poly.length, cz = poly.reduce((t, p) => t + p[1], 0) / poly.length
    const v: number[] = []
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length]
      v.push(cx, y, cz, q[0], y, q[1], p[0], y, p[1])
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
    return g
  }, [poly, y])
  useEffect(() => () => geo.dispose(), [geo])
  const outline = useMemo(() => [...poly, poly[0]].map(([x, z]) => [x, y, z] as [number, number, number]), [poly, y])
  const showLabel = a.draft || a.picked
  return (
    <group>
      <mesh geometry={geo} renderOrder={8} raycast={() => null}>
        <meshBasicMaterial color={a.color} transparent opacity={a.draft ? 0.18 : 0.26} depthTest={false} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <Line points={outline} color={a.color} lineWidth={a.picked ? 4 : 2} depthTest={false} renderOrder={9} dashed={!!a.draft} dashSize={0.3} gapSize={0.15} />
      {showLabel && (
        <Html position={[a.o.x, y, a.o.z]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div className="ruler-label area-label" style={{ borderColor: a.color }} data-area={areaLabel(a)}>{areaLabel(a)}</div>
        </Html>
      )}
    </group>
  )
}
