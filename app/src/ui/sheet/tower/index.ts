// A ficha do Tower Uno, o sistema do Miguel (B-72): abas e visual próprios.
import MainPage from './MainPage'
import MagicPage from './MagicPage'
import InventoryPage from './InventoryPage'
import NotesPage from '../pages/NotesPage'
import './tower.css'
import type { SheetSkin } from '../types'

export const towerSkin: SheetSkin = {
  pages: [
    { id: 'char', label: 'Ficha', Page: MainPage },
    { id: 'magic', label: 'Magia', Page: MagicPage },
    { id: 'inv', label: 'Inventário', Page: InventoryPage },
    { id: 'notes', label: 'Anotações', Page: NotesPage },
  ],
  className: 'tower',
  themes: false,
  rectKey: 'mesa-sheet-rect-tower',
  width: 1100,
}
