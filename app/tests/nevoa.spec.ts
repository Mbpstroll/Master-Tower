// Testes da névoa de guerra (B-30): regras e o que vai pros jogadores (sem navegador), a ferramenta entre mestre e
// jogador, e a conexão direta conferindo mensagem por mensagem que nada coberto sai do computador do mestre.
import { test, type Page } from '@playwright/test'
import path from 'node:path'
import { applyAction } from '../src/table/actions'
import { actForPlayers, HIDDEN_TURN, playerView, setFogArea, shownDrag } from '../src/table/fog'
import { PLAIN } from '../src/table/openings'
import { canDo } from '../src/table/permissions'
import { defaultState, normalizeState } from '../src/table/state'
import { parseState } from '../src/table/validate'
import type { Action, TableState } from '../src/table/types'
import { check, openPair, OUT, projector, results, savedState, synced, tagPos, textOf, until } from './helpers'

test.afterAll(() => {
  const failed = results.filter(r => !r.ok).length
  console.log(`\n${results.length - failed}/${results.length} verificações passaram`)
})

const C = '#8c8276'
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const run = (s: TableState, ...as: Action[]) => as.reduce(applyAction, s)
// Goblin (t5) em 7,5 ; -5,5 e Chefe (t6) em 9,5 ; -7,5; os jogadores ficam em z 5 e 6
const wall = (x: number, z: number, len: number) => ({ d: 'x' as const, x, z, len, y: 0, h: 1.6, color: C })

