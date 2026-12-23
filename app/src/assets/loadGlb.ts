// Carrega arquivos .glb a partir de uma referência { id, enc }, com cache.
import { useEffect, useState } from 'react'
import type { Object3D } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { fileUrl } from './src'
import type { AssetRef } from '../table/types'

export function b64ToBuf(b64: string): ArrayBuffer {
  const bin = atob(b64.trim())
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out.buffer
}

const glbCache = new Map<string, Promise<Object3D>>()
function loadGlb(src: AssetRef): Promise<Object3D> {
  const key = src.id
  if (!glbCache.has(key)) {
    const p = (async () => {
      const res = await fetch(await fileUrl(src.id))
      if (!res.ok) throw new Error('Arquivo 3D não encontrado')
      const buf = src.enc === 'b64' ? b64ToBuf(await res.text()) : await res.arrayBuffer()
      const gltf = await new GLTFLoader().parseAsync(buf, '')
      return gltf.scene
    })()
    p.catch(() => glbCache.delete(key))
    glbCache.set(key, p)
  }
  return glbCache.get(key)!
}

export function useGlb(src: AssetRef | undefined): { scene: Object3D | null; error: unknown } {
  const [st, setSt] = useState<{ scene: Object3D | null; error: unknown }>({ scene: null, error: null })
  const id = src?.id, enc = src?.enc
  useEffect(() => {
    if (!id) return
    let alive = true
    setSt({ scene: null, error: null })
    loadGlb({ id, enc: enc ?? 'raw' }).then(scene => alive && setSt({ scene, error: null }), error => alive && setSt({ scene: null, error }))
    return () => { alive = false }
  }, [id, enc])
  return st
}
