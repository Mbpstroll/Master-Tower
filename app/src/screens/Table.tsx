// Tela da mesa: junta a cena 3D, as etiquetas e os painéis.
// Toda mudança na mesa sai daqui como uma ação: session.dispatch({ type, ... }).
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Canvas } from '@react-three/fiber'
import Scene, { type ControlsRef, type GroundFn, type Selection } from '../scene/Scene'
import type { LabelRefs } from '../scene/Labels'
import { newId, tokenDefaults } from '../table/state'
import { uploadGlb, uploadMapImage, uploadPortrait } from '../assets/claudeSource'
import { useLivePositions } from './useLivePositions'
import TokenLabels from '../ui/TokenLabels'
import PeopleList from '../ui/PeopleList'
import MapPanel from '../ui/MapPanel'
import ViewPanel from '../ui/ViewPanel'
import AddPanel from '../ui/AddPanel'
import NewTokenForm from '../ui/NewTokenForm'
import TokenInspector from '../ui/TokenInspector'
import AssetInspector from '../ui/AssetInspector'
import ChatPanel from '../ui/chat/ChatPanel'
import Toolbar from '../ui/Toolbar'
import { toolForKey, type Tool } from '../ui/tools'
import SheetWindow from '../ui/sheet/SheetWindow'
import { getSystem } from '../system'
import { newSheet } from '../sheet/create'
import type { Runtime } from '../net/types'
import type { Session } from '../net/useSession'
import type { AssetRef, Pos, PropKind, TableAsset, TokenInit } from '../table/types'

// tela estreita (celular): sem barra de ferramentas, a mesa fica sempre em Selecionar (B-32)
const NARROW = '(max-width: 760px)'
const subNarrow = (cb: () => void) => { const m = matchMedia(NARROW); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) }
const useNarrow = () => useSyncExternalStore(subNarrow, () => matchMedia(NARROW).matches)

const errCode = (e: unknown) => (e && typeof e === 'object' && 'code' in e ? e.code : undefined)

