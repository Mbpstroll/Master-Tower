// Visualização das paredes (B-35): inteiras, baixas de perto ou baixas. De cada pessoa, lembrada no navegador.
import { useState } from 'react'
import type { WallView } from '../../scene/Walls'
import { store } from '../../ui/storage'
import { useStable } from '../../ui/useStable'

export function useWallView() {
  const [view, setState] = useState<WallView>(() => { const v = store.get('mesa-wall-view'); return v === 'cut' || v === 'down' ? v : 'up' })
  const setView = useStable((v: WallView) => { setState(v); store.set('mesa-wall-view', v) })
  return [view, setView] as const
}
