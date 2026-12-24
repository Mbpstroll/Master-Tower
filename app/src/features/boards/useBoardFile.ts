// Exportar a mesa aberta num arquivo .mesa e importar como mesa nova (B-37). Só o mestre.
// O conteúdo do arquivo está em table/boardFile.ts e o formato em assets/boardPack.ts.
import { openPack, packBoard, storePack } from '../../assets/boardPack'
import { importAction, toBoardFile } from '../../table/boardFile'
import { newId } from '../../table/state'
import { getSystem } from '../../system'
import { useStable } from '../../ui/useStable'
import type { Session } from '../../net/useSession'
import type { Runtime } from '../../net/types'

interface Props {
  rt: Runtime
  session: Session
  upload: <T>(label: string, fn: () => Promise<T>) => Promise<T | null> // mostra o aviso e o erro (Table)
  say: (msg: string) => void
  pick: (id: string) => void
}

export function useBoardFile({ rt, session, upload, say, pick }: Props) {
  const { dispatch, board } = session

  const exportBoard = useStable(async (withPlayers: boolean) => {
    // a página do Claude bloqueia download
    if (rt.mode === 'claude') { say('Nesta página o navegador bloqueia downloads. Exporte pelo link do GitHub.'); return }
    const file = session.session && board && toBoardFile(session.session, board, withPlayers)
    if (!file) return
    const pack = await upload('Exportando mesa…', () => packBoard(file))
    if (!pack) return
    const url = URL.createObjectURL(pack), a = document.createElement('a')
    a.href = url
    a.download = `${file.name.replace(/[\\/:*?"<>|]/g, ' ').trim() || 'mesa'}.mesa`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  })

  const importBoard = useStable(async (f: File) => {
    const file = await upload('Importando mesa…', async () => {
      const pack = await openPack(f)
      const mine = session.session!.system
      if (pack.file.system !== mine) throw new Error(`Essa mesa é de ${getSystem(pack.file.system).name} e a sessão é de ${getSystem(mine).name}. As fichas não combinam.`)
      return storePack(rt, pack)
    })
    if (!file) return
    const id = newId('m')
    dispatch(importAction(file, id))
    pick(id)
  })

  return { exportBoard, importBoard }
}
