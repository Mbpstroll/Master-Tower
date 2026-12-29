// Pé da mesa (só desktop), de cima pra baixo: o que está selecionado, as opções da ferramenta ativa e a barra de ferramentas.
import type { ReactNode } from 'react'
import Toolbar from './Toolbar'
import ToolOptions from './ToolOptions'
import type { Tool } from './tools'
import BuildOptions from '../build/BuildOptions'
import WallViewButton from '../build/WallViewButton'
import UndoButtons from '../undo/UndoButtons'
import FogOptions from '../fog/FogOptions'
import type { useBuildTool } from '../build/useBuildTool'
import type { useDrawTools } from '../draw/useDrawTools'
import type { useFogTool } from '../fog/useFogTool'
import type { WallView } from '../../scene/Walls'

interface Props {
  tool: Tool
  setTool: (t: Tool) => void
  isHost: boolean
  wallView: WallView
  setWallView: (v: WallView) => void
  draw: ReturnType<typeof useDrawTools>
  build: ReturnType<typeof useBuildTool>
  fog: ReturnType<typeof useFogTool>
  strokeCount: number
  canUndo: boolean
  canRedo: boolean
  onUndo: (dir: 'undo' | 'redo') => void
  children: ReactNode // a faixa do que está selecionado
}

export default function ToolDock({ tool, setTool, isHost, wallView, setWallView, draw, build, fog, strokeCount, canUndo, canRedo, onUndo, children }: Props) {
  return (
    <div className="dock">
      {children}
      <ToolOptions tool={tool} isHost={isHost} shape={draw.shape} setShape={draw.setShape} angle={draw.angle} setAngle={draw.setAngle}
        strokeCount={strokeCount} onClear={draw.clearAll} />
      {isHost && tool === 'build' && <BuildOptions {...build.options} />}
      {isHost && tool === 'fog' && <FogOptions {...fog.options} />}
      <div className="dock-bar">
        <Toolbar tool={tool} setTool={setTool} isHost={isHost} />
        <WallViewButton view={wallView} setView={setWallView} />
        {isHost && <UndoButtons canUndo={canUndo} canRedo={canRedo} onUndo={onUndo} />}
      </div>
    </div>
  )
}
