// O que define um sistema de RPG pra mesa: o modelo de ficha que os jogadores recebem.
// Sistema novo = arquivo novo nesta pasta + uma linha em system/index.ts.

import type { DieSides } from '../table/types'

export type SystemId = 'dnd5e' | 'coc7' | 'free'

// teste de atributo (clicar no atributo da ficha): dados, bônus e, se tiver, o alvo pra passar
// (Call of Cthulhu: passa se o resultado for menor ou igual ao alvo)
export interface AttrCheck { dice: DieSides[]; bonus: number; target?: number }

export interface SystemDef {
  id: SystemId
  name: string // nome completo (tela de entrada)
  short: string // nome curto (barra do topo)
  blurb: string // uma linha explicando o modelo
  // listas iniciais da ficha
  attrs: { name: string; value: number }[]
  nums: { name: string; value: number }[]
  bars: { name: string; cur: number; max: number; color: string }[]
  coins: string[]
  // true: atributos, números e moedas vêm fixos do modelo (só o valor muda).
  // false (Livre): o jogador cria, renomeia e tira.
  locked: boolean
  mana: boolean // false (D&D): a barra de mana não aparece em lugar nenhum
  // modificador mostrado ao lado do atributo (D&D). Sem isso, mostra só o valor.
  modifier?: (value: number) => number
  // como rola um teste do atributo
  check: (value: number) => AttrCheck
}
