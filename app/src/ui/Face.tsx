// Rosto de um personagem: a imagem dele ou, sem imagem, a cor com a primeira letra do nome (se vier). Inimigo é hexágono.
import { useFileUrl } from '../assets/src'

interface Props { img: string | null; color: string; name?: string; enemy?: boolean }

export default function Face({ img, color, name, enemy }: Props) {
  const { url } = useFileUrl(img)
  return <span className={`face ${enemy ? 'hex' : ''}`} style={{ background: url ? `center/cover url("${url}")` : color }} aria-hidden="true">{!url && name?.[0]}</span>
}
