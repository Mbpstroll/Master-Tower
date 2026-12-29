// Tipos centrais da mesa: estado, token, objeto, mapa, chat e ações.
// O estado é JSON simples (vai pela rede e pro banco), então aqui só entram dados, nada de classes.
import type { SystemId } from '../system/types'
import type { ImagePx } from './mapSize'
import type { Sheet, SheetOp } from '../sheet/types'

export type Role = 'mestre' | 'jogador'

export interface Pos {
  x: number
  y: number
  z: number
}

// Referência a um arquivo (ver assets/src.ts): id do arquivo e como ele foi guardado
export interface AssetRef {
  id: string
  enc: 'raw' | 'b64'
}

// jogador: qualquer um edita; inimigo: só o mestre edita (todos podem mover). Ver table/permissions.ts
// O tipo é escolhido só ao criar (formulário de "+ Token") e não muda mais: TokenPatch não tem kind.
export type TokenKind = 'player' | 'enemy'

export interface Token extends Pos {
  id: string
  kind: TokenKind
  name: string
  color: string
  hp: number
  hpMax: number
  mp: number
  mpMax: number
  img: string | null // id do retrato (ver assets/src.ts) ou null
  lib?: string // item da biblioteca do mestre de onde veio (B-62/B-33): "Atualizar na biblioteca" mexe nele
}

export type PropKind = 'barrel' | 'crate' | 'table' | 'chest' | 'pillar' | 'barrels'

// Objeto na mesa: um prop pronto ou um .glb enviado pelo mestre
export interface TableAsset extends Pos {
  id: string
  kind: PropKind | 'glb'
  name: string
  src?: AssetRef // só pra kind 'glb'
  rot: number
  scale: number
}

export type MapState =
  | { kind: 'placeholder'; scale: number; name?: string }
  | { kind: 'glb'; src: AssetRef; name: string; scale: number }
  // px: tamanho da imagem guardada; cols: largura em quadrados (B-63). Sem px = mesa salva antes disso
  | { kind: 'image'; src: AssetRef; name: string; scale: number; px?: ImagePx; cols?: number }

// ---- dados e chat ----
export type DieSides = 4 | 6 | 8 | 10 | 12 | 20 | 100

export interface DieResult {
  s: DieSides // lados
  v: number // valor tirado
}

export interface RollLogEntry {
  kind: 'roll'
  id: string
  nick: string
  dice: DieSides[]
  bonus: number
  results: DieResult[]
  total: number
  at: number
  label?: string // rolagem da ficha: "Kira · Adaga: Ataque"
  target?: number // teste com alvo (Call of Cthulhu): passa se total <= target
}

// mensagem de texto do chat (B-22). Quem preenche nick e at é o mestre
export interface MsgLogEntry {
  kind: 'msg'
  id: string
  nick: string
  text: string
  at: number
}

// Chat: rolagens e mensagens, num registro só (a tela separa em abas Chat e Dados)
export type LogEntry = RollLogEntry | MsgLogEntry

// ---- desenho (B-28) e área de efeito (B-29) ----
// traço: pontos em sequência x, y, z, x, y, z... (2 casas), na cor de quem desenhou.
// by = nome de quem desenhou (quem preenche é o mestre, pelo nome de quem mandou): limite por pessoa
export interface Stroke { id: string; color: string; pts: number[]; by: string }
export type AreaShape = 'circle' | 'cone' | 'line'
// área: origem, direção (radianos, no chão), tamanho em quadrados e abertura do cone (graus)
export interface Area { id: string; shape: AreaShape; color: string; o: Pos; dir: number; size: number; angle: number }

