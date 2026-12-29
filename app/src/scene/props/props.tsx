// Objetos prontos feitos com formas simples (placeholders até os assets do Blender)

import type { ComponentType } from 'react'
import type { PropKind } from '../../table/types'

const wood = { color: '#7a5233', roughness: 0.85 }
export function Barrel() {
  return (
    <group>
      <mesh castShadow receiveShadow position={[0, 0.45, 0]}>
        <cylinderGeometry args={[0.34, 0.34, 0.9, 20]} />
        <meshStandardMaterial {...wood} />
      </mesh>
      {[0.15, 0.75].map(y => (
        <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.345, 0.025, 6, 24]} />
          <meshStandardMaterial color="#3d3a36" metalness={0.6} roughness={0.4} />
        </mesh>
      ))}
    </group>
  )
}
export function Crate() {
  return (
    <mesh castShadow receiveShadow position={[0, 0.35, 0]}>
      <boxGeometry args={[0.7, 0.7, 0.7]} />
      <meshStandardMaterial color="#8b6a3e" roughness={0.9} />
    </mesh>
  )
}
export function TableProp() {
  return (
    <group>
      <mesh castShadow receiveShadow position={[0, 0.75, 0]}>
        <boxGeometry args={[1.8, 0.1, 0.9]} />
        <meshStandardMaterial {...wood} />
      </mesh>
      {[[-0.8, -0.35], [0.8, -0.35], [-0.8, 0.35], [0.8, 0.35]].map(([x, z]) => (
        <mesh key={`${x}${z}`} castShadow position={[x, 0.36, z]}>
          <boxGeometry args={[0.09, 0.72, 0.09]} />
          <meshStandardMaterial {...wood} />
        </mesh>
      ))}
    </group>
  )
}
export function Chest() {
  return (
    <group>
      <mesh castShadow receiveShadow position={[0, 0.25, 0]}>
        <boxGeometry args={[0.8, 0.5, 0.5]} />
        <meshStandardMaterial color="#6b3f22" roughness={0.8} />
      </mesh>
      <mesh castShadow position={[0, 0.5, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.25, 0.25, 0.8, 16, 1, false, 0, Math.PI]} />
        <meshStandardMaterial color="#6b3f22" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.42, 0.26]}>
        <boxGeometry args={[0.12, 0.14, 0.03]} />
        <meshStandardMaterial color="#d9a441" metalness={0.8} roughness={0.3} />
      </mesh>
    </group>
  )
}

export function Pillar() {
  return (
    <group>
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
const Barrels = () => <>{[[-0.4, -0.2], [0.4, -0.25], [0.02, 0.42]].map(([x, z]) => <group key={x} position={[x, 0, z]}><Barrel /></group>)}</>

// objetos prontos da Biblioteca, na ordem em que aparecem (a foto de cada um está em features/library/photos)
export const PROP_KINDS: [PropKind, string][] = [['table', 'Mesa'], ['crate', 'Caixa'], ['barrel', 'Barril'], ['chest', 'Baú'], ['pillar', 'Pilar'], ['barrels', 'Barris']]
export const PROP_COMPONENTS: Record<PropKind, ComponentType> = { barrel: Barrel, crate: Crate, table: TableProp, chest: Chest, pillar: Pillar, barrels: Barrels }
