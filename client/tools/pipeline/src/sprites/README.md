# Etapa `sprites`: contrato `SpriteMeta`, aplanado y alcanzabilidad

Fija el sprint 08 T1. Fuente de verdad del formato: `tools/pipeline/schemas/sprite-meta.schema.json`
y `accessory-meta.schema.json`; tipos en `types.ts`; validador ejecutable en `schema.ts`
(`validateSpriteMeta`, `validateAccessoryMeta`: esquema + invariantes); ejemplos completos en
`examples.ts`. Este documento explica cómo se calcula cada campo (T2-T8) y cómo lo interpreta el
runtime (sprint 13). Lo marcado **(prov.)** es decisión provisional de T1 que no sale de A
(`docs/research/03-pipeline-assets.md`); el resto está medido sobre los SWF reales.

Convenciones: `RC` = retrocliente de Demonis; px = px de Flash (twips / 20); frames 0-based;
matrices `[a, b, c, d, tx, ty]` (convención Pixi, `x' = a*x + c*y + tx`, `y' = b*x + d*y + ty`).

## 1. Qué se publica

| Origen | `kind` | Salida |
|---|---|---|
| `clips/sprites/<gfx>.swf` (actores no excluidos por el censo) | `sprite` | `OUT/sprites/<gfx>/` |
| `clips/sprites/chevauchor/<gfx>.swf` | `rider` | `OUT/riders/<gfx>/` |
| `clips/sprites/demonis-creatures/<gfx>.swf` | `creature` | `OUT/creatures/<gfx>/` |
| `clips/auras/<id>.swf` (sin exports: la animación es la línea de tiempo raíz) | `aura` | `OUT/auras/<id>/` **(prov.)** |
| símbolos `<tipo>_<gfx>` de `clips/sprites/accessories/*.swf` | (AccessoryMeta) | `OUT/accessories/<tipo>_<gfx>/` |
| export `<id>` de `clips/gfx/o<n>.swf` (objetos animados de mapa de más de 16 MiB horneados, etapa `tiles-composed`, sprint 13 T9) | `object` | `OUT/tiles/composed/<id>/` (una animación `_root`, `dirs` vacío) |

Cada carpeta lleva `meta.json.gz` (schema 2, sección 12; los accesorios siguen con `meta.json`) y `atlas-<n>.{webp,json}` (spritesheet de Pixi, `meta.scale = "2"`,
anchor de cada textura = origen (0,0) del carácter, como en el sprint 07). `meta.atlases` lista los
JSON de atlas en orden.

Las auras van en `auras/` y no en `sprites/` (que es lo que decía el sprint) para no compartir
espacio de ids con `clips/sprites/0..8.swf`: hoy esos son clips de reto excluidos, pero el cliente
los carga desde rutas distintas (`clips/auras/` frente a `clips/sprites/`).

`mode` (revisión T8, decisión provisional del orquestador): `parts` para todo fichero salvo que no
exija piezas y el modo piezas pierda algo: filtros de colocación fuera de piezas inertes o en el
envoltorio del export, más de 1.000 texturas (formas morph con miles de ratios), piezas de más de
4.096 px o piezas que arakne no exporta por separado; esos se hornean con el aviso `bakedFallback`
(32 sprites y 2 auras). El censo (sprint 05, `sprite.mode`) sigue diciendo qué
ficheros **necesitan** piezas (`applyColor`, `applyAccessory`, capas de montura, jinetes); los demás
se intentan en piezas porque el horneado costaba 2,3 GB de atlas frente a unos 0,2 GB (sección 12).
Dentro de un fichero todas las animaciones usan el mismo modo.

## 2. Qué export es una animación

Una animación es un export cuyo nombre cumple
`^(?<base>.+?)(?<carry>_C)?(?<dir>[SRFLB])(?<layer>_Front|_Back)?$`, salvo `[liaison]` y los
exports "antiguos" de Ankama (nombre que empieza por `Anim`). Ejemplos: `staticR`, `walkS`,
`carring_CR` (llevar a alguien: el cliente construye `anim + "_C" + dir`, `Sprite.as:478-481`; el
sprint decía `carringR_C`, que no existe), `walkR_Front`, `emote_M1L`. Los exports que no cumplen
(`emote19L_Back_End`, `FX_LUCIOLES` en ficheros especiales, `Tete_1`...) no se publican y se listan
en `BUILD/sprites-warnings.json` (`ignoredExport`). El cliente no puede pedirlos: `setAnim`
siempre construye `<anim><_C?><dir><_Front|_Back?>`.

