// Escolher magia da lista pronta, ou criar uma própria. A da lista entra na ficha como cópia.
import { useState } from 'react'
import { DISCIPLINES } from './disciplines'
import { SPELLS, type Spell } from './spells'
import { normalizeName } from '../../../sheet/formula'
import { SKILL_KINDS } from '../../../sheet/limits'
import type { SheetSkill, SkillKind } from '../../../sheet/types'

interface Props { skills: SheetSkill[]; full: boolean; onPick: (s: Spell) => void; onOwn: () => void }

export default function SpellPicker({ skills, full, onPick, onOwn }: Props) {
  const [kind, setKind] = useState<SkillKind>('')
  const [text, setText] = useState('')
  const q = normalizeName(text)
  const list = SPELLS.filter(s => (!kind || s.kind === kind) && normalizeName(s.name).includes(q))
  const have = new Set(skills.map(s => s.name))
  return (
    <div className="tw-picker">
      <button className="tw-own" disabled={full} onClick={onOwn}>Criar magia própria</button>
      <input className="sheet-input" type="search" value={text} placeholder="Buscar pelo nome" aria-label="Buscar magia" onChange={e => setText(e.target.value)} />
      <div className="tw-filter" role="group" aria-label="Filtrar por disciplina">
        {SKILL_KINDS.map(k => k && SPELLS.some(s => s.kind === k) && <button key={k} aria-pressed={k === kind} aria-label={DISCIPLINES[k].name} title={DISCIPLINES[k].name} style={{ color: DISCIPLINES[k].color }} onClick={() => setKind(k === kind ? '' : k)}>
          <svg viewBox="0 0 512 512" aria-hidden="true"><path fill="currentColor" fillRule="evenodd" d={DISCIPLINES[k].d} /></svg></button>)}
      </div>
      <ul className="tw-spells" aria-label="Magias prontas">
        {list.map(s => {
          const disc = DISCIPLINES[s.kind as Exclude<SkillKind, ''>], got = have.has(s.name)
          return <li key={s.kind + s.name}><button disabled={full || got} data-name={s.name} onClick={() => onPick(s)}>
            <svg viewBox="0 0 512 512" role="img" aria-label={disc.name} style={{ color: disc.color }}><path fill="currentColor" fillRule="evenodd" d={disc.d} /></svg>
            <span><b>{s.name}</b><small>{disc.name} · nível {s.level} · custo {s.cost}</small><span>{s.effect}</span></span>
            <em>{got ? 'Na ficha' : '+'}</em>
          </button></li>
        })}
        {!list.length && <li className="sheet-empty">Nenhuma magia com esse nome.</li>}
      </ul>
    </div>
  )
}
