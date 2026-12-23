// Ficha do personagem: janela flutuante (B-59; no celular, tela cheia), dividida em páginas (abas).
// A mesa continua funcionando com ela aberta. O memo evita refazer a ficha a cada passo de um token sendo arrastado.
// Cada página fica num arquivo em ./pages. Toda mudança vira a ação { type: 'sheet', tokenId, op }.
import { memo, useEffect, useMemo, useState } from 'react'
import { useFloating } from './useFloating'
import RollToast from './RollToast'
import { sheetRefs } from '../../sheet/formula'
import { rid } from '../../net/ids'
import { myRolls } from '../../features/chat/myRolls'
import { getSystem } from '../../system'
import { newSheet } from '../../sheet/create'
import type { SystemId } from '../../system/types'
import { MAX_ITEMS } from '../../sheet/limits'
import { newId } from '../../table/state'
import { useFileUrl } from '../../assets/src'
import CharacterPage from './pages/CharacterPage'
import CombatPage from './pages/CombatPage'
import InventoryPage from './pages/InventoryPage'
import NotesPage from './pages/NotesPage'
import type { PageProps } from './types'
import type { ListKey, Sheet, SheetOp } from '../../sheet/types'
import type { Action, LogEntry, Token, TokenPatch } from '../../table/types'

const PAGES = [
  { id: 'char', label: 'Personagem', Page: CharacterPage },
  { id: 'combat', label: 'Combate', Page: CombatPage },
  { id: 'inv', label: 'Inventário', Page: InventoryPage },
  { id: 'notes', label: 'Anotações', Page: NotesPage },
] as const
type PageId = (typeof PAGES)[number]['id']

interface Props {
  token: Token
  system: SystemId
  saved: Sheet | undefined // undefined = ficha ainda não mexida
  log: readonly LogEntry[] // chat sem as rolagens com dados 3D ainda rolando (B-17)
  rolling: ReadonlySet<string> // rolagens com dados 3D rolando
  dispatch: (a: Action) => void
  hostHere: boolean // tem mestre na mesa pra sortear?
  full: boolean // celular: tela cheia
  onHover: (over: boolean) => void // mouse em cima da ficha: a cena 3D descansa
  onClose: () => void
}

function SheetWindow({ token, system, saved, log, rolling, dispatch, hostHere, full, onHover, onClose }: Props) {
  const { ref, start } = useFloating(!full)
  // abriu já embaixo do mouse parado: o pointerenter não vem
  useEffect(() => { onHover(!!ref.current?.matches(':hover')); return () => onHover(false) }, [ref, onHover])
  const [page, setPage] = useState<PageId>('char')
  const sys = getSystem(system)
  // ficha ainda não mexida: mostra a em branco do sistema (ela nasce no mestre na primeira mudança)
  const sheet = useMemo(() => saved ?? newSheet(sys), [saved, sys])
  const refs = useMemo(() => sheetRefs(sheet, sys), [sheet, sys])
  // última rolagem pedida daqui: a ficha pode estar cobrindo o chat, então o resultado aparece nela também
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
  const img = useFileUrl(token.img).url
  const { Page } = PAGES.find(p => p.id === page) ?? PAGES[0]

  return (
    <section ref={ref} className="sheet" role="dialog" aria-label={`Ficha de ${token.name}`} onPointerEnter={() => onHover(true)} onPointerLeave={() => onHover(false)}>
      <header className="sheet-top" onPointerDown={start('move')}>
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
      {!full && <div className="sheet-resize" onPointerDown={start('size')} title="Arraste pra mudar o tamanho" aria-hidden />}
    </section>
  )
}

export default memo(SheetWindow)
