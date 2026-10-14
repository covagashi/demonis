# Sprint 12: renderer del mundo (capas, fondo, máscara, profundidad, cámara y picking)

| Campo | Valor |
|---|---|
| Ejecutor principal | OPUS (renderer del mundo: un error de capas, origen o profundidad se propaga a actores, movimiento, pelea y Héroes) |
| Revisión | OPUS final; SONNET revisa T7 |
| Depende de | 07, 10 y 11 con informe `HECHO` (y 05, 06 por cadena) |
| Carril | Serie (primer sprint donde se juntan los carriles A y B) |
| Acerca al modo Héroes | Base: `WorldView.showSession(model)` reconstruye la escena de cualquier héroe desde su estado, sin pedir nada al servidor, y es lo que hace posible cambiar de héroe en una sola ventana |

## Objetivo

Al terminar, `@dc/world` dibuja con PixiJS v8 cualquier mapa de Demonis a partir de su
`WorldModel`: fondo pintado, suelos con pendiente, rotación y espejo, objetos de capa 1 y 2,
objetos interactivos con el frame que manda `GDF`, animaciones ambientales a 60 fps de línea de tiempo, la máscara
rectangular del mapa, una cámara con ajuste y zoom, y picking por celda que tiene en cuenta
alturas y pendientes. La app de escritorio muestra el mapa de la sesión activa. Se comprueba
con tests unitarios de la lógica, tests de componente del renderer y capturas Playwright
comparadas con capturas del cliente Flash de cinco mapas.

## Contexto mínimo

### Orden de pintado (R §5, VERIFICADO-CLIENTE `ank/battlefield/mc/ExternalContainer.as`, `MapHandler.as`)

| Capa Pixi (de abajo arriba) | Profundidad Flash | Contenido | Orden interno |
|---|---|---|---|
| `ground` | 200 | Fondo (`backgroundId`) a profundidad -1 y suelo por celda | fondo primero; suelos por id de celda creciente |
| `object1` | 300 | Objetos de capa 1 (decoración plana) | id de celda creciente |
| `grid` | 400 | Rejilla (blanca, alfa 30 %: `GRID_COLOR = 0xFFFFFF`, `GRID_ALPHA = 30`) | oculta por defecto |
| `zone` | 500 | Zonas (alcance, efectos; sprint 18) | vacía en este sprint |
| `select` | 600 | Selección de celdas (sprint 14 y 18) | vacía |
| `pointer` | 700 | Puntero de hechizo (sprint 18) | vacía |
| `object2` | 800 | Objetos de capa 2 **y** actores intercalados | `sortableChildren = true`, `zIndex = cell*100` objeto de capa 2, `cell*100 + 1` objeto externo, `cell*100 + 30 + k` actores (sprint 13) |
| `overlay` | 900+ | Nombres, burbujas, números (sprints 13 y 18) | sin orden por celda |

Reglas que se derivan: un objeto de capa 2 en la celda M tapa a un actor en la celda N si y solo
si `M > N`; en la misma celda el objeto queda detrás; capa 1 y suelo nunca tapan actores.

### Colocación de cada pieza (VERIFICADO-CLIENTE `MapHandler.as:150-160, 253-298, 305-354, 448-470`)

Todas las piezas se colocan con su (0,0) de Flash en `cellToScreen(cell, w, groundLevel)` (sprint 11),
que es el centro del rombo. Unidades del mundo = px de Flash (los atlas tienen `meta.scale = 2`).

| Pieza | Si existe | Frame | Transformación |
|---|---|---|---|
| Fondo | `backgroundId != 0` | 1 | su (0,0) en el (0,0) del contenedor del mapa (el centro de la celda 0); clave según `backgroundKeys(mapId, backgroundId)` (`backgrounds/index.json`) y, si no hay, el suelo `<id>` del atlas (README de `world`, «Fondos») |
| Suelo | `layerGroundNum != 0` y celda `active` | `groundSlope` si `groundSlope != 1`; si no, 1 (o variante) | si `groundSlope == 1 && layerGroundRot != 0`: `rotation = rot * 90°`; si `rot` es impar además `scale = (0.5185, 1.9286)`. Si `layerGroundFlip`: `scale.x *= -1` |
| Objeto 1 | `layerObject1Num != 0` | 1 (o variante) | rotación solo si `groundSlope == 1 && layerObject1Rot != 0`, con la misma escala 0.5185/1.9286 en impares; `layerObject1Flip` → `scale.x *= -1` |
| Objeto 2 | `layerObject2Num != 0` | el de `GDF` si hay; si no 1 (o variante) | `layerObject2Flip` → `scale.x = -1`; sin rotación |

- La composición escala-luego-rotación de Flash (`_xscale`, `_yscale`, `_rotation`) es la misma que
  aplica Pixi con `scale` y `rotation`; no hace falta matriz a mano.
- **Ancla:** la de cada textura del atlas (`texture.defaultAnchor`, que trae el `.json` de la página).
  Al cambiar la textura de un sprite se copia también su ancla: 1.786 texturas tienen un ancla distinta
  de la del frame 1 de su símbolo. `TileInfo.originPx` y `sizePx` son la caja del frame 1 (área de
  clic), no el ancla.
- **Índice de textura por clase** (tabla completa en `packages/world/README.md` §5): `stop_multi` de
  suelo = `groundSlope`; de capa 2 = frame de `GDF` (acotados a `frames`); `random_*` = variante;
  `anim_*` = animado. El frame de `GDF` es el `gotoAndStop` del Flash: fija el frame (y para la
  animación) en las clases sin hijo y no cambia nada en `random_child` y `anim_child` (corregido en
  T5, pregunta 9).
- Celdas `active = 0`: no se dibuja nada.
- Clases de símbolo del índice de tiles (`tiles/tiles.json`, A §3.2 y §3.4): `static` (1 textura),
  `random_variant` y `random_child` (N variantes: se elige `variantIndex(mapId, cellId, layer, N)`,
  hash determinista FNV-1a de 32 bits sobre la cadena `"<mapId>:<cellId>:<layer>"` módulo N),
  `stop_multi` (frames 1-based: pendientes en suelos, estados en objetos), `anim_loop` y
  `anim_child` (bucle a 60 fps, `frame = floor(tiempo_ms * 60 / 1000) % frames`), `procedural`
  (lista blanca; en este sprint se dibuja el frame 1 y se anota en el informe).
- Casos especiales de Demonis (`MapHandler.as:54-160, 370-419`): mapas `21000-21895`,
  `21900-21920`, `20694-20697` con `backgroundId != 0` usan el fondo de Frigost con ese id;
  `layerObject2Num ∈ {7536, 7558..7562}` no dibuja símbolo y crea un área de clic rectangular
  `x ∈ [-27, 27], y ∈ [-42, 7]`; mapa 20605 celda 239 objeto 7000 tampoco dibuja símbolo y lleva
  el área de clic poligonal de `MapHandler.as:405-419` (`MANUAL_HIT_POLYGON`; corregido en T5,
  pregunta 14). La carpeta `frigost_resources` no existe: no se dibuja cubierta.

