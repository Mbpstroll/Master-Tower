// Call of Cthulhu (7ª edição): características em porcentagem, Sanidade como barra extra.
import type { SystemDef } from './types'

export const coc7: SystemDef = {
  id: 'coc7',
  name: 'Call of Cthulhu',
  short: 'Cthulhu',
  blurb: 'Características em porcentagem, Sorte e Sanidade.',
  attrs: ['FOR', 'CON', 'TAM', 'DES', 'APA', 'INT', 'POD', 'EDU'].map(name => ({ name, value: 50 })),
  nums: [
    { name: 'Sorte', value: 50 },
    { name: 'Movimento', value: 8 },
  ],
  bars: [{ name: 'Sanidade', cur: 50, max: 99, color: '#8a6fd1' }],
  coins: ['Dinheiro'],
  locked: true,
  mana: true,
  // teste: 1d100, passa se tirar menor ou igual ao valor
  check: v => ({ dice: [100], bonus: 0, target: v }),
}
