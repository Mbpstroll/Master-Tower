// Símbolo da disciplina na cor dela; sem disciplina, um círculo tracejado.
import { DISCIPLINES } from './disciplines'
import type { SkillKind } from '../../../sheet/types'

export default function KindIcon({ kind = '' }: { kind?: SkillKind }) {
  const disc = kind ? DISCIPLINES[kind] : undefined
  return (
    <svg viewBox="0 0 512 512" aria-hidden="true" style={{ color: disc?.color }}>
      {disc ? <path fill="currentColor" fillRule="evenodd" d={disc.d} /> : <circle cx="256" cy="256" r="180" fill="none" stroke="currentColor" strokeWidth="24" strokeDasharray="60 34" />}
    </svg>
  )
}
