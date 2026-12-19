// Catálogo dos efeitos sonoros: o ÚNICO lugar que liga um acontecimento a um arquivo.
// Trocar um som: substituir o arquivo em public/sfx/ (mesmo nome) ou mudar o `file` aqui.
// Som novo: uma linha aqui + sfx('nome') onde a coisa acontece (ou um caso em fromChange.ts, se vier de mudança na mesa).
// Nada disso vai pela rede: cada pessoa toca o som na própria máquina.

export type SfxGroup = 'ui' | 'dice' | 'table' | 'alert'

// grupos com volume próprio no painel "Efeitos" (nome que aparece na tela)
export const GROUPS: { id: SfxGroup; label: string; def: number }[] = [
  { id: 'ui', label: 'Interface', def: 0.4 },
  { id: 'dice', label: 'Dados', def: 0.7 },
  { id: 'table', label: 'Mesa', def: 0.6 },
  { id: 'alert', label: 'Avisos', def: 0.6 },
]

export interface SfxDef {
  group: SfxGroup
  file: string // arquivo em public/sfx/
  variants?: string[] // outros arquivos sorteados junto com o `file` a cada vez
  vol?: number // volume do próprio som, 0 a 1 (padrão 1), multiplicado pelo do grupo
  pitch?: number // variação de tom sorteada a cada vez (0.05 = até 5% mais grave ou agudo), pra não soar repetido
  gap?: number // ms mínimos entre duas vezes do mesmo som (padrão 80): 20 tokens soltos juntos viram 1 som
  quiet?: boolean // som genérico: não toca se outro som do mesmo grupo acabou de tocar (o clique de um botão que já tem som próprio)
}

export const SFX = {
  'ui.click': { group: 'ui', file: 'ui-click.wav', vol: 0.5, pitch: 0.05, quiet: true },
  'ui.tool': { group: 'ui', file: 'ui-tool.wav', vol: 0.6, pitch: 0.03 },
  'ui.open': { group: 'ui', file: 'ui-open.wav', vol: 0.7 },
  'ui.close': { group: 'ui', file: 'ui-close.wav', vol: 0.7 },
  'ui.error': { group: 'ui', file: 'ui-error.wav', vol: 0.6, gap: 400 },

  // cada batida de cada dado na animação 3D (volume pela força da batida, tom pelo tipo: DICE_PITCH)
  'dice.hit': { group: 'dice', file: 'dice-hit-1.wav', variants: ['dice-hit-2.wav', 'dice-hit-3.wav'], pitch: 0.06, gap: 0 },
  // dados 3D desligados: um clique por dado, em sequência rápida
  'dice.result': { group: 'dice', file: 'dice-result.wav', pitch: 0.08, gap: 0 },

  'token.pick': { group: 'table', file: 'token-pick.wav', vol: 0.6, pitch: 0.06 },
  'token.drop': { group: 'table', file: 'token-drop.wav', pitch: 0.08, gap: 120 },
  'door.open': { group: 'table', file: 'door-open.wav', pitch: 0.05 },
  'door.close': { group: 'table', file: 'door-close.wav', pitch: 0.05 },
  'door.locked': { group: 'table', file: 'door-locked.wav', pitch: 0.05, gap: 400 },
  ping: { group: 'table', file: 'ping.wav', vol: 0.7, gap: 200 },

  'combat.start': { group: 'alert', file: 'combat-start.wav', gap: 1000 },
  'combat.turn': { group: 'alert', file: 'combat-turn.wav', vol: 0.8, gap: 300 },
  'combat.end': { group: 'alert', file: 'combat-end.wav', gap: 1000 },
  'chat.msg': { group: 'alert', file: 'chat-msg.wav', vol: 0.6, gap: 300 },
} satisfies Record<string, SfxDef>

export type SfxName = keyof typeof SFX

// tom da batida de cada tipo de dado (1 = como o arquivo; maior = mais agudo). O d100 usa o do d10
export const DICE_PITCH: Record<number, number> = { 4: 1.4, 6: 1.2, 8: 1.1, 10: 1, 12: 0.9, 20: 0.8 }
