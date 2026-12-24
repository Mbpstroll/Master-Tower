// Peças da ficha do D&D: moldura de canto cortado, bolinha de proficiência e lápis dos ajustes.
import type { ReactNode } from 'react'
import NumField from '../fields/NumField'
import { formatMod } from '../../../system'
import { formula } from '../../../table/dice'
import { parseFormula, type FormulaRef } from '../../../sheet/formula'
import type { PageProps } from '../types'

// moldura; o nome do bloco vai embaixo do valor, como na ficha de papel
export function Frame({ label, edit, children, className = '', inner = '' }: { label?: ReactNode; edit?: ReactNode; children: ReactNode; className?: string; inner?: string }) {
  return (
    <div className={`dnd-cut ${className}`}>
      <div className={`dnd-in ${inner}`}>
        {children}
        {label && <h3 className="dnd-label">{label}</h3>}
        {edit}
      </div>
    </div>
  )
}

// campo curto com o nome embaixo
export const Info = ({ label, children }: { label: string; children: ReactNode }) => <div className="dnd-info"><div>{children}</div><span aria-hidden="true">{label}</span></div>

export function Pencil({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button className={`dnd-pencil ${on ? 'on' : ''}`} aria-pressed={on} aria-label={label} title={label} onClick={onClick}>
      <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d="M2.5 13.5 3.3 10.3 10.8 2.8l2.4 2.4L5.7 12.7z" /></svg>
    </button>
  )
}

const LEVELS = ['sem proficiência', 'proficiente', 'proficiência dobrada']
export function ProfDot({ level, max, name, onChange }: { level: number; max: 1 | 2; name: string; onChange: (v: number) => void }) {
  return (
    <button className={`dnd-dot d${level}`} data-level={level} aria-label={`Proficiência em ${name}`} aria-pressed={level > 0} title={LEVELS[level]}
      onClick={() => onChange(level >= max ? 0 : level + 1)} />
  )
}

// marcador simples (testes contra a morte)
export function Dots({ value, name, onChange }: { value: number; name: string; onChange: (v: number) => void }) {
  return (
    <span className="dnd-dots">
      {[1, 2, 3].map(i => <button key={i} className={`dnd-dot d${value >= i ? 1 : 0}`} aria-label={`${name} ${i}`} aria-pressed={value >= i} onClick={() => onChange(value === i ? i - 1 : i)} />)}
    </span>
  )
}

interface RowProps { id: string; name: string; total: number; level: number; max: 1 | 2; adj: number; editing: boolean; onLevel: (v: number) => void; onAdj: (v: number) => void; onRoll: () => void }
// linha de resistência ou perícia: bolinha, total que rola e nome. Com o lápis ligado, o ajuste no lugar da rolagem
export function CheckRow({ id, name, total, level, max, adj, editing, onLevel, onAdj, onRoll }: RowProps) {
  return (
    <div className="dnd-row" data-id={id}>
      <ProfDot level={level} max={max} name={name} onChange={onLevel} />
      {editing
        ? <label className="dnd-row-edit"><NumField value={adj} min={-99} max={99} label={`Ajuste de ${name}`} onCommit={onAdj} /><span>{name}</span></label>
        : <button className="dnd-row-roll" aria-label={`Rolar ${name}`} title={adj ? `Inclui ajuste de ${formatMod(adj)}` : undefined} onClick={onRoll}>
            <b className={`dnd-roll ${adj ? 'adj' : ''}`}>{formatMod(total)}</b><span>{name}</span>
          </button>}
    </div>
  )
}

// "+7" quando é um d20, a fórmula inteira nos outros. Vazia ou com erro: não rola
export function FormulaButton({ src, refs, roll, label }: { src: string; refs: FormulaRef[]; roll: PageProps['roll']; label: string }) {
  const r = parseFormula(src, refs)
  if (!r.ok) return <button className="dnd-value" disabled aria-label={`Rolar ${label}`} title={r.error || 'Sem dados ainda'}>{r.error ? '!' : ''}</button>
  const { dice, bonus } = r.roll
  return <button className="dnd-value dnd-roll" aria-label={`Rolar ${label}`} title={`Rolar ${formula(dice, bonus)}`} onClick={() => roll(r.roll, label)}>{dice.length === 1 && dice[0] === 20 ? formatMod(bonus) : formula(dice, bonus).replace(/ /g, '')}</button>
}
