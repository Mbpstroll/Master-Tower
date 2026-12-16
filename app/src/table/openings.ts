// Portas e janelas das paredes (B-35 e B-55). Janela e porta simples ocupam 1 quadrado de parede; porta dupla, 2.
// A posição é o primeiro quadrado (o de menor x ou z). Tudo puro, sem tela.
// Regra que vale sempre: peça só existe em cima de parede com altura suficiente, e na dupla os 2 lados iguais (fitOpenings).
import { wallKey } from './walls'
import type { DoorLook, Opening, OpeningKind, Wall, WallEdge } from './types'

export const MIN_OPENING_H = 1.2 // parede mais baixa que isso (1,8 m) não aceita porta nem janela
export const MAX_OPENINGS = 100
export const WOOD_COLOR = '#80552f', METAL_COLOR = '#7d868e'
export const DOOR_COLORS = [WOOD_COLOR, '#4f3420', METAL_COLOR, '#8f4a3a', '#3f5c46', '#4c5a66']
// a porta de antes do B-55; janela guarda isso também, sem usar
export const PLAIN: DoorLook = { wide: false, metal: false, color: WOOD_COLOR, locked: false }

// quadrado de parede -> a parede de que ele faz parte
export const wallAt = (walls: readonly Wall[], e: WallEdge) => walls.find(w => w.d === e.d && (w.d === 'x'
  ? w.z === e.z && e.x >= w.x && e.x < w.x + w.len
  : w.x === e.x && e.z >= w.z && e.z < w.z + w.len))

const edge = ({ d, x, z }: WallEdge): WallEdge => ({ d, x, z })
const step = (e: WallEdge, n: number): WallEdge => (e.d === 'x' ? { d: 'x', x: e.x + n, z: e.z } : { d: 'z', x: e.x, z: e.z + n })
// quadrados que a peça ocupa
export const openingCells = (o: WallEdge & { wide: boolean }): WallEdge[] => (o.wide ? [edge(o), step(o, 1)] : [edge(o)])
const covers = (o: Opening, e: WallEdge) => openingCells(o).some(c => wallKey(c) === wallKey(e))
// peça que ocupa esse quadrado (qualquer um dos 2, na dupla)
export const openingAt = (list: readonly Opening[], e: WallEdge) => list.find(o => covers(o, e))

// a parede serve pra essa peça?
function wallFits(walls: readonly Wall[], o: WallEdge & { wide: boolean }): 'nowall' | 'low' | 'narrow' | null {
  const [a, b] = openingCells(o).map(c => wallAt(walls, c))
  if (!a) return 'nowall'
  if (a.h < MIN_OPENING_H) return 'low'
  return o.wide && (!b || b.h !== a.h || b.y !== a.y) ? 'narrow' : null
}

// por que a peça não pode ir pra ali (null = pode). skip = a peça que sai dali: a que está sendo trocada ou mudada de lugar
export type NoFit = 'nowall' | 'low' | 'narrow' | 'taken' | 'full'
export function cantPlace(walls: readonly Wall[], list: readonly Opening[], to: WallEdge, wide = false, skip?: WallEdge | null): NoFit | null {
  const no = wallFits(walls, { ...to, wide })
  if (no) return no
  const gone = skip ? openingAt(list, skip) : undefined
  if (openingCells({ ...to, wide }).some(c => { const o = openingAt(list, c); return o && o !== gone })) return 'taken'
  return !gone && list.length >= MAX_OPENINGS ? 'full' : null
}

// primeiro quadrado da peça pra ela ficar embaixo do mouse. Na dupla tenta os dois lados; `grab` = metade que o mouse segura
export function spotFor(walls: readonly Wall[], list: readonly Opening[], under: WallEdge, wide: boolean, skip?: WallEdge | null, grab = 0): WallEdge {
  if (!wide) return edge(under)
  const tries = [step(under, -grab), step(under, grab - 1)]
  return tries.find(t => !cantPlace(walls, list, t, true, skip)) ?? tries[0]
}

// põe uma peça; `over` = a que está ali e vai ser trocada. Porta em cima de porta muda só o visual e o cadeado
export function putOpening(walls: Wall[], list: Opening[], at: WallEdge, kind: OpeningKind, look: DoorLook, over: WallEdge | null): Opening[] {
  const { wide, metal, color, locked } = kind === 'door' ? look : PLAIN
  if (cantPlace(walls, list, at, wide, over)) return list
  const old = over ? openingAt(list, over) : undefined
  const next: Opening = { ...edge(at), kind, open: kind === 'door' && old?.kind === 'door' && old.open && !locked, wide, metal, color, locked }
  if (old && (Object.keys(next) as (keyof Opening)[]).every(k => old[k] === next[k])) return list
  return [...list.filter(o => o !== old), next]
}

export function moveOpening(walls: Wall[], list: Opening[], from: WallEdge, to: WallEdge): Opening[] {
  const o = openingAt(list, from)
  if (!o || wallKey(o) === wallKey(to) || cantPlace(walls, list, to, o.wide, from)) return list
  return list.map(it => (it === o ? { ...o, ...edge(to) } : it))
}

export function removeOpenings(list: Opening[], gone: readonly WallEdge[]): Opening[] {
  const out = new Set(gone.map(e => openingAt(list, e)))
  return list.some(o => out.has(o)) ? list.filter(o => !out.has(o)) : list
}

// abre, fecha ou destranca. Porta trancada não abre
export function setDoor(list: Opening[], at: WallEdge, change: { open: boolean } | { locked: false }): Opening[] {
  const o = openingAt(list, at)
  if (o?.kind !== 'door') return list
  if ('open' in change ? o.locked || o.open === change.open : !o.locked) return list
  return list.map(it => (it === o ? { ...o, ...change } : it))
}

// depois de mexer nas paredes: sai a peça que não cabe mais
export function fitOpenings(walls: Wall[], list: Opening[]): Opening[] {
  return list.every(o => !wallFits(walls, o)) ? list : list.filter(o => !wallFits(walls, o))
}
