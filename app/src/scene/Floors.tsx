// Chão em blocos (B-54). Leve como as paredes: um InstancedMesh só, mais um desenho de linhas pra grade de cima.
// Fica dentro do mapRef (Scene.tsx): token, régua, desenho e área acham a altura dele do mesmo jeito que a do mapa.
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import type { Floor, FloorRect } from '../table/types'

const FLAT = 0.016 // piso rente: acima do chão e do tapete do mapa, embaixo da grade (0,02)
const box = new THREE.BoxGeometry(1, 1, 1)
const noRay = () => null

function Floors({ floors, showGrid }: { floors: Floor[]; showGrid: boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const invalidate = useThree(s => s.invalidate)
  // no jogador a lista chega nova a cada ação da mesa, mesmo igual: só refaz se o conteúdo mudou
  const sig = JSON.stringify(floors)
  const list = useMemo(() => JSON.parse(sig) as Floor[], [sig])
  const cap = Math.max(32, 2 ** Math.ceil(Math.log2(list.length || 1)))

  useLayoutEffect(() => {
    const m = mesh.current
    if (!m) return
    const mat = new THREE.Matrix4(), c = new THREE.Color()
    list.forEach((f, i) => {
      const h = Math.max(f.h, FLAT)
      m.setMatrixAt(i, mat.makeScale(f.w, h, f.l).setPosition(f.x + f.w / 2, h / 2, f.z + f.l / 2))
      m.setColorAt(i, c.set(f.color))
    })
    m.count = list.length
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    invalidate()
  }, [list, cap, invalidate])

  // conta direta com as caixas: a altura sai exata e não escapa nada na emenda de dois triângulos
  const raycast = useCallback((r: THREE.Raycaster, hits: THREE.Intersection[]) => {
    const b = new THREE.Box3()
    for (const f of list) {
      b.min.set(f.x, 0, f.z); b.max.set(f.x + f.w, f.h, f.z + f.l)
      const point = r.ray.intersectBox(b, new THREE.Vector3())
      if (!point || !mesh.current) continue
      const distance = point.distanceTo(r.ray.origin)
      // na lateral, entra um fio: o ponto conta como deste bloco, não do quadrado vizinho
      if (f.h - point.y > 1e-6) point.addScaledVector(r.ray.direction, 1e-3)
      hits.push({ distance, point, object: mesh.current })
    }
  }, [list])

  // a grade da mesa fica no nível zero; em cima de cada bloco vai a dele
  const lines = useMemo(() => {
    const v: number[] = []
    for (const f of list) {
      if (!f.h) continue
      const y = f.h + 0.01, x1 = f.x + f.w, z1 = f.z + f.l
      for (let x = f.x; x <= x1; x++) v.push(x, y, f.z, x, y, z1)
      for (let z = f.z; z <= z1; z++) v.push(f.x, y, z, x1, y, z)
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  }, [list])
  useEffect(() => () => lines.dispose(), [lines])

  if (!list.length) return null
  return (
    <>
      <instancedMesh key={cap} ref={mesh} args={[box, undefined, cap]} castShadow receiveShadow frustumCulled={false} raycast={raycast}>
        <meshStandardMaterial roughness={0.95} />
      </instancedMesh>
      {showGrid && <lineSegments geometry={lines} raycast={noRay} frustumCulled={false}><lineBasicMaterial color="#b8a47c" transparent opacity={0.45} /></lineSegments>}
    </>
  )
}

// o que está sendo puxado agora (só o mestre vê). Por cima de tudo: um bloco mais baixo apareceria dentro do que já existe
export interface FloorGhost { rect: FloorRect; h: number; color: string; label: string }
export function FloorPreview({ g: { rect: r, h, color, label } }: { g: FloorGhost }) {
  const t = Math.max(h, 0.04), x = r.x + r.w / 2, z = r.z + r.l / 2
  return (
    <group>
      <mesh geometry={box} raycast={noRay} renderOrder={10} position={[x, t / 2, z]} scale={[r.w, t, r.l]}>
        <meshStandardMaterial color={color} transparent opacity={0.6} depthTest={false} roughness={0.95} />
      </mesh>
      {label && (
        <Html position={[x, t + 0.4, z]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div className="ruler-label floor-label">{label}</div>
        </Html>
      )}
    </group>
  )
}

// memo: só redesenha quando as props mudam (a mesa redesenha a cada movimento de token)
export default memo(Floors)
