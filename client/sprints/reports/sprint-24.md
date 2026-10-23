HECHO

# Sprint 24: sistemas del mundo (zaap y zaapi, oficios y artesanía, monturas, casas, cofres con código y cercados)

Estado: **HECHO** (23-oct-2026), pendiente solo de que el usuario apruebe las ocho capturas. Hechas T1 a T11, las
revisiones por tarea de T7 a T10 con una ronda de corrección cada una (T7 y T10 juntas, T8 y T9 por separado), la
revisión final (`s24_final`, Opus 5.5) con dos rondas, la tarea nueva T12 (mapa del mundo) que añadió esa revisión y
la verificación de la ronda 1 (`s24_r2-verify`, Opus 5.5).

**Dependencias.** 21, 22 y 23 en `HECHO`.

| Tarea | Ejecutor | Commits | Estado |
|---|---|---|---|
| T1 capturas y tabla de formatos | `s24_t1` (Sonnet 5.5) | worktree, `ffaf2fcf` (merge `73fedc91`) | HECHO |
| T2 zaap y zaapi en el núcleo | `s24_t2` (Sonnet 5.5) | worktree, `d4a0b20f` (merge `401a3ce2`) | HECHO |
| T3 artesanía y recolección en el núcleo (y `selectCraftView` de T6) | `s24_t3` (Sonnet 5.5) | worktree, `614a4897` (merge `2787181d`) | HECHO |
| T4 monturas y cercado en el núcleo (y `selectMountView`/`selectParkView` de T6) | `s24_t4` (Sonnet 5.5); arreglo de biome del orquestador | worktree, `abec2ae5` (merge `2731c530`); `2cbe7d9f`, `32c50189` | HECHO |
| T5 casas, cofres y teclado de código en el núcleo | `s24_t5` (Sonnet 5.5) | worktree, `ffff53c3` (merge `e33fbe71`) | HECHO |
| T6 selectores para las ventanas | repartida en T3, T4 y T10 | ver esas filas | HECHO |
| T7 ventana de zaap y zaapi | `s24_t7` (Sonnet 5.5); revisión `s24_t7t10-review`; ronda 1 `s24_t10-fix1` | worktree, `3e01b809` (merge `195700df`); `d5d510a1` (merge `dc7402a7`) | HECHO |
| T8 taller y barra de recolección | `s24_t8` (Sonnet 5.5); revisión `s24_t8-review`; ronda 1 `s24_t8-fix1` | worktree, `4d5efc61` (merge `3bb9a260`); `0d91b9e4` (merge `707c3a93`) | HECHO |
| T9 montura y cercado | `s24_t9` (Sonnet 5.5); revisión del orquestador contra la maqueta; ronda 1 `s24_t9-fix1` | worktree, `5834d9a0` (merge `cbce96d8`); `c9b829b6` (merge `70079adc`) | HECHO |
| T10 casa, compra y venta, y teclado (y `selectHouseView` de T6) | `s24_t10` (Sonnet 5.5); revisión y ronda 1 con T7 | worktree, `e2c0f3d6` (merge `5486639f`); `d5d510a1` | HECHO |
| T11 e2e de sistemas del mundo | `s24_t11` (Sonnet 5.5) | worktree, `b28186a9` (merge `b136e3e9`) | HECHO |
| Captura del teclado tras la ronda 1 | orquestador | `572c5ce5` | HECHO |
| Revisión final, ronda 1 | `s24_final` (Opus 5.5); arreglos `s24_final-fix1` (Sonnet 5.5) y `s24_contracts` (Haiku) | `3218980c` (merge `921f61e9`); `22fa9b09` (merge `3ba1d7f0`) | HECHO |
| T12 mapa del mundo (añadida por la revisión final) | `s24_t12` (Sonnet 5.5) | worktree, `749a8738` (merge `29b8dd64`) | HECHO |
| Revisión final, ronda 2 (`KV` tardío del e2e, N1 y N2 de la verificación) | orquestador | `e2fc6016` y el commit de cierre | HECHO |

## T1: capturas

