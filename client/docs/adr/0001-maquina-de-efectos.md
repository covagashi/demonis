# ADR 0001: máquina de efectos para los hechizos procedurales

| Campo | Valor |
|---|---|
| Estado | Aceptada. Opción A (firmada por el usuario el 10-oct-2026), confirmada por el spike |
| Fecha | 11-oct-2026 |
| Sprint y tarea | 09, T1 (spike, OPUS `s09_spike`) |
| Afecta a | Sprint 09 T3 (exportador) y T4 (`packages/effects-vm`), sprint 18 (pintado y lógica por `displayType`), sprint 13 (sprites `special`) |
| Código de referencia | `tools/pipeline/src/spells/spike/` (`ir.ts`, `export.ts`, `vm.ts`, `scenarios.ts`, `run.ts`, `strips.ts`, `schema.ts`) |
| Contrato | `tools/pipeline/schemas/effect-program.schema.json` (JSON Schema 2020-12) |

## Contexto

145 de los 489 efectos de `clips/spells` son procedurales (`onEnterFrame`, `attachMovie`, `random`,
`Math.*`): 125 patrones de código distintos, demasiados para portarlos a mano (A §6.3). La opción A
convierte el bytecode AVM1 a un programa JSON en el pipeline y lo ejecuta en runtime una máquina en
TypeScript sin SWF ni Flash. El spike tenía que fijar el IR, ejecutar 5 efectos (`2906`, `1203`,
`2900`, `101`, `1013`) con trazas por frame y medir si A es viable.

## Decisión

A es viable y se adopta con este diseño:

1. **El programa describe el SWF entero** (no solo el código): líneas de tiempo con sus etiquetas de
   display por frame, código decodificado y hojas pintables. La máquina simula **todo** el árbol de
   clips, también los sprites sin código, porque los clips con código suelen estar dentro de clips
   animados y al revés (`2900`: los `minifeux` que pide `attachMovie` tienen hijos con eventos de clip).
2. **Las hojas son piezas**, como el modo `parts` del sprint 08: formas (`<id>`), formas morph en cada
   ratio usado (`<id>r<ratio>`) y textos (`<id>`). Un botón se exporta como un sprite de un frame
   con su estado *up* (T5). T3 las hornea con `exportPieceTextures`.
   No se hornean frames de símbolos: la máquina devuelve hojas con matriz y color, el sprint 18 las pinta.
3. **La lógica por `displayType`** (posición, parábola, copias en línea) sigue siendo del cliente
   (sprint 18). La máquina expone una API de anfitrión para que esa lógica haga lo mismo que el
   `VisualEffectHandler` de Flash: fijar propiedades, `attachMovie` y un `onEnterFrame` propio.

## El IR (`program.json`, schema 1)

Fuente de verdad: `effect-program.schema.json`; tipos en `spike/ir.ts` (T4 los copia: `effects-vm` no
puede importar `tools/pipeline`).

```jsonc
{ "schema": 1, "gfx": "2906", "swfVersion": 7, "caseInsensitive": false, "fps": 60,
  "root":    { "frames": 15, "labels": {}, "timeline": [[{"t":"place","d":1,"c":9,"pid":1,"m":[1,0,0,1,0,0]}], [], "...", [{"t":"do","b":12}], "..."] },
  "sprites": { "9": { "frames": 390, "labels": {}, "timeline": [[{"t":"place","d":1,"c":8,"pid":1,"m":[...],
                       "ev":[{"on":["load"],"b":10},{"on":["enterFrame"],"b":11}]}], "...", [{"t":"remove","d":1},{"t":"do","b":9}]] } },
  "leaves":  { "1": {"kind":"shape","bounds":[-8.5,8.5,-11,11]}, "...": "..." },
  "exports": { "shoot": 8 },
  "blocks":  [[{"op":"Push","a":["a",5]},{"op":"SetVariable"}], "..."],
  "functions": [{"name":"","params":[],"regs":4,"flags":0,"body":7}] }
```