### Máscara, encuadre y cámara (VERIFICADO-CLIENTE `ank/battlefield/mc/Container.as:68-180`)

- Máscara: rectángulo relleno desde (0,0) hasta `((w-1)*53, (h-1)*27)` en coordenadas del mapa
  (742x432 para 15x17). Todo lo que sale fuera se recorta.
- Pantalla de referencia del mapa: 742x432. Encuadre del cliente: si `w <= 15` o `h <= 17`, zoom
  100 % y centrado con desplazamiento `((742 - 53*(w-1))/2, (432 - 27*(h-1))/2)`; si el mapa es más
  grande en los dos ejes, zoom `742/(53*(w-1))` cuando `h > w`, o `432/(27*(h-1))` en otro caso, y
  el mismo centrado con el tamaño ya escalado (`center` tras `zoomMap`; corregido en T6, pregunta 18).
- Cámara del cliente nuevo: el lienzo ocupa el elemento padre; `fitScale = min(anchoPadre/742, altoPadre/432)`
  aplicado sobre el encuadre del cliente; `zoom ∈ [1, 3]` por encima de `fitScale` con la rueda
  (paso 1.1×, anclado en el cursor) y paneo con botón central o arrastre con `Espacio`, limitado a
  que el rectángulo de la máscara no deje huecos dentro del lienzo. `resolution = devicePixelRatio`,
  `autoDensity = true`.

### Picking por celda (VERIFICADO-CLIENTE `MapHandler.as:208-216`, `Constants.as:18`)

El cliente Flash pone un rombo de clic `i<groundSlope>` por celda activa con profundidad = id de
celda (el de id mayor queda encima). El polígono de la celda `c` es
`CELL_COORD[groundSlope]` desplazado a `cellToScreen(c, w, groundLevel)` (tabla en el sprint 11).
`pickCell(map, x, y)`: recorre las celdas activas de id mayor a menor y devuelve la primera cuyo
polígono contiene el punto (regla par-impar; los bordes cuentan como dentro); `null` si ninguna.
`pickCell` no aplica la máscara: `WorldView` solo elige celda dentro del rectángulo
`[0, (w-1)*53] x [0, (h-1)*27]` del mapa (las celdas de más de los mapas irregulares se dibujan
recortadas y no se eligen).

### Objetos interactivos y `GDF`

| Dirección | Formato | Ejemplo | Java |
|---|---|---|---|
| S→C | `GDF\|<cell>;<frame>;<interactive 0\|1>[\|<cell>;<frame>;<interactive>...]` | `GDF\|170;1;1\|230;1;1` | `SocketManager.java:1780-1797`, `GameMap.java:1662-1667` |
| S→C | puertas: `GDF\|<cell>;<1..4>[;0]` | `GDF\|294;2\|309;2` | `SocketManager.java:2829-2893`, `InteractiveDoor.java:178-201` |
| S→C | mapa sin objetos (el servidor no lo filtra) | `GDF` | `GameMap.java:1662-1667`, `SocketManager.java:365-370` |
| S→C | objetos de pelea, con `\|` final | `GDF\|294;1;0\|336;1;0\|` | `SocketManager.java:1795-1838` |

- Lectura del cliente (`dofus/aks/extend/GameIn.as:729-757`): por entrada, `frame` es el segundo
  campo (1-based, nunca menor que 1); si hay tercer campo, `interactive = (campo == "1")`, si no se
  conserva el anterior. Estados de recurso del servidor (`JobConstant.java:44-48`): 1 lleno,
  2 vaciándose, 3 vacío, 4 vacío (variante), 5 llenándose.
- Hover sobre un objeto de capa 2 interactivo (`ank/battlefield/mc/InteractiveObject.as:18-31`):
  transformación de color `multiplicador 0.6, desplazamiento +80` en R, G y B (en Pixi,
  `ColorMatrixFilter` con diagonal 0.6 y desplazamiento 80/255). Sin hover: identidad.
- El clic en un objeto interactivo emite `objectClick { cellId, gfxId }`; el clic en el resto,
  `cellClick { cellId }` con `pickCell`.

### Ampliaciones de contrato de este sprint

Cerradas en T1 (12-oct-2026). El código con las firmas está en el repositorio (las de T2, T3 y T4
como funciones que lanzan `pendiente de Tn`) y la semántica completa en `packages/world/README.md`;
si este resumen y el README discrepan, manda el README.

- **Ampliación de C3:** kind `map.objectFrames` con `{ entries: { cell: number; frame: number; interactive?: boolean }[] }` (`GDF`).
  `GDF` sin entradas da `entries: []`; las entradas vacías (el `|` final de pelea) se ignoran;
  `interactive = (tercer campo === "1")` y sin tercer campo la clave no aparece.
- **Ampliación de C4:** `MapHeader` gana `objectFrames: ReadonlyMap<number, number>` y
  `objectInteractive: ReadonlyMap<number, boolean>`, obligatorios en las dos variantes de `MapState`.
  Todo `GDM` corto los deja vacíos; el `GDM` completo conserva los de la cabecera; un `GDF` con
  `map === null` se ignora; si un `GDF` no cambia nada, el reducer devuelve el mismo `state`.
- **Ampliación de C5:** `cellPolygon(map, id)`, `pickCell(map, x, y)` y `PickMap` en
  `packages/game-core/src/rules/picking.ts` (`@dc/game-core/rules`).
- **Ampliación de C7:** el modelo vive en `packages/game-core/src/world/types.ts` (`game-core` no puede
  importar `world`) y `packages/world/src/types.ts` lo reexporta:
  ```ts
  export interface WorldMapModel {
    mapId: number; width: number; height: number; cellCount: number;
    backgroundId: number;
    cells: ReadonlyArray<CellData>;            // del sprint 11
    objectFrames: ReadonlyMap<number, number>;          // sin entrada = frame 1
    objectInteractive: ReadonlyMap<number, boolean>;    // sin entrada = bit layerObject2Interactive
  }
  export interface WorldModel { sessionId: SessionId; map: WorldMapModel | null; /* actores: sprint 13 */ }
  export type WorldDiff =
    | { kind: "map.replaced"; map: WorldMapModel | null }
    | { kind: "map.objectFrame"; cell: number; frame: number; interactive?: boolean };
  export function selectWorldModel(state: SessionState): WorldModel;           // game-core/src/selectors/world.ts
  export function diffWorld(prev: WorldModel, next: WorldModel): WorldDiff[];
  export interface WorldViewOptions { animate: boolean; showGrid: boolean; assets: TileLibrary }
  export interface WorldEvent { cellId: number | null; gfxId?: number; actorId?: number; button: 0 | 1 | 2; shift: boolean; ctrl: boolean; screen: { x: number; y: number }; world: { x: number; y: number } }
  ```
  `WorldView` añade `setGridVisible(on: boolean)`, `setZoom(z: number)` y `sceneReady(): Promise<void>`
  (la construcción de la escena es asíncrona por la carga de texturas); la fábrica es
  `createWorldView(options)`. Los eventos de C7 no cambian; `cellHover` se emite solo cuando cambia
  la celda bajo el cursor. Capas, `zIndex` y constantes en `packages/world/src/layers.ts`;
  `WorldLayers` (interno) en `types.ts`.
