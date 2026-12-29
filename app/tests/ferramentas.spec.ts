// Testes das ferramentas da mesa (B-24 a B-31) e da caixa de seleção: barra, Mover, régua, ping, câmera do mestre,
// desenho, borracha, área de efeito e painel da esquerda. Modo local: mestre e jogador em abas do mesmo navegador.
import { test, type Page } from '@playwright/test'
import path from 'node:path'
import { check, dragToken, openPair, OUT, results, samePoint, savedState, savedTokens, steady, tagPos, until, textOf, camera, lookHere, drawer, openNewToken, addBoard, toggleBoard, openToken, projector } from './helpers'

test.afterAll(() => {
  const failed = results.filter(r => !r.ok).length
  console.log(`\n${results.length - failed}/${results.length} verificações passaram`)
})

test('barra de ferramentas: Selecionar e Mover (B-24, B-25)', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser)
  const on = async (page: typeof host) => page.locator('.tool-btn.on').getAttribute('data-tool')
  check('barra tem 4 botões (dois são grupos), e Construir e Névoa a mais só pro mestre',
    (await host.locator('.tool-btn').count()) === 6 && (await player.locator('.tool-btn').count()) === 4)
  check('começa em Selecionar', (await on(player)) === 'select' && (await on(host)) === 'select')

  // painel aberto + tecla H: vai pra Mover e o painel fecha
  const panel = player.locator('.token-card')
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
  check('sem barra de dicas no rodapé', (await player.locator('footer').count()) === 0)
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
  await drawer(player, 'opcoes', async d => check('jogador não tem o botão "Olhem pra cá"', (await d.locator('.view-panel').count()) === 1 && (await d.locator('.look-here').count()) === 0))
  await host.keyboard.press('v')
  await camera(host, 'De cima')
  await steady(host, 'Kira') // a câmera do mestre terminou de ir pra cima
  const hostTag = await tagPos(host, 'Kira'), before = await tagPos(player, 'Kira')
  check('antes, mestre e jogador olham de lugares diferentes', !samePoint(hostTag, before))
  await lookHere(host)
  // o aviso aparece quando a câmera do mestre chega e dura 4,5 s: confere primeiro (com a máquina carregada,
  // a câmera pode levar mais que isso pra parar no lugar)
  const warned = await until(async () => (await player.locator('.notice').allInnerTexts()).join(' ').includes('mestre mostrou'), 4000)
  await until(async () => { const p = await tagPos(player, 'Kira'); return Math.abs(p[0] - hostTag[0]) <= 6 && Math.abs(p[1] - hostTag[1]) <= 6 })
  const after = await tagPos(player, 'Kira')
  check('"Olhem pra cá" leva a câmera do jogador pra visão do mestre',
    Math.abs(after[0] - hostTag[0]) <= 6 && Math.abs(after[1] - hostTag[1]) <= 6, `mestre ${hostTag}, jogador ${before} → ${after}`)
  check('o jogador é avisado', warned)
  await player.screenshot({ path: path.join(OUT, 'camera_mestre.png') })
  await camera(player, 'Perspectiva')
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
  await until(async () => (await textOf(player.locator('.area-label').first())) !== '', 2000)
  draftLabel = await textOf(player.locator('.area-label').first())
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
  const pill = host.locator('.sel-area')
  check('clicar na área seleciona e mostra o tamanho', await until(async () => (await pill.count()) === 1) && (await pill.innerText()).includes('Cone 63°'), await textOf(pill))
  await host.screenshot({ path: path.join(OUT, 'area_selecionada.png') })
  await host.keyboard.press('Delete')
  check('Delete remove a área nos dois', await both('data-areas', 0))
  check('a faixa some junto', (await pill.count()) === 0)

  // ---- jogador remove área do mestre pelo botão ----
  await host.keyboard.press('a')
  await host.locator('.tool-opts .opt[data-shape="circle"]').click()
  await host.mouse.move(cx + 160, cy + 250); await host.mouse.down(); await host.mouse.move(cx + 240, cy + 250, { steps: 6 }); await host.mouse.up()
  check('círculo do mestre', await both('data-areas', 1))
  await player.keyboard.press('v')
  await player.mouse.click(cx + 165, cy + 252)
  await player.locator('.remove-area').click()
  check('qualquer um remove qualquer área (botão Remover área)', await both('data-areas', 0))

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

