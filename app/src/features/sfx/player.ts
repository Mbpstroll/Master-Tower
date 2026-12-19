// Toca os efeitos do catálogo com o Web Audio do navegador. Cada arquivo é baixado uma vez.
// Volume por grupo, lembrado em 'mesa-sfx-vol'. O navegador barra som antes do primeiro clique:
// o contexto destrava no primeiro clique ou tecla, e o que tocaria antes disso só não toca.
import { GROUPS, SFX, type SfxDef, type SfxGroup, type SfxName } from './catalog'
import { store } from '../../ui/storage'

type Volumes = Record<SfxGroup, number>

function readVolumes(): Volumes {
  const v = Object.fromEntries(GROUPS.map(g => [g.id, g.def])) as Volumes
  try {
    const saved: unknown = JSON.parse(store.get('mesa-sfx-vol') ?? '{}')
    if (saved && typeof saved === 'object') {
      for (const g of GROUPS) {
        const x = (saved as Record<string, unknown>)[g.id]
        if (typeof x === 'number' && x >= 0 && x <= 1) v[g.id] = x
      }
    }
  } catch { /* preferência estragada: fica o padrão */ }
  return v
}

let volumes = readVolumes()
const listeners = new Set<() => void>()
export const sfxVolumes = {
  get: () => volumes,
  subscribe: (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } },
  set(g: SfxGroup, x: number) {
    volumes = { ...volumes, [g]: Math.min(1, Math.max(0, x)) }
    store.set('mesa-sfx-vol', JSON.stringify(volumes))
    listeners.forEach(fn => fn())
  },
}

// contador pros testes: o que tocaria (com volume do grupo acima de zero), mesmo sem placa de som
const debug = ((globalThis as { __mesaSfx?: { played: string[] } }).__mesaSfx ??= { played: [] })

let ctx: AudioContext | null = null
const buffers = new Map<string, Promise<AudioBuffer | null>>()
const lastAt = new Map<string, number>() // por som e por grupo

function context(): AudioContext | null {
  if (!ctx && typeof AudioContext !== 'undefined') {
    ctx = new AudioContext()
    const unlock = () => { void ctx?.resume() }
    addEventListener('pointerdown', unlock, true)
    addEventListener('keydown', unlock, true)
  }
  return ctx
}

function load(c: AudioContext, file: string): Promise<AudioBuffer | null> {
  let p = buffers.get(file)
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}sfx/${file}`)
      .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then(b => c.decodeAudioData(b))
      .catch(() => null) // arquivo faltando ou estragado: fica sem esse som, a mesa segue
    buffers.set(file, p)
  }
  return p
}

// opts: volume e tom a mais pra essa vez (a batida do dado usa a força e o tipo do dado)
export function sfx(name: SfxName, opts: { vol?: number; rate?: number } = {}): void {
  const def: SfxDef = SFX[name]
  const vol = volumes[def.group] * (def.vol ?? 1) * (opts.vol ?? 1)
  if (vol <= 0) return
  const now = performance.now()
  if (now - (lastAt.get(name) ?? -1e9) < (def.gap ?? 80)) return
  if (def.quiet && now - (lastAt.get(def.group) ?? -1e9) < 120) return
  lastAt.set(name, now)
  lastAt.set(def.group, now)
  debug.played.push(name)
  if (debug.played.length > 200) debug.played.splice(0, 100)

  const c = context()
  if (!c) return
  // antes do primeiro clique na página o navegador barra: o som é perdido em vez de tocar atrasado depois
  if (c.state !== 'running' && navigator.userActivation?.hasBeenActive === false) return
  const files = [def.file, ...(def.variants ?? [])]
  void Promise.all([load(c, files[Math.floor(Math.random() * files.length)]), c.state === 'running' ? null : c.resume()]).then(([buf]) => {
    if (!buf) return
    const src = c.createBufferSource(), gain = c.createGain()
    src.buffer = buf
    src.playbackRate.value = (opts.rate ?? 1) * (1 + (Math.random() * 2 - 1) * (def.pitch ?? 0))
    gain.gain.value = vol
    src.connect(gain).connect(c.destination)
    src.start()
  })
}
