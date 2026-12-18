import { useCallback, useLayoutEffect, useRef } from 'react'

// Função que nunca muda de identidade, mas sempre roda a versão mais nova.
// Assim os painéis protegidos com memo não se redesenham só porque a mesa redesenhou.
export function useStable<A extends unknown[], R>(fn: (...a: A) => R): (...a: A) => R {
  const ref = useRef(fn)
  useLayoutEffect(() => { ref.current = fn })
  return useCallback((...a: A) => ref.current(...a), [])
}