- **Ampliación de C6 (lectura, `@dc/assets-runtime`, `src/tileTypes.ts`):**
  ```ts
  export type TileLayer = "ground" | "object";
  export interface TileInfo { kind: "static"|"random_variant"|"random_child"|"stop_multi"|"anim_loop"|"anim_child"|"procedural"; frames: number; variants?: number; fps?: number; originPx: readonly [number, number]; sizePx: readonly [number, number]; isBackground?: boolean }
  export interface BackgroundTexture { key: string; texture: Texture; originPx: readonly [number, number]; sizePx: readonly [number, number] }
  export interface TileLibrary {
    ready(): Promise<void>;                                   // tiles.json, backgrounds/index.json y los .json de las páginas
    info(layer: TileLayer, id: number): TileInfo | undefined;
    load(layer: TileLayer, ids: Iterable<number>): Promise<void>;          // imágenes de página bajo demanda; nunca rechaza
    loadBackground(mapId: number, backgroundId: number): Promise<void>;
    texture(layer: TileLayer, id: number, frameOrVariant: number): Texture | undefined;  // 1-based, síncrona
    background(mapId: number, backgroundId: number): BackgroundTexture | undefined;
  }
  export function createTileLibrary(baseUrl: string, options?: { loader?: TileLoader; warn?: (m: string) => void }): TileLibrary;
  export function backgroundKeys(mapId: number, backgroundId: number): string[];
  ```
  Cambia respecto al borrador: `background` recibe el mapa (los fondos de Frigost dependen de él), y
  hay `load` y `loadBackground` porque `tiles.json` no dice en qué página está cada textura (461 ids
  reparten sus texturas entre dos páginas) y `texture` tiene que ser síncrona. En `tiles.json`,
  `random_child` y `anim_child` son `kind` + `child: true`.

## Entregables

| Ruta | Qué es |
|---|---|
| `packages/world/README.md` | Contrato de capas, unidades, orden y eventos (T1) |
| `packages/game-core/src/world/types.ts` | `WorldMapModel`, `WorldModel`, `WorldDiff` (T1) |
| `packages/world/src/types.ts` | Reexporta el modelo; `WorldEvent`, `WorldViewOptions`, `WorldView`, `WorldLayers` (T1) |
| `packages/world/src/layers.ts` | Orden de capas, `zIndex`, constantes de colocación, hover y Frigost (T1) |
| `packages/assets-runtime/src/tileTypes.ts` | `TileLibrary`, `TileInfo`, `TileLoader`, `BackgroundTexture` (T1) |
| `packages/protocol/src/packets/map.ts` | Parser `map.objectFrames` (`GDF`) |
| `packages/game-core/src/reducers/map.ts` | Reducción de `GDF` |
| `packages/game-core/src/selectors/world.ts` | `selectWorldModel`, `diffWorld` (parte de mapa) |
| `packages/game-core/src/rules/picking.ts` | `cellPolygon`, `pickCell` |
| `packages/world/src/variant.ts` | `variantIndex` (FNV-1a) |
| `packages/assets-runtime/src/tiles.ts` | `createTileLibrary` |
| `packages/world/src/map/MapRenderer.ts` | Escena del mapa por capas |
| `packages/world/src/camera.ts` | Encuadre, zoom y paneo |
| `packages/world/src/WorldView.ts` | Implementación de C7 (parte de mapa) |
| `apps/desktop/src/renderer/world/WorldHost.tsx` | Monta `WorldView` con la sesión activa |
| `apps/desktop/src/main/assetsPath.ts` | Protocolo `dca://` (T7) |
| `fixtures/scenarios/map-7411.jsonl`, `tools/bot/scripts/make-map-scenario.ts` | Escenario de réplica del mapa 7411 y su generador (T7) |
| `docs/visual-capture.md` | Guion para capturar referencias del cliente Flash |
| `fixtures/visual/flash/maps/{10000,6,4,7411,8954}.png` | Capturas de referencia (usuario) |
| `tools/world-review/compare.ts`, `fixtures/visual/known-diffs.json` | Comparación visual (revisión final: sustituye a `apps/desktop/e2e/visual/maps.spec.ts`, pregunta 27) |
| `sprints/reports/sprint-12.md` | Informe |

## Tareas

### T1: contrato del mundo y de capas (OPUS, el contrato lo consumen los sprints 13, 14, 18 y 19)

- **Lectura:** `docs/CONTRACTS.md` C4, C6, C7; este sprint, "Orden de pintado" y "Ampliaciones";
  `docs/research/04-reglas-cliente.md` §5.
- **Pasos:**
  1. Escribir `packages/world/src/types.ts` con las ampliaciones exactas de este sprint.
  2. `packages/world/README.md`: tabla de capas, unidad (px de Flash), regla de `zIndex`, cómo
     los sprints 13 y 18 añaden hijos a `object2`, `zone`, `select`, `pointer` y `overlay` sin
     tocar `MapRenderer` (método interno `layers()` que devuelve los contenedores).
  3. Decidir y anotar en el README la política de destrucción: `showSession` destruye la escena
     anterior (texturas compartidas no se destruyen; las gestiona `TileLibrary`).
- **Checks nombrados:** `pnpm check` en verde con los tipos nuevos; `dependency-cruiser` confirma
  que `world` no importa `@dc/protocol`.
- **Test primero:** no.
- **Hecho (12-oct-2026):** además de lo anterior, T1 deja las firmas de T2, T3 y T4 en código
  (`selectors/world.ts`, `rules/picking.ts`, `world/src/variant.ts`, `assets-runtime/src/tiles.ts`,
  funciones que lanzan `pendiente de Tn`) y sus exportaciones en los `index.ts`, añade `pixi.js` a
  `@dc/assets-runtime` y quita las `references` de `packages/world/tsconfig.json` (con ellas `tsc`
  exige los `.d.ts` construidos de `game-core` y `assets-runtime`). Así T2, T3 y T4 tocan ficheros
  disjuntos y ninguno edita un `index.ts` ni el lockfile.

### T2: `GDF`, estado del mapa y selectores del mundo (DEVIN, parser y reducer con formato cerrado)

- **Lectura:** este sprint, "Objetos interactivos y `GDF`" y "Ampliaciones"; `packages/world/README.md`
  §1 y §4 (T1); `packages/game-core/src/world/types.ts` y `selectors/world.ts` (firmas de T1);
  `docs/CONTRACTS.md` C3 y C4.
