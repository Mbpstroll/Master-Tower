// Testes das paredes, portas e janelas (B-35): regras sem navegador, a ferramenta Construir entre mestre e jogador,
// o botão de visualização (inteiras, baixas de perto, baixas) e o peso de uma mesa cheia.
import { test, type Page } from '@playwright/test'
import path from 'node:path'
import { applyAction } from '../src/table/actions'
import { canDo } from '../src/table/permissions'
import { defaultState, normalizeState } from '../src/table/state'
import { parseState } from '../src/table/validate'
import { addWalls, dragToSpan, eraseWalls, lowersNear, MAX_WALL_CELLS, roomSides, wallCells, WALL_MAX_H } from '../src/table/walls'
import { cantPlace, fitOpenings, MAX_OPENINGS, METAL_COLOR, moveOpening, openingAt, PLAIN, putOpening as put, setDoor, spotFor, WOOD_COLOR } from '../src/table/openings'
import { toRuns } from '../src/scene/wallPieces'
import type { Action, DoorLook, Opening, TableState, Wall, WallEdge } from '../src/table/types'
import { check, openPair, OUT, projector, results, savedState, tagPos, textOf, until } from './helpers'

test.afterAll(() => {
  const failed = results.filter(r => !r.ok).length
  console.log(`\n${results.length - failed}/${results.length} verificações passaram`)
})

const W = (d: 'x' | 'z', x: number, z: number, len: number, o: Partial<Wall> = {}): Wall => ({ d, x, z, len, y: 0, h: 1.6, color: '#8c8276', ...o })

test('paredes: regras (sem navegador)', () => {
  let w = addWalls([], [W('x', 0, 0, 5)])
  check('parede reta vira um trecho só', w.length === 1 && w[0].len === 5)
  w = addWalls(w, [W('x', 5, 0, 3)])
  check('continuar a parede junta no mesmo trecho', w.length === 1 && w[0].len === 8)
  check('desenhar por cima igual não muda nada', addWalls(w, [W('x', 2, 0, 3)]) === w)
  w = addWalls(w, [W('x', 2, 0, 2, { color: '#ff0000', h: 0.8 })])
  check('por cima com outra cor e altura troca só aquele pedaço', w.length === 3 && w[1].color === '#ff0000' && w[1].h === 0.8 && wallCells(w) === 8)
  w = eraseWalls(w, [{ d: 'x', x: 2, z: 0, len: 2 }])
  check('apagar no meio deixa dois trechos', w.length === 2 && wallCells(w) === 6)
  check('apagar onde não tem nada não muda nada', eraseWalls(w, [{ d: 'z', x: 2, z: 0, len: 1 }]) === w)
  check('altura nunca passa do máximo', addWalls([], [W('x', 0, 0, 1, { h: 9 })])[0].h === WALL_MAX_H)
  const a = [W('x', 0, 0, 3), W('z', 3, 0, 4)]
  check('a ordem de desenhar não muda o resultado', JSON.stringify(addWalls(addWalls([], [a[0]]), [a[1]])) === JSON.stringify(addWalls(addWalls([], [a[1]]), [a[0]])))
  const full = addWalls([], Array.from({ length: MAX_WALL_CELLS / 20 }, (_, i) => W('x', 0, i, 20)))
  check('mesa cheia no limite', wallCells(full) === MAX_WALL_CELLS)
  check('passando do limite nada entra', addWalls(full, [W('x', 0, 50, 1)]) === full)
  check('no limite ainda dá pra trocar a cor', addWalls(full, [W('x', 0, 0, 20, { color: '#000000' })]) !== full)

  check('arrasto segue a direção mais longa', JSON.stringify(dragToSpan({ x: 2, z: 1 }, { x: -1.2, z: 2.1 })) === JSON.stringify({ d: 'x', x: -1, z: 1, len: 3 }))
  check('arrasto curto não faz parede', dragToSpan({ x: 2, z: 1 }, { x: 2.3, z: 1.4 }) === null)

  // baixas de perto: sala de 6 x 6 no centro; [fundo, frente, esquerda, direita] pra quem olha do sul
  const room = [W('x', -3, -3, 6), W('x', -3, 3, 6), W('z', -3, -3, 6), W('z', 3, -3, 6)]
  const o = { x: 0, y: 0, z: 0 }, near = { x: 0, y: 7, z: 12 }
  const lows = (list: Wall[], cam: typeof o, target = o, was = false) => { const r = roomSides(list); return list.map((it, k) => (lowersNear(it, r[k], cam, target, was) ? 1 : 0)).join('') }
  check('de perto, do sul: só a da frente', lows(room, near) === '0100', lows(room, near))
  check('girando a câmera, a da frente muda', lows(room, { x: 0, y: 7, z: -12 }) === '1000' && lows(room, { x: 12, y: 7, z: 0 }) === '0001' && lows(room, { x: -12, y: 7, z: 0 }) === '0010')
  check('pela quina: as duas da frente', lows(room, { x: 9, y: 7, z: 9 }) === '0101', lows(room, { x: 9, y: 7, z: 9 }))
  check('de longe: todas inteiras', lows(room, { x: 0, y: 22, z: 38 }) === '0000')
  check('chegar ainda mais perto não levanta de volta', [10, 6, 3, 1].every(z => lows(room, { x: 0, y: z * 0.58, z }) === '0100'))
  check('olhando outro ponto a distância continua valendo', lows(room, { x: 0, y: 7, z: 12 }, { x: 0, y: 0, z: 5 }) === '0100')
  check('de cima nenhuma abaixa', lows(room, { x: 0, y: 12, z: 0.01 }) === '0000')
  check('na beirada não fica subindo e descendo', lows(room, { x: 0, y: 9, z: 17 }) === '0000' && lows(room, { x: 0, y: 9, z: 17 }, o, true) === '0100')
  check('sala com vão na frente também conta', lows([W('x', -3, -3, 6), W('x', -3, 3, 2), W('x', 1, 3, 2), W('z', -3, -3, 6), W('z', 3, -3, 6)], near) === '01100')
  check('parede solta abaixa de perto', lows([W('x', -3, 0, 6)], near) === '1')
  check('parede solta vista de lado também abaixa', lows([W('z', -2, -3, 6), W('z', 0, -3, 6), W('z', 2, -3, 6)], near) === '111')
  check('câmera do lado de fora de uma lateral: ela abaixa, as outras não', lows(room, { x: -6, y: 7, z: 12 }, { x: -6, y: 0, z: 0 }) === '0110', lows(room, { x: -6, y: 7, z: 12 }, { x: -6, y: 0, z: 0 }))
  check('câmera em cima da linha da lateral não treme', [2.6, 3, 3.4].every(x => lows(room, { x, y: 7, z: 12 }, { x, y: 0, z: 0 }) === '0100'))
  check('duas salas coladas: a do meio abaixa, a do fundo não', lows([W('x', -3, -6, 6), W('x', -3, -1, 6), W('x', -3, 4, 6), W('z', -3, -6, 10), W('z', 3, -6, 10)], near) === '01100', lows([W('x', -3, -6, 6), W('x', -3, -1, 6), W('x', -3, 4, 6), W('z', -3, -6, 10), W('z', 3, -6, 10)], near))

  // pontas: só passam da linha da grade pra fechar uma quina
  const tips = (list: Wall[]) => toRuns(list).map(r => [r.a0, r.a1].map(n => Math.round(n * 10) / 10))
  const is = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y)
  check('ponta solta para na linha da grade', is(tips([W('x', 1, 0, 3)]), [[1, 4]]) && is(tips([W('z', 1, 0, 3)]), [[0, 3]]))
  check('na quina as duas paredes fecham o canto', is(tips([W('x', 0, 0, 3), W('z', 3, 0, 4)]), [[0, 3.1], [-0.1, 4]]), JSON.stringify(tips([W('x', 0, 0, 3), W('z', 3, 0, 4)])))
  check('encostando no meio de outra parede não atravessa', is(tips([W('x', 0, 0, 3), W('z', 3, -2, 4)]), [[0, 3], [-2, 2]]))
  check('em cima de um bloco também para na linha', toRuns([W('x', 1, 0, 2, { y: 2, foot: 2 })]).every(r => r.a0 >= 0.99 && r.a1 <= 3.01))

  const s0 = defaultState()
  const s1 = applyAction(s0, { type: 'addWalls', walls: a })
  check('ação põe paredes sem mexer no resto', s1.walls.length === 2 && s1.tokens === s0.tokens)
  check('trocar o mapa não tira as paredes', applyAction(s1, { type: 'setMap', map: { kind: 'placeholder', scale: 2 } }).walls === s1.walls)
  check('limpar tira todas', applyAction(s1, { type: 'clearWalls' }).walls.length === 0)
  check('só o mestre constrói', (['addWalls', 'eraseWalls', 'clearWalls'] as const).every(t => !canDo('jogador', { type: t, walls: a, spans: a } as never, s1)) && canDo('mestre', { type: 'clearWalls' }, s1))
  const { walls: _w, ...old } = JSON.parse(JSON.stringify(s0)) as TableState
  check('mesa salva antes do B-35 abre sem paredes', normalizeState(old as TableState).walls.length === 0 && parseState(old)?.walls.length === 0)
  check('trecho gigante vindo de fora é recusado', parseState({ ...s1, walls: [W('x', 0, 0, 1e9)] }) === null)
})

