// Testes da ficha (B-02, entrega a): regras puras da ficha e a ficha em mestre + jogador.
import { test } from '@playwright/test'
import path from 'node:path'
import { check, openPair, openSheet, OUT, readResult, results, rollDice, samePoint, savedSheet, savedState, savedTokens, steady, synced, tagPos, textOf, typeInto, until, dragToken } from './helpers'
import { applyAction } from '../src/table/actions'
import { defaultState } from '../src/table/state'
import { cleanAction } from '../src/table/validate'
import { canDo } from '../src/table/permissions'
import type { Action, TableState } from '../src/table/types'
import { parseFormula, sheetRefs } from '../src/sheet/formula'
import { newSheet } from '../src/sheet/create'
import { getSystem } from '../src/system'

test.afterAll(() => {
  const failed = results.filter(r => !r.ok).length
  console.log(`\n${results.length - failed}/${results.length} verificações passaram`)
})

const run = (s: TableState, ...acts: Action[]) => acts.reduce(applyAction, s)
const sheetOf = (s: TableState, id = 't1') => s.sheets[id]

test('regras da ficha (sem navegador)', () => {
  const dnd = defaultState('dnd5e')
  check('ficha só nasce na primeira mudança', Object.keys(dnd.sheets).length === 0)

  let s = run(dnd, { type: 'sheet', tokenId: 't1', op: { op: 'text', field: 'title', value: 'O prodígio' } })
  check('ficha nova do D&D vem com os 6 atributos e as moedas', sheetOf(s).attrs.length === 6 && sheetOf(s).coins.map(c => c.name).join() === 'PC,PP,PE,PO,PL')
  const before = sheetOf(s)
  s = run(s,
    { type: 'sheet', tokenId: 't1', op: { op: 'add', list: 'attrs', id: 'x1' } },
    { type: 'sheet', tokenId: 't1', op: { op: 'remove', list: 'attrs', id: 'at0' } },
    { type: 'sheet', tokenId: 't1', op: { op: 'patch', list: 'attrs', id: 'at0', patch: { name: 'Hack' } } },
  )
  check('D&D: atributos fixos (não cria, não tira, não renomeia)', sheetOf(s) === before)
  s = run(s, { type: 'sheet', tokenId: 't1', op: { op: 'patch', list: 'attrs', id: 'at0', patch: { name: 'Hack', value: 16 } } })
  check('D&D: o valor do atributo muda (o nome não)', sheetOf(s).attrs[0].value === 16 && sheetOf(s).attrs[0].name === 'Força')

  let f = run(defaultState('free'), { type: 'sheet', tokenId: 't1', op: { op: 'add', list: 'attrs', id: 'x1' } },
    { type: 'sheet', tokenId: 't1', op: { op: 'patch', list: 'attrs', id: 'x1', patch: { name: 'Sorte' } } },
    { type: 'sheet', tokenId: 't1', op: { op: 'remove', list: 'attrs', id: 'at0' } })
  check('Livre: jogador cria, renomeia e tira atributo', sheetOf(f).attrs.some(a => a.name === 'Sorte') && !sheetOf(f).attrs.some(a => a.id === 'at0'))

  for (let i = 0; i < 25; i++) f = run(f, { type: 'sheet', tokenId: 't1', op: { op: 'add', list: 'items', id: 'i' + i } })
  check('inventário para em 20 itens', sheetOf(f).items.length === 20)
  f = run(f, { type: 'sheet', tokenId: 't1', op: { op: 'move', list: 'items', id: 'i5', to: 0 } })
  check('mover item muda a ordem', sheetOf(f).items[0].id === 'i5' && sheetOf(f).items[1].id === 'i0' && sheetOf(f).items.length === 20)

  f = run(f, { type: 'sheet', tokenId: 't1', op: { op: 'patch', list: 'bars', id: 'ba0', patch: { cur: 50 } } })
  check('barra extra: atual não passa do máximo', sheetOf(f).bars[0].cur === sheetOf(f).bars[0].max)

  const enemy = run(defaultState('free'), { type: 'sheet', tokenId: 't5', op: { op: 'text', field: 'notes', value: 'x' } })
  check('inimigo não tem ficha', !enemy.sheets.t5)
  const forged = { type: 'sheet', tokenId: 't5', op: { op: 'text', field: 'notes', value: 'x' } } as const
  check('jogador não pode pedir ficha de inimigo', !canDo('jogador', forged, defaultState('free')) && canDo('jogador', { ...forged, tokenId: 't1' }, defaultState('free')))

  const removed = run(f, { type: 'remove', kind: 'token', id: 't1' })
  check('ficha sai junto com o token', !removed.sheets.t1)

  const cleaned = cleanAction({ type: 'sheet', tokenId: 't1', op: { op: 'text', field: 'notes', value: 'a'.repeat(9000) } })
  check('anotação longa é cortada no limite', cleaned?.type === 'sheet' && cleaned.op.op === 'text' && cleaned.op.value.length === 4000)
  const lvl = cleanAction({ type: 'sheet', tokenId: 't1', op: { op: 'patch', list: 'skills', id: 'k', patch: { level: 500, costOn: 'sim', evil: 1 } } })
  check('patch de habilidade: número no limite, campo inválido ignorado', lvl?.type === 'sheet' && lvl.op.op === 'patch' && JSON.stringify(lvl.op.patch) === '{"level":99}', JSON.stringify(lvl))
  check('mudança de ficha sem sentido vira null', cleanAction({ type: 'sheet', tokenId: 't1', op: { op: 'apagar-tudo' } }) === null
    && cleanAction({ type: 'sheet', tokenId: 't1', op: { op: 'add', list: 'senhas', id: 'a' } }) === null)
})

