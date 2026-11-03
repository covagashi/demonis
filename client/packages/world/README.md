# `@dc/world`: contrato del mundo y de capas

Contrato C7 con las ampliaciones del sprint 12 (T1) y del sprint 13 (T1, actores: sección 15). Lo
consumen las tareas T2 a T8 del sprint 12, las del sprint 13 y los sprints 14 (movimiento e
interacción), 18 (combate en pantalla) y 19 (Héroes I).
Fuentes: `sprints/sprint-12-renderer-mundo.md`, `docs/research/04-reglas-cliente.md` (R) §1.4 y §5,
`docs/CONTRACTS.md` C4 a C7. Lo marcado **provisional** es una decisión del orquestador anotada en
las preguntas abiertas del sprint 12.

## 1. Dónde vive cada pieza

| Pieza | Fichero | Paquete | Tarea |
|---|---|---|---|
| `WorldMapModel`, `WorldModel`, `WorldDiff` | `packages/game-core/src/world/types.ts` | `@dc/game-core` (reexportado por `@dc/world`) | T1 |
| `selectWorldModel`, `diffWorld` | `packages/game-core/src/selectors/world.ts` | `@dc/game-core` | T2 |
| Estado `GDF` en `MapHeader` y su reducer | `packages/game-core/src/state/types.ts`, `reducers/map.ts` | `@dc/game-core` | T2 |
| Parser `map.objectFrames` (`GDF`) | `packages/protocol/src/packets/map.ts` | `@dc/protocol` | T2 |
| `cellPolygon`, `pickCell`, `PickMap` | `packages/game-core/src/rules/picking.ts` | `@dc/game-core/rules` | T3 |
| `variantIndex` | `packages/world/src/variant.ts` | `@dc/world` | T3 |
| `TileLibrary`, `TileInfo`, `TileLoader`... | `packages/assets-runtime/src/tileTypes.ts` | `@dc/assets-runtime` | T1 |
| `createTileLibrary`, `backgroundKeys` | `packages/assets-runtime/src/tiles.ts` | `@dc/assets-runtime` | T4 |
| `WorldView`, `WorldEvent`, `WorldViewOptions`, `WorldLayers` | `packages/world/src/types.ts` | `@dc/world` | T1 |
| Capas, `zIndex`, constantes de colocación | `packages/world/src/layers.ts` | `@dc/world` | T1 |
| `MapRenderer`, `preloadMap` (escena por capas) | `packages/world/src/map/MapRenderer.ts` | `@dc/world` (interno) | T5 |
| Reglas de colocación sin Pixi (índice de textura, transformaciones, valores efectivos, áreas de clic) | `packages/world/src/map/placement.ts` | `@dc/world` (interno) | T5 |
| `Camera`, `clientFrame`, `fitStage` | `packages/world/src/camera.ts` | `@dc/world` (`clientFrame` y `fitStage` exportados) | T6 |
| `WorldInput` (ratón y teclado sin DOM) | `packages/world/src/input.ts` | `@dc/world` (interno) | T6 |
| `createWorldView`, `WorldViewHooks`, `SceneStats` | `packages/world/src/WorldView.ts` | `@dc/world` | T5, T6 |

`world` no importa `@dc/protocol` ni React (dependency-cruiser). El modelo vive en `game-core` porque
lo producen sus selectores y `game-core` no puede importar `world`. T1 deja las firmas de T2, T3 y T4
como funciones que lanzan `pendiente de Tn`: cada tarea rellena solo su fichero y no toca los
`index.ts`.

## 2. Unidades y espacios

- **Unidad del mundo = 1 px de Flash.** Los atlas llevan `meta.scale = "2"`: Pixi crea texturas
  con `resolution = 2` y un sprite sin escalar mide en px de Flash.
- **Espacio del mapa:** origen en el centro del rombo de la celda 0 a nivel 7, `x` a la derecha e
  `y` hacia abajo. Toda pieza se coloca en `cellToScreen(cell, width, cell.groundLevel)`.
- **Escenario:** el rectángulo de referencia del cliente Flash, `742 x 432`
  (`DISPLAY_W`, `DISPLAY_H`). `escenario = clientOffset + mapa * clientZoom` (sección 11).
- **Lienzo:** px CSS dentro del elemento padre.
  `lienzo = stageOrigin + pan + escenario * fitScale * zoom` (sección 11).
- `WorldEvent.world` va en espacio del mapa y `WorldEvent.screen` en px CSS del lienzo.

## 3. Árbol de escena y capas

```
app.stage
 └─ camera            matriz de la cámara (fitScale * zoom, stageOrigin + pan)
     └─ map           position = clientOffset, scale = clientZoom (encuadre del Flash)
         ├─ maskShape Graphics: rectángulo (0,0)-((w-1)*53, (h-1)*27), relleno
         ├─ masked    mask = maskShape
         │   ├─ ground    fondo y suelos
         │   ├─ object1   objetos de capa 1
         │   ├─ grid      rejilla (oculta por defecto)
         │   ├─ zone      zonas (sprint 18)
         │   ├─ select    selección de celdas (sprints 14 y 18)
         │   ├─ pointer   puntero de hechizo (sprint 18)
         │   └─ object2   objetos de capa 2 y actores, sortableChildren
         └─ overlay   nombres, burbujas, números (sprints 13 y 18); sin máscara
```

| Capa (`LAYER_ORDER`) | Profundidad Flash | Contenido | Orden interno |
|---|---|---|---|
| `ground` | 200 | fondo (primero) y suelo por celda | inserción por id de celda creciente |
| `object1` | 300 | objetos de capa 1 | id de celda creciente |
| `grid` | 400 | contorno de `cellPolygon` de cada celda activa, `GRID_COLOR` con `GRID_ALPHA` | id creciente; `visible = showGrid` |
| `zone` | 500 | vacía en el sprint 12 | |
| `select` | 600 | vacía en el sprint 12 | |
| `pointer` | 700 | vacía en el sprint 12 | |
| `object2` | 800 | objetos de capa 2, objetos externos y actores | `sortableChildren = true` y `zIndex` |
| `overlay` | 900 | textos y números | sin orden por celda |

- **Máscara en coordenadas del mapa:** `maskShape` es hijo de `map`, así que la cámara la escala con
  todo lo demás. Nunca se aplica en coordenadas de pantalla.
- **`overlay` sin máscara (provisional):** un nombre o una burbuja sobre la fila superior no se
  recorta. Usa la misma transformación que el mapa. El sprint 13 puede moverlo dentro de `masked`
  si las capturas del Flash lo recortan.

### Regla de `zIndex` en `object2`

`zIndex = cell * 100 + desplazamiento` (`layers.ts`):

| Elemento | Desplazamiento | Función | Sprint |
|---|---|---|---|
| Objeto de capa 2 | `0` | `object2ZIndex(cell)` | 12 |
| Objeto externo (`layerObjectExternal`) | `1` | `externalZIndex(cell)` | 24 |
| Actor `k`-ésimo de la celda (`k` = primer hueco libre, `0..99`) | `30 + k` | `spriteZIndex(cell, k)` | 13 |
| Actor en vista fantasma | `Z_GHOST = 100000` (alfa 60 %) | | 13 |

Consecuencias: un objeto de capa 2 en la celda `M` tapa a un actor en la celda `N` si y solo si
`M > N`; en la misma celda el objeto queda detrás del actor; suelo y capa 1 nunca tapan actores. Al
moverse, un actor cambia de `zIndex` al **empezar** el paso si la celda destino tiene id mayor y al
**terminarlo** si tiene id menor (sprint 13).

### Cómo añaden hijos los sprints 13 y 18

`MapRenderer` expone el método interno `layers(): WorldLayers` (un `Container` por nombre de capa;
`WorldLayers` está en `types.ts` y no se exporta en `index.ts`). Los renderers de actores (13), de
selección (14) y de pelea (18) viven dentro de `packages/world/src/`, reciben ese objeto y añaden y
quitan sus propios hijos: actores en `object2` con `spriteZIndex`, zonas en `zone`, celdas
seleccionadas en `select`, puntero en `pointer`, textos en `overlay`. No llaman a métodos de
`MapRenderer` ni tocan los hijos que él creó. Tras reconstruir la escena (sección 12) los contenedores
son nuevos: cada renderer vuelve a poblar los suyos desde el `WorldModel`.

## 4. Modelo (`WorldModel`) y estado de `GDF`

### Ampliación de C3 (T2)

```ts
export interface MapObjectFramesPacket {
  kind: "map.objectFrames";
  entries: MapObjectFrameEntry[];
}
export interface MapObjectFrameEntry { cell: number; frame: number; interactive?: boolean }
```

`GDF` llega en cuatro formas (`02-game/src/`):

| Forma | Ejemplo | Origen |
|---|---|---|
| Estado de objetos al entrar en el mapa (`GI`) o al cambiar uno | `GDF\|170;1;1\|230;1;1` | `common/SocketManager.java:1780-1788`, `area/map/GameMap.java:1671-1676` |
| Mapa sin objetos (no se filtra: el `if` compara con `""`) | `GDF` | `GameMap.java:1671-1676`, `SocketManager.java:365-370` |
| Puertas, sin tercer campo | `GDF\|294;2\|309;2` | `area/map/entity/InteractiveDoor.java:178-201`, `SocketManager.java:2829-2893` |
| Objetos de pelea, con `\|` final | `GDF\|294;1;0\|336;1;0\|` | `SocketManager.java:1795-1838` |

Reglas de parseo: tras `GDF` viene nada (lista vacía) o `|` y entradas separadas por `|`; las
entradas vacías se ignoran; cada entrada es `<cell>;<frame>[;<interactive>]`. `cell` entero `>= 0` y
`frame` entero `>= 1`; si no, o si faltan los dos primeros campos, `malformed`. Con tercer campo,
`interactive = (campo === "1")` (lectura del Flash, `dofus/aks/extend/GameIn.as:729-757`); sin él la
clave no aparece. Campos de más se ignoran. Cita en el código: `// SocketManager.java:1783`.

### Ampliación de C4 (T2)

- `MapHeader` gana `objectFrames: ReadonlyMap<number, number>` y
  `objectInteractive: ReadonlyMap<number, boolean>`, obligatorios en las dos variantes de `MapState`.
- `map.data` (`GDM` corto): la cabecera nueva lleva los dos mapas vacíos. Todo `GDM` corto los vacía
  (también si repite el mapa): el servidor vuelve a mandar el `GDF` completo tras `GI`.
- `map.dataFull`: conserva los dos mapas de la cabecera anterior (también en la variante con `error`).
- `map.objectFrames`: con `state.map === null` o fuera de `entering`/`world` se ignora (no hay mapa al
  que asociarlo; el `GDF` completo llega tras `GI`). Si no, por entrada: `objectFrames.set(cell,
  frame)` y, si trae `interactive`, `objectInteractive.set(cell, interactive)`, en orden de llegada
  (gana la última). Mapas nuevos (no se mutan) solo si algo cambia; si nada cambia se devuelve el
  mismo `state`.