test('névoa: regras (sem navegador)', () => {
  const s0 = defaultState()
  check('mesa nova começa sem névoa, e o jogador recebe tudo', !s0.fog.on && playerView(s0) === s0)
  const on = run(s0, { type: 'fogOn', on: true })
  let v = playerView(on)
  check('ligar cobre a mesa inteira: some inimigo e objeto, ficam os tokens de jogador', same(v.tokens.map(t => t.id), ['t1', 't2', 't3', 't4']) && v.assets.length === 0)
  check('o nome do inimigo coberto não vai junto', !/goblin/i.test(JSON.stringify(v)))
  const room = run(on, { type: 'fogArea', rect: { x: 6, z: -7, w: 3, l: 3 }, open: true })
  check('revelar mostra só quem está ali', same(playerView(room).tokens.filter(t => t.kind === 'enemy').map(t => t.id), ['t5']))
  const off = run(room, { type: 'fogOn', on: false })
  check('desligar mostra tudo e guarda o que foi revelado', playerView(off).tokens.length === 6 && same(off.fog.open, room.fog.open))
  check('ligar de novo volta como estava', same(playerView(run(off, { type: 'fogOn', on: true })).tokens, playerView(room).tokens))
  check('cobrir um pedaço', playerView(run(room, { type: 'fogArea', rect: { x: 7, z: -6, w: 1, l: 1 }, open: false })).tokens.length === 4)
  check('cobrir tudo zera', run(room, { type: 'fogReset' }).fog.open.length === 0 && run(room, { type: 'fogReset' }).fog.on)
  check('revelar o que já está revelado não muda nada', setFogArea(room.fog, { x: 6, z: -7, w: 2, l: 2 }, true) === room.fog)
  check('área gigante não entra', setFogArea(room.fog, { x: -100, z: -100, w: 200, l: 200 }, true) === room.fog)

  // paredes, portas e chão: sala revelada de 0 a 4, encostada num bloco alto coberto
  const built = run(on, { type: 'addFloors', floors: [{ x: 0, z: -3, w: 4, l: 3, h: 2, color: C }, { x: 1, z: 0, w: 1, l: 1, h: 1, color: C }] },
    { type: 'addWalls', walls: [wall(-6, 0, 10), wall(0, 8, 4)] },
    { type: 'putOpening', at: { d: 'x', x: 3, z: 0 }, kind: 'door', look: PLAIN, over: null }, { type: 'putOpening', at: { d: 'x', x: -5, z: 0 }, kind: 'door', look: { ...PLAIN, locked: true }, over: null },
    { type: 'fogArea', rect: { x: 0, z: 0, w: 4, l: 4 }, open: true })
  v = playerView(built)
  check('parede da beirada aparece, a coberta não', same(v.walls.map(w => [w.x, w.z, w.len]).sort(), [[0, 0, 1], [1, 0, 1], [2, 0, 1], [3, 0, 1]].sort()) || v.walls.reduce((n, w) => n + w.len, 0) === 4, JSON.stringify(v.walls))
  check('e na altura certa, mesmo com o bloco que segura ela coberto', v.walls.every(w => w.y === 2) && v.walls.some(w => w.foot === 2))
  check('porta coberta não vai; bloco coberto também não', v.openings.length === 1 && v.openings[0].x === 3 && same(v.floors.map(f => [f.x, f.z, f.w, f.l]), [[1, 0, 1, 1]]))
  check('filtrar duas vezes dá no mesmo (o jogador lê do banco também)', same(playerView(JSON.parse(JSON.stringify(v)) as TableState), v))
  check('o jogador aceita a mesa filtrada inteira', same(parseState(JSON.parse(JSON.stringify(v)))?.walls, v.walls))

  // combate, desenho e permissão
  const fight = run(on, { type: 'combat', c: { op: 'start', ids: ['t5', 't1'] } }, { type: 'combat', c: { op: 'goto', id: 't5' } })
  check('combate: inimigo coberto fora da lista, e a vez dele sem dizer de quem', same(playerView(fight).combat?.list.map(e => e.id), ['t1']) && playerView(fight).combat?.turn === HIDDEN_TURN)
  const drawn = run(on, { type: 'addStroke', stroke: { id: 's1', color: C, pts: [8, 0, 8, 9, 0, 8], by: 'M' } }, { type: 'addArea', area: { id: 'a1', shape: 'circle', color: C, o: { x: 8, y: 0, z: 8 }, dir: 0, size: 2, angle: 53 } })
  check('desenho e área na parte coberta não vão', playerView(drawn).strokes.length === 0 && playerView(drawn).areas.length === 0)
  check('arrasto do mestre na parte coberta não vai ao vivo', shownDrag(room, [{ k: 't', id: 't6', x: 7, y: 0, z: -6 }]).length === 0 && shownDrag(room, [{ k: 't', id: 't5', x: 0, y: 0, z: 0 }]).length === 0 && shownDrag(room, [{ k: 't', id: 't5', x: 7, y: 0, z: -6 }, { k: 't', id: 't1', x: 0, y: 0, z: 0 }]).length === 2)
  check('jogador não mexe na névoa nem no inimigo coberto', (['fogOn', 'fogArea', 'fogReset', 'view'] as const).every(type => !canDo('jogador', { type } as never, on)) && !canDo('jogador', { type: 'moveToken', id: 't5', pos: { x: 0, y: 0, z: 0 } }, on) && canDo('jogador', { type: 'moveToken', id: 't1', pos: { x: 0, y: 0, z: 0 } }, on))
  const { fog: _f, ...old } = JSON.parse(JSON.stringify(s0)) as TableState
  check('mesa salva antes da névoa abre sem névoa', !normalizeState(old as TableState).fog.on && parseState(old)?.fog.on === false)
})

