# Sprint 34, T1 y T2: transformación de celdas y render del modo táctico

Fecha: 29-oct-2026. Ejecutor: `s34_t12` (Sonnet). Estado: HECHO.

## Qué se hizo

- **T1, transformación pura** (`packages/world/src/tactic/tactic.ts`, exportada por `@dc/world`):
  - `tacticCells(map, subarea, colorful)`: regla exacta de `turnTactic` (`Cell.as:173-213`) sobre cada celda activa y sin objeto 2
    4561 o 4562 (`MapHandler.as:559-566`): suelo 0, pendiente 1, rotación 0; objeto 1 = `getTacticGfx(subárea, 0)` sin línea de
    visión, 10002 con `movement` 0 o 1, y `getTacticGfx(subárea, 1 | 3)` en damero (`|x| % 2 == |y| % 2` con `cellToXY`, el
    `getCaseCoordonnee` de `Pathfinding.as:245-255`); objeto 2, salvo 25, `getTacticLayerObject2` sin línea de visión, 1030 en
    trigger (con el `isTrigger` de antes del cambio, `Cell.as:175`) y 0 si no. Devuelve las celdas y una copia de las cambiadas.
  - `restoreTacticCells(cells, backup)`: salida de `MapHandler.as:568-583` (suelo, pendiente, rotación, objeto 1 y objeto 2 salvo 25).
  - `tacticGfx`, `tacticObject2` (`Constants.as:354-399`, con y sin «ColorfulTactic»), `tacticBackground` (631 y 632),
    `tacticSkipsCell` y constantes (`TACTIC_BACKGROUND`, `TACTIC_UNWALKABLE_GFX`, `TACTIC_TRIGGER_OBJECT2`, `TACTIC_KEEP_OBJECT2`...).
  - Lectura del Flash: `getTacticLayerObject2` es `"20" + subárea` con color y `0` sin él (el sprint decía «igual»).
- **T2, render** (`packages/world`):
  - `MapRenderer.setTactic(scene | null)` y `tacticDrawn()`: sin reconstruir la escena oculta fondo, rejilla, primer plano y soles
    de los mapas modernos, y suelo y objetos 1 y 2 de las celdas cambiadas; pinta un fondo plano y las baldosas (objeto 1 en
    `object1`, objeto 2 en `object2` con `object2ZIndex`). Al salir destruye lo suyo y devuelve la visibilidad de antes. El objeto 2
    original de una celda cambiada no recibe clic ni hover. Las baldosas salen de la biblioteca global también en un mapa moderno.
  - `WorldView.setTacticMode(on, colorful)`: carga las baldosas con el dueño de la escena (`sceneReady` las espera) y las aplica;
    sigue en cada escena nueva mientras haya pelea y se apaga sola al acabar la pelea. `WorldViewOptions.subareaOf` y
    `WorldViewDebug.tactic()`.
  - Ids en `assets-out/tiles/tiles.json`: existen `16660`, `16661`, `16663`, `10002` (símbolo vacío) y `1030`. Con color faltan
    las baldosas de 85 subáreas (se pintan con color plano, `TACTIC_FALLBACK_COLORS`) y el objeto 2 de 313 (no se pinta, como haría
    el Flash con un símbolo inexistente). Incarnam (440 a 450) tiene todas las baldosas; el objeto 2 falta en 440 y 446.
  - **El fondo 631 (y el 632) no existe** en las bibliotecas de suelos del retrocliente (`ground.swf` solo importa `g1.swf` y
    `g2.swf`; 631 y 632 son objetos de `o1.swf`/`o2.swf`, comprobado con `parseSwf` del pipeline): el Flash no dibuja nada. Se pinta
    `TACTIC_BACKGROUND_COLOR` (negro).
- **Núcleo**: `mapSubarea(lang, mapId)` en `game-core/src/selectors/hud.ts` (lang `maps`, `MA.m[id].sa`, el `DofusMap.subarea`
  del Flash) con su test.
- **App**: `WorldHost` pasa `subareaOf` y llama al enganche de T3 (`applyTacticMode` de `fight/tacticView.ts`) en pelea al cambiar
  `tacticStore`, `combat.colorfulTactic` o la sesión; fuera de pelea pide `setTacticMode(false, …)`. `__dcTest` gana `tactic()` y
  `setTactic(on, colorful)`. Los tres dobles de `WorldView` de los tests de la app ganan `setTacticMode`.
