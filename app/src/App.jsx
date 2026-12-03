// Ponto de partida: prepara a conexão e decide entre a tela de entrada e a mesa
import { useEffect, useState } from 'react'
import { getRuntime } from './net/runtime'
import { useSession } from './net/useSession'
import { store } from './ui/storage'
import Lobby from './screens/Lobby'
import Table from './screens/Table'

export default function App() {
  const [rt, setRt] = useState(null)
  useEffect(() => { getRuntime().then(setRt) }, [])
  if (!rt) return <div className="center"><p className="muted">Preparando a mesa…</p></div>
  return <Main rt={rt} />
}

function Main({ rt }) {
  const session = useSession(rt)
  const [canHost, setCanHost] = useState(rt.mode === 'local')
  const [nick, setNick] = useState(() => store.get('mesa-nick') || '')
  useEffect(() => {
    rt.user?.canEdit?.().then(v => setCanHost(!!v)).catch(() => {})
    rt.user?.me?.().then(p => { if (p?.name) setNick(n => n || p.name) }).catch(() => {})
  }, [rt])
  useEffect(() => { if (nick) store.set('mesa-nick', nick) }, [nick])

  if (session.phase === 'table') return <Table rt={rt} session={session} />
  return <Lobby rt={rt} session={session} canHost={canHost} nick={nick} setNick={setNick} />
}
