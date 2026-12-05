// Rolagem de dados. Quem sorteia é sempre o mestre (resolveRoll), pra ninguém mandar resultado falso.
// Qualquer pessoa pode pedir uma rolagem a qualquer momento: não existe trava nem vez.
import type { DieSides, ResolvedRoll, RollRequest } from './types'

export const DICE: readonly DieSides[] = [4, 6, 8, 10, 12, 20, 100] // d100 pro Call of Cthulhu
export const MAX_DICE = 20
export const MAX_BONUS = 999 // atributos do Livre e números da ficha podem passar de 99
export const MAX_LOG = 60 // entradas guardadas no chat (rolagens e, no futuro, mensagens)

export const isDieSides = (v: unknown): v is DieSides => (DICE as readonly unknown[]).includes(v)

// sorteio justo de 1..sides (sem viés de módulo)
function rollDie(sides: number): number {
  const buf = new Uint32Array(1)
  const limit = Math.floor(0x100000000 / sides) * sides
  let x: number
  do { crypto.getRandomValues(buf); x = buf[0] } while (x >= limit)
  return (x % sides) + 1
}

// Mestre: transforma o pedido { dice: [6, 6, 20], bonus } numa rolagem com resultados
export function resolveRoll(req: RollRequest): ResolvedRoll {
  const results = req.dice.map(s => ({ s, v: rollDie(s) }))
  const total = results.reduce((a, r) => a + r.v, 0) + req.bonus
  return { ...req, results, total, at: Date.now() }
}

// "2d6 + 1d20 + 3" a partir da lista de dados e do bônus
export function formula(dice: readonly DieSides[], bonus = 0): string {
  const counts: Partial<Record<DieSides, number>> = {}
  for (const s of dice) counts[s] = (counts[s] || 0) + 1
  const parts = DICE.filter(s => counts[s]).map(s => `${counts[s]}d${s}`)
  if (bonus) parts.push(String(Math.abs(bonus)))
  return parts.map((p, i) => (i === 0 ? p : (i === parts.length - 1 && bonus < 0 ? '- ' : '+ ') + p)).join(' ')
}