- **Ficheros:** `packages/protocol/src/packets/map.ts` (y el registro si hace falta), sus tests;
  `packages/game-core/src/state/types.ts` (`MapHeader`), `reducers/map.ts`, `reduce.ts`,
  `selectors/world.ts` (cuerpo; la firma no cambia); tests de `game-core`, `reduce.test.ts` y el
  snapshot `bot-enter.test.ts.snap` (la cabecera gana dos `Map {}`, que el snapshot muestra como `[]`
  porque `toPlain` aplana los `Map`). No toca `index.ts` de
  `game-core` (T1 ya exporta `selectWorldModel` y `diffWorld`).
- **Pasos:**
  1. Parser `map.objectFrames` con comentario `// SocketManager.java:1783` y casos golden:
     `GDF|170;1;1|230;1;1`, `GDF|294;2|309;2`, `GDF|294;4;0|336;4;0`, `GDF` (lista vacía) y
     `GDF|294;1;0|336;1;0|` (pelea, `|` final). Entradas vacías se ignoran; `cell` no entero o
     negativo, `frame < 1` o no numérico, o menos de dos campos, producen `malformed`.
  2. Reducer (README §4, «Ampliación de C4»): `MapHeader` gana `objectFrames` y `objectInteractive`;
     todo `GDM` corto los vacía; el completo los conserva; `GDF` guarda frames e interactividad por
     celda; un `GDF` sin tercer campo no cambia la interactividad previa; con `map === null` o fuera
     de `entering`/`world` se ignora; si nada cambia, mismo `state`.
  3. `selectWorldModel(state)` devuelve `{ sessionId, map }` con referencias estables si nada cambió
     (misma identidad de objeto, para no reconstruir la escena) y reutiliza `cells`, `objectFrames`
     y `objectInteractive` del estado.
  4. `diffWorld(prev, next)`: `map.replaced` si cambia la sesión, si uno de los dos `map` es `null`
     y el otro no, o si cambian `mapId` o la referencia de `cells`; si no, un `map.objectFrame` por
     celda cuyo frame o interactividad **efectivos** cambian (README §4), en orden de id creciente.
- **Checks nombrados:** `parses GDF with interactive flag`, `parses GDF doors without flag`,
  `parses GDF without entries and with trailing separator`,
  `GDF keeps previous interactive when flag missing`, `GDF before the full map survives GDM full`,
  `GDM short clears object frames`, `selectWorldModel is referentially stable`,
  `diffWorld emits objectFrame per changed cell`, `diffWorld emits map.replaced on new map`.
- **Test primero:** no.

### T3: picking por celda y variantes deterministas (DEVIN, geometría pura con casos numéricos)

- **Lectura:** este sprint, "Picking por celda" y "Colocación"; `packages/world/README.md` §6 y §9;
  sprint 11, tabla `CELL_COORD` y tabla de casos de `cellToScreen`; `fixtures/maps/6.json` y
  `fixtures/maps/4.json` (con `packages/game-core/test/rules/mapFixtures.ts`).
- **Ficheros:** cuerpos de `packages/game-core/src/rules/picking.ts` y `packages/world/src/variant.ts`
  (firmas de T1, no cambian); `packages/game-core/test/rules/picking.test.ts`,
  `packages/world/test/variant.test.ts`. No toca ningún `index.ts`.
- **Pasos:**
  1. Tests primero. `cellPolygon(map, id)` devuelve los 4 vértices absolutos. Casos: mapa 10000
     celda 250 → `[(159,229.5),(185.5,216),(212,229.5),(185.5,243)]`; mapa 4 celda 407
     (level 8, slope 10) → base (53,358) más `CELL_COORD[10]` = `[(26.5,338),(53,344.5),(79.5,358),(53,351.5)]`.
  2. `pickCell`: el centro de cada celda activa del mapa 10000 devuelve esa celda (479 casos);
     el punto (185.5, 229.5) da 250; el punto (-30, -30) da `null`; en el mapa 4 una celda inactiva
     nunca se devuelve; en el mapa 6 el centro desplazado de la celda 197 (level 8, (450.5,155.5))
     devuelve 197, y el punto (450.5,175.5), donde estaría su centro a nivel 7, **no** devuelve 197.
  3. `variantIndex(mapId, cellId, layer, n)` con `layer` en `"ground" | "object1" | "object2"`:
     FNV-1a 32 bits sobre UTF-8 de `"<mapId>:<cellId>:<layer>"`, resultado `(hash >>> 0) % n + 1`;
     `RangeError` si `n` no es entero `>= 1`. Casos congelados en el README §6 (por ejemplo
     `"10000:250:ground"` = 3061184110, con `n = 3` da 2; los vectores `""` y `"a"`): misma entrada
     da siempre el mismo valor; distribución en las 10.000 entradas del README con `n = 3` dentro de
     ±5 % por variante (`[3320, 3333, 3347]`).
- **Checks nombrados:** `cellPolygon: flat and slope 10 cases`, `pickCell: every active center of map 10000`,
  `pickCell: outside returns null`, `pickCell: inactive cells never picked`,
  `pickCell: respects ground level`, `variantIndex: deterministic`, `variantIndex: uniform within 5%`.
- **Test primero:** sí.

### T4: biblioteca de tiles en `@dc/assets-runtime` (DEVIN, carga de datos con formato cerrado y tests sin GPU)

- **Lectura:** `packages/world/README.md` §8 (formatos reales medidos, traducción de `TileInfo`,
  carga y fondos); `packages/assets-runtime/src/tileTypes.ts` y `tiles.ts` (firmas de T1);
  `docs/CONTRACTS.md` C6; informe `sprints/reports/sprint-07.md` (desviaciones 8 y 11); este sprint,
  "Ampliación de C6".
- **Ficheros:** cuerpo de `packages/assets-runtime/src/tiles.ts` (y módulos nuevos que necesite bajo
  `src/`); `packages/assets-runtime/test/tiles.test.ts` y `test/fixtures/`. `pixi.js` ya es
  dependencia del paquete (T1). No toca `index.ts` ni el lockfile.
