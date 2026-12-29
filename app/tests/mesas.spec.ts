// Testes das várias mesas na sessão (B-36): regras sem navegador e o que vai pros jogadores.
import path from 'node:path'
import { test, type Page } from '@playwright/test'
import { BoardFileSchema, importAction, toBoardFile, type BoardFile, mapFiles } from '../src/table/boardFile'
import { PLAIN } from '../src/table/openings'
import { canDoSession } from '../src/table/permissions'
import { applySession, boardView, defaultSession, MAX_BOARDS, normalizeSession, playerSession, sessionForPlayers } from '../src/table/session'
import { defaultState } from '../src/table/state'
import { parseSession } from '../src/table/validate'
import type { Action, SessionState } from '../src/table/types'
import { check, dragToken, openPair, openToken, OUT, results, savedState, synced, until, addBoard, boardMenu, toggleBoard } from './helpers'

test.afterAll(() => {
  const failed = results.filter(r => !r.ok).length
  console.log(`\n${results.length - failed}/${results.length} verificações passaram`)
})

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const run = (s: SessionState, ...as: Action[]) => as.reduce(applySession, s)
const ids = (s: SessionState, b: string) => s.boards.find(it => it.id === b)!.tokens.map(t => t.id)

test('mesas: regras (sem navegador)', () => {
  const s0 = defaultSession()
  check('sessão nova tem só a Mesa 1, liberada, com a mesa de exemplo', s0.boards.length === 1 && s0.boards[0].name === 'Mesa 1' && s0.boards[0].open && ids(s0, 'm1').length === 6)
  const v0 = boardView(s0)!
  check('a mesa vista por dentro é igual à mesa de antes do B-36', same(Object.keys(v0).sort(), Object.keys(defaultState()).sort()) && boardView(s0) === v0)

  const old = { ...defaultState(), tokens: defaultState().tokens.slice(0, 2), walls: [{ d: 'x', x: 0, z: 0, len: 2, y: 0, h: 1.6, color: '#8c8276' }] }
  const n = normalizeSession(JSON.parse(JSON.stringify(old)))
  check('mesa salva antes do B-36 abre como Mesa 1, com tudo', n.boards.length === 1 && n.boards[0].name === 'Mesa 1' && ids(n, 'm1').length === 2 && n.boards[0].walls.length === 1)

  // criar mesas
  let s = run(s0, { type: 'addBoard', id: 'm2', name: '  Caverna  ' }, { type: 'addBoard', id: 'm3', name: '' }, { type: 'addBoard', id: 'm4', name: 'Demais' })
  check(`no máximo ${MAX_BOARDS} mesas; nome limpo, vazio vira "Mesa N"`, s.boards.length === 3 && s.boards[1].name === 'Caverna' && s.boards[2].name === 'Mesa 3')
  check('mesa nova nasce escondida e vazia', !s.boards[1].open && s.boards[1].tokens.length === 0 && s.boards[1].map.kind === 'placeholder')
  check('a primeira mesa não pode ser escondida', run(s, { type: 'openBoard', b: 'm1', open: false }) === s)
  check('renomear com nome vazio não muda nada', run(s, { type: 'renameBoard', b: 'm2', name: '   ' }) === s)

  // ação vai pra mesa dela; o que é da sessão vai pra sessão
  s = run(s, { type: 'addToken', id: 'x1', init: { kind: 'enemy', name: 'Morcego', color: '#222222', hpMax: 3, mpMax: 1, img: null }, b: 'm2' })
  check('ação com b cai na mesa b', same(ids(s, 'm2'), ['x1']) && ids(s, 'm1').length === 6)
  check('ação sem b cai na primeira mesa', ids(run(s, { type: 'remove', kind: 'token', id: 't6' }), 'm1').length === 5)
  check('ação numa mesa que não existe não muda nada', run(s, { type: 'remove', kind: 'token', id: 'x1', b: 'mX' }) === s)
  s = run(s, { type: 'say', id: 'oi', text: 'oi da caverna', nick: 'Ana', at: 1, b: 'm2' })
  check('o chat é um só: mensagem dita na Mesa 2 aparece na Mesa 1', boardView(s, 'm1')!.log.some(e => e.id === 'oi'))
  s = run(s, { type: 'sheet', tokenId: 't1', op: { op: 'text', field: 'alignment', value: 'Leal' } } as unknown as Action)
  const sheet = s.sheets.t1

  // levar token de uma mesa pra outra
  s = run(s, { type: 'combat', c: { op: 'start', ids: ['t1', 't2', 't5'] } })
  const moved = run(s, { type: 'tokenToBoard', b: 'm1', id: 't1', to: 'm2' })
  const t1 = moved.boards[1].tokens.find(t => t.id === 't1')!
  check('token troca de mesa e sai da lista de combate da mesa de origem', !ids(moved, 'm1').includes('t1') && !!t1 && !moved.boards[0].combat!.list.some(e => e.id === 't1'))
  check('a ficha vai junto (fica na sessão)', same(moved.sheets.t1, sheet) && sheet !== undefined)
  check('chega num quadrado livre perto do centro, sem cair em cima de outro', !(t1.x === 0.5 && t1.z === 0.5) || !moved.boards[1].tokens.some(t => t.id !== 't1' && t.x === t1.x && t.z === t1.z))
  check('levar pra mesma mesa ou mesa que não existe não muda nada', run(s, { type: 'tokenToBoard', b: 'm1', id: 't1', to: 'm1' }) === s && run(s, { type: 'tokenToBoard', b: 'm1', id: 't1', to: 'mX' }) === s)

  // apagar mesa
  const gone = run(moved, { type: 'removeBoard', b: 'm2' })
  check('apagar mesa: personagens voltam pra primeira com a ficha, o resto sai', gone.boards.length === 2 && ids(gone, 'm1').includes('t1') && !ids(gone, 'm1').includes('x1') && same(gone.sheets.t1, sheet))
  const spots = gone.boards[0].tokens.map(t => `${t.x},${t.z}`)
  check('ninguém volta em cima de outro token', new Set(spots).size === spots.length)
  check('a primeira mesa não pode ser apagada', run(s, { type: 'removeBoard', b: 'm1' }) === s)
})

