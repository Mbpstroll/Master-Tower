// Token: base colorida + retrato em pé que sempre olha pra câmera
import { useEffect, useState } from 'react'
import { Billboard } from '@react-three/drei'
import * as THREE from 'three'
import Draggable, { type DragProps } from './Draggable'
import SelectRing from './SelectRing'
import { composePortrait, loadImage } from '../assets/textures'
import { fileUrl } from '../assets/src'
import type { Token as TokenData } from '../table/types'

function usePortrait(t: TokenData) {
  const [tex, setTex] = useState(() => composePortrait(null, t.color, t.name))
  useEffect(() => {
    let alive = true
    const build = async () => {
      const img = t.img ? await fileUrl(t.img).then(loadImage).catch(() => null) : null
      if (alive) setTex(old => { old?.dispose(); return composePortrait(img, t.color, t.name) })
    }
    build()
    return () => { alive = false }
  }, [t.img, t.color, t.name])
  return tex
}

interface Props extends DragProps {
  t: TokenData
  selected: boolean
  turn: boolean // é a vez dele no combate (B-16)
}

export default function Token({ t, selected, turn, ...dragProps }: Props) {
  const tex = usePortrait(t)
  return (
    <Draggable item={t} {...dragProps}>
      <mesh castShadow receiveShadow position={[0, 0.05, 0]}>
        <cylinderGeometry args={[0.42, 0.46, 0.1, 40]} />
        <meshStandardMaterial color={t.color} roughness={0.5} metalness={0.2} />
      </mesh>
      <Billboard lockX lockZ position={[0, 0.78, 0]}>
        <mesh castShadow>
          <planeGeometry args={[0.8, 1.05]} />
          <meshStandardMaterial map={tex} side={THREE.DoubleSide} roughness={0.8} />
        </mesh>
      </Billboard>
      {selected && <SelectRing />}
      {turn && <SelectRing r={0.7} color="#78dcff" />}
    </Draggable>
  )
}
