PARCIAL

# Sprint 12: renderer del mundo (T1 a T7 y revisión final hechas; T8 bloqueada por capturas)

Estado: **PARCIAL**, solo porque T8 (comparación con el cliente Flash) está `BLOQUEADO` hasta que el
usuario haga las capturas de `docs/visual-capture.md`; con ellas es una orden
(`pnpm --filter @dc/world-review compare`). Hechas T1 (contrato), T2 (`GDF`, estado y selectores), T3
(picking y variantes), T4 (biblioteca de tiles), T5 (escena del mapa), T6 (cámara y entrada), T7
(integración en la app de escritorio y modo réplica) y la revisión final OPUS (al final: memoria de
vídeo, `diffWorld`, criterio de fps, documentos y T8 preparada). Este informe funde los de T2, T3 y T4
(antes en ficheros sueltos).

| Tarea | Ejecutor | Rama y commit | Estado |
|---|---|---|---|
| T1 contrato del mundo y de capas | `s12_t1` (Opus 5.5) | `main`, `bfbeb32` | HECHO |
| T2 `GDF`, estado del mapa y selectores | `s12_t2` | `s12-t2`, `62b0d76` (merge `e79b42c`) | HECHO |
| T3 picking por celda y variantes | `s12_t3` (Sonnet 5.5) | `s12-t3`, `f9c98a5` (merge `b566e75`) | HECHO |
| T4 biblioteca de tiles | `s12_t4` (Sonnet 5.5) | `s12-t4`, `d9ba56c` (merge `f336b56`) | HECHO |
| T5 escena del mapa en Pixi | `s12_t56` (Opus 5.5) | `main` | HECHO |
| T6 cámara, zoom y eventos de entrada | `s12_t56` (Opus 5.5) | `main` | HECHO |
| T7 integración en la app y modo réplica | `s12_t7` (Sonnet 5.5) | `main`, ver abajo | HECHO |
| T8 comparación visual con el Flash | OPUS | `main` (preparada en la revisión final) | BLOQUEADO (faltan las capturas del usuario) |
| Revisión final | `s12_final` (Opus 5.5) | `main`, `sprint-12: revisión final` | HECHO |

Dependencias: 07 y 10 en `HECHO`; 11 en `PARCIAL` solo por el e2e con servidor y la paridad de caminos
contra el Flash (pregunta 5 del sprint).

## T1: contrato del mundo y de capas (HECHO)

Ejecutor `s12_t1` (Opus 5.5), rama `main`, 12-oct-2026. Las preguntas 9 y 14 se corrigieron en T5 (abajo).

### Qué fija el contrato

Fuente única: `packages/world/README.md` (13 secciones en T1; la 14 la añade T5). Resumen:

1. **Dónde vive cada tipo.** El modelo (`WorldMapModel`, `WorldModel`, `WorldDiff`) está en
   `packages/game-core/src/world/types.ts`, porque lo producen selectores de `game-core` y `game-core`
   no puede importar `world`; `@dc/world` lo reexporta. La vista (`WorldView`, `WorldEvent`,
   `WorldViewOptions`, `WorldLayers`) está en `packages/world/src/types.ts`; capas, `zIndex` y
   constantes en `packages/world/src/layers.ts`; la biblioteca de tiles en
   `packages/assets-runtime/src/tileTypes.ts`.
2. **Unidades y espacios:** 1 unidad = 1 px de Flash (atlas a `meta.scale = "2"`); espacio del mapa
   con origen en el centro de la celda 0 a nivel 7; escenario de 742x432; lienzo en px CSS. Fórmulas
   de paso entre los tres.
3. **Árbol de escena:** `camera > map > (maskShape, masked[ground, object1, grid, zone, select,
   pointer, object2], overlay)`. Máscara en coordenadas del mapa; `overlay` sin máscara.
4. **`zIndex` en `object2`:** `cell*100` objeto de capa 2, `+1` externo, `+30+k` actores (`k` de 0 a
   99, como el Flash), `100000` vista fantasma. Los sprints 13 y 18 añaden hijos con
   `MapRenderer.layers()` sin tocar `MapRenderer`.
5. **`GDF`:** cuatro formas reales del Java (con entradas, sin entradas, puertas sin tercer campo,
   pelea con `|` final), reglas de parseo y de `malformed`; `MapHeader` gana `objectFrames` y
   `objectInteractive`; semántica del reducer, de `selectWorldModel` (estable por identidad) y de
   `diffWorld` con frame e interactividad **efectivos**.
6. **Colocación:** ancla por textura (`texture.defaultAnchor`, recopiada al cambiar de textura), tabla
   de índice de textura por capa y clase, rotación y espejo, fondo con `originPx` y `sizePx`, casos de
   Frigost.
7. **Variantes:** FNV-1a 32 con valores de referencia calculados (`"10000:250:ground"` = 3061184110,
   variante 2 de 3) y la muestra de uniformidad `[3320, 3333, 3347]`.
8. **Biblioteca de tiles:** formatos medidos de `tiles.json`, páginas de atlas y `backgrounds/index.json`;
   traducción a `TileInfo`; carga perezosa por página; regla de fondos `backgroundKeys`.
9. **Picking:** `cellPolygon`, `pickCell` y los casos numéricos del sprint (comprobados contra los
   fixtures); la máscara la aplica `WorldView`.
10. **Interacción, cámara y ciclo de vida:** hover, área de clic, prioridad de `objectClick`,
    `cellHover` solo al cambiar, encuadre del Flash, `fitScale` (1280x800: 1.7251, `stageOrigin` y
    27.39), zoom anclado, límite del paneo, destrucción sin tocar texturas y `sceneReady()`.

### Qué se hizo

| Fichero | Contenido |
|---|---|
| `packages/world/README.md` | Contrato completo (nuevo) |
| `packages/game-core/src/world/types.ts` | `WorldMapModel`, `WorldModel`, `WorldDiff` |
| `packages/game-core/src/selectors/world.ts` | Firmas de `selectWorldModel` y `diffWorld` (lanzan `pendiente de T2`) |
| `packages/game-core/src/rules/picking.ts` | `PickMap`, `CellPolygon`, firmas de `cellPolygon` y `pickCell` (lanzan `pendiente de T3`) |
| `packages/world/src/types.ts` | Reexporta el modelo; `WorldViewOptions`, `WorldEvent`, `WorldEventName`, `WorldView`, `WorldLayerName`, `WorldLayers` |
| `packages/world/src/layers.ts` | `LAYER_ORDER`, `MASKED_LAYERS`, `object2ZIndex`, `externalZIndex`, `spriteZIndex`, escalas de rotación impar, rejilla, matriz de hover, `TILE_FPS`, constantes de Frigost |
| `packages/world/src/variant.ts` | Firma de `variantIndex` (lanza `pendiente de T3`) |
| `packages/world/test/layers.test.ts` | 3 tests de las constantes |
| `packages/assets-runtime/src/tileTypes.ts` | `TileLayer`, `TileKind`, `TileInfo`, `BackgroundTexture`, `TileLoader`, `TileLibraryOptions`, `TileLibrary` |
| `packages/assets-runtime/src/tiles.ts` | `FRIGOST_BACKGROUND_MAP_RANGES`; firmas de `backgroundKeys` y `createTileLibrary` (lanzan `pendiente de T4`) |
| `index.ts` de `game-core`, `game-core/rules`, `world` y `assets-runtime` | Exportaciones de todo lo anterior |
| `packages/assets-runtime/package.json`, `pnpm-lock.yaml` | `pixi.js` 8.21.0 (ya fijada en el monorepo) |
| `packages/world/tsconfig.json` | Sin `references` (con ellas `tsc --noEmit` exigía los `.d.ts` construidos: error TS6305) y `lib` con DOM, como `ui` |

Documentos protegidos actualizados: `sprints/sprint-12-renderer-mundo.md` (ampliaciones de C3 a C7
cerradas, colocación, picking, `GDF`, T1 a T5, tests, trampas y preguntas 5 a 15),
`docs/CONTRACTS.md` («Ampliaciones (sprint 12)» en C3, C4, C5, C6 y C7, y 5 filas en el registro),
`docs/ARCHITECTURE.md` (filas de `assets-runtime` y `world`), `docs/backlog.md` (sección del sprint
12 y tres entradas anteriores marcadas como resueltas) y `docs/decisions.md` (regenerado).

### Mediciones que sostienen el contrato

Sobre `assets-out/` (pasada limpia del sprint 10) y `fixtures/maps/` (scripts desechables, fuera del
repo):

- `tiles.json`: 835 suelos y 6.310 objetos; claves `kind`, `origin`, `sizePx`, `tex`, `child`,
  `variants`, `frames`, `fps`, `isBackground`, `file`. `random_child` y `anim_child` no existen como
  `kind`: son `random_variant`/`anim_loop` con `child: true` (471 y 80). En las 7.145 entradas,
  `variants` y `frames` valen `tex.length` y `fps` es 60.
