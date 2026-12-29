// Cena 3D: luz, mapa, grade, objetos, tokens, etiquetas e câmera
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { OrbitControls, Grid } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import MapView from './maps/MapView'
import Asset from './Asset'
import Token from './Token'
import CardAnchor, { type CardRef } from './CardAnchor'
import Lift from './Lift'
import Labels, { type LabelRefs } from './Labels'
import { groundAt, type MapRef } from './ground'
import { AreaMesh, Ping, Ruler, StrokeLine, type PingView, type RulerView } from './Fx'
import type { AreaView, StrokeView } from './Fx'
import Floors, { FloorPreview, type FloorGhost } from './Floors'
import FogCover from './FogCover'
import Walls, { BuildPreview, UnlockTip, type BuildView, type ShakeRef, type WallPickRef, type WallView } from './Walls'
import type { GroundPickRef, Moving, Picked, ProjectRef } from './selection'
export type { Moving, Picked, ProjectRef, Selection } from './selection'
import { cellCenter, nearestFree } from '../table/grid'
import { mapCells, mapCenter, viewScale } from '../table/mapSize'
import type { Fog, MapState, Pos, TableAsset, Token as TokenData, Floor, Opening, Wall } from '../table/types'
import { rendered } from '../renders'

// guarda na projRef uma função que leva um ponto da mesa pra posição na tela (px, relativo ao canvas)
// na pickRef o caminho de volta: ponto da tela -> ponto do chão (mapa ou plano zero)
// e na groundRef a altura do mapa num ponto da mesa, sem os blocos de chão (baseRef)
const FLOOR = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
function Projector({ projRef, pickRef, mapRef, baseRef, groundRef }: { projRef: ProjectRef; pickRef: GroundPickRef; mapRef: MapRef; baseRef: MapRef; groundRef: RefObject<GroundFn | null> }) {
  const camera = useThree(s => s.camera), size = useThree(s => s.size)
  useEffect(() => {
    const v = new THREE.Vector3()
    projRef.current = p => {
      v.set(p.x, p.y, p.z).project(camera)
      if (v.z > 1) return null // atrás da câmera
      return { x: (v.x + 1) / 2 * size.width, y: (1 - v.y) / 2 * size.height }
    }
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), out = new THREE.Vector3()
    const flat = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
    pickRef.current = (x, y, planeY) => {
      ndc.set(x / size.width * 2 - 1, -(y / size.height) * 2 + 1)
      ray.setFromCamera(ndc, camera)
      if (planeY !== undefined) {
        flat.constant = -planeY
        const q = ray.ray.intersectPlane(flat, out)
        return q ? { x: q.x, y: q.y, z: q.z } : null
      }
      const hit = mapRef.current ? ray.intersectObject(mapRef.current, true).find(h => !h.object.userData.noGround) : undefined
      const p = hit ? hit.point : ray.ray.intersectPlane(FLOOR, out)
      return p ? { x: p.x, y: p.y, z: p.z } : null
    }
    groundRef.current = (x, z) => groundAt(baseRef, x, z)
    return () => { projRef.current = null; pickRef.current = null; groundRef.current = null }
  }, [camera, size, projRef, pickRef, mapRef, baseRef, groundRef])
  return null
}
export type ControlsRef = RefObject<OrbitControlsImpl | null>
export type GroundFn = (x: number, z: number) => number

interface Props {
  map: MapState
  tokens: TokenData[]
  assets: TableAsset[]
  selKeys: ReadonlySet<string> // itens selecionados (selKey)
  onPick: (s: Picked, shift: boolean) => void // clique num item
  snap: boolean
  showGrid: boolean
  controlsRef: ControlsRef
  onError: (e: unknown) => void
  labelRefs: LabelRefs
  cardRef: CardRef // cartão do item selecionado (só abre com um)
  phone: boolean // celular: o cartão é uma folha embaixo, e a mesa sobe pra ele não cobrir o token
  onSettle: ((groundY: GroundFn) => void) | null
  canDragAssets: boolean
  onPreview: (items: Moving[]) => void // arrasto em andamento ([] = nada sendo arrastado)
  onDrop: (items: Moving[]) => void // posições finais
  projRef: ProjectRef
  pickRef: GroundPickRef
  groundRef: RefObject<GroundFn | null>
  fog: Fog // névoa (B-30)
  fogView: FloorGhost | null // retângulo sendo revelado ou coberto
  isHost: boolean
  settleKey: string // mudou: confere a altura de tudo de novo
  floors: Floor[] // chão em blocos (B-54)
  walls: Wall[] // paredes (B-35), já em cima do chão (raiseWalls)
  openings: Opening[] // portas e janelas delas
  wallView: WallView
  wallPickRef: WallPickRef
  shakeRef: ShakeRef // porta trancada que alguém tentou abrir (B-55)
  lockTip: Opening | null // porta trancada que o mestre clicou: mostra o "Destrancar"
  onUnlock: () => void
  build: BuildView | null // o que a ferramenta Construir está mostrando
  interactive: boolean // false fora de Selecionar: tokens e objetos travados
  camLeft: boolean // true só na ferramenta Mover: botão esquerdo arrasta a câmera
  rulers: RulerView[] // réguas ao vivo (minha e dos outros)
  pings: PingView[]
  strokes: StrokeView[] // desenhos salvos e ao vivo (B-28)
  areas: AreaView[] // áreas salvas e sendo puxadas (B-29)
  turnId: string | null // token da vez no combate (B-16): ganha o anel roxo
}