// clique num quadrado: põe, ou troca a peça que está ali
const putOpening = (ws: Wall[], l: Opening[], e: WallEdge, kind: 'door' | 'window', look: DoorLook = PLAIN) => put(ws, l, e, kind, look, openingAt(l, e) ?? null)

test('portas e janelas: regras (sem navegador)', () => {
  const E = (d: 'x' | 'z', x: number, z: number) => ({ d, x, z })
  const ws = [W('x', 0, 0, 6), W('z', 8, 0, 4, { h: 1 })]
  let o = putOpening(ws, [], E('x', 2, 0), 'door')
  check('porta entra fechada na parede', JSON.stringify(o) === JSON.stringify([{ d: 'x', x: 2, z: 0, kind: 'door', open: false, wide: false, metal: false, color: WOOD_COLOR, locked: false }]))
  check('a mesma peça de novo não muda nada', putOpening(ws, o, E('x', 2, 0), 'door') === o)
  check('janela em cima da porta troca a peça', (() => { const n = putOpening(ws, o, E('x', 2, 0), 'window'); return n.length === 1 && n[0].kind === 'window' })())
  check('sem parede não entra', putOpening(ws, o, E('x', 9, 0), 'door') === o && cantPlace(ws, o, E('x', 9, 0)) === 'nowall')
  check('parede baixa não aceita', putOpening(ws, o, E('z', 8, 1), 'door') === o && cantPlace(ws, o, E('z', 8, 1)) === 'low')
  o = setDoor(o, E('x', 2, 0), { open: true })
  check('porta abre', o[0].open && setDoor(o, E('x', 2, 0), { open: true }) === o)
  o = putOpening(ws, o, E('x', 4, 0), 'window')
  check('janela não abre', setDoor(o, E('x', 4, 0), { open: true }) === o)
  check('mover pra cima de outra peça não vale', moveOpening(ws, o, E('x', 2, 0), E('x', 4, 0)) === o)
  o = moveOpening(ws, o, E('x', 2, 0), E('x', 0, 0))
  check('mover leva a porta aberta junto', o.length === 2 && o.some(it => it.x === 0 && it.kind === 'door' && it.open) && !o.some(it => it.x === 2))
  const long = Array.from({ length: 6 }, (_, i) => W('x', 0, i, 20))
  const full = long.flatMap(w => Array.from({ length: 20 }, (_, i) => E('x', i, w.z))).slice(0, MAX_OPENINGS).reduce<Opening[]>((l, e) => putOpening(long, l, e, 'door'), [])
  check('no limite não entra mais, mas dá pra trocar', full.length === MAX_OPENINGS && putOpening(long, full, E('x', 5, 5), 'door') === full && putOpening(long, full, E('x', 0, 0), 'window') !== full)
  check('peça fica se a parede dela fica', fitOpenings(ws, o) === o)

  const run = (st: TableState, ...as: Action[]) => as.reduce(applyAction, st)
  const s1 = run(defaultState(), { type: 'addWalls', walls: ws }, { type: 'putOpening', at: E('x', 2, 0), kind: 'door', look: PLAIN, over: null }, { type: 'putOpening', at: E('x', 4, 0), kind: 'window', look: PLAIN, over: null })
  check('apagar a parede leva a peça', run(s1, { type: 'eraseWalls', spans: [{ ...E('x', 1, 0), len: 2 }], openings: [] }).openings.length === 1)
  const s2 = run(s1, { type: 'eraseWalls', spans: [], openings: [E('x', 2, 0)] })
  check('apagar só a peça deixa a parede', s2.openings.length === 1 && s2.walls === s1.walls)
  check('abaixar a parede tira a peça dela', run(s1, { type: 'addWalls', walls: [W('x', 2, 0, 1, { h: 0.6 })] }).openings.length === 1)
  check('trocar a cor da parede não mexe na peça', run(s1, { type: 'addWalls', walls: [W('x', 0, 0, 6, { color: '#000000' })] }).openings === s1.openings)
  check('limpar leva tudo', run(s1, { type: 'clearWalls' }).openings.length === 0)
  check('só o mestre põe, move, abre e destranca', (['putOpening', 'moveOpening', 'setDoor', 'unlockDoor'] as const).every(t => !canDo('jogador', { type: t, at: E('x', 2, 0), from: E('x', 2, 0), to: E('x', 1, 0), open: true, kind: 'door' } as never, s1)))
  const { openings: _o, ...old } = JSON.parse(JSON.stringify(s1)) as TableState
  check('mesa salva só com paredes abre sem peças', normalizeState(old as TableState).openings.length === 0 && parseState(old)?.openings.length === 0 && parseState(old)?.walls.length === 2)
})

