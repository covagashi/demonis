HECHO

# Sprint 26: Demonis, forjamagia moderna

Estado: **HECHO** (24-oct-2026), pendiente solo de que el usuario apruebe las cinco capturas `sprint26-fm-*-ui-linux.png`
y de comparar con el Flash las secuencias de «Componentes especiales», «Taller moderno» y cierre (no hay cliente Flash
en la Ally; se grabó con el bot lo que hace el servidor con cada secuencia candidata). Hechas T1 a T8 y la revisión
final (`s26_final`, Opus 5.5) con su ronda 1. Sin CI de GitHub (todos los commits con `[skip ci]` a petición del
usuario); verificado en local.

**Dependencias.** 21, 22 y 24 en `HECHO`.

| Tarea | Ejecutor | Commits | Estado |
|---|---|---|---|
| T1 capturas y tabla de formatos | `s26_t1` (Sonnet 5.5) | `9752cdf4`, `f4b59d8f` (merge `fbe738a0`) | HECHO |
| T2 parser y emisores `YFM` | `s26_t2` (Sonnet 5.5) | `b9dadb43` (merge `e700f24b`) | HECHO |
| T3 tabla de runas, filas e historial (test primero) | `s26_t3` (Sonnet 5.5) | `9d8c6d15` (merge `e48412d4`) | HECHO |
| T4 estado, intenciones y serie | `s26_t4t5` (Sonnet 5.5) | `6f0c3783` (merge `eb8769fe`) | HECHO |
| T5 selector `selectFmView` | `s26_t4t5` (Sonnet 5.5) | `6f0c3783` | HECHO |
| T6 ventana del taller moderno | `s26_t6` (Opus 5.5) | `f8b43c80` (merge `7e5d7796`) | HECHO |
| T7 transición con el taller nativo | `s26_t7` (Sonnet 5.5) | `24ea302a` (merge `b12540fd`) | HECHO |
| T8 e2e contra Demonis | `s26_t8` (Sonnet 5.5) | `5a1a9f49` (merge `09935276`) | HECHO |
| Revisión final y ronda 1 | `s26_final` (Opus 5.5) | `e2fe8b87` (merge `bca34abf`) | HECHO |

Informes por tarea, con el detalle: `sprint-26-t1.md` (tabla de formatos campo a campo, rechazos y transiciones),
`sprint-26-t2.md`, `sprint-26-t3.md`, `sprint-26-t4t5.md`, `sprint-26-t6.md`, `sprint-26-t7.md`, `sprint-26-t8.md`
y `sprint-26-final.md`.

## T1: capturas y formatos

Taller de cinturones: skill 164, oficio 62 (Zapateromago), mapa 10881, objeto en la celda 313, de pie en la 298;
`GA500313;164` abre `ECK3|3;164`. Script `tools/bot/scripts/record-sprint26.ts`; goldens en `fixtures/golden/fm/`
(`open`, `attempt-once`, `series`, `bank-rune`, `refused-level`, `special`, `close`, `bot-edge`, `stack`, `signature`).
`pnpm --filter @dc/oracle-proxy start lint fixtures`: `OK 129 ficheros, 5506 registros`.

| Qué | Observado | Java |
|---|---|---|
| Antes del `confirmed` | `OR`, `JX`, `cs` (probabilidades y efecto), `OQ`/`OR` de la runa, `OAKO`, `Ow`, `EmKO+<guid>\|1\|<plantilla>\|<efectos>\|<rareza decimal>`, `IO`, `EcK;<plantilla>` o `EcEF` con `Im0183`, `cs` de resultado, `EMKO+<guid>\|1\|100`, `JX` y por último `YFM` | `ModernFmRuntime.java:129`, `JobAction.java:1774-1807` |
| Runa del banco | además, un `OAKO` previo de la runa | `ModernFmRuntime.java:71-73` |
| Cierre | `YFM\|X\|<s>` antes de `EV`, sin respuesta; tras `EV` la `X` da `refused` | `ModernFmRuntime.java:55` |
| «Componentes especiales» | `X` y luego `S` dan token nuevo y `seq` 0; sin `X` se conservan | `ModernFmRuntime.java:50-55` |

Correcciones al texto del sprint: la sesión sobrevive a cerrar y reabrir el taller (el `seq` sale siempre del `ready`);
los `notice` y la etiqueta de rareza llegan en español desde el game Kotlin; el `refused` sin sesión solo sale la
primera vez tras arrancar; un `C` moderno con componentes en la mesa nativa la pisa, así que el cliente exige la mesa
vacía para volver al moderno. Dos entradas nuevas (8 y 9) en `docs/server-issues.md`: `javaSplit("|")` del Kotlin
descarta campos vacíos finales (`ModernFmRuntime.kt:91` frente a `split("\\|",-1)` de `ModernFmRuntime.java:44`), y
la traducción de los textos. No se tocó `server/`.

