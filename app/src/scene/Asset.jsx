// Objeto na mesa: um prop pronto ou um .glb enviado pelo mestre
import Draggable from './Draggable'
import SelectRing from './SelectRing'
import GlbObject from './GlbObject'
import { PROP_COMPONENTS } from './props/props'

export default function Asset({ a, selected, onError, ...dragProps }) {
  const Prop = PROP_COMPONENTS[a.kind]
  const body = Prop ? <Prop /> : <GlbObject src={a.src} fit={1.6} onError={onError} />
  return (
    <Draggable item={a} {...dragProps}>
      <group scale={a.scale || 1}>{body}</group>
      {selected && <SelectRing r={0.75} />}
    </Draggable>
  )
}