// ---- paredes (B-35) ----
// trecho reto em cima de uma linha da grade: começa em (x, z), que é um cruzamento, e anda `len` quadrados
// na direção d ('x' = pra direita, 'z' = pra perto da câmera inicial)
export interface WallEdge { d: 'x' | 'z'; x: number; z: number } // 1 quadrado de parede
export interface WallSpan extends WallEdge { len: number }
// y = altura do mapa onde foi desenhada (em cima de um bloco de chão, ela sobe na hora de usar: raiseWalls); h = altura da parede (ver table/walls.ts)
// foot = quanto ela desce abaixo de y pra chegar no chão mais baixo em volta: só nas erguidas (raiseWalls) e nas que o jogador recebe com a névoa
export interface Wall extends WallSpan { y: number; h: number; color: string; foot?: number }
// variação da porta (B-55): dupla (2 quadrados), de metal, cor da folha e trancada
export interface DoorLook { wide: boolean; metal: boolean; color: string; locked: boolean }
// porta ou janela num quadrado de parede (ver table/openings.ts); open e o DoorLook só valem pra porta
export type OpeningKind = 'door' | 'window'
export interface Opening extends WallEdge, DoorLook { kind: OpeningKind; open: boolean }

// ---- chão em blocos (B-54) ----
// retângulo de quadrados da grade: começa no quadrado (x, z), com w de largura (x) e l de comprimento (z)
export interface FloorRect { x: number; z: number; w: number; l: number }
// h = altura do topo, a partir do nível zero, em degraus (ver table/floors.ts)
export interface Floor extends FloorRect { h: number; color: string }
// névoa (B-30): ligada ou não, e o que já foi revelado (o resto está coberto). Desligar não apaga o que foi revelado
export interface Fog { on: boolean; open: FloorRect[] }

// música (B-04): uma faixa por vez, igual pra todos. Quem está ouvindo calcula onde a faixa deveria
// estar agora: pos + (hora do mestre agora - at), se estiver tocando. Quando acaba, para (a não ser com loop).
export type MusicSrc = { kind: 'yt'; id: string } | { kind: 'file'; src: AssetRef }
export interface Music {
  src: MusicSrc
  name: string // o que aparece: nome do arquivo, ou o link curto do YouTube (cada tela troca pelo título quando o player carrega)
  by: string // quem colocou
  playing: boolean
  pos: number // segundo da faixa no instante `at`
  at: number // hora do mestre (ms)
  loop: boolean // repetir quando acabar (vale pra todos)
}
// pedido de música: quem pede manda onde a faixa está na tela dele (pos); o mestre carimba a hora (at) e o nome (by)
export type MusicOp =
  | { op: 'set'; src: MusicSrc; name: string } // troca a faixa (começa do início, tocando)
  | { op: 'play'; pos: number }
  | { op: 'pause'; pos: number }
  | { op: 'seek'; pos: number }
  | { op: 'loop'; on: boolean; pos: number }
  | { op: 'stop' } // tira a música
export interface MusicAction { type: 'music'; m: MusicOp; by?: string; at?: number }

// turnos e iniciativa (B-16): lista na ordem da vez, valor de iniciativa de cada um (null = ainda não rolou)
// turn = id do token da vez (null = rolando a iniciativa, antes da primeira vez); round começa em 1
export interface CombatEntry { id: string; init: number | null }
export interface Combat { round: number; turn: string | null; list: CombatEntry[] }
// cur (next/prev) = de quem era a vez pra quem clicou; o mestre ignora o pedido se a vez já mudou
export type CombatOp =
  | { op: 'start'; ids: string[] } // só mestre
  | { op: 'end' } // só mestre
  | { op: 'add'; id: string } // mestre qualquer token; jogador só token de jogador
  | { op: 'remove'; id: string } // só mestre
  | { op: 'set'; id: string; value: number | null } // só mestre (valor digitado)
  | { op: 'fixed'; id: string } // valor direto da ficha, sem rolar (Call of Cthulhu: DES)
  | { op: 'order'; ids: string[] } // só mestre (arrastou)
  | { op: 'next'; cur: string } // só o mestre
  | { op: 'prev'; cur: string } // só mestre
  | { op: 'goto'; id: string } // só mestre
export interface CombatAction { type: 'combat'; c: CombatOp }

