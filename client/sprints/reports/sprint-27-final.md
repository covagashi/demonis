# Sprint 27, revisión final (ronda 1)

Revisor: OPUS (`s27_final`, Opus 5.5). Fecha: 24-oct-2026. Base revisada: `4b51d2b0..0b6e4ac9` (T1 a T9).

## Resumen

Los entregables existen y los 32 checks nombrados del sprint están con su nombre exacto (búsqueda literal en
`packages`, `apps` y `tools`: uno por nombre, ninguno falta) y pasan. Hay dos hallazgos, los dos arreglados en esta
ronda: uno de corrección en la cola de comandos (la trampa de `recuperer` que el sprint pide evitar) y uno de
requisitos en las capturas (el «+» del banner rompió cuatro capturas que antes del sprint pasaban). Lo demás que se
pidió comprobar no da hallazgos. No hace falta ronda 2.

## Hallazgos de corrección y requisitos

| # | Hallazgo | Gravedad | Estado |
|---|---|---|---|
| 1 | **La relista de `achievementClaim` podía salir antes del `recuperer`.** Con `key`, `CommandQueue.enqueue` sustituía al pendiente con la misma clave en su sitio. Si el usuario pedía una lista (`ach.list`) y reclamaba en menos de 550 ms, la cola quedaba `[relista, recuperer]`: el servidor respondía al final con la página 0 de Síntesis (`AchievementRuntime.java:195`), justo la trampa conocida del sprint. T3 y T6 lo anotaron como limitación. | Corrección | Arreglado |
| 2 | **Cuatro capturas ajenas rotas por el «+» del banner.** `hud: empty chat`, `heroes: team panel`, `heroes: disabled panel` y `heroes: shortcuts tab` pasan en `4b51d2b0` y fallan en `HEAD` (2 % de píxeles: los botones de menú desplazados 52 y el «+»). T8 las dio por previas al sprint. | Requisito (capturas aprobadas siguen en verde) | Arreglado: regeneradas |

### 1. Cola de comandos

Arreglo en `packages/game-core/src/intents/commands.ts`: al sustituir por `key`, el pendiente viejo se quita y el
nuevo va al final de la cola (sale después de todo lo pedido antes que él). Es la lectura FIFO del paso 3 de T2
(«se sustituye por el nuevo»); el sprint no pedía conservar el sitio. Pedir varias páginas seguidas sigue mandando
solo la última.

Test nuevo `CommandQueue: claim relist goes after the claim with a list pending`
(`packages/game-core/test/intents/commands.test.ts`). En rojo antes del arreglo:

```
 × CommandQueue > CommandQueue: claim relist goes after the claim with a list pending
- Expected
+ Received
  [
-   "BM*|.succes recuperer 4|",
    "BM*|.succes 1 3 0|",
+   "BM*|.succes recuperer 4|",
  ]
      Tests  1 failed | 15 passed (16)
```

En verde después (`commands.test.ts` y `state/achievements.test.ts`: 2 ficheros, 30 tests). Dos tests de T2
codificaban la regla vieja y cambian de expectativa, por la razón anterior: `CommandQueue: same key replaces pending
command` (orden `0 0 0`, `voir 3`, `2 0 0`) y `replacing keeps the queue position`, renombrado a `CommandQueue:
replacing moves the command to the end`. El informe de T2 (línea 19) describe la regla vieja; queda como historia.

No se repitió el e2e con servidor: su secuencia no tiene ninguna sustitución por clave (cada `ach.list` sale antes
de pedir el siguiente), así que el cambio no lo toca, y cada pasada reclama para siempre otro logro de Dcuno.

### 2. Capturas

Comprobación contra la base: `git archive 4b51d2b0 client` a `/tmp`, `pnpm install`, `electron-vite build` y
`xvfb-run -a pnpm exec playwright test --project=ui hud.spec fightHud.spec heroes.spec world-host world-perf` en los
dos árboles:

| Árbol | Resultado | Fallan |
|---|---|---|
| `4b51d2b0` | 11 failed, 10 passed | `hud` 3, `fightHud` 3, `heroes` compositions, `world-host` 4 |
| `HEAD` | 15 failed, 6 passed | los 11 anteriores más `hud: empty chat` y `heroes` team panel, disabled panel y shortcuts tab |

Las cuatro nuevas se regeneraron con `--update-snapshots -g` y se revisaron a ojo (la de `heroes-panel-team`: «+» a la
derecha de la fila de menú, panel Héroes igual). Las once restantes fallan igual antes del sprint (chat y tamaño de
ventana bajo Xvfb); van al backlog. `world-perf` pasa en los dos.

## Comprobado sin hallazgos

