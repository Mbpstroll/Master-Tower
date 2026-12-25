// Aba "Magia" do Tower Uno: todas as magias do personagem, da lista pronta ou próprias.
import { useState } from 'react'
import NumField from '../fields/NumField'
import MagicCard from './MagicCard'
import SpellPicker from './SpellPicker'
import { MAX_ITEMS, NUM } from '../../../sheet/limits'
import type { PageProps } from '../types'
import type { ItemPatch } from '../../../sheet/types'

export default function MagicPage({ sheet, op, add, refs, roll }: PageProps) {
  const [picking, setPicking] = useState(false)
  const [own, setOwn] = useState('') // a magia própria recém-criada: a tela rola até ela
  const full = sheet.skills.length >= MAX_ITEMS.skills
  const newMagic = (patch: ItemPatch<'skills'>) => { const id = add('skills'); op({ op: 'patch', list: 'skills', id, patch }); return id }
  return (
    <div className="tw-learned">
      <div className="tw-learned-head">
        <button className="tw-add" aria-expanded={picking} disabled={!picking && full} title={full ? `O limite é ${MAX_ITEMS.skills} magias` : undefined} onClick={() => setPicking(!picking)}>{picking ? 'Fechar' : '+ Magia'}</button>
        <h2>Habilidades aprendidas</h2>
        <label>Pontos de magia<NumField value={sheet.magicPoints ?? 0} min={0} max={NUM.max} label="Pontos de magia" onCommit={v => op({ op: 'number', field: 'magicPoints', value: v })} /></label>
      </div>
      {picking && <SpellPicker skills={sheet.skills} full={full} onPick={newMagic} onOwn={() => { setOwn(newMagic({ name: 'Nova magia' })); setPicking(false) }} />}
      {!sheet.skills.length && <p className="sheet-empty">Nenhuma magia ainda.</p>}
      <div className="tw-magic-grid">
        {sheet.skills.map(s => <MagicCard key={s.id} s={s} fresh={s.id === own} op={op} refs={refs} roll={roll} />)}
      </div>
    </div>
  )
}