// ---- sessão e mesas (B-36) ----
// A sessão tem até 3 mesas abertas ao mesmo tempo, como páginas. O que é de todos fica na sessão
// (chat, fichas, música, sistema); o que está "em cima" de cada mesa fica na mesa. Regras em table/session.ts.
export interface SessionPart {
  v: number // versão do formato (STATE_VERSION)
  rev: number // número da mudança, sobe a cada ação aplicada pelo mestre
  system: SystemId // escolhido pelo mestre ao criar a mesa; define o modelo de ficha (src/system)
  log: LogEntry[] // chat e rolagens: um só pra sessão inteira
  // ficha de cada token de jogador, pelo id do token. Só existe depois da primeira mudança
  // (antes disso a tela mostra a ficha em branco do sistema). Inimigo não tem ficha.
  // Fica na sessão: o token leva a ficha junto quando troca de mesa
  sheets: Record<string, Sheet>
  music: Music | null // música tocando (B-04): uma só pra sessão
}
export interface BoardPart {
  map: MapState
  tokens: Token[]
  assets: TableAsset[]
  strokes: Stroke[] // desenhos (B-28): até MAX_STROKES_EACH por pessoa (o mais antigo dela sai) e MAX_STROKES na mesa
  areas: Area[] // áreas de efeito (B-29), no máximo MAX_AREAS: a mais antiga sai
  walls: Wall[] // paredes (B-35), já juntadas em trechos: só mudam por table/walls.ts
  openings: Opening[] // portas e janelas dessas paredes
  floors: Floor[] // chão em blocos (B-54), já juntado em retângulos: só muda por table/floors.ts
  fog: Fog // névoa de guerra (B-30), igual pra todos os jogadores: ver table/fog.ts
  combat: Combat | null // combate com ordem de iniciativa (B-16)
}
// o que o Ctrl+Z do mestre desfaz (B-69): ver table/undo.ts
export type Scenery = Pick<BoardPart, 'walls' | 'openings' | 'floors' | 'assets' | 'map'>
// uma mesa da sessão. open = liberada pros jogadores (a primeira está sempre liberada)
export interface Board extends BoardPart { id: string; name: string; open: boolean }
// o que o mestre guarda no banco e manda pros jogadores (o jogador recebe só as mesas liberadas)
export interface SessionState extends SessionPart { boards: Board[] }
// uma mesa vista por dentro: a sessão + uma mesa. É com ela que as regras de cada funcionalidade e a tela trabalham
export interface TableState extends SessionPart, BoardPart {}

// ---- ações (toda mudança na mesa) ----
export type TokenPatch = Partial<Pick<Token, 'name' | 'color' | 'hp' | 'hpMax' | 'mp' | 'mpMax' | 'img' | 'lib'>> // lib: só o mestre (o Zod do jogador tira)
// configuração escolhida no formulário de "+ Token" (vida e mana começam cheias)
// hp, mp e lib só vêm da biblioteca do mestre (personagem volta com a vida que tinha)
export type TokenInit = Pick<Token, 'kind' | 'name' | 'color' | 'hpMax' | 'mpMax' | 'img'> & Partial<Pick<Token, 'hp' | 'mp' | 'lib'>>
export type AssetPatch = Partial<Pick<TableAsset, 'name' | 'rot' | 'scale'>>

// pedido de rolagem: o nick é preenchido pelo dispatch
export interface RollRequest {
  type: 'roll'
  rid: string
  nick?: string
  dice: DieSides[]
  bonus: number
  label?: string // rolagem da ficha (B-02 b)
  target?: number // alvo do teste (Call of Cthulhu)
  init?: string // rolagem de iniciativa (B-16): id do token; o total vira o valor dele na lista
}
// rolagem já sorteada pelo mestre (table/dice.ts resolveRoll)
export interface ResolvedRoll extends RollRequest {
  results: DieResult[]
  total: number
  at: number
}

