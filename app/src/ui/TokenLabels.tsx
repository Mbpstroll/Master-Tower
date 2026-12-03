// Etiquetas HTML (nome + vida + mana) sobre os tokens. A posição na tela é atualizada
// a cada frame por scene/Labels.jsx, usando os elementos guardados em labelRefs.
import type { Token } from '../table/types'
import type { LabelRefs } from '../scene/Labels'
import type { Selection } from '../scene/Scene'

export default function TokenLabels({ tokens, sel, labelRefs }: { tokens: Token[]; sel: Selection; labelRefs: LabelRefs }) {
  return (
    <div className="labels" aria-hidden="true">
      {tokens.map(t => {
        const hp = Math.max(0, Math.min(1, t.hp / t.hpMax)), mp = Math.max(0, Math.min(1, t.mp / t.mpMax))
        return (
          <div key={t.id} ref={el => { if (el) labelRefs.current[t.id] = el; else delete labelRefs.current[t.id] }}
            className={`tag ${hp === 0 ? 'down' : ''} ${sel?.id === t.id ? 'sel' : ''}`}>
            <div className="tag-name">{t.name}</div>
            <div className="bar hp"><i style={{ width: `${hp * 100}%` }} /><span>{t.hp}/{t.hpMax}</span></div>
            <div className="bar mp"><i style={{ width: `${mp * 100}%` }} /><span>{t.mp}/{t.mpMax}</span></div>
          </div>
        )
      })}
    </div>
  )
}
