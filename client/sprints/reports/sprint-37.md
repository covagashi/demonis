# Informe del sprint 37: assets por HTTP

**Estado:** HECHO (5-nov-2026). Ejecutor: Opus 5.5 (orquestador, sin subagentes).

## Qué se hizo

- **T1. Publicación:** etapa `pnpm pipeline web-publish` (`tools/pipeline/src/web/publish-web.ts`).
  Copia `assets-out` a `assets-web/` con objetos por contenido (`_o/<aa>/<sha1><ext>`, inmutables
  un año), un índice de 4.170 bytes sin caché (`_index.json`) y 90 trozos inmutables
  (`_shards/`) que traducen ruta a objeto. Copia con reflink (en btrfs no gasta disco),
  comprueba el sha1 de cada objeto nuevo, es incremental (una segunda pasada escribe 0 objetos) y
  conserva los objetos de la versión anterior durante una publicación. Además deja el árbol de
  rutas de siempre como enlaces duros, para el navegador sin service worker. Formato en
  `docs/assets-web.md`.
- **T2. Compresión:** Brotli 9 precomprimido para JSON, SVG y texto, de 234,8 MB a 38,4 MB
  (16,3 %, 26.386 ficheros). Las imágenes ya son WebP (10.536, 1,76 GB) y los `meta.json.gz` ya van
  en gzip: no hay PNG ni JPG que convertir. El Caddy los sirve con `precompressed br gzip` y las
  cabeceras de caché (`server/docker/caddy/Caddyfile`, con `client/assets-web` montado en
  `/srv/assets`).
- **T3. Caché en el navegador:** service worker `apps/web/src/sw/sw.ts` (`/sw.js`, sin `import`,
  4 kB), registrado antes de cargar el renderer. Traduce cada `/assets/<ruta>` a su objeto, lo
  guarda en la Cache API y, al cambiar la versión del índice, borra lo que la versión nueva ya no
  usa leyendo solo los trozos de las rutas que el jugador ya había pedido.
- **T4. Carga bajo demanda:** sobraban dos precargas. La `TileLibrary` leía las 747 páginas de
  baldosas al entrar al mundo (747 peticiones, 4,3 MB, 0,42 MB en Brotli), y los logros pedían el
  `manifest.json` entero (5,5 MB, que la web no publica, así que se quedaban sin iconos). Ahora la
  etapa `asset-indexes` (en `all`, tras `tiles-composed`) escribe `tiles/atlas/index.json` (327 KB,
  33 KB en Brotli) y `demonis/achievements/index.json`; sin ellos se hace lo de antes. Al entrar al
  mundo se piden 76 objetos en lugar de 811.
- **T5. Medida:** `apps/web/scripts/first-load.mjs` pone delante del Caddy un proxy TCP limitado
  a 10 Mbit/s de bajada (5 de subida, 20 ms de latencia) para la página, el service worker y el
  WebSocket, y cuenta los bytes al entregarlos.

## Medida (Chromium 1248, Ally, cuenta `dctest2`, Caddy local con el build y `assets-web`)

| Visita a 10 Mbit/s | Pantalla de login | Login a mundo listo | Mundo completo | Descargado | Peticiones |
|---|---|---|---|---|---|
| En frío, con service worker | 3,6 s (3,0 MB) | 1,0 s | 8,8 s | 11,95 MB | 112 (76 objetos, 22 trozos) |
| En caliente, con service worker | 0,4 s (0 MB) | 1,0 s | 1,2 s | 0,01 MB | 4 (página, índice, `/login`, `/game`) |
| En frío, sin service worker (`PIPPOP_SW=0`) | 3,9 s | 1,3 s | 8,5 s | 11,74 MB | 89 |
| En caliente, sin service worker | 1,0 s | 1,0 s | 2,3 s | 0,03 MB | 82 (revalidaciones 304) |

Objetivo fijado (decisión 3 del sprint 37): login en menos de 5 s y mundo completo en menos de
15 s en frío; en caliente, ningún objeto y mundo en menos de 2 s. Se cumple.

Firefox 155 en frío con service worker: login 3,8 s, mundo completo 8,8 s, 11,94 MB. En caliente no
se puede medir bajo Playwright (ver «Pendiente»).

Limpieza al publicar (T3), comprobada de punta a punta: con un perfil en caché se cambió
`data/item-prices.json` (un salto de línea), se publicó la versión `27a8774b5bde` y la visita
siguiente bajó solo su trozo y su objeto (0,04 MB); el objeto viejo (`a805c5bb…`) desapareció de la
caché y quedó el nuevo (`48abb8be…`). Después se restauró el fichero y se volvió a publicar la
`3a55c17fa2c3`.

Capturas en `sprint-37/`: `frio-10mbit-chromium.png` y `caliente-10mbit-chromium.png`.

## Comandos

```
pnpm pipeline asset-indexes                  259 iconos de logros; 747 páginas, 22.791 texturas, 326.759 bytes
pnpm pipeline publish                        39.973 ficheros, versión 3a55c17fa2c3
pnpm pipeline web-publish                    (primera vez, 56 s) 39.971 rutas, 38.352 objetos, 90 trozos, índice de 4.170 bytes
pnpm check                                   exit 0; 468 ficheros, 3.809 tests
pnpm test:pipeline                           32 fallos de recuentos de la 1.14.8, ninguno de este sprint (backlog)
node .../web-play.mjs chromium|firefox        partida completa (login, mapa, chat, inventario y pelea) con service worker: OK en los dos
```

## Desviaciones y decisiones

- El renderer no cambia de URL: el service worker hace la traducción (decisión 1 del sprint 37).
  `vite preview` sirve `assets-web/` con las mismas reglas que el Caddy
  (`apps/web/vite/assets.ts`), y `pnpm dev:web` sigue sirviendo `assets-out/` tal cual y sin
  service worker.
- Dos errores del service worker que salieron al medir y quedan corregidos: `cache.match` respetaba
  el `Vary: Accept-Encoding` del Caddy y no encontraba nada (se usa `ignoreVary`), y guardar una
  rama de `clone()` mientras la otra esperaba atascaba descargas grandes con la red lenta (ahora se
  guarda la respuesta entera y se sirve desde la caché, con una descarga por objeto).
- `tests` de `assets-runtime`: `ready()` hace ahora una lectura más (el intento de
  `tiles/atlas/index.json`); dos expectativas pasan de 6 a 7 con su motivo, y hay dos tests nuevos
  (con índice y con un índice que no coincide).
- El estado del servidor de pruebas se degradó tras muchas pruebas (el `SPAWN` no creaba grupos);
  se arregló reiniciando login y game, sin tocar datos.

## Pendiente

- Comprobar a mano la segunda visita en un Firefox normal (en Playwright sus navegaciones no pasan
  por el service worker). En `docs/backlog.md`.
- Para el 38: el bundle de 2,5 MB (816 kB en gzip) en un solo fichero.
