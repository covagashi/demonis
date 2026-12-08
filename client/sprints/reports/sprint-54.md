# Informe del sprint 54: interfaz limpia y moderna (HUD flotante)

Orquestador: Opus 5.5. Ejecutores: Opus (T0, T1, T7), Sonnet (T2 a T6, T8 y T9).

## Resumen (12-nov-2026)

Estado: **PARCIAL**. Todo el cliente y sus capturas están hechos y revisados; quedan por hacer el bot contra el Docker
(una pelea entera con pasar turno y temporizador), la medida de fps en el modo bajo y la pasada a mano en Firefox y Safari.
Decisiones firmadas y de ejecutor en `docs/decisions.md` (sprint 54); contrato en `docs/hud-v16.md`.

| Tarea | Estado | Commit | Qué |
|---|---|---|---|
| T0. Maqueta v16 | Hecha | `e4f2b589`, `22cf714a` | Maqueta v16b del mundo y del combate aprobada; capturas y fuente en `docs/maquetas/` |
| T1. Mundo a pantalla completa | Hecha | `dd372b3a` | 1280x800, franjas rellenas por una copia desenfocada del mapa (`Backdrop`), e2e `sprint54-world` |
| T2 y T4. Retrato, menú y sistema | Hechas | `12831542` | `FloatingHud` con `Portrait` (anillo de vida, medallas, ficha rápida), `SideMenu` con «+», `SystemButtons`; sustituyen a `Banner`, `HeartGauge`, `MenuButtons` |
| T3. Barra de hechizos | Hecha | `19c2d6c0` | Una fila de 20 casillas de 48, teclas, coste, recarga, arma en pelea, `SpellWheel` y ajuste `display.spellWheel` |
| T5 y T6. Chat, avisos, mapa | Hechas | `93efea20` | Chat plegado con `ChatFeed` y panel de cristal, `ContextHint`, `MapTitle`, minimapa plegado, chips de Autopilot, peleas y Fouiller; atajos `toggleMinimap` y `focusChat` |
| T7. Combate | Hecha | `fed1935d` | Línea de turnos con «Ronda N», retratos con anillo de vida, botón de turno redondo con el tiempo como anillo, fila de «Abandonar», ficha del luchador |
| T8. Ventanas más ligeras | Hecha | `9ae72dd1` | Marco fino (borde de 1, radio 12, `--shadow-window-soft`), cabecera plana de 32, cerrar redondo, pergamino al 97 % |
| T9. Capturas | Hecha | (este commit) | Tests adaptados, 4 solapes del HUD arreglados, capturas regeneradas y revisadas |

Contrato previo: `beec37ae` (`docs/hud-v16.md`).

## T9. Capturas y tests

### Primera pasada (`cd apps/web && pnpm exec playwright test --trace off`, con el HUD nuevo y sin tocar nada)

`145 failed, 27 passed` de 172. Clasificación de los 145:

| Clase | Nº | Qué |
|---|---|---|
| (a) solo captura | 126 | `toHaveScreenshot` como primer error: diferencia de píxeles legítima (el mundo ocupa 1280x800 y el HUD es nuevo) |
| (b) flujo del HUD viejo | 12 | Selectores o pasos que ya no existen (abajo) |
| (c) bug real del HUD nuevo | 1 visible | `sprint53-w2` (clic bloqueado por la medalla de PA). Al revisar las capturas aparecieron 4 solapes más (abajo) |
| (d) necesita servidor | 6 | `sprint15`, `sprint18`, `sprint20`, `sprint43`, y `sprint19` y `sprint30` (música) en el inicio de sesión: `ECONNREFUSED` o contenedor parado. Con `docker compose up -d` pasan; `sprint19` y `sprint30` (dos tests) quedaban además con fallos de (b) que sin servidor no se veían |

#### (b) Tests adaptados (hacen lo que haría un jugador con el HUD nuevo, sin cambiar lo que prueban)

