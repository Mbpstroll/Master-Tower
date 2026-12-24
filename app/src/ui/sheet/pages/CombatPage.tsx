// Página "Combate": armas e habilidades/magias.
// Custo, recarga e usos de cada habilidade ligam e desligam (o texto fica guardado quando desliga).
import TextField from '../fields/TextField'
import NumField from '../fields/NumField'
import RemoveButton from '../fields/RemoveButton'
import Switch from '../fields/Switch'
import Section from '../fields/Section'
import FormulaField from '../fields/FormulaField'
import { LEN, LEVEL, MAX_ITEMS } from '../../../sheet/limits'
import type { SheetSkill, SheetWeapon } from '../../../sheet/types'
import type { PageProps } from '../types'

export default function CombatPage({ sheet, op, add, refs, roll }: PageProps) {
  return (
    <div className="sheet-page combat">
      <Weapons sheet={sheet} op={op} add={add} refs={refs} roll={roll} />
      <Section title="Habilidades e magias" count={sheet.skills.length} max={MAX_ITEMS.skills} onAdd={() => add('skills')} addLabel="Habilidade">
        {!sheet.skills.length && <p className="sheet-empty">Nenhuma habilidade ou magia ainda.</p>}
        <div className="sheet-cards">
          {sheet.skills.map(s => <SkillCard key={s.id} s={s} op={op} refs={refs} roll={roll} />)}
        </div>
      </Section>
    </div>
  )
}

export function Weapons({ sheet, op, add, refs, roll }: Pick<PageProps, 'sheet' | 'op' | 'add' | 'refs' | 'roll'>) {
  return (
    <Section title="Armas" count={sheet.weapons.length} max={MAX_ITEMS.weapons} onAdd={() => add('weapons')} addLabel="Arma">
      {!sheet.weapons.length && <p className="sheet-empty">Nenhuma arma ainda.</p>}
      <div className="sheet-cards">
        {sheet.weapons.map(w => <WeaponCard key={w.id} w={w} op={op} refs={refs} roll={roll} />)}
      </div>
    </Section>
  )
}

type RollProps = Pick<PageProps, 'op' | 'refs' | 'roll'>

export function WeaponCard({ w, op, refs, roll }: RollProps & { w: SheetWeapon }) {
  const set = (patch: Partial<Omit<SheetWeapon, 'id'>>) => op({ op: 'patch', list: 'weapons', id: w.id, patch })
  return (
    <article className="sheet-card weapon" data-name={w.name}>
      <div className="sheet-card-head">
        <TextField className="card-title" value={w.name} max={LEN.name} label="Nome da arma" onCommit={v => set({ name: v })} />
        <RemoveButton label={w.name} onRemove={() => op({ op: 'remove', list: 'weapons', id: w.id })} />
      </div>
      <label className="sheet-field">Tipo de dano<TextField value={w.damageType} max={LEN.short} label="Tipo de dano" placeholder="Ex: cortante" onCommit={v => set({ damageType: v })} /></label>
      <div className="sheet-fields two-eq">
        <div className="sheet-field">Ataque
          <FormulaField value={w.attack} label="Dados de ataque" placeholder="Ex: 1d20+FOR" refs={refs} roll={roll}
            rollLabel={`${w.name}: Ataque`} buttonLabel="Ataque" onCommit={v => set({ attack: v })} /></div>
        <div className="sheet-field">Dano
          <FormulaField value={w.damage} label="Dados de dano" placeholder="Ex: 1d8+FOR" refs={refs} roll={roll}
            rollLabel={`${w.name}: Dano`} buttonLabel="Dano" onCommit={v => set({ damage: v })} /></div>
      </div>
      <TextField multiline rows={2} value={w.desc} max={LEN.desc} label="Descrição da arma" placeholder="Descrição" onCommit={v => set({ desc: v })} />
    </article>
  )
}

export function SkillCard({ s, op, refs, roll }: RollProps & { s: SheetSkill }) {
  const set = (patch: Partial<Omit<SheetSkill, 'id'>>) => op({ op: 'patch', list: 'skills', id: s.id, patch })
  return (
    <article className="sheet-card skill" data-name={s.name}>
      <div className="sheet-card-head">
        <TextField className="card-title" value={s.name} max={LEN.name} label="Nome da habilidade" onCommit={v => set({ name: v })} />
        <RemoveButton label={s.name} onRemove={() => op({ op: 'remove', list: 'skills', id: s.id })} />
      </div>
      <label className="sheet-field level">Nível<NumField value={s.level} min={LEVEL.min} max={LEVEL.max} label="Nível da habilidade" onCommit={v => set({ level: v })} /></label>
      <div className="sheet-fields two-eq">
        <div className="sheet-field">Ataque
          <FormulaField value={s.attack} label="Dados de ataque da habilidade" placeholder="Ex: 1d20+INT" refs={refs} roll={roll}
            rollLabel={`${s.name}: Ataque`} buttonLabel="Ataque" onCommit={v => set({ attack: v })} /></div>
        <div className="sheet-field">Dano
          <FormulaField value={s.damage ?? ''} label="Dados de dano da habilidade" placeholder="Ex: 4d6+INT" refs={refs} roll={roll}
            rollLabel={`${s.name}: Dano`} buttonLabel="Dano" onCommit={v => set({ damage: v })} /></div>
      </div>
      <TextField multiline rows={2} value={s.desc} max={LEN.skillDesc} label="Descrição da habilidade" placeholder="Descrição" onCommit={v => set({ desc: v })} />
      <div className="sheet-switches">
        <Switch label="Custo" on={s.costOn} onChange={v => set({ costOn: v })} />
        <Switch label="Recarga" on={s.rechargeOn} onChange={v => set({ rechargeOn: v })} />
        <Switch label="Usos" on={s.usesOn} onChange={v => set({ usesOn: v })} />
      </div>
      {(s.costOn || s.rechargeOn || s.usesOn) && (
        <div className="sheet-fields three">
          {s.costOn && <label>Custo<TextField value={s.cost} max={LEN.short} label="Custo" placeholder="Ex: 10 de mana" onCommit={v => set({ cost: v })} /></label>}
          {s.rechargeOn && <label>Recarga<TextField value={s.recharge} max={LEN.short} label="Recarga" placeholder="Ex: 2 turnos" onCommit={v => set({ recharge: v })} /></label>}
          {s.usesOn && <label>Usos<TextField value={s.uses} max={LEN.short} label="Usos" placeholder="Ex: 1 por dia" onCommit={v => set({ uses: v })} /></label>}
        </div>
      )}
    </article>
  )
}