- `anims` usa como clave el nombre de export tal cual. El runtime busca sin distinguir mayúsculas
  (`setAnim` pasa la animación a minúsculas y hay exports como `DieL_Back`) **(prov.)**: si dos
  exports del mismo fichero solo difieren en mayúsculas, se publica el primero en orden de
  `ExportAssets` y se avisa.
- `dirs`: clave = nombre sin la letra de dirección (`walk`, `walk_Front`, `carring_C`); valor = las
  letras presentes en el orden `SRFLB` (`"SRFLB"`, `"RL"`). Es un índice; la caída a `static` y el
  espejo son del runtime (sprint 13).
- Auras (sin exports): una sola animación con clave `_root`, la línea de tiempo raíz del SWF.

## 3. Raíz de la animación y colapso de envoltorios (T2)

El export suele ser un envoltorio de 1 frame con la línea de tiempo real dentro (`staticR #215 ->
#214`), pero no siempre: 1.858 exports son multiframe con 2-3 hijos y acciones (`10.swf emote16R`,
183 frames) y el envoltorio puede escalar (`walkS` de `10.swf` coloca su hijo con escala 0,9).

Colapso: partiendo del sprite exportado `S`, mientras `S` tenga 1 frame, ninguna acción de frame
ni de clip, exactamente una colocación en el frame 0, y esa colocación sea un sprite `C`:
- si `C` es **animado** (sección 4.3), la línea de tiempo de la animación es `C` y se para;
- si `C` tiene 1 frame, se sigue con `S = C`.

Si el bucle termina sin encontrar un sprite animado, la línea de tiempo es el propio export. Las
matrices y transformaciones de color de las colocaciones colapsadas forman la transformación raíz
`R`, que se compone en todas las matrices de la pista. Resultado esperado: `staticR` de `10.swf` ->
línea de tiempo `#214`, 21 frames, etiqueta `{6: "static"}`.

## 4. Aplanado de la línea de tiempo (T2)

`flattenTimeline(swf, timelineId, root)` simula la lista de visualización de cada frame (0 ..
`frameCount-1`) de la línea de tiempo con las reglas de `PlaceObject2`/`RemoveObject` del
parser (sprint 05) y expande cada colocación según el tipo de su carácter. No necesita las
anotaciones de T3: la clasificación es estructural.

### 4.1 Hoja (`kind: "leaf"`)

- Forma (`DefineShape*`).
- Forma morph (`DefineMorphShape*`): hoja con `ratio` (0 si falta). Su textura depende del ratio.
- Texto (`DefineText*`, `DefineEditText`): hoja (raro: 4 ficheros en modo piezas).
- **Sprite inerte**: sprite de 1 frame, o multiframe con todos sus frames idénticos (mismos
  `PlaceRecord` en profundidad, carácter, matriz, cx, ratio y clipDepth) y sin acciones de frame,
  cuyo subárbol completo no contiene ninguna acción de frame (`DoAction`), ninguna acción de clip
  (`onClipEvent`) ni ningún sprite animado. Se rasteriza entero como una textura (sus máscaras
  `clipDepth`, filtros y modos de mezcla internos van horneados en ella).

### 4.2 Nodo (`kind: "node"`)

Sprite de 1 frame (o con frames idénticos y sin acciones de frame) que **no** es inerte. Se emite
una colocación `node` (sin textura) para que T3 le asigne un papel (hueco, anclaje, zona sobre sí
mismo) y después se desciende a sus hijos del frame 0, que heredan la ruta y la transformación.
Los nodos que T3 deja sin papel no llegan al `meta.json`.

`DefineButton2`: se trata como un nodo cuyos hijos son los registros con el estado *up*
(`flags & 1`), en orden de profundidad del registro. En los sprites medidos todos los botones
tienen estado visible (721 de 721 en una muestra de 400 ficheros).

### 4.3 Sublínea de tiempo (`kind: "sub"`)

