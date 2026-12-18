// Botão de visualização das paredes (B-35), como no The Sims: inteiras, baixas de perto (as da frente abaixam quando a câmera chega perto) ou baixas.
// É de cada pessoa: fica neste navegador e não vai pela rede.
import { memo } from 'react'
import type { WallView } from '../../scene/Walls'

const NAMES: Record<WallView, string> = { up: 'inteiras', cut: 'baixas de perto', down: 'baixas' }
const NEXT: Record<WallView, WallView> = { up: 'cut', cut: 'down', down: 'up' }

// uma salinha vista de cima: fechada, cortada na frente, ou só com a base
const ICONS: Record<WallView, [fill: string, lines: string]> = {
  up: ['M3.5 6.2L10 10v7.5l-6.5-3.7zM16.5 6.2L10 10v7.5l6.5-3.7z', 'M10 2.5l6.5 3.7v7.6L10 17.5l-6.5-3.7V6.2zM3.5 6.2L10 10l6.5-3.8M10 10v7.5'],
  cut: ['M3.5 13.8v-2.4L10 2.5V10zM16.5 13.8v-2.4L10 2.5V10z', 'M3.5 13.8L10 10l6.5 3.8-6.5 3.7zM3.5 13.8v-2.4L10 2.5l6.5 8.9v2.4M10 2.5V10'],
  down: ['M3.5 12L10 8.2l6.5 3.8-6.5 3.7z', 'M3.5 12L10 8.2l6.5 3.8-6.5 3.7zM3.5 12v1.8l6.5 3.7 6.5-3.7V12M10 15.7v1.8'],
}

function WallViewButton({ view, setView, text }: { view: WallView; setView: (v: WallView) => void; text?: boolean }) {
  const label = `Paredes ${NAMES[view]}. Clique pra ver ${NAMES[NEXT[view]]}`
  return (
    <button type="button" className={`wall-view ${text ? 'btn wide' : ''}`} data-view={view} title={label} aria-label={label} onClick={() => setView(NEXT[view])}>
      <svg viewBox="0 0 20 20" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" aria-hidden="true">
        <path d={ICONS[view][0]} fill="currentColor" fillOpacity="0.35" stroke="none" /><path d={ICONS[view][1]} />
      </svg>
      {text && <>Paredes {NAMES[view]}</>}
    </button>
  )
}

// memo: só redesenha quando as props mudam (a mesa redesenha a cada movimento de token)
export default memo(WallViewButton)
