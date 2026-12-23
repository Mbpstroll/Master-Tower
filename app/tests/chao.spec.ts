// Testes do chão em blocos (B-54): regras sem navegador, a ferramenta entre mestre e jogador
// (tokens, objetos, paredes e portas acompanham) e o peso de uma mesa cheia.
import { test, type Page } from '@playwright/test'
import path from 'node:path'
import { applyAction } from '../src/table/actions'
import { addFloors, clampFloorH, eraseFloors, floorCells, floorHeights, MAX_FLOOR_CELLS, rectBetween } from '../src/table/floors'
import { PLAIN } from '../src/table/openings'
import { canDo } from '../src/table/permissions'
import { defaultState, normalizeState } from '../src/table/state'
import { parseState } from '../src/table/validate'
import { raiseWalls } from '../src/table/walls'
import type { Action, Floor, TableState, Wall } from '../src/table/types'
import { check, dragToken, openPair, OUT, projector, results, savedState, steady, synced, tagPos, textOf, until } from './helpers'

test.afterAll(() => {
  const failed = results.filter(r => !r.ok).length
  console.log(`\n${results.length - failed}/${results.length} verificações passaram`)
})

const F = (x: number, z: number, w: number, l: number, h = 1, color = '#8c8276'): Floor => ({ x, z, w, l, h, color })
const W = (d: 'x' | 'z', x: number, z: number, len: number, o: Partial<Wall> = {}): Wall => ({ d, x, z, len, y: 0, h: 1.6, color: '#8c8276', ...o })
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

const CLIMB = [F(-4, -4, 2, 4), F(-2, -4, 2, 3, 0.5), F(0, -4, 4, 1, 2), F(1, -3, 3, 1, 2), F(2, -2, 2, 1, 2), F(0, -1, 4, 1, 1)]