test('névoa: o jogador acompanha sem receber segredo (sem navegador)', () => {
  // 3000 mudanças sorteadas (sempre as mesmas): a cópia do jogador tem que ficar igual à mesa filtrada do mestre
  let seed = 7
  const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n) }
  const at = () => rnd(24) - 12, pos = () => ({ x: at() + 0.5, y: 0, z: at() + 0.5 })
  const rect = () => ({ x: at(), z: at(), w: rnd(6) + 1, l: rnd(6) + 1 })
  const id = () => `t${rnd(6) + 1}`
  const edge = () => ({ d: rnd(2) ? 'x' as const : 'z' as const, x: at(), z: at() })
  const make: (() => Action)[] = [
    () => ({ type: 'moveToken', id: id(), pos: pos() }), () => ({ type: 'moveToken', id: id(), pos: pos() }), () => ({ type: 'patchToken', id: id(), patch: { hp: rnd(30) } }),
    () => ({ type: 'moveAsset', id: `a${rnd(5) + 1}`, pos: pos() }), () => ({ type: 'fogArea', rect: rect(), open: !!rnd(3) }), () => ({ type: 'fogArea', rect: rect(), open: false }),
    () => ({ type: 'fogOn', on: rnd(5) > 0 }), () => ({ type: 'addFloors', floors: [{ ...rect(), h: rnd(5) / 2, color: C }] }), () => ({ type: 'eraseFloors', rects: [rect()] }),
    () => ({ type: 'addWalls', walls: [{ ...edge(), len: rnd(6) + 1, y: 0, h: 1.6, color: C }] }), () => ({ type: 'eraseWalls', spans: [{ ...edge(), len: rnd(4) + 1 }], openings: [] }),
    () => ({ type: 'putOpening', at: edge(), kind: rnd(2) ? 'door' : 'window', look: { ...PLAIN, wide: !!rnd(2) }, over: null }),
    () => ({ type: 'addStroke', stroke: { id: `s${rnd(1e6)}`, color: C, pts: [at(), 0, at(), at(), 0, at()], by: 'M' } }),
    () => ({ type: 'combat', c: { op: 'start', ids: ['t1', 't5', 't6'] } }), () => ({ type: 'combat', c: { op: 'goto', id: id() } }), () => ({ type: 'combat', c: { op: 'set', id: id(), value: rnd(20) } }),
    () => ({ type: 'settle', heights: { [id()]: rnd(3) } }), () => ({ type: 'say', id: `m${rnd(1e6)}`, text: 'oi', nick: 'Ana', at: 1 }),
  ]
  let host = run(defaultState(), { type: 'fogOn', on: true }), player = parseState(JSON.parse(JSON.stringify(playerView(host))))!
  let steps = 0, wrong = 0, leaks = 0, raw = 0, first = ''
  for (let i = 0; i < 3000; i++) {
    const a = make[rnd(make.length)](), next = applyAction(host, a)
    if (next === host) continue
    steps++
    const sent = actForPlayers(host, next, a), wire = JSON.stringify(sent)
    if (sent === a) raw++
    for (const t of next.tokens) if (next.fog.on && !playerView(next).tokens.some(p => p.id === t.id) && (wire.includes(`"${t.id}"`) || wire.includes(`"${t.name}"`))) leaks++
    player = parseState(applyAction(player, JSON.parse(wire) as Action))!
    host = next
    if (!same(player, parseState(JSON.parse(JSON.stringify(playerView(host)))))) { wrong++; first ||= `${i} ${a.type}` }
  }
  check('a cópia do jogador fica igual a cada mudança', steps > 1500 && wrong === 0, `${steps} mudanças, ${wrong} diferentes ${first}`)
  check('nenhuma mensagem cita inimigo coberto', leaks === 0, `${leaks}`)
  check('ação sem segredo continua indo leve, como era', raw > 100, `${raw}`)
})

type G = { __mesaNet: { state?: TableState; emit: (t: string, d: unknown) => void }; __sent?: string[] }
const state = (p: Page) => p.evaluate(() => (globalThis as unknown as G).__mesaNet.state!)
const fogOf = (p: Page) => p.evaluate(() => document.querySelector('.stage')?.getAttribute('data-fog'))
const names = async (p: Page) => (await state(p)).tokens.map(t => t.id).join()
const drag = async (p: Page, a: [number, number], b: [number, number]) => { await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move(...b, { steps: 8 }); await p.mouse.up() }
// cor de um ponto da tela, lida do print (0 = preto)
const light = async (p: Page, at: [number, number]) => {
  const png = (await p.screenshot({ clip: { x: at[0] - 3, y: at[1] - 3, width: 6, height: 6 } })).toString('base64')
  return p.evaluate(async src => {
    const img = new Image(); img.src = 'data:image/png;base64,' + src; await img.decode()
    const c = document.createElement('canvas'); c.width = c.height = 6
    const g = c.getContext('2d')!; g.drawImage(img, 0, 0)
    const d = g.getImageData(0, 0, 6, 6).data
    let t = 0; for (let i = 0; i < d.length; i += 4) t += d[i] + d[i + 1] + d[i + 2]
    return Math.round(t / (d.length / 4) / 3)
  }, png)
}

