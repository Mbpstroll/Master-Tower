// Quem pode fazer o quê. Hoje: o mestre faz tudo; o jogador move e edita tokens e rola dados.
// A etapa 3 (donos de token) entra aqui, sem mexer no resto do app.

const PLAYER_ACTIONS = new Set(['moveToken', 'patchToken', 'roll'])

export function canDo(role, action /* , state, who */) {
  if (role === 'mestre') return true
  return PLAYER_ACTIONS.has(action.type)
}
