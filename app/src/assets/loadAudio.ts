// Endereço tocável de um arquivo de áudio { id, enc } (B-04), com cache.
// Na página do Claude o áudio vai como texto base64 (como o .glb): aqui ele volta a ser arquivo.
import { srcUrl } from './src'
import { b64ToBuf } from './loadGlb'
import type { AssetRef } from '../table/types'

const cache = new Map<string, Promise<string>>()
export function audioUrl(src: AssetRef): Promise<string> {
  if (src.enc === 'raw') return Promise.resolve(srcUrl(src.id)!)
  if (!cache.has(src.id)) {
    const p = (async () => {
      const res = await fetch(srcUrl(src.id)!)
      if (!res.ok) throw new Error('Áudio não encontrado')
      return URL.createObjectURL(new Blob([b64ToBuf(await res.text())]))
    })()
    p.catch(() => cache.delete(src.id))
    cache.set(src.id, p)
  }
  return cache.get(src.id)!
}
