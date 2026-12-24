// Ficha do D&D 5e (B-71): contas, o que chega dos jogadores, e a aba "Ficha" entre mestre e jogador.
import { test } from '@playwright/test'
import path from 'node:path'
import { check, dragToken, FIXTURES, openPair, openSheet, OUT, readResult, results, savedSheet, savedState, tagText, typeInto, until } from './helpers'
import { applyAction } from '../src/table/actions'
import { defaultState } from '../src/table/state'
import { cleanAction, parseState } from '../src/table/validate'
import { initiativePlan } from '../src/table/combat'
import { newSheet } from '../src/sheet/create'
import { dndOf, dndTotals, nextLevelXp, profBonus, tokenBars, type DndPatch } from '../src/sheet/dnd'
import { parseFormula, sheetRefs } from '../src/sheet/formula'
import { getSystem } from '../src/system'
import type { Sheet } from '../src/sheet/types'

test.afterAll(() => {
  const failed = results.filter(r => !r.ok).length
  console.log(`\n${results.length - failed}/${results.length} verificações passaram`)
})

const sys = getSystem('dnd5e')
const maga = (): Sheet => { // Nira, a da maquete: maga 5
  const s = newSheet(sys)
  const v = [8, 14, 14, 18, 12, 10]
  return { ...s, level: 5, attrs: s.attrs.map((a, i) => ({ ...a, value: v[i] })), dnd: { ...dndOf(s), prof: { r3: 1, r4: 1, arcanismo: 1, percepcao: 1, furtividade: 2 } } }
}

test('D&D: contas da ficha (sem navegador)', () => {
  check('proficiência pelo nível', [0, 1, 4, 5, 8, 9, 12, 13, 16, 17, 20, 99].map(profBonus).join() === '2,2,2,3,3,4,4,5,5,6,6,6')
  check('experiência do próximo nível', nextLevelXp(1) === 300 && nextLevelXp(5) === 14000 && nextLevelXp(19) === 355000 && nextLevelXp(20) === null)
  const s = maga(), t = dndTotals(s)
  check('modificadores', t.mods.join() === '-1,2,2,4,1,0', t.mods.join())
  check('resistências', t.saves.join() === '-1,2,2,7,4,0', t.saves.join())
  check('perícia proficiente, sem e dobrada', t.skills.arcanismo === 7 && t.skills.religiao === 4 && t.skills.furtividade === 8 && t.skills.atletismo === -1)
  check('percepção passiva e iniciativa', t.passive === 14 && t.init === 2)
  const adj = dndTotals({ ...s, dnd: { ...s.dnd!, adj: { prof: 1, r3: 2, percepcao: 1, passive: 5, init: 3 } } })
  check('ajustes somam onde devem', adj.prof === 4 && adj.saves[3] === 10 && adj.skills.percepcao === 6 && adj.passive === 21 && adj.init === 5, JSON.stringify(adj))
  const noDnd = newSheet(sys)
  check('ficha nova já calcula', dndTotals(noDnd).passive === 10 && dndTotals(noDnd).prof === 2)

  const refs = sheetRefs(s, sys)
  const f = (x: string) => { const r = parseFormula(x, refs); return r.ok ? `${r.roll.dice.join()}|${r.roll.bonus}` : `ERRO ${r.error}` }
  check('fórmula com PROF', f('1d20+INT+PROF') === '20|7', f('1d20+INT+PROF'))
  check('DES é só a Destreza', f('1d20+DES') === '20|2', f('1d20+DES'))

  // ficha de antes do B-71: sem a parte do D&D e com os números que saíram do modelo
  const old: Sheet = { ...noDnd, nums: [['Classe de Armadura', 13], ['Iniciativa', 9], ['Deslocamento', 12], ['Bônus de proficiência', 4]].map(([name, value], i) => ({ id: `nu${i}`, name: String(name), value: Number(value) })) }
  check('ficha antiga: deslocamento vem junto', dndOf(old).speed === '12 m')
  const oldRefs = sheetRefs(old, sys)
  const of = parseFormula('1d20+DES+PROF', oldRefs)
  check('ficha antiga: DES funciona e a proficiência sai do nível', of.ok && of.roll.bonus === 2)
  const table = { ...defaultState('dnd5e'), sheets: { t1: old, t2: s } }
  const back = parseState(JSON.parse(JSON.stringify(table)))
  check('mesa com ficha antiga e nova passa na conferência inteira', JSON.stringify(back?.sheets.t2.dnd) === JSON.stringify(s.dnd) && back?.sheets.t1.dnd === undefined)
  // ficha do D&D salva antes da aba História: os campos novos entram em branco, o resto fica
  const { story: _s, age: _a, ...before } = s.dnd!
  const mid = parseState(JSON.parse(JSON.stringify({ ...table, sheets: { t1: { ...s, notes: 'guardada', dnd: before } } })))?.sheets.t1
  check('ficha sem os campos da História abre sem perder nada', mid?.notes === 'guardada' && mid.dnd?.story === '' && mid.dnd.prof.furtividade === 2 && dndOf({ ...s, dnd: before as typeof s.dnd }).age === '')
  const plan = initiativePlan('dnd5e', { ...s, dnd: { ...s.dnd!, adj: { init: 3 } } })
  check('combate usa a mesma iniciativa da ficha', plan.kind === 'roll' && plan.bonus === 5)
})

