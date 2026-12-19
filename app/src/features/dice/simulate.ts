// Física dos dados 3D (B-17). O resultado já vem sorteado pelo mestre: aqui a queda é simulada inteira
// de uma vez (antes de aparecer na tela), e depois a numeração do dado é trocada pra que a face
// que ficou pra cima mostre o número sorteado. A tela só toca a gravação (track).
import * as CANNON from 'cannon-es'
import { solid, topIndex, type Shape } from './shapes'
import type { DieResult } from '../../table/types'

export const STEP = 1 / 60
export const MAX_STEPS = 300 // 5 s de queda no máximo; se não parar até aí, para onde estiver
export const MAX_3D = 20 // dados físicos por rolagem (o d100 conta 2); o resto aparece só no chat

export interface DieSpec {
  shape: Shape
  labels: string[] // número escrito em cada face (no d4, em cada vértice)
  target: string // número que tem que ficar pra cima
}

export interface DieTrack {
  spec: DieSpec
  labels: string[] // numeração final, já trocada
  frames: Float32Array // x, y, z, qx, qy, qz, qw por passo
}

export interface DieHit { step: number; die: number; v: number } // batida: passo, qual dado e força (velocidade do impacto)
export interface Simulation { dice: DieTrack[]; steps: number; settled: boolean; hits: DieHit[] }

export const MAX_HITS = 24 // batidas com som por rolagem: com muitos dados, as mais fracas saem
const MIN_HIT = 0.8 // impacto mais fraco que isso não faz som (dado só encostando)

const range = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i))

// cada resultado vira um ou dois dados físicos (d100 = dezena + unidade, 100 sai como 00 + 0)
export function specsFor(results: readonly DieResult[]): DieSpec[] {
  const out: DieSpec[] = []
  for (const r of results) {
    if (r.s === 100) {
      const tens = Math.floor((r.v % 100) / 10) * 10, units = r.v % 10
      out.push({ shape: 10, labels: range(10, i => String(i * 10).padStart(2, '0')), target: String(tens).padStart(2, '0') })
      out.push({ shape: 10, labels: range(10, i => String(i)), target: String(units) })
    } else {
      out.push({ shape: r.s, labels: range(r.s, i => String(i + 1)), target: String(r.v) })
    }
  }
  return out.slice(0, MAX_3D)
}

// troca o número da face de cima com o da face que tinha o número sorteado
export function relabel(labels: readonly string[], top: number, target: string): string[] {
  const out = [...labels], j = out.indexOf(target)
  if (j < 0 || j === top) return out
  const keep = out[top]
  out[top] = out[j]
  out[j] = keep
  return out
}

// sorteio só da animação (posição e giro do arremesso), a partir do id da rolagem
function seeded(seed: string): () => number {
  let h = 1779033703 ^ seed.length
  for (const ch of seed) { h = Math.imul(h ^ ch.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19) }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
}

const bodyShapes = new Map<Shape, CANNON.ConvexPolyhedron>()
function convex(shape: Shape): CANNON.ConvexPolyhedron {
  let c = bodyShapes.get(shape)
  if (!c) {
    const s = solid(shape)
    c = new CANNON.ConvexPolyhedron({ vertices: s.verts.map(v => new CANNON.Vec3(...v)), faces: s.faces })
    bodyShapes.set(shape, c)
  }
  return c
}

