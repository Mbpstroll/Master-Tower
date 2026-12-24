// A ficha do D&D 5e: topo, abas e tamanho próprios. A aba Magias ainda vai ser feita.
import Header from './Header'
import MainPage from './MainPage'
import HistoryPage from './HistoryPage'
import InventoryPage from '../pages/InventoryPage'
import type { SheetSkin } from '../types'

export const dndSkin: SheetSkin = {
  pages: [
    { id: 'char', label: 'Ficha', Page: MainPage },
    { id: 'inv', label: 'Inventário', Page: InventoryPage },
    { id: 'story', label: 'História', Page: HistoryPage },
  ],
  Header,
  className: 'dnd',
  themes: true,
  rectKey: 'mesa-sheet-rect-dnd',
  width: 920,
}
