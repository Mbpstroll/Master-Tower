// Testes da mesa (modo local: mestre e jogador em abas do mesmo navegador).
// Rodar com `npm test` em app/. Prints de cada cenário ficam em tests/output/.
import { test } from '@playwright/test'
import path from 'node:path'
import { PENDING_MS, settle } from '../src/screens/table/useLivePositions'
import { check, dragOnto, dragToken, FIXTURES, openPair, OUT, readResult, results, samePoint, savedState, savedTokens, steady, synced, tagPos, tagText, hpText, until } from './helpers'

test.afterAll(() => {
  const failed = results.filter(r => !r.ok).length
  console.log(`\n${results.length - failed}/${results.length} verificações passaram`)
})

test('tela de entrada', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto('./')
  await page.waitForSelector('.lobby .card h1')
  const card = await page.locator('.lobby .card').boundingBox()
  const h1 = await page.locator('.lobby .card h1').boundingBox()
  const intro = await page.locator('.lobby .card > p.muted').first().boundingBox()
  check('caixa de entrada com a largura dela (até 420px)', !!card && card.width <= 421, `${Math.round(card?.width ?? 0)}px`)
  check('mestre escolhe entre 3 sistemas (Livre marcado no começo)', (await page.locator('.system-opt').count()) === 3 && (await page.locator('.system-opt.on').innerText()).startsWith('Livre'))
  check('título em cima do texto (uma coluna só)', !!h1 && !!intro && intro.y >= h1.y + h1.height - 1 && Math.abs(intro.x - h1.x) < 2)
  await page.screenshot({ path: path.join(OUT, 'entrada.png') })
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
})

