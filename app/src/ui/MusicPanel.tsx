// Seção "Música" do painel da esquerda (B-04): o que está tocando, controles, link do YouTube,
// arquivo de áudio (só o mestre) e o volume desta pessoa.
import { useRef, useState } from 'react'
import FileButton from './FileButton'
import { fmtTime, srcKey } from '../music/sync'
import type { Music } from '../table/types'
import type { MusicView } from '../screens/table/useMusic'

interface Props {
  music: Music | null
  view: MusicView
  isHost: boolean
  busy: string | null
  onLink: (text: string) => boolean // devolve false se o link não for do YouTube
  onFile: (f: File) => void
  onPlay: () => void
  onPause: () => void
  onSeek: (s: number) => void
  onLoop: (on: boolean) => void
  onStop: () => void
}

const STATUS: Record<string, string> = { loading: 'carregando…', playing: 'tocando', paused: 'pausada', ended: 'terminou', blocked: 'som barrado pelo navegador', error: '' }

export default function MusicPanel({ music, view, isHost, busy, onLink, onFile, onPlay, onPause, onSeek, onLoop, onStop }: Props) {
  const [link, setLink] = useState('')
  const [bad, setBad] = useState(false)
  const { status, dur, time, failed } = view
  const title = view.title || music?.name
  const on = !!music?.playing && status !== 'ended'
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!link.trim()) return
    if (onLink(link)) { setLink(''); setBad(false) } else setBad(true)
  }
  return (
    <section className="music" data-status={status} data-time={time.toFixed(1)} data-dur={dur?.toFixed(1) ?? ''}
      data-target={view.target?.pos.toFixed(1) ?? ''} data-loop={music?.loop ? '1' : '0'}>
      <h2>Música</h2>
      {music ? (
        <div className="music-now">
          <b className="music-title">{title}</b>
          <span className="muted">colocada por {music.by}{status !== 'error' && STATUS[status] ? ` · ${STATUS[status]}` : ''}</span>
        </div>
      ) : <p className="note">Nenhuma música tocando.</p>}
      {/* vídeo pequeno do YouTube: o player monta aqui dentro (o React não mexe no que tem dentro) */}
      <div className="yt-slot" ref={view.slotRef} hidden={!(music?.src.kind === 'yt' && !failed)} />
      {failed && <p className="note warn music-err">{failed}</p>}
      {view.blocked && <button className="btn wide music-unlock" onClick={view.unlock}>Ativar som</button>}
      {music && (
        <>
          <div className="row music-ctrl">
            {on
              ? <button className="btn music-pause" onClick={onPause}>Pausar</button>
              : <button className="btn music-play" onClick={onPlay}>Tocar</button>}
            <button className={`btn music-loop ${music.loop ? 'on' : ''}`} aria-pressed={music.loop} onClick={() => onLoop(!music.loop)}
              title="Quando a faixa acabar, começa de novo (pra todo mundo)">Repetir</button>
            <button className="btn ghost music-stop" onClick={onStop} title="Tira a música da mesa (pra todo mundo)">Parar</button>
          </div>
          {/* key: cada faixa ganha uma barra nova (nada de arrasto preso da faixa anterior) */}
          <Seek key={srcKey(music.src)} time={time} dur={dur} onSeek={onSeek} />
        </>
      )}
      <form className="row music-link" onSubmit={submit}>
        <input className={bad ? 'bad' : ''} value={link} onChange={e => { setLink(e.target.value); setBad(false) }}
          placeholder="Link do YouTube" aria-label="Link do YouTube" />
        <button className="btn" type="submit">{music ? 'Trocar' : 'Tocar'}</button>
      </form>
      {bad && <p className="note warn">Esse link não é de um vídeo do YouTube.</p>}
      {isHost && <div className="row"><FileButton accept="audio/*" disabled={!!busy} onFile={onFile}>Arquivo de áudio</FileButton></div>}
      <div className="row music-vol">
        <button className={`btn sm music-mute ${view.muted ? 'on' : ''}`} aria-pressed={view.muted} onClick={() => view.setMuted(!view.muted)}>
          {view.muted ? 'Sem som' : 'Som'}
        </button>
        <input type="range" min={0} max={100} step={1} value={view.vol} aria-label="Volume (só pra você)"
          onChange={e => { view.setVol(+e.target.value); if (view.muted) view.setMuted(false) }} />
        <b>{view.vol}</b>
      </div>
    </section>
  )
}

// Barra do ponto da música. Enquanto arrasta, só mostra; o pulo vai pra mesa ao soltar o mouse
// (em qualquer lugar da tela). Clique e teclado pulam na hora.
function Seek({ time, dur, onSeek }: { time: number; dur: number | null; onSeek: (s: number) => void }) {
  const [scrub, setScrub] = useState<number | null>(null)
  const dragging = useRef(false)
  const last = useRef<number | null>(null)
  const commit = () => { if (last.current !== null) onSeek(last.current); last.current = null; setScrub(null) }
  const max = dur ?? 0
  const shown = scrub ?? Math.min(time, max)
  return (
    <label className="slider music-seek">
      <input type="range" min={0} max={max} step={1} disabled={!dur} aria-label="Ponto da música" value={shown}
        onPointerDown={() => {
          dragging.current = true
          window.addEventListener('pointerup', () => { dragging.current = false; commit() }, { once: true, capture: true })
        }}
        onChange={e => { last.current = +e.target.value; setScrub(+e.target.value); if (!dragging.current) commit() }} />
      <b className="music-clock">{fmtTime(shown)} / {fmtTime(dur)}</b>
    </label>
  )
}
