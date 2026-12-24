# Sistemas de RPG

Cada arquivo aqui é um modelo de ficha: os atributos, números, barras e moedas que a ficha de um jogador recebe quando a mesa usa aquele sistema. O mestre escolhe o sistema ao criar a mesa (fica em `state.system`).

- `types.ts`: o formato de um sistema (`SystemDef`).
- `dnd5e.ts`, `coc7.ts`, `free.ts`: os modelos prontos.
- `index.ts`: a lista que aparece na tela de entrada (`SYSTEMS`) e `getSystem(id)`.

Pra criar um sistema novo: copie um arquivo, mude os valores e coloque na lista de `index.ts`. O resto da ficha (inventário, armas, habilidades, anotações) é igual em todos, menos no D&D, que tem telas e contas próprias (`src/ui/sheet/dnd5e/` e `src/sheet/dnd.ts`).

Decisões do Miguel sobre a ficha: doc do projeto `claude/sistema-rpg.md`. A ficha em si (dados e mudanças) mora em `src/sheet/`; a tela, em `src/ui/sheet/`.
