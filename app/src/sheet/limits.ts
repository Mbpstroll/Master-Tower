// Limites da ficha. Seguram o tamanho do estado da mesa, que vai inteiro pela rede.
import type { ListKey } from './types'

export const MAX_ITEMS: Record<ListKey, number> = {
  attrs: 16,
  nums: 16,
  bars: 4,
  weapons: 12,
  skills: 20,
  items: 20, // pedido do Miguel
  coins: 6,
}

export const LEN = {
  name: 40, // nomes e campos curtos
  short: 60, // custo, recarga, usos, tipo de dano, alinhamento
  formula: 40, // dados de ataque e dano
  title: 80,
  desc: 300, // arma e item
  skillDesc: 500,
  notes: 4000,
  langs: 500,
  story: 2000,
  allies: 1000,
  treasure: 500,
  spell: 300, // a mesa inteira é reenviada de tempo em tempo, e são até 60 magias por ficha
} as const

// disciplinas de magia do Tower Uno ('' = sem disciplina; 'vida' = Nostrosangue). Nome, cor e símbolo em ui/sheet/tower/disciplines.ts
export const SKILL_KINDS = ['', 'corpus', 'arcanum', 'enxame', 'hortus', 'vida', 'necroflame', 'anima', 'localis', 'bonerica'] as const

export const NUM = { min: -9999, max: 99999 } as const
export const LEVEL = { min: 0, max: 99 } as const
export const QTY = { min: 0, max: 9999 } as const

// listas que vêm fixas do modelo do sistema: só o valor muda
export const TEMPLATE_LISTS: ReadonlySet<ListKey> = new Set<ListKey>(['attrs', 'nums', 'coins'])

// nome da lista pra mostrar na tela
export const LIST_LABEL: Record<ListKey, string> = {
  attrs: 'Atributos',
  nums: 'Outros números',
  bars: 'Barras',
  weapons: 'Armas',
  skills: 'Habilidades e magias',
  items: 'Inventário',
  coins: 'Bolsa',
}
