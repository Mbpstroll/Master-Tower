import { memo, useCallback, useEffect, useRef, useState } from 'react'
import FileButton from './FileButton'
import { colsRange, mapCells, SHARP_PX, type ImagePx } from '../table/mapSize'
import type { Action, MapState } from '../table/types'
import { rendered } from '../renders'

interface Props {
  map: MapState
  fog: boolean
  busy: string | null
  dispatch: (a: Action) => void
  onGlb: (f: File) => void
  onImage: (f: File) => void
}

// Largura do mapa em quadrados. Vai só no 'change' do navegador (Enter, sair do campo ou setinha):
// no meio da digitação, o "6" de "60" já encolheria o mapa
function ColsField({ cols, px, onCols }: { cols: number; px: ImagePx; onCols: (n: number) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const [min, max] = colsRange(px)
  useEffect(() => {
    const el = ref.current!
    el.value = String(cols)
    const send = () => {
      const n = el.value.trim() === '' ? cols : Math.max(min, Math.min(max, Math.round(+el.value)))
      el.value = String(n)
      if (n !== cols) onCols(n)
    }
    el.addEventListener('change', send)
    return () => el.removeEventListener('change', send)
  }, [cols, min, max, onCols])
  return (
    <div className="map-size"><span>Largura em quadrados</span>
      <button disabled={cols <= min} onClick={() => onCols(cols - 1)} aria-label="Diminuir o mapa">−</button>
      <input ref={ref} className="map-cols" type="number" min={min} max={max} defaultValue={cols} aria-label="Largura em quadrados" />
      <button disabled={cols >= max} onClick={() => onCols(cols + 1)} aria-label="Aumentar o mapa">+</button>
    </div>
  )
}

const KINDS: [MapState['kind'], string][] = [['image', 'Imagem'], ['glb', '3D'], ['placeholder', 'Exemplo']]

// Mapa (só o mestre). As abas só mostram as opções de cada tipo: o mapa da mesa troca quando escolhe o arquivo ou usa o exemplo
function MapPanel({ map, fog, busy, dispatch, onGlb, onImage }: Props) {
  rendered('MapPanel')
  const [kind, setKind] = useState(map.kind) // o Table remonta (key) quando chega mapa de outro tipo
  const now = kind === map.kind // a aba aberta é a do mapa que está na mesa
  const { cols, rows } = mapCells(map)
  const sendCols = useCallback((n: number) => dispatch({ type: 'setMapCols', cols: n }), [dispatch])
  const px = now && map.kind === 'image' ? map.px : undefined
  const perCell = px ? Math.round(px.w / cols) : 0
  return (
    <section className="map-panel">
      <h2>Mapa</h2>
      <div className="seg" role="group" aria-label="Tipo de mapa">
        {KINDS.map(([id, name]) => <button key={id} className={`opt ${kind === id ? 'on' : ''}`} aria-pressed={kind === id} data-map={id} onClick={() => setKind(id)}>{name}</button>)}
      </div>
      {kind === 'placeholder' ? <>
        <p className="note">Masmorra pronta pra testar, 24 x 24 quadrados.</p>
        {!now && <button className="btn primary wide" onClick={() => dispatch({ type: 'setMap', map: { kind: 'placeholder', scale: 1 } })}>Usar a masmorra</button>}
      </> : (
        <div className="map-file">
          <span>{now ? map.name : 'Nenhum arquivo'}</span>
          <FileButton className="btn primary" accept={kind === 'glb' ? '.glb' : 'image/*'} disabled={!!busy} onFile={kind === 'glb' ? onGlb : onImage}>{now ? 'Trocar arquivo' : 'Escolher arquivo'}</FileButton>
        </div>
      )}
      {kind === 'glb' && <>
        {now && <label className="slider">Escala
          <input type="range" min="0.25" max="3" step="0.05" value={map.scale || 1}
            onChange={e => dispatch({ type: 'setMapScale', scale: +e.target.value })} />
          <b>{(map.scale || 1).toFixed(2).replace('.', ',')}×</b>
        </label>}
        <p className="note">Modelo do Blender em .glb, sem compressão Draco.</p>
      </>}
      {now && map.kind === 'image' && !px && <p className="note">Envie a imagem de novo pra escolher o tamanho em quadrados.</p>}
      {px && (
        <>
          <ColsField cols={cols} px={px} onCols={sendCols} />
          <p className="note map-info">{cols} x {rows} quadrados. Imagem de {px.w} x {px.h} px, {perCell} px por quadrado.</p>
          {perCell < SHARP_PX && <p className="note map-blur">Nesse tamanho a imagem fica borrada de perto.</p>}
        </>
      )}
      <div className="win-part">
        <label className="switch">Névoa de guerra<input type="checkbox" className="map-fog" checked={fog} onChange={e => dispatch({ type: 'fogOn', on: e.target.checked })} /></label>
      </div>
    </section>
  )
}

// memo: só redesenha quando as props mudam (a mesa redesenha a cada movimento de token)
export default memo(MapPanel)