- No hay índice textura → página en `tiles.json`, y 461 ids reparten sus texturas entre dos páginas;
  las 120 páginas suman 4,3 MB de `.json`.
- 1.786 texturas tienen un `anchor` distinto del frame 1 de su símbolo y el ancla no coincide con
  `origin` de `tiles.json` (que es de la caja recortada del frame 1). De ahí la regla de ancla por
  textura.
- `backgrounds/index.json`: 1.199 claves, 921 de `backgrounds/frigost/`, 4 `ground/<id>` (20694 a
  20697). Frigost dibuja un bitmap de 1247x881 a 743x434 (escala no proporcional).
- Fixtures: los 7 mapas solo usan ids presentes en `tiles.json`; ninguno usa un suelo
  `isBackground`. Mapa 10000 fondo 341; 6 y 7411 fondo 71; 4, 8954 y 7787 sin fondo. Casos del
  sprint comprobados: mapa 6 celda 19 (suelo 5, rotación 1, pendiente 1), celda 197 (nivel 8,
  `(450.5, 155.5)`), mapa 4 celda 407 (nivel 8, pendiente 10, `(53, 358)`), mapa 7411 celda 297
  (zaap 7000, interactivo, con espejo).
- Java: el `GDF` de un mapa sin objetos sale como `GDF` a secas (`GameMap.java:1662-1667`: el `if` de
  `SocketManager.java:365-370` compara con `""`), y el de pelea termina en `|`
  (`SocketManager.java:1834`).

### Comandos

```
$ pnpm install --offline            # pixi.js en @dc/assets-runtime
Already up to date ... Done in 1.9s

$ pnpm -r exec tsc --noEmit         # antes de quitar las references de world
src/types.ts(7,34): error TS6305: Output file '.../assets-runtime/src/index.d.ts' has not been built ...
$ pnpm -r exec tsc --noEmit         # después
(sin salida, código 0)

$ pnpm vitest run --project world
 ✓ world test/layers.test.ts (3 tests)
      Tests  4 passed (4)

$ pnpm check
Checked ... No fixes applied.
✔ no dependency violations found (459 modules, 1667 dependencies cruised)
 Test Files  102 passed (102)
      Tests  640 passed (640)

$ node sprints/_decisiones.cjs . && node sprints/_decisiones.cjs . --check
1 10 187
docs/decisions.md al día
```

`dependency-cruiser` confirma que `world` no importa `@dc/protocol` (regla `world-sin-protocol`, sin
violaciones). Sin `TODO` nuevos en el código; las firmas pendientes lanzan un error con la tarea que
las implementa.

### Decisiones provisionales del orquestador de T1 (preguntas 5 a 15 del sprint)

5. El sprint arranca con el 11 en `PARCIAL` (lo que falta no lo usa el renderer).
6. El modelo vive en `game-core` y `world` lo reexporta.
7. `TileLibrary` con `load`, `loadBackground` y `background(mapId, bg)`; `ready()` lee los `.json` de
   todas las páginas; `WorldView.sceneReady()`.
8. Ancla por textura (`texture.defaultAnchor`), recopiada al cambiar de textura.
9. El frame de `GDF` solo se aplica a `stop_multi`, acotado a `frames`; igual la pendiente en suelos.
10. `GDF` con `map === null` se ignora; todo `GDM` corto vacía frames e interactividad.
11. Mapas irregulares: se dibuja todo, la máscara recorta y solo se elige dentro del rectángulo.
12. `overlay` sin máscara.
13. La cámara vuelve a zoom 1 al reconstruir la escena.
14. Suelo `isBackground` en una celda: no se dibuja; objeto 7000 de 20605/239 con el rectángulo de
    Frigost.
15. Firmas de T2 a T4 en código para trabajar en paralelo sin tocar `index.ts` ni el lockfile.

## T2: `GDF`, estado del mapa y selectores (HECHO)

### Qué se hizo

- `packages/protocol/src/packets/map.ts`: kind `map.objectFrames` (`MapObjectFramesPacket`,
  `MapObjectFrameEntry`) y entrada `GDF` en `MAP_ENTRIES` con `// SocketManager.java:1783`. Acepta
  `GDF` a secas, `GDF|`, entradas vacías (el `|` final de pelea) y campos de más; `cell` no entero o
  negativo, `frame < 1` o no numérico, menos de dos campos y `GDFx` dan `malformed`.
  `interactive = (tercer campo === "1")` y sin tercer campo la clave no existe.
- `game-core`: `MapHeader` gana `objectFrames` y `objectInteractive` (obligatorios);
  `reduceMapObjectFrames` en `reducers/map.ts` y su `case` en `reduce.ts`; `GDM` corto los vacía, el
  completo los conserva (también con `error`); `GDF` con `map === null` o fuera de `entering`/`world`
  se ignora; si nada cambia, mismo `state`.
- `selectors/world.ts`: `selectWorldModel` (caché por sesión, 8 como mucho) y `diffWorld` (frame e
  interactividad efectivos, orden de celda creciente, `interactive` solo si `next` tiene entrada).
- Tests: `protocol/test/packets/map.test.ts` (4 casos nuevos), `game-core/test/reduce/map.test.ts` (6),
  `game-core/test/selectors/world.test.ts` (4, fichero nuevo); expectativas actualizadas en
  `reduce/map.test.ts`, `reduce/reduce.test.ts`, `scenarios/bot-enter.test.ts` y el snapshot.

Checks nombrados en verde: `parses GDF with interactive flag`, `parses GDF doors without flag`,
`parses GDF without entries and with trailing separator`, `GDF keeps previous interactive when flag
missing`, `GDF before the full map survives GDM full`, `GDM short clears object frames`,
`selectWorldModel is referentially stable`, `diffWorld emits objectFrame per changed cell`,
`diffWorld emits map.replaced on new map`. `pnpm check` en verde (103 ficheros, 654 tests).

### Desviaciones y notas de T2

1. El snapshot muestra los dos `Map` vacíos como `[]` (`toPlain` aplana los `Map`), no como `Map {}`.
2. Estabilidad ampliada: `selectWorldModel` devuelve el modelo anterior si `state.map` cambia de
   identidad pero comparte `cells`, `objectFrames`, `objectInteractive` y escalares (caso `GDK` tras el
   `GDM` completo).
3. El reducer guarda el valor crudo (`frame` 1 aunque la celda no tuviera entrada); `diffWorld` no emite
   nada si el valor efectivo no cambia.
4. `packages/protocol/src/index.ts` no exporta `MapObjectFramesPacket` ni `MapObjectFrameEntry`;
   `PacketOf<"map.objectFrames">` basta.
5. No hay línea `GDF` en `fixtures/golden/` (sprint 01 `PARCIAL`): los casos son literales del sprint
   citados con el Java.
6. `packages/protocol` con `vitest run` completo falla `coverage.golden.test.ts` porque
   `fixtures/golden/` solo trae `INDEX.md`; ya fallaba antes y `pnpm check` lo excluye.

Propuestas de texto de T2 para documentos protegidos: **aplicadas en T5** (README §4, «Ampliación de
C4» y «Selectores», y sprint 12, T2).

## T3: picking por celda y variantes deterministas (HECHO)

- Cuerpos de `packages/game-core/src/rules/picking.ts` (`cellPolygon`, `pickCell`) y
  `packages/world/src/variant.ts` (`variantIndex`), firmas de T1 intactas.
- `cellPolygon`: `CELL_COORD[groundSlope]` desplazado a `cellToScreen(id, width, groundLevel)`;
  pendiente fuera de 1..15 (o no entera) usa la 1; `RangeError` con id no entero o fuera de rango.
- `pickCell`: ids de mayor a menor, solo `active === 1`, par-impar con el borde incluido (comprobación
  exacta de arista antes del rayo: las coordenadas son múltiplos de 0.5). No aplica la máscara.
- `variantIndex`: FNV-1a 32 bits sobre UTF-8 de `"<mapId>:<cellId>:<layer>"`, `% n + 1`; el hash es
  privado del módulo y el test lo contrasta con una referencia local, los vectores `""` y `"a"` y los 5
  valores congelados del README §6. Muestra de uniformidad exacta `[3320, 3333, 3347]`.

Salida en rojo antes de implementar (`pnpm exec vitest run packages/game-core/test/rules/picking.test.ts
packages/world/test/variant.test.ts`): 8 de 8 fallan con `pendiente de T3 (sprint 12)`. En verde tras
implementar (un fallo intermedio era del propio test). Checks nombrados: los 7 del sprint más
`pickCell: border counts as inside and the higher id wins`. Sin desviaciones ni propuestas.

## T4: biblioteca de tiles (HECHO)

