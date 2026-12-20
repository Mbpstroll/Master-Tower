// Mesas da sessão (B-36) na tela: as abas e o "Trocar de mesa" do token.
// As regras ficam em table/session.ts; aqui só vira ação e troca a mesa onde estou.
import { useMemo } from 'react'
import { newId } from '../../table/state'
import { useStable } from '../../ui/useStable'
import { sfx } from '../sfx/player'
import type { Session } from '../../net/useSession'
import type { Token } from '../../table/types'
import type { BoardTab } from './BoardTabs'

const NONE: BoardTab[] = []

export function useBoards(session: Session, clearSel: () => void) {
  const { dispatch, isHost, board, setBoard } = session
  const list = session.session?.boards
  // só muda quando muda nome, liberada ou a lista (não a cada movimento de token)
  const key = JSON.stringify(list?.map(({ id, name, open }) => ({ id, name, open })) ?? [])
  const tabs = useMemo(() => JSON.parse(key) as BoardTab[], [key])

  const pick = useStable((id: string) => { clearSel(); setBoard(id); sfx('ui.tool') })
  const add = useStable(() => {
    const id = newId('m')
    dispatch({ type: 'addBoard', id, name: '' })
    pick(id) // o mestre já vai pra mesa nova, pra montar
  })
  const rename = useStable((b: string, name: string) => dispatch({ type: 'renameBoard', b, name }))
  const open = useStable((b: string, o: boolean) => dispatch({ type: 'openBoard', b, open: o }))
  const remove = useStable((b: string) => dispatch({ type: 'removeBoard', b }))

  // pra onde este token pode ir: o mestre leva qualquer token pra qualquer outra mesa; o jogador leva só
  // personagem (token de jogador) e só entre liberadas (ele nem recebe as escondidas)
  const others = useMemo(() => tabs.filter(b => b.id !== board && (isHost || b.open)), [isHost, tabs, board])
  const targetsFor = (t: Token | undefined): BoardTab[] => (t && (isHost || t.kind === 'player') ? others : NONE)
  // o jogador vai junto com o personagem; o mestre fica onde está (ele monta as mesas)
  const toBoard = useStable((id: string, to: string) => {
    if (!board) return
    dispatch({ type: 'tokenToBoard', b: board, id, to })
    if (isHost) clearSel(); else pick(to)
  })

  return { tabs, current: board, pick, add, rename, open, remove, targetsFor, toBoard }
}
