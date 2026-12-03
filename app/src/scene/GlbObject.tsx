// Modelo .glb normalizado: cabe em "fit" unidades, centralizado e com a base no chão
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useGlb } from '../assets/loadGlb'
import type { AssetRef } from '../table/types'

interface Props {
  src: AssetRef | undefined
  fit: number
  onReady?: () => void
  onError?: (e: unknown) => void
}

export default function GlbObject({ src, fit, onReady, onError }: Props) {
  const { scene, error } = useGlb(src)
  const obj = useMemo(() => {
    if (!scene) return null
    const sc = scene.clone(true)
    const box = new THREE.Box3().setFromObject(sc)
    const size = box.getSize(new THREE.Vector3())
    const k = fit / Math.max(size.x, size.y, size.z, 0.0001)
    sc.scale.setScalar(k)
    box.setFromObject(sc)
    const c = box.getCenter(new THREE.Vector3())
    sc.position.set(-c.x, -box.min.y, -c.z)
    sc.traverse(o => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true } })
    return sc
  }, [scene, fit])
  useEffect(() => { if (obj) onReady?.() }, [obj, onReady])
  useEffect(() => { if (error) onError?.(error) }, [error, onError])
  if (!obj) return fit < 4 ? (
    <mesh position={[0, 0.4, 0]}><boxGeometry args={[0.6, 0.8, 0.6]} /><meshBasicMaterial color={error ? '#d0473f' : '#f2c14e'} wireframe /></mesh>
  ) : null
  return <primitive object={obj} />
}
