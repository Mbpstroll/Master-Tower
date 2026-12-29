// Tela da mesa: monta a cena 3D, as etiquetas, os painéis e as funcionalidades (features/).
// Toda mudança na mesa sai daqui como uma ação: session.dispatch({ type, ... }).
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Canvas } from '@react-three/fiber'
import CalmTick from '../../scene/CalmTick'
import Scene, { type ControlsRef, type GroundFn } from '../../scene/Scene'
import { selKey, type GroundPickRef, type Moving, type Picked, type ProjectRef } from '../../scene/selection'
import { useRulerPing } from '../../features/ruler/useRulerPing'
import { useStageInput } from '../../features/tools/useStageInput'
import TopBar from '../../ui/TopBar'
import PeopleBar from '../../ui/PeopleBar'
import { usePop } from '../../ui/usePop'
import Drawers from '../../ui/Drawers'
import SoundBar from '../../features/music/SoundBar'
import { useDrawTools } from '../../features/draw/useDrawTools'
import { useDice3d } from '../../features/dice/useDice3d'
import Dice3d from '../../features/dice/Dice3d'
import ToolDock from '../../features/tools/ToolDock'
import SelectionBar from '../../features/tools/SelectionBar'
import { useDoors } from '../../features/build/useDoors'
import { useWallView } from '../../features/build/useWallView'
import { useStable } from '../../ui/useStable'
import { useBuildTool } from '../../features/build/useBuildTool'
import { useFogTool } from '../../features/fog/useFogTool'
import { fogCells, NO_FOG } from '../../table/fog'
import type { WallPickRef } from '../../scene/Walls'
import { floorCells } from '../../table/floors'
import { defaultCols, viewScale } from '../../table/mapSize'
import { raiseWalls, wallCells } from '../../table/walls'
import type { LabelRefs } from '../../scene/Labels'
import { newId, tokenDefaults } from '../../table/state'
import { MissingFile } from '../../assets/src'
import Notice from '../../ui/Notice'
import type { Say, Tip } from '../../ui/notice'
import { uploadAudio, uploadGlb, uploadItemImage, uploadMapImage, uploadPortrait } from '../../assets/claudeSource'
import { useMusic, useMusicControls } from '../../features/music/useMusic'
import MusicPanel from '../../features/music/MusicPanel'
import CombatPanel from '../../features/combat/CombatPanel'
import TurnBanner from '../../features/combat/TurnBanner'
import TurnQueue from '../../features/combat/TurnQueue'
import { useLivePositions } from './useLivePositions'
import TokenLabels from '../../ui/TokenLabels'
import PeopleList from '../../ui/PeopleList'
import MapPanel from '../../ui/MapPanel'
import WallViewButton from '../../features/build/WallViewButton'
import { store } from '../../ui/storage'
import ViewPanel from '../../ui/ViewPanel'
import SfxPanel from '../../features/sfx/SfxPanel'
import { useSfx } from '../../features/sfx/useSfx'
import BoardTabs from '../../features/boards/BoardTabs'
import { useBoards } from '../../features/boards/useBoards'
import { useBoardFile } from '../../features/boards/useBoardFile'
import LibraryPanel from '../../features/library/LibraryPanel'
import { useLibrary } from '../../features/library/useLibrary'
import { sfx } from '../../features/sfx/player'
import NewTokenForm from '../../ui/NewTokenForm'
import TokenInspector from '../../ui/TokenInspector'
import AssetInspector from '../../ui/AssetInspector'
import ChatPanel from '../../features/chat/ChatPanel'
import { toolForKey, type Tool } from '../../features/tools/tools'
import { TEMP_ID, tokenBars } from '../../sheet/dnd'
import SheetWindow from '../../ui/sheet/SheetWindow'
import { DEFAULT_SYSTEM, getSystem } from '../../system'
import { newSheet } from '../../sheet/create'
import type { SheetBar } from '../../sheet/types'
import type { Runtime } from '../../net/types'
import type { Session } from '../../net/useSession'
import type { AssetRef, PropKind, TableAsset, TokenInit, Stroke, Area, LogEntry, Floor, Opening, Wall, TokenPatch } from '../../table/types'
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
  const { pop, toggle: togglePop, close: closePop } = usePop() // janelas e gavetas da barra de cima
  const newTok = pop === 'novo' // formulário de Novo token aberto
  const [sheetFor, setSheetFor] = useState<string | null>(null) // id do token com a ficha aberta
  const [sheetHover, setSheetHover] = useState(false) // mouse em cima da ficha
  const closeSheet = useCallback(() => { setSheetFor(null); sfx('ui.close') }, [])
  const clearSel = useCallback(() => setPicked([]), [])
  // clique num item: seleciona só ele; com Shift, soma ou tira da seleção. Fecha o formulário de Novo token
  const pick = useCallback((s: Picked, shift: boolean) => {
    closePop()
    setPicked(cur => {
      if (!shift) return [s]
      return cur.some(c => selKey(c) === selKey(s)) ? cur.filter(c => selKey(c) !== selKey(s)) : [...cur, s]
    })
  }, [closePop])
  const pickToken = useCallback((id: string | null) => (id ? pick({ type: 'token', id }, false) : clearSel()), [pick, clearSel])
  const [tip, setTip] = useState<Tip | null>(null)
  const tipT = useRef<ReturnType<typeof setTimeout>>(undefined)
  const say = useCallback<Say>((text, info = false) => { setTip({ text, info }); clearTimeout(tipT.current); tipT.current = setTimeout(() => setTip(null), 4500) }, [])
  const cardRef = useRef<HTMLElement>(null) // cartão do item selecionado
  const controlsRef: ControlsRef = useRef(null)
  // régua (B-26), ping (B-27) e "Olhem pra cá" (B-31)
  const rp = useRulerPing(session, peers, controlsRef, say)
  const clearRuler = rp.ruler.clear
  const [toolPick, setToolPick] = useState<Tool>('select') // ferramenta da barra (só deste navegador)
  const narrow = useNarrow()
  const tool: Tool = narrow ? 'select' : toolPick
  const selecting = tool === 'select' // só Selecionar muda coisas na mesa (B-24)
  const setTool = useStable((t: Tool) => {
    if (t !== toolPick) sfx('ui.tool')
    setToolPick(t)
    clearRuler()
    // Mover não mexe em nada: fecha o painel aberto e tira o cursor de "agarrar" que ficou do token
    if (t !== 'select') { setPicked([]); document.body.style.cursor = '' }
  })
  const [snap, setSnap] = useState(true)
  const [showGrid, setShowGrid] = useState(true)
  // painel do celular, recolhível: lembrado no navegador de cada um
  const [leftOpen, setLeftOpenState] = useState(() => store.get('mesa-left-open') !== '0')
  const setLeftOpen = (v: boolean) => { setLeftOpenState(v); store.set('mesa-left-open', v ? '1' : '0') }
  const [wallView, setWallView] = useWallView() // visualização das paredes (B-35)
  const [busy, setBusy] = useState<string | null>(null)
  const [chatOpen, setChatOpen] = useState(() => !matchMedia('(max-width: 760px)').matches)
  const labelRefs: LabelRefs = useRef({})
  const stateRef = useRef(state)
  stateRef.current = state

  // música (B-04): toca aqui e fica no ponto certo pela hora do mestre
  const music = state?.music ?? null
  const mv = useMusic(music, session.hostNow, rt.mode !== 'claude')
  const musicCtl = useMusicControls(music, mv, dispatch)

  const live = useLivePositions(state, peers)
  const { tokens, assets } = live
  // a seleção só guarda o que ainda existe na mesa
  const selected = picked.filter(p => (p.type === 'token' ? state?.tokens : state?.assets)?.some(i => i.id === p.id))
  const selKeys = new Set(selected.map(selKey))
  const selTokenKey = selected.filter(p => p.type === 'token').map(p => p.id).join(',')
  const selectedTokens = useMemo(() => (selTokenKey ? selTokenKey.split(',') : []), [selTokenKey])
  const sel = selected.length === 1 ? selected[0] : null // painel só abre com um item

  useEffect(() => { if (code) history.replaceState(null, '', '#' + code) }, [code])

  const onError = useCallback((e: unknown) => { sfx('ui.error'); say(e instanceof MissingFile ? e.message : 'Não consegui abrir esse arquivo 3D. Use um .glb sem compressão Draco.') }, [say])

  // ---- arrastar e soltar (um item ou o grupo selecionado) ----
  const previewKeys = useRef<string[]>([])
  const onPreview = useCallback((items: Moving[]) => {
    if (items.length && !previewKeys.current.length) sfx('token.pick')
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
  const dice = useDice3d(state?.log ?? NONE_L)
  const visibleLog = dice.visibleLog
  useSfx(state, dice.on, session.board) // efeitos sonoros (cada um toca na própria máquina)
  const boards = useBoards(session, clearSel) // várias mesas (B-36)
  const library = useLibrary(session, useStable((id: string) => setPicked([{ type: 'token', id }]))) // biblioteca do mestre (B-62/B-33)
  const draw = useDrawTools({ tool, snap, strokes: state?.strokes ?? NONE_S, areas: state?.areas ?? NONE_A, peers, dispatch, setSketch: session.setSketch, myColor: session.myColor })
  // paredes (B-35) e chão (B-54), só o mestre. A parede aparece em cima do chão: shownWalls
  const base = state?.walls ?? NONE_W, floors = state?.floors ?? NONE_F
  const shownWalls = useMemo(() => raiseWalls(base, floors), [base, floors])
  const build = useBuildTool({ tool, base, walls: shownWalls, floors, openings: state?.openings ?? NONE_O, dispatch, wallPick: wallPickRef, pick: pickRef, ground: groundRef, say })
  // névoa (B-30), só o mestre
  const fog = state?.fog ?? NO_FOG
  const fogTool = useFogTool({ tool, fog, dispatch, pick: pickRef, say })
  // o jogador pode soltar um token num bloco que ele não vê (ou o mestre empurrar pro quadrado do lado): a altura certa é o mestre que sabe
  const settleKey = isHost && state && (fog.on || floors.length) ? state.tokens.map(t => `${t.id}:${t.x}:${t.z}`).join() : ''
  // porta no Selecionar (B-55)
  const doors = useDoors({ session, openings: state?.openings ?? NONE_O, selecting, toggleDoor: build.toggleDoor })
  // mouse na mesa: repassa o clique pra ferramenta ativa
  const stage = useStageInput({ tool, isHost, tokens, assets, draw, rp, build, fogTool, pickRef, projRef, setPicked, onDoor: doors.onDoor, onBoxStart: closePop })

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

  const undo = useStable((dir: 'undo' | 'redo') => session.undo(dir))
  const removeSel = useCallback(() => {
    if (!selected.length || !isHost) return
    for (const it of selected) dispatch({ type: 'remove', kind: it.type, id: it.id })
    setPicked([])
  }, [selected, isHost, dispatch])
  // faixa dos selecionados: começa o combate com eles ou soma quem ainda não está nele
  const combat = state?.combat
  const toCombat = selectedTokens.filter(id => !combat?.list.some(e => e.id === id))
  const combatSel = () => {
    if (!combat) dispatch({ type: 'combat', c: { op: 'start', ids: selectedTokens } })
    else for (const id of toCombat) dispatch({ type: 'combat', c: { op: 'add', id } })
    clearSel()
  }

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const el = document.activeElement
      // desfazer e refazer (B-69): antes da regra dos campos, porque depois de arrastar um controle o foco fica nele.
      // Em campo de texto o Ctrl+Z é do texto; no meio de um arrasto na mesa, espera soltar
      const key = e.key.toLowerCase()
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (key === 'z' || key === 'y')) {
        const typing = el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !/^(range|color|checkbox)$/.test(el.type))
        if (!isHost || typing || stage.pressed() || (sheetToken && (sheetHover || el?.closest('.sheet')))) return
        e.preventDefault()
        undo(key === 'y' || e.shiftKey ? 'redo' : 'undo')
        return
      }
      if (/INPUT|TEXTAREA/.test(el?.tagName ?? '')) return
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
      if ((e.key === 'Delete' || e.key === 'Backspace') && draw.picked) { draw.removeArea(draw.picked.id); return }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selected.length && isHost) removeSel()
      if (e.key === 'Escape') { setPicked([]); doors.clearTip(); draw.setPickedArea(null); draw.cancel(); build.cancel(); fogTool.cancel(); if (rp.ruler.active()) rp.ruler.end() }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })

  const cam = useStable((pos: [number, number, number]) => {
    const c = controlsRef.current
    if (!c || !state) return
    c.object.position.set(...pos).multiplyScalar(viewScale(state.map)); c.target.set(0, 0, 0); c.update()
  })
  const lookHere = useStable(() => rp.lookHere())
  // na conexão direta copia o link pronto (quem abre já cai na mesa com o código preenchido)
  const copyText = session.direct ? 'Copiar o link da mesa' : 'Copiar o código da mesa'
  const copyLink = useStable(() => {
    const text = session.direct ? `${location.origin}${location.pathname}#${code ?? ''}` : (code ?? '')
    navigator.clipboard?.writeText(text).then(() => say(session.direct ? 'Link da mesa copiado.' : 'Código copiado.', true), () => say(`O código é ${code}`, true))
  })
  const onReconnect = useStable(() => session.reconnect())
  const wallButton = useMemo(() => narrow && <WallViewButton view={wallView} setView={setWallView} text />, [narrow, wallView, setWallView])

  // ---- arquivos (o rt desta sessão diz onde eles ficam) ----
  const upload = async <T,>(label: string, fn: () => Promise<T>): Promise<T | null> => {
    if (!rt.assets) { say('Seu acesso a esta página não permite enviar arquivos.'); return null }
    setBusy(label)
    try { return await fn() }
    catch (e) { sfx('ui.error'); say(e instanceof Error && e.message && !errCode(e) ? e.message : errCode(e) === 'too_large' ? 'Arquivo grande demais (máximo 20 MB).' : 'Não consegui enviar o arquivo. Tente de novo.'); return null }
    finally { setBusy(null) }
  }
  const boardFile = useBoardFile({ rt, session, upload, say, pick: boards.pick }) // exportar e importar mesa (B-37)
  const glbOk = (f: File) => /\.glb$/i.test(f.name) || (sfx('ui.error'), say('Use um arquivo .glb (arquivo único).'), false)

  const onMapGlb = useStable(async (f: File) => {
    if (!glbOk(f)) return
    const src = await upload('Enviando mapa 3D…', () => uploadGlb(rt, f))
    if (src) dispatch({ type: 'setMap', map: { kind: 'glb', src, name: f.name.slice(0, 60), scale: 1 } })
  })
  const onMapImage = useStable(async (f: File) => {
    const r = await upload('Enviando imagem…', () => uploadMapImage(rt, f))
    if (r) dispatch({ type: 'setMap', map: { kind: 'image', ...r, cols: defaultCols(r.px), name: f.name.slice(0, 60), scale: 1 } })
  })
  const onMusicFile = useStable(async (f: File) => {
    if (!/^audio\//.test(f.type) && !/\.(mp3|ogg|oga|wav|m4a|aac|flac|webm|opus)$/i.test(f.name)) { sfx('ui.error'); say('Use um arquivo de áudio (.mp3, .ogg, .wav…).'); return }
    const src = await upload('Enviando música…', () => uploadAudio(rt, f))
    if (src) musicCtl.send({ op: 'set', src: { kind: 'file', src }, name: f.name.replace(/\.\w+$/, '').slice(0, 80) })
  })
  // "Novo token" abre o formulário; o token só entra na mesa no "Adicionar"
  const [newKind, setNewKind] = useState<TokenInit['kind']>('player')
  const openNewToken = useStable((kind: TokenInit['kind']) => { setPicked([]); setNewKind(kind); togglePop('novo') })
  const cancelNewToken = (kind: TokenInit['kind']) => { library.setTab(kind === 'enemy' ? 'enemy' : 'character'); if (narrow) closePop(); else togglePop('lib') }
  const addToken = async (init: TokenInit, image: File | null, joinCombat = false) => {
    let img: string | null = null
    if (image) {
      img = await upload('Enviando imagem…', () => uploadPortrait(rt, image))
      if (!img) return // falhou: o formulário continua aberto
    }
    const id = newId('t')
    dispatch({ type: 'addToken', id, init: { ...init, img } })
    if (joinCombat) dispatch({ type: 'combat', c: { op: 'add', id } }) // token novo no meio do combate (B-16)
    closePop()
    setPicked([{ type: 'token', id }])
  }
  const addAsset = (kind: TableAsset['kind'], name: string, src?: AssetRef) => {
    const id = newId('a')
    dispatch({ type: 'addAsset', id, kind, name, src })
    setPicked([{ type: 'asset', id }])
  }
  // cópia ao lado, com o mesmo giro e tamanho; o arquivo do .glb é o mesmo
  const copyAsset = (a: TableAsset) => {
    const id = newId('a')
    dispatch({ type: 'addAsset', id, kind: a.kind, name: a.name, src: a.src, like: { x: a.x + 1, y: a.y, z: a.z, rot: a.rot, scale: a.scale } })
    setPicked([{ type: 'asset', id }])
  }
  const onAddProp = useStable((k: PropKind, n: string) => addAsset(k, n))
  const onAssetGlb = useStable(async (f: File) => {
    if (!glbOk(f)) return
    const src = await upload('Enviando asset 3D…', () => uploadGlb(rt, f))
    if (src) addAsset('glb', f.name.replace(/\.\w+$/, '').slice(0, 40), src)
  })
  const sendPortrait = useStable(async (tokenId: string, f: File) => {
    const id = await upload('Enviando imagem…', () => uploadPortrait(rt, f))
    if (id) dispatch({ type: 'patchToken', id: tokenId, patch: { img: id } })
  })
  const sendItemImage = useStable(async (tokenId: string, id: string, f: File) => {
    const img = await upload('Enviando imagem…', () => uploadItemImage(rt, f))
    if (img) dispatch({ type: 'sheet', tokenId, op: { op: 'patch', list: 'items', id, patch: { img } } })
  })
  const onPortrait = useStable((f: File) => { if (token) void sendPortrait(token.id, f) })

  const patchTok = useStable((id: string, p: TokenPatch) => dispatch({ type: 'patchToken', id, patch: p }))
  const patchBar = useStable((tokenId: string, id: string, p: Partial<SheetBar>) => dispatch({ type: 'sheet', tokenId, op: id === TEMP_ID ? { op: 'dnd', patch: { temp: p.cur } } : { op: 'patch', list: 'bars', id, patch: p } }))
  const openSheet = useStable(() => { if (token) { setSheetFor(token.id); sfx('ui.open') } })
  const removeSelS = useStable(removeSel)
  const toBoard = useStable((to: string) => { if (token) boards.toBoard(token.id, to) })
  const saveLib = useStable(() => { if (token) library.save(token) })
  const { mana } = getSystem(state?.system)
  const blankSheet = useMemo(() => newSheet(getSystem(state?.system ?? DEFAULT_SYSTEM)), [state?.system])
  // barras do token aberto no painel; a lista só muda quando a ficha dele muda (o painel é memo)
  const insSheet = token?.kind === 'player' ? state?.sheets?.[token.id] ?? blankSheet : null
  const insBars = useMemo(() => (insSheet ? tokenBars(insSheet) : NO_BARS), [insSheet])

  if (!state) {
    return (
      <div className="lobby"><div className="card">
        <h1>Mesa {code}</h1>
        <p className="muted">{session.error || 'Carregando a mesa…'}</p>
        <button className="btn" onClick={session.leave}>Voltar</button>
      </div></div>
    )
  }

  // o que mora nas gavetas (no celular, no painel)
  const mapPanel = isHost && <MapPanel key={state.map.kind} map={state.map} fog={fog.on} busy={busy} dispatch={dispatch} onGlb={onMapGlb} onImage={onMapImage} />
  const viewPanel = <ViewPanel {...{ cam, showGrid, setShowGrid, snap, setSnap, wallButton }} dice3d={dice.on} setDice3d={dice.setOn} onLookHere={isHost ? lookHere : undefined} />
  const libPanel = isHost && <LibraryPanel tab={library.tab} setTab={library.setTab} mana={mana} busy={busy} characters={library.characters} enemies={library.enemies} onTable={library.onTable} error={library.error}
    onAddProp={onAddProp} onGlb={onAssetGlb} onNewToken={openNewToken} onPlace={library.place} onRemove={library.remove} />
  const newForm = isHost && <NewTokenForm mana={mana} combat={!!state.combat} defaults={tokenDefaults(state.tokens.length + 1, newKind)} canUpload={!!rt.assets} busy={busy} onAdd={addToken} onCancel={cancelNewToken} />
  const leave = <button className="btn wide leave" onClick={session.leave}>Sair da mesa</button>
  const people = { peers, boards: boards.tabs, system: getSystem(state.system).short, rev: session.rev }
  return (
    <div className={`app ${chatOpen ? 'chat-open' : ''} tool-${tool}`}>
      {/* mouse na ficha: a cena só redesenha quando algo muda, mais o ritmo baixo do CalmTick (poupa a placa de vídeo) */}
      <div className="stage" ref={stage.stageRef} onPointerDown={stage.onDown} onPointerMove={stage.onMove} onPointerUp={stage.onUp} onPointerCancel={stage.onCancel}
        data-pings={rp.pings.length} data-rulers={rp.rulers.length} data-strokes={state.strokes.length} data-areas={state.areas.length} data-walls={wallCells(state.walls)} data-openings={state.openings.length} data-floors={floorCells(floors)} data-fog={fog.on ? fogCells(fog) : 'off'} data-live={draw.liveCount} data-turn={state.combat?.turn ?? ''} data-calm={calm ? 1 : 0}>
      <Canvas frameloop={calm ? 'demand' : 'always'} shadows gl={{ stencil: true }} dpr={[1, 2]} camera={{ position: [0, 11, 19], fov: 45 }}
        onPointerMissed={e => { if (selecting && (e as PointerEvent).pointerType !== 'mouse') clearSel() }}>
        {calm && <CalmTick />}
        <Scene {...{ map: state.map, tokens, assets, selKeys, onPick: pick, snap, showGrid, controlsRef, onError, labelRefs, cardRef, onPreview, onDrop, projRef, pickRef, rulers: rp.rulers, pings: rp.pings, strokes: draw.strokeViews, areas: draw.areaViews, turnId: state.combat?.turn ?? null, fog, fogView: fogTool.view, isHost, settleKey, floors, walls: shownWalls, openings: state.openings, wallView, wallPickRef, shakeRef: doors.shakeRef, lockTip: doors.lockTip, onUnlock: doors.onUnlock, groundRef, build: build.view }}
          onSettle={isHost ? onSettle : null} canDragAssets={isHost} interactive={selecting} camLeft={tool === 'move'} />
      </Canvas>
      {stage.box && <div className="marquee" style={{ left: Math.min(stage.box.x0, stage.box.x1), top: Math.min(stage.box.y0, stage.box.y1), width: Math.abs(stage.box.x1 - stage.box.x0), height: Math.abs(stage.box.y1 - stage.box.y0) }} />}
      </div>

      <TokenLabels tokens={tokens} selKeys={selKeys} labelRefs={labelRefs}
        mana={mana} extraBars={t => (t.kind === 'player' ? tokenBars(state.sheets?.[t.id] ?? blankSheet) : [])} />

      <header className={`top ${pop && !(narrow && newTok) ? 'popped' : ''}`}>
        <TopBar code={code} copyText={copyText} onCopy={copyLink} />
        <BoardTabs boards={boards.tabs} current={boards.current} isHost={isHost} pop={pop} onPop={togglePop} onClose={closePop} onPick={boards.pick}
          onAdd={boards.add} onRename={boards.rename} onOpen={boards.open} onRemove={boards.remove}
          busy={!!busy} onExport={boardFile.exportBoard} onImport={boardFile.importBoard} />
        {/* no celular a música e a lista de pessoas ficam no painel (até a parte do celular da B-07) */}
        {!narrow && <SoundBar open={pop === 'som'} onPop={togglePop} top={musicCtl.top} music={music} view={mv} isHost={isHost} busy={busy} onFile={onMusicFile} {...musicCtl.handlers} />}
        {!narrow && <PeopleBar open={pop === 'gente'} onPop={togglePop} copyText={copyText} onCopy={copyLink} {...people} />}
        {!narrow && <Drawers pop={pop} onPop={togglePop} onClose={closePop} panels={{ lib: libPanel, novo: newForm, mapa: mapPanel, opcoes: <>{viewPanel}{leave}</> }} />}
      </header>

      {narrow
        ? <TurnBanner state={state} isHost={isHost} dispatch={dispatch} />
        : <TurnQueue state={state} isHost={isHost} many={selected.length > 1} dispatch={dispatch} onPick={pickToken} />}

      {!narrow && <ToolDock {...{ tool, setTool, isHost, wallView, setWallView, draw, build, fog: fogTool }} strokeCount={state.strokes.length} canUndo={session.canUndo} canRedo={session.canRedo} onUndo={undo}>
        <SelectionBar count={selected.length} tokens={state.tokens.filter(t => selectedTokens.includes(t.id))} area={selecting ? draw.picked : null} isHost={isHost}
          combat={!combat && selectedTokens.length ? 'Começar combate' : combat && toCombat.length ? 'Somar ao combate' : ''} onCombat={combatSel}
          onRemove={removeSel} onClear={clearSel} onRemoveArea={draw.removeArea} onClearArea={() => draw.setPickedArea(null)} />
      </ToolDock>}

      <Notice connected={session.connected} gaveUp={session.gaveUp} direct={session.direct} isHost={isHost} hostHere={hostHere}
        busy={busy} mapFile={state.map.kind === 'placeholder' ? null : state.map.src.id} tip={tip} saveErr={session.saveErr}
        onReconnect={onReconnect} onCloseErr={session.dropSaveErr} />

      {/* celular: as mesmas coisas num painel só (até a parte do celular da B-07) */}
      {narrow && !leftOpen && (
        <button className="left-tab" onClick={() => setLeftOpen(true)} title="Abrir o painel" aria-label="Abrir o painel">
          Painel <span className="chev" aria-hidden>›</span>
        </button>
      )}
      {narrow && <aside className="panel left" hidden={!leftOpen}>
        <button className="left-close" onClick={() => setLeftOpen(false)} title="Recolher o painel" aria-label="Recolher o painel">‹</button>
        <PeopleList {...people} />
        {mapPanel}
        <MusicPanel music={music} view={mv} isHost={isHost} busy={busy} onFile={onMusicFile} {...musicCtl.handlers} />
        <CombatPanel state={state} isHost={isHost} dispatch={dispatch} />
        {viewPanel}
        <SfxPanel />
        {libPanel}
        {leave}
      </aside>}
      {narrow && newTok && newForm && <div className="win drawer"><button className="x" onClick={closePop} aria-label="Fechar">×</button>{newForm}</div>}

      {token && !newTok && (
        <TokenInspector key={`ins-${token.id}`} ref={cardRef} token={token} isHost={isHost} canUpload={!!rt.assets} busy={busy}
          patchToken={patchTok} mana={mana} extraBars={insBars}
          patchBar={patchBar} onPortrait={onPortrait} onOpenSheet={openSheet} onRemove={removeSelS} onClose={clearSel}
          boards={boards.targetsFor(token)} onToBoard={toBoard} libLabel={library.saveLabel(token)} onSaveLib={saveLib} />
      )}
      {asset && isHost && (
        <AssetInspector key={asset.id} ref={cardRef} asset={asset} onCopy={() => copyAsset(asset)} patch={p => dispatch({ type: 'patchAsset', id: asset.id, patch: p })}
          onRemove={removeSel} onClose={clearSel} />
      )}

      <ChatPanel log={visibleLog} rolling={dice.hidden} dispatch={dispatch} hostHere={hostHere} open={chatOpen} setOpen={setChatOpen} narrow={narrow} />

      {sheetToken && <SheetWindow key={sheetToken.id} token={sheetToken} system={state.system} saved={state.sheets?.[sheetToken.id]} log={visibleLog} rolling={dice.hidden} waitingInit={state.combat?.list.some(e => e.id === sheetToken.id && e.init === null) ?? false} dispatch={dispatch} hostHere={hostHere} onPortrait={rt.assets ? sendPortrait : undefined} onItemImage={rt.assets ? sendItemImage : undefined} busy={!!busy} full={narrow} onHover={setSheetHover} onClose={closeSheet} />}

      <Dice3d dice={dice} />
    </div>
  )
}