- Un `GDF` que llega entre el `GDM` corto y el completo se guarda en la cabecera y sobrevive al
  completo: es la trampa «`GDF` llega antes que el mapa completo».
- Cambian las expectativas de `reduce.test.ts` y del snapshot `bot-enter.test.ts.snap` (cabecera con
  dos `Map {}`; el snapshot los muestra como `[]` porque `toPlain` aplana los `Map`): es consecuencia
  directa de esta ampliación y se acepta como en el sprint 11.

### Selectores (T2)

- `selectWorldModel(state)`: `map = null` si `selectMapGrid(state) === null` (sin rejilla o con
  `error`); si no, `WorldMapModel` con `mapId = id`, `width`, `height`, `cellCount`, `backgroundId`, y
  las **mismas referencias** de `cells`, `objectFrames` y `objectInteractive` que el estado.
  Referencialmente estable: mismo `state.sessionId` y mismo objeto `state.map` dan el mismo
  `WorldModel`. Basta una caché por sesión (como mucho 8). Si `state.map` cambia de identidad pero el
  modelo resultante comparte `cells`, `objectFrames`, `objectInteractive` y escalares con el anterior
  (caso típico: `GDK` tras el `GDM` completo), se devuelve el anterior.
- `diffWorld(prev, next)`: `[]` si `prev === next`. `[{ kind: "map.replaced", map: next.map }]` si
  cambia `sessionId`, si exactamente uno de los dos `map` es `null`, o si cambian `mapId` o la
  referencia de `cells`. Si los dos `map` son `null`, `[]`. Si no, para cada celda de la unión de
  claves de `objectFrames` y `objectInteractive` de los dos modelos, en orden de id creciente, un
  `map.objectFrame` si cambia la **entrada de `GDF`** (`objectFrames.get(c)`, valor o presencia) o la
  **interactividad efectiva** (abajo), con `frame` = frame efectivo nuevo e `interactive` presente
  solo si `next.objectInteractive` tiene la celda. La presencia cuenta (corregido en la revisión
  final): una entrada nueva con frame 1 es un `gotoAndStop(1)` que fija el frame de un
  `random_variant` o un `anim_loop` (§5), aunque el frame efectivo siga siendo 1. T2 comparaba el
  frame efectivo y ese `GDF` se perdía si llegaba con la escena ya pedida.

### Valores efectivos

- Frame del objeto de capa 2 de la celda `c`: `objectFrames.get(c) ?? 1`.
- Interactivo: `objectInteractive.get(c) ?? (cells[c].layerObject2Interactive === 1)`.

## 5. Colocación de cada pieza (T5)

Se dibuja solo en celdas con `active === 1`. Una celda inactiva no dibuja nada (ni suelo ni objetos)
y no se puede elegir. Pieza con id `0`: no hay pieza.

### Ancla

Cada textura del atlas trae su ancla en el `.json` de la página (`frames[k].anchor`, relativa a su
`sourceSize`); Pixi la guarda en `texture.defaultAnchor` y `new Sprite(texture)` la aplica. **Al
cambiar la textura de un sprite** (animación, `GDF`) hay que copiar también
`sprite.anchor.copyFrom(texture.defaultAnchor)`: medido en los atlas del sprint 07, 1.786 texturas
tienen un ancla distinta de la del frame 1 de su símbolo. `TileInfo.originPx` y `sizePx` describen
la caja recortada del frame 1 y **no** son el ancla.

### Índice de textura por capa y clase

`n` es el índice 1-based que se pasa a `TileLibrary.texture(layer, id, n)`; `frames` y `variants` de
`TileInfo`.

| Capa | Condición | `static`, `procedural` | `stop_multi` | `random_variant`, `random_child` | `anim_loop`, `anim_child` |
|---|---|---|---|---|---|
| suelo | `groundSlope != 1` | `min(groundSlope, frames)` | `min(groundSlope, frames)` | `min(groundSlope, frames)` | `min(groundSlope, frames)`, sin animar |
| suelo | `groundSlope == 1` | 1 | 1 | `variantIndex(mapId, cell, "ground", variants)` | animado |
| capa 1 | | 1 | 1 | `variantIndex(mapId, cell, "object1", variants)` | animado |
| capa 2 | sin entrada de `GDF` | 1 | 1 | `variantIndex(mapId, cell, "object2", variants)` | animado |
| capa 2 | con entrada de `GDF` | `min(frame, frames)` (en `static`, 1) | `min(frame, frames)` | `random_variant`: `min(frame, frames)`; `random_child`: la variante | `anim_loop`: `min(frame, frames)`, sin animar; `anim_child`: animado |

- `min(..., frames)` imita `gotoAndStop` más allá del último frame (provisional).
- **Frame de `GDF` por clase (corregido en T5):** el Flash hace `gotoAndStop(frame)` sobre el clip del
  objeto (`MapHandler.as:798-834`, `setObject2Frame`). En las clases sin hijo (`static`, `stop_multi`,
  `random_variant`, `anim_loop`, `procedural`) eso fija el frame y para la línea de tiempo; en las de
  hijo (`random_child`, `anim_child`) lo visible vive en el clip hijo y no cambia. T1 lo aplicaba solo
  a `stop_multi`. «Con entrada» = la celda tiene clave en `objectFrames` (o llega un
  `map.objectFrame`).
- Una textura de símbolo vacío (tamaño 0 y ancla `null` en el atlas, como `o10002_f1`) se oculta
  (`visible = false`) en lugar de colocarse con un ancla `NaN`.
- `procedural` (7 objetos con programa en `tiles/programs/<id>/`): frame 1 en el sprint 12; ejecutar
  su programa con `effects-vm` queda en `docs/backlog.md`.
- Un id que no está en `tiles.json` o una textura `undefined`: no se dibuja (la biblioteca ya avisa).
- Un suelo `isBackground` en una celda (fondo suelto usado como suelo): no se dibuja y se avisa una
  vez; no aparece en los mapas de prueba (en `docs/backlog.md`).

### Transformaciones

Todas las piezas: `position = cellToScreen(cell, width, cell.groundLevel)`. La composición de Flash
(`_xscale`, `_yscale`, `_rotation`, escala y luego rotación) es la de Pixi con `scale` y `rotation`.

| Pieza | Rotación | Escala | Espejo |
|---|---|---|---|
| Fondo | ninguna | `sizePx / tamaño de la textura` | no |
| Suelo | si `groundSlope == 1 && layerGroundRot != 0`: `rotation = layerGroundRot * PI / 2` | si además `layerGroundRot` es impar: `(ODD_ROTATION_SCALE_X, ODD_ROTATION_SCALE_Y)` = `(0.5185, 1.9286)` | `layerGroundFlip`: `scale.x *= -1` (con cualquier pendiente) |
| Capa 1 | si `groundSlope == 1 && layerObject1Rot != 0`: `rotation = layerObject1Rot * PI / 2` | igual, con `layerObject1Rot` impar | `layerObject1Flip`: `scale.x *= -1` |
| Capa 2 | nunca | 1 | `layerObject2Flip`: `scale.x = -1` |

Comprobación de T5: mapa 6, celda 19 (suelo 5, `layerGroundRot = 1`, pendiente 1) queda con
`rotation = PI / 2` y `scale = (0.5185, 1.9286)`.

### Fondo

Si `backgroundId != 0`, un único sprite al principio de `ground`, con ancla `(0, 0)`,
`position = (-originPx[0], -originPx[1])` y tamaño `sizePx` (`sprite.setSize`) de
`TileLibrary.background(mapId, backgroundId)`. El (0,0) del fondo cae así en el centro de la celda 0.
Si no hay fondo (`undefined`), no se dibuja nada en su lugar.

### Casos especiales de Demonis (`MapHandler.as:54-160, 370-419`)

- `layerObject2Num` en `FRIGOST_RESOURCE_GFX` (7536, 7558 a 7562): no se dibuja símbolo. Se crea un
  contenedor vacío en la posición de la celda con `zIndex = object2ZIndex(cell)` y
  `hitArea = FRIGOST_HIT_RECT` (`x` en `[-27, 27]`, `y` en `[-42, 7]`). No hay cubierta: la carpeta
  `frigost_resources` no existe.
- Mapa 20605, celda 239, objeto 7000 (`MANUAL_HIT_OBJECT`): **no se dibuja** (el zaap ya va pintado
  en el fondo de Frigost) y se crea un contenedor vacío con `zIndex = object2ZIndex(239)` y el polígono
  `MANUAL_HIT_POLYGON` = `(-31,-66) (1,-61) (34,-34) (37,1) (-16,-12)` como área de clic
  (`MapHandler.as:405-419`; corregido en T5: T1 lo dibujaba con `FRIGOST_HIT_RECT`).
- En los dos casos especiales no se aplica el espejo (el Flash solo pone `_xscale = -100` en la rama
  normal) y la interactividad efectiva sigue la regla del §4.

## 6. Variantes deterministas (T3)

`variantIndex(mapId, cellId, layer, n)` con `layer` en `"ground" | "object1" | "object2"`:
FNV-1a de 32 bits (base `0x811c9dc5`, primo `0x01000193`, `Math.imul`, `>>> 0`) sobre los bytes UTF-8
de `` `${mapId}:${cellId}:${layer}` ``, y resultado `hash % n + 1`. `RangeError` si `n` no es un entero
`>= 1`. Prohibido `Math.random`: la escena se reconstruye al cambiar de héroe y no puede parpadear.

Valores de referencia (calculados con esta definición; el test de T3 los congela):

| Cadena | `fnv1a32` | `n` | `variantIndex` |
|---|---|---|---|
| `""` (vector de prueba) | 2166136261 | | |
| `"a"` (vector de prueba) | 3826002220 | | |
| `"10000:250:ground"` | 3061184110 | 3 | 2 |
| `"6:19:object1"` | 680745331 | 4 | 4 |
| `"4:407:object2"` | 190039533 | 11 | 3 |
| `"0:0:ground"` | 2706608494 | 2 | 1 |
| `"21000:1:object1"` | 1487370365 | 7 | 6 |

Uniformidad: las 10.000 entradas `mapId = 10000 + floor(i / 479)`, `cellId = i % 479`,
`layer = "ground"`, `n = 3` (`i` de 0 a 9.999) dan `[3320, 3333, 3347]` por variante, dentro de ±5 %.

## 7. Animación (T5)

Un único `Ticker` por `WorldView`. `t` = ms desde `mount` (todas las animaciones en fase).
`anim_loop` y `anim_child`: `n = floor(t * TILE_FPS / 1000) % frames + 1`, con `TILE_FPS = 60`.
Con `options.animate = false` todo queda en su índice inicial (frame 1 en `anim_*`) y el ticker no
cambia texturas. Al cambiar la textura se copia el ancla (sección 5). Un `anim_loop` de capa 2 con
entrada de `GDF` deja de animarse (sección 5). Implementación: una sola función en el ticker de la
aplicación durante toda la vida del `WorldView`, que llama a `tick(t)` de la escena actual.

## 8. Biblioteca de tiles (T4)

