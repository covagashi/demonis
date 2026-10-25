# Sprint 29, T2: diario de misiones y `.fouiller` en el núcleo

Fecha: 25-oct-2026. Ejecutor: `s29_t2` (Sonnet). Estado: HECHO.

## Qué se hizo

- Protocolo (`packages/protocol`):
  - `src/packets/quest.ts`: `quest.list` (`QL`) y `quest.detail` (`QS`). Fuentes (relativas a `02-game/src/`):
    `common/SocketManager.java:2900-2905` (QL), `:2907-2915` y `quest/Quest.java:139-178` (QS), `client/Player.java:7335-7346`,
    `game/GameClient.java:9972-9984` (`parseQuestData`, despacho en `:270`).
  - `src/emit/quest.ts`: `out.quest.list()` (`QL`) y `out.quest.detail(id)` (`QS<id>`). Casos nuevos en `emit-cases.ts`.
  - Registro (`registry.ts`), índices (`index.ts`, `emit/index.ts`) y `out.test.ts` (nueva familia `quest`): solo se añadió lo propio.
- Núcleo (`packages/game-core`):
  - `state/quests.ts`: `QuestsState`, `createQuestsState`, `reduceQuests`, `isQuestStalePacket`, constantes `QUEST_STALE_INFO_IDS` y
    `QUEST_STALE_NOTICES` (único sitio de los textos «Misión terminada» y «Búsqueda terminada», con sus equivalentes franceses).
    Cableado: `SessionState.quests` (`types.ts`, `initial.ts`) y `reduce()` (bloque propio al final).
  - `quests/objectiveText.ts` (`objectiveText`), `quests/questView.ts` (`questView`, `questName`, `selectQuestJournal`).
  - `intents/quests.ts` (`questsOpen`, `questsClose`, `questDetail`, `questsRefresh`) e `intents/frigost.ts` (`searchSpot`).
  - `session/autoReplies.ts`: casos `info.message` y `chat.server` que piden el refresco.
- Renderer: `QUEST_LANG_FAMILIES = ["quests"]` en `session/lang.ts` y añadida a las familias que carga `main.tsx`.
- Goldens: `fixtures/golden/quest/*` y `demonis/fouiller` (copias idénticas a las de T1, merge limpio). Snapshots nuevos en
  `golden.test.ts.snap` (5 entradas, sin `unknown`, ninguna otra entrada tocada: comprobado comparando el fichero por claves) y
  `+quests` en `bot-enter.test.ts.snap`. Revisado a mano: `QL+613;1|556;0|181;1|172;0` da 4 entradas con `done` correcto, los cuatro
  `QS` traen etapa, objetivos y `dialogId`, y `fouiller` sale como `chat.server`/`basic.noop`/`item.add`.

## Test primero (salida en rojo)

Con los tests escritos y sin implementación (`vitest run` de los cuatro ficheros): 

```
 FAIL  |protocol| test/packets/quest.test.ts > QL parser > parses QL empty list with plus
AssertionError: expected { kind: 'unknown', raw: 'QL+' } to deeply equal { kind: 'quest.list', quests: [] }
 FAIL  |protocol| test/packets/quest.test.ts > QS parser > parses QS with empty previous and dialog
AssertionError: expected { kind: 'unknown', …(1) } to deeply equal { kind: 'quest.detail', id: 181, …(6) }
 FAIL  |protocol| test/packets/quest.test.ts > quest emitters > builds QL and QS
TypeError: Cannot read properties of undefined (reading 'list')
 FAIL  |game-core| test/intents/frigost.test.ts > searchSpot > searchSpot goes through command queue
AssertionError: expected false to be true
 FAIL  |game-core| test/state/quests.test.ts > quests state > Im055 marks journal stale
TypeError: Cannot read properties of undefined (reading 'stale')
 FAIL  |game-core| test/state/quests.test.ts > quest intents > stale with the journal open triggers a refresh effect
AssertionError: expected [] to deeply equal [ 'QL', 'QS613' ]
 Test Files  3 failed | 1 passed (1 es objectiveText.test.ts con módulos ya presentes en la segunda captura)
 Tests  16 failed | 5 passed (21)
```

En la primera ejecución (antes de crear nada) fallaron los 4 ficheros, incluido `objectiveText.test.ts` por módulo inexistente (`Test Files 4 failed (4)`,
`Tests 16 failed | 1 passed`). La salida completa de la primera se perdió (el `/tmp` es compartido con otros ejecutores); la de arriba es una
repetición quitando la implementación de protocolo y estado. Tras implementar: 21 tests en verde.

## Desviaciones y decisiones

- **`QS` termina en `;`** (T1): el campo final es `<idDiálogo>;<params>`; `dialogParams` es lo que sigue al primer `;`. El parser exige
  6 campos y el `;`. El comentario del sprint (`...|3646|`) es del Java antiguo.
