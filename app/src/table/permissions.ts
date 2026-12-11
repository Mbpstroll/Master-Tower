// Quem pode fazer o quê. O mestre faz tudo.
// Jogador: move qualquer token, edita token de jogador e rola dados.
// Inimigo: o jogador só move; vida, mana, nome, imagem e cor são só do mestre (B-01). O tipo não muda depois de criado.
// Ficha (B-02): qualquer jogador edita a ficha de qualquer token de jogador (não existe dono; o mestre combina na conversa).
// Adicionar e retirar tokens e objetos: só o mestre.
// Mensagem de texto (B-22): qualquer um manda; ninguém apaga.
// Desenho e área (B-28, B-29): qualquer um desenha, apaga qualquer traço e cria/remove qualquer área; "Limpar tudo" só o mestre.
// Música (B-04): qualquer um toca, pausa, pula, troca, liga a repetição e tira, inclusive a dos outros;
// arquivo de áudio só o mestre coloca (o jogador só por link do YouTube).
import type { Action, ActionType, PlayerAction, Role, TableState, Token } from './types'

const PLAYER_ACTIONS: ReadonlySet<ActionType> = new Set<PlayerAction['type']>(['moveToken', 'patchToken', 'roll', 'sheet', 'addStroke', 'eraseStroke', 'addArea', 'removeArea', 'say', 'music'])

export const isEnemy = (t: Pick<Token, 'kind'> | undefined | null) => t?.kind === 'enemy'

// o jogador pode editar este token? (a interface usa pra travar os campos)
export const canEditToken = (role: Role, t: Token) => role === 'mestre' || !isEnemy(t)

export function canDo(role: Role, action: Action, state: TableState | null): boolean {
  if (role === 'mestre') return true
  if (!PLAYER_ACTIONS.has(action.type)) return false
  if (action.type === 'patchToken') {
    const t = state?.tokens.find(it => it.id === action.id)
    if (!t || isEnemy(t)) return false
  }
  if (action.type === 'sheet') {
    const t = state?.tokens.find(it => it.id === action.tokenId)
    if (!t || isEnemy(t)) return false
  }
  if (action.type === 'music' && action.m.op === 'set' && action.m.src.kind === 'file') return false
  return true
}
