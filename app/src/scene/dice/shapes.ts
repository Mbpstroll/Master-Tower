// Formatos dos dados 3D (B-17): vértices e faces de cada sólido, já no tamanho de mesa dos dados.
// As faces saem em sentido anti-horário vistas de fora (é o que o cannon-es e o three esperam).
// Não depende de three nem de cannon: só números, pra servir à física e ao desenho.

export type Vec3 = [number, number, number]
export type Shape = 4 | 6 | 8 | 10 | 12 | 20 // d100 vira dois d10

export interface Solid {
  sides: Shape
  verts: Vec3[]
  faces: number[][] // índices dos vértices de cada face
  normals: Vec3[] // normal de fora de cada face
}

const PHI = (1 + Math.sqrt(5)) / 2

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a: Vec3): Vec3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k]

function signs(v: Vec3): Vec3[] {
  const out: Vec3[] = []
  for (const sx of v[0] ? [1, -1] : [1]) for (const sy of v[1] ? [1, -1] : [1]) for (const sz of v[2] ? [1, -1] : [1]) out.push([v[0] * sx, v[1] * sy, v[2] * sz])
  return out
}
const cyc = (v: Vec3): Vec3[] => [v, [v[1], v[2], v[0]], [v[2], v[0], v[1]]]

// face = vértices mais longe na direção da normal, em volta do centro, anti-horário vistos de fora
function facesFromNormals(verts: Vec3[], normals: Vec3[]): number[][] {
  return normals.map(n0 => {
    const n = norm(n0)
    const best = Math.max(...verts.map(v => dot(v, n)))
    const idx = verts.map((v, i) => [i, dot(v, n)] as const).filter(([, d]) => best - d < 1e-6).map(([i]) => i)
    return orderAround(verts, idx, n)
  })
}

function orderAround(verts: Vec3[], idx: number[], n: Vec3): number[] {
  const c = scale(idx.reduce<Vec3>((a, i) => [a[0] + verts[i][0], a[1] + verts[i][1], a[2] + verts[i][2]], [0, 0, 0]), 1 / idx.length)
  const u = norm(sub(verts[idx[0]], c)), w = cross(n, u)
  return [...idx].sort((a, b) => {
    const pa = sub(verts[a], c), pb = sub(verts[b], c)
    return Math.atan2(dot(pa, w), dot(pa, u)) - Math.atan2(dot(pb, w), dot(pb, u))
  })
}

function faceNormal(verts: Vec3[], f: number[]): Vec3 {
  return norm(cross(sub(verts[f[1]], verts[f[0]]), sub(verts[f[2]], verts[f[0]])))
}

// d10: trapezoedro pentagonal. Anel de 10 vértices alternando em cima e embaixo (altura e)
// e as duas pontas na altura h, que deixa cada pipa plana: h = e (1 + cos36°) / (1 - cos36°)
function d10(): { verts: Vec3[]; faces: number[][] } {
  const e = 0.1, c36 = Math.cos(Math.PI / 5), h = (e * (1 + c36)) / (1 - c36)
  const verts: Vec3[] = []
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5
    verts.push([Math.cos(a), i % 2 ? -e : e, Math.sin(a)])
  }
  verts.push([0, h, 0], [0, -h, 0]) // 10 = ponta de cima, 11 = de baixo
  const faces: number[][] = []
  for (let k = 0; k < 5; k++) faces.push([10, 2 * k, 2 * k + 1, (2 * k + 2) % 10])
  for (let k = 0; k < 5; k++) faces.push([11, 2 * k + 1, (2 * k + 2) % 10, (2 * k + 3) % 10])
  return { verts, faces }
}

function raw(sides: Shape): { verts: Vec3[]; faces: number[][] } {
  if (sides === 10) return d10()
  if (sides === 4) {
    const verts: Vec3[] = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]]
    return { verts, faces: facesFromNormals(verts, verts.map(v => scale(v, -1))) }
  }
  if (sides === 6) {
    const verts = signs([1, 1, 1])
    return { verts, faces: facesFromNormals(verts, [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) }
  }
  if (sides === 8) {
    const verts: Vec3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
    return { verts, faces: facesFromNormals(verts, signs([1, 1, 1])) }
  }
  const ico = cyc([0, 1, PHI]).flatMap(signs)
  const dod = [...signs([1, 1, 1]), ...cyc([0, 1 / PHI, PHI]).flatMap(signs)]
  // normais: vértices do sólido dual, girado pra casar com estes vértices
  if (sides === 12) return { verts: dod, faces: facesFromNormals(dod, cyc([0, PHI, 1]).flatMap(signs)) }
  return { verts: ico, faces: facesFromNormals(ico, [...signs([1, 1, 1]), ...cyc([0, PHI, 1 / PHI]).flatMap(signs)]) }
}

// tamanho na mesa: raio de cada dado (o d4 é um pouco maior, como na mesa de verdade)
const RADIUS: Record<Shape, number> = { 4: 0.62, 6: 0.5, 8: 0.55, 10: 0.55, 12: 0.56, 20: 0.58 }

const cache = new Map<Shape, Solid>()
export function solid(sides: Shape): Solid {
  const hit = cache.get(sides)
  if (hit) return hit
  const r = raw(sides)
  const far = Math.max(...r.verts.map(v => Math.hypot(...v)))
  const verts = r.verts.map(v => scale(v, RADIUS[sides] / far))
  // garante o sentido anti-horário visto de fora
  const faces = r.faces.map(f => {
    const n = faceNormal(verts, f)
    const c = f.reduce<Vec3>((a, i) => [a[0] + verts[i][0], a[1] + verts[i][1], a[2] + verts[i][2]], [0, 0, 0])
    return dot(n, c) < 0 ? [...f].reverse() : f
  })
  const s: Solid = { sides, verts, faces, normals: faces.map(f => faceNormal(verts, f)) }
  cache.set(sides, s)
  return s
}

// gira um vetor por um quaternion [x, y, z, w]
export function rotate(q: readonly number[], v: Vec3): Vec3 {
  const [x, y, z, w] = q
  const t: Vec3 = [2 * (y * v[2] - z * v[1]), 2 * (z * v[0] - x * v[2]), 2 * (x * v[1] - y * v[0])]
  return [v[0] + w * t[0] + (y * t[2] - z * t[1]), v[1] + w * t[1] + (z * t[0] - x * t[2]), v[2] + w * t[2] + (x * t[1] - y * t[0])]
}

// o que está pra cima depois de parar: a face (ou, no d4, o vértice) que mais aponta pro alto
export function topIndex(s: Solid, q: readonly number[]): number {
  const list = s.sides === 4 ? s.verts : s.normals
  let best = 0, bestY = -Infinity
  list.forEach((v, i) => { const y = rotate(q, v)[1]; if (y > bestY) { bestY = y; best = i } })
  return best
}
