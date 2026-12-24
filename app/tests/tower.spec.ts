// Testes da ficha do Tower Uno (B-72).
import { test, type Page } from '@playwright/test'
import path from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { check, FIXTURES, openPair, openSheet, OUT, readResult, results, savedSheet, typeInto, until } from './helpers'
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
  check('tipo que não existe é ignorado', put({ kind: 'forjado' }) === null)
  let s = applyAction(defaultState('free'), { type: 'sheet', tokenId: 't1', op: { op: 'add', list: 'skills', id: 'k' } })
  // ficha salva antes desta etapa: magia sem efeito nem tipo, e um atributo criado no tempo do Livre
  s = { ...s, sheets: { t1: { ...s.sheets.t1, attrs: [...s.sheets.t1.attrs, { id: 'x1', name: 'Sorte', value: 7 }] } } }
  check('ficha antiga abre sem perder nada', isDeepStrictEqual(parseState(JSON.parse(JSON.stringify(s)))?.sheets, s.sheets))
})

test('Tower Uno: aba Ficha entre mestre e jogador, e celular', async ({ browser }) => {
  test.setTimeout(300_000)
  const { ctx, host, player, errors } = await openPair(browser)
  await openSheet(player, 'Kira'); await openSheet(host, 'Kira')
  const id = 't3', val = (p: Page, label: string) => p.locator(`.sheet [aria-label="${label}"]`).inputValue()
  const names = (sel: string) => player.locator(`${sel} .tw-num`).evaluateAll(els => els.map(e => e.getAttribute('data-name')).join())
  check('abas do Tower Uno', (await player.locator('.sheet-tab').allInnerTexts()).join() === 'Ficha,Inventário,Anotações')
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
  check('proteção e vida chegam na etiqueta do token', await until(async () => (await host.locator('.tag', { hasText: 'Kira' }).locator('.bar.extra[data-name="Proteção"]').innerText()) === '8/20'))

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
  await player.click('.tw-add')
  await player.locator('.tw-magic[data-name="Nova magia"]').waitFor()
  await typeInto(player, '[aria-label="Nome da magia"]', 'Drenar vitae')
  await typeInto(player, '[aria-label="História da magia"]', 'Puxa violentamente o sangue em sua direção, drenando o sangue de seus inimigos pelos poros, feridas e ofícios', { delay: 2 })
  await typeInto(player, '[aria-label="Efeito da magia"]', 'Causa 2d6 + Dano mágico e adiciona uma carga de sangue ao orbe', { delay: 2 })
  await typeInto(player, '[aria-label="Custo"]', '12 Mana + 2 Cargas de sangue', { delay: 5 })
  await typeInto(player, '[aria-label="Dano da magia"]', '2d6+Dano mágico')
  await player.click('.tw-stars [aria-label="Nível 3"]')
  await player.click('.tw-kind')
  const skill = async () => (await savedSheet(host, id)).skills?.[0] as Record<string, unknown> | undefined
  check('magia inteira gravada no mestre', await until(async () => { const k = await skill(); return k?.name === 'Drenar vitae' && k.level === 3 && k.kind === 'vida' && k.cost === '12 Mana + 2 Cargas de sangue' && k.damage === '2d6+Dano mágico' && String(k.effect).startsWith('Causa') }), JSON.stringify(await skill()))
  check('mestre vê 3 estrelas acesas e o tipo', await until(async () => (await host.locator('.tw-stars button.on').count()) === 3 && (await host.locator('.tw-kind.vida').count()) === 1))
  await player.click('.tw-stars [aria-label="Nível 3"]')
  check('clicar na última estrela tira uma', await until(async () => (await host.locator('.tw-stars button.on').count()) === 2))
  await player.click('[aria-label="Rolar Drenar vitae: Dano"]')
  check('dano da magia rola 2d6 + dano mágico', await until(async () => { const r = await readResult(host); return r.values.length === 2 && r.values[0][0] === 6 && r.bonus === 3 }))

  // ---- retrato ----
  await player.locator('.tw-face input[type=file]').setInputFiles(path.join(FIXTURES, 'retrato.png'))
  check('retrato trocado na ficha aparece pro mestre', await until(async () => (await host.locator('.tw-face img').count()) === 1, 20_000))
  await player.locator('.sheet-toast .x').click().catch(() => {})
  await player.mouse.move(5, 5)
  await player.setViewportSize({ width: 1280, height: 1100 })
  await player.waitForTimeout(300) // só pro print: a janela se ajeita quando a tela muda
  await player.locator('.sheet').evaluate(el => { el.style.transform = 'translate(80px,20px)'; el.style.width = '1100px'; el.style.height = '1060px' })
  await player.screenshot({ path: path.join(OUT, 'tower_ficha.png') })

  // ---- inventário (provisório) e larguras ----
  const fits = () => player.locator('.sheet-scroll').evaluate(el => el.scrollWidth <= el.clientWidth + 1)
  for (const w of [1100, 1050, 1000, 800, 640, 380]) { await player.locator('.sheet').evaluate((el, w) => { el.style.width = `${w}px` }, w); check(`ficha cabe em ${w} px`, await fits()); if (w === 800) await player.screenshot({ path: path.join(OUT, 'tower_media.png') }) }
  await player.locator('.sheet').evaluate(el => { el.style.width = '1050px' })
  check('defesas não invadem os atributos na largura mais apertada', await player.evaluate(() => document.querySelector('.tw-defenses')!.lastElementChild!.getBoundingClientRect().right <= document.querySelector('.tw-sep')!.getBoundingClientRect().left))
  await player.locator('.sheet').evaluate(el => { el.style.width = '380px' })
  await player.click('.sheet-tab:has-text("Inventário")')
  await player.click('button:has-text("+ Arma")')
  check('armas continuam disponíveis no Inventário', await until(async () => (await player.locator('.sheet-card.weapon').count()) === 1))
  check('inventário cabe na janela mínima', await fits())
  await player.setViewportSize({ width: 390, height: 844 })
  check('inventário cabe no celular', await fits())
  await player.screenshot({ path: path.join(OUT, 'tower_inventario_celular.png') })
  await player.click('.sheet-tab:has-text("Ficha")')
  check('ficha cabe no celular', await fits())
  await player.screenshot({ path: path.join(OUT, 'tower_celular.png') })
  await player.locator('.tw-attrs').scrollIntoViewIfNeeded(); await player.screenshot({ path: path.join(OUT, 'tower_celular2.png') })
  await player.locator('.tw-magics').scrollIntoViewIfNeeded(); await player.locator('.tw-credit').scrollIntoViewIfNeeded(); await player.screenshot({ path: path.join(OUT, 'tower_celular3.png') })
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})