test('gavetas da barra de cima, e as folhas do celular', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser)
  const rail = (p: Page) => p.locator('[data-drawer]').evaluateAll(l => l.map(e => e.getAttribute('aria-label')).join())
  check('mestre tem as três gavetas, jogador só Opções', (await rail(host)) === 'Biblioteca,Mapa,Opções' && (await rail(player)) === 'Opções', `${await rail(host)} / ${await rail(player)}`)
  check('sem painel na esquerda no computador', (await host.locator('.panel.left, .left-tab').count()) + (await player.locator('.panel.left, .left-tab').count()) === 0)
  const box = host.locator('.drawer'), title = () => textOf(box.locator('h2'))
  await drawer(host, 'mapa')
  await host.locator('[data-drawer=opcoes]').click()
  check('uma gaveta por vez', (await box.count()) === 1 && (await title()) === 'Opções', await title())
  // a janela cabe na tela e não sai pela borda
  const b = (await box.boundingBox())!
  check('a gaveta fica inteira na tela, na direita', b.x + b.width <= 1280 - 15 && b.y >= 56 && b.y + b.height <= 800, JSON.stringify(b))
  await host.keyboard.press('Escape')
  check('Esc fecha', (await box.count()) === 0)
  await drawer(host, 'lib')
  await host.mouse.click(200, 700)
  check('clicar na mesa fecha', (await box.count()) === 0)

  // objetos: os seis, cada um com foto, chegam no jogador
  await drawer(host, 'lib')
  const props = box.locator('.lib-props button')
  check('seis objetos com foto', (await props.count()) === 6 && await until(() => box.locator('.lib-props img').evaluateAll(l => l.every(i => (i as HTMLImageElement).naturalWidth > 0))))
  await props.filter({ hasText: 'Pilar' }).click(); await props.filter({ hasText: 'Barris' }).click()
  const kinds = (p: Page) => p.evaluate(() => (globalThis as unknown as { __mesaNet: { state: { assets: { kind: string }[] } } }).__mesaNet.state.assets.slice(-2).map(a => a.kind).join())
  check('Pilar e Barris entram na mesa dos dois, com a gaveta aberta', await until(async () => (await kinds(host)) === 'pillar,barrels' && (await kinds(player)) === 'pillar,barrels') && (await box.count()) === 1, await kinds(player))
  await host.screenshot({ path: path.join(OUT, 'gaveta_biblioteca.png') })

  // Novo token: volta pra aba do tipo, o nome acompanha o tipo e o clique fora não perde o que foi digitado
  await openNewToken(host, 'enemy')
  const name = host.getByLabel('Nome do token')
  check('aberto em Inimigos já vem inimigo', (await name.inputValue()) === 'Inimigo 7')
  await host.locator('.kind-switch button', { hasText: 'Personagem' }).click()
  check('trocar o tipo troca o nome sugerido', (await name.inputValue()) === 'Personagem 7')
  await name.fill('Lia')
  await host.locator('.kind-switch button', { hasText: 'Inimigo' }).click()
  await host.locator('.msg-input').click()
  check('clicar fora não fecha o formulário, e o nome digitado fica', (await name.inputValue()) === 'Lia')
  await host.locator('.nt-actions button', { hasText: 'Cancelar' }).click()
  check('Cancelar volta pra Inimigos na biblioteca', (await title()) === 'Biblioteca' && (await box.locator('[data-tab=enemy]').getAttribute('aria-pressed')) === 'true')
  await host.keyboard.press('Escape')

  // mapa: névoa liga daqui
  await drawer(host, 'mapa', d => d.locator('.map-fog').check())
  check('Névoa de guerra liga pela gaveta do Mapa', await until(async () => (await player.locator('.stage').getAttribute('data-fog')) !== 'off'))
  await drawer(host, 'mapa', d => d.locator('.map-fog').uncheck())

  // celular (B-32): a barra tem mesa, música e opções, e as janelas sobem de baixo
  await player.setViewportSize({ width: 390, height: 780 })
  check('barra do celular: nome da mesa, música e opções', await until(async () => (await textOf(player.locator('.board-name'))) === 'Mesa 1' && (await player.locator('.sound-open').isVisible()) && (await rail(player)) === 'Opções' && (await player.locator('.people-open, .code-pill').count()) === 0))
  const sheet = player.locator('.drawer')
  await drawer(player, 'opcoes')
  const sb = (await sheet.boundingBox())!
  check('Opções sobe de baixo, na largura toda', sb.x === 0 && sb.width === 390 && Math.abs(sb.y + sb.height - 780) < 1 && sb.y >= 60, JSON.stringify(sb))
  check('com o código, o sistema e quem está na mesa', (await textOf(sheet.locator('.code-part'))).includes('Tower Uno') && (await sheet.locator('.people li').count()) === 2)
  await player.screenshot({ path: path.join(OUT, 'celular_opcoes.png') })
  // tocar fora fecha, e não mexe no token que está embaixo
  const [ax, ay] = await tagPos(player, 'Thalos')
  await player.keyboard.press('Escape')
  await player.locator('.sound-open').click()
  await player.mouse.click(ax + 52, Math.min(ay + 100, 300))
  check('tocar fora fecha a folha sem selecionar nada na mesa', await until(async () => (await player.locator('.dim').count()) === 0) && (await player.locator('.token-card').count()) === 0)
  await addBoard(host); await toggleBoard(host)
  await player.locator('button.board-name').click()
  await player.locator('.board-pick .btn', { hasText: 'Mesa 2' }).click()
  check('tocar no nome troca de mesa', await until(async () => (await textOf(player.locator('.board-name'))).trim() === 'Mesa 2'))
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})

