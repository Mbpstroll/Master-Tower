// Fórmula de rolagem da ficha: "1d20+FOR+2", "4d6 + Inteligência", "2d6-1".
// Entende dados (NdM, com M entre os dados da mesa), números e nomes de atributos ou "outros números" da ficha.
// O nome pode ser o inteiro ou o começo dele (3 letras ou mais), sem ligar pra acento, espaço ou maiúscula.
// Se o começo servir pra dois nomes (Força e Fortitude com "FOR"), é erro: escreva o nome inteiro.
import { DICE, MAX_BONUS, MAX_DICE, isDieSides } from '../table/dice'
import { dndTotals } from './dnd'
import type { SystemDef } from '../system'
import type { DieSides } from '../table/types'
import type { Sheet } from './types'

// um nome que a fórmula pode usar e o número que ele soma
export interface FormulaRef { name: string; value: number }

export interface ParsedRoll { dice: DieSides[]; bonus: number }
export type FormulaResult = { ok: true; roll: ParsedRoll } | { ok: false; error: string }

// "Bônus de proficiência" -> "bonusdeproficiencia"
export const normalizeName = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')

// nomes da ficha que a fórmula entende. No D&D o atributo soma o modificador; nos outros, o valor.
export function sheetRefs(sheet: Sheet, sys: SystemDef): FormulaRef[] {
  if (sys.id === 'dnd5e') {
    // proficiência e iniciativa são calculadas; dos números digitados só a CA vale (ficha antiga ainda tem os outros)
    const t = dndTotals(sheet)
    return [
      ...sheet.attrs.map((a, i) => ({ name: a.name, value: t.mods[i] })),
      ...sheet.nums.filter(n => n.name === 'Classe de Armadura').map(n => ({ name: n.name, value: n.value })),
      { name: 'Proficiência', value: t.prof },
      { name: 'Bônus de proficiência', value: t.prof },
      { name: 'Iniciativa', value: t.init },
    ]
  }
  return [
    ...sheet.attrs.map(a => ({ name: a.name, value: sys.modifier ? sys.modifier(a.value) : a.value })),
    ...sheet.nums.map(n => ({ name: n.name, value: n.value })),
    // Tower Uno: DF = Dano físico, DM = Dano mágico, DC = crítico, DA = adicional
    ...(sys.id === 'free' ? sheet.nums.filter(n => n.name.startsWith('Dano ')).map(n => ({ name: 'D' + n.name[5].toUpperCase(), value: n.value })) : []),
  ]
}

function findRef(term: string, refs: FormulaRef[]): FormulaRef | string {
  const key = normalizeName(term)
  if (!key) return `"${term}" não é dado, número nem atributo`
  const exact = refs.filter(r => normalizeName(r.name) === key)
  if (exact.length === 1) return exact[0]
  if (key.length >= 3) {
    const byStart = refs.filter(r => normalizeName(r.name).startsWith(key))
    if (byStart.length === 1) return byStart[0]
    if (byStart.length > 1) return `"${term}" serve pra ${byStart.map(r => r.name).join(' e ')}: escreva o nome inteiro`
  }
  return `Não achei "${term}" na ficha`
}

export function parseFormula(src: string, refs: FormulaRef[]): FormulaResult {
  const text = src.replace(/\s+/g, '')
  if (!text) return { ok: false, error: '' }
  // separa em termos com sinal: "1d20+FOR-1" -> ["+1d20", "+FOR", "-1"]
  const terms = (/^[+-]/.test(text) ? text : '+' + text).match(/[+-][^+-]*/g) ?? []
  const dice: DieSides[] = []
  let bonus = 0
  for (const t of terms) {
    const sign = t[0] === '-' ? -1 : 1
    const body = t.slice(1)
    if (!body) return { ok: false, error: 'Tem um sinal sobrando' }
    const die = /^(\d*)d(\d+)$/i.exec(body)
    if (die) {
      const count = die[1] ? Number(die[1]) : 1
      const sides = Number(die[2])
      if (!isDieSides(sides)) return { ok: false, error: `d${sides} não existe (dados: ${DICE.map(d => 'd' + d).join(', ')})` }
      if (sign < 0) return { ok: false, error: 'Dado não pode ser subtraído' }
      if (count < 1 || dice.length + count > MAX_DICE) return { ok: false, error: `No máximo ${MAX_DICE} dados por rolagem` }
      for (let i = 0; i < count; i++) dice.push(sides)
      continue
    }
    if (/^\d+$/.test(body)) { bonus += sign * Number(body); continue }
    const ref = findRef(body, refs)
    if (typeof ref === 'string') return { ok: false, error: ref }
    bonus += sign * ref.value
  }
  if (!dice.length) return { ok: false, error: 'Falta o dado (ex: 1d20)' }
  if (Math.abs(bonus) > MAX_BONUS) return { ok: false, error: `Bônus passa do limite (${MAX_BONUS})` }
  return { ok: true, roll: { dice, bonus } }
}
