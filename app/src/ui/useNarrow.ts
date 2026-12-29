// Tela estreita (celular). No celular só dá pra ser jogador (B-32)
import { useSyncExternalStore } from 'react'

const NARROW = '(max-width: 760px)'
const sub = (cb: () => void) => { const m = matchMedia(NARROW); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) }
export const useNarrow = () => useSyncExternalStore(sub, () => matchMedia(NARROW).matches)
