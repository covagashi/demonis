# Assets del cliente web

Sprint 37. Cómo llegan al navegador los 2,5 GB de `assets-out` sin descargarlos enteros y sin
volver a bajar lo que no ha cambiado. El renderer no cambia: sigue pidiendo
`<assetsBaseUrl><ruta>` (`/assets/maps/1.json`), igual que pedía `dca://assets/<ruta>` en la versión de escritorio (retirada en el sprint 43).

| Pieza | Fichero |
|---|---|
| Publicación | `tools/pipeline/src/web/publish-web.ts` (`pnpm pipeline web-publish`) |
| Índices pequeños de `assets-out` | `tools/pipeline/src/web/asset-indexes.ts` (`pnpm pipeline asset-indexes`, en `all`) |
| Service worker | `apps/web/src/sw/sw.ts` (formato en `resolve.ts`, registro en `register.ts`) |
| Servidor | `../../server/docker/caddy/Caddyfile` (producción) y `apps/web/vite/assets.ts` (`vite preview`) |
| Medida | `apps/web/scripts/first-load.mjs` |

## Formato de `assets-web/`

`pnpm pipeline web-publish` lee `assets-out/manifest.json` (hay que regenerarlo antes con
`pnpm pipeline publish` si cambió algo) y escribe en `assets-web/` (o en `DC_WEB_ASSETS`):

| Ruta | Contenido | Caché HTTP |
|---|---|---|
| `_o/<aa>/<sha1><ext>` | Un objeto por contenido; `<ext>` es la extensión del nombre (`.json`, `.webp`, `.gz`, `.mp3`, `.svg`) | un año, `immutable` |
| `_o/<aa>/<sha1><ext>.br` | Brotli 9 de JSON, SVG y texto, si ahorra al menos un 10 % | igual |
| `_shards/<sha1>.json` (y `.br`) | `{ "ruta": "<sha1><ext>" }` de un trozo de las rutas | igual |
| `_index.json` | `{ v: 1, version, files, bytes, shards: { "<carpeta>": ["<sha1 del trozo>", ...] } }` | `no-cache` |
| `_index.prev.json` | El índice anterior | `no-cache` |
| `<ruta>` y `<ruta>.br` | El árbol de siempre, enlaces duros a los objetos | `no-cache` con `ETag` |

- **Trozos.** La clave es la carpeta de primer nivel (`maps`, `tiles`...; `""` en la raíz). Cada
  carpeta tiene `ceil(n / 512)` trozos y una ruta va al trozo `fnv1a32(ruta) % n` (FNV-1a de 32
  bits sobre las unidades UTF-16, el mismo en el pipeline y en el service worker, con vectores de
  prueba iguales en los dos tests). Hoy: 90 trozos e índice de 4.170 bytes.
- **Objetos.** Se copian con reflink (`COPYFILE_FICLONE`) donde el sistema de ficheros lo admite
  (btrfs en la Ally): no gastan disco y una reescritura de `assets-out` no cambia un objeto ya
  publicado. Se comprueba el sha1 de cada objeto nuevo contra el manifiesto.
- **Versiones.** Se conservan los objetos y trozos que nombran el índice vigente y el anterior
  (las pestañas abiertas con el anterior siguen funcionando); lo demás se borra. Es incremental:
  una segunda ejecución sin cambios no escribe nada.
- **Árbol.** Para el navegador sin service worker (Firefox en ventana privada) y para cualquier
  herramienta que pida una ruta. Al ser enlaces duros no ocupa disco.

## Service worker

Se registra en el build (`PIPPOP_SW=0` lo quita; nunca en `pnpm dev:web`) antes de cargar el
renderer, con `/sw.js?assets=/assets/` y ámbito `/`; la página espera hasta 4 s a que tome el
control (`clients.claim()`). Para cada `GET` del mismo origen bajo `/assets/` que no sea del
propio formato:

1. Resuelve la ruta con el índice y su trozo (los trozos se guardan en la caché `pippop-shards-v1`).
   Si la ruta no está, la petición pasa tal cual (el árbol contestará 404 o lo que tenga).
2. Busca el objeto en `pippop-objects-v1`; si no está, lo descarga una sola vez aunque lo pidan
   varias rutas, lo guarda y lo sirve desde la caché (sin `clone()`: con la red lenta, la rama que
   no se leía frenaba a la otra). Las peticiones con `Range` (música) se sirven del objeto
   guardado.
3. Apunta en `pippop-meta-v1` qué objeto sirvió para cada ruta.

Las búsquedas usan `ignoreVary` (el Caddy manda `Vary: Accept-Encoding` y la Cache API lo respeta).
En cada navegación se vuelve a pedir `_index.json` sin caché; si la versión cambió, **se limpia**:
de cada ruta apuntada se mira su objeto en la versión nueva (leyendo solo los trozos de esas
rutas); los objetos que ya no nombra ninguna, y los trozos que no están en el índice, se borran.
Sin red, se usa el último índice guardado.

## Índices de `assets-out` (T4)

Lo que el renderer pedía al arrancar solo para saber qué hay:

- `tiles/atlas/index.json`: imagen, tamaño y nombres de textura de cada página de
  `tiles/tiles.json`. La `TileLibrary` ya no lee las 747 páginas (4,3 MB, 0,42 MB en Brotli, 747
  peticiones) al entrar al mundo; cada página se lee al cargarla. Si el índice falta o no coincide
  con `atlases`, se leen todas como antes.
- `demonis/achievements/index.json`: los 259 iconos de logros, que antes salían del
  `manifest.json` entero (5,5 MB, que la web no publica: los logros se quedaban sin iconos).

## Servir y medir en local

```bash
cd client
pnpm pipeline asset-indexes && pnpm pipeline publish && pnpm pipeline web-publish
pnpm build:web                                   # pasarela: el propio origen
docker run -d --name pippop-caddy-local --network host \
  -v $PWD/../server/docker/caddy/Caddyfile:/etc/caddy/Caddyfile:ro \
  -v $PWD/apps/web/dist:/srv/web:ro -v $PWD/assets-web:/srv/assets:ro \
  -e PIPPOP_DOMAIN=":8099" -e GATEWAY_PORT=8090 caddy:2.10.0-alpine
node apps/web/scripts/first-load.mjs --target 127.0.0.1:8099 --profile /tmp/perfil --runs 2
```

El script pone delante del Caddy un proxy TCP que limita la bajada a 10 Mbit/s (`--mbit`) con
20 ms de latencia, para la página, el service worker y el WebSocket a la vez, y cuenta los bytes
al entregarlos. Con el mismo `--profile`, la segunda pasada es la visita en caliente. `--list`
enseña las peticiones, `--caches` los objetos guardados y `--shots <dir>` una captura al final.