- `packages/assets-runtime/src/tiles.ts`: `backgroundKeys` y `createTileLibrary`; firmas de T1 sin
  cambios. `src/defaultTileLoader.ts` (sin exportar): `fetch` para los JSON, `Assets.load` para las
  imágenes y `new Spritesheet(texture, data).parse()` para las páginas.
- `ready()` lee `tiles.json`, `backgrounds/index.json` y todas las páginas en paralelo y construye el
  índice textura a página; idempotente; si falla, rechaza y se puede reintentar. `load` y
  `loadBackground` nunca rechazan. Una petición por página en toda la vida; una página o imagen que
  falla se avisa una vez y no se reintenta. `texture` avisa una vez por capa e id sea cual sea el
  motivo, y no avisa antes de `ready()`. Tras cargar una página se suelta su JSON.
- Fondos: `index.json` primero (los de Frigost a 743x434 y no a los 1247x881 del bitmap); si no hay
  clave y el suelo `<bg>` es de atlas, `key = "tile/<bg>"` con `originPx = defaultAnchor * orig`.
- Tests: `packages/assets-runtime/test/tiles.test.ts` con un `TileLoader` falso sobre
  `test/fixtures/sample-out/` (se llama así porque `.gitignore` ignora `assets-out/` en cualquier
  nivel). Checks nombrados: los 5 del sprint más `info is undefined until ready resolves`,
  `concurrent first load requests each page once`, `failed page warns once and never rejects`.
- Datos reales (script desechable con el cargador falso): `ready()` en unos 95 ms; las 7.145 entradas
  en `info`; todas las texturas de suelo resuelven con 4 peticiones de atlas; con todos los objetos,
  119 de 120 páginas pedidas y 0 avisos.
- El cargador por defecto quedó sin probar con WebGL: **verificado en T5** (abajo).

Propuestas de texto de T4 para documentos protegidos: **aplicadas en T5** (README §8, «Carga»).

## T5: escena del mapa en Pixi (HECHO)

Ejecutor `s12_t56` (Opus 5.5), rama `main`, 12-oct-2026.

### Qué se hizo

| Fichero | Contenido |
|---|---|
| `packages/world/src/map/placement.ts` | Reglas sin Pixi: índice de textura por capa y clase (README §5), rotación, escala y espejo, frame e interactividad efectivos, áreas de clic (rectángulo y polígono) |
| `packages/world/src/map/MapRenderer.ts` | Árbol `map > (maskShape, masked[ground..object2], overlay)`, fondo, suelos, capa 1, capa 2 con `zIndex = cell*100`, rejilla (`cellPolygon` de cada celda activa), máscara en coordenadas del mapa, animación `anim_*` a 60 fps, `setObjectFrame` (`GDF` sin reconstruir), `objectAt` (área de clic con espejo, mayor `zIndex` primero), hover con el filtro del `WorldView`, `layers()` para los sprints 13 y 18, `preloadMap` |
| `packages/world/src/WorldView.ts` | `createWorldView(options, hooks?)`: aplicación Pixi, escena por petición (descarta construcciones viejas; `GDF` sobre el modelo pendiente), `sceneReady`, ticker único, cámara, eventos del lienzo, destrucción sin tocar texturas; importa `pixi.js/unsafe-eval` |
| `packages/world/src/layers.ts` | `MANUAL_HIT_POLYGON` y la corrección de `MANUAL_HIT_OBJECT` |
| `packages/world/src/index.ts` | Exporta `createWorldView`, `WorldViewHooks`, `SceneStats`, `clientFrame`, `fitStage` |
| `packages/world/test/MapRenderer.test.ts`, `test/fixtures.ts`, `test/vite-glob.d.ts` | Tests de componente sobre el árbol de contenedores (sin WebGL) con los mapas de `fixtures/maps/` y una `TileLibrary` falsa con texturas reales de Pixi |
| `tools/world-review/` (paquete nuevo) | Arnés con WebGL real: Vite sirve la página, `assets-out/` y `fixtures/`; Chromium de Playwright dibuja mapas reales con la biblioteca por defecto y guarda capturas y `report.json` en `assets-out/_build/review/sprint-12/` |

Checks nombrados (en `packages/world/test/MapRenderer.test.ts`): `MapRenderer: layer order matches
table`, `MapRenderer: zIndex of object2 is cell*100`, `MapRenderer: rotation and flip transforms` (mapa
6 celda 19: rotación `PI/2`, escala `(0.5185, 1.9286)`; zaap del 7411 con `scale.x = -1`),
`MapRenderer: inactive cells draw nothing` (mapa 4, 220 celdas inactivas), `MapRenderer: GDF changes
texture only` (mismos nodos en todas las capas; textura y ancla del frame nuevo; interactividad; frame
acotado). Además: `GDF frame per class follows gotoAndStop of the Flash`, `animated tiles run at 60 fps
and stay on frame 1 without animate` (7787, objeto 7350 `anim_child` de 320 frames: frame 61 a 1 s,
ancla copiada, vuelta completa) y `hover filter only on interactive objects and hit area of Frigost`.
Son tests sobre el árbol: en Node Pixi no crea filtros sin `document`, así que el filtro de hover lo
pasa el `WorldView` y los tests usan un objeto cualquiera.

### Verificación con WebGL (y del cargador por defecto de T4)

`pnpm --filter @dc/world-review capture` (Chromium de Playwright con SwiftShader, lienzo de 1484x864
salvo donde se indica; la segunda construcción reutiliza las texturas):

```
10000: ok carga 941 ms, construcción 3.7 ms en frío y 1.3 ms en caliente, 13 páginas de atlas, avisos 0, consola 0
6: ok carga 714 ms, construcción 7.0 ms en frío y 2.4 ms en caliente, 10 páginas de atlas, avisos 0, consola 0
4: ok carga 1239 ms, construcción 4.8 ms en frío y 2.2 ms en caliente, 21 páginas de atlas, avisos 0, consola 0
7411: ok carga 949 ms, construcción 4.9 ms en frío y 1.7 ms en caliente, 13 páginas de atlas, avisos 0, consola 0
8954: ok carga 659 ms, construcción 4.7 ms en frío y 2.0 ms en caliente, 9 páginas de atlas, avisos 0, consola 0
7787: ok carga 1923 ms, construcción 3.2 ms en frío y 0.8 ms en caliente, 36 páginas de atlas, avisos 0, consola 0
1: ok carga 437 ms, construcción 4.8 ms en frío y 4.2 ms en caliente, 1 páginas de atlas, avisos 0, consola 2
10000-grid, 7411-zoom2, 4-gdf (151;3;0 y 164;5;1), 21000-frigost (sin clave), 10000-1280x800: ok, avisos 0
10000-csp-t7: ok (CSP propuesta para T7)
csp-app (CSP actual de la app): se cuelga; consola: "Creating a worker from 'blob:...' violates ... script-src 'self'"
```

- El cargador por defecto funciona con WebGL: `Assets.load` de las páginas `.webp`, `Spritesheet` con
  `meta.scale = "2"`, anclas por textura y fondos de `backgrounds/`, sin avisos. Lo de la consola del
  mapa 1 son los 404 de `assets-out/maps/1_kenzhuX.json`, que el arnés busca para el fondo y no existe.
- La CSP actual de la app (`default-src 'self'; img-src 'self' data: dca:; script-src 'self'`) cuelga
  la carga: Pixi decodifica en un worker `blob:` y la CSP lo bloquea sin que la promesa falle. Con
  `worker-src 'self' blob:; connect-src 'self' dca:` dibuja sin errores y sin `unsafe-eval` (gracias a
  `pixi.js/unsafe-eval`). Pasa al encargo de T7.
- Criterio de 50 ms: el mapa 10000 se construye en 1,3 a 1,6 ms con las texturas cargadas (unos 4 ms
  la primera vez).
- Criterio de 60 fps con 15 objetos animados: `DC_REVIEW_GPU=1 pnpm --filter @dc/world-review capture
  anim16 fps-static` (Chromium completo sin ventana, GTX 1050 Ti con D3D11, 16 objetos `anim_*` reales
  puestos en el 10000, medida tras 5 s de calentamiento): **55,0 fps** con los 16 animados y **57,4 fps**
  con el mapa estático. El techo lo pone el modo sin ventana, no la escena; la medida definitiva va a
  T7, en la app.
- Hover y clic en el navegador real (`7411-hover-zaap`, `4-hover-resource`): pasar el ratón sobre el
  zaap y sobre el recurso 7526 aplica el filtro; clic izquierdo y derecho dan
  `["objectClick",297,7000,0]` y `["objectClick",297,7000,2]`, y un clic fuera del objeto
  `["cellClick",357,null,0]` (igual en el 4 con las celdas 151 y 211).

Capturas (copias reducidas en `sprints/reports/sprint-12/`; las originales de 1484x864 en
`assets-out/_build/review/sprint-12/`):

