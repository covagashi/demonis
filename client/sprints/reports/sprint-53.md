# Informe del sprint 53: cierre de la paridad y puerta de lanzamiento

Orquestador: Opus 5.5. Ejecutores por tarea en cada sección y en los informes anexos (`sprint-53-t1.md`, `sprint-53-capturas.md`, `sprint-53-ui.md`, `sprint-53-w1.md`, `sprint-53-w2.md`).

## Resumen (orquestador, 11-nov-2026)

Estado: **HECHO** (firmado por el usuario el 11-nov-2026: «con tal de que sea funcional me da igual las diferencias»;
`test:ui` en Windows y macOS no aplica porque el juego es solo web). La VPS no llega hasta enero de 2027.

| Tarea | Estado | Dónde |
|---|---|---|
| T1. Auditoría contra el Flash | Hecha: estática (`s53_t1a`, Opus), 44 pares nuevos Flash/navegador (`s53_t1b`), revisión final (`s53_t1c`, Opus). `panels-map.json`: 140 hecho, 0 parcial, 0 falta, 45 noAplica | `sprint-53-t1.md`, `sprint-53-capturas.md`, `docs/parity/review.md` |
| Huecos nuevos de la auditoría | H73 a H85 y E6 a E14 resueltos en el mismo sprint (H75 era P0 por la línea `TB` en `unknown`) | `sprint-53-ui.md`, `sprint-53-w1.md`, `sprint-53-w2.md`, secciones H73 y H75 de abajo |
| T2. Pruebas reales | Hecha: H04, H22, H38 (con `Ol`), H60, H67 y H25 | sección T2 |
| T3. Capturas propias (H52) | Hecha | sección T3 |
| T4. Caídas de caso del servidor | Hecha en dos pasadas: 2 caídas mal convertidas (`fallthrough.py`, 551 `switch`) y 8 ramas `when` con etiquetas fusionadas que en el Java no compartían cuerpo (`etiquetas.py`, 310 ramas), entre ellas `changeClasse` (devolvía un punto de hechizo de más por cada hechizo de nivel 1), `'I', 'H'` y `'R', 'W'` | `docs/server-issues.md` |
| T5. Firma | `exclusions.json` solo con lo que el servidor no manda (79 filas, cada una con su cita; fuera `GA034`, `Apc`, `Apk` y los objetos vivos; dentro `AC`, `Em` y `r` con su motivo). `pnpm parity`: 433 filas, 354 ok, 0 sinGolden, 0 falta, 79 excluido, 0 desconocido. Goldens reales de 46 paquetes que no tenían. `test:ui` en Linux (abajo). Windows: el PC no responde por SSH (`No route to host`, 11-nov); macOS: a mano según `docs/qa-release.md` | secciones «Goldens de la T5» y «Fallos de las capturas de la T5» |

Además, el minimapa pinta las banderas de los miembros del grupo del `IH` (`MiniMap.as:176-183`), que
faltaba (test `Minimap: group member flag from IH carries the member name`, rojo primero:
`Unable to find an element with the title: Dcdos en 5, -19`).

### Checks finales

- `pnpm check`: 494 ficheros, 4226 tests en verde.
- `pnpm test:golden`: 9 ficheros, 54 tests en verde.
- `cd server && ./gradlew build detekt`: `BUILD SUCCESSFUL` tras la segunda pasada de la T4.
- `pnpm parity`: 0 falta, 0 desconocido, 0 sinGolden.
- `pnpm test:ui` (Linux, Chromium, con el Docker reconstruido): catálogo 95 de 95 y Playwright 171 de 172; la que falló, `sprint48: bank craft`, cambió a propósito por E7 (solo las recetas que caben en las casillas a nivel 3), se regeneró tras mirar las dos imágenes y pasa (4 de 4 en su spec).
- Backlog: ningún H abierto (H01 a H85 cerrados; H45 no aplica).

### Para el usuario