- **Docs**: `packages/world/README.md` §20 (y §18 actualizada), `docs/CONTRACTS.md` (C7, «Ampliaciones (sprint 34, T1 y T2)» y
  registro), `docs/decisions.md` (preguntas 3 a 6 del sprint 34), tabla de preguntas del sprint y `docs/backlog.md` (cierra la
  línea del primer plano moderno del sprint 29 y abre la del color del fondo).

## Test primero (salida en rojo)

Tests escritos con un módulo `tactic.ts` de funciones vacías (`pnpm exec vitest run packages/world/test/tactic.test.ts`):

```
   × tactic: ids del retrocliente > tacticGfx and tacticObject2 follow getTacticGfx and getTacticLayerObject2 7ms
   × tactic: transformación (sprint 34, T1) > tactic: walkable cells alternate gfx 1 and 3 in a checkerboard 1ms
   × tactic: transformación (sprint 34, T1) > tactic: no line of sight uses gfx 0 and the subarea object2 1ms
   × tactic: transformación (sprint 34, T1) > tactic: leaving restores every cell 1ms
 FAIL  ... tacticGfx and tacticObject2 follow getTacticGfx and getTacticLayerObject2
AssertionError: expected +0 to be 16660 // Object.is equality
 FAIL  ... tactic: walkable cells alternate gfx 1 and 3 in a checkerboard
AssertionError: expected 349 to be +0 // Object.is equality
 FAIL  ... tactic: no line of sight uses gfx 0 and the subarea object2
AssertionError: expected 512 to be 16660 // Object.is equality
 FAIL  ... tactic: leaving restores every cell
AssertionError: expected 0 to be greater than 200
```

Tras implementar: `✓ |world| test/tactic.test.ts (4 tests)`.

## Comandos ejecutados

| Comando | Resultado |
|---|---|
| `pnpm exec vitest run packages/world/test/tactic.test.ts packages/world/test/tacticRender.test.ts` | 4 + 3 en verde |
| `pnpm exec vitest run packages/world/test/actors/restPosition.test.ts` | 3 en verde (invariante de sprites de la prueba manual) |
| `pnpm exec vitest run packages/game-core/test/selectors/hud.test.ts` | 31 en verde (con `mapSubarea`) |
| `cd apps/desktop && xvfb-run -a pnpm exec playwright test --project=ui e2e/visual/tactic.spec.ts` | `world tactic mode` en verde (capturas nuevas, revisadas con Read) |
| `... --project=ui e2e/visual/fight.spec.ts e2e/sprint18-fight.spec.ts` | en verde |
| `... --project=ui e2e/world-host.spec.ts` | 4 fallos, **los mismos en `main`** (lo comprobé con `git stash -u`, build y la misma orden: tamaño de ventana 1024x520 frente a 1222x620 y hover); ajenos al modo táctico |
| `git merge main` | avance rápido sobre `4f548457` (T3 ya unido), sin conflictos |
| `pnpm check` (tras el merge) | verde: `Test Files 464 passed (464)`, `Tests 3750 passed (3750)` |

## Capturas

- Componente (réplica de `bot-enter-dctest1.jsonl`, mapa 10298 de Incarnam, subárea 440):
  `apps/desktop/e2e/visual/tactic.spec.ts-snapshots/world-tactic-mode-ui-linux.png` (neutras) y
  `world-tactic-mode-colorful-ui-linux.png` (de la subárea). Damero de 1666x, huecos negros en las celdas no caminables (10002),
  bloques claros en los obstáculos y el 1030 en la celda trigger; actores encima.
- En vivo contra el Docker (dctest1, Tinstastaand, Incarnam, Xvfb :91 y CDP 9336), en `sprints/reports/sprint-34/`:
  - `tactic-live-placement.png`: colocación en el mapa 10297 (subárea 450) con baldosas neutras; casillas de colocación azules y
    rojas encima de las baldosas.
  - `tactic-live-colorful.png`: turno propio con «ColorfulTactic» (14500, 14501, 14503 y 20450 en los obstáculos), alcance de
    movimiento en verde y círculos de equipo encima.
  - `tactic-live-button.png`: mapa 10295, activado desde el botón de opciones de pelea de T3 («Modo táctico» marcado).
  - `tactic-live-after-fight.png`: tras abandonar la pelea, el mapa siguiente vuelve a su decorado (`tactic().on = false`).
  En la última prueba: desmarcar y volver a marcar «Modo táctico» da `on: false, drawn: null` y luego `on: true`; abandonar la pelea
  deja `on: false, drawn: null`.

