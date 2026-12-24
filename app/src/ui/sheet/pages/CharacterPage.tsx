// Página "Personagem": retrato, nome, título, alinhamento, nível, XP, barras, atributos e outros números.
import Stat from '../../Stat'
import TextField from '../fields/TextField'
import NumField from '../fields/NumField'
import RemoveButton from '../fields/RemoveButton'
import Section from '../fields/Section'
import { useFileUrl } from '../../../assets/src'
import { formatMod } from '../../../system'
import { isLockedList } from '../../../sheet/ops'
import { BAR_COLORS } from '../../../sheet/create'
import { LEN, LEVEL, MAX_ITEMS, NUM } from '../../../sheet/limits'
import type { SheetAttr, SheetBar, SheetNum } from '../../../sheet/types'
import type { PageProps } from '../types'

export default function CharacterPage({ token, sheet, sys, op, add, patchToken, roll }: PageProps) {
  const img = useFileUrl(token.img).url
  const locked = isLockedList(sys, 'attrs')
  return (
    <div className="sheet-page char">
      <div className="sheet-hero">
        <div className="sheet-portrait" style={{ background: token.color }}>
          {img ? <img src={img} alt={`Retrato de ${token.name}`} /> : <span>{token.name.slice(0, 1)}</span>}
        </div>
        <div className="sheet-identity">
          <TextField className="big" value={token.name} max={40} label="Nome do personagem" onCommit={v => patchToken({ name: v })} />
          <TextField value={sheet.title} max={LEN.title} label="Título ou descrição curta" onCommit={v => op({ op: 'text', field: 'title', value: v })} />
          <div className="sheet-trio">
            <label>Alinhamento<TextField value={sheet.alignment} max={LEN.short} label="Alinhamento" placeholder="Ex: Neutro" onCommit={v => op({ op: 'text', field: 'alignment', value: v })} /></label>
            <label>Nível<NumField value={sheet.level} min={LEVEL.min} max={LEVEL.max} label="Nível" onCommit={v => op({ op: 'number', field: 'level', value: v })} /></label>
            <label>XP<NumField value={sheet.xp} min={0} max={9_999_999} label="XP" onCommit={v => op({ op: 'number', field: 'xp', value: v })} /></label>
          </div>
        </div>
      </div>

      <Section title="Barras" count={sheet.bars.length} max={MAX_ITEMS.bars} onAdd={() => add('bars')} addLabel="Barra" className="bars">
        <div className="sheet-bars">
          {/* barras extras ficam acima da vida (pedido do Miguel), igual na etiqueta do token */}
          {sheet.bars.map(b => <ExtraBar key={b.id} bar={b} op={op} />)}
          <Stat label="Vida" kind="hp" cur={token.hp} max={token.hpMax} onCur={v => patchToken({ hp: v })} onMax={v => patchToken({ hpMax: v, hp: Math.min(token.hp, v) })} />
          <Stat label="Mana" kind="mp" cur={token.mp} max={token.mpMax} onCur={v => patchToken({ mp: v })} onMax={v => patchToken({ mpMax: v, mp: Math.min(token.mp, v) })} />
        </div>
      </Section>

      <Section title="Atributos" count={locked ? undefined : sheet.attrs.length} max={locked ? undefined : MAX_ITEMS.attrs}
        onAdd={locked ? undefined : () => add('attrs')} addLabel="Atributo">
        <div className="sheet-grid attrs">
          {sheet.attrs.map(a => <NumberCard key={a.id} item={a} list="attrs" locked={locked} op={op} mod={sys.modifier}
            onRoll={() => roll(sys.check(a.value), a.name)} />)}
        </div>
      </Section>

      <Section title="Outros números" count={locked ? undefined : sheet.nums.length} max={locked ? undefined : MAX_ITEMS.nums}
        onAdd={locked ? undefined : () => add('nums')} addLabel="Número">
        <div className="sheet-grid nums">
          {sheet.nums.map(n => <NumberCard key={n.id} item={n} list="nums" locked={locked} op={op} />)}
        </div>
      </Section>
    </div>
  )
}

// atributo ou "outro número": nome, valor e (no D&D) o modificador
// onRoll: só atributo rola teste (clicar em "Rolar")
function NumberCard({ item, list, locked, op, mod, onRoll }: { item: SheetAttr | SheetNum; list: 'attrs' | 'nums'; locked: boolean; op: PageProps['op']; mod?: (v: number) => number; onRoll?: () => void }) {
  return (
    <div className="sheet-card num-card" data-name={item.name}>
      {locked
        ? <span className="num-card-name">{item.name}</span>
        : <div className="num-card-row">
            <TextField className="num-card-name" value={item.name} max={LEN.name} label="Nome" onCommit={v => op({ op: 'patch', list, id: item.id, patch: { name: v } })} />
            <RemoveButton label={item.name} onRemove={() => op({ op: 'remove', list, id: item.id })} />
          </div>}
      <NumField className="num-card-value" value={item.value} min={NUM.min} max={NUM.max} label={item.name}
        onCommit={v => op({ op: 'patch', list, id: item.id, patch: { value: v } })} />
      {mod && <span className="num-card-mod" aria-label={`Modificador de ${item.name}`}>{formatMod(mod(item.value))}</span>}
      {onRoll && <button className="btn sm sheet-roll" aria-label={`Rolar teste de ${item.name}`} onClick={onRoll}>Rolar</button>}
    </div>
  )
}

// barra extra (Proteção, Sanidade...): nome, atual/máximo, cor e tirar (sem botões de somar: digita o número)
export function ExtraBar({ bar, op }: { bar: SheetBar; op: PageProps['op'] }) {
  const set = (patch: Partial<Omit<SheetBar, 'id'>>) => op({ op: 'patch', list: 'bars', id: bar.id, patch })
  const pct = Math.max(0, Math.min(100, (bar.cur / Math.max(1, bar.max)) * 100))
  const nextColor = BAR_COLORS[(BAR_COLORS.indexOf(bar.color) + 1) % BAR_COLORS.length]
  return (
    <div className="stat extra-bar" data-name={bar.name}>
      <div className="stat-head">
        <TextField className="bar-name" value={bar.name} max={LEN.name} label="Nome da barra" onCommit={v => set({ name: v })} />
        <span className="stat-num">
          <NumField value={bar.cur} min={0} max={bar.max} label={`${bar.name} atual`} onCommit={v => set({ cur: v })} />
          /
          <NumField value={bar.max} min={1} max={NUM.max} label={`${bar.name} máximo`} onCommit={v => set({ max: v })} />
        </span>
        <button className="sheet-color" style={{ background: bar.color }} onClick={() => set({ color: nextColor })} aria-label="Trocar cor da barra" title="Trocar cor" />
        <RemoveButton label={bar.name} onRemove={() => op({ op: 'remove', list: 'bars', id: bar.id })} />
      </div>
      <div className="meter"><i style={{ width: `${pct}%`, background: bar.color }} /></div>
    </div>
  )
}