1. Firma de la interfaz completa para abrir la publicación (sprint 43, VPS aún sin contratar).
2. `test:ui` en Windows (encender el PC o `ssh windows`) y la pasada a mano de macOS (`docs/qa-release.md`).
3. Diseño que se dejó como la maqueta aprobada (lista en `sprint-53-t1.md`, «`diseño` que conviene enseñar al
   usuario», puntos 1, 2, 3, 5 y 7): sin ilustraciones en documentos y bienvenida, «Cerrar» y «Genial» en la
   ventana de nivel, la ilustración de la clase tapa texto en la creación, solo el mapa del mundo esquemático
   (el Flash de Demonis deja elegir clásico o moderno) y listas en vez de cuadrículas en mercante, alimentar y
   apariencia. Los puntos 4 y 6 se cambiaron para seguir al Flash.
4. Las cinemáticas 3 y 4 (teleférico) también van a pantalla completa con las franjas del vídeo; si se prefiere
   solo la 8, es una línea (decisión 53-4).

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

## H75. `TB`: bienvenida tras crear personaje (P0 la línea, P2 la ventana)

**Qué hace el Flash** (`AS2/aks/DataProcessor.as:1145-1146`, `AS2/aks/Tutorial.as:43-54`): al recibir `TB` para todos los
sonidos, reproduce la cinemática `clips/cinematics/8.swf` (hasta 120 s), abre `AskGameBegin` (`AskGameBegin.as:31-48`: título,
subtítulo y tres párrafos, `POPUP_GAME_BEGINNING_*` del lang) y pone la música 129 (Incarnam). El Java la manda al crear el
personaje (`client/Player.java:756`, `common/SocketManager.java:2677-2679`) y en la acción -11 (`other/Action.java:168-171`).

**Test primero** (parser y emisor, antes de implementar; `pnpm --filter @dc/protocol exec vitest run test/packets/sprint52.test.ts`):

```
 × sprint 53: bienvenida tras crear personaje (H75) > parses TB (common/SocketManager.java:2677-2679)
   → expected { kind: 'unknown', raw: 'TB' } to deeply equal { kind: 'tutorial.gameBegin' }
 × sprint 53: bienvenida tras crear personaje (H75) > emits GA034<id> (dofus/aks/GameActions.as:21-25)
   → out.basic.signQuest is not a function
 Tests  2 failed | 5 passed (7)
```

Tras implementar: `Tests 9 passed (9)` (con `outRegistry.test.ts`).

**Prueba real** (`record-sprint53.ts begin`): `dctest8` entra, crea `Dcnuevo` (clase 1) y lo borra al acabar (`AD<id>|x`, nivel 1).
El game del Docker se reconstruyó con `docker compose up -d --build` antes de grabar. Captura
`fixtures/golden/tutorial/game-begin.jsonl` (11 líneas, 10 `in`): `AADcnuevo|1|0|-1|-1|-1`, `TB`, los siete `OAKO` del equipo
inicial, `AAK` y `ALK`. El servidor manda `TB` **antes** de `AAK`, o sea con la sesión aún en la elección de personaje: el
reducer lo acepta en cualquier fase y la cinemática se ve encima de esa pantalla (como el Flash, que la encola). Comprobado en la
BD: `Dcnuevo` ya no existe, no quedan objetos con id mayor que el máximo de la foto y `restoreWorld` devolvió a Dcuno y Dcdos.

**Implementación**

- Protocolo: `TB` en `packages/protocol/src/packets/basic.ts` (`tutorial.gameBegin`, con la cita del Java), fila en
  `docs/parity/protocol.md` (`ok`, 1 golden) y en `docs/parity/server-packets.json` (que sale de `tools/bot/scripts/parity/catalog.ts`;
  la fila se añadió allí y se regeneró con `pnpm parity`).