Interfaz en `packages/assets-runtime/src/tileTypes.ts`. `createTileLibrary(baseUrl, options?)`, con
`baseUrl` terminado en `/` (`window.dc.assetsBaseUrl`, `"dca://assets/"`).

### Formatos reales (salida del sprint 07, medida el 12-oct-2026)

- `tiles/tiles.json` = `{ atlases: string[], duplicates: [...], ground: {<id>: Entry}, object: {<id>: Entry} }`.
  `atlases` son rutas relativas a `baseUrl` (`"tiles/atlas/ground-0.json"`); 4 páginas de suelos y
  116 de objetos.
- `Entry` = `{ kind, origin: [x, y], sizePx: [w, h], tex?: string[], child?: true, variants?, frames?, fps?, isBackground?: true, file? }`.
  `kind` en `static`, `random_variant`, `stop_multi`, `anim_loop`, `procedural`. `tex` = nombres de
  textura de los atlas (`"g3_f1"`, `"o242_f969"`), 1-based por posición. Comprobado en las 7.145
  entradas: `variants`, si existe, es `tex.length`; `frames`, si existe, también; `fps` es siempre
  60; `static` tiene 1 textura. Las 278 entradas de suelo con `isBackground` no tienen `tex` y sí
  `file` (`"backgrounds/<id>.webp"`).
- `tiles.json` **no** dice en qué página está cada textura y 461 ids reparten sus texturas entre dos
  páginas. Por eso `ready()` lee los `.json` de todas las páginas (4,3 MB de datos, sin imágenes) y
  construye el índice textura → página; las imágenes (`meta.image`, relativa a la carpeta del `.json`)
  se cargan bajo demanda en `load`.
- Página de atlas: formato spritesheet de Pixi v8. `meta.scale = "2"`; cada frame trae `frame`,
  `sourceSize`, `spriteSourceSize`, `trimmed` y `anchor`.
- `backgrounds/index.json` = `{ <clave>: { file, originPx: [x, y], sizePx: [w, h], bitmapPx: [w, h] } }`,
  1.199 claves: `"<id>"` (fondos de `frigost_backgrounds`, 921, en `backgrounds/frigost/<id>.webp`,
  y fondos de biblioteca, en `backgrounds/<id>.webp`) y `"ground/<id>"` (4: los de biblioteca 20694 a
  20697, cuyo id choca con uno de Frigost). `sizePx` puede no ser proporcional a `bitmapPx` (Frigost:
  bitmap 1247x881 dibujado a 743x434).

### Traducción de `TileInfo`

- `kind`: `random_variant` + `child` = `random_child`; `anim_loop` + `child` = `anim_child`; el resto
  igual.
- `frames = tex.length` (1 si `isBackground`); `variants` solo en `random_*`; `fps` solo en `anim_*`;
  `originPx = origin`; `sizePx`; `isBackground`.

### Carga

- `ready()`: `tiles.json`, `backgrounds/index.json` y los `.json` de páginas. Idempotente.
- `load(layer, ids, owner?)`: pide la imagen de cada página que contenga alguna textura de esos ids;
  una sola petición por página mientras esté cargada (comparte la promesa en curso). Con `owner`,
  retiene esas páginas a su nombre (sección «Memoria de vídeo»). No rechaza.
- `texture(layer, id, n)`: síncrona. `undefined` sin aviso si la página aún no está cargada;
  `undefined` con aviso (una vez por capa e id) si el id no existe, si es `isBackground` o si `n` está
  fuera de `1..frames`.
- `ready()` rechaza si falla la lectura (se puede reintentar); `load` y `loadBackground` nunca
  rechazan. Una página de atlas o una imagen que falla no se reintenta. `texture` avisa una sola vez
  por capa e id aunque cambie el motivo, y no avisa antes de `ready()`.
- Cargador inyectable (`TileLoader`) para los tests sin WebGL; el de producción usa `Assets.load`
  para las imágenes y `new Spritesheet(texture, data).parse()` para las páginas. Verificado con WebGL
  en T5 (arnés `tools/world-review`, sección 14): `Assets.load` decodifica las imágenes en un worker
  `blob:`, así que la CSP del renderer necesita `worker-src 'self' blob:`; sin ella la carga se queda
  colgada para siempre (no rechaza).
- La biblioteca es dueña de las texturas: el mundo nunca las destruye (sección 12).

### Memoria de vídeo (revisión final del sprint 12, pregunta 23)

Una página subida a la GPU ocupa `ancho * alto * 4` bytes (RGBA8, sin mipmaps: Pixi v8 no los genera
por defecto) aunque el mapa use una sola de sus texturas. Medido en T7 con páginas de 4.096 llenadas
con todas abiertas: el mapa 10000 subía 13 páginas (822 MB) para 8 MB de texturas, porque los frames
de cada símbolo se repartían por los huecos de todas las páginas, y la biblioteca no descargaba
nunca. Dos cambios:

- **Páginas de tiles de 2.048 llenadas de una en una** (pipeline, `TILE_PACK` en
  `tools/pipeline/src/shapes/tiles.ts`): los frames de un símbolo quedan en páginas consecutivas.
  Una textura de más de 2.046 px va sola en su página (como mucho 4.096).
- **Dueños y caché acotada** (`TileLibrary`): `load` y `loadBackground` con `owner` retienen las
  páginas e imágenes a su nombre (al llamar, antes de cargar) hasta `release(owner)`. Lo que no
  retiene nadie queda en una caché de como mucho `cacheBudgetBytes` (por defecto
  `DEFAULT_TILE_CACHE_BYTES`, 256 MiB); al pasarse, se descarga lo usado hace más tiempo
  (`TileLoader.release`, `Assets.unload` en producción) y una petición posterior lo vuelve a leer
  (también el `.json` de la página). Lo retenido nunca se descarga, aunque pase del presupuesto.
  `memory()` da los bytes subidos y los retenidos. Un `load` sin dueño puede descargarse en cuanto la
  caché se llene: el mundo siempre pasa dueño.

Lo que queda (animaciones `anim_child` horneadas como producto de los bucles de sus hijos, texturas
comprimidas) está en `docs/backlog.md` con su sprint.

### Fondos

`backgroundKeys(mapId, backgroundId)`:

- `backgroundId == 0`: `[]`.
- Mapa en `FRIGOST_BACKGROUND_MAP_RANGES` (21000 a 21895, 21900 a 21920, 20694 a 20697):
  `["<bg>", "ground/<bg>"]` (el Flash carga `frigost_backgrounds/<bg>.swf`).
- Resto: `["ground/<bg>", "<bg>"]`.

`background(mapId, backgroundId)` usa la primera clave que exista en `backgrounds/index.json`
(`key` = esa clave, `originPx`, `sizePx` del índice, textura de `file`). Si ninguna existe y el suelo
`<bg>` está en un atlas, usa su frame 1 con `key = "tile/<bg>"`,
`originPx = defaultAnchor * tamaño original` y `sizePx = tamaño original` (en px de Flash). Si nada,
`undefined` con aviso. Casos: `backgroundKeys(10000, 341)` = `["ground/341", "341"]` y resuelve a
`backgrounds/341.webp`; `backgroundKeys(21000, 21000)` = `["21000", "ground/21000"]`;
`backgroundKeys(20694, 20694)` = `["20694", "ground/20694"]` (el de Frigost);
`backgroundKeys(10000, 20694)` = `["ground/20694", "20694"]` (el de biblioteca);
`backgroundKeys(21897, 5)` = `["ground/5", "5"]` (21896 a 21899 no son de Frigost).

## 9. Picking (T3)

- `cellPolygon(map, id)`: `CELL_COORD[groundSlope]` (`[izquierda, arriba, derecha, abajo]`,
  sprint 11) más `cellToScreen(id, width, groundLevel)`. Pendiente fuera de `1..15`: la 1.
  `RangeError` con id fuera de `[0, cells.length)`. No mira `active`.
- `pickCell(map, x, y)`: celdas activas de id **mayor a menor**; devuelve la primera cuyo rombo
  contiene el punto (par-impar; un punto sobre un borde cuenta como dentro, de modo que en un borde
  compartido gana el id mayor); `null` si ninguna.
- Casos: mapa 10000, celda 250 = `[(159, 229.5), (185.5, 216), (212, 229.5), (185.5, 243)]` y el
  punto `(185.5, 229.5)` da 250; mapa 4, celda 407 (nivel 8, pendiente 10) = base `(53, 358)` más
  `CELL_COORD[10]` = `[(26.5, 338), (53, 344.5), (79.5, 358), (53, 351.5)]`; el centro de cada celda
  activa del 10000 da esa celda (479 casos); `(-30, -30)` da `null`; en el mapa 4 nunca sale una de
  sus 220 celdas inactivas; en el mapa 6 el centro desplazado de la celda 197 (nivel 8,
  `(450.5, 155.5)`) da 197 y `(450.5, 175.5)` no.
- **Máscara:** `pickCell` no la aplica. `WorldView` solo elige celda si el punto del mapa está dentro
  de `[0, (w-1)*53] x [0, (h-1)*27]`; fuera, `cellId = null`. Así las celdas que caen fuera del
  rectángulo (mapas irregulares 7787 y 1) se dibujan, quedan recortadas y no se pueden elegir
  (provisional, como el Flash, donde lo enmascarado no recibe clics).

## 10. Interacción (T5 y T6)

- **Hover de objeto:** un objeto de capa 2 con interactividad efectiva `true` lleva, mientras el
  puntero está sobre su área, un `ColorMatrixFilter` con `HOVER_COLOR_MATRIX` (multiplicador 0.6 y
  +80/255 en R, G y B; `InteractiveObject.as:18-31`). Sin hover, sin filtro. Si la interactividad
  pasa a `false`, se quita el hover.
- **Área de clic** en coordenadas locales del objeto (las de su sprite, así que el espejo se aplica
  solo): rectángulo `x` en `[-originPx[0], sizePx[0] - originPx[0]]`, `y` en
  `[-originPx[1], sizePx[1] - originPx[1]]` de `TileInfo`, salvo los casos de la sección 5
  (rectángulo de Frigost y polígono manual). Solo dentro del rectángulo de la máscara, como las celdas.
  Si la página del objeto no se pudo cargar, el objeto sigue teniendo área de clic (el `TileInfo`
  existe); si el id no existe, la celda queda sin objeto, como en el Flash.
- **Prioridad:** si el puntero está sobre el área de uno o más objetos interactivos, gana el de mayor
  `zIndex` y se emite `objectClick { cellId: celda del objeto, gfxId: layerObject2Num }`; si no,
  `cellClick` con `pickCell`. Los dos con el botón real (0 o 2). Si `pickCell` da `null` (fuera de la
  máscara o sin celda activa), no se emite nada (T6).
- **Cursor:** `pointer` sobre un objeto interactivo, `grab` con `Espacio` pulsado y `grabbing` mientras
  se panea.