- **Pasos:**
  1. Implementar `createTileLibrary(baseUrl, options)` sobre `Assets` y `Spritesheet` de Pixi v8
     (spritesheets con `meta.scale = "2"`) detrás de un `TileLoader` inyectable. `ready()` lee
     `tiles/tiles.json`, `backgrounds/index.json` y los `.json` de todas las páginas de `atlases` y
     construye el índice textura → página (`tiles.json` no lo trae). Carga perezosa de imágenes:
     la imagen de una página se pide la primera vez que `load` necesita una textura suya, una sola
     vez en la vida de la biblioteca aunque haya llamadas concurrentes.
  2. `info` traduce `kind` + `child` a `TileKind` y da `frames = tex.length`. `texture(layer, id, n)`
     acepta frame o variante 1-based, es síncrona y devuelve `undefined` sin aviso si la página no
     está cargada; con aviso una sola vez por capa e id si el id no existe, si es `isBackground` o si
     `n` está fuera de `1..frames`.
  3. `backgroundKeys(mapId, backgroundId)` y `background(mapId, backgroundId)` con la regla del README
     §8 «Fondos» (Frigost por rangos de mapa; `ground/<id>` para los de biblioteca que chocan; si no
     hay entrada en el índice, el suelo `<id>` del atlas con `key = "tile/<id>"`).
  4. Tests con un `assets-out` de muestra (fixture pequeño en `packages/assets-runtime/test/fixtures/`):
     al menos 3 suelos (uno `stop_multi` cuyas texturas estén en dos páginas, uno `random_variant`,
     uno `isBackground`), 3 objetos (uno con `child: true` en `anim_loop`), 2 páginas de atlas y un
     `backgrounds/index.json` con `"<id>"` de Frigost, `"ground/<id>"` y uno de biblioteca. Sin
     WebGL: un `TileLoader` falso registra qué URL se piden y devuelve objetos con forma de textura.
- **Checks nombrados:** `tiles: info returns kind and frames`, `tiles: lazy loads one atlas per first use`,
  `tiles: frame out of range warns once`, `tiles: background prefers backgrounds folder`,
  `tiles: frigost maps use frigost backgrounds` (los cinco casos de `backgroundKeys` del README §8).
- **Test primero:** no.

### T5: escena del mapa en Pixi (OPUS, criterio visual y reglas de capas que heredan todos los sprints de mundo)

- **Lectura:** este sprint completo; `packages/world/README.md` (T1); `docs/research/04-reglas-cliente.md` §1.4 y §5.
- **Pasos:**
  1. `MapRenderer.build(model, tiles)`: crea los contenedores de la tabla de capas y coloca fondo,
     suelos, objetos 1 y objetos 2 con las transformaciones de "Colocación". Los sprites usan como
     ancla la de su textura (`texture.defaultAnchor`) y la vuelven a copiar al cambiar de textura;
     `TileInfo.originPx` y `sizePx` solo dan el área de clic (README §5 y §10).
  2. `object2` con `sortableChildren` y `zIndex = cell*100`; el resto de capas sin ordenación
     (se insertan por id creciente).
  3. Máscara: un `Graphics` rectangular `(0,0)-((w-1)*53,(h-1)*27)` asignado a `mask` del
     contenedor del mapa.
  4. Animaciones: un único `Ticker` del `WorldView`; los objetos `anim_loop`/`anim_child` avanzan
     con `floor(t*60/1000) % frames`. Con `options.animate = false` todo queda en el frame 1
     (necesario para las capturas).
  5. `apply({ kind: "map.objectFrame" })` cambia la textura del objeto de capa 2 de esa celda sin
     reconstruir nada; si `interactive` pasa a `false`, se quita el hover.
  6. Hover y clic de objetos interactivos con el filtro de color del contexto; área de clic de la
     textura (rectángulo de `sizePx`) salvo los casos especiales de Frigost.
  7. Rendimiento: el mapa 10000 se construye en menos de 50 ms con las texturas ya cargadas y la
     escena mantiene 60 fps con 15 objetos animados (medido con el panel de rendimiento de Pixi
     en la app de escritorio, salida en el informe).
- **Hecho (12-oct-2026, `s12_t56`):** `src/map/MapRenderer.ts`, `src/map/placement.ts` (reglas sin
  Pixi) y `src/WorldView.ts`; los 5 checks y 3 más en `test/MapRenderer.test.ts` (árbol de
  contenedores sin renderizar, `TileLibrary` falsa y mapas de `fixtures/maps/`). Verificación con
  WebGL real en el arnés `tools/world-review` (capturas de 8 mapas en
  `assets-out/_build/review/sprint-12/`, README §14): el mapa 10000 se construye en unos 1,5 ms con
  las texturas cargadas. Los 60 fps con 15 objetos animados no se pueden medir sin ventana (el
  Chromium sin ventana da 57 fps hasta con el mapa estático; 55 fps con 16 animados en una GTX 1050
  Ti): la medida en la app pasa a T7. Correcciones de contrato: preguntas 9, 14 y 16 a 23.
- **Checks nombrados:** `MapRenderer: layer order matches table` (test de componente con
  `@pixi/node` o `OffscreenCanvas` si el entorno lo permite; si no, test sobre el árbol de
  contenedores sin renderizar), `MapRenderer: zIndex of object2 is cell*100`,
  `MapRenderer: rotation and flip transforms` (mapa 6 celda 19 rotada 90° con escala 0.5185/1.9286),
  `MapRenderer: inactive cells draw nothing` (mapa 4), `MapRenderer: GDF changes texture only`.
- **Test primero:** no.

### T6: cámara, zoom y eventos de entrada (OPUS, interacción que define cómo se juega con ratón)

- **Lectura:** este sprint, "Máscara, encuadre y cámara" y "Picking"; `packages/world/README.md`.
- **Pasos:**
  1. `camera.ts`: encuadre del cliente Flash, `fitScale`, zoom con rueda anclado al cursor
     (`[1, 3]`), paneo limitado; doble clic central restablece.
  2. Conversión pantalla → mundo con la inversa de la matriz de la cámara; `pickCell` (T3) para
     `cellHover` y `cellClick`; prioridad de `objectClick` sobre `cellClick` cuando el puntero está
     sobre el área de un objeto interactivo.
  3. Botón derecho emite `cellClick` con `button: 2` (lo usará el menú contextual del sprint 14).
  4. Test unitario de `camera.ts` sin Pixi: fit en 1280x800 da escala `min(1280/742, 800/432) = 1.7251`;
     el punto de pantalla del centro de la celda 250 vuelve a dar la celda 250 con zoom 1, 1.5 y 3.
- **Hecho (12-oct-2026, `s12_t56`):** `src/camera.ts` (aritmética pura, test primero: 6 de 6 en
  rojo antes de implementar) y `src/input.ts` (`WorldInput`, sin DOM; `WorldView` le pasa los eventos
  del lienzo). Tests en `test/camera.test.ts` y `test/WorldView.test.ts` (entrada con la cámara real y
  el mismo `pick` de `WorldView`). Hover, `objectClick` con los dos botones y `cellClick` comprobados
  también en el navegador con el arnés (`7411-hover-zaap`, `4-hover-resource`).
- **Checks nombrados:** `camera: fit scale for 1280x800`, `camera: screen to cell roundtrip at 3 zooms`,
  `camera: pan is clamped to mask`, `WorldView emits cellHover only on change`.
- **Test primero:** sí (la parte aritmética de `camera.ts`).

### T7: integración en la app de escritorio y modo réplica (SONNET, pegamento visual con referencia clara)

- **Lectura:** `packages/world/README.md`; `docs/TESTING.md` (modo réplica); `apps/desktop/src/renderer/`
  tal como lo dejaron los sprints 03 y 04.
