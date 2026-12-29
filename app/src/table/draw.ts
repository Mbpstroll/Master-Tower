// Contas do desenho (B-28) e da área de efeito (B-29). Tudo puro, sem tela.
// Coordenadas da mesa: 1 unidade = 1 quadrado; o chão é o plano x/z.
import { METERS_PER_CELL } from './grid'
import type { Area, AreaShape, Pos } from './types'

const r2 = (n: number) => Math.round(n * 100) / 100

// ---- traço ----
// distância de um ponto a um segmento, no chão (x/z)
function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az
  const len2 = dx * dx + dz * dz
  const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2)) : 0
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz))
}

// Ramer-Douglas-Peucker: tira pontos que quase não mudam a forma
function rdp(pts: Pos[], tol: number): Pos[] {
  if (pts.length < 3) return pts
  const keep = new Uint8Array(pts.length)
  keep[0] = keep[pts.length - 1] = 1
  const stack: [number, number][] = [[0, pts.length - 1]]
  while (stack.length) {
    const [i, j] = stack.pop()!
    let best = -1, far = tol
    for (let k = i + 1; k < j; k++) {
      const d = segDist(pts[k].x, pts[k].z, pts[i].x, pts[i].z, pts[j].x, pts[j].z)
      if (d > far) { far = d; best = k }
    }
    if (best >= 0) { keep[best] = 1; stack.push([i, best], [best, j]) }
  }
  return pts.filter((_, k) => keep[k])
}

// simplifica ao soltar: mesma forma, no máximo maxPts pontos (aumenta a tolerância até caber)
export function simplifyStroke(pts: Pos[], maxPts: number): number[] {
  let tol = 0.03
  let out = rdp(pts, tol)
  while (out.length > maxPts) { tol *= 1.6; out = rdp(pts, tol) }
  return out.flatMap(p => [r2(p.x), r2(p.y), r2(p.z)])
}

// distância de um ponto ao traço (borracha)
export function strokeDist(pts: number[], p: { x: number; z: number }): number {
  let best = Infinity
  for (let i = 0; i + 5 < pts.length; i += 3) best = Math.min(best, segDist(p.x, p.z, pts[i], pts[i + 2], pts[i + 3], pts[i + 5]))
  if (pts.length === 3) best = Math.hypot(p.x - pts[0], p.z - pts[2])
  return best
}

// ---- área ----
export const SHAPE_NAMES: Record<AreaShape, string> = { circle: 'Círculo', cone: 'Cone', line: 'Linha' }
export const CONE_PRESETS = [30, 53, 60, 90] as const
export const LINE_WIDTH = 1 // linha tem 1 quadrado de largura

const fmtM = (m: number) => m.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
// "Círculo 4 q · 6 m" (raio), "Cone 53° · 6 q · 9 m", "Linha 6 q · 9 m"
export function areaLabel(a: Pick<Area, 'shape' | 'size' | 'angle'>): string {
  const len = `${a.size} q · ${fmtM(a.size * METERS_PER_CELL)} m`
  return a.shape === 'cone' ? `Cone ${a.angle}° · ${len}` : `${SHAPE_NAMES[a.shape]} ${len}`
}

// por extenso, pra faixa do que está selecionado: "Círculo de 3 quadrados, 4,5 m"
export function areaName(a: Pick<Area, 'shape' | 'size' | 'angle'>): string {
  return `${SHAPE_NAMES[a.shape]}${a.shape === 'cone' ? ` ${a.angle}°` : ''} de ${fmtM(a.size)} quadrado${a.size === 1 ? '' : 's'}, ${fmtM(a.size * METERS_PER_CELL)} m`
}

// contorno da área no chão (x, z), sempre convexo: dá pra preencher em leque
export function areaPolygon(a: Pick<Area, 'shape' | 'o' | 'dir' | 'size' | 'angle'>): [number, number][] {
  const { o, dir, size } = a
  const at = (ang: number, r: number): [number, number] => [o.x + Math.cos(ang) * r, o.z + Math.sin(ang) * r]
  if (a.shape === 'circle') return Array.from({ length: 48 }, (_, i) => at((i / 48) * Math.PI * 2, size))
  if (a.shape === 'cone') {
    const half = (a.angle * Math.PI) / 360, n = Math.max(6, Math.round(a.angle / 6))
    return [[o.x, o.z], ...Array.from({ length: n + 1 }, (_, i) => at(dir - half + (2 * half * i) / n, size))]
  }
  const ux = Math.cos(dir), uz = Math.sin(dir), w = LINE_WIDTH / 2
  return [[o.x - uz * w, o.z + ux * w], [o.x + ux * size - uz * w, o.z + uz * size + ux * w],
    [o.x + ux * size + uz * w, o.z + uz * size - ux * w], [o.x + uz * w, o.z - ux * w]]
}

// o ponto (no chão) está dentro da área? (clicar pra selecionar no Selecionar)
export function areaContains(a: Pick<Area, 'shape' | 'o' | 'dir' | 'size' | 'angle'>, p: { x: number; z: number }): boolean {
  const dx = p.x - a.o.x, dz = p.z - a.o.z, d = Math.hypot(dx, dz)
  if (a.shape === 'circle') return d <= a.size
  if (a.shape === 'cone') {
    if (d > a.size) return false
    if (d < 1e-6) return true
    const diff = Math.abs(Math.atan2(Math.sin(Math.atan2(dz, dx) - a.dir), Math.cos(Math.atan2(dz, dx) - a.dir)))
    return diff <= (a.angle * Math.PI) / 360
  }
  const ux = Math.cos(a.dir), uz = Math.sin(a.dir)
  const along = dx * ux + dz * uz, across = -dx * uz + dz * ux
  return along >= 0 && along <= a.size && Math.abs(across) <= LINE_WIDTH / 2
}

// área a partir do arrasto: direção e tamanho (em quadrados inteiros, de 1 ao máximo)
export function dragToArea(o: Pos, p: { x: number; z: number }, maxSize: number) {
  const dx = p.x - o.x, dz = p.z - o.z
  return { dir: r2(Math.atan2(dz, dx)), size: Math.max(1, Math.min(maxSize, Math.round(Math.hypot(dx, dz)))), len: Math.hypot(dx, dz) }
}