- **Clic:** `pointerup` del mismo botón que el `pointerdown`, con menos de 4 px CSS de recorrido.
  Botón 2 (derecho) emite `cellClick` u `objectClick` con `button: 2` (menú contextual del sprint 14).
  Botón 1 (central) es de la cámara y no emite clics.
- **`cellHover`:** solo cuando cambia la celda bajo el puntero, incluido el paso a `null` (salir del
  rectángulo de la máscara o del lienzo). `button: 0`.
- `actorClick` y `actorHover`: sprint 13 (sección 15.10).

## 11. Cámara (T6)

- **Encuadre del Flash** (`Container.as:68-180`, `adjusteMap` = `zoomMap` y luego `center`): si
  `w <= 15` o `h <= 17`, `clientZoom = 1`; si el mapa es más grande en los dos ejes,
  `clientZoom = 742 / (53 * (w - 1))` cuando `h > w`, o `432 / (27 * (h - 1))` en otro caso. Siempre
  `clientOffset = ((742 - 53 * clientZoom * (w - 1)) / 2, (432 - 27 * clientZoom * (h - 1)) / 2)`
  (`(0, 0)` en 15x17, `(185.5, 67.5)` en 8x12; en un mapa grande, 0 en el eje que manda el zoom y
  centrado, quizá negativo, en el otro). Corregido en T6: T1 ponía `(0, 0)` en los mapas grandes, pero
  `center` usa el tamaño ya escalado.
- **Ajuste al lienzo** de `W x H` px CSS: `fitScale = min(W / 742, H / 432)` y el escenario centrado,
  `stageOrigin = ((W - 742 * fitScale) / 2, (H - 432 * fitScale) / 2)`. 1280x800: `fitScale = 1.7251`
  y `stageOrigin = (0, 27.39)`.
- **Zoom de usuario** `zoom` en `[1, 3]`: rueda con paso `1.1x` por muesca anclado en el cursor (el
  punto del mapa bajo el cursor no se mueve: `pan' = c - stageOrigin - (c - stageOrigin - pan) * zoom' / zoom`);
  una muesca = 100 px de `deltaY` (`deltaMode = 0`) o 3 líneas (`deltaMode = 1`), y se admiten
  fracciones (panel táctil): `zoom' = zoom * 1.1^(-deltaY / 100)`. `setZoom(z)` anclado en el centro
  del lienzo; doble clic central (dos `pointerdown` del botón 1 en menos de 400 ms y a menos de 4 px):
  `zoom = 1` y `pan = (0, 0)`.
- **Paneo:** arrastre con el botón central o con `Espacio` y el izquierdo. `Espacio` no cuenta si el
  foco está en un campo editable (`input`, `textarea`, `select`, `contenteditable`), para no panear al
  escribir en el chat. Límite por eje: si el rectángulo de la máscara en el lienzo mide al menos el
  lienzo, se recorta `pan` para que lo cubra entero (sin huecos); si mide menos, se centra en ese eje.
  Con el `clientOffset` corregido, `pan = (0, 0)` cumple siempre el límite en zoom 1.
- Al redimensionar el lienzo se recalcula `fitScale`, se conservan `zoom` y `pan` y se vuelve a
  limitar.
- `resolution = devicePixelRatio`, `autoDensity = true`. Pantalla a mapa: inversa de la matriz.
- Cada reconstrucción de escena (sección 12) vuelve a `zoom = 1`, `pan = (0, 0)` (provisional).

## 12. Ciclo de vida y destrucción

- `createWorldView(options, hooks?)` (T5 y T6) devuelve un `WorldView`. `hooks` es opcional y no
  forma parte de C7: `onSceneBuilt({ mapId, loadMs, buildMs, animated, textureBytes, pinnedBytes })`
  tras cada escena (panel de rendimiento, informes; la memoria es la de `tiles.memory()`) y
  `warn(mensaje)` para los avisos del renderer (por defecto `console.warn`).
- `mount` crea la aplicación Pixi (WebGL, fondo negro, `resolution = devicePixelRatio`,
  `autoDensity`), mete su lienzo en `canvasParent` y lo sigue con un `ResizeObserver`. Los eventos se
  leen del propio lienzo (`pointer*`, `wheel` no pasivo, `contextmenu` anulado) y de `window`
  (`keydown`/`keyup` de `Espacio`, `blur`); el sistema de eventos de Pixi queda apagado
  (`eventMode = "none"`). `showSession` y `apply` funcionan antes de `mount` (la escena se construye
  igual y se ve al montar).
- `showSession(model)` y `apply({ kind: "map.replaced" })` **destruyen la escena anterior** y
  construyen la nueva: `scene.destroy({ children: true })`, que no destruye texturas (las gestiona la
  `TileLibrary`, compartidas entre escenas y héroes). Se quitan sus callbacks del ticker y sus
  filtros; el `ColorMatrixFilter` de hover es uno por `WorldView` y se destruye en `destroy()`.
- **Dueños (revisión final):** cada escena pedida carga sus piezas con un dueño propio
  (`preloadMap(map, tiles, owner, sprites)`; con `sprites`, el mismo dueño retiene también las páginas
  de piezas de los objetos compuestos, §15.14, y se suelta en las dos bibliotecas). El dueño de la escena anterior se suelta cuando la nueva ya
  retiene sus páginas (así las que comparten no se descargan y vuelven a subir); una petición
  descartada suelta el suyo al terminar su carga; una escena sin mapa (entre el `GDM` corto y el
  completo, también al recargar el mismo mapa tras una pelea) sigue reteniendo lo de la anterior, que
  suelta la siguiente escena con mapa; `destroy()` suelta el de la escena actual. Con varios héroes solo retiene páginas la escena de la sesión activa; las de los
  demás mapas quedan en la caché mientras quepan.
- La construcción es asíncrona: `load` y `loadBackground` de las piezas del mapa y después la escena
  entera de una vez (el mapa 10000 en menos de 50 ms con las texturas cargadas; medido en T5: unos
  1,5 ms en caliente y 4 ms la primera vez). Si llega otro `showSession` o `map.replaced` antes de
  terminar, el anterior se descarta. Un `apply({ kind: "map.objectFrame" })` durante la carga
  actualiza el modelo pendiente. La escena anterior se destruye al pedir la nueva, no al terminarla:
  mientras carga se ve el fondo negro y no se emiten clics (T5, provisional).
- `apply({ kind: "map.objectFrame" })` con escena construida: cambia solo la textura (y el ancla) del
  objeto de capa 2 de esa celda, y su interactividad; nada más se reconstruye.
- `sceneReady()` resuelve cuando la última escena pedida está construida (los tests visuales esperan
  a esto).
- `destroy()`: destruye la escena, el filtro de hover y la aplicación (`removeView`), nunca las
  texturas de la biblioteca.
- **Héroes:** `WorldHost` (T7) llama a `showSession(selectWorldModel(state))` al cambiar de sesión
  activa y, dentro de la misma sesión, `apply` por cada elemento de `diffWorld(prev, next)`. Nada se
  pide al servidor.

## 13. Fuera de alcance

Actores y su profundidad (13, sección 15), animar movimientos y menú de habilidades (14), contenido de `zone`,
`select` y `pointer` (18), `GDO` (21), objetos externos (24), programas de los objetos procedurales
(backlog), ciclo día y noche (30).

## 14. Integración y revisión visual (T5)

- **CSP.** `WorldView.ts` importa `pixi.js/unsafe-eval`: Pixi v8 usa funciones estáticas en lugar de
  `new Function`, y la CSP del renderer (sin `unsafe-eval`) no lo rompe. Lo que sí hace falta en la CSP
  de la app es `worker-src 'self' blob:` (Pixi decodifica las imágenes en un worker `blob:`; sin él la
  carga se cuelga sin error) y `connect-src 'self' dca:` (los `.json` y las imágenes se piden con
  `fetch`). Comprobado con `tools/world-review/csp-app.html` (se cuelga) y `csp-t7.html` (dibuja).
- **Protocolo `dca://`.** Para que `fetch` y WebGL lo acepten, el proceso principal lo registra como
  privilegiado antes de `ready` (`standard`, `secure`, `supportFetchAPI`, `corsEnabled`, `stream`) y lo
  sirve con `protocol.handle`, con `Access-Control-Allow-Origin: *` (la página es `http://localhost` en
  desarrollo o `file://` empaquetada: las imágenes son de otro origen y, sin CORS, WebGL las rechaza).
- **Arnés `tools/world-review`** (no se distribuye): Vite con `assets-out/` y `fixtures/` y Chromium de
  Playwright con WebGL (SwiftShader, o la GPU con `DC_REVIEW_GPU=1`). Dibuja mapas reales con la
  biblioteca por defecto y deja capturas y `report.json` en `assets-out/_build/review/sprint-12/`:
  `pnpm --filter @dc/world-review capture [--exact] [filtro...]`. Parámetros de la página en
  `src/main.ts` (`map`, `file`, `grid`, `animate`, `zoom`, `gdf`, `anim`, `fps`, `probe`). Cierra
  navegador y servidor al terminar.
- **Comparación con el Flash (T8):** `pnpm --filter @dc/world-review compare` captura los mapas
  10000, 6, 4, 7411 y 8954 y los compara con `fixtures/visual/flash/maps/<id>.png` (`pixelmatch`,
  `threshold` 0.15, como mucho un 4 % distinto salvo lo listado en `fixtures/visual/known-diffs.json`).
  Guion de las capturas en `docs/visual-capture.md`.

## 15. Actores (sprint 13)

Contrato de T1 del sprint 13. Fuentes: `sprints/sprint-13-actores.md` (formatos de `GM`, lectura del
Flash), `tools/pipeline/src/sprites/README.md` §9 y §12 (formato de los sprites), `docs/CONTRACTS.md`
C3, C4, C6 y C7 («Ampliaciones (sprint 13)»). Lo marcado **provisional** es decisión del orquestador
anotada en las preguntas abiertas del sprint 13.

### 15.1 Dónde vive cada pieza

