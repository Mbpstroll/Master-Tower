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
  costOn: boolean
  cost: string
  rechargeOn: boolean
  recharge: string
  usesOn: boolean
  uses: string
}

export interface SheetItem { id: string; name: string; qty: number; desc: string }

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
export type NumberField = 'level' | 'xp'

// Uma mudança na ficha. Vai dentro da ação da mesa { type: 'sheet', tokenId, op }.
export type SheetOp =
  | { op: 'text'; field: TextField; value: string }
  | { op: 'number'; field: NumberField; value: number }
  | { [K in ListKey]: { op: 'add'; list: K; id: string } }[ListKey]
  | { [K in ListKey]: { op: 'patch'; list: K; id: string; patch: ItemPatch<K> } }[ListKey]
  | { op: 'remove'; list: ListKey; id: string }
  | { op: 'move'; list: ListKey; id: string; to: number }