- game-core: `world.gameBegin` (`"cinematic" | "welcome" | null`) y `reducers/gameBegin.ts` (`TB` pone `gameBegin: "cinematic"` y
  `cinematic: { id: 8 }`). `cinematicEnd` pasa a `"welcome"` si la cinemática era la de `TB`; intención nueva `gameBeginOk` (cierra,
  no manda nada). Constantes `INTRO_CINEMATIC_ID` (8), `INTRO_CINEMATIC_MAX_LEN` (120) y `NOOB_AREA_MUSIC_ID` (129).
- Cinemática: la 8 entra en la etapa `cinematics` (`SERVER_CINEMATICS = [3, 4, 8]`) y se ejecutó `pnpm pipeline cinematics`:
  `assets-out/cinematics/8.mp4`, 3309 fotogramas a 20 fps (165 s, 742 x 560, 2,8 MB). Se miraron dos fotogramas (20 s y 100 s): ilustraciones
  con los subtítulos en francés que lleva el propio SWF, igual que en el Flash (no hay variante en español de la 8). Sin sonido, como la 3 y la 4
  (ffdec solo saca los fotogramas). `CinematicOverlay` recibe `maxSeconds` y `CinematicHost` pasa 120 para la 8: el `Sequencer` del
  Flash da la cinemática por terminada a los 120 s y sigue (el vídeo dura más).
- Ventana: `packages/ui/src/panels/gameBegin/GameBeginWindow` y `apps/web/src/renderer/panels/GameBeginHost.tsx` (textos de `lang.json`,
  `POPUP_GAME_BEGINNING_TITLE`, `SUBTITLE`, `PARAGRAPH1` a `3` y `OK`; respaldo en `gameBegin.*` de i18n), montada tras `CinematicHost`.
- Música: `audio/bridge.ts` pide la 129 mientras `gameBegin === "welcome"` (el Flash la pone justo al abrir la ventana,
  `Tutorial.as:53`). Es la de Incarnam (`music/loc_incarnam.mp3`), la misma que ya tocaba el mapa de salida.
- No se hizo: el consejo `TIP_START_POPUP` que el Flash muestra al aceptar (`AskGameBegin.as:44`); el cliente no tiene `TipsManager`.

**Tests**: parser y emisor (`packages/protocol/test/packets/sprint52.test.ts`, `outRegistry.test.ts`, caso de reemisión
`out.basic.signQuest`); reducer e intenciones (`packages/game-core/test/state/sprint53-begin.test.ts`, 4 tests); golden
(`sprint53-begin.golden.test.ts`, 2 tests: reproduce la captura real desde la elección de personaje); componentes
(`packages/ui/test/panels/GameBeginWindow.test.tsx`: ventana, enlace de pergamino y tope de 120 s con reloj falso);
`pipeline-rc` actualizado (`cinematics.rc.test.ts`: tres vídeos, la 8 con 3309 fotogramas).

**Captura**: `apps/web/e2e/visual/sprint53-begin.spec.ts` (`sprint53-game-begin-ui-linux.png`): `TB` en modo réplica, el vídeo
visible, se salta con la confirmación de `LEAVE_CINEMATIC` y sale la ventana sobre Incarnam con los tres párrafos en español y el botón
«Ok» (así lo llama el lang). Leí el PNG: textos con tildes, sin desbordes, ventana centrada sobre el mapa.

## H73. `GA034`: enlaces «Ponerse en busca de…» de los pergaminos (P1)

**Qué hace el Flash** (`DocumentParchment.as:83-93`): `asfunction:onHref,34|<misión>` llama a `sendActions(34, [<misión>])`
(`GA034<misión>`, `GameActions.as:21-25`) y a `Documents.leave()` (`dV`). El servidor da la misión (`GameClient.java:6548-6549`,
`6880-6887`; Kotlin `game/handler/GamePackets.kt:235-237` y `510-518`). Son 12 pergaminos del catálogo (documentos 61, 63, 64, 67,
68, 69, 70, 93, 94, 96, 98 y 100); el libro 145 también lleva el enlace, pero el Flash solo lo trata en `DocumentParchment`, así que
en los libros sigue siendo texto.

