// Tela da mesa: junta a cena 3D, as etiquetas e os painéis.
// Toda mudança na mesa sai daqui como uma ação: session.dispatch({ type, ... }).
import { useCallback, useEffect, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import Scene from '../scene/Scene'
import { newId } from '../table/state'
import { uploadGlb, uploadMapImage, uploadPortrait } from '../assets/claudeSource'
import { useLivePositions } from './useLivePositions'
import TokenLabels from '../ui/TokenLabels'
import PeopleList from '../ui/PeopleList'
import MapPanel from '../ui/MapPanel'
import ViewPanel from '../ui/ViewPanel'
import AddPanel from '../ui/AddPanel'
import TokenInspector from '../ui/TokenInspector'
import AssetInspector from '../ui/AssetInspector'
import ChatPanel from '../ui/chat/ChatPanel'

export default function Table({ rt, session }) {
  const { state, isHost, peers, code, dispatch } = session
  const [sel, setSel] = useState(null)
  const [snap, setSnap] = useState(true)
  const [showGrid, setShowGrid] = useState(true)
  const [toast, setToast] = useState(null)
  const [busy, setBusy] = useState(null)
  const [chatOpen, setChatOpen] = useState(() => !matchMedia('(max-width: 760px)').matches)
  const controlsRef = useRef()
  const labelRefs = useRef({})
  const toastT = useRef()
  const stateRef = useRef(state)
  stateRef.current = state

  const live = useLivePositions(state, peers)
  const { tokens, assets } = live

  useEffect(() => { if (code) history.replaceState(null, '', '#' + code) }, [code])

  const say = useCallback(msg => { setToast(msg); clearTimeout(toastT.current); toastT.current = setTimeout(() => setToast(null), 4500) }, [])
  const onError = useCallback(() => say('Não consegui abrir esse arquivo 3D. Use um .glb sem compressão Draco.'), [say])

  // ---- arrastar e soltar ----
  const onDrag = useCallback((k, id, pos) => {
    live.setLocal(`${k}:${id}`, pos)
    session.setDrag(pos ? { k, id, x: pos.x, y: pos.y, z: pos.z } : null)
  }, [live, session])
  const onDrop = useCallback((k, id, pos) => {
    dispatch(k === 't' ? { type: 'moveToken', id, pos } : { type: 'moveAsset', id, pos })
    if (!isHost) live.markPending(`${k}:${id}`, pos)
    live.setLocal(`${k}:${id}`, null)
    session.setDrag(null)
  }, [dispatch, isHost, live, session])

  // mestre: reassenta tudo no chão quando o mapa carrega ou muda de escala
  const onSettle = useCallback(groundY => {
    const s = stateRef.current
    if (!s) return
    const heights = {}
    for (const it of [...s.tokens, ...s.assets]) heights[it.id] = groundY(it.x, it.z)
    dispatch({ type: 'settle', heights })
  }, [dispatch])

  const token = sel?.type === 'token' ? state?.tokens.find(t => t.id === sel.id) : null
  const asset = sel?.type === 'asset' ? state?.assets.find(a => a.id === sel.id) : null

  const removeSel = useCallback(() => {
    if (!sel || !isHost) return
    dispatch({ type: 'remove', kind: sel.type, id: sel.id })
    setSel(null)
  }, [sel, isHost, dispatch])

  useEffect(() => {
    const k = e => {
      if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel && isHost) removeSel()
      if (e.key === 'Escape') setSel(null)
      if (asset && isHost && (e.key === 'q' || e.key === 'e')) dispatch({ type: 'patchAsset', id: asset.id, patch: { rot: (asset.rot || 0) + (e.key === 'q' ? 1 : -1) * Math.PI / 4 } })
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })

  const cam = pos => {
    const c = controlsRef.current
    if (!c) return
    c.object.position.set(...pos); c.target.set(0, 0, 0); c.update()
  }

  // ---- arquivos (versão de teste: upload pro Claude) ----
  const upload = async (label, fn) => {
    if (!rt.assets) { say('Seu acesso a esta página não permite enviar arquivos.'); return null }
    setBusy(label)
    try { return await fn() }
    catch (e) { say(e?.message && !e.code ? e.message : e?.code === 'too_large' ? 'Arquivo grande demais (máximo 20 MB).' : 'Não consegui enviar o arquivo. Tente de novo.'); return null }
    finally { setBusy(null) }
  }
  const glbOk = f => /\.glb$/i.test(f.name) || (say('Use um arquivo .glb (arquivo único).'), false)

  const onMapGlb = async f => {
    if (!glbOk(f)) return
    const src = await upload('Enviando mapa 3D…', () => uploadGlb(rt, f))
    if (src) dispatch({ type: 'setMap', map: { kind: 'glb', src, name: f.name.slice(0, 60), scale: 1 } })
  }
  const onMapImage = async f => {
    const src = await upload('Enviando imagem…', () => uploadMapImage(rt, f))
    if (src) dispatch({ type: 'setMap', map: { kind: 'image', src, name: f.name.slice(0, 60), scale: 1 } })
  }
  const addToken = () => {
    const id = newId('t')
    dispatch({ type: 'addToken', id })
    setSel({ type: 'token', id })
  }
  const addAsset = (kind, name, src) => {
    const id = newId('a')
    dispatch({ type: 'addAsset', id, kind, name, src })
    setSel({ type: 'asset', id })
  }
  const onAssetGlb = async f => {
    if (!glbOk(f)) return
    const src = await upload('Enviando asset 3D…', () => uploadGlb(rt, f))
    if (src) addAsset('glb', f.name.replace(/\.\w+$/, '').slice(0, 40), src)
  }
  const onPortrait = async f => {
    const id = await upload('Enviando imagem…', () => uploadPortrait(rt, f))
    if (id) dispatch({ type: 'patchToken', id: token.id, patch: { img: id } })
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

  return (
    <div className={`app ${chatOpen ? 'chat-open' : ''}`}>
      <Canvas shadows dpr={[1, 2]} camera={{ position: [0, 11, 19], fov: 45 }} onPointerMissed={() => setSel(null)}>
        <Scene {...{ map: state.map, tokens, assets, sel, setSel, snap, showGrid, controlsRef, onError, labelRefs, onDrag, onDrop }}
          onSettle={isHost ? onSettle : null} canDragAssets={isHost} />
      </Canvas>

      <TokenLabels tokens={tokens} sel={sel} labelRefs={labelRefs} />

      <header className="top">
        <h1>Mesa de RPG</h1>
        <span className="pill code-pill">Código <b>{code}</b>
          <button className="mini" onClick={() => navigator.clipboard?.writeText(code).then(() => say('Código copiado.'), () => say(`O código é ${code}`))}>Copiar</button>
        </span>
        <span className={`pill ${session.connected ? '' : 'off'}`}>{session.connected ? (isHost ? 'Você é o mestre' : 'Jogador') : 'Reconectando…'} <span className="ver">v{session.rev}</span></span>
      </header>

      <aside className="panel left">
        <PeopleList peers={peers} isHost={isHost} />
        {isHost && <MapPanel map={state.map} busy={busy} dispatch={dispatch} onGlb={onMapGlb} onImage={onMapImage} />}
        <ViewPanel {...{ cam, showGrid, setShowGrid, snap, setSnap }} />
        {isHost && <AddPanel busy={busy} onAddToken={addToken} onAddProp={(k, n) => addAsset(k, n)} onGlb={onAssetGlb} />}
        <button className="btn wide ghost" onClick={session.leave}>Sair da mesa</button>
      </aside>

      {token && (
        <TokenInspector token={token} isHost={isHost} canUpload={!!rt.assets} busy={busy}
          patch={p => dispatch({ type: 'patchToken', id: token.id, patch: p })}
          onPortrait={onPortrait} onRemove={removeSel} onClose={() => setSel(null)} />
      )}
      {asset && isHost && (
        <AssetInspector asset={asset} patch={p => dispatch({ type: 'patchAsset', id: asset.id, patch: p })}
          onRemove={removeSel} onClose={() => setSel(null)} />
      )}

      <ChatPanel log={state.log} dispatch={dispatch} hostHere={peers.some(p => p.presence?.role === 'mestre')} open={chatOpen} setOpen={setChatOpen} />

      <footer className="hint">
        Arraste tokens{isHost ? ' e objetos' : ''} · botão esquerdo no vazio gira a câmera · direito move · roda dá zoom{isHost ? ' · Q/E giram objeto · Delete remove' : ''}
      </footer>

      {busy && <div className="toast info" role="status">{busy}</div>}
      {!busy && (toast || session.saveErr) && <div className="toast" role="status">{toast || session.saveErr}</div>}
    </div>
  )
}
