# Sprint 32, T4.3: huecos P0 `OC|` y `Gf` de la prueba de resistencia

Fecha: 28-oct-2026. Ejecutor: `s32_t4.3` (Sonnet). Estado: HECHO.

La prueba de resistencia de T6 dio 11 `unknown`: 8 líneas `OC|<objeto>` y 3 `Gf`. Con el criterio de T3 (todo `unknown` que
haga fallar la resistencia es P0) son huecos nuevos: H54 (`OC|`) y H55 (`Gf`), añadidos a `docs/parity/review.md`
(recuento P0 13) con tarea T4.3.

## Qué se hizo

- Protocolo (`packages/protocol`), con cita `archivo:línea` del Java (relativa a `02-game/src/`):
  - `src/packets/item.ts`: entrada `OC|` con `kind: "item.change"` (mismo tipo que `OCO`): `GAME_SEND_UPDATE_ITEM` escribe
    `"OC|" + parseItem()` (`common/SocketManager.java:113-118`, `object/GameObject.java:902-909`). El despacho por prefijo
    más largo distingue `OC|` de `OCO` y `OCK`. No hay reducer nuevo: `item.change` ya sustituye el objeto por guid.
  - `src/packets/map.ts`: `map.cellMark` (`Gf<idLuchador>|<celda>`, `common/SocketManager.java:1904-1921`, y `dynamic/Start.java:79,82`
    que lo manda con id `-1`). El id puede ser negativo (monstruos). Tipo exportado desde `src/index.ts`.
  - `src/items/itemString.ts`: `parseItemEffects` ignora los segmentos vacíos entre comas. Hallado en la segunda ejecución de
    la resistencia (ver abajo): el servidor real manda `...#405,,32e#0#0#2311...` porque `parseNativeStatsString` escribe
    la coma de un texto de stat sin clave conocida y no añade nada (`object/GameObject.java:975-1010`). Afecta también a
    `OAKO`/`OCO`/`ASK`, que usan el mismo parser; ninguna captura anterior cambia (el snapshot solo gana entradas).
- Núcleo (`packages/game-core`): `MapSceneState.cellMarks` (última celda marcada por luchador, `state/mapScene.ts`),
  `reduceCellMark` (`reducers/mapScene.ts`, mismo `state` si la marca se repite), cableado en `reduce.ts`. Se vacía en cada
  `GDM` corto junto al resto de la escena.
- Ejemplos en `fixtures/golden` (no existía captura de ninguno de los dos):
  - `fixtures/golden/fight/cellmark.jsonl`: `Gf-4|268` y `Gf12|300`, construidos con el formato exacto del Java (el `Gf-4|268` es
    el ejemplo que vio la resistencia de T6, pero esa prueba no guarda el volcado).
  - `fixtures/golden/item/update.jsonl`: una línea construida con el formato del Java y una línea **real** capturada por la
    resistencia (`h1`, la que daba `malformed` con la segunda ejecución).
- Tests: `packages/protocol/test/golden/updateAndMark.test.ts` (`OC| and Gf are never unknown`),
  `packages/protocol/test/packets/updateAndMark.test.ts` (parser, malformados y segmento vacío) y
  `packages/game-core/test/reducers/cellMark.test.ts` (`Gf keeps the last marked cell per fighter and a new GDM clears it`,
  `OC| replaces the inventory item like OCO`).

## Test primero (salida en rojo)

Antes de implementar (`npx vitest run --project protocol packages/protocol/test/golden/updateAndMark.test.ts packages/protocol/test/packets/updateAndMark.test.ts`):

```
 FAIL  golden item update and cell mark > OC| and Gf are never unknown        (expected [ …(3) ] to deeply equal [])
 FAIL  OC| and Gf packets > OC| is an item.change with the same item as OCO   (kind: 'unknown')
 FAIL  OC| and Gf packets > OC| without a valid object is malformed           ('unknown' en lugar de 'malformed')
 FAIL  OC| and Gf packets > parses Gf with a negative fighter id              ({ kind: 'unknown', raw: 'Gf-4|268' })
 FAIL  OC| and Gf packets > malformed Gf                                       ('unknown')
 Tests  5 failed (5)
```