- **Líneas de tiempo**: `timeline[f]` = etiquetas del frame `f` (0-based) **en orden de aparición**:
  `place` (instancia nueva; `pid` identifica la colocación dentro del sprite; `replace` si era
  `PlaceObject` con `move` y carácter), `modify` (`move` sin carácter), `remove` y `do` (DoAction, índice
  de bloque). Campos de colocación: `m`, `cx` (`[rm, gm, bm, am, ra, ga, ba, aa]`, multiplicadores en
  unidades y sumas en 0..255), `ratio`, `name`, `clip` (máscara), `filters`, `blend`, `ev` (eventos de
  clip). Se recorren las etiquetas, no el estado aplanado de `parseSwf`, porque este no distingue una
  colocación nueva de una modificación en la misma profundidad.
- **Código**: un bloque es una lista de instrucciones `{op, ...}`. El pool de constantes se resuelve al
  exportar (las instrucciones `ConstantPool` desaparecen; una función hereda el pool de donde se define),
  `If` y `Jump` llevan el índice de destino (`t = longitud` = fin del bloque), `GotoFrame` lleva el
  frame 0-based, `GotoFrame2` `play` y `bias`, `DefineFunction(2)` el índice en `functions`.
  Literales de `Push`: texto, número (los float32 ya convertidos a double), booleano, `null`,
  `{"undef": true}` y `{"reg": n}`.
- **Opcodes**: 59 en el IR. Cubren los 37 del censo (`ConstantPool` se resuelve al exportar y `EndFunction` no es un opcode) de los 489 hechizos, los de los 237 sprites
  `special` y los de las librerías `o1`, `o4` y `o6` (que añaden `Delete`). Un opcode fuera del IR es
  error del exportador.

## Semántica de la máquina

Modelo de frame de AVM1 tal como lo reproduce Ruffle (no hay oráculo que ejecute AS: ver riesgos).

- **Paso** = un frame a 60 fps (`TRIPLEFRAMERATE`: el AS de los efectos cuenta con 60 fps).
- **Primer paso**: se instancia la raíz (`mc`, profundidad 10 dentro del contenedor `eff<n>`), corre
  su frame 0 y se vacía la cola; **después** se fijan las entradas, como `onLoadInit` en Flash, que
  llega tras el primer frame del SWF cargado: en `mc`, `level`, `angle`, `params`, `_ACTION` (objeto
  opaco) y, en 50/51, `cellFrom` y `cellTo`; en el contenedor, desde el principio, `level`, `params` y
  `displayType` (`VisualEffectHandler.as:35-46`; `onLoadInit` en 56-232). Por eso `1013` deja vacío su frame 0 y lee
  `_parent.cellTo` en el 1. Luego corre el gancho `onInit` del anfitrión y se vacía otra vez la cola.
- **Pasos siguientes**: se recorre la lista de ejecución (los clips más nuevos delante); por cada clip
  vivo se encolan sus eventos `enterFrame` y su método `onEnterFrame`, y si está en marcha y tiene más
  de un frame avanza la cabeza lectora (del último frame vuelve al 0, que es un `goto` hacia atrás).
  Al final se vacía la cola FIFO; lo que se encole mientras tanto corre en el mismo paso.
- **Instanciar** (por la línea de tiempo, `attachMovie` o `duplicateMovieClip`): el clip entra en la
  lista de ejecución, se encolan sus eventos `load` y corre su frame 0 en el acto (colocaciones y
  DoAction encolados en orden de etiqueta). El paso siguiente ya recibe `enterFrame`.
- **Ir a un frame**: al siguiente se aplican sus etiquetas; a cualquier otro se reconstruye el estado de
  ese frame y se concilia por `pid`: se conserva la instancia si la colocación es la misma, se quita si
  no y se crean las que falten. Solo corre el DoAction del frame de destino. Un clip de un solo frame no
  repite su código.
- **Propiedades de display**: `_x`/`_y` se truncan a twips; `_xscale`, `_yscale` y `_rotation` se
  guardan descompuestos (rotación normalizada a (-180, 180], con sesgo); `_alpha` en 8.8
  truncado a 1/256 (`_alpha = 30` lee 29,6875; `_alpha = 50` lee 50, como Ruffle; en Flash Player se cita 49,609375. Decidido en T5: se queda así;
  cambiarlo no altera el fin ni los `end` de ningún programa, ver el informe del sprint 09); un valor `NaN` o `undefined` se ignora. Una vez que el
  código toca la transformación de un clip de la línea de tiempo, las etiquetas `modify` ya no la cambian.
