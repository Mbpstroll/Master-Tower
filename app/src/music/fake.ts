// Player falso pros testes (B-04): o ambiente de testes não abre o YouTube. Faz o mesmo papel do player
// de verdade: demora pra carregar, toca pelo relógio da página, para no fim e pode ser barrado pelo
// navegador até o primeiro clique. Ligado só quando o teste define globalThis.__mesaMusicFake.
import { BLOCKED, type MusicDevice } from './device'

interface FakeCfg { dur?: number; loadMs?: number; block?: boolean }
const cfg = (): FakeCfg | null => (globalThis as unknown as { __mesaMusicFake?: FakeCfg }).__mesaMusicFake ?? null
export const fakeOn = () => !!cfg()

export function fakeDevice(key: string, host: HTMLElement | null): MusicDevice {
  const c = cfg() ?? {}, dur = c.dur ?? 120
  let ready = false, playing = false, base = 0, since = 0, dead = false, cb = () => {}
  const now = () => performance.now() / 1000
  let clicked = false
  const onDown = () => { clicked = true }
  if (c.block) window.addEventListener('pointerdown', onDown, true)
  const time = () => Math.min(dur, base + (playing ? now() - since : 0))
  if (host) { const el = document.createElement('div'); el.className = 'yt-fake'; el.textContent = 'Faixa de teste ' + key; host.replaceChildren(el) }
  setTimeout(() => { if (!dead) { ready = true; cb() } }, c.loadMs ?? 300)
  // fim da faixa: para sozinho, como o player de verdade
  const tick = setInterval(() => { if (playing && time() >= dur) { base = dur; playing = false; cb() } }, 100)
  return {
    ready: () => ready,
    failed: () => null,
    play: () => {
      // barrado até um clique depois que a música apareceu (como quem entra na mesa com música já tocando)
      if (c.block && !clicked) return Promise.reject(new Error(BLOCKED))
      if (!playing) { since = now(); playing = true; cb() }
      return Promise.resolve()
    },
    pause: () => { if (playing) { base = time(); playing = false; cb() } },
    seek: s => { base = Math.max(0, Math.min(dur, s)); since = now() },
    time,
    duration: () => (ready ? dur : null),
    playing: () => playing,
    setVolume: () => {},
    title: () => (ready ? 'Faixa de teste' : null),
    onChange: fn => { cb = fn },
    destroy: () => { dead = true; clearInterval(tick); window.removeEventListener('pointerdown', onDown, true); host?.replaceChildren() },
  }
}