test('D&D: mudanças da ficha (sem navegador)', () => {
  const act = (patch: DndPatch, tokenId = 't1') => ({ type: 'sheet' as const, tokenId, op: { op: 'dnd' as const, patch } })
  let s = [act({ prof: { arcanismo: 1 } }), act({ prof: { r0: 1 } }), act({ adj: { init: 2 } }), act({ race: 'Elfa' })].reduce(applyAction, defaultState('dnd5e'))
  check('marcas e ajustes se juntam, um não apaga o outro', JSON.stringify(s.sheets.t1.dnd?.prof) === '{"arcanismo":1,"r0":1}' && s.sheets.t1.dnd?.adj.init === 2 && s.sheets.t1.dnd.race === 'Elfa')
  const temp = (n: number) => { s = applyAction(s, act({ temp: n })); const d = s.sheets.t1.dnd!; return `${d.temp}/${d.tempMax}` }
  check('vida temporária: ganha, gasta, ganha de novo e zera', [temp(6), temp(2), temp(9), temp(0)].join() === '6/6,2/6,9/9,0/0')
  check('sem valor, não aparece no token', tokenBars(s.sheets.t1).length === 0)
  temp(5)
  check('com valor, vira a barra logo acima da vida', tokenBars(s.sheets.t1).at(-1)?.cur === 5)
  check('só existe no D&D', applyAction(defaultState('free'), act({ temp: 5 })).sheets.t1?.dnd === undefined)

  const clean = (patch: unknown) => { const a = cleanAction({ type: 'sheet', tokenId: 't1', op: { op: 'dnd', patch } }); return a?.type === 'sheet' && a.op.op === 'dnd' ? a.op.patch : null }
  check('pedido do jogador: número no limite, texto cortado', JSON.stringify(clean({ deathOk: 50, temp: -3, adj: { init: 500 } })) === '{"deathOk":3,"temp":0,"adj":{"init":99}}' && clean({ traits: 'a'.repeat(900) })?.traits?.length === 300)
  check('chave inventada, dado que não existe e tempMax forjado são ignorados', clean({ prof: { senha: 1 } }) === null && clean({ hitDie: 7 }) === null && clean({ tempMax: 999 }) === null)
})

