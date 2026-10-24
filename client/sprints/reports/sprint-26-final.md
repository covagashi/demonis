# Sprint 26, revisión final (ronda 1)

Revisor: OPUS (`s26_final`, Opus 5.5 high). Fecha: 24-oct-2026. Base revisada: `2fc9d60e..b12540fd` (T1 a T8).

## Resumen

Todos los entregables y los checks nombrados existen con su nombre exacto y pasan. Se encontraron dos huecos de
corrección y uno de requisitos; los tres están arreglados en esta ronda con su prueba. Quedan pendientes la aprobación
de las 5 capturas por el usuario, el informe `sprints/reports/sprint-26.md` (lo escribe el orquestador al cerrar) y el
aviso por discrepancia de la tabla de runas (pregunta 3, en backlog).

## Hallazgos de corrección y requisitos

| # | Hallazgo | Gravedad | Estado |
|---|---|---|---|
| 1 | **Mesa nativa desincronizada tras un intento moderno.** `state/craft.ts` ignoraba `exchange.localMove` mientras `fm.phase !== "native"`, pero el servidor, tras cada intento, vuelve a poner el objeto en la mesa nativa (`EMKO+<guid>\|1\|<rareza>`, `modifIngredient2` en `job/JobAction.java:1807`; fila 12 de la tabla de T1). Al pulsar «Componentes especiales» el cliente enseñaba la mesa vacía con el objeto puesto en el servidor, y `fmToModern` daba por buena una mesa «vacía» que no lo estaba (punto b: mesa nativa vacía antes de volver). | Corrección | Arreglado |
| 2 | **La vuelta `fmToModern` no estaba probada contra el servidor real** (T7 la dejó a `fmCraftHosts.test.tsx`). | Requisito del sprint (transición) | Arreglado: segundo caso e2e |
| 3 | **Entrada de historial de un `uncertain` titulada «Rechazado»** (T6 la dejó en backlog) y el plazo agotado del cliente (`fmTimeout`, 15 s) no dejaba entrada en el historial. | Requisito (historial y estado incierto) | Arreglado |
| 4 | Preguntas abiertas 1 a 4 sin su decisión anotada en `docs/decisions.md`. | Requisito de proceso | Arreglado |
| 5 | Pregunta 3: «si el servidor manda en `runes` un `bonus` o `effect` distinto, gana el servidor y se registra un aviso». El `effect` del servidor sí gana en la rejilla y en la selección (`runeEffect` en `intents/fm.ts`), pero las celdas Runa/Pa/Ra salen de la tabla estática y no hay aviso. Impacto bajo: tabla y servidor leen la misma base y el e2e no vio diferencias. | Requisito (impacto bajo) | Anotado en la pregunta 3 y en `docs/backlog.md` |

### Comprobado sin hallazgos

- (a) Entregables y checks: los 53 checks nombrados del sprint (T2 a T8) existen con su nombre exacto (búsqueda literal en
  `packages`, `apps` y `tools`; ninguno falta) y pasan en `pnpm check`. Las 5 capturas existen en
  `apps/desktop/e2e/visual/sprint26-fm.spec.ts-snapshots/`.
- (b) Reglas 1 a 10 del servidor (`ModernFmRuntime.java`) frente a `state/fm.ts`, `intents/fm.ts` y `fm/series.ts`:
  `seq` siempre del último `ready`/`confirmed`/`refused` (nunca 0 supuesto); `seq` reservado en `refused`
  (`absorb` guarda el `seq` del paquete); `confirmed` con `seq` ya visto ignorado (copia del reenvío, regla 5);
  `uncertain` pegajoso (`ready`, `confirmed` y `refused` ignorados hasta el `EV`; `fmAttempt`, `fmRead`,
  `fmToNative` y la selección rechazados); avisos en español y francés para el agotamiento (`isFmExhaustedNotice`),
  el resto solo por `status`; `X` antes de `EV` en `fmClose`; tras `uncertain` el `X` del cierre recibe un `refused`
  (sesión `unsafe`, `:54`) con el mismo `seq`, que el reducer ignora sin efectos. Límite de 250 caracteres y
  validaciones numéricas en los emisores.
