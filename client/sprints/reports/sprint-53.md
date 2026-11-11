# Informe del sprint 53: cierre de la paridad y puerta de lanzamiento

Las secciones T1, T4 y T5 las añaden sus ejecutores. Esta recoge T2 y T3 (Sonnet 5.5, `high`, 11-nov-2026).

## T2. Pruebas reales pendientes

Un solo script con subórdenes, `tools/bot/scripts/record-sprint53.ts [forget|loot|obvi|npc|cert] [--no-restore]`, que
sigue el patrón de `record-sprint49.ts`: foto del mundo (`snapshotWorld`), cambios en la BD con el game parado
(`withGameStopped`), grabación C9 anonimizada con `dump` y restauración final con `restoreWorld`. Cada paso lleva su
captura en `fixtures/golden/` y un test de golden en `packages/game-core/test/state/sprint53.golden.test.ts`
(`pnpm test:golden`), además del snapshot del parser que se genera solo en
`packages/protocol/test/golden/__snapshots__/golden.test.ts.snap`.

| Hueco | Orden | Captura | Qué se probó |
|---|---|---|---|
| H04 | `forget` | `spell/forget` | `SB141`, `SF+`, `SF141` (`SUK141~1`), segunda apertura y `SF-1`, `SF141` suelto sin respuesta |
| H22 | `loot` | `exchange/collector-loot` | `gH`, `ER8`, `ECK8`, `EL` con dos pilas y 7500 kamas, `EMO-` x2, `EMG-7500`, `EV`, `gF` |
| H38 | `obvi` | `item/obvi` | `OM` del obvijevan sobre el amuleto, `Os`, `Of`, `Ol` dos veces, `Ox` |
| H60 | `npc` | `exchange/npc-trade` | `ER2\|-1`, `ECK2`, `EMO+`, `EK`, `EVa`: 100 espinas (377) por el pergamino 683 |
| H67 | `cert` | `mount/certificate` | `Rd1\|0` desde un certificado de la bolsa y su `Rd-1:...` |
| H25 | (navegador) | `sprint53-ground-objects` | `GDO` de tres objetos del suelo y uno de cercado |

Comandos y salida resumida (cada uno con el Docker de `server/` levantado):

```
pnpm exec tsx tools/bot/scripts/record-sprint53.ts            # los cinco pasos
GRABADO golden/spell/forget.jsonl 15 líneas (11 in)
GRABADO golden/exchange/collector-loot.jsonl 25 líneas (19 in)     (después 57 líneas con el cambio de mapa previo)
GRABADO golden/item/obvi.jsonl 41 líneas (34 in)
GRABADO golden/exchange/npc-trade.jsonl 34 líneas (28 in)
GRABADO golden/mount/certificate.jsonl 3 líneas (2 in)
restoreWorld: Dcuno, Dcdos cambió; paro demonis-game ... restaurado en 22.4 s
```

Al acabar se comprobó en la BD: la fila 9000 de `administration.commands` borrada, el gremio 2 en `lvl 1, capital 0,
maxCollectors 0`, `percepteurs` vacía, objeto máximo 743588, `obvijevans` en 5187, Dcuno con 96 012 813 kamas, 199 puntos de
hechizo y `objets` de 399 caracteres (los valores de la foto).

### Cómo se llegó a cada situación

- **H04.** `UNLSPELL` (`Demonis/02-game/src/command/CommandAdmin.java:2536-2549`) no está en la tabla `administration.commands`
  y el grupo 1 de `dctest1` es `all`, que carga lo que haya en la tabla. El paso inserta la fila 9000 con el game parado y la
  borra al acabar. El Dopeul de verdad (`other/Dopeul.java:97`) pide doce doplones o siete del propio, y `ObjectAction.java:738`,
  `Action.java:845` y `:2363` llegan a la misma ventana (`FORGETTING_SPELL`); el servidor no cambia el protocolo entre unos y otros.
