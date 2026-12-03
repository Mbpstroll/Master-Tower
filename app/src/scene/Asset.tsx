// Objeto na mesa: um prop pronto ou um .glb enviado pelo mestre
import Draggable, { type DragProps } from './Draggable'
import SelectRing from './SelectRing'
import GlbObject from './GlbObject'
import { PROP_COMPONENTS } from './props/props'
import type { TableAsset } from '../table/types'

interface Props extends DragProps {
  a: TableAsset
  selected: boolean
  onError: (e: unknown) => void
}

export default function Asset({ a, selected, onError, ...dragProps }: Props) {
  const Prop = a.kind === 'glb' ? null : PROP_COMPONENTS[a.kind]
  const body = Prop ? <Prop /> : <GlbObject src={a.src} fit={1.6} onError={onError} />
  return (
    <Draggable item={a} {...dragProps}>
      <group scale={a.scale || 1}>{body}</group>
      {selected && <SelectRing r={0.75} />}
    </Draggable>
  )
}
