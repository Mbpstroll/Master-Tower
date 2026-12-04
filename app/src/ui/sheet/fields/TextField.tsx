// Campo de texto da ficha (uma linha ou várias), com rascunho (ver useDraft).
import { useDraft } from './useDraft'

interface Props {
  value: string
  onCommit: (v: string) => void
  max: number
  label: string // aria-label (e placeholder, se não tiver outro)
  placeholder?: string
  multiline?: boolean
  rows?: number
  className?: string
  disabled?: boolean
}

export default function TextField({ value, onCommit, max, label, placeholder, multiline, rows = 3, className = '', disabled }: Props) {
  const d = useDraft(value, onCommit)
  const common = {
    className: `sheet-input ${className}`,
    value: d.shown,
    disabled,
    'aria-label': label,
    placeholder: placeholder ?? label,
    maxLength: max,
    onBlur: d.end,
  }
  return multiline
    ? <textarea {...common} rows={rows} onChange={e => d.change(e.target.value.slice(0, max))} />
    : <input {...common} type="text" onChange={e => d.change(e.target.value.slice(0, max))}
        onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
}
