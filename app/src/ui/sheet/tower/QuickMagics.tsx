// Uso rápido, na aba Ficha: atalho pras magias que já estão na aba Magia. Aqui só se lê e rola; editar é lá.
import { useState } from 'react'
import KindIcon from './KindIcon'
import SpellRow from './SpellRow'
import { Stars } from './parts'
import { DISCIPLINES } from './disciplines'
import { formula } from '../../../table/dice'
import { parseFormula } from '../../../sheet/formula'
import type { PageProps } from '../types'

export default function QuickMagics({ sheet, op, refs, roll }: Pick<PageProps, 'sheet' | 'op' | 'refs' | 'roll'>) {
  const [picking, setPicking] = useState(false)
  const quick = sheet.skills.filter(s => s.quick), rest = sheet.skills.filter(s => !s.quick)
  const setQuick = (id: string, on: boolean) => op({ op: 'patch', list: 'skills', id, patch: { quick: on } })
  const open = picking && rest.length > 0
  return (
    <section className="tw-panel tw-magics" aria-label="Uso rápido">
      <div className="tw-head"><h2>Uso rápido</h2>
        {rest.length > 0 && <button className="tw-add" aria-expanded={open} onClick={() => setPicking(!open)}>{open ? 'Fechar' : '+ Magia'}</button>}</div>
      {open && <ul className="tw-spells" aria-label="Magias da ficha">{rest.map(s => <SpellRow key={s.id} s={s} onPick={() => setQuick(s.id, true)} />)}</ul>}
      {!quick.length && <p className="sheet-empty">{sheet.skills.length ? 'Escolha as magias que você mais usa.' : 'As magias entram pela aba Magia.'}</p>}
      {quick.map(s => {
        const dmg = parseFormula(s.damage ?? '', refs)
        return (
          <article key={s.id} className="tw-magic" data-name={s.name}>
            <header>
              <h3 className="tw-magic-name">{s.name}</h3>
              <Stars value={s.level} />
              <span className="tw-kind" role="img" aria-label={s.kind ? DISCIPLINES[s.kind].name : 'Sem disciplina'} title={s.kind && DISCIPLINES[s.kind].name}><KindIcon kind={s.kind} /></span>
              <button className="sheet-remove" aria-label={`Tirar ${s.name} do uso rápido`} title="Tirar do uso rápido" onClick={() => setQuick(s.id, false)}>×</button>
            </header>
            {s.effect && <p className="tw-effect">{s.effect}</p>}
            <div className="tw-facts">
              {([['Custo', s.cost], ['Recarga', s.recharge], ['Usos', s.uses]] as const).map(([k, v]) => <span key={k}>{k}: <i>{v || 'x'}</i></span>)}
              {dmg.ok && <button className="tw-roll" aria-label={`Rolar ${s.name}`} title={`Rolar ${formula(dmg.roll.dice, dmg.roll.bonus)}`} onClick={() => roll(dmg.roll, s.name)}>Rolar</button>}
            </div>
          </article>
        )
      })}
    </section>
  )
}
