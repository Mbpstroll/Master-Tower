// Abas das mesas da sessão (B-36), no alto da tela. Cada aba é uma mesa; clicar leva você pra ela.
// Mestre: vê todas, cria (até 3), importa de um arquivo, renomeia, exporta, libera/esconde e apaga a mesa aberta. A primeira não esconde nem apaga.
// Jogador: vê só as liberadas (o mestre nem manda as escondidas).
import { memo, useState } from 'react'
import { MAX_BOARD_NAME, MAX_BOARDS } from '../../table/session'
import FileButton from '../../ui/FileButton'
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
  busy: boolean // enviando ou lendo um arquivo
  onExport: (withPlayers: boolean) => void // a mesa aberta, num arquivo (B-37)
  onImport: (f: File) => void
}

function BoardTabs({ boards, current, isHost, onPick, onAdd, onRename, onOpen, onRemove, busy, onExport, onImport }: Props) {
  rendered('BoardTabs')
  const [editing, setEditing] = useState<string | null>(null) // aba sendo renomeada
  const [asking, setAsking] = useState(false) // "Apagar" pede confirmação aqui mesmo
  const [exporting, setExporting] = useState(false) // "Exportar" pergunta dos personagens aqui mesmo
  const [withPlayers, setWithPlayers] = useState(true)
  if (boards.length < 2 && !isHost) return null // jogador com uma mesa só: nada a escolher
  const cur = boards.find(b => b.id === current) ?? boards[0]
  const first = cur?.id === boards[0]?.id
  const pick = (id: string) => { setAsking(false); setExporting(false); setEditing(null); if (id !== cur?.id) onPick(id) }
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
        {isHost && boards.length < MAX_BOARDS && <FileButton className="board-tab board-import" accept=".mesa" disabled={busy} onFile={onImport}>Importar</FileButton>}
      </div>
      {isHost && cur && exporting && (
        <div className="board-actions">
          <label className="board-with"><input type="checkbox" checked={withPlayers} onChange={e => setWithPlayers(e.target.checked)} />Com os personagens dos jogadores</label>
          <button className="mini board-download" disabled={busy} onClick={() => { setExporting(false); onExport(withPlayers) }}>Baixar</button>
          <button className="mini" onClick={() => setExporting(false)}>Cancelar</button>
        </div>
      )}
      {isHost && cur && !exporting && (
        <div className="board-actions">
          <button className="mini board-rename" onClick={() => setEditing(cur.id)}>Renomear</button>
          <button className="mini board-export" onClick={() => { setAsking(false); setWithPlayers(true); setExporting(true) }}>Exportar</button>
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
