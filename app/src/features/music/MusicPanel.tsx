// Música (B-04): no computador é a janela da barra de cima (`win`, com os cinco volumes), no celular a seção do painel.
// Mostra o que está tocando, controles, link do YouTube,
// arquivo de áudio (só o mestre) e o volume desta pessoa.
import { memo, useEffect, useRef, useState } from 'react'
import FileButton from '../../ui/FileButton'
import { fmtTime, srcKey } from './sync'
import type { Music } from '../../table/types'
import type { MusicView } from './view'
import { rendered } from '../../renders'
import { SfxRows } from '../sfx/SfxPanel'

interface Props {
  win?: boolean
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

function MusicPanel({ win, music, view, isHost, busy, onLink, onFile, onPlay, onPause, onSeek, onLoop, onStop }: Props) {
  rendered('MusicPanel')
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
      <h2>{!win ? 'Música' : music ? title : 'Nenhuma música'}</h2>
      {music ? (
        <div className="music-now">
          {!win && <b className="music-title">{title}</b>}
          <span className="muted">colocada por {music.by}{status !== 'error' && STATUS[status] ? ` · ${STATUS[status]}` : ''}</span>
        </div>
      ) : <p className="note">{win ? 'Coloque uma pra todo mundo ouvir' : 'Nenhuma música tocando.'}</p>}
      {/* vídeo pequeno do YouTube: o player monta aqui dentro (o React não mexe no que tem dentro) */}
      <div className="yt-slot" ref={view.slotRef} hidden={!(music?.src.kind === 'yt' && !failed)} />
      {failed && <p className="note warn music-err">{failed}</p>}
      {view.blocked && <button className="btn wide music-unlock" onClick={view.unlock}>Ativar som</button>}
      {music && (
        <>
          <div className="row music-ctrl">
            {on
              ? <button className={`btn music-pause ${win ? 'primary' : ''}`} onClick={onPause}>Pausar</button>
              : <button className={`btn music-play ${win ? 'primary' : ''}`} onClick={onPlay}>Tocar</button>}
            <button className={`btn music-loop ${music.loop ? 'on' : ''}`} aria-pressed={music.loop} onClick={() => onLoop(!music.loop)}
              title="Quando a faixa acabar, começa de novo (pra todo mundo)">Repetir</button>
            <button className="btn ghost music-stop" onClick={onStop} title="Tira a música da mesa (pra todo mundo)">Parar</button>
          </div>
          {/* key: cada faixa ganha uma barra nova (nada de arrasto preso da faixa anterior) */}
          <Seek key={srcKey(music.src)} time={time} dur={dur} onSeek={onSeek} />
        </>
      )}
      {win && <b className="win-part">{music ? 'Trocar música' : 'Colocar música'}</b>}
      <form className="row music-link" onSubmit={submit}>
        <input className={bad ? 'bad' : ''} value={link} onChange={e => { setLink(e.target.value); setBad(false) }}
          placeholder="Link do YouTube" aria-label="Link do YouTube" />
        <button className={`btn ${win ? 'primary' : ''}`} type="submit">{music && !win ? 'Trocar' : 'Tocar'}</button>
      </form>
      {bad && <p className="note warn">Esse link não é de um vídeo do YouTube.</p>}
      {isHost && <div className="row"><FileButton accept="audio/*" disabled={!!busy} onFile={onFile}>Arquivo de áudio</FileButton></div>}
      {win ? (
        <div className="win-part">
          <b>Volume, só pra você</b>
          <label className="sfx-row music-vol">
            <span>Música</span>
            <input type="range" min={0} max={100} step={5} value={view.muted ? 0 : view.vol} aria-label="Volume da música"
              onChange={e => { view.setVol(+e.target.value); if (view.muted) view.setMuted(false) }} />
            <span className="sfx-val">{view.muted || !view.vol ? 'mudo' : view.vol}</span>
          </label>
          <SfxRows />
        </div>
      ) : (
        <div className="row music-vol">
          <button className={`btn sm music-mute ${view.muted ? 'on' : ''}`} aria-pressed={view.muted} onClick={() => view.setMuted(!view.muted)}>
            {view.muted ? 'Sem som' : 'Som'}
          </button>
          <input type="range" min={0} max={100} step={1} value={view.vol} aria-label="Volume (só pra você)"
            onChange={e => { view.setVol(+e.target.value); if (view.muted) view.setMuted(false) }} />
          <b>{view.vol}</b>
        </div>
      )}
    </section>
  )
}

// Barra do ponto da música. Enquanto arrasta, só mostra; o pulo vai pra mesa ao soltar o mouse
// (em qualquer lugar da tela). Clique e teclado pulam na hora.
function Seek({ time, dur, onSeek }: { time: number; dur: number | null; onSeek: (s: number) => void }) {
  // enquanto arrasta, a barra mostra onde vai cair (scrub); o pulo só vai no evento 'change' nativo,
  // que o navegador dispara uma vez ao soltar o mouse (mesmo fora da barra) e a cada tecla.
  // (o onChange do React é o 'input', que dispara a cada passo do arrasto)
  // depois do pulo, a barra segura o ponto mandado (sent) até a mesa chegar perto dele ou por 1,5 s:
  // sem isso, a segunda seta seguida partiria do ponto antigo
  const [scrub, setScrub] = useState<number | null>(null)
  const [sent, setSent] = useState<number | null>(null)
  const ref = useRef<HTMLInputElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const seekRef = useRef(onSeek)
  useEffect(() => { seekRef.current = onSeek })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const done = () => {
      const v = +el.value
      seekRef.current(v)
      setSent(v)
      setScrub(null)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setSent(null), 1500)
    }
    el.addEventListener('change', done)
    return () => { el.removeEventListener('change', done); clearTimeout(timer.current) }
  }, [])
  const max = dur ?? 0
  const now = Math.min(time, max)
  const held = sent !== null && Math.abs(now - sent) >= 1 ? sent : null
  const shown = scrub ?? held ?? now
  return (
    <label className="slider music-seek">
      <input ref={ref} type="range" min={0} max={max} step={1} disabled={!dur} aria-label="Ponto da música" value={shown}
        onChange={e => setScrub(+e.target.value)} />
      <b className="music-clock">{fmtTime(shown)} / {fmtTime(dur)}</b>
    </label>
  )
}

// memo: só redesenha quando as props mudam (a mesa redesenha a cada movimento de token)
export default memo(MusicPanel)
