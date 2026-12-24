// Aba "Inventário" do D&D: moedas e tesouro na lateral, itens em lista (arrastar pela alça pra reordenar).
import TextField from '../fields/TextField'
import NumField from '../fields/NumField'
import { ItemList } from '../pages/InventoryPage'
import { Frame } from './parts'
import { dndOf } from '../../../sheet/dnd'
import { LEN, MAX_ITEMS, NUM } from '../../../sheet/limits'
import type { PageProps } from '../types'

const COINS: Record<string, string> = { PC: 'Cobre', PP: 'Prata', PE: 'Electro', PO: 'Ouro', PL: 'Platina' }

export default function InventoryPage({ sheet, op, add }: PageProps) {
  const full = sheet.items.length >= MAX_ITEMS.items
  return (
    <div className="dnd-page dnd-inv">
      <div className="dnd-col">
        <div className="dnd-group dnd-coins">
          {sheet.coins.map(c => (
            <label key={c.id} className="coin" data-name={c.name}>
              <b>{c.name}</b>
              <Frame inner="dnd-coin-in"><span>{COINS[c.name]}</span>
                <NumField className="plain" value={c.value} min={0} max={NUM.max} label={COINS[c.name] ?? c.name} onCommit={v => op({ op: 'patch', list: 'coins', id: c.id, patch: { value: v } })} /></Frame>
            </label>
          ))}
          <h3 className="dnd-label">Moedas</h3>
        </div>
        <Frame className="dnd-treasure" label="Tesouro"><TextField multiline rows={4} className="plain" value={dndOf(sheet).treasure} max={LEN.treasure} label="Tesouro" placeholder="Joias, obras de arte, itens raros…" onCommit={v => op({ op: 'dnd', patch: { treasure: v } })} /></Frame>
      </div>
      <Frame className="dnd-items" label="Equipamento">
        <div className="sheet-section-head"><h3>Itens</h3>
          <button className="btn dnd-add-item" disabled={full} title={full ? `O limite é ${MAX_ITEMS.items} itens` : undefined} onClick={() => add('items')}>+ Item</button>
        </div>
        <ItemList sheet={sheet} op={op} isList />
      </Frame>
    </div>
  )
}