Un sprite es **animado** si tiene más de 1 frame y (algún frame difiere del frame 0, o tiene
acciones de frame). Los sprites animados dentro de la línea de tiempo de una animación son muy
frecuentes (949 de 1.231 ficheros) y siguen su propia cabeza lectora: en Flash una animación de
muerte se para en su último frame mientras el humo anidado sigue en bucle, y 240 animaciones
cuya raíz tiene 1 frame (p. ej. `staticR` de `1003.swf`) solo se mueven por sus clips anidados. Por eso no se aplanan: se emite una
colocación `sub` que apunta a `meta.subs["<charId>"]`, una línea de tiempo con el mismo formato
(aplanada con estas mismas reglas, con sus propias rutas `d` desde su raíz) **(prov.: modelo
jerárquico, sección 9)**.

### 4.4 Ruta `d`, orden e instancia

- `d` = profundidades unidas por `.` desde la línea de tiempo (sin los envoltorios colapsados):
  `"5.1"` = profundidad 1 dentro del sprite colocado en la profundidad 5. Los hijos de un botón usan
  la profundidad del registro.
- Orden de pintado = orden lexicográfico **numérico** de `d` (componente a componente), que es el
  orden de profundidades de Flash. El nodo va antes que sus hijos.
- `inst` (interno) = número de serie de la instancia en la profundidad de **primer nivel** de la
  ruta: crece cada vez que esa profundidad recibe un carácter nuevo (`PlaceObject` sin `move`, con
  `move` y otro carácter, o tras un `RemoveObject`). Las colocaciones `sub` lo publican como `i`.

### 4.5 Transformaciones

- `m` = `R · M1 · M2 · ... · Mk` (matrices de cada nivel de la ruta, raíz primero). Redondeo de
  salida: `a, b, c, d` a 6 decimales, `tx, ty` a 4 (determinista; la composición se hace en doble
  precisión y solo se redondea al escribir).
- `cx` = composición de las transformaciones de color de la ruta, de la hoja a la raíz:
  `mul = mulHija * mulPadre`, `add = addHija * mulPadre + addPadre`, por canal RGBA. En JSON `mul`
  va como factor (`mul8.8 / 256`, 1 = identidad) redondeado a 6 decimales y `add` en unidades de
  canal (entero, -255..255). Se omite si es la identidad. Sin recorte intermedio.
- `clip` = `clipDepth` del `PlaceRecord`: la colocación es una **máscara** para sus hermanas (mismo
  prefijo de ruta padre) cuya profundidad en ese nivel está en `(profundidad propia, clip]`, incluidos
  sus descendientes. La máscara no se pinta. Medido: `clipDepth` en sprites animados en 42 ficheros
  en modo piezas y 64 en modo horneado; dentro de sprites inertes, horneado en la textura.
- `blend` = `blendMode` del `PlaceObject3` si no es normal (0 o 1). Hoy solo aparece dentro de
  sprites inertes (horneado); el campo existe por completitud.
- Filtros en colocaciones que no quedan dentro de un sprite inerte (53 ficheros en modo piezas,
  p. ej. `1719.swf`): **(prov.)** no se representan; aviso `filterIgnored` y revisión en T8.

### 4.6 Salida de T2

```ts
flattenAnim(swf, exportName): FlatAnim       // raíz colapsada + flattenTimeline
flattenTimeline(swf, timelineId, root?): FlatTimeline
listAnimExports(swf): AnimExport[]           // sección 2, en orden de ExportAssets
```

`FlatTimeline.frames[f]` = colocaciones del frame `f` en orden de pintado (tipos en `types.ts`:
`Placement` con `kind`, `d`, `charId`, `inst`, `m`, `cx?`, `clip?`, `ratio?`, `name?`, `blend?`,
`filters?`). Checks del sprint: `#214` con 21 frames y `{6: "static"}`; frame 0 con las piezas 3, 79
y 80 (79 y 80 descienden de `#81`, que tiene acción y es nodo); `1001.swf walkR` con 39 frames y 11
piezas.

## 5. Anotaciones (T3, `annotate.ts`)

