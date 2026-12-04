// Página "Inventário": até 20 itens (arrastar pela alça pra reordenar) e a bolsa de dinheiro.
import TextField from '../fields/TextField'
import NumField from '../fields/NumField'
import RemoveButton from '../fields/RemoveButton'
import Section from '../fields/Section'
import SortableList from '../fields/SortableList'
import { isLockedList } from '../../../sheet/ops'
import { LEN, MAX_ITEMS, NUM, QTY } from '../../../sheet/limits'
import type { SheetItem } from '../../../sheet/types'
import type { PageProps } from '../types'

export default function InventoryPage({ sheet, sys, op, add }: PageProps) {
  const lockedCoins = isLockedList(sys, 'coins')
  const setItem = (id: string, patch: Partial<Omit<SheetItem, 'id'>>) => op({ op: 'patch', list: 'items', id, patch })
  return (
    <div className="sheet-page inventory">
      <Section title="Bolsa" count={lockedCoins ? undefined : sheet.coins.length} max={lockedCoins ? undefined : MAX_ITEMS.coins}
        onAdd={lockedCoins ? undefined : () => add('coins')} addLabel="Moeda">
        <div className="sheet-grid coins">
          {sheet.coins.map(c => (
            <div key={c.id} className="sheet-card coin" data-name={c.name}>
              {lockedCoins
                ? <span className="num-card-name">{c.name}</span>
                : <div className="num-card-row">
                    <TextField className="num-card-name" value={c.name} max={LEN.name} label="Nome da moeda" onCommit={v => op({ op: 'patch', list: 'coins', id: c.id, patch: { name: v } })} />
                    <RemoveButton label={c.name} onRemove={() => op({ op: 'remove', list: 'coins', id: c.id })} />
                  </div>}
              <NumField className="num-card-value" value={c.value} min={0} max={NUM.max} label={c.name} onCommit={v => op({ op: 'patch', list: 'coins', id: c.id, patch: { value: v } })} />
            </div>
          ))}
        </div>
      </Section>

      <Section title="Itens" count={sheet.items.length} max={MAX_ITEMS.items} onAdd={() => add('items')} addLabel="Item">
        {!sheet.items.length && <p className="sheet-empty">Inventário vazio.</p>}
        <SortableList items={sheet.items} label={it => it.name}
          onMove={(id, to) => op({ op: 'move', list: 'items', id, to })}
          render={(it, handle) => (
            <div className="sheet-item" data-name={it.name}>
              {handle}
              <div className="sheet-item-main">
                <div className="sheet-item-row">
                  <TextField className="item-name" value={it.name} max={LEN.name} label="Nome do item" onCommit={v => setItem(it.id, { name: v })} />
                  <label className="qty">Qtd<NumField value={it.qty} min={QTY.min} max={QTY.max} label={`Quantidade de ${it.name}`} onCommit={v => setItem(it.id, { qty: v })} /></label>
                  <RemoveButton label={it.name} onRemove={() => op({ op: 'remove', list: 'items', id: it.id })} />
                </div>
                <TextField multiline rows={1} className="item-desc" value={it.desc} max={LEN.desc} label={`Descrição de ${it.name}`} placeholder="Descrição" onCommit={v => setItem(it.id, { desc: v })} />
              </div>
            </div>
          )} />
      </Section>
    </div>
  )
}