- **Pasos:**
  1. `WorldHost.tsx`: monta `WorldView` en un `div` que ocupa el área del juego; se suscribe a la
     sesión activa con el registro del renderer (`apps/desktop/src/renderer/session/`;
     `useActiveSession` no existe en `@dc/ui`) y llama a `showSession` o `apply(diffWorld(...))`.
  2. Estados visuales del área del juego: **vacío** (sin sesión: fondo `#000` y texto
     "Sin personaje conectado" centrado, 14 px), **cargando** (sesión sin `map`: rueda de carga de
     32 px centrada sobre `#000`), **error** (`map.error`: texto "No se pudo cargar el mapa <id>" y
     botón "Reintentar" que llama a la intención `requestMap`, que reenvía `GD`), **normal** (mapa).
  3. Atajo de desarrollo `Ctrl+G` alterna la rejilla.
  4. `pnpm dev -- --replay fixtures/scenarios/<x>.jsonl` muestra el mapa de la réplica.
- **Checks nombrados:** test de componente `WorldHost shows empty/loading/error states`
  (`apps/desktop/test/WorldHost.test.tsx`, con `react-dom/server`: el repo no tiene `jsdom`);
  `pnpm test:ui -- world-host` (Playwright) con captura aprobada de los 3 estados.
- **Test primero:** no.
- **Hecho (12-oct-2026, `s12_t7`):** además, protocolo `dca://` (`src/main/assetsPath.ts`), CSP con
  `worker-src 'self' blob:` y `connect-src 'self' dca:`, intención `requestMap` (C4), escenario
  `fixtures/scenarios/map-7411.jsonl` y su generador `tools/bot/scripts/make-map-scenario.ts`, panel
  de rendimiento con `DC_PERF=1` y la medida `world-perf`.
- **Criterio de rendimiento (revisión final, pregunta 24):** construcción del mapa 10000 en menos de
  50 ms con las texturas cargadas, y fps de la escena con 15 objetos animados de al menos el 95 % de
  los de la app vacía en la misma ventana (el valor absoluto lo limita el sistema).

### T8: comparación visual con el cliente Flash (OPUS, criterio de aceptación visual del renderer)

- **Lectura:** `docs/TESTING.md` (tests visuales); este sprint, "Máscara, encuadre y cámara";
  informe del sprint 01 (cómo arrancar el cliente Flash contra el oráculo).
- **Pasos:**
  1. Escribir `docs/visual-capture.md`: guion para el usuario. Arrancar el cliente Flash a través del
     oráculo, ventana sin escalar, ocultar la interfaz con el modo de captura del cliente si existe
     (si no, recortar), y para cada mapa (10000, 6, 4, 7411, 8954) `BATP <mapa> <celda caminable>`,
     esperar 5 s, capturar. Normalizar con ImageMagick:
     `magick in.png -crop <rect del área de mapa> -resize 1484x864! fixtures/visual/flash/maps/<id>.png`.
     Sin capturas, T8 queda `BLOQUEADO` y el sprint puede cerrar como `PARCIAL`.
  2. Comparación (revisión final, pregunta 27): `pnpm --filter @dc/world-review compare` dibuja los
     cinco mapas con `@dc/world` y la biblioteca real (WebGL, `animate: false`, lienzo de 1484x864, sin
     actores ni `GDF`) y compara con `pixelmatch` (`threshold 0.15`). Criterio inicial: como mucho 4 %
     de píxeles distintos por mapa; cada diferencia mayor se revisa a mano y se lista en
     `fixtures/visual/known-diffs.json` con motivo (máscaras rectangulares o `maxDiffRatio` con
     `reason`). Sustituye a `apps/desktop/e2e/visual/maps.spec.ts`: la app añade solo el `WorldHost`
     alrededor del mismo `WorldView`, y su lienzo depende de la ventana.
  3. Ocultar a los personajes del Flash (no hay actores en la réplica): o bien la captura se hace en
     un mapa sin nadie, o bien se enmascaran sus rectángulos en `known-diffs.json`.
- **Checks nombrados:** `pnpm --filter @dc/world-review compare` con 5 comparaciones bajo el umbral o
  listadas (código 0; 2 = faltan capturas).
- **Test primero:** no.
- **Estado (revisión final, 12-oct-2026):** `BLOQUEADO` por las capturas del usuario. Preparado:
  `docs/visual-capture.md` (mapas, celdas, recorte y normalización), `tools/world-review/compare.ts`
  (comprobado comparando el arnés consigo mismo) y `fixtures/visual/known-diffs.json` vacío.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| `layers: order matches the Flash depths 200..900`, `layers: object2 zIndex puts an object behind actors of its cell and in front of lower cells` | `packages/world/test/layers.test.ts` | Constantes de capas (T1) |
| `parses GDF with interactive flag`, `parses GDF doors without flag`, `parses GDF without entries and with trailing separator` | `packages/protocol/test/packets/map.test.ts` | Formato `GDF` |
| `selectWorldModel is referentially stable`, `diffWorld emits objectFrame per changed cell` | `packages/game-core/test/selectors/world.test.ts` | Selectores |
| `pickCell: every active center of map 10000`, `pickCell: respects ground level` | `packages/game-core/test/rules/picking.test.ts` | Picking |
| `variantIndex: deterministic` | `packages/world/test/variant.test.ts` | Variantes estables |
| `tiles: lazy loads one atlas per first use`, `tiles: frigost maps use frigost backgrounds` | `packages/assets-runtime/test/tiles.test.ts` | Carga y fondos |
| `MapRenderer: layer order matches table`, `MapRenderer: rotation and flip transforms` | `packages/world/test/MapRenderer.test.ts` | Escena |
| `camera: screen to cell roundtrip at 3 zooms` | `packages/world/test/camera.test.ts` | Cámara |
| `WorldHost shows empty/loading/error states` | `apps/desktop/test/WorldHost.test.tsx` | Estados de UI |
| `compare` (×5) | `tools/world-review/compare.ts` | Paridad visual (T8, pendiente de capturas) |

## Criterios de aceptación

```bash
pnpm check                              # verde
pnpm vitest run packages/world packages/game-core/test/rules/picking.test.ts packages/assets-runtime
pnpm test:ui -- world-host              # 3 capturas aprobadas
pnpm --filter @dc/world-review compare  # 5 mapas bajo umbral o en known-diffs.json con motivo
pnpm dev -- --replay fixtures/scenarios/map-7411.jsonl   # el zaap (celda 297) resalta al pasar el ratón
```

## Fuera de alcance

- Actores, nombres y su profundidad dentro de `object2` (sprint 13).
- Animar movimientos y el menú de habilidades de objetos (sprint 14).
- Zonas, selección y puntero de hechizo con contenido (sprint 18); `GDZ` y `GDC` (sprint 17 los
  parsea, sprint 18 los dibuja).
