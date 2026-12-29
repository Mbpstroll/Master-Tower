// Etiquetas HTML sobre os tokens: o nome e barras finas de vida, mana e extras da ficha (as extras só com valor).
// Os números aparecem com o mouse em cima. A posição e o hover são atualizados a cada frame por scene/Labels.tsx.
import { isEnemy } from '../table/permissions'
import type { Token } from '../table/types'
import { TEMP_ID } from '../sheet/dnd'
import type { SheetBar } from '../sheet/types'
import type { LabelRefs } from '../scene/Labels'
import { rendered } from '../renders'

// ícone de inimigo (duas espadas cruzadas), antes do nome
const EnemyIcon = () => (
  <svg className="tag-enemy-icon" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
    <path d="M3.5 3.5 12 12M12.5 3.5 4 12M2.5 10.5l3 3M13.5 10.5l-3 3" />
  </svg>
)

const width = (cur: number, max: number) => ({ width: `${Math.max(0, Math.min(1, cur / Math.max(1, max))) * 100}%` })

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
        const extras = extraBars(t).filter(b => b.cur > 0).map(b => ({ ...b, n: b.id === TEMP_ID ? `+${b.cur}` : `${b.cur}/${b.max}` }))
        const hp = `${t.hp}/${t.hpMax}`, mp = `${t.mp}/${t.mpMax}`
        return (
          <div key={t.id} ref={el => { if (el) labelRefs.current[t.id] = el; else delete labelRefs.current[t.id] }}
            className={`tag ${isEnemy(t) ? 'enemy' : ''} ${t.hp <= 0 ? 'down' : ''} ${selKeys.has(`t:${t.id}`) ? 'sel' : ''}`}>
            <div className="tag-name">
              {isEnemy(t) && <EnemyIcon />}<span>{t.name}</span>
              <span className="tag-nums">{extras.map(b => <b key={b.id}>{b.n}</b>)}<b className="hp">{hp}</b>{mana && <b className="mp">{mp}</b>}</span>
            </div>
            {/* barras extras acima da vida; data-n: os números, pros testes */}
            {extras.map(b => <div key={b.id} className="bar extra" data-name={b.name} data-n={b.n}><i style={{ ...width(b.cur, b.max), background: b.color }} /></div>)}
            <div className="bar hp" data-n={hp}><i style={width(t.hp, t.hpMax)} /></div>
            {mana && <div className="bar mp" data-n={mp}><i style={width(t.mp, t.mpMax)} /></div>}
          </div>
        )
      })}
    </div>
  )
}
