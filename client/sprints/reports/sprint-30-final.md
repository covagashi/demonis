# Sprint 30, revisión final (ronda 1)

Revisor: OPUS (`s30_final`, Opus 5.5). Fecha: 28-oct-2026. Base revisada: `2299d750..c6477244` (T1 a T10, con T5-freq, T6a y
T6b). Árbol de trabajo: el principal, rama `main`.

## Resumen

Nueve hallazgos de corrección o de requisitos, los nueve arreglados en esta ronda con test (rojo antes donde aplica): los tres
cambios de comportamiento de T6b (`Enter` en diálogos destructivos, `Enter` del taller de forjamagia y el `Espacio` de
`passTurn`), dos huecos de montaje (la ventana «Opciones» de la app sin `AudioManager`, el idioma de los datos del juego sin
recarga en caliente) y cuatro regresiones que el sprint metió en las capturas y e2e de otros sprints (el streaming de la música
impedía llegar a `networkidle`, el `BD` del ciclo día/noche se mandaba al cambiar de héroe, el `Ctrl+G` retirado y las 8
historias `hud--chat--*` del catálogo). `pnpm check` y `pnpm test:ui -- sprint30` en verde; el proyecto `ui` completo queda sin
fallos propios del sprint. Queda una observación para la ronda 2 (una ejecución de seis de la captura de noche salió sin teñir).

## Hallazgos de corrección y requisitos

| # | Hallazgo | Gravedad | Estado |
|---|---|---|---|
| 1 | `Enter` confirmaba cualquier `Dialog`, también borrar personaje, abandonar el combate o liberar una montura | Corrección | Arreglado |
| 2 | `Enter` del taller de forjamagia ya no fusionaba (`mergeRune` sin tecla) | Corrección (regresión del sprint 26) | Arreglado |
| 3 | Quitar el `Espacio` alternativo de `passTurn` en Atajos no lo desactivaba | Requisito (atajos configurables) | Arreglado |
| 4 | La ventana «Opciones» de la app recibía `audio = null`: «No hay salida de audio» y «Probar sonido» deshabilitado con el audio en marcha | Requisito (T7) | Arreglado |
| 5 | Cambiar de idioma no recargaba `LangData`; los héroes conectaban siempre en `es` | Requisito (contexto «i18n», T5 paso 2) | Arreglado |
| 6 | La música en streaming deja abierta una petición `dca:`: 10 capturas de `hud` y `heroes-ii` agotaban `networkidle` | Corrección (regresión de T6a) | Arreglado |
| 7 | El ciclo día/noche mandaba `BD` al cambiar de héroe (`sprint19 switch hero` y `HeroesHost: switching sends no packet`) | Corrección (invariante I5 del sprint 19) | Arreglado |
| 8 | `world-host` seguía pulsando `Ctrl+G`, retirado por T6b | Requisito (e2e de otro sprint) | Arreglado |
| 9 | 8 historias `hud--chat--*` del catálogo distintas de su línea base; `pnpm test:ui` fallaba en su primer paso | Requisito (criterio de aceptación) | Regeneradas |

### 1. `Enter` en diálogos destructivos

Antes del sprint `Dialog` no atendía `Enter`; T6b le dio `acceptDialog` a todos. Base UI enfoca el primer botón (Cancelar), así
que el caso normal cancelaba, pero con el foco fuera de un botón (clic en el texto, foco devuelto al popup) un `Enter` suelto
borraba un personaje de nivel menor que 20, abandonaba la pelea o liberaba una montura. Arreglo: prop `acceptOnEnter` en
`packages/ui/src/components/Dialog/Dialog.tsx`, por defecto `tone !== "danger"`. Todos los destructivos ya usan
`tone="danger"` (`DeleteDialog`, `LeaveButton`, `MountPanel` liberar y castrar, `GuildPanel` expulsar y dejar, `HeroCard`
quitar, `ConnectionsSection` desactivar, `CompositionsSection` borrar equipo), así que no hace falta tocarlos uno a uno. La
respuesta secreta de `DeleteDialog` sigue confirmando con `Enter` desde su campo, como antes del sprint. Pregunta abierta 6.

Test: `consumers.test.tsx` «acceptDialog key does not confirm destructive dialogs» (danger sin aceptar, `acceptOnEnter`
explícito en los dos sentidos).

### 2. `Enter` del taller de forjamagia

El lang no trae tecla para `MERGE_RUNE` y T4 dejó `mergeRune` sin defecto; el `Enter` del sprint 26 dejó de fusionar. Arreglo:

- `registry.ts`: `mergeRune` con `Enter` por defecto (ampliado, como `passTurn` con `Espacio`). No choca: `fm` no solapa con
  `dialog` ni con `chatInput` (`validateBindings` sin conflictos con los defectos).