// halfW/halfD: meia largura e meia profundidade da bandeja invisível (o meio da tela)
export function simulate(specs: readonly DieSpec[], seed: string, halfW: number, halfD: number): Simulation {
  const rnd = seeded(seed)
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -32, 0), allowSleep: true })
  world.broadphase = new CANNON.SAPBroadphase(world)
  const dieMat = new CANNON.Material('die'), floorMat = new CANNON.Material('floor')
  world.addContactMaterial(new CANNON.ContactMaterial(dieMat, floorMat, { friction: 0.35, restitution: 0.35 }))
  world.addContactMaterial(new CANNON.ContactMaterial(dieMat, dieMat, { friction: 0.2, restitution: 0.3 }))

  // chão e 4 paredes
  const wall = (pos: [number, number, number], axis: [number, number, number], ang: number) => {
    const b = new CANNON.Body({ mass: 0, material: floorMat, shape: new CANNON.Plane() })
    b.position.set(...pos)
    b.quaternion.setFromAxisAngle(new CANNON.Vec3(...axis), ang)
    world.addBody(b)
  }
  wall([0, 0, 0], [1, 0, 0], -Math.PI / 2)
  wall([-halfW, 0, 0], [0, 1, 0], Math.PI / 2)
  wall([halfW, 0, 0], [0, 1, 0], -Math.PI / 2)
  wall([0, 0, -halfD], [0, 1, 0], 0)
  wall([0, 0, halfD], [0, 1, 0], Math.PI)

  const hits: DieHit[] = [], lastHit: (DieHit | undefined)[] = []
  let steps = 0, settled = false

  // os dados entram por um dos lados, em fila, e são jogados pro meio girando
  const fromLeft = rnd() < 0.5
  const bodies = specs.map((spec, i) => {
    const b = new CANNON.Body({ mass: 1, material: dieMat, shape: convex(spec.shape), linearDamping: 0.1, angularDamping: 0.1, sleepSpeedLimit: 0.15, sleepTimeLimit: 0.25 })
    const row = (i % 5) - 2, col = Math.floor(i / 5)
    const side = fromLeft ? -1 : 1
    const gap = Math.min(1.1, Math.max(0.3, (halfD - 0.7) / 2)) // fileiras cabem entre as paredes
    b.position.set(side * Math.max(-halfW + 0.7, halfW - 0.8 - col * 1.1), 2 + rnd() * 1.5 + col * 0.6, row * gap + (rnd() - 0.5) * 0.2)
    b.quaternion.setFromEuler(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28)
    b.velocity.set(-side * (5 + rnd() * 4), 1 + rnd() * 2, (rnd() - 0.5) * 4)
    b.angularVelocity.set((rnd() - 0.5) * 30, (rnd() - 0.5) * 30, (rnd() - 0.5) * 30)
    world.addBody(b)
    // só dispara no primeiro contato de cada par (dado parado encostado não repete)
    b.addEventListener('collide', (e: { contact: CANNON.ContactEquation }) => {
      const v = Math.abs(e.contact.getImpactVelocityAlongNormal())
      const prev = lastHit[i]
      if (v < MIN_HIT || (prev && steps - prev.step < 3 && prev.v >= v)) return // mesma batida tocando dois lugares de uma vez
      if (prev && steps - prev.step < 3) { prev.v = v; return }
      lastHit[i] = { step: steps, die: i, v }
      hits.push(lastHit[i])
    })
    return b
  })

  const frames = specs.map(() => new Float32Array(MAX_STEPS * 7))
  while (steps < MAX_STEPS) {
    world.step(STEP)
    bodies.forEach((b, i) => {
      const f = frames[i], o = steps * 7
      f[o] = b.position.x; f[o + 1] = b.position.y; f[o + 2] = b.position.z
      f[o + 3] = b.quaternion.x; f[o + 4] = b.quaternion.y; f[o + 5] = b.quaternion.z; f[o + 6] = b.quaternion.w
    })
    // parado = nenhum dado andou nem girou quase nada no último quarto de segundo
    // (o sono do cannon demora com dado encostado, que treme sem sair do lugar)
    steps++
    if (steps > 30 && bodies.every((b, i) => b.sleepState === CANNON.Body.SLEEPING || drift(frames[i], steps - 1, 15) < 0.02)) { settled = true; break }
  }

  const dice = specs.map((spec, i) => {
    const f = frames[i], o = (steps - 1) * 7
    const top = topIndex(solid(spec.shape), [f[o + 3], f[o + 4], f[o + 5], f[o + 6]])
    return { spec, labels: relabel(spec.labels, top, spec.target), frames: f.slice(0, steps * 7) }
  })
  const loud = hits.toSorted((a, b) => b.v - a.v).slice(0, MAX_HITS).toSorted((a, b) => a.step - b.step)
  return { dice, steps, settled, hits: loud }
}

// quanto um dado andou e girou entre o passo "back" passos atrás e o passo "step"
function drift(f: Float32Array, step: number, back: number): number {
  const o = step * 7, p = (step - back) * 7
  let d = 0
  for (let k = 0; k < 7; k++) d = Math.max(d, Math.abs(f[o + k] - f[p + k]))
  return d
}

// número que está pra cima num quadro (pros testes e pra conferir a troca)
export function readTop(d: DieTrack, step: number): string {
  const o = step * 7, f = d.frames
  return d.labels[topIndex(solid(d.spec.shape), [f[o + 3], f[o + 4], f[o + 5], f[o + 6]])]
}
