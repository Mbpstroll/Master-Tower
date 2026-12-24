// Barra editável (vida, mana ou barra extra da ficha): atual / máximo, digitando os números.
// Os campos têm rascunho (NumField): a digitação do jogador não depende da resposta do mestre (B-68).
import NumField from './sheet/fields/NumField'
import { NUM } from '../sheet/limits'

const MAX = 9999 // vida e mana: mesmo limite da conferência do mestre (table/validate.ts)

interface Props {
  label: string
  kind: 'hp' | 'mp' | 'extra'
  color?: string // cor da barra extra (vida e mana usam a cor do tema)
  cur: number
  max: number
  curMax?: number // maior valor aceito no atual (barra extra não passa do máximo; vida e mana podem)
  onCur: (v: number) => void
  onMax?: (v: number) => void // sem isso, o máximo é só texto (vida temporária)
  disabled?: boolean
  readOnly?: boolean // só pra olhar: número em texto, sem botões (inimigo visto pelo jogador)
}

export default function Stat({ label, kind, color, cur, max, curMax = MAX, onCur, onMax, disabled, readOnly }: Props) {
  const pct = Math.max(0, Math.min(100, (cur / Math.max(1, max)) * 100))
  const fill = { width: `${pct}%`, ...(color ? { background: color } : {}) }
  if (readOnly) return (
    <div className="stat">
      <div className="stat-head"><span>{label}</span><span className="stat-value">{cur} / {max}</span></div>
      <div className={`meter ${kind}`}><i style={fill} /></div>
    </div>
  )
  return (
    <div className="stat" data-name={label}>
      <div className="stat-head">
        <span>{label}</span>
        <span className="stat-num">
          <NumField value={cur} min={0} max={curMax} disabled={disabled} onCommit={onCur} label={`${label} atual`} />
          /
          {onMax ? <NumField value={max} min={1} max={kind === 'extra' ? NUM.max : MAX} disabled={disabled} onCommit={onMax} label={`${label} máximo`} /> : max}
        </span>
      </div>
      <div className={`meter ${kind}`}><i style={fill} /></div>
    </div>
  )
}
