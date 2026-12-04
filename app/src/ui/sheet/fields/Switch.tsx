// Liga e desliga (custo, recarga e usos de uma habilidade)
export default function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button className={`sheet-switch ${on ? 'on' : ''}`} role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      <span className="track"><span className="knob" /></span>
      {label}
    </button>
  )
}