test('mesas: permissões do jogador (sem navegador)', () => {
  const s = run(defaultSession(), { type: 'addBoard', id: 'm2', name: 'Caverna' }, { type: 'addBoard', id: 'm3', name: 'Torre' }, { type: 'openBoard', b: 'm3', open: true })
  const mv = (b?: string): Action => ({ type: 'moveToken', id: 't1', pos: { x: 1.5, y: 0, z: 1.5 }, b })
  check('jogador age na mesa liberada', canDoSession('jogador', mv('m1'), s) && canDoSession('jogador', mv(), s))
  check('jogador não age em mesa escondida', !canDoSession('jogador', { type: 'say', id: 'a', text: 'oi', b: 'm2' }, s))
  check('criar, renomear, liberar e apagar mesa é só do mestre',
    ([{ type: 'addBoard', id: 'm9', name: 'x' }, { type: 'renameBoard', b: 'm3', name: 'x' }, { type: 'openBoard', b: 'm2', open: true }, { type: 'removeBoard', b: 'm3' }] as Action[])
      .every(a => !canDoSession('jogador', a, s) && canDoSession('mestre', a, s)))
  check('jogador leva personagem pra mesa liberada', canDoSession('jogador', { type: 'tokenToBoard', b: 'm1', id: 't1', to: 'm3' }, s))
  check('...mas não pra mesa escondida, nem leva inimigo', !canDoSession('jogador', { type: 'tokenToBoard', b: 'm1', id: 't1', to: 'm2' }, s) && !canDoSession('jogador', { type: 'tokenToBoard', b: 'm1', id: 't5', to: 'm3' }, s))
})

