// Escolhe qual mapa desenhar a partir de state.map
import { memo } from 'react'
import PlaceholderMap from './PlaceholderMap'
import ImageMap from './ImageMap'
import GlbObject from '../GlbObject'
import type { MapState } from '../../table/types'

interface Props {
  map: MapState
  onError: (e: unknown) => void
  onReady: () => void
}

function MapView({ map, onError, onReady }: Props) {
  if (map.kind === 'image') return <ImageMap src={map.src} onReady={onReady} />
  if (map.kind === 'glb') return <group scale={map.scale || 1}><GlbObject src={map.src} fit={24} onReady={onReady} onError={onError} /></group>
  return <PlaceholderMap onReady={onReady} />
}

// memo: só redesenha quando as props mudam (a mesa redesenha a cada movimento de token)
export default memo(MapView)
