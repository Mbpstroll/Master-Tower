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
import { dndSkin } from './dnd5e'
import { towerSkin } from './tower'
import { store } from '../storage'
import type { PageProps, SheetSkin } from './types'
import type { ListKey, Sheet, SheetOp } from '../../sheet/types'
import type { Action, LogEntry, Token, TokenPatch } from '../../table/types'

const baseSkin: SheetSkin = {
  pages: [
    { id: 'char', label: 'Personagem', Page: CharacterPage },
    { id: 'combat', label: 'Combate', Page: CombatPage },
    { id: 'inv', label: 'Inventário', Page: InventoryPage },
    { id: 'notes', label: 'Anotações', Page: NotesPage },
  ],
  className: '',
  themes: false,
  rectKey: 'mesa-sheet-rect',
  width: 520,
}
// cada sistema pode ter telas e visual próprios (B-71); quem não tem usa o básico
const SKINS: Partial<Record<SystemId, SheetSkin>> = { dnd5e: dndSkin, free: towerSkin }
const THEME_KEY = 'mesa-sheet-theme'

interface Props {
  token: Token
  system: SystemId
  saved: Sheet | undefined // undefined = ficha ainda não mexida
  log: readonly LogEntry[] // chat sem as rolagens com dados 3D ainda rolando (B-17)
  rolling: ReadonlySet<string> // rolagens com dados 3D rolando
  dispatch: (a: Action) => void
  waitingInit: boolean // está no combate e ainda não tem iniciativa
  hostHere: boolean // tem mestre na mesa pra sortear?
  onPortrait?: (id: string, f: File) => void // sem isso, a pessoa não pode enviar arquivo
  onItemImage?: (tokenId: string, id: string, f: File) => void
  busy: boolean
  full: boolean // celular: tela cheia
  onHover: (over: boolean) => void // mouse em cima da ficha: a cena 3D descansa
  onClose: () => void
}

function SheetWindow({ token, system, saved, log, rolling, waitingInit, dispatch, hostHere, onPortrait, onItemImage, busy, full, onHover, onClose }: Props) {
  const skin = SKINS[system] ?? baseSkin
  const { ref, start } = useFloating(!full, skin.rectKey, skin.width)
  // abriu já embaixo do mouse parado: o pointerenter não vem
  useEffect(() => { onHover(!!ref.current?.matches(':hover')); return () => onHover(false) }, [ref, onHover])
  const [page, setPage] = useState('char')
  const [light, setLight] = useState(() => store.get(THEME_KEY) === 'claro')
  const flip = () => { setLight(!light); store.set(THEME_KEY, light ? 'escuro' : 'claro') }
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
    add: (list: ListKey) => {
      const id = newId('s')
      if (sheet[list].length < MAX_ITEMS[list]) dispatch({ type: 'sheet', tokenId: token.id, op: { op: 'add', list, id } })
      return id
    },
    onPortrait: onPortrait && (f => onPortrait(token.id, f)),
    onItemImage: onItemImage && ((id, f) => onItemImage(token.id, id, f)),
    busy,
    patchToken: (p: TokenPatch) => dispatch({ type: 'patchToken', id: token.id, patch: p }),
    refs,
    roll: (r, label, initiative) => {
      const id = rid(10)
      myRolls.add(id)
      setLastRoll(id)
      dispatch({ type: 'roll', rid: id, dice: r.dice, bonus: r.bonus, label: `${token.name} · ${label}`, ...(r.target ? { target: r.target } : {}), ...(initiative && waitingInit ? { init: token.id } : {}) })
    },
  }
  const img = useFileUrl(token.img).url
  const { Page } = skin.pages.find(p => p.id === page) ?? skin.pages[0]
  const tabs = (
    <nav className="sheet-tabs" role="tablist" aria-label="Páginas da ficha">
      {skin.pages.map(p => (
        <button key={p.id} role="tab" aria-selected={page === p.id} className={`sheet-tab ${page === p.id ? 'on' : ''}`} onClick={() => setPage(p.id)}>{p.label}</button>
      ))}
    </nav>
  )
  const close = <button className="x" onClick={onClose} aria-label="Fechar ficha">×</button>

  return (
    <section ref={ref} className={`sheet ${skin.className} ${skin.themes ? (light ? 'claro' : 'escuro') : ''}`} role="dialog" aria-label={`Ficha de ${token.name}`} onPointerEnter={() => onHover(true)} onPointerLeave={() => onHover(false)}>
      <div className="sheet-scroll">
        {skin.className
          ? <>
            {skin.Header && <header className="sheet-hero-top" onPointerDown={start('move')}><skin.Header {...props} /></header>}
            <div className="sheet-bar" onPointerDown={start('move')}>
              {tabs}
              {skin.themes && <button className="sheet-theme" onClick={flip}>
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M8 1.5a6.5 6.5 0 0 1 0 13z" fill="currentColor" /></svg>
                <span>{light ? 'Modo escuro' : 'Modo claro'}</span>
              </button>}
              {close}
            </div>
          </>
          : <header className="sheet-top" onPointerDown={start('move')}>
            <div className="sheet-portrait sm" style={{ background: token.color }}>
              {img ? <img src={img} alt="" /> : <span>{token.name.slice(0, 1)}</span>}
            </div>
            <div className="sheet-top-text">
              <h2>{token.name}</h2>
              <span className="sheet-system">{sys.name}</span>
            </div>
            {tabs}
            {close}
          </header>}
        <div className="sheet-body" role="tabpanel">
          <Page {...props} />
        </div>
      </div>
      {lastRoll && <RollToast key={lastRoll} rollId={lastRoll} log={log} rolling={rolling.has(lastRoll)} hostHere={hostHere} onClose={() => setLastRoll(null)} />}
      {!full && <div className="sheet-resize" onPointerDown={start('size')} title="Arraste pra mudar o tamanho" aria-hidden />}
    </section>
  )
}

export default memo(SheetWindow)