test('variações de porta: regras (sem navegador)', () => {
  const E = (x: number, z = 0): WallEdge => ({ d: 'x', x, z })
  const ws = [W('x', 0, 0, 4), W('x', 4, 0, 2, { color: '#111111' }), W('x', 6, 0, 2, { h: 1.3 })]
  const wide = { ...PLAIN, wide: true }, locked = { ...PLAIN, locked: true }
  let o = putOpening(ws, [], E(1), 'door', wide)
  check('dupla ocupa 2 quadrados', openingAt(o, E(1)) === o[0] && openingAt(o, E(2)) === o[0] && !openingAt(o, E(3)) && !openingAt(o, E(0)))
  check('nada entra na segunda metade', cantPlace(ws, o, E(2)) === 'taken' && cantPlace(ws, o, E(0), true) === 'taken' && !cantPlace(ws, o, E(3), true))
  check('dupla pode pegar duas cores de parede, mas não duas alturas', !cantPlace(ws, [], E(3), true) && cantPlace(ws, [], E(5), true) === 'narrow' && cantPlace(ws, [], E(7), true) === 'narrow')
  check('na ponta da parede ela encosta pro outro lado', spotFor(ws, [], E(5), true).x === 4 && spotFor(ws, [], E(0), true).x === 0)
  check('mover a dupla 1 quadrado passa por cima dela mesma', moveOpening(ws, o, E(1), E(2))[0].x === 2 && moveOpening(ws, o, E(2), E(0))[0].x === 0)
  check('apagar por qualquer metade tira a dupla', applyAction({ ...defaultState(), walls: ws, openings: o }, { type: 'eraseWalls', spans: [], openings: [E(2)] }).openings.length === 0)
  check('parede apagada ou mais baixa em uma metade tira a dupla', fitOpenings(eraseWalls(ws, [{ ...E(2), len: 1 }]), o).length === 0 && fitOpenings(addWalls(ws, [W('x', 2, 0, 1, { h: 1.4 })]), o).length === 0)
  check('dupla não passa por cima de duas peças', (() => { const two = putOpening(ws, putOpening(ws, [], E(1), 'door'), E(2), 'window'); return put(ws, two, E(1), 'door', wide, E(1)) === two })())

  o = setDoor(putOpening(ws, [], E(1), 'door'), E(1), { open: true })
  const red = putOpening(ws, o, E(1), 'door', { ...PLAIN, metal: true, color: '#aa0000' })
  check('trocar material e cor não fecha a porta', red.length === 1 && red[0].open && red[0].metal && red[0].color === '#aa0000')
  o = putOpening(ws, o, E(1), 'door', locked)
  check('trancar fecha a porta', o[0].locked && !o[0].open)
  check('trancada não abre', setDoor(o, E(1), { open: true }) === o)
  const free = setDoor(o, E(1), { locked: false })
  check('destrancar deixa abrir, sem abrir sozinha', !free[0].locked && !free[0].open && setDoor(free, E(1), { open: true })[0].open)
  check('janela ignora as variações', (() => { const n = putOpening(ws, [], E(1), 'window', { wide: true, metal: true, color: '#aa0000', locked: true })[0]; return !n.wide && !n.metal && !n.locked })())

  const s1 = { ...defaultState(), walls: ws, openings: red }
  const old = JSON.parse(JSON.stringify(s1)) as TableState
  for (const it of old.openings as Partial<Opening>[]) { delete it.wide; delete it.metal; delete it.color; delete it.locked }
  check('porta salva antes das variações abre simples, de madeira', [normalizeState(old), parseState(old)].every(st => { const d = st?.openings[0]; return !!d && d.open && !d.wide && !d.metal && !d.locked && d.color === WOOD_COLOR }))
  check('as variações chegam inteiras no jogador', JSON.stringify(parseState(s1)?.openings[0]) === JSON.stringify(red[0]) || ['wide', 'metal', 'color', 'locked', 'open', 'x'].every(k => parseState(s1)?.openings[0][k as keyof Opening] === red[0][k as keyof Opening]))
})

