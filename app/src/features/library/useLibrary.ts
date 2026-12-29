// Biblioteca do mestre na tela (B-62/B-33): salvar token pelo cartão dele e colocar de volta na mesa.
// Regras em library/library.ts; onde fica guardada em library/store.ts. Só o mestre usa.
import { useMemo, useState } from 'react'
import { entryFromToken, placeAction, removeEntry, shownFor, upsert, type LibraryEntry } from '../../library/library'
import { loadLibrary, saveLibrary } from '../../library/store'
import { newId } from '../../table/state'
import { useStable } from '../../ui/useStable'
import { sfx } from '../sfx/player'
import type { Session } from '../../net/useSession'
import type { Token } from '../../table/types'

export type LibraryTab = 'object' | LibraryEntry['kind']

export function useLibrary(session: Session, onPlaced: (tokenId: string) => void) {
  const { dispatch, isHost, state } = session
  const [list, setList] = useState<LibraryEntry[]>(() => (isHost ? loadLibrary() : []))
  const [error, setError] = useState('')
  const [tab, setTab] = useState<LibraryTab>('object') // fica aqui pra gaveta abrir de novo na mesma aba
  const system = state?.system ?? 'free'
  const boards = session.session?.boards

  // personagens que já estão em alguma mesa da sessão (não entram duas vezes) e nomes, pra numerar inimigo
  const tokens = useMemo(() => boards?.flatMap(b => b.tokens) ?? [], [boards])
  const libsKey = tokens.map(t => t.lib ?? '').join(',')
  const onTable = useMemo(() => new Set(libsKey.split(',').filter(Boolean)), [libsKey])

  const keep = (next: LibraryEntry[] | null, okSound = true) => {
    if (!next) { setError('A biblioteca está cheia (100 de cada tipo). Apague algum pra salvar.'); sfx('ui.error'); return false }
    if (!saveLibrary(next)) { setError('Não deu pra guardar no navegador (sem espaço?). Nada foi salvo.'); sfx('ui.error'); return false }
    setList(next); setError('')
    if (okSound) sfx('ui.open')
    return true
  }

  // salva ou atualiza (se o token veio de um item que ainda existe)
  const save = useStable((t: Token) => {
    if (!isHost || !state) return
    const prev = t.lib ? list.find(it => it.id === t.lib) : undefined
    const e = entryFromToken(t, state.sheets[t.id], system, newId('l'), Date.now(), prev)
    if (keep(upsert(list, e)) && t.lib !== e.id) dispatch({ type: 'patchToken', id: t.id, patch: { lib: e.id } })
  })
  const place = useStable((e: LibraryEntry) => {
    if (!isHost || (e.kind === 'character' && onTable.has(e.id))) return
    const id = newId('t')
    dispatch(placeAction(e, id, tokens.map(t => t.name)))
    onPlaced(id)
  })
  const remove = useStable((id: string) => keep(removeEntry(list, id), false))

  const characters = useMemo(() => shownFor(list, system, 'character'), [list, system])
  const enemies = useMemo(() => shownFor(list, system, 'enemy'), [list, system])
  // rótulo do botão no painel do token: null = sem botão (jogador)
  const saveLabel = (t: Token | undefined) => (!isHost || !t ? null : t.lib && list.some(it => it.id === t.lib) ? 'Atualizar na biblioteca' : 'Salvar na biblioteca')

  return { tab, setTab, characters, enemies, onTable, error, save, place, remove, saveLabel }
}
