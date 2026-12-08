# Informe del sprint 55: interfaz para móvil

Orquestador: Opus 5.5. Ejecutores: Opus (T0, T1, T2, T3, C2), Sonnet (T4 a T7). El cierre (los arreglos
tras la unión, la C3, la C4 y la C5) lo hizo el orquestador en persona: desde la tarde del 13-nov la API
devolvía un 403 a todos los subagentes (Opus y Sonnet).

## Resumen (13-nov-2026)

Estado: **PARCIAL**. Todo lo que se puede hacer en este PC está hecho, verificado y empujado. Falta la
pasada a mano en un iPhone con Safari y un Android con Chrome, y la medida en un móvil real (no hay
móviles para eso: pregunta 3).

| Tarea | Estado | Commits | Qué |
|---|---|---|---|
| T0. Maqueta v17 y v17b | Hecha | `d3e0cf20`, `acae9ccd` | Móvil, tableta y gestos en el artifact de la v16b; v17b con los modales táctiles de cristal. Fuente en `docs/maquetas/fuente/hud-v17.html` |
| Botones de cristal | Hecha | `d3e0cf20` | Los botones redondos del HUD pasan a cristal en todas las plataformas (decisión del usuario) |
| T1. Disposición adaptable | Hecha | `8c3eebf9`, `e37f7843`, `a67536fd` | `desktop`, `tablet` y `phone` por `pointer: coarse` y tamaño; lienzo por modo; HUD del móvil, `PhoneMenu`, `RotateNotice`, márgenes seguros |
| T2. Entrada táctil del mundo | Hecha | `1bfa72d2` | Toque como clic; mantener pulsado (0,5 s, con aro) como clic derecho y para ver nombres y fichas; dos dedos para mover y pellizcar; doble toque sin zoom del navegador |
| T3. Apuntar en combate | Hecha | `1bfa72d2` | Primer toque: camino o zona y tarjeta de cristal con el coste; segundo toque en la misma casilla: confirma; fuera o ✕: cancela |
| T4. Ventanas | Hecha | `61ac036b`, `c77cbf15`, `8e35f469` | Hojas a pantalla completa con ✕ de 44; tocar para elegir y tocar el destino en inventario, barra rápida, intercambio, taller y libro de hechizos («Elegir casilla») |
| T5. Chat y teclado | Hecha | `31fffec5` | El panel sube con `visualViewport`; botones Privado, Objeto, ↑, ↓ y Enviar; el retrato se oculta con el teclado abierto |
| T6. Atajos sin teclado | Hecha | `31fffec5` | `game-core/src/shortcuts/touch.ts` declara el sustituto táctil de cada atajo (un test falla si falta); interruptores de vista y «Consola» de MJ en el menú del móvil; fila `display.device` en Opciones |
| T7. Aplicación instalable | Hecha | `0b7c4130` | `manifest.webmanifest`, iconos, pantalla completa al entrar al mundo, audio con el primer toque |
| T8. Rendimiento | Parcial | `87c7de29` | Medido con emulación (abajo); falta el móvil real |
| Modales de cristal (v17b) | Hecha | `1bfa72d2`, `61ac036b`, `31fffec5`, `c77cbf15` | Menú de mantener pulsado, tarjetas, fichas, chat y hojas con `--c-crystal-panel*`; respaldo opaco sin `backdrop-filter` y en el modo bajo |

Las T2 a T6 las empezaron tres agentes en paralelo (árbol principal y dos worktrees) y se cortaron con la
sesión del 13-nov por la mañana sin commit. El mini sprint `sprint-55b-continuacion.md` (C1 a C5) las
recogió.

## C1. Unión de las ramas

- `git diff --stat main...<rama>` de las dos ramas: sin `assets-out`, `Demonis`, enlaces ni `server/`.
- Unión con `git merge` sin conflictos; `tokens.css` quedó con el bloque de tokens de cristal tres veces
  (cada rama lo añadía en un sitio distinto) y se dejó uno (`954241e5`).
- Los tres worktrees borrados (el de la T7 ya estaba en `main` como `0b7c4130`).
- `pnpm check` tras unir: 4389 de 4390; el que falló (`JobsPanel`, tiempo agotado de 5 s) pasa solo.

## C2. Lo que quedaba corto

- Tocar para elegir y soltar en el intercambio, el taller y el libro de hechizos. El banco, el HDV y el
  taller del banco ya mueven con un clic en el PC, así que un toque hace lo mismo.
- Cristal repasado contra la v17b: el respaldo sin desenfoque usaba un tinte de 0,55 (menos opaco que el
  0,62 normal) y pasa a `--c-crystal-panel-solid` (0,9); faltaba la ficha rápida del retrato.