| Pieza | Fichero | Paquete | Tarea |
|---|---|---|---|
| `ActorWire` y sus tipos, `GmEntry`, `actor.list`, `actor.direction`, `ACTOR_ENTRIES` | `packages/protocol/src/packets/actor.ts` | `@dc/protocol` | T1 (tipos y registro), T2 (parsers) |
| `Actor`, `ActorLook`, `ResolvedAccessory`, `MountLook`, `FollowerLook`, `ActorLabel`, `ActorLang`, colores de etiqueta | `packages/game-core/src/actors/types.ts` | `@dc/game-core` | T1 |
| Reducer (`reduceActorList`, `reduceActorDirection`; `clearActorsOnNewMap` hecho en T1) | `packages/game-core/src/actors/reducer.ts` | `@dc/game-core` | T3 |
| `createActorLang`, `selectActorLook`, `selectActorFollowers`, `selectActorLabel` | `packages/game-core/src/actors/{lang,look,label}.ts` | `@dc/game-core` | T3 |
| `WorldActorModel`, `WorldModel.actors`, diferencias `actor.*` | `packages/game-core/src/world/types.ts` | `@dc/game-core` (reexportado) | T1 |
| `selectWorldActors`, parte de actores de `selectWorldModel` y `diffWorld` | `packages/game-core/src/selectors/world.ts` | `@dc/game-core` | T3 |
| Tipos de sprites de runtime, `SpriteLibrary`, `SpriteLoader` | `packages/assets-runtime/src/spriteTypes.ts` | `@dc/assets-runtime` | T1 |
| `createSpriteLibrary`, `findAnim`, `animTextureNames`, `matrixAt` (`spriteFolder` hecho en T1) | `packages/assets-runtime/src/sprites.ts` | `@dc/assets-runtime` | T5 |
| `adaptSpriteMeta`, `adaptAccessoryMeta` | `packages/assets-runtime/src/adapters/sprint08.ts` | `@dc/assets-runtime` | T5 |
| Cargador de producción de sprites | `packages/assets-runtime/src/defaultSpriteLoader.ts` | `@dc/assets-runtime` (interno) | T5 |
| `symbolFor`, `resolveSymbol`, `AnimPlayer`, `aroundCell`, `followerCells`, `groupMemberDir`, `DepthSlots` | `packages/world/src/actors/{direction,animPlayer,followers,depth}.ts` | `@dc/world` (interno) | T4 |
| `PartsClip` (una línea de tiempo de un `SpriteMeta` dibujada en Pixi), `anchorAt` | `packages/world/src/sprite/PartsClip.ts` | `@dc/world` (interno) | T6 |
| `CxBatcher`, `CxSprite` (suma RGB de las `cx` en el lote) | `packages/world/src/sprite/cxBatcher.ts` | `@dc/world` (interno) | T6 |
| `ActorView`, `ActorLayer`, etiquetas | `packages/world/src/actors/{ActorView,ActorLayer,labels}.ts` | `@dc/world` (interno) | T6 |
| `WorldViewOptions.sprites`, `showAllNames`, `viewAllMonstersInGroup`; `setActorOptions`; `onActorAnimEvent`; `ActorAnimEvent` | `packages/world/src/types.ts` | `@dc/world` | T1 (firmas), T6 |
| Objetos de mapa compuestos por piezas (`tiles/composed/`) | `tools/pipeline/src/shapes/tiles-composed.ts`; `MapRenderer` | pipeline; `@dc/world` | T9, T10 |

Las firmas de T2 a T5 ya están en código y lanzan `pendiente de Tn`. Cada tarea rellena solo sus
ficheros: ninguna toca un `index.ts`, un `package.json` ni el lockfile (los `index.ts` ya exportan
todo lo de la tabla). `reduce.ts` ya enruta `actor.list`, `actor.direction` y el `map.data` que cambia
de mapa. `world` no importa `@dc/protocol`: los `ActorWire` llegan resueltos en `ActorLook`.

### 15.2 Modelo y diferencias

- `selectWorldModel(state, lang?)`: con `lang`, `actors = selectWorldActors(state, lang)`; sin él (bot,
  tests del mapa), vacío. Un actor con `cell === -1` no está en el modelo.
- `WorldActorModel = { id, cell, dir, look, followers, anim, movement, label, addedSeq }`. Sprint 14:
  `anim` es la animación forzada por `GA...;501` (`{ name, loop, until } | null`, `null` = `static`) y
  `movement` el `ActorMovement` en curso o el último terminado (`null` si nunca se movió); `cell` ya es
  la celda final (ver §15.15).
- `diffWorld`: con `map.replaced` (primero), detrás un `actor.added` por cada actor del modelo nuevo en
  orden de `addedSeq`; el `map.replaced` quita todos los actores de la escena. Sin él: primero los
  `map.objectFrame` (celda creciente), después `actor.removed` (id creciente), `actor.changed` y
  `actor.added` (por `addedSeq`). `actor.changed` = mismo id, otro objeto `WorldActorModel`. Sprint 14:
  entre `actor.changed` y `actor.added` van los `actor.moved` (movimiento nuevo) y `actor.anim`
  (animación forzada nueva o terminada), cada uno detrás del `actor.changed` de su actor.
- Un `actor.*` que llega sin escena construida actualiza el modelo pendiente (como `map.objectFrame`);
  al construirse la escena, `ActorLayer` se puebla desde ese modelo.
- La caché de `selectWorldModel` guarda una entrada por sesión: alternar llamadas con `lang` y sin él
  reconstruye el modelo, y `actors` sigue siendo el mismo `Map` si el estado no cambió (T3).
- `WorldView` guarda el modelo de actores vigente aunque no haya escena: `showSession` lo sustituye,
  `map.replaced` lo vacía (detrás llegan los `actor.added` del mapa nuevo) y cada `actor.*` lo
  actualiza y, con escena, se aplica a `ActorLayer` (T6).

### 15.3 Árbol de un actor, unidades y origen

```
object2 (sortableChildren)
 └─ ActorView.root      zIndex = spriteZIndex(cell, k); position = cellToScreen(cell, w, groundLevel)
     │                  + (0, spriteYOffset(celda)); scale.x = flipX ? -1 : 1 (espejo)
     └─ gfx             scale = (scaleX / 100, scaleY / 100) (escala del servidor)
         ├─ cuerpo      sin montura: PartsClip de <anim><sufijo>                       (Flash 10)
         ├─ back        con montura: PartsClip del sprite de la montura, <anim><sufijo>_Back (10)
         ├─ jinete      con montura: contenedor colocado cada frame con el anclaje c<id>    (20),
         │              dentro el PartsClip de riders/<riderGfxId>/, <anim><sufijo>
         └─ front       con montura: PartsClip de <anim><sufijo>_Front                     (30)
```

- Unidades: px de Flash (los atlas de sprites también llevan `meta.scale = "2"`). El ancla de cada
  textura del atlas es el (0,0) del carácter (`texture.defaultAnchor`); al cambiar de textura se copia
  otra vez (sección 5).
- Montado, no se dibuja el cuerpo: solo `_Back`, jinete y `_Front` (`Sprite.as:590-640`).
- El espejo va en `root` y la escala del servidor en `gfx`: multiplicarlos en el mismo contenedor
  rompe los huecos con `fix` (trampa del sprint).
- Seguidores y miembros extra de un grupo son `ActorView` propios (hermanos en `object2`, cada uno en
  su celda y con su hueco de profundidad), enlazados al padre solo lógicamente.

### 15.4 Símbolo, dirección y reproducción

- `symbolFor(anim, dir, noFlip, capa)`: sufijo `S R F R S L B L` por dirección 0..7; espejo en 3, 4 y 7
  salvo `noFlip`. `resolveSymbol`: `<anim><suf><capa>` y, si no existe, `static<suf><capa>` (búsqueda
  sin mayúsculas, `meta.animKeys`); si tampoco, `null` y esa capa no dibuja nada (el Flash calcula
  `staticR`/`staticL` pero no los usa: `Sprite.as:575-580`). Corrección de T1: el sprint pedía un
  tercer paso con `staticR`/`staticL`.
- Seguidores: 4 direcciones (`to4`); dirección inicial `LINKED_SPRITE_DIR = 1`. Miembros extra de un
  grupo: `groupMemberDir(i) = [1, 3, 5, 7][i % 4]`.
- Un `AnimPlayer` por línea de tiempo viva (la animación de cada capa y cada instancia de sub), con el
  `Ticker` único del `WorldView` y `t` en ms desde `mount`. Frames transcurridos
  `k = floor((t - inicio) * 60 / 1000)`; `advance` procesa todos los frames entre dos ticks.
- Por frame (README de sprites §9): si `frames + deadFrames == 1` no avanza; si no, `f + 1` y, al
  pasar del último, `loopFrom` (0 por defecto; `null` = se queda). Al entrar en un frame se ejecutan sus
  eventos en orden, saltando los de `cond` falsa: `sound` y `end` se devuelven; `stop`/`play` cambian
  `playing`; `goto` fija el destino (`frame + r` con `span`) y `playing = play`, y tras los eventos se
  salta y se ejecutan los del destino (como mucho `MAX_GOTO_CHAIN = 8` saltos); un destino fuera de
  `[0, frames)` es `stop` con aviso único. `anim` sin bucle forzado devuelve `switchTo` con el inicio
  del frame siguiente y el reproductor deja de avanzar; quien lo usa llama a
  `start(nueva, nombre, atMs)` y vuelve a `advance(t)`; hasta entonces cada `advance` devuelve el mismo
  `switchTo` sin avanzar ni emitir (T4). Con bucle forzado (`loop: true`, sprint 14), `anim` solo
  guarda `lastAnim` (el nombre de la animación en curso) y la línea sigue, y `end` no se emite
  (`GlobalSpriteHandler.as:415-441`).
- `PartsClip` entrega los eventos de la raíz y de sus subs, y el primer `switchTo` de cualquiera de
  ellas (un `GAC.applyAnim` de una sub actúa sobre el sprite). `ActorView` resuelve el símbolo de la
  animación pedida en la misma capa y dirección, llama a `play(clave, atMs, { lastAnim })` y vuelve a
  avanzar hasta el tick actual (T6).
- Condiciones: `lastAnim` compara con la animación anterior (nombre base en minúsculas sin dirección;
  `null` al principio); `random` tira con mulberry32 de semilla `id del actor >>> 0` (una tirada por
  `draw` en cada ejecución de frame); `opaque` es falso (con `not`, verdadero). Nada de `Math.random`.
- Subs: una instancia por colocación `sub`; sigue con su reproductor si el frame nuevo del padre tiene
  una colocación con la misma `(d, sub, i)` que el dibujado antes; si no, se crea en su frame 0. Una sub
  cuyo `name` es el `hide` de un hueco hermano no avanza: frame 1 si el hueco tiene accesorio, 0 si no.
- `options.animate = false`: cada capa queda en el frame 0 de su símbolo resuelto, sin eventos.
- El jinete tiene su propio reproductor en la misma animación y dirección; las capas `_Back` y `_Front`
  de la montura, uno cada una, arrancados a la vez.

### 15.5 Piezas, color, huecos y máscaras (`PartsClip`)

- Modo `parts`: por frame, `track[f] -> poses[...] -> places[...]`; un `Sprite` por colocación de pieza
  en el orden de la pose, con matriz `m' = (a/res, b/res, c/res, d/res, tx, ty)` de `mats[m]` (sin `res`,
  `res = 1`). Las `Sprite` y contenedores se reutilizan entre frames (pool por posición en la pose); nada
  se crea por tick si la pose no cambia, y la pose del frame anterior se recuerda (pregunta 13-8).
