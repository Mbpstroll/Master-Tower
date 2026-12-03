// Cálculos de chão: altura do mapa num ponto e ponto do mapa sob o mouse.
import * as THREE from 'three'
import type { RefObject } from 'react'
import type { ThreeEvent } from '@react-three/fiber'

// grupo que contém o mapa (Scene.tsx)
export type MapRef = RefObject<THREE.Group | null>

const UP_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
const tmpV = new THREE.Vector3()
const ray = new THREE.Raycaster()
const DOWN = new THREE.Vector3(0, -1, 0)

// Altura do chão do mapa num ponto (raycast de cima pra baixo)
export function groundAt(mapRef: MapRef, x: number, z: number): number {
  if (!mapRef.current) return 0
  mapRef.current.updateMatrixWorld(true)
  ray.set(new THREE.Vector3(x, 100, z), DOWN)
  const hit = ray.intersectObject(mapRef.current, true).find(h => !h.object.userData.noGround)
  return hit ? hit.point.y : 0
}

export function pointOnMap(e: ThreeEvent<PointerEvent>, mapRef: MapRef): THREE.Vector3 | null {
  if (mapRef.current) {
    ray.set(e.ray.origin, e.ray.direction)
    const hit = ray.intersectObject(mapRef.current, true).find(h => !h.object.userData.noGround)
    if (hit) return hit.point.clone()
  }
  return e.ray.intersectPlane(UP_PLANE, tmpV) ? tmpV.clone() : null
}
