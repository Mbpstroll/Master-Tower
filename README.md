# Mesa de RPG

Mesa virtual de RPG em 3D pra até 10 pessoas. O mestre hospeda a sessão; os jogadores entram e movem seus tokens.

Estado do projeto, decisões e próximas etapas: doc `claude/estado-do-projeto.md` no projeto APP TableTOP do Claude.

## Rodar

```bash
cd app
npm install
npm run dev      # abre em http://localhost:5173
```

Fora do Claude, a tela de entrada deixa escolher a conexão:
- **Só entre abas** (padrão no próprio computador): o multiplayer funciona entre abas do mesmo navegador.
- **Direta pela internet** (padrão no GitHub Pages): WebRTC, mestre e jogadores em computadores diferentes. A sinalização usa o servidor público do PeerJS; pra usar um local, abra com `?signal=127.0.0.1:9000`.

## Versão pra testar a conexão direta (GitHub Pages)

Cada commit no `main` publica o app em https://mbpstroll.github.io/Master-Tower/ (workflow em `.github/workflows/pages.yml`). A página do Claude bloqueia WebRTC, então a conexão direta só funciona por esse link. TURN (opcional): secrets `VITE_TURN_URL`, `VITE_TURN_USER` e `VITE_TURN_PASS` no repositório.

## Testar

```bash
cd app
npx playwright install chromium   # só na primeira vez
npm test
```

`npm test` confere os tipos (TypeScript), gera o build e roda os testes em Playwright: `tests/mesa.spec.ts` (mesa, tokens e mapa), `tests/ferramentas.spec.ts` (barra, régua, ping, câmera, desenho, área, gavetas e caixa de seleção), `tests/chat.spec.ts` (dados 3D, mensagens e rolagens), `tests/paredes.spec.ts` (paredes, portas e janelas: regras, construir, rebaixar e peso da mesa cheia), `tests/chao.spec.ts` (chão em blocos), `tests/mapa.spec.ts` (tamanho do mapa de imagem), `tests/nevoa.spec.ts` (névoa de guerra), `tests/musica.spec.ts` (música), `tests/ficha.spec.ts` (regras da ficha sem navegador e a ficha entre mestre e jogador) `tests/dnd.spec.ts` (ficha do D&D: contas, abas e modo claro), `tests/desempenho.spec.ts` (quanto a tela se redesenha num arrasto e o freio da presença), `tests/mesas.spec.ts` (várias mesas: regras e o que o jogador recebe), `tests/biblioteca.spec.ts` (biblioteca do mestre) e `tests/rede.spec.ts` (conexão direta por WebRTC com um servidor de sinalização local, em contextos separados como computadores diferentes, a conferência do estado completo e a rede mandando só a mudança, inclusive recuperação de mensagem perdida). Eles simulam mestre e jogador em duas abas. Os prints ficam em `tests/output/`. Leva uns 30 a 50 minutos aqui: roda 2 arquivos ao mesmo tempo (cada arquivo num trabalhador, por isso eles são divididos por assunto). Durante o trabalho, rode só o arquivo ou o cenário que mexeu (`npx playwright test tests/ficha.spec.ts -g "nome"`, depois de `npm run build`). A bateria completa roda sozinha no GitHub a cada commit no `main` que mexe em `app/` (`.github/workflows/tests.yml`, 8 máquinas; `gh run list --workflow=tests.yml` mostra o resultado, e "flaky" quer dizer que passou na segunda tentativa). Cada cenário mostra o próprio resumo de verificações; o que vale é a última linha do Playwright (`N passed`).

Só os tipos: `npm run typecheck`. Etapa não fecha com erro de tipo.

## Publicar a versão de teste

`npm run build` em `app/` (já confere os tipos) e publicar o conteúdo de `app/dist/` na página do Claude (mesmo endereço de sempre). A página declara os recursos room, db, user e assets.

## Estrutura