- `cx`: las de una sub y lo que dibuja se concatenan como en Flash (primero la interior:
  `mul = mulExt * mulInt`, `add = mulExt * addInt + addExt`). La suma de alfa se pliega en el
  multiplicador, `alpha = clamp(mulA + addA / 255, 0, 1)` (pregunta 13-7; exacta con rellenos opacos).
  RGB: `tint` = base (color de zona o blanco) por el multiplicador, y la suma RGB va en el mismo lote
  (`CxBatcher`, `sprite/cxBatcher.ts`): un atributo por vértice que el fragmento suma al color
  premultiplicado con el recorte de Flash, `rgb' = clamp(rgb + add * a, 0, a)`. Corrección de T6: el
  borrador ponía un `ColorMatrixFilter` por pieza, pero el 10 % de las colocaciones lleva suma RGB
  (2,25 millones de 21,7; 1.066 de 1.260 sprites) y un filtro es una pasada a textura por pieza.
  Todas las piezas y accesorios de los actores son `CxSprite`, así un actor es un solo lote.
  Las `cx` se concatenan al dibujar (no con el `tint`/`alpha` de los contenedores de Pixi).
- Zona: pieza con `zone` (o dentro de una sub con `zone`): si el color de su fuente no es `null`, textura
  `mask` con `tint = color`; si es `null`, textura `tex` sin tinte (nunca `tint` sobre la textura
  original: oscurece). Fuente `self` = `look.colors`; `mount` = `look.mount.colors`, o `look.colors` sin
  montura. En el sprite de la montura, `self` también es `look.colors` del jinete
  (`GlobalSpriteHandler.as:51-74`).
- Hueco `h<id>`: contenedor con matriz `m` (o `mf` en las direcciones 3, 4 y 7 si `fix`); dentro, la
  textura del accesorio del hueco `accessorySlot` (`look.accessories[slot]`): etiqueta `side + frame` si
  el accesorio trae `frame`, `side` si no, y `default` si esa etiqueta no existe; con su ancla. Sin
  accesorio o con su meta en `null`, el hueco queda vacío.
- `clip` (máscara de Flash): la colocación no se pinta y enmascara a sus hermanas con profundidad en
  `(propia, clip]` dentro del mismo padre. `blend` 2..14: el modo de Pixi equivalente si existe; si no,
  normal con aviso único.
- Modo `baked`: un `Sprite` con la textura `bakedFrames[f].tex` (ancla de la textura); sin tinte, huecos
  ni montura.
- Anclaje del jinete `c<id>`: el visible en ese tick (en `_Front` y después en `_Back`, también
  dentro de una sub) da la posición (`tx`, `ty` de su matriz compuesta hasta `gfx`) y la rotación y
  escala de `ml` (`Sprite.as:720-740`). Si ninguna capa lo tiene, el del símbolo sin capa
  (`<anim><suf>`) en el frame de `_Back` (`anchorAt`; reserva de T6, decisión 13-27: los
  `static*_Front` de las monturas salen vacíos del sprint 08). `k<id>` (personaje llevado): sprint 18.
- Una sub `hide` se fija en el frame 1 si el hueco hermano (mismo prefijo de ruta) tiene accesorio en
  el look, aunque su meta aún no haya cargado, y en el 0 si no.
- Piezas reducidas (pregunta 13-12): sin mipmaps (`DEFAULT_SPRITE_MIPMAPS = false`, medido en T6). A
  escala 2 empeoran el SSIM de `1058` contra FFDec (0,777 a 0,746) y a escala 1 apenas lo mejoran
  (0,813 a 0,819), con un tercio más de memoria; el runtime sin mipmaps iguala la recomposición del
  pipeline (0,776), así que lo pendiente es la rasterización de las piezas (`docs/backlog.md`).

#### API de `PartsClip` (la usan `ActorView` y los objetos compuestos de T10)

```ts
new PartsClip({ meta, texture(nombre), zoneColor?(zona, fuente), holes?: { filled(def), fill(def, slot) }, seed?, warn? })
clip.root                                   // Container que se añade a la escena
clip.play(clave, tMs, { animate?, loop?, lastAnim? }): ClipTick   // clave real de meta.anims, ya resuelta
clip.tick(tMs): ClipTick                    // { events: sound/end de raíz y subs, switchTo | null }
clip.anim; clip.frame                       // clave y frame de la raíz dibujados
clip.setMirrored(on)                        // direcciones 3, 4 y 7: huecos con `fix` usan `mf`
clip.refresh()                              // colores, texturas y huecos de nuevo en el siguiente tick
clip.bounds(); clip.anchor("rider" | "carried")
clip.destroy()                              // contenedores y sprites; nunca texturas
anchorAt(meta, clave, frame, tipo?)         // anclaje sin reproducir (subs en su frame 0)
```

- Las texturas las pide `texture(nombre)` y tienen que estar subidas (`SpriteLibrary.loadAnims` con el
  dueño de quien lo usa); una que falte deja su pieza oculta hasta el siguiente cambio de pose o
  `refresh()`. El clip no carga nada ni retiene nada.
- `tMs` es el reloj único del `WorldView` (ms desde `mount`). `animate: false` deja la raíz y las
  subs en su frame 0 sin eventos. Sin `zoneColor` y sin `holes` (objetos de mapa), las zonas usan la
  textura original y los huecos quedan vacíos.
- `switchTo` lo atiende quien usa el clip; si lo ignora, la línea queda parada en ese frame.

### 15.6 Biblioteca de sprites y memoria de vídeo

- Carpetas (`spriteFolder`): `sprites/<gfx>/`, `riders/<gfx>/`, `creatures/<gfx>/`, `auras/<id>/`,
  `tiles/composed/<id>/` (T9) y `accessories/<tipo>_<gfx>/`. Las carpetas con sufijo (`sprites/2720a/`)
  no se piden por id, como en el Flash.
- `load` lee `meta.json.gz` y los `.json` de sus páginas (sin imágenes); 404 = `null` recordado.
  `loadAnims(kind, gfx, anims, owner)` sube solo las páginas con texturas de esas animaciones (y sus
  subs) y las retiene a nombre de `owner` desde la llamada; `texture` es síncrona. Si
  `release(owner)` llega antes de que la meta esté cargada, esa petición no retiene nada (T5).
- **Dueños (provisional):** cada `ActorView` es dueño de lo suyo (cuerpo o capas de montura, jinete y
  accesorios) y lo suelta al destruirse. Al reconstruir la escena se crean las vistas nuevas (que
  retienen) antes de soltar las viejas, para no descargar lo compartido: `WorldView` destruye los
  contenedores de la capa vieja enseguida y suelta sus dueños cuando la capa nueva termina su carga
  inicial (`ActorLayer.ready()`); una escena sin mapa sigue reteniendo lo de la anterior. Un
  `actor.changed` con otra apariencia hace lo mismo con la vista del actor. Lo que no retiene nadie va a
  una caché LRU de `DEFAULT_SPRITE_CACHE_BYTES` (128 MiB) y se descarga por antigüedad; las metas sin
  páginas retenidas, a una LRU de `SPRITE_META_CACHE_COUNT` (64).
- **Animaciones que se cargan:** al crear la vista, `static` y la animación del modelo en las 8
  direcciones (más `_Back`/`_Front` de la montura y el jinete). `ActorView.setAnim` (un `actor.changed`
  con otra `anim`) sube las páginas de la nueva y sigue dibujando la anterior hasta que están (T6); el
  sprint 14 decide si `walk` y `run` van en la carga inicial.
- Medido el 12-oct-2026 sobre `assets-out/` (bytes RGBA de las páginas): mediana de un sprite 1,3 MiB
  (Feca 3,3; Bouftou 1,3), percentil 90 14,8 MiB; 59 sprites de más de 64 MiB (el mayor, `33286`, 704
  MiB en 12 páginas). Por animación, `static` de `33286` sube 3 páginas (192 MiB) para 0,4 MiB de
  texturas, `2684` 2 (124 MiB) y `33180` 1 (64 MiB). Reempaquetar los atlas de sprites por animación
  (páginas de 2.048 llenadas de una en una, en orden de animación) queda en `docs/backlog.md` (sprint 19,
  con la medida de 8 héroes).
- Medido en T6 (WebGL real): los 8 actores de `actors-showcase.jsonl` retienen 20,5 MiB en 14 páginas;
  40 actores sintéticos en el mapa 10000, 31 MiB en 17 (41 MiB con mipmaps). En la app, 75 fps con 40
  actores animados, igual que la app vacía (monitor de 75 Hz).

### 15.7 Seguidores y grupos

- `aroundCell(map, cell, dir, childIndex) = cell + delta[(AROUND_BASE[childIndex % 8] + dir) % 8]` con
  `AROUND_BASE = [2, 6, 4, 0, 3, 5, 1, 7]` y `delta = directionDeltas(w)`; si la celda no existe, no es
  activa, salta de borde o tiene `movement == 0`, la del padre.
- `followerCells`: `linkedTo: "actor"` respecto a la celda y dirección del actor; `"previous"`
  respecto a la celda del anterior y `LINKED_SPRITE_DIR` (el primero, respecto al actor).
- Grupo de monstruos: se dibuja el líder (`look` del primer miembro). Con `viewAllMonstersInGroup`, los
  `followers` de `role: "groupMember"` también, enlazados al líder; sin la opción no se crean.
- Al cambiar el padre de celda o dirección (`actor.changed`), se recalculan las celdas de sus enlazados.

### 15.8 Profundidad

- Un `DepthSlots` por escena. Cada `ActorView` (actor, seguidor o miembro) pide su `k` en su celda al
  crearse y lo suelta al destruirse o al cambiar de celda; `zIndex = spriteZIndex(cell, k)`.
- `showSession` y `map.replaced` crean las vistas en orden de `addedSeq` (cada actor seguido de sus
  enlazados en su orden), así el que llegó antes queda detrás. Un `actor.changed` con otro `addedSeq`
  (re-creación `~`) suelta y vuelve a pedir su hueco.

### 15.9 Etiquetas

- Capa `overlay` (sin máscara, decisión 12-12; T8 la revisa con capturas del Flash). Texto centrado en
  la `x` del actor, con la base a `yMin * scaleY / 100 - 10` px sobre su posición; `yMin` es el de
  `boundsPx` de la animación del cuerpo o, montado, el menor de `_Back`, `_Front` (sin contar una capa
  vacía, `[0, 0, 0, 0]`) y la cabeza del jinete en su anclaje. Corrección de T6: el borrador usaba
  solo `_Front`, que en `static` está vacío. 12 px, contorno negro de 2 px, color `label.color`.
- `title` en una línea encima de `lines`, en `LABEL_TITLE_COLOR`; `stars` (si está y es mayor que 0)
  como `+<n> %` en la línea del título. Las líneas de `lines`, en el orden dado.
- Visible solo mientras el puntero está sobre el actor; con `showAllNames`, siempre. Los seguidores
  muestran la etiqueta del padre (`hasParent`).

### 15.10 Interacción

- Área de clic de un actor: rectángulo `boundsPx` de la animación dibujada (cuerpo, o `_Front` y
  `_Back` unidos si va montado), en coordenadas de `gfx` (la escala y el espejo se aplican solos).
- Prioridad: actor sobre objeto interactivo sobre celda; entre actores, el de mayor `zIndex`. Fuera del
  rectángulo de la máscara no se elige nada (sección 9).
