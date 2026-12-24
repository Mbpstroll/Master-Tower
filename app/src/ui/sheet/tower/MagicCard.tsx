// Cartão de magia do Tower Uno: tudo se edita no lugar, sem abrir nada.
import TextField from '../fields/TextField'
import RemoveButton from '../fields/RemoveButton'
import { Stars } from './parts'
import { formula } from '../../../table/dice'
import { parseFormula } from '../../../sheet/formula'
import { LEN, SKILL_KINDS } from '../../../sheet/limits'
import type { SheetSkill } from '../../../sheet/types'
import type { PageProps } from '../types'

const FACTS = [['cost', 'Custo'], ['recharge', 'Recarga'], ['uses', 'Usos']] as const

export default function MagicCard({ s, op, refs, roll }: Pick<PageProps, 'op' | 'refs' | 'roll'> & { s: SheetSkill }) {
  const set = (patch: Partial<Omit<SheetSkill, 'id'>>) => op({ op: 'patch', list: 'skills', id: s.id, patch })
  const kind = s.kind ?? '', dmg = parseFormula(s.damage ?? '', refs)
  return (
    <article className="tw-magic" data-name={s.name}>
      <header>
        <TextField className="plain tw-magic-name" value={s.name} max={LEN.name} label="Nome da magia" onCommit={v => set({ name: v })} />
        <Stars value={s.level} onChange={v => set({ level: v })} />
        <button className={`tw-kind ${kind}`} aria-label={`Tipo da magia: ${kind || 'nenhum'}`} title={`Tipo: ${kind || 'nenhum'}`}
          onClick={() => set({ kind: SKILL_KINDS[(SKILL_KINDS.indexOf(kind) + 1) % SKILL_KINDS.length] })}>
          <svg viewBox="-256 -256 512 512" aria-hidden="true">
            <circle r="158" fill="none" stroke="currentColor" strokeWidth="20" />
            {kind && [0, 1, 2, 3, 4, 5, 6].map(i => <path key={i} fill="currentColor" d="M-30-158 0-236 30-158z" transform={`rotate(${(i * 360) / 7})`} />)}
            {kind && <path fill="currentColor" d="M0 88C-42 48-92 14-92-34-92-68-66-86-44-86-22-86-6-72 0-56 6-72 22-86 44-86 66-86 92-68 92-34 92 14 42 48 0 88z" />}
          </svg>
        </button>
        <RemoveButton label={s.name} onRemove={() => op({ op: 'remove', list: 'skills', id: s.id })} />
      </header>
      <TextField multiline rows={2} className="plain tw-lore" value={s.desc} max={LEN.skillDesc} label="História da magia" placeholder="Como a magia é" onCommit={v => set({ desc: v })} />
      <TextField multiline rows={2} className="plain tw-effect" value={s.effect ?? ''} max={LEN.skillDesc} label="Efeito da magia" placeholder="O que ela faz" onCommit={v => set({ effect: v })} />
      <div className="tw-facts">
        {FACTS.map(([k, label]) => <label key={k}>{label}:<TextField className="tw-fact" value={s[k]} max={LEN.short} label={label} placeholder="x" onCommit={v => set({ [k]: v })} /></label>)}
        <div className="tw-dmg"><label>Dano:<TextField className="tw-fact" value={s.damage ?? ''} max={LEN.formula} label="Dano da magia" placeholder="2d6+Dano mágico" onCommit={v => set({ damage: v })} /></label>
          {dmg.ok && <button className="tw-roll" aria-label={`Rolar ${s.name}: Dano`} title={`Rolar ${formula(dmg.roll.dice, dmg.roll.bonus)}`} onClick={() => roll(dmg.roll, `${s.name}: Dano`)}>Rolar</button>}</div>
      </div>
      {!dmg.ok && dmg.error && <span className="tw-bad" role="alert">{dmg.error}</span>}
    </article>
  )
}