// botões do mouse da câmera.
// Selecionar, Régua e Ping: esquerdo fica com a ferramenta (a câmera ignora), direito arrasta, meio gira.
// Mover: esquerdo arrasta a câmera, direito gira. Nos dois o arrasto é rente ao chão e a roda dá zoom.
const MOUSE_SELECT = { LEFT: -1 as THREE.MOUSE, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.PAN }
const MOUSE_MOVE = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }

// centro da grade em mapa de tamanho ímpar: quem anda é a geometria, porque a Grid conta as linhas a partir
// da posição dela (mover o objeto levaria as linhas junto, meio quadrado fora)
function gridAt(m: THREE.Mesh | null, mid: { x: number; z: number }) {
  if (!m || m.geometry.userData.placed) return
  m.geometry.userData.placed = true
  m.geometry.translate(mid.x, mid.z, 0) // o y do plano vira o z da mesa dentro da Grid
}

export default function Scene({ map, tokens, assets, selKeys, onPick, snap, showGrid, controlsRef, onError, labelRefs, cardRef, phone, onSettle, canDragAssets, onPreview, onDrop, interactive, camLeft, projRef, pickRef, rulers, pings, strokes, areas, turnId, groundRef, fog, fogView, isHost, settleKey, floors, walls, openings, wallView, wallPickRef, shakeRef, lockTip, onUnlock, build }: Props) {
  rendered('Scene')
  const mapRef = useRef<THREE.Group>(null) // o mapa e os blocos de chão: tudo em que se pisa
  const baseRef = useRef<THREE.Group>(null) // só o mapa
  // reassenta tokens e objetos na superfície do mapa (só o mestre: carregou, mudou a escala, mudou o chão, ou entrou item novo, que nasce no nível zero)
  const resettle = useCallback(() => {
    if (!onSettle) return
    requestAnimationFrame(() => requestAnimationFrame(() => onSettle((x, z) => groundAt(mapRef, x, z))))
  }, [onSettle])
  useEffect(() => { resettle() }, [map.scale, map.kind, floors, tokens.length, assets.length, settleKey, resettle])
  const [dragging, setDragging] = useState(false)
  // soltou em cima de outro token: vai pro quadrado livre mais perto (já com a altura do chão lá)
  const freeSpot = (id: string, pos: Pos): Pos => {
    const p = nearestFree(tokens, pos.x, pos.z, id)
    return p.x === pos.x && p.z === pos.z ? pos : { ...p, y: groundAt(mapRef, p.x, p.z) }
  }
  // ---- arrasto de um item ou do grupo selecionado ----
  // o grupo é a seleção, se o item arrastado fizer parte dela; senão, só o item.
  // As posições de partida ficam guardadas no começo do arrasto; todos andam o mesmo tanto que o item puxado.
  const group = useRef<{ lead: string; start: (Moving & { from: Pos })[] } | null>(null)
  const members = (k: 't' | 'a', id: string): (Moving & { from: Pos })[] => {
    const key = `${k}:${id}`
    const keys = selKeys.has(key) && selKeys.size > 1 ? [...selKeys] : [key]
    const out: (Moving & { from: Pos })[] = []
    for (const kk of keys) {
      const [kind, iid] = kk.split(/:(.+)/) as ['t' | 'a', string]
      if (kind === 'a' && !canDragAssets) continue
      const it = (kind === 't' ? tokens : assets).find(i => i.id === iid)
      if (it) out.push({ k: kind, id: iid, pos: it, from: { x: it.x, y: it.y, z: it.z } })
    }
    return out
  }
  const begin = (k: 't' | 'a', id: string) => {
    const lead = `${k}:${id}`
    if (group.current?.lead !== lead) group.current = { lead, start: members(k, id) }
    return group.current
  }
  // posição de cada membro: a de partida + o quanto o item puxado andou
  const shifted = (g: NonNullable<typeof group.current>, pos: Pos, final: boolean): Moving[] => {
    const l = g.start.find(m => `${m.k}:${m.id}` === g.lead)
    if (!l) return []
    const dx = pos.x - l.from.x, dz = pos.z - l.from.z
    return g.start.map(m => {
      if (m === l) return { k: m.k, id: m.id, pos }
      let x = m.from.x + dx, z = m.from.z + dz
      if (final && snap) { x = cellCenter(x); z = cellCenter(z) }
      return { k: m.k, id: m.id, pos: { x, z, y: groundAt(mapRef, x, z) } }
    })
  }
  const dragOf = (k: 't' | 'a', id: string) => ({
    onDrag: (pos: Pos | null) => {
      if (!pos) { group.current = null; onPreview([]); return }
      onPreview(shifted(begin(k, id), pos, false))
    },
    onDrop: (pos: Pos) => {
      const g = begin(k, id)
      let items = shifted(g, pos, true)
      group.current = null
      if (items.length <= 1) {
        items = [{ k, id, pos: k === 't' ? freeSpot(id, pos) : pos }]
      } else {
        // vários: quem está na frente do movimento vai primeiro, pra nenhum token esbarrar
        // no lugar que um colega do grupo ainda vai liberar (o mestre aplica na ordem)
        const l = g.start.find(m => `${m.k}:${m.id}` === g.lead)!
        const dx = pos.x - l.from.x, dz = pos.z - l.from.z
        items.sort((a, b) => (b.pos.x * dx + b.pos.z * dz) - (a.pos.x * dx + a.pos.z * dz))
      }
      onDrop(items)
    },
  })
  // tamanho da área (B-63): a grade cobre o mapa; câmera, neblina, luz e sombra acompanham os mapas grandes
  const cells = mapCells(map), mid = mapCenter(cells), k = viewScale(map)
  const common = { mapRef, snap, setDragging, interactive }
  const one = selKeys.size === 1 ? [...selKeys][0] : ''
  const picked = one && (one[0] === 't' ? tokens : assets).find(i => `${one[0]}:${i.id}` === one)
  return (
    <>
      <color attach="background" args={['#1e202c']} />
      <fog attach="fog" args={['#1e202c', 30 * k, 70 * k]} />
      <hemisphereLight args={['#c9d4ff', '#2a1d12', 0.55]} />
      <directionalLight key={k} castShadow position={[8 * k, 18 * k, 10 * k]} intensity={1.6}
        shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004}
        shadow-camera-left={-16 * k} shadow-camera-right={16 * k} shadow-camera-top={16 * k} shadow-camera-bottom={-16 * k} />
      <group ref={mapRef}>
        <group ref={baseRef}><MapView map={map} onError={onError} onReady={resettle} /></group>
        <Floors floors={floors} showGrid={showGrid} />
      </group>
      {showGrid && (
        <Grid key={`${cells.cols}x${cells.rows}`} ref={m => gridAt(m, mid)} position={[0, 0.02, 0]} args={[cells.cols, cells.rows]} cellSize={1} cellThickness={0.6} cellColor="#8a7d68"
          sectionSize={5} sectionThickness={1.1} sectionColor="#b8913a" fadeDistance={60 * k} infiniteGrid={false} />
      )}
      {assets.map(a => (
        <Asset key={a.id} a={a} selected={selKeys.has(`a:${a.id}`)} onError={onError} {...common}
          canDrag={canDragAssets}
          onSelect={shift => { if (canDragAssets) onPick({ type: 'asset', id: a.id }, shift) }}
          {...dragOf('a', a.id)} />
      ))}
      {tokens.map(t => (
        <Token key={t.id} t={t} selected={selKeys.has(`t:${t.id}`)} turn={t.id === turnId} {...common}
          canDrag
          onSelect={shift => onPick({ type: 'token', id: t.id }, shift)}
          {...dragOf('t', t.id)} />
      ))}
      <Walls walls={walls} openings={openings} view={wallView} pickRef={wallPickRef} shakeRef={shakeRef} />
      {lockTip && <UnlockTip o={lockTip} walls={walls} onUnlock={onUnlock} />}
      {build && <BuildPreview b={build} walls={walls} />}
      {build?.floor && <FloorPreview g={build.floor} />}
      {fogView && <FloorPreview g={fogView} />}
      {fog.on && <FogCover fog={fog} tokens={tokens} isHost={isHost} />}
      {phone && <Lift item={tokens.find(t => t.id === (one ? one.slice(2) : turnId))} still={dragging} />}
      <Labels tokens={tokens} labelRefs={labelRefs} />
      {picked && !phone && <CardAnchor key={one} item={picked} cardRef={cardRef} />}
      {areas.map(a => <AreaMesh key={a.key} a={a} />)}
      {strokes.map(s => <StrokeLine key={s.key} s={s} />)}
      {rulers.map(r => <Ruler key={r.key} r={r} />)}
      {pings.map(p => <Ping key={p.id} p={p} />)}
      <Projector projRef={projRef} pickRef={pickRef} mapRef={mapRef} baseRef={baseRef} groundRef={groundRef} />
      <OrbitControls ref={controlsRef} makeDefault enabled={!dragging} enableDamping
        mouseButtons={camLeft ? MOUSE_MOVE : MOUSE_SELECT} screenSpacePanning={false}
        maxPolarAngle={Math.PI / 2.15} minDistance={4} maxDistance={45 * k} target={[0, 0, 0]} />
    </>
  )
}