// a ficha básica, usada pelo Call of Cthulhu e pelo Livre. A do D&D tem telas próprias: dnd.spec.ts
test('ficha básica entre mestre e jogador', async ({ browser }) => {
  test.setTimeout(600_000) // cenário longo, com a cena 3D renderizando por software
  const { ctx, host, player, errors } = await openPair(browser, { system: 'Call of Cthulhu' })
  check('topo da mesa mostra o sistema', (await host.locator('.system-pill').innerText()) === 'Cthulhu')

  // ---- Personagem ----
  await openSheet(player, 'Aria')
  check('ficha abre com 4 páginas', (await player.locator('.sheet-tab').count()) === 4)
  check('atributos do modelo sem campo de nome (fixos)', (await player.locator('.sheet-grid.attrs .num-card').count()) === 8 && (await player.locator('.sheet-grid.attrs .num-card-row').count()) === 0)
  await typeInto(player, '[aria-label="FOR"]', '65')
  await typeInto(player, '[aria-label="Título ou descrição curta"]', 'O prodígio da família')
  await openSheet(host, 'Aria')
  check('mestre vê o atributo', await until(async () => (await host.locator('[aria-label="FOR"]').inputValue()) === '65'))
  check('mestre vê o título', await until(async () => (await host.locator('[aria-label="Título ou descrição curta"]').inputValue()) === 'O prodígio da família'))

  // digitação vira poucas ações (uma por pausa), não uma por tecla
  const r0 = (await savedState(host)).rev
  await typeInto(player, '[aria-label="Alinhamento"]', 'Caótico e bondoso', { delay: 30 })
  // espera o texto inteiro chegar no mestre: depois dele não vem mais mudança dessa digitação
  await until(async () => (await savedSheet(host, 't1')).alignment === 'Caótico e bondoso')
  const r1 = (await savedState(host)).rev
  check('17 teclas viram no máximo 2 mudanças', r1 - r0 >= 1 && r1 - r0 <= 2, `${r1 - r0} mudanças`)
  check('vida na ficha é a do token', (await player.locator('.sheet [aria-label="Vida atual"]').inputValue()) === '34')
  await player.screenshot({ path: path.join(OUT, 'ficha_personagem.png') })

  // barra extra
  await player.locator('.sheet-section.bars .sheet-add').click()
  await until(async () => (await player.locator('[aria-label="Nome da barra"]').count()) === 2) // a primeira é a Sanidade
  await typeInto(player, '[aria-label="Nome da barra"]', 'Proteção', { last: true })
  check('barra extra criada pelo jogador chega no mestre', await until(async () => (await host.locator('.extra-bar[data-name="Proteção"]').count()) === 1))

  // ---- Combate ----
  await player.click('.sheet-tab:has-text("Combate")')
  await host.click('.sheet-tab:has-text("Combate")')
  await player.click('button:has-text("+ Arma")')
  await player.locator('[aria-label="Nome da arma"]').first().waitFor()
  await typeInto(player, '[aria-label="Nome da arma"]', 'Adaga')
  await typeInto(player, '[aria-label="Dados de ataque"]', '1d20+5')
  await typeInto(player, '[aria-label="Tipo de dano"]', 'perfurante')
  await player.click('button:has-text("+ Habilidade")')
  await player.locator('[aria-label="Nome da habilidade"]').first().waitFor()
  await typeInto(player, '[aria-label="Nome da habilidade"]', 'Lâmina Circular')
  check('custo, recarga e usos começam desligados', (await player.locator('.skill [aria-label="Custo"]').count()) === 0)
  await player.locator('.skill .sheet-switch', { hasText: 'Custo' }).click()
  await player.locator('.skill [aria-label="Custo"]').waitFor()
  await typeInto(player, '.skill [aria-label="Custo"]', '10 + uma carga de sangue')
  check('mestre vê a arma', await until(async () => (await host.locator('.weapon[data-name="Adaga"] [aria-label="Dados de ataque"]').inputValue()) === '1d20+5'))
  check('mestre vê o custo ligado', await until(async () => (await host.locator('.skill [aria-label="Custo"]').inputValue()) === '10 + uma carga de sangue'))
  await player.locator('.skill .sheet-switch', { hasText: 'Custo' }).click()
  check('desligar o custo esconde o campo', await until(async () => (await host.locator('.skill [aria-label="Custo"]').count()) === 0))
  await player.locator('.skill .sheet-switch', { hasText: 'Custo' }).click()
  check('religar traz o texto de volta', await until(async () => (await host.locator('.skill [aria-label="Custo"]').inputValue()) === '10 + uma carga de sangue'))
  await player.screenshot({ path: path.join(OUT, 'ficha_combate.png') })

  // ---- Inventário ----
  await player.click('.sheet-tab:has-text("Inventário")')
  await host.click('.sheet-tab:has-text("Inventário")')
  await typeInto(player, '.coin[data-name="Dinheiro"] input', '50')
  const items = player.locator('.sheet-sortable li')
  for (const name of ['Corda', 'Tocha', 'Poção']) {
    const n = await items.count()
    await player.click('button:has-text("+ Item")')
    await until(async () => (await items.count()) === n + 1) // o item novo já está na tela (o "last" pega ele)
    await typeInto(player, '.sheet-sortable li [aria-label="Nome do item"]', name, { last: true })
  }
  const order = (pg: typeof host) => pg.locator('.sheet-sortable .sheet-item').evaluateAll(els => els.map(e => e.getAttribute('data-name')).join(','))
  check('três itens na ordem em que entraram', await until(async () => (await order(host)) === 'Corda,Tocha,Poção'), await order(host))

  // arrasta a Poção pela alça até o lugar do primeiro item (a lista tem 2 colunas: a Poção está na da direita)
  const handle = player.locator('[aria-label="Arrastar Poção"]')
  const top = await player.locator('.sheet-sortable li').first().boundingBox()
  const pocao = await player.locator('.sheet-sortable li').last().boundingBox()
  const hb = await handle.boundingBox()
  if (hb && top && pocao) {
    const sx = hb.x + hb.width / 2, sy = hb.y + hb.height / 2
    const tx = sx + (top.x - pocao.x), ty = sy + (top.y - pocao.y)
    await player.mouse.move(sx, sy)
    await player.mouse.down()
    for (let i = 1; i <= 10; i++) { await player.mouse.move(sx + ((tx - sx) * i) / 10, sy + ((ty - sy) * i) / 10); await player.waitForTimeout(30) }
    await player.mouse.up()
  }
  check('jogador vê a ordem nova na hora', (await order(player)) === 'Poção,Corda,Tocha', await order(player))
  check('mestre recebe a ordem nova', await until(async () => (await order(host)) === 'Poção,Corda,Tocha'), await order(host))
  // a confirmação do mestre chegou no jogador e mesmo assim a ordem não voltou
  await synced(host, player)
  check('ordem do jogador não volta depois de soltar', (await order(player)) === 'Poção,Corda,Tocha')
  check('mestre vê o dinheiro', await until(async () => (await host.locator('.coin[data-name="Dinheiro"] input').inputValue()) === '50'))

  // limite de 20
  // clique direto no botão (o clique "humano" do Playwright espera a cena 3D a cada vez e fica lento demais)
  const addBtn = player.locator('button:has-text("+ Item")')
  for (let i = 0; i < 17; i++) {
    const n = await items.count()
    await addBtn.evaluate(el => (el as HTMLButtonElement).click())
    await until(async () => (await items.count()) === n + 1)
  }
  check('inventário chega em 20/20 e trava o botão', await until(async () => (await player.locator('.sheet-section:has(h3:has-text("Itens")) .sheet-count').innerText()) === '20/20'
    && await player.locator('button:has-text("+ Item")').isDisabled()))
  await player.screenshot({ path: path.join(OUT, 'ficha_inventario.png') })

  // tirar em dois cliques
  // (clique direto: o botão desarma sozinho em 3 s, e o clique do Playwright com a cena 3D por software pode demorar mais que isso)
  await player.locator('[aria-label="Tirar Corda"]').evaluate(el => (el as HTMLButtonElement).click())
  // o botão virou "Confirmar" (o clique foi tratado) e a Corda continua lá
  await player.locator('[aria-label="Confirmar: tirar Corda"]').waitFor()
  check('primeiro clique só arma o tirar', (await player.locator('.sheet-item[data-name="Corda"]').count()) === 1)
  await player.locator('[aria-label="Confirmar: tirar Corda"]').evaluate(el => (el as HTMLButtonElement).click())
  check('segundo clique tira o item (pro mestre também)', await until(async () => (await host.locator('.sheet-item[data-name="Corda"]').count()) === 0))

  // ---- Anotações ----
  await player.click('.sheet-tab:has-text("Anotações")')
  await host.click('.sheet-tab:has-text("Anotações")')
  await typeInto(player, '[aria-label="Anotações"]', 'Deve 3 PO ao ferreiro.')
  check('anotação chega no mestre', await until(async () => (await host.locator('[aria-label="Anotações"]').inputValue()) === 'Deve 3 PO ao ferreiro.'))

  // ficha salva e fecha com Esc
  // a gravação no banco vem um pouco depois da tela do mestre atualizar
  check('ficha fica salva na mesa', await until(async () => ((await savedState(host)).sheets.t1 as { notes?: string }).notes === 'Deve 3 PO ao ferreiro.'))
  await player.keyboard.press('Escape')
  check('Esc fecha a ficha', (await player.locator('.sheet').count()) === 0)
  await player.keyboard.press('Escape') // fecha o painel do token (ele fica por cima do Goblin)
  await until(async () => (await player.locator('.panel.right').count()) === 0)
  check('inimigo não tem botão de ficha', await (async () => {
    const goblin = await player.locator('.tag', { hasText: 'Goblin' }).first().boundingBox()
    if (!goblin) return false
    await player.mouse.click(goblin.x + 52, goblin.y + 100)
    // o painel abre junto com o resto dele: se o botão de ficha existisse, já estaria ali
    return await until(async () => (await player.locator('.panel.right').count()) === 1) && (await player.locator('.open-sheet').count()) === 0
  })())
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('ficha no sistema Livre e d100', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser)
  await openSheet(player, 'Kira')
  check('Livre começa com os atributos do Miguel', (await player.locator('.sheet-grid.attrs .num-card').count()) === 8 && (await player.locator('.sheet-grid.attrs .num-card[data-name="Vontade"]').count()) === 1)
  check('Livre não mostra modificador', (await player.locator('.num-card-mod').count()) === 0)
  await player.click('button:has-text("+ Atributo")')
  await until(async () => (await player.locator('.sheet-grid.attrs .num-card').count()) === 9)
  await typeInto(player, '.sheet-grid.attrs .num-card:last-child [aria-label="Nome"]', 'Sorte')
  await openSheet(host, 'Kira')
  check('atributo criado no Livre chega no mestre', await until(async () => (await host.locator('.sheet-grid.attrs .num-card').count()) === 9 && (await host.locator('.sheet-grid.attrs .num-card[data-name="Sorte"]').count()) === 1))
  await player.screenshot({ path: path.join(OUT, 'ficha_livre.png') })
  await player.keyboard.press('Escape'); await host.keyboard.press('Escape')

  const chat = player.locator('.panel.chat')
  await chat.locator('[aria-label="Adicionar d100"]').click()
  await chat.locator("button:has-text('Rolar')").click()
  await player.waitForSelector('.panel.chat li.entry[data-values]')
  const r = await readResult(player)
  check('d100 rola de 1 a 100', r.values.length === 1 && r.values[0][0] === 100 && r.values[0][1] >= 1 && r.values[0][1] <= 100, JSON.stringify(r.values))
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('mobile: ficha ocupa a tela', async ({ browser }) => {
  const { ctx, player, errors } = await openPair(browser)
  await openSheet(player, 'Bram') // abre no tamanho normal (no celular o painel de baixo cobre os tokens)
  await player.setViewportSize({ width: 390, height: 800 })
  const sheetFits = async () => { const b = await player.locator('.sheet').boundingBox(); return !!b && b.width <= 391 && b.x >= -1 }
  const okFit = await until(sheetFits)
  const b = await player.locator('.sheet').boundingBox()
  check('ficha na largura do celular', okFit, `${Math.round(b?.width ?? 0)}px`)
  await player.click('.sheet-tab:has-text("Inventário")')
  for (let i = 0; i < 2; i++) await player.locator('button:has-text("+ Item")').evaluate(el => (el as HTMLButtonElement).click())
  await until(async () => (await player.locator('.sheet-sortable li').count()) === 2)
  const mx = await player.locator('.sheet-sortable li').evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().x)))
  check('no celular a lista fica numa coluna só', mx.length === 2 && mx[0] === mx[1], JSON.stringify(mx))
  await player.screenshot({ path: path.join(OUT, 'ficha_mobile_inventario.png') })
  await player.screenshot({ path: path.join(OUT, 'ficha_mobile.png') })
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('ficha: cards de combate, inventário em blocos e barra extra no token', async ({ browser }) => {
  test.setTimeout(480_000)
  const { ctx, host, player, errors } = await openPair(browser)
  const click = (pg: typeof host, sel: string) => pg.locator(sel).first().evaluate(el => (el as HTMLElement).click())

  // ---- barra extra no token ----
  check('Livre: barra Proteção do modelo já aparece na etiqueta do token', (await host.locator('.tag', { hasText: 'Kira' }).locator('.bar.extra[data-name="Proteção"]').count()) === 1)
  check('inimigo não ganha barra extra', (await host.locator('.tag.enemy .bar.extra').count()) === 0)
  await openSheet(player, 'Kira')
  const extraBars = player.locator('.sheet .extra-bar')
  const nBars = await extraBars.count()
  await click(player, '.sheet-section.bars .sheet-add')
  await until(async () => (await extraBars.count()) === nBars + 1)
  // a última barra extra (Vida e Mana vêm depois dela)
  await typeInto(player, '.extra-bar:nth-last-child(3) [aria-label="Nome da barra"]', 'Fôlego')
  const kiraTag = (pg: typeof host) => pg.locator('.tag', { hasText: 'Kira' }).locator('.bar.extra[data-name="Fôlego"]')
  check('barra nova aparece no token pro jogador e pro mestre', await until(async () => (await kiraTag(player).count()) === 1 && (await kiraTag(host).count()) === 1))
  check('barra do token usa a cor e o valor da ficha', (await kiraTag(host).innerText()) === '10/10')
  const tagOrder = await host.locator('.tag', { hasText: 'Kira' }).locator('.bar').evaluateAll(els => els.map(e => e.classList.contains('extra') ? e.getAttribute('data-name') : e.classList.contains('hp') ? 'vida' : 'mana').join(','))
  check('no token, barras extras ficam acima da vida', tagOrder === 'Proteção,Fôlego,vida,mana', tagOrder)
  const sheetOrder = await player.locator('.sheet-bars .stat').evaluateAll(els => els.map(e => e.getAttribute('data-name')).join(','))
  check('na ficha, barras extras ficam acima da vida', sheetOrder === 'Proteção,Fôlego,Vida,Mana', sheetOrder)
  check('sem botões de somar/subtrair nas barras da ficha', (await player.locator('.sheet .steps').count()) === 0)
  await player.keyboard.press('Escape')
  await until(async () => (await player.locator('.sheet').count()) === 0)
  const ins = player.locator('.panel.right')
  const insOrder = await ins.locator('.stat').evaluateAll(els => els.map(e => e.getAttribute('data-name')).join(','))
  check('painel do token mostra as barras extras acima da vida', insOrder === 'Proteção,Fôlego,Vida,Mana', insOrder)
  check('painel do token sem botões de somar/subtrair', (await ins.locator('.steps').count()) === 0)
  await ins.locator('[aria-label="Fôlego atual"]').fill('4')
  check('mudar a barra extra no painel atualiza o token pro mestre', await until(async () => (await kiraTag(host).innerText()) === '4/10'))
  await player.click('.open-sheet')
  await player.waitForSelector('.sheet')
  check('e a ficha também', (await player.locator('.sheet [aria-label="Fôlego atual"]').inputValue()) === '4')

  // ---- combate: esticar a descrição de um card não mexe no vizinho ----
  await player.click('.sheet-tab:has-text("Combate")')
  const cards = player.locator('.sheet-card.weapon')
  await click(player, 'button:has-text("+ Arma")'); await until(async () => (await cards.count()) === 1)
  await click(player, 'button:has-text("+ Arma")'); await until(async () => (await cards.count()) === 2)
  const before = await cards.nth(1).boundingBox()
  const nameBefore = await cards.nth(1).locator('[aria-label="Nome da arma"]').boundingBox()
  await cards.nth(0).locator('[aria-label="Descrição da arma"]').evaluate(el => { (el as HTMLElement).style.height = '320px' })
  await until(async () => ((await cards.nth(0).boundingBox())?.height ?? 0) > (before?.height ?? 0) + 100) // o card esticado já cresceu
  const after = await cards.nth(1).boundingBox()
  const nameAfter = await cards.nth(1).locator('[aria-label="Nome da arma"]').boundingBox()
  check('dois cards lado a lado', !!before && !!(await cards.nth(0).boundingBox()) && Math.abs((await cards.nth(0).boundingBox())!.y - before.y) < 2)
  check('esticar a descrição de um card não estica o vizinho', !!before && !!after && Math.abs(after.height - before.height) < 2, `${before?.height} -> ${after?.height}`)
  check('campos do vizinho não saem do lugar', !!nameBefore && !!nameAfter && Math.abs(nameAfter.y - nameBefore.y) < 2)
  await player.screenshot({ path: path.join(OUT, 'ficha_combate_cards.png') })

  // ---- inventário em blocos ----
  await player.click('.sheet-tab:has-text("Inventário")')
  const items = player.locator('.sheet-sortable li')
  for (const name of ['Corda', 'Tocha', 'Poção', 'Mapa']) {
    const n = await items.count()
    await click(player, 'button:has-text("+ Item")')
    await until(async () => (await items.count()) === n + 1) // o item novo já está na tela (o "last" pega ele)
    await typeInto(player, '.sheet-sortable li [aria-label="Nome do item"]', name, { last: true })
  }
  // o nome do último item já foi gravado (data-name vem da mesa)
  await until(async () => (await player.locator('.sheet-item[data-name="Mapa"]').count()) === 1)
  check('começa em lista de 2 colunas', (await player.locator('.sheet-sortable.columns > ol').count()) === 2)
  const lb = await player.locator('.sheet-sortable li').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y) } }))
  check('lista continua na coluna da direita (1-2 na esquerda, 3-4 na direita)', lb.length === 4 && lb[0].x === lb[1].x && lb[1].y > lb[0].y && lb[2].x > lb[0].x && lb[2].y === lb[0].y, JSON.stringify(lb))
  check('descrição começa recolhida', (await player.locator('.item-desc').count()) === 0)
  await player.click('[aria-label="Abrir descrição de Tocha"]')
  await typeInto(player, '[aria-label="Descrição de Tocha"]', 'Queima por 1 hora')
  // a descrição foi gravada na mesa (é o que marca o item como "com descrição" mais abaixo)
  await until(async () => (await savedSheet(host, 't3')).items?.some((i) => i.name === 'Tocha' && i.desc === 'Queima por 1 hora') === true)
  check('abrir mostra a descrição só daquele item', (await player.locator('.item-desc').count()) === 1)
  const mapaY = (await player.locator('.sheet-item[data-name="Mapa"]').boundingBox())?.y
  check('abrir não empurra a outra coluna', mapaY !== undefined && Math.abs(mapaY - lb[3].y) < 2, `${mapaY} x ${lb[3].y}`)
  await player.click('[aria-label="Recolher descrição de Tocha"]')
  check('recolher esconde a descrição', (await player.locator('.item-desc').count()) === 0)
  check('item com descrição fica marcado', (await player.locator('.sheet-item[data-name="Tocha"] .sheet-expand.has-desc').count()) === 1
    && (await player.locator('.sheet-item[data-name="Corda"] .sheet-expand.has-desc').count()) === 0)
  await player.screenshot({ path: path.join(OUT, 'ficha_inventario_lista.png') })
  await player.click('.sheet-seg button:has-text("Blocos")')
  await until(async () => (await player.locator('.sheet-sortable.columns').count()) === 0)
  const boxes = await player.locator('.sheet-sortable li').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y) } }))
  check('em blocos, os itens ficam lado a lado', boxes.length === 4 && boxes[0].y === boxes[1].y && boxes[1].x > boxes[0].x, JSON.stringify(boxes))
  check('escolha fica lembrada no navegador', (await player.evaluate(() => localStorage.getItem('mesa-inv-view'))) === 'grid')
  await player.screenshot({ path: path.join(OUT, 'ficha_inventario_blocos.png') })

  // arrasta o Mapa (último) até o lugar do primeiro, na diagonal
  const order = (pg: typeof host) => pg.locator('.sheet-sortable .sheet-item').evaluateAll(els => els.map(e => e.getAttribute('data-name')).join(','))
  const h = await player.locator('[aria-label="Arrastar Mapa"]').boundingBox()
  const first = await player.locator('.sheet-sortable li').first().boundingBox()
  const last = await player.locator('.sheet-sortable li').last().boundingBox()
  if (h && first && last) {
    const sx = h.x + h.width / 2, sy = h.y + h.height / 2
    const tx = sx + (first.x - last.x), ty = sy + (first.y - last.y)
    await player.mouse.move(sx, sy)
    await player.mouse.down()
    for (let i = 1; i <= 12; i++) { await player.mouse.move(sx + ((tx - sx) * i) / 12, sy + ((ty - sy) * i) / 12); await player.waitForTimeout(30) }
    await player.mouse.up()
  }
  check('arrastar em blocos reordena na hora', (await order(player)) === 'Mapa,Corda,Tocha,Poção', await order(player))
  await openSheet(host, 'Kira')
  await host.click('.sheet-tab:has-text("Inventário")')
  // (mestre e jogador dividem o mesmo navegador no teste, então a escolha Lista/Blocos é a mesma nas duas abas)
  check('mestre recebe a ordem nova', await until(async () => (await order(host)) === 'Mapa,Corda,Tocha,Poção'), await order(host))
  await player.click('.sheet-seg button:has-text("Lista")')
  check('volta pra lista', (await player.locator('.sheet-sortable.columns').count()) === 1)
  await player.keyboard.press('Escape')
  await player.screenshot({ path: path.join(OUT, 'token_barra_extra.png') })
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('ficha flutuante (B-59): mesa continua funcionando com ela aberta', async ({ browser }) => {
  test.setTimeout(300_000)
  const { ctx, host, player, errors } = await openPair(browser, { bigSheet: false })
  const sheet = host.locator('.sheet')
  const boxOf = async () => (await sheet.boundingBox())!
  const loop = () => host.locator('.stage').getAttribute('data-calm')
  await openSheet(host, 'Kira')
  const b0 = await boxOf()
  check('abre menor, inteira na tela e sem cobrir o meio da mesa nem o chat', b0.width === 520 && b0.x >= 0 && b0.y + b0.height <= 800 && b0.x + b0.width < 640, JSON.stringify(b0))
  check('sem fundo escuro por cima da mesa', (await host.locator('.sheet-backdrop').count()) === 0)
  await host.screenshot({ path: path.join(OUT, 'ficha_flutuante.png') })

  // cada página cabe na largura da janela, sem rolagem pro lado
  const fits = () => host.locator('.sheet-body').evaluate(el => el.scrollWidth <= el.clientWidth + 1)
  for (const t of ['Combate', 'Inventário', 'Anotações', 'Personagem']) {
    await host.click(`.sheet-tab:has-text("${t}")`)
    if (t === 'Combate') { await host.locator('button:has-text("+ Arma")').click(); await host.locator('button:has-text("+ Habilidade")').click(); await until(async () => (await host.locator('.sheet-card.skill').count()) === 1) }
    if (t === 'Inventário') { await host.locator('button:has-text("+ Item")').click(); await until(async () => (await host.locator('.sheet-sortable li').count()) === 1) }
    check(`${t}: cabe na janela pequena`, await fits())
    await host.screenshot({ path: path.join(OUT, `ficha_flutuante_${t}.png`) })
  }

  // ---- a cena descansa só com o mouse na ficha ----
  await host.mouse.move(b0.x + 200, b0.y + 300)
  check('mouse na ficha: a cena descansa', await until(async () => (await loop()) === '1'))
  await host.mouse.move(760, 700)
  check('mouse na mesa: a cena volta ao normal', await until(async () => (await loop()) === '0'))

  // ---- mover token e clicar na mesa com a ficha aberta ----
  await host.locator('.panel.right .x').click() // o painel do token cobre parte da mesa nesta largura
  const name = 'Thalos'
  const at0 = (await savedTokens(host)).find(t => t.name === name)!
  await dragToken(host, name, { dx: 5, dy: 8 })
  check('mestre move token com a ficha aberta', await until(async () => { const t = (await savedTokens(host)).find(t => t.name === name)!; return t.x !== at0.x || t.z !== at0.z }), name)
  await synced(host, player)
  check('jogador vê o token no lugar novo', await until(async () => samePoint(await tagPos(host, name), await tagPos(player, name))))
  check('mexer na mesa não fecha a ficha', (await sheet.count()) === 1)
  await rollDice(host.locator('.panel.chat'), 20)
  check('dados do chat rolam com a ficha aberta', await until(async () => (await host.locator('.panel.chat li.entry').count()) === 1))

  // ---- teclado ----
  await host.mouse.click(760, 740)
  await host.keyboard.press('r')
  check('atalho da mesa funciona com a ficha aberta (R = Régua)', await until(async () => (await host.locator('.app.tool-ruler').count()) === 1))
  await host.mouse.move(700, 560); await host.mouse.down(); await host.mouse.move(800, 600, { steps: 4 })
  await until(async () => (await host.locator('.stage').getAttribute('data-rulers')) === '1')
  await host.keyboard.press('Escape')
  check('Esc no meio da régua cancela a régua e deixa a ficha', await until(async () => (await host.locator('.stage').getAttribute('data-rulers')) === '0') && (await sheet.count()) === 1)
  await host.mouse.up()
  await host.keyboard.press('v')
  const n0 = (await savedTokens(host)).length
  const [tx, ty] = await tagPos(host, name)
  await host.mouse.click(tx + 52, ty + 100)
  await host.waitForSelector('.panel.right')
  await host.locator('.sheet-tab', { hasText: 'Combate' }).click()
  await host.keyboard.press('Delete'); await host.keyboard.press('r')
  await host.mouse.move(760, 740) // só tirar o mouse não basta: o foco continua na ficha
  await host.keyboard.press('Delete')
  await host.waitForTimeout(600) // fixa de propósito: prova que nada foi apagado
  check('Delete e atalhos usando a ficha não mexem na mesa', (await savedTokens(host)).length === n0 && (await host.locator('.app.tool-select').count()) === 1)

  // ---- arrastar, redimensionar e lembrar ----
  const drag = async (from: [number, number], dx: number, dy: number) => { await host.mouse.move(...from); await host.mouse.down(); await host.mouse.move(from[0] + dx, from[1] + dy, { steps: 6 }); await host.mouse.up() }
  const a = await boxOf()
  await drag([a.x + 220, a.y + 14], 120, 30)
  const m = await boxOf()
  check('arrastar pelo topo leva a janela', Math.abs(m.x - a.x - 120) < 2 && Math.abs(m.y - a.y - 30) < 2 && m.width === a.width, JSON.stringify(m))
  await drag([m.x + m.width - 6, m.y + m.height - 6], 100, -150)
  const z = await boxOf()
  check('puxar o canto muda o tamanho', Math.abs(z.width - m.width - 100) < 2 && Math.abs(z.height - m.height + 150) < 2 && z.x === m.x, JSON.stringify(z))
  await drag([z.x + 220, z.y + 14], -900, -900)
  const c = await boxOf()
  check('não sai da tela', c.x === 0 && c.y === 0)
  await drag([c.x + c.width - 6, c.y + c.height - 6], -600, -600)
  const s = await boxOf()
  check('tem tamanho mínimo', s.width === 380 && s.height === 300)
  for (const t of ['Personagem', 'Combate', 'Inventário', 'Anotações']) { await host.click(`.sheet-tab:has-text("${t}")`); check(`${t}: cabe no tamanho mínimo`, await fits()) }
  await host.screenshot({ path: path.join(OUT, 'ficha_flutuante_minima.png') })
  await drag([s.x + 220, s.y + 14], 300, 200)
  const last = await boxOf()
  await host.click('[aria-label="Fechar ficha"]')
  check('× fecha', (await sheet.count()) === 0)
  await host.reload()
  await host.click('text=Retomar mesa')
  await host.waitForSelector('.tag', { timeout: 20000 })
  await steady(host, 'Kira')
  await openSheet(host, 'Kira')
  check('lugar e tamanho lembrados depois de recarregar', JSON.stringify(await boxOf()) === JSON.stringify(last), JSON.stringify(last))
  await host.setViewportSize({ width: 900, height: 420 })
  check('tela menor: a janela continua inteira dentro dela', await until(async () => { const b = await boxOf(); return b.x + b.width <= 900 && b.y + b.height <= 420 }))
  await host.setViewportSize({ width: 390, height: 800 })
  check('no celular ocupa a tela toda, sem canto de redimensionar', await until(async () => { const b = await boxOf(); return b.x === 0 && b.y === 0 && b.width === 390 && b.height === 800 }) && (await host.locator('.sheet-resize').count()) === 0)
  await host.setViewportSize({ width: 1280, height: 800 })
  check('voltando pro desktop, volta pro lugar dela', await until(async () => JSON.stringify(await boxOf()) === JSON.stringify(last)))

  // ---- trocar de ficha sem perder o que estava sendo digitado ----
  await host.click('.sheet-tab:has-text("Anotações")')
  await host.locator('[aria-label="Anotações"]').fill('da Kira')
  await host.locator('.panel.right .x').click()
  await host.locator('[aria-label="Fechar ficha"]').click()
  await openSheet(host, 'Aria')
  check('abre a ficha do outro token', (await sheet.getAttribute('aria-label')) === 'Ficha de Aria')
  const kira = (await savedTokens(host)).find(t => t.name === 'Kira')!
  check('o texto da primeira ficha foi salvo nela', await until(async () => ((await savedSheet(host, kira.id)) as { notes?: string }).notes === 'da Kira'))

  // sem mestre na mesa ninguém sorteia: a seleção de dados fica (B-58)
  await host.locator('[aria-label="Fechar ficha"]').click()
  await host.click('text=Sair da mesa')
  await until(async () => (await player.locator('.people li').count()) === 1, 20000)
  await rollDice(player.locator('.panel.chat'), 6)
  await player.waitForTimeout(500) // fixa de propósito: prova que a seleção não some
  check('sem mestre, os dados escolhidos ficam (B-58)', (await textOf(player.locator('.pool'))) === '1d6')
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('fórmulas da ficha (sem navegador)', () => {
  const dnd = getSystem('dnd5e')
  const sheet = newSheet(dnd)
  sheet.attrs[0].value = 16 // Força 16 -> +3
  sheet.attrs[3].value = 8 // Inteligência 8 -> -1
  const refs = sheetRefs(sheet, dnd)
  const p = (f: string) => parseFormula(f, refs)
  const ok = (f: string) => { const r = p(f); return r.ok ? `${r.roll.dice.join(',')}|${r.roll.bonus}` : `ERRO ${r.error}` }
  check('D&D: atributo soma o modificador (1d20+FOR = 1d20+3)', ok('1d20+FOR') === '20|3', ok('1d20+FOR'))
  check('nome inteiro, com acento e espaço', ok('4d6 + Inteligência') === '6,6,6,6|-1', ok('4d6 + Inteligência'))
  check('sem acento e minúsculo também', ok('4d6+inteligencia') === '6,6,6,6|-1')
  check('outros números da ficha entram (proficiência)', ok('1d20+FOR+Bônus de proficiência') === '20|5', ok('1d20+FOR+Bônus de proficiência'))
  check('subtrair número e atributo', ok('2d6-1-INT') === '6,6|0', ok('2d6-1-INT'))
  check('d sem número vale 1 dado', ok('d8+2') === '8|2')
  check('atributo que não existe é erro', ok('1d20+XYZ').startsWith('ERRO Não achei'), ok('1d20+XYZ'))
  check('dado que não existe é erro', ok('1d7').startsWith('ERRO d7'), ok('1d7'))
  check('sem dado é erro', ok('FOR+2').startsWith('ERRO Falta o dado'))
  check('campo vazio não é erro (só não rola)', (() => { const r = p(''); return !r.ok && r.error === '' })())
  const free = getSystem('free')
  const fr = sheetRefs(newSheet(free), free)
  const fl = (f: string) => { const r = parseFormula(f, fr); return r.ok ? `${r.roll.dice.join(',')}|${r.roll.bonus}` : `ERRO ${r.error}` }
  check('Livre: FOR serve pra Força e Fortitude, pede o nome inteiro', fl('1d20+FOR').includes('Força e Fortitude'), fl('1d20+FOR'))
  check('Livre: Força pelo nome inteiro funciona', fl('1d20+Força') === '20|0')
  check('teste de atributo: D&D 1d20+mod, Cthulhu 1d100 com alvo, Livre 1d20+valor',
    JSON.stringify(dnd.check(16)) === '{"dice":[20],"bonus":3}'
    && JSON.stringify(getSystem('coc7').check(55)) === '{"dice":[100],"bonus":0,"target":55}'
    && JSON.stringify(free.check(4)) === '{"dice":[20],"bonus":4}')
  const forged = cleanAction({ type: 'roll', rid: 'x', dice: [20], bonus: 3, label: 'a'.repeat(200), target: 'muito' })
  check('rolagem com nome comprido é cortada e alvo inválido some', forged?.type === 'roll' && forged.label?.length === 80 && forged.target === undefined)
})

test('rolagens da ficha entre mestre e jogador', async ({ browser }) => {
  test.setTimeout(300_000)
  const { ctx, host, player, errors } = await openPair(browser, { system: 'D&D 5e' })
  await openSheet(player, 'Aria')
  await typeInto(player, '[aria-label="Força"]', '16')
  // a Força nova já está na mesa (o teste de atributo usa o valor de lá)
  await until(async () => (await savedSheet(host, 't1')).attrs?.[0]?.value === 16)

  // teste de atributo
  await player.click('[aria-label="Rolar teste de Força"]')
  await player.waitForSelector('.sheet-toast .sheet-toast-total')
  check('resultado aparece na ficha (o chat fica por baixo)', (await player.locator('.sheet-toast b').innerText()) === 'Aria · Força')
  await host.waitForSelector('.panel.chat li.entry')
  const t = await readResult(host)
  check('teste de Força no D&D: 1d20 + 3', t.values.length === 1 && t.values[0][0] === 20 && t.bonus === 3 && t.total === t.values[0][1] + 3, JSON.stringify(t))
  check('mestre vê o nome da rolagem no chat', (await host.locator('.panel.chat li.entry').last().locator('.roll-card-label').innerText()) === 'Aria · Força')

  // arma: ataque com atributo, dano vazio não rola, fórmula errada não rola
  await player.locator('button:has-text("Adicionar ataque")').evaluate(el => (el as HTMLButtonElement).click())
  await player.locator('[aria-label="Nome da arma"]').first().waitFor()
  await typeInto(player, '[aria-label="Nome da arma"]', 'Adaga')
  await typeInto(player, '[aria-label="Dados de ataque"]', '1d20+FOR+2')
  // a fórmula foi gravada na mesa (o botão de rolar usa a de lá)
  await until(async () => (await savedSheet(host, 't1')).weapons?.[0]?.attack === '1d20+FOR+2')
  check('fórmula mostra o que vai rolar (= 1d20 + 5)', await until(async () => (await player.locator('.weapon .sheet-formula').first().locator('.sheet-formula-hint').innerText()) === '= 1d20 + 5'))
  check('dano vazio: botão de rolar desligado', await player.locator('.dnd-attack [aria-label="Rolar Adaga: Dano"]').isDisabled())
  check('linha do ataque mostra só o bônus', (await player.locator('.dnd-attack [aria-label="Rolar Adaga: Ataque"]').innerText()) === '+5')
  await player.click('.dnd-attack [aria-label="Rolar Adaga: Ataque"]')
  await host.waitForFunction(() => document.querySelector('.panel.chat li.entry:last-child .roll-card-label')?.textContent === 'Aria · Adaga: Ataque', undefined, { timeout: 15_000 }).catch(() => {})
  const a = await readResult(host)
  check('Adaga: Ataque rola 1d20 + 5 no mestre', a.values[0]?.[0] === 20 && a.bonus === 5, JSON.stringify(a))
  check('jogador vê "você" na rolagem da ficha', (await readResult(player)).who.includes('você'))
  await typeInto(player, '[aria-label="Dados de dano"]', '1d8+XYZ')
  check('fórmula errada mostra o erro e não rola', await until(async () => (await player.locator('.weapon .sheet-formula.bad [role="alert"]').innerText()).includes('XYZ') && await player.locator('.weapon [aria-label="Rolar Adaga: Dano"]').isDisabled()))

  // habilidade com dano
  await player.locator('button:has-text("Adicionar característica")').evaluate(el => (el as HTMLButtonElement).click())
  await player.locator('[aria-label="Nome da habilidade"]').first().waitFor()
  await typeInto(player, '[aria-label="Nome da habilidade"]', 'Lâmina Circular')
  await typeInto(player, '[aria-label="Dados de dano da habilidade"]', '4d6+Inteligência')
  // a habilidade (com o nome que vai no chat) foi gravada na mesa
  await until(async () => { const k = (await savedSheet(host, 't1')).skills?.[0]; return k?.name === 'Lâmina Circular' && k?.damage === '4d6+Inteligência' })
  await player.click('.dnd-feature [aria-label="Rolar Lâmina Circular: Dano"]')
  await host.waitForFunction(() => document.querySelector('.panel.chat li.entry:last-child .roll-card-label')?.textContent === 'Aria · Lâmina Circular: Dano', undefined, { timeout: 15_000 }).catch(() => {})
  const d = await readResult(host)
  check('habilidade rola o dano: 4d6 + 0 (Inteligência 10)', d.values.length === 4 && d.values.every(([sd]) => sd === 6) && d.bonus === 0, JSON.stringify(d))
  await player.screenshot({ path: path.join(OUT, 'ficha_rolagens.png') })
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('Call of Cthulhu: teste de atributo com alvo', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser, { system: 'Call of Cthulhu' })
  await openSheet(player, 'Kira')
  await player.click('[aria-label="Rolar teste de FOR"]')
  await player.waitForSelector('.sheet-toast .roll-check')
  await host.waitForSelector('.panel.chat li.entry')
  const r = await readResult(host)
  const verdict = await host.locator('.panel.chat li.entry').last().locator('.roll-check').innerText()
  check('rola 1d100 sem bônus', r.values.length === 1 && r.values[0][0] === 100 && r.bonus === 0, JSON.stringify(r))
  check('chat diz se passou, conferindo com o alvo 50', verdict === (r.total <= 50 ? 'Passou' : 'Falhou'), `${r.total} -> ${verdict}`)
  check('ficha mostra o mesmo veredito', (await player.locator('.sheet-toast .roll-check').innerText()) === verdict)
  await player.screenshot({ path: path.join(OUT, 'ficha_cthulhu_teste.png') })
  await host.screenshot({ path: path.join(OUT, 'chat_cthulhu_teste.png') })
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})
