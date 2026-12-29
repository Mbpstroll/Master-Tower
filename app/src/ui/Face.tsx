// Rosto redondo de um personagem: a imagem dele ou, sem imagem, a cor.
import { useFileUrl } from '../assets/src'

export default function Face({ img, color }: { img: string | null; color: string }) {
  const { url } = useFileUrl(img)
  return <span className="face" style={{ background: url ? `center/cover url("${url}")` : color }} aria-hidden="true" />
}
