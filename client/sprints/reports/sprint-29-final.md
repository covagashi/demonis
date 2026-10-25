# Sprint 29, revisión final (ronda 1)

Revisor: OPUS (`s29_final`, Opus 5.5). Fecha: 25-oct-2026. Base revisada: `824096cc..55e636d7` (T1 a T13, con T6-review y
T11-fix). Árbol de trabajo: worktree propio con `git log -3` en «sprint-29: merge T13».

## Resumen

Cuatro hallazgos de corrección o de requisitos, los cuatro arreglados en esta ronda con test (rojo antes donde aplica): la
reconexión con una confirmación de Gladiatrool pendiente, las paradas reales del Autopilot que no se reconocían, el título
«null (La Bourgade)» y el entregable `AutopilotChip`, que no tenía tarea. Los merges a mano de los ficheros compartidos no
perdieron nada. El sprint no rompió ninguna captura que pasara en `824096cc`; las 7 que ya fallaban por la evolución aprobada
del HUD se regeneraron y se miraron una a una. El e2e `sprint29` pasa contra el Docker y deja Dcuno y Dctres igual que los
encontró. No hace falta ronda 2.

## Hallazgos de corrección y requisitos

| # | Hallazgo | Gravedad | Estado |
|---|---|---|---|
| 1 | Reconexión con confirmación de Gladiatrool pendiente: el cliente se quedaba en `entering` | Corrección (caso raro) | Arreglado |
| 2 | Paradas del Autopilot del servidor Kotlin que no paraban el estado (hasta 15 s de Autopilot «activo» fantasma) | Corrección | Arreglado |
| 3 | Título de zona «null (La Bourgade)» en el HUD y en el mapa del mundo | Corrección (requisito del punto 4) | Arreglado |
| 4 | Entregable `packages/ui/src/hud/AutopilotChip/*` inexistente; `autopilotCancel` sin ninguna UI | Requisito (entregables, DoD) | Arreglado |

### 1. Reconexión con confirmación pendiente (caso pendiente de la revisión de T6)

Es realista solo en un caso raro, pero entonces el cliente queda bloqueado sin salida: el servidor guarda la espera por
personaje en memoria (`GladiaRuntime.kt:243`, `pending`) y no la borra al desconectar (las únicas `pending.remove` están en
`view` y en las transacciones, `GladiaRuntime.kt:791, 1111-1252`). Con el personaje ya elegido, `GameClient.java:190-194`
contesta `BN` a todo salvo `YGA|view`, también a `YSS1` y `GC1`, y el cliente se quedaba en `entering` para siempre.
Arreglarlo cuesta poco:

- `state/gladiatrool.ts`: `isEnteringBn` (un `BN` con `phase === "entering"`, personaje elegido y sin espera) abre una espera
  del servidor (`requestId` `server-pending`, `action` `enteringBn`). `autoReplies` ya pide `YGA|view` para esas esperas y la
  puerta y los reintentos de T6 funcionan igual.
- `session/autoReplies.ts`: el `YGS` que cierra una espera `enteringBn` en `entering` repite `YSS1` y `GC1`.
- En la entrada normal no llega ningún `BN` entre `ASK` y `GDK`: comprobado en las 29 entradas de `fixtures/`
  (`node /var/tmp/s29_final-scripts/bnenter.cjs fixtures` → `entries 29 hits 0`). Pregunta abierta 14.

Tests nuevos en `packages/game-core/test/session/outboundGate.test.ts` («session outbound gate (reconexión)»). En rojo antes:

```
 × session outbound gate (reconexión) > BN while entering asks view and enters again after the YGS
     → expected null not to be null
      Tests  1 failed | 19 passed (20)
```

Después: 20 de 20, y `test/session` más `test/state` de `game-core` 269 de 269.

### 2. Paradas del Autopilot (T3)

