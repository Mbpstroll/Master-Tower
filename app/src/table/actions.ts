// Ações da mesa. Toda mudança no estado passa por aqui, como { type, ...dados }.
// applyAction é pura: recebe o estado e devolve o novo (ou o mesmo, se nada mudou).
// O mestre aplica; o jogador só pede (ver net/useSession.ts e table/permissions.ts).
import { newToken, newAsset } from './state'
import { MAX_LOG, MAX_MSG } from './dice'
import { nearestFree } from './grid'
import { getSystem } from '../system'
import { newSheet } from '../sheet/create'
import { applySheetOp } from '../sheet/ops'
import { applyCombat, dropFromCombat, setInit } from './combat'
import { fitOpenings, moveOpening, putOpening, removeOpenings, setDoor } from './openings'
import { addWalls, eraseWalls, raiseWalls } from './walls'
import { addFloors, eraseFloors } from './floors'
import { setFogArea } from './fog'
import { clampCols } from './mapSize'
import type { Action, RollLogEntry, TableState, MsgLogEntry } from './types'

// desenho (B-28) e área (B-29): passando do limite, o mais antigo sai pra dar lugar ao novo (Miguel)
// traço: 10 por pessoa (o 11º apaga o mais antigo da própria pessoa, nunca o de outra); a mesa aguenta 10 pessoas × 10
export const MAX_STROKES_EACH = 10
export const MAX_STROKES = 100
export const MAX_STROKE_PTS = 100
export const MAX_AREAS = 20
export const MAX_AREA_SIZE = 40 // quadrados

const mapList = <T extends { id: string }>(list: T[], id: string, fn: (it: T) => T): T[] => {
  let changed = false
  const out = list.map(it => { if (it.id !== id) return it; changed = true; return fn(it) })
  return changed ? out : list
}

