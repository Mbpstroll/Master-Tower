// Transporte da versão de teste dentro do Claude: usa os recursos da página publicada
// (room = tempo real, db = salvar a mesa, user = quem é, assets = uploads).
// No programa instalado, este arquivo dá lugar a webrtc.js.

export async function claudeRuntime(c) {
  const pick = n => c.use(n).catch(() => null)
  const [room, db, user, assets] = await Promise.all([pick('room'), pick('db'), pick('user'), pick('assets')])
  return { mode: 'claude', room, db, user, assets }
}
