# Sprint 29, T3: navegación, Autopilot y archimonstruos en el núcleo

Ejecutor: `s29_t3` (Sonnet). Estado: HECHA. Commit de la rama `worktree-agent-a6813f63f25b91ef6` (hash en la respuesta del ejecutor).

## Qué se hizo

- Protocolo: `packets/demonis/navigation.ts` con `demonis.edgeExits` (`YEM`, `game/GameClient.java:540-565`) y `demonis.archimonsters` (`YAM|` S->C,
  `feature/archimonster/ArchimonsterMarkerManager.java:34-48`); emisores `edgeQuery`, `edgeGo(dir)`, `autopilotTo(x, y)`, `autopilotCancel()` en `emit/demonis.ts`
  (el `cancelAutopilot` del sprint 14 sigue; `autopilotCancel` emite el mismo `YAC`). Casos de reemisión golden para `YEQ`, `YED` y `YAP`.
- Núcleo: `state/navigation.ts` (estado, reglas de parada, `reduceNavigation`), `intents/navigation.ts`, `selectors/navigation.ts`; `DemonisState` gana
  `edges`, `archimonsters`, `autopilot`; `moveTo` para el Autopilot al mandar `YAC` + `GA001`; el planificador (`movement/scheduler.ts`) vigila los 15 s con el
  reloj de la sesión y aplica el evento local `autopilot.idle`; `autoReplies` manda `YEQ` al terminar la carga de un mapa fuera de pelea.
- UI: `Minimap` con `onCellDoubleClick(x, y)` (solo casillas que existen y no son la actual), cableada a `autopilotTo` en `ActiveHud.tsx`; el mapa del mundo
  gana el bloque «Ir a» (coordenadas y botón «Ir»), y el doble clic, además de la marca, ofrece «Ir a x, y con el Autopilot» (prop `onAutopilotTo`, cableada en `WorldMapHost.tsx`).

## Test primero (salida en rojo)

Protocolo (`packages/protocol/test/packets/demonis/navigation.test.ts`, antes de crear `navigation.ts`):

```
FAIL |protocol| test/packets/demonis/navigation.test.ts > navigation emitters > emits YEQ, YED, YAP and YAC
TypeError: out.demonis.edgeQuery is not a function
...
Test Files  1 failed (1) / Tests  5 failed (5)
```

Núcleo (`packages/game-core/test/state/navigation.test.ts`, antes de crear los módulos):

```
FAIL |game-core| test/state/navigation.test.ts
Error: Cannot find module '../../src/selectors/navigation' imported from .../test/state/navigation.test.ts
Test Files  1 failed (1) / Tests  no tests
```

En verde después: `vitest run` de ambos ficheros, 36 tests (5 de protocolo y 31 de núcleo), con los siete nombres exactos:
`parses YEM french directions`, `drops YEM of another map`, `parses YAM negative ids and empty`, `autopilot stops on own GA001`,
`autopilot stops after 15s idle`, `sends GKK for server initiated own move`, `edgeGo refuses missing dir`.

## API exacta

Protocolo (`@dc/protocol`):

- `{ kind: "demonis.edgeExits"; mapId: number; exits: { dir: "left"|"right"|"top"|"bottom"; cell: number }[] }` (las direcciones pueden repetirse, una pareja por celda).
- `{ kind: "demonis.archimonsters"; groupIds: number[] }` (ids negativos ordenados; `YAM|` da `[]`).
- `out.demonis.edgeQuery()` = `YEQ`; `edgeGo("left"|"right"|"top"|"bottom")` = `YED|gauche|droite|haut|bas`; `autopilotTo(x, y)` = `YAP|x|y`; `autopilotCancel()` = `YAC`.
- Tipos exportados: `EdgeDir`, `EdgeExit`, `EdgeExitsPacket`, `ArchimonstersPacket`, `NavigationPacket`.

Núcleo (`@dc/game-core`):

- Estado: `state.demonis.edges: { mapId; exits: EdgeExit[] } | null`, `state.demonis.archimonsters: ReadonlySet<number>`,
  `state.demonis.autopilot: { active: boolean; target: {x,y}|null; since: number }`.
- Intenciones (`session.do`): `{ type: "edgeQuery" }`, `{ type: "edgeGo", dir }`, `{ type: "autopilotTo", x, y }`, `{ type: "autopilotCancel" }`.
  Rechazos: `phase`, `fight`, `noMap`; `edgeGo` sin esa dirección en `edges` = `notFound`; `autopilotTo` con no enteros = `invalid`, a las coordenadas actuales
  (si el lang conoce el mapa) = `current`; `autopilotCancel` sin Autopilot activo = `invalid`.
- Selectores: `selectEdgeOverlay(state): readonly {dir, cell}[]` (vacío en pelea, sin `YEM` o con `YEM` de otro mapa);
  `selectArchimonsterMarkers(state): readonly number[]` (ids de actor de grupos presentes en `actors` y marcados, de menor a mayor, vacío en pelea).
- Reglas exportadas: `AUTOPILOT_IDLE_MS` (15000), `AUTOPILOT_STOP_RULES` (todas las cadenas, un único sitio), `autopilotStopsOn(html)`.