test('mesas: o jogador acompanha sem receber mesa escondida (sem navegador)', () => {
  const view = playerSession(run(defaultSession(), { type: 'addBoard', id: 'm2', name: 'Segredo' }))
  check('o jogador não recebe a mesa escondida', view.boards.length === 1 && !JSON.stringify(view).includes('Segredo'))
  check('o jogador aceita o que recebe', parseSession(JSON.parse(JSON.stringify(view))) !== null)
  const base = JSON.parse(JSON.stringify(defaultSession())) as SessionState
  check('sessão com 4 mesas ou mesa repetida é recusada', parseSession({ ...base, boards: [0, 1, 2, 3].map(i => ({ ...base.boards[0], id: `m${i}` })) }) === null
    && parseSession({ ...base, boards: [base.boards[0], base.boards[0]] }) === null)

  // 5000 tentativas sorteadas (sempre as mesmas), em mesas liberadas e escondidas, com e sem névoa:
  // a cópia do jogador tem que ficar igual ao que ele pode ver, e nada da mesa escondida sai
  let seed = 11
  const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n) }
  const at = () => rnd(24) - 12, pos = () => ({ x: at() + 0.5, y: 0, z: at() + 0.5 })
  const board = () => ['m1', 'm2', 'm3'][rnd(3)]
  const tok = () => `t${rnd(6) + 1}`
  const make: (() => Action)[] = [
    () => ({ type: 'moveToken', id: tok(), pos: pos(), b: board() }), () => ({ type: 'patchToken', id: tok(), patch: { hp: rnd(30) }, b: board() }),
    () => ({ type: 'addToken', id: `s${rnd(1e6)}`, init: { kind: rnd(2) ? 'enemy' : 'player', name: `Segredo${rnd(100)}`, color: '#222222', hpMax: 5, mpMax: 1, img: null }, b: board() }),
    () => ({ type: 'fogOn', on: rnd(3) > 0, b: board() }), () => ({ type: 'fogArea', rect: { x: at(), z: at(), w: 4, l: 4 }, open: !!rnd(2), b: board() }),
    () => ({ type: 'addWalls', walls: [{ d: 'x', x: at(), z: at(), len: 2, y: 0, h: 1.6, color: '#8c8276' }], b: board() }),
    () => ({ type: 'putOpening', at: { d: 'x', x: at(), z: at() }, kind: 'door', look: PLAIN, over: null, b: board() }),
    () => ({ type: 'combat', c: { op: 'start', ids: ['t1', 't5'] }, b: board() }),
    () => ({ type: 'say', id: `m${rnd(1e6)}`, text: 'oi', nick: 'Ana', at: 1, b: board() }),
    () => ({ type: 'sheet', tokenId: tok(), op: { op: 'text', field: 'alignment', value: `v${rnd(9)}` }, b: board() }) as unknown as Action,
    () => ({ type: 'addBoard', id: ['m2', 'm3'][rnd(2)], name: 'Segredo' }), () => ({ type: 'removeBoard', b: board() }),
    () => ({ type: 'openBoard', b: board(), open: rnd(2) > 0 }), () => ({ type: 'tokenToBoard', b: board(), id: tok(), to: board() }),
  ]
  const fresh = (s: SessionState) => parseSession(JSON.parse(JSON.stringify(playerSession(s))))!
  let host = defaultSession(), player = fresh(host)
  let steps = 0, wrong = 0, leaks = 0, full = 0, first = ''
  for (let i = 0; i < 5000; i++) {
    const a = make[rnd(make.length)](), next = applySession(host, a)
    if (next === host) continue
    steps++
    const out = sessionForPlayers(host, next, a)
    if (out === null) { full++; player = fresh(next) }
    else {
      const wire = JSON.stringify(out), hidden = next.boards.find(b => b.id === a.b && !b.open)
      if (hidden && wire.includes('Segredo')) leaks++
      player = parseSession(applySession(player, JSON.parse(wire) as Action))!
    }
    host = next
    if (!same(player, fresh(host))) { wrong++; first ||= `${i} ${a.type}` }
  }
  check('a cópia do jogador fica igual a cada mudança', steps > 1500 && wrong === 0, `${steps} mudanças, ${wrong} diferentes ${first}`)
  check('nenhuma mensagem de mesa escondida cita o que está nela', leaks === 0, `${leaks}`)
  check('mexer nas mesas manda a sessão inteira, o resto vai leve', full > 50 && full < steps / 3, `${full} de ${steps}`)
})

