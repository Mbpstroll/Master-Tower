// Liga os sons da mesa: compara cada mudança da mesa (fromChange.ts) e dá o clique genérico dos botões.
// Os outros sons são chamados direto onde a coisa acontece: sfx('nome').
import { useEffect, useRef } from 'react'
import type { TableState } from '../../table/types'
import { myRolls } from '../chat/myRolls'
import { soundsFor } from './fromChange'
import { sfx } from './player'

const mine = (id: string) => myRolls.has(id)

export function useSfx(state: TableState | null, dice3d: boolean, board?: string) {
  const prev = useRef<TableState | null>(null)
  const prevBoard = useRef(board)
  useEffect(() => {
    // a primeira mesa que chega (ao entrar ou recarregar) não toca nada
    // trocou de mesa (B-36): a mesa nova não é "mudança", não toca nada
    if (prev.current && state && prev.current !== state && prevBoard.current === board) {
      const seen = new Map<string, number>()
      for (const s of soundsFor(prev.current, state, { mine, dice3d })) {
        const k = seen.get(s) ?? 0 // som repetido (um por dado) sai em sequência, 60 ms um do outro
        seen.set(s, k + 1)
        if (k) window.setTimeout(() => sfx(s), k * 60)
        else sfx(s)
      }
    }
    prev.current = state
    prevBoard.current = board
  }, [state, dice3d, board])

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