Para T8 (superposiciones): `WorldModel.edges` = `selectEdgeOverlay(state)`; `WorldModel.markers` = `selectArchimonsterMarkers(state).map(actorId => ({ actorId, kind: "archimonster" }))`;
`edgeClick { dir }` del renderer debe llamar a `session.do({ type: "edgeGo", dir })` (varias celdas por dirección: la intención solo mira la dirección).
Para T12 (e2e): `YEQ` sale solo tras cada `GDK` fuera de pelea; el Autopilot se activa al enviar `YAP`/`YED` y se apaga con `cs` de parada, `YAC`, `GA001`, pelea o 15 s sin `GA` propio;
el `GKK<id>` de los `GA` del servidor (`GA0`, `GA1`...) lo manda solo el planificador del sprint 14.

## Desviaciones y decisiones

1. Ajustes de T1 aplicados: `YEM` conserva todas las parejas repetidas; `YEQ` automático tras cada carga (en `autoReplies`, caso `map.loaded`, solo en la transición no cargado a cargado);
   los ids de `GA` del servidor son contadores (el reducer del 14 ya acusa cualquier `GA` propio con su id, incluido el `0`; solo se añadió el test); `YAM` con ids negativos ordenados.
2. Reglas de parada por `cs`: prefijos `autopilot`, `navegacion`, `navigation` y palabras clave en español y francés (`annul`, `aucun`, `ningun`, `impossible`, `imposible`, `indisponible`, `deja`,
   `ya estas`, `invalid`, `atteinte`, `llegada`...), comparando sin etiquetas, sin tildes y en minúsculas. «Autopilot activo : n cambio(s)» y «sortie haut selectionnee» no paran.
3. «`GA001` propio»: es la línea que manda el cliente (`GA001`), no el id del servidor; lo para `moveTo` junto a `YAC` (el servidor da prioridad a la petición del jugador, `GameClient.java:6495-6500`).
4. `since` se renueva con cada `GA` propio de tipo 1 del servidor y con cada `GDM`; el planificador usa `since + 15000`.
5. Tests existentes ajustados por el `YEQ` automático (cambio intencionado, no de reglas): `reduce/map.test.ts` y `session/createSession.test.ts` esperan `YEQ` al final;
   `scenarios/enterRecords.ts` añade `YEQ` a `ENTER_SENT_PREFIXES`; `scenarios/fightRecords.ts` y `src/transport/replay.ts` no cuentan `YEQ` (no está en las grabaciones previas al 29, y la puerta del replay
   contaba envíos); `tools/bot/test/fakeDemonis.test.ts` espera 100 ms antes de cerrar el servidor falso (si no, el cierre con datos sin leer da `error` en vez de `remote`).
   Snapshots de escenarios (`bot-enter.test.ts.snap`) con los tres campos nuevos de `demonis`.
6. Snapshots golden: se regeneraron `demonis/nav-*` y `demonis/archimonster` y los 30 `YAM|` que estaban como `unknown` en otros goldens (`actor`, `fight`, `heroes`, `house`, `hud`, `item`, `mount`, `move`, `zaap`).
   Revisados con `git diff --patience`: las 60 líneas borradas son exactamente `kind: unknown` + `raw: "YAM|"`, sustituidas por `demonis.archimonsters`; `YEM` da `edgeExits` con las claves en inglés.
   No se dejaron en el `.snap` los bloques de los goldens de T2 y T6 (`quest/*`, `demonis/fouiller`, `demonis/gladia-*`): los escribe `vitest` la primera vez que se ejecuta el check y los debe commitear su tarea.
7. Captura `sprint24-worldmap-ui-linux.png` regenerada (borrada antes) y mirada: aparece el bloque «IR A» y el texto de ayuda nuevo; el resto de la ventana no cambia. Las demás capturas `sprint24-*` no incluyen esta ventana.
8. `cs` y textos del mapa del mundo: nuevas claves `panels.worldMap.autopilot*` en `es.json` (motivos de rechazo: coordenadas actuales, combate, no válidas).

## Comprobaciones

- `pnpm check` (en el árbol con la última versión): único fallo repetido en carga alta, `GameLayout > right click on player opens context menu` (timeout de 5 s), que pasa aislado;
  `ReadySection`, `ItemSlot`, `SpellsPanel`, `LoginScreen` también se vieron con timeout en la primera pasada con la máquina cargada y pasan.
  `fakeDemonis` falló por mi cambio y está corregido (7 de 7).
- Fallos que ya existían y no son de esta tarea: los 5 de `transport-golden` por falta de `fixtures/golden/login/ok.jsonl` y `bad-password.jsonl`; `coverage.golden.test.ts` por el prefijo `AlE` (no está en `pnpm check`).
- Capturas: `cd client/apps/desktop && pnpm exec electron-vite build && xvfb-run -a pnpm exec playwright test --project=ui sprint24-worldmap`: pasa tras regenerar.

## Pendiente

- T8 debe dibujar las barras y el logo; T12 el e2e contra Demonis.
- La captura de «Ir a» solo existe en Linux (`-linux`); las otras plataformas se generan cuando se trabaje en ellas.