Se evalúan las acciones con el evaluador simbólico `calls` (sprint 05). Ámbito: una llamada en el
frame `k` del sprite `S` actúa sobre la instancia de `S` (si el primer argumento es `this`) o sobre
la hija de `S` con ese nombre de instancia en el frame `k` (`applyColor(cFeca_R_Pied00, 2)`). Si el
nombre no existe en ese frame: aviso `missingTarget` y no hace nada (como Flash).

| Llamada | Anotación |
|---|---|
| `GAC.applyColor(x, zona[, isMount])` con `zona` literal 1-3 | la instancia `x` y todo lo que cuelga de ella llevan `zone` y `zoneSource` (`"mount"` si `isMount === true`, si no `"self"`). Si un descendiente ya tiene zona, **gana la del antepasado** (el `setTransform` exterior anula el color de dentro) |
| `applyColor` con zona no literal (`8005.swf`) | `special` (`zoneVariable`), sin zona |
| `GAC.applyAccessory(this, slot, side[, mcToHide[, bFix]])` | la instancia es un **hueco**: `h<charId>` con `accessorySlot`, `side`, `hide?`, `fix?` |
| `GAC.registerChevauchor(this)` / `GAC.registerCarried(this)` | anclaje `c<charId>` / `k<charId>` |
| `GAC.applyHeadColor/BodyColor/BottomColor` | se ignoran con aviso (2 ficheros) |

Claves de `parts` (el carácter de la hoja con su variante; la textura se comparte entre variantes):

| Clave | Qué es | Campos |
|---|---|---|
| `<id>` o `<id>r<ratio>` | pieza sin zona (`r` solo en morphs) | `tex` |
| `<id>[r<ratio>]z<1-3>[m]` | pieza con zona (`m` = `zoneSource: "mount"`) | `tex`, `mask`, `zone`, `zoneSource` |
| `h<id>` | hueco de accesorio | `accessorySlot`, `side`, `hide?`, `fix?` |
| `c<id>` / `k<id>` | anclaje de jinete / de personaje llevado | `chevauchor: true` / `carried: true` |

La zona va en la clave porque es de la instancia, no del carácter: la misma forma puede aparecer
con y sin zona. Nombres de textura: `p<id>[r<ratio>]`; máscara `p<id>[r<ratio>]m` (solo si alguna
variante tiene zona).

Huecos y anclajes son colocaciones sin textura; si el sprite del hueco tuviera contenido propio, sus
hijos siguen con rutas `<hueco>.<n>` (no observado; el accesorio va en la profundidad 10 del hueco:
si aparece un hijo con `n < 10` se avisa `holeContent`).

- `hide`: `mcToHide` llega como `_parent.<nombre>`. Se publica `hide: "<nombre>"` solo si en el mismo
  padre que el hueco existe una colocación `sub` con ese nombre de instancia y 2 frames o más (hoy
  `80.swf`, `L_Tete` de 2 frames, que además lleva zonas distintas en cada frame: por eso es una sub
  y no una pieza con dos texturas). Esa colocación publica `name`. En el resto (`100.swf` tiene
  `R_Tete` de 1 frame; casi todas las clases no tienen la instancia) se omite y se avisa
  `hideTargetMissing`.
- `fix: true` (`bFix`): la colocación del hueco publica además `mf` = la matriz compuesta con la
  `tx` **local** del hueco (respecto a su padre) cambiada de signo. El runtime usa `mf` en las
  direcciones 3, 4 y 7 (`GlobalSpriteHandler.as:366-375`).
- Anclajes: la colocación publica además `ml` = matriz **local** de la instancia (respecto a su
  padre). `updateChevauchorPosition` (`Sprite.as:671-689`) copia al jinete la posición global del
  anclaje (`tx, ty` de `m`) pero `_rotation`, `_xscale` y `_yscale` locales (de `ml`).
  `updateCarriedPosition` solo copia la posición.
- Una `sub` que cuelga de una instancia con zona lleva `zone`/`zoneSource` en su colocación: el
  runtime la aplica a todo lo que dibuje esa sub (gana sobre las zonas internas).

## 6. Scripts de frame, eventos y alcanzabilidad (T3, `reach.ts`)

### 6.1 Análisis de un frame