| Test | Cambio |
|---|---|
| `sprint19` (cambio de héroe) | El nombre del héroe activo se lee en la ficha rápida del retrato (pasar el ratón por `[data-part="face"]`); el chat se abre con el botón «Chat» antes de escribir; «Héroes» se abre desde el menú «+» y su estado se comprueba con `data-pressed` |
| `sprint30` (atajo `I` en el chat) | El chat empieza plegado: se abre con el botón «Chat» |
| `sprint30` (idioma a francés) | «Yopuka · » e «Iop · » salen en la ficha rápida del retrato, no en el banner |
| `sprint27-plus-menu` | El «punto rojo» es ahora el contador `[data-part="count"]` (con «11»); el menú lleva 12 entradas (5 rápidas + 7) |
| `sprint23-friends`, `sprint23-guild`, `sprint49-guild` (3) | Amigos y Gremio se abren desde el menú «+»: ayudante nuevo `openPlusEntry(page, "friends" \| "guild" \| ...)` en `e2e/worldHarness.ts` |
| `sprint49-guild` (enlace del recaudador) | El aviso «está siendo atacado» con su enlace se ve con el chat abierto (el registro suelto no recibe clics) |
| `sprint51-hud` | «Montura» ya no es un botón de la columna: se espera a la barra «Accesos rápidos»; el chat se abre antes de agrandarlo |
| `sprint29-world-overlays` (autopilot) | El minimapa empieza plegado: se abre con un clic en el nombre del mapa antes del doble clic |
| `sprint21-inventory` | La ventana tapa la columna de botones: se cierra con su «Cerrar», no con el botón del menú |
| `sprint28-prestige` (recorte) | El recorte pasa de toda la capa del HUD (1280x800) al retrato (`[data-hud="portrait"]`, 112x129), que es lo que enseña la medalla dorada |
| `world-host` (actores y nombres al pasar el ratón) | Se pasa el ratón por «Jinete» (otro jugador), no por Dcuno: el aviso contextual no sale sobre el propio personaje (su nombre está en el retrato; `selectActorHint` lo excluye con su test) y sale sobre la cabeza en lugar de debajo |

#### (c) Bugs reales del HUD nuevo, corregidos (CSS pequeño)

| Bug | Captura donde se veía | Arreglo |
|---|---|---|
| El botón «casa de gremio» (`house-indoor`) estaba en `left 12, top 56`, bajo la medalla de PA del retrato: no se podía pulsar (`sprint53-w2: guild rights of the own house` agotaba el clic) | `sprint53-w2-house-guild` | `House.module.css`: a la derecha del retrato (`left 156, top 20`) |
| La columna del grupo y su tarjeta de invitación (`left 16, top 76`) quedaban debajo del retrato y de los chips; la invitación, además, desbordaba por la izquierda con 3 botones | `sprint23-party`, `sprint23-party-invite` | `PartyFrames.module.css`: `left 224, top 14`; la tarjeta crece en alto y los botones se parten en filas (`min-height`, `flex-wrap`) |
| El panel de logros seguidos (`top 56, right 16`) tapaba el grupo de sistema y el «+» | `sprint27-achievements-pinned` | `PinnedAchievements.module.css`: a la izquierda de la columna de menú (`right 76, top 76`) |
| La barra móvil (sprint 51) por defecto (`left 0, top 80`) tapaba el retrato y los PV | `sprint51-movable-bar` | `MovableBar.tsx`: por defecto en `top 320` (debajo de los chips) |
| Los enlaces de objeto del chat usaban `--c-chat-trade` (marrón de pergamino) sobre el cristal oscuro: ilegibles | `sprint23-chat-links`, `hud--chat--*` del catálogo | `ItemLink.module.css`: se aclaran con `color-mix` hacia el blanco (35 % el base, 55 % las rarezas), como ya se hacía con el color del canal |

Con estos cambios se regeneraron esas capturas y se volvieron a mirar.

#### (d) Necesitan el Docker de `server/`

Con `docker compose up -d` (MariaDB 3307, login 1135, game 15555): `sprint15`, `sprint18` (dos tests), `sprint20` (pelea de héroes,
54 s), `sprint43`, `sprint30` (música) y `sprint54-world` pasan; `sprint19` y los dos de `sprint30` pasaron tras la adaptación (b).
Una vez `sprint15` falló con `enlace=game:remote` justo después de que `sprint20` parase el game para restaurar el mundo
(`restoreWorld`); suelto pasa. Es una carrera entre specs, no del HUD.