- **Conversiones de SWF 7**: `undefined` y `null` valen `NaN` como número y `"undefined"` como texto;
  `Add2` concatena si un lado es texto; `Less2`/`Greater` devuelven `undefined` con `NaN`;
  `random(n)` y `Math.random()` salen de un generador sembrado (`mulberry32`).
- **Mayúsculas**: se distinguen en SWF 7 o superior (los 145 procedurales son SWF 7, 8 o 12).
  `MAth.cos` (9 ficheros con `MAth` o `math`) da `undefined` igual que en Flash Player; la máquina no
  lo corrige. En SWF 6 o anterior (`caseInsensitive: true`) se comparan nombres en minúsculas.
- **`removeMovieClip`** solo borra clips en profundidades dinámicas (0 a 1.048.575): los de la línea de
  tiempo no se borran (`101` lo intenta y se apoya en `_visible = 0`). Borrar `mc` o `eff<n>` emite
  `remove` y termina el efecto.
- **`end()`** está en `MovieClip.prototype` (`MovieClipExtensions.as:34`): cualquier clip lo emite.
- **`GAC.*`** desde un efecto no hace nada en Flash: `getSpriteData` busca el sprite por prefijo de
  `_target` (`GlobalSpriteHandler.as:478-494`) y el efecto cuelga del contenedor de efectos (`VisualEffectHandler.as:35-37`). Se cuenta
  como aviso. `SOMA.playSound(id)` emite `sound`.
- **Rutas y nombres**: `this`, `_parent`, `_root`/`_level0` (escenario opaco), `_global`, rutas con
  puntos (`_parent._parent.minifeux2` + n), con barras y `ruta:variable`. Orden de búsqueda en un clip:
  propiedades propias, de display, hijos por nombre y `MovieClip.prototype`.
- **Funciones**: cierre con el ámbito donde se definen; `this` es el clip si se llama como método;
  desde SWF 6 el destino (`stop()`, `_parent`, `getProperty("")`) es el clip donde se definió la
  función, como en Ruffle (revisión de T4; en SWF 5, `this`);
  `DefineFunction2` con registros precargados. Corte de 200.000 instrucciones por bloque y 64 llamadas
  anidadas (aviso, no excepción).
- **Corte de seguridad**: 1.200 pasos (`VISUAL_EFFECT_MAX_TIMER` = 20.000 ms) emite `timeout` y `done`.

### Salida y API

```ts
createEffect(program, inputs) -> Vm
inputs = {level, angle, displayType, seed, params?, cellFrom?, cellTo?, x?, y?}
vm.setOnInit(hook)          // lógica de onLoadInit por displayType (attachMovie de shoot, rotate...)
vm.setOnEnterFrame(hook)    // mc.onEnterFrame del cliente (30/31 parábola, 40/41 copias)
hook(api): api.setProp(ruta, prop, valor) | api.getProp(ruta, prop) | api.call(ruta, método, args)
vm.step() -> { clips: VisibleClip[], events: EffectEvent[], done: boolean }
VisibleClip = { piece: "<id>" | "<id>r<ratio>", m: [a,b,c,d,tx,ty], cx?: Cx8, mask?: n, masks?: n[] }
EffectEvent = {type: "end"} | {type: "remove"} | {type: "sound", id} | {type: "timeout"}
```

- `m` es la matriz de mundo en el espacio del contenedor del efecto (px de Flash), con la de `mc`
  incluida: en 10/11 el cliente pasa `x`, `y` del lanzador o del objetivo; en 50/51 `mc` queda en el
  origen y el SWF se coloca solo con `cellTo`.
- `clips` va en orden de pintado (de atrás adelante). Una hoja con `mask` es parte de la forma de la
  máscara `n` (no se pinta); `masks` son las máscaras que la recortan, de fuera adentro.
- `cx` ausente = identidad; un multiplicador de alfa negativo se pinta como 0. La suma de alfa
  solo afecta a lo que cubre la pieza (en Flash, fuera de la forma no hay píxel): el pintado la
  pliega en el multiplicador, `a' = a * (am + aa / 255)`, exacto con rellenos opacos (T5).

## Medidas

Node 24.18, el PC del usuario. Comandos en `tools/pipeline`: `npx tsx src/spells/spike/run.ts all`
y `npx tsx src/spells/spike/strips.ts`. Salidas en `BUILD/review/spells/spike/`
(`assets-out/_build/review/spells/spike/`).