| Mapa | Captura |
|---|---|
| 10000 (fondo 341) | `10000.webp`; con rejilla, `10000-grid.webp` |
| 6 (fondo 71) | `6.webp` |
| 4 (cueva, sin fondo, 220 celdas inactivas) | `4.webp`; con `GDF` en 151 y 164, `4-gdf.webp`; hover del recurso (antes y después), `4-resource-hover.webp` |
| 7411 (zaap con espejo) | `7411.webp`; zoom 2, `7411-zoom2.webp`; hover del zaap (antes y después), `7411-zaap-hover.webp` |
| 8954 | `8954.webp` |
| 7787 (8x12, centrado) | `7787.webp` |
| 21000 (Frigost, sin clave) | `21000-frigost.webp` |

Revisión a ojo: fondos en su sitio y alineados con los suelos, objetos con su ancla, profundidad de la
capa 2 correcta (árboles y rocas tapan lo de detrás), máscara rectangular, mapa pequeño centrado,
rotaciones y espejos sin rombos deformados, recursos con el frame de `GDF`. La comparación formal con
el Flash es T8.

### Correcciones de contrato (Opus; anotadas en el README y en las preguntas del sprint)

1. **Frame de `GDF` por clase** (pregunta 9): el Flash hace `gotoAndStop(frame)` sobre el clip
   (`MapHandler.as:798-834`); en las clases sin hijo fija el frame y para la animación, en las de hijo
   no cambia nada. T1 lo aplicaba solo a `stop_multi`.
2. **Objeto 7000 del mapa 20605, celda 239** (pregunta 14): no se dibuja y su área de clic es el
   polígono de `MapHandler.as:405-419`. T1 lo dibujaba con el rectángulo de Frigost porque creía que no
   estaba documentado.
3. **`clientOffset` de los mapas grandes** (pregunta 18): `center` usa el tamaño ya escalado. T1 ponía
   `(0, 0)`.
4. **Símbolos vacíos del atlas** (pregunta 16): ancla `null` y tamaño 0 (`o10002_f1`); se ocultan.

Ritmo de animación comprobado: el reproductor corre a 60 fps de línea de tiempo (`preloader.swf` a
60 fps con `TRIPLEFRAMERATE`, research 03 §0) aunque `loader.swf` diga 20 en su cabecera; `TILE_FPS = 60`
se mantiene.

## T6: cámara, zoom y eventos de entrada (HECHO)

- `packages/world/src/camera.ts`: `clientFrame`, `fitStage`, `maskSize` y `Camera` (zoom anclado,
  rueda, `setZoom` al centro, paneo limitado por eje, `reset`, `resize`, conversión entre pantalla y
  mapa).
- `packages/world/src/input.ts`: `WorldInput` sin DOM (clic con menos de 4 px, botones 0 y 2,
  `objectClick` antes que `cellClick`, paneo con el central o `Espacio` + izquierdo, doble clic central,
  rueda, `cellHover` solo al cambiar, hover y cursor). `WorldView` le traduce los eventos del lienzo.
- Tests: `test/camera.test.ts` (6) y `test/WorldView.test.ts` (4).

Salida en rojo (test primero, `pnpm exec vitest run --project world test/camera.test.ts` contra un
`camera.ts` vacío):

```
 FAIL  world  test/camera.test.ts > camera > camera: middle double click resets zoom and pan
TypeError: Camera is not a constructor
 Test Files  1 failed (1)
      Tests  6 failed (6)
```

En verde tras implementar (un fallo intermedio: `-0` en lugar de `0` en el paneo; se normaliza el
ruido de coma flotante alrededor de cero). Checks nombrados: `camera: fit scale for 1280x800`
(`1.7251`, `stageOrigin = (0, 27.39)`), `camera: screen to cell roundtrip at 3 zooms` (celda 250 con
zoom 1, 1.5 y 3), `camera: pan is clamped to mask` (zoom 1 sin juego en 15x17, zoom 2 sin huecos, 8x12
centrado), `WorldView emits cellHover only on change` (250, 251, `null` y nada más; tras la rueda se
vuelve a mirar la celda bajo el cursor). Además: `camera: client frame of the Flash container`,
`camera: wheel zoom keeps the map point under the cursor`, `camera: middle double click resets zoom
and pan`, `WorldView: click, right click and slop`, `WorldView: objectClick wins over cellClick`,
`WorldView: middle drag and space drag pan, middle double click resets`.

## Comandos de cierre (T5 y T6)

```
$ pnpm exec vitest run --project world
 ✓ world test/camera.test.ts (6 tests)
 ✓ world test/layers.test.ts (3 tests)
 ✓ world test/smoke.test.ts (1 test)
 ✓ world test/variant.test.ts (2 tests)
 ✓ world test/WorldView.test.ts (4 tests)
 ✓ world test/MapRenderer.test.ts (8 tests)
      Tests  24 passed (24)

$ pnpm check
Checked 499 files ... No fixes applied.
✔ no dependency violations found
 Test Files  109 passed (109)
      Tests  688 passed (688)

$ node sprints/_decisiones.cjs . && node sprints/_decisiones.cjs . --check
docs/decisions.md al día
```

## Decisiones provisionales del orquestador de T5 y T6 (preguntas 9, 14 y 16 a 23)

9. `GDF` = `gotoAndStop` por clase (corregida). 14. Objeto 7000 de 20605/239 sin dibujo y con su
polígono (corregida). 16. Símbolos vacíos ocultos. 17. Fondo negro mientras carga la escena nueva.
18. `clientOffset` centrado con el tamaño escalado. 19. Sin `cellClick` fuera de celda; rueda, doble
clic central y `Espacio` en campos editables. 20. CSP y `dca://` (encargo de T7). 21. La medida de
60 fps pasa a T7. 22. Arnés `tools/world-review`. 23. Memoria de vídeo de las páginas (backlog).

Documentos protegidos actualizados: `packages/world/README.md` (§1, §4, §5, §7, §8, §10, §11, §12 y
§14 nueva), `sprints/sprint-12-renderer-mundo.md` (T2, colocación, cámara, T5, T6 y preguntas),
`docs/CONTRACTS.md` (C7 y registro), `docs/ARCHITECTURE.md` (`tools/world-review`), `docs/backlog.md`
y `docs/decisions.md` (regenerado).

## Encargo para T7 (SONNET): integración en la app de escritorio y modo réplica

Lee: `packages/world/README.md` (§2, §3, §11, §12 y §14), el paso T7 del sprint, `docs/TESTING.md`
(modo réplica) y `apps/desktop/src/` (el renderer es aún solo `main.tsx` con el título; el `--replay`
del proceso principal ya existe).

1. **Protocolo `dca://`** (`apps/desktop/src/main/`): antes de `app.whenReady()`,
   `protocol.registerSchemesAsPrivileged([{ scheme: "dca", privileges: { standard: true, secure: true,
   supportFetchAPI: true, corsEnabled: true, stream: true } }])`; tras `ready`,
   `protocol.handle("dca", ...)` que sirve `dca://assets/<ruta>` desde la carpeta de assets
   (desarrollo: `assets-out/` del repositorio; empaquetado: la de recursos, o un argumento
   `--assets <dir>`), con `net.fetch(pathToFileURL(...))`, rechazo de `..` y de rutas fuera de la
   carpeta (404), y cabecera `Access-Control-Allow-Origin: *` en la respuesta (la página es otro
   origen y WebGL rechaza imágenes sin CORS). Tests del resolvedor de rutas sin Electron (como
   `args.test.ts`).
2. **CSP** (`src/renderer/index.html`, `electron.vite.csp.ts` y `test/csp.test.ts`): añadir
   `worker-src 'self' blob:; connect-src 'self' dca:` a la de producción (y `dca:` al `connect-src` de
   la de desarrollo). Sin `worker-src`, la carga de Pixi se cuelga sin error (comprobado con
   `tools/world-review/csp-app.html`). No hace falta `unsafe-eval`: `@dc/world` ya importa
   `pixi.js/unsafe-eval`.
3. **Dependencias:** `@dc/world`, `@dc/assets-runtime` y `pixi.js` 8.21.0 en `apps/desktop` (versiones
   exactas, `pnpm install --offline`). Para suscribirse a la sesión activa, `useActiveSession` si
   `@dc/ui` ya lo da, o lo que haya en el renderer; no copiar estado del juego.
4. **`WorldHost.tsx`** (`apps/desktop/src/renderer/world/`): una sola `TileLibrary`
   (`createTileLibrary(window.dc.assetsBaseUrl)`) y un solo `WorldView` (`createWorldView({ animate:
   true, showGrid: false, assets })`) para toda la ventana; `mount` en un `div` que ocupa el área del
   juego; `showSession(selectWorldModel(state))` al cambiar de sesión activa y, dentro de la misma
   sesión, `apply` de cada elemento de `diffWorld(prev, next)` (README §12); `destroy` al desmontar.
   Con `StrictMode` el efecto se monta dos veces: no dejar dos aplicaciones vivas.
