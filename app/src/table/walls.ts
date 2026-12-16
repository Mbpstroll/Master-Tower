// Paredes da mesa (B-35), estilo The Sims: só em cima das linhas da grade. Tudo puro, sem tela.
// A mesa guarda trechos (uma parede reta de 12 quadrados é um item só): ocupa pouco na rede e vira um bloco só na cena.
// Pra mudar, os trechos viram pedaços de 1 quadrado, a mudança é feita neles e tudo é juntado de novo.
import type { Wall, WallSpan } from './types'

export const WALL_MAX_H = 1.6 // a mesma das paredes do mapa de exemplo (Miguel)
export const WALL_MIN_H = 0.4
export const MAX_WALL_CELLS = 600 // soma dos quadrados de parede na mesa
export const MAX_WALL_COORD = 100
export const WALL_COLORS = ['#8c8276', '#5c544b', '#7a5236', '#8f4a3a', '#d8cfbd', '#4c5a66']

type Cell = Pick<Wall, 'y' | 'h' | 'color'>
const r2 = (n: number) => Math.round(n * 100) / 100
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
export const clampWallH = (h: number) => r2(clamp(Number.isFinite(h) ? h : WALL_MAX_H, WALL_MIN_H, WALL_MAX_H))

export const wallKey = (w: Pick<Wall, 'd' | 'x' | 'z'>) => `${w.d}|${w.x}|${w.z}`

// os pedaços de 1 quadrado de um trecho
export function spanCells(s: WallSpan): WallSpan[] {
  return Array.from({ length: s.len }, (_, i) => ({ d: s.d, x: s.d === 'x' ? s.x + i : s.x, z: s.d === 'z' ? s.z + i : s.z, len: 1 }))
}

function split(walls: readonly Wall[]): Map<string, Wall> {
  const out = new Map<string, Wall>()
  for (const w of walls) for (const c of spanCells(w)) out.set(wallKey(c), { ...c, y: w.y, h: w.h, color: w.color })
  return out
}

const same = (a: Cell, b: Cell) => a.y === b.y && a.h === b.h && a.color === b.color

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
  const map = split(walls)
  let changed = false
  for (const a of add) for (const c of spanCells(a)) {
    const k = wallKey(c), next = { ...c, y: r2(a.y), h: clampWallH(a.h), color: a.color }, cur = map.get(k)
    if (cur && same(cur, next)) continue
    map.set(k, next); changed = true
  }
  return changed && map.size <= MAX_WALL_CELLS ? joinWalls(map.values()) : walls
}

export function eraseWalls(walls: Wall[], spans: readonly WallSpan[]): Wall[] {
  const map = split(walls), before = map.size
  for (const s of spans) for (const c of spanCells(s)) map.delete(wallKey(c))
  return map.size === before ? walls : joinWalls(map.values())
}

// arrasto de um cruzamento da grade até o mouse: linha reta na direção em que o mouse foi mais longe (null = menos de 1 quadrado)
export function dragToSpan(a: { x: number; z: number }, p: { x: number; z: number }): WallSpan | null {
  const lim = (n: number) => clamp(Math.round(n), -MAX_WALL_COORD, MAX_WALL_COORD)
  const d = Math.abs(p.x - a.x) >= Math.abs(p.z - a.z) ? 'x' : 'z'
  const from = d === 'x' ? a.x : a.z, to = lim(d === 'x' ? p.x : p.z)
  const len = Math.abs(to - from), start = Math.min(from, to)
  return len ? { d, x: d === 'x' ? start : a.x, z: d === 'z' ? start : a.z, len } : null
}

// Rebaixar: a parede está entre a câmera e o ponto olhado? Com folga pra entrar e pra sair, senão ela ficaria
// subindo e descendo na beirada. Parede vista de lado ou câmera quase de cima não tapam nada: continuam inteiras
type P3 = { x: number; y: number; z: number }
export function coversView(w: WallSpan, cam: P3, target: P3, wasLow: boolean): boolean {
  const ax = w.d === 'x' ? 'z' : 'x'
  const side = cam[ax] > w[ax] ? 1 : -1
  const past = (w[ax] - target[ax]) * side // quanto o ponto olhado está pra trás da parede
  const facing = Math.abs(target[ax] - cam[ax]) / (Math.hypot(cam.x - target.x, cam.y - target.y, cam.z - target.z) || 1)
  return wasLow ? past > -0.3 && facing > 0.3 : past > 0.3 && facing > 0.4
}
