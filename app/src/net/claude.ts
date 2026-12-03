// Transporte da versão de teste dentro do Claude: usa os recursos da página publicada
// (room = tempo real, db = salvar a mesa, user = quem é, assets = uploads).
// No programa instalado, este arquivo dá lugar a webrtc.ts.
import type { AssetsApi, Db, Room, Runtime, UserApi } from './types'

type ClaudeApi = NonNullable<Window['claude']>

export async function claudeRuntime(c: ClaudeApi): Promise<Runtime> {
  const pick = (n: string) => c.use(n).catch(() => null)
  const [room, db, user, assets] = await Promise.all([pick('room'), pick('db'), pick('user'), pick('assets')])
  // a página entrega objetos sem tipo; aqui dizemos o formato que o resto do app espera
  return {
    mode: 'claude',
    room: room as { join(name: string): Promise<Room> } | null,
    db: db as Db | null,
    user: user as UserApi | null,
    assets: assets as AssetsApi | null,
  }
}
