// Tela da mesa: junta a cena 3D, as etiquetas e os painéis.
// Toda mudança na mesa sai daqui como uma ação: session.dispatch({ type, ... }).
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Canvas } from '@react-three/fiber'
import Scene, { type ControlsRef, type GroundFn } from '../../scene/Scene'
import { pointerHit, selKey, type GroundPickRef, type Moving, type Picked, type ProjectRef } from '../../scene/selection'
import type { PingView, RulerView } from '../../scene/Fx'
import { cellCenter } from '../../table/grid'
import { cleanRuler, colorOf, MAX_PINGS, PING_MS } from '../../net/fx'
import { useDrawTools } from './useDrawTools'
import { useDice3d } from './useDice3d'
import DiceOverlay from '../../scene/dice/DiceOverlay'
import { areaLabel } from '../../table/draw'
import ToolOptions from '../../ui/ToolOptions'
import type { LabelRefs } from '../../scene/Labels'
import { newId, tokenDefaults } from '../../table/state'
import { uploadAudio, uploadGlb, uploadMapImage, uploadPortrait } from '../../assets/claudeSource'
import { useMusic } from './useMusic'
import { parseYouTube } from '../../music/youtube'
import MusicPanel from '../../ui/MusicPanel'
import { useLivePositions } from './useLivePositions'
import TokenLabels from '../../ui/TokenLabels'
import PeopleList from '../../ui/PeopleList'
import { MAX_PEOPLE } from '../../table/state'
import MapPanel from '../../ui/MapPanel'
import ViewPanel from '../../ui/ViewPanel'
import AddPanel from '../../ui/AddPanel'
import NewTokenForm from '../../ui/NewTokenForm'
import TokenInspector from '../../ui/TokenInspector'
import AssetInspector from '../../ui/AssetInspector'
import ChatPanel from '../../ui/chat/ChatPanel'
import Toolbar from '../../ui/Toolbar'
import { toolForKey, type Tool } from '../../ui/tools'
import SheetWindow from '../../ui/sheet/SheetWindow'
import { getSystem } from '../../system'
import { newSheet } from '../../sheet/create'
import type { Runtime } from '../../net/types'
import type { Session } from '../../net/useSession'
import type { AssetRef, MusicOp, Pos, PropKind, TableAsset, TokenInit, Stroke, Area, LogEntry } from '../../table/types'

// tela estreita (celular): sem barra de ferramentas, a mesa fica sempre em Selecionar (B-32)
const NARROW = '(max-width: 760px)'
const subNarrow = (cb: () => void) => { const m = matchMedia(NARROW); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) }
const useNarrow = () => useSyncExternalStore(subNarrow, () => matchMedia(NARROW).matches)

// listas vazias fixas (evita refazer o desenho a cada render enquanto a mesa carrega)
const NONE_S: Stroke[] = [], NONE_A: Area[] = [], NONE_L: LogEntry[] = []
const errCode = (e: unknown) => (e && typeof e === 'object' && 'code' in e ? e.code : undefined)

