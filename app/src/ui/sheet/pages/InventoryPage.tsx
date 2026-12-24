// Página "Inventário": até 20 itens (arrastar pela alça pra reordenar) e a bolsa de dinheiro.
// Os itens aparecem em lista (2 colunas, descrição recolhida) ou em blocos (descrição à mostra).
// A escolha e as descrições abertas são de quem está olhando (ficam no navegador, não vão pela rede).
import { useState } from 'react'
import TextField from '../fields/TextField'
import NumField from '../fields/NumField'
import RemoveButton from '../fields/RemoveButton'
import Section from '../fields/Section'
import SortableList, { type SortLayout } from '../fields/SortableList'
import { store } from '../../storage'
import { isLockedList } from '../../../sheet/ops'
import { LEN, MAX_ITEMS, NUM, QTY } from '../../../sheet/limits'
import type { SheetItem } from '../../../sheet/types'
import type { PageProps } from '../types'

const VIEW_KEY = 'mesa-inv-view'
const VIEWS: { id: SortLayout; label: string }[] = [{ id: 'list', label: 'Lista' }, { id: 'grid', label: 'Blocos' }]

export default function InventoryPage({ sheet, sys, op, add }: PageProps) {
  const [view, setView] = useState<SortLayout>(() => (store.get(VIEW_KEY) === 'grid' ? 'grid' : 'list'))
  const pickView = (v: SortLayout) => { setView(v); store.set(VIEW_KEY, v) }
  const isList = view !== 'grid'
  const lockedCoins = isLockedList(sys, 'coins')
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

      <Section title="Itens" count={sheet.items.length} max={MAX_ITEMS.items} onAdd={() => add('items')} addLabel="Item"
        tools={
          <div className="sheet-seg" role="radiogroup" aria-label="Mostrar itens em">
            {VIEWS.map(v => <button key={v.id} role="radio" aria-checked={view === v.id} className={view === v.id ? 'on' : ''} onClick={() => pickView(v.id)}>{v.label}</button>)}
          </div>
        }>
        <ItemList sheet={sheet} op={op} isList={isList} />
      </Section>
    </div>
  )
}

// Os itens, com a alça de arrastar. A ficha do D&D usa a mesma lista na página dela
export function ItemList({ sheet, op, isList }: Pick<PageProps, 'sheet' | 'op'> & { isList: boolean }) {
  // descrições abertas no modo lista (começam todas recolhidas)
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set())
  const toggle = (id: string) => setOpen(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const setItem = (id: string, patch: Partial<Omit<SheetItem, 'id'>>) => op({ op: 'patch', list: 'items', id, patch })
  return (
    <>
      {!sheet.items.length && <p className="sheet-empty">Inventário vazio.</p>}
      <SortableList items={sheet.items} label={it => it.name} layout={isList ? 'columns' : 'grid'}
        onMove={(id, to) => op({ op: 'move', list: 'items', id, to })}
        render={(it, handle) => {
          const showDesc = !isList || open.has(it.id)
          return (
          <div className={`sheet-item ${isList ? 'compact' : ''}`} data-name={it.name}>
            {handle}
            <div className="sheet-item-main">
              <div className="sheet-item-row">
                <TextField className="item-name" value={it.name} max={LEN.name} label="Nome do item" onCommit={v => setItem(it.id, { name: v })} />
                <label className="qty">Qtd<NumField value={it.qty} min={QTY.min} max={QTY.max} label={`Quantidade de ${it.name}`} onCommit={v => setItem(it.id, { qty: v })} /></label>
                {isList && (
                  <button className={`sheet-expand ${it.desc.trim() ? 'has-desc' : ''} ${open.has(it.id) ? 'open' : ''}`}
                    aria-expanded={open.has(it.id)} aria-label={`${open.has(it.id) ? 'Recolher' : 'Abrir'} descrição de ${it.name}`}
                    title={it.desc.trim() ? 'Tem descrição' : 'Descrição'} onClick={() => toggle(it.id)}>▸</button>
                )}
                <RemoveButton label={it.name} onRemove={() => op({ op: 'remove', list: 'items', id: it.id })} />
              </div>
              {showDesc && <TextField multiline rows={isList ? 2 : 3} className="item-desc" value={it.desc} max={LEN.desc} label={`Descrição de ${it.name}`} placeholder="Descrição" onCommit={v => setItem(it.id, { desc: v })} />}
            </div>
          </div>
        )}} />
    </>
  )
}