test('chão: regras (sem navegador)', () => {
  let f = addFloors([], [F(0, 0, 6, 4)])
  check('plataforma vira um item só', same(f, [F(0, 0, 6, 4)]), JSON.stringify(f))
  check('por cima igual não muda nada', addFloors(f, [F(1, 1, 2, 2)]) === f)
  check('continuar junta no mesmo item', same(addFloors(f, [F(0, 4, 6, 2)]), [F(0, 0, 6, 6)]))
  f = addFloors(f, [F(2, 1, 2, 2, 2, '#ff0000')])
  check('por cima troca altura e cor só ali', floorCells(f) === 24 && floorHeights(f).get('2|1') === 2 && floorHeights(f).get('1|1') === 1)
  check('voltar ao que era junta tudo de novo', same(addFloors(f, [F(2, 1, 2, 2)]), [F(0, 0, 6, 4)]), JSON.stringify(addFloors(f, [F(2, 1, 2, 2)])))
  check('apagar no meio deixa o buraco', floorCells(eraseFloors(f, [{ x: 2, z: 1, w: 2, l: 2 }])) === 20)
  check('apagar onde não tem nada não muda nada', eraseFloors(f, [{ x: 20, z: 20, w: 5, l: 5 }]) === f)
  const a = F(0, 0, 3, 3), b = F(3, 1, 2, 5, 2)
  check('a ordem de pôr não muda o resultado', same(addFloors(addFloors([], [a]), [b]), addFloors(addFloors([], [b]), [a])))
  check('altura em degraus, de 0 ao máximo', clampFloorH(0.7) === 0.5 && clampFloorH(-3) === 0 && clampFloorH(99) === 3 && clampFloorH(NaN) === 0)
  const full = addFloors([], [F(0, 0, 40, 40)])
  check('passando do limite nada entra, mas dá pra trocar', floorCells(full) === MAX_FLOOR_CELLS && addFloors(full, [F(50, 0, 1, 1)]) === full && addFloors(full, [F(0, 0, 1, 1, 2)]) !== full)
  check('retângulo do arrasto vale pros dois lados', same(rectBetween({ x: 3, z: 1 }, { x: -1, z: 2 }), { x: -1, z: 1, w: 5, l: 2 }))

  // paredes em cima do chão: parede em x de -2 a 6, plataforma de 0 a 4 encostada num lado só
  const ws = [W('x', -2, 0, 8)], up = raiseWalls(ws, [F(0, 0, 4, 2, 1.5)])
  check('na beirada a parede sobe só naquele pedaço', same(up.map(w => [w.x, w.len, w.y]), [[-2, 2, 0], [0, 4, 1.5], [4, 2, 0]]), JSON.stringify(up))
  check('vale pelos dois lados da linha, nas duas direções', raiseWalls(ws, [F(0, -2, 4, 2, 1.5)])[1].y === 1.5 && raiseWalls([W('z', 0, 0, 2)], [F(-1, 0, 1, 2)])[0].y === 1 && raiseWalls([W('z', 0, 0, 2)], [F(0, 0, 1, 2)])[0].y === 1)
  // mesa do Miguel (16/12): uma parede só, do chão até um bloco mais alto que ela. Sem pé, sobrava um vão no meio
  const climb = raiseWalls([W('x', -6, -2, 9)], CLIMB)
  check('parede que sobe nos blocos desce até o chão mais baixo em volta', same(climb.map(w => [w.x, w.len, w.y, w.foot]), [[-6, 2, 0, 0], [-4, 1, 1, 1], [-3, 1, 1, 0.5], [-2, 1, 0.5, 0], [-1, 1, 0.5, 0.5], [0, 1, 0, 0], [1, 2, 2, 2]]), JSON.stringify(climb))
  check('nenhum vão entre um pedaço e o vizinho', climb.every((w, i) => !i || Math.max(w.y - (w.foot ?? 0), climb[i - 1].y - (climb[i - 1].foot ?? 0)) < Math.min(w.y + w.h, climb[i - 1].y + climb[i - 1].h)))
  check('entre dois níveis fica no mais alto', raiseWalls([W('x', 0, 0, 1)], [F(0, 0, 1, 1, 2), F(0, -1, 1, 1, 1)])[0].y === 2)
  check('mapa mais alto que o chão continua valendo', raiseWalls([W('x', 0, 0, 1, { y: 2.5 })], [F(0, 0, 1, 1, 1)])[0].y === 2.5)

  const run = (st: TableState, ...as: Action[]) => as.reduce(applyAction, st)
  const at = (x: number) => ({ d: 'x' as const, x, z: 0 })
  const s1 = run(defaultState(), { type: 'addWalls', walls: ws }, { type: 'putOpening', at: at(0), kind: 'door', look: { ...PLAIN, wide: true }, over: null }, { type: 'putOpening', at: at(4), kind: 'window', look: PLAIN, over: null })
  const s2 = run(s1, { type: 'addFloors', floors: [F(0, 0, 4, 2)] })
  check('chão não mexe na parede guardada nem tira as peças', s2.walls === s1.walls && s2.openings.length === 2)
  check('porta dupla que ficou torta sai, o resto fica', run(s1, { type: 'addFloors', floors: [F(1, 0, 1, 1)] }).openings.length === 1)
  check('em cima do chão a dupla não entra torta', run(s2, { type: 'putOpening', at: at(3), kind: 'door', look: { ...PLAIN, wide: true }, over: null }).openings.length === 2)
  check('apagar tudo volta ao começo', run(s2, { type: 'eraseFloors', rects: s2.floors }).floors.length === 0)
  check('só o mestre põe e apaga chão', !canDo('jogador', { type: 'addFloors', floors: [a] }, s1) && !canDo('jogador', { type: 'eraseFloors', rects: [a] }, s1) && canDo('mestre', { type: 'addFloors', floors: [a] }, s1))
  const { floors: _f, ...old } = JSON.parse(JSON.stringify(s1)) as TableState
  check('mesa salva antes do B-54 abre sem chão', same(normalizeState(old as TableState).floors, []) && same(parseState(old)?.floors, []))
  check('o jogador recebe o chão inteiro', same(parseState(s2)?.floors, s2.floors))
  check('chão gigante vindo de fora é recusado', parseState({ ...s1, floors: [F(0, 0, 200, 200)] }) === null && parseState({ ...s1, floors: [F(0, 0, 1, 1, 50)] }) === null)
})

