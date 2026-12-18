// Arquivo de áudio do mestre (B-04), tocado por um elemento <audio> fora da tela.
import { BLOCKED, type MusicDevice } from './device'
import { audioUrl } from '../../assets/loadAudio'
import type { AssetRef } from '../../table/types'

export function fileDevice(src: AssetRef): MusicDevice {
  const el = new Audio()
  el.preload = 'auto'
  let err: string | null = null, ready = false, dead = false, cb = () => {}
  audioUrl(src).then(u => { if (!dead) el.src = u }, () => { err = 'Não achei o arquivo dessa música.'; cb() })
  el.addEventListener('loadedmetadata', () => { ready = true; cb() })
  for (const ev of ['play', 'pause', 'ended']) el.addEventListener(ev, () => cb())
  el.addEventListener('error', () => { if (!dead) { err = 'Não consegui tocar esse arquivo de áudio.'; cb() } })
  return {
    ready: () => ready && !err,
    failed: () => err,
    play: () => el.play().catch((e: unknown) => {
      throw new Error(e instanceof DOMException && e.name === 'NotAllowedError' ? BLOCKED : 'play')
    }),
    pause: () => el.pause(),
    seek: s => { el.currentTime = s },
    time: () => el.currentTime,
    duration: () => (Number.isFinite(el.duration) && el.duration > 0 ? el.duration : null),
    playing: () => !el.paused && !el.ended,
    setVolume: v => { el.volume = Math.max(0, Math.min(1, v)) },
    title: () => null,
    onChange: fn => { cb = fn },
    destroy: () => { dead = true; el.pause(); el.removeAttribute('src'); el.load() },
  }
}