// o que cada aba tem agora (pelo contador de testes da sessão)
const sess = (p: Page) => p.evaluate(() => (globalThis as unknown as { __mesaNet: { session: SessionState } }).__mesaNet.session)
const here = (p: Page) => p.evaluate(() => (globalThis as unknown as { __mesaNet: { state: { tokens: { name: string }[] } } }).__mesaNet.state.tokens.map(t => t.name))
const pings = async (p: Page) => (await p.locator('.stage').getAttribute('data-pings')) ?? ''
const current = async (p: Page) => (await p.locator('.board-tabs').getAttribute('data-current')) ?? ''

test('mesas: abas do mestre (B-36)', async ({ browser }) => {
  test.setTimeout(180_000)
  const { ctx, host, player } = await openPair(browser)
  const tabs = host.locator('.board-tab[role=tab]')
  check('o mestre vê a aba da Mesa 1; o jogador não vê abas', (await tabs.count()) === 1 && (await player.locator('.board-tabs').count()) === 0)

  // nova mesa: nasce escondida e vazia, e o mestre já vai pra ela
  await addBoard(host)
  check('"+" cria a mesa e leva o mestre pra ela', await until(async () => (await tabs.count()) === 2 && (await current(host)) !== 'm1'))
  const m2 = await current(host)
  check('a mesa nova está vazia e marcada como escondida', (await here(host)).length === 0 && (await host.locator('.board-tab.on.hidden-board').count()) === 1)
  await boardMenu(host)
  await host.locator('.board-name').fill('Caverna')
  await host.keyboard.press('Enter')
  check('renomear pelo menu da mesa', await until(async () => (await host.locator('.board-tab.on').innerText()).startsWith('Caverna')))
  await synced(host, player)
  check('o jogador não recebe a mesa escondida', (await sess(player)).boards.length === 1 && !JSON.stringify(await sess(player)).includes('Caverna'))

  // levar um token pela mesa de origem
  await host.locator('.board-tab[data-board=m1]').click()
  check('clicar na aba volta pra Mesa 1', await until(async () => (await current(host)) === 'm1' && (await here(host)).includes('Aria')))
  await openToken(host, 'Aria')
  await host.locator('.card-move').click()
  await host.locator(`.token-card button[data-board=${m2}]`).click()
  check('Trocar de mesa: o token sai da Mesa 1', await until(async () => !(await here(host)).includes('Aria')))
  check('...e chega na Caverna', (await sess(host)).boards[1].tokens.some(t => t.name === 'Aria'))
  await synced(host, player)
  check('o jogador não vê mais o token, nem recebe onde ele foi', !(await here(player)).includes('Aria') && !JSON.stringify((await sess(player)).boards).includes('Aria'))

  // liberar: o jogador recebe a mesa, mas continua onde estava
  await host.locator(`.board-tab[data-board=${m2}]`).click()
  await until(async () => (await current(host)) === m2)
  await toggleBoard(host)
  check('liberar: o jogador recebe a Caverna com o token', await until(async () => (await sess(player)).boards.some(b => b.name === 'Caverna' && b.tokens.some(t => t.name === 'Aria'))))
  check('...e continua vendo a Mesa 1', !(await here(player)).includes('Aria') && (await here(player)).includes('Thalos'))
  await host.screenshot({ path: path.join(OUT, 'mesas_abas_mestre.png') })

  // o que o mestre faz ao vivo noutra mesa não aparece pra quem está na Mesa 1
  await host.keyboard.press('p')
  await host.mouse.click(640, 640)
  check('o mestre vê o próprio ping na Caverna', await until(async () => (await pings(host)) === '1'))
  await player.waitForTimeout(1200) // fixa de propósito: prova que o ping NÃO chega
  check('ping de outra mesa não aparece pro jogador', (await pings(player)) === '0')
  await host.keyboard.press('v')

  // esconder e apagar
  await toggleBoard(host)
  check('esconder: a mesa sai do jogador', await until(async () => (await sess(player)).boards.length === 1))
  await boardMenu(host)
  await host.locator('.board-remove').click()
  await host.locator('.board-remove-yes').click()
  check('apagar: o mestre volta pra Mesa 1 e só ela fica', await until(async () => (await tabs.count()) === 1 && (await current(host)) === 'm1'))
  check('o personagem volta pra Mesa 1', await until(async () => (await here(host)).includes('Aria') && (await here(player)).includes('Aria')))
  await boardMenu(host)
  check('a primeira mesa não tem Liberar nem Apagar', (await host.locator('.board-export').count()) === 1 && (await host.locator('.board-open, .board-remove').count()) === 0)
  // as janelas da barra: uma por vez, fecham no Esc (sem mexer na mesa) e com um clique fora
  await host.keyboard.press('Escape')
  await openToken(host, 'Thalos')
  await host.locator('.people-open').click()
  await host.locator('.board-tab.on').click()
  check('abrir uma janela fecha a outra', (await host.locator('.board-menu').count()) === 1 && !(await host.locator('.copy-link').isVisible()))
  await host.keyboard.press('Escape')
  check('Esc fecha só a janela: o token continua selecionado', (await host.locator('.board-menu').count()) === 0 && (await host.locator('.token-card').count()) === 1)
  await host.locator('.people-open').click()
  await host.mouse.click(700, 700)
  check('clicar na mesa fecha a janela', !(await host.locator('.copy-link').isVisible()))
  check('gravado no banco', await until(async () => { const s = await savedState(host); return (s.boards as unknown[]).length === 1 && JSON.stringify(s.tokens).includes('Aria') }))
  await ctx.close()
})