type G = { __mesaWalls: { low: number; info: () => { calls: number; triangles: number } }; __mesaNet: { state?: TableState; emit: (t: string, d: unknown) => void } }
const state = (p: Page) => p.evaluate(() => (globalThis as unknown as G).__mesaNet.state!)
const cells = async (p: Page) => Number(await p.locator('.stage').getAttribute('data-floors'))

test('chão: construir relevo entre mestre e jogador (B-54)', async ({ browser }) => {
  const { ctx, host, player, code, errors } = await openPair(browser)
  const at = await projector(host)
  const both = (n: number) => until(async () => (await cells(host)) === n && (await cells(player)) === n)
  const y = async (p: Page, id: string) => { const s = await state(p); return [...s.tokens, ...s.assets].find(t => t.id === id)?.y }
  const ys = (id: string, v: number) => until(async () => Math.abs((await y(host, id) ?? 99) - v) < 1e-3 && Math.abs((await y(player, id) ?? 99) - v) < 1e-3)
  const mode = (m: string) => host.locator(`[data-mode="${m}"]`).click()
  const height = (h: number) => host.locator('.floor-height input').fill(String(h))
  const drag = async (a: [number, number], b: [number, number], mid?: () => Promise<void>) => {
    await host.mouse.move(...a); await host.mouse.down(); await host.mouse.move(...b, { steps: 8 })
    if (mid) await mid()
    await host.mouse.up()
  }
  const shot = (p: Page, n: string) => p.screenshot({ path: path.join(OUT, n) })

  await host.keyboard.press('w'); await mode('floor')
  check('começa em um degrau (0,75 m)', (await textOf(host.locator('.floor-height b'))) === '0,75 m', await textOf(host.locator('.floor-height b')))
  const opts = (await host.locator('.build-opts').boundingBox())!, chat = (await host.locator('.panel.chat').boundingBox())!
  check('as opções não ficam embaixo do chat', opts.x + opts.width <= chat.x, `${opts.x + opts.width} / ${chat.x}`)

  // ---- item novo nasce em cima do bloco que está no meio da mesa ----
  await height(0.5)
  await drag(at(0.5, 0.5), at(2.5, 2.5)); await both(9)
  await host.keyboard.press('v')
  await host.locator('button', { hasText: 'Barril' }).first().click()
  check('objeto novo nasce em cima do chão', await until(async () => { const l = (await state(player)).assets; return l.length === 6 && Math.abs(l[5].y - 0.5) < 1e-3 }), JSON.stringify((await state(host)).assets.at(-1)))
  await host.keyboard.press('Escape')
  await host.keyboard.press('w'); await mode('floor')

  // ---- plataforma embaixo da Kira (1,5 ; 5,5), com o mouse longe dos tokens ----
  await height(1.5)
  let label = ''
  await drag(at(0.5, 3.5), at(4.5, 7.5), async () => { label = await textOf(host.locator('.floor-label')); await shot(host, 'chao_puxando.png') })
  check('mostra o tamanho enquanto puxa', label === '5 × 5 q · 7,5 × 7,5 m', label)
  check('chão chega nos dois, no lugar certo', (await both(34)) && (await state(player)).floors.some(f => same(f, F(0, 3, 5, 5, 1.5))), JSON.stringify((await state(player)).floors))
  check('token em cima sobe junto, pra todos', await ys('t3', 1.5), `${await y(player, 't3')}`)
  check('token de fora não sobe', Math.abs((await y(host, 't1'))!) < 1e-3)

  // ---- escada: degraus do lado, um clique cada ----
  await height(1); await host.mouse.click(...at(-0.5, 4.5))
  await both(35)
  await height(0.5); await host.mouse.click(...at(-1.5, 4.5))
  check('um clique põe um quadrado só', await both(36))
  const fl = (await state(host)).floors
  check('degraus no lugar certo', fl.some(f => same(f, F(-1, 4, 1, 1, 1))) && fl.some(f => same(f, F(-2, 4, 1, 1, 0.5))), JSON.stringify(fl))

  // ---- arrasto que começa em cima da plataforma não pula: pega o quadrado que está sob o mouse ----
  await host.locator('.build-opts .sw').nth(3).click(); await height(2)
  await drag(at(0.5, 3.5, 1.5), at(1.5, 4.5, 1.5))
  check('por cima troca altura e cor, sem somar quadrado', await until(async () => (await state(player)).floors.some(f => same(f, F(0, 3, 2, 2, 2, '#5f7a45')))) && await both(36), JSON.stringify((await state(player)).floors))
  // ---- rente ao chão: só a cor ----
  await height(0)
  check('altura zero diz "Rente"', (await textOf(host.locator('.floor-height b'))) === 'Rente')
  await drag(at(-5.5, -3.5), at(-2.5, -1.5))
  check('piso rente entra', await both(48))
  await host.keyboard.press('v')
  await host.mouse.move(...at(9, 2)); await host.waitForTimeout(500) // fixa de propósito: a prévia some antes do print
  await shot(host, 'chao_mestre.png'); await shot(player, 'chao_jogador.png')

  // ---- jogador sobe e desce do bloco com o token dele ----
  const base = async (n: string): Promise<[number, number]> => { const [tx, ty] = await tagPos(player, n); return [tx + 52, ty + 100] }
  const carry = async (n: string, to: [number, number]) => { const a = await base(n); await player.mouse.move(...a); await player.mouse.down(); await player.mouse.move(...to, { steps: 12 }); await player.waitForTimeout(100); await player.mouse.up() }
  const spot = async (id: string) => { const t = (await state(host)).tokens.find(it => it.id === id)!; return [t.x, t.z, Math.round(t.y * 1000) / 1000] }
  await carry('Aria', at(3.5, 4.5, 1.5))
  check('jogador põe o token em cima da plataforma', await until(async () => same(await spot('t1'), [3.5, 4.5, 1.5])), JSON.stringify(await spot('t1')))
  await synced(host, player); await steady(player, 'Aria') // pega o token depois que ele acaba de subir
  await carry('Aria', at(-3.5, 7.5))
  check('e desce de volta', await until(async () => same(await spot('t1'), [-3.5, 7.5, 0])), JSON.stringify(await spot('t1')))

  // ---- parede na beirada nasce em cima, e porta nela abre ----
  await host.keyboard.press('w'); await mode('wall')
  await drag(at(0, 8, 1.5), at(5, 8, 1.5))
  await until(async () => (await state(player)).walls.length === 1)
  check('parede na beirada, no lugar certo', same((await state(player)).walls.map(w => [w.d, w.x, w.z, w.len, w.y]), [['x', 0, 8, 5, 0]]), JSON.stringify((await state(player)).walls))
  // parede que já existia acompanha: 4 quadrados, e 2 vão ganhar chão na frente
  await drag(at(-5, -5), at(-1, -5))
  await until(async () => (await state(player)).walls.length === 2)
  await mode('door'); await host.mouse.click(...at(3.5, 8, 2.1))
  check('porta entra na parede de cima do bloco', await until(async () => (await state(player)).openings.length === 1 && (await state(player)).openings[0].x === 3), JSON.stringify((await state(host)).openings))
  await host.mouse.click(...at(-3.5, -5, 0.6))
  await until(async () => (await state(player)).openings.length === 2)
  await mode('floor'); await height(1)
  await drag(at(-3.5, -4.5), at(-2.5, -4.5))
  await both(50)
  await host.keyboard.press('v')
  await host.mouse.click(...at(3.5, 8, 2.1))
  check('porta em cima do bloco abre com um clique', await until(async () => (await state(player)).openings.some(o => o.x === 3 && o.open)))
  await host.mouse.click(...at(-3.5, -5, 1.6))
  check('porta que já existia subiu com o chão e abre lá em cima', await until(async () => (await state(player)).openings.some(o => o.x === -4 && o.open)))
  await host.waitForTimeout(700) // fixa de propósito: as portas terminam de abrir antes do print
  await shot(host, 'chao_paredes.png')
  // visualização das paredes: de perto, e todas baixas, também em cima do chão
  const low = () => host.evaluate(() => (globalThis as unknown as G).__mesaWalls.low)
  await host.locator('.wall-view').click()
  for (let k = 0; k < 6; k++) { await host.mouse.move(660, 400); await host.mouse.wheel(0, -240); await host.waitForTimeout(60) }
  check('baixas de perto funciona com a parede em cima do chão', await until(async () => (await low()) > 0), `${await low()}`)
  await host.waitForTimeout(700) // fixa de propósito: a animação termina antes do print
  await shot(host, 'chao_paredes_perto.png')
  await host.locator('.wall-view').click()
  check('baixas: todas abaixam', await until(async () => (await low()) === 4), `${await low()}`)
  await host.locator('.wall-view').click()
  await host.locator('button', { hasText: 'Perspectiva' }).click()
  await host.waitForTimeout(700) // fixa de propósito: câmera e paredes voltam pro lugar antes do próximo arrasto


  // ---- régua em cima do bloco ----
  await host.keyboard.press('r')
  await host.mouse.move(...at(2.5, 6.5, 1.5)); await host.mouse.down(); await host.mouse.move(...at(4.5, 6.5, 1.5), { steps: 5 })
  check('régua mede em cima do bloco', await until(async () => (await textOf(host.locator('.ruler-label'))).startsWith('2 quadrados')), await textOf(host.locator('.ruler-label')))
  await host.mouse.up()

  // ---- desistir, e jogador forjando ----
  await host.keyboard.press('w')
  await host.mouse.move(...at(8, 8)); await host.mouse.down(); await host.mouse.move(...at(10, 10), { steps: 4 }); await host.keyboard.press('Escape'); await host.mouse.up()
  await player.evaluate(() => { const n = (globalThis as unknown as G).__mesaNet; n.emit('draw', { type: 'eraseFloors', rects: [{ x: -50, z: -50, w: 100, l: 100 }] }); n.emit('draw', { type: 'addFloors', floors: [{ x: 8, z: 8, w: 1, l: 1, h: 1, color: '#ffffff' }] }) })
  await host.waitForTimeout(800) // fixa de propósito: prova que NADA mudou
  check('Esc desiste e pedido forjado de jogador é ignorado', (await cells(host)) === 50, `${await cells(host)}`)

  // ---- quem entra depois vê igual ----
  const before = JSON.stringify((await state(host)).floors)
  await until(async () => JSON.stringify(((await savedState(host)) as unknown as TableState).floors) === before)
  await player.reload()
  await player.fill('.field input', 'Ana'); await player.click("button:has-text('Entrar')"); await player.waitForSelector('.tag')
  check('quem entra depois vê o chão', await until(async () => JSON.stringify((await state(player)).floors) === before), code)

  // ---- apagar: paredes e chão não se misturam ----
  await mode('erase')
  await host.locator('[data-door="erase-1"]').click()
  await drag(at(0.5, 7.5, 1.5), at(4.5, 7.5, 1.5), () => shot(host, 'chao_apagando.png').then(() => {}))
  check('apagar chão tira só o retângulo, e a parede fica', await both(45) && (await state(host)).walls.length === 2, `${await cells(host)}`)
  await host.locator('.clear-walls').click()
  check('Limpar chão pede confirmação', (await textOf(host.locator('.clear-walls-yes'))) === 'Sim' && (await cells(host)) === 45)
  await host.locator('.clear-walls-yes').click()
  check('Limpar chão tira todo o chão e deixa as paredes', await both(0) && (await state(player)).walls.length === 2 && (await state(player)).openings.length === 2)
  check('tokens e objetos voltam pro chão', await ys('t3', 0) && await until(async () => (await state(player)).assets.every(a => Math.abs(a.y) < 1e-3)))
  await host.keyboard.press('v')
  await steady(host, 'Kira') // e aqui, depois que ele acaba de descer
  await dragToken(host, 'Kira', { dx: 15, dy: 0, steps: 6 })
  check('token anda normal depois', await until(async () => (await state(player)).tokens.some(t => t.id === 't3' && t.x !== 1.5 && Math.abs(t.y) < 1e-3)))
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('chão: mesa cheia continua leve (B-54)', async ({ browser }) => {
  const { ctx, host, code, errors } = await openPair(browser)
  const info = () => host.evaluate(() => (globalThis as unknown as G).__mesaWalls.info())
  // pior caso: 1600 quadrados em que nenhum vizinho é igual, e uma parede (pra ter os números da cena)
  const load = async (floors: Floor[]) => {
    await until(async () => !!(await savedState(host)))
    const s = { ...defaultState(), walls: [W('x', -5, 11, 3)], floors, rev: 5000 + floors.length }
    await host.evaluate(([k, v]) => localStorage.setItem(k, v), ['mesa-db:mesas/' + code, JSON.stringify(s)])
    await host.reload()
    await host.click('text=Retomar mesa')
    await host.waitForSelector('.tag')
    await until(async () => (await cells(host)) === floorCells(floors))
    await host.waitForTimeout(800) // fixa de propósito: a cena desenha com tudo carregado
  }
  await load([])
  const empty = await info()
  const worst = Array.from({ length: 1600 }, (_, i) => F(i % 40 - 20, Math.floor(i / 40) - 20, 1, 1, ((i + Math.floor(i / 40)) % 2 + 1) * 0.5))
  await load(worst)
  const full = await info()
  check('1600 quadrados diferentes somam no máximo 3 desenhos na placa de vídeo', full.calls - empty.calls <= 3, `${empty.calls} -> ${full.calls}, ${full.triangles} triângulos`)
  await host.screenshot({ path: path.join(OUT, 'chao_cheio.png') })
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('chão: parede que sobe nos blocos (mesa do Miguel)', async ({ browser }) => {
  const { ctx, host, code, errors } = await openPair(browser)
  await until(async () => !!(await savedState(host)))
  const door = { d: 'x' as const, x: -3, z: -2, kind: 'door' as const, open: false, ...PLAIN }
  const s = { ...defaultState(), walls: [W('x', -6, -2, 9)], openings: [door], floors: CLIMB, rev: 5000 }
  await host.evaluate(([k, v]) => localStorage.setItem(k, v), ['mesa-db:mesas/' + code, JSON.stringify(s)])
  await host.reload()
  await host.click('text=Retomar mesa')
  await host.waitForSelector('.tag')
  await until(async () => (await cells(host)) === floorCells(CLIMB))
  await host.mouse.move(660, 400)
  for (let k = 0; k < 8; k++) { await host.mouse.wheel(0, -240); await host.waitForTimeout(60) }
  await host.waitForTimeout(800) // fixa de propósito: a câmera para antes do print
  await host.screenshot({ path: path.join(OUT, 'chao_subindo.png') })
  await host.mouse.move(660, 400); await host.mouse.down({ button: 'middle' }); await host.mouse.move(300, 400, { steps: 8 }); await host.mouse.up({ button: 'middle' })
  await host.waitForTimeout(800) // fixa de propósito: a câmera para antes do print
  await host.screenshot({ path: path.join(OUT, 'chao_subindo_tras.png') })
  check('parede subindo nos blocos: sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})
