// Tela da mesa: junta a cena 3D, as etiquetas e os painéis.
// Toda mudança na mesa sai daqui como uma ação: session.dispatch({ type, ... }).
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Canvas } from '@react-three/fiber'
import CalmTick from '../../scene/CalmTick'
import Scene, { type ControlsRef, type GroundFn } from '../../scene/Scene'
import { selKey, type GroundPickRef, type Moving, type Picked, type ProjectRef } from '../../scene/selection'
import { useRulerPing } from '../../features/ruler/useRulerPing'
import { useStageInput } from '../../features/tools/useStageInput'
import TopBar from '../../ui/TopBar'
import { useDrawTools } from '../../features/draw/useDrawTools'
import { useDice3d } from '../../features/dice/useDice3d'
import { useStable } from './useStable'
import DiceOverlay from '../../features/dice/DiceOverlay'
import ToolOptions from '../../features/tools/ToolOptions'
import BuildOptions from '../../features/build/BuildOptions'
import { useBuildTool } from '../../features/build/useBuildTool'
import { useFogTool } from '../../features/fog/useFogTool'
import FogOptions from '../../features/fog/FogOptions'
import { fogCells, NO_FOG } from '../../table/fog'
import type { ShakeRef, WallPickRef, WallView } from '../../scene/Walls'
import { openingAt } from '../../table/openings'
import { KNOCK_GAP } from '../../net/fx'
import { floorCells } from '../../table/floors'
import { raiseWalls, wallCells } from '../../table/walls'
import type { LabelRefs } from '../../scene/Labels'
import { newId, tokenDefaults } from '../../table/state'
import { uploadAudio, uploadGlb, uploadMapImage, uploadPortrait } from '../../assets/claudeSource'
import { useMusic } from '../../features/music/useMusic'
import { parseYouTube } from '../../features/music/youtube'
import MusicPanel from '../../features/music/MusicPanel'
import CombatPanel, { TurnBanner } from '../../features/combat/CombatPanel'
import { useLivePositions } from './useLivePositions'
import TokenLabels from '../../ui/TokenLabels'
import PeopleList from '../../ui/PeopleList'
import { MAX_PEOPLE } from '../../table/state'
import MapPanel from '../../ui/MapPanel'
import WallViewButton from '../../features/build/WallViewButton'
import { store } from '../../ui/storage'
import ViewPanel from '../../ui/ViewPanel'
import AddPanel from '../../ui/AddPanel'
import NewTokenForm from '../../ui/NewTokenForm'
import TokenInspector from '../../ui/TokenInspector'
import AssetInspector from '../../ui/AssetInspector'
import ChatPanel from '../../features/chat/ChatPanel'
import Toolbar from '../../features/tools/Toolbar'
import { toolForKey, type Tool } from '../../features/tools/tools'
import SheetWindow from '../../ui/sheet/SheetWindow'
import { DEFAULT_SYSTEM, getSystem } from '../../system'
import { newSheet } from '../../sheet/create'
import type { SheetBar } from '../../sheet/types'
import type { Runtime } from '../../net/types'
import type { Session } from '../../net/useSession'
import type { AssetRef, MusicOp, PropKind, TableAsset, TokenInit, Stroke, Area, LogEntry, Floor, Opening, Wall, WallEdge, TokenPatch } from '../../table/types'
import { rendered } from '../../renders'

// tela estreita (celular): sem barra de ferramentas, a mesa fica sempre em Selecionar (B-32)
const NARROW = '(max-width: 760px)'
const subNarrow = (cb: () => void) => { const m = matchMedia(NARROW); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) }
const useNarrow = () => useSyncExternalStore(subNarrow, () => matchMedia(NARROW).matches)

// listas vazias fixas (evita refazer o desenho a cada render enquanto a mesa carrega)
const NONE_S: Stroke[] = [], NONE_A: Area[] = [], NONE_L: LogEntry[] = [], NONE_W: Wall[] = [], NONE_O: Opening[] = [], NONE_F: Floor[] = []
const NO_BARS: SheetBar[] = []
const errCode = (e: unknown) => (e && typeof e === 'object' && 'code' in e ? e.code : undefined)