export default function Table({ rt, session }: { rt: Runtime; session: Session }) {
  const { state, isHost, peers, code, dispatch } = session
  const [sel, setSel] = useState<Selection>(null)
  const [newTok, setNewTok] = useState(false) // formulário de "+ Token" aberto
  const [sheetFor, setSheetFor] = useState<string | null>(null) // id do token com a ficha aberta
  // selecionar um token ou objeto na mesa fecha o formulário
  const pick = useCallback((s: Selection) => { setSel(s); if (s) setNewTok(false) }, [])
  const [toolPick, setToolPick] = useState<Tool>('select') // ferramenta da barra (só deste navegador)
  const narrow = useNarrow()
  const tool: Tool = narrow ? 'select' : toolPick
  const selecting = tool === 'select' // só Selecionar muda coisas na mesa (B-24)
  const setTool = useCallback((t: Tool) => {
    setToolPick(t)
    // Mover não mexe em nada: fecha o painel aberto e tira o cursor de "agarrar" que ficou do token
    if (t !== 'select') { setSel(null); document.body.style.cursor = '' }
  }, [])
  const [snap, setSnap] = useState(true)
  const [showGrid, setShowGrid] = useState(true)
  const [toast, setToast] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [chatOpen, setChatOpen] = useState(() => !matchMedia('(max-width: 760px)').matches)
  const controlsRef: ControlsRef = useRef(null)
  const labelRefs: LabelRefs = useRef({})
  const toastT = useRef<ReturnType<typeof setTimeout>>(undefined)
  const stateRef = useRef(state)
  stateRef.current = state

  const live = useLivePositions(state, peers)
  const { tokens, assets } = live

  useEffect(() => { if (code) history.replaceState(null, '', '#' + code) }, [code])

  const say = useCallback((msg: string) => { setToast(msg); clearTimeout(toastT.current); toastT.current = setTimeout(() => setToast(null), 4500) }, [])
  const onError = useCallback(() => say('Não consegui abrir esse arquivo 3D. Use um .glb sem compressão Draco.'), [say])

  // ---- arrastar e soltar ----
  const onDrag = useCallback((k: 't' | 'a', id: string, pos: Pos | null) => {
    live.setLocal(`${k}:${id}`, pos)
    session.setDrag(pos ? { k, id, x: pos.x, y: pos.y, z: pos.z } : null)
  }, [live, session])
  const onDrop = useCallback((k: 't' | 'a', id: string, pos: Pos) => {
    dispatch(k === 't' ? { type: 'moveToken', id, pos } : { type: 'moveAsset', id, pos })
    if (!isHost) live.markPending(`${k}:${id}`, pos)
    live.setLocal(`${k}:${id}`, null)
    session.setDrag(null)
  }, [dispatch, isHost, live, session])

  // mestre: reassenta tudo no chão quando o mapa carrega ou muda de escala
  const onSettle = useCallback((groundY: GroundFn) => {
    const s = stateRef.current
    if (!s) return
    const heights: Record<string, number> = {}
    for (const it of [...s.tokens, ...s.assets]) heights[it.id] = groundY(it.x, it.z)
    dispatch({ type: 'settle', heights })
  }, [dispatch])

  const token = sel?.type === 'token' ? state?.tokens.find(t => t.id === sel.id) : null
  const asset = sel?.type === 'asset' ? state?.assets.find(a => a.id === sel.id) : null
  // a ficha fecha sozinha se o token sumir
  const sheetToken = sheetFor ? state?.tokens.find(t => t.id === sheetFor && t.kind === 'player') : null

  const removeSel = useCallback(() => {
    if (!sel || !isHost) return
    dispatch({ type: 'remove', kind: sel.type, id: sel.id })
    setSel(null)
  }, [sel, isHost, dispatch])

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName ?? '')) return
      // ficha aberta: Esc fecha a ficha e as teclas da mesa ficam paradas
      if (sheetFor) { if (e.key === 'Escape') setSheetFor(null); return }
      // atalhos da barra (V, H...); com Ctrl/Cmd/Alt é atalho do navegador (Ctrl+V cola)
      if (!narrow && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const t = toolForKey(e.key, isHost)
        if (t) { setTool(t); return }
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel && isHost) removeSel()
      if (e.key === 'Escape') setSel(null)
      if (asset && isHost && (e.key === 'q' || e.key === 'e')) dispatch({ type: 'patchAsset', id: asset.id, patch: { rot: (asset.rot || 0) + (e.key === 'q' ? 1 : -1) * Math.PI / 4 } })
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })

  const cam = (pos: [number, number, number]) => {
    const c = controlsRef.current
    if (!c) return
    c.object.position.set(...pos); c.target.set(0, 0, 0); c.update()
  }

  // ---- arquivos (versão de teste: upload pro Claude) ----
  const upload = async <T,>(label: string, fn: () => Promise<T>): Promise<T | null> => {
    if (!rt.assets) { say('Seu acesso a esta página não permite enviar arquivos.'); return null }
    setBusy(label)
    try { return await fn() }
    catch (e) { say(e instanceof Error && e.message && !errCode(e) ? e.message : errCode(e) === 'too_large' ? 'Arquivo grande demais (máximo 20 MB).' : 'Não consegui enviar o arquivo. Tente de novo.'); return null }
    finally { setBusy(null) }
  }
  const glbOk = (f: File) => /\.glb$/i.test(f.name) || (say('Use um arquivo .glb (arquivo único).'), false)

  const onMapGlb = async (f: File) => {
    if (!glbOk(f)) return
    const src = await upload('Enviando mapa 3D…', () => uploadGlb(rt, f))
    if (src) dispatch({ type: 'setMap', map: { kind: 'glb', src, name: f.name.slice(0, 60), scale: 1 } })
  }
  const onMapImage = async (f: File) => {
    const src = await upload('Enviando imagem…', () => uploadMapImage(rt, f))
    if (src) dispatch({ type: 'setMap', map: { kind: 'image', src, name: f.name.slice(0, 60), scale: 1 } })
  }
  // "+ Token" abre o formulário; o token só entra na mesa no "Adicionar"
  const openNewToken = () => { setSel(null); setNewTok(true) }
  const addToken = async (init: TokenInit, image: File | null) => {
    let img: string | null = null
    if (image) {
      img = await upload('Enviando imagem…', () => uploadPortrait(rt, image))
      if (!img) return // falhou: o formulário continua aberto
    }
    const id = newId('t')
    dispatch({ type: 'addToken', id, init: { ...init, img } })
    setNewTok(false)
    setSel({ type: 'token', id })
  }
  const addAsset = (kind: TableAsset['kind'], name: string, src?: AssetRef) => {
    const id = newId('a')
    dispatch({ type: 'addAsset', id, kind, name, src })
    setSel({ type: 'asset', id })
  }
  const onAssetGlb = async (f: File) => {
    if (!glbOk(f)) return
    const src = await upload('Enviando asset 3D…', () => uploadGlb(rt, f))
    if (src) addAsset('glb', f.name.replace(/\.\w+$/, '').slice(0, 40), src)
  }
  const onPortrait = async (f: File) => {
    const id = await upload('Enviando imagem…', () => uploadPortrait(rt, f))
    if (id && token) dispatch({ type: 'patchToken', id: token.id, patch: { img: id } })
  }

  if (!state) {
    return (
      <div className="lobby"><div className="card">
        <h1>Mesa {code}</h1>
        <p className="muted">{session.error || 'Carregando a mesa…'}</p>
        <button className="btn" onClick={session.leave}>Voltar</button>
      </div></div>
    )
  }

  // ficha que ainda não foi mexida: as barras extras são as do modelo do sistema
  const blankSheet = newSheet(getSystem(state.system))

  return (
    <div className={`app ${chatOpen ? 'chat-open' : ''} tool-${tool}`}>
      {/* com a ficha aberta a mesa fica por baixo: só redesenha quando algo muda (poupa a placa de vídeo) */}
      <Canvas frameloop={sheetToken ? 'demand' : 'always'} shadows dpr={[1, 2]} camera={{ position: [0, 11, 19], fov: 45 }} onPointerMissed={() => { if (selecting) setSel(null) }}>
        <Scene {...{ map: state.map, tokens, assets, sel, setSel: pick, snap, showGrid, controlsRef, onError, labelRefs, onDrag, onDrop }}
          onSettle={isHost ? onSettle : null} canDragAssets={isHost} interactive={selecting} />
      </Canvas>

      <TokenLabels tokens={tokens} sel={sel} labelRefs={labelRefs}
        extraBars={t => (t.kind === 'player' ? (state.sheets?.[t.id] ?? blankSheet).bars : [])} />

      <header className="top">
        <h1>Mesa de RPG</h1>
        <span className="pill code-pill">Código <b>{code}</b>
          <button className="mini" onClick={() => {
            // na conexão direta copia o link pronto (quem abre já cai na mesa com o código preenchido)
            const text = session.direct ? `${location.origin}${location.pathname}#${code ?? ''}` : (code ?? '')
            navigator.clipboard?.writeText(text).then(() => say(session.direct ? 'Link da mesa copiado.' : 'Código copiado.'), () => say(`O código é ${code}`))
          }}>Copiar</button>
        </span>
        <span className="pill system-pill">{getSystem(state.system).short}</span>
        <span className={`pill ${session.connected ? '' : 'off'}`}>{session.connected ? (isHost ? 'Você é o mestre' : 'Jogador') : session.direct ? 'Sem conexão com o mestre' : 'Reconectando…'} <span className="ver">v{session.rev}</span></span>
      </header>

      {!narrow && <Toolbar tool={tool} setTool={setTool} isHost={isHost} />}

      <aside className="panel left">
        <PeopleList peers={peers} isHost={isHost} />
        {isHost && <MapPanel map={state.map} busy={busy} dispatch={dispatch} onGlb={onMapGlb} onImage={onMapImage} />}
        <ViewPanel {...{ cam, showGrid, setShowGrid, snap, setSnap }} />
        {isHost && <AddPanel busy={busy} onAddToken={openNewToken} onAddProp={(k: PropKind, n: string) => addAsset(k, n)} onGlb={onAssetGlb} />}
        <button className="btn wide ghost" onClick={session.leave}>Sair da mesa</button>
      </aside>

      {newTok && isHost && state && (
        <NewTokenForm defaults={tokenDefaults(state.tokens.length + 1)} canUpload={!!rt.assets} busy={busy}
          onAdd={addToken} onCancel={() => setNewTok(false)} />
      )}
      {token && !newTok && (
        <TokenInspector token={token} isHost={isHost} canUpload={!!rt.assets} busy={busy}
          patch={p => dispatch({ type: 'patchToken', id: token.id, patch: p })}
          extraBars={token.kind === 'player' ? (state.sheets?.[token.id] ?? blankSheet).bars : []}
          patchBar={(id, p) => dispatch({ type: 'sheet', tokenId: token.id, op: { op: 'patch', list: 'bars', id, patch: p } })}
          onPortrait={onPortrait} onOpenSheet={() => setSheetFor(token.id)} onRemove={removeSel} onClose={() => setSel(null)} />
      )}
      {asset && isHost && (
        <AssetInspector asset={asset} patch={p => dispatch({ type: 'patchAsset', id: asset.id, patch: p })}
          onRemove={removeSel} onClose={() => setSel(null)} />
      )}

      <ChatPanel log={state.log} dispatch={dispatch} hostHere={peers.some(p => p.presence?.role === 'mestre')} open={chatOpen} setOpen={setChatOpen} />

      {sheetToken && <SheetWindow token={sheetToken} state={state} dispatch={dispatch} hostHere={peers.some(p => p.presence?.role === 'mestre')} onClose={() => setSheetFor(null)} />}

      <footer className="hint">
        {selecting
          ? <>Arraste tokens{isHost ? ' e objetos' : ''} · botão esquerdo no vazio gira a câmera · direito move · roda dá zoom{isHost ? ' · Q/E giram objeto · Delete remove' : ''}</>
          : <>Mover: botão esquerdo arrasta a câmera · direito gira · roda dá zoom · tokens{isHost ? ' e objetos' : ''} travados · V volta pra Selecionar</>}
      </footer>

      {busy && <div className="toast info" role="status">{busy}</div>}
      {!busy && (toast || session.saveErr) && <div className="toast" role="status">{toast || session.saveErr}</div>}
    </div>
  )
}