test('cartão do token e área de efeito no celular (B-32)', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser)
  // área do mestre, em cima do chão vazio
  await host.keyboard.press('a')
  const at = await projector(host)
  const [x0, y0] = at(3.5, 3.5), [x1, y1] = at(5.5, 3.5)
  await host.mouse.move(x0, y0); await host.mouse.down(); await host.mouse.move(x1, y1, { steps: 6 }); await host.mouse.up()
  const areas = (p: Page) => p.locator('.stage').getAttribute('data-areas')
  await until(async () => (await areas(player)) === '1')

  await player.setViewportSize({ width: 390, height: 780 })
  // token que ficaria embaixo do cartão: o de etiqueta mais baixa na tela
  await steady(player, 'Aria')
  const names = ['Aria', 'Thalos', 'Kira']
  const ys = await Promise.all(names.map(async n => (await tagPos(player, n))[1]))
  const name = names[ys.indexOf(Math.max(...ys))], before = await tagPos(player, name)
  await openToken(player, name)
  const card = player.locator('.token-card'), box = (await card.boundingBox())!
  check('o cartão sobe de baixo, na largura toda', box.x === 0 && box.width === 390 && Math.abs(box.y + box.height - 780) < 1, JSON.stringify(box))
  await steady(player, name)
  const up = await tagPos(player, name)
  check('a mesa sobe e o token fica à vista em cima do cartão', before[1] + 100 > box.y && up[1] + 100 < box.y && up[1] > 64, `antes ${before[1] + 100}, depois ${up[1] + 100}, cartão em ${Math.round(box.y)}`)
  await player.screenshot({ path: path.join(OUT, 'cartao_celular.png') })
  // com a mesa deslocada, o toque continua acertando o token
  const saved = async () => (await savedTokens(host)).find(t => t.name === name)!
  const from = await saved()
  await dragToken(player, name, { dx: 0, dy: -8, steps: 10 })
  check('dá pra mover o token com o cartão aberto', await until(async () => { const t = await saved(); return t.z < from.z && Math.abs(t.x - from.x) <= 1 }), JSON.stringify([from, await saved()]))
  await card.locator('.open-sheet').click()
  await player.locator('.sheet').waitFor()
  check('a ficha cobre o cartão', !(await card.isVisible()))
  await player.locator('.sheet [aria-label="Fechar ficha"]').click()
  check('fechar a ficha volta pro cartão', await until(() => card.isVisible()))
  await card.locator('.x').click()
  await steady(player, name)
  const [bx, by] = await tagPos(player, 'Aria')
  await player.mouse.move(1, 1)
  check('fechar devolve a mesa', (await card.count()) === 0 && by !== up[1], `${bx},${by}`)

  // área: com toque de verdade (o clique do mouse já é coberto no computador)
  const cdp = await ctx.newCDPSession(player)
  const [x, y] = (await projector(player))(3.5, 3.5), pt = { x: Math.round(x), y: Math.round(y) }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  check('tocar na área mostra a faixa com Remover', await until(async () => (await player.locator('.sel-area .remove-area').count()) === 1), JSON.stringify(pt))
  await player.screenshot({ path: path.join(OUT, 'area_celular.png') })
  await player.locator('.remove-area').click()
  check('remover tira a área nos dois', await until(async () => (await areas(host)) === '0' && (await areas(player)) === '0'))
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
  check('com vários selecionados o painel não abre', (await player.locator('.token-card').count()) === 0)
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
  await player.mouse.click(corner[0] + 40, corner[1] + 40)
  check('clique no vazio limpa a seleção', await until(async () => (await count(player)) === 0 && (await player.locator('.tag.sel').count()) === 0))

  // botão direito arrasta a câmera; nenhum token sai do lugar
  const st0 = await savedTokens(host), tag0 = await tagPos(player, 'Aria')
  await player.mouse.move(corner[0] + 40, corner[1] + 40); await player.mouse.down({ button: 'right' })
  for (let i = 1; i <= 10; i++) { await player.mouse.move(corner[0] + 40 - i * 12, corner[1] + 40 - i * 5); await player.waitForTimeout(30) }
  await player.mouse.up({ button: 'right' })
  check('botão direito move a câmera', await until(async () => !samePoint(tag0, await tagPos(player, 'Aria'))))
  await player.waitForTimeout(800) // fixa de propósito: prova que nenhum token foi movido
  check('botão direito não mexe em token', JSON.stringify(st0.map(t => [t.x, t.z])) === JSON.stringify((await savedTokens(host)).map(t => [t.x, t.z])))

  // jogador: caixa grande pega só tokens (objetos ficam de fora)
  const vw = 1280, vh = 800
  await box(player, [940, vh - 100], [290, 70])
  const pn = await count(player), ntok = (await savedTokens(host)).length
  check('caixa do jogador pega só tokens', pn > 0 && pn <= ntok, `${pn} selecionados, ${ntok} tokens`)
  await player.keyboard.press('Escape')
  check('Esc limpa a seleção', (await count(player)) === 0)
  await box(player, [940, vh - 100], [290, 70])
  check('faixa do jogador só conta e limpa', await player.locator('.sel-many button').count() === 1, await textOf(player.locator('.sel-many')))
  await player.locator('.sel-many .x').click()
  check('o × da faixa limpa a seleção', await until(async () => (await count(player)) === 0))

  // faixa do mestre: começa o combate só com os tokens selecionados, depois não oferece de novo, e remove
  const combat = async () => ((await savedState(host)).combat as { list: { id: string }[] } | null)?.list.length ?? 0
  const pickTwo = async (a: string, b: string) => {
    await host.mouse.click(...(await base(host, a)) as [number, number])
    await host.locator('.token-card').waitFor()
    await host.keyboard.down('Shift'); await host.mouse.click(...(await base(host, b)) as [number, number]); await host.keyboard.up('Shift')
    await until(async () => (await count(host)) === 2)
  }
  await pickTwo('Aria', 'Kira')
  await host.locator('.sel-combat').click()
  check('faixa começa o combate com os 2 selecionados', await until(async () => (await combat()) === 2), String(await combat()))
  await pickTwo('Aria', 'Bram')
  check('com combate, a faixa oferece somar', (await textOf(host.locator('.sel-combat'))) === 'Somar ao combate')
  await host.locator('.sel-combat').click()
  check('só quem faltava entrou', await until(async () => (await combat()) === 3), String(await combat()))
  await pickTwo('Aria', 'Kira')
  check('todo mundo no combate: o botão some', (await host.locator('.sel-combat').count()) === 0)
  const n0 = (await savedTokens(host)).length
  await host.locator('.sel-remove').click()
  check('Remover tira os 2 da mesa', await until(async () => (await savedTokens(host)).length === n0 - 2))

  // mestre: caixa grande pega tokens e objetos; Delete apaga todos os selecionados
  const s0 = await savedState(host) as unknown as { tokens: unknown[]; assets: unknown[] }
  await box(host, [940, vh - 100], [290, 70])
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

