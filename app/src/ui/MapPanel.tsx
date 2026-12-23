import { memo, useCallback, useEffect, useRef } from 'react'
import FileButton from './FileButton'
import { colsRange, mapCells, SHARP_PX, type ImagePx } from '../table/mapSize'
import type { Action, MapState } from '../table/types'
import { rendered } from '../renders'

interface Props {
  map: MapState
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
  return <input ref={ref} className="map-cols" type="number" min={min} max={max} defaultValue={cols} />
}

// Painel do mestre: escolher o mapa (exemplo, .glb ou imagem), a escala do .glb e o tamanho da imagem
function MapPanel({ map, busy, dispatch, onGlb, onImage }: Props) {
  rendered('MapPanel')
  const { cols, rows } = mapCells(map)
  const sendCols = useCallback((n: number) => dispatch({ type: 'setMapCols', cols: n }), [dispatch])
  const px = map.kind === 'image' ? map.px : undefined
  const perCell = px ? Math.round(px.w / cols) : 0
  return (
    <section>
      <h2>Mapa</h2>
      <div className="row">
        <button className={`btn ${map.kind === 'placeholder' ? 'on' : ''}`} onClick={() => dispatch({ type: 'setMap', map: { kind: 'placeholder', scale: 1 } })}>Masmorra exemplo</button>
      </div>
      <div className="row">
        <FileButton accept=".glb" disabled={!!busy} onFile={onGlb}>Mapa 3D (.glb)</FileButton>
        <FileButton accept="image/*" disabled={!!busy} onFile={onImage}>Imagem</FileButton>
      </div>
      {map.name && <p className="note">{map.name}</p>}
      {map.kind === 'glb' && (
        <label className="slider">Escala
          <input type="range" min="0.25" max="3" step="0.05" value={map.scale || 1}
            onChange={e => dispatch({ type: 'setMapScale', scale: +e.target.value })} />
          <b>{(map.scale || 1).toFixed(2)}×</b>
        </label>
      )}
      {map.kind === 'image' && !px && <p className="note">Envie a imagem de novo pra escolher o tamanho em quadrados.</p>}
      {px && (
        <>
          <label className="map-size">Largura em quadrados <ColsField cols={cols} px={px} onCols={sendCols} /></label>
          <p className="note map-info">{cols} x {rows} quadrados. Imagem de {px.w} x {px.h} px, {perCell} px por quadrado.</p>
          {perCell < SHARP_PX && <p className="note map-blur">Nesse tamanho a imagem fica borrada de perto.</p>}
        </>
      )}
    </section>
  )
}

// memo: só redesenha quando as props mudam (a mesa redesenha a cada movimento de token)
export default memo(MapPanel)
