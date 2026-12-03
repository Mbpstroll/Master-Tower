// Mapa de exemplo: masmorra com paredes, pilares, tapete e tochas
import { useEffect, useMemo, useRef } from 'react'
import type * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { makeFloorTexture } from '../../assets/textures'

type Vec3 = [number, number, number]

function Wall({ p, s }: { p: Vec3; s: Vec3 }) {
  return (
    <mesh castShadow receiveShadow position={p}>
      <boxGeometry args={s} />
      <meshStandardMaterial color="#5c544b" roughness={0.95} />
    </mesh>
  )
}
function Pillar({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]}>
      <mesh castShadow receiveShadow position={[0, 1.3, 0]}>
        <cylinderGeometry args={[0.32, 0.38, 2.6, 16]} />
        <meshStandardMaterial color="#6d655b" roughness={0.9} />
      </mesh>
      <mesh castShadow position={[0, 0.1, 0]}>
        <boxGeometry args={[0.9, 0.2, 0.9]} />
        <meshStandardMaterial color="#5a5249" roughness={0.9} />
      </mesh>
    </group>
  )
}
function Torch({ p }: { p: Vec3 }) {
  const l = useRef<THREE.PointLight>(null)
  useFrame(({ clock }) => {
    if (l.current) l.current.intensity = 9 + Math.sin(clock.elapsedTime * 11 + p[0]) * 1.2 + Math.sin(clock.elapsedTime * 23) * 0.8
  })
  return (
    <group position={p}>
      <mesh userData={{ noGround: true }}>
        <sphereGeometry args={[0.09, 10, 10]} />
        <meshBasicMaterial color="#ffb347" toneMapped={false} />
      </mesh>
      <pointLight ref={l} color="#ff9a3c" distance={9} decay={1.6} />
    </group>
  )
}

export default function PlaceholderMap({ onReady }: { onReady?: () => void }) {
  useEffect(() => { onReady?.() }, [onReady])
  const tex = useMemo(() => makeFloorTexture(24, 64), [])
  const H = 1.6, T = 0.4
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[24, 24]} />
        <meshStandardMaterial map={tex} roughness={0.95} />
      </mesh>
      {/* paredes com porta ao sul */}
      <Wall p={[0, H / 2, -12 + T / 2]} s={[24, H, T]} />
      <Wall p={[-12 + T / 2, H / 2, 0]} s={[T, H, 24]} />
      <Wall p={[12 - T / 2, H / 2, 0]} s={[T, H, 24]} />
      <Wall p={[-7, H / 2, 12 - T / 2]} s={[10, H, T]} />
      <Wall p={[7, H / 2, 12 - T / 2]} s={[10, H, T]} />
      {/* sala interna */}
      <Wall p={[5.5, H / 2, -4]} s={[T, H, 8]} />
      <Wall p={[8.75, H / 2, 0]} s={[6.5, H, T]} />
      {/* tapete */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-3, 0.012, 2]} receiveShadow userData={{ noGround: true }}>
        <planeGeometry args={[6, 4]} />
        <meshStandardMaterial color="#6e1f24" roughness={1} />
      </mesh>
      {[[-6, -6], [0, -6], [-6, 6], [0, 6]].map(([x, z]) => <Pillar key={`${x}${z}`} x={x} z={z} />)}
      <Torch p={[-11.5, 1.3, -4]} />
      <Torch p={[11.5, 1.3, 6]} />
      <Torch p={[0, 1.3, -11.5]} />
    </group>
  )
}
