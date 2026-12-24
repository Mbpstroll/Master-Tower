// Ficha do D&D 5e (B-71): contas, o que chega dos jogadores, e a aba "Ficha" entre mestre e jogador.
import { test } from '@playwright/test'
import path from 'node:path'
import { check, dragToken, FIXTURES, openPair, openSheet, OUT, readResult, results, savedSheet, savedState, tagText, typeInto, until } from './helpers'
import { applyAction } from '../src/table/actions'
import { defaultState } from '../src/table/state'
import { cleanAction, parseState } from '../src/table/validate'
import { initiativePlan } from '../src/table/combat'
import { newSheet } from '../src/sheet/create'
import { LONG_REST, MAX_SPELLS, dndOf, dndTotals, shownCircles, slotsOf, nextLevelXp, profBonus, tokenBars, type DndPatch } from '../src/sheet/dnd'
import { parseFormula, sheetRefs } from '../src/sheet/formula'
import { getSystem } from '../src/system'
import type { Sheet, SheetOp } from '../src/sheet/types'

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
  const { story: _s, age: _a, spells: _p, treasure: _t, slots: _l, used: _u, castAttr: _c, ...before } = s.dnd!
  const mid = parseState(JSON.parse(JSON.stringify({ ...table, sheets: { t1: { ...s, notes: 'guardada', dnd: before } } })))?.sheets.t1
  check('ficha sem os campos da História abre sem perder nada', mid?.notes === 'guardada' && mid.dnd?.story === '' && mid.dnd.treasure === '' && mid.dnd.prof.furtividade === 2 && mid.dnd.spells.length === 0 && mid.dnd.castAttr === -1 && dndOf({ ...s, dnd: before as typeof s.dnd }).age === '')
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

test('D&D: magias, regras (sem navegador)', () => {
  const go = (s: ReturnType<typeof defaultState>, ...ops: SheetOp[]) => ops.reduce((st, op) => applyAction(st, { type: 'sheet', tokenId: 't1', op }), s)
  const m = maga()
  check('sem atributo escolhido não tem CD nem ataque', dndTotals(m).cd === null && dndTotals(m).cast === null)
  const t = dndTotals({ ...m, dnd: { ...m.dnd!, castAttr: 3, adj: { cd: 1, cast: 2 } } })
  check('CD 15 e ataque +7, com ajuste', t.cd === 16 && t.cast === 9, `${t.cd} ${t.cast}`)

  let s = go(defaultState('dnd5e'), { op: 'addSpell', id: 'a', circle: 3 }, { op: 'patchSpell', id: 'a', patch: { name: 'Bola de Fogo', damage: '8d6' } }, { op: 'addSpell', id: 'a', circle: 1 })
  const d = () => s.sheets.t1.dnd!
  check('cria e edita; id repetido não duplica', d().spells.length === 1 && d().spells[0].name === 'Bola de Fogo' && d().spells[0].circle === 3)
  check('círculo aparece por ter magia, mesmo sem espaço', shownCircles(d()).join() === '0,3')
  s = go(s, { op: 'dnd', patch: { slots: { 1: 4, 3: 2 } } }, { op: 'dnd', patch: { used: { 1: 3 } } }, { op: 'dnd', patch: { used: { 3: 1 } } })
  check('espaços por círculo não se misturam', slotsOf(d(), 1).free === 1 && slotsOf(d(), 3).free === 1 && shownCircles(d()).join() === '0,1,3')
  s = go(s, { op: 'dnd', patch: { slots: { 1: 2 } } })
  check('diminuir o total nunca deixa espaço negativo', slotsOf(d(), 1).free === 0)
  s = go(s, { op: 'dnd', patch: LONG_REST })
  check('descanso longo devolve tudo', slotsOf(d(), 1).free === 2 && slotsOf(d(), 3).free === 2)
  s = go(s, { op: 'removeSpell', id: 'a' }, { op: 'patchSpell', id: 'a', patch: { name: 'volta' } })
  check('edição atrasada não traz de volta magia tirada', d().spells.length === 0)
  for (let i = 0; i < MAX_SPELLS + 5; i++) s = go(s, { op: 'addSpell', id: 'm' + i, circle: 1 })
  check('para em 60 magias', d().spells.length === MAX_SPELLS)
  check('só existe no D&D', applyAction(defaultState('free'), { type: 'sheet', tokenId: 't1', op: { op: 'addSpell', id: 'a', circle: 1 } }).sheets.t1?.dnd === undefined)
  check('mesa com magias passa na conferência inteira', JSON.stringify(parseState(JSON.parse(JSON.stringify(s)))?.sheets.t1.dnd) === JSON.stringify(d()))

  const clean = (op: unknown) => { const a = cleanAction({ type: 'sheet', tokenId: 't1', op }); return a?.type === 'sheet' ? a.op : null }
  const long = clean({ op: 'patchSpell', id: 'a', patch: { desc: 'x'.repeat(900), circle: 40, evil: 1 } })
  check('pedido do jogador: texto cortado, círculo no limite, campo inventado fora', long?.op === 'patchSpell' && long.patch.desc?.length === 300 && long.patch.circle === 9 && !('evil' in long.patch))
  check('lista inteira de magias não entra pelo patch, círculo inventado também não', clean({ op: 'dnd', patch: { spells: [] } }) === null && clean({ op: 'dnd', patch: { slots: { 12: 3 } } }) === null)
})