El script de un frame (todos sus `DoAction` en orden de tag) se recorre por **caminos**: el
evaluador simbólico sigue `Jump` y, en cada `If`, explora las dos ramas (como mucho 64 caminos por
frame; más es `special` `pathLimit`). Cada camino produce una lista ordenada de efectos y una
condición (conjunción de átomos). Vocabulario reconocido (todo lo demás se ignora o es `opaque`):

| Bytecode | Efecto |
|---|---|
| `SOMA.playSound(lit)` | `{type: "sound", id: lit}` (id tal cual; el runtime lo pasa a mayúsculas para `AUEC`) |
| `GAC.applyEnd(this)` | `{type: "end"}` |
| `GAC.applyAnim(this, lit)` | `{type: "anim", name: lit.toLowerCase()}` |
| `Stop` / `Play` | `{type: "stop"}` / `{type: "play"}` |
| `GoToLabel l` (sin `Play` detrás) | `{type: "goto", frame, label: l, play: false}`: `GoToLabel` y `GotoFrame` paran (FFDec descompila `#214 f0` como `gotoAndStop("static")`) |
| `GoToLabel l` + `Play` | `{type: "goto", frame, label, play: true}` |
| `GotoFrame n` | `{type: "goto", frame: n, play: false}` |
| `GotoFrame2` con número literal (1-based) | `{type: "goto", frame: n-1, play}` (`play` = bit del opcode) |
| `GotoFrame2` con `random(n) + k` | `{type: "goto", frame: k-1, span: n, draw, play}` (destino = `frame + r`) |
| `GotoFrame2` con otra expresión | `special` `computedGoto`; sin evento |

Átomos de condición (`cond`, todos deben cumplirse):

| Átomo | Origen | Valor en runtime |
|---|---|---|
| `{k: "lastAnim", eq: "x", not?}` | `_parent.lastAnimation` comparado con un literal (`===`, `==`, también vía registro), y solo si `_parent` es la instancia del export (la línea de tiempo es hija directa del export) | `lastAnimation` = nombre base en minúsculas de la animación anterior (sin dirección ni `_C`), o `undefined`; distingue mayúsculas |
| (constante) | `_parent.lastAnimation` cuando `_parent` no es el export (export multiframe, sublíneas, envoltorio de varios niveles) | vale `undefined`: la comparación se resuelve en el pipeline y no genera átomo |
| `{k: "random", draw, n, op, v, not?}` | `random(n)` (`RandomNumber`) comparado con un número (`==`, `<`, `>`) | `r` = entero en `[0, n)`; una tirada por `draw` y por ejecución del script |
| `{k: "opaque", not?}` | cualquier otra condición | vale **falso** (el runtime toma la rama del `If` no tomado) y el fichero es `special` (`opaqueCondition`) |

`draw` numera las tiradas (`RandomNumber`) del script en orden de bytecode. Un sitio de llamada
que alcanzan todos los caminos (código tras la unión del `if/else`) se publica una vez sin `cond`;
si solo lo alcanzan algunos, una entrada por camino con su `cond`. Ejemplo real (`10.swf #324 f0`,
`playSound(random(3) != 0 ? "drink1" : "drink_burp")`): dos eventos `sound` con `cond`
`[{k:"random",draw:0,n:3,op:"==",v:0,not:true}]` y `[{k:"random",draw:0,n:3,op:"==",v:0}]`.

### 6.2 Alcanzabilidad

Estado = `(frame, reproduciendo)`, desde `(0, true)`. Al visitar un frame se ejecutan sus caminos;
para cada camino:
- si contiene un `anim`, el camino termina ahí (en modo normal `setAnim` cambia de símbolo en el
  siguiente frame: el frame del `anim` sí se dibuja, `Sprite.as:568-588`);
- si contiene `goto`, el siguiente estado es `(destino, play del último goto/stop/play)` y se visita el
  destino (Flash ejecuta el script del frame de destino);
- si no: `stop` deja el frame quieto (sin sucesor); reproduciendo, el sucesor es `f+1`, o `0` al
  pasar del último frame si `frameCount > 1`.

`frames` = 1 + el mayor frame visitado; `deadFrames = frameCount - frames`. Los frames interiores no
visitados se publican igualmente (así los índices coinciden con los de Flash y los `goto` no se
renumeran). Comprobación del sprint: `staticR` de `10.swf` (`#214`): camino A
`applyAnim("anim18End")` termina en 0; camino B `gotoAndStop("static")` -> 6, `stop` -> `frames: 7`,
`deadFrames: 14`. `anim0R` (`#700`, 51 frames): `anim` en 48 -> `frames: 49`.

