// Aba "Magias" do D&D: conjuração (CD e ataque calculados), círculos com os espaços e as magias de cada um.
// Losango cheio = espaço livre: clicar gasta um; no vazio, devolve um. O total de cada círculo é digitado (lápis).
import { useState } from 'react'
import TextField from '../fields/TextField'
import NumField from '../fields/NumField'
import FormulaField from '../fields/FormulaField'
import RemoveButton from '../fields/RemoveButton'
import Switch from '../fields/Switch'
import { FormulaButton, Frame, Pencil } from './parts'
import { newId } from '../../../table/state'
import { formatMod } from '../../../system'
import { LONG_REST, MAX_SLOTS, MAX_SPELLS, dndOf, dndTotals, shownCircles, slotsOf, type DndPatch } from '../../../sheet/dnd'
import { LEN } from '../../../sheet/limits'
import type { DndSpell } from '../../../sheet/types'
import type { PageProps } from '../types'

type EditKey = 'cd' | 'cast' | number // número = total de espaços daquele círculo

export default function SpellsPage({ sheet, op, refs, roll }: PageProps) {
  const d = dndOf(sheet), t = dndTotals(sheet)
  const [edit, setEdit] = useState<EditKey | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const set = (patch: DndPatch) => op({ op: 'dnd', patch })
  const pencil = (k: EditKey, label: string) => <Pencil on={edit === k} label={label} onClick={() => setEdit(edit === k ? null : k)} />
  const adjust = (id: 'cd' | 'cast', label: string) => <NumField value={d.adj[id] ?? 0} min={-99} max={99} label={label} onCommit={v => set({ adj: { [id]: v } })} />
  const cast = t.cast
  const rollCast = (label: string) => { if (cast !== null) roll({ dice: [20], bonus: cast }, label) }
  const shown = shownCircles(d)
  const nextCircle = [1, 2, 3, 4, 5, 6, 7, 8, 9].find(c => !shown.includes(c))
  const full = d.spells.length >= MAX_SPELLS
  const addSpell = (circle: number) => { const id = newId('s'); op({ op: 'addSpell', id, circle }); setOpen(id) }

  const section = (c: number) => {
    const { total, free } = slotsOf(d, c)
    const name = c === 0 ? 'Truques' : `${c}º círculo`
    return (
      <section key={c} className="dnd-circle" style={{ order: c }} aria-label={name} data-circle={c}>
        <div className="dnd-circle-head">
          <div className="dnd-hex"><svg viewBox="0 0 46 52" aria-hidden="true"><path d="M23 1.5 44 14v24L23 50.5 2 38V14z" fill="var(--page)" stroke="var(--line)" strokeWidth="1.8" /><path d="M23 6.5 40 16.5v19L23 45.5 6 35.5v-19z" fill="none" stroke="var(--hair)" /></svg><b>{c}</b></div>
          <Frame inner="dnd-circle-in" edit={c > 0 && pencil(c, `Mudar os espaços do ${name}`)}>
            <h3 className="dnd-label">{name}</h3>
            {c === 0 ? <small>à vontade</small>
              : edit === c ? <NumField value={total} min={0} max={MAX_SLOTS} label={`Espaços do ${name}`} onCommit={v => set({ slots: { [c]: v } })} />
              : <span className="dnd-slots">
                  {Array.from({ length: total }, (_, k) => (
                    <button key={k} className="dnd-slot" aria-pressed={k < free} aria-label={`${name}, espaço ${k + 1}: ${k < free ? 'gastar' : 'devolver'}`}
                      onClick={() => set({ used: { [c]: total - free + (k < free ? 1 : -1) } })}><i className={`dnd-gem ${k < free ? 'on' : ''}`} /></button>
                  ))}
                  <small>{free} de {total}</small>
                </span>}
          </Frame>
        </div>
        {d.spells.filter(s => s.circle === c).map(s => (
          <div key={s.id} className="dnd-spell" data-name={s.name}>
            <div className="dnd-spell-row">
              {c > 0 && <button className={`dnd-dot d${s.prepared ? 1 : 0}`} aria-pressed={s.prepared} aria-label={`Preparar ${s.name}`} title={s.prepared ? 'Preparada' : 'Não preparada'}
                onClick={() => op({ op: 'patchSpell', id: s.id, patch: { prepared: !s.prepared } })} />}
              <button className="dnd-open" aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? null : s.id)}><b>{s.name || 'Sem nome'}</b></button>
              {s.atk && <button className="dnd-value dnd-roll" disabled={cast === null} aria-label={`Rolar ${s.name}: Ataque`} title={cast === null ? 'Escolha o atributo de conjuração' : undefined} onClick={() => rollCast(`${s.name}: Ataque`)}>{cast === null ? '…' : formatMod(cast)}</button>}
              {s.damage && <FormulaButton src={s.damage} refs={refs} roll={roll} label={s.name} />}
            </div>
            {open === s.id && <SpellCard s={s} op={op} refs={refs} roll={roll} />}
          </div>
        ))}
        <button className="dnd-add" disabled={full} title={full ? `O limite é ${MAX_SPELLS} magias` : undefined} onClick={() => addSpell(c)}>Adicionar {c === 0 ? 'truque' : 'magia'}</button>
      </section>
    )
  }

  return (
    <div className="dnd-magic">
      <div className="dnd-cast">
        <Frame className="dnd-box" label="Atributo de conjuração">
          <select className="sheet-input" aria-label="Atributo de conjuração" value={d.castAttr} onChange={e => set({ castAttr: Number(e.target.value) })}>
            <option value={-1}>Escolher</option>
            {sheet.attrs.map((a, i) => <option key={a.id} value={i}>{a.name}</option>)}
          </select>
        </Frame>
        <Frame className="dnd-box" label="CD da resistência" edit={pencil('cd', 'Ajustar a CD')}>{edit === 'cd' ? adjust('cd', 'Ajuste da CD') : <b className="dnd-cast-num" data-id="cd">{t.cd ?? '…'}</b>}</Frame>
        <Frame className="dnd-box" label="Ataque de magia" edit={pencil('cast', 'Ajustar o ataque de magia')}>
          {edit === 'cast' ? adjust('cast', 'Ajuste do ataque de magia') : <button className="dnd-cast-num dnd-roll" disabled={cast === null} aria-label="Rolar ataque de magia" onClick={() => rollCast('Ataque de magia')}>{cast === null ? '…' : formatMod(cast)}</button>}
        </Frame>
        <Frame className="dnd-box" label="Preparadas"><b className="dnd-cast-num" data-id="prepared">{d.spells.filter(s => s.circle > 0 && s.prepared).length}</b></Frame>
      </div>
      <div className="dnd-circles">
        {[0, 1, 2].map(col => <div key={col} className="dnd-circle-col">{shown.filter((_, i) => i % 3 === col).map(section)}</div>)}
      </div>
      <div className="dnd-magic-foot">
        <button className="dnd-add" disabled={!nextCircle} onClick={() => { if (nextCircle) { set({ slots: { [nextCircle]: 1 } }); setEdit(nextCircle) } }}>Adicionar círculo</button>
        <button className="dnd-add" disabled={!shown.some(c => slotsOf(d, c).free < slotsOf(d, c).total)} title="Devolve todos os espaços de magia" onClick={() => set(LONG_REST)}>Descanso longo</button>
      </div>
    </div>
  )
}