## Desviaciones y decisiones

- **Fin de pelea por `map.replaced`** (hallado en vivo): al abandonar, el `GDM` del mapa nuevo llega antes de que el modelo pierda
  la pelea y `diffWorld` no emite `fight.model` a `null` tras un `map.replaced`; el modo seguía activo en el mapa nuevo. La vista
  comprueba al construir cada escena si hay pelea y, si no, apaga el modo (el Flash lo pierde con cada mapa y lo reactiva al entrar
  en pelea, `aks/Game.as:165-168, 320-323, 566-569`). Repetido en vivo: corregido.
- **Copia de celdas propia** (pregunta 5, bajo): no se comparte con los cambios del servidor como `originalsCellsBackup`; se toma de
  las celdas vigentes al entrar, así que una celda cambiada por el servidor no pierde su estado al salir (la trampa del sprint). En
  este cliente `GDF` cambia frames en `objectFrames`, no las celdas, y la escena original solo se oculta: un `GDF` durante el modo
  táctico se ve al salir.
- **Fondo plano negro** (pregunta 3, bajo) y **subárea desconocida con las baldosas neutras** (pregunta 4, bajo).
- **Quién apaga el modo** (pregunta 6, bajo): la vista, al acabar la pelea; `WorldHost` además pide `false` fuera de pelea. Con el
  `tacticStore` de T3 (que se limpia al acabar la pelea) cada pelea empieza con el mapa normal.
- `turnTactic` deja `groundSlope = 1`: los actores siguen colocándose con las celdas reales del modelo (no se mueven medio nivel en
  las celdas con pendiente, como sí haría el Flash al recolocar sprites). Las baldosas sí van a pendiente 1.
- **Integración con T3**: el encargo dejaba la llamada a T3, pero su informe la deja «al unir s34-t12» y nadie la hacía en
  producción. La añadí en `WorldHost` (18 líneas) usando su `applyTacticMode`; también actualicé el comentario de su `tacticView.ts`.
- Al activar, el Flash quita la rejilla y al salir la redibuja en pelea o con la opción `Grid` (`Battlefield.as:146-155`): aquí se
  oculta en modo táctico y vuelve al valor de `display.showGrid`.

## Dudas abiertas

- Color real del fondo táctico en el Flash (fondo del escenario): pendiente de una captura del oráculo con Proton; anotado en
  `docs/backlog.md`.
- T3 decidió que el modo no se recuerda entre peleas, mientras la tabla del sprint daba «Sí, como ajuste por personaje» (pregunta 2).
  No lo toqué: la vista vale para las dos (si se recuerda, `WorldHost` lo vuelve a pedir al entrar en pelea).

## Para las tareas siguientes

- `WorldView.setTacticMode(on: boolean, colorful: boolean): void` (`@dc/world`). Se pide solo en pelea; la vista lo apaga sola al
  acabar la pelea, con un `showSession` sin pelea y al construir una escena sin pelea. Repetir con otro `colorful` repinta.
- `WorldViewOptions.subareaOf?: (mapId) => number | null` (la app pasa `mapSubarea(lang, mapId)` de `@dc/game-core`).
- `WorldViewDebug.tactic(): WorldTacticState` (`{ on, colorful, subarea, drawn: { cells, fallback, ids } | null }`) y, en modo de
  pruebas, `window.__dcTest.tactic()` y `window.__dcTest.setTactic(on, colorful)`.
- Puras: `tacticCells`, `restoreTacticCells`, `tacticGfx`, `tacticObject2`, `tacticBackground`, `tacticSkipsCell` y constantes
  (`@dc/world`); `TACTIC_BACKGROUND_COLOR` y `TACTIC_FALLBACK_COLORS` en `layers.ts`.
- Captura de componente: `apps/desktop/e2e/visual/tactic.spec.ts`, test `world tactic mode`.
