// Janela flutuante da ficha (B-59): arrastar, redimensionar e lembrar o lugar no navegador de cada um.
// O lugar vai direto no estilo do elemento, sem render do React: arrastar não refaz a ficha nem a mesa.
import { useCallback, useLayoutEffect, useRef, type PointerEvent as RPointerEvent } from 'react'
import { store, type PrefKey } from '../storage'

const MIN_W = 380, MIN_H = 300, GAP = 16, TOP = 60

interface Rect { x: number; y: number; w: number; h: number }

const isRect = (r: unknown): r is Rect => !!r && typeof r === 'object' && ['x', 'y', 'w', 'h'].every(k => Number.isFinite((r as Record<string, unknown>)[k]))

// sempre inteira dentro da tela, pra nunca ficar sem como pegar a janela de volta
function fit(r: Rect): Rect {
  const w = Math.min(Math.max(r.w, MIN_W), innerWidth), h = Math.min(Math.max(r.h, MIN_H), innerHeight)
  return { w, h, x: Math.min(Math.max(r.x, 0), innerWidth - w), y: Math.min(Math.max(r.y, 0), innerHeight - h) }
}

function firstRect(key: PrefKey, w: number): Rect {
  try {
    const r: unknown = JSON.parse(store.get(key) ?? 'null')
    if (isRect(r)) return r
  } catch { /* valor estragado: abre no lugar padrão */ }
  // tela larga: ao lado da barra de ferramentas; menor: por cima do painel da esquerda, com o meio da mesa e o chat livres
  return { x: innerWidth >= 1600 ? 344 : GAP, y: TOP, w, h: Math.min(w > 520 ? 900 : 720, innerHeight - TOP - 52) }
}

// key: onde lembrar; width: largura na primeira vez (cada ficha tem as suas)
export function useFloating(on: boolean, key: PrefKey, width: number) {
  const ref = useRef<HTMLElement>(null)
  const rect = useRef<Rect | null>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !on) return
    rect.current ??= firstRect(key, width)
    const place = () => { if (rect.current) apply(el, fit(rect.current)) }
    place()
    window.addEventListener('resize', place)
    return () => { window.removeEventListener('resize', place); el.removeAttribute('style') } // celular: o CSS manda
  }, [on, key, width])

  const start = useCallback((kind: 'move' | 'size') => (e: RPointerEvent<HTMLElement>) => {
    const el = ref.current
    if (!on || !el || !rect.current || e.button !== 0) return
    if (kind === 'move' && (e.target as HTMLElement).closest('button, input')) return // abas, campos e × continuam clicáveis
    const grip = e.currentTarget, id = e.pointerId, x0 = e.clientX, y0 = e.clientY, r0 = fit(rect.current)
    grip.setPointerCapture(id)
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - x0, dy = ev.clientY - y0
      rect.current = fit(kind === 'move'
        ? { ...r0, x: r0.x + dx, y: r0.y + dy }
        : { ...r0, w: Math.min(r0.w + dx, innerWidth - r0.x), h: Math.min(r0.h + dy, innerHeight - r0.y) })
      apply(el, rect.current)
    }
    const end = () => {
      grip.removeEventListener('pointermove', move)
      grip.removeEventListener('lostpointercapture', end)
      store.set(key, JSON.stringify(rect.current))
    }
    grip.addEventListener('pointermove', move)
    grip.addEventListener('lostpointercapture', end) // soltou, cancelou ou perdeu o mouse
  }, [on, key])

  return { ref, start }
}

function apply(el: HTMLElement, r: Rect) {
  el.style.transform = `translate(${Math.round(r.x)}px, ${Math.round(r.y)}px)`
  el.style.width = `${Math.round(r.w)}px`
  el.style.height = `${Math.round(r.h)}px`
}
