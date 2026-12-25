import type { DndPatch } from './dnd'
import type { SKILL_KINDS } from './limits'

export type SkillKind = (typeof SKILL_KINDS)[number]

// Formato da ficha de personagem. É JSON simples: vai dentro do estado da mesa (state.sheets[tokenId]).
// Nome, retrato, vida e mana NÃO ficam aqui: são os do token (table/types.ts Token).

export interface SheetAttr { id: string; name: string; value: number }
export interface SheetNum { id: string; name: string; value: number }
export interface SheetBar { id: string; name: string; cur: number; max: number; color: string }
export interface SheetCoin { id: string; name: string; value: number }

export interface SheetWeapon {
  id: string
  name: string
  damageType: string // ex: cortante, fogo
  attack: string // dados de ataque, ex: 1d20+5
  damage: string // dados de dano, ex: 1d8+3 (opcional)
  desc: string
}

// Habilidade ou magia. Custo, recarga e usos ligam e desligam por habilidade (o texto fica guardado).
export interface SheetSkill {
  id: string
  name: string
  level: number
  attack: string
  damage: string // dados de dano (B-02 b); ficha antiga pode não ter
  desc: string
  effect?: string // Tower Uno: o que a magia faz (desc é o texto de história)
  kind?: SkillKind // Tower Uno: disciplina da magia
  quick?: boolean // Tower Uno: aparece no uso rápido da aba Ficha
  costOn: boolean
  cost: string
  rechargeOn: boolean
  recharge: string
  usesOn: boolean
  uses: string
}

export interface SheetItem {
  id: string
  name: string
  qty: number
  desc: string
  // só no cartão de item do Tower Uno
  img?: string | null
  rarity?: string // vazio = Comum
  kind?: string // Contundente, Cortante...
  uses?: string // Ilimitado em RP...
  effectName?: string
  effect?: string
  dice?: string // 4d12
  dmg?: string // o que soma: +6+DF
}

// Parte só do D&D 5e. prof: 0 nada, 1 proficiente, 2 dobrada; adj: ajuste manual (chaves em sheet/dnd.ts).
export interface DndSheet {
  className: string
  race: string
  background: string
  speed: string // texto por causa dos 7,5 m
  traits: string
  ideals: string
  bonds: string
  flaws: string
  langs: string // idiomas e outras proficiências
  age: string
  height: string
  weight: string
  eyes: string
  skin: string
  hair: string
  story: string
  allies: string
  treasure: string
  inspiration: boolean
  hitDie: 6 | 8 | 10 | 12
  deathOk: number // testes contra a morte, 0 a 3
  deathFail: number
  temp: number // vida temporária
  tempMax: number
  prof: Record<string, number>
  adj: Record<string, number>
  castAttr: number // atributo de conjuração, na ordem dos atributos; -1 = ainda não escolheu
  slots: Record<string, number> // espaços de cada círculo ('1' a '9'): total, digitado pela pessoa
  used: Record<string, number> // e os já gastos
  spells: DndSpell[]
}

export interface DndSpell {
  id: string
  name: string
  circle: number // 0 = truque
  prepared: boolean
  atk: boolean // rola ataque de magia
  damage: string // fórmula de dano ou cura (opcional)
  info: string // ação, alcance, duração
  desc: string
}

export interface Sheet {
  title: string // título ou descrição curta ("O prodígio da família Cokaqi")
  alignment: string
  level: number
  xp: number
  attrs: SheetAttr[]
  nums: SheetNum[] // outros números (CA, Esquiva, Dano crítico...)
  bars: SheetBar[] // barras além de vida e mana
  weapons: SheetWeapon[]
  skills: SheetSkill[]
  items: SheetItem[] // a ordem é a que o jogador arrumou
  coins: SheetCoin[]
  notes: string
  magicPoints?: number // só no Tower Uno, digitado pela pessoa
  dnd?: DndSheet // só no D&D, e só depois de mexida (sheet/dnd.ts dndOf)
}

// listas da ficha e o tipo de item de cada uma
export interface SheetLists {
  attrs: SheetAttr
  nums: SheetNum
  bars: SheetBar
  weapons: SheetWeapon
  skills: SheetSkill
  items: SheetItem
  coins: SheetCoin
}
export type ListKey = keyof SheetLists
export type ItemPatch<K extends ListKey> = Partial<Omit<SheetLists[K], 'id'>>

export type TextField = 'title' | 'alignment' | 'notes'
export type NumberField = 'level' | 'xp' | 'magicPoints'

// Uma mudança na ficha. Vai dentro da ação da mesa { type: 'sheet', tokenId, op }.
export type SheetOp =
  | { op: 'text'; field: TextField; value: string }
  | { op: 'number'; field: NumberField; value: number }
  | { [K in ListKey]: { op: 'add'; list: K; id: string } }[ListKey]
  | { [K in ListKey]: { op: 'patch'; list: K; id: string; patch: ItemPatch<K> } }[ListKey]
  | { op: 'remove'; list: ListKey; id: string }
  | { op: 'move'; list: ListKey; id: string; to: number }
  | { op: 'dnd'; patch: DndPatch }
  | { op: 'addSpell'; id: string; circle: number }
  | { op: 'patchSpell'; id: string; patch: Partial<Omit<DndSpell, 'id'>> }
  | { op: 'removeSpell'; id: string }
