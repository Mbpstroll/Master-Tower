// Aba "Ficha" do D&D: atributos, resistências e perícias; combate; personalidade e características.
// O que tem a cor de destaque rola dado. O lápis abre os ajustes de um bloco por vez (só na tela de quem clicou).
import { useState } from 'react'
import TextField from '../fields/TextField'
import NumField from '../fields/NumField'
import { ExtraBar } from '../pages/CharacterPage'
import { SkillCard, WeaponCard } from '../pages/CombatPage'
import { CheckRow, Dots, Frame, Pencil } from './parts'
import { formatMod } from '../../../system'
import { formula } from '../../../table/dice'
import { parseFormula, type FormulaRef } from '../../../sheet/formula'
import { HIT_DICE, SAVE_IDS, SKILLS, dndOf, dndTotals, hitDieMod, type DndPatch } from '../../../sheet/dnd'
import { rendered } from '../../../renders'
import { LEN, MAX_ITEMS, NUM } from '../../../sheet/limits'
import type { SheetSkill } from '../../../sheet/types'
import type { PageProps } from '../types'

const MAX_HP = 9999
type EditKey = 'prof' | 'saves' | 'skills' | 'init' | 'passive' | 'hit'

export default function MainPage({ token, sheet, op, add, patchToken, refs, roll }: PageProps) {
  rendered('DndMainPage')
  const d = dndOf(sheet), t = dndTotals(sheet)
  const [edit, setEdit] = useState<EditKey | null>(null)
  const [open, setOpen] = useState<string | null>(null) // ataque ou característica aberta pra editar
  const set = (patch: DndPatch) => op({ op: 'dnd', patch })
  const adjust = (id: string) => (v: number) => set({ adj: { [id]: v } })
  const pencil = (k: EditKey, label: string) => <Pencil on={edit === k} label={label} onClick={() => setEdit(edit === k ? null : k)} />
  const d20 = (bonus: number, label: string, initiative = false) => roll({ dice: [20], bonus }, label, initiative)
  const toggle = (id: string) => setOpen(open === id ? null : id)
  const ca = sheet.nums.find(n => n.name === 'Classe de Armadura')
  const row = (id: string, name: string, total: number, max: 1 | 2, label: string, editing: boolean) => (
    <CheckRow key={id} id={id} name={name} total={total} max={max} level={d.prof[id] ?? 0} adj={d.adj[id] ?? 0} editing={editing}
      onLevel={v => set({ prof: { [id]: v } })} onAdj={adjust(id)} onRoll={() => d20(total, label)} />
  )
  const trait = (field: 'traits' | 'ideals' | 'bonds' | 'flaws', label: string) => (
    <Frame label={label}><TextField multiline rows={2} className="plain" value={d[field]} max={LEN.desc} label={label} placeholder="…" onCommit={v => set({ [field]: v })} /></Frame>
  )

  return (
    <div className="dnd-page">
      <div className="dnd-col">
        <div className="dnd-abilities">
          <div className="dnd-attrs">
            {sheet.attrs.map((a, i) => (
              <div key={a.id} className="dnd-attr" data-name={a.name}>
                <Frame><span>{a.name}</span>
                  <NumField className="plain" value={a.value} min={NUM.min} max={NUM.max} label={a.name} onCommit={v => op({ op: 'patch', list: 'attrs', id: a.id, patch: { value: v } })} /></Frame>
                <button className="dnd-oval dnd-roll" aria-label={`Rolar teste de ${a.name}`} onClick={() => d20(t.mods[i], a.name)}>{formatMod(t.mods[i])}</button>
              </div>
            ))}
          </div>
          <div className="dnd-col">
            <button className="dnd-cut dnd-insp" aria-pressed={d.inspiration} onClick={() => set({ inspiration: !d.inspiration })}><span className="dnd-in dnd-line"><i className={`dnd-gem ${d.inspiration ? 'on' : ''}`} /><span className="dnd-label">Inspiração</span></span></button>
            <Frame inner="dnd-line" edit={pencil('prof', 'Ajustar proficiência')}>
              {edit === 'prof' ? <NumField value={d.adj.prof ?? 0} min={-99} max={99} label="Ajuste de proficiência" onCommit={adjust('prof')} /> : <b className="dnd-big" aria-label="Bônus de proficiência">{formatMod(t.prof)}</b>}
              <span className="dnd-label">Proficiência</span>
            </Frame>
            <Frame className="dnd-saves" label="Resistências" edit={pencil('saves', 'Ajustar resistências')}>
              {sheet.attrs.map((a, i) => row(SAVE_IDS[i], a.name, t.saves[i], 1, `Resistência de ${a.name}`, edit === 'saves'))}
            </Frame>
            <Frame className="dnd-skills" label="Perícias" edit={pencil('skills', 'Ajustar perícias')}>
              {SKILLS.map(s => row(s.id, s.name, t.skills[s.id], 2, s.name, edit === 'skills'))}
            </Frame>
          </div>
        </div>
        <Frame inner="dnd-line" edit={pencil('passive', 'Ajustar percepção passiva')}>
          {edit === 'passive' ? <NumField value={d.adj.passive ?? 0} min={-99} max={99} label="Ajuste de percepção passiva" onCommit={adjust('passive')} /> : <b className="dnd-big" data-id="passive">{t.passive}</b>}
          <span className="dnd-label">Percepção passiva</span>
        </Frame>
      </div>

      <div className="dnd-col dnd-combat">
        <div className="dnd-group">
          <div className="dnd-three">
            <div className="dnd-shield">
              <svg viewBox="0 0 84 96" preserveAspectRatio="none" aria-hidden="true"><path d="M42 2C52 10 66 13 81 12c2 38-9 66-39 82C12 78 1 50 3 12 18 13 32 10 42 2z" fill="var(--card)" stroke="var(--line)" strokeWidth="1.8" /><path d="M42 8c9 6 21 9 33 9 1 32-9 55-33 69C18 72 8 49 9 17c12 0 24-3 33-9z" fill="none" stroke="var(--hair)" /></svg>
              {ca && <NumField className="plain" value={ca.value} min={0} max={999} label="Classe de Armadura" onCommit={v => op({ op: 'patch', list: 'nums', id: ca.id, patch: { value: v } })} />}
              <h3 className="dnd-label">CA</h3>
            </div>
            <Frame className="dnd-box" label="Iniciativa" edit={pencil('init', 'Ajustar iniciativa')}>
              {edit === 'init' ? <NumField value={d.adj.init ?? 0} min={-99} max={99} label="Ajuste de iniciativa" onCommit={adjust('init')} />
                : <button className="dnd-huge dnd-roll" aria-label="Rolar iniciativa" onClick={() => d20(t.init, 'Iniciativa', true)}>{formatMod(t.init)}</button>}
            </Frame>
            <Frame className="dnd-box" label="Desloc."><TextField className="plain dnd-huge" value={d.speed} max={LEN.name} label="Deslocamento" placeholder="9 m" onCommit={v => set({ speed: v })} /></Frame>
          </div>
          <Frame className="dnd-life" label="Pontos de vida">
            {sheet.bars.map(b => <ExtraBar key={b.id} bar={b} op={op} />)}
            <div className="dnd-hp" data-name="Vida temporária">
              <div><span>Vida temporária</span><span className="dnd-hp-num"><NumField className="plain" value={d.temp} min={0} max={MAX_HP} label="Vida temporária" onCommit={v => set({ temp: v })} />{d.temp > 0 && <small>de {d.tempMax}</small>}</span></div>
              {d.temp > 0 && <div className="meter"><i style={{ width: `${(d.temp / Math.max(1, d.tempMax)) * 100}%`, background: 'var(--tempbar)' }} /></div>}
            </div>
            <div className="dnd-hp" data-name="Vida">
              <div><span>Vida</span><span className="dnd-hp-num"><NumField className="plain" value={token.hp} min={0} max={MAX_HP} label="Vida atual" onCommit={v => patchToken({ hp: v })} /><small>de</small>
                <NumField className="plain dnd-hp-max" value={token.hpMax} min={1} max={MAX_HP} label="Vida máximo" onCommit={v => patchToken({ hpMax: v, hp: Math.min(token.hp, v) })} /></span></div>
              <div className="meter"><i style={{ width: `${Math.min(100, (token.hp / Math.max(1, token.hpMax)) * 100)}%`, background: 'var(--hpbar)' }} /></div>
            </div>
            <button className="dnd-add" disabled={sheet.bars.length >= MAX_ITEMS.bars} onClick={() => add('bars')}>Adicionar barra</button>
          </Frame>
          <div className="dnd-two">
            <Frame className="dnd-box" label="Dados de vida" edit={pencil('hit', 'Trocar o dado de vida')}>
              {edit === 'hit'
                ? <select className="sheet-input" aria-label="Dado de vida" value={d.hitDie} onChange={e => { const v = HIT_DICE.find(n => n === Number(e.target.value)); if (v) set({ hitDie: v }) }}>{HIT_DICE.map(n => <option key={n} value={n}>d{n}</option>)}</select>
                : <button className="dnd-huge dnd-roll" aria-label="Rolar dado de vida" title={`Rolar ${formula([d.hitDie], hitDieMod(t))}`} onClick={() => roll({ dice: [d.hitDie], bonus: hitDieMod(t) }, 'Dado de vida')}>d{d.hitDie}</button>}
            </Frame>
            <Frame className="dnd-box dnd-death">
              <div><span>Sucesso</span><Dots name="Sucesso" value={d.deathOk} onChange={v => set({ deathOk: v })} /></div>
              <div><span>Falha</span><Dots name="Falha" value={d.deathFail} onChange={v => set({ deathFail: v })} /></div>
              <button className="dnd-roll" onClick={() => d20(0, 'Teste de morte')}>Teste de morte</button>
            </Frame>
          </div>
        </div>

        <Frame className="dnd-attacks" label="Ataques">
          <div className="dnd-attack head"><span>Nome</span><span>Ataque</span><span>Dano</span></div>
          {sheet.weapons.map(w => (
            <div key={w.id} className="dnd-item" data-name={w.name}>
              <div className="dnd-attack">
                <button className="dnd-open" aria-expanded={open === w.id} onClick={() => toggle(w.id)}><b>{w.name || 'Sem nome'}</b><small>{w.damageType}</small></button>
                <FormulaButton src={w.attack} refs={refs} roll={roll} label={`${w.name}: Ataque`} />
                <FormulaButton src={w.damage} refs={refs} roll={roll} label={`${w.name}: Dano`} />
              </div>
              {open === w.id && <WeaponCard w={w} op={op} refs={refs} roll={roll} />}
            </div>
          ))}
          <button className="dnd-add" disabled={sheet.weapons.length >= MAX_ITEMS.weapons} onClick={() => setOpen(add('weapons'))}>Adicionar ataque</button>
        </Frame>
        <Frame label="Idiomas e proficiências"><TextField multiline rows={3} className="plain" value={d.langs} max={LEN.langs} label="Idiomas e proficiências" placeholder="Idiomas, armas, armaduras, ferramentas…" onCommit={v => set({ langs: v })} /></Frame>
      </div>

      <div className="dnd-col">
        <div className="dnd-group">{trait('traits', 'Traços')}{trait('ideals', 'Ideais')}{trait('bonds', 'Ligações')}{trait('flaws', 'Defeitos')}</div>
        <Frame className="dnd-features" label="Características e habilidades">
          {sheet.skills.map(s => (
            <div key={s.id} className="dnd-item" data-name={s.name}>
              <div className="dnd-feature">
                <button className="dnd-open" aria-expanded={open === s.id} onClick={() => toggle(s.id)}><b>{s.name || 'Sem nome'}</b><small>{usage(s)}</small></button>
                {s.attack && <FormulaButton src={s.attack} refs={refs} roll={roll} label={`${s.name}: Ataque`} />}
                {s.damage && <FormulaButton src={s.damage} refs={refs} roll={roll} label={`${s.name}: Dano`} />}
              </div>
              {open === s.id ? <SkillCard s={s} op={op} refs={refs} roll={roll} /> : s.desc && <p>{s.desc}</p>}
            </div>
          ))}
          <button className="dnd-add" disabled={sheet.skills.length >= MAX_ITEMS.skills} onClick={() => setOpen(add('skills'))}>Adicionar característica</button>
        </Frame>
      </div>
    </div>
  )
}

const usage = (s: SheetSkill) => [s.usesOn && s.uses, s.costOn && s.cost, s.rechargeOn && s.recharge].filter(Boolean).join(' · ')

// "+7" quando é um d20, a fórmula inteira nos outros. Vazia ou com erro: não rola
function FormulaButton({ src, refs, roll, label }: { src: string; refs: FormulaRef[]; roll: PageProps['roll']; label: string }) {
  const r = parseFormula(src, refs)
  if (!r.ok) return <button className="dnd-value" disabled aria-label={`Rolar ${label}`} title={r.error || 'Sem dados ainda'}>{r.error ? '!' : ''}</button>
  const { dice, bonus } = r.roll
  return <button className="dnd-value dnd-roll" aria-label={`Rolar ${label}`} title={`Rolar ${formula(dice, bonus)}`} onClick={() => roll(r.roll, label)}>{dice.length === 1 && dice[0] === 20 ? formatMod(bonus) : formula(dice, bonus).replace(/ /g, '')}</button>
}
