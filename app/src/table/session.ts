// Sessão com várias mesas (B-36). Até 3 mesas existem ao mesmo tempo, como páginas.
//
// Como funciona: as regras de cada funcionalidade (table/actions.ts, fog.ts, combat.ts...) continuam
// trabalhando com UMA mesa vista por dentro (TableState = sessão + uma mesa). Aqui fica só a camada de cima:
//   boardView(sessão, b)        monta a mesa b vista por dentro
//   withBoard(sessão, b, visão) guarda de volta o que mudou (na mesa b e na sessão)
//   applySession(sessão, ação)  aplica a ação na mesa dela (a.b; sem b é a primeira) ou mexe nas mesas
//   playerSession(sessão)       o que os jogadores podem receber: só as mesas liberadas, cada uma com a névoa
// Funcionalidade nova de mesa não precisa mexer aqui: entra em actions.ts como sempre.
// Campo novo no estado: entra em SessionPart ou BoardPart (types.ts) e na lista certa abaixo.
import { applyAction } from './actions'
import { dropFromCombat } from './combat'
import { actForPlayers, playerView } from './fog'
import { nearestFree } from './grid'
import { defaultState, normalizeState } from './state'
import type { Action, Board, BoardAction, BoardPart, SessionPart, SessionState, TableState } from './types'
import type { SystemId } from '../system'

export const MAX_BOARDS = 3
export const MAX_BOARD_NAME = 30

// o que é de cada mesa e o que é da sessão. O Record obriga a listar todo campo (o TypeScript reclama se faltar)
const BOARD_KEYS = Object.keys({ map: 1, tokens: 1, assets: 1, strokes: 1, areas: 1, walls: 1, openings: 1, floors: 1, fog: 1, combat: 1 } satisfies Record<keyof BoardPart, 1>) as (keyof BoardPart)[]
export const SESSION_KEYS = Object.keys({ v: 1, rev: 1, system: 1, log: 1, sheets: 1, music: 1 } satisfies Record<keyof SessionPart, 1>) as (keyof SessionPart)[]

const pick = <T extends object, K extends keyof T>(o: T, keys: readonly K[]) => Object.fromEntries(keys.map(k => [k, o[k]])) as Pick<T, K>
export const boardPart = (v: BoardPart): BoardPart => pick(v, BOARD_KEYS)
export const sessionPart = (v: SessionPart): SessionPart => pick(v, SESSION_KEYS)

export const BOARD_ACTIONS: ReadonlySet<Action['type']> = new Set<BoardAction['type']>(['addBoard', 'renameBoard', 'openBoard', 'removeBoard', 'tokenToBoard'])
export const isBoardAction = (a: Action): a is Action & BoardAction => BOARD_ACTIONS.has(a.type)

export const emptyBoard = (id: string, name: string, open: boolean): Board =>
  ({ id, name, open, ...boardPart({ ...defaultState(), tokens: [], assets: [] }) })

// a mesa b (ou a primeira, sem b). undefined = não existe (ex: o mestre apagou)
export const boardOf = (s: SessionState, b?: string): Board | undefined => (b === undefined ? s.boards[0] : s.boards.find(it => it.id === b))
export const isFirst = (s: SessionState, b: string) => s.boards[0]?.id === b

// visão de uma mesa. Guardada por sessão: a mesma sessão dá sempre o mesmo objeto (a tela compara por identidade)
const views = new WeakMap<SessionState, Map<string, TableState>>()
export function boardView(s: SessionState, b?: string): TableState | undefined {
  const board = boardOf(s, b)
  if (!board) return undefined
  let m = views.get(s)
  if (!m) views.set(s, (m = new Map()))
  let v = m.get(board.id)
  if (!v) m.set(board.id, (v = { ...sessionPart(s), ...boardPart(board) }))
  return v
}

// guarda a visão de volta: o que é da mesa vai pra mesa b, o que é da sessão vai pra sessão
export function withBoard(s: SessionState, b: string, v: TableState): SessionState {
  return { ...s, ...sessionPart(v), boards: s.boards.map(it => (it.id === b ? { ...it, ...boardPart(v) } : it)) }
}

// sessão nova: a mesa de exemplo vira a Mesa 1
export function defaultSession(system?: SystemId): SessionState {
  const d = defaultState(system)
  return { ...sessionPart(d), boards: [{ id: 'm1', name: 'Mesa 1', open: true, ...boardPart(d) }] }
}

// sessão salva: confere cada mesa. Mesa salva antes do B-36 (sem boards) vira a Mesa 1
export function normalizeSession(raw: SessionState | TableState): SessionState {
  const boards: Board[] = 'boards' in raw && Array.isArray(raw.boards) && raw.boards.length ? raw.boards
    : [{ id: 'm1', name: 'Mesa 1', open: true, ...boardPart(raw as TableState) }]
  const first = normalizeState({ ...(raw as TableState), ...boardPart(boards[0]) })
  return {
    ...sessionPart(first),
    boards: boards.slice(0, MAX_BOARDS).map((b, i) => ({
      id: b.id, name: b.name, open: i === 0 || !!b.open, // a primeira está sempre liberada
      ...boardPart(normalizeState({ ...first, ...boardPart(b) })),
    })),
  }
}

