// Fonte de arquivos da versão de teste: envia pro armazenamento da página no Claude.
// Vai ser trocada pela pasta local do mestre no programa instalado (folderSource.ts).
import type { AssetRef } from '../table/types'
import type { Runtime } from '../net/types'

const MAX_GLB = 14 * 1024 * 1024

const uploads = (rt: Runtime) => {
  if (!rt.assets) throw new Error('Seu acesso a esta página não permite enviar arquivos.')
  return rt.assets
}

// GLB não é um tipo aceito pelos uploads da página, então vai como texto base64
export async function uploadGlb(rt: Runtime, file: File): Promise<AssetRef> {
  if (file.size > MAX_GLB) throw new Error('O arquivo .glb passa de 14 MB. Reduza as texturas e tente de novo.')
  if (rt.mode === 'local') { const r = await uploads(rt).upload(file); return { id: r.id, enc: 'raw' } }
  const b64 = bufToB64(await file.arrayBuffer())
  const r = await uploads(rt).upload(new Blob([b64], { type: 'text/plain' }), { type: 'text/plain' })
  return { id: r.id, enc: 'b64' }
}

// Música do mestre (B-04): como o .glb, vai como texto base64 (a página não aceita qualquer tipo de arquivo)
const MAX_AUDIO = 14 * 1024 * 1024
export async function uploadAudio(rt: Runtime, file: File): Promise<AssetRef> {
  if (file.size > MAX_AUDIO) throw new Error('O arquivo de áudio passa de 14 MB. Use um .mp3 ou .ogg menor.')
  if (rt.mode === 'local') { const r = await uploads(rt).upload(file); return { id: r.id, enc: 'raw' } }
  const b64 = bufToB64(await file.arrayBuffer())
  const r = await uploads(rt).upload(new Blob([b64], { type: 'text/plain' }), { type: 'text/plain' })
  return { id: r.id, enc: 'b64' }
}

// Imagem de mapa: reduz pra no máximo 4096px
export async function uploadMapImage(rt: Runtime, file: File): Promise<AssetRef> {
  const blob = await resizeImage(file, 4096, 4096, file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.9, false)
  const r = await uploads(rt).upload(blob, { type: blob.type })
  return { id: r.id, enc: 'raw' }
}

// Retrato do token: recorta e reduz pra 256x336
export async function uploadPortrait(rt: Runtime, file: File): Promise<string> {
  const blob = await resizeImage(file, 256, 336, 'image/jpeg', 0.88, true)
  const r = await uploads(rt).upload(blob, { type: 'image/jpeg' })
  return r.id
}

async function resizeImage(file: File, maxW: number, maxH: number, type: string, q: number, cover: boolean): Promise<Blob> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Imagem inválida')); i.src = url })
    let w: number, h: number, sx = 0, sy = 0, sw = img.width, sh = img.height
    if (cover) {
      w = maxW; h = maxH
      const k = Math.max(w / img.width, h / img.height)
      sw = w / k; sh = h / k; sx = (img.width - sw) / 2; sy = (img.height - sh) / 2
    } else {
      const k = Math.min(1, maxW / img.width, maxH / img.height)
      w = Math.round(img.width * k); h = Math.round(img.height * k)
    }
    const c = document.createElement('canvas')
    c.width = w; c.height = h
    c.getContext('2d')!.drawImage(img, sx, sy, sw, sh, 0, 0, w, h)
    return await new Promise<Blob>((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('Imagem inválida'))), type, q))
  } finally { URL.revokeObjectURL(url) }
}

function bufToB64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}
