// Portas e janelas das paredes (B-35, entrega B). Cada peça ocupa 1 quadrado de parede. Tudo puro, sem tela.
// Regra que vale sempre: peça só existe em cima de uma parede com altura suficiente (fitOpenings).
import { spanCells, wallKey } from './walls'
import type { Opening, OpeningKind, Wall, WallEdge } from './types'

export const MIN_OPENING_H = 1.2 // parede mais baixa que isso (1,8 m) não aceita porta nem janela
export const MAX_OPENINGS = 100

// quadrado de parede -> a parede de que ele faz parte
export const wallAt = (walls: readonly Wall[], e: WallEdge) => walls.find(w => w.d === e.d && (w.d === 'x'
  ? w.z === e.z && e.x >= w.x && e.x < w.x + w.len
  : w.x === e.x && e.z >= w.z && e.z < w.z + w.len))
export const openingAt = (list: readonly Opening[], e: WallEdge) => list.find(o => wallKey(o) === wallKey(e))

// por que a peça não pode ir pra ali (null = pode). from = de onde ela está saindo, se for mudança de lugar
export type NoFit = 'low' | 'taken' | 'full' | 'nowall'
export function cantPlace(walls: readonly Wall[], list: readonly Opening[], to: WallEdge, from?: WallEdge): NoFit | null {
  const w = wallAt(walls, to)
  if (!w) return 'nowall'
  if (w.h < MIN_OPENING_H) return 'low'
  if (from) return wallKey(from) !== wallKey(to) && openingAt(list, to) ? 'taken' : null
  return !openingAt(list, to) && list.length >= MAX_OPENINGS ? 'full' : null
}

const edge = ({ d, x, z }: WallEdge): WallEdge => ({ d, x, z })

// põe uma peça; se já tem outra ali, troca
export function putOpening(walls: Wall[], list: Opening[], at: WallEdge, kind: OpeningKind): Opening[] {
  if (cantPlace(walls, list, at) || openingAt(list, at)?.kind === kind) return list
  return [...list.filter(o => wallKey(o) !== wallKey(at)), { ...edge(at), kind, open: false }]
}

export function moveOpening(walls: Wall[], list: Opening[], from: WallEdge, to: WallEdge): Opening[] {
  if (!openingAt(list, from) || wallKey(from) === wallKey(to) || cantPlace(walls, list, to, from)) return list
  return list.map(o => (wallKey(o) === wallKey(from) ? { ...o, ...edge(to) } : o))
}

export function removeOpenings(list: Opening[], gone: readonly WallEdge[]): Opening[] {
  const keys = new Set(gone.map(wallKey))
  return list.some(o => keys.has(wallKey(o))) ? list.filter(o => !keys.has(wallKey(o))) : list
}

export function setDoor(list: Opening[], at: WallEdge, open: boolean): Opening[] {
  const o = openingAt(list, at)
  return o?.kind === 'door' && o.open !== open ? list.map(it => (it === o ? { ...o, open } : it)) : list
}

// depois de mexer nas paredes: sai a peça que ficou sem parede ou numa parede baixa demais
export function fitOpenings(walls: Wall[], list: Opening[]): Opening[] {
  if (!list.length) return list
  const ok = new Set(walls.filter(w => w.h >= MIN_OPENING_H).flatMap(w => spanCells(w).map(wallKey)))
  return list.every(o => ok.has(wallKey(o))) ? list : list.filter(o => ok.has(wallKey(o)))
}
