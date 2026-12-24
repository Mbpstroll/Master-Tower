# Sistemas de RPG

Cada arquivo aqui é um modelo de ficha: os atributos, números, barras e moedas que a ficha de um jogador recebe quando a mesa usa aquele sistema. O mestre escolhe o sistema ao criar a mesa (fica em `state.system`).

- `types.ts`: o formato de um sistema (`SystemDef`).
- `dnd5e.ts`, `coc7.ts`, `tower.ts`: os modelos prontos. O Tower Uno guarda o id `free`, do antigo Livre, pra mesa salva antes abrir.
- `index.ts`: a lista que aparece na tela de entrada (`SYSTEMS`) e `getSystem(id)`.

Pra criar um sistema novo: copie um arquivo, mude os valores e coloque na lista de `index.ts`. O resto da ficha (inventário, armas, habilidades, anotações) é a básica, menos no D&D (`src/ui/sheet/dnd5e/` e as contas em `src/sheet/dnd.ts`) e no Tower Uno (`src/ui/sheet/tower/`), que têm telas próprias.

Decisões do Miguel sobre a ficha: doc do projeto `claude/sistema-rpg.md`. A ficha em si (dados e mudanças) mora em `src/sheet/`; a tela, em `src/ui/sheet/`.
