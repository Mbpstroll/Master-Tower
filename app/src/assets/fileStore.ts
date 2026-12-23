// Arquivos da mesa guardados neste navegador (IndexedDB), na conexão direta (B-47).
// O id é o SHA-256 do conteúdo: o mesmo arquivo entra uma vez só, e quem recebe confere se chegou inteiro.
// No programa do mestre (B-05), o lado dele passa a ler da pasta local; o do jogador continua assim.
// shortcut: nada é apagado sozinho, o navegador é que limpa se faltar espaço; ver junto do B-08
const STORE = 'files'
const mem = new Map<string, Blob>() // reserva se o navegador não deixar guardar (janela anônima, disco cheio)
let opening: Promise<IDBDatabase> | null = null

function openDb(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open('mesa-files', 1)
    r.onupgradeneeded = () => { r.result.createObjectStore(STORE) }
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
  opening.catch(() => { opening = null })
  return opening
}

export async function fileHash(blob: Blob): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))
  return Array.from(h, b => b.toString(16).padStart(2, '0')).join('')
}

export async function loadFile(id: string): Promise<Blob | null> {
  const m = mem.get(id)
  if (m) return m
  try {
    const db = await openDb()
    return await new Promise<Blob | null>((resolve, reject) => {
      const r = db.transaction(STORE).objectStore(STORE).get(id)
      r.onsuccess = () => resolve(r.result instanceof Blob ? r.result : null)
      r.onerror = () => reject(r.error)
    })
  } catch { return null }
}

export async function saveFile(blob: Blob): Promise<string> {
  const id = await fileHash(blob)
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put(blob, id)
      tx.oncomplete = () => resolve()
      tx.onerror = tx.onabort = () => reject(tx.error)
    })
  } catch { mem.set(id, blob) }
  return id
}
