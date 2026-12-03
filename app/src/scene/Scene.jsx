// Cena 3D: luz, mapa, grade, objetos, tokens, etiquetas e câmera
import { useCallback, useEffect, useRef, useState } from 'react'
import { OrbitControls, Grid } from '@react-three/drei'
import MapView from './maps/MapView'
import Asset from './Asset'
import Token from './Token'
import Labels from './Labels'
import { groundAt } from './ground'

export default function Scene({ map, tokens, assets, sel, setSel, snap, showGrid, controlsRef, onError, labelRefs, onSettle, canDragAssets, onDrag, onDrop }) {
  const mapRef = useRef()
  // reassenta tokens e objetos na superfície do mapa (só o mestre, depois de carregar ou mudar escala)
  const resettle = useCallback(() => {
    if (!onSettle) return
    requestAnimationFrame(() => requestAnimationFrame(() => onSettle((x, z) => groundAt(mapRef, x, z))))
  }, [onSettle])
  useEffect(() => { if (map.kind === 'glb') resettle() }, [map.scale, map.kind, resettle])
  const [dragging, setDragging] = useState(false)
  const common = { mapRef, snap, setDragging }
  return (
    <>
      <color attach="background" args={['#120f0d']} />
      <fog attach="fog" args={['#120f0d', 30, 70]} />
      <hemisphereLight args={['#c9d4ff', '#2a1d12', 0.55]} />
      <directionalLight castShadow position={[8, 18, 10]} intensity={1.6}
        shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004}
        shadow-camera-left={-16} shadow-camera-right={16} shadow-camera-top={16} shadow-camera-bottom={-16} />
      <group ref={mapRef}><MapView map={map} onError={onError} onReady={resettle} /></group>
      {showGrid && (
        <Grid position={[0, 0.02, 0]} args={[24, 24]} cellSize={1} cellThickness={0.6} cellColor="#8a7d68"
          sectionSize={5} sectionThickness={1.1} sectionColor="#b8913a" fadeDistance={60} infiniteGrid={false} />
      )}
      {assets.map(a => (
        <Asset key={a.id} a={a} selected={sel?.id === a.id} onError={onError} {...common}
          canDrag={canDragAssets}
          onSelect={() => canDragAssets && setSel({ type: 'asset', id: a.id })}
          onDrag={pos => onDrag('a', a.id, pos)} onDrop={pos => onDrop('a', a.id, pos)} />
      ))}
      {tokens.map(t => (
        <Token key={t.id} t={t} selected={sel?.id === t.id} {...common}
          canDrag
          onSelect={() => setSel({ type: 'token', id: t.id })}
          onDrag={pos => onDrag('t', t.id, pos)} onDrop={pos => onDrop('t', t.id, pos)} />
      ))}
      <Labels tokens={tokens} labelRefs={labelRefs} />
      <OrbitControls ref={controlsRef} makeDefault enabled={!dragging} enableDamping
        maxPolarAngle={Math.PI / 2.15} minDistance={4} maxDistance={45} target={[0, 0, 0]} />
    </>
  )
}
