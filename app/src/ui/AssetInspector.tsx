// Cartão do objeto selecionado, ao lado dele (só o mestre): nome, girar, tamanho, duplicar e remover
import type { Ref } from 'react'
import type { AssetPatch, TableAsset } from '../table/types'

interface Props {
  ref: Ref<HTMLElement> // quem põe o cartão ao lado do objeto é a cena (CardAnchor)
  asset: TableAsset
  patch: (p: AssetPatch) => void
  onCopy: () => void
  onRemove: () => void
  onClose: () => void
}

export default function AssetInspector({ ref, asset, patch, onCopy, onRemove, onClose }: Props) {
  const deg = (Math.round(((asset.rot || 0) * 180) / Math.PI) % 360 + 360) % 360, scale = asset.scale || 1
  return (
    <aside ref={ref} className="win token-card object-card" aria-label="Objeto selecionado">
      <input className="name" value={asset.name} onChange={e => patch({ name: e.target.value.slice(0, 40) })} aria-label="Nome" />
      <button className="x" onClick={onClose} aria-label="Fechar">×</button>
      <label className="slider">Girar
        <input type="range" min="0" max="315" step="45" value={deg} onChange={e => patch({ rot: (+e.target.value * Math.PI) / 180 })} />
        <b>{deg}°</b>
      </label>
      <label className="slider">Tamanho
        <input type="range" min="0.3" max="4" step="0.05" value={scale} onChange={e => patch({ scale: +e.target.value })} />
        <b>{scale.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}×</b>
      </label>
      <div className="row">
        <button className="btn primary asset-copy" onClick={onCopy}>Duplicar</button>
        <button className="btn asset-remove" onClick={onRemove}>Remover</button>
      </div>
    </aside>
  )
}
