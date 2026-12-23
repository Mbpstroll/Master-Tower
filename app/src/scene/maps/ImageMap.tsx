// Mapa a partir de uma imagem: vira o chão, do tamanho em quadrados que o mestre escolheu (table/mapSize.ts)
import { useEffect, useState } from 'react'
import * as THREE from 'three'
import { MissingFile, useFileUrl } from '../../assets/src'
import { MAP_CELLS, mapCells, mapCenter } from '../../table/mapSize'
import type { MapState } from '../../table/types'

export default function ImageMap({ map, onReady, onError }: { map: Extract<MapState, { kind: 'image' }>; onReady?: () => void; onError: (e: unknown) => void }) {
  const { url, failed } = useFileUrl(map.src.id)
  useEffect(() => { if (failed) onError(new MissingFile()) }, [failed, onError])
  const [tex, setTex] = useState<THREE.Texture | null>(null)
  useEffect(() => { if (tex) onReady?.() }, [tex, onReady])
  useEffect(() => {
    if (!url) return
    const t = new THREE.TextureLoader().load(url, tt => setTex(tt), undefined, () => onError(new MissingFile()))
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return () => t.dispose()
  }, [url, onError])
  if (!tex) return null
  const cells = mapCells(map), c = mapCenter(cells)
  let size: [number, number] = [cells.cols, cells.rows]
  if (!map.px) { // mesa salva antes do B-63
    const { width: w, height: h } = tex.image as HTMLImageElement
    const k = MAP_CELLS / Math.max(w, h)
    size = [w * k, h * k]
  }
  return (
    <mesh position={[c.x, 0, c.z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={size} />
      <meshStandardMaterial map={tex} roughness={0.95} />
    </mesh>
  )
}