- **`.fouiller` sin opción `raw`** (T1): `BM*|.fouiller|` funciona; `searchSpot` usa `runCommandIntent` con texto `.fouiller` y clave
  `frigost.fouiller`. `CommandQueue` no se toca.
- **`stale`** se marca con `Im054/055/056` (solo tipo 0), con el `cs` que empieza por «Misión terminada» o «Búsqueda terminada»
  (comparación sin etiquetas, sin tildes y en minúsculas; también la versión francesa) y se baja con el siguiente `QL`.
  «Actualmente no se busca ningún préstamo…» no la marca.
- **Diario abierto**: campo nuevo `QuestsState.open` (además de `openId`), puesto por `questsOpen` y quitado por la intención nueva
  `questsClose` (que también pone `openId` a `null`). No estaba en el contrato del sprint.
- **Refresco**: sin efecto nuevo; `autoReplies` devuelve `sendSpaced` (`QL` y `QS<openId>`, clave `quest.list` / `quest.detail`,
  hueco 1000 ms con el `Clock` de la sesión) cuando llega un paquete que marca `stale` con `open`. `questsRefresh` devuelve los mismos
  efectos. `questsOpen` y `questDetail` salen con `send` directo (el servidor no tiene antiflood para `Q*`).
- `questDetail` con un id fuera de `list` (o con `list` aún `null`) se rechaza con `notFound`.
- `QL` nuevo borra los `details` de misiones que ya no están y pone `openId` a `null` si su misión desapareció. `char.selected`
  reinicia el estado.
- `Q.s[etapa].n` vale el literal `"null"` en el lang es para muchas etapas (p. ej. la 1201): `questView` lo trata como cadena vacía y
  la UI puede caer al nombre de la misión.
- `objectiveText` recibe `{ t, p }` (un `Q.o`) y el lang; parámetro sin resolver o sin plantilla `Q.t[t]` se muestra tal cual / unido con espacios.
  La resolución de los tipos 5, 10, 11 y 13 sigue siendo INFERIDA.
- Tests de UI con timeouts aleatorios en `pnpm check` (otros ejecutores cargan la máquina): distintos en cada pasada, todos en verde al repetirlos solos.
  `protocol-golden`/`transport-golden` fallan por `AlE` y los login goldens, ajenos y fuera de `pnpm check`.
- Los otros goldens de T1 (`nav-*`, `archimonster`, `gladia-*`) escriben snapshots `unknown` al ejecutar el test golden; no se
  commitearon (son de T3 y T6).

## API para T4 (UI del diario) y T12 (e2e)

Estado: `state.quests: QuestsState`
`{ list: {id, done}[] | null, details: ReadonlyMap<number, QuestDetail>, openId: number | null, stale: boolean, open: boolean }`.
`QuestDetail = { id, currentStep, objectives: {id, done}[], previousStep, nextStep, dialogId, dialogParams }`.

Intenciones (`session.do`): `{type:"questsOpen"}`, `{type:"questsClose"}` (llamar al cerrar la ventana), `{type:"questDetail", id}`,
`{type:"questsRefresh"}`, `{type:"searchSpot"}` (botón `.fouiller`; rechazos `phase`, `invalid`, `charset`, `channelOff`).

Selector: `selectQuestJournal(state.quests, lang): QuestJournalView`
`{ open, loading, stale, items: {id, name, done, open}[] /* en curso primero, por nombre */, selected: QuestView | null }`;
`QuestView = { id, name, step: {name, description, rewards:{xp, kamas, items:{id, quantity, name}[]}}, objectives: {text, done, position?:{x,y}}[], previousName, nextName }`.
También exportados: `questView(detail, lang)`, `questName(id, lang)`, `objectiveText({t,p}, lang)`.

Protocolo: `parseServer("QL+…")` → `quest.list`, `"QS…"` → `quest.detail`; `out.quest.list()`, `out.quest.detail(id)`.
Lang: `lang.quests` ya se carga en `main.tsx`; los tests de UI deben pasar un `LangData` con `quests`, `npc`, `items`, `monsters`, `maps`.

Para e2e: abrir con `questsOpen`; esperar `state.quests.list !== null`; aceptar la 613 (`DQ32014|31018;32144`, respuesta 31018) produce
`Im054;613` y, con el diario abierto, el cliente manda solo `QL`; al terminarla llega `cs … Misión terminada : La maire de glace` y se
refresca igual. `searchSpot` devuelve `BM*|.fouiller|` con 550 ms de separación del chat general.

## Comandos

```
cd client && pnpm install   # con assets-out enlazado
pnpm exec vitest run packages/protocol/test/golden/golden.test.ts -u    # solo se conservaron las 5 entradas propias
pnpm exec vitest run packages/game-core/test/scenarios/bot-enter.test.ts -u   # +quests
pnpm check   # biome, tsc, dependency-cruiser, knip y vitest: verde salvo timeouts de UI ajenos, que pasan solos
```