Publicación por línea de tiempo:
- `events` = todos los eventos de los frames `[0, frames)`, ordenados por `f` y, dentro del frame,
  por orden de bytecode del sitio y de camino.
- `loops` = etiquetas con índice `< frames` (nombre -> frame).
- `next` (solo animaciones) = `name` del evento `anim` sin `cond` del frame `frames-1`, o `null`.
- `boundsPx` = `[xMin, xMax, yMin, yMax]` en el espacio del export (incluye `R`): unión de los bounds
  de cada colocación pintable en los frames `[0, frames)`; una `sub` aporta su propio `boundsPx`
  transformado (cota conservadora).

Test 9.6 (`event totals match census calls`): por fichero, los **sitios de llamada** distintos
(sprite, frame, offset del `CallMethod`) de `playSound` + `applyEnd` + `applyAnim` en las líneas de
tiempo publicadas (animaciones y subs, frames alcanzados y muertos) + los sitios huérfanos (sprites
que no cuelgan de ninguna animación publicada, acciones de clip) = los recuentos de `calls` del
censo. Por eso la API interna de T3 devuelve los eventos con `site` (`TimelineEventInternal`) y los
huérfanos aparte; el `meta.json` no los lleva.

### 6.3 `special`

`meta.special` lo recalcula T3 (no se copia del censo, que marca `special` todo fichero con
`RandomNumber`, incluidos los 172 scripts de sonido aleatorio que aquí se representan con átomos
`random`). Es `true` si existe alguna causa de `specialReasons`: `opaqueCondition`,
`computedGoto`, `pathLimit`, `clipAction` (acciones `onClipEvent` con efectos: `SetProperty`,
`SetVariable`, `RandomNumber`, `goto`), `script` (`onEnterFrame`, `attachMovie`,
`createEmptyMovieClip`, `duplicateMovieClip`, `setInterval`, `Math.*` fuera de los átomos),
`zoneVariable`, `nonLiteralSound`. El runtime dibuja lo publicado; el sprint 09 decide si ejecuta
el AS de esos ficheros.

## 7. Texturas (T4)

- Una textura por pieza distinta (`p<id>` o `p<id>r<ratio>`), origen = (0,0) del carácter, con
  `exportSymbols` (arakne `-c`) + `fixHairlines(svg, 2)` + `rasterize(svg, 2)` del sprint 07.
- Máscara `p...m`: la misma imagen con RGB = 255 y alfa intacto, solo para piezas con zona.
- Morph con ratio: arakne no lo admite por la CLI; su API sí (`RatioDrawableInterface::withRatio`).
  T4 lo resuelve con un script PHP propio sobre la API, o lista el caso en `known-issues.json`.
- Un atlas por sprite (`atlas-<n>`), empaquetador del sprint 07, texturas ordenadas por nombre.
- Resolución por pieza (revisión T8, `pieces-res.ts`): si la escala efectiva máxima de una pieza
  (su matriz por las de las sublíneas que la contienen) pasa de 1,25, se rasteriza a escala
  `2 * res` con `res` = escala redondeada hacia arriba a pasos de 0,5 (máximo 4) y `parts` publica
  `res`; su máscara va a la misma resolución y el anchor del atlas se calcula a esa escala. Sin
  esto, las piezas ampliadas se ven borrosas (`1164.swf`). Medido: unas 14.800 de 126.000 piezas
  y un 3 % más de área de atlas.

## 8. Modo horneado (T5)

Una animación horneada es la **reproducción grabada** del escenario por defecto, no la lista de
frames de la línea de tiempo **(prov.)**: con sublíneas animadas la imagen de un tick depende de las
cabezas lectoras anidadas, y eso no se puede indexar por frame de la raíz.

- Escenario: `lastAnimation` `undefined`, todas las tiradas `r = 0`, átomos `opaque` falsos, sin
  bucle forzado.