**Implementación**: emisor `out.basic.signQuest(id)` (`GA034<id>`, `OUT_REGISTRY` `basic.signQuest`); intención `acceptDocumentQuest`
(manda `GA034<id>` y `dV`, cierra el documento; rechaza sin documento abierto o con un id no válido); `DocumentPage` pinta ese `<a>` como
botón (`.link`) solo si recibe `onQuestLink`, y `DocumentWindow` se lo da solo cuando `doc.type === "parchment"`; `DocumentHost` lo cablea.

**Prueba real** (`record-sprint53.ts signquest`, contra el Docker reconstruido): `GA03429` (misión 29, Noai, documento 61) responde
`Im054;29` y el PNJ de la misión (`GM|+364...`), más un `YEM|10298|gauche:392` del propio Demonis; `dV` se repite como eco; la segunda
vez contesta `cs<font ...>Ya has aprendido la misión.</font>`; `GA034999999` (misión que no existe) no contesta. Captura
`fixtures/golden/document/sign-quest.jsonl` (11 líneas, 6 `in`). `restoreWorld` devolvió a Dcuno a su estado y borró lo añadido.
La fila `GA034` de `protocol.md` pasa a tener emisor y 3 goldens pero sigue `excluido`: la entrada de `exclusions.json` («El loader no manda
la acción 34») ya no es cierta y hay que quitarla (lo hace el orquestador).

**Tests**: emisor (`sprint52.test.ts`, `outRegistry.test.ts`, caso de reemisión `GA034<id>`), intención (`sprint53-begin.test.ts`),
golden real (`sprint53-begin.golden.test.ts`: envía `GA03429` y `dV` como la captura y reduce las respuestas reales), componente
(`GameBeginWindow.test.tsx`: botón en pergamino que llama a `onQuestLink(29)`, enlace ajeno aplanado, libro sin botón).
Captura `sprint53-parchment-quest-ui-linux.png` (el pergamino 61 con «Ir en busca de Noai» subrayado en naranja; el foco inicial cae en
el enlace y por eso lleva el aro de foco).

## Checks de H73 y H75

- `pnpm check`: biome (sin errores, 45 avisos de siempre), tokens, i18n, tsc, dependency-cruiser y knip en verde; `vitest` 486 ficheros, 4111 tests
  en verde (con `--maxWorkers=6`; con los workers por defecto y la máquina a carga 30 por otra tarea en paralelo fallaron 81 tests por
  `Test timed out in 5000ms`, que pasan al repetir; el único fallo real fue `bridge.test.ts` con su estado de mentira sin `world`, ya
  arreglado).
- `pnpm test:golden`: 8 ficheros, 18 tests en verde (con los 2 nuevos de `sprint53-begin.golden.test.ts`); los snapshots de
  `bot-enter` ganan `gameBegin: null` y el del golden del protocolo las dos capturas nuevas.
- `pnpm test:ui -- sprint53-begin`: catálogo de `@dc/ui` y 2 de 2 en Playwright.
- `cinematics.rc.test.ts` (`pipeline-rc`) actualizado pero **no verificado**: dos intentos se quedaron sin salida (el primero agotó el `beforeAll` de 5 min, el segundo, con 15 min, quedó parado sin ffdec ni ffmpeg en marcha). La etapa en sí sí corrió a mano (`pnpm pipeline cinematics`, 3 vídeos, index con 3, 4 y 8 y 3309 fotogramas de 742 x 560), que es lo que el test comprueba. Queda como deuda revisar por qué el test se cuelga.
- Typecheck con `pnpm -r exec tsc --noEmit`, nunca `tsc -b`.
- Docker parado al terminar (`docker compose stop`).

## Ficheros de H73 y H75

