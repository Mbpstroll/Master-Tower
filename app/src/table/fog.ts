// Névoa de guerra (B-30). A mesa guarda só o que foi revelado (retângulos da grade); o resto todo está coberto.
// A névoa é igual pra todos os jogadores. playerView é a mesa como um jogador pode receber: é dela que sai
// tudo que vai pela rede, então nada coberto chega no computador dele. Tudo puro, sem tela.
import { applyAction } from './actions'
import { cellKey, floorCells, joinCells, splitCells } from './floors'
import { openingCells } from './openings'
import { joinWalls, raiseWalls, splitWalls, wallKey } from './walls'
import type { Action, ActionType, Floor, FloorRect, Fog, Pos, TableAsset, TableState, Token } from './types'

export const NO_FOG: Fog = { on: false, open: [] }
export const MAX_FOG_CELLS = 10000 // quadrados revelados (100 x 100)
export const HIDDEN_TURN = '?' // a vez é de um inimigo coberto: o jogador sabe que não é a dele, mas não de quem é

// usa as mesmas contas do chão, com tudo na mesma altura e cor
const asFloor = (r: FloorRect): Floor => ({ x: r.x, z: r.z, w: r.w, l: r.l, h: 0, color: '' })
const openCells = (open: readonly FloorRect[]) => splitCells(open.map(asFloor))

// revela (open) ou cobre um retângulo. Passando do limite, nada muda
export function setFogArea(fog: Fog, rect: FloorRect, open: boolean): Fog {
  const map = openCells(fog.open), before = map.size
  for (const [k, c] of splitCells([asFloor(rect)])) { if (open) map.set(k, c); else map.delete(k) }
  if (map.size === before || map.size > MAX_FOG_CELLS) return fog
  return { ...fog, open: joinCells(map.values()).map(({ x, z, w, l }) => ({ x, z, w, l })) }
}

// o ponto está à vista dos jogadores?
export const isOpen = (fog: Fog, p: { x: number; z: number }) =>
  !fog.on || fog.open.some(r => p.x >= r.x && p.x < r.x + r.w && p.z >= r.z && p.z < r.z + r.l)

// token de jogador nunca some (senão a pessoa perde o próprio personagem); inimigo some no quadrado coberto
export const tokenShown = (fog: Fog, t: Pick<Token, 'kind' | 'x' | 'z'>) => t.kind === 'player' || isOpen(fog, t)
// objeto pode ficar em cima de uma linha: aparece se algum canto dele está à vista
export const assetShown = (fog: Fog, a: Pick<TableAsset, 'x' | 'z'>) =>
  [-0.45, 0.45].some(i => [-0.45, 0.45].some(j => isOpen(fog, { x: a.x + i, z: a.z + j })))

const cache = new WeakMap<TableState, TableState>() // a mesma mesa é consultada a cada movimento do mouse num arrasto

export function playerView(s: TableState): TableState {
  if (!s.fog.on) return s
  const hit = cache.get(s)
  if (hit) return hit
  const open = openCells(s.fog.open), seen = (x: number, z: number) => open.has(cellKey(x, z))
  const tokens = s.tokens.filter(t => tokenShown(s.fog, t)), ids = new Set(tokens.map(t => t.id))

  // parede aparece se dá pra ver um dos lados. Vai já erguida: o bloco que segura ela pode estar coberto
  const cells = splitWalls(raiseWalls(s.walls, s.floors))
  const shown = new Set([...cells].filter(([, c]) => seen(c.x, c.z) || (c.d === 'x' ? seen(c.x, c.z - 1) : seen(c.x - 1, c.z))).map(([k]) => k))
  const openings = s.openings.filter(o => openingCells(o).some(c => shown.has(wallKey(c))))
  for (const o of openings) for (const c of openingCells(o)) shown.add(wallKey(c)) // porta dupla vai inteira

  const view: TableState = {
    ...s, tokens, openings,
    assets: s.assets.filter(a => assetShown(s.fog, a)),
    floors: joinCells([...splitCells(s.floors).values()].filter(c => seen(c.x, c.z))),
    walls: joinWalls([...cells].filter(([k]) => shown.has(k)).map(([, c]) => c)),
    strokes: s.strokes.filter(t => t.pts.some((_, i) => i % 3 === 0 && isOpen(s.fog, { x: t.pts[i], z: t.pts[i + 2] }))),
    areas: s.areas.filter(a => isOpen(s.fog, a.o)),
    combat: s.combat && { ...s.combat, list: s.combat.list.filter(e => ids.has(e.id)), turn: s.combat.turn === null || ids.has(s.combat.turn) ? s.combat.turn : HIDDEN_TURN },
  }
  cache.set(s, view)
  return view
}

// ações sem nada escondido dentro delas: podem ir como são, se derem no mesmo resultado na mesa do jogador
const OPEN_ACTIONS: ReadonlySet<ActionType> = new Set(['roll', 'say', 'music', 'sheet', 'moveToken', 'patchToken', 'addStroke', 'eraseStroke', 'clearStrokes', 'addArea', 'removeArea'])
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)

// o que mandar pros jogadores quando a mesa foi de `before` pra `after` com a ação `a`.
// Com a névoa ligada vai só a diferença do que eles veem: a ação crua entregaria o inimigo coberto que andou.
// Se nada mudou pra eles, vai uma diferença vazia, só pra versão continuar em sequência
export function actForPlayers(before: TableState, after: TableState, a: Action): Action {
  if (!before.fog.on && !after.fog.on) return a
  const from = playerView(before), to = playerView(after)
  const changed = (Object.keys(to) as (keyof TableState)[]).filter(k => k !== 'rev' && !same(from[k], to[k]))
  if (changed.length && OPEN_ACTIONS.has(a.type)) {
    const got = applyAction(from, a)
    if ((Object.keys(to) as (keyof TableState)[]).every(k => k === 'rev' || same(got[k], to[k]))) return a
  }
  return { type: 'view', set: Object.fromEntries(changed.map(k => [k, to[k]])) }
}

// ---- o que o mestre manda ao vivo (presença): nada que aconteça na parte coberta ----
export function shownDrag<T extends { k: 't' | 'a'; id: string } & Pos>(s: TableState, items: T[]): T[] {
  if (!s.fog.on) return items
  const v = playerView(s)
  return items.filter(i => {
    const t = i.k === 't' ? v.tokens.find(it => it.id === i.id) : v.assets.find(it => it.id === i.id)
    return !!t && (('kind' in t && t.kind === 'player') || isOpen(s.fog, i))
  })
}
export const fogCells = (fog: Fog) => floorCells(fog.open)
