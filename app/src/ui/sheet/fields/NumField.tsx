// Campo numérico da ficha, com rascunho (ver useDraft). Aceita apagar e digitar de novo;
// só manda quando o texto é um número válido. Ao sair com o campo vazio, volta pro valor anterior.
import { useDraft } from './useDraft'

interface Props {
  value: number
  onCommit: (v: number) => void
  min: number
  max: number
  label: string
  className?: string
  disabled?: boolean
}

const parse = (s: string) => (/^-?\d+$/.test(s.trim()) ? Number(s.trim()) : null)

export default function NumField({ value, onCommit, min, max, label, className = '', disabled }: Props) {
  const clamp = (n: number) => Math.max(min, Math.min(max, n))
  const d = useDraft(String(value), s => { const n = parse(s); if (n !== null) onCommit(clamp(n)) }, {
    same: (draft, cur) => parse(draft) === null || clamp(parse(draft) ?? 0) === Number(cur),
  })
  return (
    <input className={`sheet-input num ${className}`} type="text" inputMode="numeric" value={d.shown} disabled={disabled}
      aria-label={label} onBlur={d.end}
      onChange={e => d.change(e.target.value.replace(/[^\d-]/g, '').slice(0, 7))}
      onKeyDown={e => {
        if (e.key === 'Enter') e.currentTarget.blur()
        // setas pra cima e pra baixo somam e tiram 1
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault()
          const n = clamp((parse(d.shown) ?? value) + (e.key === 'ArrowUp' ? 1 : -1))
          d.change(String(n))
        }
      }} />
  )
}