Nuevos: `packages/game-core/src/reducers/gameBegin.ts`, `packages/ui/src/panels/gameBegin/` (ventana, CSS e índice),
`apps/web/src/renderer/panels/GameBeginHost.tsx`, `fixtures/golden/{tutorial/game-begin,document/sign-quest}.jsonl`,
`packages/game-core/test/state/sprint53-begin{,.golden}.test.ts`, `packages/ui/test/panels/GameBeginWindow.test.tsx`,
`apps/web/e2e/visual/sprint53-begin.spec.ts` con sus dos PNG `-linux`.

Cambiados: `packages/protocol/src/{packets/basic,emit/basic,registry/outRegistry}.ts` y sus tests (`sprint52.test.ts`,
`outRegistry.test.ts`, `golden/emit-cases.ts`, snapshot del golden), `packages/game-core/src/{state/world,reduce,index,intents/{basic,minor,types,index}}.ts`,
`packages/ui/src/{index.ts,hud/CinematicOverlay/CinematicOverlay.tsx,panels/document/DocumentWindow.{tsx,module.css},i18n/{es,fr}.json}`,
`apps/web/src/renderer/{main.tsx,audio/bridge.ts,panels/{CinematicHost,DocumentHost}.tsx}` y `apps/web/test/audio/bridge.test.ts`,
`tools/pipeline/src/data/cinematics.ts` y su test `rc`, `tools/bot/scripts/{record-sprint53.ts,parity/catalog.ts}`, los snapshots de `bot-enter`,
`docs/parity/{protocol.md,server-packets.json}` y `docs/backlog.md`. `assets-out/cinematics/8.mp4` e `index.json` (fuera de git).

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

## Goldens de la T5 (regla 9)

Grabados con `tools/bot/scripts/record-sprint53-gold.ts [paso ...]` contra el Docker de `server/` (pasos `charpick`, `fight`,
`stats`, `marriage`, `store`, `misc`, `admin`, `guildtab`, `ghost`, `sign`, `gde`, `sla`, `collector`; `ac` no produce captura).
Test: `packages/game-core/test/state/sprint53-gold.golden.test.ts` (36 pruebas: prefijos de cada captura, `kind` de cada línea
entrante, emisores del cliente). `pnpm parity`: de 48 filas `sinGolden` a 2 (`AC` y `Em`, justificadas abajo). Cada paso devuelve el mundo
(`restoreWorld` más las columnas `class`, `sexe`, `gfx`, `wife`, `seeSeller`..., los puntos de cuenta y los regalos).

