// Chão em blocos (B-54): cada quadrado da grade pode ter um piso numa altura, em degraus. Tudo puro, sem tela.
// A mesa guarda retângulos iguais já juntados (uma plataforma de 12 x 12 é um item só), como nas paredes.
import { METERS_PER_CELL } from './grid'
import type { Floor, FloorRect } from './types'

export const FLOOR_STEP = 0.5 // um degrau = 0,75 m
export const FLOOR_MAX_H = 3 // 4,5 m
export const MAX_FLOOR_CELLS = 1600 // quadrados de chão na mesa (40 x 40)
export const MAX_FLOOR_COORD = 100
export const FLOOR_COLORS = ['#8c8276', '#5c544b', '#7a5236', '#5f7a45', '#c2a878', '#4c5a66']

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
export const clampFloorH = (h: number) => clamp(Math.round((Number.isFinite(h) ? h : 0) / FLOOR_STEP) * FLOOR_STEP, 0, FLOOR_MAX_H)
// quadrado da grade de uma coordenada
export const floorCell = (v: number) => clamp(Math.floor(v), -MAX_FLOOR_COORD, MAX_FLOOR_COORD - 1)

type Cell = Pick<Floor, 'x' | 'z' | 'h' | 'color'>
export const cellKey = (x: number, z: number) => `${x}|${z}`

export function splitCells(floors: readonly Floor[]): Map<string, Cell> {
  const out = new Map<string, Cell>()
  for (const { x, z, w, l, h, color } of floors) for (let i = 0; i < w; i++) for (let j = 0; j < l; j++) out.set(cellKey(x + i, z + j), { x: x + i, z: z + j, h, color })
  return out
}

// junta os vizinhos iguais: primeiro em fileiras, depois fileiras iguais em retângulos.
// A ordem é sempre a mesma, então mestre e jogador chegam na mesma lista
export function joinCells(cells: Iterable<Cell>): Floor[] {
  const out: Floor[] = []
  const open = new Map<string, Floor>() // retângulo que a fileira de baixo ainda pode continuar
  const close = (r: Floor) => {
    const k = `${r.x}|${r.w}|${r.h}|${r.color}`, up = open.get(k)
    if (up && up.z + up.l === r.z) up.l++
    else { open.set(k, r); out.push(r) }
  }
  let row: Floor | null = null
  for (const c of [...cells].sort((a, b) => a.z - b.z || a.x - b.x)) {
    if (row && row.z === c.z && row.x + row.w === c.x && row.h === c.h && row.color === c.color) { row.w++; continue }
    if (row) close(row)
    row = { x: c.x, z: c.z, w: 1, l: 1, h: c.h, color: c.color }
  }
  if (row) close(row)
  return out
}

export const floorCells = (floors: readonly FloorRect[]) => floors.reduce((n, f) => n + f.w * f.l, 0)

// põe chão (por cima de um que já existe, troca a altura e a cor). Passando do limite da mesa, nada muda
export function addFloors(floors: Floor[], add: readonly Floor[]): Floor[] {
  const map = splitCells(floors)
  let changed = false
  for (const [k, c] of splitCells(add)) {
    const h = clampFloorH(c.h), cur = map.get(k)
    if (cur && cur.h === h && cur.color === c.color) continue
    map.set(k, { ...c, h }); changed = true
  }
  return changed && map.size <= MAX_FLOOR_CELLS ? joinCells(map.values()) : floors
}

export function eraseFloors(floors: Floor[], rects: readonly FloorRect[]): Floor[] {
  const map = splitCells(floors), before = map.size
  for (const [k, c] of map) if (rects.some(r => c.x >= r.x && c.x < r.x + r.w && c.z >= r.z && c.z < r.z + r.l)) map.delete(k)
  return map.size === before ? floors : joinCells(map.values())
}

// altura do chão de cada quadrado que tem chão (chave: cellKey)
export const floorHeights = (floors: readonly Floor[]) => new Map([...splitCells(floors)].map(([k, c]) => [k, c.h]))

// retângulo de um quadrado até outro, os dois inclusive
export const rectBetween = (a: { x: number; z: number }, b: { x: number; z: number }): FloorRect =>
  ({ x: Math.min(a.x, b.x), z: Math.min(a.z, b.z), w: Math.abs(a.x - b.x) + 1, l: Math.abs(a.z - b.z) + 1 })

const fmtM = (n: number) => (n * METERS_PER_CELL).toLocaleString('pt-BR', { maximumFractionDigits: 2 })
export const floorHeightText = (h: number) => (h ? `${fmtM(h)} m` : 'Rente')
export const rectText = (r: FloorRect) => `${r.w} × ${r.l} q · ${fmtM(r.w)} × ${fmtM(r.l)} m`