```
app/
  src/
    App.tsx              decide entre a tela de entrada e a mesa
    screens/             telas: Lobby (entrada) e table/ (a mesa)
      table/             Table.tsx (monta a mesa: chama o hook de cada funcionalidade e põe os painéis no lugar; a lógica
                         de cada uma fica na pasta dela em features/) e useLivePositions (posições ao vivo e espera do movimento)
    features/            uma pasta por funcionalidade, com o hook, o painel e o CSS dela juntos. Funcionalidade nova
                         ganha pasta própria aqui; as regras puras dela continuam em table/ (o applyAction precisa de todas)
      library/           biblioteca do mestre: objetos prontos com foto (photos/), personagens e inimigos salvos (B-62/B-33), na gaveta "Biblioteca" (LibraryPanel) e useLibrary (salvar pelo
                         cartão do token, colocar na mesa). Regras em src/library/
      boards/            várias mesas (B-36): abas no alto à direita (BoardTabs) e useBoards (vira ação e troca a mesa onde
                         estou; "Mudar de mesa" do cartão do token). As regras ficam em table/session.ts. Exportar e
                         importar mesa em arquivo (B-37): useBoardFile, table/boardFile.ts (o que entra) e assets/boardPack.ts (o .mesa)
      tools/             barra de ferramentas (Toolbar, tools.tsx: ferramenta nova entra aqui), ToolDock (o pé da mesa: SelectionBar com o
                         que está selecionado, opções da ferramenta ativa e a barra; CSS em dock.css), opções do desenho e da área (ToolOptions), useStageInput (mouse na mesa, repassa o clique pra ferramenta ativa) e useCellRect
                         (arrasto de retângulo na grade, usado pelo chão e pela névoa)
      ruler/             régua, ping e "Olhem pra cá" (useRulerPing)
      draw/              desenho e área de efeito (useDrawTools)
      build/             paredes, portas, janelas e chão (useBuildTool, BuildOptions), portas no Selecionar (useDoors) e
                         visualização das paredes (useWallView, WallViewButton)
      fog/               névoa (useFogTool, FogOptions)
      undo/              botões de desfazer e refazer o cenário (B-69); as regras ficam em table/undo.ts e o histórico no useSession
      chat/              chat e dados numa lista só (Entry), campo de escrever e janela de escolher os dados
      dice/              dados 3D (B-17): useDice3d, Dice3d (a camada), formatos, física (cannon-es), faces e a camada por cima da tela
      music/             música (B-04): useMusic (player) e useMusicControls (botões e topo), MusicPanel, onde a faixa deveria estar (sync.ts), players do YouTube e
                         de arquivo (youtube.ts, file.ts) com a mesma forma (device.ts), o que a tela sabe da música
                         (view.ts) e o player falso dos testes (fake.ts)
      combat/            turnos e iniciativa (B-16): TurnQueue (computador: fila em pé na esquerda, abre a lista no lugar dela), CombatPanel (a
                         lista completa; no celular a fila fica deitada e a lista sobe de baixo)
      sfx/               efeitos sonoros (B-61): catalog.ts (o ÚNICO lugar que liga evento a arquivo, volume e grupo),
                         player.ts (Web Audio, volume por grupo em 'mesa-sfx-vol'), fromChange.ts (sons que a mesa pede
                         ao mudar, puro), useSfx (liga isso e o clique dos botões) e SfxRows (os volumes, na janela da música).
                         Arquivos em app/public/sfx/ (provisórios, gerados por app/scripts/make-sfx.py): trocar um som =
                         pôr outro arquivo com o mesmo nome. Som novo = linha no catálogo + sfx('nome') onde acontece.
                         Nada de som vai pela rede: cada pessoa toca na própria máquina
    library/             biblioteca do mestre (B-62/B-33), só do lado dele: library.ts (regras puras: salvar/atualizar,
                         limite, numerar inimigo, ação de colocar) e store.ts (único lugar que guarda: hoje o navegador,
                         no B-05 a pasta do mestre)
    table/               regras da mesa, sem 3D e sem rede
      session.ts         várias mesas na sessão (B-36): até 3 mesas; a ação cai na mesa dela (b) e as regras abaixo
                         trabalham com UMA mesa vista por dentro (sessão + mesa). Também o que os jogadores recebem
                         (só mesas liberadas). Funcionalidade nova de mesa não mexe aqui
      types.ts           tipos centrais: estado, token, objeto, mapa, chat e ações
      state.ts           mesa inicial e criação de token/objeto
      actions.ts         todas as mudanças possíveis (applyAction)
      validate.ts        conferência (Zod) do que chega dos jogadores e do estado completo que chega do mestre
      permissions.ts     quem pode fazer o quê
      dice.ts            dados: sorteio (só o mestre), fórmula, limites
      mapSize.ts         tamanho do mapa em quadrados (B-63): largura escolhida, altura pela proporção, limites e centro
      walls.ts           paredes (B-35): juntar em trechos, pôr, apagar, limite e quando rebaixar
      floors.ts          chão em blocos (B-54): juntar em retângulos, pôr, apagar, alturas e limite
      fog.ts             névoa (B-30): o que está revelado, a mesa como o jogador pode receber (playerView) e o que mandar a cada ação
      openings.ts        portas e janelas (B-35): pôr, mover, tirar, abrir, e em que parede cabem
      undo.ts            desfazer e refazer do cenário (B-69): que ação vira passo, o que conta como um gesto só e o limite
      combat.ts          turnos e iniciativa (B-16): ordem, vez, rodada e como cada sistema tira a iniciativa
    net/                 rede trocável
      types.ts           formato dos transportes e das mensagens da sala
      useSession.ts      entrar, sair, sincronizar; dispatch(ação)
      wire.ts            ações do jogador na rede <-> formato interno, tópicos e conferência do que o mestre manda
      clock.ts           acerto de relógio jogador-mestre (B-04)
      fx.ts              coisas passageiras (régua, ping, câmera, desenho ao vivo) e a cor de cada pessoa
      stats.ts           contadores e ganchos pros testes (globalThis.__mesaNet)
      runtime.ts         escolhe o transporte
      claude.ts          transporte da página do Claude (teste)
      local.ts           transporte entre abas (teste)
      webrtc.ts          conexão direta (WebRTC + PeerJS): o mestre é o centro e repassa tudo
      fileLink.ts        arquivos pela conexão direta (B-47): canal próprio, em pedaços, com pedido, envio e conferência
    scene/               tudo que é 3D (cena, token, arrasto, mapas, props)
    assets/              de onde vêm os arquivos (.glb, imagens, texturas, áudio): src.ts (do id até o endereço que a
                         tela abre, e quanto já chegou), fileStore.ts (guarda no navegador, conexão direta) e claudeSource.ts (envio)
    ui/                  painéis e componentes da interface (a barra de cima é montada no Table com TopBar, BoardTabs, SoundBar, PeopleBar e Drawers, as gavetas Biblioteca, Novo token, Mapa e Opções; no celular, só pro jogador (classe `phone` no .app, CSS no styles/responsive.css), a barra tem BoardPick, música e Opções, e as janelas sobem de baixo com a alça do Grip; as janelas dela abrem pelo usePop, uma por vez, e o CSS fica no styles/topbar.css, com a janela clara `.win`; TokenInspector e AssetInspector são os cartões do item selecionado: scene/CardAnchor prende o cartão ao lado do item e placeCard.ts escolhe o lugar, desviando dos painéis e dos outros tokens; Notice é a faixa única de avisos, e a ordem deles fica no notice.ts), storage.ts (preferências do navegador:
                         todas as chaves mesa-* na lista PREFS) e useStable (função que não muda, pros painéis com memo)
      sheet/             ficha do personagem: SheetWindow (janela com abas), pages/ (uma página por arquivo),
                         fields/ (campos reaproveitáveis: texto, número, lista arrastável, liga/desliga, tirar)
    system/              sistemas de RPG (D&D 5e, Call of Cthulhu, Tower Uno): o modelo de ficha de cada um
    sheet/               a ficha sem tela: formato (types.ts), limites, ficha nova, mudanças (ops.ts), conferência (Zod)
                         e fórmulas de rolagem (formula.ts: dados, números e nomes da ficha)
    styles/              CSS geral e por área (o CSS de cada funcionalidade fica na pasta dela em features/). As variáveis de cor ficam no base.css, as texturas em textures/, e o .sheet (sheet.css) prende os valores antigos pras fichas não mudarem
  tests/                 testes em Playwright, um arquivo por assunto (mesa, ferramentas, chat, ficha, rede, musica, paredes, chao, nevoa, combate, desempenho .spec.ts),
                         ajudantes (helpers.ts: openPair, until, synced, steady...) e arquivos de exemplo (fixtures/)
  tsconfig.json          TypeScript do app (modo estrito em tudo)
  tsconfig.node.json     TypeScript da config do Vite, do Playwright e dos testes
  playwright.config.ts   como os testes rodam (build servido pelo vite preview)
```