- `actorClick` con `actorId`, `cellId` (la del punto, como en `cellClick`) y el botón real; un clic en
  un seguidor o miembro extra emite el `actorId` del padre. `actorHover` cuando cambia el actor bajo el
  puntero, también al dejar de haberlo (sin `actorId`). `cellHover` sigue igual (sección 10): se emite
  al cambiar la celda bajo el puntero aunque haya un actor encima.
- Sobre un actor el cursor es `pointer` y el objeto interactivo que quede debajo no se resalta (el
  actor también gana en el hover, T6).

### 15.11 Marcador y avisos

- `load` en `null` (sin assets del gfx): silueta del gfx 10 (Feca) en su `static` de la dirección del
  actor, `tint 0x808080` y `alpha 0.5`, con aviso único por gfx. Sin `options.sprites`, no se dibujan
  actores.
- Símbolo `null` (no existe ni `static<suf>`): la capa no dibuja nada, sin aviso.

### 15.12 Eventos de animación

`onActorAnimEvent(cb)` recibe `{ actorId, anim, type: "end" | "sound", soundId? }` por cada `end` y
`sound` del cuerpo (o de `_Back`, `_Front` y el jinete si va montado) en el orden en que se ejecutan;
los seguidores no emiten. El sonido lo reproduce el sprint 30 y el `end` lo usa el sprint 18.

### 15.13 Destrucción

Un `ActorView` destruye solo sus contenedores y sprites (`destroy({ children: true })`, nunca
texturas) y suelta su dueño en la `SpriteLibrary`. `ActorLayer` se destruye con la escena; `destroy()`
del `WorldView` no toca la biblioteca de sprites.

### 15.14 Objetos de mapa compuestos (T9 y T10)

Los objetos animados de capa 1 o 2 cuyos frames horneados pesan más de 16 MiB (el 242: 969 frames,
1.350 MiB de texturas) se publican también en modo piezas en `tiles/composed/<id>/` (`SpriteMeta`
schema 2, `kind: "object"`, una animación `_root`) con índice `tiles/composed/index.json`
(`{ "objects": [<id>, ...] }`). `TileInfo` gana `composed?: true` para esos ids. `MapRenderer` dibuja un
objeto `composed` con un `PartsClip` de `_root` (dueño: la escena; `t` desde `mount`, como los `anim_*`;
`animate: false` en el frame 0) en lugar de sus frames horneados, que no se cargan. Su área de clic,
su `zIndex`, su espejo y su `GDF` no cambian (un `anim_child` sigue animado con `GDF`).

Implementación (T10, `MapRenderer.ts`):

- `preloadMap(map, tiles, owner, sprites)`: con `sprites`, espera `tiles.ready()`, quita los ids
  `composed` del `tiles.load("object", ...)` y pide `sprites.loadAnims("object", id, ["_root"], owner)`.
  Si la meta de uno falta (o no tiene `_root`), carga sus frames horneados y se dibuja horneado.
- `MapRendererOptions.sprites`: sin ella, todo horneado como en el sprint 12. Con ella, el objeto es un
  contenedor (posición, `zIndex`, rotación, escala y espejo de §5) con el `root` del `PartsClip` dentro;
  `Object2Entry.clip` lo guarda para `GDF`. El clip se arranca con `play("_root", 0)` y `tick(t)` lo pone
  al día con el mismo `t` que los `anim_*` (tick `n` = frame horneado `n + 1`).
- `GDF` en capa 2: `object2Frame` decide como para los horneados; si no queda animado (`anim_loop`),
  `play("_root", 0, { rootFrame: index - 1 })` y un `tick` al último `t`: la raíz queda parada y las
  subs siguen en fase.
- `AnimPlayer.advance` sobre una pista sin eventos (todas las de T9) salta en O(1) (`skipFrames`): el
  primer `tick` de un clip arrancado en `t = 0` cubre toda la sesión sin recorrer frame a frame.
- `animatedCount` cuenta los clips (con `animate`); `composedCount`, los objetos por piezas. La memoria
  de sus páginas sale en `SceneStats.spriteBytes`.

Formato fijado por T9 (12-oct-2026; etapa `pnpm pipeline tiles-composed`, `tools/pipeline/src/shapes/tiles-composed.ts`):

- **Índice:** 17 objetos: 242, 244, 245, 325, 591, 1542, 1937 a 1944, 1963, 2319 y 4810. Solo entran los
  que pasan la paridad con el horneado (frames primero, central y último por debajo del 1 % con
  pixelmatch 0,2, o firmados en `tools/pipeline/sprites/known-issues.json` como `object/<id>`) y cuyas
  páginas de piezas pesan menos que sus texturas horneadas. El 85 queda fuera: sus formas morph dan
  un ratio por frame y en piezas sube 240 MiB frente a 164 horneado.
- **Meta:** `gfxId = id`, `kind: "object"`, `mode: "parts"`, `anims` con la sola clave `_root` (el export
  `<id>` de su `o<n>.swf`, con los envoltorios colapsados como en los sprites), `dirs: {}`; `subs`,
  `parts`, `mats`, `cxs`, `places`, `poses` y `events` como en §15.4 y §15.5. Sin zonas, huecos ni
  anclajes. `special: true` en los nueve 1937 a 1963 (`clipAction` en su hijo animado): se reproduce la
  pista sin ejecutar el código, como los sprites (pregunta 13-6); la paridad sale 0,00 %.
- **Origen:** el (0,0) de `_root` es el (0,0) del símbolo, el mismo punto que el ancla de las texturas
  horneadas: el `PartsClip` va en la posición del sprite que sustituye y con las mismas
  transformaciones de §5 (rotación y escala de capa 1, espejo). Atlas `atlas-<n>.{webp,json}` con
  `meta.scale = "2"` y el ancla de cada pieza en su (0,0), como los sprites; `res` en las piezas
  ampliadas (§15.5).
- **Reproducción:** el tick `n` (`n = floor(t * 60 / 1000)`) es el frame horneado `n + 1`: la raíz es de
  un frame en 16 de los 17 (lo que se mueve es una sub con su cabeza lectora: 969 frames en el 242,
  646 en el 591, 120 en el 244) y de 20 y 250 frames en el 1943 y el 4810 (`anim_loop` sin hijo). Ningún
  evento en las pistas. Con `GDF` en capa 2, un `anim_loop` sin hijo (1943, 4810) para la raíz en
  `min(frame, frames) - 1` y sus subs siguen (en Flash, `gotoAndStop` no para los clips hijos); un
  `anim_child` no cambia.
- **Máscaras:** la etapa publica las piezas que solo son máscara (`clip`) con sus rellenos opacos y sin
  trazos (Flash enmascara con la forma; la del 1542 lleva un relleno al 4 % y trazos grises): el
  `PartsClip` las usa como máscara de alfa sin más.

Medido sobre los 17 del índice (bytes RGBA): texturas horneadas 2.152 MiB (2.372 MiB de las páginas de
2.048 que las contienen, lo que sube `TileLibrary`); páginas de piezas 188 MiB, un 8,7 % (el 242: 6,1
MiB frente a 1.350, un 0,45 %). En disco, 3,6 MiB de piezas frente a unos 85 MiB de su parte de las
páginas horneadas, que siguen publicadas (las usa el mundo sin `sprites`). Detalle en el informe del
sprint 13, T9.

### 15.15 Movimiento en pantalla (sprint 14, T5)

- `ActorMotion` (`actors/ActorMotion.ts`, puro): con `{ cells, timeline, mode, startedAt }` y un retardo
  opcional, `sample(nowMs)` da posición (`positionAt`), dirección (`dirAt`), animación (`walk`/`run` o
  `static` al terminar), celda de profundidad (`depthAt` de cada paso: sube al **empezar** si la celda del
  paso es mayor y al **terminar** si es menor) y celda lógica.
- `WorldViewOptions.now` es el reloj de la sesión (el de `ActorMovement.startedAt`; por defecto `Date.now`).
  `ActorLayer` lo consulta en cada `tick` y al construir una vista: una escena reconstruida a mitad de
  movimiento dibuja al actor donde `positionAt` dice, no en el origen ni en el destino.
- `actor.moved` (`ActorLayer.move`): arranca el movimiento del actor; sus seguidores y miembros de grupo
  calculan su camino con `findPath` (4 direcciones, sin bloqueadores) hasta `followerCells` del destino y
  salen 200 ms después (400 ms si estaban en la celda de origen del padre), con el modo del padre. Al
  reconstruir la escena con un movimiento aún en curso parten de `followerCells` del origen. Un
  movimiento terminado hace más de `duración + 3 s` no se recrea.
- `actor.anim` (`ActorLayer.setForcedAnim`): la animación se mantiene hasta `until` y vuelve a `static`.
- `WorldView.flashCells(celdas, "trigger")`: en la capa `select`, rombo blanco al 50 % con borde blanco de
  2 px que se desvanece en 1500 ms (`map/flash.ts`).


## 16. Pelea (sprint 18)

Contrato en `docs/fight-ui.md`: `WorldModel.fight` y los diffs `fight.model` y `fight.fx` (§4), marcas de
celdas con `setHighlights` y sus claves (§3), cursor de pelea (`setCursor`), secuenciador de efectos
(`fx`, §5), modo Criaturas (§8) y el evento `dragDrop` de la colocación (§2). Constantes de pintado en
`src/fight/constants.ts`; el render (`Highlights`, `TeamMarks`, `Points`, `FxSequencer`, `SpellFxPlayer`,
`Creatures`) vive en `src/fight/` (T4).

## 17. Superposiciones de Demonis (sprint 29, T8)

Barras de borde (`YEM`) y logo de archimonstruo (`YAM`). Contrato en `docs/CONTRACTS.md` C7,
«Ampliaciones (sprint 29, T8)»; decisiones en `docs/decisions.md` (sprint 29, preguntas 7 a 9).

| Pieza | Fichero |
|---|---|
| `WorldModel.edges`, `WorldModel.markers`, diffs `overlay.edges` y `overlay.markers` | `packages/game-core/src/world/types.ts`, `selectors/world.ts` (de `selectEdgeOverlay` y `selectArchimonsterMarkers`, T3) |
| `EdgeOverlay` (franjas y soles, clic y hover) | `src/overlays/edges.ts` |
| `ArchimonsterMarkers` (logo sobre la cabeza) | `src/overlays/archimonster.ts` |

- **Capa:** dos contenedores al fondo de `overlay` (índices 0 y 1): encima de los actores, debajo de
  nombres, burbujas, números y marcas de pelea. Se crean con cada escena y se pueblan desde el estado
  guardado en la vista (como la pelea).
- **Franjas:** una por borde con salida, de `EDGE_STRIP = 24` unidades dentro del rectángulo de la
  máscara (izquierda `x ∈ [0, 24]`, derecha `x ∈ [w - 24, w]`, arriba y abajo igual en `y`), color
  `edgeColor` (la app pasa `--c-accent-soft`; por defecto `0xf29d38`) con alfa 0,25 y 0,45 con el
  puntero sobre la franja o uno de sus soles.
