// Ponto de partida: prepara a conexão e decide entre a tela de entrada e a mesa
import { useEffect, useState } from 'react'
import { getRuntime } from './net/runtime'
import { useSession } from './net/useSession'
import type { Runtime } from './net/types'
import { store } from './ui/storage'
import Lobby from './screens/Lobby'
import Table from './screens/table/Table'

export default function App() {
  const [rt, setRt] = useState<Runtime | null>(null)
  useEffect(() => { getRuntime().then(setRt) }, [])
  if (!rt) return <div className="center"><p className="muted">Preparando a mesa…</p></div>
  return <Main rt={rt} />
}

function Main({ rt }: { rt: Runtime }) {
  const session = useSession(rt)
  const [canHost, setCanHost] = useState(rt.mode === 'local')
  const [nick, setNick] = useState(() => store.get('mesa-nick') || '')
  useEffect(() => {
    rt.user?.canEdit?.().then(v => setCanHost(!!v)).catch(() => {})
    rt.user?.me?.().then(p => { if (p?.name) setNick(n => n || p.name || '') }).catch(() => {})
  }, [rt])
  useEffect(() => { if (nick) store.set('mesa-nick', nick) }, [nick])

  // a mesa só abre com o estado na mão: até lá a entrada mostra "Abrindo a mesa"
  if (session.phase === 'table' && session.state) return <Table rt={session.rt} session={session} />
  return <Lobby rt={rt} session={session} canHost={canHost} nick={nick} setNick={setNick} />
}