export default function Table({ rt, session }: { rt: Runtime; session: Session }) {
  rendered('Table')
  const { state, isHost, peers, code, dispatch } = session
  // seleção: um ou vários itens (caixa de seleção, Shift + clique). É só deste navegador.
  const [picked, setPicked] = useState<Picked[]>([])
  const [newTok, setNewTok] = useState(false) // formulário de "+ Token" aberto
  const [sheetFor, setSheetFor] = useState<string | null>(null) // id do token com a ficha aberta
  const [sheetHover, setSheetHover] = useState(false) // mouse em cima da ficha
  const closeSheet = useCallback(() => setSheetFor(null), [])
  const clearSel = useCallback(() => setPicked([]), [])
  // clique num item: seleciona só ele; com Shift, soma ou tira da seleção. Fecha o formulário de "+ Token"
  const pick = useCallback((s: Picked, shift: boolean) => {
    setNewTok(false)
    setPicked(cur => {
      if (!shift) return [s]
      return cur.some(c => selKey(c) === selKey(s)) ? cur.filter(c => selKey(c) !== selKey(s)) : [...cur, s]
    })
  }, [])
  const [toast, setToast] = useState<string | null>(null)
  const toastT = useRef<ReturnType<typeof setTimeout>>(undefined)
  const say = useCallback((msg: string) => { setToast(msg); clearTimeout(toastT.current); toastT.current = setTimeout(() => setToast(null), 4500) }, [])
  const controlsRef: ControlsRef = useRef(null)
  // régua (B-26), ping (B-27) e "Olhem pra cá" (B-31)
  const rp = useRulerPing(session, peers, controlsRef, say)
  const clearRuler = rp.ruler.clear
  const [toolPick, setToolPick] = useState<Tool>('select') // ferramenta da barra (só deste navegador)
  const narrow = useNarrow()
  const tool: Tool = narrow ? 'select' : toolPick
  const selecting = tool === 'select' // só Selecionar muda coisas na mesa (B-24)
  const setTool = useStable((t: Tool) => {
    setToolPick(t)
    clearRuler()
    // Mover não mexe em nada: fecha o painel aberto e tira o cursor de "agarrar" que ficou do token
    if (t !== 'select') { setPicked([]); document.body.style.cursor = '' }
  })
  const [snap, setSnap] = useState(true)
  const [showGrid, setShowGrid] = useState(true)
  // painel da esquerda recolhível (pedido do Miguel), lembrado no navegador de cada um
  const [leftOpen, setLeftOpenState] = useState(() => { try { return localStorage.getItem('mesa-left-open') !== '0' } catch { return true } })
  const setLeftOpen = (v: boolean) => { setLeftOpenState(v); try { localStorage.setItem('mesa-left-open', v ? '1' : '0') } catch { /* sem armazenamento */ } }
  // visualização das paredes (B-35), lembrada no navegador de cada um
  const [wallView, setWallViewState] = useState<WallView>(() => { const v = store.get('mesa-wall-view'); return v === 'cut' || v === 'down' ? v : 'up' })
  const setWallView = useStable((v: WallView) => { setWallViewState(v); store.set('mesa-wall-view', v) })
  const [busy, setBusy] = useState<string | null>(null)
  const [chatOpen, setChatOpen] = useState(() => !matchMedia('(max-width: 760px)').matches)
  const labelRefs: LabelRefs = useRef({})
  const stateRef = useRef(state)
  stateRef.current = state

  // música (B-04): toca aqui e fica no ponto certo pela hora do mestre
  const music = state?.music ?? null
  const mv = useMusic(music, session.hostNow, { canYouTube: rt.mode !== 'claude', fileReachable: isHost || !session.direct })
  const musicAt = () => mv.target?.pos ?? 0 // onde a faixa está agora (vai junto no pedido)
  const sendMusic = (m: MusicOp) => dispatch({ type: 'music', m })
  const musicHandlers = {
    onLink: useStable((text: string) => { const id = parseYouTube(text); if (id) sendMusic({ op: 'set', src: { kind: 'yt', id }, name: 'youtu.be/' + id }); return !!id }),
    onPlay: useStable(() => sendMusic({ op: 'play', pos: mv.status === 'ended' ? 0 : musicAt() })),
    onPause: useStable(() => sendMusic({ op: 'pause', pos: musicAt() })),
    onSeek: useStable((s: number) => sendMusic({ op: 'seek', pos: s })),
    onLoop: useStable((on: boolean) => sendMusic({ op: 'loop', on, pos: musicAt() })),
    onStop: useStable(() => sendMusic({ op: 'stop' })),
  }

  const live = useLivePositions(state, peers)
  const { tokens, assets } = live
  // a seleção só guarda o que ainda existe na mesa
  const selected = picked.filter(p => (p.type === 'token' ? state?.tokens : state?.assets)?.some(i => i.id === p.id))
  const selKeys = new Set(selected.map(selKey))
  const selTokenKey = selected.filter(p => p.type === 'token').map(p => p.id).join(',')
  const selectedTokens = useMemo(() => (selTokenKey ? selTokenKey.split(',') : []), [selTokenKey])
  const sel = selected.length === 1 ? selected[0] : null // painel só abre com um item

  useEffect(() => { if (code) history.replaceState(null, '', '#' + code) }, [code])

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

  // cena <-> tela: mundo -> tela (caixa de seleção) e tela -> chão (ferramentas)
  const projRef: ProjectRef = useRef(null)
  const pickRef: GroundPickRef = useRef(null)
  const wallPickRef: WallPickRef = useRef(null)
  const groundRef = useRef<GroundFn | null>(null)

  // ---- desenho (B-28), borracha e área de efeito (B-29) ----
  // dados 3D (B-17): a rolagem só aparece no chat e na ficha quando os dados param
  const fullLog = state?.log ?? NONE_L
  const dice = useDice3d(fullLog)
  const visibleLog = useMemo(() => (dice.hidden.size ? fullLog.filter(e => !dice.hidden.has(e.id)) : fullLog), [fullLog, dice.hidden])
  const draw = useDrawTools({ tool, snap, strokes: state?.strokes ?? NONE_S, areas: state?.areas ?? NONE_A, peers, dispatch, setSketch: session.setSketch, myColor: session.myColor })
  const removeArea = useStable((id: string) => { dispatch({ type: 'removeArea', id }); draw.setPickedArea(null) })
  // paredes (B-35) e chão (B-54), só o mestre. A parede aparece em cima do chão: shownWalls
  const base = state?.walls ?? NONE_W, floors = state?.floors ?? NONE_F
  const shownWalls = useMemo(() => raiseWalls(base, floors), [base, floors])
  const build = useBuildTool({ tool, base, walls: shownWalls, floors, openings: state?.openings ?? NONE_O, dispatch, wallPick: wallPickRef, pick: pickRef, ground: groundRef, say })
  // névoa (B-30), só o mestre
  const fog = state?.fog ?? NO_FOG
  const fogTool = useFogTool({ tool, fog, dispatch, pick: pickRef, say })
  // o jogador pode soltar um token num bloco que ele não vê (ou o mestre empurrar pro quadrado do lado): a altura certa é o mestre que sabe
  const settleKey = isHost && state && (fog.on || floors.length) ? state.tokens.map(t => `${t.id}:${t.x}:${t.z}`).join() : ''
  // porta no Selecionar (B-55): o mestre abre e fecha; a trancada treme pra todos, e só o mestre vê o "Destrancar"
  const shakeRef: ShakeRef = useRef(null)
  const { knock, onKnock } = session
  useEffect(() => onKnock(e => shakeRef.current?.(e)), [onKnock, code])
  const lastKnock = useRef(0)
  const [tipAt, setTipAt] = useState<WallEdge | null>(null)
  const tipDoor = tipAt && tool === 'select' ? openingAt(state?.openings ?? NONE_O, tipAt) : undefined
  const onDoor = (o: Opening | null) => {
    setTipAt(o?.locked && isHost ? { d: o.d, x: o.x, z: o.z } : null)
    if (!o) return
    if (!o.locked) { build.toggleDoor(o); return }
    if (Date.now() - lastKnock.current < KNOCK_GAP) return
    lastKnock.current = Date.now()
    shakeRef.current?.(o); knock(o)
  }
  // mouse na mesa: repassa o clique pra ferramenta ativa
  const stage = useStageInput({ tool, isHost, tokens, assets, draw, rp, build, fogTool, pickRef, projRef, setPicked, onDoor, onBoxStart: () => setNewTok(false) })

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

  // ficha aberta (B-59): com o mouse nela (ou no celular, onde ela cobre tudo) a cena descansa
  const calm = !!sheetToken && (sheetHover || narrow)
  const hostHere = peers.some(p => p.presence?.role === 'mestre')

  const removeSel = useCallback(() => {
    if (!selected.length || !isHost) return
    for (const it of selected) dispatch({ type: 'remove', kind: it.type, id: it.id })
    setPicked([])
  }, [selected, isHost, dispatch])

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName ?? '')) return
      // Esc fecha a ficha, a não ser no meio de um arrasto na mesa (aí ele cancela o arrasto)
      if (sheetToken && !(e.key === 'Escape' && stage.pressed())) {
        if (e.key === 'Escape') { closeSheet(); return }
        // mexendo na ficha: as teclas da mesa ficam paradas (Delete ali não apaga o token selecionado)
        if (sheetHover || narrow || document.activeElement?.closest('.sheet')) return
      }
      // objeto selecionado (mestre): Q/E giram, antes do atalho da Borracha (E)
      if (asset && isHost && selecting && (e.key === 'q' || e.key === 'e')) { dispatch({ type: 'patchAsset', id: asset.id, patch: { rot: (asset.rot || 0) + (e.key === 'q' ? 1 : -1) * Math.PI / 4 } }); return }
      // Área: [ e ] abrem e fecham o cone de 5 em 5
      if (tool === 'area' && (e.key === '[' || e.key === ']')) { draw.nudgeAngle(e.key === ']' ? 5 : -5); return }
      // atalhos da barra (V, H...); com Ctrl/Cmd/Alt é atalho do navegador (Ctrl+V cola)
      if (!narrow && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const t = toolForKey(e.key, isHost)
        if (t) { build.cancel(); fogTool.cancel(); setTool(t); return } // no meio de uma parede: desiste dela
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && draw.picked) { removeArea(draw.picked.id); return }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selected.length && isHost) removeSel()
      if (e.key === 'Escape') { setPicked([]); setTipAt(null); draw.setPickedArea(null); draw.cancel(); build.cancel(); fogTool.cancel(); if (rp.ruler.active()) rp.ruler.end() }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })

  const cam = useStable((pos: [number, number, number]) => {
    const c = controlsRef.current
    if (!c) return
    c.object.position.set(...pos); c.target.set(0, 0, 0); c.update()
  })
  const lookHere = useStable(() => rp.lookHere())
  const onReconnect = useStable(() => session.reconnect())
  const clearStrokes = useStable(() => dispatch({ type: 'clearStrokes' }))
  const showMusic = !!music && mv.status !== 'ended' && mv.status !== 'none'
  const musicTitle = mv.title || music?.name || '', musicBy = music?.by ?? ''
  const topMusic = useMemo(() => (showMusic ? { title: musicTitle, by: musicBy, blocked: mv.blocked, unlock: mv.unlock } : null), [showMusic, musicTitle, musicBy, mv.blocked, mv.unlock])
  const wallButton = useMemo(() => narrow && <WallViewButton view={wallView} setView={setWallView} text />, [narrow, wallView, setWallView])

  // ---- arquivos (versão de teste: upload pro Claude) ----
  const upload = async <T,>(label: string, fn: () => Promise<T>): Promise<T | null> => {
    if (!rt.assets) { say('Seu acesso a esta página não permite enviar arquivos.'); return null }
    setBusy(label)
    try { return await fn() }
    catch (e) { say(e instanceof Error && e.message && !errCode(e) ? e.message : errCode(e) === 'too_large' ? 'Arquivo grande demais (máximo 20 MB).' : 'Não consegui enviar o arquivo. Tente de novo.'); return null }
    finally { setBusy(null) }
  }
  const glbOk = (f: File) => /\.glb$/i.test(f.name) || (say('Use um arquivo .glb (arquivo único).'), false)

  const onMapGlb = useStable(async (f: File) => {
    if (!glbOk(f)) return
    const src = await upload('Enviando mapa 3D…', () => uploadGlb(rt, f))
    if (src) dispatch({ type: 'setMap', map: { kind: 'glb', src, name: f.name.slice(0, 60), scale: 1 } })
  })
  const onMapImage = useStable(async (f: File) => {
    const src = await upload('Enviando imagem…', () => uploadMapImage(rt, f))
    if (src) dispatch({ type: 'setMap', map: { kind: 'image', src, name: f.name.slice(0, 60), scale: 1 } })
  })
  const onMusicFile = useStable(async (f: File) => {
    if (!/^audio\//.test(f.type) && !/\.(mp3|ogg|oga|wav|m4a|aac|flac|webm|opus)$/i.test(f.name)) { say('Use um arquivo de áudio (.mp3, .ogg, .wav…).'); return }
    const src = await upload('Enviando música…', () => uploadAudio(rt, f))
    if (src) sendMusic({ op: 'set', src: { kind: 'file', src }, name: f.name.replace(/\.\w+$/, '').slice(0, 80) })
  })
  // "+ Token" abre o formulário; o token só entra na mesa no "Adicionar"
  const openNewToken = useStable(() => { setPicked([]); setNewTok(true) })
  const addToken = async (init: TokenInit, image: File | null, joinCombat = false) => {
    let img: string | null = null
    if (image) {
      img = await upload('Enviando imagem…', () => uploadPortrait(rt, image))
      if (!img) return // falhou: o formulário continua aberto
    }
    const id = newId('t')
    dispatch({ type: 'addToken', id, init: { ...init, img } })
    if (joinCombat) dispatch({ type: 'combat', c: { op: 'add', id } }) // token novo no meio do combate (B-16)
    setNewTok(false)
    setPicked([{ type: 'token', id }])
  }
  const addAsset = (kind: TableAsset['kind'], name: string, src?: AssetRef) => {
    const id = newId('a')
    dispatch({ type: 'addAsset', id, kind, name, src })
    setPicked([{ type: 'asset', id }])
  }
  const onAddProp = useStable((k: PropKind, n: string) => addAsset(k, n))
  const onAssetGlb = useStable(async (f: File) => {
    if (!glbOk(f)) return
    const src = await upload('Enviando asset 3D…', () => uploadGlb(rt, f))
    if (src) addAsset('glb', f.name.replace(/\.\w+$/, '').slice(0, 40), src)
  })
  const onPortrait = useStable(async (f: File) => {
    const id = await upload('Enviando imagem…', () => uploadPortrait(rt, f))
    if (id && token) dispatch({ type: 'patchToken', id: token.id, patch: { img: id } })
  })

  const patchTok = useStable((p: TokenPatch) => { if (token) dispatch({ type: 'patchToken', id: token.id, patch: p }) })
  const patchBar = useStable((id: string, p: Partial<SheetBar>) => { if (token) dispatch({ type: 'sheet', tokenId: token.id, op: { op: 'patch', list: 'bars', id, patch: p } }) })
  const openSheet = useStable(() => { if (token) setSheetFor(token.id) })
  const removeSelS = useStable(removeSel)
  const blankSheet = useMemo(() => newSheet(getSystem(state?.system ?? DEFAULT_SYSTEM)), [state?.system])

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
    <div className={`app ${chatOpen ? 'chat-open' : ''} ${leftOpen ? '' : 'left-closed'} tool-${tool}`}>
      {/* mouse na ficha: a cena só redesenha quando algo muda, mais o ritmo baixo do CalmTick (poupa a placa de vídeo) */}
      <div className="stage" ref={stage.stageRef} onPointerDown={stage.onDown} onPointerMove={stage.onMove} onPointerUp={stage.onUp} onPointerCancel={stage.onCancel}
        data-pings={rp.pings.length} data-rulers={rp.rulers.length} data-strokes={state.strokes.length} data-areas={state.areas.length} data-walls={wallCells(state.walls)} data-openings={state.openings.length} data-floors={floorCells(floors)} data-fog={fog.on ? fogCells(fog) : 'off'} data-live={draw.liveCount} data-turn={state.combat?.turn ?? ''} data-calm={calm ? 1 : 0}>
      <Canvas frameloop={calm ? 'demand' : 'always'} shadows gl={{ stencil: true }} dpr={[1, 2]} camera={{ position: [0, 11, 19], fov: 45 }}
        onPointerMissed={e => { if (selecting && (e as PointerEvent).pointerType !== 'mouse') clearSel() }}>
        {calm && <CalmTick />}
        <Scene {...{ map: state.map, tokens, assets, selKeys, onPick: pick, snap, showGrid, controlsRef, onError, labelRefs, onPreview, onDrop, projRef, pickRef, rulers: rp.rulers, pings: rp.pings, strokes: draw.strokeViews, areas: draw.areaViews, turnId: state.combat?.turn ?? null, fog, fogView: fogTool.view, isHost, settleKey, floors, walls: shownWalls, openings: state.openings, wallView, wallPickRef, shakeRef, lockTip: tipDoor?.locked ? tipDoor : null, onUnlock: () => { if (tipAt) dispatch({ type: 'unlockDoor', at: tipAt }); setTipAt(null) }, groundRef, build: build.view }}
          onSettle={isHost ? onSettle : null} canDragAssets={isHost} interactive={selecting} camLeft={tool === 'move'} />
      </Canvas>
      {stage.box && <div className="marquee" style={{ left: Math.min(stage.box.x0, stage.box.x1), top: Math.min(stage.box.y0, stage.box.y1), width: Math.abs(stage.box.x1 - stage.box.x0), height: Math.abs(stage.box.y1 - stage.box.y0) }} />}
      </div>

      <TokenLabels tokens={tokens} selKeys={selKeys} labelRefs={labelRefs}
        extraBars={t => (t.kind === 'player' ? (state.sheets?.[t.id] ?? blankSheet).bars : [])} />

      <TopBar code={code} direct={session.direct} system={getSystem(state.system).short} selCount={selected.length}
        pickedArea={selecting ? draw.picked : null} onRemoveArea={removeArea}
        connected={session.connected} gaveUp={session.gaveUp} isHost={isHost} rev={session.rev} onReconnect={onReconnect}
        music={topMusic}
        say={say} />

      <TurnBanner state={state} isHost={isHost} dispatch={dispatch} />

      {!narrow && (
        <div className="tool-col">
          <Toolbar tool={tool} setTool={setTool} isHost={isHost} />
          <WallViewButton view={wallView} setView={setWallView} />
        </div>
      )}
      {!narrow && <ToolOptions tool={tool} isHost={isHost} shape={draw.shape} setShape={draw.setShape} angle={draw.angle} setAngle={draw.setAngle}
        strokeCount={state.strokes.length} onClear={clearStrokes} />}

      {!narrow && isHost && tool === 'build' && <BuildOptions mode={build.mode} setMode={build.setMode} look={build.look} setLook={build.setLook} color={build.color} setColor={build.setColor}
        height={build.height} setHeight={build.setHeight} floorColor={build.floorColor} setFloorColor={build.setFloorColor} floorH={build.floorH} setFloorH={build.setFloorH} erase={build.erase} setErase={build.setErase}
        canClear={(build.erase === 'floor' ? floors : base).length > 0} onClear={() => dispatch(build.erase === 'floor' ? { type: 'eraseFloors', rects: floors } : { type: 'clearWalls' })} />}

      {!narrow && isHost && tool === 'fog' && <FogOptions on={fog.on} setOn={on => dispatch({ type: 'fogOn', on })} mode={fogTool.mode} setMode={fogTool.setMode} canReset={fog.open.length > 0} onReset={() => dispatch({ type: 'fogReset' })} />}

      {!leftOpen && (
        <button className="left-tab" onClick={() => setLeftOpen(true)} title="Abrir o painel" aria-label="Abrir o painel">
          Na mesa <span className="count">{peers.length}/{MAX_PEOPLE}</span> <span className="chev" aria-hidden>›</span>
        </button>
      )}
      <aside className="panel left" hidden={!leftOpen}>
        <button className="left-close" onClick={() => setLeftOpen(false)} title="Recolher o painel" aria-label="Recolher o painel">‹</button>
        <PeopleList peers={peers} isHost={isHost} />
        {isHost && <MapPanel map={state.map} busy={busy} dispatch={dispatch} onGlb={onMapGlb} onImage={onMapImage} />}
        <MusicPanel music={music} view={mv} isHost={isHost} busy={busy} onFile={onMusicFile} {...musicHandlers} />
        <CombatPanel state={state} isHost={isHost} selectedTokens={selectedTokens} dispatch={dispatch} />
        <ViewPanel {...{ cam, showGrid, setShowGrid, snap, setSnap, wallButton }} dice3d={dice.on} setDice3d={dice.setOn} onLookHere={isHost ? lookHere : undefined} />
        {isHost && <AddPanel busy={busy} onAddToken={openNewToken} onAddProp={onAddProp} onGlb={onAssetGlb} />}
        <button className="btn wide ghost" onClick={session.leave}>Sair da mesa</button>
      </aside>

      {newTok && isHost && state && (
        <NewTokenForm combat={!!state.combat} defaults={tokenDefaults(state.tokens.length + 1)} canUpload={!!rt.assets} busy={busy}
          onAdd={addToken} onCancel={() => setNewTok(false)} />
      )}
      {token && !newTok && (
        <TokenInspector token={token} isHost={isHost} canUpload={!!rt.assets} busy={busy}
          patch={patchTok} extraBars={token.kind === 'player' ? (state.sheets?.[token.id] ?? blankSheet).bars : NO_BARS}
          patchBar={patchBar} onPortrait={onPortrait} onOpenSheet={openSheet} onRemove={removeSelS} onClose={clearSel} />
      )}
      {asset && isHost && (
        <AssetInspector asset={asset} patch={p => dispatch({ type: 'patchAsset', id: asset.id, patch: p })}
          onRemove={removeSel} onClose={clearSel} />
      )}

      <ChatPanel log={visibleLog} rolling={dice.hidden} dispatch={dispatch} hostHere={hostHere} open={chatOpen} setOpen={setChatOpen} />

      {sheetToken && <SheetWindow key={sheetToken.id} token={sheetToken} system={state.system} saved={state.sheets?.[sheetToken.id]} log={visibleLog} rolling={dice.hidden} dispatch={dispatch} hostHere={hostHere} full={narrow} onHover={setSheetHover} onClose={closeSheet} />}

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
          : tool === 'fog' ? <>Névoa: arraste um retângulo pra {fogTool.mode === 'open' ? 'revelar' : 'cobrir'} · um clique pega um quadrado · os jogadores só veem o que está revelado · token de jogador sempre aparece · Esc cancela</>
          : tool === 'build' ? (build.mode === 'wall'
            ? <>Construir: arraste pelas linhas da grade · por cima de uma parede pronta, troca a cor e a altura · Esc cancela · direito move a câmera</>
            : build.mode === 'floor' ? <>Chão: arraste um retângulo · um clique põe um quadrado só · por cima de um chão pronto, troca a altura e a cor · Esc cancela · direito move a câmera</>
            : build.mode !== 'erase' ? <>{build.mode === 'door' ? 'Porta' : 'Janela'}: clique numa parede pra colocar{build.mode === 'door' && ', ou numa porta pronta pra trocar'} · arraste uma peça pra mudar de lugar{build.mode === 'door' && ' · no Selecionar, clique na porta pra abrir e fechar'} · Esc cancela</>
            : build.erase === 'floor' ? <>Apagar chão: arraste um retângulo · tokens, objetos e paredes descem junto · Esc cancela · direito move a câmera</>
            : <>Apagar: clique ou arraste por cima (o que ficar vermelho sai ao soltar) · porta e janela saem sem levar a parede · Esc cancela · direito move a câmera</>)
          : <>Mover: botão esquerdo arrasta a câmera · direito gira · roda dá zoom · tokens{isHost ? ' e objetos' : ''} travados · V volta pra Selecionar</>}
      </footer>

      {busy && <div className="toast info" role="status">{busy}</div>}
      {!busy && (toast || session.saveErr) && <div className="toast" role="status">{toast || session.saveErr}</div>}
    </div>
  )
}
