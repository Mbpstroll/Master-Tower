// Dados 3D por cima da tela (B-17): uma camada transparente no meio da tela de cada pessoa,
// com câmera própria. Não depende da câmera da mesa nem da cena pausada com a ficha aberta.
// Só toca a gravação feita em simulate.ts; o número final já é o que o mestre sorteou.
import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import type * as THREE from 'three'
import { dieGeometry, dieMaterials } from './faces'
import { readTop, STEP, type DieTrack } from './simulate'
import { CAM, FOV, HOLD_MS, type DiceBatch } from './tray'
import { sfx } from '../sfx/player'
import { DICE_PITCH } from '../sfx/catalog'

interface Props {
  batches: DiceBatch[]
  onSettled: (id: string, faces: string[]) => void // dados parados: libera o resultado no chat
  onDone: (id: string) => void // já ficaram parados o tempo todo: pode tirar
}

function Die({ d, color, mref }: { d: DieTrack; color: string; mref: (m: THREE.Mesh | null) => void }) {
  const mats = useMemo(() => dieMaterials(d.spec.shape, color, d.labels), [d, color])
  useEffect(() => () => mats.forEach(m => m.dispose()), [mats])
  return <mesh ref={mref} geometry={dieGeometry(d.spec.shape)} material={mats} castShadow position={[0, -50, 0]} />
}

function Batch({ b, onSettled, onDone }: { b: DiceBatch; onSettled: Props['onSettled']; onDone: Props['onDone'] }) {
  const meshes = useRef<(THREE.Mesh | null)[]>([])
  const t = useRef<{ start: number | null; settledAt: number | null; done: boolean; hit: number }>({ start: null, settledAt: null, done: false, hit: 0 })
  const last = b.sim.steps - 1
  useFrame(() => {
    const now = performance.now(), st = t.current
    if (st.done) return
    // testes: simula a animação travada, pra conferir o tempo limite do chat
    if ((globalThis as { __mesaDiceFreeze?: boolean }).__mesaDiceFreeze) return
    if (st.start === null) st.start = now // conta do primeiro quadro desenhado, não de quando chegou
    const step = Math.min(last, Math.floor((now - st.start) / 1000 / STEP))
    // som de cada batida no passo em que ela acontece na animação
    for (const h = b.sim.hits; st.hit < h.length && h[st.hit].step <= step; st.hit++) {
      const { die, v } = h[st.hit]
      sfx('dice.hit', { vol: Math.min(1, Math.max(0.15, v / 8)), rate: DICE_PITCH[b.sim.dice[die].spec.shape] ?? 1 })
    }
    b.sim.dice.forEach((d, i) => {
      const m = meshes.current[i]
      if (!m) return
      const o = step * 7, f = d.frames
      m.position.set(f[o], f[o + 1], f[o + 2])
      m.quaternion.set(f[o + 3], f[o + 4], f[o + 5], f[o + 6])
    })
    if (step === last && st.settledAt === null) {
      st.settledAt = now
      onSettled(b.id, b.sim.dice.map(d => readTop(d, last)))
    }
    if (st.settledAt !== null && now - st.settledAt > HOLD_MS) { st.done = true; onDone(b.id) }
  })
  return <>{b.sim.dice.map((d, i) => <Die key={i} d={d} color={b.color} mref={m => { meshes.current[i] = m }} />)}</>
}

export default function DiceOverlay({ batches, onSettled, onDone }: Props) {
  if (!batches.length) return null
  return (
    <Canvas className="dice3d-canvas" shadows camera={{ position: CAM, fov: FOV }} gl={{ alpha: true, antialias: true }} dpr={[1, 2]}
      onCreated={({ camera }) => camera.lookAt(0, 0, 0)} style={{ pointerEvents: 'none' }}>
      <ambientLight intensity={1.1} />
      <directionalLight position={[3, 12, 4]} intensity={2.2} castShadow shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-10} shadow-camera-right={10} shadow-camera-top={10} shadow-camera-bottom={-10} />
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[40, 40]} />
        <shadowMaterial opacity={0.3} />
      </mesh>
      {batches.map(b => <Batch key={b.id} b={b} onSettled={onSettled} onDone={onDone} />)}
    </Canvas>
  )
}