## T3: test primero y `gen-fm-runes`

```
 FAIL  |game-core| test/fm/runeTable.test.ts
Error: Cannot find module '../../src/fm/runeTable' imported from .../test/fm/runeTable.test.ts
 FAIL  |game-core| test/fm/rows.test.ts  (Cannot find module '../../src/fm/rows')
 FAIL  |game-core| test/fm/history.test.ts  (Cannot find module '../../src/fm/history')
 Test Files  3 failed (3)
```

```
$ pnpm exec tsx tools/bot/scripts/gen-fm-runes.ts --sql .../demonis_game.sql --out /tmp/fm-a.ts
gen-fm-runes: 53 runas, 31 efectos, /tmp/fm-a.ts (desde .../demonis_game.sql)
```

Dos ejecuciones dan el mismo fichero, idéntico al versionado (`runeTable.ts`). 23 casos de `buildFmRows` y 9 de
`diffEffects`.

## Verificación final (en `main`, `bca34abf`)

```
$ pnpm check
 Test Files  339 passed (339)
      Tests  2797 passed (2797)

$ pnpm test:e2e sprint26          (revisión final)
sprint26: latencia confirmed (ms) [58,50,49,55]; outcomes SC,SC,SC,SN
sprint26: vuelta al moderno con token nuevo; seq 0 -> 1
 ✓ sprint26 > sprint26 modern fm  48462ms
 ✓ sprint26 > sprint26 fm native round trip  46924ms
 Tests  2 passed (2)

$ cd apps/desktop && pnpm exec playwright test --project=ui sprint26
 2 passed
```

El criterio pedía `1 passed`; son 2 porque la revisión final añadió la vuelta del taller nativo al moderno contra el
servidor real.

## Capturas (pendientes de aprobación)

En `apps/desktop/e2e/visual/sprint26-fm.spec.ts-snapshots/`: `sprint26-fm-ready`, `sprint26-fm-history`,
`sprint26-fm-series`, `sprint26-fm-uncertain` y `sprint26-fm-native` (`-ui-linux.png`). Diferencias aceptadas con
`forgemagie-moderne.png` en `sprint-26-t6.md`: equipamientos como tercera columna, tamaños de la maqueta, textos en
español, cabecera estándar de `Window` y tabla con hueco por los pocos datos del escenario.

## Revisión final

Hallazgos de corrección arreglados en la ronda 1: la mesa nativa se desincronizaba en modo moderno (el servidor
devuelve el objeto a la mesa con `EMKO+` tras cada intento; demostrado en rojo con el e2e nuevo), la vuelta
`fmToModern` no estaba probada contra el servidor, y el `uncertain` salía en el historial como «Rechazado». Mejoras
opcionales en `sprint-26-final.md` y `docs/backlog.md`.

## Desviaciones

- `FmState` lleva campos extra (`historyTotal`, `readPending`, datos del intento en `pending`) y la aceptación de
  respuestas va por `seq` y no solo por `pending`, para que la réplica y los reenvíos funcionen (detalle en
  `sprint-26-t4t5.md`).
- `refusedLocked` se define como un `refused` sin sesión o en respuesta a un `S`; solo `fmRead` lo saca.
- El atajo `MERGE_RUNE` queda en el backlog para el sprint 30 (aún no hay sistema de acciones de atajos).
- Con una serie con firma, la firma se consume y la serie para tras el primer intento por `selection`.

## Preguntas abiertas (en `docs/decisions.md`)

| # | Decisión |
|---|---|
| 1 | `X` antes de `EV` al cerrar; `X` y luego `S` con la mesa nativa vacía para la transición. Provisional hasta comparar con el Flash |
| 2 | La serie se detiene al cambiar de sesión activa (`stopReason:"session"`) |
| 3 | Tabla generada desde el volcado; el `effect` del servidor gana en la rejilla. Falta el aviso y que las celdas Runa/Pa/Ra sigan al servidor (backlog) |
| 4 | Reenvío a 5 s e incierto a 15 s, confirmados: las respuestas reales tardan unos 55 ms |

## Pendiente

- Aprobación del usuario de las cinco capturas `sprint26-fm-*`.
- Comparar con el Flash las secuencias de «Componentes especiales», «Taller moderno» y cierre cuando haya capturas.
- Pregunta 3 en el backlog.