test('mesa básica (mestre + jogador)', async ({ browser }) => {
  const { ctx, host, player, code, errors } = await openPair(browser)
  check('as duas abas veem 6 tokens', (await host.locator('.tag').count()) === 6 && (await player.locator('.tag').count()) === 6)
  const names = await player.locator('.people li').allInnerTexts()
  check('lista de pessoas mostra mestre e jogador', names.length === 2 && names.some(n => n.includes('Mestre')) && names.some(n => n.includes('Ana')))

  const before = await tagPos(host, 'Aria')
  await dragToken(player, 'Aria', { release: false })
  const live = await until(async () => !samePoint(await tagPos(host, 'Aria'), before))
  const mid = await tagPos(host, 'Aria')
  check('mestre vê o arrasto ao vivo', live, `${before} -> ${mid}`)
  await player.mouse.up()
  await until(async () => (await savedState(host)).rev >= 1) // o mestre gravou o movimento
  await synced(host, player)
  const same = await until(async () => samePoint(await tagPos(host, 'Aria'), await tagPos(player, 'Aria')))
  const a = await tagPos(host, 'Aria'), b = await tagPos(player, 'Aria')
  check('posição final igual nas duas telas', same, `mestre ${a} jogador ${b}`)
  await player.waitForTimeout(3500) // fixa de propósito: prova que NÃO volta (a espera do movimento dura 3 s)
  check('token do jogador não volta depois de soltar', samePoint(await tagPos(player, 'Aria'), b))

  const [x, y] = await tagPos(player, 'Kira')
  await player.mouse.click(x + 52, y + 100)
  await player.locator('.panel.right [aria-label="Vida atual"]').fill('20') // sem botões -5/+5 desde 04/12: digita o número
  check('vida editada pelo jogador chega no mestre', await until(async () => (await hpText(host, 'Kira')) === '20/26'))

  await host.click('text=+ Token')
  await host.locator('.new-token').getByRole('button', { name: 'Adicionar' }).click()
  check('token novo do mestre aparece pro jogador', await until(async () => (await player.locator('.tag').count()) === 7))

  await player.waitForTimeout(1500) // fixa de propósito: dá tempo de um laço de gravação aparecer (a versão subiria sozinha)
  const vh = await host.locator('.ver').innerText(), vp = await player.locator('.ver').innerText()
  check('mesma versão nas duas abas e sem laço de gravação', vh === vp && vh === 'v3', `mestre ${vh} jogador ${vp}`)
  await host.screenshot({ path: path.join(OUT, 'basico_mestre.png') })
  await player.screenshot({ path: path.join(OUT, 'basico_jogador.png') })

  await host.reload()
  await host.locator('input.code').nth(1).fill(code)
  await host.click('text=Retomar mesa')
  await host.waitForSelector('.tag')
  check('mestre retoma a mesa salva', await until(async () => (await host.locator('.tag').count()) === 7 && (await hpText(host, 'Kira')) === '20/26'))
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('tipos de token: jogador e inimigo (B-01)', async ({ browser }) => {
  const { ctx, host, player, code, errors } = await openPair(browser)
  const enemyTag = (pg: typeof host, name: string) => pg.locator('.tag.enemy', { hasText: name }).count()
  check('Goblin e Chefe Goblin começam como inimigos (borda + ícone)',
    (await enemyTag(player, 'Goblin')) === 2 && (await player.locator('.tag.enemy').count()) === 2 && (await player.locator('.tag-enemy-icon').count()) === 2)

  // painel do mestre não tem mais troca de tipo (o tipo só se escolhe ao criar)
  let [x, y] = await tagPos(host, 'Kira')
  await host.mouse.click(x + 52, y + 100)
  await host.locator('.panel.right').waitFor()
  check('painel do token do mestre sem troca de tipo', (await host.locator('.panel.right').count()) === 1 && (await host.locator('.panel.right .kind-switch').count()) === 0)
  await host.locator('.panel.right [aria-label="Fechar"]').click()

  // jogador abre o Goblin (inimigo): tudo só pra leitura
  await player.locator('[aria-label="Fechar chat"]').click()
  await until(async () => (await player.locator('[aria-label="Fechar chat"]').count()) === 0)
  ;[x, y] = await tagPos(player, 'Goblin')
  await player.mouse.click(x + 52, y + 100)
  const ins = player.locator('.panel.right')
  await ins.locator('.stat-value').first().waitFor()
  const values = await ins.locator('.stat-value').allInnerTexts()
  check('jogador vê o inimigo só pra leitura (sem botões nem texto explicativo)',
    (await ins.locator('.steps').count()) === 0 && (await ins.locator('.stat-num input').count()) === 0 &&
    values.join(' | ') === '7 / 12 | 0 / 4' && !(await ins.innerText()).includes('só o mestre') &&
    (await ins.locator('.kind-switch').count()) === 0 && (await ins.locator('.swatches').count()) === 0,
    values.join(' | '))
  await ins.locator('[aria-label="Fechar"]').click()

  // jogador ainda move o inimigo
  const before = await tagPos(host, 'Goblin')
  await dragToken(player, 'Goblin', { dx: -15, dy: 12 })
  const moved = await until(async () => !samePoint(before, await tagPos(host, 'Goblin')))
  const after = await tagPos(host, 'Goblin')
  check('jogador move o inimigo', moved, `${before} -> ${after}`)

  // jogador abre um token de jogador: continua editável
  await synced(host, player) // o movimento do Goblin já voltou confirmado (a etiqueta parou)
  ;[x, y] = await tagPos(player, 'Thalos')
  await player.mouse.click(x + 52, y + 100)
  await until(async () => (await ins.locator('input.name').inputValue().catch(() => '')) === 'Thalos')
  check('token de jogador continua editável pro jogador', (await ins.locator('input:disabled').count()) === 0 && (await ins.locator('.swatches').count()) === 1)
  await player.screenshot({ path: path.join(OUT, 'tipos_jogador.png') })
  await host.screenshot({ path: path.join(OUT, 'tipos_mestre.png') })

  // pedido forjado (fora da interface): o mestre ignora edição de inimigo e aceita a de jogador
  await player.evaluate(room => {
    const bc = new BroadcastChannel('mesa-rpg-local')
    const send = (data: unknown) => bc.postMessage({ room, from: 'pforjado', t: 'ev', msg: { topic: 'patch', data, peer: 'pforjado', by: 'pforjado', kind: 'viewer', guest: false } })
    send({ id: 't5', patch: { hp: 1, name: 'Hackeado' } })
    send({ id: 't1', patch: { hp: 1 } })
    bc.close()
  }, 'mesa-' + code)
  // os pedidos chegam na ordem: quando o da Aria já entrou, o do Goblin já foi tratado (e ignorado)
  const accepted = await until(async () => (await hpText(host, 'Aria')) === '1/34')
  const goblin = await tagText(host, 'Goblin')
  check('mestre ignora edição forjada de inimigo', goblin[0] === 'Goblin' && goblin[1] === '7/12', goblin.join(' | '))
  check('mestre aceita a mesma edição em token de jogador', accepted)
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('novo token pelo formulário', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser)
  const form = host.locator('.new-token')
  await host.click('text=+ Token')
  check('"+ Token" abre o formulário sem colocar nada na mesa', (await form.count()) === 1 && (await host.locator('.tag').count()) === 6)
  await form.getByRole('button', { name: 'Cancelar' }).click()
  await player.waitForTimeout(1000) // fixa de propósito: prova que NENHUM token novo chega no jogador
  check('cancelar fecha sem criar token', (await form.count()) === 0 && (await host.locator('.tag').count()) === 6 && (await player.locator('.tag').count()) === 6)

  await host.click('text=+ Token')
  await form.getByRole('button', { name: 'Inimigo' }).click()
  await form.getByLabel('Nome do token').fill('Orc')
  await form.getByLabel('Vida máxima').fill('45')
  await form.getByLabel('Mana máxima').fill('3')
  await form.locator('input[type=file]').setInputFiles(path.join(FIXTURES, 'retrato.png'))
  check('imagem escolhida aparece como prévia', await until(async () => (await form.locator('img').count()) === 1))
  await host.screenshot({ path: path.join(OUT, 'novo_token_form.png') })
  await form.getByRole('button', { name: 'Adicionar' }).click()
  await until(async () => (await player.locator('.tag', { hasText: 'Orc' }).count()) === 1)
  const orc = await tagText(player, 'Orc')
  check('token entra com o tipo, a vida e a mana escolhidos',
    (await player.locator('.tag.enemy', { hasText: 'Orc' }).count()) === 1 && orc[1] === '45/45' && orc[2] === '3/3' && (await form.count()) === 0, orc.join(' | '))
  const img = await host.evaluate(() => JSON.parse(localStorage.getItem('mesa-db:mesas/' + location.hash.slice(1)) ?? 'null')?.tokens?.find((t: { name: string }) => t.name === 'Orc')?.img)
  check('imagem enviada só no Adicionar e ligada ao token', typeof img === 'string' && img.startsWith('blob:'))
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('clique abre o painel, arrasto não; tokens não se empilham', async ({ browser }) => {
  const { ctx, host, player, code, errors } = await openPair(browser)
  const panel = player.locator('.panel.right')
  const aria0 = (await savedTokens(host)).find(t => t.id === 't1')!
  await dragToken(player, 'Aria')
  // o painel abriria ao soltar; quando o movimento já chegou no mestre, já teria dado tempo
  await until(async () => { const t = (await savedTokens(host)).find(t => t.id === 't1')!; return t.x !== aria0.x || t.z !== aria0.z })
  check('arrastar o token não abre o painel', (await panel.count()) === 0)
  const [x, y] = await tagPos(player, 'Kira')
  await player.mouse.click(x + 52, y + 100)
  check('clicar sem arrastar abre o painel', await until(async () => (await panel.count()) === 1 && (await panel.locator('input.name').inputValue()) === 'Kira'))
  await panel.locator('[aria-label="Fechar"]').click()

  // três tokens novos seguidos: cada um num quadrado livre
  for (let i = 0; i < 3; i++) {
    await host.click('text=+ Token')
    await host.locator('.new-token').getByRole('button', { name: 'Adicionar' }).click()
    await until(async () => (await host.locator('.tag').count()) === 7 + i)
  }
  await until(async () => (await savedTokens(host)).length === 9)
  const spots = (await savedTokens(host)).map(t => `${t.x},${t.z}`)
  check('tokens criados em lugares diferentes', spots.length === 9 && new Set(spots).size === 9, spots.slice(6).join(' | '))

  // soltar em cima de outro token: vai pro quadrado livre mais perto
  const thalos0 = (await savedTokens(host)).find(t => t.name === 'Thalos')!
  await dragOnto(player, 'Thalos', 'Bram')
  await until(async () => { const t = (await savedTokens(host)).find(t => t.name === 'Thalos')!; return t.x !== thalos0.x || t.z !== thalos0.z })
  const tk = await savedTokens(host)
  const th = tk.find(t => t.name === 'Thalos')!, br = tk.find(t => t.name === 'Bram')!
  const gap = Math.max(Math.abs(th.x - br.x), Math.abs(th.z - br.z))
  check('soltar em cima de outro token manda pro lado', gap >= 0.9 && gap <= 1.5, `Thalos ${th.x},${th.z} Bram ${br.x},${br.z}`)

  // dois pedidos pro mesmo quadrado ao mesmo tempo (de jogadores diferentes): o mestre não empilha
  const kira0 = (await savedTokens(host)).find(t => t.id === 't3')!
  await player.evaluate(room => {
    const bc = new BroadcastChannel('mesa-rpg-local')
    for (const [from, id] of [['pjogadorA', 't1'], ['pjogadorB', 't3']]) {
      bc.postMessage({ room, from, t: 'ev', msg: { topic: 'move', data: { id, x: -6.5, y: 0, z: 2.5 }, peer: from, by: from, kind: 'viewer', guest: false } })
    }
    bc.close()
  }, 'mesa-' + code)
  // os dois pedidos foram tratados: a Aria chegou e a Kira saiu do lugar
  await until(async () => {
    const tk = await savedTokens(host), a = tk.find(t => t.id === 't1')!, k = tk.find(t => t.id === 't3')!
    return a.x === -6.5 && a.z === 2.5 && (k.x !== kira0.x || k.z !== kira0.z)
  })
  const after = await savedTokens(host)
  const a = after.find(t => t.id === 't1')!, k = after.find(t => t.id === 't3')!
  check('dois movimentos pro mesmo quadrado não empilham', !(a.x === k.x && a.z === k.z) && a.x === -6.5 && a.z === 2.5, `Aria ${a.x},${a.z} Kira ${k.x},${k.z}`)
  await player.screenshot({ path: path.join(OUT, 'sem_empilhar.png') })
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('espera do movimento (B-43, sem navegador)', () => {
  const p = (x: number, z: number) => ({ x, y: 0, z })
  const t0 = 1000
  const wait = { pos: p(1, 1), from: p(0, 0), sent: [], t: t0 }
  check('mestre ainda não respondeu: continua esperando', settle(p(0, 0), wait, t0 + 500) === wait)
  check('mestre confirmou o lugar pedido: a espera acaba', settle(p(1, 1), wait, t0 + 500) === null)
  check('mestre pôs em outro quadrado: a espera acaba na hora (B-43)', settle(p(2, 1), wait, t0 + 500) === null)
  const twice = { pos: p(3, 3), from: p(0, 0), sent: [p(1, 1)], t: t0 }
  const next = settle(p(1, 1), twice, t0 + 500)
  check('confirmação de uma soltada anterior: continua esperando a última', !!next && next.pos.x === 3 && next.from?.x === 1 && next.sent.length === 0, JSON.stringify(next))
  check('passou de 3 s: a espera acaba', settle(p(0, 0), wait, t0 + PENDING_MS) === null)
})

test('token ajustado pelo mestre aparece no lugar certo na hora (B-43)', async ({ browser }) => {
  // banco sem aviso em tempo real: o jogador só fica sabendo das mudanças pelas ações do mestre
  const { ctx, host, player, code, errors } = await openPair(browser, { slowDb: true })
  const room = 'mesa-' + code
  const world = async (name: string) => (await savedTokens(host)).find(t => t.name === name)!
  // olha as etiquetas de Thalos e Kira na tela do jogador a cada 50 ms, dentro da página
  const watch = (ms: number) => player.evaluate(async (ms: number) => {
    const box = (n: string) => { const el = [...document.querySelectorAll('.tag')].find(e => e.textContent?.includes(n)); const r = el?.getBoundingClientRect(); return r ? [Math.round(r.x + r.width / 2), Math.round(r.bottom)] : null } // base da etiqueta: as alturas mudam com as barras
    const out: { t: number; th: number[] | null; ki: number[] | null }[] = []
    const t0 = performance.now()
    while (performance.now() - t0 < ms) { out.push({ t: Math.round(performance.now() - t0), th: box('Thalos'), ki: box('Kira') }); await new Promise(r => setTimeout(r, 50)) }
    return out
  }, ms)

  // 1) descobre um quadrado vazio W: leva Thalos até lá e traz de volta
  const start = await world('Thalos')
  const [p0x, p0y] = await tagPos(player, 'Thalos')
  const target = [p0x + 52, p0y + 100 - 11 * 14] // onde o mouse solta no fim do dragToken abaixo
  await dragToken(player, 'Thalos', { dx: 0, dy: -14 })
  const wentW = await until(async () => { const t = await world('Thalos'); return t.x !== start.x || t.z !== start.z })
  const w = await world('Thalos')
  check('Thalos foi pro quadrado vazio', wentW, `${w.x},${w.z}`)
  await synced(host, player)
  await dragToken(player, 'Thalos', { dx: 0, dy: 14 })
  await until(async () => { const t = await world('Thalos'); return t.x !== w.x || t.z !== w.z })
  await synced(host, player)
  await steady(player, 'Thalos') // pega Thalos de onde ele está parado na tela do jogador

  // 2) corrida: Kira (outro jogador) pede W e, no mesmo instante, este jogador solta Thalos em W.
  // A ação do mestre com a Kira "se perde" no caminho, então o jogador ainda vê W livre ao soltar
  // pega Thalos de onde ele está e leva até o mesmo ponto da tela do passo 1 (W)
  const [q0x, q0y] = await tagPos(player, 'Thalos')
  const from = [q0x + 52, q0y + 100]
  await player.mouse.move(from[0], from[1])
  await player.mouse.down()
  for (let i = 1; i <= 12; i++) { await player.mouse.move(from[0] + ((target[0] - from[0]) * i) / 12, from[1] + ((target[1] - from[1]) * i) / 12); await player.waitForTimeout(40) }
  await player.evaluate(({ room, w }) => {
    (globalThis as unknown as { __mesaNet: { dropNextAct: boolean } }).__mesaNet.dropNextAct = true
    const bc = new BroadcastChannel('mesa-rpg-local')
    bc.postMessage({ room, from: 'poutro', t: 'ev', msg: { topic: 'move', data: { id: 't3', x: w.x, y: 0, z: w.z }, peer: 'poutro', by: 'poutro', kind: 'viewer', guest: false } })
    bc.close()
  }, { room, w: { x: w.x, z: w.z } })
  await player.waitForTimeout(300) // fixa de propósito: o mestre trata o pedido da Kira antes do de Thalos (é a corrida do teste)
  await player.mouse.up()
  // a Kira só aparece em W quando o jogador pede a mesa inteira (pulou uma versão), uns 1 s depois.
  // Antes da correção, Thalos ficava em cima dela até a espera de 3 s acabar
  const seen = await watch(4000)
  const same = (a: number[] | null, b: number[] | null) => !!a && !!b && Math.abs(a[0] - b[0]) < 6 && Math.abs(a[1] - b[1]) < 6
  const th = await world('Thalos'), ki = await world('Kira')
  check('o mestre ajustou Thalos (Kira ficou com o quadrado)', ki.x === w.x && ki.z === w.z && (th.x !== w.x || th.z !== w.z), `Thalos ${th.x},${th.z} Kira ${ki.x},${ki.z} W ${w.x},${w.z}`)
  // quando a Kira saiu do lugar dela na tela (mesa nova chegou) e quando Thalos saiu de W.
  // Conta em leituras, não em ms: com a cena 3D por software e 2 cenários juntos, cada leitura leva centenas de ms.
  // Thalos sai na mesma leitura da Kira ou na seguinte (um quadro depois). A regra em si é conferida
  // sem navegador no cenário "espera do movimento (B-43, sem navegador)"
  const kiIdx = seen.findIndex(s => !same(s.ki, seen[0].ki)), thIdx = seen.findIndex(s => !same(s.th, seen[0].th))
  const kiAt = kiIdx >= 0 ? seen[kiIdx].t : -1, thAt = thIdx >= 0 ? seen[thIdx].t : -1
  check('a mesa nova chegou no jogador (Kira andou)', kiAt >= 0, `em ${kiAt} ms`)
  check('Thalos sai de W junto com a mesa nova (não espera os 3 s)', thIdx >= 0 && thIdx - kiIdx <= 1 && thAt < 3000, `Kira andou aos ${kiAt} ms (leitura ${kiIdx}), Thalos saiu de W aos ${thAt} ms (leitura ${thIdx})`)
  await player.screenshot({ path: path.join(OUT, 'b43_ajustado.png') })

  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('barra de ferramentas: Selecionar e Mover (B-24, B-25)', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser)
  const on = async (page: typeof host) => page.locator('.tool-btn.on').getAttribute('data-tool')
  check('barra aparece pro mestre e pro jogador com as 7 ferramentas',
    (await host.locator('.tool-btn').count()) === 7 && (await player.locator('.tool-btn').count()) === 7)
  check('começa em Selecionar', (await on(player)) === 'select' && (await on(host)) === 'select')

  // painel aberto + tecla H: vai pra Mover e o painel fecha
  const panel = player.locator('.panel.right')
  let [x, y] = await tagPos(player, 'Kira')
  await player.mouse.click(x + 52, y + 100)
  check('em Selecionar o clique abre o painel', await until(async () => (await panel.count()) === 1))
  // H digitado num campo de texto não troca a ferramenta
  await panel.locator('input.name').click()
  await panel.locator('input.name').press('End')
  await panel.locator('input.name').pressSequentially('h')
  check('H dentro de um campo de texto não troca a ferramenta', (await on(player)) === 'select')
  await panel.locator('input.name').press('Backspace')
  await panel.locator('input.name').blur()
  await until(() => player.evaluate(() => document.activeElement?.tagName !== 'INPUT')) // o H agora vai pra mesa, não pro campo
  await player.keyboard.press('h')
  check('tecla H ativa Mover', await until(async () => (await on(player)) === 'move'))
  check('Mover fecha o painel aberto', (await panel.count()) === 0)
  check('mestre continua em Selecionar (ferramenta é de cada um)', (await on(host)) === 'select')

  // em Mover: arrastar em cima do token mexe a câmera, o token fica onde estava
  const before = (await savedTokens(host)).find(t => t.name === 'Aria')!
  const tagBefore = await tagPos(player, 'Aria')
  await dragToken(player, 'Aria', { dx: 12, dy: 6 })
  await until(async () => !samePoint(tagBefore, await tagPos(player, 'Aria'))) // a câmera andou
  await player.waitForTimeout(1500) // fixa de propósito: prova que o token NÃO foi movido na mesa
  const after = (await savedTokens(host)).find(t => t.name === 'Aria')!
  const tagAfter = await tagPos(player, 'Aria')
  check('em Mover o token não sai do lugar', before.x === after.x && before.z === after.z, `${before.x},${before.z} → ${after.x},${after.z}`)
  check('em Mover arrastar move a câmera', !samePoint(tagBefore, tagAfter), `${tagBefore} → ${tagAfter}`)
  check('arrastar em Mover não abre o painel', (await panel.count()) === 0)
  ;[x, y] = await tagPos(player, 'Kira')
  await player.mouse.click(x + 52, y + 100)
  await player.waitForTimeout(400) // fixa de propósito: prova que o painel NÃO abre
  check('em Mover o clique no token não abre o painel', (await panel.count()) === 0)
  check('dica do rodapé fala do Mover', (await player.locator('.hint').innerText()).startsWith('Mover'))
  await player.screenshot({ path: path.join(OUT, 'ferramenta_mover.png') })

  // Ctrl+V é colar, não troca ferramenta; V sozinho volta pra Selecionar
  await player.keyboard.press('Control+v')
  check('Ctrl+V não troca a ferramenta', (await on(player)) === 'move')
  await player.keyboard.press('v')
  check('tecla V volta pra Selecionar', await until(async () => (await on(player)) === 'select'))
  await dragToken(player, 'Aria')
  await until(async () => { const t = (await savedTokens(host)).find(t => t.name === 'Aria')!; return t.x !== after.x || t.z !== after.z })
  const moved = (await savedTokens(host)).find(t => t.name === 'Aria')!
  check('em Selecionar o arrasto volta a mover o token', moved.x !== after.x || moved.z !== after.z, `${after.x},${after.z} → ${moved.x},${moved.z}`)

  // clique no botão da barra também troca
  await host.locator('.tool-btn[data-tool="move"]').click()
  check('clique no botão da barra troca a ferramenta', (await on(host)) === 'move')
  await host.screenshot({ path: path.join(OUT, 'barra_ferramentas.png') })

  // celular: sem barra, sempre em Selecionar
  await player.setViewportSize({ width: 390, height: 800 })
  check('no celular a barra some', await until(async () => (await player.locator('.toolbar').count()) === 0))
  await player.keyboard.press('h')
  check('no celular a tecla H não troca nada', (await player.locator('.app.tool-select').count()) === 1)
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('régua, ping e câmera do mestre (B-26, B-27, B-31)', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser)
  const box = (await player.locator('.stage').boundingBox())!
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2
  const ver = async (page: typeof host) => page.locator('.ver').innerText()
  const v0 = await ver(host)

  // ---- régua: o jogador mede, os dois veem ao vivo, some ao soltar ----
  await player.keyboard.press('r')
  check('tecla R ativa a Régua', (await player.locator('.tool-btn.on').getAttribute('data-tool')) === 'ruler')
  await player.mouse.move(cx - 220, cy + 120)
  await player.mouse.down()
  for (let i = 1; i <= 10; i++) { await player.mouse.move(cx - 220 + i * 30, cy + 120 - i * 4); await player.waitForTimeout(40) }
  const mine = player.locator('.ruler-label')
  const theirs = host.locator('.ruler-label')
  check('quem mede vê a régua', await until(async () => (await mine.count()) === 1))
  // o outro vê a régua já com a medida final (a presença manda a última posição)
  check('o outro vê a régua ao vivo', await until(async () => (await theirs.count()) === 1 && (await theirs.getAttribute('data-cells')) === (await mine.getAttribute('data-cells'))))
  const cells = Number(await mine.getAttribute('data-cells'))
  const txt = await mine.innerText()
  check('a régua mede alguns quadrados', cells >= 3 && cells <= 12, `${cells}`)
  check('metros = quadrados × 1,5', txt.includes(`${(cells * 1.5).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} m`), txt)
  check('mestre vê a mesma medida e o nome de quem mede',
    (await theirs.getAttribute('data-cells')) === String(cells) && (await theirs.innerText()).includes('Ana'), await theirs.innerText())
  const color = await theirs.evaluate(el => getComputedStyle(el).borderTopColor)
  await player.screenshot({ path: path.join(OUT, 'regua_jogador.png') })
  await host.screenshot({ path: path.join(OUT, 'regua_mestre.png') })
  await player.mouse.up()
  check('a régua some ao soltar (nos dois)', await until(async () => (await mine.count()) === 0 && (await theirs.count()) === 0))
  check('medir não muda a mesa', (await ver(host)) === v0, `${v0} → ${await ver(host)}`)

  // ---- ping: o mestre aponta, os dois veem por uns 3 s ----
  await host.keyboard.press('p')
  check('tecla P ativa o Ping', (await host.locator('.tool-btn.on').getAttribute('data-tool')) === 'ping')
  await host.mouse.click(cx + 40, cy + 230)
  check('quem aponta vê o sinal', await until(async () => (await host.locator('.stage').getAttribute('data-pings')) === '1'))
  check('o outro vê o sinal', await until(async () => (await player.locator('.stage').getAttribute('data-pings')) === '1'))
  await player.screenshot({ path: path.join(OUT, 'ping_jogador.png') })
  // limite de 4,5 s: o sinal dura uns 3 s, então um sinal que não some sozinho ainda é pego
  check('o sinal some depois de uns 3 s', await until(async () => (await host.locator('.stage').getAttribute('data-pings')) === '0' && (await player.locator('.stage').getAttribute('data-pings')) === '0', 4500))
  check('apontar não muda a mesa', (await ver(host)) === v0)
  // cor: cada pessoa tem a sua (a régua da Ana não é da cor do Mestre)
  await host.keyboard.press('r')
  await host.mouse.move(cx, cy + 100); await host.mouse.down(); await host.mouse.move(cx + 120, cy + 100, { steps: 6 })
  await until(async () => (await player.locator('.ruler-label').count()) === 1)
  const hostColor = await player.locator('.ruler-label').evaluate(el => getComputedStyle(el).borderTopColor).catch(() => '')
  await host.mouse.up()
  check('cada pessoa mede na própria cor', !!hostColor && hostColor !== color, `${color} / ${hostColor}`)

  // ---- câmera do mestre ----
  check('jogador não tem o botão "Olhem pra cá"', (await player.locator('.look-here').count()) === 0)
  await host.keyboard.press('v')
  await host.locator('button', { hasText: 'De cima' }).click()
  await steady(host, 'Kira') // a câmera do mestre terminou de ir pra cima
  const hostTag = await tagPos(host, 'Kira'), before = await tagPos(player, 'Kira')
  check('antes, mestre e jogador olham de lugares diferentes', !samePoint(hostTag, before))
  await host.locator('.look-here').click()
  await until(async () => { const p = await tagPos(player, 'Kira'); return Math.abs(p[0] - hostTag[0]) <= 6 && Math.abs(p[1] - hostTag[1]) <= 6 })
  const after = await tagPos(player, 'Kira')
  check('"Olhem pra cá" leva a câmera do jogador pra visão do mestre',
    Math.abs(after[0] - hostTag[0]) <= 6 && Math.abs(after[1] - hostTag[1]) <= 6, `mestre ${hostTag}, jogador ${before} → ${after}`)
  check('o jogador é avisado', (await player.locator('.toast').innerText().catch(() => '')).includes('mestre mostrou'))
  await player.screenshot({ path: path.join(OUT, 'camera_mestre.png') })
  await player.locator('button', { hasText: 'Perspectiva' }).click()
  check('depois o jogador mexe a câmera livre', await until(async () => !samePoint(await tagPos(player, 'Kira'), hostTag)))
  await steady(player, 'Kira')
  check('a câmera do jogador não volta sozinha pro mestre', !samePoint(await tagPos(player, 'Kira'), hostTag))
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('desenho, borracha e área de efeito (B-28, B-29)', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser)
  const box = (await player.locator('.stage').boundingBox())!
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2
  type Net = { __mesaNet: { state?: { strokes: { id: string }[]; areas: { shape: string; angle: number; size: number }[] }; emit: (t: string, d: unknown) => void } }
  const num = async (page: typeof host, attr: string) => Number(await page.locator('.stage').getAttribute(attr))
  const both = (attr: string, n: number, ms?: number) => until(async () => (await num(host, attr)) === n && (await num(player, attr)) === n, ms)
  // traço em linha reta, da esquerda pra direita
  const stroke = async (page: typeof host, x0: number, y0: number, x1: number, y1: number, hold?: () => Promise<void>) => {
    await page.mouse.move(x0, y0); await page.mouse.down()
    for (let i = 1; i <= 8; i++) { await page.mouse.move(x0 + (x1 - x0) * i / 8, y0 + (y1 - y0) * i / 8); await page.waitForTimeout(25) }
    if (hold) await hold()
    await page.mouse.up()
  }

  // ---- desenho ----
  await player.keyboard.press('d')
  check('tecla D ativa o Desenho', (await player.locator('.tool-btn.on').getAttribute('data-tool')) === 'draw')
  check('"Limpar tudo" não fica no Desenho', (await player.locator('.clear-strokes').count()) === 0)
  let sawLive = false
  await stroke(player, cx - 260, cy + 140, cx - 60, cy + 170, async () => { sawLive = await until(async () => (await num(host, 'data-live')) >= 1, 2000) })
  check('o mestre vê o traço sendo feito ao vivo', sawLive)
  check('traço do jogador fica salvo nos dois', await both('data-strokes', 1))
  check('o traço ao vivo some quando vira traço salvo', await until(async () => (await num(host, 'data-live')) === 0))
  const pts = await player.evaluate(() => (globalThis as unknown as Net).__mesaNet.state?.strokes[0] as unknown as { pts: number[] })
  check('traço simplificado (reta vira poucos pontos)', pts.pts.length / 3 <= 4, `${pts.pts.length / 3} pontos`)
  await host.keyboard.press('d')
  await stroke(host, cx + 40, cy + 200, cx + 260, cy + 200)
  check('traço do mestre também', await both('data-strokes', 2))
  await host.screenshot({ path: path.join(OUT, 'desenho_mestre.png') })

  // ---- borracha: o jogador apaga o traço do mestre ----
  await player.keyboard.press('e')
  check('tecla E ativa a Borracha', (await player.locator('.tool-btn.on').getAttribute('data-tool')) === 'erase')
  check('jogador não tem "Limpar tudo" nem na Borracha', (await player.locator('.clear-strokes').count()) === 0)
  await player.mouse.click(cx + 150, cy + 200)
  check('qualquer um apaga qualquer traço', await both('data-strokes', 1))
  await player.mouse.click(cx + 150, cy - 40)
  await player.waitForTimeout(500) // fixa de propósito: prova que NADA foi apagado
  check('clicar longe de traço não apaga nada', (await num(host, 'data-strokes')) === 1)

  // ---- pedido forjado: jogador não limpa tudo ----
  await player.evaluate(() => (globalThis as unknown as Net).__mesaNet.emit('draw', { type: 'clearStrokes' }))
  await host.waitForTimeout(800) // fixa de propósito: prova que o mestre NÃO limpou
  check('jogador não consegue "Limpar tudo" (pedido forjado ignorado)', (await num(host, 'data-strokes')) === 1)
  // ---- mestre: Limpar tudo fica na Borracha (Miguel), não no Desenho ----
  check('no Desenho o mestre não vê "Limpar tudo"', (await host.locator('.clear-strokes').count()) === 0)
  await host.keyboard.press('e')
  await host.locator('.clear-strokes').click()
  check('"Limpar tudo" do mestre apaga todos', await both('data-strokes', 0))

  // ---- limite: 10 traços por pessoa; o 11º apaga o mais antigo da própria pessoa ----
  await host.keyboard.press('d')
  await stroke(host, cx + 40, cy + 200, cx + 260, cy + 200)
  check('traço do mestre antes do limite', await both('data-strokes', 1))
  // (pedidos de traço do jogador direto pela rede: com o mouse num 3D isso levaria minutos; o "by" forjado é trocado pelo mestre)
  await player.evaluate(() => {
    for (let i = 0; i < 11; i++) (globalThis as unknown as Net).__mesaNet.emit('draw', { type: 'addStroke', stroke: { id: 'lim' + i, color: '#4fc3f7', by: 'Mestre', pts: [i * 0.2 - 5, 0, 8, i * 0.2 - 4.5, 0, 8.4] } })
  })
  check('10 traços por pessoa: o 11º do jogador apaga o mais antigo dele', await both('data-strokes', 11, 8000), `${await num(host, 'data-strokes')}`)
  const strokesNow = await host.evaluate(() => ((globalThis as unknown as Net).__mesaNet.state?.strokes ?? []) as unknown as { id: string; by: string }[])
  const ids = strokesNow.map(st => st.id)
  check('quem saiu foi o primeiro traço do jogador', !ids.includes('lim0') && ids.includes('lim1') && ids.includes('lim10'))
  check('o traço do mestre continua (o limite de um não apaga o do outro)', strokesNow.filter(st => st.by === 'Mestre').length === 1, JSON.stringify(strokesNow.map(st => st.by)))
  check('o dono do traço vem do mestre, não do pedido', strokesNow.filter(st => st.id.startsWith('lim')).every(st => st.by === 'Ana'))
  await host.keyboard.press('e')
  await host.locator('.clear-strokes').click()
  check('"Limpar tudo" apaga os de todo mundo', await both('data-strokes', 0))

  // ---- área de efeito: cone com ângulo mudado no meio do arrasto ----
  await player.keyboard.press('a')
  check('tecla A ativa a Área', (await player.locator('.tool-btn.on').getAttribute('data-tool')) === 'area')
  await player.locator('.tool-opts .opt[data-shape="cone"]').click()
  check('o cone mostra o campo de ângulo', (await player.locator('.cone-angle input').inputValue()) !== '')
  await player.locator('.tool-opts .opt', { hasText: '53°' }).click()
  let draftLabel = ''
  // longe dos tokens (clicar onde tem token pega o token, não a área)
  await player.mouse.move(cx - 220, cy + 250); await player.mouse.down()
  await player.mouse.move(cx - 30, cy + 250, { steps: 8 })
  await player.keyboard.press(']'); await player.keyboard.press(']')
  await player.mouse.move(cx - 20, cy + 252, { steps: 2 })
  check('o mestre vê a área sendo puxada', await until(async () => (await num(host, 'data-live')) >= 1, 2000))
  draftLabel = (await player.locator('.area-label').first().innerText().catch(() => '')) || ''
  await player.screenshot({ path: path.join(OUT, 'area_cone_puxando.png') })
  await player.mouse.up()
  check('enquanto puxa, mostra formato, ângulo e tamanho', /^Cone 63° · \d+ q · [\d,]+ m$/.test(draftLabel), draftLabel)
  check('área fica salva nos dois', await both('data-areas', 1))
  const area = await host.evaluate(() => (globalThis as unknown as Net).__mesaNet.state?.areas[0])
  check('cone salvo com o ângulo mudado por [ e ]', area?.shape === 'cone' && area.angle === 63, JSON.stringify(area))
  check('o ângulo fica lembrado', (await player.locator('.cone-angle input').inputValue()) === '63')

  // ---- remover: o mestre clica na área no Selecionar ----
  await host.keyboard.press('v')
  await host.mouse.click(cx - 150, cy + 250)
  const pill = host.locator('.area-pill')
  check('clicar na área seleciona e mostra o tamanho', await until(async () => (await pill.count()) === 1) && (await pill.innerText()).includes('Cone 63°'), await pill.innerText().catch(() => ''))
  await host.screenshot({ path: path.join(OUT, 'area_selecionada.png') })
  await host.keyboard.press('Delete')
  check('Delete remove a área nos dois', await both('data-areas', 0))
  check('a etiqueta some junto', (await pill.count()) === 0)

  // ---- jogador remove área do mestre pelo botão ----
  await host.keyboard.press('a')
  await host.locator('.tool-opts .opt[data-shape="circle"]').click()
  await host.mouse.move(cx + 160, cy + 250); await host.mouse.down(); await host.mouse.move(cx + 240, cy + 250, { steps: 6 }); await host.mouse.up()
  check('círculo do mestre', await both('data-areas', 1))
  await player.keyboard.press('v')
  await player.mouse.click(cx + 165, cy + 252)
  await player.locator('.remove-area').click()
  check('qualquer um remove qualquer área (botão Remover)', await both('data-areas', 0))

  // ---- limite de áreas: 20, a mais antiga sai ----
  await player.evaluate(() => {
    for (let i = 0; i < 21; i++) (globalThis as unknown as Net).__mesaNet.emit('draw', { type: 'addArea', area: { id: 'al' + i, shape: 'line', color: '#4fc3f7', o: { x: i - 10, y: 0, z: 9 }, dir: 0, size: 2, angle: 53 } })
  })
  check('no máximo 20 áreas: a mais antiga sai', await both('data-areas', 20, 8000), `${await num(host, 'data-areas')}`)
  // área com tamanho e ângulo fora do limite é ajustada pro limite
  await player.evaluate(() => (globalThis as unknown as Net).__mesaNet.emit('draw', { type: 'addArea', area: { id: 'big', shape: 'cone', color: '#4fc3f7', o: { x: 0, y: 0, z: 0 }, dir: 0, size: 999, angle: 400 } }))
  await until(() => host.evaluate(() => !!(globalThis as unknown as Net).__mesaNet.state?.areas.some(a => (a as unknown as { id: string }).id === 'big')))
  const big = await host.evaluate(() => (globalThis as unknown as Net).__mesaNet.state?.areas.find(a => (a as unknown as { id: string }).id === 'big'))
  check('tamanho e ângulo fora do limite são ajustados (40 q, 180°)', big?.size === 40 && big?.angle === 180, JSON.stringify(big))
  check('nenhum desenho mexeu nos tokens', (await host.locator('.tag').count()) >= 6)
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('painel da esquerda recolhível (mestre e jogador)', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser)
  for (const [page, who] of [[host, 'mestre'], [player, 'jogador']] as const) {
    const panel = page.locator('aside.panel.left'), tab = page.locator('.left-tab'), bar = page.locator('.toolbar')
    const barX0 = (await bar.boundingBox())!.x
    check(`${who}: painel aberto no começo, sem aba`, await panel.isVisible() && (await tab.count()) === 0)
    await page.locator('.left-close').click()
    check(`${who}: recolher esconde o painel e mostra a aba`, !(await panel.isVisible()) && await tab.isVisible())
    check(`${who}: a aba mostra quantos estão na mesa`, /Na mesa\s*2\/10/.test(await tab.innerText()), await tab.innerText())
    const barX1 = (await bar.boundingBox())!.x
    check(`${who}: a barra encosta na esquerda`, barX1 < 40 && barX1 < barX0, `${barX0} → ${barX1}`)
    check(`${who}: a escolha fica guardada no navegador`, (await page.evaluate(() => localStorage.getItem('mesa-left-open'))) === '0')
    if (who === 'mestre') await page.screenshot({ path: path.join(OUT, 'painel_recolhido.png') })
    // a mesa continua funcionando com o painel recolhido
    await page.keyboard.press('r'); await page.keyboard.press('v')
    check(`${who}: atalhos seguem funcionando`, (await page.locator('.tool-btn.on').getAttribute('data-tool')) === 'select')
    await tab.click()
    check(`${who}: a aba abre o painel de novo`, await panel.isVisible() && (await tab.count()) === 0)
    check(`${who}: a barra volta pro lugar`, Math.abs((await bar.boundingBox())!.x - barX0) < 2)
  }
  // recarregar com o painel recolhido: continua recolhido
  await player.locator('.left-close').click()
  await player.reload()
  await player.fill('.field input', 'Ana')
  await player.click("button:has-text('Entrar')")
  await player.waitForSelector('.tag', { timeout: 20000 })
  check('depois de recarregar, continua recolhido', (await player.locator('.left-tab').count()) === 1 && !(await player.locator('aside.panel.left').isVisible()))
  // celular: a aba aparece e abre o painel
  await player.setViewportSize({ width: 390, height: 780 })
  await until(async () => { const b = await player.locator('.left-tab').boundingBox(); return !!b && b.x >= 0 && b.x + b.width <= 390 })
  const tb = await player.locator('.left-tab').boundingBox()
  check('no celular a aba aparece inteira na tela', !!tb && tb.x >= 0 && tb.x + tb.width <= 390, JSON.stringify(tb))
  await player.screenshot({ path: path.join(OUT, 'painel_recolhido_celular.png') })
  await player.locator('.left-tab').click()
  check('no celular a aba abre o painel', await player.locator('aside.panel.left').isVisible())
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('caixa de seleção e mover em grupo', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser)
  const base = async (page: typeof host, name: string) => { const [x, y] = await tagPos(page, name); return [x + 52, y + 100] }
  const count = async (page: typeof host) => (await page.locator('.sel-count').count()) ? parseInt(await page.locator('.sel-count').innerText()) : 0
  const box = async (page: typeof host, from: number[], to: number[], shift = false) => {
    if (shift) await page.keyboard.down('Shift')
    await page.mouse.move(from[0], from[1]); await page.mouse.down()
    for (let i = 1; i <= 8; i++) { await page.mouse.move(from[0] + (to[0] - from[0]) * i / 8, from[1] + (to[1] - from[1]) * i / 8); await page.waitForTimeout(30) }
    await page.mouse.up()
    if (shift) await page.keyboard.up('Shift')
    await until(async () => (await page.locator('.marquee').count()) === 0) // a caixa sumiu: a seleção já foi aplicada
  }

  // caixa em volta de Kira, Thalos e Bram (começando no chão vazio embaixo à direita)
  const pts = await Promise.all(['Kira', 'Thalos', 'Bram'].map(n => base(player, n)))
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1])
  const corner = [Math.max(...xs) + 45, Math.max(...ys) + 45], other = [Math.min(...xs) - 45, Math.min(...ys) - 30]
  await player.mouse.move(corner[0], corner[1]); await player.mouse.down()
  await player.mouse.move((corner[0] + other[0]) / 2, (corner[1] + other[1]) / 2)
  check('a caixa aparece enquanto arrasta', (await player.locator('.marquee').count()) === 1)
  await player.mouse.move(other[0], other[1]); await player.mouse.up()
  check('caixa seleciona os 3 tokens dentro dela', await until(async () => (await count(player)) === 3), String(await count(player)))
  check('etiquetas dos 3 ficam marcadas', (await player.locator('.tag.sel').count()) === 3)
  check('com vários selecionados o painel não abre', (await player.locator('.panel.right').count()) === 0)
  check('mestre não vê a seleção do jogador', (await count(host)) === 0)
  await player.screenshot({ path: path.join(OUT, 'caixa_selecao.png') })

  // arrastar um deles leva o grupo junto (mestre vê ao vivo)
  const before = await savedTokens(host)
  const hostThalos = await tagPos(host, 'Thalos')
  await dragToken(player, 'Kira', { dx: -14, dy: 8, release: false })
  check('mestre vê o grupo andando ao vivo', await until(async () => !samePoint(hostThalos, await tagPos(host, 'Thalos'))))
  await player.mouse.up()
  // os 3 movimentos chegaram no mestre (vão um por vez, quem está na frente primeiro)
  const movedAll = (now: typeof before) => ['Kira', 'Thalos', 'Bram'].every(n => { const a = before.find(t => t.name === n)!, b = now.find(t => t.name === n)!; return a.x !== b.x || a.z !== b.z })
  await until(async () => movedAll(await savedTokens(host)))
  const after = await savedTokens(host)
  const d = (n: string) => { const a = before.find(t => t.name === n)!, b = after.find(t => t.name === n)!; return [b.x - a.x, b.z - a.z] }
  const [dk, dt, db, da] = [d('Kira'), d('Thalos'), d('Bram'), d('Aria')]
  check('os 3 andaram o mesmo tanto', dk[0] !== 0 || dk[1] !== 0 ? dk.join() === dt.join() && dk.join() === db.join() : false, `Kira ${dk} Thalos ${dt} Bram ${db}`)
  check('quem não estava selecionado ficou parado', da[0] === 0 && da[1] === 0)
  const spots = after.map(t => `${t.x},${t.z}`)
  check('nenhum token empilhado depois do grupo', new Set(spots).size === spots.length)

  // Shift + clique soma e tira; clique no vazio limpa
  let [ax, ay] = await base(player, 'Aria')
  await player.keyboard.down('Shift'); await player.mouse.click(ax, ay); await player.keyboard.up('Shift')
  check('Shift + clique soma à seleção', await until(async () => (await count(player)) === 4), String(await count(player)))
  await player.keyboard.down('Shift'); await player.mouse.click(ax, ay); await player.keyboard.up('Shift')
  check('Shift + clique de novo tira da seleção', await until(async () => (await count(player)) === 3))
  await player.mouse.click(corner[0] + 60, corner[1] + 40)
  check('clique no vazio limpa a seleção', await until(async () => (await count(player)) === 0 && (await player.locator('.tag.sel').count()) === 0))

  // botão direito arrasta a câmera; nenhum token sai do lugar
  const st0 = await savedTokens(host), tag0 = await tagPos(player, 'Aria')
  await player.mouse.move(corner[0] + 60, corner[1] + 40); await player.mouse.down({ button: 'right' })
  for (let i = 1; i <= 10; i++) { await player.mouse.move(corner[0] + 60 - i * 12, corner[1] + 40 - i * 5); await player.waitForTimeout(30) }
  await player.mouse.up({ button: 'right' })
  check('botão direito move a câmera', await until(async () => !samePoint(tag0, await tagPos(player, 'Aria'))))
  await player.waitForTimeout(800) // fixa de propósito: prova que nenhum token foi movido
  check('botão direito não mexe em token', JSON.stringify(st0.map(t => [t.x, t.z])) === JSON.stringify((await savedTokens(host)).map(t => [t.x, t.z])))

  // jogador: caixa grande pega só tokens (objetos ficam de fora)
  const vw = 1280, vh = 800
  await box(player, [940, vh - 30], [290, 70])
  const pn = await count(player), ntok = (await savedTokens(host)).length
  check('caixa do jogador pega só tokens', pn > 0 && pn <= ntok, `${pn} selecionados, ${ntok} tokens`)
  await player.keyboard.press('Escape')
  check('Esc limpa a seleção', (await count(player)) === 0)

  // mestre: caixa grande pega tokens e objetos; Delete apaga todos os selecionados
  const s0 = await savedState(host) as unknown as { tokens: unknown[]; assets: unknown[] }
  await box(host, [940, vh - 30], [290, 70])
  const hn = await count(host)
  check('caixa do mestre pega tokens e objetos', hn > s0.tokens.length - 2 && hn > 6, `${hn} selecionados (${s0.tokens.length} tokens, ${s0.assets.length} objetos)`)
  await host.screenshot({ path: path.join(OUT, 'caixa_mestre.png') })
  await host.keyboard.press('Delete')
  await until(async () => { const s = await savedState(host) as unknown as { tokens: unknown[]; assets: unknown[] }; return s0.tokens.length + s0.assets.length - s.tokens.length - s.assets.length === hn })
  const s1 = await savedState(host) as unknown as { tokens: unknown[]; assets: unknown[] }
  const gone = s0.tokens.length + s0.assets.length - s1.tokens.length - s1.assets.length
  check('Delete apaga todos os selecionados', gone === hn, `${gone} de ${hn}`)
  void vw
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('banco sem aviso em tempo real (como pode acontecer no Claude)', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser, { slowDb: true })
  await dragToken(player, 'Aria')
  await player.waitForTimeout(5000) // fixa de propósito: passa da espera do movimento (3 s) e prova que o token NÃO volta
  const a = await tagPos(host, 'Aria'), b = await tagPos(player, 'Aria')
  check('movimento do jogador se mantém sem o banco', samePoint(a, b), `mestre ${a} jogador ${b}`)
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('mapa .glb enviado pelo mestre', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser)
  await host.locator('input[type=file]').nth(0).setInputFiles(path.join(FIXTURES, 'teste_mapa.glb'))
  await until(() => host.evaluate(() => JSON.parse(localStorage.getItem('mesa-db:mesas/' + location.hash.slice(1)) ?? 'null')?.map?.kind === 'glb'), 15000)
  await synced(host, player)
  await player.screenshot({ path: path.join(OUT, 'glb_jogador.png') })
  const kind = await host.evaluate(() => JSON.parse(localStorage.getItem('mesa-db:mesas/' + location.hash.slice(1)) ?? 'null')?.map?.kind)
  check('mapa .glb salvo na mesa', kind === 'glb', String(kind))
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

// número que cada dado 3D tem que mostrar pra uma rolagem do chat (d100 = dezena + unidade)
function expectedFaces(values: [number, number][]): string {
  return values.flatMap(([s, v]) => s === 100 ? [String(Math.floor((v % 100) / 10) * 10).padStart(2, '0'), String(v % 10)] : [String(v)]).join(',')
}
const lastShown = async (page: import('@playwright/test').Page) => ((await page.locator('.dice3d').getAttribute('data-shown')) ?? '').split(';').filter(Boolean).pop()?.split('=')[1] ?? ''
// mede dentro da página (sem o atraso do Playwright) quanto tempo a próxima entrada leva pra aparecer no chat
async function armChatTimer(page: import('@playwright/test').Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __t0: number; __t1: number | null; __diceAtReveal: boolean }
    const n = document.querySelectorAll('.panel.chat li.entry').length
    w.__t0 = performance.now(); w.__t1 = null
    const obs = new MutationObserver(() => {
      if (w.__t1 === null && document.querySelectorAll('.panel.chat li.entry').length > n) {
        w.__t1 = performance.now(); w.__diceAtReveal = !!document.querySelector('.dice3d canvas'); obs.disconnect()
      }
    })
    obs.observe(document.body, { childList: true, subtree: true })
  })
}
const chatDelay = (page: import('@playwright/test').Page) => page.evaluate(() => { const w = window as unknown as { __t0: number; __t1: number | null }; return w.__t1 === null ? -1 : Math.round(w.__t1 - w.__t0) })
const shownCount = async (page: import('@playwright/test').Page) => ((await page.locator('.dice3d').getAttribute('data-shown')) ?? '').split(';').filter(Boolean).length

test('dados 3D (B-17)', async ({ browser }) => {
  test.setTimeout(480_000) // duas abas com duas cenas 3D desenhando por software: cada passo é lento aqui
  const { ctx, host, player, errors } = await openPair(browser, { dice3d: true })
  check('"Dados 3D" vem ligado', await player.locator('.dice3d-toggle').isChecked() && await host.locator('.dice3d-toggle').isChecked())
  check('sem rolagem, nenhuma camada 3D desenhando', (await player.locator('.dice3d canvas').count()) === 0)
  const chat = player.locator('.panel.chat'), hc = host.locator('.panel.chat')

  // jogador rola 2d6 + 1d20 + 2
  await chat.locator('[aria-label="Adicionar d6"]').click()
  await chat.locator('[aria-label="Adicionar d6"]').click()
  await chat.locator('[aria-label="Adicionar d20"]').click()
  for (let i = 0; i < 2; i++) await chat.locator('[aria-label="Aumentar bônus"]').click()
  await armChatTimer(player)
  await chat.locator("button:has-text('Rolar')").click()
  await player.waitForSelector('.dice3d canvas', { timeout: 5000 })
  await host.waitForSelector('.dice3d canvas', { timeout: 5000 })
  check('dados aparecem nas duas telas', true)
  await player.waitForSelector('.panel.chat li.entry', { timeout: 10000 })
  await player.screenshot({ path: path.join(OUT, 'dados3d_parados_jogador.png') })
  await host.waitForSelector('.panel.chat li.entry', { timeout: 10000 })
  const dt = await chatDelay(player), why = (await player.locator('.dice3d').getAttribute('data-last')) ?? ''
  // medido dentro da página: a entrada não apareceu (nem piscou) enquanto os dados rolavam
  check('enquanto rolam, o chat não mostra o resultado', dt > 700, `${dt} ms desde o clique`)
  check('o resultado sai no chat porque os dados pararam (não pelo tempo limite)', why.startsWith('parou:'), why)
  check('no momento em que o resultado sai, os dados continuam na tela, parados', await player.evaluate(() => (window as unknown as { __diceAtReveal: boolean }).__diceAtReveal))
  const rp = await readResult(player), rh = await readResult(host)
  const fp = await lastShown(player), fh = await lastShown(host)
  check('cada dado parou mostrando o número sorteado (jogador)', fp === expectedFaces(rp.values), `${fp} / ${JSON.stringify(rp.values)}`)
  check('cada dado parou mostrando o número sorteado (mestre)', fh === expectedFaces(rh.values), `${fh} / ${JSON.stringify(rh.values)}`)
  check('mestre e jogador veem o mesmo resultado', rp.total === rh.total && JSON.stringify(rp.values) === JSON.stringify(rh.values))
  // ficam parados 3 s e somem
  await player.waitForFunction(() => document.querySelector('.dice3d')?.getAttribute('data-rolling') === '0', undefined, { timeout: 8000 }).catch(() => {})
  check('depois de uns 3 s parados, os dados somem', (await player.locator('.dice3d canvas').count()) === 0)

  // d100 vira dois d10 (dezena e unidade) e vários dados de uma vez
  await hc.locator('[aria-label="Adicionar d100"]').click()
  for (const d of [4, 8, 10, 12]) await hc.locator(`[aria-label="Adicionar d${d}"]`).click()
  const before = await shownCount(player)
  await hc.locator("button:has-text('Rolar')").click()
  await player.waitForFunction(n => ((document.querySelector('.dice3d')?.getAttribute('data-shown') ?? '').split(';').filter(Boolean).length) > n, before, { timeout: 8000 })
  await player.screenshot({ path: path.join(OUT, 'dados3d_varios.png') })
  const r2 = await readResult(player), f2 = await lastShown(player)
  check('d100, d4, d8, d10 e d12 param no número sorteado', f2 === expectedFaces(r2.values), `${f2} / ${JSON.stringify(r2.values)}`)
  await player.waitForFunction(() => document.querySelector('.dice3d')?.getAttribute('data-rolling') === '0', undefined, { timeout: 8000 }).catch(() => {})

  // rolagem pela ficha: os dados passam por cima da ficha e o resultado no pé dela espera os dados
  const [kx, ky] = await tagPos(player, 'Kira')
  await player.mouse.click(kx + 52, ky + 100)
  await player.waitForSelector('.open-sheet')
  await player.click('.open-sheet')
  await player.waitForSelector('.sheet')
  await player.locator('[aria-label^="Rolar teste de"]').first().click()
  await player.waitForSelector('.dice3d canvas', { timeout: 5000 })
  check('ficha mostra "Rolando…" enquanto os dados rolam', (await player.locator('.sheet-toast').innerText()).includes('Rolando'))
  await player.screenshot({ path: path.join(OUT, 'dados3d_ficha.png') })
  await player.waitForSelector('.sheet-toast .sheet-toast-total', { timeout: 8000 })
  check('resultado aparece no pé da ficha quando os dados param', (await player.locator('.sheet-toast .sheet-toast-total').count()) === 1)
  await player.keyboard.press('Escape')
  await player.waitForFunction(() => document.querySelector('.dice3d')?.getAttribute('data-rolling') === '0', undefined, { timeout: 8000 }).catch(() => {})

  // animação travada: o resultado sai no chat no tempo limite mesmo assim
  await player.evaluate(() => { (globalThis as { __mesaDiceFreeze?: boolean }).__mesaDiceFreeze = true })
  const n0 = await chat.locator('li.entry').count()
  await armChatTimer(player)
  await chat.locator("button:has-text('Rolar')").click()
  await player.waitForTimeout(4800) // fixa de propósito: o teste é sobre o que acontece depois de 4 s rolando
  check('rolando há mais de 4 s: o chat não diz que o mestre sumiu', !(await chat.locator('.composer').innerText()).includes('não respondeu'))
  await player.waitForFunction(n => document.querySelectorAll('.panel.chat li.entry').length > n, n0, { timeout: 10000 }).catch(() => {})
  const why2 = (await player.locator('.dice3d').getAttribute('data-last')) ?? ''
  const ms2 = Number(why2.split(':')[1])
  check('animação travada: resultado sai no chat pelo tempo limite (6 s)', why2.startsWith('tempo:') && ms2 >= 5900 && ms2 < 9000, why2)
  await player.evaluate(() => { (globalThis as { __mesaDiceFreeze?: boolean }).__mesaDiceFreeze = false })
  await player.waitForFunction(() => document.querySelector('.dice3d')?.getAttribute('data-rolling') === '0', undefined, { timeout: 8000 }).catch(() => {})

  // desligado: o resultado sai na hora e nenhum dado aparece (só pra quem desligou)
  await player.locator('.dice3d-toggle').uncheck()
  const n1 = await chat.locator('li.entry').count()
  await hc.locator("button:has-text('Rolar')").click()
  await player.waitForFunction(n => document.querySelectorAll('.panel.chat li.entry').length > n, n1, { timeout: 3000 }).catch(() => {})
  check('desligado: resultado no chat na hora', (await chat.locator('li.entry').count()) === n1 + 1)
  check('desligado: nenhum dado na tela de quem desligou', (await player.locator('.dice3d canvas').count()) === 0)
  check('quem deixou ligado continua vendo os dados', (await host.locator('.dice3d canvas').count()) === 1)
  const rejoin = async () => {
    await player.reload()
    await player.fill('.field input', 'Ana')
    await player.click("button:has-text('Entrar')")
    await player.waitForSelector('.tag', { timeout: 20000 })
  }
  await player.waitForTimeout(5000) // fixa de propósito: a última rolagem fica mais velha que a folga de 5 s do relógio
  await rejoin()
  check('"Dados 3D" desligado fica lembrado depois de recarregar', !(await player.locator('.dice3d-toggle').isChecked()))
  await player.locator('.dice3d-toggle').check()
  await rejoin()
  await player.waitForTimeout(1500) // fixa de propósito: prova que NENHUM dado rola ao entrar
  check('rolagens que já estavam na mesa não rolam de novo ao entrar', (await player.locator('.dice3d canvas').count()) === 0)
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('mensagens no chat (B-22)', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser)
  const pc = player.locator('.panel.chat'), hc = host.locator('.panel.chat')
  const tab = (c: import('@playwright/test').Locator, name: string) => c.locator('.chat-tab', { hasText: name })
  check('abas Chat e Dados logo acima da área de envio, começa em Dados', await pc.locator('.chat-tabs + .composer .dice-buttons').count() === 1 && await tab(pc, 'Dados').getAttribute('aria-selected') === 'true')
  await tab(pc, 'Chat').click()
  check('aba Chat: campo de digitar no lugar dos dados', await pc.locator('.msg-input').count() === 1 && await pc.locator('.dice-buttons').count() === 0)
  check('Chat vazio explica o /r', (await pc.locator('.log .empty').innerText()).includes('/r'))
  check('Enviar desligado com campo vazio ou só espaço', await pc.locator('button.send').isDisabled())
  await pc.locator('.msg-input').fill('   ')
  check('só espaço também não envia', await pc.locator('button.send').isDisabled())

  // jogador manda; mestre vê na aba Chat, com contador de não lidas
  await pc.locator('.msg-input').fill('Olá, mestre!')
  await pc.locator('.msg-input').press('Enter')
  await host.waitForFunction(() => /1/.test(document.querySelectorAll('.panel.chat .chat-tab')[0]?.textContent ?? ''), undefined, { timeout: 5000 }).catch(() => {})
  check('mestre em Dados: aba Chat ganha 1 não lida', (await tab(hc, 'Chat').locator('.badge').innerText().catch(() => '')) === '1')
  await tab(hc, 'Chat').click()
  const hm = hc.locator('li.entry.msg').last()
  check('mestre vê a mensagem com o nome de quem mandou', (await hm.locator('.msg-text').innerText()) === 'Olá, mestre!' && (await hm.locator('.who').innerText()).includes('Ana'))
  check('não lida some ao abrir a aba', await tab(hc, 'Chat').locator('.badge').count() === 0)
  const pm = pc.locator('li.entry.msg').last()
  check('quem mandou vê "você" e o campo limpa', (await pm.locator('.who').innerText()).includes('você') && (await pc.locator('.msg-input').inputValue()) === '')
  check('mensagem não aparece na aba Dados', await pc.locator('li.entry.roll').count() === 0)

  // Shift+Enter quebra linha; mensagem seguida da mesma pessoa não repete o nome
  await pc.locator('.msg-input').fill('linha 1')
  await pc.locator('.msg-input').press('Shift+Enter')
  await pc.locator('.msg-input').pressSequentially('linha 2')
  check('Shift+Enter quebra a linha sem enviar', (await pc.locator('.msg-input').inputValue()) === 'linha 1\nlinha 2')
  await pc.locator('.msg-input').press('Enter')
  await host.waitForFunction(() => document.querySelectorAll('.panel.chat li.entry.msg').length === 2, undefined, { timeout: 5000 }).catch(() => {})
  check('mensagem de duas linhas chega inteira', (await hc.locator('li.entry.msg .msg-text').last().innerText()) === 'linha 1\nlinha 2')
  check('mensagem seguida da mesma pessoa não repete o nome', (await hc.locator('li.entry.msg').last().getAttribute('class'))!.includes('cont'))

  // texto puro: HTML vira texto
  await pc.locator('.msg-input').fill('<b>negrito</b><img src=x onerror="window.__xss=1">')
  await pc.locator('button.send').click()
  await host.waitForFunction(() => document.querySelectorAll('.panel.chat li.entry.msg').length === 3, undefined, { timeout: 5000 }).catch(() => {})
  const last = hc.locator('li.entry.msg .msg-text').last()
  check('HTML na mensagem aparece como texto, sem virar elemento', (await last.innerText()).startsWith('<b>negrito</b>') && await last.locator('b, img').count() === 0 && !(await host.evaluate(() => (window as unknown as { __xss?: number }).__xss)))

  // limite de 500 caracteres
  await pc.locator('.msg-input').fill('x'.repeat(600))
  check('campo para em 500 caracteres e avisa quanto falta', (await pc.locator('.msg-input').inputValue()).length === 500 && (await pc.locator('.msg-left').innerText()).startsWith('0'))
  await pc.locator('.msg-input').fill('')

  // pedido forjado: nome e hora vêm do mestre, texto longo é cortado, texto vazio é ignorado
  await player.evaluate(() => {
    const net = (globalThis as unknown as { __mesaNet: { emit: (t: string, d: unknown) => void } }).__mesaNet
    net.emit('say', { id: 'forjada1', text: 'fingindo ser o mestre ' + 'y'.repeat(700), nick: 'Mestre', at: 1 })
    net.emit('say', { id: 'vazia1', text: '    ' })
  })
  await host.waitForFunction(() => document.querySelectorAll('.panel.chat li.entry.msg').length >= 4, undefined, { timeout: 5000 }).catch(() => {})
  await host.waitForTimeout(500) // fixa de propósito: prova que a mensagem vazia (mandada depois) NÃO entra
  const forged = await host.evaluate(() => {
    const st = (globalThis as unknown as { __mesaNet: { state: { log: { kind: string; id: string; nick?: string; text?: string; at: number }[] } } }).__mesaNet.state
    return { f: st.log.find(e => e.id === 'forjada1'), empty: st.log.some(e => e.id === 'vazia1') }
  })
  check('mensagem forjada: nome é o de quem mandou, não o que veio no pedido', forged.f?.nick === 'Ana')
  check('mensagem forjada: hora é a do mestre', !!forged.f && Math.abs(Date.now() - forged.f.at) < 60000)
  check('mensagem forjada: cortada em 500 caracteres', forged.f?.text?.length === 500)
  check('mensagem vazia não entra', !forged.empty)

  // mais de 5 mensagens em 5 s da mesma pessoa: o mestre ignora o resto
  await player.waitForTimeout(5200) // fixa de propósito: espera a janela de 5 s do limite de mensagens zerar
  await player.evaluate(() => {
    const net = (globalThis as unknown as { __mesaNet: { emit: (t: string, d: unknown) => void } }).__mesaNet
    for (let i = 0; i < 8; i++) net.emit('say', { id: 'rajada' + i, text: 'rajada ' + i })
  })
  await host.waitForTimeout(1500) // fixa de propósito: prova que as 3 a mais NÃO entram
  const burst = await host.evaluate(() => (globalThis as unknown as { __mesaNet: { state: { log: { id: string }[] } } }).__mesaNet.state.log.filter(e => e.id.startsWith('rajada')).length)
  check('rajada de 8 mensagens: só 5 entram', burst === 5, String(burst))

  // /r no campo de mensagem
  await pc.locator('.msg-input').fill('/r 2d6+3')
  await pc.locator('.msg-input').press('Enter')
  await player.waitForFunction(() => (document.querySelectorAll('.panel.chat .chat-tab')[1]?.textContent ?? '').match(/\d/), undefined, { timeout: 5000 }).catch(() => {})
  check('/r rola e a aba Dados avisa com não lida', (await tab(pc, 'Dados').locator('.badge').innerText().catch(() => '')) === '1')
  await tab(pc, 'Dados').click()
  const r = pc.locator('li.entry.roll').last()
  check('/r 2d6+3 vira 2 dados de 6 com bônus 3', (await r.getAttribute('data-values'))?.split(',').every(v => v.startsWith('6:')) === true
    && (await r.getAttribute('data-values'))?.split(',').length === 2 && (await r.getAttribute('data-bonus')) === '3')
  await tab(pc, 'Chat').click()
  for (const [cmd, want] of [['/r 2d7', 'Não existe d7'], ['/x oi', 'Comando desconhecido'], ['/r 5', 'Faltou pelo menos um dado'], ['/r 1d20-1d4', 'não pode ser subtraído'], ['/roll', 'Faltou a rolagem']] as const) {
    await pc.locator('.msg-input').fill(cmd)
    await pc.locator('.msg-input').press('Enter')
    const err = await pc.locator('.msg-err').innerText().catch(() => '')
    check(`"${cmd}" mostra erro e o texto fica no campo`, err.includes(want) && (await pc.locator('.msg-input').inputValue()) === cmd, err)
  }
  await pc.locator('.msg-input').fill('/roll d20 + d4 - 1')
  await pc.locator('.msg-input').press('Enter')
  await until(async () => (await tab(pc, 'Dados').locator('.badge').innerText().catch(() => '')) === '1') // a rolagem chegou
  await tab(pc, 'Dados').click()
  const r2 = pc.locator('li.entry.roll').last()
  check('"/roll d20 + d4 - 1" também funciona', (await r2.getAttribute('data-values'))?.replace(/:\d+/g, '') === '20,4' && (await r2.getAttribute('data-bonus')) === '-1')

  // aba escolhida fica lembrada
  await tab(pc, 'Chat').click()
  await player.reload()
  await player.fill('.field input', 'Ana')
  await player.click("button:has-text('Entrar')")
  await player.waitForSelector('.tag', { timeout: 20000 })
  check('aba Chat fica lembrada depois de recarregar', await tab(pc, 'Chat').getAttribute('aria-selected') === 'true')
  check('mensagens continuam na mesa depois de recarregar', (await pc.locator('li.entry.msg').count()) >= 4)
  await player.screenshot({ path: path.join(OUT, 'chat_mensagens_jogador.png') })
  await host.screenshot({ path: path.join(OUT, 'chat_mensagens_mestre.png') })
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('dados no chat', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser)
  const chat = player.locator('.panel.chat')
  check('chat aberto e vazio no começo', (await chat.count()) === 1 && (await chat.locator('li.entry').count()) === 0)
  await chat.locator('[aria-label="Adicionar d6"]').click()
  await chat.locator('[aria-label="Adicionar d6"]').click()
  await chat.locator('[aria-label="Adicionar d20"]').click()
  for (let i = 0; i < 3; i++) await chat.locator('[aria-label="Aumentar bônus"]').click()
  check('fórmula montada', (await chat.locator('.pool').innerText()) === '2d6 + 1d20 + 3')
  await chat.locator("button:has-text('Rolar')").click()
  await host.waitForSelector('.panel.chat li.entry[data-values]')
  await player.waitForSelector('.panel.chat li.entry[data-values]')
  const rh = await readResult(host), rp = await readResult(player)
  const sides = rh.values.map(([s]) => s).sort((p, q) => p - q)
  check('jogador rolou 2d6 + 1d20 com bônus 3', JSON.stringify(sides) === '[6,6,20]' && rh.bonus === 3)
  check('cada dado dentro do intervalo', rh.values.every(([s, v]) => v >= 1 && v <= s), JSON.stringify(rh.values))
  check('total = soma dos dados + bônus', rh.total === rh.values.reduce((t, [, v]) => t + v, 0) + 3, String(rh.total))
  check('mestre e jogador veem a mesma rolagem no chat', rh.total === rp.total && JSON.stringify(rh.values) === JSON.stringify(rp.values))
  check('jogador vê "você", mestre vê o nome', rp.who.includes('você') && rh.who === 'Ana', `${rp.who} / ${rh.who}`)
  const bk = await player.locator('.panel.chat li.entry .breakdown .chip').count()
  check('rolagem mais nova aberta com cada dado', bk === 3, `${bk} dados`)

  const hc = host.locator('.panel.chat')
  await hc.locator('[aria-label="Adicionar d4"]').click()
  await hc.locator("button:has-text('Rolar')").click()
  await chat.locator("button:has-text('Rolar')").click()
  await until(async () => (await host.locator('.panel.chat li.entry').count()) === 3 && (await player.locator('.panel.chat li.entry').count()) === 3)
  const nh = await host.locator('.panel.chat li.entry').count(), np = await player.locator('.panel.chat li.entry').count()
  check('rolagens ao mesmo tempo entram as duas no chat', nh === 3 && np === 3, `mestre ${nh} jogador ${np}`)
  const opened = await player.locator('.panel.chat .roll-card.open').count()
  check('só a mais nova fica aberta', opened === 1, String(opened))
  await player.locator('.panel.chat li.entry').nth(0).locator('.roll-card').click()
  check('rolagem antiga abre com clique', (await player.locator('.panel.chat .roll-card.open').count()) === 2)

  // chat fechado: botão com contador de não lidas
  await player.locator('[aria-label="Fechar chat"]').click()
  await hc.locator("button:has-text('Rolar')").click()
  await until(async () => (await player.locator('.chat-fab .badge').count()) === 1)
  const badge = (await player.locator('.chat-fab .badge').count()) ? await player.locator('.chat-fab .badge').innerText() : '0'
  check('chat fechado mostra rolagem não lida', badge === '1', badge)
  await player.locator('.chat-fab').click()

  // passa do limite de 150 entradas (B-22: rolagens e mensagens juntas). Clique direto no botão: o clique de verdade
  // já foi testado acima, e muitos cliques do Playwright com a cena 3D desenhando por software levam minutos
  const rollBtn = hc.locator("button:has-text('Rolar')")
  for (let i = 0; i < 150; i++) await rollBtn.evaluate(el => (el as HTMLButtonElement).click())
  await host.waitForFunction(() => document.querySelectorAll('.panel.chat li.entry').length >= 150, undefined, { timeout: 30_000 }).catch(() => {})
  await host.waitForTimeout(1000) // fixa de propósito: dá tempo de uma entrada a mais aparecer, se o limite falhasse
  const n = await host.locator('.panel.chat li.entry').count()
  check('chat guarda no máximo 150 entradas', n === 150, String(n))
  await host.screenshot({ path: path.join(OUT, 'chat_mestre.png') })
  await player.screenshot({ path: path.join(OUT, 'chat_jogador.png') })
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})
