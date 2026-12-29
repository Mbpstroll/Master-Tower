// Testes da biblioteca do mestre (B-62 personagens + B-33 inimigos): regras sem navegador e mestre/jogador.
import path from 'node:path'
import { test, type Page } from '@playwright/test'
import { entryFromToken, MAX_EACH, placeAction, shownFor, upsert, type LibraryEntry } from '../src/library/library'
import { parseLibrary } from '../src/library/store'
import { newSheet } from '../src/sheet/create'
import { getSystem } from '../src/system'
import { applySession, boardView, defaultSession } from '../src/table/session'
import { cleanAction } from '../src/table/validate'
import { check, openPair, OUT, results, savedState, openToken, until, drawer } from './helpers'

test.afterAll(() => {
  const failed = results.filter(r => !r.ok).length
  console.log(`\n${results.length - failed}/${results.length} verificações passaram`)
})

test('biblioteca: regras (sem navegador)', () => {
  const s0 = defaultSession('dnd5e'), v0 = boardView(s0)!
  const aria = { ...v0.tokens.find(t => t.name === 'Aria')!, hp: 20 }, goblin = v0.tokens.find(t => t.name === 'Goblin')!
  const sheet = { ...newSheet(getSystem('dnd5e')), alignment: 'Leal', notes: 'segredo da família' }
  const ca = entryFromToken(aria, sheet, 'dnd5e', 'l1', 1)
  check('personagem salvo com vida atual e ficha inteira', ca.kind === 'character' && ca.hp === 20 && ca.sheet?.notes === 'segredo da família')
  const en = entryFromToken(goblin, sheet, 'dnd5e', 'l2', 1)
  check('inimigo salvo sem ficha', en.kind === 'enemy' && en.sheet === undefined)

  let list = upsert(upsert([], ca)!, en)!
  const again = entryFromToken({ ...aria, hp: 5, lib: 'l1' }, sheet, 'dnd5e', 'novo', 2, ca)
  list = upsert(list, again)!
  check('salvar de novo atualiza o mesmo item (sem cópia)', list.length === 2 && list.find(e => e.id === 'l1')!.hp === 5)
  check('atualizar a partir do "Goblin 2" mantém o nome "Goblin"', entryFromToken({ ...goblin, name: 'Goblin 2' }, undefined, 'dnd5e', 'x', 3, en).name === 'Goblin')
  const full = Array.from({ length: MAX_EACH }, (_, i) => ({ ...en, id: `e${i}` }))
  check(`no máximo ${MAX_EACH} de cada tipo`, upsert(full, { ...en, id: 'mais' }) === null && upsert(full, { ...ca, id: 'p' }) !== null)
  check('a lista mostra só o sistema da sessão', shownFor([...list, { ...ca, id: 'coc', system: 'coc7' }], 'dnd5e', 'character').length === 1)

  // colocar na mesa
  let s = applySession(s0, { type: 'remove', kind: 'token', id: aria.id })
  s = applySession(s, placeAction(list.find(e => e.id === 'l1')!, 'n1', []))
  const back = boardView(s)!.tokens.find(t => t.id === 'n1')!
  check('personagem volta inteiro: vida como estava, ficha e marca da biblioteca', back.hp === 5 && back.hpMax === aria.hpMax && back.lib === 'l1' && boardView(s)!.sheets.n1?.notes === 'segredo da família')
  const names = () => boardView(s)!.tokens.map(t => t.name)
  s = applySession(s, placeAction(en, 'g1', names()))
  s = applySession(s, placeAction(en, 'g2', names()))
  const g = boardView(s)!.tokens.filter(t => t.lib === 'l2')
  check('inimigo entra numerado e com vida cheia', g.map(t => t.name).join() === 'Goblin 1,Goblin 2' && g.every(t => t.hp === t.hpMax))

  // segurança: o jogador não marca token como da biblioteca; a biblioteca estragada não derruba nada
  const forged = cleanAction({ type: 'patchToken', id: 't1', patch: { hp: 3, lib: 'l1' } })
  check('jogador não consegue mexer na marca da biblioteca', !!forged && forged.type === 'patchToken' && !('lib' in forged.patch))
  const parsed = parseLibrary([ca, { ...en, color: 'vermelho' }, 'lixo', { ...ca, id: 'ok2', img: 'javascript:x' }])
  check('item estragado sai sozinho, o resto fica', parsed.length === 1 && parsed[0].id === 'l1')
  check('biblioteca que não é lista vira vazia', parseLibrary({ a: 1 }).length === 0)
})