- **H22.** El botín de un recaudador llega al ganar un combate PvM en su mapa (`fight/Fight.java:6842-6990`). No se montó una
  pelea: con el game parado se añaden dos filas a `world.entity.objects` y se escriben `objets`, `kamas` y `xp` en
  `demonis_game.percepteurs`, que el game carga al arrancar (`entity/Collector.java:43-67`). Dcuno pone el recaudador con
  `gH` (el gremio 2 sube a nivel 10 y `maxCollectors=1`; sin eso `placeTaxCollector` sale sin respuesta,
  `GameClient.java:7926-7966`), se desconecta, se cambia la BD y Dcuno vuelve a recogerlo. Lo que se prueba es todo el
  intercambio `ER8` (la parte del cliente y de los paquetes); el origen del botín es el único atajo.
- **H38.** Se asocia el obvijevan 9255 al amuleto 39 equipado soltándolo en su posición (`GameClient.java:8980-9012`).
  `Of` usa el amuleto 69 (nivel 6, un tercio de nivel de XP, `GameObject.java:1389-1422`).
- **H60.** PNJ 38 (Rish Claymore, mapa 753, celda 238) con la acción 2 del lang `npc` y un cambio 377x100 por 683x1 en
  `demonis_game.npc_template.exchanges` (`entity/npc/NpcTemplate.java:85-109`, `checkGetObjects` `:320-362`).
- **H67.** Con el game parado se da a Dcuno un certificado de la plantilla 7813 de la montura -1 (efecto 995 = 1, como los
  5292 certificados de la base). El certificado de verdad sale de la tienda de puntos (`GameClient.java:3440-3456`).

### `Ol`: bloqueo de objetos (H38)

La orden decía «implementar el bloqueo `Ol`». Hay dos cosas con ese nombre y no coinciden:

- El Flash manda `Ol<id>,<0|1>,<días>` (`AS2 aks/Items.as:63-66`) desde el menú de `ItemViewer.as:437-450`, **solo con servidores
  Temporis** (`datacenter/Server.as:162-165`, `aks_current_server.isTemporis()`). Demonis no lo es.
- El servidor lee `Ol<guid>` entero con `Long.parseLong` (`game/GameClient.java:816-834`, despacho en `:8578-8579`): vincula
  el objeto al personaje (efecto 987 «Lié à», `GameObject.attachToPlayer`, `:874-886`) o lo desvincula si ya lo estaba, con un
  mensaje de chat y un `OCO`. Con la forma del Flash lanzaría `NumberFormatException`.

Se implementó lo que el servidor entiende, para que se pueda probar de verdad: `out.item.link(guid)` (`Ol<guid>`),
`{ type: "obvi", action: "link", guid }`, entrada «Vincular a mi personaje» o «Desvincular del personaje» (según el
efecto 987) en el menú contextual del inventario (`InventoryPanel.tsx`) y claves i18n `inventory.action.link` y
`inventory.action.unlink`. Tests: `item.link` en `outRegistry.test.ts`, la intención en `intents/basic.test.ts` y la entrada
de menú en `InventoryPanel.test.tsx`. Queda dicho que no es el bloqueo temporal del Flash (días de bloqueo), que Demonis no
tiene. La entrada `Ol` de `docs/parity/exclusions.json` (y las de `Of`, `Os`, `Ox`, que ya estaban implementadas desde el
sprint 47) sigue en pie: las revisa T5.

### Fallos del cliente que destapó la prueba real (con su test, rojo primero)

1. **`OAKO` del obvijevan rechazado (H38).** `ITEM 9255` y el obvijevan que devuelve `Ox` llegan con los efectos 971 a 974
   pegados sin coma: `3cb#0#0#13cc#0#0#13cd#0#0#13ce#0#0#1`. Origen en el Java: la rama de 970 a 975 del bucle de
   `Stats.getMap()` no pone `isFirst` a falso (`object/GameObject.java:1152-1166`; el Flash lo traga con `split`). El parser
   estricto lo marcaba `item.effects[0]: demasiados parametros` y el objeto no entraba en la bolsa. Test primero
   (`packages/protocol/test/items/itemString.test.ts`, «splits the living-object stats...»):

   ```
   × item string table (sprint 21 T2) > splits the living-object stats that the server glues without commas
   PacketFormatError: effects[0]: demasiados parametros
   ```

   Arreglo en `parseItemEffects` (`packages/protocol/src/items/itemString.ts`, `unglueLivingStats`): se separan solo los
   segmentos que encajan por completo en `3c[a-f]#0#0#<valor>` repetido; todo lo demás sigue fallando como antes.
