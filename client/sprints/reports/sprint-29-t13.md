# Sprint 29, T13: decorados de los mapas modernos

Ejecutor: `s29_t13` (Opus). Estado: HECHA (con dos pendientes fuera de alcance anotados en `docs/backlog.md`: el decorado de los márgenes, `modern-context`, y el modo táctico).

## Resumen

20605 y 20620 ya se ven como La Bourgade nevada: suelos, objetos y primer plano salen del banco propio de cada mapa, con los soles y la máscara del loader. La regla es la de `loader.swf` del pack 1.8.102, con citas de offset en el código y en `packages/world/README.md` §18. Hallazgos que corrigen el planteamiento de T11-fix:

- **No son 1.685 mapas, son 152.** `_global.DemonisModernTerrain.maps` (bloque 3616 del loader) trae 152 mapas (20600 a 20698, 31368 a 31432, 32000 a 32011). `admit` exige esa entrada, así que el Flash solo dibuja con decorado propio esos 152. Los otros 1.533 bancos de `modern-packs` no los usa. La condición del servidor (`rules/modernTerrain.ts`, 1.685 mapas, altura y caminabilidad) es otra regla y no se toca. 21605, 21826, 21900 y 20694 no son modernos y no cambian.
- **Soles.** El bloque de `DemonisModernContext1887` (3619) vuelve a fijar `maps[id].suns` de los 152 mapas, y `DemonisFrigostRecette131026` (3620) lo sustituye al construir en 81. En 20605 quedan `[7, 289, 348, 570]`, uno por borde.
- **Encuadre y máscara.** `DemonisModernRecette` (bloque 3617) cambia `getZoomFactor`, `center` y `applyMask` en estos mapas: la máscara es `bounds(map)` (de `(-26.5, -80)`-`(768.5, 553.5)` ampliado con cada celda) y el zoom es `min(432 / alto, 742 / ancho, 1)`. En un 15x21 llano sale zoom 0,682 con bandas a los lados. El mismo bloque quita la capa de soles de borde de Demonis (`markersWrapper`): los soles de T8 no se dibujan en estos mapas.
- **`frigost.png` no es el decorado actual.** El render que Demonis guarda de 20605 como vecino (`clips/gfx/modern-context/54172969.swf`, rasterizado con arakne y recortado a 742x540) coincide pieza a pieza con nuestro dibujo (casa con engranajes pegada al zaap, caminos, casas de arriba). `frigost.png` tiene otros objetos en otros sitios y otro encuadre: es de otra versión o de otro estado del mapa (pregunta abierta 11).

## Formato `.dmp`

Lo sirve `Demonis/03-retro/resources/app/modern-resource-store.cjs` (proceso principal de Electron, intercepta `file://` bajo `clips/gfx/modern-native/`). Sin cifrado:

| Parte | Formato |
|---|---|
| `INDEX.json` | `{ format: "demonis-modern-resource-banks-1", maps: { "<id>": { sha256, bytes, files } } }`, 1.685 bancos, 6,8 GB |
| Cabecera | `"DMR1"`, longitud `n` (u32 LE, de 2 a 8 MiB), JSON `{ format: 1, map, files: [[nombre, desplazamiento, empaquetado, bytes, comprimido, sha256]] }` |
| Datos | desde `8 + n`; `comprimido = 1` es deflate sin cabecera; cada recurso se valida con su tamaño y su sha256, y el banco con los de `INDEX.json` |
| Nombres | `g/<n>.swf`, `o/<n>.swf`, `ground.swf`, `objects.swf`, `foreground.swf` |

Cada SWF es un frame con formas rellenas de bitmaps (PNG dentro de `DefineBitsJPEG2`), a veces con varias, giradas o con morphs; un solo SWF de los 9.181 usa un filtro que arakne no pinta (`GradientGlowFilter`, `31423 o/1025`, textura vacía con aviso).

## Qué se hizo

