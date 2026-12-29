// Testes da ficha do Tower Uno (B-72).
import { test, type Page } from '@playwright/test'
import path from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { check, FIXTURES, openPair, openSheet, OUT, readResult, results, savedSheet, typeInto, until } from './helpers'
import { parseFormula, sheetRefs } from '../src/sheet/formula'
import { newSheet } from '../src/sheet/create'
import { getSystem } from '../src/system'
import { SPELLS } from '../src/ui/sheet/tower/spells'
import { SKILL_KINDS } from '../src/sheet/limits'
import { applyAction } from '../src/table/actions'
import { defaultState } from '../src/table/state'
import { cleanAction, parseState } from '../src/table/validate'

test.afterAll(() => {
  const failed = results.filter(r => !r.ok).length
  console.log(`\n${results.length - failed}/${results.length} verificações passaram`)
})

test('Tower Uno: magia, efeito e tipo (sem navegador)', () => {
  const put = (patch: object) => cleanAction({ type: 'sheet', tokenId: 't1', op: { op: 'patch', list: 'skills', id: 'k', patch } })
  const good = put({ effect: 'x'.repeat(900), kind: 'vida' })
  check('efeito cortado no limite e tipo aceito', good?.type === 'sheet' && good.op.op === 'patch' && JSON.stringify(good.op.patch) === JSON.stringify({ effect: 'x'.repeat(500), kind: 'vida' }))
  check('todas as disciplinas aceitas', SKILL_KINDS.every(kind => put({ kind }) !== null) && SKILL_KINDS.length === 10)
  check('tipo que não existe é ignorado', put({ kind: 'forjado' }) === null)
  let s = applyAction(defaultState('free'), { type: 'sheet', tokenId: 't1', op: { op: 'add', list: 'skills', id: 'k' } })
  // ficha salva antes desta etapa: magia sem efeito nem tipo, e um atributo criado no tempo do Livre
  s = { ...s, sheets: { t1: { ...s.sheets.t1, attrs: [...s.sheets.t1.attrs, { id: 'x1', name: 'Sorte', value: 7 }] } } }
  s = applyAction(s, { type: 'sheet', tokenId: 't1', op: { op: 'number', field: 'magicPoints', value: 10 } })
  s = applyAction(s, { type: 'sheet', tokenId: 't1', op: { op: 'patch', list: 'skills', id: 'k', patch: { quick: true } } })
  check('pontos e uso rápido gravados', s.sheets.t1.magicPoints === 10 && s.sheets.t1.skills[0].quick === true)
  check('ficha antiga abre sem perder nada', isDeepStrictEqual(parseState(JSON.parse(JSON.stringify(s)))?.sheets, s.sheets))
})

test('Tower Uno: lista de magias (sem navegador)', () => {
  const sys = getSystem('free'), refs = sheetRefs(newSheet(sys), sys)
  const count = SPELLS.reduce<Record<string, number>>((n, s) => ({ ...n, [s.kind]: (n[s.kind] ?? 0) + 1 }), {})
  check('80 magias, 10 por disciplina, sem a Necroflame', SPELLS.length === 80 && Object.keys(count).length === 8 && Object.values(count).every(n => n === 10) && !count.necroflame, JSON.stringify(count))
  check('nenhum nome repetido', new Set(SPELLS.map(s => s.name)).size === 80)
  // o que passa cortado pela conferência do mestre chegaria diferente na ficha
  const cut = SPELLS.filter(s => { const a = cleanAction({ type: 'sheet', tokenId: 't1', op: { op: 'patch', list: 'skills', id: 'k', patch: s } }); return !(a?.type === 'sheet' && a.op.op === 'patch' && isDeepStrictEqual(a.op.patch, s)) })
  check('todas entram inteiras na ficha', !cut.length, cut.map(s => s.name).join())
  const bad = SPELLS.filter(s => s.damage && !parseFormula(s.damage, refs).ok)
  check('todos os dados rolam', !bad.length && SPELLS.filter(s => s.damage).length === 37, `${bad.map(s => s.name).join()} / ${SPELLS.filter(s => s.damage).length}`)
})

