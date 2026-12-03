// Fonte de arquivos da versão de teste: envia pro armazenamento da página no Claude.
// Vai ser trocada pela pasta local do mestre no programa instalado (folderSource.js).

const MAX_GLB = 14 * 1024 * 1024

// GLB não é um tipo aceito pelos uploads da página, então vai como texto base64
export async function uploadGlb(rt, file) {
  if (file.size > MAX_GLB) throw new Error('O arquivo .glb passa de 14 MB. Reduza as texturas e tente de novo.')
  if (rt.mode === 'local') { const r = await rt.assets.upload(file); return { id: r.id, enc: 'raw' } }
  const b64 = bufToB64(await file.arrayBuffer())
  const r = await rt.assets.upload(new Blob([b64], { type: 'text/plain' }), { type: 'text/plain' })
  return { id: r.id, enc: 'b64' }
}

// Imagem de mapa: reduz pra no máximo 4096px
export async function uploadMapImage(rt, file) {
  const blob = await resizeImage(file, 4096, 4096, file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.9, false)
  const r = await rt.assets.upload(blob, { type: blob.type })
  return { id: r.id, enc: 'raw' }
}

// Retrato do token: recorta e reduz pra 256x336
export async function uploadPortrait(rt, file) {
  const blob = await resizeImage(file, 256, 336, 'image/jpeg', 0.88, true)
  const r = await rt.assets.upload(blob, { type: 'image/jpeg' })
  return r.id
}

async function resizeImage(file, maxW, maxH, type, q, cover) {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Imagem inválida')); i.src = url })
    let w, h, sx = 0, sy = 0, sw = img.width, sh = img.height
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
    c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, w, h)
    return await new Promise(res => c.toBlob(res, type, q))
  } finally { URL.revokeObjectURL(url) }
}

function bufToB64(buf) {
  const bytes = new Uint8Array(buf)
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000))
  return btoa(s)
}