| Medida | Valor |
|---|---|
| Procedurales exportados | 145 de 145, 0 errores, 0 fuera de esquema (ajv) |
| Opcodes usados por los 145 | 34 distintos, todos en el IR (el censo cuenta 37 con `ConstantPool`, `EndFunction` y `GoToLabel`, que aparece en efectos de línea de tiempo) |
| Patrones cubiertos | los 125 (todos los ficheros corren sin opcode ni método de máquina desconocido) |
| Ejecuciones de los 145 | 1.740 (3 semillas por 4 ángulos; `displayType` según exports: 30 si hay `move` y `shoot`, 40/41 si hay `duplicate`, 20 si hay `shoot`, si no 51) |
| Acaban (`remove`) antes de 1.200 pasos | 1.692 de 1.740 |
| Acaban o llaman a `end` antes de 1.200 pasos | 1.740 de 1.740 |
| No borran nunca (esperan el temporizador de 20 s) | `2070`, `601`, `611`, `902` (en Flash igual: paran sin `removeMovieClip`) |
| Tiempo por paso, 3 efectos a la vez (`2900`, `2906`, `101`, 1.600 pasos) | p50 0,031 ms, p95 0,185 ms, p99 0,206 ms, máx. 0,675 ms (76 hojas como mucho) |
| Tiempo por paso y efecto, los 1.740 | p50 0,045 ms, p95 0,177 ms, máx. 0,62 ms |
| Hojas por paso | mediana 24, p95 96, máx. 232 (solo `1210` y `202` pasan de 150) |
| Tamaño del IR de los 145 | 4,07 MB de JSON, 0,67 MB con gzip; los 5 del spike: 6,3 / 9,3 / 40,9 / 12,8 / 120 KB |
| Piezas que hornear para los 145 | 1.255 formas, 3.123 morph por ratio (68 ficheros, máx. 357 en `1207`), 3 textos o botones |
| Líneas de código | `vm.ts` 1.794 con el formato de Biome a 80 columnas (1.634 sin blancos ni comentarios); `export.ts` 576; `ir.ts` 205. La estimación era 800-1.200: el formato reparte cada `case` en 4-5 líneas |
| Determinismo | misma semilla, mismos resúmenes por paso (5 de 5); otra semilla, trazas distintas (5 de 5) |
| Sprites `special` y objetos | los 237 `special` y `o1`/`o4`/`o6` exportan sin error, pero el SWF entero pesa 744 MB de IR (171 MB con gzip; mediana 3,6 MB por sprite de clase) |

Trazas de los 5 efectos (`<gfx>.trace.json` completa, `<gfx>.trace.txt` resumen, `<gfx>.program.json`,
`<gfx>-strip.png`; resúmenes aprobados en `tools/pipeline/test/rc/fixtures/spells-spike-golden.json`):

| Efecto | displayType | Pasos | `end` | `remove` | Hojas máx. | Qué se ve en la tira |
|---|---|---|---|---|---|---|
| `2906` | 11 | 388 | no | paso 387 | 5 | globo rojo que sube con el viento, la cuerda oscila (péndulo de 3 clips) y se desvanece |
| `1203` | 30 | 102 | paso 30 | paso 101 | 18 | proyectil en parábola, destello en el impacto y chispas que se dispersan y se apagan |
| `2900` | 11 | 319 | no | paso 318 | 35 | cohete que sube y estalla en chispas (`feux` en el frame del nivel, `minifeux` por `attachMovie`) |
| `101` | 11 | 187 | paso 84 | paso 186 | 33 | estrellas azules que rebotan con brillo y polvo que cae |
| `1013` | 51 | 122 | paso 82 | paso 121 | 49 | criatura con ojos en espiral sobre `cellTo`, burbujas y chispas, se disuelve al final |

## Riesgos

1. **Fidelidad sin oráculo.** Nada ejecuta el AS original fuera de Flash (FFDec y arakne no corren
   código; Ruffle está descartado). La semántica sigue a Ruffle y al código del cliente; se comprueba
   a ojo (las 5 tiras son coherentes) y en T5 (30 efectos). Los resúmenes por paso fijan el
   comportamiento, no prueban que sea el de Flash.
