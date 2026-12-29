// Música na barra de cima: a cápsula com o que toca e a janela "Música e som".
// A janela fica sempre montada, só invisível: é dentro dela que o player do YouTube toca.
import { memo, type ComponentProps } from 'react'
import Grip from '../../ui/Grip'
import type { Pop } from '../../ui/usePop'
import MusicPanel from './MusicPanel'

interface Props extends ComponentProps<typeof MusicPanel> {
  open: boolean
  onPop: (p: Pop) => void
  top: { title: string; by: string } | null // só enquanto há o que tocar
}

function SoundBar({ open, onPop, top, ...panel }: Props) {
  const { music, view, onPlay, onPause } = panel
  const toggle = () => onPop('som')
  const play = music?.playing ? 'Pausar a música' : 'Tocar a música', mute = view.muted ? 'Ligar o som' : 'Sem som'
  return (
    <div className="bar-pop sound" data-pop="som">
      {top && (
        <div className="music-pill" title={`Música colocada por ${top.by}`}>
          {view.blocked
            ? <button className="btn primary music-unlock" onClick={view.unlock}>Ativar som</button>
            : <>
              <button className="bar-play" onClick={music?.playing ? onPause : onPlay} aria-label={play} title={play}>
                <svg viewBox="0 0 14 14" width="14" height="14" aria-hidden><path d={music?.playing ? 'M3 2h3v10H3zM8 2h3v10H8z' : 'M4 2l8 5-8 5z'} /></svg>
              </button>
              <span className="pill-now">
                <span className="pill-title">{view.failed ? 'Não toca aqui' : `${top.title} · ${top.by}`}</span>
                <span className="pill-time"><i style={{ width: `${view.dur ? Math.min(100, (view.time / view.dur) * 100) : 0}%` }} /></span>
              </span>
              <button className="bar-btn music-mute" aria-pressed={view.muted} onClick={() => view.setMuted(!view.muted)} aria-label={mute} title={mute}>
                <svg viewBox="0 0 20 20" width="19" height="19" aria-hidden><path d={`M3 7.5v5h3l4 3.5V4L6 7.5z${view.muted ? 'M13 8l4 4M17 8l-4 4' : 'M13 7.5a3.5 3.5 0 0 1 0 5M15 5a7 7 0 0 1 0 10'}`} /></svg>
              </button>
            </>}
        </div>
      )}
      <button className={`bar-btn sound-open ${open ? 'on' : ''}`} onClick={toggle} aria-expanded={open} aria-label="Música e som" title="Música e som">
        <svg viewBox="0 0 20 20" width="21" height="21" aria-hidden><path d="M7 15V4.5l9-2V13M7 15a2.2 2.2 0 1 1-2.2-2.2A2.2 2.2 0 0 1 7 15zM16 13a2.2 2.2 0 1 1-2.2-2.2A2.2 2.2 0 0 1 16 13z" /></svg>
      </button>
      <div className={`win ${open ? '' : 'shut'}`}>
        <Grip onClose={toggle} />
        <button className="x" onClick={toggle} aria-label="Fechar">×</button>
        <MusicPanel {...panel} />
      </div>
    </div>
  )
}

export default memo(SoundBar)