export default function Table({ rt, session }: { rt: Runtime; session: Session }) {
  const { state, isHost, peers, code, dispatch } = session
  const sendRuler = session.setRuler
  // seleção: um ou vários itens (caixa de seleção, Shift + clique). É só deste navegador.
  const [picked, setPicked] = useState<Picked[]>([])
  const [newTok, setNewTok] = useState(false) // formulário de "+ Token" aberto
  const [sheetFor, setSheetFor] = useState<string | null>(null) // id do token com a ficha aberta
  const clearSel = useCallback(() => setPicked([]), [])
  // clique num item: seleciona só ele; com Shift, soma ou tira da seleção. Fecha o formulário de "+ Token"
  const pick = useCallback((s: Picked, shift: boolean) => {
    setNewTok(false)
    setPicked(cur => {
      if (!shift) return [s]
      return cur.some(c => selKey(c) === selKey(s)) ? cur.filter(c => selKey(c) !== selKey(s)) : [...cur, s]
    })
  }, [])
  // régua que estou puxando (B-26). A ref muda na hora: um movimento do mouse que chega logo depois
  // de soltar (antes da tela redesenhar) não pode trazer a régua de volta
  const [myRuler, setMyRulerState] = useState<{ a: Pos; b: Pos } | null>(null)
  const rulerRef = useRef<{ a: Pos; b: Pos } | null>(null)
  const setMyRuler = useCallback((r: { a: Pos; b: Pos } | null) => { rulerRef.current = r; setMyRulerState(r) }, [])
  const [toolPick, setToolPick] = useState<Tool>('select') // ferramenta da barra (só deste navegador)
  const narrow = useNarrow()
  const tool: Tool = narrow ? 'select' : toolPick
  const selecting = tool === 'select' // só Selecionar muda coisas na mesa (B-24)
  const setTool = useCallback((t: Tool) => {
    setToolPick(t)
    setMyRuler(null); sendRuler(null)
    // Mover não mexe em nada: fecha o painel aberto e tira o cursor de "agarrar" que ficou do token
    if (t !== 'select') { setPicked([]); document.body.style.cursor = '' }
  }, [sendRuler, setMyRuler])
  const [snap, setSnap] = useState(true)
  const [showGrid, setShowGrid] = useState(true)
  // painel da esquerda recolhível (pedido do Miguel), lembrado no navegador de cada um
  const [leftOpen, setLeftOpenState] = useState(() => { try { return localStorage.getItem('mesa-left-open') !== '0' } catch { return true } })
  const setLeftOpen = (v: boolean) => { setLeftOpenState(v); try { localStorage.setItem('mesa-left-open', v ? '1' : '0') } catch { /* sem armazenamento */ } }
  const [toast, setToast] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [chatOpen, setChatOpen] = useState(() => !matchMedia('(max-width: 760px)').matches)
  const controlsRef: ControlsRef = useRef(null)
  const labelRefs: LabelRefs = useRef({})
  const toastT = useRef<ReturnType<typeof setTimeout>>(undefined)
  const stateRef = useRef(state)
  stateRef.current = state

  // música (B-04): toca aqui e fica no ponto certo pela hora do mestre
  const music = state?.music ?? null
  const mv = useMusic(music, session.hostNow, { canYouTube: rt.mode !== 'claude', fileReachable: isHost || !session.direct })
  const musicAt = () => mv.target?.pos ?? 0 // onde a faixa está agora (vai junto no pedido)
  const sendMusic = (m: MusicOp) => dispatch({ type: 'music', m })

  const live = useLivePositions(state, peers)
  const { tokens, assets } = live
  // a seleção só guarda o que ainda existe na mesa
  const selected = picked.filter(p => (p.type === 'token' ? state?.tokens : state?.assets)?.some(i => i.id === p.id))
  const selKeys = new Set(selected.map(selKey))
  const sel = selected.length === 1 ? selected[0] : null // painel só abre com um item

  useEffect(() => { if (code) history.replaceState(null, '', '#' + code) }, [code])

  const say = useCallback((msg: string) => { setToast(msg); clearTimeout(toastT.current); toastT.current = setTimeout(() => setToast(null), 4500) }, [])
  const onError = useCallback(() => say('Não consegui abrir esse arquivo 3D. Use um .glb sem compressão Draco.'), [say])

  // ---- arrastar e soltar (um item ou o grupo selecionado) ----
  const previewKeys = useRef<string[]>([])
  const onPreview = useCallback((items: Moving[]) => {
    const keys = items.map(m => `${m.k}:${m.id}`)
    for (const k of previewKeys.current) if (!keys.includes(k)) live.setLocal(k, null)
    for (const m of items) live.setLocal(`${m.k}:${m.id}`, m.pos)
    previewKeys.current = keys
    session.setDrag(items.length ? items.map(m => ({ k: m.k, id: m.id, x: m.pos.x, y: m.pos.y, z: m.pos.z })) : null)
  }, [live, session])
  const onDrop = useCallback((items: Moving[]) => {
    // uma ação por item, na ordem que a cena mandou (quem vai na frente primeiro)
    for (const { k, id, pos } of items) {
      dispatch(k === 't' ? { type: 'moveToken', id, pos } : { type: 'moveAsset', id, pos })
      if (!isHost) live.markPending(`${k}:${id}`, pos)
    }
    onPreview([])
  }, [dispatch, isHost, live, onPreview])

  // ---- caixa de seleção (Selecionar, botão esquerdo no vazio, só mouse) ----
  const projRef: ProjectRef = useRef(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<{ x0: number; y0: number; x1: number; y1: number; shift: boolean } | null>(null)

  // ---- régua (B-26) e ping (B-27): só visual, não ficam na mesa ----
  const pickRef: GroundPickRef = useRef(null)
  const [pings, setPings] = useState<PingView[]>([])
  const rulerCast = useRef<{ last: number; timer: ReturnType<typeof setTimeout> | null; next: { a: Pos; b: Pos } | null }>({ last: 0, timer: null, next: null })
  // manda a régua pela presença no máximo a cada 60 ms (a última posição sempre chega)
  const castRuler = useCallback((r: { a: Pos; b: Pos } | null) => {
    const c = rulerCast.current
    if (c.timer) { clearTimeout(c.timer); c.timer = null }
    if (!r) { sendRuler(null); return }
    const wait = 60 - (Date.now() - c.last)
    const send = () => { c.timer = null; c.last = Date.now(); sendRuler(r) }
    if (wait <= 0) send()
    else c.timer = setTimeout(send, wait)
  }, [sendRuler])
  // ponto do chão sob o mouse, no centro do quadrado (a régua mede de quadrado a quadrado)
  const groundPt = (e: React.PointerEvent, center: boolean): Pos | null => {
    const s = boxPt(e)
    const p = pickRef.current?.(s.x, s.y)
    if (!p) return null
    return center ? { x: cellCenter(p.x), y: p.y, z: cellCenter(p.z) } : p
  }
  const addPing = useCallback((pos: Pos, color: string) => {
    const id = Math.random().toString(36).slice(2)
    setPings(list => [...list, { id, pos, color, t0: Date.now() }].slice(-MAX_PINGS))
    setTimeout(() => setPings(list => list.filter(p => p.id !== id)), PING_MS)
  }, [])
  // ping dos outros e câmera do mestre chegando pela sala
  const { onPing, onLook } = session
  useEffect(() => onPing(addPing), [onPing, addPing, code])
  useEffect(() => onLook(l => {
    const c = controlsRef.current
    if (!c) return
    c.object.position.set(...l.p); c.target.set(...l.t); c.update()
    say('O mestre mostrou onde olhar.')
  }), [onLook, code, say])
  const rulers = useMemo(() => {
    const out: RulerView[] = []
    for (const p of peers) {
      if (p.isMe && p.sameTab) continue
      const r = cleanRuler(p.presence?.ruler)
      if (r) out.push({ key: p.peer, ...r, color: colorOf(p.presence), nick: p.presence?.nick })
    }
    if (myRuler) out.push({ key: 'me', ...myRuler, color: session.myColor() })
    return out
  }, [peers, myRuler, session])

  // ---- desenho (B-28), borracha e área de efeito (B-29) ----
  // dados 3D (B-17): a rolagem só aparece no chat e na ficha quando os dados param
  const fullLog = state?.log ?? NONE_L
  const dice = useDice3d(fullLog)
  const visibleLog = useMemo(() => (dice.hidden.size ? fullLog.filter(e => !dice.hidden.has(e.id)) : fullLog), [fullLog, dice.hidden])
  const draw = useDrawTools({ tool, snap, strokes: state?.strokes ?? NONE_S, areas: state?.areas ?? NONE_A, peers, dispatch, setSketch: session.setSketch, myColor: session.myColor })
  const removeArea = (id: string) => { dispatch({ type: 'removeArea', id }); draw.setPickedArea(null) }
  const boxPt = (e: React.PointerEvent) => {
    const r = stageRef.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const onStageDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const onItem = pointerHit.current
    pointerHit.current = false
    if ((tool === 'ruler' || tool === 'ping') && e.button === 0 && e.pointerType === 'mouse') {
      const p = groundPt(e, tool === 'ruler')
      if (!p) return
      if (tool === 'ping') { addPing(p, session.myColor()); session.ping(p); return }
      e.currentTarget.setPointerCapture(e.pointerId)
      const r = { a: p, b: p }
      setMyRuler(r); castRuler(r)
      return
    }
    if ((tool === 'draw' || tool === 'erase' || tool === 'area') && e.button === 0 && e.pointerType === 'mouse') {
      const p = groundPt(e, false)
      if (p && draw.down(p)) e.currentTarget.setPointerCapture(e.pointerId)
      return
    }
    if (!selecting || e.button !== 0 || e.pointerType !== 'mouse') return
    if (onItem) { draw.setPickedArea(null); return }
    // clique em cima de uma área de efeito: seleciona a área (em vez de começar a caixa)
    const gp = groundPt(e, false)
    const hit = gp && !e.shiftKey ? draw.areaAt(gp) : null
    draw.setPickedArea(hit)
    if (hit) { setPicked([]); return }
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = boxPt(e)
    setBox({ x0: p.x, y0: p.y, x1: p.x, y1: p.y, shift: e.shiftKey })
  }
  const onStageMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draw.busy()) {
      if (!(e.buttons & 1)) return
      const p = groundPt(e, false)
      if (p) draw.move(p)
      return
    }
    const cur = rulerRef.current
    if (cur) {
      if (!(e.buttons & 1)) return // botão já solto: o pointerup vai apagar
      const p = groundPt(e, true)
      if (p && (p.x !== cur.b.x || p.z !== cur.b.z)) { const r = { a: cur.a, b: p }; setMyRuler(r); castRuler(r) }
      return
    }
    if (!box) return
    const p = boxPt(e)
    setBox({ ...box, x1: p.x, y1: p.y })
  }
  const endRuler = () => { setMyRuler(null); castRuler(null) } // a régua some ao soltar
  const onStageUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (rulerRef.current) { endRuler(); return }
    if (draw.busy()) { draw.up(); return }
    if (!box) return
    const b = box
    setBox(null)
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    const [l, r] = [Math.min(b.x0, b.x1), Math.max(b.x0, b.x1)], [t, bt] = [Math.min(b.y0, b.y1), Math.max(b.y0, b.y1)]
    if (r - l < 5 && bt - t < 5) { if (!b.shift) clearSel(); return } // clique no vazio
    const proj = projRef.current
    if (!proj) return
    // conta a base do item (o meio do disco do token): o jogador pega só tokens, o mestre pega objetos também
    const inside = (it: Pos) => { const q = proj({ x: it.x, y: it.y + 0.3, z: it.z }); return !!q && q.x >= l && q.x <= r && q.y >= t && q.y <= bt }
    const found: Picked[] = [
      ...tokens.filter(inside).map(it => ({ type: 'token' as const, id: it.id })),
      ...(isHost ? assets.filter(inside).map(it => ({ type: 'asset' as const, id: it.id })) : []),
    ]
    setNewTok(false)
    setPicked(cur => {
      if (!b.shift) return found
      const have = new Set(cur.map(selKey))
      return [...cur, ...found.filter(f => !have.has(selKey(f)))]
    })
  }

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
    if (!selected.length || !isHost) return
    for (const it of selected) dispatch({ type: 'remove', kind: it.type, id: it.id })
    setPicked([])
  }, [selected, isHost, dispatch])

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName ?? '')) return
      // ficha aberta: Esc fecha a ficha e as teclas da mesa ficam paradas
      if (sheetFor) { if (e.key === 'Escape') setSheetFor(null); return }
      // objeto selecionado (mestre): Q/E giram, antes do atalho da Borracha (E)
      if (asset && isHost && selecting && (e.key === 'q' || e.key === 'e')) { dispatch({ type: 'patchAsset', id: asset.id, patch: { rot: (asset.rot || 0) + (e.key === 'q' ? 1 : -1) * Math.PI / 4 } }); return }
      // Área: [ e ] abrem e fecham o cone de 5 em 5
      if (tool === 'area' && (e.key === '[' || e.key === ']')) { draw.nudgeAngle(e.key === ']' ? 5 : -5); return }
      // atalhos da barra (V, H...); com Ctrl/Cmd/Alt é atalho do navegador (Ctrl+V cola)
      if (!narrow && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const t = toolForKey(e.key, isHost)
        if (t) { setTool(t); return }
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && draw.picked) { removeArea(draw.picked.id); return }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selected.length && isHost) removeSel()
      if (e.key === 'Escape') { setPicked([]); draw.setPickedArea(null); draw.cancel(); if (myRuler) endRuler() }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })

  const cam = (pos: [number, number, number]) => {
    const c = controlsRef.current
    if (!c) return
    c.object.position.set(...pos); c.target.set(0, 0, 0); c.update()
  }
  // mestre: "Olhem pra cá" leva a câmera de todos pra visão dele, uma vez (B-31)
  const lookHere = () => {
    const c = controlsRef.current
    if (!c) return
    const p = c.object.position, t = c.target
    session.look({ p: [p.x, p.y, p.z], t: [t.x, t.y, t.z] })
    say('Câmera mandada pra todos.')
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
  const onMusicFile = async (f: File) => {
    if (!/^audio\//.test(f.type) && !/\.(mp3|ogg|oga|wav|m4a|aac|flac|webm|opus)$/i.test(f.name)) { say('Use um arquivo de áudio (.mp3, .ogg, .wav…).'); return }
    const src = await upload('Enviando música…', () => uploadAudio(rt, f))
    if (src) sendMusic({ op: 'set', src: { kind: 'file', src }, name: f.name.replace(/\.\w+$/, '').slice(0, 80) })
  }
  // "+ Token" abre o formulário; o token só entra na mesa no "Adicionar"
  const openNewToken = () => { setPicked([]); setNewTok(true) }
  const addToken = async (init: TokenInit, image: File | null) => {
    let img: string | null = null
    if (image) {
      img = await upload('Enviando imagem…', () => uploadPortrait(rt, image))
      if (!img) return // falhou: o formulário continua aberto
    }
    const id = newId('t')
    dispatch({ type: 'addToken', id, init: { ...init, img } })
    setNewTok(false)
    setPicked([{ type: 'token', id }])
  }
  const addAsset = (kind: TableAsset['kind'], name: string, src?: AssetRef) => {
    const id = newId('a')
    dispatch({ type: 'addAsset', id, kind, name, src })
    setPicked([{ type: 'asset', id }])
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
    <div className={`app ${chatOpen ? 'chat-open' : ''} ${leftOpen ? '' : 'left-closed'} tool-${tool}`}>
      {/* com a ficha aberta a mesa fica por baixo: só redesenha quando algo muda (poupa a placa de vídeo) */}
      <div className="stage" ref={stageRef} onPointerDown={onStageDown} onPointerMove={onStageMove} onPointerUp={onStageUp} onPointerCancel={() => { setBox(null); draw.cancel(); if (myRuler) endRuler() }}
        data-pings={pings.length} data-rulers={rulers.length} data-strokes={state.strokes.length} data-areas={state.areas.length} data-live={draw.liveCount}>
      <Canvas frameloop={sheetToken ? 'demand' : 'always'} shadows dpr={[1, 2]} camera={{ position: [0, 11, 19], fov: 45 }}
        onPointerMissed={e => { if (selecting && (e as PointerEvent).pointerType !== 'mouse') clearSel() }}>
        <Scene {...{ map: state.map, tokens, assets, selKeys, onPick: pick, snap, showGrid, controlsRef, onError, labelRefs, onPreview, onDrop, projRef, pickRef, rulers, pings, strokes: draw.strokeViews, areas: draw.areaViews }}
          onSettle={isHost ? onSettle : null} canDragAssets={isHost} interactive={selecting} camLeft={tool === 'move'} />
      </Canvas>
      {box && <div className="marquee" style={{ left: Math.min(box.x0, box.x1), top: Math.min(box.y0, box.y1), width: Math.abs(box.x1 - box.x0), height: Math.abs(box.y1 - box.y0) }} />}
      </div>

      <TokenLabels tokens={tokens} selKeys={selKeys} labelRefs={labelRefs}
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
        {selected.length > 1 && <span className="pill sel-count">{selected.length} selecionados</span>}
        {draw.picked && selecting && (
          <span className="pill area-pill" style={{ borderColor: draw.picked.color }}>{areaLabel(draw.picked)}
            <button className="mini remove-area" onClick={() => removeArea(draw.picked!.id)}>Remover</button>
          </span>
        )}
        <span className={`pill ${session.connected ? '' : 'off'}`}>
          {session.connected ? (isHost ? 'Você é o mestre' : 'Jogador') : session.direct ? (session.gaveUp ? 'Sem conexão com o mestre' : 'Sem conexão com o mestre · tentando voltar…') : 'Reconectando…'} <span className="ver">v{session.rev}</span>
        </span>
        {!session.connected && session.gaveUp && <button className="btn sm reconnect" onClick={session.reconnect}>Reconectar</button>}
        {music && mv.status !== 'ended' && mv.status !== 'none' && (
          <span className="pill music-pill" title={`Música colocada por ${music.by}`}>♪ {mv.title || music.name} · {music.by}
            {mv.blocked && <button className="mini music-unlock" onClick={mv.unlock}>Ativar som</button>}
          </span>
        )}
      </header>

      {!narrow && <Toolbar tool={tool} setTool={setTool} isHost={isHost} />}
      {!narrow && <ToolOptions tool={tool} isHost={isHost} shape={draw.shape} setShape={draw.setShape} angle={draw.angle} setAngle={draw.setAngle}
        strokeCount={state.strokes.length} onClear={() => dispatch({ type: 'clearStrokes' })} />}

      {!leftOpen && (
        <button className="left-tab" onClick={() => setLeftOpen(true)} title="Abrir o painel" aria-label="Abrir o painel">
          Na mesa <span className="count">{peers.length}/{MAX_PEOPLE}</span> <span className="chev" aria-hidden>›</span>
        </button>
      )}
      <aside className="panel left" hidden={!leftOpen}>
        <button className="left-close" onClick={() => setLeftOpen(false)} title="Recolher o painel" aria-label="Recolher o painel">‹</button>
        <PeopleList peers={peers} isHost={isHost} />
        {isHost && <MapPanel map={state.map} busy={busy} dispatch={dispatch} onGlb={onMapGlb} onImage={onMapImage} />}
        <MusicPanel music={music} view={mv} isHost={isHost} busy={busy}
          onLink={text => { const id = parseYouTube(text); if (id) sendMusic({ op: 'set', src: { kind: 'yt', id }, name: 'youtu.be/' + id }); return !!id }}
          onFile={onMusicFile}
          onPlay={() => sendMusic({ op: 'play', pos: mv.status === 'ended' ? 0 : musicAt() })}
          onPause={() => sendMusic({ op: 'pause', pos: musicAt() })}
          onSeek={s => sendMusic({ op: 'seek', pos: s })}
          onLoop={on => sendMusic({ op: 'loop', on, pos: musicAt() })}
          onStop={() => sendMusic({ op: 'stop' })} />
        <ViewPanel {...{ cam, showGrid, setShowGrid, snap, setSnap }} dice3d={dice.on} setDice3d={dice.setOn} onLookHere={isHost ? lookHere : undefined} />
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
          onPortrait={onPortrait} onOpenSheet={() => setSheetFor(token.id)} onRemove={removeSel} onClose={clearSel} />
      )}
      {asset && isHost && (
        <AssetInspector asset={asset} patch={p => dispatch({ type: 'patchAsset', id: asset.id, patch: p })}
          onRemove={removeSel} onClose={clearSel} />
      )}

      <ChatPanel log={visibleLog} rolling={dice.hidden} dispatch={dispatch} hostHere={peers.some(p => p.presence?.role === 'mestre')} open={chatOpen} setOpen={setChatOpen} />

      {sheetToken && <SheetWindow token={sheetToken} state={state} log={visibleLog} rolling={dice.hidden} dispatch={dispatch} hostHere={peers.some(p => p.presence?.role === 'mestre')} onClose={() => setSheetFor(null)} />}

      <div className="dice3d" data-rolling={dice.batches.length} data-hidden={dice.hidden.size} data-shown={dice.shown.join(';')} data-last={dice.last}>
        <DiceOverlay batches={dice.batches} onSettled={dice.onSettled} onDone={dice.onDone} />
      </div>

      <footer className="hint">
        {selecting
          ? <>Esquerdo no vazio faz a caixa de seleção · Shift soma · arraste tokens{isHost ? ' e objetos' : ''} · direito move a câmera · meio gira · roda dá zoom{isHost ? ' · Q/E giram objeto · Delete remove' : ''}</>
          : tool === 'ruler' ? <>Régua: arraste com o esquerdo de um ponto a outro (some ao soltar) · 1 quadrado = 1,5 m, diagonal conta 1 · direito move a câmera · V volta pra Selecionar</>
          : tool === 'ping' ? <>Apontar: clique com o esquerdo pra mostrar um sinal pra todos · direito move a câmera · V volta pra Selecionar</>
          : tool === 'draw' ? <>Desenhar: arraste com o esquerdo · até 10 traços seus (o 11º apaga o seu mais antigo) · E é a borracha · direito move a câmera</>
          : tool === 'erase' ? <>Borracha: clique ou passe por cima de um traço pra apagar (qualquer traço){isHost ? ' · "Limpar tudo" apaga todos' : ''} · direito move a câmera · V volta pra Selecionar</>
          : tool === 'area' ? <>Área: arraste da origem pra direção · [ e ] abrem e fecham o cone · pra remover, clique nela no Selecionar · direito move a câmera</>
          : <>Mover: botão esquerdo arrasta a câmera · direito gira · roda dá zoom · tokens{isHost ? ' e objetos' : ''} travados · V volta pra Selecionar</>}
      </footer>

      {busy && <div className="toast info" role="status">{busy}</div>}
      {!busy && (toast || session.saveErr) && <div className="toast" role="status">{toast || session.saveErr}</div>}
    </div>
  )
}
