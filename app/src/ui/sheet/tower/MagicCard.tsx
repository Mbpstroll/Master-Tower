// Cartão de magia do Tower Uno: tudo se edita no lugar, sem abrir nada.
import { useState } from 'react'
import TextField from '../fields/TextField'
import RemoveButton from '../fields/RemoveButton'
import { Stars } from './parts'
import KindIcon from './KindIcon'
import { DISCIPLINES } from './disciplines'
import { formula } from '../../../table/dice'
import { parseFormula } from '../../../sheet/formula'
import { LEN, SKILL_KINDS } from '../../../sheet/limits'
import type { SheetSkill } from '../../../sheet/types'
import type { PageProps } from '../types'

const FACTS = [['cost', 'Custo'], ['recharge', 'Recarga'], ['uses', 'Usos']] as const

const show = (el: HTMLElement | null) => el?.scrollIntoView({ block: 'nearest' })

export default function MagicCard({ s, fresh, op, refs, roll }: Pick<PageProps, 'op' | 'refs' | 'roll'> & { s: SheetSkill; fresh: boolean }) {
  const set = (patch: Partial<Omit<SheetSkill, 'id'>>) => op({ op: 'patch', list: 'skills', id: s.id, patch })
  const [picking, setPicking] = useState(false)
  const kind = s.kind ?? '', disc = kind ? DISCIPLINES[kind] : undefined, dmg = parseFormula(s.damage ?? '', refs)
  return (
    <article ref={fresh ? show : undefined} className="tw-magic" data-name={s.name}>
      <header>
        <TextField className="plain tw-magic-name" value={s.name} max={LEN.name} label="Nome da magia" onCommit={v => set({ name: v })} />
        <Stars value={s.level} onChange={v => set({ level: v })} />
        <button className="tw-kind" data-kind={kind} aria-expanded={picking} aria-label={`Disciplina: ${disc?.name ?? 'nenhuma'}`} title={disc?.name ?? 'Escolher disciplina'} onClick={() => setPicking(!picking)}>
          <KindIcon kind={kind} />
        </button>
        <RemoveButton label={s.name} onRemove={() => op({ op: 'remove', list: 'skills', id: s.id })} />
      </header>
      {picking && <div className="tw-kinds" role="group" aria-label="Disciplina da magia">
        {SKILL_KINDS.map(k => k && <button key={k} aria-pressed={k === kind} onClick={() => { set({ kind: k === kind ? '' : k }); setPicking(false) }}>
          <KindIcon kind={k} />{DISCIPLINES[k].name}</button>)}
      </div>}
      <TextField multiline rows={2} className="plain tw-lore" value={s.desc} max={LEN.skillDesc} label="História da magia" placeholder="Como a magia é" onCommit={v => set({ desc: v })} />
      <TextField multiline rows={2} className="plain tw-effect" value={s.effect ?? ''} max={LEN.skillDesc} label="Efeito da magia" placeholder="O que ela faz" onCommit={v => set({ effect: v })} />
      <div className="tw-facts">
        {FACTS.map(([k, label]) => <label key={k}>{label}:<TextField className="tw-fact" value={s[k]} max={LEN.short} label={label} placeholder="x" onCommit={v => set({ [k]: v })} /></label>)}
        <div className="tw-dmg"><label>Dados:<TextField className="tw-fact" value={s.damage ?? ''} max={LEN.formula} label="Dados da magia" placeholder="2d6+Dano mágico" onCommit={v => set({ damage: v })} /></label>
          {dmg.ok && <button className="tw-roll" aria-label={`Rolar ${s.name}`} title={`Rolar ${formula(dmg.roll.dice, dmg.roll.bonus)}`} onClick={() => roll(dmg.roll, s.name)}>Rolar</button>}</div>
        <button className="tw-pin" aria-pressed={!!s.quick} title={s.quick ? 'Tirar da aba Ficha' : 'Mostrar na aba Ficha'} onClick={() => set({ quick: !s.quick })}>Uso rápido</button>
      </div>
      {!dmg.ok && dmg.error && <span className="tw-bad" role="alert">{dmg.error}</span>}
    </article>
  )
}