- e2e nuevos: hechizo con dos toques en combate (envía `GA300…`), chat con el teclado emulado
  (`visualViewport` de 170 de alto: el campo y «Enviar» quedan a la vista) y «Elegir casilla».

### Specs del 55 en rojo tras la unión (`8e35f469`)

Siete tests de `sprint55-*.spec.ts` fallaban porque cada rama se probó sobre la base de la T1 sin las
otras. Ninguno era un fallo del juego:

| Test | Causa | Arreglo |
|---|---|---|
| Hojas (`expectSheet`, 5 tests) | La cabecera de 52 empieza bajo `--phone-top` (8 o la zona segura de arriba, T1): el ✕ acaba en 55,5 | Lo esperado pasa a `8 + 52`, con el motivo en un comentario |
| «A la barra» | El test esperaba `OS`; poner un objeto en la barra envía `OrA` (`protocol/src/emit/hud.ts`) | Espera `OrA` |
| Menú del iPhone | Con los interruptores de vista de la T6 la rejilla no cabe en 390 de alto y se desplaza (ya era `overflow-y: auto`) | El menú entero se comprueba dentro de la zona segura y cada botón al llevarlo a la vista |

Al revisar las capturas nuevas de las hojas salió un fallo real: en la hoja del mapa del mundo la leyenda
se montaba sobre sus iconos (el lienzo de 776 no dejaba sitio). En el móvil el lienzo encoge con su
proporción y el panel lateral tiene 210 de ancho (`WorldMapWindow.module.css`).

## C3. Capturas del PC

Primera pasada sin actualizar: 36 del catálogo de Ladle y 93 de Playwright distintas, revisadas en hojas
de miniaturas con los `-diff.png`:

- Casi todas, entre el 1 y el 2 % de los píxeles: los botones redondos de cristal (`d3e0cf20`).
- El retrato del catálogo sin la medalla lila ni la cifra de PV: decisión del sprint 54 que el catálogo
  aún no tenía.
- `fight-hud-placement`: el centro coincide (0 píxeles distintos en 1000×500); el resto es una captura que
  no se estabiliza (abajo).
- `sprint21-jobs` y `sprint24-worldmap`: la burbuja del chat enseña un mensaje más por los tiempos de la
  réplica.
- 6 tests en directo (`sprint15`, `18`, `19`, `20`, `30`, `43-register-live`) con el Docker parado. Con
  `docker compose up -d` pasan los 11 tests de esos ficheros.

Ninguna regresión del PC: el modo móvil va detrás de `data-device` y no toca el escritorio.

Tres tests inestables arreglados:

- `preGame: empty account, creation and AAEa` fallaba siempre: las capturas entre `AL` y `AA` pasan de
  los 5 s de la puerta de la réplica y `AAEa` llegaba antes del clic (ya anotado como inestable en el
  sprint 54). Parámetro nuevo `replayGateMs` (`apps/web/src/replay.ts`, `--replay-gate-ms` en
  `e2e/harness.ts`, con su test) y 60 s en ese test.
- `sprint51: turn illustration`: la ilustración dura 2,4 s y con la máquina cargada dos capturas estables
  tardan más; la captura regenerada salió sin ella. El test alarga ese temporizador a 20 s antes de que
  llegue `GTS`; captura regenerada y revisada (con «Dcuno»).
- `fight hud: placement`: el indicador de carga de un luchador y las franjas del `Backdrop` llegan
  después de `still`; 30 s para que dos capturas coincidan, como los cuatro tests pesados del 54. 3 de 3
  en verde.

## C4 (T8). Medidas emuladas

Chromium con la GPU por Vulkan en la Ally, descriptor de Playwright del dispositivo en horizontal
(`--device` nuevo en `perf.mjs` y `first-load.mjs`), CPU a 4x. La máquina tenía carga de 4 a 5 por otras
sesiones, así que las cifras tienen ruido.

Primera carga (`first-load.mjs --cpu 4 --mbit 9 --latency 85`, red 4G):

| Dispositivo | Pantalla de login | Login a mundo | Mundo asentado | Bajada | En caliente (login / mundo) |
|---|---|---|---|---|---|
| Pixel 7 | 14,8 s | 7,8 s | 19,2 s | 11,93 MB | 10,6 s / 10,6 s |
| iPhone 14 | 15,0 s | 7,9 s | 19,6 s | 11,93 MB | 10,8 s / 10,5 s |
| Escritorio | 14,6 s | 8,7 s | 19,6 s | 11,93 MB | 10,7 s / 11,0 s |

Sin limitar la CPU ni la red (10 Mbit/s, 20 ms), el Pixel y el escritorio dan lo mismo: 5,1 s de login
en frío y 2,7 s en caliente.

Fps y memoria en el modo bajo (`perf.mjs --quality low --cpu 4`), mundo / navegador:

| Dispositivo | Astrub | Mapa cargado (10000) | Combate | p95 en combate | Texturas | Montón de JS |
|---|---|---|---|---|---|---|
| Pixel 7 | 20,4 / 39,7 | 28,6 / 57,3 | 9,2 / 10,9 | 250 ms | 194,5 a 272,6 MB | 44 a 66 MB |
| iPhone 14 | 20,8 / 39,2 | 29,3 / 58,3 | 14,9 / 21,2 | 183 ms | 186 a 200,1 MB | 53 a 61 MB |
| Escritorio | 20,4 / 37,3 | 28,8 / 55,3 | 9,6 / 12,6 | 250 ms | 186 a 200,1 MB | 55 a 62 MB |

Conclusiones:

- El modo móvil cuesta lo mismo que el escritorio: mismas cifras con el mismo nivel y la misma CPU.
- No hace falta tocar los límites del sprint 38 por el móvil: la memoria de texturas está en el techo
  del nivel bajo más lo que retiene la escena (147 MB en Astrub).
- **Hallazgo que no es del 55:** frente al sprint 38 (bajo, AMD: 29,5 en Astrub y 28,7 en combate), el
  combate cae a unos 10 fps y Astrub a 20, también en el escritorio. Sin `backdrop-filter` (cristal
  quitado con CSS) el combate da 11,1: no es el cristal. Son unos 60 fotogramas largos en 10 s, es decir,
  CPU. Es la deuda de fps en el modo bajo del sprint 54. La visita en caliente también tarda más que en
  el sprint 37 (2,7 s frente a 0,4 s), igual en escritorio.

## Comandos y salida resumida

```bash
cd client
pnpm check                                   # biome, tokens, i18n, tsc, depcruise y knip limpios; vitest abajo
pnpm --filter @dc/ui test:visual             # 122 passed (Ladle, tras regenerar)
cd apps/web
pnpm exec playwright test --project=ui sprint55 --trace off   # 16 passed
pnpm exec playwright test --project=ui --trace off            # pasada final: 180 passed, 8 failed
#   (6 en directo con el Docker parado y los 2 inestables arreglados después; 3 de 3 en verde cada uno)
pnpm exec playwright test --project=ui e2e/sprint15.spec.ts e2e/sprint18-fight.spec.ts e2e/sprint19.spec.ts \
  e2e/sprint20.spec.ts e2e/sprint30.spec.ts e2e/sprint43-register-live.spec.ts   # con Docker: 11 passed
node scripts/first-load.mjs --target 127.0.0.1:8099 --profile <dir> --runs 2 --device "Pixel 7 landscape" \
  --cpu 4 --mbit 9 --latency 85
node scripts/perf.mjs --quality low --cpu 4 --device "Pixel 7 landscape"
```

`pnpm check` final (carga de 13 a 15 por otras sesiones): todo limpio salvo 6 tests de vitest con tiempo agotado de 5 s (4390 de 4396); repetidos solos pasan los 49 de sus ficheros.

## Capturas

- `sprint-55/`: `t1-iphone-pelea.webp`, `t1-iphone-pelea-menu.webp`, `t1-iphone-ventana.webp`,
  `t3-iphone-mover-tarjeta.webp`, `c2-iphone-hechizo-tarjeta.png`, `c2-iphone-chat-teclado.png`,
  `c2-iphone-hechizo-a-la-barra.png`.
- Referencias de `test:ui`: `e2e/sprint55-mobile.spec.ts-snapshots/` (iPhone, Pixel, iPad) y
  `e2e/sprint55-windows.spec.ts-snapshots/` (7 hojas nuevas: inventario, elegir, a la barra, hechizos,
  ficha, mapa y misiones). Todas revisadas por el orquestador (cuentan como aprobadas).

## Desviaciones

- La tarjeta de moverse no lleva la línea «Sin placaje en el camino» de la maqueta: necesita el cálculo
  de placaje del camino.
- El menú del móvil se desplaza en el iPhone (no cabe con los interruptores de vista de la T6); la
  maqueta lo dibujaba entero.
- El enlace de objetos del chat táctil ofrece hasta 40 objetos distintos del inventario
  (`LINKABLE_ITEMS_MAX`).

## Pendiente

- Pasada a mano en un iPhone con Safari y un Android con Chrome contra el Docker: entrar, moverse, hablar
  con un PNJ, una pelea entera, abrir el inventario y equipar algo, escribir en el chat (pregunta 3: qué
  móviles hay).
- Medida de la T8 en un móvil real de gama media.
- Del sprint 54: fps en el modo bajo (ahora con las cifras de arriba, que apuntan a CPU en combate) y
  Firefox y Safari de escritorio a mano.
