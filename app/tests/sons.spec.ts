// Testes dos efeitos sonoros: o que cada mudança da mesa pede e quem ouve o quê.
// O som de verdade não dá pra ouvir aqui: confere pelo contador __mesaSfx.played (o que tocaria)
// e que os arquivos do catálogo abrem como áudio no navegador.
import { test, type Page } from '@playwright/test'
import { check, dragToken, openPair, results, rollDice, savedTokens, until, openSound } from './helpers'
import { defaultState } from '../src/table/state'
import { applyAction } from '../src/table/actions'
import { soundsFor } from '../src/features/sfx/fromChange'
import { SFX } from '../src/features/sfx/catalog'
import { MAX_HITS, simulate, specsFor } from '../src/features/dice/simulate'
import type { Opening, TableState } from '../src/table/types'

test.afterAll(() => {
  const failed = results.filter(r => !r.ok).length
  console.log(`\n${results.length - failed}/${results.length} verificações passaram`)
})

const none = { mine: () => false, dice3d: true }

test('sons: o que a mesa pede (sem navegador)', () => {
  const s0 = defaultState('free')
  const moved = applyAction(s0, { type: 'moveToken', id: 't1', pos: { x: 0.5, y: 0, z: 0.5 } })
  check('token que troca de quadrado: som de soltar', soundsFor(s0, moved, none).join() === 'token.drop', soundsFor(s0, moved, none).join())
  const settled = applyAction(s0, { type: 'settle', heights: { t1: 1 } })
  check('só a altura mudando (settle): sem som', soundsFor(s0, settled, none).length === 0, soundsFor(s0, settled, none).join())
  check('mesma mesa: sem som', soundsFor(s0, s0, none).length === 0)

  // névoa (B-66): quem termina o movimento num quadrado coberto não faz som pra ninguém, nem pro mestre
  const foggy: TableState = { ...s0, fog: { on: true, open: [{ x: 0, z: 0, w: 2, l: 2 }] } }
  const enemy = s0.tokens.find(t => t.kind === 'enemy')!.id
  const go = (id: string, x: number, from = foggy) => applyAction(from, { type: 'moveToken', id, pos: { x, y: 0, z: 0.5 } })
  for (const [who, id] of [['de jogador', 't1'], ['inimigo', enemy]]) {
    check(`token ${who} que anda na névoa: sem som`, soundsFor(foggy, go(id, 8.5), none).length === 0)
    check(`token ${who} que sai da névoa: som de soltar`, soundsFor(foggy, go(id, 0.5), none).join() === 'token.drop')
    check(`token ${who} que entra na névoa: sem som`, soundsFor(go(id, 0.5), go(id, 8.5, go(id, 0.5)), none).length === 0)
    const off = { ...foggy, fog: { ...foggy.fog, on: false } }
    check(`token ${who} com a névoa desligada: som normal`, soundsFor(off, go(id, 8.5, off), none).join() === 'token.drop')
  }
  const crate = (x: number): TableState => ({ ...foggy, assets: [{ id: 'cx', kind: 'crate', name: 'Caixa', x, y: 0, z: 0.5 } as TableState['assets'][number]] })
  check('objeto na névoa: sem som; na parte revelada: com som', soundsFor(crate(5.5), crate(8.5), none).length === 0 && soundsFor(crate(5.5), crate(0.5), none).join() === 'token.drop')

  const door = (open: boolean): Opening => ({ d: 'x', x: 0, z: 0, kind: 'door', open, wide: false, metal: false, color: '#7a5230', locked: false })
  const closed: TableState = { ...s0, openings: [door(false)] }, opened: TableState = { ...s0, openings: [door(true)] }
  check('porta abre e fecha', soundsFor(closed, opened, none).join() === 'door.open' && soundsFor(opened, closed, none).join() === 'door.close')
  check('porta nova já aberta: sem som', soundsFor(s0, opened, none).length === 0)

  const c1 = applyAction(s0, { type: 'combat', c: { op: 'start', ids: ['t1', 't2'] } })
  check('combate começa', soundsFor(s0, c1, none).join() === 'combat.start')
  const c2 = applyAction(c1, { type: 'combat', c: { op: 'next', cur: '' } })
  check('vez muda', soundsFor(c1, c2, none).join() === 'combat.turn', soundsFor(c1, c2, none).join())
  const c3 = applyAction(c2, { type: 'combat', c: { op: 'end' } })
  check('combate acaba', soundsFor(c2, c3, none).join() === 'combat.end')

  const said = applyAction(s0, { type: 'say', id: 'm1', text: 'oi', nick: 'Ana', at: 1 })
  check('mensagem de outra pessoa: aviso', soundsFor(s0, said, none).join() === 'chat.msg')
  check('mensagem minha: sem aviso', soundsFor(s0, said, { ...none, mine: id => id === 'm1' }).length === 0)
  const rolled = applyAction(s0, { type: 'roll', rid: 'r1', nick: 'Ana', dice: [20], bonus: 0, results: [{ s: 20, v: 7 }], total: 7, at: 1 })
  check('rolagem com dados 3D: o som vem da animação, não daqui', soundsFor(s0, rolled, none).length === 0)
  check('rolagem com dados 3D desligados: som curto do resultado', soundsFor(s0, rolled, { ...none, dice3d: false }).join() === 'dice.result')
  const three = applyAction(s0, { type: 'roll', rid: 'r3', nick: 'Ana', dice: [4, 6, 20], bonus: 0, results: [{ s: 4, v: 2 }, { s: 6, v: 5 }, { s: 20, v: 11 }], total: 18, at: 1 })
  check('dados 3D desligados: um clique por dado', soundsFor(s0, three, { ...none, dice3d: false }).join() === 'dice.result,dice.result,dice.result')

  // batidas da física: cada dado tem as suas, no passo em que bate
  const sim = simulate(specsFor([{ s: 4, v: 2 }, { s: 6, v: 5 }, { s: 20, v: 11 }]), 'seed-sons', 5, 3)
  const dice = new Set(sim.hits.map(h => h.die))
  check('cada um dos 3 dados tem batida própria', dice.size === 3, JSON.stringify(sim.hits.map(h => [h.die, h.step, +h.v.toFixed(1)])))
  check('batidas em ordem de tempo e dentro da animação', sim.hits.every((h, i) => h.step < sim.steps && (i === 0 || sim.hits[i - 1].step <= h.step)))
  const many = simulate(specsFor(Array.from({ length: 20 }, () => ({ s: 6, v: 3 }))), 'seed-muitos', 5, 3)
  check(`20 dados: no máximo ${MAX_HITS} batidas com som`, many.hits.length <= MAX_HITS && many.hits.length > 10, String(many.hits.length))
  const again = simulate(specsFor([{ s: 4, v: 2 }, { s: 6, v: 5 }, { s: 20, v: 11 }]), 'seed-sons', 5, 3)
  check('mesma rolagem, mesmas batidas em todas as telas', JSON.stringify(again.hits) === JSON.stringify(sim.hits))

  const both = applyAction(moved, { type: 'combat', c: { op: 'start', ids: ['t1'] } })
  check('duas mudanças juntas (mesa inteira chegando): os dois sons', soundsFor(s0, both, none).join() === 'token.drop,combat.start', soundsFor(s0, both, none).join())
})

