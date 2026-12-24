// Livre: o jogador monta a ficha (cria, renomeia e tira atributos, números e moedas).
// Começa com a lista da ficha do sistema do Miguel; dá pra mudar tudo.
import type { SystemDef } from './types'

export const free: SystemDef = {
  id: 'free',
  name: 'Livre',
  short: 'Livre',
  blurb: 'Ficha aberta: cada jogador cria e renomeia os próprios atributos.',
  attrs: ['Força', 'Agilidade', 'Destreza', 'Intelecto', 'Carisma', 'Percepção', 'Fortitude', 'Vontade'].map(name => ({ name, value: 0 })),
  nums: ['Armadura', 'Robustez', 'Espírito', 'Esquiva', 'Iniciativa', 'Alas', 'Dano físico', 'Dano mágico', 'Dano crítico', 'Dano adicional'].map(name => ({ name, value: 0 })),
  bars: [{ name: 'Proteção', cur: 0, max: 10, color: '#8f8f8f' }],
  coins: ['Moedas'],
  locked: false,
  mana: true,
  // teste: 1d20 + valor (sugestão aceita pelo Miguel; trocar aqui se o sistema dele usar outro dado)
  check: v => ({ dice: [20], bonus: v }),
}