## Regras pra não se perder

- **Toda mudança na mesa é uma ação.** A interface chama `session.dispatch({ type, ... })`. O mestre aplica com `applyAction` (table/actions.ts); o jogador só manda o pedido. Funcionalidade nova = ação nova: tipo na união `Action` (table/types.ts), caso em `table/actions.ts` (+ permissão em `table/permissions.ts` e schema Zod em `table/validate.ts` se o jogador puder pedir).
- **O mestre é a autoridade.** Tudo que vem de jogador passa por `table/validate.ts` (Zod) antes de ser aplicado. O TypeScript confere o código; o Zod confere os dados que chegam pela rede.
- **Pela rede vai só a mudança.** O mestre manda a ação que aplicou (`'act'`, com o número da versão) e cada jogador aplica na cópia dele com o mesmo `applyAction`; por isso `applyAction` tem que ser pura e sem sorteio (ids e resultados de dado vêm dentro da ação). A mesa inteira (`'st'`) só vai quando alguém entra, quando o jogador pula uma versão e pede (`'sync'`), quando a ação passa de 3 KB e a cada 30 s como segurança.
- **Funcionalidade nova ganha pasta em `src/features/`:** o hook (estado e lógica da tela), o painel e o CSS dela. O hook devolve o que o painel precisa pronto (ex: `options` do Construir e da Névoa) e funções estáveis, então o Table só chama o hook e põe o painel no lugar. Prop nova pra painel com memo sai estável (`useStable` ou `useMemo`), senão ele volta a redesenhar a cada movimento de token. Preferência nova do navegador entra na lista `PREFS` (ui/storage.ts).
- **A rede fica só em `net/`.** O WebRTC do programa instalado entra como um novo transporte, sem mexer no resto.
- **Arquivos ficam só em `assets/`.** Quem precisa de um arquivo usa `fileUrl(id)` ou `useFileUrl(id)` (assets/src.ts) e não sabe de onde ele vem. O envio passa pelo `rt.assets` da sessão. No B-05, o lado do mestre passa a ler da pasta local.
- **Arquivos na conexão direta (B-47):** o id é o SHA-256 do conteúdo, e cada um guarda os seus no próprio navegador (IndexedDB `mesa-files`). O jogador que não tem um arquivo pede pro mestre num canal só de arquivos (`net/fileLink.ts`), na mesma conexão da mesa, com pouca coisa na fila pra não atrasar o resto; os menores vão primeiro. O mestre só entrega o que aparece na mesa que aquele jogador recebe (`playerSession`): mesa escondida e inimigo na névoa ficam de fora. Jogador só manda imagem de até 512 KB (retrato), que vai pro mestre antes de entrar na mesa. Conexão que cai no meio recomeça o arquivo na volta.
- **Dados: qualquer um rola a qualquer momento, sem trava.** O jogador pede, o mestre sorteia (`resolveRoll`) e o resultado entra no chat da mesa (`state.log`, últimas 60 entradas). O chat é um registro com tipos (`kind: 'roll'` hoje; mensagens entram como outro tipo).
- **Ficha: toda mudança é a ação `{ type: 'sheet', tokenId, op }`.** As mudanças possíveis ficam em `sheet/ops.ts` (texto, número, adicionar, editar, tirar, mover). Campo novo na ficha: tipo em `sheet/types.ts`, valor inicial em `sheet/create.ts`, limite e Zod em `sheet/limits.ts` e `sheet/validate.ts`, e o campo na página certa em `ui/sheet/pages/`. Sistema novo: um arquivo em `system/` e uma linha em `system/index.ts`. **Telas próprias de um sistema** (B-71): uma pasta em `ui/sheet/<sistema>/` com um `SheetSkin` (topo, abas, tamanho da janela, modo claro) e uma linha em `SKINS` no `SheetWindow`; quem não tem usa as páginas básicas. O D&D é assim: regras e contas em `sheet/dnd.ts`, dados em `sheet.dnd` (mudança `{ op: 'dnd', patch }`), telas em `ui/sheet/dnd5e/`. O Tower Uno (B-72) tem as dele em `ui/sheet/tower/`; os ícones são do game-icons.net (CC BY 3.0) e o crédito no pé da aba Ficha é obrigatório. O teste de atributo de cada sistema (qual dado, se tem alvo) fica no `check` do arquivo do sistema.
- **Nomes de mensagens da sala (`move`, `patch`, `roll`, `sheet`, `draw`, `sync`, `st`, `act`, `ping`, `knock`, `look`) e o caminho do banco (`mesas/<código>`) são fixos:** a página publicada depende deles. Mensagem nova que jogador manda precisa ser liberada na declaração da página do Claude (`room.topics` com `interact`); `look` fica de fora de propósito, só o mestre manda (e leva pra mesa dele quem está em outra).
- **Coisas passageiras (régua, ping, câmera do mestre) ficam em `net/fx.ts`:** não mudam a mesa nem ficam salvas. A régua vai na presença; ping e câmera são mensagens. A cor de cada pessoa sai do nome (`personColor`).
- **Desenho e área de efeito (B-28, B-29) ficam salvos na mesa** (`strokes`, `areas`), como ações (`addStroke`, `eraseStroke`, `clearStrokes` só do mestre, `addArea`, `removeArea`) que o jogador pede pelo tópico `draw`. Limites em `table/actions.ts` (10 traços por pessoa, o 11º apaga o mais antigo dela, 100 na mesa, até 100 pontos cada; 20 áreas na mesa, a mais antiga sai). O dono do traço (`by`) é o nome de quem mandou, preenchido pelo mestre. Contas puras em `table/draw.ts`; comportamento na tela em `features/draw/useDrawTools.ts`; opções da ferramenta em `features/tools/ToolOptions.tsx`.
- **Paredes (B-35) ficam salvas na mesa** (`walls`), como ações só do mestre (`addWalls`, `eraseWalls`, `clearWalls`). São trechos retos em cima das linhas da grade, sempre juntados por `table/walls.ts` (no máximo 600 quadrados na mesa, altura até 1,6). Na cena (`scene/Walls.tsx`) são todas um InstancedMesh só; o botão na barra (`features/build/WallViewButton.tsx`, no celular no painel Visão) troca entre inteiras (padrão), baixas de perto (`lowersNear`) e baixas: é só visual, de cada pessoa, lembrado em `mesa-wall-view`, e só o modo de perto faz conta quando a câmera mexe. Comportamento da ferramenta em `features/build/useBuildTool.ts`, opções em `features/build/BuildOptions.tsx`. O chão (`mapRef`) não inclui as paredes: tokens e régua passam por elas.
- **Portas e janelas (B-35) são uma lista à parte** (`openings`), cada uma num quadrado de parede (a porta dupla ocupa 2, a partir do de menor x ou z). Variações da porta (B-55): `wide`, `metal`, `color` e `locked`. Ações só do mestre: `putOpening` (põe, troca e repinta), `moveOpening`, `setDoor` e `unlockDoor`; tentar abrir a trancada é a mensagem passageira `knock`, que qualquer um manda e só faz a porta tremer; `eraseWalls` apaga paredes e peças do mesmo arrasto. Depois de qualquer mudança nas paredes, `fitOpenings` tira a peça que ficou sem parede ou numa parede com menos de 1,2 de altura (no máximo 100 peças). As caixas da parede, da moldura e da folha saem de `scene/wallPieces.ts` e vão no mesmo InstancedMesh.
- **O mapa de imagem manda no tamanho da área (B-63).** O mestre escolhe a largura em quadrados (`setMapCols`, 8 a 100 no lado maior) e a altura sai da proporção (`px`, medido no envio). Tudo que depende do tamanho da área usa `mapCells`, `mapCenter` (tamanho ímpar anda meio quadrado) e `viewScale` (câmera, neblina, luz e sombra) de `table/mapSize.ts`; nada de 24 fixo. O mapa de exemplo e o .glb seguem com 24. A imagem é guardada em JPEG de no máximo 4096 px.
- **Chão em blocos (B-54) fica salvo na mesa** (`floors`), como ações só do mestre (`addFloors`, `eraseFloors`). São retângulos de quadrados, sempre juntados por `table/floors.ts` (altura de 0 a 3 em degraus de 0,5; no máximo 1600 quadrados). Na cena (`scene/Floors.tsx`) ele fica dentro do `mapRef`, então token, objeto, régua, desenho e área acham a altura dele como a do mapa; quando o chão muda, o mestre reassenta tudo com a ação `settle`. A parede guarda só a altura do mapa: quem sobe ela pra cima do bloco mais alto dos dois lados, e desce o pé dela (`foot`) até o chão mais baixo em volta, é o `raiseWalls` (table/walls.ts), usado na tela e nas regras de porta. Conta nova de parede tem que usar as paredes já erguidas.
- **Névoa de guerra (B-30): nada coberto sai do computador do mestre.** A mesa guarda `fog` (ligada ou não, e os retângulos revelados), igual pra todos os jogadores. Tudo que o mestre manda passa por `table/fog.ts`: a mesa inteira vai como `playerView(estado)`, e cada ação passa por `actForPlayers`, que manda a ação crua só se ela for de um tipo sem segredo e der no mesmo resultado na mesa do jogador; senão manda a ação `view`, com as partes da mesa dele que mudaram. **Campo novo no estado que possa ter segredo precisa entrar no `playerView`.** Arrasto, régua e desenho ao vivo do mestre na parte coberta também não vão (`net/useSession.ts`). Exceção: na página do Claude e entre abas o jogador lê a mesa do banco, que é inteira, e o filtro roda no navegador dele; esconder de verdade é na conexão direta. O arquivo do mapa vai inteiro em qualquer rede. Na tela (`scene/FogCover.tsx`) é um estêncil, que funciona em qualquer mapa sem mexer nos materiais.
- **A ficha é uma janela flutuante (B-59)** e a mesa segue funcionando com ela aberta. Lugar e tamanho (`ui/sheet/useFloating.ts`, lembrados em `mesa-sheet-rect`) vão direto no estilo, sem render; as páginas se arrumam pela largura da janela (container query), não da tela. Com o mouse nela, a cena 3D descansa: só redesenha quando algo muda, mais um ritmo baixo que se ajusta ao computador (`scene/CalmTick.tsx`). `SheetWindow` é `memo`: passar só props estáveis, senão ela refaz a cada passo de um arrasto. No celular, tela cheia.
- **Dados 3D (B-17) não vão pela rede.** Cada pessoa anima a rolagem que chega pela ação `roll` (`features/dice/useDice3d.ts`). A queda é simulada inteira antes de aparecer (`features/dice/simulate.ts`) e a numeração das faces é trocada pra face de cima mostrar o número que o mestre sorteou (d100 = dois d10). Enquanto rolam, a rolagem fica fora do chat e do pé da ficha; sai quando os dados param ou depois de 6 s (`REVEAL_MS`). Parados ficam 3 s (`HOLD_MS`). Desenho numa camada própria por cima de tudo (`features/dice/DiceOverlay.tsx`). Interruptor "Dados 3D" no painel Visão, lembrado em `mesa-dice3d`. Nos testes vem desligado, menos no cenário "dados 3D".
- **Mensagens do chat (B-22)** entram no mesmo registro das rolagens (`log`, até 150 entradas juntas), como `kind: 'msg'`. O jogador manda a ação `say` pelo tópico `say` (liberado na declaração da página) só com id e texto; o mestre põe o nome e a hora, corta em 500 caracteres e ignora mais de 5 mensagens em 5 s da mesma pessoa. Na tela, mensagens e rolagens aparecem numa lista só (`features/chat/ChatPanel.tsx`); no computador o chat aumenta e reduz (uma linha por entrada), no celular ele é um botão com as não lidas, que abre uma folha de dois tamanhos, e o que chega com ela fechada aparece 6 s em cima do botão. `/r 2d6+3` no campo de mensagem rola (`parseDiceText` em `table/dice.ts`). Texto sempre puro, sem HTML.
- **No celular a mesa sobe quando uma folha cobre o token** (`scene/Lift.tsx`): o do cartão aberto ou, com a lista do combate, o da vez. Quem anda é só o enquadramento (`setViewOffset`), não a câmera, então toque, etiquetas e a posição que a pessoa deixou continuam valendo.
- **TypeScript em modo estrito em todo o app.** Nada de `any` solto; dado de fora (rede, banco, arquivo) entra como `unknown` e é conferido.
- Nomes no código em inglês, comentários em português.
