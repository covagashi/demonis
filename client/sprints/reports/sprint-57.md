# Informe del sprint 57: visita en caliente, carga de sprites y Firefox y WebKit

**Estado:** HECHO (14-nov-2026). La visita en caliente no había empeorado (0,43 s hasta el login,
como en el 37); las metas de los sprites se leen en un worker; Chromium, Firefox y WebKit pasan
`browsers.mjs` con el HUD flotante, y WebKit destapó un solape en las pestañas del chat, ya
arreglado. Hecho por el orquestador en directo, abierto sin el usuario por heurística (deuda de la
W12, sin decisiones de producto).

## T1 y T2: visita en caliente

El 55 midió 2,7 s hasta el login en caliente (frente a 0,4 s del sprint 37) con la máquina cargada
por otras sesiones (carga de 4 a 5). Repetido el 14-nov con la máquina tranquila
(`first-load.mjs --runs 4`, Caddy local y el Docker):

| Caso | Login en frío | Login en caliente | Login a mundo en caliente | Bajada en caliente |
|---|---|---|---|---|
| Escritorio, 10 Mbit/s, 20 ms | 3,66 s | 0,43 / 0,46 / 0,43 / 0,44 s | 1,09 s | 0,02 MB (6 peticiones) |
| Escritorio, CPU 4x | 3,95 s | 1,12 / 1,16 s | 1,6 a 2,0 s | 0,01 MB |
| Pixel 7, 4G (9 Mbit/s, 85 ms), CPU 4x | 6,2 s | 1,47 s | 3,2 s | 0,02 MB |

No hay regresión: el 2,7 s (y los 10,6 s del Pixel en 4G, hoy 1,5 s) era la carga de la máquina. La
T2 no tiene nada que arreglar. Lección: mirar `uptime` antes de medir (ya estaba en la memoria del
56).

## T3: metas de sprites en un worker

Las `meta.json.gz` pesan 267 KB de media comprimidas (2,86 MB de JSON; la mayor, 12,6 MB). En Node,
`JSON.parse` cuesta 12,8 ms de media (77 ms la mayor); con la CPU a 4x, unos 50 ms por sprite en el
hilo principal, más `Float32Array.from` de las matrices. Pasar el objeto entero desde un worker
costaría más que leerlo aquí (clonado: 22,7 ms de media), porque casi todo son las 150 000
colocaciones (`places`) y las poses.

Lo hecho:

- `spriteMetaWorker.ts` descomprime, lee y adapta (`adaptSpriteMeta`) fuera del hilo principal y
  empaqueta `places` (textos por diccionario y números en arrays tipados) y `poses` (un solo
  `Int32Array` con desplazamientos); los buffers se transfieren sin copia. Clonado medido: 6,3 ms de
  media frente a 22,7.
- `PartsSpriteMeta.places` y `poses` pasan a ser tablas (`PlaceTable`, `PoseTable`) con `get(i)`: en el
  hilo principal cada colocación se decodifica la primera vez que se pide, así que solo se pagan las
  de las animaciones que se dibujan. El adaptador sigue dando tablas sobre arrays (tests, sin worker).
- `SpriteLoader.spriteMeta` (opcional): el cargador por defecto lo usa con un worker compartido; sin
  `Worker` (Node) o si el worker no arranca (`onerror`), lee en el hilo principal. La meta inválida
  sigue avisando «no es válida» y quedando como ausente; un gzip o JSON roto sigue siendo «no se pudo
  cargar» y se puede volver a pedir.
- El worker sale en el build como `app/spriteMetaWorker-<hash>.js` (5,4 KB, sin Pixi).

A/B de la entrada al mundo (`first-load.mjs --cpu 4 --runs 3`, tres pares alternando builds):

| | Tareas largas en frío (número / suma) | En caliente (número / suma) |
|---|---|---|
| Antes | 59 / 4950 ms | 16 / 1970 ms |
| Con el worker | 49 / 4520 ms | 14 / 1850 ms |

Unos 430 ms menos de hilo bloqueado en frío (un 9 %). Astrub en el modo bajo con freno x4 sigue a
58,8 fps (`perf.mjs`; en la ventana de medida no entra ningún sprite, así que el worker no cambia esa
cifra).