- **Iconos de categoría (punto 2 del orquestador).** Cada fila lleva su icono: `categoryIconUrl` usa
  `ACHIEVEMENT_CATEGORY_SLUGS[índice]` y los ocho `category-icons/<slug>.webp` son distintos (sha1 distintos; montaje
  a 128 px revisado). En la captura, ampliada al 400 %, las ocho filas muestran `tous`, `progression`,
  `donjonsboss`, `montres`, `meta-succes`, `metiers`, `exploration` y `demonis`. A 24 px se parecen porque los ocho son
  cuadros naranjas con dibujo dorado; va como mejora opcional.
- **Refresco de seguidos con `ZHA|N` (punto 3).** El servidor solo manda `ZHA|N` en `available()`
  (`AchievementRuntime.java:159-161`): al desbloquear (`:73`, el número de terminados sube), al reclamar (baja) y como
  cabecera de las respuestas a `.succes` (mismo número). El progreso de un seguido sin desbloqueo no genera ningún
  paquete. Refrescar al cambiar `claimable` cubre todos los `ZHA|N` que traen novedad; refrescar con los de igual número
  no aporta nada y respondería a nuestras propias peticiones. Cumple.
- **`ZHA|L2|` frente a `ZHA|L`.** `ZHA|L2|` es prefijo propio en `ACHIEVEMENT_ENTRIES`; no existe ninguna entrada
  `ZHA|L` ni otra `Z…` que lo tape, el registro despacha por prefijo más largo y el test comprueba `ZHA|L|38` como
  `unknown`.
- **`charId` ajeno.** `reduceAchievements` vuelve sin tocar el estado si `packet.charId !== state.character.id` (o sin
  personaje); test `ignores ZHA for another character`.
- **`null` del bestiario.** Nivel, estadísticas y tasas vacías llegan como `null` a las fichas y la UI enseña «?» o
  «-» (`fmtValue`, `fmtRate`), nunca 0. Única excepción: `sources.json` guarda la tasa vacía como 0 (decisión de T4) y
  «Lo sueltan» enseña «0 %» en 8 de 21 202 entradas; mejora opcional.
- **Carga bajo demanda.** `loadMonster` solo se llama desde `MonsterSheet` (la ficha abierta); el índice, al abrir;
  `items.json` y `sources.json`, al usar una pestaña de objetos. «Lo sueltan» toma los nombres del índice.
- **Capas.** `pnpm check`: «no dependency violations found (1469 modules, 5092 dependencies cruised)». `game-core` no
  importa `assets-runtime` (la fábrica de datos recibe `loadJson` desde `apps/desktop`).
- Ningún `TODO`, `.skip`, `.only` ni `@ts-ignore` nuevo en el diff del sprint.

## Estilo y mejoras opcionales (no abren ronda; en `docs/backlog.md` las que piden trabajo)

- `sources.json` con tasa vacía como 0 («0 %» en «Lo sueltan» frente a «-» en la ficha). En el backlog.
- Iconos de categoría poco distinguibles a 24 px; hay siluetas planas `categories/<n>-icon.webp`. En el backlog.
- «Recuperar todo» partido en varios `lot`: el cofre solo enseña el resumen del último `ZHA|R`. En el backlog.
- Sin test de integración de `createSession` con la cola. En el backlog.
- Rutas de entregables distintas de las del sprint: `tools/pipeline/src/data/demonis-bestiary.ts` y
  `src/shapes/demonis-achievements.ts` (el sprint decía `src/stages/`), `packages/protocol/src/packets/achievements.ts`
  (decía `packets/demonis/`). Siguen la organización real de cada paquete; sin efecto funcional.
- `EncyclopediaWindow` no recibe `sessionId` (T7, desviación 1): ningún control de la maqueta lo usa.
- El e2e reclama para siempre un logro por pasada porque `worldSnapshot.ts` no cubre las tablas de logros (T9).

## Comandos finales

```
pnpm check                                                      -> exit 0; Test Files 349 passed, Tests 2907 passed
pnpm exec vitest run packages/game-core/test/intents/commands.test.ts packages/game-core/test/state/achievements.test.ts
                                                                -> 2 passed, 30 tests
cd apps/desktop && pnpm exec electron-vite build
xvfb-run -a pnpm exec playwright test --project=ui sprint27     -> 6 passed (8 capturas)
xvfb-run -a pnpm exec playwright test --project=ui hud.spec heroes.spec \
  -g "hud: empty chat|heroes: team panel|heroes: disabled panel|heroes: shortcuts tab" --update-snapshots
                                                                -> 4 passed, 4 capturas reescritas
```

Docker no se levantó en esta ronda.

## Pendiente

- Aprobación por el usuario de las 8 capturas `sprint27-*-ui-linux.png` y de las 4 regeneradas
  (`hud-empty-chat`, `heroes-panel-team`, `heroes-panel-disabled`, `heroes-shortcuts`).
- `sprints/reports/sprint-27.md` (informe del sprint): lo escribe el orquestador al cerrar.
- Paso 4 de T1 (grabar con el Flash `|` final y `recuperer`/`récupérer`): sin cliente Flash en esta máquina.