type Stats = { calc: number; low: number; runs: number; pieces: number; shakes: number; info: () => { calls: number; triangles: number } }
type G = { __mesaWalls: Stats; __mesaNet: { state?: TableState; emit: (t: string, d: unknown) => void } }
const stats = (p: Page) => p.evaluate(() => { const s = (globalThis as unknown as G).__mesaWalls; return { calc: s.calc, low: s.low, runs: s.runs, pieces: s.pieces, shakes: s.shakes, ...s.info() } })
const walls = (p: Page) => p.evaluate(() => (globalThis as unknown as G).__mesaNet.state?.walls ?? [])
const view = (p: Page) => p.locator('.wall-view')
const cells = async (p: Page) => Number(await p.locator('.stage').getAttribute('data-walls'))

// zoom (negativo aproxima) e giro em graus, com o mouse de verdade no meio da mesa
const wheel = async (p: Page, n: number) => { for (let k = 0; k < Math.abs(n); k++) { await p.mouse.move(660, 400); await p.mouse.wheel(0, n < 0 ? -240 : 240); await p.waitForTimeout(60) } }
const turn = async (p: Page, deg: number) => {
  const h = (await p.locator('.stage').boundingBox())!.height, dx = (deg / 360) * h
  await p.mouse.move(660, 400); await p.mouse.down({ button: 'middle' }); await p.mouse.move(660 - dx, 400, { steps: 8 }); await p.mouse.up({ button: 'middle' })
  await p.waitForTimeout(700) // passo do mouse: a câmera ainda desliza um pouco depois de soltar
}