| Prefijo | Captura (`fixtures/golden/`) | Recorrido |
| --- | --- | --- |
| `HS` (dos sentidos), `ALf`, `r` (`rpong`), `AG`, `AR` | `account/charpick` | En el mundo `HS`; de vuelta en la lista `ALf`, `rpong1` (el servidor lo ignora, nunca manda `rping`: `GameHandler.java:129-139` comentado), regalo (289) con `AG289\|<id>` y `AR<id>`. |
| `GA902`, `GA901`, `fN`, `fP`, `fH`, `fS`, `Go`, `fL`, `fD` (dos sentidos), `Gm`, `GR`, `GA303`, `GDZ`, `GDC` | `fight/duel-options` | Duelo Dcuno contra Dcdos con Dctres de espectador: reto rechazado y aceptado, las cuatro opciones dos veces, `fL`/`fD` desde Dctres, `Gm<id>;<celda>`, `GR1/0/1`, arco (88) con `GA303`, glifo 17 (`GDZ+`/`GDC` al lanzarlo y `GDZ-`/`GDC` al expirar a los tres turnos). `fP` no provoca `Go` (solo en grupo). |
| `AN`, `Apk`, `Apc`, `SD`, `OAEL`, `OdE` | `char/progress` | Dctres: `LEVEL 31` (`AN31`), reiniciar características con y sin pergaminos, `SB141`/`SD141`, equipar un casco de nivel 40 con nivel 31 (`OAEL`), `Odx\|1` (guid ilegible, `OdE`; el cliente no lo manda: es la excepción del servidor, `GameClient.kt:1657`). |
| `SB` | `item/class-set` | Dcuno equipa y quita el casco 8619 (panoplia de clase 81): `SB287;145;25`... y los mismos a 0. |
| `GA618`, `GA619`, `FS`, `FJ` | `friends/marriage` | Dcdos pasa a mujer (BD). Dcuno en la 282 y Dcdos en la 297: aceptar y rechazar, aceptar y aceptar, `FL` (`FS<pareja>`), `FJS`, `FJC+`, `FJC-`. |
| `Eq` (dos sentidos), `EQ` | `exchange/merchant-mode` | Dcdos: `ER6\|<id>`, `EMO+`, `EV`, `Eq` (`Eq1\|1\|2`), `EQ` (el servidor lo expulsa y queda de mercante hasta la restauración). |
| `YHQE1` | `heroes/enable` | `YHQE1` tras entrar. |
| `hV` | `house/close-dialog` | Casa 68: `GA500309;97` (`hCK`) y `hV` sin comprar. |
| `Rs` | `mount/sell-park` | `Rs500000` en el cercado público 8743: `Rv` y `Im194` (cercado sin dueño). |
| `BA`, `BAT2` | `basic/admin-console` | `PANEL_ADMIN` y `MAPA_PARAMETROS 777` (mismo valor que tenía el mapa): `BAT2\|0\|\|...`. La consola entera (el volcado normal la quita; opción `keepAdmin` en `sprint20-lib.ts`). Se quita la línea `ÑP777\|...` (sin parser). |
| `gU` | `guild/open-tab` | Con el game parado se añade la acción 19 a la respuesta 203 de Rish Claymore (mapa 753, `npc_reponses_actions`) y se borra al acabar: `DC-1`, `DR100\|203`, `gUT`. Ningún objeto ni PNJ de la BD de pruebas la da (`objectsactions` tipo 19/26 es otra cosa). |
| `GF` | `basic/free-soul` | `GF` de un personaje vivo (`GamePackets.kt:104`, `setGhost`): lo manda a su cementerio (`AR3K`, mapa 10342). |
| `dCK` | `document/sign-open` | Mapa 7411, `moveTo` a la celda 230 (cartel 1531): `dCK139_0612131303`. |
| `GDE` | `mount/park-move` | Cercado 8743: certificado 7811 al establo, al cercado (`Rp`), gesto `eU3`: `GDE\|603;4` (`Mount.moveMounts`). Se saca y se libera. |
| `SLA` | `fight/cooldown-list` | `.groupe`, `.maitre` y `.oneWindows`; pelea contra tres larvas con Dcdos de esclavo: Dcuno juega su turno con su socket (`GA300144;<celda>`), y al empezar el turno siguiente de Dcdos llega `SLA39,144,82,6` (y 5). |
| H84 `gH`, `gF` | `guild/collector-place` | Gremio 2 subido con el game parado (como en `loot`): `gIT`, `placeCollector` (`gH`, `GM` del recaudador, `gITM+1`, `gTS`) y `removeCollector` (`gF-10000`, `GM\|--10000`, `gTR`); el gremio y los recaudadores se devuelven. |

### Dos que no tienen captura

- `AC` (S→C): `wL<clase>` (único origen, `PanelPackets.kt:112-158` / `GameClient.java:710-751`; el cliente no tiene emisor) cobra los puntos
  de la cuenta y cambia la clase en la BD, pero el servidor **no contesta nada** al bot (ni el `AC`, ni el mensaje «Te quedan...» que manda
  antes, ni `bV`): se pierden las respuestas de ese paquete (la clase sí cambia). Parece que `changeClasse` (`PlayerLook.kt:122-200`,
  Java `Player.java:7658-7703`) falla o cierra la conexión antes de vaciar el búfer. Sin traza en el log del game (los paquetes de Dctres no
  se registran). Como `wL` tampoco lo emite el cliente, propongo moverla a `exclusions.json` con ese motivo o, mejor, arreglarlo en el servidor (no tocado).