5. **Estados** del sprint (vacío, cargando, error con «Reintentar» que reenvía `GD`, normal)
   superpuestos al lienzo, y `Ctrl+G` alterna la rejilla (`setGridVisible`).
6. **Rendimiento (criterio que T5 no pudo cerrar):** contador de fps solo en desarrollo y
   `hooks.onSceneBuilt` para ver `buildMs`. Medir en la app, con ventana: el mapa 10000 construido en
   menos de 50 ms con las texturas cargadas y 60 fps con 15 objetos animados (ningún mapa de prueba
   tiene tantos: vale el arnés con `anim=16` en `DC_REVIEW_GPU=1` con ventana, o un escenario de
   réplica de un mapa con animaciones). Anotar la salida en el informe y la memoria de vídeo usada
   (pregunta 23).
7. **Réplica:** `pnpm dev -- --replay fixtures/scenarios/map-7411.jsonl` (crear el escenario mínimo si
   no existe: `GDM` completo y `GDF` con el zaap, sin actores) muestra el mapa y el zaap (celda 297)
   resalta al pasar el ratón.
8. Checks del sprint: `WorldHost shows empty/loading/error states` y `pnpm test:ui -- world-host` con
   las 3 capturas. `pnpm check` en verde.

Riesgos conocidos: si falta `worker-src`, la carga se cuelga sin error (si el área del juego se queda
en «cargando», mirar la consola); `assets-out/` no está en git, así que los tests de UI que dibujan
mapas necesitan la pasada del pipeline en disco; `sceneReady()` espera a la última escena pedida.

## T7: integración en la app y modo réplica (HECHO)

Ejecutor `s12_t7` (Sonnet 5.5), rama `main`, 12-oct-2026. El encargo de arriba se cumple punto por punto;
las desviaciones están al final de la sección.

### Qué se hizo

| Fichero | Contenido |
|---|---|
| `apps/desktop/src/main/assetsPath.ts` (+ `test/main/assetsPath.test.ts`) | `resolveAssetPath(root, url)` sin Electron: solo `dca://assets/<ruta>`, rechaza otro host, usuario o puerto, `..` (también como `%2e%2e`), barras invertidas, `:`, NUL y vacío; `assetMime` |
| `apps/desktop/src/main/index.ts` | `protocol.registerSchemesAsPrivileged` (`standard`, `secure`, `supportFetchAPI`, `corsEnabled`, `stream`) antes de `ready`; `protocol.handle("dca")` con `net.fetch(pathToFileURL(...))`, 404 fuera de la carpeta, `Access-Control-Allow-Origin: *` y `Content-Type` por extensión. Raíz: `--assets <dir>`, `resources/assets` empaquetada o `assets-out/` del repo |
| `apps/desktop/src/main/args.ts` | `--assets`; los valores también separados por espacio (`--replay <ruta>`); `resolveUserPath` (`INIT_CWD`: `pnpm dev` corre Electron en `apps/desktop`, la ruta se escribe desde la raíz) |
| `apps/desktop/src/main/replayInfo.ts` | Del escenario saca la sesión, el servidor (`AX`) y el personaje (`AS`) y los pasa al renderer por la query de la página (`?replay=h1&server=2&character=38`, y `perf=1` con `DC_PERF=1`) |
| `electron.vite.csp.ts`, `index.html`, `test/csp.test.ts` | CSP de producción con `worker-src 'self' blob:; connect-src 'self' dca:`; la de desarrollo igual más `dca:` en `connect-src`; sin `unsafe-eval` |
| `apps/desktop/package.json`, `pnpm-lock.yaml` | `pixi.js` 8.21.0 en `dependencies`; `@dc/world` y `@dc/assets-runtime` en `devDependencies` (como el resto de `@dc/*`, que Vite empaqueta); `pnpm install --offline` |
| `apps/desktop/src/renderer/world/` | `WorldHost.tsx`, `WorldOverlay.tsx`, `PerfBadge.tsx`, `worldStatus.ts`, `world.css` |
| `apps/desktop/src/renderer/session/` | `registry.ts` (sesiones y cuál es la activa, para `useSyncExternalStore`) y `boot.ts` (en réplica abre la sesión del escenario y la lleva al mundo) |
| `apps/desktop/src/renderer/{App.tsx,main.tsx,app.css}` | Cascarón mínimo: barra con `<h1>Demonis</h1>` y el área del juego |
| `packages/game-core/src/intents/{types,basic,index}.ts` | Intención nueva `requestMap` (reenvía `GD` y quita `map.error`) |
| `tools/bot/scripts/make-map-scenario.ts` (+ `test/makeMapScenario.test.ts`) | Genera un escenario de réplica C9 desde `fixtures/maps/<id>.json` (`--bg`, `--gdf`, `--animated`) |
| `fixtures/scenarios/map-7411.jsonl` | Escenario del mapa 7411: login, `GDM` corto, `GDM` completo ya descifrado (fondo 71), `GDF\|297;1;1`, `GDK`, sin actores |
| `apps/desktop/e2e/{world-host,world-perf}.spec.ts`, `worldHarness.ts`, `harness.ts` | Pruebas de UI y medida de rendimiento; `launchApp` admite `env` |
| `vitest.workspace.ts` | El proyecto `desktop` incluye `test/**/*.test.tsx` |

`WorldHost` crea una `TileLibrary` y un `WorldView` (`animate: true`) por montaje real: la vista se crea
en un `setTimeout(0)` que cancela el desmontaje, así que bajo `StrictMode` (monta, desmonta y vuelve a
montar) nunca existen dos aplicaciones Pixi (comprobado: un solo `<canvas>` en la app y en desarrollo).
Al cambiar de sesión llama a `showSession(selectWorldModel(state))` y dentro de la misma sesión aplica
`diffWorld(prev, next)`; una rueda de carga cubre la construcción de la escena (`sceneReady`).

### Test primero (la intención `requestMap` toca el protocolo)

```
$ pnpm exec vitest run --project game-core packages/game-core/test/intents/basic.test.ts   (antes de implementar)
 FAIL  requestMap: resends GD and clears the map error ... reason: "invalid" en lugar de "phase"
 Tests  3 failed | 2 passed (5)
$ (tras implementar)
 ✓ |game-core| test/intents/basic.test.ts (5 tests)
```

### Comandos y salida

```
$ pnpm check
Checked 520 files in 368ms. No fixes applied.
✔ no dependency violations found (503 modules, 1802 dependencies cruised)
 Test Files  114 passed (114)
      Tests  710 passed (710)

$ pnpm test:ui -- world-host
  ok 1 world-host: empty state without a session (670ms)
  ok 2 world-host: loading state while the map is not decoded (651ms)
  ok 3 world-host: error state offers Reintentar (704ms)
  ok 4 world-host: replay of map 7411 draws the map and highlights the zaap (2.4s)
  4 passed (6.3s)

$ pnpm test:ui        (todo el proyecto `ui`, con la medida de rendimiento)
  14 passed (1.1m)
```

Checks nombrados: `WorldHost shows empty/loading/error states` (`apps/desktop/test/WorldHost.test.tsx`,
`react-dom/server`: no hay `jsdom` en el repo), `dca resolves paths inside the assets folder`, `dca rejects
traversal and foreign paths`, `csp lets pixi load textures from dca without eval`, `args accept values
separated by a space`, `replay info ...` (4), `boot ...` (2), `requestMap: ...` (3) y `map scenario ...` (3).
Las tres capturas aprobadas de `pnpm test:ui -- world-host` son los snapshots de Playwright
(`apps/desktop/e2e/world-host.spec.ts-snapshots/`, `-ui-win32`); copias en `sprints/reports/sprint-12/`:
`t7-world-host-empty.webp`, `t7-world-host-loading.webp` y `t7-world-host-error.webp`.

### Modo réplica

`pnpm dev -- --replay fixtures/scenarios/map-7411.jsonl` (desde la raíz) se comprobó en desarrollo con la
CSP relajada y el servidor de Vite, conectando por CDP: estado `ready`, un solo lienzo, panel
`55.3 fps · mapa 7411 · carga 676 ms · construcción 6.1 ms`, sin mensajes de consola. En el test de UI,
sobre el zaap (objeto 7000, celda 297) el cursor del lienzo pasa a `pointer` y el brillo medio de su
recorte cambia (filtro de hover); en una celda vacía no. `Ctrl+G` cambia la rejilla y una segunda
pulsación la quita. Capturas: `t7-replay-7411.webp`, `t7-replay-7411-zaap-hover.webp` y
`t7-replay-7411-grid.webp`.

### Medidas en la app, con ventana y GPU real