T3 amplió la lista del sprint con los textos de T1, pero el Kotlin cierra la ruta con más avisos «Autopilot : …» que no casaban
con ninguna palabra clave (`AutopilotManager.kt:104, 233, 317-463`: `removeSession` con aviso siempre termina la ruta): «ya
hay un cálculo de ruta en curso», «interrumpido por un error interno», «combate iniciado», «acuse de fin de movimiento no
recibido», «carga del nuevo mapa no confirmada por el cliente», «map inattendue», «route desynchronisee», «sortie
inaccessible» (la lista tenía «inaccesible» con una sola s), «transition interrompue», «la celda no ha cambiado de mapa» y
«mouvement interrompu». El estado seguía activo hasta los 15 s de inactividad. Arreglo: diez palabras clave más en
`AUTOPILOT_STOP_RULES` (`state/navigation.ts`, el único sitio). Los textos que no paran («Autopilot activo : …», «Navigation :
sortie haut selectionnee.», «Búsqueda terminada : …») siguen sin parar.

Test: los once textos añadidos a `STOPS` de `packages/game-core/test/state/navigation.test.ts`. En rojo antes:

```
   × autopilot server texts > stops on cs<font color='#B9121B'><b>Autopilot :</b> ya hay un cálculo
   ... (11 en total)
      Tests  11 failed | 31 passed (42)
```

Después: 42 de 42. El resto de T3 se comprobó sin hallazgos: `YEQ` sale solo en la transición de mapa no cargado a cargado,
en `world` y fuera de pelea (`autoReplies`, `map.loaded`); `GKK` de los `GA` del servidor lo manda el planificador; el replay
y los escenarios no cuentan `YEQ`; el e2e del bot pasa.

### 3. «null (La Bourgade)»

El lang es da al área 48 (Frigost) el nombre literal `"null"` y había dos sitios que componían el título: `MapInfo` (HUD) y
`locatePlayer` del mapa del mundo. Arreglo: `langName` (vacío si falta o vale `"null"`) y `mapZoneTitle` («Área (Subárea)» u
omite el nombre vacío) en `selectors/hud.ts`, exportados desde `@dc/game-core`; los usan `selectMapInfo`, `MapInfo` y
`selectWorldMapView`. Pregunta abierta 16.

Tests (`hud.test.ts` con el mapa 20605 añadido a `hudLang.ts`, `worldMap.test.ts` y `MapInfo.test.tsx`). En rojo antes:

```
   × selectWorldMap > selectWorldMapView omits an area named null (Frigost)
   × selectMapInfo > drops area names that the lang gives as the text null (Frigost)
   × selectMapInfo > mapZoneTitle joins area and subarea and omits empty names
   × MapInfo > MapInfo: omits an empty area name (Frigost, area null in the lang)
      Tests  4 failed | 36 passed (40)
```

Después: 40 de 40 (y 126 de 126 en `test/selectors`). Capturas regeneradas: `sprint29-quests` y `sprint29-quests-empty` (el
título pasa a «La Bourgade»; la diferencia era menor del 1 % y pasaban sin regenerar).

### 4. `AutopilotChip`

La tabla de entregables pide `packages/ui/src/hud/{CompanionBadge,FrigostSearchButton,AutopilotChip}/*`, pero ninguna tarea lo
asignó y no existía; la intención `autopilotCancel` de T3 no tenía ningún botón (solo se cancelaba moviéndose). Hecho:
`packages/ui/src/hud/AutopilotChip/` (pastilla arriba en el centro del mundo, «Autopilot hacia x, y» o «hacia el borde del
mapa» tras `YED`, botón «Cancelar» que llama `autopilotCancel`), cableado en `ActiveHudLeft` con `state.demonis.autopilot`.
Sin maqueta: pregunta abierta 15. Tests `packages/ui/test/hud/AutopilotChip.test.tsx` (3) y captura nueva
`sprint29-autopilot-chip-ui-linux.png` en `sprint29-world-overlays.spec.ts` (doble clic en el minimapa de la réplica de 7411,
pastilla «Autopilot hacia 1, -21 / Cancelar», y «Cancelar» la quita). Mirada.

## Comprobado sin hallazgos

- **Merges a mano.** `reduce.ts` encadena `reduceNavigation` tras el taller, `reduceQuests` al final de la base y fuera de todo
  `reduceGladiatrool` (con el estado previo) y `reduceGladiatroolOpen`. `autoReplies` cubre `YEQ` tras la carga, los avisos de
  misión (`info.message` y `chat.server` con el diario abierto), el `cs` de SQL incierto y el `BN` inesperado (`basic.noop`).
  `intents/index.ts` y `types.ts` registran y despachan las 13 intenciones nuevas (T2, T3, T6, T7); `registry.ts` las entradas
  `QUEST`, `GLADIATROOL` y `NAVIGATION`; `state/{types,initial}.ts` los cinco campos nuevos de `demonis` y `quests`; `Banner`
  pinta insignia, `.fouiller` y menú «+»; `ActiveHud` cablea compañero, doble clic del minimapa, `.fouiller` y «Misiones»;
  `main.tsx` monta `QuestsHost` y `GladiatroolHost` y carga `quests`; `WorldMapHost` tiene a la vez «Ir a» (T3) y la casilla
  pedida por el diario (T4).