**Hallazgo (sin sprint):** la tarea más larga de la entrada al mundo (de 600 a 900 ms con la CPU a 4x)
es la subida a la GPU de unas diez páginas de atlas de unos 2000×2000 px (`texImage2D` de
`ImageBitmap`: 510 ms en total a 4x, de 30 a 80 ms cada una, en varios fotogramas). Bajarla pide
páginas más pequeñas o texturas comprimidas (KTX2/Basis) en el pipeline.

`first-load.mjs` da ahora `longTasks` (número, suma y máxima entre el clic en «Conectar» y el mapa
asentado; API `longtask`, solo Chromium) y `--cpu-profile <fichero>` (perfil de ese tramo).

## T4: Firefox y WebKit

`browsers.mjs` se había quedado atrás con el HUD del 54 (las coordenadas van bajo el nombre del mapa,
el chat flotante empieza cerrado y la capa del HUD no recibe el ratón). Arreglado: espera a `4, -19`,
abre el chat con su botón, pulsa con el derecho una casilla vacía de la barra y da el contexto del
lienzo del juego (`gameCanvas`).

| | Chromium 153 | Firefox 155 | WebKit 26.6 (Safari) |
|---|---|---|---|
| Pantalla de login | sí | sí | sí |
| Mundo dibujado (Astrub) | sí | sí | sí |
| Lienzo del juego | WebGL 2 (ANGLE sobre Vulkan) | 2D (ver abajo) | WebGL 2 («Apple GPU», por software en el contenedor) |
| Chat flotante | se abre | se abre | se abre |
| Clic derecho en la barra | del juego | del juego | del juego |
| Clic derecho en el campo del chat | menú del navegador | menú del navegador | menú del navegador |
| Selección en el chat | 129 caracteres, menú del navegador | igual | igual |
| `Alt+←` fuera de un campo | cancelado | cancelado | cancelado |
| `Ctrl+F` | entra y sale de pantalla completa | igual | igual |
| Cerrar con partida abierta | diálogo `beforeunload` | igual | igual |
| Errores de página | ninguno | ninguno | ninguno |

- **Firefox sin ventana en la Ally no tiene WebGL** («WebGL creation failed... Exhausted GL driver
  options»; en el sprint 39 sí lo tenía). Pixi cae al lienzo 2D y el mundo se dibuja entero, con los
  actores leídos por el worker. No es del juego: un Firefox de escritorio con GPU usa WebGL.
- **WebKit: «Reclutamiento» debajo de «Agrandar el chat».** Con la fuente más estrecha de WebKit la
  pestaña cabía en la primera fila y se metía bajo el botón: la fila reservaba sitio para un botón
  (32) y hay dos (engranaje y agrandar). Arreglado con `data-maximize` en la fila de pestañas (52 más el
  margen); en Chromium y Firefox no cambia nada visible.
- El contador de no leídos de la pestaña privada sale o no según la pasada, también en Chromium: es
  una carrera de la réplica, no del navegador.
- `first-load.mjs --browser firefox`: en frío, login en 3,8 s y mundo en 2,2 s (como Chromium). En
  caliente Playwright no conserva el service worker de Firefox entre pasadas (como en el 37) y no se
  puede medir.

Sigue pendiente la pasada a mano en un Safari de verdad (Mac o iPhone) de `docs/qa-release.md`.

## T5: limpieza

`MapTitle` pierde la pastilla «En combate» (`fight`), que la app no pide desde la T7 del 54: prop,
estilo, historia de Ladle, su captura, tres tests y las dos claves de i18n (`hud.mapInfo.fight` y
`fightTurn`, en español y francés).

## Comprobaciones

```text
pnpm check                                    514 ficheros, 4398 tests, en verde
pnpm test:ui -- --trace off                   121 de Ladle y 188 de 188 (21,0 min)
first-load.mjs (tablas de arriba)             Caddy local en :8099 y el Docker de server/
browsers.mjs --browsers chromium,firefox      en verde
podman run ... playwright:v1.63.0-noble node apps/web/scripts/browsers.mjs --browsers webkit   en verde
```

## Pendiente

- Safari a mano en un dispositivo real (sprint 54 y 55).
- Subida de texturas al entrar al mundo (hallazgo de la T3), sin sprint.
