// Janelas da barra de cima (menu da mesa, adicionar mesa, música, na mesa e as gavetas) e, no celular, o chat: uma por vez.
// Fecham no ×, no Esc e com um clique fora (menos o Novo token, que pode estar meio preenchido). A janela e o botão que abre ela ficam dentro de um [data-pop] com o nome dela.
import { useCallback, useEffect, useState } from 'react'

export type Pop = 'mesa' | 'nova' | 'som' | 'gente' | 'lib' | 'novo' | 'mapa' | 'opcoes' | 'chat'

export function usePop() {
  const [pop, set] = useState<Pop | null>(null)
  const toggle = useCallback((p: Pop) => set(cur => (cur === p ? null : p)), [])
  const close = useCallback(() => set(null), [])
  useEffect(() => {
    if (!pop) return
    const opener = document.activeElement
    const box = `[data-pop~="${pop}"]`
    const out = (e: PointerEvent) => {
      if (pop === 'novo' || (e.target instanceof Element && e.target.closest(box))) return
      // sai do campo antes de a janela sumir, senão o que foi digitado nele se perde
      const at = document.activeElement
      if (at instanceof HTMLElement && at.closest(box)) at.blur()
      set(null)
    }
    // antes das teclas da mesa: este Esc só fecha a janela, sem limpar a seleção nem fechar a ficha
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      set(null)
      if (opener instanceof HTMLElement) opener.focus()
    }
    window.addEventListener('pointerdown', out, true)
    window.addEventListener('keydown', esc, true)
    return () => { window.removeEventListener('pointerdown', out, true); window.removeEventListener('keydown', esc, true) }
  }, [pop])
  return { pop, toggle, close }
}