2. **`EK` sin id marcaba el lado propio (H60).** El servidor manda `EK<0|1>` sin id para el lado del PNJ
   (`entity/exchange/PlayerExchange.java:449-457,541-542`) y el Flash lo cuenta como lejano, igual que cualquier id que no sea
   el propio (`AS2 aks/Exchange.as:273-279`). El reducer lo ponía como propio, así que el «listo» del PNJ se encendía en la
   columna del jugador. Test primero (`packages/game-core/test/reduce/exchange.test.ts`):

   ```
   × exchange reducer > reads an EK without id as the other side, as the Flash does (sprint 53, H60)
   → expected { local: true, distant: false } to deeply equal { local: false, distant: true }
   ```

   Arreglo en `reduceExchangeReady` (`packages/game-core/src/reducers/exchange.ts`).
3. **Primer objeto del trueque no aparecía (H60).** El trueque con PNJ manda `EMKO+<guid>|<cantidad>` (dos campos) también
   para un objeto nuevo (`PlayerExchange.java:536-551`); el reducer lo tomaba por un cambio de cantidad de un objeto que no
   conocía y lo descartaba, con lo que el objeto ofrecido no se veía en la ventana. Test primero («shows the first item of an
   NPC trade...»): `expected [] to deeply equal [ [ 743596, … ] ]`. Arreglo en `reduceExchangeLocalMove`.
4. **Iconos del suelo atascados en saquito (H25).** `itemIconUrl` devuelve `null` la primera vez (pide el atlas del tipo) y
   `CellPins` no se repintaba cuando llegaba, de modo que el primer `GDO` de cada tipo se quedaba como saquito. Test primero
   (`packages/world/test/overlays.test.ts`, «repaints the ground items when the icon atlas arrives»):
   `expected [ 1234 ] to deeply equal [ 1234, 1234 ]`. Arreglo: `CellPins` recibe `subscribeIcons` (`WorldViewOptions.subscribeItemIcons`,
   que `WorldHost` conecta a `itemIconLibrary(...).subscribe`) y repinta al avisar.

### H25: captura en el navegador

`apps/web/e2e/visual/sprint53-ground.spec.ts` (réplica, sin servidor): `sprint21-character.jsonl` hasta `GDD` más
`GDO+299;289;0`, `GDO+327;311;0`, `GDO+342;421;0` (la forma de `item/drop.jsonl`) y `GDO+256;7590;1;100;100` (la de
`guild/farm.jsonl`). Captura `sprint53-ground-objects-ui-linux.png`: trigo, agua, flor de lino y abrevadero con su icono, sin
saquitos. Revisada a ojo (primera pasada con los cuatro saquitos que revelaron el fallo 4; segunda con los iconos).

### Fallos del servidor anotados (no se tocó `server/`)

- `Demonis/02-game/src/object/GameObject.java:1152-1166`: las stats 970 a 975 (y 615, `STATS_TURN`) salen pegadas sin coma
  cuando no hay efectos previos (ver el fallo 1). El cliente ya lo tolera; el arreglo limpio es poner `isFirst = false` en
  esas ramas (`server/game/src/object/GameObject.kt`, mismo bucle).
- `Demonis/02-game/src/common/SocketManager.java:2118-2123` junto a `entity/Collector.java:73-75`: `GAME_SEND_ADD_PERCO_TO_MAP`
  antepone `GM|` a un texto que ya empieza por `GM|`, y al poner un recaudador llega `GM|GM|+417;...`. El cliente lo acepta y el
  recaudador sale en el mapa (el bot lo encontró), pero el Flash partiría ese primer `GM` como una entrada vacía.
- `Demonis/02-game/src/game/GameClient.java:816-834`: `Ol` de Demonis (vincular) no es el `Ol` del Flash (bloqueo con días); ver
  arriba. No es un fallo a corregir, sí una diferencia que T5 debe tener presente al firmar `exclusions.json`.

## T3. Capturas propias (H52)

