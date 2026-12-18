import { memo } from 'react'
import FileButton from './FileButton'
import type { Action, MapState } from '../table/types'
import { rendered } from '../renders'

interface Props {
  map: MapState
  busy: string | null
  dispatch: (a: Action) => void
  onGlb: (f: File) => void
  onImage: (f: File) => void
}

// Painel do mestre: escolher o mapa (exemplo, .glb ou imagem) e a escala
function MapPanel({ map, busy, dispatch, onGlb, onImage }: Props) {
  rendered('MapPanel')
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
    </section>
  )
}

// memo: só redesenha quando as props mudam (a mesa redesenha a cada movimento de token)
export default memo(MapPanel)
