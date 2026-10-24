HECHO

# Sprint 27: Demonis, logros, bestiario y enciclopedia

Estado: **HECHO** (24-oct-2026), pendiente solo de que el usuario apruebe las capturas `sprint27-*` (y las cuatro
de HUD y Héroes regeneradas por el botón «+») y de grabar con el Flash lo que manda el loader (T1, paso 4: no hay
cliente Flash en la Ally). Hechas T1 a T9 y la revisión final (`s27_final`, Opus 5.5) con su ronda 1. Sin CI de
GitHub (commits con `[skip ci]`); verificado en local.

**Dependencias.** 26 en `HECHO`.

| Tarea | Ejecutor | Commits | Estado |
|---|---|---|---|
| T1 capturas de logros | `s27_t1` (Sonnet 5.5) | `796945c8` (merge `694f8d36`) | HECHO salvo paso 4 (Flash) |
| T2 cola de comandos de chat (test primero) | `s27_t2` (Sonnet 5.5) | `cca437c4` (merge `5c7e8ea4`) | HECHO |
| T3 logros en el núcleo | `s27_t3` (Sonnet 5.5) | `fb3cfba0` (merge `a030492d`) | HECHO |
| T4 bestiario y enciclopedia en el pipeline | `s27_t4` (Sonnet 5.5) | `c08aab66` (merge `50028703`) | HECHO |
| T5 iconos de logros y núcleo del bestiario (test primero) | `s27_t5` (Sonnet 5.5) | `529e5ffe` (merge `9ffce4b0`) | HECHO |
| T6 ventana Logros | `s27_t6` (Sonnet 5.5) | `3344ce56` (merge `0b6e4ac9`) | HECHO |
| T7 ventana Enciclopedia | `s27_t7` (Sonnet 5.5) | `629c29fa` (merge `268fc43e`) | HECHO |
| T8 menú «+» del banner | `s27_t8` (Sonnet 5.5) | `3fdc25e5` (merge `ce55fd4b`) | HECHO |
| T9 e2e contra Demonis | `s27_t9` (Sonnet 5.5) | `1875801d` (merge `38800fb0`) | HECHO |
| Revisión final y ronda 1 | `s27_final` (Opus 5.5) | `c7e49ffb` (merge `3b8e6e83`) | HECHO |

Detalle en los informes por tarea `sprint-27-t1.md` a `sprint-27-t9.md` y `sprint-27-final.md`. T6, T7 y T8 no
tuvieron revisión por tarea aparte: la revisión final de Opus revisó su criterio visual con las capturas.

## Lo que dice el servidor real (T1)

El game Kotlin conserva la estructura de `ZHA` pero traduce los textos que construye: la primera categoría es
`Síntesis`, el resumen `11 / 184 terminados`, el detalle `puntos de logros`, `Vinculado al personaje`,
`Validado : …` y el reclamo `Recompensa de logro reclamada.`. El bloque de categorías llega codificado entero
(`%7E` y `%0A`): se decodifica antes de trocear. 7 entradas por página. Cada `.succes` termina en `BN`. Dos
`.succes` a 100 ms dan `M10` sin `ZHA` para el segundo, como decía el sprint.

Logros reclamados de forma irreversible en Dcuno (dctest1): id 3 (T1) e id 4 (T9). Cada pasada del e2e reclama
el siguiente pendiente; cuando no quede ninguno, el test sigue la rama «ya reclamada».

## Verificación final (en `main`, tras `3b8e6e83`)

```
$ pnpm check
 Test Files  349 passed (349)
      Tests  2907 passed (2907)

$ pnpm pipeline demonis-bestiary --rc <RC> --out assets-out
demonis-bestiary: 1440 monstruos, 673 retratos, 3780 objetos, 0 errores
(dos ejecuciones, mismo sha1 3448a32bd9c12c91b9eaec62889c35644e38fb8f)

$ pnpm pipeline demonis-achievements --rc <RC>
demonis-achievements: 267 iconos, 0 fallos

$ pnpm test:e2e sprint27                  (T9)
sprint27: reclamado id 4 (Novice), irreversible; pendientes antes 10
BM*| separados por [553, 553, 551, 552, 551] ms, ningún M10
 ✓ sprint27 achievements flow
 Tests  1 passed (1)

$ cd apps/desktop && xvfb-run -a pnpm exec playwright test --project=ui sprint27   (revisión final)
 6 passed (8 capturas)
```

