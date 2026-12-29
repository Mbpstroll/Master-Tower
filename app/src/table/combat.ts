// Turnos e iniciativa (B-16). Regras do Miguel (claude/sistema-rpg.md):
// - o combate só AVISA de quem é a vez, nunca trava a ação de ninguém;
// - cada um rola a iniciativa e a lista se ordena pelo total; o mestre pode arrastar pra ajustar;
// - passa a vez: o mestre, ou qualquer jogador quando a vez é de um token de jogador (não existe dono de token).
// Tudo aqui é puro e determinístico: o jogador aplica a mesma ação que o mestre aplicou.
import { getSystem } from '../system'
import { newSheet } from '../sheet/create'
import { dndTotals } from '../sheet/dnd'
import type { Sheet } from '../sheet/types'
import type { SystemId } from '../system/types'
import type { Combat, CombatEntry, CombatOp, DieSides, TableState } from './types'

export const MAX_INIT = 9999 // valor de iniciativa digitado ou rolado fica entre -MAX_INIT e MAX_INIT
export const MAX_COMBAT = 60 // tokens na lista

// ---- como cada sistema tira a iniciativa ----
// rolar: dados + bônus; fixed: o valor vem direto da ficha, sem rolar (Call of Cthulhu: DES)
export type InitPlan = { kind: 'roll'; dice: DieSides[]; bonus: number } | { kind: 'fixed'; value: number }

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase()
const findVal = (list: { name: string; value: number }[], name: string) => list.find(it => norm(it.name) === norm(name))?.value

export function initiativePlan(system: SystemId, sheet: Sheet | null): InitPlan {
  // inimigo (sem ficha): 1d20 puro; o mestre também pode digitar o valor
  if (!sheet) return { kind: 'roll', dice: [20], bonus: 0 }
  if (system === 'dnd5e') return { kind: 'roll', dice: [20], bonus: dndTotals(sheet).init } // 1d20 + modificador de Destreza + ajuste da ficha
  if (system === 'coc7') return { kind: 'fixed', value: findVal(sheet.attrs, 'DES') ?? 50 } // ordem pela DES, sem rolar
  return { kind: 'roll', dice: [20], bonus: findVal(sheet.nums, 'Iniciativa') ?? 0 } // Tower Uno: 1d20 + número "Iniciativa"
}

// ficha do token de jogador (em branco do sistema se ainda não foi mexida); inimigo não tem
export function sheetFor(s: TableState, tokenId: string): Sheet | null {
  const t = s.tokens.find(it => it.id === tokenId)
  if (!t || t.kind !== 'player') return null
  return s.sheets?.[tokenId] ?? newSheet(getSystem(s.system))
}

// de quem é a vez, por extenso. Inimigo coberto pela névoa chega no jogador sem dizer qual é
export function turnText(s: TableState): string {
  const c = s.combat
  if (!c?.turn) return 'Combate: rolem a iniciativa'
  const t = s.tokens.find(it => it.id === c.turn)
  return t ? `Vez de ${t.name}` : 'Vez do mestre'
}

// ---- lista ----
const clampInit = (n: number) => Math.round(Math.max(-MAX_INIT, Math.min(MAX_INIT, n)))

// tira o token da lista e põe de volta antes do primeiro com valor menor (sem valor conta como o menor).
// Assim quem rola encaixa no lugar certo sem desfazer o ajuste que o mestre fez nos outros.
function placeByInit(list: CombatEntry[], entry: CombatEntry): CombatEntry[] {
  const rest = list.filter(e => e.id !== entry.id)
  const v = entry.init ?? -Infinity
  const at = rest.findIndex(e => (e.init ?? -Infinity) < v)
  return at < 0 ? [...rest, entry] : [...rest.slice(0, at), entry, ...rest.slice(at)]
}

// valor novo de um token (rolagem, DES ou digitado)
export function setInit(c: Combat, id: string, value: number | null): Combat {
  if (!c.list.some(e => e.id === id)) return c
  return { ...c, list: placeByInit(c.list, { id, init: value === null ? null : clampInit(value) }) }
}

// vez seguinte: no fim da lista volta pro primeiro e a rodada sobe
function step(c: Combat, dir: 1 | -1): Combat {
  if (!c.list.length) return { ...c, turn: null }
  if (c.turn === null) return dir === 1 ? { ...c, turn: c.list[0].id } : c
  const i = c.list.findIndex(e => e.id === c.turn)
  let j = i + dir, round = c.round
  if (j >= c.list.length) { j = 0; round++ }
  if (j < 0) {
    if (round <= 1) return c // não volta antes do começo
    j = c.list.length - 1; round--
  }
  return { ...c, turn: c.list[j].id, round }
}

// token saiu da mesa (ou da lista): se era a vez dele, passa pro próximo
export function dropFromCombat(c: Combat, id: string): Combat {
  const i = c.list.findIndex(e => e.id === id)
  if (i < 0) return c
  const list = c.list.filter(e => e.id !== id)
  if (c.turn !== id) return { ...c, list }
  if (!list.length) return { ...c, list, turn: null }
  const wrap = i >= list.length
  return { ...c, list, turn: list[wrap ? 0 : i].id, round: c.round + (wrap ? 1 : 0) }
}

export function applyCombat(s: TableState, op: CombatOp): TableState {
  const c = s.combat
  const has = (id: string) => s.tokens.some(t => t.id === id)
  if (op.op === 'start') {
    const ids = [...new Set(op.ids)].filter(has).slice(0, MAX_COMBAT)
    if (!ids.length) return s
    return { ...s, combat: { round: 1, turn: null, list: ids.map(id => ({ id, init: null })) } }
  }
  if (!c) return s
  switch (op.op) {
    case 'end':
      return { ...s, combat: null }
    case 'add':
      if (!has(op.id) || c.list.some(e => e.id === op.id) || c.list.length >= MAX_COMBAT) return s
      return { ...s, combat: { ...c, list: [...c.list, { id: op.id, init: null }] } }
    case 'remove': {
      const next = dropFromCombat(c, op.id)
      return next === c ? s : { ...s, combat: next }
    }
    case 'set': {
      const next = setInit(c, op.id, op.value)
      return next === c ? s : { ...s, combat: next }
    }
    case 'fixed': {
      // valor que vem da ficha sem rolar (Call of Cthulhu: DES)
      const plan = initiativePlan(s.system, sheetFor(s, op.id))
      if (plan.kind !== 'fixed') return s
      const next = setInit(c, op.id, plan.value)
      return next === c ? s : { ...s, combat: next }
    }
    case 'order': {
      // o mestre arrastou: precisa ser a mesma lista, só em outra ordem
      const ids = op.ids
      if (ids.length !== c.list.length || new Set(ids).size !== ids.length) return s
      const byId = new Map(c.list.map(e => [e.id, e]))
      if (!ids.every(id => byId.has(id))) return s
      return { ...s, combat: { ...c, list: ids.map(id => byId.get(id)!) } }
    }
    case 'next':
    case 'prev': {
      // cur = de quem era a vez pra quem clicou: dois cliques ao mesmo tempo não pulam duas vezes
      if ((c.turn ?? '') !== op.cur) return s
      return { ...s, combat: step(c, op.op === 'next' ? 1 : -1) }
    }
    case 'goto':
      if (!c.list.some(e => e.id === op.id) || c.turn === op.id) return s
      return { ...s, combat: { ...c, turn: op.id } }
    default:
      return s
  }
}