test('Tower Uno: escolher magia da lista, entre mestre e jogador', async ({ browser }) => {
  test.setTimeout(240_000)
  const { ctx, host, player, errors } = await openPair(browser)
  await openSheet(player, 'Kira'); await openSheet(host, 'Kira')
  for (const p of [host, player]) await p.click('.sheet-tab:has-text("Magia")')
  const names = (p: Page) => p.locator('.tw-magic').evaluateAll(els => els.map(e => e.getAttribute('data-name')).join())
  await player.click('.tw-add')
  const rows = player.locator('.tw-spells button')
  check('abre com todas', (await rows.count()) === 80)
  await player.screenshot({ path: path.join(OUT, 'tower_lista.png') })
  await player.click('.tw-filter [aria-label="Localis"]')
  check('filtro por disciplina', (await rows.count()) === 10)
  await player.fill('[aria-label="Buscar magia"]', 'ancora')
  check('busca sem ligar pra acento', (await rows.evaluateAll(els => els.map(e => e.getAttribute('data-name')).join())) === 'Âncora,Marcar âncora')
  await player.fill('[aria-label="Buscar magia"]', ''); await player.click('.tw-filter [aria-label="Localis"]')
  await player.click('.tw-spells [data-name="Laço hemofílico"]')
  await player.click('.tw-spells [data-name="Investida de compressão"]')
  check('as duas chegam no mestre preenchidas', await until(async () => {
    const k = ((await savedSheet(host, 't3')).skills ?? []) as unknown as Record<string, unknown>[]
    return k.length === 2 && k[0].level === 2 && k[0].kind === 'vida' && k[0].cost === '12 Mana + 2 Cargas de sangue' && k[0].recharge === '10' && k[1].damage === '3d10 + Dano físico + Fortitude' && String(k[1].effect).startsWith('Avança')
  }) && (await names(host)) === 'Laço hemofílico,Investida de compressão', await names(host))
  check('a que já está na ficha não entra de novo', await player.locator('.tw-spells [data-name="Laço hemofílico"]').isDisabled())
  // mudar a da ficha não mexe na lista
  await typeInto(player, '.tw-magic[data-name="Investida de compressão"] [aria-label="Custo"]', '9')
  await until(async () => JSON.stringify((await savedSheet(host, 't3')).skills ?? '').includes('"cost":"9"'))
  check('a lista continua com o custo original', (await player.locator('.tw-spells [data-name="Investida de compressão"] small').innerText()).endsWith('custo 14'))

  // ---- pontos de magia e uso rápido ----
  await typeInto(player, '[aria-label="Pontos de magia"]', '10')
  await player.click('.tw-learned .tw-add')
  await player.click('.tw-magic[data-name="Laço hemofílico"] .tw-pin')
  await player.waitForTimeout(300) // só pro print
  await player.screenshot({ path: path.join(OUT, 'tower_magia.png') })
  check('pontos chegam no mestre', await until(async () => (await host.locator('[aria-label="Pontos de magia"]').inputValue()) === '10'))
  for (const p of [host, player]) await p.click('.sheet-tab:has-text("Ficha")')
  check('só a marcada aparece no uso rápido, pros dois', await until(async () => (await names(host)) === 'Laço hemofílico' && (await names(player)) === 'Laço hemofílico'))
  check('no uso rápido não se edita', (await player.locator('.tw-magics :is(input, textarea)').count()) === 0 && await player.locator('.tw-magics .tw-stars button').first().isDisabled())
  await player.click('.tw-magics .tw-add')
  check('o + mostra só as que faltam', (await player.locator('.tw-magics .tw-spells button').evaluateAll(els => els.map(e => e.getAttribute('data-name')).join())) === 'Investida de compressão')
  await player.click('.tw-spells [data-name="Investida de compressão"]')
  check('entra também pelo +', await until(async () => (await names(host)) === 'Laço hemofílico,Investida de compressão'))
  await player.click('[aria-label="Rolar Investida de compressão"]')
  check('rola pelo uso rápido', await until(async () => (await readResult(host)).values.length === 3))
  await player.click('[aria-label="Tirar Laço hemofílico do uso rápido"]')
  check('o X tira só do atalho', await until(async () => (await names(host)) === 'Investida de compressão') && (await savedSheet(host, 't3')).skills?.length === 2)
  await player.locator('.tw-magics').scrollIntoViewIfNeeded(); await player.screenshot({ path: path.join(OUT, 'tower_rapido.png') })
  await player.click('.sheet-tab:has-text("Magia")')
  await player.setViewportSize({ width: 390, height: 844 })
  await player.screenshot({ path: path.join(OUT, 'tower_magia_celular.png') })
  check('aba Magia cabe no celular', await player.locator('.sheet-scroll').evaluate(el => el.scrollWidth <= el.clientWidth + 1))
  await player.click('.tw-learned .tw-add')
  await player.locator('.tw-picker').scrollIntoViewIfNeeded()
  check('lista cabe no celular', await player.locator('.sheet-scroll').evaluate(el => el.scrollWidth <= el.clientWidth + 1))
  await player.screenshot({ path: path.join(OUT, 'tower_lista_celular.png') })
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('Tower Uno: item (sem navegador)', () => {
  const sys = getSystem('free'), sheet = newSheet(sys)
  sheet.nums = sheet.nums.map(n => (n.name === 'Dano físico' ? { ...n, value: 5 } : n))
  const r = parseFormula('4d12+6+DF', sheetRefs(sheet, sys))
  check('4d12 + 6 + DF usa o Dano físico', r.ok && r.roll.dice.join() === '12,12,12,12' && r.roll.bonus === 11, JSON.stringify(r))
  const put = (patch: object) => cleanAction({ type: 'sheet', tokenId: 't1', op: { op: 'patch', list: 'items', id: 'k', patch } })
  const ok = put({ img: 'a'.repeat(64), rarity: 'Raro', dice: '4d12' })
  check('imagem, raridade e dados aceitos', ok?.type === 'sheet' && ok.op.op === 'patch' && isDeepStrictEqual(ok.op.patch, { img: 'a'.repeat(64), rarity: 'Raro', dice: '4d12' }))
  check('endereço de fora não entra como imagem', put({ img: 'https://exemplo.com/x.png' }) === null)
})

test('Tower Uno: cartão de item entre mestre e jogador', async ({ browser }) => {
  test.setTimeout(300_000)
  const { ctx, host, player, errors } = await openPair(browser)
  await openSheet(player, 'Kira'); await openSheet(host, 'Kira')
  await typeInto(player, '[aria-label="Dano físico"]', '5')
  for (const p of [host, player]) await p.click('.sheet-tab:has-text("Inventário")')
  await typeInto(player, '.sheet [aria-label="Moedas"]', '30')
  await player.click('button:has-text("+ Item")')
  await player.locator('.tw-item[data-name="Novo item"]').waitFor()
  check('item novo já abre, como Comum', (await player.locator('.tw-item-body').count()) === 1 && (await player.locator('.tw-rarity').inputValue()) === 'Comum')
  await typeInto(player, '[aria-label="Nome do item"]', 'Mod: Abre-portas')
  const N = 'Mod: Abre-portas'
  await typeInto(player, '[aria-label="Tipo do item"]', 'Contundente')
  await typeInto(player, '[aria-label="Usos do item"]', 'Ilimitado em RP')
  await typeInto(player, `[aria-label="Descrição de ${N}"]`, 'Um mecanismo que concentra gás pressurizado do traje junto a mana para fornecer uma grande potencia momentânea em um soco, usado pelas equipes Berthianas para abrir portas e forçar passagem', { delay: 1 })
  await typeInto(player, '[aria-label="Nome do efeito"]', 'Abrir passagem')
  await typeInto(player, `[aria-label="Efeito de ${N}"]`, 'Possui (VANTAGEM) em testes de (FORÇA) que envolvam destruição fora de combates', { delay: 1 })
  await typeInto(player, `[aria-label="Dados de ${N}"]`, '4d12')
  await typeInto(player, `[aria-label="Dano de ${N}"]`, '+6 + DF')
  await player.locator('.tw-pic input[type=file]').setInputFiles(path.join(FIXTURES, 'retrato.png'))
  check('imagem do item aparece pros dois', await until(async () => (await player.locator('.tw-pic img').count()) === 1 && (await savedSheet(host, 't3')).items?.[0] !== undefined && !!((await savedSheet(host, 't3')).items![0] as { img?: string }).img, 20_000))
  // na tela do mestre o cartão chegou fechado: abre
  await host.click(`[aria-label="Abrir ${N}"]`)
  check('mestre vê o cartão inteiro', await until(async () => (await host.locator('.tw-pic img').count()) === 1 && (await host.locator('[aria-label="Tipo do item"]').inputValue()) === 'Contundente'
    && (await host.locator('[aria-label="Usos do item"]').inputValue()) === 'Ilimitado em RP' && (await host.locator('.tw-marked mark').allInnerTexts()).join() === 'VANTAGEM,FORÇA,DF'), (await host.locator('.tw-marked mark').allInnerTexts()).join())
  await player.click(`[aria-label="Rolar ${N}"]`)
  await host.waitForSelector('.panel.chat li.entry')
  const r = await readResult(host)
  check('dado do item rola 4d12 + 6 + Dano físico', r.values.length === 4 && r.values[0][0] === 12 && r.bonus === 11, JSON.stringify(r))
  await player.locator('.sheet-toast .x').click()
  await typeInto(player, `[aria-label="Dano de ${N}"]`, '+2+DM')
  check('com DM o rótulo vira Dano mágico', await until(async () => (await player.locator('.tw-roll-box b').last().innerText()).toLowerCase() === 'dano mágico'))
  await typeInto(player, `[aria-label="Dano de ${N}"]`, '+6 + DF')

  // arma do formato de antes vira item
  await player.evaluate(() => { const n = (globalThis as unknown as { __mesaNet: { emit: (t: string, d: unknown) => void } }).__mesaNet
    n.emit('sheet', { tokenId: 't3', b: 'm1', op: { op: 'add', list: 'weapons', id: 'w1' } })
    n.emit('sheet', { tokenId: 't3', b: 'm1', op: { op: 'patch', list: 'weapons', id: 'w1', patch: { name: 'Adaga', damageType: 'cortante', attack: '1d20+2', damage: '1d4+DF' } } }) })
  await player.click('button:has-text("Passar a arma antiga")')
  const list = async () => ((await savedSheet(host, 't3')).items ?? []) as unknown as Record<string, unknown>[]
  check('arma antiga vira cartão, sem perder nada', await until(async () => { const w = (await list()).find(i => i.name === 'Adaga'); return w?.kind === 'cortante' && w.dice === '1d4+DF' && w.effect === 'Ataque: 1d20+2' && !(await savedSheet(host, 't3')).weapons?.length }), JSON.stringify(await list()))

  // fechar, arrastar e tirar
  await player.click('[aria-label="Fechar Adaga"]')
  check('fechar esconde o corpo só desse cartão', (await player.locator('.tw-item-body').count()) === 1)
  const from = (await player.locator('[aria-label="Arrastar Adaga"]').boundingBox())!, to = (await player.locator('.tw-item').first().boundingBox())!
  await player.mouse.move(from.x + 8, from.y + 16); await player.mouse.down(); await player.mouse.move(to.x + 20, to.y + to.height / 2, { steps: 10 }); await player.mouse.up()
  check('arrastar muda a ordem na mesa', await until(async () => (await list())[0].name === 'Adaga'))

  // prints e larguras
  const box = (w: number, h: number) => player.locator('.sheet').evaluate((el, [w, h]) => { el.style.transform = 'translate(80px,20px)'; el.style.width = `${w}px`; el.style.height = `${h}px` }, [w, h])
  const fits = () => player.locator('.sheet-scroll').evaluate(el => el.scrollWidth <= el.clientWidth + 1)
  await player.mouse.move(5, 5)
  await box(1100, 700); await player.screenshot({ path: path.join(OUT, 'tower_itens.png') })
  for (const w of [1100, 760, 640, 380]) { await box(w, 700); check(`inventário cabe em ${w} px`, await fits()) }
  await player.setViewportSize({ width: 390, height: 1000 })
  check('inventário cabe no celular', await fits())
  await player.locator(`.tw-item[data-name="${N}"]`).scrollIntoViewIfNeeded()
  check('nome do item inteiro no celular', await player.locator(`.tw-item[data-name="${N}"] .tw-item-name`).evaluate(el => el.scrollWidth <= el.clientWidth + 1))
  await player.screenshot({ path: path.join(OUT, 'tower_itens_celular.png') })
  await player.setViewportSize({ width: 1280, height: 800 })

  for (let i = 0; i < 2; i++) await player.locator('.tw-item').filter({ has: player.locator('.tw-item-body') }).locator('.sheet-remove').first().click()
  check('tirar pede dois cliques e tira o item', await until(async () => (await list()).length === 1))
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('Tower Uno: aba Ficha entre mestre e jogador, e celular', async ({ browser }) => {
  test.setTimeout(300_000)
  const { ctx, host, player, errors } = await openPair(browser)
  await openSheet(player, 'Kira'); await openSheet(host, 'Kira')
  const id = 't3', val = (p: Page, label: string) => p.locator(`.sheet [aria-label="${label}"]`).inputValue()
  const names = (sel: string) => player.locator(`${sel} .tw-num`).evaluateAll(els => els.map(e => e.getAttribute('data-name')).join())
  check('abas do Tower Uno', (await player.locator('.sheet-tab').allInnerTexts()).join() === 'Ficha,Magia,Inventário,Anotações')
  check('8 atributos, 6 defesas e 4 danos', (await names('.tw-attrs')) === 'Força,Agilidade,Destreza,Intelecto,Carisma,Percepção,Fortitude,Vontade'
    && (await names('.tw-defenses')) === 'Armadura,Robustez,Espírito,Esquiva,Iniciativa,Alas' && (await names('.tw-damages')) === 'Dano físico,Dano mágico,Dano crítico,Dano adicional')

  await typeInto(player, '[aria-label="Título ou descrição curta"]', 'O prodígio da família Cokaqi')
  await typeInto(player, '[aria-label="Força"]', '4')
  await typeInto(player, '[aria-label="Dano mágico"]', '3')
  await typeInto(player, '.sheet [aria-label="Proteção máximo"]', '20')
  await typeInto(player, '.sheet [aria-label="Proteção atual"]', '8')
  await typeInto(player, '.sheet [aria-label="Vida atual"]', '9')
  check('mestre vê título, números, proteção e vida', await until(async () => (await val(host, 'Título ou descrição curta')).startsWith('O prodígio') && (await val(host, 'Força')) === '4'
    && (await val(host, 'Proteção atual')) === '8' && (await val(host, 'Proteção máximo')) === '20' && (await val(host, 'Vida atual')) === '9'))
  check('proteção e vida chegam na etiqueta do token', await until(async () => (await host.locator('.tag', { hasText: 'Kira' }).locator('.bar.extra[data-name="Proteção"]').getAttribute('data-n').catch(() => '')) === '8/20'))

  await player.click('[aria-label="Rolar teste de Força"]')
  await host.waitForSelector('.panel.chat li.entry')
  check('clicar no atributo rola 1d20 + valor (regra provisória)', await until(async () => { const r = await readResult(host); return r.values[0]?.[0] === 20 && r.bonus === 4 }))

  // ---- barra extra ----
  await player.click('.tw-add-bar')
  await player.locator('[aria-label="Nome da barra"]').waitFor()
  await typeInto(player, '[aria-label="Nome da barra"]', 'Cargas de sangue')
  check('barra criada aparece entre a proteção e a vitalidade, pros dois', await until(async () => (await host.locator('.tw-bar-row').evaluateAll(els => els.map(e => e.getAttribute('data-name')).join())) === 'Proteção,Cargas de sangue,Vitalidade,Mana'))
  check('proteção não tem botão de tirar', (await player.locator('.tw-bar-row[data-name="Proteção"] .sheet-remove').count()) === 0)

  // ---- magia ----
  check('sem magia, o uso rápido aponta pra aba Magia', (await player.locator('.tw-magics').innerText()).includes('aba Magia') && (await player.locator('.tw-magics .tw-add').count()) === 0)
  for (const p of [host, player]) await p.click('.sheet-tab:has-text("Magia")')
  await player.click('.tw-add')
  await player.click('.tw-own')
  await player.locator('.tw-magic[data-name="Nova magia"]').waitFor()
  check('criar magia própria fecha a lista', (await player.locator('.tw-picker').count()) === 0)
  await typeInto(player, '[aria-label="Nome da magia"]', 'Drenar vitae')
  await typeInto(player, '[aria-label="História da magia"]', 'Puxa violentamente o sangue em sua direção, drenando o sangue de seus inimigos pelos poros, feridas e ofícios', { delay: 2 })
  await typeInto(player, '[aria-label="Efeito da magia"]', 'Causa 2d6 + Dano mágico e adiciona uma carga de sangue ao orbe', { delay: 2 })
  await typeInto(player, '[aria-label="Custo"]', '12 Mana + 2 Cargas de sangue', { delay: 5 })
  await typeInto(player, '[aria-label="Dados da magia"]', '2d6+Dano mágico')
  await player.click('.tw-stars [aria-label="Nível 3"]')
  await player.click('.tw-kind')
  check('as 9 disciplinas pra escolher', (await player.locator('.tw-kinds button').allInnerTexts()).join() === 'Corpus,Arcanum,Enxame,Hortus Vit,Nostrosangue,Necroflame,Ânima,Localis,Bonerica')
  await player.screenshot({ path: path.join(OUT, 'tower_disciplinas.png') })
  await player.click('.tw-kinds button:has-text("Nostrosangue")')
  check('escolher fecha a lista', (await player.locator('.tw-kinds').count()) === 0)
  const skill = async () => (await savedSheet(host, id)).skills?.[0] as Record<string, unknown> | undefined
  check('magia inteira gravada no mestre', await until(async () => { const k = await skill(); return k?.name === 'Drenar vitae' && k.level === 3 && k.kind === 'vida' && k.cost === '12 Mana + 2 Cargas de sangue' && k.damage === '2d6+Dano mágico' && String(k.effect).startsWith('Causa') }), JSON.stringify(await skill()))
  check('mestre vê 3 estrelas acesas e o tipo', await until(async () => (await host.locator('.tw-stars button.on').count()) === 3 && (await host.locator('.tw-kind[data-kind="vida"]').count()) === 1))
  await player.click('.tw-stars [aria-label="Nível 3"]')
  check('clicar na última estrela tira uma', await until(async () => (await host.locator('.tw-stars button.on').count()) === 2))
  await player.click('[aria-label="Rolar Drenar vitae"]')
  check('dano da magia rola 2d6 + dano mágico', await until(async () => { const r = await readResult(host); return r.values.length === 2 && r.values[0][0] === 6 && r.bonus === 3 }))
  for (const p of [host, player]) await p.click('.sheet-tab:has-text("Ficha")')
  await player.click('.tw-magics .tw-add'); await player.click('.tw-spells [data-name="Drenar vitae"]')

  // ---- retrato ----
  await player.locator('.tw-face input[type=file]').setInputFiles(path.join(FIXTURES, 'retrato.png'))
  check('retrato trocado na ficha aparece pro mestre', await until(async () => (await host.locator('.tw-face img').count()) === 1, 20_000))
  await player.locator('.sheet-toast .x').click().catch(() => {})
  await player.mouse.move(5, 5)
  await player.setViewportSize({ width: 1280, height: 1100 })
  await player.waitForTimeout(300) // só pro print: a janela se ajeita quando a tela muda
  await player.locator('.sheet').evaluate(el => { el.style.transform = 'translate(80px,20px)'; el.style.width = '1100px'; el.style.height = '1060px' })
  await player.screenshot({ path: path.join(OUT, 'tower_ficha.png') })

  // ---- larguras ----
  const fits = () => player.locator('.sheet-scroll').evaluate(el => el.scrollWidth <= el.clientWidth + 1)
  for (const w of [1100, 1050, 1000, 800, 640, 380]) { await player.locator('.sheet').evaluate((el, w) => { el.style.width = `${w}px` }, w); check(`ficha cabe em ${w} px`, await fits()); if (w === 800) await player.screenshot({ path: path.join(OUT, 'tower_media.png') }) }
  await player.locator('.sheet').evaluate(el => { el.style.width = '1050px' })
  check('defesas não invadem os atributos na largura mais apertada', await player.evaluate(() => document.querySelector('.tw-defenses')!.lastElementChild!.getBoundingClientRect().right <= document.querySelector('.tw-sep')!.getBoundingClientRect().left))
  await player.setViewportSize({ width: 390, height: 844 })
  await player.click('.sheet-tab:has-text("Ficha")')
  check('ficha cabe no celular', await fits())
  await player.screenshot({ path: path.join(OUT, 'tower_celular.png') })
  await player.locator('.tw-attrs').scrollIntoViewIfNeeded(); await player.screenshot({ path: path.join(OUT, 'tower_celular2.png') })
  await player.locator('.tw-magics').scrollIntoViewIfNeeded(); await player.locator('.tw-credit').scrollIntoViewIfNeeded(); await player.screenshot({ path: path.join(OUT, 'tower_celular3.png') })
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})