2. **Orden dentro de un frame** (eventos `load` frente a DoAction, padre frente a hijo): el de Ruffle,
   sin verificar. Solo cambia algo si un script lee en el mismo frame una variable que otro fija.
   T5 no encontró ninguna diferencia visible en 30 efectos (21 con programa) ni frente a FFDec en
   las partes de línea de tiempo (`202`, `108`, `309`, `511`); se acepta.
3. **`random` no es el de Flash**: cada ejecución se ve distinta de todos modos; el generador sembrado
   solo da trazas reproducibles.
4. **Lo que no se representa**: filtros (1 fichero procedural, `2116`, SWF 8: aviso `filters`, se pinta
   sin ellos), modos de mezcla (ninguno en los procedurales), `_width`/`_height` con los límites del
   carácter (no los del trazo), `hitTest`/`getBounds` vacíos, `_root` como escenario opaco.
5. **Tamaño para sprites `special` y objetos**: el IR del SWF entero no sirve (744 MB). Para esos, T3
   debe recortar al subárbol de símbolos alcanzable desde lo que se pide y publicar comprimido; los
   hechizos caben enteros (4 MB).
6. **La lógica por `displayType` es del sprint 18**. El spike tiene versiones mínimas de 20/21, 30/31 y
   40/41 en `scenarios.ts`; el `displayType` real lo manda el servidor en `GA` 300, no los exports.
7. **Efectos que nunca se borran** (4 ficheros) dependen del corte de 20 s del cliente: la máquina
   emite `timeout` a los 1.200 pasos y el sprint 18 continúa el combate con `end` o con el corte.
8. **Máscaras** (22 procedurales con `clipDepth`) y morph por ratio (3.123 piezas) los pinta el sprint 18;
   la máquina solo los describe.

## Lo que cambia en el contrato del sprint 09 (decisiones provisionales del orquestador)

El usuario delegó estas decisiones; se anotan en `docs/decisions.md` (sprint 09, filas 3 a 8) y en las preguntas abiertas del sprint:

1. `VisibleClip = {piece, m, cx?, mask?, masks?}` en lugar de `{symbol, frame, m, alpha}`: la máquina
   baja hasta las hojas, que se hornean como piezas del sprint 08 (`p<id>`, `p<id>r<ratio>`).
2. `createEffect` recibe además `displayType`, `x`, `y` y los ganchos `setOnInit`/`setOnEnterFrame` con
   la API `setProp`/`getProp`/`call`; eventos `end`, `remove`, `sound` y `timeout`.
3. Mayúsculas como Flash: SWF 7 o superior distingue (los `MAth` de 9 ficheros dan `undefined`).
4. `GAC.*` desde efectos no hace nada (aviso), como en Flash.
5. El IR describe el SWF entero para los hechizos; para sprites `special` y objetos, recorte por
   alcanzabilidad y compresión (T3 o sprint 13).
6. Trazas aprobadas como resumen por paso: sha1 (12 hex) de `JSON.stringify({s, c, ev?})` con cada hoja
   como `[pieza, a, b, c, d, tx, ty]` (a-d a 4 decimales, tx y ty a 2) más `cx` a 4 decimales, `[-1, mask]`
   y `[-2, ...masks]` si los hay (`scenarios.ts`, `traceClip` y `runTrace`).

## Qué necesitan T3 y T4

- **T3**: portar `spike/export.ts` a `src/spells/program.ts` (sin cambiar el formato) y escribir
  `program.json` de los 145; hornear como piezas todas las hojas alcanzables (formas, morph en cada
  ratio que aparece en `place` o `modify`, textos y botones) en el atlas del hechizo con los nombres
  `p<id>` y `p<id>r<ratio>`; el check `every attachMovie target symbol is exported` se cumple si
  `exports` apunta a un sprite del programa (el único que falla es `cercle` de `911.swf`, que tampoco
  existe en el SWF: `attachMovie` no hace nada en Flash). Validar con `spike/schema.ts`.
- **T4**: `packages/effects-vm` con la semántica de arriba (los tipos de `spike/ir.ts` copiados,
  `vm.ts` como referencia). Los 4 tests de unidad en rojo primero; el de trazas compara con
  `spells-spike-golden.json` usando los escenarios de `spike/scenarios.ts` (incluida la lógica de
  30/31 del `1203`); el de los 145 usa el `displayType` por exports, 3 semillas y 4 ángulos.