- `Em` (fila desnuda): todos los `Em*` del servidor son `EmK...` (`GAME_SEND_Em_PACKET` solo se llama con `"KO+..."`, `JobAction.kt:479,573`)
  y esas líneas ya están en la fila `EmK` (44 goldens). Propongo moverla a `exclusions.json`: «fila redundante, cubierta por `EmK`».

### Otras notas

- `r` (`rpong`): el servidor no manda nunca `rping`, así que el cliente no lo emite; la captura es un envío forzado. Si se prefiere, mover a `exclusions.json`.
- `GM\|GM\|+386;3;0;-10000;...` (recaudador recién puesto) y `IH` de `free-soul` llegan malformados al parser (`GM.lp`, `IH`): el primero parece un prefijo
  duplicado del servidor (a revisar en `SocketManager.kt`), el segundo es el `IH` de un solo par; no afectan a `pnpm parity` ni a los tests.
- El Docker lo compartió otro proceso en un momento (el game se reinició sin que lo hiciera este script); ninguna captura se vio afectada.
- `tools/bot/scripts/sprint20-lib.ts`: `dump` acepta `keepAdmin`.

### Checks de la T5

- `pnpm parity`: 433 filas, 355 ok, 2 `sinGolden` (`AC`, `Em`), 76 excluido, 0 falta, 0 desconocido.
- `pnpm test:golden`: 9 ficheros, 54 pruebas en verde.
- `pnpm -r exec tsc --noEmit`: un error preexistente fuera de mis ficheros (`tools/bot/scripts/parity/hold-fight.ts:31`).
- `pnpm check`: rojo por 2 errores de Biome preexistentes en ficheros ajenos (`packages/game-core/test/interactive/*`, `apps/web/...`); mis ficheros pasan `biome check`.

## Fallos de las capturas de la T5

`pnpm check` fallaba en `packages/protocol/test/golden/golden.test.ts` («in lines parse without malformed») con dos capturas nuevas. Los dos tests se pusieron primero en rojo (`party.test.ts` de protocolo y de `game-core`, y la propia suite golden).

### 1. `basic/free-soul.jsonl`: `IH` de los fénix del fantasma

- Causa: `IH` tiene dos formas en el Java. La del grupo (`common/SocketManager.java:2373-2377`, entradas `x;y;mapa;2;id;nombre`) y la del fantasma: `client/Player.java:6311` manda `"IH" + Constant.ALL_PHOENIX` (`kernel/Constant.java:28`, 14 entradas `x;y`) al morir, y `client/Player.java:6328` manda `IH` vacío al revivir.
- Flash: ambas llegan a `Infos.onInfoCoordinatespHighlight` (`dofus/aks/Infos.as:55-90`), que guarda `{x, y, mapID, type, playerID, playerName}` en `Basics.aks_infos_highlightCoords` (se reemplaza la lista entera) y llama a `MapExplorer.multipleSelect`. Con solo `x;y`, `type` queda `NaN`, cae en `default` y pinta la bandera `FLAG_MAP_OTHERS` (rojo, igual que `FLAG_MAP_PHOENIX`) sin etiqueta. El grupo es `type` 2: bandera azul con `x,y (nombre)`.
- Parser (`packages/protocol/src/packets/party.ts`): si todas las entradas tienen 2 campos devuelve `info.phoenix { flags: {x, y}[] }`; si no, exige 6 como antes (una mezcla sigue siendo `malformed`). La entrada de `PARTY_ENTRIES` declara `also: ["info.phoenix"]` y cita los dos orígenes Java.
- Estado (`game-core`): nuevo `SessionState.highlights?: MapHighlight[]` (`phoenix` o `group` con etiqueta), fuera de `party` porque el fantasma no tiene grupo. Cualquier `IH` reemplaza la lista; `IH` vacío la deja en `[]`. `party.locations` se mantiene como estaba.
- Mapa del mundo: `WorldMapView.flags` (`selectWorldMapView`), banderas rojas (fénix) y azules (grupo) en `drawWorldMap` y etiqueta `x,y (nombre)` al pasar el ratón (`worldmap-flag`); `WorldMapHost` recalcula la vista al cambiar `highlights`. Los colores son `FLAG_MAP_PHOENIX` 0xFF0000 y `FLAG_MAP_GROUP` 0x006699 (`dofus/Constants.as:190-191`).
- No hecho: las banderas del minimapa del banner (`Basics.aks_infos_highlightCoords_clear` y `updateFlags` en el Flash). El minimapa del cliente solo pinta la bandera única de `flagStore`.