const lib = (p: Page) => p.evaluate(() => JSON.parse(localStorage.getItem('mesa-library') ?? '[]') as LibraryEntry[])
const names = (p: Page) => p.evaluate(() => (globalThis as unknown as { __mesaNet: { state: { tokens: { name: string }[] } } }).__mesaNet.state.tokens.map(t => t.name))
const pick = openToken

test('biblioteca: mestre salva e coloca de volta (B-62/B-33)', async ({ browser }) => {
  test.setTimeout(180_000)
  const { ctx, host, player } = await openPair(browser)
  const panel = host.locator('.library')
  await drawer(host, 'lib')
  check('só o mestre vê a biblioteca', (await panel.count()) === 1 && (await player.locator('.library').count()) === 0)

  // ficha mexida pelo jogador, depois o mestre salva a Aria
  await player.evaluate(() => (globalThis as unknown as { __mesaNet: { emit: (t: string, d: unknown) => void } }).__mesaNet.emit('sheet', { tokenId: 't1', op: { op: 'text', field: 'alignment', value: 'Leal' } }))
  check('a ficha da Aria mudou', await until(async () => (await savedState(host)).sheets.t1?.alignment === 'Leal'))
  await pick(host, 'Aria')
  await host.locator('.lib-save').click()
  check('salvo no navegador do mestre, com a ficha', await until(async () => (await lib(host)).some(e => e.name === 'Aria' && e.sheet?.alignment === 'Leal')))
  await drawer(host, 'lib'); await host.locator('[data-tab=character]').click()
  check('o botão vira "Atualizar" e a lista marca "Na mesa"', (await host.locator('.lib-save').innerText()) === 'Atualizar'
    && (await panel.locator('li', { hasText: 'Aria' }).locator('.lib-place').isDisabled()))
  await pick(player, 'Thalos')
  check('o jogador não tem o botão de salvar', (await player.locator('.lib-save').count()) === 0)

  // tira da mesa e coloca de volta
  await host.locator('.card-more').click()
  await host.locator('button', { hasText: 'Remover token' }).click()
  check('Aria saiu da mesa e continua na biblioteca', await until(async () => !(await names(host)).includes('Aria')) && (await lib(host)).length === 1)
  await drawer(host, 'lib')
  await panel.locator('li', { hasText: 'Aria' }).locator('.lib-place').click()
  check('Aria volta com a ficha', await until(async () => {
    const s = await savedState(host), t = (s.tokens as { id: string; name: string; lib?: string }[]).find(it => it.name === 'Aria')
    return !!t?.lib && s.sheets[t.id]?.alignment === 'Leal'
  }))
  check('o jogador vê a Aria de volta', await until(async () => (await names(player)).includes('Aria')))

  // inimigo: salva, coloca duas vezes, atualiza de uma cópia
  await host.keyboard.press('Escape')
  await pick(host, 'Goblin')
  await host.locator('.lib-save').click()
  await drawer(host, 'lib')
  await panel.locator('.lib-tabs button', { hasText: 'Inimigos' }).click()
  await until(async () => (await panel.locator('li').count()) === 1)
  for (let i = 0; i < 2; i++) await panel.locator('li', { hasText: 'Goblin' }).locator('.lib-place').click()
  check('inimigo entra numerado: Goblin 1 e Goblin 2', await until(async () => { const n = await names(host); return n.includes('Goblin 1') && n.includes('Goblin 2') }))
  await host.screenshot({ path: path.join(OUT, 'biblioteca_mestre.png') })
  await host.locator('.drawer > .x').click()
  // quem acabou de entrar já fica com o cartão aberto
  check('a cópia sabe de onde veio', (await host.locator('.token-card input.name').inputValue()) === 'Goblin 2' && (await host.locator('.lib-save').innerText()) === 'Atualizar')
  await host.locator('.lib-save').click()
  check('atualizar pela cópia não cria item nem muda o nome', await until(async () => { const l = await lib(host); return l.length === 2 && l.filter(e => e.kind === 'enemy').map(e => e.name).join() === 'Goblin' }))

  // apagar da biblioteca
  await drawer(host, 'lib')
  await panel.locator('li', { hasText: 'Goblin' }).locator('.lib-remove').click()
  await panel.locator('.lib-remove-yes').click()
  check('apagar tira da biblioteca e não mexe na mesa', await until(async () => (await lib(host)).length === 1) && (await names(host)).includes('Goblin 1'))
  await ctx.close()
})
