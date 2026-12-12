// Anel pulsante embaixo do item selecionado (e, maior e azul, embaixo do token da vez no combate, B-16)
import { useRef } from 'react'
import type * as THREE from 'three'
import { useFrame } from '@react-three/fiber'

export default function SelectRing({ r = 0.55, color = '#f2c14e' }: { r?: number; color?: string }) {
  const ref = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    if (!ref.current) return
    const s = 1 + Math.sin(clock.elapsedTime * 4) * 0.06
    ref.current.scale.set(s, s, s)
  })
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
      <ringGeometry args={[r, r + 0.08, 48]} />
      <meshBasicMaterial color={color} transparent opacity={0.95} toneMapped={false} />
    </mesh>
  )
}
