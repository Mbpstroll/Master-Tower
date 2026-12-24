// Aba "Inventário" do Tower Uno: cada item é um cartão, como o "Mod: Abre-portas" do Miguel. Arma também é item.
import { useState } from 'react'
import NumField from '../fields/NumField'
import SortableList from '../fields/SortableList'
import ItemCard from './ItemCard'
import { LEN, MAX_ITEMS, NUM } from '../../../sheet/limits'
import type { PageProps } from '../types'

const OPEN_UP_TO = 4 // com poucos itens, os cartões já começam abertos

export default function InventoryPage({ sheet, op, add, refs, roll, onItemImage, busy }: PageProps) {
  // aberto ou fechado é de quem está olhando
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(sheet.items.length <= OPEN_UP_TO ? sheet.items.map(it => it.id) : []))
  const toggle = (id: string) => setOpen(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const newItem = () => { const id = add('items'); setOpen(prev => new Set(prev).add(id)); return id }
  const room = MAX_ITEMS.items - sheet.items.length
  // armas do formato de antes: viram item quando a pessoa pede. Só as que cabem, pra nenhuma se perder
  const old = sheet.weapons.slice(0, room)
  const convert = () => old.forEach(w => {
    const id = newItem()
    op({ op: 'patch', list: 'items', id, patch: { name: w.name, kind: w.damageType.slice(0, LEN.name), desc: w.desc, dice: w.damage, effect: w.attack && `Ataque: ${w.attack}` } })
    op({ op: 'remove', list: 'weapons', id: w.id })
  })
  return (
    <div className="tw-inv">
      <div className="tw-strip">
        <h2>Itens</h2>
        {sheet.coins.map(c => <label key={c.id} className="coin" data-name={c.name}>{c.name}<NumField value={c.value} min={0} max={NUM.max} label={c.name} onCommit={v => op({ op: 'patch', list: 'coins', id: c.id, patch: { value: v } })} /></label>)}
        <button className="tw-add" disabled={room <= 0} title={room <= 0 ? `O limite é ${MAX_ITEMS.items} itens` : undefined} onClick={newItem}>+ Item</button>
      </div>
      {old.length > 0 && <button className="tw-add tw-old" onClick={convert}>Passar {old.length === 1 ? 'a arma antiga' : `${old.length} armas antigas`} pro cartão novo</button>}
      {!sheet.items.length && <p className="sheet-empty">Inventário vazio.</p>}
      <SortableList items={sheet.items} label={it => it.name} layout="columns" onMove={(id, to) => op({ op: 'move', list: 'items', id, to })}
        render={(it, handle) => <ItemCard it={it} handle={handle} open={open.has(it.id)} onToggle={() => toggle(it.id)} op={op} refs={refs} roll={roll} busy={busy} onImage={onItemImage && (f => onItemImage(it.id, f))} />} />
    </div>
  )
}
