// Mapa a partir de uma imagem: vira o chão, com 24 unidades no lado maior
import { useEffect, useState } from 'react'
import * as THREE from 'three'
import { srcUrl } from '../../assets/src'
import type { AssetRef } from '../../table/types'

export default function ImageMap({ src, onReady }: { src: AssetRef; onReady?: () => void }) {
  const url = srcUrl(src?.id)
  const [tex, setTex] = useState<THREE.Texture | null>(null)
  useEffect(() => { if (tex) onReady?.() }, [tex, onReady])
  useEffect(() => {
    if (!url) return
    const t = new THREE.TextureLoader().load(url, tt => setTex(tt))
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return () => t.dispose()
  }, [url])
  if (!tex) return null
  const { width: w, height: h } = tex.image as HTMLImageElement
  const k = 24 / Math.max(w, h)
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[w * k, h * k]} />
      <meshStandardMaterial map={tex} roughness={0.95} />
    </mesh>
  )
}