- Se simulan ticks desde el 0 con la semántica de la sección 9 (incluidas las subs) y se guarda la
  lista de visualización de cada tick hasta que: (a) se dispara un `anim` (último tick grabado,
  `next = name`, `loopFrom = null`); (b) el estado completo (frame y reproducción de la raíz y de
  cada instancia de sub viva) repite uno anterior `t0` (`loopFrom = t0`; si es el último tick, la
  imagen se queda fija); (c) se llega a 600 ticks (10 s): se corta, `loopFrom = 0` y aviso
  `bakeCap`.
- `frames` = ticks grabados; `bakedFrames[t] = {tex: "f<k>", origin}` con texturas deduplicadas por
  hash del PNG; `events` = `sound`, `end` y `anim` disparados en cada tick (sin `cond`, sin `goto`
  ni `stop`); `loops = {}`.
- Render de cada tick: arakne `--full-animation` sirve cuando la lista de visualización del tick
  coincide con un frame de la raíz con sus subs en el frame que arakne usa (`min(f, n-1)`, ver T8);
  si no, se compone con las piezas (`compose-svg.ts`). T5 elige y lo justifica con su test.
- `1001.swf walkR`: 39 ticks, `loopFrom = 0`.

## 9. Semántica en runtime (lo que implementa el sprint 13)

Reloj: 60 frames de línea de tiempo por segundo (`TRIPLEFRAMERATE`), `playFps` siempre 60.

**Reproductor de línea de tiempo** (animación o sub), estado `(f, playing)`:
1. Al crearse: `f = 0`, `playing = true`; ejecuta los eventos del frame 0.
2. Cada tick, si `playing`: si `frames + deadFrames == 1` (clip de 1 frame) no hace nada más (Flash
   no repite el script de un clip de 1 frame); si no, `f = f + 1` y, si `f == frames`, `f = 0`
   (bucle normal de MovieClip; con `deadFrames > 0` solo ocurre con el bucle forzado o átomos
   `opaque`). Después ejecuta los eventos de `f`.
3. Ejecutar eventos de `f`: en orden, saltando los de `cond` falsa (las tiradas `random` se hacen
   una vez por `draw` en esta ejecución). `sound` y `end` se publican; `stop`/`play` cambian
   `playing`; `goto` fija el destino pendiente (`frame + r` si `span`) y `playing = play`; `anim`
   pide el cambio de animación para el siguiente tick (modo normal) o, con bucle forzado
   (`bAnimLoop`), solo guarda `lastAnimation` y la línea sigue (`GlobalSpriteHandler.as:415-429`).
   Al terminar, si hay destino pendiente, `f = destino` y se ejecutan los eventos de ese frame
   (como mucho 8 saltos encadenados por tick).
4. Dibujar `track[f]`.

**Subs**: cada colocación `sub` es una instancia con su propio reproductor. Al cambiar de frame el
padre, una instancia sigue (con su cabeza lectora) si en el frame nuevo hay una colocación `sub`
con la misma `d`, el mismo `sub` y el mismo `i` que en el frame dibujado antes; si no, se crea una
nueva en su frame 0. Una sub cuyo `name` es el `hide` de un hueco hermano no avanza sola: se queda
en el frame 1 si ese hueco tiene accesorio y en el 0 si no.

**Piezas**: `Sprite` con la textura `tex` (escalada por `1 / res` si la pieza lleva `res`), matriz `m`, y `cx` si existe (`alpha` y filtro de color
solo cuando no es identidad). Las `cx` de una sub y de lo que dibuja se concatenan como en Flash
(primero la interior: `mul = mulExt * mulInt`, `add = mulExt * addInt + addExt`). La suma de alfa
se aplica como factor sobre la textura (`a' = a * (mulA + addA / 255)`): Flash la aplica al color
del relleno antes de la cobertura y, sumada sobre la textura, teñiría su rectángulo transparente
(revisión T8, `1157.swf`). Con zona: textura `mask` y `tint = color` de la fuente (`self`:
colores del actor; `mount`: los de la montura, o los del actor si no hay montura,
`GlobalSpriteHandler.as:62`); con color `null`/`-1`, textura `tex` sin tinte. Una `zone` en una
colocación `sub` se aplica a todas las piezas que dibuja esa instancia.

**Máscaras**: una colocación con `clip` no se pinta; enmascara a sus hermanas con profundidad en
`(propia, clip]` dentro del mismo padre (y a sus descendientes).

