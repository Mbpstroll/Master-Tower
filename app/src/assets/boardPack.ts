// O arquivo .mesa (B-37): a mesa em JSON e, em seguida, cada arquivo que ela usa, uma vez só.
// Formato: 'MESARPG1' (8 bytes), tamanho do JSON (4 bytes), o JSON, e os arquivos um atrás do outro na ordem de `files`.
// Sem compressão: .glb e JPEG quase não diminuem.
import { z } from 'zod'
import { b64ToBuf } from './loadGlb'
import { uploadGlb } from './claudeSource'
import { fileUrl } from './src'
import { BoardFileSchema, mapFiles, type BoardFile, type FileKind } from '../table/boardFile'
import type { AssetRef } from '../table/types'
import type { Runtime } from '../net/types'

const MAGIC = 'MESARPG1'
const HEAD = MAGIC.length + 4
const BAD = 'Esse arquivo não é uma mesa exportada daqui, ou está incompleto.'

const PackSchema = BoardFileSchema.extend({
  files: z.array(z.object({ id: z.string(), kind: z.enum(['image', 'glb']), size: z.number().int().min(0) })),
})

export async function packBoard(file: BoardFile): Promise<Blob> {
  const used = new Map<string, { src: AssetRef; kind: FileKind; who: string }>()
  mapFiles(file.board, (src, kind, who) => { if (!used.has(src.id)) used.set(src.id, { src, kind, who }); return src })
  const blobs: Blob[] = [], files: { id: string; kind: FileKind; size: number }[] = []
  for (const { src, kind, who } of used.values()) {
    let blob: Blob
    try {
      const res = await fetch(await fileUrl(src.id))
      if (!res.ok) throw new Error()
      blob = src.enc === 'b64' ? new Blob([b64ToBuf(await res.text())]) : await res.blob()
    } catch { throw new Error(`Não achei o arquivo de "${who}". Envie ele de novo, ou tire da mesa, e exporte outra vez.`) }
    blobs.push(blob); files.push({ id: src.id, kind, size: blob.size })
  }
  const json = new TextEncoder().encode(JSON.stringify({ ...file, files }))
  const len = new DataView(new ArrayBuffer(4))
  len.setUint32(0, json.length)
  return new Blob([MAGIC, len.buffer, json, ...blobs], { type: 'application/octet-stream' })
}

// abre e confere tudo antes de guardar qualquer coisa
export async function openPack(pack: Blob): Promise<{ file: BoardFile; blobs: Map<string, { blob: Blob; kind: FileKind }> }> {
  const head = await pack.slice(0, HEAD).arrayBuffer()
  if (head.byteLength < HEAD || new TextDecoder().decode(head.slice(0, MAGIC.length)) !== MAGIC) throw new Error(BAD)
  let at = HEAD + new DataView(head).getUint32(MAGIC.length)
  let raw: unknown
  try { raw = JSON.parse(await pack.slice(HEAD, at).text()) } catch { throw new Error(BAD) }
  const r = PackSchema.safeParse(raw)
  if (!r.success) { console.warn('[mesa] arquivo de mesa recusado', r.error.issues.slice(0, 3)); throw new Error(BAD) }
  const { files, ...file } = r.data
  const blobs = new Map<string, { blob: Blob; kind: FileKind }>()
  for (const f of files) {
    blobs.set(f.id, { kind: f.kind, blob: pack.slice(at, at + f.size, f.kind === 'image' ? 'image/jpeg' : 'model/gltf-binary') })
    at += f.size
  }
  if (at !== pack.size) throw new Error(BAD)
  mapFiles(file.board as BoardFile['board'], (src, kind) => { if (blobs.get(src.id)?.kind !== kind) throw new Error(BAD); return src })
  return { file: file as BoardFile, blobs }
}

// guarda os arquivos neste navegador (ou na página do Claude) e devolve a mesa apontando pra eles
export async function storePack(rt: Runtime, { file, blobs }: Awaited<ReturnType<typeof openPack>>): Promise<BoardFile> {
  const refs = new Map<string, AssetRef>()
  for (const [id, { blob, kind }] of blobs) {
    refs.set(id, kind === 'glb' ? await uploadGlb(rt, new File([blob], 'modelo.glb'))
      : { id: (await rt.assets!.upload(blob, { type: blob.type })).id, enc: 'raw' })
  }
  return { ...file, board: mapFiles(file.board, src => refs.get(src.id)!) }
}
