import FileButton from './FileButton'
import { PROP_KINDS } from '../scene/props/props'

// Painel do mestre: adicionar tokens e objetos
export default function AddPanel({ busy, onAddToken, onAddProp, onGlb }) {
  return (
    <section>
      <h2>Adicionar</h2>
      <button className="btn primary wide" onClick={onAddToken}>+ Token</button>
      <div className="row wrap">
        {PROP_KINDS.map(([k, n]) => <button key={k} className="btn" onClick={() => onAddProp(k, n)}>{n}</button>)}
      </div>
      <FileButton className="btn wide" accept=".glb" disabled={!!busy} onFile={onGlb}>Asset 3D (.glb)</FileButton>
    </section>
  )
}
