// Campo de fórmula (ataque ou dano) com botão de rolar.
// Embaixo mostra o que vai ser rolado de verdade ("1d20 + 5") ou o erro. Com erro, o botão não rola.
import TextField from './TextField'
import { formula } from '../../../table/dice'
import { parseFormula, type FormulaRef } from '../../../sheet/formula'
import { LEN } from '../../../sheet/limits'
import type { PageProps } from '../types'

interface Props {
  value: string
  onCommit: (v: string) => void
  refs: FormulaRef[]
  label: string // aria-label do campo ("Dados de ataque")
  rollLabel: string // nome da rolagem no chat ("Adaga: Ataque")
  buttonLabel: string // texto do botão ("Ataque")
  placeholder?: string
  roll: PageProps['roll']
}

export default function FormulaField({ value, onCommit, refs, label, rollLabel, buttonLabel, placeholder, roll }: Props) {
  const parsed = parseFormula(value, refs)
  return (
    <div className={`sheet-formula ${!parsed.ok && parsed.error ? 'bad' : ''}`}>
      <div className="sheet-formula-row">
        <TextField className="formula" value={value} max={LEN.formula} label={label} placeholder={placeholder} onCommit={onCommit} />
        <button className="btn sm sheet-roll" disabled={!parsed.ok} aria-label={`Rolar ${rollLabel}`}
          title={parsed.ok ? `Rolar ${formula(parsed.roll.dice, parsed.roll.bonus)}` : undefined}
          onClick={() => { if (parsed.ok) roll(parsed.roll, rollLabel) }}>{buttonLabel}</button>
      </div>
      {parsed.ok
        ? <span className="sheet-formula-hint" data-ok="1">= {formula(parsed.roll.dice, parsed.roll.bonus)}</span>
        : parsed.error && <span className="sheet-formula-hint" role="alert">{parsed.error}</span>}
    </div>
  )
}