- **Soles:** las celdas trigger del `YEM` (`isTrigger`) ya pintan el suyo y no se repintan; si ninguna
  celda de ese borde es trigger, un sol de `EDGE_SUN = 28` unidades (achatado a la mitad) dibujado con
  `Graphics` en la celda central del borde. Todos reciben el clic (elipse de 16 x 9 unidades).
- **Clic:** `edgeClick { dir }` gana a actores, objetos y celdas: ese clic no emite `cellClick`. En el
  hover también gana (cursor `pointer`, sin hover de actor ni de objeto). `WorldHost` lo convierte en
  `session.do({ type: "edgeGo", dir })`.
- **Logo:** `archimonsterUrl` (`demonis/archimonstre.webp`, 73 x 96 px) se carga una vez por vista al
  primer `markers` no vacío; sprite de `MARKER_HEIGHT = 32` unidades con el pie `MARKER_GAP = 2` sobre
  la base de la etiqueta del actor (`ActorLayer.headOf`), recolocado en cada fotograma después de los
  actores (sigue al grupo al caminar).
- **Ciclo de vida:** `showSession` toma `edges` y `markers` del modelo; `map.replaced` los vacía (los
  del mapa nuevo llegan con su `YEM` y su `YAM`); `fight.model` al entrar en pelea los vacía y, mientras
  dura, todo queda oculto y sin clic. Un `YEM` tardío de otro mapa lo descarta el reducer (T3) y no
  produce diff.

## 18. Mapas modernos de Demonis (sprint 29, T13)

El loader del pack 1.8.102 sustituye `MapHandler.prototype.build` (`_global.DemonisModernTerrain`,
offset `0x31ad33` de `loader.swf`) y dibuja 152 mapas (Frigost: 20600 a 20698, 31368 a 31432,
32000 a 32011) con suelos, objetos y primer plano propios de cada mapa, servidos desde los bancos
`clips/gfx/modern-packs/<id>.dmp`. La etapa `demonis-modern-terrain` los publica como una
biblioteca por mapa (`assets-out/demonis/modern-terrain/<id>/`, formato de `tiles/`) y
`createModernDecorSource` (`@dc/assets-runtime`) los sirve. Contrato en `docs/CONTRACTS.md` C7,
«Ampliaciones (sprint 29, T13)».

| Pieza | Fichero |
|---|---|
| `admitModernDecor`, `modernDecorGroundLevel` | `packages/game-core/src/rules/modernDecor.ts` |
| `createModernDecorSource`, `ModernDecor`, `MODERN_FOREGROUND_OBJECT`, `MODERN_SUN_OBJECT` | `packages/assets-runtime/src/modernDecor.ts` |
| `withModernDecor`, `modernMaskBounds`, `preloadModernDecor` | `src/map/modern.ts` |
| Soles y primer plano (`buildModern`), máscara | `src/map/MapRenderer.ts` |
| Encuadre (`boundsFrame`, `Camera.setMaskBounds`) | `src/camera.ts` |

- **Admisión** (`DemonisModernTerrain.admit`, `0x31a8ff`): el mapa está en el índice, mide 15x21,
  tiene 595 celdas y en cada una `layerGroundNum == graphics[i][0]`, `layerObject1Num == 0` y
  `layerObject2Num == graphics[i][1]` (`graphics` está en `map.json`). Si no, o si
  `WorldViewOptions.modernDecor` falta, el mapa va con la biblioteca global como siempre. No es la
  condición del servidor (`rules/modernTerrain.ts`, 1.685 mapas): el loader solo trae 152.
- **Piezas:** suelos y objetos salen de `ModernDecor.tiles` con las reglas de §5 (los SWF del banco
  son de un frame; todo es `static`). El mapa se dibuja sin fondo (`backgroundNum = 0`) y con
  `groundLevel = 7 + floor * 27 / 860` en las celdas de `floors` (`withModernDecor`, que también
  usan actores, picking y superposiciones).
- **Soles** (`0x05a0`): el objeto 1030 de la biblioteca global en cada celda de `suns`, en
  `object2` con `zIndex = Z_MODERN_SUN + i` (100000 + i), encima de objetos y actores. `suns` es el
  de `DemonisFrigostRecette` si lo trae; si no, el del bloque de contexto (`DemonisModernContext1887`).
- **Primer plano** (`0x069b`, `0x085b`): el objeto `0` de la biblioteca del mapa en `(0, 0)` de
  `object2` con `zIndex = Z_MODERN_FOREGROUND` (1000000). El Flash lo oculta en modo táctico, y
  este cliente también desde el sprint 34 (§20).
- **Máscara y encuadre** (`DemonisModernRecette`, bloque 3617): la máscara es `bounds(map)` (de
  `(-26.5, -80)`-`(768.5, 553.5)` ampliado con cada celda activa a `x ± 26.5`, `y - 80`, `y + 13.5`)
  y la cámara la encuadra con `zoom = min(432 / alto, 742 / ancho, 1)`, centrada (`boundsFrame`). En
  un 15x21 llano: 795 x 633,5 a zoom 0,682.
- **Barras de borde (T8):** las franjas siguen; los soles del mapa son los de `suns` (reciben el clic
  de su borde) y la vista no dibuja ninguno propio, porque el Flash quita esa capa en estos mapas
  (`DemonisModernRecette.markersWrapper`).
- **Memoria:** cada mapa tiene su `TileLibrary` sin caché propia (`cacheBudgetBytes: 0`): sus
  páginas se descargan al soltar la escena. 20605 sube 17 páginas (unos 208 MB RGBA).
- **Fuera:** el decorado de los márgenes con los mapas vecinos (`clips/gfx/modern-context/`,
  `DemonisModernContext`) está en `docs/backlog.md`.

## 19. Ciclo día/noche (sprint 30, T8)

Regla del Flash (`dofus.managers.NightManager`) y tabla en `docs/daynight.md`; contrato en
`docs/CONTRACTS.md`, C7, «Ampliaciones (sprint 30, T8)».

- `src/daylight/`: `NIGHT_SEQUENCE` (lang `timezones` v1141, `T.tz`), `daylightAt(serverMs)`,
  `daylightFor({ serverMs, outdoor, enabled })`, `daylightMatrix(tint)` y `sameDaylight`. Puras.
- `WorldView.setDaylight(tint)`: `ColorMatrixFilter` en `masked` (mapa, actores, rejilla y marcas),
  nunca en `overlay`. Se reaplica sola tras reconstruir la escena; la neutra quita el filtro (sin
  pasada de render de día ni en interiores).
- Quién decide exterior, ajuste y hora: la app (`useDaylight`), con `serverNow` de `game-core`.

## 20. Modo táctico (sprint 34, T1 y T2)

Regla del Flash: `ank/battlefield/MapHandler.as:514-597` (`tacticMode`, `tacticModeRefreshCell`),
`datacenter/Cell.as:173-213` (`turnTactic`), `dofus/Constants.as:354-399` (`getTacticGfx`,
`getTacticLayerObject2`) y `Battlefield.as:140-158` (`activateTacticMode`).

| Pieza | Fichero |
|---|---|
| `tacticCells`, `restoreTacticCells`, `tacticGfx`, `tacticObject2`, `tacticBackground`, `tacticSkipsCell` y constantes | `src/tactic/tactic.ts` (puras, exportadas) |
| `MapRenderer.setTactic(scene \| null)`, `tacticDrawn()` | `src/map/MapRenderer.ts` |
| `WorldView.setTacticMode(on, colorful)`, `WorldViewOptions.subareaOf`, `WorldViewDebug.tactic()` | `src/WorldView.ts`, `src/types.ts` |
| `mapSubarea(lang, mapId)` (lang `maps`, `MA.m[mapId].sa`) | `@dc/game-core`, `selectors/hud.ts` |

- **Transformación** (`tacticCells(map, subarea, colorful)`): toda celda activa y sin objeto 2 4561 o
  4562 pasa por `turnTactic`: suelo 0, pendiente 1, rotación del objeto 1 a 0 y objeto 1 = baldosa:
  sin línea de visión, `getTacticGfx(subárea, 0)`; `movement` 0 o 1, 10002 (símbolo vacío: la celda
  queda sin baldosa); si no, `getTacticGfx(subárea, 1)` o `(subárea, 3)` en damero
  (`|x| % 2 == |y| % 2` con `cellToXY`, el `getCaseCoordonnee` del Flash). Objeto 2, salvo si vale 25:
  sin línea de visión, `getTacticLayerObject2(subárea)`; trigger (1030, 1029 o 4088 en el objeto 1 o 2
  antes del cambio), 1030; si no, 0. El espejo, la altura, el movimiento y la línea de visión no cambian.
  Devuelve las celdas (las que no cambian son las mismas referencias) y una copia por celda cambiada.
- **Ids:** con «ColorfulTactic», `Number("1" + subárea a 3 cifras + tipo)` y `Number("20" + subárea a 3
  cifras)`; sin ella, `1666<tipo>` y 0. Subárea desconocida: los ids sin color (decisión provisional).
- **Salida** (`restoreTacticCells`): las celdas con copia recuperan suelo, pendiente, rotación y
  objeto 1, y el objeto 2 salvo si ahora vale 25; lo demás se queda como esté. La copia es propia del
  modo (no la `originalsCellsBackup` del Flash, compartida con los cambios del servidor): una celda que
  cambió el servidor vuelve al estado que tenía al entrar.
- **Render** (`MapRenderer.setTactic`): sin reconstruir la escena, oculta el fondo, la rejilla, el
  primer plano y los soles de un mapa moderno, y el suelo y los objetos 1 y 2 de las celdas cambiadas;
  pinta un rectángulo de `TACTIC_BACKGROUND_COLOR` al principio de `ground` (el fondo 631 no existe en
  las bibliotecas de suelos del retrocliente: el Flash no dibuja nada) y las baldosas con las reglas de
  §5 (objeto 1 en `object1`, objeto 2 en `object2` con `object2ZIndex`). Las baldosas salen de la
  biblioteca global, también en un mapa moderno. Un objeto 1 sin entrada en `tiles.json` (85 subáreas no
  tienen las suyas con color) se pinta como rombo de `TACTIC_FALLBACK_COLORS` según el tipo; un objeto 2
  sin entrada (313 subáreas) no se pinta. Actores, marcas de pelea, efectos y textos no se tocan y siguen
  encima. El objeto 2 original de una celda cambiada no recibe clic ni hover. `setTactic(null)` destruye
  lo pintado y devuelve la visibilidad de antes.
- **Vista** (`setTacticMode(on, colorful)`): aplica sobre la escena actual tras cargar las baldosas con el
  dueño de la escena (`sceneReady` las espera) y sobre cada escena que se construya después mientras haya
  pelea. La vista lo apaga sola con `fight.model` a `null`, con un `showSession` sin pelea y al
  construir una escena sin pelea (un `map.replaced` al acabar la pelea no trae `fight.model`). Quien la
  llama (el botón y el atajo de T3) lo pide en pelea; el Flash guarda el modo en `Game.isTacticMode` y
  lo reactiva al entrar en cada pelea (`aks/Game.as:165-168, 320-323`).