- `settingsRuntime.ts`: orden de contextos `codePad`, `dialog`, `fm` (antes `fm` iba delante de `dialog`, y un diálogo modal
  abierto sobre el taller habría fusionado en vez de confirmar).
- `FmWindow.tsx`: el manejador solo fusiona con el foco dentro de `[data-fm-root]` y fuera de un botón, campo o fila, la regla
  exacta del sprint 26; si no, devuelve `false` y la tecla sigue su curso.

Tests: `registry.test.ts` (excepción de `mergeRune` con `Enter`), `match.test.ts` «resolveAction: Enter merges a rune in fm and
a dialog over fm wins», `FmWindow.test.tsx` (fusiona con el foco en el taller; «mergeRune leaves Enter to its controls and to the
rest of the app») y `shortcutContext.test.ts` (orden nuevo). En rojo antes, con el registro de `HEAD`:

```
   × resolveAction > resolveAction: Enter merges a rune in fm and a dialog over fm wins
   × registry > registry defaults match lang SSK layout 3
      Tests  2 failed | 21 passed (23)
```

### 3. `Espacio` de `passTurn`

El manejador dejaba pasar el `Espacio` y `WorldInput` pasaba turno al soltarlo siempre. Arreglo: `WorldInput.armSpacePass()`;
el manejador de `passTurn` lo llama cuando el despachador reconoce `Espacio` como atajo (modificadores exactos, contexto y foco
incluidos) y `keyUp` solo pasa turno si estaba armado. El paneo con `Espacio` del sprint 12 no cambia. Quitar o cambiar el
alternativo en Atajos lo desactiva; `Mayús+Espacio` ya no pasa turno.

Test: `WorldInput.fight.test.ts` «passTurn space follows the shortcut assignment» con el despachador real. En rojo antes (sin
la condición de armado):

```
   × WorldInput fight > WorldInput fight: space released without dragging passes the turn
   × WorldInput fight > passTurn space follows the shortcut assignment
      Tests  3 failed | 8 passed (11)
```

### 4. «Opciones» sin `AudioManager`

T7 dejó `OptionsHost` con `audio = null` a la espera de T6, y T6a montó el audio sin pasárselo. Arreglo: `startAudio.ts` publica
el gestor en marcha (`getAudioManager`, `useAudioManager`, se limpia en `stop()`) y `OptionsHost` lo usa si no recibe `audio`.
Test nuevo `apps/desktop/test/renderer/panels/optionsHost.test.tsx` («Probar sonido» toca `CLICK`; tras `stop()` vuelve «No hay
salida de audio»). En rojo con el `OptionsHost` de `HEAD`: `1 failed (1)`.

### 5. Idioma de los datos del juego en caliente

El contexto pide «Cambiar el idioma recarga `LangData` y vuelve a pintar; los paquetes ya recibidos no se piden de nuevo». T6a lo
dejó en el backlog. Arreglo:

- `game-core`: `Session.setLang?(lang)` (las intenciones siguientes usan el `LangData` nuevo; el estado no se toca).
- `apps/desktop/src/renderer/session/langSwitch.ts`: `createLangSwitcher` carga el idioma con `loadLang` (respaldo por familia y
  `lang-overrides`), lo reparte a las sesiones del registro y avisa; una respuesta vieja se descarta y un fallo de carga deja el
  vigente.
- `main.tsx`: `Root` sigue `general.language`, repinta con el `LangData` nuevo (hosts, mundo, Héroes y `ShellServices` con
  `actorLang` nuevo) y las sesiones de héroes nuevas nacen con él. El lanzador de Héroes manda `general.language` en el login de
  cada conexión nueva (`HeroLauncherDeps.language`).

Tests: `langSwitch.test.ts` (2), `launcher.test.ts` «hero login uses the language setting of each new connection» y el e2e
`sprint30` caso 5 ampliado: el banner pasa de «Yopuka · nivel 95» a «Iop · niveau 95» sin reiniciar (clase 8 del lang `fr`). Lo
que queda (textos ya compuestos en el estado, héroes ya conectados) está en `docs/backlog.md`.

### 6. Música en streaming y `networkidle`

Con el audio montado (T6a), el `<audio>` de la música en bucle mantiene una petición `dca:` abierta y las capturas que esperan
`networkidle` (`hud` 4, `heroes-ii` 6) agotaban los 30 s. Arreglo: `createWebAudioDeps(win, { streamMusic })`; con `false` el
elemento nace sin `src` y su `play()` falla en silencio, pero el gestor sigue llevando qué música toca (`stats()`). `main.tsx` lo
apaga en modo de pruebas y con el reloj fijo de las capturas (`DC_TEST_CLOCK`); la app normal no cambia. El caso 4 del e2e
(música de la principal, ambiente de la visible) sigue pasando con `stats()`. Test: `settingsSource.test.ts` «music element
streams its url unless streamMusic is off». Comprobado: `hud.spec.ts` 4 de 4 tras el cambio (antes 4 `TimeoutError`).

