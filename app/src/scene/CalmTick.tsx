// Com o mouse na ficha a cena só redesenha quando algo muda (B-59). Este ritmo baixo é pra
// ping, anel e paredes não congelarem enquanto isso. Se ajusta ao computador: descansa pelo menos
// 4 vezes o tempo que um desenho levou, então em máquina fraca ele não pesa na digitação.
import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'

const TICK_MS = 100

export default function CalmTick() {
  const invalidate = useThree(s => s.invalidate)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>, raf = 0
    const tick = () => {
      const t0 = performance.now()
      invalidate()
      // o 3º quadro da página só vem depois que o desenho pedido aqui saiu
      raf = requestAnimationFrame(() => { raf = requestAnimationFrame(() => { raf = requestAnimationFrame(() => {
        timer = setTimeout(tick, Math.max(TICK_MS, (performance.now() - t0) * 4))
      }) }) })
    }
    timer = setTimeout(tick, TICK_MS)
    return () => { clearTimeout(timer); cancelAnimationFrame(raf) }
  }, [invalidate])
  return null
}