### Segunda pasada (`--update-snapshots`)

`170 passed, 2 failed` (los dos de arriba: la carrera de `sprint15` y `sprint21-inventory`, que ya está adaptado). Resultado final tras
los arreglos de (c): todos los specs de `apps/web` en verde.

**Aviso para próximas regeneraciones:** `maxDiffPixelRatio` es 0,002 y con `--update-snapshots` (modo `changed`) Playwright no reescribe
una captura que ya pasa dentro de esa tolerancia. El cambio de color de los enlaces del chat (unos cientos de píxeles) no se reescribió
hasta borrar las capturas y regenerarlas. Si un cambio solo toca texto pequeño, hay que borrar el PNG a mano.

### Capturas de `test:ui` revisadas

Se cambiaron 167 PNG de `apps/web/e2e/**`; se miraron todas en hojas de
cuatro (2x2 a 640x400) con ImageMagick, y las de los arreglos a tamaño completo. En el estilo del HUD todas coinciden con la maqueta
(`docs/maquetas/capturas/54-*.webp`). Lo que se revisó en cada grupo y el veredicto:

| Capturas | Qué muestra | Veredicto |
|---|---|---|
| `fight-*` (8: placement, move-reach, points, spell-preview, creatures, fx-30 f0/f10/f30) | Mundo de combate sin HUD (`hideHud`) a 1280x800 con las franjas desenfocadas arriba y abajo | Bien. Las franjas son grises casi planas porque el mapa es claro; es el `Backdrop` de la T1 |
| `fight-hud-placement`, `-turn-mine`, `-turn-other` | Combate con el HUD v16b: línea de turnos con «Ronda N» o «Colocación», retratos con anillo, botón redondo (Listo verde, Pasar turno naranja, Esperando gris), fila de «Abandonar», chip del reto | Bien, coincide con `54-combate-*` |
| `heroes*` (14) | Panel Héroes a la derecha sobre la columna de botones y el grupo de sistema (las ventanas van encima del HUD), registro suelto del chat a la izquierda | Bien. El panel tapa la columna: es el comportamiento de las ventanas |
| `hud-world`, `hud-empty-bar`, `hud-empty-chat`, `hud-actor-menu` | Mundo con el chat abierto (panel de cristal 400x330), barra de 20 casillas, menú del actor | Bien |
| `move-*` (5) | Menús de zaap y de recurso, caminata (sin HUD) | Bien |
| `sprint21-*` (5), `sprint22-*` (4), `sprint24-*` (10), `sprint25-*` (6), `sprint26-*` (5), `sprint27-*` (8), `sprint28-*` (12), `sprint46-*` (2), `sprint48-*` (6), `sprint49-*` (6), `sprint52-*` (4), `sprint53-*` (22) | Ventanas con el marco fino (borde de 1, cabecera plana de 32, cerrar redondo, pergamino al 97 %) sobre el mundo con el HUD nuevo | Bien: sin piezas rotas ni vacías; el retrato y el «+» quedan a la vista salvo bajo las ventanas de la izquierda y de la derecha, que los tapan como cualquier ventana |
| `sprint23-chat-*` (3), `sprint51-chat`, `sprint51-chat-min`, `sprint51-bubble`, `sprint51-think`, `sprint51-banner`, `sprint51-turn` | Chat abierto con pestañas, privado y enlaces; chat agrandado y plegado; bocadillos; barra con objetos; ilustración de turno | Bien tras aclarar los enlaces de objeto (ver (c)) |
| `sprint23-party`, `sprint23-party-invite` | Marcos del grupo e invitación | Corregida: antes tapaban el retrato; ahora a la derecha de los chips y la invitación parte los botones en filas |
| `sprint27-achievements-pinned` | Logros seguidos | Corregida: antes tapaba el grupo de sistema y el «+» |
| `sprint51-movable-bar` | Barra móvil | Corregida: antes tapaba el retrato |
| `sprint53-w2-house-guild` | Casa de gremio con su botón | Corregida: el botón «casa» queda a la derecha del retrato |
| `sprint28-banner-prestige-xp` | Retrato con la medalla dorada del 25 % de rango | Bien (recorte nuevo de 112x129) |
| `sprint29-*` (frigost 6, gladiatrool 3, quests 2, overlays 3), `sprint30-*` (6) | Mapas de Frigost (sin HUD), Gladiatrool con barra de hechizos, misiones, chip de Autopilot, noche, Opciones | Bien. Los mapas más pequeños que 1280 (20605, 20620, La Aldea) dejan columnas negras y un halo gris a los lados: es el `Backdrop` de la T1 con mapas de 960 de ancho; no es del HUD |
| `sprint50-*` (6) | Retos, ficha del luchador, peleas del mapa, bandera, espadas | Bien |
| `tactic`, `world-host` (error, carga) | Modo táctico y estados del mundo | Bien |