### 7. `BD` al cambiar de héroe

`useDaylight` pedía la hora por la sesión visible, también al cambiar de héroe, y rompía la invariante «el cambio de héroe no
manda nada» (sprint 19): `sprint19 switch hero` daba `h2: 19` en vez de 18 (traza temporal del transporte: el envío extra era
`BD`), y `HeroesHost: switching sends no packet` daba `{ h1: 4, h2: 5 }`. Además la principal nunca llegaba a pedirla: el mapa
(`GDM`) llega antes de la fase `world` y la intención se rechazaba por fase sin volver a intentarlo. Arreglo en
`useDaylight.ts`:

- la entrada en el mundo vuelve a disparar el cálculo, y se pide `BD` en cualquier mapa con el ciclo activo (como el Flash, que lo
  pide con cada `As`), así la principal tiene la hora antes de que un héroe llegue a un mapa exterior;
- una sesión sin `BT` usa el desfase de otra ya mostrada (mismo servidor y mismo reloj);
- el cálculo disparado por un cambio de sesión nunca pide `BD`; lo harán el cambio de mapa, la entrada en el mundo o el
  temporizador del minuto.

`docs/daynight.md` actualizado. Tests nuevos en `apps/desktop/test/renderer/world/useDaylight.test.tsx` (5). En rojo con el
`useDaylight` de `HEAD`: «daylight reuses the server time of another session instead of sending BD», `1 failed | 1 passed`.
Después, `sprint19` 1 de 1 contra el Docker y `HeroesHost` en verde.

### 8. `world-host` y `Ctrl+G`

T6b retiró el `Ctrl+G` de desarrollo en favor de `toggleGrid` (`Mayús+5`). `world-host.spec.ts` pulsa ahora `Shift+Digit5`: 5 de 5.

### 9. Historias `hud--chat--*` del catálogo

Causa: las líneas base son del sprint 16 (`23f8b0c4`). Difieren por dos evoluciones aprobadas: las pestañas del chat del
sprint 23 y el fondo del chat al 70 % de `chat.opacity` (antes 62 % fijo), que es el defecto de la maqueta aprobada
(`docs/maquetas/fuente/menu/menus.js`, `chatOpacity` 70). No es un fallo. Regeneradas las 8 y miradas `normal`, `collapsed` y
`send-error`: pestañas, filtros, líneas y campo correctos, fondo algo más opaco. Pregunta abierta 7.

## Comprobado sin hallazgos

- **Montaje real** (`main.tsx`, `settingsRuntime.ts`, `startAudio.ts`, `OptionsHost.tsx`): `bootSettings` carga el almacén
  antes de pintar y fija el idioma; `useSettingsRuntime` monta el despachador con los atajos vigentes y `fullscreen`; `startAudio`
  crea el gestor con Web Audio, el índice `audio/index.json`, la puerta de Héroes, el puente con el mundo y `focus`/`blur`;
  `autoplayPolicy` y la CSP con `media-src`/`connect-src dca:` están en `src/main/index.ts` y `index.html`. El e2e lo confirma en
  la app: volumen persistente, `I`, reasignación, música y ambiente por sesión, idioma.
- **Preguntas abiertas**: la tabla del sprint marca 1 a 5 como aplicadas con la decisión tomada (la 1 con la regla de música de
  combate que encontró T8, sin implementar y en el backlog) y añade la 6 y la 7. `docs/decisions.md` regenerado.
- **Definición de HECHO**: ningún `.skip`, `.only`, `@ts-ignore` ni `TODO` nuevo en `2299d750..` (el único `describe.skipIf` es el
  de T1 sin `assets-out`, la convención del repo; aquí corre). Las notas de T6a y T6b del backlog que esta ronda resuelve quedan
  marcadas «Resuelto en la revisión final».

## Capturas Playwright del proyecto `ui` completo

Sin árbol de la base: se ejecutó el proyecto entero en `HEAD` con el servidor levantado y se miró cada fallo con su `diff`.

| Ejecución | Resultado | Fallan |
|---|---|---|
| Con los arreglos 1 a 5 | se paró en 44/136 | `sprint19`, `heroes-ii` 9, `heroes` 4, `hud` 2 (los de `heroes` y `hud` por `networkidle`) |
| Con el arreglo 6 | 9 failed, 6 skipped, 121 passed (16,3 min) | `heroes-ii` 6, `sprint21-inventory`, `sprint28-quicksets`, `world-host` |
| Tras regenerar y los arreglos 7 y 8 | los 9 en verde por separado | ninguno |

Los 6 saltados son los SSIM contra el Flash (sin capturas del Flash).

Regeneradas por la evolución aprobada con `--update-snapshots`, y miradas:

