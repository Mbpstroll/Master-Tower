// Abas das mesas da sessão (B-36), na barra de cima. Cada aba é uma mesa; clicar leva você pra ela.
// Mestre: vê todas; clicar na aba aberta abre o menu dela (BoardMenu) e o "+" adiciona outra, até 3.
// Jogador: vê só as liberadas (o mestre nem manda as escondidas).
import { memo, useState } from 'react'
import { MAX_BOARDS } from '../../table/session'
import FileButton from '../../ui/FileButton'
import type { Pop } from '../../ui/usePop'
import { rendered } from '../../renders'
import BoardMenu from './BoardMenu'

export interface BoardTab { id: string; name: string; open: boolean }

interface Props {
  boards: BoardTab[]
  current: string | undefined
  isHost: boolean
  pop: Pop | null
  onPop: (p: Pop) => void
  onClose: () => void
  onPick: (id: string) => void
  onAdd: () => void
  onRename: (id: string, name: string) => void
  onOpen: (id: string, open: boolean) => void
  onRemove: (id: string) => void
  busy: boolean // enviando ou lendo um arquivo
  onExport: (withPlayers: boolean) => void // a mesa aberta, num arquivo (B-37)
  onImport: (f: File) => void
}

function BoardTabs({ boards, current, isHost, pop, onPop, onClose, onPick, onAdd, onRename, onOpen, onRemove, busy, onExport, onImport }: Props) {
  rendered('BoardTabs')
  const [x, setX] = useState(0) // a janela abre embaixo do botão clicado
  if (boards.length < 2 && !isHost) return null // jogador com uma mesa só: nada a escolher
  const cur = boards.find(b => b.id === current) ?? boards[0]
  const toggle = (p: Pop, el: HTMLElement) => { setX(el.offsetLeft); onPop(p) }
  return (
    <nav className="board-tabs" aria-label="Mesas da sessão" data-current={cur?.id} data-pop="mesa nova">
      <div className="board-row" role="tablist">
        {boards.map(b => {
          const on = b.id === cur?.id, menu = on && isHost
          return (
            <button key={b.id} role="tab" className={`board-tab ${on ? 'on' : ''} ${b.open ? '' : 'hidden-board'}`} data-board={b.id}
              aria-selected={on} aria-haspopup={menu ? 'dialog' : undefined} aria-expanded={menu ? pop === 'mesa' : undefined}
              title={menu ? 'Abrir o menu da mesa' : b.open ? `Ir pra ${b.name}` : 'Escondida dos jogadores'}
              onClick={e => { if (menu) toggle('mesa', e.currentTarget); else if (!on) { onClose(); onPick(b.id) } }}>
              <span className="board-label">{b.name}</span>
              {!b.open && <svg viewBox="0 0 20 20" width="17" height="17" role="img" aria-label="escondida"><path d="M2.5 10s2.7-5 7.5-5 7.5 5 7.5 5-2.7 5-7.5 5-7.5-5-7.5-5zM4 16.5L16 3.5" /></svg>}
              {menu && <svg viewBox="0 0 18 18" width="13" height="13" aria-hidden><path d="M4 7l5 5 5-5" /></svg>}
            </button>
          )
        })}
      </div>
      {isHost && boards.length < MAX_BOARDS && <button className="board-add" onClick={e => toggle('nova', e.currentTarget)} aria-expanded={pop === 'nova'} title="Adicionar mesa" aria-label="Adicionar mesa">+</button>}
      {isHost && cur && pop === 'mesa' && (
        <BoardMenu key={cur.id} board={cur} first={boards[0]} x={x} busy={busy} onClose={onClose} onRename={onRename} onOpen={onOpen} onRemove={onRemove} onExport={onExport} />
      )}
      {isHost && boards.length < MAX_BOARDS && pop === 'nova' && (
        <div className="win board-new" role="dialog" aria-label="Adicionar mesa" style={{ left: x }}>
          <button className="x" onClick={onClose} aria-label="Fechar">×</button>
          <h2>Adicionar mesa</h2>
          <button className="btn primary big board-empty" onClick={() => { onClose(); onAdd() }}><b>Mesa vazia</b>Você escolhe o mapa depois</button>
          <FileButton className="btn big board-import" accept=".mesa" disabled={busy} onFile={f => { onClose(); onImport(f) }}><b>Importar arquivo</b>Uma mesa exportada, em .mesa</FileButton>
          <p className="note">Ela nasce escondida. Cabem {MAX_BOARDS} mesas por sessão.</p>
        </div>
      )}
    </nav>
  )
}

// memo: só redesenha quando as props mudam (a mesa redesenha a cada movimento de token)
export default memo(BoardTabs)
