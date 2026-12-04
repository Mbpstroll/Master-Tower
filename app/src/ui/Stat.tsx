// Barra editável (vida, mana ou barra extra da ficha): atual / máximo, digitando os números
interface Props {
  label: string
  kind: 'hp' | 'mp' | 'extra'
  color?: string // cor da barra extra (vida e mana usam a cor do tema)
  cur: number
  max: number
  onCur: (v: number) => void
  onMax: (v: number) => void
  disabled?: boolean
  readOnly?: boolean // só pra olhar: número em texto, sem botões (inimigo visto pelo jogador)
}

export default function Stat({ label, kind, color, cur, max, onCur, onMax, disabled, readOnly }: Props) {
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
          <input type="number" value={cur} disabled={disabled} onChange={e => onCur(Math.max(0, +e.target.value || 0))} aria-label={`${label} atual`} />
          /
          <input type="number" value={max} min={1} disabled={disabled} onChange={e => onMax(Math.max(1, +e.target.value || 1))} aria-label={`${label} máximo`} />
        </span>
      </div>
      <div className={`meter ${kind}`}><i style={fill} /></div>
    </div>
  )
}