- `packages/ui/visual/__screenshots__/hud--chat--{normal,collapsed,empty,filtered,offline,partial-filter,search,send-error}-linux.png`
  (hallazgo 9).
- `heroes-ii.spec.ts-snapshots/heroes-{ready-empty,plan-running,plan-results,follow,follow-card,turn-queue}-ui-linux.png`: pestañas
  del chat (sprint 23) con la privada «Dcdos», botones del menú habilitados (sprints 27 y 29), «legibilidad» en lugar de
  «visibilidad» del aviso del canal (`lang-overrides` de T9) y la opacidad del chat. Lo de Héroes no cambia.
- `sprint21-inventory.spec.ts-snapshots/sprint21-inventory-ui-linux.png`: franja «Equipamientos rápidos» (sprint 28), textos del lang
  pulidos («¡Te damos la bienvenida a DOFUS…», T9), «Selecciona un objeto para ver sus efectos.» (`es.json` de T9) y menú.
- `sprint28-quicksets.spec.ts-snapshots/sprint28-quicksets-ui-linux.png`: lo mismo y la barra de experiencia en modo Prestigio. La
  réplica entrega el `ZPR` a los 2,7 s; la base se tomó antes y ahora la captura recoge el estado final del escenario (la diferencia
  se repite igual con el `BD` del arreglo 7 deshecho, así que no viene de él).

## E2E y estado de las cuentas

```
cd server && DOCKER_HOST=… docker compose up -d
pnpm test:ui -- sprint30          -> catálogo 93 passed; Electron 11 passed (56,2 s)
xvfb-run -a pnpm exec playwright test --project=ui sprint30         -> 11 passed (dos veces más)
xvfb-run -a pnpm exec playwright test --project=ui e2e/sprint19.spec.ts e2e/sprint20 e2e/visual/hud.spec.ts e2e/visual/heroes.spec.ts
                                  -> 12 passed
docker compose stop
```

El caso 4 de `sprint30.spec.ts` devuelve a Dcuno y Dcdos al mapa 10298, celda 314. El servidor queda parado.

## Estilo y mejoras opcionales (no abren ronda)

- Una de seis ejecuciones de `sprint30 daylight: outdoor map at 03:30 is tinted` (la primera de `pnpm test:ui -- sprint30`) salió sin
  teñir (53 % de píxeles distintos); las cinco siguientes, incluida otra de `pnpm test:ui -- sprint30`, pasaron. No se reprodujo; si
  vuelve, mirar el orden entre el `BT` de la réplica y la construcción del mapa en `WorldView` (`applyDaylight` en la línea 589).
- `Session.setLang` es opcional en la interfaz para no tocar los dobles de los tests; podría pasar a obligatorio.
- El paneo con `Espacio` sigue fijo; si se quiere configurable, necesita una acción propia (backlog de T6b).
- En las pruebas y capturas la música no suena de verdad (arreglo 6); el reenvío de `Range` del protocolo `dca` sigue sin prueba de
  integración (duda de T2).

## Comandos finales

```
pnpm check                                                        -> exit 0; fr: 2030/2030 claves; Test Files 423 passed, Tests 3490 passed
pnpm exec vitest run packages/game-core/test/shortcuts apps/desktop/test/shortcuts      -> 38 passed (2 rojos antes)
pnpm exec vitest run packages/ui/test/shortcuts packages/ui/test/fm/FmWindow.test.tsx   -> 7 + 12 passed
pnpm exec vitest run apps/desktop/test/WorldInput.fight.test.ts                         -> 11 passed (3 rojos antes)
pnpm exec vitest run apps/desktop/test/renderer/panels/optionsHost.test.tsx apps/desktop/test/audio  -> 21 passed (1 rojo antes)
pnpm exec vitest run apps/desktop/test/renderer/langSwitch.test.ts packages/game-core/test/heroes/launcher.test.ts  -> 2 + 9 passed
pnpm exec vitest run apps/desktop/test/renderer/world apps/desktop/test/heroes/HeroesHost.test.tsx  -> 13 passed (1 rojo antes)
pnpm --filter @dc/ui test:visual                                  -> antes 8 failed / 85 passed; después 93 passed
cd apps/desktop && pnpm exec electron-vite build
xvfb-run -a pnpm exec playwright test --project=ui                -> 9 failed / 6 skipped / 121 passed; los 9 tratados arriba
pnpm test:ui -- sprint30                                          -> exit 0
node sprints/_decisiones.cjs . && node sprints/_decisiones.cjs . --check   -> docs/decisions.md al día
```

## Pendiente

- Comparación con el cliente Flash: sin Flash en esta máquina.
- Capturas solo de Linux.
- `sprints/reports/sprint-30.md` (informe del sprint): lo escribe el orquestador al cerrar.