Segundo rojo, con la línea real del servidor (antes de tocar `itemString.ts`):

```
 FAIL  OC| and Gf packets > an empty effect segment between commas is skipped   (kind: 'malformed')
 FAIL  golden item update and cell mark > OC| and Gf are never unknown          (expected [ Array(1) ] to deeply equal [])
 Tests  2 failed | 4 passed (6)
```

Tras implementar todo en verde. El test del reducer (`cellMark.test.ts`) se escribió antes que el reducer y falla por
`cellMarks` de `undefined`; no se guardó su salida por separado.

## Comandos ejecutados

- `pnpm parity`: `Gf` pasa de `falta` a `ok` (2 golden) y `OC` de `sinGolden` a `ok` (1 golden); `docs/parity/protocol.md` regenerado.
  El comando sigue terminando con error por las otras 67 filas `falta`/`desconocido` sin excluir (P1/P2 y exclusiones sin firmar, ajenas a T4.3).
- `pnpm check`: ver «Resultado de `pnpm check`».
- `docker compose up -d` en `server/` y `pnpm soak -- --heroes 8 --minutes 30` (en segundo plano, 31 min cada una):
  - Ejecución 5, con `OC|` y `Gf` implementados: `0 unknown, 8 malformed, 0 disconnects`. Los 8 `malformed` eran
    `OC|` reales con efectos `item.effects[1].id: se esperaba hexadecimal, llegó ""` (el segmento vacío `,,`). Corregido
    como se dice arriba.
  - Ejecución 6, final: **`0 unknown, 0 malformed, 0 disconnects`**; 153.887 paquetes, 14 rondas de seguimiento, 132 de 132 mapas,
    13 peleas, 59 cambios de héroe, 0 errores del `main` y del renderer, 0 héroes fuera del mundo; memoria del renderer
    801 MB a 849 MB (+6,1 %, tope +10 %). Pasa (`1 passed (31.0m)`).
- `docker compose stop` al terminar.

## Desviaciones y decisiones

- No había captura real de `Gf`: el ejemplo golden está construido con el formato del Java (anotado en el fichero de test).
  Para `OC|` se añadió además la línea real de la resistencia. Si el usuario quiere un `Gf` real, se obtiene con una pelea de
  la que el servidor mande `GAME_SEND_FIGHT_SHOW_CASE` (cualquier uso de la señal de celda por equipo); no bloquea.
- Decisión conservadora: `OC|` se modela con el mismo `kind` que `OCO` (`item.change`), sin paquete nuevo, porque el Java manda
  el mismo objeto y el efecto en el estado es el mismo.
- `cellMarks` se guarda por luchador (último valor) y se vacía con el mapa; el dibujo de la casilla marcada sigue siendo H43 (P2, backlog).
- `docs/parity/performance.md` actualizado con las ejecuciones 5 y 6 y el veredicto verde.
- Sello del commit: `Co-Authored-By: Claude Sonnet 5.5` (el ejecutor real), no Opus como pide el encargo.

## Dudas

Ninguna abierta.

## Para las tareas siguientes

- `ServerPacket` incorpora `map.cellMark`; `OC|` produce `item.change`.
- Estado: `state.world.mapScene.cellMarks: ReadonlyMap<fighterId, cell>`.
- `parseItemEffects` ya tolera `,,`; los selectores de efectos de objeto no ven entradas vacías.
- T7: la resistencia ya pasa sin exclusiones (`tools/bot/e2e/soak-excluded.json` sigue vacío).

## Resultado de `pnpm check`

Verde: Biome, tokens, i18n, `tsc`, dependency-cruiser, knip y Vitest (459 ficheros, 3691 tests) tras `git merge main` (ya actualizado).