test('D&D: aba Magias entre mestre e jogador', async ({ browser }) => {
  test.setTimeout(400_000)
  const { ctx, host, player, errors } = await openPair(browser, { system: 'D&D 5e' })
  await openSheet(player, 'Aria')
  await typeInto(player, '[aria-label="Nível"]', '5'); await typeInto(player, '[aria-label="Inteligência"]', '18')
  await openSheet(host, 'Aria')
  for (const p of [host, player]) await p.click('.sheet-tab:has-text("Magias")')
  const num = (p: typeof host, id: string) => p.locator(`.dnd-cast [data-id="${id}"]`).innerText()
  check('sem atributo: CD vazia e ataque desligado', (await num(player, 'cd')) === '…' && await player.locator('[aria-label="Rolar ataque de magia"]').isDisabled())
  await player.selectOption('[aria-label="Atributo de conjuração"]', { label: 'Inteligência' })
  check('CD 15 e ataque +7 pros dois', await until(async () => (await num(host, 'cd')) === '15' && (await num(player, 'cd')) === '15' && (await host.locator('[aria-label="Rolar ataque de magia"]').innerText()) === '+7'))

  // ---- círculos e espaços ----
  const circles = (p: typeof host) => p.locator('.dnd-circle').evaluateAll(els => els.map(e => e.getAttribute('data-circle')).sort().join())
  check('começa só com os truques', (await circles(player)) === '0')
  for (const [c, n] of [[1, '4'], [2, '3'], [3, '2']] as const) {
    await player.click('button:has-text("Adicionar círculo")')
    await player.locator(`[aria-label="Espaços do ${c}º círculo"]`).waitFor()
    await typeInto(player, `[aria-label="Espaços do ${c}º círculo"]`, n)
  }
  await player.click('[aria-label="Mudar os espaços do 3º círculo"]')
  const free = (p: typeof host, c: number) => p.locator(`[data-circle="${c}"] .dnd-slots small`).innerText()
  check('mestre vê os círculos e os totais', await until(async () => (await circles(host)) === '0,1,2,3' && (await free(host, 1)) === '4 de 4' && (await free(host, 3)) === '2 de 2'))
  await player.click('[aria-label="1º círculo, espaço 1: gastar"]')
  check('um clique gasta um só', await until(async () => (await free(host, 1)) === '3 de 4' && (await free(player, 1)) === '3 de 4'))
  await player.click('[aria-label="1º círculo, espaço 2: gastar"]')
  await until(async () => (await free(player, 1)) === '2 de 4')
  await player.click('[aria-label="1º círculo, espaço 4: devolver"]')
  check('no vazio, devolve um', await until(async () => (await free(host, 1)) === '3 de 4'))
  await player.click('[aria-label="3º círculo, espaço 1: gastar"]')
  await until(async () => (await free(player, 3)) === '1 de 2')
  await player.click('button:has-text("Descanso longo")')
  check('descanso longo devolve todos, e aí o botão desliga', await until(async () => (await free(host, 1)) === '4 de 4' && (await free(host, 3)) === '2 de 2' && await player.locator('button:has-text("Descanso longo")').isDisabled()))

  // ---- magias ----
  const add = async (c: number, name: string, info: string, damage: string, atk: boolean, desc: string) => {
    const n = await player.locator(`[data-circle="${c}"] .dnd-spell`).count()
    await player.click(`[data-circle="${c}"] > .dnd-add`)
    await until(async () => (await player.locator(`[data-circle="${c}"] .dnd-spell`).count()) === n + 1)
    const card = player.locator('.dnd-spell-card')
    const fill = async (label: string, v: string) => { await card.locator(`[aria-label="${label}"]`).fill(v); await card.locator(`[aria-label="${label}"]`).blur() }
    await fill('Nome da magia', name); await fill('Ação, alcance e duração', info); if (damage) await fill('Dados da magia', damage)
    await fill('Descrição da magia', desc); if (atk) await card.locator('.sheet-switch').click()
    await until(async () => (await player.locator(`.dnd-spell[data-name="${name}"]`).count()) === 1)
  }
  await add(0, 'Raio de Fogo', '1 ação, 36 m', '2d10', true, 'Um raio de fogo atinge uma criatura ou objeto.')
  await add(1, 'Mísseis Mágicos', '1 ação, 36 m', '3d4+3', false, 'Três dardos que acertam sem rolar ataque.')
  await add(1, 'Escudo Arcano', 'Reação', '', false, '+5 na CA até o próximo turno.')
  await add(2, 'Passo Nebuloso', 'Ação bônus, pessoal', '', false, 'Teleporte de até 9 m.')
  await add(3, 'Bola de Fogo', '1 ação, 45 m, resistência de Destreza', '8d6', false, 'Explosão de 6 m de raio. Quem passa no teste leva metade.')
  await player.click('[aria-label="Preparar Bola de Fogo"]'); await player.click('[aria-label="Preparar Escudo Arcano"]')
  check('contador de preparadas nos dois', await until(async () => (await num(host, 'prepared')) === '2' && (await num(player, 'prepared')) === '2'))
  check('truque não tem marca de preparada', (await player.locator('[aria-label="Preparar Raio de Fogo"]').count()) === 0)
  await host.click('.dnd-spell[data-name="Bola de Fogo"] .dnd-open')
  check('mestre abre e lê a magia do jogador', (await host.locator('[aria-label="Descrição da magia"]').inputValue()).startsWith('Explosão de 6 m'))

  const rolls = async (label: string, chat: string, dice: string, bonus: number) => {
    await player.locator(`.dnd-magic [aria-label="${label}"]`).first().evaluate(el => (el as HTMLButtonElement).click())
    await until(async () => (await host.locator('.panel.chat li.entry').last().locator('.roll-card-label').allInnerTexts())[0] === chat)
    const r = await readResult(host)
    check(`${label}: ${dice} ${bonus}`, r.values.map(([d]) => d).join() === dice && r.bonus === bonus, JSON.stringify(r))
  }
  await rolls('Rolar Raio de Fogo: Ataque', 'Aria · Raio de Fogo: Ataque', '20', 7)
  await rolls('Rolar Bola de Fogo', 'Aria · Bola de Fogo', '6,6,6,6,6,6,6,6', 0)
  await rolls('Rolar ataque de magia', 'Aria · Ataque de magia', '20', 7)
  await player.screenshot({ path: path.join(OUT, 'dnd_magias.png') })

  // tirar com uma edição ainda no ar: não volta
  await player.locator('.dnd-spell-card [aria-label="Nome da magia"]').fill('Bola de Fogo Maior')
  await player.locator('.dnd-spell-card .sheet-remove').evaluate(el => (el as HTMLButtonElement).click())
  await player.locator('.dnd-spell-card .sheet-remove.armed').evaluate(el => (el as HTMLButtonElement).click())
  check('tirar a magia vale pros dois', await until(async () => (await host.locator('[data-circle="3"] .dnd-spell').count()) === 0))
  await player.waitForTimeout(800) // fixa de propósito: prova que a edição atrasada não traz de volta
  check('e ela não volta', (await host.locator('[data-circle="3"] .dnd-spell').count()) === 0)

  await player.click('.sheet-theme'); await player.screenshot({ path: path.join(OUT, 'dnd_magias_claro.png') })
  await player.setViewportSize({ width: 390, height: 800 })
  check('celular: círculos em ordem, sem rolar pro lado', await player.locator('.sheet-scroll').evaluate(el => el.scrollWidth <= el.clientWidth + 1)
    && (await player.locator('.dnd-circle').evaluateAll(els => els.map(e => ({ c: e.getAttribute('data-circle'), y: e.getBoundingClientRect().top })).sort((a, b) => a.y - b.y).map(e => e.c).join())) === '0,1,2,3')
  await player.screenshot({ path: path.join(OUT, 'dnd_magias_celular.png') })
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('D&D: aba Ficha entre mestre e jogador', async ({ browser }) => {
  test.setTimeout(600_000)
  const { ctx, host, player, errors } = await openPair(browser, { system: 'D&D 5e' })
  check('sem mana nas etiquetas', (await host.locator('.tag .bar.mp').count()) === 0 && (await host.locator('.tag .bar.hp').count()) === 6)
  await openSheet(player, 'Aria')
  check('sem mana no painel do token', (await player.locator('.panel.right [aria-label="Mana atual"]').count()) === 0)
  check('quatro abas', (await player.locator('.sheet-tab').allInnerTexts()).join() === 'Ficha,Magias,Inventário,História')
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

test('D&D: aba Inventário entre mestre e jogador, e alvos do celular', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser, { system: 'D&D 5e' })
  await openSheet(player, 'Aria'); await openSheet(host, 'Aria')
  for (const p of [host, player]) await p.click('.sheet-tab:has-text("Inventário")')
  check('moedas com sigla e nome', (await player.locator('.coin').evaluateAll(els => els.map(e => e.querySelector('b')!.textContent + e.querySelector('span')!.textContent).join())) === 'PCCobre,PPPrata,PEElectro,POOuro,PLPlatina')
  await typeInto(player, '[aria-label="Ouro"]', '126')
  await typeInto(player, '[aria-label="Tesouro"]', 'Broche de prata com um selo estranho.')
  check('mestre vê o ouro e o tesouro', await until(async () => (await host.locator('[aria-label="Ouro"]').inputValue()) === '126' && (await host.locator('[aria-label="Tesouro"]').inputValue()).startsWith('Broche')))

  for (const [i, name] of ['Grimório', 'Corda', 'Poção'].entries()) {
    await player.click('.dnd-add-item')
    await until(async () => (await player.locator('.sheet-item').count()) === i + 1)
    await player.locator('.sheet-item[data-name="Novo item"] [aria-label="Nome do item"]').fill(name)
    await player.locator(`.sheet-item [aria-label="Nome do item"]`).first().blur()
    await until(async () => (await player.locator(`.sheet-item[data-name="${name}"]`).count()) === 1)
  }
  await player.click('[aria-label="Abrir descrição de Poção"]')
  await typeInto(player, '[aria-label="Descrição de Poção"]', 'Recupera 2d4+2 de vida.')
  const order = (p: typeof host) => p.locator('.sheet-item').evaluateAll(els => els.map(e => e.getAttribute('data-name')).join())
  check('itens chegam no mestre na ordem', await until(async () => (await order(host)) === 'Grimório,Corda,Poção' || (await order(host)) === 'Grimório,Poção,Corda'), await order(host))
  const before = await order(host)
  const from = (await player.locator('.sheet-item[data-name="Corda"] .sheet-handle').boundingBox())!, to = (await player.locator('.sheet-item[data-name="Grimório"]').boundingBox())!
  await player.mouse.move(from.x + 5, from.y + 10); await player.mouse.down(); await player.mouse.move(to.x + 12, to.y + 4, { steps: 10 }); await player.mouse.up()
  check('arrastar muda a ordem pros dois', await until(async () => (await order(host)) !== before && (await order(host)) === (await order(player)) && (await savedSheet(host, 't1')).items?.[0]?.name === 'Corda'), await order(host))
  await player.screenshot({ path: path.join(OUT, 'dnd_inventario.png') })
  await player.click('.sheet-theme'); await player.screenshot({ path: path.join(OUT, 'dnd_inventario_claro.png') })

  // ---- celular: alvos do dedo ----
  const rowDesk = (await host.locator('.sheet-tab:has-text("Ficha")').click(), await host.locator('.dnd-skills .dnd-row').first().boundingBox())!.height
  await player.setViewportSize({ width: 390, height: 800 })
  const fits = () => player.locator('.sheet-scroll').evaluate(el => el.scrollWidth <= el.clientWidth + 1)
  check('inventário cabe no celular', await fits())
  await player.screenshot({ path: path.join(OUT, 'dnd_inventario_celular.png') })
  await player.locator('.dnd-items').scrollIntoViewIfNeeded()
  await player.screenshot({ path: path.join(OUT, 'dnd_itens_celular.png') })
  await player.click('.sheet-tab:has-text("Magias")')
  check('magias cabem no celular', await fits())
  await player.screenshot({ path: path.join(OUT, 'dnd_magias_celular.png') })
  await player.click('.sheet-tab:has-text("Ficha")')
  // área que responde ao toque de cada bolinha: anda do centro pra cima e pra baixo até sair dela
  const reach = (sel: string) => player.locator(sel).first().evaluate(el => {
    el.scrollIntoView({ block: 'center' })
    const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2
    const span = (dy: number) => { let n = 0; while (n < 60 && el.contains(document.elementFromPoint(x, y + dy * n))) n++; return n - 1 }
    return span(-1) + span(1) + 1
  })
  const sizes = { bolinha: await reach('.dnd-skills .dnd-dot'), linha: await reach('.dnd-skills .dnd-row-roll'), morte: await reach('.dnd-death .dnd-dot'), lapis: await reach('.dnd-skills .dnd-pencil') }
  check('celular: perícia, bolinha e lápis com 35 px ou mais de toque', Object.values(sizes).every(n => n >= 35), JSON.stringify(sizes))
  check('desktop continua com a linha de 25 px', rowDesk === 25, String(rowDesk))
  check('ficha cabe no celular', await fits())
  await player.locator('.dnd-skills').scrollIntoViewIfNeeded()
  await player.screenshot({ path: path.join(OUT, 'dnd_ficha_celular.png') })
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
