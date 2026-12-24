// D&D 5ª edição: seis atributos com modificador, moedas de cobre a platina.
import { abilityMod } from '../sheet/dnd'
import type { SystemDef } from './types'

export const dnd5e: SystemDef = {
  id: 'dnd5e',
  name: 'D&D 5e',
  short: 'D&D 5e',
  blurb: 'Ficha de 2014 com perícias, resistências e contas automáticas.',
  attrs: ['Força', 'Destreza', 'Constituição', 'Inteligência', 'Sabedoria', 'Carisma'].map(name => ({ name, value: 10 })),
  nums: [{ name: 'Classe de Armadura', value: 10 }], // o resto é calculado ou fica em sheet.dnd (sheet/dnd.ts)
  bars: [],
  coins: ['PC', 'PP', 'PE', 'PO', 'PL'],
  locked: true,
  mana: false,
  modifier: abilityMod,
  // teste: 1d20 + modificador
  check: v => ({ dice: [20], bonus: abilityMod(v) }),
}