test('D&D: aba Ficha entre mestre e jogador', async ({ browser }) => {
  test.setTimeout(600_000)
  const { ctx, host, player, errors } = await openPair(browser, { system: 'D&D 5e' })
  check('sem mana nas etiquetas', (await host.locator('.tag .bar.mp').count()) === 0 && (await host.locator('.tag .bar.hp').count()) === 6)
  await openSheet(player, 'Aria')
  check('sem mana no painel do token', (await player.locator('.panel.right [aria-label="Mana atual"]').count()) === 0)
  check('três abas', (await player.locator('.sheet-tab').allInnerTexts()).join() === 'Ficha,Inventário,História')
  const total = (pg: typeof host, id: string) => pg.locator(`.dnd-row[data-id="${id}"] .dnd-roll`).innerText()

  // ---- contas ----
  await typeInto(player, '[aria-label="Nível"]', '5')
  await typeInto(player, '[aria-label="Inteligência"]', '18')
  await player.click('[aria-label="Proficiência em Arcanismo"]')
  check('nível 5 dá proficiência +3', await until(async () => (await player.locator('[aria-label="Bônus de proficiência"]').innerText()) === '+3'))
  check('Arcanismo proficiente: +7', await until(async () => (await total(player, 'arcanismo')) === '+7'))
  await player.click('[aria-label="Proficiência em Arcanismo"]')
  check('segundo clique dobra: +10', await until(async () => (await total(player, 'arcanismo')) === '+10'))
  await player.click('[aria-label="Proficiência em Arcanismo"]')
  check('terceiro clique tira: +4', await until(async () => (await total(player, 'arcanismo')) === '+4'))

  // ---- ajuste manual ----
  await player.click('[aria-label="Ajustar perícias"]')
  await typeInto(player, '[aria-label="Ajuste de Furtividade"]', '2')
  await player.click('[aria-label="Ajustar perícias"]')
  check('ajuste entra no total', await until(async () => (await total(player, 'furtividade')) === '+2'))
  await player.click('[aria-label="Ajustar iniciativa"]')
  await typeInto(player, '[aria-label="Ajuste de iniciativa"]', '4')
  await player.click('[aria-label="Ajustar iniciativa"]')

  // ---- textos e o que o mestre vê ----
  for (const [label, text] of [['Classe', 'Maga'], ['Raça', 'Alta elfa'], ['Tendência', 'Neutra e boa'], ['Traços', 'Leio tudo em voz alta.'], ['Deslocamento', '7,5 m'], ['Idiomas e proficiências', 'Comum, élfico']]) await typeInto(player, `[aria-label="${label}"]`, text)
  await openSheet(host, 'Aria')
  check('mestre vê tudo igual', await until(async () => (await total(host, 'furtividade')) === '+2' && (await host.locator('[aria-label="Raça"]').inputValue()) === 'Alta elfa'
    && (await host.locator('[aria-label="Deslocamento"]').inputValue()) === '7,5 m' && (await host.locator('[aria-label="Traços"]').inputValue()) === 'Leio tudo em voz alta.'
    && (await host.locator('[aria-label="Idiomas e proficiências"]').inputValue()) === 'Comum, élfico'))

  // ---- vida temporária na ficha, no token e no painel ----
  await typeInto(player, '.sheet [aria-label="Vida temporária"]', '6')
  check('vida temporária aparece no token pros dois', await until(async () => (await tagText(host, 'Aria')).join().includes('+6') && (await tagText(player, 'Aria')).join().includes('+6')), (await tagText(host, 'Aria')).join())
  await host.locator('.panel.right [aria-label="Vida temporária atual"]').fill('2')
  check('gastar pelo painel do token chega na ficha', await until(async () => (await player.locator('.sheet [aria-label="Vida temporária"]').inputValue()) === '2' && (await player.locator('.dnd-hp[data-name="Vida temporária"] small').innerText()) === 'de 6'))
  await typeInto(player, '.sheet [aria-label="Vida temporária"]', '0')
  check('zerou: some do token e do painel', await until(async () => !(await tagText(host, 'Aria')).join().includes('+') && (await host.locator('.panel.right [aria-label="Vida temporária atual"]').count()) === 0))
  await player.click('button:has-text("Adicionar barra")')
  check('jogador ainda cria barra própria', await until(async () => (await host.locator('.dnd-life .extra-bar').count()) === 1))

  // ---- rolagens ----
  const rolls = async (sel: string, label: string, sides: number, bonus: number) => {
    await player.locator(sel).evaluate(el => (el as HTMLButtonElement).click())
    await until(async () => (await host.locator('.panel.chat li.entry').last().locator('.roll-card-label').allInnerTexts())[0] === `Aria · ${label}`)
    const r = await readResult(host)
    check(`rola ${label}: 1d${sides} ${bonus}`, r.values.length === 1 && r.values[0][0] === sides && r.bonus === bonus, JSON.stringify(r))
  }
  await rolls('[aria-label="Rolar teste de Inteligência"]', 'Inteligência', 20, 4)
  await rolls('.dnd-saves [aria-label="Rolar Inteligência"]', 'Resistência de Inteligência', 20, 4)
  await rolls('[aria-label="Rolar Furtividade"]', 'Furtividade', 20, 2)
  await rolls('[aria-label="Rolar dado de vida"]', 'Dado de vida', 8, 0)
  await rolls('.dnd-death .dnd-roll', 'Teste de morte', 20, 0)

  // ---- iniciativa: a da ficha entra no combate uma vez só ----
  await host.locator('.combat-start').evaluate(el => (el as HTMLButtonElement).click())
  const init = async () => ((await savedState(host)).combat as { list: { id: string; init: number | null }[] } | null)?.list.find(e => e.id === 't1')?.init
  await until(async () => (await init()) === null)
  await rolls('[aria-label="Rolar iniciativa"]', 'Iniciativa', 20, 4)
  const first = (await readResult(host)).total
  check('valor entra na lista do combate', await until(async () => (await init()) === first))
  await rolls('[aria-label="Rolar iniciativa"]', 'Iniciativa', 20, 4)
  check('rolar de novo não muda a ordem', (await init()) === first)

  // ---- testes contra a morte, modo claro ----
  await player.click('[aria-label="Sucesso 2"]')
  check('dois sucessos marcados pro mestre também', await until(async () => (await host.locator('[aria-label^="Sucesso"][aria-pressed="true"]').count()) === 2))
  await player.screenshot({ path: path.join(OUT, 'dnd_escuro.png') })
  await player.click('.sheet-theme')
  check('modo claro é só de quem trocou', (await player.locator('.sheet.claro').count()) === 1 && (await host.locator('.sheet.escuro').count()) === 1)
  await player.screenshot({ path: path.join(OUT, 'dnd_claro.png') })
  await player.click('.sheet-tab:has-text("Inventário")')
  check('D&D: moedas PC a PL', (await player.locator('.coin').count()) === 5)
  await player.screenshot({ path: path.join(OUT, 'dnd_inventario.png') })
  check('ficha salva na mesa', (await savedSheet(host, 't1') as unknown as Sheet).dnd?.race === 'Alta elfa')
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('D&D: aba História, com o retrato trocado pelos dois lados', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser, { system: 'D&D 5e' })
  await openSheet(player, 'Aria'); await openSheet(host, 'Aria')
  for (const p of [host, player]) await p.click('.sheet-tab:has-text("História")')
  const photo = (p: typeof host) => p.locator('.dnd-face.big img').evaluateAll(els => els.map(e => { const i = e as HTMLImageElement; return `${i.src} ${i.naturalWidth}x${i.naturalHeight}` })[0] ?? '')
  check('sem retrato: mostra a inicial e "Colocar retrato"', (await player.locator('.dnd-face.big').innerText()) === 'A' && (await player.locator('.dnd-look .dnd-add').innerText()) === 'Colocar retrato')
  const file = path.join(FIXTURES, 'retrato.png')
  await player.locator('.dnd-look input[type=file]').setInputFiles(file)
  check('jogador coloca pela ficha e o mestre vê grande e nítido', await until(async () => (await photo(host)).endsWith('512x672') && (await photo(player)).endsWith('512x672')), await photo(host))
  const first = await photo(host)
  await host.locator('.dnd-look input[type=file]').setInputFiles(file)
  check('mestre troca e o jogador recebe', await until(async () => (await photo(player)).endsWith('512x672') && (await photo(player)) !== first))
  check('é o mesmo retrato do topo da ficha', (await player.locator('.dnd-who img').getAttribute('src')) === (await player.locator('.dnd-face.big img').getAttribute('src')))

  const fields: [string, string][] = [['Idade', '127 anos'], ['Altura', '1,68 m'], ['Peso', '54 kg'], ['Olhos', 'Cinza'], ['Pele', 'Parda'], ['Cabelos', 'Ruivos'], ['Título ou descrição curta', 'A copista da torre'],
    ['História do personagem', 'Cresceu entre as estantes da Torre de Salgueiro.'], ['Aliados e organizações', 'Círculo do Salgueiro'], ['Anotações', 'O ferreiro mentiu sobre a chave.']]
  for (const [label, text] of fields) { await player.locator(`.dnd-story [aria-label="${label}"]`).fill(text); await player.locator(`.dnd-story [aria-label="${label}"]`).blur() }
  check('mestre vê todos os campos', await until(async () => {
    for (const [label, text] of fields) if ((await host.locator(`.dnd-story [aria-label="${label}"]`).inputValue()) !== text) return false
    return true
  }))
  await player.screenshot({ path: path.join(OUT, 'dnd_historia.png') })
  await player.click('.sheet-theme')
  await player.screenshot({ path: path.join(OUT, 'dnd_historia_claro.png') })
  await player.setViewportSize({ width: 390, height: 800 })
  check('celular: cabe sem rolar pro lado', await player.locator('.sheet-scroll').evaluate(el => el.scrollWidth <= el.clientWidth + 1))
  await player.screenshot({ path: path.join(OUT, 'dnd_historia_celular.png') })
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('D&D: janela abre maior, encolhe pra uma coluna e cabe no celular', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser, { system: 'D&D 5e', bigSheet: false })
  await openSheet(host, 'Kira')
  const sheet = host.locator('.sheet'), box = async () => (await sheet.boundingBox())!
  check('abre com 920 de largura, inteira na tela', (await box()).width === 920 && (await box()).y + (await box()).height <= 800, JSON.stringify(await box()))
  const cols = () => host.locator('.dnd-page > .dnd-col').evaluateAll(els => new Set(els.map(e => Math.round(e.getBoundingClientRect().left))).size)
  const fits = () => host.locator('.sheet-scroll').evaluate(el => el.scrollWidth <= el.clientWidth + 1)
  check('três colunas', (await cols()) === 3 && await fits())
  await host.screenshot({ path: path.join(OUT, 'dnd_janela.png') })

  // peso: token andando não pode refazer a ficha aberta (são uns 80 campos)
  const renders = () => host.evaluate(() => ({ ...(globalThis as unknown as { __mesaRenders: Record<string, number> }).__mesaRenders }))
  const r0 = await renders()
  await dragToken(player, 'Bram', { dx: 60, dy: -40, steps: 20 })
  await until(async () => (await renders()).Scene - r0.Scene >= 5)
  const r1 = await renders()
  check('arrasto de token não redesenha a ficha aberta', r1.Scene - r0.Scene >= 5 && r1.DndMainPage === r0.DndMainPage, `cena ${r1.Scene - r0.Scene}, ficha ${r1.DndMainPage - r0.DndMainPage}`)

  const b = await box()
  await host.mouse.move(b.x + b.width - 6, b.y + b.height - 6); await host.mouse.down(); await host.mouse.move(b.x + 394, b.y + b.height - 6, { steps: 6 }); await host.mouse.up()
  check('estreita: uma coluna, com o combate primeiro, sem rolagem pro lado', (await cols()) === 1 && await fits()
    && await host.locator('.dnd-page').evaluate(el => el.querySelector('.dnd-combat')!.getBoundingClientRect().top < el.querySelector('.dnd-attrs')!.getBoundingClientRect().top))
  await host.screenshot({ path: path.join(OUT, 'dnd_estreita.png') })
  await host.setViewportSize({ width: 390, height: 800 })
  await host.locator('.sheet-scroll').evaluate(el => { el.scrollTop = 900 })
  check('celular: abas e × ficam à mão com a página rolada', await until(async () => { const x = await host.locator('.sheet .x').boundingBox(); return !!x && x.y >= 0 && x.y < 60 }) && await fits())
  await host.screenshot({ path: path.join(OUT, 'dnd_celular.png') })
  await host.click('[aria-label="Fechar ficha"]')
  check('fecha no celular', (await sheet.count()) === 0)
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})
