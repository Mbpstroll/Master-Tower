// Do id de um arquivo no estado da mesa ({ id, enc }, tipo AssetRef em table/types.ts) até um endereço que a tela abre.
// O id é um asset da página do Claude, uma blob: URL (modo entre abas) ou o SHA-256 do arquivo (conexão direta:
// aí ele sai deste navegador ou vem do mestre, por getFile). Quem usa arquivo passa por aqui e não sabe de onde ele veio.
import { useEffect, useState, useSyncExternalStore } from 'react'

type GetFile = (id: string, onProgress: (part: number) => void) => Promise<Blob>
let getFile: GetFile | null = null
export const setFileSource = (get: GetFile | null) => { getFile = get }

export class MissingFile extends Error {
  constructor() { super('Não achei um arquivo desta mesa. O mestre precisa enviar ele de novo.') }
}

// ---- quanto já chegou de cada arquivo que está vindo pela rede (em %, 0 a 100) ----
const progress = new Map<string, number>()
const watchers = new Set<() => void>()
const setProgress = (id: string, v: number | null) => {
  if ((progress.get(id) ?? null) === v) return
  if (v === null) progress.delete(id); else progress.set(id, v)
  watchers.forEach(f => f())
}
const watch = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f) } }
export const useFileProgress = (id: string | null): number | null =>
  useSyncExternalStore(watch, () => (id ? progress.get(id) ?? null : null))

const urls = new Map<string, Promise<string>>()
export function fileUrl(id: string): Promise<string> {
  if (id.startsWith('blob:')) return Promise.resolve(id)
  if (!getFile) return Promise.resolve('/_blob/' + id)
  let u = urls.get(id)
  if (!u) {
    u = getFile(id, part => setProgress(id, Math.floor(part * 100)))
      .then(b => URL.createObjectURL(b), () => { urls.delete(id); throw new MissingFile() })
      .finally(() => setProgress(id, null))
    urls.set(id, u)
  }
  return u
}

export function useFileUrl(id: string | null | undefined): { url: string | null; failed: boolean } {
  const [st, setSt] = useState<{ id: string; url: string | null; failed: boolean } | null>(null)
  useEffect(() => {
    if (!id) return
    let alive = true
    fileUrl(id).then(url => { if (alive) setSt({ id, url, failed: false }) }, () => { if (alive) setSt({ id, url: null, failed: true }) })
    return () => { alive = false }
  }, [id])
  return id && st?.id === id ? st : { url: null, failed: false } // resposta de um id antigo não vale
}
