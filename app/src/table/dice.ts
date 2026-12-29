// Rolagem de dados. Quem sorteia é sempre o mestre (resolveRoll), pra ninguém mandar resultado falso.
// Qualquer pessoa pode pedir uma rolagem a qualquer momento: não existe trava nem vez.
import type { DieSides, ResolvedRoll, RollRequest } from './types'

export const DICE: readonly DieSides[] = [4, 6, 8, 10, 12, 20, 100] // d100 pro Call of Cthulhu
export const MAX_DICE = 20
export const MAX_BONUS = 999 // atributos do Tower Uno e números da ficha podem passar de 99
export const MAX_LOG = 150 // entradas guardadas no chat, rolagens e mensagens juntas (B-22, pedido do Miguel)
export const MAX_MSG = 500 // caracteres por mensagem de texto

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

// o que saiu em cada dado: "2d6 (3, 5) + 1d20 (14) + 3"
export function rolled(results: ResolvedRoll['results'], bonus = 0): string {
  const parts = DICE.flatMap(s => { const v = results.filter(r => r.s === s).map(r => r.v); return v.length ? [`${v.length}d${s} (${v.join(', ')})`] : [] })
  return parts.join(' + ') + (bonus ? ` ${bonus > 0 ? '+' : '-'} ${Math.abs(bonus)}` : '')
}

// "/r 2d6+3" digitado no chat (B-22): só a parte depois do comando, ex "2d6 + 1d20 - 1".
// Devolve os dados e o bônus, ou o motivo de não ter entendido.
export function parseDiceText(text: string): { dice: DieSides[]; bonus: number } | { error: string } {
  const src = text.replace(/\s+/g, '').toLowerCase()
  if (!src) return { error: 'Faltou a rolagem. Exemplo: /r 2d6+3' }
  if (!/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(src)) return { error: 'Não entendi a rolagem. Exemplo: /r 2d6+3' }
  const dice: DieSides[] = []
  let bonus = 0
  for (const m of src.matchAll(/([+-]?)(\d*d\d+|\d+)/g)) {
    const neg = m[1] === '-', term = m[2]
    if (!term.includes('d')) { bonus += (neg ? -1 : 1) * Number(term); continue }
    if (neg) return { error: 'Dado não pode ser subtraído. Exemplo: /r 1d20-2' }
    const [n, s] = term.split('d')
    const count = n === '' ? 1 : Number(n), sides = Number(s)
    if (!isDieSides(sides)) return { error: `Não existe d${sides}. Dados: d4, d6, d8, d10, d12, d20 e d100` }
    if (count < 1) return { error: 'Quantidade de dados tem que ser 1 ou mais' }
    if (dice.length + count > MAX_DICE) return { error: `No máximo ${MAX_DICE} dados por rolagem` }
    for (let i = 0; i < count; i++) dice.push(sides)
  }
  if (!dice.length) return { error: 'Faltou pelo menos um dado. Exemplo: /r 1d20+5' }
  if (Math.abs(bonus) > MAX_BONUS) return { error: `O bônus vai de -${MAX_BONUS} a ${MAX_BONUS}` }
  return { dice, bonus }
}