- **Puerta de salida (T6) frente a T2, T3 y T10.** `QL`/`QS` del diario salen por `sendSpaced`, que pasa por `sendAuto` y se
  retiene con la puerta cerrada; `GKK` del planificador, igual (revisión de T6). `YEQ`, `GD` y `GI` son respuestas
  automáticas y no pasan por la puerta: en el `start` normal el servidor no está bloqueado y con una confirmación real el `BN`
  que reciben no se toma por inesperado (la espera ya está abierta). El velo de T10 cubre las tres esperas del servidor
  (`unexpectedBn`, `serverPending` y ahora `enteringBn`, que usa el mismo `requestId`).
- **T13.** `admitModernDecor` exige la entrada en `demonis/modern-terrain/index.json` (los 152 del loader), 15x21, 595 celdas y
  coincidencia de `graphics`; sin entrada, `decorFor` devuelve `null` y `WorldView` sigue el camino de siempre (`preloadMap`
  con la biblioteca global, sin `modern`, `EdgeOverlay` sin `mapSuns`). Las capturas de 21605, 21826, 21900, 20694, `world-host`
  y `move` no cambian. Coexistencia con T8: en un mapa moderno `EdgeOverlay` recibe `suns` y no dibuja soles propios; las
  franjas siguen.
- **T6, T7, T9, T10:** sin hallazgos más allá de lo ya revisado por tarea.
- Ningún `TODO`, `.skip`, `.only` ni `@ts-ignore` nuevo.

## Capturas Playwright frente a la base

`git archive 824096cc client` a `/var/tmp/s29_final-base`, `pnpm install`, `electron-vite build` y el proyecto `ui` entero en los
dos árboles (el de `HEAD` ya con los arreglos 3 y 4):

| Árbol | Resultado | Fallan |
|---|---|---|
| `824096cc` | 11 failed, 89 passed | `sprint15`, `sprint18-fight`, `sprint19`, `sprint20` (necesitan el servidor), `fightHud` 3, `hud` 3, `heroes` compositions |
| `HEAD` | 12 failed, 7 skipped, 106 passed | los 11 anteriores más `sprint29 autopilot` (captura nueva aún sin PNG) |

`world-host` (5) y `world-perf` (3) pasan en los dos árboles: la deriva de `world-host` que citaban T4 y T8 en `71608ed8` no se
reproduce aquí. Los 7 saltados son los SSIM contra el Flash de T11 (sin capturas del Flash).

Las 7 que ya fallaban se miraron con su `diff` y su `actual`: las diferencias son solo la evolución aprobada del HUD (pestañas
del chat del sprint 23, botones de menú habilitados y menú «+» del 27, botón «Misiones» activo de este sprint) y, en Héroes, la
lista de equipos guardados 2 px más arriba y sin barra interna. Ningún defecto. Regeneradas borrando antes la PNG, y miradas:

- `hud.spec.ts-snapshots/hud-world-ui-linux.png`, `hud-empty-bar-ui-linux.png`, `hud-actor-menu-ui-linux.png`
- `fightHud.spec.ts-snapshots/fight-hud-placement-ui-linux.png`, `fight-hud-turn-other-ui-linux.png`,
  `fight-hud-turn-mine-ui-linux.png`
- `heroes.spec.ts-snapshots/heroes-compositions-ui-linux.png`
- `sprint29-quests.spec.ts-snapshots/sprint29-quests-ui-linux.png`, `sprint29-quests-empty-ui-linux.png` (hallazgo 3)
- Nueva: `sprint29-world-overlays.spec.ts-snapshots/sprint29-autopilot-chip-ui-linux.png` (hallazgo 4)

