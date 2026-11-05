# Informe del sprint 39: lo que cambia en el navegador

**Estado:** HECHO (5-nov-2026). Ejecutor: Opus 5.5 (orquestador, sin subagentes).

## Qué se hizo

- **T1. Atajos.** `game-core/src/shortcuts/browser.ts` lista los que se queda el navegador
  (pestañas y ventanas, recargar, `F11`, herramientas de desarrollo y salir); `validateBindings` los
  da por reservados y la pestaña Atajos enseña «ya está en uso: «El navegador: ...»», sin
  «Reemplazar». Ningún atajo de fábrica chocaba (decisión 1). `shell/browserGuards.ts` cancela
  `Alt+←`/`Alt+→` fuera de un campo y los botones laterales del ratón (atrás y adelante sacarían de
  la partida); va enganchado detrás del despachador, así que un atajo del juego o de Héroes con
  `Alt+←` sigue antes. Cerrar o recargar con una sesión en `entering` o `world` pide confirmación:
  ampliación de C2 `window.guardLeave` (solo en el navegador, `docs/bridge.md`).
- **T2. Audio.** `AudioManager.unlock()` reanuda el `AudioContext` y vuelve a pedir la música que ya
  tocaba en silencio; `startAudio` lo llama con el primer `pointerdown` o `keydown` y se desengancha.
  `stats().context` dice el estado del `AudioContext`.
- **T3. Pantalla completa.** Fila «Pantalla completa» al principio de «Gráficos», que refleja el
  estado (`fullscreenchange`) y no se guarda (decisión 2); el atajo `Ctrl+F` de siempre.
  `shell/fullscreen.ts` cubre el prefijo `webkit` de Safari antiguo y oculta la fila sin
  `document.fullscreenEnabled`.
- **T4. Clic derecho y portapapeles.** El menú del navegador solo sale en un campo de texto o sobre
  texto seleccionado; en el resto el clic derecho es del juego (decisión 3). Copiar del chat
  funciona: el texto se selecciona y su menú es el del navegador.
- **T5. Pruebas de interfaz.** El proyecto `ui` abre el build web en Chromium: el `webServer` de
  `playwright.config.ts` lo construye en `apps/web/dist-test/` sin service worker y lo sirve en el
  5176 con `assets-out/` y la pasarela del Docker. `launchApp` traduce `--replay`,
  `--replay-speed`, `--replay-interactive`, `--dc-user-data`, `NODE_ENV=test`, `DC_TEST_CLOCK` y
  `DC_PERF` (tabla en `docs/TESTING.md`); la página los lee en `apps/web/src/replay.ts`, que
  cambia la red por un `ReplayTransport` y reescribe la query como el `main` de Electron. Los 47
  cambios de tamaño de ventana de los specs pasan a `page.setViewportSize`. Lo que solo tiene
  escritorio va al proyecto `electron` (`pnpm --filter @dc/desktop test:ui:electron`, decisión 4).
- **T6. Navegadores.** `apps/web/scripts/browsers.mjs` recorre lo que cambia en el navegador en
  Chromium, Firefox y WebKit (WebKit en la imagen `mcr.microsoft.com/playwright:v1.63.0-noble`,
  porque Bazzite no tiene sus bibliotecas).

## Pase por navegadores (Ally, build sin service worker, réplica de `hud-world.jsonl`)

| | Chromium 153 | Firefox 155 | WebKit 26.6 (Safari) |
|---|---|---|---|
| Pantalla de login | sí | sí | sí |
| Mundo dibujado (Astrub) | sí | sí | sí |
| WebGL | ANGLE sobre Vulkan (AMD) | «Radeon HD 3200, or similar» (Firefox oculta el nombre) | «Apple GPU» (nombre fijo de WebKit; en el contenedor es por software) |
| Clic derecho en el HUD | del juego | del juego | del juego |
| Clic derecho en el campo del chat | menú del navegador | menú del navegador | menú del navegador |
| Selección en el chat | 129 caracteres, menú del navegador | igual | igual |
| `Alt+←` fuera de un campo | cancelado | cancelado | cancelado |
| `Ctrl+F` | entra y sale de pantalla completa | igual | igual |
| Cerrar con partida abierta | diálogo `beforeunload` | igual | igual |
| Errores de página | ninguno | ninguno | ninguno |

