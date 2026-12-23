// Aviso no meio da tela enquanto o mapa ainda está vindo do computador do mestre (B-47)
import { useFileProgress } from '../assets/src'
import type { MapState } from '../table/types'

export default function MapProgress({ map }: { map: MapState }) {
  const p = useFileProgress(map.kind === 'placeholder' ? null : map.src.id)
  return p === null ? null : <div className="map-progress" role="status">Recebendo mapa… {p}%</div>
}
