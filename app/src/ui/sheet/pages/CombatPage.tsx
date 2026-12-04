// Página "Combate": armas e habilidades/magias.
// Custo, recarga e usos de cada habilidade ligam e desligam (o texto fica guardado quando desliga).
import TextField from '../fields/TextField'
import NumField from '../fields/NumField'
import RemoveButton from '../fields/RemoveButton'
import Switch from '../fields/Switch'
import Section from '../fields/Section'
import { LEN, LEVEL, MAX_ITEMS } from '../../../sheet/limits'
import type { SheetSkill, SheetWeapon } from '../../../sheet/types'
import type { PageProps } from '../types'

export default function CombatPage({ sheet, op, add }: PageProps) {
  return (
    <div className="sheet-page combat">
      <Section title="Armas" count={sheet.weapons.length} max={MAX_ITEMS.weapons} onAdd={() => add('weapons')} addLabel="Arma">
        {!sheet.weapons.length && <p className="sheet-empty">Nenhuma arma ainda.</p>}
        <div className="sheet-cards">
          {sheet.weapons.map(w => <WeaponCard key={w.id} w={w} op={op} />)}
        </div>
      </Section>
      <Section title="Habilidades e magias" count={sheet.skills.length} max={MAX_ITEMS.skills} onAdd={() => add('skills')} addLabel="Habilidade">
        {!sheet.skills.length && <p className="sheet-empty">Nenhuma habilidade ou magia ainda.</p>}
        <div className="sheet-cards">
          {sheet.skills.map(s => <SkillCard key={s.id} s={s} op={op} />)}
        </div>
      </Section>
    </div>
  )
}

function WeaponCard({ w, op }: { w: SheetWeapon; op: PageProps['op'] }) {
  const set = (patch: Partial<Omit<SheetWeapon, 'id'>>) => op({ op: 'patch', list: 'weapons', id: w.id, patch })
  return (
    <article className="sheet-card weapon" data-name={w.name}>
      <div className="sheet-card-head">
        <TextField className="card-title" value={w.name} max={LEN.name} label="Nome da arma" onCommit={v => set({ name: v })} />
        <RemoveButton label={w.name} onRemove={() => op({ op: 'remove', list: 'weapons', id: w.id })} />
      </div>
      <div className="sheet-fields three">
        <label>Tipo de dano<TextField value={w.damageType} max={LEN.short} label="Tipo de dano" placeholder="Ex: cortante" onCommit={v => set({ damageType: v })} /></label>
        <label>Ataque<TextField className="formula" value={w.attack} max={LEN.formula} label="Dados de ataque" placeholder="Ex: 1d20+5" onCommit={v => set({ attack: v })} /></label>
        <label>Dano<TextField className="formula" value={w.damage} max={LEN.formula} label="Dados de dano" placeholder="Ex: 1d8+3" onCommit={v => set({ damage: v })} /></label>
      </div>
      <TextField multiline rows={2} value={w.desc} max={LEN.desc} label="Descrição da arma" placeholder="Descrição" onCommit={v => set({ desc: v })} />
    </article>
  )
}

function SkillCard({ s, op }: { s: SheetSkill; op: PageProps['op'] }) {
  const set = (patch: Partial<Omit<SheetSkill, 'id'>>) => op({ op: 'patch', list: 'skills', id: s.id, patch })
  return (
    <article className="sheet-card skill" data-name={s.name}>
      <div className="sheet-card-head">
        <TextField className="card-title" value={s.name} max={LEN.name} label="Nome da habilidade" onCommit={v => set({ name: v })} />
        <RemoveButton label={s.name} onRemove={() => op({ op: 'remove', list: 'skills', id: s.id })} />
      </div>
      <div className="sheet-fields two">
        <label>Nível<NumField value={s.level} min={LEVEL.min} max={LEVEL.max} label="Nível da habilidade" onCommit={v => set({ level: v })} /></label>
        <label>Ataque<TextField className="formula" value={s.attack} max={LEN.formula} label="Dados de ataque da habilidade" placeholder="Ex: 4d6+INT" onCommit={v => set({ attack: v })} /></label>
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
