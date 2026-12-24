// Etiquetas HTML (nome + vida + mana + barras extras da ficha) sobre os tokens. A posição na tela é atualizada
// a cada frame por scene/Labels.tsx, usando os elementos guardados em labelRefs.
import { isEnemy } from '../table/permissions'
import type { Token } from '../table/types'
import { TEMP_ID } from '../sheet/dnd'
import type { SheetBar } from '../sheet/types'

// ícone de inimigo (duas espadas cruzadas) que fica acima da etiqueta
const EnemyIcon = () => (
  <span className="tag-enemy-icon">
    <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <path d="M3.5 3.5 12 12M12.5 3.5 4 12M2.5 10.5l3 3M13.5 10.5l-3 3" />
    </svg>
  </span>
)
import type { LabelRefs } from '../scene/Labels'
import { rendered } from '../renders'

interface Props {
  tokens: Token[]
  selKeys: ReadonlySet<string> // tokens selecionados ('t:<id>')
  labelRefs: LabelRefs
  mana: boolean // o sistema da mesa usa mana?
  extraBars: (t: Token) => SheetBar[] // barras extras da ficha (Proteção, Sanidade...); inimigo não tem
}

export default function TokenLabels({ tokens, selKeys, labelRefs, mana, extraBars }: Props) {
  rendered('TokenLabels')
  return (
    <div className="labels" aria-hidden="true">
      {tokens.map(t => {
        const hp = Math.max(0, Math.min(1, t.hp / t.hpMax)), mp = Math.max(0, Math.min(1, t.mp / t.mpMax))
        return (
          <div key={t.id} ref={el => { if (el) labelRefs.current[t.id] = el; else delete labelRefs.current[t.id] }}
            className={`tag ${isEnemy(t) ? 'enemy' : ''} ${hp === 0 ? 'down' : ''} ${selKeys.has(`t:${t.id}`) ? 'sel' : ''}`}>
            {isEnemy(t) && <EnemyIcon />}
            <div className="tag-name">{t.name}</div>
            {/* barras extras acima da vida */}
            {extraBars(t).map(b => (
              <div key={b.id} className="bar extra" data-name={b.name}>
                <i style={{ width: `${Math.max(0, Math.min(1, b.cur / Math.max(1, b.max))) * 100}%`, background: b.color }} />
                <span>{b.id === TEMP_ID ? `+${b.cur}` : `${b.cur}/${b.max}`}</span>
              </div>
            ))}

            <div className="bar hp"><i style={{ width: `${hp * 100}%` }} /><span>{t.hp}/{t.hpMax}</span></div>
            {mana && <div className="bar mp"><i style={{ width: `${mp * 100}%` }} /><span>{t.mp}/{t.mpMax}</span></div>}
          </div>
        )
      })}
    </div>
  )
}