**Huecos**: el accesorio `accessories/<tipo>_<gfx>` se dibuja en la posición de la colocación del
hueco (matriz `m`, o `mf` en las direcciones 3, 4 y 7 si `fix`), con la textura de la etiqueta
`side + frame` (objetos vivos) o `side`; si la etiqueta no existe, la de `default` (Flash se queda en
el frame 1 con `gotoAndStop` a una etiqueta inexistente).

**Monturas**: animaciones `<anim><dir>_Back` (profundidad 10), jinete (20, `riders/<gfx>`, su
animación `<anim><dir>`) y `_Front` (30). El jinete toma posición de `m` y rotación/escala de `ml`
del anclaje `c<id>` visible en ese tick (puede estar en `_Front` o en `_Back`).

## 10. Verificación (T8)

`compose-svg.ts` recompone un frame desde las piezas. arakne (`--full-animation`) dibuja una sub en
el frame `min(f, n-1)` del frame `f` de la raíz (no por edad de la instancia) y alarga la animación
hasta el final de la sub más larga; para comparar con arakne, `compose-svg` acepta
`nested: "arakne"` (mismo modelo) además de `nested: "age"` (el del runtime). Las pistas solo
publican los frames alcanzables, así que en una sub con frames muertos (`stop` en el frame 0 y 8
muertos: el ojo de `1108.swf` y `7002.swf`) arakne dibuja frames que el runtime nunca muestra; esas
diferencias van en `known-issues.json`.

## 11. Decisiones provisionales de T1

1. Modelo jerárquico: los sprites animados anidados son `subs` con reproductor propio.
2. `frames` = último frame alcanzable + 1; frames interiores no alcanzados se publican.
3. Eventos con condiciones (`lastAnim`, `random`, `opaque`) en lugar de marcar `special` todo
   fichero con `if` (1.332 frames con `If` en 304 ficheros de la raíz de `clips/sprites`; el 76 %
   son `lastAnimation`).
4. `anim` termina el camino en la alcanzabilidad (coincide con `anim0R -> frames: 49`).
5. Horneado = reproducción grabada (sección 8).
6. Zona en la clave de la pieza; la del antepasado gana.
7. `hide` solo hacia subs de 2 frames o más; `texHidden` del borrador del sprint desaparece.
8. Auras en `auras/<id>/` con `kind: "aura"` y animación `_root`.
9. Filtros de colocación fuera de piezas inertes: no se representan (aviso).
10. Búsqueda de animaciones sin distinguir mayúsculas en runtime.

## 12. Formato publicado (schema 2, revisión T8)

Las pistas expandidas (`track[f]` = lista de colocaciones con sus matrices) pesaban 4,1 GB entre
`sprites/` y `riders/` (3-4 KB por frame: la mitad de las colocaciones repite la del frame anterior y
el 55 % de los frames del Feca repite otro). Desde la revisión T8 se publica `meta.json.gz`: gzip
(nivel 9, cabecera sin fecha y con sistema 255) del JSON empaquetado con tablas por fichero:

- `mats`: matrices únicas, 6 números por matriz; a, b, c y d con 4 decimales y tx, ty con 2 (error
  por debajo de 0,01 px en una pieza de 100 px).
- `cxs`: transformaciones de color únicas (`{mul, add}`).
- `places`: colocaciones únicas, con los mismos campos que en la sección 9 pero `m`, `mf`, `ml` y `cx`
  como índices (`m: k` = `mats[6k .. 6k+5]`).
- `poses`: frames únicos, listas de índices en `places` en orden de pintado.
- `track` de cada animación y sub: `track[f]` = índice en `poses`.

En modo horneado las cuatro tablas van vacías. El orden de las tablas es el de primera aparición
recorriendo `anims` y `subs` por clave ordenada (determinista). `packed.ts` empaqueta
(`packSpriteMeta`), expande (`unpackSpriteMeta`, la vista de la sección 9) y lee
(`readSpriteMeta`); el sprint 13 puede expandir al cargar o resolver índices al dibujar, que es más
barato en memoria (las poses ya son las listas de pintado).

Medidas (Feca, `10.swf`): 23,9 MB de `meta.json` → 7,3 MB de JSON empaquetado → 1,42 MB en disco.
