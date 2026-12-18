// Toca a música da mesa neste navegador e mantém ela no ponto certo (B-04).
// A cada meio segundo compara onde o player está com onde a faixa deveria estar (music/sync.ts,
// pela hora do mestre) e corrige: pula se estiver mais de 1 s fora, toca ou pausa conforme a mesa.
// Volume e mudo são só daqui (lembrados no navegador), não vão pela rede.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BLOCKED, type MusicDevice } from './device'
import { parseYouTube, ytDevice } from './youtube'
import { fileDevice } from './file'
import { musicTarget, srcKey, type MusicTarget } from './sync'
import type { Action, Music, MusicOp } from '../../table/types'
import { useStable } from '../../ui/useStable'
import type { MusicStatus, MusicView } from './view'
import { store } from '../../ui/storage'

const DRIFT = 1 // segundos fora antes de pular pro ponto certo

interface Opts {
  canYouTube: boolean // a página do Claude não deixa tocar YouTube
  fileReachable: boolean // conexão direta: o arquivo do mestre só existe no computador dele (B-47)
}

interface Snap { key: string | null; ready: boolean; failed: string | null; playing: boolean; time: number; dur: number | null; title: string | null }
const EMPTY: Snap = { key: null, ready: false, failed: null, playing: false, time: 0, dur: null, title: null }

export function useMusic(music: Music | null, hostNow: () => number, { canYouTube, fileReachable }: Opts): MusicView {
  const [slot, setSlot] = useState<HTMLDivElement | null>(null) // onde o vídeo pequeno do YouTube aparece
  const dev = useRef<{ key: string; d: MusicDevice } | null>(null)
  const musicRef = useRef(music)
  const [snap, setSnap] = useState<Snap>(EMPTY) // retrato do player pra tela (atualizado pelos avisos dele e de meio em meio segundo)
  const [blocked, setBlocked] = useState(false)
  const blockedRef = useRef(false)
  const asking = useRef(false) // já pedi pra tocar e estou esperando a resposta
  const [vol, setVolState] = useState(() => Math.max(0, Math.min(100, Number(store.get('mesa-music-vol') ?? '70') || 0)))
  const [muted, setMutedState] = useState(() => store.get('mesa-music-mute') === '1')
  const level = useRef(0)

  const setBlock = useCallback((b: boolean) => { blockedRef.current = b; setBlocked(b) }, [])

  // tenta tocar; se o navegador barrar, espera um clique em qualquer lugar da página
  const tryPlay = useCallback((d: MusicDevice) => {
    if (asking.current) return
    asking.current = true
    d.play().then(() => setBlock(false), (e: unknown) => { if (e instanceof Error && e.message === BLOCKED) setBlock(true) })
      .finally(() => { asking.current = false })
  }, [setBlock])

  // corrige o player pra ficar como a mesa manda
  const fix = useCallback((m: Music | null, d: MusicDevice) => {
    if (!m || !d.ready()) return
    const t = musicTarget(m, hostNow(), d.duration())
    if (!t.playing) {
      if (d.playing()) d.pause()
      if (Math.abs(d.time() - t.pos) > 0.1) d.seek(t.pos) // parada: fica exatamente no ponto da mesa
      if (blockedRef.current) setBlock(false)
      return
    }
    if (!d.playing()) {
      // vai começar (ou voltar) a tocar: entra exatamente no ponto certo
      if (blockedRef.current) return
      if (Math.abs(d.time() - t.pos) > 0.1) d.seek(t.pos)
      tryPlay(d)
      return
    }
    if (Math.abs(d.time() - t.pos) > DRIFT) d.seek(t.pos)
  }, [hostNow, tryPlay, setBlock])

  const resync = useCallback(() => {
    const cur = dev.current
    if (!cur) { setSnap(s => (s.key ? EMPTY : s)); return }
    const d = cur.d
    fix(musicRef.current, d)
    // retrato depois da correção: a tela mostra onde o player ficou
    setSnap({ key: cur.key, ready: d.ready(), failed: d.failed(), playing: d.playing(), time: d.time(), dur: d.duration(), title: d.title() })
  }, [fix])

  useEffect(() => { musicRef.current = music })
  useEffect(() => { level.current = muted ? 0 : vol / 100; dev.current?.d.setVolume(level.current) }, [vol, muted])

  // troca de faixa: desmonta o player antigo e monta o novo
  const key = music ? srcKey(music.src) : null
  const kind = music?.src.kind
  const usable = !!music && (kind === 'yt' ? canYouTube && !!slot : fileReachable)
  useEffect(() => {
    const m = musicRef.current
    if (!key || !m || !usable) return
    const d = m.src.kind === 'yt' ? ytDevice(m.src.id, slot!) : fileDevice(m.src.src)
    dev.current = { key, d }
    d.setVolume(level.current)
    d.onChange(resync)
    return () => { d.destroy(); if (dev.current?.d === d) dev.current = null; blockedRef.current = false }
  }, [key, usable, slot, resync])

  // a mesa mudou (tocar, pausar, pular, repetir): corrige na hora; e confere de meio em meio segundo
  useEffect(() => { const t = setTimeout(resync, 0); return () => clearTimeout(t) }, [music?.playing, music?.pos, music?.at, music?.loop, key, resync])
  useEffect(() => {
    const t = setInterval(resync, 500)
    return () => clearInterval(t)
  }, [resync])

  // som barrado: qualquer clique na página já libera
  useEffect(() => {
    if (!blocked) return
    const go = () => { const d = dev.current?.d; if (d) { setBlock(false); tryPlay(d) } }
    window.addEventListener('pointerdown', go, true)
    return () => window.removeEventListener('pointerdown', go, true)
  }, [blocked, tryPlay, setBlock])

  const setVol = useCallback((v: number) => { setVolState(v); store.set('mesa-music-vol', String(v)) }, [])
  const setMuted = useCallback((v: boolean) => { setMutedState(v); store.set('mesa-music-mute', v ? '1' : '0') }, [])
  const unlock = useCallback(() => { const d = dev.current?.d; if (d) { setBlock(false); tryPlay(d) } }, [tryPlay, setBlock])

  // o que a tela mostra (só do retrato: o player em si fica fora do desenho da tela).
  // Guardado entre um desenho e outro: a mesa redesenha a cada movimento de token e o painel da música não precisa
  const s = snap.key === key && usable ? snap : EMPTY
  return useMemo(() => {
    const target: MusicTarget | null = music ? musicTarget(music, hostNow(), s.dur) : null
    const failed = !music ? null
      : kind === 'yt' && !canYouTube ? 'O YouTube não toca na página do Claude. Use o link do Pages.'
      : kind === 'file' && !fileReachable ? 'O arquivo do mestre ainda não chega na conexão direta: só ele ouve (B-47).'
      : s.failed
    const status: MusicStatus = !music ? 'none' : failed ? 'error' : !s.ready ? 'loading'
      : blocked ? 'blocked' : target?.ended ? 'ended' : s.playing ? 'playing' : music.playing ? 'loading' : 'paused'
    return {
      slotRef: setSlot, status, failed, blocked: blocked && !failed, unlock,
      time: s.ready ? s.time : target?.pos ?? 0, dur: s.dur, target, title: s.title,
      vol, setVol, muted, setMuted,
    }
  }, [music, hostNow, s, kind, canYouTube, fileReachable, blocked, unlock, vol, setVol, muted, setMuted])
}