Notas completas, con la tabla de formatos campo a campo, en `sprint-24-t1.md`. Grabadas con
`tools/bot/scripts/record-sprint24.ts` (pasos `zaap`, `zaapi`, `harvest`, `craft`, `mount`, `house`); 16 goldens en
`fixtures/golden/{zaap,job,mount,house}/`; `oracle-proxy lint` da `OK 108 ficheros, 4665 registros`.
`worldSnapshot.ts` guarda ahora monturas, `savepos`, zaaps, casas, cofres, cercados y `players.objets`.

Hallazgos que cambian lo que decía el sprint:
- `WC` incluye el mapa actual con coste 0; `WU` fallido es silencio y `WUE` solo llega con un destino de otra superárea.
  Los zaaps de Incarnam no viajan (mapas con `capabilities & 512`).
- `EMO+` responde `EMKO+<guid>|<total acumulado>|<rareza>`; las series son instantáneas (`EA0` … `Ea1`); `EMr` da
  `Ea2` + `Ea1`; `EcEF` es inalcanzable (`JobConstant.java:183-188` da siempre 100 %).
- `GA;501` lleva dos valores tras la celda (`<celda>,<ms>`), no tres; el fin de recolección manda además
  `YHQ|<mapa>|<celda>|<gaId>`, que comparte prefijo con el ticket de misión de Héroes.
- Cadena de montura de 21 campos con `montable` y `fecunda` enteros; `Rd` C→S lleva el id sin signo y `Rp` con signo.
- No hay comando admin de montura: se da el certificado 7811 y se equipa por el establo; montar exige nivel 60.
- `hP` lleva el seudónimo de la cuenta, no el del personaje. `KKE` y `KV` llegan juntos.
- Los cofres con código no funcionan en el servidor (`docs/server-issues.md`).
- Las líneas de Java del texto del sprint eran de la 1.8.60; el código cita la 1.8.102.

**Aviso de T1:** sus primeros ensayos con `--no-restore` ensuciaron el mundo antes de existir `--snap-file`, y el
estado inicial de Dcuno se reconstruyó a mano (nivel 10, kamas 2992, xp 19709, capital 45, puntos de hechizo 9, pan
40; oficios copiados de Dcdos con xp 0; hechizos 141 a 146 de nivel 1). Las posiciones de 144 a 146 en la barra de
hechizos podrían no ser las originales.

## Test primero

- **T3 (recetas):** `recipes.test.ts` en rojo antes de existir el módulo:
  ```
  Error: Cannot find module '../../src/craft/recipes' imported from '.../test/craft/recipes.test.ts'
  Test Files  1 failed (1)   Tests  no tests
  ```
  y verde después (7 tests).
- **Rondas de corrección:** cada arreglo dio rojo antes. T7 y T10: `expected [ false, false, false ] to deeply equal
  [ true, false, false ]` (casa propia por cuenta), `Unable to find an element with the text: Código incorrecto`
  (`KKE` y `KV` juntos), `KCK without house or trunk skill is ignored` y Viajar activo con el destino oculto por la
  búsqueda. T8: `Tests 7 failed | 12 passed (19)` (pilas repartidas, `EcEI`, `pendingRepeat`, `Ea1` tras `Ea2`, corte
  de la recolección).

## Núcleo

- **Zaap (T2):** `world.zaap` con `pending` y `pendingAt`; silencio de 5 s con el `Clock` de la sesión
  (`movement/scheduler.ts`); `GDM` cierra un viaje pendiente. Los seguidores de Héroes no reenvían `WU`/`Wu`
  (comprobado en la revisión final).
- **Artesanía (T3):** `world.craft` y `world.harvest`. No hay kinds `job.craftMove` ni `job.harvest`: se reutilizan
  `EMK`/`EmK` del sprint 22 y `move.action` 501. `lang.skills.SK[id].c` es una condición y la lista de resultados es
  `cl` (pregunta 2). `EcEI` vacía la mesa solo si no había receta (pregunta 5, `JobAction.java:364-368, 482-486`).
- **Montura y cercado (T4):** `parseMount` con resultado `malformed` sin excepción; `world.mount` y `world.park`
  (`ParkState` vive en `state/mount.ts`, no en `state/park.ts`). Movimientos `Er*`/`Ef*` con los ids con signo.
