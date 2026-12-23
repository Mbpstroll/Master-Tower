// Lista das ferramentas da mesa (B-24, B-25...) e seus atalhos.
// Ferramenta nova: uma entrada em TOOLS (hostOnly: true se só o mestre usa; group pra dividir botão com outras) e o comportamento dela na mesa.
import type { ReactNode } from 'react'

export type Tool = 'select' | 'move' | 'ruler' | 'ping' | 'draw' | 'erase' | 'area' | 'build' | 'fog'

export interface ToolDef {
  id: Tool
  label: string
  key: string // atalho (letra minúscula)
  hostOnly?: boolean
  group?: 'measure' | 'draw' // ferramentas do mesmo grupo dividem um botão da barra (B-65)
  icon: ReactNode
}

const svg = (d: ReactNode) => (
  <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
)

export const TOOLS: ToolDef[] = [
  { id: 'select', label: 'Selecionar', key: 'v', icon: svg(<path d="M5 3l10 6.2-4.3 1.1 2.6 5-1.9 1-2.6-5L5 14.6z" />) },
  {
    id: 'move', label: 'Mover a câmera', key: 'h',
    icon: svg(<path d="M7 9.5V4.8a1.2 1.2 0 0 1 2.4 0V9m0-.5V3.7a1.2 1.2 0 0 1 2.4 0V9m0-.6V4.6a1.2 1.2 0 0 1 2.4 0v6.2m0-3.2a1.2 1.2 0 0 1 2.4 0v3.9c0 3.3-2.3 5.5-5.4 5.5-2.2 0-3.5-.9-4.7-2.5L3.6 11a1.2 1.2 0 0 1 1.9-1.4L7 11.2" />),
  },
  {
    id: 'ruler', label: 'Régua', key: 'r', group: 'measure',
    icon: svg(<><path d="M2.8 13.2l10.4-10.4 4 4L6.8 17.2z" /><path d="M6 10l1.6 1.6M8.4 7.6l1.2 1.2M10.8 5.2l1.6 1.6" /></>),
  },
  {
    id: 'ping', label: 'Apontar (ping)', key: 'p', group: 'measure',
    icon: svg(<><circle cx="10" cy="10" r="1.8" fill="currentColor" /><circle cx="10" cy="10" r="5" /><path d="M10 1.8v2.4M10 15.8v2.4M1.8 10h2.4M15.8 10h2.4" /></>),
  },
  {
    id: 'draw', label: 'Desenhar', key: 'd', group: 'draw',
    icon: svg(<><path d="M3 17c2.5-.4 3.6-1.6 4-3.4l7.6-7.6a1.9 1.9 0 0 0-2.7-2.7L4.3 10.9C2.5 11.3 2.4 14.6 3 17z" /><path d="M10.6 4.6l2.7 2.7" /></>),
  },
  {
    id: 'erase', label: 'Borracha', key: 'e', group: 'draw',
    icon: svg(<><path d="M7.5 16.5h9" /><path d="M3.6 12.4l7.8-7.8a1.6 1.6 0 0 1 2.3 0l2.6 2.6a1.6 1.6 0 0 1 0 2.3l-6.9 6.9H6.9l-3.3-3.3a.5.5 0 0 1 0-.7z" /><path d="M7.9 8.1l4.9 4.9" /></>),
  },
  {
    id: 'area', label: 'Área de efeito', key: 'a', group: 'measure',
    icon: svg(<><path d="M3.5 16.5L16.5 7.2A7.5 7.5 0 0 0 11 3.5z" /><circle cx="3.5" cy="16.5" r="1.2" fill="currentColor" /></>),
  },
  {
    id: 'build', label: 'Construir', key: 'w', hostOnly: true,
    icon: svg(<><path d="M2.8 4.5h14.4v11H2.8z" /><path d="M2.8 8.2h14.4M2.8 11.8h14.4M8 4.5v3.7M13 8.2v3.6M6.5 8.2v3.6M10 11.8v3.7" /></>),
  },
  {
    id: 'fog', label: 'Névoa de guerra', key: 'n', hostOnly: true,
    icon: svg(<><path d="M5.6 11.2a3 3 0 0 1 .3-6 4.2 4.2 0 0 1 8-.2 3.1 3.1 0 0 1 .5 6.2z" /><path d="M3.5 14h9M15 14h1.5M5.5 16.8H8M10.5 16.8h5" /></>),
  },
]

// atalho de teclado → ferramenta (respeita as ferramentas só do mestre)
export function toolForKey(key: string, isHost: boolean): Tool | null {
  const t = TOOLS.find(t => t.key === key.toLowerCase())
  return t && (!t.hostOnly || isHost) ? t.id : null
}