test('ferramentas agrupadas na barra (B-65)', async ({ browser }) => {
  const { ctx, host, player, errors } = await openPair(browser)
  for (const [who, page] of [['mestre', host], ['jogador', player]] as const) {
    const main = (id: string) => page.locator(`.tool-btn[data-tool="${id}"]`), item = (id: string) => page.locator(`.tool-item[data-tool="${id}"]`)
    const active = async () => page.locator('.tool-btn.on').getAttribute('data-tool')
    const shut = () => until(async () => (await page.locator('.tool-item').count()) === 0)
    await page.bringToFront()
    check(`${who}: menu fechado no começo`, await shut())

    // caminho de verdade do mouse, do botão até a opção, sem o menu fechar no meio
    await main('draw').hover()
    check(`${who}: mouse no lápis mostra Desenhar e Borracha`, await until(async () => (await page.locator('.tool-item').allInnerTexts()).join().replace(/\s/g, '') === 'DesenharD,BorrachaE'), (await page.locator('.tool-item').allInnerTexts()).join())
    const b = (await item('erase').boundingBox())!
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 25 })
    check(`${who}: menu continua aberto no caminho`, await item('erase').count() === 1)
    if (who === 'mestre') await page.screenshot({ path: path.join(OUT, 'grupo_lapis.png') })
    await page.mouse.down(); await page.mouse.up()
    check(`${who}: Borracha ativa e no botão do grupo`, await until(async () => (await active()) === 'erase') && await main('draw').count() === 0)
    check(`${who}: menu fecha depois de escolher`, await shut())

    await main('ruler').hover()
    check(`${who}: Régua mostra Ping e Área`, await until(async () => await item('ping').count() === 1 && await item('area').count() === 1 && await item('ruler').count() === 1))
    const [r, p, a] = await Promise.all(['ruler', 'ping', 'area'].map(async id => (await item(id).boundingBox())!))
    check(`${who}: opções em coluna`, r.x === p.x && p.x === a.x && r.y < p.y && p.y < a.y)
    // na diagonal até a última opção, passando pela frente do botão do lápis
    await page.mouse.move(a.x + 30, a.y + a.height / 2, { steps: 25 })
    check(`${who}: na diagonal não abre o grupo do lápis`, await item('area').count() === 1 && await item('erase').count() === 0)
    await page.screenshot({ path: path.join(OUT, `grupo_regua_${who}.png`) })
    // reto pro lado continua trocando de grupo
    await main('ruler').hover(); await main('erase').hover()
    check(`${who}: ir reto pro lado abre o grupo do lápis`, await until(async () => await item('draw').count() === 1 && await item('area').count() === 0))
    await page.mouse.move(700, 200)
    check(`${who}: tirar o mouse fecha sem trocar a ferramenta`, await shut() && (await active()) === 'erase')

    await page.keyboard.press('a')
    check(`${who}: atalho A troca o botão da Régua pra Área`, await until(async () => (await active()) === 'area') && await main('erase').count() === 1)
    await main('erase').click()
    check(`${who}: clicar no botão ativa a última usada`, await until(async () => (await active()) === 'erase'))
    await page.mouse.move(700, 200)
    await shut()

    // só com o teclado
    await main('erase').focus()
    await page.keyboard.press('ArrowUp')
    check(`${who}: seta abre e foca a primeira opção`, await until(async () => page.evaluate(() => document.activeElement?.matches('.tool-item[data-tool="draw"]') ?? false)))
    await page.keyboard.press('Escape')
    check(`${who}: Esc fecha e volta pro botão, sem trocar`, await shut() && (await active()) === 'erase' && await page.evaluate(() => !!document.activeElement?.matches('.tool-btn')))
    await page.keyboard.press('ArrowUp')
    await until(async () => await item('draw').count() === 1)
    await page.keyboard.press('Enter')
    check(`${who}: Enter escolhe`, await until(async () => (await active()) === 'draw') && await shut())
  }
  check('sem erros de JavaScript', !errors.length, errors.join('; '))
  await ctx.close()
})
