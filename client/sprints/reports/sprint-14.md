HECHO

# Sprint 14: movimiento, interacción con el mapa y cambio de mapa

Estado: **HECHO** (21-oct-2026). Hechas T1 a T6 y la revisión final (una ronda de corrección); los cinco criterios de aceptación pasan (el de `pnpm dev -- --replay` se comprueba con las capturas del escenario).

**Dependencias.** 11, 12 y 13 están en `PARCIAL` solo por la comparación con el cliente Flash
(capturas de mapas y paridad de caminos grabada con el Flash). El usuario aceptó empezar así el
21-oct-2026, como en el sprint 15. La paridad de caminos con el Flash queda pendiente para cuando
haya capturas.

| Tarea | Ejecutor | Rama y commit | Estado |
|---|---|---|---|
| T1 protocolo de acciones de juego | `s14_t1` (Sonnet 5.5) | worktree, `18b5863` (merge `bb5090f`) | HECHO (golden `move/walk.jsonl` en T6) |
| T2 aritmética del movimiento | `s14_t2` (Sonnet 5.5) | worktree, `06f684b` | HECHO |
| T3 máquina de movimiento y `GKK` | `s14_t3` (Sonnet 5.5); revisión `s14_t3-review` (Opus 5.5) | `main`, `b523b7c` y arreglo de la revisión | HECHO |
| T4 objetos interactivos, grupos y salidas | `s14_t4` (Sonnet 5.5) | `main`, `9a4a767` | HECHO |
| T5 movimiento en pantalla y menú | `s14_t5` (Sonnet 5.5) | `main`, `7e3ecce` | HECHO |
| T6 e2e contra Demonis | `s14_t6` (Sonnet 5.5) | worktree, `028754a` (merge `1a5899b`) | HECHO |
| Revisión final | `s14_final` (Opus 5.5); ronda 1 `s14_r1` (Sonnet 5.5) | `main`, `9772a52` | HECHO |

## T1: protocolo de acciones de juego (HECHO)

- Parser `move.action` (`packages/protocol/src/packets/move.ts`, entrada única `GA`; `GAS`/`GAF` del
  sprint 17 ganarán por prefijo más largo) y emisores en `emit/move.ts` y `emit/demonis.ts` (no
  `out/`: esa ruta la excluyen `.gitignore`, Biome y dependency-cruiser).
- Tests en `packages/protocol/test/packets/move.test.ts` (convención del paquete): los 6 nombrados más
  `flags a malformed GA`.
- Snapshots de golden cambiados a propósito: en `actor/enter.jsonl` y `actor/change.jsonl` la línea
  `GA;2;38;` pasa de `unknown` a `move.action` (`gaId null`, `type 2`, `actorId 38`, `params ""`).
- Líneas Java comprobadas en la 1.8.102 (las del sprint están desplazadas unas 60 en `GameClient.java`):
  `YAC` 410-426, `YAM` 428-449, `sendActions` 6486 (rama `GA001` 6513), `GA500` 6942, `GK` 6435-6437,
  `GKK`/`GKE` 7368-7493; `SocketManager.java` difusión 1840-1850, `GA;0` 1052-1075, `GA;2` 1407-1410.
- `fixtures/golden/move/walk.jsonl` no existía (el sprint 01 no llegó a grabarlo): se graba en T6
  contra el Docker; el paso 4 de T1 queda para entonces.

## T2: aritmética del movimiento (HECHO)

Test primero: `vitest run packages/game-core/test/rules/movement.test.ts` dio 9 de 9 en rojo
(`movementTimeline is not a function`) y tras implementar 9 de 9 en verde. Todos los pasos de
«Casos numéricos» y los dos sintéticos (545.71 y 534.60 ms) salen dentro de ±0.01 ms. Algunos totales
de la tabla difieren en 0.01 porque el documento suma pasos ya redondeados (495.675 × 2 = 991.35 y la
tabla pone 991.34): el test no cambia lo esperado y usa `0.01 + 0.005 × pasos` en los totales.
Un camino sin pasos da `positionAt` `{0,0}`: el llamador (T5) usa la celda del actor.

## T3: máquina de movimiento y `GKK` en segundo plano (HECHO)

Ficheros: `packages/game-core/src/movement/{reducer,local,scheduler,selectors}.ts`, `src/intents/move.ts`
(`moveTo`), tests en `test/movement/{movement.test.ts,harness.ts}`; `reduce.ts` enruta `move.action` y
`basic.noop`; `docs/CONTRACTS.md` lleva las ampliaciones de C3 y C4 en su registro.

- Test primero: 17 de 17 en rojo con `reduceLocal` vacío; 17 de 17 en verde (los 15 nombrados, más
  `move: empty path sends nothing but succeeds` y `move: reduceLocal is pure and ignores a timeout out of
  transmitting`).
- Programador: `createMoveScheduler({ clock, send, apply })` con `sync(state)` y `dispose()`. Lo crea
  `createSession` con el `Clock` y el transporte de la sesión; reconcilia un temporizador por ack (clave
  `kind:gaId:dueAt`) y otro de 5 s mientras se transmite. No importa `@dc/world` ni mira si la sesión es
  la activa. No había eventos locales en el sprint 04: `LocalEvent` y `reduceLocal` nacen aquí.
