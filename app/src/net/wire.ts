// Formato das mensagens da sala: ações do jogador na rede <-> formato interno, e a conferência (Zod)
// do que o mestre manda. Os nomes dos tópicos são fixos: a página publicada depende deles (net/types.ts).
import { z } from 'zod'
import type { Action } from '../table/types'
import type { PlayerTopic, WireMessages } from './types'

type Wire = { [K in PlayerTopic]: [K, WireMessages[K] & { b?: string }] }[PlayerTopic]

// tópicos em que o jogador pede ações ao mestre
export const PLAYER_TOPICS: readonly PlayerTopic[] = ['move', 'patch', 'roll', 'sheet', 'draw', 'say', 'music', 'turn', 'board']

// ação -> mensagem que o jogador manda, com a mesa onde ela acontece (b, B-36)
export const toWire = (a: Action): Wire | null => {
  const w = payload(a)
  return w && a.b !== undefined ? ([w[0], { ...w[1], b: a.b }] as Wire) : w
}
const payload = (a: Action): Wire | null => {
  if (a.type === 'moveToken') return ['move', { id: a.id, ...a.pos }]
  if (a.type === 'patchToken') return ['patch', { id: a.id, patch: a.patch }]
  if (a.type === 'roll') return ['roll', { rid: a.rid, nick: a.nick ?? '', dice: a.dice, bonus: a.bonus, label: a.label, target: a.target, init: a.init }]
  if (a.type === 'sheet') return ['sheet', { tokenId: a.tokenId, op: a.op }]
  if (a.type === 'addStroke' || a.type === 'eraseStroke' || a.type === 'addArea' || a.type === 'removeArea') return ['draw', a]
  if (a.type === 'say') return ['say', { id: a.id, text: a.text }]
  if (a.type === 'music') return ['music', { m: a.m }]
  if (a.type === 'combat') return ['turn', { c: a.c }]
  if (a.type === 'tokenToBoard') return ['board', { b: a.b, id: a.id, to: a.to }]
  return null
}
// mensagem que chegou -> ação. Vem sem garantia nenhuma: só monta o formato e deixa o cleanAction (Zod) conferir
// (inclusive a mesa b, que vai junto do jeito que chegou)
export const fromWire = (topic: PlayerTopic, d: unknown): unknown => {
  const o = d && typeof d === 'object' ? (d as Record<string, unknown>) : {}
  const a = action(topic, o)
  return a && o.b !== undefined ? { ...a, b: o.b } : a
}
const action = (topic: PlayerTopic, o: Record<string, unknown>): object | null => {
  if (topic === 'move') return { type: 'moveToken', id: o.id, pos: o }
  if (topic === 'patch') return { type: 'patchToken', id: o.id, patch: o.patch }
  if (topic === 'sheet') return { type: 'sheet', tokenId: o.tokenId, op: o.op }
  if (topic === 'say') return { type: 'say', id: o.id, text: o.text }
  if (topic === 'music') return { type: 'music', m: o.m }
  if (topic === 'turn') return { type: 'combat', c: o.c }
  if (topic === 'board') return { type: 'tokenToBoard', b: o.b, id: o.id, to: o.to }
  // desenho: o tipo vem junto, mas só os quatro de jogador passam (o Zod confere; 'clearStrokes' não é de jogador)
  if (topic === 'draw') return ['addStroke', 'eraseStroke', 'addArea', 'removeArea'].includes(o.type as string) ? o : null
  return { ...o, type: 'roll' }
}

// ação que o mestre manda (o formato da ação é conferido depois, pelo estado que ela gera)
export const ActSchema = z.object({ rev: z.number().int().min(1), a: z.object({ type: z.string() }).passthrough() })

// pedaço do estado que o mestre manda (conferido na chegada)
export const StateChunkSchema = z.object({
  rev: z.number(),
  i: z.number().int().min(0),
  n: z.number().int().min(1).max(1000), // com as fichas o estado cresce (até ~1 MB)
  part: z.string(),
})
