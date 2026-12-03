// Escolhe o transporte: dentro do Claude usa a página publicada; fora dele, o modo local entre abas.
// Todo transporte expõe a mesma forma: Runtime (net/types.ts).
import { claudeRuntime } from './claude'
import { localRuntime } from './local'
import type { Runtime } from './types'

export { newCode } from './ids'

export async function getRuntime(): Promise<Runtime> {
  const c = window.claude
  if (c && typeof c.use === 'function') return claudeRuntime(c)
  return localRuntime()
}
