// Régua (B-26) e ping (B-27) na cena: só visual, na cor de quem mede ou aponta.
import { useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Html, Line } from '@react-three/drei'
import { cellDistance, METERS_PER_CELL } from '../table/grid'
import { PING_MS } from '../net/fx'
import type { Pos } from '../table/types'

export interface RulerView { key: string; a: Pos; b: Pos; color: string; nick?: string }
export interface PingView { id: string; pos: Pos; color: string; t0: number }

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