// Botões da música: cada um vira um pedido 'music' que leva o ponto atual da faixa.
// Funções estáveis (useStable), pra o painel com memo não redesenhar a cada movimento de token
export function useMusicControls(music: Music | null, mv: MusicView, dispatch: (a: Action) => void) {
  const at = () => mv.target?.pos ?? 0
  const send = useStable((m: MusicOp) => dispatch({ type: 'music', m }))
  const handlers = {
    onLink: useStable((text: string) => { const id = parseYouTube(text); if (id) send({ op: 'set', src: { kind: 'yt', id }, name: 'youtu.be/' + id }); return !!id }),
    onPlay: useStable(() => send({ op: 'play', pos: mv.status === 'ended' ? 0 : at() })),
    onPause: useStable(() => send({ op: 'pause', pos: at() })),
    onSeek: useStable((s: number) => send({ op: 'seek', pos: s })),
    onLoop: useStable((on: boolean) => send({ op: 'loop', on, pos: at() })),
    onStop: useStable(() => send({ op: 'stop' })),
  }
  // o que aparece no topo da mesa (só muda quando o que se vê muda)
  const show = !!music && mv.status !== 'ended' && mv.status !== 'none'
  const title = mv.title || music?.name || '', by = music?.by ?? ''
  const top = useMemo(() => (show ? { title, by, blocked: mv.blocked, unlock: mv.unlock } : null), [show, title, by, mv.blocked, mv.unlock])
  return { send, handlers, top }
}