### Catálogo de `@dc/ui` (Ladle)

```
cd packages/ui && pnpm exec ladle build
pnpm exec playwright test -c visual/playwright.config.ts --update-snapshots
122 passed (1,1 min)
```

(`pnpm test:visual` hace `ladle build && playwright test`; las banderas se pasan al comando entero, por eso se ejecutó el segundo
paso por separado con `--update-snapshots`.)

- 24 capturas cambiadas (`componentes--window--*` 3, `fight--hud--*` 7, `fight--result-*` 6, `hud--chat--*` 8) y 34 nuevas (`FloatingHud` 11,
  `Portrait` 4, `SideMenu` 3, `SystemButtons` 2, `StatusColumn` 2, `MapTitle` 2, `ChatFeed` 3, `ContextHint` 5, `fight--hud--many-fighters`
  y `spectator`). `SpellWheel`, `TurnButton`, `FightActions` y `FightStatus` no tienen historia propia: salen dentro de
  `FloatingHud` (`spell-wheel-open`, `spell-wheel-fight`) y de `fight--hud--*`.
- 7 capturas huérfanas (`hud--banner--*`) borradas con `git rm`: `Banner` ya no existe. `MapInfo`, `HeartGauge` y `MenuButtons` no tenían
  capturas propias.
- Las 58 se revisaron en hojas de cuatro. Las historias de `HUD/*` salen sin artworks (el catálogo no tiene caras ni iconos reales: retrato
  y casillas son estrellas y círculos oscuros), como las de antes. Veredicto: bien. Notas: la historia `SystemButtons/Muted` no pasa
  `onExit` y por eso no lleva el botón de salir (a propósito); `MapTitle/Fight` aún enseña la pastilla «En combate», que la T7 quitó de la
  app pero sigue en el componente (ver Pendiente).

## Comandos y salida resumida

```
cd apps/web && timeout 3000 pnpm exec playwright test --trace off                  # 145 failed, 27 passed (sin Docker; 8 necesitan servidor)
cd ../server && docker compose up -d                                                # mariadb, login, gateway, game
pnpm exec playwright test ... e2e/sprint15 e2e/sprint18 e2e/sprint19 e2e/sprint20 e2e/sprint30.spec e2e/sprint43 e2e/sprint54
                                                                                    # 9 passed, 3 failed (HUD viejo, adaptados)
pnpm exec playwright test --trace off --update-snapshots                            # 170 passed, 2 failed (carrera de sprint15 e inventario, adaptado)
... (arreglos de (c) y regeneración de sus capturas)                                # todos en verde
cd packages/ui && pnpm exec ladle build && pnpm exec playwright test -c visual/playwright.config.ts --update-snapshots
                                                                                    # 122 passed
pnpm check                                                                          # ver abajo
```

`pnpm check` (biome, tokens, i18n, tsc, dependency-cruiser y knip en verde; `biome check --write` reordenó 3 imports de los tests): vitest
`503 de 504 ficheros, 4296 de 4297 tests` con `--testTimeout=120000`. La máquina iba con carga 12 a 22 (un `godot --write-movie` de otra sesión),
y con el tiempo por defecto fallaron por el límite de 5 s pruebas de rendimiento y de fuzz que no tocan este sprint (`lineOfSight`, `zones`,
`lang-translate`, `never-throws`, `GameLayout`, `pathfinding`: «1000 random queries under 1s»); cada una pasa suelta
(`pathfinding` en 1,9 s, las otras cinco `31 passed`). Conviene repetir `pnpm check` con la máquina libre.

