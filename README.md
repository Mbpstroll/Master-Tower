# Mesa de RPG

Mesa virtual de RPG em 3D pra até 10 pessoas. O mestre hospeda a sessão; os jogadores entram e movem seus tokens.

Estado do projeto, decisões e próximas etapas: doc `claude/estado-do-projeto.md` no projeto APP TableTOP do Claude.

## Rodar

```bash
cd app
npm install
npm run dev      # abre em http://localhost:5173
```

Fora do Claude, a mesa roda em **modo local**: o multiplayer funciona entre abas do mesmo navegador. Abra duas abas, crie a mesa numa e entre com o código na outra.

## Testar

```bash
cd app && npm run build && cd ..
python3 tests/run.py
```

Simula mestre e jogador em duas abas e confere arrasto ao vivo, posição final, edição de vida, token novo, retomada da mesa, banco lento, mapa .glb e dados (fórmula, intervalo de cada dado, total com bônus, rolagens simultâneas e limite do histórico). Os prints ficam em `tests/output/`. Precisa de Python 3 com Playwright.

## Publicar a versão de teste

`npm run build` em `app/` e publicar o conteúdo de `app/dist/` na página do Claude (mesmo endereço de sempre). A página declara os recursos room, db, user e assets.

## Estrutura

```
app/src/
  App.jsx              decide entre a tela de entrada e a mesa
  screens/             telas (Lobby, Table) e a camada de posições ao vivo
  table/               regras da mesa, sem 3D e sem rede
    state.js           formato do estado e mesa inicial
    actions.js         todas as mudanças possíveis (applyAction)
    validate.js        limpeza do que chega dos jogadores
    permissions.js     quem pode fazer o quê
    dice.js            dados: sorteio (só o mestre), fórmula, limites
  net/                 rede trocável
    useSession.js      entrar, sair, sincronizar; dispatch(ação)
    runtime.js         escolhe o transporte
    claude.js          transporte da página do Claude (teste)
    local.js           transporte entre abas (teste)
  scene/               tudo que é 3D (cena, token, arrasto, mapas, props)
  assets/              de onde vêm os arquivos (.glb, imagens, texturas)
  ui/                  painéis e componentes da interface (ui/chat: chat com rolagens e caixa de dados)
  system/              regras do sistema de RPG (etapa 4)
  styles/              CSS por área
tests/                 testes automáticos e arquivos de exemplo
```

## Regras pra não se perder

- **Toda mudança na mesa é uma ação.** A interface chama `session.dispatch({ type, ... })`. O mestre aplica com `applyAction` (table/actions.js); o jogador só manda o pedido. Funcionalidade nova = ação nova em `table/actions.js` (+ permissão em `table/permissions.js` se o jogador puder pedir).
- **O mestre é a autoridade.** Tudo que vem de jogador passa por `table/validate.js` antes de ser aplicado.
- **A rede fica só em `net/`.** O WebRTC do programa instalado entra como um novo transporte, sem mexer no resto.
- **Arquivos ficam só em `assets/`.** O upload pro Claude (`claudeSource.js`) vai ser trocado pela pasta local do mestre.
- **Dados: qualquer um rola a qualquer momento, sem trava.** O jogador pede, o mestre sorteia (`resolveRoll`) e o resultado entra no chat da mesa (`state.log`, últimas 60 entradas). O chat é um registro com tipos (`kind: 'roll'` hoje; mensagens entram como outro tipo).
- **Nomes de mensagens da sala (`move`, `patch`, `roll`, `st`) e o caminho do banco (`mesas/<código>`) são fixos:** a página publicada depende deles.
- Nomes no código em inglês, comentários em português.
