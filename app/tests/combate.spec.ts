// Testes do combate (B-16): ordem de iniciativa, vez e rodada. Só avisa, nunca trava.
// Modo local: mestre e jogador em abas do mesmo navegador.
import { test, type Page } from '@playwright/test'
import path from 'node:path'
import { check, openPair, openTurns, OUT, readResult, results, savedState, textOf, until, openNewToken } from './helpers'
import { defaultState } from '../src/table/state'
import { applyAction } from '../src/table/actions'
import { canDo } from '../src/table/permissions'
import { cleanAction, parseState } from '../src/table/validate'
import { initiativePlan, sheetFor } from '../src/table/combat'
import type { Action, CombatOp, TableState } from '../src/table/types'

test.afterAll(() => {
  const failed = results.filter(r => !r.ok).length
  console.log(`\n${results.length - failed}/${results.length} verificações passaram`)
})

const cb = (c: CombatOp): Action => ({ type: 'combat', c })
const order = (s: TableState) => s.combat?.list.map(e => e.id).join(',') ?? ''
const roll = (s: TableState, id: string, total: number): TableState =>
  applyAction(s, { type: 'roll', rid: 'r' + id, nick: 'X', dice: [20], bonus: 0, results: [{ s: 20, v: total }], total, at: 1, label: 'Iniciativa', init: id })