`pnpm --filter @dc/desktop exec playwright test --project=ui world-perf` (Electron 44 con ventana de
1280x800, NVIDIA GeForce GTX 1050 Ti de 4 GB, monitor a 74 Hz según Windows, `DC_PERF=1`). Mapa 10000
con 15 objetos `anim_*` reales (los del arnés `anim16`), tres lanzamientos: app vacía, mapa sin
animados y mapa con 15 animados. Los fps son los `requestAnimationFrame` por segundo de la página
(cinco muestras de 1 s tras 5 s de calentamiento); la memoria, el contador de Windows `GPU Process
Memory` sumando todos los procesos de la app.

| | App vacía (sin Pixi) | Mapa 10000, 0 animados | Mapa 10000, 15 animados |
|---|---|---|---|
| fps (media de 5; rango de 3 ejecuciones) | 55,3 a 55,6 | 57,3 a 57,5 | 54,8 a 55,3 |
| Construcción en frío (texturas recién cargadas) | | 3,7 a 5,7 ms | 3,7 a 3,8 ms |
| Construcción en caliente (misma escena, texturas ya cargadas) | | 1,6 a 1,7 ms | 1,5 ms |
| Carga de texturas (primera vez) | | 0,68 a 0,92 s | 2,2 s |
| Memoria dedicada de la GPU | 40 MB | 1.153 MB | 3.448 MB |
| Bytes privados / conjunto de trabajo del proceso GPU | 86 / 78 MB | 1.203 / 212 MB | 4.852 / 2.393 MB |

- **Construcción < 50 ms: cumple** (1,5 a 5,7 ms), con 15 animados incluidos.
- **60 fps con 15 animados: no se llega a 60, pero el límite no es el renderer.** La app vacía, sin Pixi y
  con solo el contador, ya mide 55,3 a 55,6 fps; el mapa estático mide 57,3 a 57,5 y el de 15 animados
  54,8 a 55,3, es decir el 99 % del tope de la ventana. Con `DC_PERF_UNCAPPED=1` (sin límite ni sincronía
  vertical) la página ejecuta unos 2.800 `requestAnimationFrame` por segundo en los tres casos (unos
  0,35 ms de JavaScript por fotograma), así que la CPU tiene margen de sobra; el coste en la GPU no se
  midió. El 55 de T5 (modo sin ventana) y este 55 coinciden y apuntan al mismo tope del sistema, no a la
  escena. No he averiguado por qué la ventana de Electron no llega a los 74 Hz del monitor.
- **Memoria de vídeo (pregunta 23): preocupa.** Cada página de atlas es de unos 64 MB; el mapa 10000 sin
  animados usa 1,1 GB y con 15 animados 3,4 GB, el 86 % de los 4 GB de la tarjeta, porque los `anim_child` de
  cientos de frames reparten sus texturas por muchas páginas. En una tarjeta de 2 GB no cabría. Va a
  `docs/backlog.md` con las opciones (descargar páginas de mapas abandonados, BC7, páginas pequeñas).

### Desviaciones del contrato y decisiones provisionales

1. **`useActiveSession(selectWorldModel)` no existe en `@dc/ui`** (solo exporta `name`). Lo sustituye un
   registro mínimo en `apps/desktop/src/renderer/session/` con `useSyncExternalStore`; el sprint 19
   (Héroes I) lo reemplaza por el roster.
2. **Intención `requestMap`** (C4): el botón «Reintentar» reenvía `GD` por la única puerta de salida de
   paquetes, y de paso quita `map.error` para que la pantalla vuelva a «cargando». Cambia una ampliación
   de C4 (ver propuestas).
3. **Modo réplica con arranque automático:** el renderer no tiene pantallas de login hasta el sprint 15, así
   que en réplica abre la sesión del escenario y la lleva al mundo con las elecciones grabadas (`AX` y `AS`
   de los registros `out`; credenciales de relleno). Solo ocurre si el escenario llega a elegir personaje:
   uno de solo login (`fixtures/golden/login/ok.jsonl`, el test `replay mode serves a synthetic fixture` del
   sprint 3) sigue usándose a mano y no recibe una sesión por detrás (sin esto, ese test fallaba con `busy`).
4. **`--replay <ruta>` con la ruta relativa a la orden:** `pnpm dev` corre Electron en `apps/desktop`; se
   resuelve contra `INIT_CWD`.
5. **El texto de detalle del error** (`MapDataError` del núcleo, en español) se muestra en pequeño bajo el
   mensaje; es información de diagnóstico, no copy final de producto (sprint 15).
6. **Estados vacío, cargando y error** con los textos del sprint: «Sin personaje conectado» (14 px),
   rueda de 32 px, «No se pudo cargar el mapa <id>» y «Reintentar». Sesiones que aún no están en el mundo
   (login, selección de servidor o personaje) muestran «cargando».
7. **Test de componente sin `jsdom`:** `react-dom/server` cubre los estados; el ciclo de vida (un solo
   lienzo con `StrictMode`), el hover, `Ctrl+G` y «Reintentar» los cubre Playwright.
8. **Tests de UI que dibujan mapas** necesitan `assets-out/` en disco (la pasada del pipeline); sin él
   fallan con un mensaje claro, no se saltan.
9. **Los snapshots de Playwright llevan el sufijo `-ui-win32`**: en otro sistema operativo hay que
   regenerarlos con `--update-snapshots`.

### Propuestas de texto para documentos protegidos

- **`docs/CONTRACTS.md`, C4 (intenciones):** añadir `{ type: "requestMap" }` (fase `entering` o `world` con
  mapa; efecto `send GD`; si `map.error` existe, se quita; `phase` en otro caso). Cita Java
  `GameClient.java:6326-6328`.
- **`sprints/sprint-12-renderer-mundo.md`, T7:** (a) paso 1: «se suscribe a la sesión activa con el registro
  del renderer (`useActiveSession` no existe)»; (b) el test de componente usa `react-dom/server`
  (`apps/desktop/test/WorldHost.test.tsx`); (c) «Reintentar» llama a la intención `requestMap`; (d) criterio
  de rendimiento: construcción < 50 ms y fps «al menos el 95 % de los de una app vacía en la misma
  ventana» (el valor absoluto lo limita la ventana en este PC); (e) pregunta 23 con las cifras de memoria
  de arriba; (f) entregable `fixtures/scenarios/map-7411.jsonl` y `tools/bot/scripts/make-map-scenario.ts`.
- **`docs/TESTING.md`, modo réplica:** `--replay` y `--assets` aceptan `=` o espacio y rutas relativas al
  directorio de la orden; un escenario que llega a `AS<id>` abre la sesión solo en el renderer; `DC_PERF=1`
  activa el panel de fps; `pnpm exec tsx tools/bot/scripts/make-map-scenario.ts <mapa> --bg <id> --gdf
  <celda;frame;interactivo>` genera escenarios de mapa.
- **`docs/ARCHITECTURE.md`:** `apps/desktop/src/renderer/world/` (WorldHost) y `.../session/` (registro
  provisional); `apps/desktop/src/main/assetsPath.ts` (protocolo `dca://`).
- **`docs/ipc.md`:** `dca://assets/<ruta>` lo sirve el `main` desde `--assets`, `resources/assets` o
  `assets-out/`; 404 fuera de la carpeta; `Access-Control-Allow-Origin: *`.

## Revisión final (OPUS)

Ejecutor `s12_final` (Opus 5.5), rama `main`, 12-oct-2026. Una sola ronda: los hallazgos de
corrección los arreglé en la misma revisión y no queda ninguno abierto. Commits WIP `bd9936c`,
`2131e72`, `92ceef7` y el de cierre `sprint-12: revisión final`.

### Hallazgos de corrección o de requisitos (corregidos)