- (c) Serie: `nextFmStep` solo devuelve `attempt` con `phase === "ready"` y `pending === null`, y `attemptable` exige
  lo mismo, así que no puede haber dos `C` en vuelo (la reentrada del suscriptor ve `attempting`). Se detiene con
  `Detener` (`fmSeriesStop`), cambio de selección (`select` y `reconcile`), cierre (`fmClose`), cambio de sesión de
  Héroes (`setActive(false)` desde `attachFmDrivers`), rechazo, agotamiento, `uncertain` y plazo agotado.
- (d) Integración: `FmHost` y `CraftHost` se reparten la visibilidad por `phase` y por `fmClosing`; con `FmState`, el
  `craft` solo se ve en `native` y nunca durante un cierre; `fm` nunca en `native` ni durante un cierre. Lo comprueba
  `fm and craft never visible together`. `attachFmDrivers` crea un conductor por sesión del registro y los quita al
  darlas de baja.
- (h) Ningún `TODO`, `.skip`, `.only` ni `@ts-ignore` nuevo en el diff del sprint.

## Arreglos y pruebas

### 1. Mesa nativa (hallazgo 1) y vuelta al moderno (hallazgo 2)

- `packages/game-core/src/state/craft.ts`: `isModernFmNoise` ya no filtra `exchange.localMove`; sigue filtrando
  `exchange.distantMove`, `job.craftResult` y `job.craftRepeat` (no se abre resultado ni ventana nativa).
- Test `native packets of an attempt keep the native table but no craft result while modern` (sustituye a
  `... leave the native craft untouched while modern`, cuya expectativa contradecía al servidor): la mesa queda con
  el objeto, sin resultado; en `native`, `fmToModern` da `nativeBusy`; tras `EMKO-` vacía y `fmToModern` manda
  `YFM|S`. El resto del test antiguo pasa a `native packets count in the native phase`.
- `docs/CONTRACTS.md` (C4, sprint 26): párrafo y fila del registro actualizados.
- E2E: segundo caso `sprint26 fm native round trip` en `tools/bot/e2e/sprint26-fm.e2e.ts`: intento, `fmToNative`
  (comprueba que solo sale `YFM|X|<token>`, sin `EV`, y que el intercambio sigue), mesa nativa con el objeto,
  `fmToModern` rechazado por `nativeBusy`, `removeIngredient`, `fmToModern` (`YFM|S`) y `ready` con token nuevo,
  intento con `seq` del nuevo `ready` + 1 y `confirmed`; `fmClose` y `EV`. Los dos casos comparten `withWorld`
  (foto, `restoreWorld` y `worldChanged`).

Salida en rojo antes del arreglo (`pnpm test:e2e sprint26 -t "round trip"`):

```
 × sprint26 > sprint26 fm native round trip 37449ms
   → expected [] to deeply equal [ 585706 ]
 ❯ roundTrip tools/bot/e2e/sprint26-fm.e2e.ts:308:64
   expect([...(a.state.world.craft?.ingredients.keys() ?? [])]).toEqual([objectGuid])
```

Salida en verde después (`pnpm test:e2e sprint26`, Docker levantado desde el checkout principal):

```
sprint26: latencia confirmed (ms) [58,50,49,55]; outcomes SC,SC,SC,SN
restoreWorld: restaurado en 17.3 s
sprint26: vuelta al moderno con token nuevo; seq 0 -> 1
restoreWorld: restaurado en 18.0 s
 ✓ |e2e| tools/bot/e2e/sprint26-fm.e2e.ts (2 tests) 95388ms
   ✓ sprint26 > sprint26 modern fm  48462ms
   ✓ sprint26 > sprint26 fm native round trip  46924ms
 Test Files  1 passed (1)
      Tests  2 passed (2)
```

El criterio del sprint decía `1 passed`; ahora son 2 por el caso añadido. `docker compose stop` al terminar.

### 2. Historial de un resultado incierto (hallazgo 3)