## Capturas (pendientes de aprobación, solo Linux)

- `sprint27-achievements.spec.ts-snapshots/`: `synthesis`, `category`, `rewards` y `pinned` (extra).
- `sprint27-encyclopedia.spec.ts-snapshots/`: `bestiary-boss` (Glourséleste), `bestiary-drops`, `encyclopedia-items`.
- `sprint27-plus-menu.spec.ts-snapshots/`: `plus-menu`.
- Regeneradas por el botón «+» del banner: `hud-empty-chat`, `heroes-panel-team`, `heroes-panel-disabled`,
  `heroes-shortcuts` (revisión final) y las 12 de `sprint21-*`, `sprint22-*` y `sprint23-*` (T8).

El criterio pedía 7 capturas; son 8 por la del panel de seguidos.

## Revisión final

- La sustitución por `key` en la cola dejaba el comando nuevo en la posición del viejo: lista pedida y reclamo en
  menos de 550 ms acababan en Síntesis. Ahora el sustituto va al final (test en rojo antes; dos tests de T2
  cambiaron lo que esperaban, porque el sprint pedía FIFO y no conservar la posición).
- El «+» rompía cuatro capturas de HUD y Héroes que pasaban en `4b51d2b0`: regeneradas. Otras 11 ya fallaban antes
  del sprint (backlog).

## Desviaciones

- Rutas: etapas en `tools/pipeline/src/data/demonis-bestiary.ts` y `src/shapes/demonis-achievements.ts` (no existe
  `src/stages`); parsers en `packages/protocol/src/packets/achievements.ts`; iconos de logro en
  `achievements/<n>.webp` a 128 px (convención previa de `shapes-demonis`), más `category-icons/<slug>.webp`.
- En las fichas, `grades[].level`, `stats[].value` y `drops[].rate` admiten `null` (el XML trae valores vacíos); la UI
  muestra «?» o «-». En `sources.json` una tasa vacía cuenta 0 (backlog).
- El loader del bestiario recibe el `fetch` desde fuera (`createBestiaryLoader(loadJson)`): game-core no puede
  importar `@dc/assets-runtime`.
- `runCommand` rechaza además `invalid`, `phase` y `channelOff`. `achievementsOpen` y la cola descartan lo pendiente si
  la sesión sale del mundo.
- Ilustraciones de categoría: `artworks/<n>` no sigue el índice de categoría (tabla en `panels/achievements/art.ts`).
  `coffre_recompenses.png` no existe en el RC: el cofre usa el icono de categoría `tous`.
- Tarjetas de Síntesis de 258×96 con separación 12; búsqueda y niveles con `<input>` propio por espacio.
- Ventanas abiertas por id con `windowStore` nuevo (`openWindow`, `useWindowOpen`), creado en T8.
- `EncyclopediaWindow` no recibe `sessionId`: ningún control de la maqueta usa el nivel del personaje.

## Preguntas abiertas (en `docs/decisions.md`)

| # | Decisión |
|---|---|
| 1 | Tabla de supertipos del contexto para las pestañas de objetos; provisional hasta el Flash |
| 2 | Icono propio, después de monstruo, después de categoría; provisional hasta el Flash |
| 3 | `BM*\|.succes …\|` con `\|` final; provisional hasta el Flash |
| 4 | `context` del bestiario mostrado con etiqueta literal |

## Pendiente

- Aprobación del usuario de las capturas `sprint27-*` y de las regeneradas de HUD, Héroes y sprints 21 a 23.
- T1 paso 4: grabar con el Flash las líneas `.succes` del loader (confirma `|` final y `recuperer`).
- Mejoras opcionales de la revisión final en `docs/backlog.md`.