const cleanName = (name: string) => name.trim().slice(0, MAX_BOARD_NAME)

// aplica uma ação. Pura e determinística (o jogador aplica a mesma ação na cópia dele)
export function applySession(s: SessionState, a: Action): SessionState {
  if (isBoardAction(a)) return applyBoardAction(s, a)
  const board = boardOf(s, a.b)
  if (!board) return s // mesa que não existe mais: nada muda
  const view = boardView(s, board.id)!
  const next = applyAction(view, a)
  return next === view ? s : withBoard(s, board.id, next)
}

function applyBoardAction(s: SessionState, a: BoardAction): SessionState {
  switch (a.type) {
    case 'addBoard': {
      const name = cleanName(a.name) || `Mesa ${s.boards.length + 1}`
      if (s.boards.length >= MAX_BOARDS || s.boards.some(it => it.id === a.id)) return s
      const board = a.board ? { id: a.id, name, open: false, ...boardPart(a.board) } : emptyBoard(a.id, name, false)
      return { ...s, sheets: { ...s.sheets, ...a.sheets }, boards: [...s.boards, board] } // nasce escondida: é a mesa preparada
    }
    case 'renameBoard': {
      const name = cleanName(a.name)
      if (!name || !boardOf(s, a.b)) return s
      return { ...s, boards: s.boards.map(it => (it.id === a.b ? { ...it, name } : it)) }
    }
    case 'openBoard': {
      const board = boardOf(s, a.b)
      if (!board || board.open === a.open || (isFirst(s, a.b) && !a.open)) return s
      return { ...s, boards: s.boards.map(it => (it.id === a.b ? { ...it, open: a.open } : it)) }
    }
    case 'removeBoard': {
      // a primeira não sai. Os personagens não se perdem: tokens de jogador vão pra primeira mesa (com a ficha)
      const board = boardOf(s, a.b)
      if (!board || isFirst(s, a.b)) return s
      let out: SessionState = { ...s, boards: s.boards.filter(it => it.id !== a.b) }
      for (const t of board.tokens) if (t.kind === 'player') out = placeToken(out, out.boards[0].id, t)
      const gone = new Set(board.tokens.filter(t => t.kind !== 'player').map(t => t.id))
      const sheets = Object.fromEntries(Object.entries(out.sheets).filter(([id]) => !gone.has(id)))
      return { ...out, sheets }
    }
    case 'tokenToBoard': {
      const from = boardOf(s, a.b), to = boardOf(s, a.to), t = from?.tokens.find(it => it.id === a.id)
      if (!from || !to || !t || from === to) return s
      // sai da mesa de origem (e do combate dela); a ficha fica na sessão, então vai junto sozinha
      const left = { ...from, tokens: from.tokens.filter(it => it.id !== a.id), combat: from.combat && dropFromCombat(from.combat, a.id) }
      return placeToken({ ...s, boards: s.boards.map(it => (it.id === from.id ? left : it)) }, to.id, t)
    }
  }
}

// põe o token na mesa b, no quadrado livre mais perto do centro (como um token novo)
function placeToken(s: SessionState, b: string, t: TableState['tokens'][number]): SessionState {
  return { ...s, boards: s.boards.map(it => (it.id !== b ? it : { ...it, tokens: [...it.tokens, { ...t, y: 0, ...nearestFree(it.tokens, 0.5, 0.5) }] })) }
}

// ---- o que os jogadores recebem ----
// só as mesas liberadas (mesa escondida nunca sai do computador do mestre), cada uma como o jogador pode ver (névoa)
const shown = new WeakMap<SessionState, SessionState>()
export function playerSession(s: SessionState): SessionState {
  if (s.boards.every(b => b.open && !b.fog.on)) return s
  let v = shown.get(s)
  if (!v) shown.set(s, (v = { ...s, boards: s.boards.filter(b => b.open).map(b => ({ ...b, ...boardPart(playerView(boardView(s, b.id)!)) })) }))
  return v
}

// o que mandar pros jogadores depois da ação a. null = manda a sessão inteira (mudou a lista de mesas ou um token trocou de mesa)
export function sessionForPlayers(before: SessionState, after: SessionState, a: Action): Action | null {
  if (isBoardAction(a)) return null
  const board = boardOf(after, a.b)
  if (board?.open) {
    const out = actForPlayers(boardView(before, board.id)!, boardView(after, board.id)!, a)
    return out.type === 'view' ? { ...out, b: board.id } : a
  }
  // mesa escondida: o jogador só pode ver o que mudou na sessão (chat, ficha, música). Vazia mantém a versão em sequência
  const first = after.boards[0].id, from = boardView(before, first)!, to = boardView(after, first)!
  const set = Object.fromEntries(SESSION_KEYS.filter(k => k !== 'rev' && JSON.stringify(from[k]) !== JSON.stringify(to[k])).map(k => [k, to[k]]))
  return { type: 'view', b: first, set }
}
