// Paredes da mesa (B-35), estilo The Sims: só em cima das linhas da grade. Tudo puro, sem tela.
// A mesa guarda trechos (uma parede reta de 12 quadrados é um item só): ocupa pouco na rede e vira um bloco só na cena.
// Pra mudar, os trechos viram pedaços de 1 quadrado, a mudança é feita neles e tudo é juntado de novo.
import { cellKey, floorHeights } from './floors'
import type { Floor, Wall, WallSpan } from './types'

export const WALL_MAX_H = 1.6 // a mesma das paredes do mapa de exemplo (Miguel)
export const WALL_MIN_H = 0.4
export const MAX_WALL_CELLS = 600 // soma dos quadrados de parede na mesa
export const MAX_WALL_COORD = 100
export const WALL_COLORS = ['#8c8276', '#5c544b', '#7a5236', '#8f4a3a', '#d8cfbd', '#4c5a66']

type Cell = Pick<Wall, 'y' | 'h' | 'color' | 'foot'>
const r2 = (n: number) => Math.round(n * 100) / 100
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
export const clampWallH = (h: number) => r2(clamp(Number.isFinite(h) ? h : WALL_MAX_H, WALL_MIN_H, WALL_MAX_H))

export const wallKey = (w: Pick<Wall, 'd' | 'x' | 'z'>) => `${w.d}|${w.x}|${w.z}`

// os pedaços de 1 quadrado de um trecho
export function spanCells(s: WallSpan): WallSpan[] {
  return Array.from({ length: s.len }, (_, i) => ({ d: s.d, x: s.d === 'x' ? s.x + i : s.x, z: s.d === 'z' ? s.z + i : s.z, len: 1 }))
}

export function splitWalls(walls: readonly Wall[]): Map<string, Wall> {
  const out = new Map<string, Wall>()
  for (const w of walls) for (const c of spanCells(w)) out.set(wallKey(c), { ...c, y: w.y, h: w.h, color: w.color, ...(w.foot ? { foot: w.foot } : {}) })
  return out
}

const same = (a: Cell, b: Cell) => a.y === b.y && a.h === b.h && a.color === b.color && a.foot === b.foot

// junta pedaços vizinhos iguais na mesma linha. A ordem é sempre a mesma, então mestre e jogador chegam na mesma lista
export function joinWalls(cells: Iterable<Wall>): Wall[] {
  const line = (w: Wall) => (w.d === 'x' ? w.z : w.x), at = (w: Wall) => (w.d === 'x' ? w.x : w.z)
  const sorted = [...cells].sort((a, b) => (a.d === b.d ? line(a) - line(b) || at(a) - at(b) : a.d === 'x' ? -1 : 1))
  const out: Wall[] = []
  for (const c of sorted) {
    const p = out[out.length - 1]
    if (p && p.d === c.d && line(p) === line(c) && at(p) + p.len === at(c) && same(p, c)) p.len += c.len
    else out.push({ ...c })
  }
  return out
}

export const wallCells = (walls: readonly WallSpan[]) => walls.reduce((n, w) => n + w.len, 0)

// põe (ou troca a cor e a altura de) paredes. Passando do limite da mesa, nada muda
export function addWalls(walls: Wall[], add: readonly Wall[]): Wall[] {
  const map = splitWalls(walls)
  let changed = false
  for (const a of add) for (const c of spanCells(a)) {
    const k = wallKey(c), next = { ...c, y: r2(a.y), h: clampWallH(a.h), color: a.color }, cur = map.get(k)
    if (cur && same(cur, next)) continue
    map.set(k, next); changed = true
  }
  return changed && map.size <= MAX_WALL_CELLS ? joinWalls(map.values()) : walls
}

export function eraseWalls(walls: Wall[], spans: readonly WallSpan[]): Wall[] {
  const map = splitWalls(walls), before = map.size
  for (const s of spans) for (const c of spanCells(s)) map.delete(wallKey(c))
  return map.size === before ? walls : joinWalls(map.values())
}