- `fm/history.ts`: nueva entrada `FmUncertainEntry` (`kind: "uncertain"`) y `historyEntryFromUncertain`; el reducer
  la usa con `uncertain` y `fmTimeout` añade también una (antes no dejaba rastro en el historial).
- `selectors/fm.ts` y `es.json`: clave `fm.history.uncertain` = «Sin confirmar» (tono `refused`, el mismo gris).
  «Resultado sin confirmar» partía el título en dos líneas en la tarjeta; el velo sigue diciendo «Resultado sin
  confirmar».
- Tests: `selectFmView: uncertain entry is titled as unconfirmed, not refused`; `series times out after 15s as
  uncertain` comprueba la entrada; el snapshot de `scenario sprint26-fm reduces to snapshot` cambia solo
  `"kind": "refused"` a `"kind": "uncertain"` en la última entrada.
- Captura `sprint26-fm-uncertain-ui-linux.png` regenerada y revisada: la primera tarjeta dice «Sin confirmar» en una
  línea; el resto, igual. Las otras cuatro capturas no cambian (`pnpm exec playwright test --project=ui sprint26`:
  `2 passed (1.4m)`).

### 3. Preguntas abiertas (hallazgo 4)

Filas de la tabla del sprint actualizadas y `node sprints/_decisiones.cjs .` (después `--check`: «docs/decisions.md
al día»), como en el sprint 25:

| # | Decisión |
|---|---|
| 1 | Resuelta, provisional hasta capturar el Flash: lo que admite el servidor según T1 y el e2e de vuelta |
| 2 | Bajo, aplicada: la serie se detiene con `session` |
| 3 | Bajo, aplicada en parte: tabla generada del volcado; el aviso por discrepancia, en backlog |
| 4 | Resuelta: se mantienen 5 s y 15 s; unos 55 ms por respuesta medidos |

### Comandos finales

```
pnpm check                                    -> exit 0; Test Files 339 passed, Tests 2797 passed
pnpm exec vitest run packages/game-core/test/fm packages/game-core/test/selectors/fm.test.ts \
  packages/game-core/test/state packages/ui/test/fm packages/ui/test/panels/CraftWindow.test.tsx \
  apps/desktop/test/renderer                  -> Test Files 32 passed, Tests 268 passed
cd apps/desktop && pnpm exec electron-vite build && pnpm exec playwright test --project=ui sprint26
                                              -> 2 passed (5 capturas)
pnpm test:e2e sprint26                        -> 2 passed
node sprints/_decisiones.cjs . --check        -> docs/decisions.md al día
```

## Estilo y mejoras opcionales (no abren ronda)

- Un `refused` guardado que el servidor reenvía (reenvío a 5 s del mismo `seq`) y llega cuando ya hay otro intento en
  vuelo se tomaría como respuesta de ese intento. Solo pasa si un reenvío se cruza con un intento manual; anotado en
  el backlog.
- `fmClosing` guarda una sola sesión: si el jugador cambia de héroe durante un cierre y la otra sesión no tiene
  taller, el cierre se olvida y al volver podría salir un `YFM|S` de más antes del `EV` (inofensivo). En el backlog.
- Tras un `uncertain` del servidor, cerrar y reabrir el mismo taller devuelve `ready` con la misma sesión `unsafe`
  (el `JobAction` se reutiliza, T1) y cada `C` recibe «Sesión diferente»; el cliente lo muestra como rechazo. El
  aviso del servidor ya dice que hay que reconectar.
- El informe de T7 dice que la captura `native` sale con «Taller moderno» «deshabilitado por la mesa vacía», pero la
  prueba exige (y la captura muestra) el botón habilitado.

## Pendiente

- Aprobación por el usuario de las 5 capturas `sprint26-fm-{ready,series,history,uncertain,native}-ui-linux.png`
  (la de `uncertain`, regenerada en esta ronda).
- `sprints/reports/sprint-26.md` (informe del sprint): lo escribe el orquestador al cerrar.
- Pregunta 3: aviso y celdas que sigan al servidor si `runes` difiere de la tabla estática (backlog).
- Comparar las secuencias de «Componentes especiales», «Taller moderno» y cierre con el Flash cuando haya captura
  (pregunta 1).