test('combate: regras (sem navegador)', () => {
  let s = defaultState('free')
  s = applyAction(s, cb({ op: 'start', ids: ['t1', 't2', 't5', 'nao-existe', 't1'] }))
  check('começar: só tokens que existem, sem repetir, rodada 1 e ninguém na vez', order(s) === 't1,t2,t5' && s.combat?.round === 1 && s.combat?.turn === null, order(s))
  s = roll(s, 't5', 12)
  check('rolagem de iniciativa vai pro chat e vira o valor do token', s.log.at(-1)?.kind === 'roll' && s.combat?.list.find(e => e.id === 't5')?.init === 12)
  check('quem rolou sobe pra frente de quem não rolou', order(s) === 't5,t1,t2', order(s))
  s = roll(s, 't1', 18); s = roll(s, 't2', 3)
  check('lista se ordena pelo total', order(s) === 't1,t5,t2', order(s))
  s = applyAction(s, cb({ op: 'order', ids: ['t5', 't1', 't2'] }))
  check('mestre arrasta: ordem muda', order(s) === 't5,t1,t2', order(s))
  const bad = applyAction(s, cb({ op: 'order', ids: ['t5', 't1'] }))
  check('ordem com token faltando é ignorada', bad === s)
  s = roll(s, 't2', 15)
  check('rolar de novo encaixa sem desfazer o ajuste dos outros', order(s) === 't5,t2,t1' || order(s) === 't2,t5,t1', order(s))
  s = applyAction(s, cb({ op: 'set', id: 't2', value: 1 }))
  check('mestre digita o valor', order(s) === 't5,t1,t2' && s.combat?.list.at(-1)?.init === 1, order(s))
  s = applyAction(s, cb({ op: 'next', cur: '' }))
  check('primeiro "Próximo" começa no primeiro da lista', s.combat?.turn === 't5' && s.combat.round === 1)
  const twice = applyAction(applyAction(s, cb({ op: 'next', cur: 't5' })), cb({ op: 'next', cur: 't5' }))
  check('dois cliques ao mesmo tempo não pulam duas vezes', twice.combat?.turn === 't1', twice.combat?.turn ?? '')
  s = applyAction(s, cb({ op: 'next', cur: 't5' })); s = applyAction(s, cb({ op: 'next', cur: 't1' })); s = applyAction(s, cb({ op: 'next', cur: 't2' }))
  check('no fim da lista volta pro primeiro e a rodada sobe', s.combat?.turn === 't5' && s.combat.round === 2, JSON.stringify(s.combat))
  s = applyAction(s, cb({ op: 'prev', cur: 't5' }))
  check('"Voltar" desce a rodada', s.combat?.turn === 't2' && s.combat.round === 1)
  check('não volta antes do começo', applyAction(applyAction(applyAction(s, cb({ op: 'goto', id: 't5' })), cb({ op: 'prev', cur: 't5' })), cb({ op: 'prev', cur: 't5' })).combat?.turn === 't5')
  s = applyAction(s, cb({ op: 'goto', id: 't1' }))
  s = applyAction(s, { type: 'remove', kind: 'token', id: 't1' })
  check('token da vez apagado da mesa: sai da lista e a vez passa pro próximo', order(s) === 't5,t2' && s.combat?.turn === 't2', `${order(s)} / ${s.combat?.turn}`)
  s = applyAction(s, cb({ op: 'add', id: 't3' }))
  check('mestre soma token no fim', order(s) === 't5,t2,t3')
  check('estado com combate passa na conferência do jogador', parseState(JSON.parse(JSON.stringify(s)))?.combat?.list.length === 3)
  const noCombat = JSON.parse(JSON.stringify(defaultState())) as Record<string, unknown>; delete noCombat.combat
  check('mestre antigo (sem combate) vira combate vazio', parseState(noCombat)?.combat === null)

  // permissões e pedidos de jogador
  const playerTurn = applyAction(s, cb({ op: 'goto', id: 't2' }))
  check('só o mestre passa a vez, até a de token de jogador', !canDo('jogador', cb({ op: 'next', cur: 't2' }), playerTurn) && canDo('mestre', cb({ op: 'next', cur: 't2' }), playerTurn))
  check('jogador não começa, ordena, digita nem encerra',
    (['start', 'order', 'set', 'end', 'goto', 'prev', 'next'] as const).every(op => cleanAction({ type: 'combat', c: { op, ids: ['t1'], id: 't2', value: 5, cur: 't2' } }) === null))
  check('jogador não rola iniciativa de inimigo', !canDo('jogador', { type: 'roll', rid: 'x', dice: [20], bonus: 0, init: 't5' }, s))
  check('jogador rola iniciativa de token de jogador no combate', canDo('jogador', { type: 'roll', rid: 'x', dice: [20], bonus: 0, init: 't2' }, s))
  check('jogador não rola iniciativa de quem não está no combate', !canDo('jogador', { type: 'roll', rid: 'x', dice: [20], bonus: 0, init: 't4' }, s))

  // como cada sistema tira a iniciativa
  const dnd = defaultState('dnd5e')
  const dex16 = { ...dnd, sheets: { t1: { ...sheetFor(dnd, 't1')!, attrs: sheetFor(dnd, 't1')!.attrs.map(a => a.name === 'Destreza' ? { ...a, value: 16 } : a) } } }
  const p1 = initiativePlan('dnd5e', sheetFor(dex16, 't1'))
  check('D&D: 1d20 + modificador de Destreza', p1.kind === 'roll' && p1.dice.join() === '20' && p1.bonus === 3, JSON.stringify(p1))
  const free = defaultState('free')
  const fr = { ...free, sheets: { t1: { ...sheetFor(free, 't1')!, nums: sheetFor(free, 't1')!.nums.map(n => n.name === 'Iniciativa' ? { ...n, value: 4 } : n) } } }
  const p2 = initiativePlan('free', sheetFor(fr, 't1'))
  check('Tower Uno: 1d20 + número "Iniciativa"', p2.kind === 'roll' && p2.bonus === 4, JSON.stringify(p2))
  check('inimigo: 1d20 puro', JSON.stringify(initiativePlan('free', sheetFor(free, 't5'))) === JSON.stringify({ kind: 'roll', dice: [20], bonus: 0 }))
  let coc = defaultState('coc7')
  coc = applyAction(coc, cb({ op: 'start', ids: ['t1', 't2'] }))
  coc = { ...coc, sheets: { t2: { ...sheetFor(coc, 't2')!, attrs: sheetFor(coc, 't2')!.attrs.map(a => a.name === 'DES' ? { ...a, value: 70 } : a) } } }
  coc = applyAction(coc, cb({ op: 'fixed', id: 't1' })); coc = applyAction(coc, cb({ op: 'fixed', id: 't2' }))
  check('Call of Cthulhu: pela DES, sem rolar', order(coc) === 't2,t1' && coc.combat?.list[0].init === 70 && coc.combat.list[1].init === 50 && coc.log.length === 0, JSON.stringify(coc.combat))
})

const panel = (p: Page) => p.locator('.combat')
const row = (p: Page, name: string) => panel(p).locator('.init-row', { has: p.locator('.iname', { hasText: new RegExp(`^${name}$`) }) })
const listNames = (p: Page) => panel(p).locator('.init-row .iname').allInnerTexts()
const banner = (p: Page) => p.locator('.turn-status') // o texto do leitor de tela

