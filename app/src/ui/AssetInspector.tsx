// Painel do objeto selecionado (só o mestre): nome, girar, tamanho
import type { AssetPatch, TableAsset } from '../table/types'

interface Props {
  asset: TableAsset
  patch: (p: AssetPatch) => void
  onRemove: () => void
  onClose: () => void
}

export default function AssetInspector({ asset, patch, onRemove, onClose }: Props) {
  return (
    <aside className="panel right">
      <div className="ins-head">
        <input className="name" value={asset.name} onChange={e => patch({ name: e.target.value.slice(0, 40) })} aria-label="Nome" />
        <button className="x" onClick={onClose} aria-label="Fechar">×</button>
      </div>
      <h3>Girar</h3>
      <div className="row">
        <button className="btn" onClick={() => patch({ rot: (asset.rot || 0) + Math.PI / 4 })}>↺ 45°</button>
        <button className="btn" onClick={() => patch({ rot: (asset.rot || 0) - Math.PI / 4 })}>↻ 45°</button>
      </div>
      <label className="slider">Tamanho
        <input type="range" min="0.3" max="4" step="0.05" value={asset.scale || 1}
          onChange={e => patch({ scale: +e.target.value })} />
        <b>{(asset.scale || 1).toFixed(2)}×</b>
      </label>
      <button className="btn danger wide" onClick={onRemove}>Remover objeto</button>
    </aside>
  )
}