// b = id da mesa onde a ação acontece (sem b: a primeira mesa). Ver table/session.ts
export type Action = (
  | { type: 'moveToken'; id: string; pos: Pos }
  | { type: 'patchToken'; id: string; patch: TokenPatch }
  | { type: 'addToken'; id: string; init: TokenInit; sheet?: Sheet } // sheet: ficha inteira, vinda da biblioteca (só o mestre)
  | { type: 'moveAsset'; id: string; pos: Pos }
  | { type: 'patchAsset'; id: string; patch: AssetPatch }
  | { type: 'addAsset'; id: string; kind: TableAsset['kind']; name: string; src?: AssetRef; like?: Pick<TableAsset, 'x' | 'y' | 'z' | 'rot' | 'scale'> } // like: cópia de outro
  | { type: 'remove'; kind: 'token' | 'asset'; id: string }
  | RollRequest
  | ResolvedRoll
  | { type: 'setMap'; map: MapState }
  | { type: 'setMapScale'; scale: number }
  | { type: 'setMapCols'; cols: number } // mapa de imagem: largura em quadrados (B-63)
  | { type: 'settle'; heights: Record<string, number> }
  | { type: 'sheet'; tokenId: string; op: SheetOp } // mudança na ficha (src/sheet/ops.ts)
  | { type: 'addStroke'; stroke: Stroke }
  | { type: 'eraseStroke'; id: string }
  | { type: 'clearStrokes' } // só o mestre
  | { type: 'addArea'; area: Area }
  | { type: 'removeArea'; id: string }
  | { type: 'addWalls'; walls: Wall[] } // só o mestre: põe, ou troca cor e altura de quem já está lá
  | { type: 'eraseWalls'; spans: WallSpan[]; openings: WallEdge[] } // só o mestre: paredes e peças apagadas no mesmo arrasto
  | { type: 'putOpening'; at: WallEdge; kind: OpeningKind; look: DoorLook; over: WallEdge | null } // só o mestre; over = a peça que está ali e vai ser trocada
  | { type: 'moveOpening'; from: WallEdge; to: WallEdge } // só o mestre
  | { type: 'setDoor'; at: WallEdge; open: boolean } // só o mestre
  | { type: 'unlockDoor'; at: WallEdge } // só o mestre
  | { type: 'clearWalls' } // só o mestre
  | { type: 'addFloors'; floors: Floor[] } // só o mestre: põe, ou troca a altura e a cor de quem já está lá
  | { type: 'eraseFloors'; rects: FloorRect[] } // só o mestre
  | { type: 'fogOn'; on: boolean } // só o mestre, como as outras duas
  | { type: 'fogArea'; rect: FloorRect; open: boolean } // revela (open) ou cobre
  | { type: 'fogReset' } // cobre tudo de novo
  | { type: 'restore'; set: Partial<Scenery> } // só o mestre: desfazer e refazer (table/undo.ts)
  | { type: 'view'; set: Partial<TableState> } // só do mestre pros jogadores, com a névoa ligada: o que mudou no que eles veem
  | SayAction
  | MusicAction
  | CombatAction
  | BoardAction
) & { b?: string }

// mexem nas mesas da sessão (B-36): só o mestre, menos tokenToBoard (jogador leva token de jogador entre mesas liberadas)
export type BoardAction =
  | { type: 'addBoard'; id: string; name: string; board?: BoardPart; sheets?: Record<string, Sheet> } // nasce escondida; board e sheets: vem de um arquivo (B-37)
  | { type: 'renameBoard'; b: string; name: string }
  | { type: 'openBoard'; b: string; open: boolean } // liberar ou esconder
  | { type: 'removeBoard'; b: string } // tokens de jogador vão pra primeira mesa; o resto sai junto
  | { type: 'tokenToBoard'; b: string; id: string; to: string } // leva o token da mesa b pra mesa to

// mensagem de texto (B-22): o jogador manda id e texto; nick e at são do mestre
export interface SayAction { type: 'say'; id: string; text: string; nick?: string; at?: number }

export type ActionType = Action['type']

// ações que um jogador pode pedir (o resto é só do mestre)
export type PlayerAction = Extract<Action, { type: 'moveToken' | 'patchToken' | 'sheet' | DrawActionType }> | RollRequest | SayAction | MusicAction | CombatAction
// desenho e área: qualquer um faz (inclusive apagar o dos outros); "Limpar tudo" é só do mestre
export type DrawActionType = 'addStroke' | 'eraseStroke' | 'addArea' | 'removeArea'
export type DrawAction = Extract<Action, { type: DrawActionType }>
