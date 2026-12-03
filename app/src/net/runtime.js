// Escolhe o transporte: dentro do Claude usa a página publicada; fora dele, o modo local entre abas.
// Todo transporte expõe a mesma forma: { mode, room, db, user, assets }.
import { claudeRuntime } from './claude'
import { localRuntime } from './local'

export { newCode } from './ids'

export async function getRuntime() {
  const c = window.claude
  if (c && typeof c.use === 'function') return claudeRuntime(c)
  return localRuntime()
}