Diferencias vistas: el resaltado de la selección es más pálido en WebKit y la barra de
desplazamiento de Chromium es la clásica (en Electron era superpuesta: mueve 15 px la columna de
precios de la tienda). Capturas en `sprint-39/`: `chromium.webp`, `firefox.webp`, `webkit.webp` y
`opciones-graficos.webp` (la fila nueva).

No se pudo comprobar en automático el bloqueo del audio: Playwright concede la activación de
usuario al navegar (`navigator.userActivation.hasBeenActive` es `true` sin ningún clic) y el
`AudioContext` ya sale `running`; con la política real pedida a mano (`--autoplay-policy`,
`media.autoplay.block-webaudio`) Firefox crea un contexto `suspended`, pero el de la página se
reanuda por esa activación concedida. Lo cubren los tests unitarios de T2; la prueba con una ventana
de verdad queda en el backlog, igual que Safari en un Mac.

## Capturas regeneradas (T5)

`--update-snapshots=all` en el navegador: 151 capturas `-ui-linux`. En la primera pasada, antes de
regenerar, 119 de 125 tests pasaban ya con las capturas de Electron (umbral del 1 %). Las 6 que no:

- `sprint22-bank`, `sprint27-bestiary-drops` y `sprint30-options-combat`: iconos de objetos y
  hechizos rasterizados de otra forma (de un 0,5 a un 2 % de píxeles).
- `world-host-loading` y `world-host-error`: ese spec no fijaba el tamaño y en Electron el área de
  juego medía 1222x620; en la pestaña, 1280x650.
- `sprint30-night-outdoor`: la captura aprobada en Electron salía **sin** el tinte de noche que el
  test pide; en el navegador sale teñida. Era una captura vieja mal aprobada.

Revisadas además las de mayor diferencia (comparación con `magick compare -fuzz 8%`): en
`sprint29-gladia-*` la barra rápida enseña ahora los iconos de los hechizos donde la de Electron
tenía las letras de reserva, y `sprint22-bank`, `sprint22-shop` y `sprint22-dialog` tenían una
carrera: la réplica acaba con «Creación del objeto 610» a los 4,2 s en tiempo real y en el navegador
el mundo está listo antes. Los tres specs esperan ahora esa línea y sus capturas vuelven a ser las de
Electron (menos de 250 píxeles distintos, salvo la tienda por la barra de desplazamiento).

## Comandos

```
pnpm check                                       exit 0; 474 ficheros, 3.837 tests
playwright test --project=ui                     119 passed, 6 failed (capturas, ver arriba), 17,9 min
playwright test --project=ui --update-snapshots=all   125 passed, 15,8 min
playwright test --project=ui sprint22            4 passed (con la espera del objeto 610)
pnpm --filter @dc/desktop test:ui:electron       12 passed, 2 failed (ver Desviaciones)
playwright test --project=electron world-perf -g "six maps"   1 passed (con el techo vigente)
node apps/web/scripts/browsers.mjs --browsers chromium,firefox   tabla de arriba
podman run ... playwright:v1.63.0-noble node apps/web/scripts/browsers.mjs --browsers webkit
```

Los specs en vivo (sprint 15, 18, 19, 20, 30 y 34) pasaron contra el Docker de `server/` a través
de la pasarela; el Docker quedó parado al terminar.

## Desviaciones y decisiones

- Decisiones 1 a 4 del sprint 39 en `docs/decisions.md`.
- `world-perf` («six maps») fallaba desde el sprint 38: esperaba la caché de 256 MB, pero el nivel
  automático pone 512 MB con GPU. Ahora lee `display.textureMemory` de los ajustes.
- `sprint31 release @release` falla en `release-build` (necesita empaquetar la app); no depende de
  este sprint ni se tocó.
- `dependency-cruiser`: `apps/web` puede importar `apps/desktop/src/main/replayInfo.ts` (solo tipos de
  `@dc/protocol` y funciones puras), y `apps/web/dist-test/` queda fuera, como `dist/`.

## Pendiente

Las comprobaciones a mano (audio con una ventana real, `Ctrl+1` a `Ctrl+0` y `Alt+1` a `Alt+8`,
Safari en un Mac y el test `sprint31 release`) quedan en la QA de publicación,
`docs/qa-release.md`, que recorre el sprint 43 (decisión del usuario, 5-nov-2026).