`hud: right click…` esperaba «Intercambiar» con `aria-disabled="true"`. Desde el sprint 22 `requestTrade` existe y
`selectActorMenu` lo ofrece activo fuera de pelea (`selectors/actorMenu.ts:76-84`), que es lo correcto: la aserción pasa a
`not.toHaveAttribute("aria-disabled", "true")`. Después, `hud`, `fightHud` y `heroes` 13 de 13 y `sprint29-quests` con
`sprint29-world-overlays` 7 de 7, sin `--update-snapshots`.

## E2E y estado de las cuentas

Antes de levantar nada se comprobó la BD tras el e2e interrumpido de T12: Dcuno nivel 10 en 10298/314, Dctres y Dcdos nivel 1
en 10298/314; `demonis_frigost_quest_state` 8 filas, todas del personaje 30 (las de T1), `demonis_frigost_receipt` 9 (las de
T7), `demonis_gladia_receipts` 134 (las de T1), `demonis_gladia_accounts` 1. Ninguna misión de Frigost ni objeto de Gladiatrool
o de compañero (jeton 12804, signos 172944 a 172951) en Dcuno o Dctres. Respecto a la huella de T7, Dcuno tiene 22121 de XP (antes
19709), 2980 kamas (antes 2992) y cuatro objetos nuevos de botín (plantillas 6571, 289, 285 y 311): restos probables de la
ejecución interrumpida, sin foto para deshacerlos. Se da por estado limpio razonable (no afectan a ningún e2e).

```
DOCKER_HOST=… docker compose up -d          (server/)
pnpm test:e2e sprint29
 ✓ sprint29 > sprint29 quests and navigation  67776ms
 ✓ sprint29 > sprint29 gladiatrool  59049ms
      Tests  2 passed (2)
docker compose stop
```

Después del e2e la consulta da exactamente los mismos valores (XP, kamas, mapa, celda y `md5(objets)` de los tres personajes y
los cuatro recuentos de las tablas de Frigost y Gladiatrool).

## Estilo y mejoras opcionales (no abren ronda; en `docs/backlog.md`)

- En un mapa moderno, un sol del loader cuya celda no viene en el `YEM` de su borde no recibe el clic (la franja sí).
- La parada del Autopilot por `cs` sigue siendo una lista de palabras; en el Kotlin todo aviso «Autopilot :» sin «activo» cierra
  la ruta, que sería una regla más robusta.
- `YEQ` (y `GD`/`GI`) salen como respuesta automática con la puerta cerrada; inofensivo hoy, se podría retener `YEQ`.
- La capa «Misiones en curso» del mapa del mundo sigue vacía aunque ya hay diario y coordenadas de objetivos.
- Las tres mejoras opcionales de la revisión de T6 (caracteres de control en `arg`, constantes repetidas en `onGladiaTimer`,
  cola retenida sin tope), que no estaban en el backlog.

## Comandos finales

```
pnpm check                                                       -> exit 0; Test Files 389 passed, Tests 3296 passed
                                                                    (golden.test.ts.snap sin cambios)
pnpm exec vitest run packages/game-core/test/session/outboundGate.test.ts      -> 20 passed (1 rojo antes)
pnpm exec vitest run packages/game-core/test/state/navigation.test.ts          -> 42 passed (11 rojos antes)
pnpm exec vitest run packages/game-core/test/selectors packages/ui/test/hud/MapInfo.test.tsx   -> 126 + 5 passed (4 rojos antes)
pnpm exec vitest run packages/ui/test/hud/AutopilotChip.test.tsx               -> 3 passed
cd apps/desktop && pnpm exec electron-vite build
xvfb-run -a pnpm exec playwright test --project=ui                -> base 11 failed / 89 passed; HEAD 12 failed / 106 passed / 7 skipped
xvfb-run -a pnpm exec playwright test --project=ui e2e/visual/hud.spec.ts e2e/visual/fightHud.spec.ts e2e/visual/heroes.spec.ts  -> 13 passed
xvfb-run -a pnpm exec playwright test --project=ui sprint29-quests sprint29-world-overlays   -> 7 passed
pnpm test:e2e sprint29                                            -> 2 passed
node sprints/_decisiones.cjs .                                    -> preguntas 14 a 16 en docs/decisions.md
```

## Pendiente

- Comparación con el cliente Flash (T1 paso 6, T11 paso 1): sin Flash en esta máquina.
- Capturas solo de Linux.
- `sprints/reports/sprint-29.md` (informe del sprint): lo escribe el orquestador al cerrar.