## Desviaciones del contrato (`docs/hud-v16.md`)

- Los ajustes viven en `display.*` y no en `hud.*`: `display.chatFolded`, `display.minimapOpen`, `display.spellWheel`,
  `display.contextHints`, `display.showCoords`.
- La tecla de «Listo» en el aviso de la colocación es la de `passTurn` (F1 por defecto), no Intro (que desde la T5 abre el chat).
- El aviso contextual sustituye a la etiqueta de nombre del mundo fuera de pelea (`hoverLabel: false`); no sale sobre el propio personaje
  (su nombre y su menú están en el retrato) y se pierde el color por alineación del texto.
- Sin pastilla «En combate» (T7) y sin botón de arma en la barra de pelea más allá de la primera casilla.
- La rueda de hechizos no tiene tecla por defecto (`W` es de Amigos) y el ajuste `display.spellWheel` arranca apagado.
- Posiciones que el contrato no fijaba y que esta tarea ha decidido (por solape): marcos del grupo `left 224, top 14`; logros seguidos
  `right 76, top 76`; barra móvil por defecto `top 320`; botón de la casa de gremio `left 156, top 20`.

## Pendiente

- **Bot contra el Docker** (12-nov, tras la T9): `pnpm exec vitest run --project e2e tools/bot/e2e/sprint04-enter.e2e.ts tools/bot/e2e/sprint16.e2e.ts tools/bot/e2e/sprint17-fight.e2e.ts`
  da 21 de 23: pasan la pelea entera (`sprint17`: duelo con colocación, turnos, hechizo y abandono; PvM contra un grupo hasta `GE` y
  vuelta al mundo con `GC1`) y el chat (`sprint16`, incluido el chat entre dos cuentas). Los dos de `sprint04` que entran sin nombrar
  personaje fallaban porque `dctest1` tiene un segundo personaje («Tinstastaand», id 46), que no se toca. Por indicación del usuario se
  crea una cuenta propia, `dctest9` con «Dcnueve» (id 47; `test-accounts.sql`, `TEST_CHARACTERS`, contraseña por defecto `dctest1` a
  `dctest9`), y esos dos tests la usan: `sprint03` y `sprint04` dan 9 de 9 contra el Docker. Tests del bot: 121 de 121.
- **Equipos modestos**: medir los fps del mundo en el modo bajo con la capa nueva (hace falta el equipo de pocas prestaciones).
- **Firefox y Safari a mano** (`docs/qa-release.md`).
- **Ventanas sobre el HUD**: resuelto (decisión del usuario, 12-nov: «como mejor veas»). Las ventanas se abren y se arrastran
  dentro de una zona segura sin la columna de botones (76 a la derecha) ni la barra (86 abajo): `fitWindowPosition` y
  `dragWindowPosition` en `packages/ui/src/components/Window/geometry.ts`. Por la izquierda pueden seguir saliendo en parte del lienzo;
  el retrato puede quedar debajo de las ventanas de la izquierda (la Ficha ya muestra sus datos). 15 capturas de ventanas regeneradas
  y revisadas.
- **`MapTitle` con `fight`**: el componente conserva la pastilla «En combate» (y su historia de Ladle) aunque la app ya no la usa desde la T7.
  Se puede borrar en el sprint 55.
- **Franjas del `Backdrop` con mapas pequeños**: arreglado en `6ab0cf91`. La copia se toma del rectángulo del mapa (`camera.maskRect()`),
  se estira hasta cubrir el lienzo y lleva un desenfoque horneado (antes, a 24 aumentos, se veía la rejilla de texeles). Capturas de
  Frigost, misiones, opciones, casa de gremio y vista previa moderna regeneradas y revisadas.
- **Entorno lento**: con la máquina cargada por otros procesos, `toHaveScreenshot` tardaba más de 5 s en la enciclopedia y la artesanía
  (margen de 30 s en esos dos specs) y la puerta de 5 s de la réplica de `preGame` («Nombre ya usado o no válido») vencía antes del clic.
  `preGame` pasó en la T9 con el mismo código; queda como inestable con carga.
- **`pnpm test:ui` en Windows y macOS**: no aplica (solo web).
