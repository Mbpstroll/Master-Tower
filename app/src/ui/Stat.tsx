// Barra editável de vida/mana: atual / máximo, com botões -5 -1 +1 +5
interface Props {
  label: string
  kind: 'hp' | 'mp'
  cur: number
  max: number
  onCur: (v: number) => void
  onMax: (v: number) => void
  disabled?: boolean
  readOnly?: boolean // só pra olhar: número em texto, sem botões (inimigo visto pelo jogador)
}

export default function Stat({ label, kind, cur, max, onCur, onMax, disabled, readOnly }: Props) {
  const pct = Math.max(0, Math.min(100, (cur / max) * 100))
  if (readOnly) return (
    <div className="stat">
      <div className="stat-head"><span>{label}</span><span className="stat-value">{cur} / {max}</span></div>
      <div className={`meter ${kind}`}><i style={{ width: `${pct}%` }} /></div>
    </div>
  )
  return (
    <div className="stat">
      <div className="stat-head">
        <span>{label}</span>
        <span className="stat-num">
          <input type="number" value={cur} disabled={disabled} onChange={e => onCur(Math.max(0, +e.target.value || 0))} aria-label={`${label} atual`} />
          /
          <input type="number" value={max} min={1} disabled={disabled} onChange={e => onMax(Math.max(1, +e.target.value || 1))} aria-label={`${label} máximo`} />
        </span>
      </div>
      <div className={`meter ${kind}`}><i style={{ width: `${pct}%` }} /></div>
      <div className="steps">
        {[-5, -1, 1, 5].map(d => (
          <button key={d} className="btn sm" disabled={disabled} onClick={() => onCur(Math.max(0, Math.min(max, cur + d)))}>{d > 0 ? `+${d}` : d}</button>
        ))}
      </div>
    </div>
  )
}