- Decisiones: `Session.do` aplica estado y efectos también en un rechazo (un clic `tooFast` ya envió
  `GKE` y `YAC`); `move.cancelled` deja `idle` con `lastResult "ok"`; el recorte por `GKE` conserva el
  paso que llega a la celda cortada (el Flash para al final del paso); `dueAt = now + ceil(totalMs)`;
  tipo 1 sin rejilla da ack inmediato y un camino inválido es un movimiento nulo.

**Revisión OPUS** (`s14_t3-review`): las 6 decisiones son correctas frente al Flash y al servidor; dos
hallazgos de corrección, arreglados con test primero (2 en rojo, después 31 de 31 en
`test/movement` y `test/interactive`):

1. `ack.sent` sumaba `awaitingBn` también en el `GKK` de una acción 501, que el servidor no contesta con
   `BN` (`GameClient.java:7368-7493`). Tras una recolección, el `BN` de un muerto dejaba de verse como
   rechazo. Ahora solo suma con `kind "move"` (anotado en `docs/decisions.md`); el test de la 501
   comprueba `awaitingBn 0`.
2. `scheduler.sync` corría una sola vez antes del bucle de avisos: un `do` lanzado desde un listener no
   armaba su temporizador de 5 s. Ahora se sincroniza en cada vuelta; test nuevo
   `move: intent from a listener still arms the scheduler`.

Opcionales anotados para más adelante: el Flash confirma cualquier `GA` propio con `gaId` (T3 solo 1 y
501, como pide el sprint); `GA;2` descarta acks de un héroe arrastrado (se mira en el e2e de dos
héroes); acks pendientes al empezar una pelea (sprint 17).

## T4: objetos interactivos, ataque a grupos y salidas (HECHO)

Ficheros: `packages/game-core/src/interactive/{skillState,objectMenu}.ts`, intenciones `useObject`,
`attackGroup` y `showTriggers` en `intents/move.ts`, constantes `RESTRICTION_NO_INTERACTIVE`,
`NOVICE_LEVEL` y `SHOW_TRIGGERS_MIN_DELAY`; tests en `test/interactive/` con un fixture mínimo de lang
copiado del lang `es` real.

- Test primero: 3 ficheros en rojo (módulos inexistentes); verde con los 11 nombrados y dos extra.
  `showTriggers` da 24, 202, 421 y 457 a la primera.
- El lang `es` dice «Utilizar» y «Guardar la posición» (no los textos franceses del sprint): el test
  del zaap espera los españoles y conserva su nombre.
- `useObject` con el objeto en una celda vecina no envía `GA001` (`stopWhenAdjacent`), para cumplir
  `useObject: adjacent object sends only YAC and GA500`; provisional en `docs/decisions.md`, lo
  comprueba el e2e 4 de T6.
- Si todas las skills salen ocultas, `selectObjectMenu` devuelve `{ kind: "cell" }`; con `Mayús` sin
  skill válida distinta de la 44 abre el menú. Banderas de casa y oficio diferidas al sprint 24 (backlog).

## T5: movimiento en pantalla, enrutado de clics y menú (HECHO)

- `packages/world`: `src/actors/ActorMotion.ts` (posición y dirección con `positionAt`/`dirAt` de T2,
  `walk`/`run`/`static`, `zIndex` según `depthAt`, reconstrucción a mitad de movimiento con
  `options.now()`), seguidores con su retardo de 200 o 400 ms, `actor.anim` (501), `src/map/flash.ts`
  (`flashCells`), `README.md` §15.15. `game-core`: `WorldActorModel.movement` y `anim`, `diffWorld`
  con `actor.moved` y `actor.anim` (solo si cambia la referencia de `movement`).
- `apps/desktop`: `WorldInput.ts` (celda, objeto, grupo, tecla de salidas), `WorldPopupMenu.tsx` y su
  CSS con la maqueta del sprint (tokens nuevos `--c-wpm-*` y `--shadow-wpm`, porque el comprobador de
  tokens prohíbe literales en `.module.css`); claves `skill.disabled` y `skill.disabled.job`.
- Escenarios de réplica `fixtures/scenarios/move-showcase.jsonl` (mapa 7411) y `move-resource.jsonl`
  (mapa 4, Plata, para el menú con todo deshabilitado).
- Capturas aprobadas, solo `-linux` (regla 10), en
  `apps/desktop/e2e/visual/move.spec.ts-snapshots/`: `move-menu-zaap`, `move-menu-disabled`,
  `move-walk-0`, `move-walk-288` y `move-walk-576`. Son deterministas con un reloj congelado solo en
  réplica no interactiva (`DC_TEST_CLOCK`, que `parseBootQuery` ignora sin `replay`).

![Menú del zaap](../../apps/desktop/e2e/visual/move.spec.ts-snapshots/move-menu-zaap-ui-linux.png)