1. **Memoria de vídeo (pregunta 23, impacto alto para los sprints 13, 18 y 19).** La causa no eran
   los mipmaps (Pixi v8 no los genera: `autoGenerateMipmaps: false` por defecto) ni páginas medio
   vacías (se llenan al 96 % de media), sino la **granularidad con mala localidad**: el renderer sube
   páginas enteras de 4.096 (64 MB) y el empaquetado dejaba todas las páginas abiertas, así que los
   frames de cada símbolo rellenaban huecos de todas las anteriores. El mapa 10000 subía 13 páginas
   (822 MB) para 8 MB de texturas; el 7787, 36 páginas (2,3 GB) para 16 MB; el objeto 591 (646
   frames, 115 MB de texturas) estaba repartido en 24 páginas. Y la biblioteca no descargaba nunca.
   Simulación con los rectángulos reales de los 22.640 frames (script desechable; reproduce exacto
   el reparto publicado con la estrategia actual):

   | Estrategia | Páginas | 10000 | 4 | 6 | 7411 | 7787 | 8954 | 10000 + 15 animados | Los 7 mapas juntos |
   |---|---|---|---|---|---|---|---|---|---|
   | 4.096, todas abiertas (antes) | 119 | 13 / 822 MB | 21 / 1.333 | 10 / 636 | 13 / 826 | 36 / 2.279 | 9 / 571 | 55 / 3.494 | 87 / 5.515 |
   | 4.096, una abierta | 154 | 3 / 148 | 9 / 512 | 10 / 561 | 11 / 623 | 7 / 395 | 5 / 259 | 32 / 1.843 | 50 / 2.837 |
   | **2.048, una abierta (elegida)** | 740 | **5 / 66** | **9 / 133** | **12 / 160** | **12 / 141** | **8 / 113** | **5 / 56** | **129 / 1.659** | 154 / 1.966 |
   | 1.024, una abierta | 3.418 | 14 / 41 | 12 / 38 | 18 / 58 | 19 / 48 | 13 / 44 | 7 / 18 | 1.032 / 1.574 | 1.085 / 1.727 |

   Elegí 2.048: de 12 a 20 veces menos por mapa; 1.024 gana poco más y multiplica por 5 los
   ficheros y los `.json` que lee `ready()`. Cambios:
   - **Pipeline:** `packTextures(inputs, { pageMax, openPages })` en `tools/pipeline/src/atlas/pack.ts`
     (sin opciones, el empaquetado de siempre para sprites, hechizos e iconos); los tiles usan
     `{ pageMax: 2048, openPages: 1 }` (`TILE_PACK` en `shapes/tiles.ts`); una textura de más de
     2.046 px va sola en una página a su medida (11 casos). Test primero (salida en rojo abajo).
   - **`TileLibrary` con dueños y caché acotada** (`packages/assets-runtime/src/tiles.ts`, C6):
     `load` y `loadBackground` con `owner`, `release(owner)`, `memory()`, `cacheBudgetBytes`
     (256 MiB por defecto) y `TileLoader.release` (`Assets.unload`). Lo retenido nunca se descarga;
     lo no retenido se descarga por antigüedad al pasar del presupuesto y se relee (JSON incluido).
   - **`WorldView`** retiene a nombre de cada escena y suelta la anterior cuando la nueva ya retiene
     sus páginas (las compartidas no se recargan); una escena sin mapa (`GDM` corto, también al
     recargar el mismo mapa tras una pelea) sigue reteniendo la anterior. `SceneStats` gana
     `textureBytes` y `pinnedBytes`, y el panel de rendimiento los muestra.

2. **`diffWorld` perdía un `GDF` con frame 1** (pregunta 25). T5 corrigió el significado de `GDF`
   (`gotoAndStop` por clase: con entrada, un `random_variant` o un `anim_loop` se fija en ese frame)
   pero `diffWorld` seguía comparando el frame efectivo `?? 1`: una entrada nueva con frame 1 que
   llega con la escena ya pedida (el orden normal: `GDF` tras `GI`) no generaba diferencia y el objeto
   seguía con su variante o animado. Ahora compara la entrada (valor y presencia). Cambié la
   expectativa de `diffWorld emits objectFrame per changed cell` porque contradecía el contrato
   corregido (README §4 y §5, C4). En los mapas de prueba los objetos interactivos son `static`,
   `stop_multi` y `anim_child`, donde no se notaba.

3. **Criterio de 60 fps** (pregunta 24). No hay causa en la app: un Chromium de Playwright con
   ventana y una página en negro da 57,3, 56,5, 55,4, 56,0 y 56,0 fps en este PC (dos monitores, el
   principal a 74 Hz, `Win32_VideoController.CurrentRefreshRate`); la ventana es visible, así que
   `backgroundThrottling` no actúa, y sin sincronía vertical la página hace unos 2.800 fotogramas por
   segundo. Criterio reformulado: al menos el 95 % de los fps de la app vacía en la misma ventana; el
   test `world-perf` lo comprueba.

### Propuestas de texto de T7 aplicadas

Todas eran correctas (la cita `GameClient.java:6326-6327` del `GD` es la buena):
`docs/CONTRACTS.md` C4 (intención `requestMap`, más el `diffWorld` corregido), C6 (dueños, caché,
páginas de 2.048) y C7 (`SceneStats`), con 4 filas nuevas en el registro; sprint 12, T7 (registro de
sesiones en lugar de `useActiveSession`, `react-dom/server`, `requestMap`, criterio de rendimiento,
entregables `map-7411.jsonl` y `make-map-scenario.ts`, pregunta 23); `docs/TESTING.md` (modo réplica en
la app, `DC_PERF`, generador de escenarios, comparación con el Flash, criterio de fps);
`docs/ARCHITECTURE.md` (`assetsPath.ts`, `renderer/world/`, `renderer/session/`, `compare`);
`docs/ipc.md` (sección «Protocolo `dca://`»). Además `packages/world/README.md` §4, §8 («Memoria de
vídeo»), §12 y §14, y `docs/backlog.md`.

### Cifras de memoria de vídeo (antes y después)

Mismo test que T7 (`pnpm --filter @dc/desktop exec playwright test --project=ui world-perf`, Electron
con ventana de 1280x800, GTX 1050 Ti de 4 GB, contador de Windows `GPU Process Memory`, uso dedicado
de todos los procesos de la app):

| | T7 (antes) | Revisión final (después) |
|---|---|---|
| App vacía | 40 MB | 40 MB |
| Mapa 10000 sin animados | 1.153 MB | **135 MB** (la biblioteca: 68 MB, 5 páginas y el fondo) |
| Mapa 10000 con 15 animados | 3.448 MB | **1.977 a 2.242 MB** (biblioteca: 1.661 MB, de ellos 1,4 GB del objeto 242) |
| Viaje 10000, 6, 4, 7411, 8954, 7787 y 10000 | (sin medir; sumaría más de 4 GB: los 7 mapas juntos son 5,5 GB de páginas) | **490 a 494 MB** al final; la biblioteca, entre 68 y 380 MB en cada paso (retenido 56 a 162 MB, caché de 256 MiB como mucho) |
| Carga del mapa 10000 en frío | 0,68 a 0,92 s | 0,09 a 0,13 s |
| Construcción en frío / en caliente | 3,7 a 5,7 / 1,5 a 1,7 ms | 8,3 a 11,6 / 1,3 ms |
| Segunda entrada en el mapa con 15 animados | 2,2 s de carga | 1 ms (la escena sin mapa ya no suelta lo anterior) |
| fps app vacía / mapa / 15 animados | 55,5 / 57,4 / 55,0 | 55,5 / 55,3 a 55,6 / 55,4 a 55,9 (99 a 100 %) |

```
[perf] baseline {"emptyAppFps":55.5,"gpu":{"privateMb":90,"workingSetMb":81,"dedicatedMb":40,"sharedMb":2}}
[perf] static {... "hot":" · mapa 10000 · carga 0 ms · construcción 1.3 ms · 0 animados · vídeo 68 MB (68 en uso)", "fps":55.6, "gpu":{"privateMb":189,"workingSetMb":105,"dedicatedMb":135,"sharedMb":3}}
[perf] animated {... "hot":" · mapa 10000 · carga 1 ms · construcción 1.6 ms · 15 animados · vídeo 1661 MB (1661 en uso)", "fps":55.9, "gpu":{"privateMb":2153,"workingSetMb":174,"dedicatedMb":2242,"sharedMb":4}}
[perf] travel {"steps":["· mapa 10000 ... vídeo 68 MB (68 en uso)","· mapa 6 ... vídeo 215 MB (162 en uso)","· mapa 4 ... vídeo 275 MB (133 en uso)","· mapa 7411 ... vídeo 380 MB (143 en uso)","· mapa 8954 ... vídeo 303 MB (56 en uso)","· mapa 7787 ... 2 animados · vídeo 355 MB (113 en uso)","· mapa 10000 ... vídeo 321 MB (68 en uso)"],"gpu":{"privateMb":753,"workingSetMb":184,"dedicatedMb":494,"sharedMb":5}}
  2 passed (1.4m)
```

Una tarjeta de 2 GB ya cabe con mapas normales y con varios héroes (solo retiene la escena de la
sesión activa). Lo que no cabe es el caso extremo del test (15 animados elegidos entre los más
pesados del juego): lo domina el objeto 242, un `anim_child` horneado como el producto de los bucles
de sus hijos (969 = 3 x 17 x 19 frames de 551x663 px, 1,4 GB él solo; el 591 son 646 = 2 x 17 x 19).
Eso no se arregla empaquetando: va a `docs/backlog.md` (componer los hijos en el renderer, sprint 13,
antes del 19), con las texturas comprimidas (sprint 31), la copia en CPU de cada página (sprint 19) y
el presupuesto de la caché (sprints 19 y 30).

### Comprobación de que el reempaquetado no cambia nada visible

El arnés acepta `DC_REVIEW_ASSETS` (otra salida del pipeline). Con las páginas de antes (copia en el
directorio temporal) y las nuevas, los cinco mapas de T8 dan **0 píxeles distintos** de 1.282.176 cada uno
(`pixelmatch`, `threshold` 0.15), usando la propia herramienta de T8:

