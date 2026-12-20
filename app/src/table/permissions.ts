// Quem pode fazer o quê. O mestre faz tudo.
// Jogador: move qualquer token, edita token de jogador e rola dados.
// Inimigo: o jogador só move; vida, mana, nome, imagem e cor são só do mestre (B-01). O tipo não muda depois de criado.
// Ficha (B-02): qualquer jogador edita a ficha de qualquer token de jogador (não existe dono; o mestre combina na conversa).
// Adicionar e retirar tokens e objetos: só o mestre.
// Mensagem de texto (B-22): qualquer um manda; ninguém apaga.
// Desenho e área (B-28, B-29): qualquer um desenha, apaga qualquer traço e cria/remove qualquer área; "Limpar tudo" só o mestre.
// Paredes (B-35): só o mestre põe, muda, apaga e limpa, e só ele abre, fecha e destranca porta.
// Chão (B-54) e névoa (B-30): só o mestre. Com a névoa, o jogador não mexe no que não vê.
// Música (B-04): qualquer um toca, pausa, pula, troca, liga a repetição e tira, inclusive a dos outros;
// arquivo de áudio só o mestre coloca (o jogador só por link do YouTube).
// Combate (B-16): o mestre monta, ordena e encerra; o jogador rola a iniciativa de token de jogador e passa a vez
// quando ela é de um token de jogador.
// Mesas (B-36): o jogador só age em mesa liberada; criar, renomear, liberar, esconder e apagar mesa é do mestre;
// o jogador leva token de jogador de uma mesa liberada pra outra.
import { tokenShown } from './fog'
import { boardOf, boardView, isBoardAction } from './session'
import type { Action, ActionType, PlayerAction, Role, SessionState, TableState, Token } from './types'

const PLAYER_ACTIONS: ReadonlySet<ActionType> = new Set<PlayerAction['type']>(['moveToken', 'patchToken', 'roll', 'sheet', 'addStroke', 'eraseStroke', 'addArea', 'removeArea', 'say', 'music', 'combat'])

export const isEnemy = (t: Pick<Token, 'kind'> | undefined | null) => t?.kind === 'enemy'

// o jogador pode editar este token? (a interface usa pra travar os campos)
export const canEditToken = (role: Role, t: Token) => role === 'mestre' || !isEnemy(t)

export function canDo(role: Role, action: Action, state: TableState | null): boolean {
  if (role === 'mestre') return true
  if (!PLAYER_ACTIONS.has(action.type)) return false
  if (action.type === 'moveToken') {
    const t = state?.tokens.find(it => it.id === action.id)
    if (t && state && !tokenShown(state.fog, t)) return false
  }
  if (action.type === 'patchToken') {
    const t = state?.tokens.find(it => it.id === action.id)
    if (!t || isEnemy(t)) return false
  }
  if (action.type === 'sheet') {
    const t = state?.tokens.find(it => it.id === action.tokenId)
    if (!t || isEnemy(t)) return false
  }
  if (action.type === 'music' && action.m.op === 'set' && action.m.src.kind === 'file') return false
  // iniciativa (B-16): o jogador rola e pega a DES só de token de jogador que está no combate
  if (action.type === 'roll' && action.init) {
    const t = state?.tokens.find(it => it.id === action.init)
    if (!t || isEnemy(t) || !state?.combat?.list.some(e => e.id === t.id)) return false
  }
  if (action.type === 'combat') {
    const c = action.c, cb = state?.combat
    if (!cb) return false
    if (c.op === 'fixed' || c.op === 'add') {
      const t = state?.tokens.find(it => it.id === c.id)
      // add: jogador põe token de jogador (invocação); inimigo só o mestre
      return !!t && !isEnemy(t) && (c.op === 'add' || cb.list.some(e => e.id === t.id))
    }
    // passar a vez: só quando a vez é de um token de jogador (não existe dono de token)
    if (c.op === 'next') {
      const t = cb.turn ? state?.tokens.find(it => it.id === cb.turn) : null
      return !!t && !isEnemy(t)
    }
    return false
  }
  return true
}

// a mesma regra numa sessão com várias mesas: confere a mesa da ação e depois a regra de dentro dela
export function canDoSession(role: Role, action: Action, s: SessionState | null): boolean {
  if (role === 'mestre') return true
  if (!s) return false
  if (isBoardAction(action)) {
    if (action.type !== 'tokenToBoard') return false
    const from = boardOf(s, action.b), to = boardOf(s, action.to), t = from?.tokens.find(it => it.id === action.id)
    return !!from?.open && !!to?.open && !!t && !isEnemy(t)
  }
  const board = boardOf(s, action.b)
  return !!board?.open && canDo(role, action, boardView(s, board.id)!)
}