Desviaciones: no se usa el `ContextMenu` del sprint 15 (otro diseño; migración anotada en el backlog
para el sprint 16); `anim` pasa de `string` a `{ name, loop, until } | null` (la vista necesita
`until`); `WorldViewOptions.now` es opcional (por defecto `Date.now`); los seguidores usan el modo del
padre; `ACTOR_LANG_FAMILIES` carga además `interactiveobjects` y `skills`; un clic fuera del menú lo
cierra y sigue al mundo.

## T6: e2e de movimiento contra Demonis (HECHO)

- `tools/bot/e2e/sprint14-move.e2e.ts` (5 tests nombrados, con la `Session` de `game-core`; el `GKK` sale del
  programador). Comando: `pnpm exec vitest run --project e2e sprint14` (el filtro tras `pnpm test:e2e --` no se
  aplica y lanza todos los e2e). En verde 3 de 3 ejecuciones.
- Medida del `GKK`: `totalMs` 2864.4 ms para `400 -> 100`; el `GKK` sale entre 2.6 y 14.6 ms después de la
  difusión más `totalMs` (nunca antes de `totalMs - 50`).
- `useObject` desde la vecina 311 envía solo `YAC` y `GA500297;44`, y el servidor responde `Im06` (provisional de
  T4 confirmado, sin cambios).
- Goldens reales con `DC_RECORD_GOLDEN=1`: `fixtures/golden/move/{walk,cancel,mapchange}.jsonl` (líneas `in` y
  `out` de `dctest1`, sin las `BA`). Test `packages/protocol/test/golden/move-walk.test.ts` (paso 4 de T1: sin
  `malformed` y cada `out` se reemite igual). Los snapshots de `golden.test.ts` solo ganan entradas nuevas.
- Desviación: el segundo clic del e2e 2 se da a los 900 ms, no a los 600 del sprint, porque a menos de
  `CLICK_MIN_DELAY = 800` ms el cliente envía `GKE` y `YAC` pero no `GA001` (`tooFast`, igual que el Flash).
- `map-parity.e2e.ts` falla en el worktree por falta de `assets-out/` (no versionado), ajeno a T6.

## Revisión final (HECHO)

`s14_final` (Opus 5.5) confirmó que T5 usa la misma línea de tiempo que T3 (el personaje llega a
menos de 1 ms del `GKK`), que `diffWorld` no reinicia movimientos, que el recorte por `GKE` no salta,
que la reconstrucción y el cambio de héroe funcionan y que el reloj de prueba no sale del modo réplica.
Cinco hallazgos, arreglados en la ronda 1 (`s14_r1`, `9772a52`):

1. El escenario `move-showcase.jsonl` mandaba difusiones sin el bloque de origen `a<celda>`: cada actor
   saltaba y daba un paso, y las capturas no mostraban `400 -> 457`. Ahora `agqdgSchj` (corre, 4
   celdas), el 39 anda 3 celdas, el grupo -3 corre 9 y la salida anda de 457 a 456. Las celdas 400, 414,
   428 y 457 del mapa 7411 son planas y de nivel 7: `totalMs` 576.54, así que 0, 288 y 576 ms son
   principio, mitad y final. Capturas regeneradas y deterministas (dos pasadas).
2. Los seguidores partían de su destino anterior si el padre volvía a moverse: ahora parten de su celda
   lógica y su posición actual (test nuevo, rojo 456.95 frente a 397.5 esperado, después verde).
3. La tecla de salidas miraba `e.code === "KeyA"` contra la decisión del sprint (letra `a` por
   `event.key`); corregido.
4. El e2e 2 comprobaba la celda del `GKE` contra el camino ya recortado: ahora contra la primera
   difusión y exige que la nueva empiece por `a` más el código de esa celda; el e2e 3 exige que el
   `GA;2` sea del propio actor.
5. `docs/CONTRACTS.md` gana la ampliación de C7 (incluido el cambio de `anim`) y lo de T4 en C4.

Verificación tras la ronda: `pnpm check` 978 tests en 161 ficheros; `pnpm test:ui -- visual/move`
3 passed dos veces; `pnpm exec vitest run --project e2e sprint14` 5 passed (difusión a `GKK` 2874 ms
para `totalMs` 2864.4). Contenedores parados.

![Mitad del movimiento 400 a 457](../../apps/desktop/e2e/visual/move.spec.ts-snapshots/move-walk-288-ui-linux.png)

Opcionales sin ronda (anotados aquí): un `GM` que re-crea a un actor en movimiento lo deja en la celda
final; un `eD` durante el movimiento lo pisa la dirección del último paso; un cambio de apariencia a
mitad de camino recoloca a los seguidores; el clic fuera del menú también mueve al personaje; la salida
de mapa del escenario llega a los 300 s (usar `--replay-speed`).

## Pendiente

- Paridad de caminos con el cliente Flash (sprint 11) y comparación visual (12 y 13): cuando haya
  capturas del Flash.
- Capturas `-win32` y `-darwin` de `visual/move` cuando se trabaje en esas plataformas.
- `GA;2` de un héroe arrastrado por un teletransporte con un ack pendiente: se cubre en el sprint 20.
