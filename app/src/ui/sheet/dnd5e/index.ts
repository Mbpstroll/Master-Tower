// A ficha do D&D 5e: topo, abas e tamanho próprios. As abas Magias e História ainda vão ser feitas.
import Header from './Header'
import MainPage from './MainPage'
import InventoryPage from '../pages/InventoryPage'
import NotesPage from '../pages/NotesPage'
import type { SheetSkin } from '../types'

export const dndSkin: SheetSkin = {
  pages: [
    { id: 'char', label: 'Ficha', Page: MainPage },
    { id: 'inv', label: 'Inventário', Page: InventoryPage },
    { id: 'notes', label: 'Anotações', Page: NotesPage },
  ],
  Header,
  className: 'dnd',
  themes: true,
  rectKey: 'mesa-sheet-rect-dnd',
  width: 920,
}
