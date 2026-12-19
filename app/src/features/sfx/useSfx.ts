// Liga os sons da mesa: compara cada mudança da mesa (fromChange.ts) e dá o clique genérico dos botões.
// Os outros sons são chamados direto onde a coisa acontece: sfx('nome').
import { useEffect, useRef } from 'react'
import type { TableState } from '../../table/types'
import { myRolls } from '../chat/myRolls'
import { soundsFor } from './fromChange'
import { sfx } from './player'

const mine = (id: string) => myRolls.has(id)

export function useSfx(state: TableState | null, dice3d: boolean) {
  const prev = useRef<TableState | null>(null)
  useEffect(() => {
    // a primeira mesa que chega (ao entrar ou recarregar) não toca nada
    if (prev.current && state && prev.current !== state) for (const s of soundsFor(prev.current, state, { mine, dice3d })) sfx(s)
    prev.current = state
  }, [state, dice3d])

  useEffect(() => {
    // depois do onClick do React (que pode ter tocado um som próprio: aí o clique genérico fica quieto)
    const click = (e: MouseEvent) => {
      const b = (e.target as Element | null)?.closest?.('button, .btn, [role="tab"]')
      if (b && !(b as HTMLButtonElement).disabled) sfx('ui.click')
    }
    document.addEventListener('click', click)
    return () => document.removeEventListener('click', click)
  }, [])
}
