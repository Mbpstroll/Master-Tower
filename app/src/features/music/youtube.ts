// Player do YouTube (B-04) pela API oficial de iframe. Cada pessoa toca no próprio navegador;
// os controles do YouTube ficam escondidos (quem manda é a mesa), o vídeo fica pequeno e visível.
// Não funciona na página do Claude (ela bloqueia vídeo de outro site): só no Pages e no programa do mestre.
import { BLOCKED, type MusicDevice } from './device'
import { fakeDevice, fakeOn } from './fake'

// tira o id do vídeo de um link do YouTube (watch, youtu.be, shorts, embed, music.youtube) ou do próprio id
export function parseYouTube(text: string): string | null {
  const t = text.trim()
  if (/^[A-Za-z0-9_-]{11}$/.test(t)) return t
  let u: URL
  try { u = new URL(/^https?:\/\//i.test(t) ? t : 'https://' + t) } catch { return null }
  const host = u.hostname.replace(/^(www|m|music)\./, '')
  let id: string | null = null
  if (host === 'youtu.be') id = u.pathname.split('/')[1] ?? null
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = u.searchParams.get('v')
    const m = u.pathname.match(/^\/(shorts|embed|live|v)\/([^/?#]+)/)
    if (!id && m) id = m[2]
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null
}

// ---- API do YouTube (carregada uma vez só, na primeira música) ----
interface YTPlayer {
  playVideo(): void; pauseVideo(): void; seekTo(s: number, allow: boolean): void
  getCurrentTime(): number; getDuration(): number; getPlayerState(): number
  setVolume(v: number): void; getVideoData?(): { title?: string }; destroy(): void
}
interface YTApi { Player: new (el: HTMLElement, opts: unknown) => YTPlayer }
declare global { interface Window { YT?: YTApi; onYouTubeIframeAPIReady?: () => void } }

let apiP: Promise<YTApi> | null = null
function loadApi(): Promise<YTApi> {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  apiP ||= new Promise<YTApi>((res, rej) => {
    const prev = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => { prev?.(); if (window.YT) res(window.YT) }
    const sc = document.createElement('script')
    sc.src = 'https://www.youtube.com/iframe_api'
    sc.onerror = () => { apiP = null; rej(new Error('api')) }
    document.head.appendChild(sc)
    setTimeout(() => { if (!window.YT?.Player) { apiP = null; rej(new Error('api')) } }, 15000)
  })
  return apiP
}

const PLAYING = 1, BUFFERING = 3
const ERRORS: Record<number, string> = {
  2: 'Link do YouTube inválido.',
  100: 'Esse vídeo não existe mais ou é privado.',
  101: 'O dono desse vídeo não deixa tocar fora do YouTube.',
  150: 'O dono desse vídeo não deixa tocar fora do YouTube.',
}

// host: onde o vídeo pequeno aparece (a seção Música do painel)
export function ytDevice(id: string, host: HTMLElement): MusicDevice {
  if (fakeOn()) return fakeDevice('yt:' + id, host)
  const el = document.createElement('div')
  host.replaceChildren(el)
  let p: YTPlayer | null = null, ready = false, err: string | null = null, state = -1, vol = 1, dead = false
  let cb = () => {}
  loadApi().then(YT => {
    if (dead) return
    p = new YT.Player(el, {
      videoId: id, width: 200, height: 113,
      playerVars: { playsinline: 1, controls: 0, disablekb: 1, rel: 0, fs: 0, iv_load_policy: 3 },
      events: {
        onReady: () => { ready = true; p?.setVolume(Math.round(vol * 100)); cb() },
        onStateChange: (e: { data: number }) => { state = e.data; cb() },
        onError: (e: { data: number }) => { err = ERRORS[e.data] ?? 'O YouTube não conseguiu tocar esse vídeo.'; cb() },
      },
    })
  }).catch(() => { err = 'Não consegui carregar o YouTube.'; cb() })
  return {
    ready: () => ready && !err && (p?.getDuration() ?? 0) > 0,
    failed: () => err,
    play: () => {
      if (!p) return Promise.reject(new Error('loading'))
      p.playVideo()
      // o YouTube não avisa quando o navegador barra o som: se não começar em 2,5 s, foi barrado
      return new Promise((res, rej) => {
        const t0 = Date.now()
        const chk = () => {
          const st = p?.getPlayerState() ?? -1
          if (st === PLAYING || st === BUFFERING) return res()
          if (dead || Date.now() - t0 > 2500) return rej(new Error(BLOCKED))
          setTimeout(chk, 150)
        }
        chk()
      })
    },
    pause: () => p?.pauseVideo(),
    seek: s => p?.seekTo(s, true),
    time: () => p?.getCurrentTime() ?? 0,
    duration: () => { const d = p?.getDuration() ?? 0; return d > 0 ? d : null },
    playing: () => state === PLAYING || state === BUFFERING,
    setVolume: v => { vol = v; if (ready) p?.setVolume(Math.round(v * 100)) },
    title: () => p?.getVideoData?.()?.title || null,
    onChange: fn => { cb = fn },
    destroy: () => { dead = true; try { p?.destroy() } catch { /* já foi */ } host.replaceChildren() },
  }
}
