// Regras da ficha do D&D 5e (edição de 2014). Tudo puro: a tela, as fórmulas e o combate leem daqui.
// Guardado na ficha (sheet.dnd) fica só o que a pessoa escolhe; o que dá pra calcular sai de dndTotals.
import type { DieSides } from '../table/types'
import type { DndSheet, DndSpell, Sheet, SheetBar, SheetOp } from './types'

const FOR = 0, DES = 1, CON = 2, INT = 3, SAB = 4, CAR = 5 // ordem dos atributos do modelo (system/dnd5e.ts)

export const SKILLS = [
  { id: 'acrobacia', name: 'Acrobacia', attr: DES },
  { id: 'arcanismo', name: 'Arcanismo', attr: INT },
  { id: 'atletismo', name: 'Atletismo', attr: FOR },
  { id: 'atuacao', name: 'Atuação', attr: CAR },
  { id: 'blefar', name: 'Blefar', attr: CAR },
  { id: 'furtividade', name: 'Furtividade', attr: DES },
  { id: 'historia', name: 'História', attr: INT },
  { id: 'intimidacao', name: 'Intimidação', attr: CAR },
  { id: 'intuicao', name: 'Intuição', attr: SAB },
  { id: 'investigacao', name: 'Investigação', attr: INT },
  { id: 'animais', name: 'Lidar c/ animais', attr: SAB },
  { id: 'medicina', name: 'Medicina', attr: SAB },
  { id: 'natureza', name: 'Natureza', attr: INT },
  { id: 'percepcao', name: 'Percepção', attr: SAB },
  { id: 'persuasao', name: 'Persuasão', attr: CAR },
  { id: 'prestidigitacao', name: 'Prestidigitação', attr: DES },
  { id: 'religiao', name: 'Religião', attr: INT },
  { id: 'sobrevivencia', name: 'Sobrevivência', attr: SAB },
] as const
export const SAVE_IDS = ['r0', 'r1', 'r2', 'r3', 'r4', 'r5'] as const // resistência de cada atributo, na mesma ordem
// o que aceita marca de proficiência, e o que aceita ajuste manual (item mágico)
export const PROF_IDS = [...SAVE_IDS, ...SKILLS.map(s => s.id)] as const
export const ADJ_IDS = [...PROF_IDS, 'prof', 'init', 'passive', 'cd', 'cast'] as const
export const CIRCLES = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const // círculos com espaço; 0 são os truques
export const MAX_SPELLS = 60
export const MAX_SLOTS = 9 // espaços por círculo
export const HIT_DICE = [6, 8, 10, 12] as const satisfies readonly DieSides[]

export const abilityMod = (v: number) => Math.floor((v - 10) / 2)
// +2 no nível 1, mais 1 a cada 4 níveis, até +6
export const profBonus = (level: number) => 2 + Math.floor((Math.max(1, Math.min(20, level)) - 1) / 4)
// experiência pra chegar em cada nível (XP[1] = nível 2)
const XP = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000]
export const nextLevelXp = (level: number): number | null => XP[Math.max(1, level)] ?? null

const BLANK: DndSheet = {
  className: '', race: '', background: '', speed: '9 m',
  traits: '', ideals: '', bonds: '', flaws: '', langs: '',
  age: '', height: '', weight: '', eyes: '', skin: '', hair: '', story: '', allies: '', treasure: '',
  inspiration: false, hitDie: 8, deathOk: 0, deathFail: 0, temp: 0, tempMax: 0, prof: {}, adj: {},
  castAttr: -1, slots: {}, used: {}, spells: [],
}
// parte do D&D de uma ficha. Ficha de antes desta parte existir: em branco, com o deslocamento que estava nos números.
export function dndOf(sheet: Sheet): DndSheet {
  if (sheet.dnd) return { ...BLANK, ...sheet.dnd } // campo criado depois da ficha: em branco
  const old = sheet.nums.find(n => n.name === 'Deslocamento')
  return old ? { ...BLANK, speed: `${old.value} m` } : BLANK
}

export type DndPatch = Partial<Omit<DndSheet, 'tempMax' | 'spells'>>
export function patchDnd(cur: DndSheet, p: DndPatch): DndSheet {
  const next = { ...cur, ...p, prof: { ...cur.prof, ...p.prof }, adj: { ...cur.adj, ...p.adj }, slots: { ...cur.slots, ...p.slots }, used: { ...cur.used, ...p.used } }
  // ganhou vida temporária: o máximo da barra é o que ganhou; gastou: o máximo fica até zerar
  if (p.temp !== undefined) next.tempMax = p.temp === 0 ? 0 : p.temp > cur.temp ? p.temp : cur.tempMax
  return next
}

type SpellOp = Extract<SheetOp, { op: 'addSpell' | 'patchSpell' | 'removeSpell' }>
export function applySpell(list: DndSpell[], op: SpellOp): DndSpell[] {
  if (op.op === 'removeSpell') return list.filter(s => s.id !== op.id)
  if (op.op === 'patchSpell') return list.map(s => (s.id === op.id ? { ...s, ...op.patch } : s))
  if (list.length >= MAX_SPELLS || list.some(s => s.id === op.id)) return list
  return [...list, { id: op.id, name: 'Nova magia', circle: op.circle, prepared: false, atk: false, damage: '', info: '', desc: '' }]
}
// espaços de um círculo: quantos tem e quantos ainda dá pra gastar
export const slotsOf = (d: DndSheet, circle: number) => {
  const total = d.slots[circle] ?? 0
  return { total, free: total - Math.min(total, d.used[circle] ?? 0) }
}
export const LONG_REST: DndPatch = { used: Object.fromEntries(CIRCLES.map(c => [c, 0])) } // devolve todos os espaços
// círculos que aparecem na aba: truques sempre; os outros, só com espaço ou com magia
export const shownCircles = (d: DndSheet) => [0, ...CIRCLES.map(Number).filter(c => slotsOf(d, c).total > 0 || d.spells.some(s => s.circle === c))]

export interface DndTotals {
  cd: number | null; cast: number | null // CD e ataque de magia; null sem atributo de conjuração
  mods: number[]; prof: number; saves: number[]; skills: Record<string, number>; init: number; passive: number
}
export function dndTotals(sheet: Sheet): DndTotals {
  const d = dndOf(sheet)
  const adj = (id: string) => d.adj[id] ?? 0
  const mods = SAVE_IDS.map((_, i) => abilityMod(sheet.attrs[i]?.value ?? 10))
  const prof = profBonus(sheet.level) + adj('prof')
  const total = (id: string, attr: number) => mods[attr] + prof * (d.prof[id] ?? 0) + adj(id)
  const skills = Object.fromEntries(SKILLS.map(s => [s.id, total(s.id, s.attr)]))
  const spell = mods[d.castAttr] === undefined ? null : mods[d.castAttr] + prof
  return { cd: spell === null ? null : 8 + spell + adj('cd'), cast: spell === null ? null : spell + adj('cast'), mods, prof, saves: SAVE_IDS.map(total), skills, init: mods[DES] + adj('init'), passive: 10 + skills.percepcao + adj('passive') }
}
export const hitDieMod = (t: DndTotals) => t.mods[CON]

// a vida temporária aparece como uma barra a mais, logo acima da vida (só quando tem valor)
export const TEMP_ID = 'temp'
export const tokenBars = (sheet: Sheet): SheetBar[] =>
  sheet.dnd?.temp ? [...sheet.bars, { id: TEMP_ID, name: 'Vida temporária', cur: sheet.dnd.temp, max: sheet.dnd.tempMax, color: '#3b7f96' }] : sheet.bars