test('paredes: construir e apagar entre mestre e jogador (B-35)', async ({ browser }) => {
  const { ctx, host, player, code, errors } = await openPair(browser)
  const at = await projector(host)
  const both = (n: number) => until(async () => (await cells(host)) === n && (await cells(player)) === n)
  const drag = async (a: [number, number], b: [number, number], mid?: () => Promise<void>) => {
    await host.mouse.move(...a); await host.mouse.down()
    await host.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 4 })
    await host.mouse.move(...b, { steps: 4 })
    if (mid) await mid()
    await host.mouse.up()
  }

  await player.keyboard.press('w')
  check('W não faz nada pro jogador', (await player.locator('.tool-btn.on').getAttribute('data-tool')) === 'select' && (await player.locator('.build-opts').count()) === 0)
  await host.keyboard.press('w')
  check('W ativa o Construir do mestre', (await host.locator('.tool-btn.on').getAttribute('data-tool')) === 'build')

  // ---- desenhar ----
  let label = ''
  await drag(at(-6, -3), at(0, -3), async () => { await until(async () => (await textOf(host.locator('.wall-label'))) !== ''); label = await textOf(host.locator('.wall-label')) })
  check('mostra o tamanho enquanto puxa', label === '6 q · 9 m', label)
  check('parede chega nos dois', await both(6))
  check('reta vira um trecho só, no lugar certo', JSON.stringify((await walls(player)).map(({ d, x, z, len, y, h }) => ({ d, x, z, len, y, h }))) === JSON.stringify([{ d: 'x', x: -6, z: -3, len: 6, y: 0, h: 1.6 }]), JSON.stringify(await walls(player)))
  await drag(at(-6, -3), at(-6, 3))
  await drag(at(-6, 3), at(0, 3))
  await drag(at(0, 3), at(0, -3))
  check('sala fechada: 4 trechos', await both(24) && (await walls(host)).length === 4)
  // ---- visualização: inteiras (padrão), corte, baixas ----
  await host.mouse.move(...at(6, 8))
  await host.waitForTimeout(400) // fixa de propósito: prova que nenhuma abaixou sozinha
  check('começa com todas inteiras, nos dois', (await view(host).getAttribute('data-view')) === 'up' && (await stats(host)).low === 0 && (await stats(player)).low === 0)
  await host.screenshot({ path: path.join(OUT, 'paredes_sala.png') })
  await view(host).click()
  await host.waitForTimeout(400) // fixa de propósito: prova que de longe NENHUMA abaixa
  check('baixas de perto: de longe ficam inteiras', (await view(host).getAttribute('data-view')) === 'cut' && (await stats(host)).low === 0)
  await wheel(host, -8)
  check('chegou perto: abaixa só a da frente', await until(async () => (await stats(host)).low === 1), JSON.stringify(await stats(host)))
  await host.waitForTimeout(600) // fixa de propósito: a animação termina antes do print
  await host.screenshot({ path: path.join(OUT, 'paredes_corte.png') })
  await turn(host, 45)
  check('girou pela quina: abaixam as duas da frente', await until(async () => (await stats(host)).low === 2), JSON.stringify(await stats(host)))
  await host.screenshot({ path: path.join(OUT, 'paredes_quina.png') })
  await turn(host, 45)
  check('girou mais: só a que ficou na frente', await until(async () => (await stats(host)).low === 1), JSON.stringify(await stats(host)))
  await host.screenshot({ path: path.join(OUT, 'paredes_lado.png') })
  await wheel(host, 30)
  check('afastou: todas levantam', await until(async () => (await stats(host)).low === 0), JSON.stringify(await stats(host)))
  await host.screenshot({ path: path.join(OUT, 'paredes_longe.png') })
  await host.locator('button', { hasText: 'Perspectiva' }).click()
  await view(host).click()
  check('baixas: abaixa todas', await until(async () => (await stats(host)).low === 4), JSON.stringify(await stats(host)))
  await host.waitForTimeout(600) // fixa de propósito: a animação termina antes do print
  await host.screenshot({ path: path.join(OUT, 'paredes_baixas.png') })
  check('a escolha é de cada um: o jogador continua vendo inteiras', (await stats(player)).low === 0 && (await view(player).getAttribute('data-view')) === 'up')
  await view(host).click()
  check('mais um clique volta pras inteiras', await until(async () => (await stats(host)).low === 0))
  const opts = (await host.locator('.build-opts').boundingBox())!, chat = (await host.locator('.panel.chat').boundingBox())!
  check('as opções não ficam embaixo do chat', opts.x + opts.width <= chat.x, `${opts.x + opts.width} / ${chat.x}`)

  // ---- Esc no meio desiste ----
  await host.mouse.move(...at(2, 8)); await host.mouse.down(); await host.mouse.move(...at(8, 8), { steps: 5 })
  await host.keyboard.press('Escape'); await host.mouse.up()
  // ---- trocar de ferramenta no meio também ----
  await host.mouse.move(...at(2, 8)); await host.mouse.down(); await host.mouse.move(...at(8, 8), { steps: 5 })
  await host.keyboard.press('h'); await host.mouse.up(); await host.keyboard.press('w')
  await host.waitForTimeout(400) // fixa de propósito: prova que NADA entrou
  check('Esc ou trocar de ferramenta no meio desiste', (await cells(host)) === 24, `${await cells(host)}`)
  check('construir não mexeu nos tokens nem abriu painel', (await host.locator('.panel.right').count()) === 0)

  // ---- cor e altura, inclusive por cima de parede pronta ----
  await host.locator('.build-opts .sw').nth(3).click()
  await host.locator('.wall-height input').fill('0.8')
  check('altura aparece em metros', (await textOf(host.locator('.wall-height b'))) === '1,2 m')
  await drag(at(-5, -3), at(-3, -3))
  check('por cima de uma parede pronta troca a cor e a altura', await until(async () => { const l = await walls(player); return l.length === 6 && l.some(w => w.h === 0.8 && w.len === 2 && w.color === '#8f4a3a') }), JSON.stringify(await walls(player)))
  check('sem somar parede em cima de parede', await both(24))
  // parede encostada na parede do próprio mapa nasce no chão, não em cima dela
  await drag(at(-9, -12), at(-5, -12))
  check('em cima da parede do mapa nasce no chão', await until(async () => (await walls(host)).some(w => w.z === -12 && w.y === 0)), JSON.stringify((await walls(host)).filter(w => w.z === -12)))
  await both(28)

  // ---- apagar por cima (na altura da parede, não no chão) ----
  await host.locator('[data-mode="erase"]').click()
  await host.mouse.move(...at(-4.5, -3, 0.4)); await host.mouse.down(); await host.mouse.move(...at(-1.5, -3, 0.4), { steps: 3 })
  await host.waitForTimeout(150) // passo do mouse
  await host.screenshot({ path: path.join(OUT, 'paredes_apagando.png') })
  await host.mouse.up()
  check('apagar arrastando tira só o que o mouse passou', await both(24), `${await cells(host)}`)
  await host.mouse.click(...at(6, 8))
  await host.waitForTimeout(400) // fixa de propósito: prova que NADA foi apagado
  check('clicar no vazio não apaga nada', (await cells(host)) === 24)

  // ---- jogador forjando pedido ----
  await player.evaluate(() => { const n = (globalThis as unknown as G).__mesaNet
    n.emit('draw', { type: 'clearWalls' }); n.emit('draw', { type: 'addWalls', walls: [{ d: 'x', x: 0, z: 0, len: 3, y: 0, h: 1, color: '#ffffff' }] }) })
  await host.waitForTimeout(800) // fixa de propósito: prova que o mestre NÃO aplicou
  check('pedido forjado de jogador é ignorado', (await cells(host)) === 24)

  // ---- token atrás de parede continua clicável ----
  await host.keyboard.press('v')
  const [tx, ty] = await tagPos(host, 'Kira')
  await host.mouse.click(tx + 52, ty + 100)
  check('no Selecionar os tokens funcionam como antes', await until(async () => (await host.locator('.panel.right').count()) === 1))
  await host.keyboard.press('Escape')

  // ---- salva e volta ----
  await until(async () => ((await savedState(host)) as unknown as TableState).walls?.length > 0)
  const before = JSON.stringify(await walls(host))
  await until(async () => JSON.stringify(((await savedState(host)) as unknown as TableState).walls) === before)
  await view(player).click()
  await player.reload()
  await player.fill('.field input', 'Ana'); await player.click("button:has-text('Entrar')"); await player.waitForSelector('.tag')
  check('quem entra depois vê as paredes', await until(async () => JSON.stringify(await walls(player)) === before), code)
  check('a visualização fica lembrada', (await view(player).getAttribute('data-view')) === 'cut')

  // ---- limpar, com confirmação ----
  await host.keyboard.press('w')
  await host.locator('[data-mode="erase"]').click()
  await host.locator('.clear-walls').click()
  check('Limpar paredes pede confirmação', (await host.locator('.clear-walls-yes').count()) === 1 && (await cells(host)) === 24)
  await host.locator('.clear-walls-yes').click()
  check('Limpar paredes tira todas nos dois', await both(0), `mestre ${await cells(host)}, jogador ${await cells(player)}`)
  // celular: sem a barra, o botão fica no painel Visão
  await player.setViewportSize({ width: 390, height: 800 })
  await player.locator('[aria-label="Fechar chat"]').click()
  await player.locator('.panel.left .wall-view').click()
  check('no celular o botão fica no painel Visão', (await view(player).count()) === 1 && (await textOf(view(player))).trim() === 'Paredes baixas', await textOf(view(player)))
  await player.screenshot({ path: path.join(OUT, 'paredes_celular.png') })
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('portas e janelas: pôr, mover, abrir e apagar (B-35)', async ({ browser }) => {
  const { ctx, host, player, code, errors } = await openPair(browser)
  const at = await projector(host)
  const list = (p: Page) => p.evaluate(() => (globalThis as unknown as G).__mesaNet.state?.openings ?? [])
  const both = (f: (l: Opening[]) => boolean) => until(async () => f(await list(host)) && f(await list(player)))
  const is = (o: Opening | undefined, d: string, x: number, z: number) => !!o && o.d === d && o.x === x && o.z === z
  const drag = async (a: [number, number], b: [number, number]) => { await host.mouse.move(...a); await host.mouse.down(); await host.mouse.move(...b, { steps: 8 }); await host.mouse.up() }
  const mode = (m: string) => host.locator(`[data-mode="${m}"]`).click()

  await host.keyboard.press('w')
  await drag(at(-5, -3), at(1, -3)); await drag(at(1, -3), at(1, 3)); await drag(at(-5, 3), at(1, 3)); await drag(at(-5, -3), at(-5, 3))
  await until(async () => (await cells(player)) === 24)

  // ---- pôr ----
  await mode('door')
  await host.mouse.move(...at(-0.5, 3, 0.8)); await host.waitForTimeout(150) // passo do mouse: a prévia aparece
  await host.screenshot({ path: path.join(OUT, 'porta_previa.png') })
  await host.mouse.click(...at(-0.5, 3, 0.8))
  check('clicar na parede põe a porta, nos dois', await both(l => l.length === 1 && l[0].kind === 'door' && !l[0].open && is(l[0], 'x', -1, 3)), JSON.stringify(await list(player)))
  await mode('window')
  await host.mouse.click(...at(-2.5, -3, 0.8))
  await until(async () => (await list(host)).length === 2)
  await host.mouse.click(...at(1, 0.5, 0.8))
  check('janela nas duas direções de parede', await both(l => l.length === 3 && l.some(o => o.kind === 'window' && is(o, 'x', -3, -3)) && l.some(o => o.kind === 'window' && is(o, 'z', 1, 1))), JSON.stringify(await list(player)))
  await host.mouse.click(...at(6, 7))
  await host.waitForTimeout(400) // fixa de propósito: prova que NADA entrou
  check('clicar fora de parede não põe nada', (await list(host)).length === 3)
  await host.screenshot({ path: path.join(OUT, 'portas_fechada.png') })

  // ---- abrir e fechar: só o mestre, no Selecionar ----
  await player.mouse.click(...at(-0.5, 3, 0.6))
  await player.evaluate(() => { const n = (globalThis as unknown as G).__mesaNet; for (const t of ['draw', 'patch', 'move']) n.emit(t, { type: 'setDoor', at: { d: 'x', x: -1, z: 3 }, open: true }) })
  await host.waitForTimeout(800) // fixa de propósito: prova que o mestre NÃO abriu
  check('jogador não abre porta, nem clicando nem forjando', !(await list(host)).some(o => o.open))
  await host.keyboard.press('v')
  await host.mouse.move(...at(-0.4, 3, 0.5)); await host.waitForTimeout(80); await host.mouse.move(...at(-0.5, 3, 0.6))
  check('mãozinha em cima da porta', await until(async () => (await host.locator('.stage').evaluate(el => (el as HTMLElement).style.cursor)) === 'pointer'))
  await host.mouse.click(...at(-0.5, 3, 0.6))
  check('clique do mestre abre a porta pra todos', await both(l => l.some(o => o.kind === 'door' && o.open)))
  await host.waitForTimeout(700) // fixa de propósito: a animação termina antes do print
  await host.screenshot({ path: path.join(OUT, 'portas_aberta.png') })
  await player.screenshot({ path: path.join(OUT, 'portas_jogador.png') })
  await host.mouse.click(...at(-2.5, -3, 0.8))
  await host.waitForTimeout(400) // fixa de propósito: prova que a janela NÃO abre
  check('clicar na janela não faz nada', (await list(host)).filter(o => o.open).length === 1)
  await host.mouse.click(...at(-0.5, 3, 0.6))
  check('clicar no vão fecha a porta', await both(l => !l.some(o => o.open)))

  // ---- mover ----
  await host.keyboard.press('w'); await mode('door')
  await drag(at(-0.5, 3, 0.8), at(-3.5, 3, 0.8))
  check('arrastar leva a porta pra outro lugar', await both(l => l.length === 3 && l.some(o => o.kind === 'door' && is(o, 'x', -4, 3))), JSON.stringify(await list(player)))
  await drag(at(-2.5, -3, 0.8), at(1, 0.5, 0.8))
  await host.waitForTimeout(400) // fixa de propósito: prova que NÃO empilhou
  check('peça não vai pra cima de outra', (await list(host)).length === 3 && (await list(host)).some(o => is(o, 'x', -3, -3)))
  await drag(at(-3.5, 3, 0.8), at(6, 7))
  await host.waitForTimeout(400) // fixa de propósito: prova que a porta NÃO saiu do lugar
  check('soltar fora de parede desiste', (await list(host)).some(o => o.kind === 'door' && is(o, 'x', -4, 3)))
  await host.mouse.move(...at(-3.5, 3, 0.8)); await host.mouse.down(); await host.mouse.move(...at(-1.5, 3, 0.8), { steps: 5 }); await host.keyboard.press('Escape'); await host.mouse.up()
  await host.waitForTimeout(400) // fixa de propósito: prova que a porta NÃO saiu do lugar
  check('Esc no meio desiste', (await list(host)).some(o => o.kind === 'door' && is(o, 'x', -4, 3)))

  // ---- visualização: a peça acompanha a parede ----
  await view(host).click(); await view(host).click()
  await until(async () => (await stats(host)).low === 4)
  await host.waitForTimeout(700) // fixa de propósito: a animação termina antes do print
  await host.screenshot({ path: path.join(OUT, 'portas_baixas.png') })
  await view(host).click()
  await host.waitForTimeout(700) // fixa de propósito: as paredes terminam de subir antes do próximo clique

  // ---- quem entra depois vê igual ----
  const before = JSON.stringify(await list(host))
  await until(async () => JSON.stringify(((await savedState(host)) as unknown as TableState).openings) === before)
  await player.reload()
  await player.fill('.field input', 'Ana'); await player.click("button:has-text('Entrar')"); await player.waitForSelector('.tag')
  check('quem entra depois vê as peças', await until(async () => JSON.stringify(await list(player)) === before), code)

  // ---- apagar: a peça sai primeiro, a parede fica ----
  await mode('erase')
  await host.mouse.click(...at(-3.5, 3, 0.8))
  check('apagar em cima da porta tira só a porta', await both(l => l.length === 2 && !l.some(o => o.kind === 'door')) && (await cells(host)) === 24)
  await host.mouse.click(...at(-3.5, 3, 0.8))
  check('de novo no mesmo lugar sai a parede', await until(async () => (await cells(player)) === 23))
  // ---- parede baixa: avisa e não põe ----
  await mode('wall'); await host.locator('.wall-height input').fill('0.8')
  await drag(at(-2, 3), at(1, 3))
  await until(async () => (await walls(host)).some(w => w.h === 0.8))
  await mode('door'); await host.mouse.click(...at(-0.5, 3, 0.4))
  check('parede baixa avisa e não aceita', await until(async () => (await textOf(host.locator('body'))).includes('baixa demais')) && (await list(host)).length === 2)
  await mode('erase'); await host.locator('.clear-walls').click(); await host.locator('.clear-walls-yes').click()
  check('Limpar paredes leva as peças', await both(l => l.length === 0))
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('variações de porta: dupla, metal, cor e trancada (B-55)', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser)
  const at = await projector(host)
  const list = (p: Page) => p.evaluate(() => (globalThis as unknown as G).__mesaNet.state?.openings ?? [])
  const both = (f: (l: Opening[]) => boolean) => until(async () => f(await list(host)) && f(await list(player)))
  const opt = (sel: string) => host.locator(`.build-opts ${sel}`).click()
  const drag = async (a: [number, number], b: [number, number]) => { await host.mouse.move(...a); await host.mouse.down(); await host.mouse.move(...b, { steps: 8 }); await host.mouse.up() }
  const shakes = async (p: Page) => (await stats(p)).shakes
  const S = at(-2.5, -1, 0.5), D = at(1, -1, 0.5) // porta simples em x=-3, dupla em x=0

  await host.keyboard.press('w')
  await drag(at(-5, -1), at(4, -1))
  await until(async () => (await cells(player)) === 9)
  await opt('[data-mode="door"]')
  await host.mouse.click(...S)
  await both(l => l.length === 1)
  await opt('[data-door="size-1"]'); await opt('[data-door="material-1"]')
  check('metal já vem com a cor de metal', (await host.locator('.build-opts .sw.on').getAttribute('aria-label')) === `Cor da porta ${METAL_COLOR}`)
  const opts = (await host.locator('.build-opts').boundingBox())!, chat = (await host.locator('.panel.chat').boundingBox())!
  check('as opções da porta não ficam embaixo do chat', opts.x + opts.width <= chat.x, `${opts.x + opts.width} / ${chat.x}`)
  await host.mouse.click(...at(0.5, -1, 0.5))
  check('dupla de metal, nos dois', await both(l => l.length === 2 && l[1].wide && l[1].metal && l[1].x === 0), JSON.stringify(await list(player)))

  // ---- clicar numa porta pronta aplica o painel ----
  await opt('[data-door="size-0"]'); await opt('[data-door="material-0"]'); await opt('.sw:nth-child(4)'); await opt('.lock')
  await host.mouse.click(...S)
  check('porta pronta ganha cor e cadeado', await both(l => l.length === 2 && l.some(o => o.x === -3 && o.locked && !o.metal && o.color === '#8f4a3a')), JSON.stringify(await list(player)))
  await host.mouse.move(...at(3, 8)); await host.waitForTimeout(300) // passo do mouse: a prévia some antes do print
  await host.screenshot({ path: path.join(OUT, 'portas_variacoes.png') })

  // ---- jogador tenta a trancada ----
  const p0 = await shakes(player), h0 = await shakes(host)
  await player.mouse.move(S[0] + 3, S[1]); await player.waitForTimeout(80); await player.mouse.move(...S)
  check('mãozinha do jogador na trancada', await until(async () => (await player.locator('.stage').evaluate(el => (el as HTMLElement).style.cursor)) === 'pointer'))
  await player.mouse.click(...S)
  check('jogador tenta: treme pra todos', await until(async () => (await shakes(player)) === p0 + 1 && (await shakes(host)) === h0 + 1), `${await shakes(player)} ${await shakes(host)}`)
  check('não abre, e o jogador não vê Destrancar', !(await list(host)).some(o => o.open) && (await player.locator('.unlock-door').count()) === 0 && (await host.locator('.unlock-door').count()) === 0)
  await player.mouse.click(...D)
  await player.waitForTimeout(600) // fixa de propósito: prova que a destrancada NÃO responde pro jogador
  check('porta destrancada não responde pro jogador', !(await list(host)).some(o => o.open) && (await shakes(player)) === p0 + 1)
  // celular: um toque parado tenta; arrastar o dedo é da câmera
  const cdp = await ctx.newCDPSession(player)
  const touch = (type: string, x?: number, y?: number) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: x === undefined ? [] : [{ x, y: y! }] })
  await touch('touchStart', ...S); await touch('touchMove', S[0] + 60, S[1]); await touch('touchEnd')
  await player.waitForTimeout(700) // fixa de propósito: prova que o arrasto NÃO tenta abrir
  check('arrastar o dedo na porta não tenta abrir', (await shakes(player)) === p0 + 1)
  await player.locator('button', { hasText: 'Perspectiva' }).click(); await player.waitForTimeout(700) // passo: a câmera volta pro lugar
  await touch('touchStart', ...S); await touch('touchEnd')
  check('no toque, um toque na trancada também tenta', await until(async () => (await shakes(player)) === p0 + 2), `${await shakes(player)}`)
  await player.waitForTimeout(600) // o limite entre duas tentativas é a regra
  // insistindo e forjando
  const h1 = await shakes(host)
  await player.evaluate(() => { const n = (globalThis as unknown as G).__mesaNet
    for (let i = 0; i < 20; i++) n.emit('knock', { d: 'x', x: -3, z: -1 })
    for (const t of ['draw', 'patch', 'move', 'knock']) { n.emit(t, { type: 'unlockDoor', at: { d: 'x', x: -3, z: -1 } }); n.emit(t, { type: 'setDoor', at: { d: 'x', x: -3, z: -1 }, open: true }) } })
  await host.waitForTimeout(900) // fixa de propósito: prova que o mestre NÃO obedeceu
  check('insistir não passa do limite, e pedido forjado não destranca', (await shakes(host)) <= h1 + 2 && (await list(host)).some(o => o.locked && !o.open), `${h1} -> ${await shakes(host)}`)

  // ---- mestre: treme, aparece o Destrancar ----
  await host.keyboard.press('v')
  await host.mouse.click(...S)
  check('mestre na trancada: treme e aparece Destrancar', await until(async () => (await host.locator('.unlock-door').count()) === 1) && (await list(host)).every(o => !o.open))
  await host.screenshot({ path: path.join(OUT, 'portas_destrancar.png') })
  await host.mouse.click(...at(3, 8))
  check('clicar fora esconde o botão', await until(async () => (await host.locator('.unlock-door').count()) === 0))
  await host.waitForTimeout(500) // o limite entre duas tentativas é a regra
  await host.mouse.click(...S)
  await host.locator('.unlock-door').click()
  check('Destrancar tira o cadeado, sem abrir', await both(l => l.every(o => !o.locked && !o.open)) && (await host.locator('.unlock-door').count()) === 0)
  await host.mouse.click(...S)
  check('destrancada abre no clique', await both(l => l.some(o => o.x === -3 && o.open)))
  await host.mouse.click(...D)
  check('a dupla abre', await both(l => l.every(o => o.open)))
  await host.waitForTimeout(700) // fixa de propósito: a animação termina antes do print
  await host.screenshot({ path: path.join(OUT, 'portas_variacoes_abertas.png') })
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('paredes: peso da mesa cheia (B-35)', async ({ browser }) => {
  const { ctx, host, player, code, errors } = await openPair(browser)
  // a mesa vazia, com uma parede só pra ligar a medição
  const load = async (list: Wall[], openings: Opening[] = []) => {
    await host.locator('button', { hasText: 'Sair da mesa' }).click()
    await host.waitForSelector('text=Retomar mesa')
    await host.evaluate(([c, l, o]) => { const k = 'mesa-db:mesas/' + c, s = JSON.parse(localStorage.getItem(k)!); s.boards[0].walls = l; s.boards[0].openings = o; s.rev++; localStorage.setItem(k, JSON.stringify(s)) }, [code, list, openings] as const)
    await host.locator('button', { hasText: 'Retomar mesa' }).click()
    await host.waitForSelector('.tag')
    await until(async () => (await stats(host)).runs === list.length && (await cells(player)) === wallCells(list))
    await host.waitForTimeout(1500) // fixa de propósito: a cena assenta antes de medir
    return stats(host)
  }
  const frames = (p: Page) => p.evaluate(() => new Promise<number>(r => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 4000) requestAnimationFrame(f); else r(n / 4) }; requestAnimationFrame(f) }))
  const empty = await load([])
  const f0 = await frames(host)
  // o caso do print do Miguel (16/12): paredes soltas vistas ao longo, de perto
  await load([W('z', -3, -3, 6), W('z', -1, -3, 6), W('z', 1, -3, 6), W('x', 1, 3, 4)])
  await view(host).click(); await wheel(host, -8)
  check('paredes soltas vistas ao longo abaixam de perto', await until(async () => (await stats(host)).low === 4), JSON.stringify(await stats(host)))
  await host.waitForTimeout(600) // fixa de propósito: a animação termina antes do print
  await host.screenshot({ path: path.join(OUT, 'paredes_soltas.png') })
  await view(host).click(); await view(host).click()
  // o pior caso: 600 pedaços soltos, cada um de uma cor, nenhum juntando com o vizinho
  const worst: Wall[] = []
  for (let z = -12; z <= 12 && worst.length < MAX_WALL_CELLS; z++) for (let x = -12; x < 12 && worst.length < MAX_WALL_CELLS; x++) worst.push(W('x', x, z, 1, { color: (x + z) % 2 ? '#8c8276' : '#7a5236' }))
  const full = await load(worst, worst.slice(0, MAX_OPENINGS).map((w, i) => ({ d: w.d, x: w.x, z: w.z, kind: i % 2 ? 'window' as const : 'door' as const, open: i % 4 === 0, wide: false, metal: i % 4 === 0, color: METAL_COLOR, locked: i % 4 === 2 })))
  const f1 = await frames(host)
  console.log(`  vazia: ${JSON.stringify(empty)} ${f0} q/s\n  cheia: ${JSON.stringify(full)} ${f1} q/s (sem placa de vídeo)`)
  check('mesa cheia, com portas e janelas, gasta no máximo 2 desenhos a mais que a vazia', full.calls - empty.calls <= 2 && full.runs === worst.length, `${empty.calls} -> ${full.calls}`)
  const c1 = (await stats(host)).calc
  await host.locator('button', { hasText: 'De cima' }).click(); await host.locator('button', { hasText: 'Perspectiva' }).click()
  await host.waitForTimeout(500) // fixa de propósito: prova que a câmera NÃO gerou conta
  check('paredes inteiras: mexer a câmera não gasta conta nenhuma', (await stats(host)).calc === c1)
  await view(host).click()
  check('baixas de perto numa mesa cheia', await until(async () => (await stats(host)).low > 50), JSON.stringify(await stats(host)))
  const c0 = (await stats(host)).calc
  await host.waitForTimeout(1500) // fixa de propósito: prova que parado NÃO faz conta
  check('câmera parada não gasta conta nenhuma', (await stats(host)).calc === c0)
  await host.screenshot({ path: path.join(OUT, 'paredes_cheia.png') })
  await host.locator('button', { hasText: 'De cima' }).click()
  check('de cima nenhuma parede fica rebaixada', await until(async () => (await stats(host)).low === 0), JSON.stringify(await stats(host)))
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})
