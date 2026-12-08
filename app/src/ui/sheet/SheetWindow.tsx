// Ficha do personagem: janela grande por cima da mesa, dividida em páginas (abas).
// Cada página fica num arquivo em ./pages. Toda mudança vira a ação { type: 'sheet', tokenId, op }.
import { useEffect, useMemo, useState } from 'react'
import RollToast from './RollToast'
import { sheetRefs } from '../../sheet/formula'
import { rid } from '../../net/ids'
import { myRolls } from '../chat/myRolls'
import { getSystem } from '../../system'
import { newSheet } from '../../sheet/create'
import { MAX_ITEMS } from '../../sheet/limits'
import { newId } from '../../table/state'
import { srcUrl } from '../../assets/src'
import CharacterPage from './pages/CharacterPage'
import CombatPage from './pages/CombatPage'
import InventoryPage from './pages/InventoryPage'
import NotesPage from './pages/NotesPage'
import type { PageProps } from './types'
import type { ListKey, SheetOp } from '../../sheet/types'
import type { Action, LogEntry, TableState, Token, TokenPatch } from '../../table/types'

const PAGES = [
  { id: 'char', label: 'Personagem', Page: CharacterPage },
  { id: 'combat', label: 'Combate', Page: CombatPage },
  { id: 'inv', label: 'Inventário', Page: InventoryPage },
  { id: 'notes', label: 'Anotações', Page: NotesPage },
] as const
type PageId = (typeof PAGES)[number]['id']

interface Props {
  token: Token
  state: TableState
  log: readonly LogEntry[] // chat sem as rolagens com dados 3D ainda rolando (B-17)
  rolling: ReadonlySet<string> // rolagens com dados 3D rolando
  dispatch: (a: Action) => void
  hostHere: boolean // tem mestre na mesa pra sortear?
  onClose: () => void
}

export default function SheetWindow({ token, state, log, rolling, dispatch, hostHere, onClose }: Props) {
  const [page, setPage] = useState<PageId>('char')
  const sys = getSystem(state.system)
  const saved = state.sheets?.[token.id]
  // ficha ainda não mexida: mostra a em branco do sistema (ela nasce no mestre na primeira mudança)
  const sheet = useMemo(() => saved ?? newSheet(sys), [saved, sys])
  const refs = useMemo(() => sheetRefs(sheet, sys), [sheet, sys])
  // última rolagem pedida daqui: o chat fica por baixo da ficha, então o resultado aparece na própria ficha
  const [lastRoll, setLastRoll] = useState<string | null>(null)
  useEffect(() => {
    if (!lastRoll) return
    const t = setTimeout(() => setLastRoll(null), 12000)
    return () => clearTimeout(t)
  }, [lastRoll])

  const props: PageProps = {
    token, sheet, sys,
    op: (o: SheetOp) => dispatch({ type: 'sheet', tokenId: token.id, op: o }),
    add: (list: ListKey) => { if (sheet[list].length < MAX_ITEMS[list]) dispatch({ type: 'sheet', tokenId: token.id, op: { op: 'add', list, id: newId('s') } }) },
    patchToken: (p: TokenPatch) => dispatch({ type: 'patchToken', id: token.id, patch: p }),
    refs,
    roll: (r, label) => {
      const id = rid(10)
      myRolls.add(id)
      setLastRoll(id)
      dispatch({ type: 'roll', rid: id, dice: r.dice, bonus: r.bonus, label: `${token.name} · ${label}`, ...(r.target ? { target: r.target } : {}) })
    },
  }
  const img = srcUrl(token.img)
  const { Page } = PAGES.find(p => p.id === page) ?? PAGES[0]

  return (
    <div className="sheet-backdrop" onPointerDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <section className="sheet" role="dialog" aria-label={`Ficha de ${token.name}`}>
        <header className="sheet-top">
          <div className="sheet-portrait sm" style={{ background: token.color }}>
            {img ? <img src={img} alt="" /> : <span>{token.name.slice(0, 1)}</span>}
          </div>
          <div className="sheet-top-text">
            <h2>{token.name}</h2>
            <span className="sheet-system">{sys.name}</span>
          </div>
          <nav className="sheet-tabs" role="tablist" aria-label="Páginas da ficha">
            {PAGES.map(p => (
              <button key={p.id} role="tab" aria-selected={page === p.id} className={`sheet-tab ${page === p.id ? 'on' : ''}`} onClick={() => setPage(p.id)}>{p.label}</button>
            ))}
          </nav>
          <button className="x" onClick={onClose} aria-label="Fechar ficha">×</button>
        </header>
        <div className="sheet-body" role="tabpanel">
          <Page {...props} />
        </div>
        {lastRoll && <RollToast key={lastRoll} rollId={lastRoll} log={log} rolling={rolling.has(lastRoll)} hostHere={hostHere} onClose={() => setLastRoll(null)} />}
      </section>
    </div>
  )
}
