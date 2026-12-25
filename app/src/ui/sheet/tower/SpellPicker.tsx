// Escolher magia da lista pronta, ou criar uma própria. A da lista entra na ficha como cópia.
import { useState } from 'react'
import KindIcon from './KindIcon'
import SpellRow from './SpellRow'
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
        {SKILL_KINDS.map(k => k && SPELLS.some(s => s.kind === k) && <button key={k} aria-pressed={k === kind} aria-label={DISCIPLINES[k].name} title={DISCIPLINES[k].name} onClick={() => setKind(k === kind ? '' : k)}><KindIcon kind={k} /></button>)}
      </div>
      <ul className="tw-spells" aria-label="Magias prontas">
        {list.map(s => <SpellRow key={s.kind + s.name} s={s} got={have.has(s.name)} disabled={full} onPick={() => onPick(s)} />)}
        {!list.length && <li className="sheet-empty">Nenhuma magia com esse nome.</li>}
      </ul>
    </div>
  )
}