- **Pipeline** (`tools/pipeline/src/shapes/`):
  - `dmp.ts`: lector y validador de bancos con las mismas comprobaciones que el retrocliente, y `buildDmp` para los tests.
  - `modern-loader.ts`: catálogo de los 152 mapas evaluando en línea recta los bloques de datos del loader (intérprete mínimo: pila, `_global`, locales, miembros, `InitArray`, `InitObject`; se para en la primera acción de control). `graphics`, `floors` y `suns` con las dos sustituciones.
  - `demonis-modern-terrain.ts` y su worker: etapa `demonis-modern-terrain` (registrada en `cli.ts`; `--only` con lista de ids o glob, `--limit`). El worker saca cada tanda de SWF de su banco a un temporal, la rasteriza con el camino de las formas estáticas del sprint 07 (`exportTimeline` de arakne, `fixHairlines`, `padToGrid`, resvg a escala 2, recorte) y la borra. Caché por sha256 del SWF. Por mapa escribe una biblioteca con el formato de `tiles/` (objeto `0` = primer plano; páginas de 2.048 llenadas de una en una; las 11 texturas de más de 4.094 px a escala 2 van a páginas `*-x1` con `meta.scale = "1"`), `backgrounds/index.json` vacío y `map.json`; además `demonis/modern-terrain/index.json`, `sources.json` de la etapa (banco por el sha256 de `INDEX.json`) y `_build/demonis-modern-terrain-summary.txt` (fichero propio; no toca los resúmenes compartidos).
- **Núcleo:** `packages/game-core/src/rules/modernDecor.ts` (`admitModernDecor`, `modernDecorGroundLevel`).
- **Assets:** `packages/assets-runtime/src/modernDecor.ts` (`createModernDecorSource`): índice, `map.json`, admisión y una `TileLibrary` por mapa (`createTileLibrary` con la URL del mapa, sin caché propia, las 4 últimas guardadas).
- **Mundo** (`packages/world`): `WorldViewOptions.modernDecor`. Si el mapa se admite: piezas de la biblioteca del mapa, sin fondo, `groundLevel` de `floors` (`map/modern.ts`, también para actores y picking), soles (objeto 1030 global, `zIndex` 100000 + i) y primer plano (`zIndex` 1000000) en `object2` (`MapRenderer.buildModern`), máscara `bounds` y encuadre `boundsFrame` / `Camera.setMaskBounds`. `EdgeOverlay` recibe los soles del mapa: las franjas siguen, los soles del mapa reciben el clic de su borde y no se dibuja ninguno propio. Los mapas no modernos no cambian. `WorldHost` pasa `createModernDecorSource(assetsBaseUrl)`.
- **Contratos y documentación:** `docs/CONTRACTS.md` (C7, ampliación T13, y registro), `packages/world/README.md` §18, `tools/pipeline/README.md` (sección nueva), `docs/backlog.md` (pendiente resuelto y dos nuevos), preguntas abiertas 10 a 13 del sprint y `docs/decisions.md` regenerado con `node sprints/_decisiones.cjs .`. Fixture `fixtures/modern-terrain/20605.json` (copia del `map.json` publicado).

## Ejecución de la etapa (los 152 mapas)

```
UV_THREADPOOL_SIZE=16 pnpm pipeline demonis-modern-terrain --rc <retroclient> --cache /var/tmp/s29_t13-cache --jobs 12
demonis-modern-terrain: 152 mapas (152 publicados, 152 en el loader, 1533 bancos sin uso), 28791 texturas, 9181 SWF rasterizados en 107 s, 1519 s, 421.9 MB, 1 avisos, 0 errores
  textura grande: 31377 g1_f1 4772x1904 a escala 1   (y otras 10)
  aviso: 31423 o1025_f1: arakne: filtro GradientGlowFilter sin soporte
```

- Tiempo: 25 min con todas las páginas reescritas (11,5 min en una pasada anterior con parte de las páginas en caché); el raster de los 9.181 SWF distintos tarda menos de 2 min. Salida: 422 MB en `assets-out/demonis/modern-terrain/`. Para 20605: 211 suelos, 59 objetos y el primer plano en 17 páginas (unos 208 MB de vídeo).
- Sin `UV_THREADPOOL_SIZE`, sharp codifica como mucho 4 páginas a la vez y la pasada pasa de la hora (anotado en el README del pipeline).
- Los 1.533 bancos restantes no se procesan porque el Flash no los usa. Si algún día hicieran falta: unos 69.000 SWF distintos (4,7 GB sin comprimir); por proporción, unas 2 horas y 4 a 5 GB de salida.
- Desviación: la caché va en `/var/tmp/s29_t13-cache` y no en `/tmp/s29_t13-*`. `/tmp` es un tmpfs de 5,7 GB en RAM y los SWF extraídos (4 GB) lo llenaron (EDQUOT); por eso el worker ya no guarda los SWF extraídos.

