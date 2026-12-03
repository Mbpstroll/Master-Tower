// Quem pode fazer o quê. Hoje: o mestre faz tudo; o jogador move e edita tokens e rola dados.
// Os tipos de token (B-01) entram aqui, sem mexer no resto do app.
import type { Action, ActionType, PlayerAction, Role } from './types'

const PLAYER_ACTIONS: ReadonlySet<ActionType> = new Set<PlayerAction['type']>(['moveToken', 'patchToken', 'roll'])

export function canDo(role: Role, action: Action): boolean {
  if (role === 'mestre') return true
  return PLAYER_ACTIONS.has(action.type)
}