`apps/web/e2e/visual/sprint53-pregame.spec.ts` (proyecto `ui`, Chromium, `-linux`), modo réplica interactivo como
`preGame.spec.ts`. Tres escenarios nuevos en `fixtures/scenarios/` con líneas reales del login (`ui-pregame.jsonl` como base):
la última línea llega una hora más tarde para congelar la pantalla.

| Captura | Escenario | Estado |
|---|---|---|
| `sprint53-nickname-ui-linux.png` | `ui-pregame-nickname.jsonl` (`AlEr`) | `NicknameScreen` vacía, «Aceptar» desactivado |
| `sprint53-nickname-error-ui-linux.png` | `ui-pregame-nickname.jsonl` (`Pippop` y `AlEs`) | apodo rechazado: «Apodo ya usado o no permitido.» |
| `sprint53-queue-ui-linux.png` | `ui-pregame-queue.jsonl` (`Af5\|12\|40\|1\|-1`, `Af2\|...`) | «En la cola», posición 2 y la barra al 60 % |
| `sprint53-loading-ui-linux.png` | `ui-pregame-loading.jsonl` (hasta `AS38`) | `LoadingScreen` («Entrando en el mundo…»), con «Apodo: Dctest1» (H56) |

Revisadas a ojo (leí cada PNG): los textos están en español con tildes, no hay desbordes y el foco, el botón desactivado, el
error del campo y la barra de la cola se ven como en el diseño. Lecciones aplicadas: se regeneró borrando el PNG, y no
había ningún `vite preview` vivo en el 5176 al empezar cada tanda (el build se rehízo).

## Checks

- `pnpm check`: exit 0 (484 ficheros de test, 4093 tests; biome, tokens, i18n, tsc, dependency-cruiser y knip incluidos).
- `pnpm test:golden`: 7 ficheros, 16 tests en verde (incluye `sprint53.golden.test.ts`, 5 tests, y la cobertura de goldens).
- `pnpm test:ui`: catálogo de `@dc/ui` 93 de 93; Playwright 153 de 154 en la tanda completa. El fallo fue
  `sprint15.spec.ts` (`enterWorld: sesión cerrada ... game:remote` en el `resetCharacter` previo, justo tras los reinicios del
  game de las grabaciones); en solitario pasa (`1 passed`). Los cuatro tests nuevos de Playwright (tres de `sprint53-pregame` y uno de
  `sprint53-ground`) están en esa tanda en verde.
- Typecheck con `pnpm -r exec tsc --noEmit` (dentro de `pnpm check`).
- Docker parado al terminar (`docker compose stop`).

## Ficheros

Nuevos: `tools/bot/scripts/record-sprint53.ts`, `fixtures/golden/{spell/forget,exchange/collector-loot,exchange/npc-trade,item/obvi,mount/certificate}.jsonl`,
`fixtures/scenarios/ui-pregame-{nickname,queue,loading}.jsonl`, `packages/game-core/test/state/sprint53.golden.test.ts`,
`apps/web/e2e/visual/sprint53-pregame.spec.ts` y `sprint53-ground.spec.ts` con sus `-snapshots/`.

Cambiados: `packages/protocol/src/{emit/item,items/itemString,registry/outRegistry}.ts`, `packages/game-core/src/{intents/item,intents/types,reducers/exchange}.ts`,
`packages/world/src/{overlays/pins,WorldView,types}.ts`, `apps/web/src/renderer/world/WorldHost.tsx`,
`packages/ui/src/{panels/inventory/InventoryPanel.tsx,panels/inventory/slots.ts,i18n/es.json,i18n/fr.json}`, los tests
correspondientes, el snapshot del golden del protocolo, `docs/backlog.md` y `docs/TESTING.md`.

## Desviaciones y dudas abiertas

- El botín del recaudador (H22) se escribió en la BD en lugar de ganarlo en una pelea; el resto del recorrido es real.
- `Ol` se implementó como vínculo (lo que lee Demonis), no como el bloqueo temporal del Flash (solo Temporis). Si el usuario
  quiere el bloqueo con días habría que añadirlo al servidor.
- `docs/parity/exclusions.json` y `docs/parity/protocol.md` no se regeneraron: T5 decide qué entradas de H38 (`Of`, `Os`, `Ox`,
  `Ol`, `OCK`) quedan.