## Tests

| Check | Resultado |
|---|---|
| `tools/pipeline/test/unit/demonis-modern-terrain.test.ts` (banco sintético: lectura, deflate, índice, firma, nombres prohibidos, datos corruptos; catálogo con bloques AVM1 sintéticos y `DemonisFrigostRecette`; selección, entradas de `tiles.json`, texturas grandes) | 9 de 9 |
| `tools/pipeline/test/rc/demonis-modern-terrain.rc.test.ts` (loader y bancos reales: 152 mapas, 1.685 bancos, soles de 20605, cada número de `graphics` en su banco) | 2 de 2 (`vitest --project pipeline-rc`) |
| `packages/game-core/test/rules/modernDecor.test.ts` (admite 20605, rechaza celda distinta, capa 1, otro tamaño, 21605; `groundLevel`) | 4 de 4 |
| `packages/assets-runtime/test/modernDecor.test.ts` (decorado de un mapa admitido, caché de la biblioteca, nulos, 404 sin aviso, `map.json` ilegible) | 4 de 4 |
| `packages/world/test/modernDecor.test.ts`, sin GPU: «modern map draws grounds and objects from its own library, with no background», soles y primer plano, mapa no moderno intacto, máscara y encuadre, `floors`, barras de borde sin soles repetidos | 6 de 6 |
| `pnpm check` en `client/` | verde: 388 ficheros, 3.276 tests; `golden.test.ts.snap` sin cambios |

## Capturas

Comando: `cd client/apps/desktop && pnpm exec electron-vite build && xvfb-run -a pnpm exec playwright test --project=ui <filtro>` (PNG borradas antes de `--update-snapshots` y segunda pasada sin él).

- `sprint29-frigost`: regeneradas `frigost-20605-ui-linux.png` (zaap de La Bourgade, casas nevadas, soles de los bordes) y `frigost-20620-ui-linux.png` (casas-barco, molino, foso de piedra). Las de 21605, 21826, 21900 y 20694 no cambian (7 en verde, 6 saltados por falta de la captura del Flash). Revisadas a ojo.
- **SSIM informativo de 20605 contra `frigost.png`:** 0,2474 (antes 0,1631; `DC_DEMONIS_FRIGOST=.../Demonis/docs/screenshots/frigost.png`). Sigue lejos porque `frigost.png` es otro decorado y otro encuadre (ver resumen). Contra el render de contexto de Demonis (`modern-context/54172969.swf`) el mapa de nuestra captura da SSIM ≈ 0,94 (ImageMagick, DSSIM 0,029; medido en la primera regeneración, con el mismo dibujo de 20605).
- `sprint29-quests`: sus dos capturas usan 20605 de fondo y se regeneraron (`sprint29-quests-ui-linux.png`, `sprint29-quests-empty-ui-linux.png`); solo cambia el mapa detrás del diario (comparadas lado a lado con las anteriores).
- Sin cambios: `sprint29-world-overlays` (3, incluido el de 20605 con el logo, cuyos bordes llevan ahora un sol del mapa cada uno), `world-host` (5), `move` (sprint 14), `sprint29-companion` y `sprint29-rarity`. No hay specs con nombre `sprint12*` ni `sprint14*`; ninguna otra spec usa un mapa moderno (búsqueda de ids en `fixtures/scenarios` y `e2e`).

## Preguntas abiertas decididas (filas 10 a 13 del sprint)

10. Mapas con decorado propio: los 152 del loader, no los 1.685 del servidor.
11. `frigost.png` no coincide con el decorado publicado: se sigue el loader; el SSIM contra `frigost.png` queda informativo.
12. Barras de borde en mapas modernos: franjas sí, soles propios no (el loader quita esa capa).
13. Márgenes (`modern-context`): fuera de T13, bandas negras de momento.

## Pendiente

- Decorado de los márgenes con los mapas vecinos (`DemonisModernContext`, `clips/gfx/modern-context/`), en `docs/backlog.md`.
- Ocultar primer plano y soles en modo táctico cuando exista ese modo, en `docs/backlog.md`.
- La etapa no está en `pnpm pipeline all`: es un paso de publicación aparte (`demonis-modern-terrain`, 25 min).
- Capturas solo de Linux.