- Objetos en el suelo `GDO` (sprint 21) y objetos externos `layerObjectExternal` (sprint 24).
- Barras de borde de Demonis `YEM` (sprint 24).
- Ciclo día/noche (`outdoor`), música y ambiente (sprint 30).

## Trampas conocidas

- **El fondo comparte espacio de ids con los suelos** (`g1:1` mide 1000x631 px). No es un error
  que un "suelo" enorme tape el mapa si es el fondo; sí lo es si una textura horneada es mucho mayor
  que su `sizePx` (bake corrupto, test 9.4 del pipeline). Ante una mancha negra a pantalla completa,
  comparar el tamaño de la textura con `TileInfo.sizePx` antes de tocar el renderer.
- **Rotación 90/270 sin la escala 0.5185/1.9286** deja el rombo 2:1 deformado; la escala solo se
  aplica en rotaciones impares y solo a suelo y capa 1.
- **`stop_multi` de suelos son pendientes, no animaciones:** frame = `groundSlope`.
- **`GDF` llega antes que el mapa completo** cuando `GD` tarda: el reducer guarda los frames en la
  cabecera aunque aún no haya rejilla, y el `GDM` completo los conserva. Con `map === null` (antes del
  primer `GDM` corto) no hay mapa al que asociarlos y se ignora: el `GDF` completo llega tras `GI`.
- **Anclas distintas por frame:** dos texturas del mismo símbolo pueden tener ancla distinta; cambiar
  `sprite.texture` sin copiar `texture.defaultAnchor` desplaza el objeto al animarlo o con `GDF`.
- **Picking por id descendente:** recorrer de mayor a menor id es lo que hace que en celdas
  elevadas gane la de delante; recorrer al revés selecciona celdas tapadas.
- **Máscara en coordenadas del mapa, no de pantalla:** si se aplica después de la cámara, el
  zoom la deforma.