- **Casas (T5):** `world.houses`, `houseDialog`, `codePad`, `codeWrongCount` y `lastSkill`. El teclado solo se abre si
  el `KCK` sigue a una skill de casa o cofre (trampa `KK0|`), y `lastSkill` se limpia con `GDM`, `KV`, `hV` y
  `closeHouseDialog`.
- **Menú de objetos (revisión final):** el sprint 14 dejó para el 24 las puertas, cofres y cercados (`LATER_TYPES`) y
  las skills de oficio salían deshabilitadas. Ahora tienen menú con las banderas del Flash (`DofusBattlefield.as`,
  `MountParksManager.as`) y las skills de oficio se habilitan con los oficios aprendidos (`JS`).
- Contratos: ampliaciones de C3 y C4 escritas en `docs/CONTRACTS.md`.

## Paneles y capturas (Linux)

Ocho capturas en `apps/desktop/e2e/visual/sprint24-*.spec.ts-snapshots/`, pendientes de aprobación del usuario:

| Captura | Qué enseña |
|---|---|
| `sprint24-zaap-ui-linux.png` | Zaap con destino guardado, «Aquí», costes sin kamas en rojo |
| `sprint24-craft-ui-linux.png` | Horno con harina y agua, Pan de Amakna reconocido, bolsa y «Máx. 14» |
| `sprint24-harvest-ui-linux.png` | Barra de recolección sobre el personaje |
| `sprint24-mount-ui-linux.png` | Montura a dos columnas como la maqueta, con bonus al montarla |
| `sprint24-park-ui-linux.png` | Establo, cercado y certificados con una montura elegida |
| `sprint24-house-ui-linux.png` | Diálogo de compra de casa |
| `sprint24-codepad-ui-linux.png` | Teclado de código con cuatro cifras |
| `sprint24-worldmap-ui-linux.png` | Mapa del mundo con zonas, nombres, «Estás en» y capas |

La ventana de montura se rehizo en la ronda 1 porque la primera versión seguía el tamaño del texto de T9 y no la
maqueta, que manda en lo visual. El retrato es un marcador con los colores de la raza (pregunta 3).

## Revisión final

`s24_final` (Opus 5.5) abrió cuatro hallazgos:
1. Desde la app no se podían usar puertas, cofres, cercados, recolección ni taller (menú de objetos del sprint 14).
2. El mapa del mundo de la maqueta v13 no tenía tarea (decisión 8: se hace como T12).
3. `CONTRACTS.md` sin las ampliaciones del sprint.
4. Tres parsers de `mount.ts` sin cita Java correcta.

Todos arreglados en la ronda 1; la verificación `s24_r2-verify` se resume en «Comandos y salida».

## e2e

`tools/bot/e2e/sprint24-world.e2e.ts` (`sprint24 world systems`) con Dcuno y Dcdos y solo intenciones del núcleo:
zaap (951 → 2191, coste 100), zaapi (Bonta 4179 → 4216), recolección de trigo, Pan de Amakna una vez y en serie de 3,
montar y desmontar, cercado (establo, cercado y certificado), y casa 68 (comprar, código, código malo y bueno con otra
cuenta, expulsar, vender). Restaura con `restoreWorld` y comprueba `worldChanged` = false.

## Comandos y salida

```
pnpm check                                              # exit 0 (tras la ronda 2)
  ✔ no dependency violations found (1340 modules, 4565 dependencies cruised)
  Test Files  317 passed (317)
       Tests  2434 passed (2434)
cd apps/desktop && pnpm exec playwright test --project=ui sprint24
  8 passed (51.1s)
pnpm test:e2e sprint24                                  # ver abajo
CI=true pnpm exec vitest run --project protocol test/golden/golden.test.ts
  Tests  376 passed (376)
```

`pnpm test:e2e sprint24`, tras la ronda 2:

```
sprint24: zaap ok (1540 ms)
sprint24: zaapi ok (2788 ms)
sprint24: recolección ok (7148 ms)
sprint24: taller ok (8280 ms)
sprint24: montura y cercado ok (8032 ms)
sprint24: casa ok (4371 ms)
restoreWorld: restaurado en 20.9 s
 ✓ |e2e| tools/bot/e2e/sprint24-world.e2e.ts (1 test) 70678ms
 Test Files  1 passed (1)
      Tests  1 passed (1)
```

La ejecución anterior, tras la ronda 1, falló en la casa: el `KV` que acompaña a `KKE` llegó después de que el
cliente volviera a mandar la skill 84, y la limpieza de `lastSkill` con `KV` de la ronda 1 dejó sin abrir el teclado
siguiente. Se arregló en la ronda 2: el `KCK` y el `hCK` consumen la skill y `KV`, `hV` y `closeHouseDialog` ya no la
tocan. El test `a late KV after KKE does not drop the skill sent again` reproduce la carrera (rojo antes:
`expected null to match object { mode: 'enter', target: 'house' }`).

**Verificación de la ronda 1** (`s24_r2-verify`, Opus 5.5): los cuatro hallazgos CERRADOS (menú de los sprints 14 y
22 intacto en los demás tipos, banderas como el Flash, mapa del mundo sin mazmorras ni interiores y sin DOM en
`game-core`, `CONTRACTS.md` coincide con el código, citas de `mount.ts` correctas). Abrió dos hallazgos nuevos,
arreglados en la **ronda 2** (orquestador), ambos con su test en rojo antes:
- N1: `selectCurrentJobSkills` habilitaba todas las skills del oficio aprendido aunque el nivel no las desbloquee;
  ahora solo las de `JS` (`JobConstant.java:516-577`).
- N2: el cofre se daba por propio si había una casa propia en el mapa; ahora `owner` es siempre falso, como el Flash
  (`Map.isMyHome` solo lo pone `hI`, que Demonis no manda).

## Desviaciones

- **Filtro del criterio:** `pnpm test:e2e -- sprint24` no filtra (como en el 23); se usa `pnpm test:e2e sprint24`.
  Para las capturas, `pnpm test:ui -- sprint24` lanza antes el catálogo de `@dc/ui`; se usa
  `cd apps/desktop && pnpm exec playwright test --project=ui sprint24`.
- **T12 añadida** por la revisión final (decisión 8); con ella hay las 8 capturas del criterio.
- **Kinds:** no hay `job.craftMove` ni `job.harvest` (se reutilizan los existentes); hay `job.harvestEnd` y el campo
  `mounts` de `exchange.create` (`ECK16`), que no estaban en el spec. Todo en `CONTRACTS.md`.
- **Estado:** campos extra frente al spec (`houseDialog`, `codeWrongCount`, `lastSkill`, `pendingAt`, `noRecipe`,
  `templates`, `pendingRepeat`, `repeatEnd`, `crafted`, `saleDialog`); `ParkState` en `state/mount.ts`.
- **Montura:** ventana de unos 700×540 a dos columnas como la maqueta, no la de 380×520 del texto de T9; deslizador
  nativo porque el sistema de diseño no tiene `Slider`; solo tecla D, sin botón en el banner.
- **Taller:** pestañas «Bolsa» y «Recetas» en la columna derecha; la maqueta solo enseña la bolsa.
- **Teclado:** botones de 64×40 en vez de 64×64, porque cuatro filas de 64 no caben en 360 de alto.
- **Gancho de pruebas:** `window.__dcTest.intent` (solo con `NODE_ENV=test`) para que la captura del teclado mande la
  skill de casa antes del `KCK`.
- No existe `fixtures/scenarios/sprint24-world.jsonl`: las capturas montan su escenario en memoria, como en el 22 y el
  23.

## Pendiente

- Aprobación del usuario de las ocho capturas.
- Lo anotado en `docs/backlog.md` («Sprint 24: sistemas del mundo»): etiqueta de puerta, muñeco de montura teñido,
  piloto automático y capa de misiones del mapa del mundo, nombres cortos de los bonus, y los paquetes sin captura
  real (`EcEF`, `Ea4`, `Ee~`, errores de `Er*`/`Ef*`, compra de cercado, `Im183`).