test('mesas: jogador entre as mesas liberadas (B-36)', async ({ browser }) => {
  test.setTimeout(180_000)
  const { ctx, host, player } = await openPair(browser)
  const emit = (p: Page, topic: string, data: object) => p.evaluate(([t, d]) => (globalThis as unknown as { __mesaNet: { emit: (t: string, d: unknown) => void } }).__mesaNet.emit(t, d), [topic, data] as const)
  const board = async (p: Page, id: string) => (await sess(p)).boards.find(b => b.id === id)
  // mestre cria e libera a Mesa 2 e prepara a Mesa 3 escondida; volta pra Mesa 1
  await addBoard(host)
  await until(async () => (await current(host)) !== 'm1')
  const m2 = await current(host)
  await toggleBoard(host)
  await addBoard(host)
  await until(async () => ![m2, 'm1'].includes(await current(host)))
  const m3 = await current(host)
  await host.locator('.board-tab[data-board=m1]').click()
  await until(async () => (await current(host)) === 'm1')
  await synced(host, player)
  const ptabs = player.locator('.board-tab[role=tab]')
  check('o jogador vê só as abas liberadas, sem os botões do mestre', await until(async () => (await ptabs.count()) === 2) && (await player.locator('.board-menu, .board-add').count()) === 0)

  // Trocar de mesa pelo painel do personagem: o jogador vai junto
  await openToken(player, 'Aria')
  await player.locator('.card-move').click()
  check('o cartão do personagem mostra só a mesa liberada', (await player.locator('.token-card [data-board]').count()) === 1)
  await player.locator(`.token-card [data-board=${m2}]`).click()
  check('o jogador vai pra Mesa 2 junto com a Aria', await until(async () => (await current(player)) === m2 && (await here(player)).includes('Aria')))
  check('...e a Aria sai da Mesa 1 do mestre', await until(async () => !(await here(host)).includes('Aria')))
  // "Olhem pra cá": mesa escondida não leva ninguém; mesa liberada puxa quem está em outra
  await host.locator(`.board-tab[data-board=${m3}]`).click()
  await until(async () => (await current(host)) === m3)
  await host.locator('.look-here').click()
  check('"Olhem pra cá" numa mesa escondida avisa o mestre', await until(async () => (await host.locator('.notice').allInnerTexts()).join().includes('escondida')))
  await player.waitForTimeout(1000) // fixa de propósito: prova que o jogador NÃO sai de onde está
  check('...e não leva o jogador', (await current(player)) === m2)
  await host.locator('.board-tab[data-board=m1]').click()
  await until(async () => (await current(host)) === 'm1')
  await host.locator('.look-here').click()
  check('"Olhem pra cá" traz o jogador da Mesa 2', await until(async () => (await current(player)) === 'm1'))
  await ptabs.nth(1).click()
  await until(async () => (await current(player)) === m2)
  check('a lista de pessoas mostra em que mesa cada um está', await until(async () => (await host.locator('.people .where').allInnerTexts()).includes('Mesa 2')))
  await player.screenshot({ path: path.join(OUT, 'mesas_jogador.png') })

  // o que o jogador faz na Mesa 2 cai na Mesa 2
  const before = (await board(host, m2))!.tokens.find(t => t.name === 'Aria')!
  const m1Before = JSON.stringify((await board(host, 'm1'))!.tokens)
  await dragToken(player, 'Aria', { dx: 0, dy: -4 })
  check('mover na Mesa 2 vale na Mesa 2', await until(async () => { const t = (await board(host, m2))!.tokens.find(it => it.name === 'Aria')!; return t.x !== before.x || t.z !== before.z }))
  check('...e não mexe na Mesa 1', JSON.stringify((await board(host, 'm1'))!.tokens) === m1Before)

  // pedidos forjados: inimigo de mesa, mesa escondida
  const goblin = (await board(host, 'm1'))!.tokens.find(t => t.kind === 'enemy')!
  await emit(player, 'board', { b: 'm1', id: goblin.id, to: m2 })
  await emit(player, 'board', { b: m2, id: before.id, to: m3 })
  await emit(player, 'move', { id: before.id, x: 3.5, y: 0, z: 3.5, b: m3 })
  await player.waitForTimeout(1200) // fixa de propósito: prova que os pedidos NÃO foram aceitos
  check('jogador não leva inimigo nem vai pra mesa escondida', !(await board(host, m2))!.tokens.some(t => t.id === goblin.id) && (await board(host, m3))!.tokens.length === 0)

  // o jogador troca de aba sozinho e volta pra Mesa 1 quando o mestre esconde a mesa dele
  await player.locator('.board-tab[data-board=m1]').click()
  check('clicar na aba leva o jogador pra Mesa 1', await until(async () => (await current(player)) === 'm1' && (await here(player)).includes('Thalos')))
  await player.locator(`.board-tab[data-board=${m2}]`).click()
  await until(async () => (await current(player)) === m2)
  await host.locator(`.board-tab[data-board=${m2}]`).click()
  await until(async () => (await current(host)) === m2)
  await toggleBoard(host)
  check('mestre esconde: o jogador volta pra Mesa 1 e as abas somem', await until(async () => (await player.locator('.board-tabs').count()) === 0 && (await here(player)).includes('Thalos')))
  check('a ficha e o token continuam na mesa escondida, longe do jogador', (await board(host, m2))!.tokens.some(t => t.name === 'Aria') && !JSON.stringify((await sess(player)).boards).includes('Aria'))
  await ctx.close()
})