// a magia aberta: tudo pra ler e editar
function SpellCard({ s, op, refs, roll }: Pick<PageProps, 'op' | 'refs' | 'roll'> & { s: DndSpell }) {
  const set = (patch: Partial<Omit<DndSpell, 'id'>>) => op({ op: 'patchSpell', id: s.id, patch })
  return (
    <article className="sheet-card dnd-spell-card">
      <div className="sheet-card-head">
        <TextField className="card-title" value={s.name} max={LEN.name} label="Nome da magia" onCommit={v => set({ name: v })} />
        <RemoveButton label={s.name} onRemove={() => op({ op: 'removeSpell', id: s.id })} />
      </div>
      <TextField value={s.info} max={LEN.short} label="Ação, alcance e duração" placeholder="Ex: 1 ação, 36 m" onCommit={v => set({ info: v })} />
      <div className="dnd-spell-mid">
        <label className="sheet-field">Círculo<NumField value={s.circle} min={0} max={9} label="Círculo da magia" onCommit={v => set({ circle: v })} /></label>
        <Switch label="Rola ataque" on={s.atk} onChange={v => set({ atk: v })} />
      </div>
      <div className="sheet-field">Dano ou cura
        <FormulaField value={s.damage} label="Dados da magia" placeholder="Ex: 8d6" refs={refs} roll={roll} rollLabel={s.name} buttonLabel="Rolar" onCommit={v => set({ damage: v })} /></div>
      <TextField multiline rows={3} value={s.desc} max={LEN.spell} label="Descrição da magia" placeholder="Descrição" onCommit={v => set({ desc: v })} />
    </article>
  )
}
