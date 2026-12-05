// D&D 5ª edição: seis atributos com modificador, moedas de cobre a platina.
import type { SystemDef } from './types'

export const dnd5e: SystemDef = {
  id: 'dnd5e',
  name: 'D&D 5e',
  short: 'D&D 5e',
  blurb: 'Seis atributos com modificador, CA, iniciativa e moedas PC a PL.',
  attrs: ['Força', 'Destreza', 'Constituição', 'Inteligência', 'Sabedoria', 'Carisma'].map(name => ({ name, value: 10 })),
  nums: [
    { name: 'Classe de Armadura', value: 10 },
    { name: 'Iniciativa', value: 0 },
    { name: 'Deslocamento', value: 9 },
    { name: 'Bônus de proficiência', value: 2 },
  ],
  bars: [],
  coins: ['PC', 'PP', 'PE', 'PO', 'PL'],
  locked: true,
  modifier: v => Math.floor((v - 10) / 2),
  // teste: 1d20 + modificador
  check: v => ({ dice: [20], bonus: Math.floor((v - 10) / 2) }),
}
