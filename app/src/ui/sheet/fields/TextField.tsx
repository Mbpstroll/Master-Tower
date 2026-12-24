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
  marks?: RegExp // com 1 grupo: colore esses trechos enquanto ninguém digita (CSS em .tw-marked)
}

export default function TextField({ value, onCommit, max, label, placeholder, multiline, rows = 3, className = '', disabled, marks }: Props) {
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
  const field = multiline
    ? <textarea {...common} rows={rows} onChange={e => d.change(e.target.value.slice(0, max))} />
    : <input {...common} type="text" onChange={e => d.change(e.target.value.slice(0, max))}
        onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
  if (!marks) return field
  // split com grupo devolve os trechos marcados nas posições ímpares
  return <div className="tw-marked">{field}{d.shown && <span aria-hidden="true">{d.shown.split(marks).map((t, i) => (i % 2 ? <mark key={i}>{t}</mark> : t))}</span>}</div>
}
