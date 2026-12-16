// Névoa de guerra na tela (B-30). Pro jogador a parte coberta fica toda escura; pro mestre, só mais apagada.
// Funciona em qualquer mapa sem mexer nos materiais dele: cada área revelada é uma coluna invisível, e o estêncil
// marca os pontos da cena que estão dentro de alguma (conta pelas faces escondidas atrás da cena, que vale também com
// a câmera dentro da coluna). Depois um retângulo do tamanho da tela escurece tudo que não foi marcado.
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import type { Fog, Token } from '../table/types'

const EDGE = 0.12 // a parede fica em cima da linha: a coluna passa um pouco, pra ela não aparecer cortada no meio
const SPOT = 0.5 // token de jogador na parte coberta: aparece só o lugar em que ele está
const box = new THREE.BoxGeometry(1, 1, 1), screen = new THREE.PlaneGeometry(2, 2)
const noRay = () => null

const mark = (side: THREE.Side, zFail: THREE.StencilOp) => new THREE.MeshBasicMaterial({
  side, transparent: true, colorWrite: false, depthWrite: false, fog: false, stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilZFail: zFail,
})
const back = mark(THREE.BackSide, THREE.IncrementWrapStencilOp), front = mark(THREE.FrontSide, THREE.DecrementWrapStencilOp)

export default function FogCover({ fog, tokens, isHost }: { fog: Fog; tokens: Token[]; isHost: boolean }) {
  const a = useRef<THREE.InstancedMesh>(null), b = useRef<THREE.InstancedMesh>(null)
  const invalidate = useThree(s => s.invalidate)
  // no jogador a lista chega nova a cada ação, mesmo igual
  const sig = JSON.stringify([...fog.open.map(r => [r.x - EDGE, r.z - EDGE, r.w + EDGE * 2, r.l + EDGE * 2]),
    ...tokens.filter(t => t.kind === 'player').map(t => [t.x - SPOT, t.z - SPOT, SPOT * 2, SPOT * 2])])
  const list = useMemo(() => JSON.parse(sig) as [number, number, number, number][], [sig])
  const cap = Math.max(32, 2 ** Math.ceil(Math.log2(list.length || 1)))
  const cover = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilRef: 0,
    uniforms: { alpha: { value: isHost ? 0.62 : 1 } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform float alpha; void main() { gl_FragColor = vec4(0.03, 0.028, 0.035, alpha); }',
  }), [isHost])

  useLayoutEffect(() => {
    const mat = new THREE.Matrix4()
    for (const m of [a.current, b.current]) {
      if (!m) continue
      list.forEach(([x, z, w, l], i) => m.setMatrixAt(i, mat.makeScale(w, 300, l).setPosition(x + w / 2, 50, z + l / 2)))
      m.count = list.length
      m.instanceMatrix.needsUpdate = true
    }
    invalidate()
  }, [list, cap, invalidate])

  // depois do mapa, dos tokens e da grade; antes do que aparece por cima de tudo (área, traço, régua)
  return (
    <group key={cap}>
      <instancedMesh ref={a} args={[box, back, cap]} renderOrder={5} frustumCulled={false} raycast={noRay} />
      <instancedMesh ref={b} args={[box, front, cap]} renderOrder={6} frustumCulled={false} raycast={noRay} />
      <mesh geometry={screen} material={cover} renderOrder={7} frustumCulled={false} raycast={noRay} />
    </group>
  )
}
