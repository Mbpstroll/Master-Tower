// Onde a música deveria estar agora (B-04). Puro: recebe a música da mesa, a hora do mestre e a duração
// que o player daqui descobriu (null enquanto não sabe).
import type { Music, MusicSrc } from '../../table/types'

export interface MusicTarget {
  pos: number // segundo da faixa
  playing: boolean
  ended: boolean // acabou e não está repetindo
}

export function musicTarget(m: Music, hostNow: number, dur: number | null): MusicTarget {
  const raw = m.pos + (m.playing ? Math.max(0, hostNow - m.at) / 1000 : 0)
  if (dur && dur > 0) {
    if (m.loop) return { pos: raw % dur, playing: m.playing, ended: false }
    if (raw >= dur - 0.25) return { pos: dur, playing: false, ended: true }
  }
  return { pos: raw, playing: m.playing, ended: false }
}

// identifica a faixa (trocar de faixa = outra chave)
export const srcKey = (s: MusicSrc) => (s.kind === 'yt' ? 'yt:' + s.id : 'file:' + s.src.id)

// 83 -> "1:23"; 3723 -> "1:02:03"
export function fmtTime(s: number | null | undefined): string {
  if (s === null || s === undefined || !Number.isFinite(s)) return '–:––'
  const t = Math.max(0, Math.floor(s)), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = t % 60
  return (h ? `${h}:${String(m).padStart(2, '0')}` : String(m)) + ':' + String(x).padStart(2, '0')
}
