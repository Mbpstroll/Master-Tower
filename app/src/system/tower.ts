// Tower Uno: o sistema do Miguel. As contas e testes de verdade entram na etapa das regras (B-72).
import type { SystemDef } from './types'

export const tower: SystemDef = {
  id: 'free', // era o Livre: o código continua o mesmo pra mesa, biblioteca e arquivo salvos antes abrirem
  name: 'Tower Uno',
  short: 'Tower Uno',
  blurb: 'Atributos, defesas, danos e magias, com Proteção por cima da vida.',
  attrs: ['Força', 'Agilidade', 'Destreza', 'Intelecto', 'Carisma', 'Percepção', 'Fortitude', 'Vontade'].map(name => ({ name, value: 0 })),
  nums: ['Armadura', 'Robustez', 'Espírito', 'Esquiva', 'Iniciativa', 'Alas', 'Dano físico', 'Dano mágico', 'Dano crítico', 'Dano adicional'].map(name => ({ name, value: 0 })),
  bars: [{ name: 'Proteção', cur: 0, max: 10, color: '#8f8f8f' }],
  coins: ['Moedas'],
  mana: true,
  // provisório: 1d20 + valor, até o Miguel passar a regra
  check: v => ({ dice: [20], bonus: v }),
}
