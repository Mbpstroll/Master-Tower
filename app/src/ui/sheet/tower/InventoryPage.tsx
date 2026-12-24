// Aba "Inventário" do Tower Uno. Por enquanto a página básica, com as armas embaixo:
// as duas viram o cartão de item da maquete na próxima etapa do B-72.
import Basic from '../pages/InventoryPage'
import { Weapons } from '../pages/CombatPage'
import type { PageProps } from '../types'

export default function InventoryPage(p: PageProps) {
  return <div className="sheet-page"><Basic {...p} /><Weapons {...p} /></div>
}