test('névoa: ligar, revelar e cobrir entre mestre e jogador (B-30)', async ({ browser }) => {
  const { ctx, host, player, code, errors } = await openPair(browser)
  const at = await projector(host)
  const shot = (p: Page, n: string) => p.screenshot({ path: path.join(OUT, n) })
  const both = (v: string) => until(async () => (await fogOf(host)) === v && (await fogOf(player)) === v)

  await player.keyboard.press('n')
  check('N não faz nada pro jogador', (await player.locator('.tool-btn.on').getAttribute('data-tool')) === 'select' && (await player.locator('[data-tool="fog"]').count()) === 0)
  await host.keyboard.press('n')
  check('a ferramenta abre com a névoa desligada', (await textOf(host.locator('.fog-switch'))) === 'Névoa desligada' && (await host.locator('[data-fog="open"]').count()) === 0)
  await host.mouse.move(...at(-2, 1)); await host.mouse.down()
  const warned = await until(async () => (await textOf(host.locator('.notice'))).includes('desligada')) // o aviso some sozinho em 4,5 s: confere antes de arrastar
  await host.mouse.move(...at(2, 3), { steps: 4 }); await host.mouse.up()
  check('desligada, arrastar só avisa', warned && (await fogOf(host)) === 'off')
  const spot = at(-4.5, -1.5), before = await light(player, spot)
  await host.locator('.fog-switch').click()
  check('um clique cobre a mesa inteira, pros dois', await both('0'))
  check('jogador fica sem inimigos e objetos; os tokens de jogador continuam', await until(async () => (await names(player)) === 't1,t2,t3,t4' && (await player.locator('.tag').count()) === 4) && (await state(player)).assets.length === 0)
  check('mestre continua vendo tudo', (await host.locator('.tag').count()) === 6)
  await until(async () => (await light(player, spot)) < 12)
  const dark = await light(player, spot), dim = await light(host, spot)
  check('na tela do jogador a parte coberta fica preta; na do mestre, só apagada', dark < 12 && dim > dark && dim < before, `antes ${before}, jogador ${dark}, mestre ${dim}`)
  await shot(player, 'nevoa_coberta_jogador.png')

  // ---- revelar uma sala ----
  await drag(host, at(-6.5, -3.5), at(-0.5, 1.5))
  await shot(host, 'nevoa_painel.png')
  check('revelar chega nos dois', await both('42'), `${await fogOf(host)} ${await fogOf(player)}`)
  check('a parte revelada volta a aparecer pro jogador', await until(async () => Math.abs((await light(player, spot)) - before) < 6), `${await light(player, spot)} / ${before}`)
  const out = at(3.5, -1.5)
  check('fora dela continua preto', (await light(player, out)) < 12, `${await light(player, out)}`)
  // paredes: a da beirada aparece, a de fora não
  await host.keyboard.press('w')
  await drag(host, at(-5, -2), at(-1, -2)); await drag(host, at(1, -2), at(4, -2))
  check('parede na parte coberta não chega no jogador', await until(async () => (await state(host)).walls.length === 2 && same((await state(player)).walls.map(w => [w.x, w.len]), [[-5, 4]])), JSON.stringify((await state(player)).walls))
  await host.keyboard.press('v'); await host.mouse.move(...at(3, 9)); await host.waitForTimeout(400) // fixa de propósito: a prévia some antes do print
  await shot(host, 'nevoa_mestre.png'); await shot(player, 'nevoa_jogador.png')

  // ---- inimigo entra e sai da parte revelada ----
  const base = async (p: Page, n: string): Promise<[number, number]> => { const [x, y] = await tagPos(p, n); return [x + 52, y + 100] }
  await drag(host, await base(host, 'Goblin'), at(-3.5, 0.5))
  check('inimigo que entra na parte revelada aparece pro jogador', await until(async () => (await names(player)).includes('t5') && (await player.locator('.tag').count()) === 5), await names(player))
  await host.locator('[aria-label="Fechar"]').first().click({ timeout: 1000 }).catch(() => {})
  await host.keyboard.press('Escape')
  await drag(host, await base(host, 'Goblin'), at(3.5, 0.5))
  check('e some quando sai', await until(async () => !(await names(player)).includes('t5') && (await player.locator('.tag').count()) === 4), await names(player))

  // ---- jogador anda no escuro e não some ----
  await synced(host, player)
  await drag(player, await base(player, 'Kira'), at(3.5, 2.5))
  check('token de jogador na parte coberta continua aparecendo pra todos', await until(async () => { const t = (await state(host)).tokens.find(i => i.id === 't3')!; return t.x === 3.5 && t.z === 2.5 }) && (await player.locator('.tag', { hasText: 'Kira' }).count()) === 1)
  await until(async () => (await light(player, at(3.5, 2.95))) > 12)
  await shot(player, 'nevoa_token_no_escuro.png')

  // ---- combate: a vez do inimigo coberto ----
  await host.locator('.combat-start').click()
  await host.locator('.init-row[data-id="t6"] .iname').click()
  check('vez de inimigo coberto: jogador vê "Vez do mestre", sem nome', await until(async () => (await textOf(player.locator('.turn-banner .who'))) === 'Vez do mestre') && (await player.locator('.init-row').count()) === 4, await textOf(player.locator('.turn-banner .who')))
  await host.locator('.init-row[data-id="t6"] .init-roll').click()
  check('iniciativa dele vai pro chat sem o nome', await until(async () => (await player.locator('.panel.chat li.entry').count()) === 1) && !/goblin/i.test(await player.locator('.panel.chat').innerText()), await player.locator('.panel.chat li.entry').innerText())
  await host.locator('.combat-end').click()

  // ---- desligar, ligar de novo, cobrir, cobrir tudo ----
  await host.keyboard.press('n')
  await host.locator('.fog-switch').click()
  check('desligar mostra tudo pra todos', await both('off') && await until(async () => (await player.locator('.tag').count()) === 6 && (await state(player)).walls.length === 2 && (await state(player)).assets.length === 5))
  await host.locator('.fog-switch').click()
  check('ligar de novo volta com as mesmas áreas', await both('42') && await until(async () => (await player.locator('.tag').count()) === 4))
  await host.locator('[data-fog="cover"]').click()
  await host.mouse.click(...at(-4.5, 0.5))
  check('Cobrir com um clique cobre um quadrado', await both('41'))
  await player.evaluate(() => { const n = (globalThis as unknown as G).__mesaNet; for (const t of ['draw', 'move', 'act']) { n.emit(t, { type: 'fogOn', on: false }); n.emit(t, { id: 't6', x: 0.5, y: 0, z: 0.5 }) } })
  await host.waitForTimeout(800) // fixa de propósito: prova que NADA mudou
  check('jogador forjando não desliga a névoa nem puxa inimigo coberto', (await fogOf(host)) === '41' && (await state(host)).tokens.find(t => t.id === 't6')!.x === 9.5)

  // ---- quem entra depois ----
  await until(async () => ((await savedState(host)) as unknown as TableState).fog?.open.length === (await state(host)).fog.open.length)
  await player.reload()
  await player.fill('.field input', 'Ana'); await player.click("button:has-text('Entrar')"); await player.waitForSelector('.tag')
  check('quem entra depois recebe a mesa já com a névoa', await until(async () => (await fogOf(player)) === '41' && (await player.locator('.tag').count()) === 4), code)
  await host.locator('.fog-reset').click()
  check('Cobrir tudo pede confirmação', (await host.locator('.fog-reset-yes').count()) === 1 && (await fogOf(host)) === '41')
  await host.locator('.fog-reset-yes').click()
  check('Cobrir tudo zera', await both('0'), `mestre ${await fogOf(host)}, jogador ${await fogOf(player)}, versões ${await host.locator('.ver').innerText()} e ${await player.locator('.ver').innerText()}`)
  // celular do jogador
  await player.setViewportSize({ width: 390, height: 800 })
  await player.waitForTimeout(500) // fixa de propósito: a tela se ajeita antes do print
  await shot(player, 'nevoa_celular.png')
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})