test('mesa em arquivo: o que entra e o que sai (B-37, sem navegador)', () => {
  const ref = (c: string) => ({ id: c.repeat(64), enc: 'raw' as const })
  const s = run(defaultSession(),
    { type: 'setMap', map: { kind: 'image', src: ref('a'), name: 'mapa.jpg', scale: 1, px: { w: 200, h: 100 }, cols: 40 } },
    { type: 'patchToken', id: 't1', patch: { img: 'b'.repeat(64) } },
    { type: 'addAsset', id: 'g1', kind: 'glb', name: 'Dragão', src: ref('c') }, { type: 'addAsset', id: 'g2', kind: 'glb', name: 'Dragão', src: ref('c') },
    { type: 'addWalls', walls: [{ d: 'x', x: 0, z: 0, len: 2, y: 0, h: 1.6, color: '#8c8276' }] },
    { type: 'fogOn', on: true }, { type: 'fogArea', rect: { x: 0, z: 0, w: 2, l: 2 }, open: true },
    { type: 'combat', c: { op: 'start', ids: ['t1', 't5'] } },
    { type: 'sheet', tokenId: 't1', op: { op: 'text', field: 'alignment', value: 'Leal' } } as unknown as Action)
  const seen: string[] = []
  const withItem = run(s, { type: 'sheet', tokenId: 't1', op: { op: 'add', list: 'items', id: 'k' } } as unknown as Action, { type: 'sheet', tokenId: 't1', op: { op: 'patch', list: 'items', id: 'k', patch: { img: 'd'.repeat(64) } } } as unknown as Action)
  const moved = mapFiles(toBoardFile(withItem, 'm1', true)!, (src, kind) => { seen.push(src.id[0] + kind); return { ...src, id: 'e'.repeat(64) } })
  check('imagem de item também vai no arquivo', seen.join() === 'aimage,bimage,cglb,cglb,dimage' && moved.sheets.t1.items[0].img === 'e'.repeat(64), seen.join())
  const file = toBoardFile(s, 'm1', true)!
  const back = BoardFileSchema.safeParse(JSON.parse(JSON.stringify(file)))
  check('o arquivo passa na conferência de quem importa', back.success)
  check('sem os personagens: ficam os inimigos e nenhuma ficha', (f => f.board.tokens.length === 2 && f.board.tokens.every(t => t.kind === 'enemy') && same(f.sheets, {}))(toBoardFile(s, 'm1', false)!))

  // na mesma sessão, duas vezes
  const s2 = run(s, importAction(back.data as BoardFile, 'i1'), importAction(back.data as BoardFile, 'i2'))
  const [m1, i1, i2] = s2.boards
  check('entra como mesa nova, escondida e com o mesmo nome', s2.boards.length === 3 && !i1.open && i1.name === 'Mesa 1')
  check('mapa, paredes e névoa iguais; combate fica de fora', same([i1.map, i1.walls, i1.fog], [m1.map, m1.walls, m1.fog]) && i1.combat === null && m1.combat !== null)
  const all = s2.boards.flatMap(b => [...b.tokens, ...b.assets].map(t => t.id))
  check('nenhum id repetido entre as mesas', new Set(all).size === all.length)
  check('cada Aria com a própria ficha', [i1, i2].every(b => s2.sheets[b.tokens.find(t => t.name === 'Aria')!.id]?.alignment === 'Leal') && Object.keys(s2.sheets).length === 3)
  check('a sessão continua num formato que o jogador aceita', parseSession(JSON.parse(JSON.stringify(playerSession(s2)))) !== null)
  check('com 3 mesas não entra mais nenhuma', run(s2, importAction(file, 'i3')) === s2)
  check('jogador não pode importar', !canDoSession('jogador', importAction(file, 'x'), s))
})
