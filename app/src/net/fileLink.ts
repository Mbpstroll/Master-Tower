// Arquivos pela conexão direta (B-47): um canal só deles, ao lado do canal da mesa, na mesma conexão.
// Vai em pedaços pequenos e com pouca coisa na fila, pra não atrasar arrasto, dados e o resto da mesa.
// Os dois lados falam igual: { get } pede; { file } anuncia e os bytes vêm em seguida; { ok } e { no } respondem.
// 'file' que ninguém pediu é um envio (jogador mandando retrato) e só entra se este lado tiver `accept`.
import { fileHash } from '../assets/fileStore'

const CHUNK = 16 * 1024 // o maior pedaço que todo navegador aceita
const READ = 256 * 1024
const HIGH = 128 * 1024, LOW = 32 * 1024
const MAX_QUEUE = 64, MAX_PUTS = 200
export const MAX_FILE = 32 * 1024 * 1024

export class LinkClosed extends Error {}
export class FileRefused extends Error {}

interface Side {
  maxIn: number
  read?: (id: string) => Promise<Blob | null> // o que este lado entrega (null = não tem ou não pode)
  accept?: (blob: Blob) => Promise<boolean> // guarda um arquivo que o outro lado mandou sem ninguém pedir
}
interface Wait<T> { resolve: (v: T) => void; reject: (e: Error) => void; onProgress?: (part: number) => void }
export type FileLink = ReturnType<typeof fileLink>

const isId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v)

export function fileLink(dc: RTCDataChannel, side: Side) {
  dc.binaryType = 'arraybuffer'
  dc.bufferedAmountLowThreshold = LOW
  const gets = new Map<string, Wait<Blob>>(), puts = new Map<string, Wait<void>>()
  const queue: { id: string; blob: Blob }[] = []
  let sending = false, closed = false, asked = 0, received = 0
  let cur: { id: string; size: number; type: string; got: number; parts: ArrayBuffer[] | null } | null = null
  let wake = () => {}

  const opened = dc.readyState === 'open' ? Promise.resolve() : new Promise<void>(r => dc.addEventListener('open', () => r(), { once: true }))
  const say = (m: object) => { if (dc.readyState === 'open') dc.send(JSON.stringify(m)) }

  const close = () => {
    if (closed) return
    closed = true
    wake()
    for (const w of [...gets.values(), ...puts.values()]) w.reject(new LinkClosed())
    gets.clear(); puts.clear(); queue.length = 0
    dc.close()
  }
  dc.addEventListener('close', close)
  dc.addEventListener('bufferedamountlow', () => wake())

  async function pump() {
    if (sending) return
    sending = true
    try {
      while (queue.length && !closed) {
        queue.sort((a, b) => a.blob.size - b.blob.size) // os pequenos primeiro: o mapa não espera a música
        const { id, blob } = queue.shift()!
        say({ t: 'file', id, size: blob.size, type: blob.type })
        for (let i = 0; i < blob.size; i += READ) {
          const buf = await blob.slice(i, i + READ).arrayBuffer()
          for (let k = 0; k < buf.byteLength; k += CHUNK) {
            if (dc.bufferedAmount > HIGH) await new Promise<void>(r => { wake = r })
            if (closed) return
            dc.send(buf.slice(k, k + CHUNK))
          }
        }
      }
    } catch { close() /* leitura ou canal falhou no meio: o outro lado não pode ficar esperando o resto */ }
    finally { sending = false }
  }
  const enqueue = (id: string, blob: Blob) => { queue.push({ id, blob }); void pump() }

  async function onGet(id: string) {
    if (asked + queue.length >= MAX_QUEUE) return say({ t: 'no', id })
    asked++
    const blob = await side.read?.(id).catch(() => null)
    asked--
    if (blob && blob.size) enqueue(id, blob); else say({ t: 'no', id })
  }

  async function onWhole(f: NonNullable<typeof cur>) {
    const blob = f.parts && new Blob(f.parts, { type: f.type })
    const good = !!blob && await fileHash(blob) === f.id
    const w = gets.get(f.id)
    if (w) {
      gets.delete(f.id)
      if (good) w.resolve(blob); else w.reject(new FileRefused())
    } else if (side.accept) say({ t: good && await side.accept(blob).catch(() => false) ? 'ok' : 'no', id: f.id })
  }

  dc.addEventListener('message', e => {
    if (e.data instanceof ArrayBuffer) {
      const f = cur
      if (!f) return
      f.got += e.data.byteLength
      f.parts?.push(e.data)
      gets.get(f.id)?.onProgress?.(Math.min(1, f.got / f.size))
      if (f.got >= f.size) { cur = null; void onWhole(f) }
      return
    }
    let m: Record<string, unknown>
    try { m = JSON.parse(String(e.data)) as Record<string, unknown> } catch { return }
    if (!m || !isId(m.id)) return
    const id = m.id
    if (m.t === 'get') void onGet(id)
    else if (m.t === 'file' && typeof m.size === 'number' && m.size > 0) {
      const wanted = gets.has(id) || (!!side.accept && ++received <= MAX_PUTS)
      // grande demais ou não pedido: conta os bytes e joga fora
      cur = { id, size: m.size, type: String(m.type).slice(0, 100), got: 0, parts: wanted && m.size <= side.maxIn ? [] : null }
    } else if (m.t === 'ok') { puts.get(id)?.resolve(); puts.delete(id) }
    else if (m.t === 'no') { for (const w of [gets.get(id), puts.get(id)]) w?.reject(new FileRefused()); gets.delete(id); puts.delete(id) }
  })

  return {
    close,
    get: (id: string, onProgress: (part: number) => void) => new Promise<Blob>((resolve, reject) => {
      if (closed) return reject(new LinkClosed())
      gets.set(id, { resolve, reject, onProgress })
      void opened.then(() => say({ t: 'get', id }))
    }),
    put: (id: string, blob: Blob) => new Promise<void>((resolve, reject) => {
      if (closed) return reject(new LinkClosed())
      puts.set(id, { resolve, reject })
      void opened.then(() => enqueue(id, blob))
    }),
  }
}