// as paredes como elas aparecem: em cima do bloco de chão mais alto dos dois lados (B-54).
// A mesa guarda só a altura do mapa, então tirar o chão devolve a parede pro lugar
export function raiseWalls(walls: Wall[], floors: readonly Floor[]): Wall[] {
  if (!floors.length || !walls.length) return walls
  const at = floorHeights(floors)
  return joinWalls([...splitWalls(walls).values()].map(c => {
    // os dois quadrados do lado da parede, i quadrados adiante na linha dela
    const sides = (i: number) => (c.d === 'x' ? [[c.x + i, c.z], [c.x + i, c.z - 1]] : [[c.x, c.z + i], [c.x - 1, c.z + i]]).map(([x, z]) => Math.max(c.y, at.get(cellKey(x, z)) ?? -Infinity))
    const y = Math.max(...sides(0))
    // o pé vai até o mais baixo, contando o quadrado antes e o depois: senão sobra um vão onde o chão muda de altura
    return { ...c, y, foot: Math.max(c.foot ?? 0, r2(y - Math.min(...sides(-1), ...sides(0), ...sides(1)))) }
  }))
}

// arrasto de um cruzamento da grade até o mouse: linha reta na direção em que o mouse foi mais longe (null = menos de 1 quadrado)
export function dragToSpan(a: { x: number; z: number }, p: { x: number; z: number }): WallSpan | null {
  const lim = (n: number) => clamp(Math.round(n), -MAX_WALL_COORD, MAX_WALL_COORD)
  const d = Math.abs(p.x - a.x) >= Math.abs(p.z - a.z) ? 'x' : 'z'
  const from = d === 'x' ? a.x : a.z, to = lim(d === 'x' ? p.x : p.z)
  const len = Math.abs(to - from), start = Math.min(from, to)
  return len ? { d, x: d === 'x' ? start : a.x, z: d === 'z' ? start : a.z, len } : null
}

// ---- visualização "baixas de perto" ----
// pra cada trecho, se tem sala de cada lado da linha: [lado negativo, lado positivo].
// Um quadrado é de sala se tem parede em pelo menos 3 das 4 direções (um vão ou um lado aberto ainda conta)
export function roomSides(walls: readonly Wall[]): [boolean, boolean][] {
  const cols = new Map<number, [number, number]>(), rows = new Map<number, [number, number]>() // [primeira, última] parede que cruza a coluna ou a fileira
  for (const c of walls.flatMap(spanCells)) {
    const [map, k, v] = c.d === 'x' ? [cols, c.x, c.z] : [rows, c.z, c.x]
    const r = map.get(k)
    map.set(k, r ? [Math.min(r[0], v), Math.max(r[1], v)] : [v, v])
  }
  const isRoom = (x: number, z: number) => {
    const c = cols.get(x), r = rows.get(z)
    return [!!c && c[0] <= z, !!c && c[1] > z, !!r && r[0] <= x, !!r && r[1] > x].filter(Boolean).length >= 3
  }
  return walls.map(w => {
    const cells = spanCells(w)
    return [cells.some(c => (c.d === 'x' ? isRoom(c.x, c.z - 1) : isRoom(c.x - 1, c.z))), cells.some(c => isRoom(c.x, c.z))]
  })
}

const NEAR = 16, FAR = 18 // distância da câmera (em quadrados) pra abaixar e pra levantar
// De perto a parede abaixa, de frente ou de lado. Ficam de pé: a do fundo e as laterais da sala em que se está olhando
// (a sala está do lado de cá da parede e atrás dela não tem sala), e todas quando se olha quase de cima.
// wasLow dá uma folga, senão ela ficaria subindo e descendo na beirada
type P3 = { x: number; y: number; z: number }
export function lowersNear(w: Wall, [neg, pos]: [boolean, boolean], cam: P3, target: P3, wasLow: boolean): boolean {
  const dist = Math.hypot(cam.x - target.x, cam.y - target.y, cam.z - target.z) || 1
  if ((cam.y - target.y) / dist > (wasLow ? 0.95 : 0.92)) return false
  const ax = w.d === 'x' ? 'z' : 'x', look = target[ax] - cam[ax], off = cam[ax] - w[ax]
  // de frente vale a direção do olhar (passar por cima dela com o zoom não levanta de volta); de lado, em que lado
  // a câmera está. Bem em cima da linha (menos de 1 quadrado) conta como do lado da sala
  const side = Math.abs(look) / dist >= (wasLow ? 0.3 : 0.4) ? -look : Math.abs(off) < 1 ? 0 : off
  const here = side > 0 ? pos : side < 0 ? neg : pos || neg
  const behind = side > 0 ? neg : side < 0 ? pos : pos && neg
  if (here && !behind) return false
  const dx = cam.x - clamp(cam.x, w.x, w.d === 'x' ? w.x + w.len : w.x), dz = cam.z - clamp(cam.z, w.z, w.d === 'z' ? w.z + w.len : w.z)
  return Math.hypot(dx, cam.y - w.y, dz) < (wasLow ? FAR : NEAR)
}