const played = (p: Page) => p.evaluate(() => [...((globalThis as unknown as { __mesaSfx?: { played: string[] } }).__mesaSfx?.played ?? [])])
const clear = (p: Page) => p.evaluate(() => { const d = (globalThis as unknown as { __mesaSfx?: { played: string[] } }).__mesaSfx; if (d) d.played.length = 0 })
const heard = async (p: Page, name: string) => until(async () => (await played(p)).includes(name))

test('sons: mestre e jogador', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser)
  const p0 = await played(player)
  check('quem entra não ouve a mesa que já estava lá', !p0.some(n => /^(token|door|combat|chat|dice)\./.test(n)), p0.join())

  // arquivos do catálogo abrem como áudio
  const bad = await host.evaluate(async files => {
    const c = new AudioContext(), out: string[] = []
    for (const f of files) {
      try { await c.decodeAudioData(await (await fetch('./sfx/' + f)).arrayBuffer()) } catch { out.push(f) }
    }
    return out
  }, [...new Set(Object.values(SFX).flatMap((d: { file: string; variants?: string[] }) => [d.file, ...(d.variants ?? [])]))])
  check('todos os arquivos do catálogo existem e abrem como áudio', bad.length === 0, bad.join())

  // token: quem arrasta ouve pegar e soltar; o outro ouve soltar
  await clear(host); await clear(player)
  const before = (await savedTokens(host)).find(t => t.id === 't1')!
  await dragToken(host, 'Aria')
  await until(async () => { const t = (await savedTokens(host)).find(t => t.id === 't1')!; return t.x !== before.x || t.z !== before.z })
  check('mestre arrasta: ouve pegar e soltar', await heard(host, 'token.drop') && (await played(host)).includes('token.pick'), (await played(host)).join())
  check('jogador ouve o token cair', await heard(player, 'token.drop'), (await played(player)).join())
  check('jogador não ouve pegar (só quem arrasta)', !(await played(player)).includes('token.pick'))

  // dados com 3D desligado: todo mundo ouve o resultado
  await clear(host); await clear(player)
  await rollDice(player.locator('.panel.chat'), 20)
  check('rolagem: os dois ouvem o resultado', await heard(host, 'dice.result') && await heard(player, 'dice.result'))

  // mensagem: quem recebe ouve, quem mandou não
  await clear(host); await clear(player)
  const chat = player.locator('.panel.chat')
  await chat.locator('.msg-input').fill('Olá, mestre!')
  await chat.locator('button.send').click()
  check('mensagem: o mestre ouve o aviso', await heard(host, 'chat.msg'))
  await until(async () => (await host.locator('.panel.chat').innerText()).includes('Olá'), 3000)
  check('mensagem: quem mandou não ouve o aviso', !(await played(player)).includes('chat.msg'), (await played(player)).join())
  await chat.locator('.dice-open').click()
  check('clique em botão: som de interface', (await played(player)).includes('ui.click'))

  // combate
  await clear(host); await clear(player)
  await host.locator('.combat-start').click()
  check('combate começa: os dois ouvem', await heard(host, 'combat.start') && await heard(player, 'combat.start'))

  await host.locator('.combat .x').click() // a lista cobre o Thalos, que vai ser arrastado

  // volume por grupo: Mesa no zero, só neste navegador
  await openSound(host)
  await host.locator('.sfx-row[data-group="table"] input').fill('0')
  check('volume no zero mostra "mudo" e fica lembrado', (await host.locator('.sfx-row[data-group="table"] .sfx-val').innerText()) === 'mudo'
    && (await host.evaluate(() => localStorage.getItem('mesa-sfx-vol') ?? '')).includes('"table":0'))
  await host.keyboard.press('Escape')
  await clear(host); await clear(player)
  await dragToken(host, 'Thalos', { dx: -15, dy: 12 })
  check('com Mesa no zero, o mestre não ouve o token', await heard(player, 'token.drop') && !(await played(host)).some(n => n.startsWith('token.')), (await played(host)).join())

  check('sem erro na página', errors.length === 0, errors.join(' | '))
  await ctx.close()
})

test('sons: cada dado 3D bate com som próprio', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser, { dice3d: true })
  await clear(player)
  await rollDice(player.locator('.panel.chat'), 4, 6, 20)
  await until(async () => (await player.locator('.dice3d').getAttribute('data-rolling')) === '0' && (await played(player)).includes('dice.hit'), 20000)
  const hits = (await played(player)).filter(n => n === 'dice.hit').length
  check('3 dados: várias batidas, não um som só', hits >= 3, String(hits))
  check('o outro lado também ouve as batidas', (await played(host)).includes('dice.hit'))
  check('sem erro na página', errors.length === 0, errors.join(' | '))
  await ctx.close()
})