test('combate: mestre e jogador (B-16)', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser)
  check('jogador não vê a seção Combate sem combate', (await panel(player).count()) === 0)
  check('sem combate, sem faixa', (await banner(host).count()) === 0)

  await host.locator('.combat-start').click()
  await until(async () => (await banner(player).count()) === 1)
  check('faixa no topo nas duas telas: rolem a iniciativa', /rolem a iniciativa/i.test(await banner(player).innerText()) && /Rodada 1/.test(await banner(host).innerText()))
  check('a lista abre sozinha pra rolar a iniciativa, no lugar da fila', (await panel(host).count()) === 1 && (await panel(player).count()) === 1 && (await player.locator('.queue').count()) === 0)
  check('todos os tokens entram', (await listNames(player)).length === 6, (await listNames(player)).join(','))
  check('jogador não tem "Rolar" em inimigo', (await row(player, 'Goblin').locator('.init-roll').count()) === 0 && (await row(player, 'Aria').locator('.init-roll').count()) === 1)
  check('jogador não tem botões do mestre', (await panel(player).locator('.combat-end, .combat-prev, .init-remove, input.init-val').count()) === 0)

  // jogador rola a iniciativa da Aria: chat + valor + lista
  await row(player, 'Aria').locator('.init-roll').click()
  await until(async () => /\d/.test(await row(host, 'Aria').locator('.init-val').inputValue()))
  const r = await readResult(player)
  const ariaVal = Number(await row(host, 'Aria').locator('.init-val').inputValue())
  check('rolagem da Aria cai no chat com o nome', /Aria · Iniciativa/.test(await player.locator('.panel.chat .log li.entry').last().innerText()))
  check('o total vira o valor da Aria na lista', r.total === ariaVal, `${r.total} / ${ariaVal}`)
  check('Aria vai pro topo (única que rolou)', (await listNames(player))[0] === 'Aria', (await listNames(player)).join(','))

  // mestre digita valores e rola o Goblin
  const typeVal = async (name: string, v: number) => { await row(host, name).locator('input.init-val').fill(String(v)) }
  await typeVal('Thalos', 99); await typeVal('Chefe Goblin', 98)
  await row(host, 'Goblin').locator('.init-roll').click()
  await until(async () => (await listNames(player))[0] === 'Thalos' && (await listNames(player))[1] === 'Chefe Goblin')
  check('valor digitado pelo mestre ordena a lista nas duas telas', (await listNames(player)).slice(0, 2).join(',') === 'Thalos,Chefe Goblin', (await listNames(player)).join(','))

  // mestre arrasta o Chefe Goblin pra cima do Thalos
  await row(host, 'Chefe Goblin').locator('.grip').dragTo(row(host, 'Thalos').locator('.iname'))
  check('mestre arrasta pra ajustar a ordem', await until(async () => (await listNames(player)).slice(0, 2).join(',') === 'Chefe Goblin,Thalos'), (await listNames(player)).join(','))

  // começa: vez do primeiro (Chefe Goblin, inimigo)
  await host.locator('.combat-next').click()
  await until(async () => /Chefe Goblin/.test(await banner(player).innerText()))
  check('faixa: vez do Chefe Goblin, rodada 1', /Vez de Chefe Goblin/.test(await banner(player).innerText()) && /Rodada 1/.test(await banner(player).innerText()))
  const tid = await host.evaluate(() => document.querySelector('.stage')?.getAttribute('data-turn'))
  check('token da vez marcado na mesa', tid === 't6' && (await player.locator('.stage').getAttribute('data-turn')) === 't6')
  check('o jogador não tem botão de passar a vez', (await player.locator('.combat-next').count()) === 0)
  check('pro jogador a lista fecha e fica a fila, com o da vez em destaque', (await panel(player).count()) === 0 && (await textOf(player.locator('.queue .now .turn-name'))) === 'Chefe Goblin' && (await player.locator('.queue li').count()) === 6)
  check('clicar no retrato seleciona o token, sem passar a vez', await (async () => { await player.locator('.queue li[data-id="t1"] button').click(); return await until(async () => (await player.locator('.tag.sel', { hasText: 'Aria' }).count()) === 1) && /Chefe Goblin/.test(await banner(host).innerText()) })())
  await player.locator('.token-card [aria-label="Fechar"]').click()
  await player.screenshot({ path: path.join(OUT, 'combate_vez_inimigo_jogador.png') })

  // mestre passa pela fila: vez do Thalos (jogador). Pedido forjado do jogador: ignorado, mesmo na vez de token de jogador
  await host.locator('.combat .x').click()
  await host.locator('.turns-pass .combat-next').click()
  await until(async () => /Vez de Thalos/.test(await banner(player).innerText()))
  check('passar a vez pela fila abre o cartão de quem entrou, só pro mestre', await until(async () => (await host.locator('.token-card input.name').inputValue().catch(() => '')) === 'Thalos') && (await player.locator('.token-card').count()) === 0)
  check('na vez de token de jogador ele também não passa', (await player.locator('.combat-next').count()) === 0)
  await player.screenshot({ path: path.join(OUT, 'combate_vez_jogador.png') })
  type Net = { __mesaNet: { emit: (t: string, d: unknown) => void } }
  await player.evaluate(() => (globalThis as unknown as Net).__mesaNet.emit('turn', { c: { op: 'next', cur: 't2' } }))
  await player.evaluate(() => (globalThis as unknown as Net).__mesaNet.emit('turn', { c: { op: 'end' } }))
  await player.waitForTimeout(800) // fixa de propósito: prova que a vez NÃO mudou
  check('jogador não passa a vez nem encerra (pedido forjado ignorado)', /Vez de Thalos/.test(await banner(host).innerText()))

  await host.locator('.turns-pass .combat-next').click()
  await openTurns(host); await openTurns(player)
  const third = (await listNames(host))[2]
  check('mestre passa a vez', await until(async () => (await banner(host).innerText()).includes(`Vez de ${third}`)), await banner(host).innerText())

  // rodada sobe no fim da lista
  // cada clique espera a vez mudar (o pedido leva de quem era a vez; clique em cima de clique é ignorado de propósito)
  const turnOf = () => host.locator('.combat').getAttribute('data-turn')
  for (let i = 0; i < 3; i++) { const t0 = await turnOf(); await host.locator('.combat-next').click(); await until(async () => (await turnOf()) !== t0) }
  check('a vez anda até o último da lista', (await turnOf()) === await host.locator('.combat .init-row').last().getAttribute('data-id'))
  await host.locator('.combat-next').click()
  check('no fim da lista a rodada sobe e volta pro primeiro', await until(async () => /Rodada 2/.test(await banner(player).innerText()) && (await banner(player).innerText()).includes('Chefe Goblin')), await banner(player).innerText())

  // token da vez apagado da mesa: a vez passa
  check('mesa salva tem o combate', await until(async () => { const c = (await savedState(host) as unknown as TableState).combat; return c?.round === 2 && c.turn === 't6' }))
  await row(host, 'Chefe Goblin').locator('.init-remove').click()
  check('tirar o token da vez passa a vez pro próximo', await until(async () => (await banner(player).innerText()).includes('Vez de Thalos') && (await listNames(player)).length === 5), await banner(player).innerText())

  // encerrar
  await host.locator('.combat-end').click()
  check('encerrar tira a fila e a lista das duas telas', await until(async () => (await banner(player).count()) === 0 && (await panel(player).count()) === 0 && (await banner(host).count()) === 0))
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('combate no celular (B-32): fila embaixo da barra e lista que sobe de baixo', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser)
  await player.setViewportSize({ width: 390, height: 780 })
  await host.locator('.combat-start').click()
  const sheet = player.locator('section.combat'), grip = sheet.locator('.grip-bar')
  const top = async () => Math.round((await sheet.boundingBox())!.y)
  check('a lista sobe sozinha pra rolar a iniciativa, até a metade', await until(async () => (await sheet.count()) === 1) && (await top()) > 300, String(await top()))
  await sheet.locator('.init-row[data-id=t1] .init-roll').click()
  check('rolar pela folha chega no mestre', await until(async () => /\d/.test(await host.locator('.init-row[data-id=t1] .init-val').inputValue())))
  const pull = async (dy: number) => { const b = (await grip.boundingBox())!, x = b.x + b.width / 2, y = b.y + 13; await player.mouse.move(x, y); await player.mouse.down(); await player.mouse.move(x, y + dy, { steps: 3 }); await player.mouse.up() }
  await pull(-80)
  check('puxar a alça pra cima abre inteira, sem cobrir a barra', await until(async () => (await top()) === 64), String(await top()))
  await player.screenshot({ path: path.join(OUT, 'combate_celular_lista.png') })
  await pull(80)
  check('puxar pra baixo reduz', await until(async () => (await top()) > 300))
  await pull(80)
  check('e de novo fecha', await until(async () => (await sheet.count()) === 0))
  await player.locator('.turns-open').click()
  check('a cápsula abre a lista', (await sheet.count()) === 1)
  await sheet.locator('.x').click()
  await host.locator('.combat-next').click()
  await until(async () => /Vez de/.test(await banner(player).innerText()))
  const q = (await player.locator('.queue').boundingBox())!, now = (await player.locator('.queue .now').boundingBox())!
  check('a fila fica na tela, com o da vez à vista', q.y >= 56 && q.y + q.height <= 130 && q.x + q.width <= 390 && now.x >= q.x && now.x < 390, JSON.stringify([q, now]))
  await player.screenshot({ path: path.join(OUT, 'combate_celular.png') })
  await player.locator('.queue .now button').click()
  check('tocar no retrato abre o cartão', await until(async () => (await player.locator('.token-card').count()) === 1))
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('combate: entrar no meio do combate (B-16)', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser)
  // combate só com Aria e Goblin
  type Net = { __mesaNet: { emit: (t: string, d: unknown) => void } }
  await host.locator('.combat-start').click()
  await until(async () => (await panel(host).locator('.init-row').count()) === 6)
  for (const n of ['Thalos', 'Kira', 'Bram', 'Chefe Goblin']) {
    const c0 = await panel(host).locator('.init-row').count()
    await row(host, n).locator('.init-remove').click()
    await until(async () => (await panel(host).locator('.init-row').count()) === c0 - 1)
  }
  await host.locator('.combat-next').click()
  await until(async () => /Vez de/.test(await textOf(banner(player))))
  await openTurns(player)
  const turn0 = await textOf(banner(player))

  await player.evaluate(() => (globalThis as unknown as Net).__mesaNet.emit('turn', { c: { op: 'add', id: 't6' } }))
  await host.waitForTimeout(800) // fixa de propósito: prova que o inimigo NÃO entrou
  check('pedido forjado do jogador pra pôr inimigo é ignorado', !(await listNames(host)).includes('Chefe Goblin'))

  // mestre: lista "Adicionar ao combate" com jogadores e inimigos de fora
  await host.locator('.combat-add-open').click()
  const hostOpts = await host.locator('.combat-add-list button').allInnerTexts()
  check('mestre vê todos os tokens de fora na lista', hostOpts.length === 4 && hostOpts.some(t => /Chefe Goblin/.test(t)), hostOpts.join(','))
  await host.locator('.combat-add-list button', { hasText: 'Chefe Goblin' }).click()
  check('mestre põe inimigo no combate em andamento', await until(async () => (await listNames(player)).includes('Chefe Goblin')))
  check('entra no fim da lista, sem valor', (await listNames(player)).at(-1) === 'Chefe Goblin')
  check('a vez não muda', (await textOf(banner(player))) === turn0)

  // jogador: só tokens de jogador (invocação)
  await player.locator('.combat-add-open').click()
  const plOpts = await player.locator('.combat-add-list button').allInnerTexts()
  check('jogador só vê tokens de jogador pra pôr', plOpts.length === 3 && !plOpts.some(t => /Goblin/.test(t)), plOpts.join(','))
  await player.locator('.combat-add-list button', { hasText: 'Kira' }).click()
  check('jogador põe token de jogador no combate', await until(async () => (await listNames(host)).includes('Kira')))

  // token novo criado no meio do combate já entra
  await openNewToken(host)
  check('formulário mostra "Entrar no combate" marcado', await host.locator('.nt-combat input').isChecked())
  await host.locator('.kind-switch button', { hasText: 'Inimigo' }).click()
  await host.locator('.new-token input[type=text], .new-token input:not([type])').first().fill('Lobo')
  await host.locator('.nt-actions .btn.primary').click()
  check('inimigo novo entra direto no combate', await until(async () => (await listNames(player)).includes('Lobo')))
  await openNewToken(host)
  await host.locator('.nt-combat input').uncheck()
  await host.locator('.new-token input[type=text], .new-token input:not([type])').first().fill('Coruja')
  await host.locator('.nt-actions .btn.primary').click()
  await until(async () => (await host.locator('.tag', { hasText: 'Coruja' }).count()) > 0)
  check('desmarcado: token novo fica fora do combate', !(await listNames(host)).includes('Coruja'))
  await host.screenshot({ path: path.join(OUT, 'combate_adicionar.png') })
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})