### 2. `fight/duel-options.jsonl`: `GM|+414;1;0;39;Dcdos;8;80^100;0;0,0,0,69;...`

- No es un bug del servidor ni un formato nuevo: es el `GM` de mapa de un jugador fuera de pelea (`client/Player.java:2642-2709`, `parseToGM`): tras el sexo va `alineación,0,grado,nivel+id` (`0,0,0,69` = nivel 30 + id 39), sin campo de nivel suelto. `ctx.fighting` lo leía con el formato de pelea (`Fighter.java:1716-1754`), que sí tiene el nivel en el campo 8.
- Causa real: el harness de golden (`packages/protocol/test/golden/harness.ts`, `parseInLines`) llevaba `fighting` y `exchangeType` globales para todo el fichero, pero la captura mezcla sesiones (`s`: h1, h2, h3). Dctres (h3) es espectador en el mapa, no está en la pelea, pero heredaba el `fighting = true` del `GJK` de h2.
- Arreglo: el harness lleva `fighting` y `exchangeType` por sesión (`s`). El parser del cliente no cambia.
- Efecto en otra captura, `guild/collector-defense.jsonl`: con el estado por sesión sale a la luz que el servidor manda a Dcdos (defensor, aún en pelea en su sesión) el `GM` de mapa antes de su `GV` (líneas 67 y 68 de la captura). La sesión real también descartaría esa línea y el `GM` se repite tras el `GDM`. Se firma en `KNOWN_MALFORMED` como la de `fight/rejoin.jsonl`. Su instantánea cambia en una sola entrada (de `actor.list` a `malformed`).
- Posible desorden del servidor, solo informativo: el `GM` de mapa llega antes del `GV` al salir de la pelea (`fight/Fight.java`, envíos de `GAME_SEND_GV_PACKET` en `:1633-1876` y `:4948`; Kotlin equivalente en `server/game/src`). No bloquea nada.

### Checks

- Rojo inicial: `vitest party.test.ts` (protocolo: `IH[0]: se esperaban 6 campos`; game-core: `highlights` indefinido) y `golden.test.ts` (`GM.level[8]`, `IH[0]`).
- `pnpm check`: salida 0 (494 ficheros, 4225 pruebas). `pnpm test:golden`: 9 ficheros, 54 pruebas en verde. `pnpm -r exec tsc --noEmit`: limpio.
- Instantáneas: `golden.test.ts.snap` regenerada y revisada (`free-soul`, `duel-options`, `collector-defense`); las de `packages/game-core/test/scenarios` no cambian (no hay `IH` en sus capturas).

### Ficheros

- Protocolo: `packages/protocol/src/packets/party.ts`, `src/index.ts`, `test/packets/party.test.ts`, `test/golden/harness.ts`, `test/golden/__snapshots__/golden.test.ts.snap`.
- `game-core`: `src/state/types.ts`, `src/reducers/party.ts`, `src/reduce.ts`, `src/selectors/worldMap.ts`, `src/index.ts`, `test/state/party.test.ts`, `test/selectors/worldMap.test.ts`.
- UI: `packages/ui/src/panels/worldMap/draw.ts`, `WorldMapWindow.tsx`, `test/panels/WorldMapWindow.test.tsx`; `apps/web/src/renderer/panels/WorldMapHost.tsx`.