export function applyAction(s: TableState, a: Action): TableState {
  switch (a.type) {
    case 'moveToken': {
      // nunca em cima de outro token: se o lugar estiver ocupado, vai pro livre mais perto
      const spot = nearestFree(s.tokens, a.pos.x, a.pos.z, a.id)
      const tokens = mapList(s.tokens, a.id, t => ({ ...t, ...a.pos, ...spot }))
      return tokens === s.tokens ? s : { ...s, tokens }
    }
    case 'patchToken': {
      const tokens = mapList(s.tokens, a.id, t => ({ ...t, ...a.patch }))
      return tokens === s.tokens ? s : { ...s, tokens }
    }
    case 'addToken': {
      // nasce no quadrado livre mais perto do centro
      const spot = nearestFree(s.tokens, 0.5, 0.5)
      const tokens = [...s.tokens, { ...newToken(a.id, a.init), ...spot }]
      return a.sheet ? { ...s, tokens, sheets: { ...s.sheets, [a.id]: a.sheet } } : { ...s, tokens }
    }
    case 'moveAsset': {
      const assets = mapList(s.assets, a.id, it => ({ ...it, ...a.pos }))
      return assets === s.assets ? s : { ...s, assets }
    }
    case 'patchAsset': {
      const assets = mapList(s.assets, a.id, it => ({ ...it, ...a.patch }))
      return assets === s.assets ? s : { ...s, assets }
    }
    case 'addAsset':
      return { ...s, assets: [...s.assets, { ...newAsset(a.id, a.kind, a.name, a.src), ...a.like }] }
    case 'remove': {
      if (a.kind === 'asset') return { ...s, assets: s.assets.filter(it => it.id !== a.id) }
      // a ficha sai junto com o token
      const { [a.id]: _gone, ...sheets } = s.sheets ?? {}
      // e sai da lista de iniciativa (se era a vez dele, passa pro próximo)
      const combat = s.combat ? dropFromCombat(s.combat, a.id) : null
      return { ...s, tokens: s.tokens.filter(t => t.id !== a.id), sheets, combat }
    }
    case 'sheet': {
      // só token de jogador tem ficha; a ficha nasce na primeira mudança
      const t = s.tokens.find(it => it.id === a.tokenId)
      if (!t || t.kind !== 'player') return s
      const sys = getSystem(s.system)
      const cur = s.sheets?.[a.tokenId] ?? newSheet(sys)
      const next = applySheetOp(cur, a.op, sys)
      return next === cur ? s : { ...s, sheets: { ...s.sheets, [a.tokenId]: next } }
    }
    case 'roll': {
      // só chega aqui já sorteada pelo mestre (table/dice.ts resolveRoll); vira uma entrada do chat
      if (!('results' in a) || !Array.isArray(a.results)) return s
      const entry: RollLogEntry = { kind: 'roll', id: a.rid || String(a.at), nick: a.nick ?? 'Sem nome', dice: a.dice, bonus: a.bonus, results: a.results, total: a.total, at: a.at,
        ...(a.label ? { label: a.label } : {}), ...(a.target ? { target: a.target } : {}) }
      // rolagem de iniciativa (B-16): o total vira o valor do token na lista
      const combat = a.init && s.combat ? setInit(s.combat, a.init, a.total) : s.combat
      return { ...s, log: [...(s.log || []), entry].slice(-MAX_LOG), combat }
    }
    case 'combat':
      return applyCombat(s, a.c)
    case 'say': {
      // mensagem de texto (B-22): só entra já carimbada pelo mestre (at); repetida não entra de novo
      const text = a.text.trim().slice(0, MAX_MSG)
      if (!a.at || !text || (s.log || []).some(e => e.id === a.id)) return s
      const entry: MsgLogEntry = { kind: 'msg', id: a.id, nick: a.nick ?? 'Sem nome', text, at: a.at }
      return { ...s, log: [...(s.log || []), entry].slice(-MAX_LOG) }
    }
    case 'addStroke': {
      if (s.strokes.some(it => it.id === a.stroke.id)) return s
      let list = s.strokes
      const mine = list.filter(it => it.by === a.stroke.by)
      if (mine.length >= MAX_STROKES_EACH) {
        const drop = new Set(mine.slice(0, mine.length - MAX_STROKES_EACH + 1).map(it => it.id))
        list = list.filter(it => !drop.has(it.id))
      }
      return { ...s, strokes: [...list, a.stroke].slice(-MAX_STROKES) }
    }
    case 'eraseStroke': {
      const strokes = s.strokes.filter(it => it.id !== a.id)
      return strokes.length === s.strokes.length ? s : { ...s, strokes }
    }
    case 'clearStrokes':
      return s.strokes.length ? { ...s, strokes: [] } : s
    case 'addArea':
      if (s.areas.some(it => it.id === a.area.id)) return s
      return { ...s, areas: [...s.areas, a.area].slice(-MAX_AREAS) }
    case 'removeArea': {
      const areas = s.areas.filter(it => it.id !== a.id)
      return areas.length === s.areas.length ? s : { ...s, areas }
    }
    case 'addWalls': {
      const walls = addWalls(s.walls, a.walls)
      return walls === s.walls ? s : { ...s, walls, openings: fitOpenings(raiseWalls(walls, s.floors), s.openings) }
    }
    case 'eraseWalls': {
      const walls = eraseWalls(s.walls, a.spans), openings = fitOpenings(raiseWalls(walls, s.floors), removeOpenings(s.openings, a.openings))
      return walls === s.walls && openings === s.openings ? s : { ...s, walls, openings }
    }
    case 'clearWalls':
      return s.walls.length ? { ...s, walls: [], openings: [] } : s
    case 'addFloors':
    case 'eraseFloors': {
      // as paredes acompanham o chão sozinhas (raiseWalls); só sai a porta dupla que ficou com um lado mais alto que o outro
      const floors = a.type === 'addFloors' ? addFloors(s.floors, a.floors) : eraseFloors(s.floors, a.rects)
      return floors === s.floors ? s : { ...s, floors, openings: fitOpenings(raiseWalls(s.walls, floors), s.openings) }
    }
    case 'fogOn':
      return s.fog.on === a.on ? s : { ...s, fog: { ...s.fog, on: a.on } }
    case 'fogArea': {
      const fog = setFogArea(s.fog, a.rect, a.open)
      return fog === s.fog ? s : { ...s, fog }
    }
    case 'fogReset':
      return s.fog.open.length ? { ...s, fog: { ...s.fog, open: [] } } : s
    case 'restore':
    case 'view':
      return { ...s, ...a.set }
    case 'putOpening':
    case 'moveOpening':
    case 'setDoor':
    case 'unlockDoor': {
      const walls = raiseWalls(s.walls, s.floors)
      const openings = a.type === 'putOpening' ? putOpening(walls, s.openings, a.at, a.kind, a.look, a.over)
        : a.type === 'moveOpening' ? moveOpening(walls, s.openings, a.from, a.to)
        : setDoor(s.openings, a.at, a.type === 'setDoor' ? { open: a.open } : { locked: false })
      return openings === s.openings ? s : { ...s, openings }
    }
    case 'music': {
      // só entra carimbada pelo mestre (at); a hora e o nome vêm dentro da ação, então todo mundo aplica igual
      if (!a.at) return s
      const m = a.m, cur = s.music
      if (m.op === 'set') return { ...s, music: { src: m.src, name: m.name, by: a.by ?? 'Sem nome', playing: true, pos: 0, at: a.at, loop: cur?.loop ?? false } }
      if (!cur) return s
      if (m.op === 'stop') return { ...s, music: null }
      if (m.op === 'play') return { ...s, music: { ...cur, playing: true, pos: m.pos, at: a.at } }
      if (m.op === 'pause') return { ...s, music: { ...cur, playing: false, pos: m.pos, at: a.at } }
      if (m.op === 'seek') return { ...s, music: { ...cur, pos: m.pos, at: a.at } }
      // repetir: o ponto da faixa é recalculado por quem pediu (sabe a duração), pra ligar/desligar não pular de lugar
      return { ...s, music: { ...cur, loop: m.on, pos: m.pos, at: a.at } }
    }
    case 'setMap':
      return { ...s, map: a.map }
    case 'setMapScale':
      return { ...s, map: { ...s.map, scale: a.scale } }
    case 'setMapCols': {
      if (s.map.kind !== 'image' || !s.map.px) return s
      const cols = clampCols(s.map.px, a.cols)
      return cols === s.map.cols ? s : { ...s, map: { ...s.map, cols } }
    }
    case 'settle': {
      // reassenta tokens e objetos na altura do chão (a.heights: { id: y })
      let changed = false
      const fix = <T extends { id: string; y: number }>(it: T): T => {
        const y = a.heights[it.id]
        if (y === undefined || Math.abs(y - (it.y || 0)) < 1e-4) return it
        changed = true
        return { ...it, y }
      }
      const tokens = s.tokens.map(fix), assets = s.assets.map(fix)
      return changed ? { ...s, tokens, assets } : s
    }
    default:
      return s
  }
}
