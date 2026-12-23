// Formato comum dos transportes (página do Claude, modo local e, no futuro, WebRTC)
// e das mensagens que passam pela sala entre mestre e jogadores.
import type { Action, AreaShape, CombatOp, DrawAction, MusicOp, Pos, Role, SessionState, TokenPatch, DieSides, WallEdge } from '../table/types'
import type { SheetOp } from '../sheet/types'

// ---- presença (o que cada pessoa anuncia sobre si) ----
export interface DragPresence extends Pos {
  k: 't' | 'a' // token ou objeto
  id: string
}
// régua ao vivo (B-26): do ponto a ao ponto b, só visual
export interface RulerPresence { a: Pos; b: Pos }
// desenho ao vivo (B-28): pontos x, y, z em sequência; área sendo puxada (B-29)
export interface AreaDraft { shape: AreaShape; o: Pos; dir: number; size: number; angle: number }
export interface Presence {
  nick?: string
  role?: Role
  joinedAt?: number
  color?: string // cor fixa da pessoa (régua, ping), '#rrggbb'
  drag?: DragPresence[] | null // arrasto ao vivo, só visual (um item ou o grupo selecionado)
  ruler?: RulerPresence | null // régua sendo puxada agora (some ao soltar)
  stroke?: number[] | null // traço sendo desenhado agora (vira ação ao soltar)
  areaDraft?: AreaDraft | null // área sendo puxada agora (vira ação ao soltar)
  board?: string // mesa onde a pessoa está (B-36); sem = a primeira
}

export interface Peer {
  peer: string
  by: string
  isMe: boolean
  sameTab: boolean
  kind: string
  guest: boolean
  presence: Presence
  updatedAt: number
}
export interface PeersChange {
  peers: Peer[]
  joined: Peer[]
  left: Peer[]
  updated: Peer[]
}

export interface RoomMessage {
  topic: string
  data: unknown // vem da rede: sempre conferir antes de usar
  peer: string
  by: string
  kind: string
  guest: boolean
  isMe: boolean
  sameTab: boolean
}

export interface Room {
  name: string
  emit(topic: string, data: unknown): Promise<void>
  on(topic: string, fn: (msg: RoomMessage) => void): () => void
  presence(patch: Partial<Record<keyof Presence, unknown>>): Promise<void>
  peers(): Peer[]
  onPeers(fn: (ch: PeersChange) => void): () => void
  connected(): boolean
  onConnection(fn: (connected: boolean) => void): () => void
  // conexão direta, jogador: depois de tentar voltar por um tempo sem achar o mestre, ele desiste (gaveUp)
  // e a tela mostra "Reconectar", que chama reconnect() e recomeça as tentativas
  onGaveUp?(fn: (gaveUp: boolean) => void): () => void
  reconnect?(): void
  // arquivos na conexão direta (B-47). Jogador: files busca no mestre e manda pra ele (retrato).
  // Mestre: shareFiles diz quais arquivos os jogadores podem pedir
  files?: { get(id: string, onProgress: (part: number) => void): Promise<Blob>; send(id: string, blob: Blob): Promise<void> }
  shareFiles?(can: (id: string) => boolean): void
  leave(): Promise<void>
}

// ---- banco (só pra salvar e retomar a mesa) ----
export interface DocSnapshot<T> {
  id: string
  exists: boolean
  data(): T | undefined
  metadata: { fromCache: boolean; hasPendingWrites: boolean }
}
export interface DocRef<T> {
  path: string
  get(): Promise<DocSnapshot<T>>
  set(data: T): Promise<void>
  onSnapshot(fn: (snap: DocSnapshot<T>) => void, onError?: (e: unknown) => void): () => void
}
export interface Db {
  doc<T>(path: string): DocRef<T>
}

export interface UserApi {
  canEdit(): Promise<boolean>
  isOwner(): Promise<boolean>
  me(): Promise<{ name?: string } | null>
  id(): Promise<string>
}
export interface AssetsApi {
  upload(blob: Blob, opts?: { type?: string }): Promise<{ id: string; url?: string }>
}

export interface Runtime {
  mode: 'claude' | 'local' | 'direct'
  room: { join(name: string): Promise<Room> } | null
  db: Db | null
  user: UserApi | null
  assets: AssetsApi | null
  files?: { get(id: string, onProgress: (part: number) => void): Promise<Blob> } // só na conexão direta (B-47)
}

// ---- mensagens da sala (nomes fixos: a página publicada depende deles) ----
export interface WireMessages {
  move: { id: string } & Pos // jogador -> mestre: mover token
  patch: { id: string; patch: TokenPatch } // jogador -> mestre: editar token
  roll: { rid: string; nick: string; dice: DieSides[]; bonus: number; label?: string; target?: number; init?: string } // jogador -> mestre: pedido de rolagem
  sheet: { tokenId: string; op: SheetOp } // jogador -> mestre: mudança na ficha
  say: { id: string; text: string } // jogador -> mestre: mensagem de texto do chat (B-22)
  draw: DrawAction // jogador -> mestre: desenho e área (B-28, B-29): addStroke, eraseStroke, addArea, removeArea
  music: { m: MusicOp } // jogador -> mestre: música (B-04); o mestre carimba hora e nome
  turn: { c: CombatOp } // jogador -> mestre: combate (B-16): DES da ficha e passar a vez
  board: { b: string; id: string; to: string } // jogador -> mestre: levar o personagem da mesa b pra mesa to (B-36)
  // acerto de relógio (B-04): o jogador pergunta a hora (q = id da pergunta, t = relógio dele), o mestre responde com h = relógio dele
  time: { q: string; t: number } // jogador -> mestre
  clock: { q: string; t: number; h: number } // mestre -> todos (só quem fez a pergunta usa)
  st: { rev: number; i: number; n: number; part: string } // mestre -> todos: estado em pedaços
  act: { rev: number; a: Action } // mestre -> todos: a ação que ele aplicou e que gerou a versão rev (B-44)
  sync: { rev: number } // jogador -> mestre: "perdi alguma coisa, me manda a mesa inteira" (rev = a última que tenho)
  // passageiras (B-27, B-31): não mudam a mesa e não ficam salvas
  // ping, look e knock levam a mesa (b, B-36): quem está em outra ignora, menos no look, que leva a pessoa pra ela
  ping: Pos & { b?: string } // qualquer um -> todos: sinal pulsando num ponto
  look: { p: [number, number, number]; t: [number, number, number]; b?: string } // mestre -> todos: câmera (posição e alvo)
  knock: WallEdge & { b?: string } // qualquer um -> todos: tentou abrir a porta trancada que está ali (B-55); ela treme
}
export type FxTopic = 'ping' | 'look' | 'knock'
// todo pedido de jogador leva a mesa onde ele está (b, B-36; sem b = a primeira)
export type PlayerTopic = 'move' | 'patch' | 'roll' | 'sheet' | 'draw' | 'say' | 'music' | 'turn' | 'board'

// o que fica salvo no banco em 'mesas/<código>'
export type SavedTable = SessionState
