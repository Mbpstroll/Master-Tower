// Abas das mesas da sessão (B-36), no alto da tela. Cada aba é uma mesa; clicar leva você pra ela.
// Mestre: vê todas, cria (até 3), renomeia, libera/esconde e apaga a mesa aberta. A primeira não esconde nem apaga.
// Jogador: vê só as liberadas (o mestre nem manda as escondidas).
import { memo, useState } from 'react'
import { MAX_BOARD_NAME, MAX_BOARDS } from '../../table/session'
import { rendered } from '../../renders'

export interface BoardTab { id: string; name: string; open: boolean }

interface Props {
  boards: BoardTab[]
  current: string | undefined
  isHost: boolean
  onPick: (id: string) => void
  onAdd: () => void
  onRename: (id: string, name: string) => void
  onOpen: (id: string, open: boolean) => void
  onRemove: (id: string) => void
}

function BoardTabs({ boards, current, isHost, onPick, onAdd, onRename, onOpen, onRemove }: Props) {
  rendered('BoardTabs')
  const [editing, setEditing] = useState<string | null>(null) // aba sendo renomeada
  const [asking, setAsking] = useState(false) // "Apagar" pede confirmação aqui mesmo
  if (boards.length < 2 && !isHost) return null // jogador com uma mesa só: nada a escolher
  const cur = boards.find(b => b.id === current) ?? boards[0]
  const first = cur?.id === boards[0]?.id
  const pick = (id: string) => { setAsking(false); setEditing(null); if (id !== cur?.id) onPick(id) }
  return (
    <nav className="board-tabs" aria-label="Mesas da sessão" data-current={cur?.id}>
      <div className="board-row" role="tablist">
        {boards.map(b => (editing === b.id
          ? <input key={b.id} className="board-name" autoFocus defaultValue={b.name} maxLength={MAX_BOARD_NAME} aria-label="Nome da mesa"
            onBlur={e => { onRename(b.id, e.target.value); setEditing(null) }}
            onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setEditing(null) }} />
          : <button key={b.id} role="tab" className={`board-tab ${b.id === cur?.id ? 'on' : ''} ${b.open ? '' : 'hidden-board'}`}
            aria-selected={b.id === cur?.id} data-board={b.id} title={b.open ? undefined : 'Escondida: os jogadores não veem esta mesa'}
            onClick={() => pick(b.id)} onDoubleClick={() => isHost && setEditing(b.id)}>
            {b.name}{!b.open && <span className="board-flag"> · escondida</span>}
          </button>))}
        {isHost && boards.length < MAX_BOARDS && <button className="board-tab board-add" onClick={onAdd} title="Nova mesa (nasce escondida)" aria-label="Nova mesa">+</button>}
      </div>
      {isHost && cur && (
        <div className="board-actions">
          <button className="mini board-rename" onClick={() => setEditing(cur.id)}>Renomear</button>
          {!first && <button className="mini board-open" onClick={() => onOpen(cur.id, !cur.open)}>{cur.open ? 'Esconder' : 'Liberar'}</button>}
          {!first && (asking
            ? <>Apagar "{cur.name}"? Personagens vão pra {boards[0].name}.
              <button className="mini board-remove-yes" onClick={() => { setAsking(false); onRemove(cur.id) }}>Sim</button>
              <button className="mini" onClick={() => setAsking(false)}>Não</button></>
            : <button className="mini board-remove" onClick={() => setAsking(true)}>Apagar</button>)}
        </div>
      )}
    </nav>
  )
}

// memo: só redesenha quando as props mudam (a mesa redesenha a cada movimento de token)
export default memo(BoardTabs)