```
$ DC_REVIEW_ASSETS=<copia con los tiles de antes> pnpm --filter @dc/world-review capture --exact 10000 6 4 7411 8954 7787
10000: ok ..., 13 páginas de atlas, avisos 0, consola 0     (7787: 36 páginas)
$ pnpm --filter @dc/world-review compare --refs <capturas de antes>
10000: ok ..., 5 páginas de atlas, avisos 0, consola 0      (4: 9; 6: 12; 7411: 12; 8954: 5)
10000: OK 0.00 % distinto (límite 4.0 %, 0 máscaras)
6: OK 0.00 % distinto ...   4: OK 0.00 % ...   7411: OK 0.00 % ...   8954: OK 0.00 % ...
```

### Pipeline

```
$ pnpm exec vitest run tools/pipeline/test/unit/pack.test.ts      (test primero, antes de implementar)
 × all pages open (default) scatters the frames of a symbol over the holes   expected 1 to be greater than or equal to 6
 × openPages 1 keeps the frames of a symbol on consecutive pages             expected 1220 to be less than or equal to 512
 × a texture larger than pageMax gets its own page of at most 4096           expected [ 'a1_f1', 'a2_f1', 'a3_f1' ] to deeply equal [ 'a2_f1' ]
 Tests  3 failed | 5 passed (8)
$ (tras implementar)
 ✓ pipeline test/unit/pack.test.ts (8 tests)

$ pnpm pipeline shapes-tiles --jobs 3
shapes-tiles: g=835 o=6310, fondos=278, texturas=22640, páginas g=14 o=726, 7145 símbolos de caché, 1526 s, 0 errores, 2142 avisos (0 sin explicar)
exit 0

$ du -sm assets-out/tiles        # antes 298 MiB (presupuesto 300 + 10 %)
300
```

`pnpm pipeline verify` (completo, 1.025 s) dio `FALLO` en 9.2 con 3 casos nuevos bajo 0,97, todos
de tiles: `tiles/g156` (0,985 a 0,963), `tiles/g145` (0,987 a 0,968) y `tiles/o6772` (0,975 a
0,970). La compresión WebP con pérdida depende de las texturas vecinas en la página y el
reempaquetado mueve el SSIM de los tiles en los dos sentidos (otros firmados subieron: `g628` de
0,843 a 0,847, `o842` de 0,895 a 0,902). Miré los tres pares (`BUILD/review/verify`): mismo dibujo,
solo ruido de compresión (g156 y g145 son tiras de 88x7 px). Los firmé en
`tools/pipeline/verify/known-issues.json` con `ssimMin` y repetí:

```
$ pnpm pipeline verify            (antes de firmar)
verify 9.1: OK  31443 salidas comprobadas, 0 ausentes
verify 9.2: FALLO  695/848 casos sobre el umbral de su categoría (82.0 %), 150 firmados, 3 fuera de umbral sin listar
verify 9.4: OK  234099 texturas, 0 fallos sin listar, 974 en excepciones, 4685 explicadas
verify 9.6: OK ...   verify 9.7: OK  42/42 recuentos iguales   verify 9.9: OK  todas las categorías dentro del objetivo +10 %
$ pnpm pipeline verify --tests 9.2  (después de firmar)
verify 9.2: OK  695/848 casos sobre el umbral de su categoría (82.0 %), 153 firmados, 0 fuera de umbral sin listar
verify: OK (0 pruebas con fallo, 522 s)
```

El informe de `assets-out/_build/verify-report.md` queda con 9.1, 9.2, 9.4, 9.6, 9.7 y 9.9 en OK (9.5
informativo, 9.7-red pendiente del servidor y 9.8 sin ejecutar, como antes; el empaquetado nuevo es
determinista: test `locality packing is stable regardless of input order`).

### T8: preparada, bloqueada por las capturas del usuario

- `docs/visual-capture.md`: los cinco mapas con su celda para `TP` (consola de administración del
  Flash, `BATP`), preparación (cuenta `dctest1`, escalado al 100 %), recorte y normalización con
  ImageMagick a 1484x864, comprobación de la proporción 1,7176, y qué anotar para las máscaras.
- `pnpm --filter @dc/world-review compare` (`tools/world-review/compare.ts`, `compare.html`,
  `src/compare.ts`): captura los cinco mapas con WebGL, `animate: false` y 1484x864, y compara con
  `pixelmatch` en la página contra `fixtures/visual/flash/maps/<id>.png`, con las máscaras y umbrales
  de `fixtures/visual/known-diffs.json` (vacío). Deja las imágenes de diferencias y `compare.json` en
  `assets-out/_build/review/sprint-12/t8/`. Código 0, 1 (algún mapa falla) o 2 (faltan capturas, hoy:
  `BLOQUEADO: faltan capturas del Flash ... 10000.png, 6.png, 4.png, 7411.png, 8954.png`). Comprobada
  contra sí misma (0,00 % en los cinco, código 0) y con una referencia cambiada (10000 contra la del
  6: `FALLO 92.15 %`, código 1).
- Sustituye a `apps/desktop/e2e/visual/maps.spec.ts` (pregunta 27): el arnés dibuja con el mismo
  `WorldView` y la biblioteca real a 1484x864 exactos; la app solo añade el `WorldHost` y su lienzo
  depende de la ventana.

### Revisión del resto de T1 a T7

Sin más hallazgos de corrección: capas, `zIndex`, colocación por clase, anclas por textura, máscara
en coordenadas del mapa, cámara (encuadre del Flash, `fitScale`, zoom anclado, paneo limitado),
picking por id descendente y solo dentro de la máscara, hover con la matriz de `InteractiveObject.as`,
destrucción sin tocar texturas, `dca://` (rechazo de `..`, unidades, barras invertidas y NUL), CSP sin
`unsafe-eval` y el ciclo de vida de `WorldHost` con `StrictMode`.

Estilo y mejoras opcionales (no abren ronda):

- El fixture `fixtures/maps/1.json` no trae clave (`keyHex` vacío): su `GDM` corto sale `malformed`
  en la app, así que no sirve para escenarios de réplica (el arnés lo dibuja porque no pasa por el
  `GDM` corto). Lo dejé fuera del viaje de `world-perf`.
- `assets-out/_build/` también se sirve por `dca://` (informes del pipeline); no tiene datos
  sensibles, pero el empaquetado del sprint 31 no debería incluirlo.

### Decisiones provisionales del orquestador (revisión final; el usuario delegó las decisiones)

23. Memoria de vídeo: páginas de tiles de 2.048 con una abierta, `TileLibrary` con dueños y caché de
    256 MiB, `WorldView` retiene por escena; el resto al backlog con sprint (resuelta).
24. Criterio de fps relativo: al menos el 95 % de la app vacía en la misma ventana.
25. `diffWorld` compara la entrada de `GDF` (valor y presencia).
26. El sprint cierra `PARCIAL` hasta tener las capturas del Flash (T8); los sprints 13 y 14 pueden
    empezar, porque no dependen de la paridad visual con el Flash.
27. La comparación con el Flash vive en `tools/world-review compare`.

### Comandos de cierre

```
$ pnpm check
✔ no dependency violations found (506 modules, 1811 dependencies cruised)
 Test Files  115 passed (115)
      Tests  717 passed (717)

$ pnpm test:ui
  ok 10 world-host: empty state without a session
  ok 11 world-host: loading state while the map is not decoded
  ok 12 world-host: error state offers Reintentar
  ok 13 world-host: replay of map 7411 draws the map and highlights the zaap
  ok 14 world-perf: map 10000 with 15 animated objects
  ok 15 world-perf: travelling through six maps keeps video memory bounded
  15 passed (1.7m)

$ node sprints/_decisiones.cjs . && node sprints/_decisiones.cjs . --check
docs/decisions.md al día
```

Tests nuevos: `atlas packing with locality` (4, pipeline), `tiles: pages no scene uses are released
beyond the cache budget`, `tiles: pinned pages and backgrounds are never released`, `WorldView retains
the pages of its scene and releases the previous one after` y `world-perf: travelling through six
maps keeps video memory bounded`.

## Pendiente

- **T8 (usuario y OPUS):** las cinco capturas del cliente Flash según `docs/visual-capture.md` en
  `fixtures/visual/flash/maps/`; después `pnpm --filter @dc/world-review compare`, revisar a mano cada
  mapa por encima del 4 % y anotar máscaras o umbrales con motivo en `fixtures/visual/known-diffs.json`.
  Con los cinco en verde (o listados), el sprint pasa a `HECHO`.
- Lo de memoria de vídeo que no cabía aquí, en `docs/backlog.md` («Sprint 12: revisión final») con su
  sprint: `anim_child` horneados como producto de bucles (13), texturas comprimidas (31), copia en CPU
  de las páginas y presupuesto de la caché (19 y 30).