- **Variantes con `Math.random`:** prohibido; parpadean al reconstruir la escena al cambiar de héroe.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | Origen y tamaño de cada fondo | Resuelta (orquestador, 10-oct-2026) | El sprint 07 publica `backgrounds/index.json` = `{ "<id>": { "file", "originPx": [x, y], "sizePx": [w, h] } }` para los fondos de `g1/g2` y los de Frigost (incluidos `backgrounds/frigost/<id>`), en px de Flash |
| 2 | ¿Fondos de Frigost desde los PNG (743x434) o desde los SWF (1247x881)? (A §11.3) | Bajo | SWF, que es lo que carga el Flash |
| 3 | Objetos `stop_multi` cuyo frame contiene una animación hija (árbol que cae): ¿se reproduce? | Bajo | Frame estático; anotado en `docs/backlog.md` |
| 4 | Captura automática del Flash en lugar del guion manual | Bajo | Guion manual de T8 |
| 5 | El sprint pide 07, 10 y 11 en `HECHO`, y el 11 está `PARCIAL` | Bajo | El sprint 12 arranca igual: al 11 solo le faltan el e2e con servidor y la paridad de caminos contra capturas del Flash, que no usa el renderer (rejilla, celdas y `cellToScreen` están hechos y revisados). Si esas pruebas cambian `cellToScreen` o `CELL_COORD`, T3 y T5 se revisan. Decisión provisional del orquestador (12-oct-2026) |
| 6 | `WorldModel` lo producen selectores de `game-core`, pero el sprint lo ponía en `packages/world/src/types.ts`, que `game-core` no puede importar | Bajo | El modelo (`WorldMapModel`, `WorldModel`, `WorldDiff`) vive en `packages/game-core/src/world/types.ts` y `@dc/world` lo reexporta; lo propio de la vista (`WorldView`, `WorldEvent`, `WorldViewOptions`, `WorldLayers`) queda en `world`. Decisión provisional del orquestador (T1) |
| 7 | Interfaz de `TileLibrary`: `tiles.json` no dice en qué página está cada textura (461 ids reparten sus texturas entre dos) y los fondos de Frigost dependen del mapa | Bajo | `ready()` lee también los `.json` de las 120 páginas (4,3 MB, sin imágenes) y construye el índice; `load(layer, ids)` y `loadBackground(mapId, bg)` cargan imágenes bajo demanda; `texture` sigue síncrona; `background(mapId, bg)` con `backgroundKeys` (Frigost por rangos de mapa, `ground/<id>` para los cuatro que chocan) y, si no hay entrada, el suelo del atlas. `WorldView.sceneReady()` para esperar la escena. Decisión provisional del orquestador (T1) |
| 8 | Ancla de los sprites de suelo y objeto | Bajo | La de cada textura (`texture.defaultAnchor`, del `.json` del atlas), copiada otra vez al cambiar de textura: 1.786 texturas tienen un ancla distinta de la del frame 1 de su símbolo. `TileInfo.originPx` y `sizePx` (caja del frame 1) solo dan el área de clic. Decisión provisional del orquestador (T1) |
| 9 | Qué hace el frame de `GDF` según la clase del objeto, y un frame mayor que los que tiene | Bajo | Es el `gotoAndStop(frame)` del Flash sobre el clip del objeto (`MapHandler.as:798-834`): en las clases sin hijo (`static`, `stop_multi`, `random_variant`, `anim_loop`, `procedural`) fija el frame, acotado a `frames`, y para la animación; en `random_child` y `anim_child` no cambia lo que se ve. Igual para la pendiente en suelos (`min(groundSlope, frames)`). Decisión provisional del orquestador (T1, corregida en T5: T1 lo aplicaba solo a `stop_multi`) |
| 10 | `GDF` con `map === null` y `GDF` de un mapa que se repite | Bajo | Con `map === null` se ignora (no hay mapa al que asociarlo; el servidor manda el `GDF` completo tras `GI`). Todo `GDM` corto vacía frames e interactividad, también si repite el mapa; el completo los conserva. Un `GDF` que no cambia nada devuelve el mismo estado. Decisión provisional del orquestador (T1) |
| 11 | Celdas fuera del rectángulo de la máscara (mapas irregulares 7787 y 1, pendiente del sprint 11) | Bajo | Se dibujan todas y la máscara las recorta; `WorldView` solo elige celda dentro del rectángulo `[0, (w-1)*53] x [0, (h-1)*27]` (en el Flash lo enmascarado no recibe clics). `pickCell` no aplica la máscara. Decisión provisional del orquestador (T1) |
| 12 | ¿La capa `overlay` (nombres, burbujas, números) va bajo la máscara? | Bajo | No: misma transformación que el mapa y sin máscara, para no cortar nombres de la fila superior. El sprint 13 la mueve si las capturas del Flash muestran lo contrario. Decisión provisional del orquestador (T1) |
| 13 | Cámara al reconstruir la escena (cambio de héroe o de mapa) | Bajo | Vuelve a `zoom = 1` y `pan = (0, 0)`. Decisión provisional del orquestador (T1) |
| 14 | Suelo marcado `isBackground` usado como suelo de una celda, y área de clic del objeto 7000 del mapa 20605 celda 239 | Bajo | El suelo no se dibuja y se avisa una vez (no aparece en los mapas de prueba; anotado en `docs/backlog.md`). El 7000 de 20605/239 no se dibuja y su área de clic es el polígono `(-31,-66) (1,-61) (34,-34) (37,1) (-16,-12)` de `MapHandler.as:405-419` (`MANUAL_HIT_POLYGON`). Decisión provisional del orquestador (T1, corregida en T5: T1 lo dibujaba con el rectángulo de Frigost) |
| 15 | Cómo trabajan T2, T3 y T4 en paralelo sin pisarse | Bajo | T1 deja sus firmas en código (funciones que lanzan `pendiente de Tn`) con las exportaciones en los `index.ts`, añade `pixi.js` a `@dc/assets-runtime` y lista los ficheros de cada tarea: ninguna edita un `index.ts` ni el lockfile. Decisión provisional del orquestador (T1) |
| 16 | Símbolos vacíos del atlas (tamaño 0 y ancla `null`, como `o10002_f1`) | Bajo | El sprite se oculta (`visible = false`) en lugar de colocarse con un ancla `NaN`; el objeto conserva su área de clic. Decisión provisional del orquestador (T5) |
| 17 | Qué se ve mientras carga la escena nueva (cambio de héroe o de mapa) | Bajo | La escena anterior se destruye al pedir la nueva: mientras se cargan texturas se ve el fondo negro y no se emiten clics. Con las texturas ya cargadas la espera es de pocos milisegundos. Decisión provisional del orquestador (T5) |
| 18 | `clientOffset` de los mapas más grandes que 15x17 | Bajo | `center` del Flash usa el tamaño ya escalado: `((742 - 53 * clientZoom * (w-1)) / 2, (432 - 27 * clientZoom * (h-1)) / 2)` siempre (T1 ponía `(0, 0)`). Con esto `pan = (0, 0)` cumple el límite en zoom 1 en todos los mapas. Decisión provisional del orquestador (T6) |
| 19 | Clic fuera de la máscara o sin celda activa, rueda, doble clic central y `Espacio` | Bajo | Sin celda no se emite `cellClick` (el `cellId` sería `null`); `cellHover` sí pasa a `null`. Una muesca de rueda = 100 px de `deltaY` (o 3 líneas), con fracciones; doble clic central = dos pulsaciones en 400 ms y a menos de 4 px; `Espacio` no panea si el foco está en un campo editable. Decisión provisional del orquestador (T6) |
| 20 | CSP del renderer y protocolo `dca://` para Pixi | Bajo | `@dc/world` importa `pixi.js/unsafe-eval` (no hace falta `unsafe-eval`). T7 añade a la CSP `worker-src 'self' blob:` (sin él, la carga de imágenes de Pixi se cuelga sin error) y `connect-src 'self' dca:`, registra `dca` como esquema privilegiado (`standard`, `secure`, `supportFetchAPI`, `corsEnabled`, `stream`) y lo sirve con `Access-Control-Allow-Origin: *`. Comprobado con el arnés (`csp-app.html` se cuelga, `csp-t7.html` dibuja). Decisión provisional del orquestador (T5) |
| 21 | Medida de 60 fps con 15 objetos animados | Bajo | Sin ventana no se puede medir (Chromium sin ventana da 57 fps con el mapa estático y 55 con 16 animados, GTX 1050 Ti): la medida definitiva se hace en la app de escritorio en T7, con `hooks.onSceneBuilt` y un contador de fps de desarrollo. Decisión provisional del orquestador (T5) |
| 22 | Arnés de revisión visual con WebGL | Bajo | Paquete nuevo `tools/world-review` (Vite y Chromium de Playwright, versiones ya fijadas en el monorepo; no se distribuye): capturas y `report.json` en `assets-out/_build/review/sprint-12/`. No sustituye a T8 (comparación con el Flash), que lo puede reutilizar. Decisión provisional del orquestador (T5) |
| 23 | Memoria de vídeo de las páginas de atlas | Resuelta (orquestador, revisión final, 12-oct-2026; el usuario delegó las decisiones). Impacto alto: sprints 13, 18 y 19 | Revisión final: la causa era la granularidad, no los mipmaps (Pixi v8 no los genera) ni el formato. Con páginas de 4.096 llenadas con todas abiertas, los frames de cada símbolo se repartían por los huecos de todas las páginas: el mapa 10000 subía 13 páginas (822 MB) para 8 MB de texturas. (1) Páginas de tiles de 2.048 llenadas de una en una (`openPages: 1`). (2) `TileLibrary` con dueños (`load`/`loadBackground` con `owner`, `release`, `memory`) y caché de lo no retenido acotada a 256 MiB con descarga por antigüedad; `WorldView` retiene por escena. (3) Lo que queda (los `anim_child` horneados como producto de los bucles de sus hijos: el 242, 969 frames, 1,4 GB; texturas comprimidas) en `docs/backlog.md` con sprint. Cifras en el informe. Decisión provisional del orquestador (revisión final; T5 lo dejaba en el backlog) |
| 24 | Criterio de 60 fps: la app vacía da 55,6 fps con el monitor a 74 Hz | Bajo | Se reformula: al menos el 95 % de los fps de la app vacía en la misma ventana. No es la app: un Chromium con ventana y una página en negro da 55 a 57 fps en este PC (dos monitores, el principal a 74 Hz), sin `backgroundThrottling` de por medio (ventana visible) y con la CPU libre (2.800 fotogramas por segundo sin sincronía vertical). La escena da el 99 %. Decisión provisional del orquestador (revisión final) |
| 25 | `diffWorld` comparaba el frame efectivo (`?? 1`): un `GDF` con frame 1 que llega con la escena ya pedida no fijaba el frame de un `random_variant` o un `anim_loop` | Bajo | `diffWorld` compara la entrada de `GDF` (valor y presencia) y la interactividad efectiva (README §4, C4). En los mapas de prueba los objetos interactivos son `static`, `stop_multi` y `anim_child`, donde no se nota. Decisión provisional del orquestador (revisión final) |
| 26 | ¿El sprint cierra con T8 bloqueada? | Bajo | `PARCIAL` hasta tener las capturas: T8 es el criterio de aceptación visual y los sprints 13 y 14 pueden empezar igual (no dependen de la paridad con el Flash, que se retoma al llegar las capturas). Decisión provisional del orquestador (revisión final) |
| 27 | Dónde vive la comparación con el Flash | Bajo | `tools/world-review compare` en lugar de `apps/desktop/e2e/visual/maps.spec.ts`: el arnés dibuja con el mismo `WorldView` y la biblioteca real a 1484x864 exactos, y la app solo añade el `WorldHost` (su lienzo depende de la ventana). Un proyecto de Playwright aparte en la app sería otra copia del mismo dibujo. Decisión provisional del orquestador (revisión final) |
