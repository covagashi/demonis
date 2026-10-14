# Sprint 09: pipeline de hechizos (horneado, programas procedurales y máquina de efectos)

| Campo | Valor |
|---|---|
| Ejecutor principal | OPUS (spike y decisión de la máquina de efectos, revisión visual) + DEVIN (exportación y máquina con especificación cerrada) |
| Revisión | OPUS final |
| Depende de | Sprints 05, 07 y 08 con informe `HECHO` (parser, `calls`, aplanado, alcanzabilidad, modo horneado) |
| Carril | B (pipeline de assets) |
| Acerca al modo Héroes | Indirecto: los hechizos que lanza cada héroe en combate |

## Objetivo

Al terminar, los 489 efectos de `clips/spells` están exportados para el runtime sin ningún SWF:
- los 309 de línea de tiempo pura, los 33 paramétricos y los 2 sin AS se hornean a frames, con
  sus símbolos (`shoot`, `move`, `duplicate`, `effect`) y eventos (`end`, `remove`, `sound`);
- los 145 procedurales (125 patrones de código distintos) se convierten a un **programa JSON** (IR)
  que ejecuta una **máquina de efectos** en TypeScript (opción A, firmada por el usuario el
  10-oct-2026).

Lo mismo sirve para los 7 objetos de mapa procedurales y los sprites `special`. Se comprueba con
recuentos, trazas deterministas de la máquina y una revisión visual.

## Contexto mínimo

### Qué recibe un efecto del cliente (A §6.2, VERIFICADO en `LOADER_AS/ank/battlefield/VisualEffectHandler.as:26-232`)

El efecto se carga desde la acción `GA` 300: `spellId,cellId,gfxFile,level,displayType,casterAnim,inFront`
(`GameActionsEx.as:417-440`). El cliente fija en el clip, al cargarlo:

| Variable | Valor |
|---|---|
| `level` | nivel del hechizo (1-6) |
| `angle` | `atan2(destino.y - origen.y, destino.x - origen.x)` en grados |
| `params` | `Spell(spellId, level).elements` |
| `_ACTION` | sprite del lanzador (displayType 10/11/12/30/31/40/41/50/51) |
| `cellFrom`, `cellTo` | `{x, y}` en px de origen y destino (solo displayType 50/51) |
| `startangle` | solo 30/31 |

El comportamiento por `displayType` (posición, proyectil en parábola, copias en línea, etc.) **lo
ejecuta el cliente**, no el SWF. Es del sprint 18; aquí solo se exportan los símbolos que usa cada
caso:

| displayType | Símbolos del SWF |
|---|---|
| 10, 11, 12 | línea de tiempo raíz |
| 20, 21 | `shoot` |
| 30, 31 | `move` (proyectil) y `shoot` (impacto) |
| 40, 41 | `duplicate` (y `shoot` al final en 41) |
| 50, 51 | línea de tiempo raíz con `cellFrom`/`cellTo` |

El SWF avisa del impacto con `this.end()` (138 llamadas en 116 ficheros) y se borra con
`_parent.removeMovieClip()` (406 en 274). Temporizador de seguridad: `VISUAL_EFFECT_MAX_TIMER = 20000` ms.
Todo se reproduce a 60 fps de línea de tiempo (A §0).

### Clasificación (censo del sprint 05, A §6.3)

`timeline` 309, `procedural` 145, `parametric` 33, `noAs` 2. Patrones procedurales: 128 con el hash
exacto del censo (125 con literales normalizados). Solo 10 patrones se repiten (`2906-2909, 2916`;
`1203-1206`; `2900-2903`; `2040/2106/901`; `2051/2109/2111`; `806/815/816` y 4 parejas).

### Subconjunto AVM1 que usan los efectos (A §6.3, VERIFICADO con `opcensus.py`)

37 opcodes de SWF 4-7: `Push, GetVariable, SetVariable, CallMethod, Add2, SetProperty, GetMember,
Multiply, Pop, ConstantPool, RandomNumber, GetProperty, Subtract, Stop, SetMember, Not, If, Divide,
Less2, StoreRegister, Increment, GotoFrame2, Equals2, Jump, Greater, DefineFunction (82),
Play, GotoFrame, DefineLocal, BitAnd, Modulo, Decrement, GoToLabel, DefineFunction2 (16),
RemoveSprite, CallFunction (1)`. Eventos de clip: `onClipEvent(load)` (flag 1, 523) y
`onClipEvent(enterFrame)` (flag 2, 394).

Variables y miembros más leídos: `_parent` 1.718, `Math` 1.112, `random` 794, `_y` 309, `_x` 236,
`angle` 198, `_alpha` 183, `cellTo` 152, `attachMovie` 152, `end` 138, `cos` 132, `sin` 125,
`onEnterFrame` 98, `cellFrom` 96, `level` 80, `_rotation` 36, `params` 32, `atan2` 18, `sqrt` 10.
También llaman a `GAC.applyColor/applyAnim/applyEnd` y `SOMA.playSound`.

**SWF 6 y anteriores no distinguen mayúsculas** en identificadores (hay un `MAth` real en un
hechizo): la máquina compara nombres en minúsculas cuando la versión del SWF es 6 o menor. Los 9 ficheros con
`MAth` o `math` son SWF 7: ahí dan `undefined`, igual que en Flash Player (ADR 0001).

### Opción A (firmada): programa JSON + máquina de efectos

- **Offline:** el pipeline convierte el bytecode de cada efecto procedural a `spells/<gfx>/program.json`:
  - pools de constantes resueltos;
  - por sprite y frame, la lista de instrucciones `{op, args}` con los saltos como índices;
  - las acciones de clip por `(sprite, profundidad, evento)`;
  - las funciones definidas con sus parámetros y registros;
  - los símbolos que `attachMovie` puede pedir (nombres de export).

  El runtime **no lee bytecode ni SWF**: lee JSON.
- **Runtime:** `packages/effects-vm` (TS puro, sin DOM ni Pixi) ejecuta ese programa sobre un árbol de
  clips abstracto:
  - propiedades `_x, _y, _alpha, _rotation, _xscale, _yscale, _visible, _currentframe, _totalframes`;
  - `attachMovie`, `duplicateMovieClip`, `removeMovieClip`, `gotoAndPlay`, `gotoAndStop`, `play`, `stop`;
  - `Math.*` y `random` con un generador sembrado.

  Produce, frame a frame, la lista de hojas visibles (pieza horneada, matriz de mundo, color y
  máscaras) que el sprint 18 pinta. Tamaño estimado: 800-1.200 líneas (el spike de T1 midió 1.634
  sin blancos ni comentarios; ADR 0001).
- **Opción B (descartada por el usuario):** hornear cada efecto procedural con un reproductor real (Ruffle) para
  8 ángulos y distancias representativos y `random` sembrado. Es barato de implementar, pero
  aproximado (depende del origen y el destino reales) y multiplica el peso. Ruffle no está probado
  con estos SWF.

## Entregables

| Ruta | Qué es |
|---|---|
| `docs/adr/0001-maquina-de-efectos.md` | Decisión del spike (T1), con medidas |
| `tools/pipeline/src/spells/spike/` | Código del spike (T1): IR, exportador y máquina de referencia para T3 y T4 |
| `tools/pipeline/test/rc/spells-spike.rc.test.ts` + `test/rc/fixtures/spells-spike-golden.json` | Trazas aprobadas de los 5 efectos del spike (resumen por paso) |
| `tools/pipeline/src/spells/{bake,symbols,program,stage}.ts` | Etapa `spells` |
| `tools/pipeline/src/spells/{ir,program-analysis,program-pieces,program-file,object-programs}.ts` | Exportador de programas (T3): IR, alcanzabilidad y recorte (`trimProgram`), piezas, ficheros y objetos de mapa |
| `tools/pipeline/schemas/{spell-meta,effect-program}.schema.json` | Contratos con el sprint 18 |
| `packages/effects-vm/` | Máquina de efectos (paquete nuevo, opción A firmada; **ampliación de la tabla de paquetes de ARCHITECTURE**: puede importar nada del proyecto; prohibido DOM, Pixi, React, Electron) |
| `packages/effects-vm/test/**` | Tests unitarios y de trazas |
| `OUT/spells/<gfx>/{meta.json, atlas-<n>.webp, atlas-<n>.json, program.json?}`, `OUT/spells/index.json` | Salidas |
| `OUT/tiles/programs/<id>/{meta.json, program.json, atlas-*}` | Los 7 objetos procedurales de mapa (`pnpm pipeline tiles-programs`, T3) |
| `BUILD/spells-summary.txt`, `BUILD/review/spells/` | Informes y mosaicos |
| `sprints/reports/sprint-09.md` | Informe |

`spell-meta` (por efecto):

```jsonc
{"schema":1,"gfx":2906,"cls":"procedural","pattern":"a1b2c3d4e5","swfVersion":7,
 "symbols":{"root":{"frames":120,"bakedFrames":[{"tex":"f0","origin":[x,y]}],"events":[{"f":40,"type":"end"},{"f":119,"type":"remove"}]},
            "shoot":{...},"move":{...}},
 "params":["cellFrom","cellTo","angle"],
 "program":"program.json"}            // procedurales y efectos con needsProgram
```

Campos añadidos en T2 (fuente de verdad: `tools/pipeline/schemas/spell-meta.schema.json`): `gfx`
es entero o, si el SWF no es numérico, su nombre (`transition`); por símbolo, `leadIn` (ticks vacíos
iniciales descartados), `loopFrom`, `boundsPx` y `anchorOffset` (origen del clip ancla en las
coordenadas de los frames); un símbolo igual a otro se publica como `{"alias": "<símbolo>"}`;
`remove` admite `"scope": "clip"` (borra solo ese clip desde ese tick; sin `scope` borra el efecto);
en el efecto, `needsProgram: true` (paramétrico desviado a T3), `randomized: true` y `special`.

`spells/index.json`: `{ "<gfx>": {"cls", "symbols": [...], "hasProgram": bool} }`.

En los procedurales, el atlas del hechizo lleva las piezas que pinta la máquina (`p<id>`, `p<id>r<ratio>`)
y no hay frames horneados de sus símbolos: la máquina baja hasta las hojas (ADR 0001).

Detalle fijado en T3 y T5 (fuente de verdad: `spell-meta.schema.json` y `src/spells/README.md` §8):

- **Procedural:** `symbols` lleva un `ProgramSymbol` `{program: true, frames}` por la raíz y por cada
  export de `shoot`, `move`, `duplicate`, `effect` y `effet` que exista (informativo: qué puede pedir
  el cliente); sin `bakedFrames`, `events` ni `loopFrom`, porque `end`, `remove` y `sound` los emite la
  máquina. `program` siempre presente; un procedural solo lleva símbolos de programa.
- **`needsProgram: true`:** los 9 paramétricos desviados (T3) y los 76 horneados aproximados con
  `special` o `randomized` (T5). Conservan su horneado como escenario por defecto (con `anchor` si lo
  tienen; el ancla describe solo el horneado) y añaden `program` y las piezas en el mismo atlas
  (`f<k>` y `p...` no chocan). Un efecto con `needsProgram` se reproduce con su `program.json`.
- **Botones** del SWF: el exportador los convierte en sprites de un frame con los registros de su
  estado *up* (T5); no hay hojas de botón.
- `index.json`: `hasProgram: true` en 230 efectos (145 + 9 + 76).

## Tareas

### T1: spike de la máquina de efectos (OPUS, fija el IR y mide)

- **Lectura:** este sprint; A §6; `<ART>/out/spellgroups2.txt` y `spellops.txt`; el desensamblado
  normalizado de los efectos `2906`, `1203`, `2900`, `101` y `1013` (con el `disasm` del sprint 05).
- **Pasos (2 días como máximo):**
  1. Esbozar el IR (`effect-program.schema.json`) y una máquina mínima que ejecute esos 5 efectos
     con un árbol de clips abstracto y genere una traza por frame.
  2. Medir: instrucciones y patrones cubiertos, líneas de código, tiempo por frame con 3 efectos a la vez.
  3. Escribir `docs/adr/0001-maquina-de-efectos.md` con el IR, las medidas y los riesgos. Si las
     medidas demuestran que la opción A no es viable, se para y se pregunta al usuario antes de T3.
- **Checks nombrados:** ADR escrito con medidas; las trazas de los 5 efectos guardadas en `BUILD/review/spells/spike/`.
- **Test primero:** no.
- **Resultado (11-oct-2026):** opción A viable; IR, semántica y medidas en el ADR 0001, informe en
  `reports/sprint-09-t1.md`.

### T2: horneado de efectos de línea de tiempo, paramétricos y sin AS (DEVIN, reutiliza el sprint 08)

- **Lectura:** este sprint ("Qué recibe un efecto", "spell-meta"); sprint 08 T3 (alcanzabilidad y
  eventos) y T5 (modo horneado).
- **Pasos:**
  1. Para cada efecto no procedural: hornear la línea de tiempo raíz y cada export de
     `{shoot, move, duplicate, effect, effet}` que exista, solo frames alcanzables.
  2. Eventos: `this.end()` → `end`; `_parent.removeMovieClip()` → `remove`; `SOMA.playSound(x)` →
     `sound`; `stop` y `goto` como en el sprint 08.
  3. Paramétricos: `params` = cadenas de `PARAM_STR` del censo que lee el efecto. Si el único uso
     es `_x = _parent.cellFrom.x; _y = _parent.cellFrom.y` (o `cellTo`), `meta` lleva
     `"anchor": "cellFrom"` (o `"cellTo"`). Cualquier otro uso → el efecto pasa a la lista de
     procedurales de la opción elegida en T1 (aviso). El desvío incluye todo uso de `angle`,
     `level`, `params` o `_ACTION`, las dos celdas a la vez, desplazamientos, anclas en acciones
     de clip, más de un clip ancla o un ancla anidada; el meta lleva `needsProgram: true` y un
     horneado por defecto (sin mover nada a las celdas).
  4. Escribir `meta.json`, atlas e `index.json`.
- **Checks nombrados (`tools/pipeline/test/rc/spells-bake.rc.test.ts`):**
  - `309 timeline, 33 parametric and 2 noAs effects have a meta`
  - `1009.swf is parametric anchored at cellFrom with sound poupee_vodoo2 at f84 and f120, end at f207 and remove at f309`
  - `207 timeline effects export exactly shoot, move, duplicate and effect`
  - `end events total 138 and remove events total 406 across all effects` (contando los procedurales por sus llamadas): 138 son las cadenas `end` de A §6.2 en 116 ficheros, de las que 7 son variables de `202`, `302` y `507`; los sitios de evento `end` son 131. Se cuentan sitios de llamada (publicados, en frames muertos o huérfanos), no eventos repetidos por ciclo
- **Test primero:** no.

### T3: exportador del programa JSON (DEVIN, especificación cerrada por T1)

- **Lectura:** `docs/adr/0001-maquina-de-efectos.md`; `effect-program.schema.json`; sprint 05 T3 (`iter`, `disasm`).
- **Pasos:** para los 145 procedurales (y los paramétricos que T2 desvíe), generar `program.json`
  según el esquema portando `src/spells/spike/export.ts` (pool de constantes resuelto, saltos como
  índices, etiquetas de display por frame en orden de etiqueta); hornear como piezas, con los nombres
  del modo `parts` del sprint 08 (`p<id>`, `p<id>r<ratio>`), todas las hojas que alcancen las líneas
  de tiempo del programa (formas, morph en cada ratio usado, textos y botones): la máquina baja hasta
  las hojas y no pide frames de símbolos (ADR 0001). Para los 7 objetos procedurales de mapa y los
  sprites `special` del sprint 08, el mismo exportador escribe `program.json` junto a su
  `tiles`/`meta`, recortado al subárbol de símbolos alcanzable y comprimido (el SWF entero son 744 MB).
  Hecho para los objetos (`OUT/tiles/programs/<id>/`, 785 KB los siete). Los sprites `special` (288)
  quedan para el sprint 13: el recorte por alcanzabilidad deja 181 MB de JSON (39 MB con gzip),
  porque casi todas sus animaciones llevan `onClipEvent`.
- **Checks nombrados (`tools/pipeline/test/rc/spells-program.rc.test.ts`):**
  `145 procedural effects have a valid program`, `every attachMovie target symbol is exported`
  (única excepción, `{911: ["cercle"]}`, que tampoco está en el SWF),
  `programs use only the 37 known opcodes` (los procedurales usan 34 de los 37 del censo y los
  programas de línea de tiempo añaden solo `GoToLabel`; el IR admite 59).
- **Test primero:** no.
- **Resultado (11-oct-2026):** hecho por SONNET (`s09_program`); 154 programas en T3 (230 tras T5),
  preguntas 26 a 31 e informe en `reports/sprint-09-t3.md`.

### T4: máquina de efectos (DEVIN implementa, OPUS revisa)

- **Lectura:** ADR 0001; `effect-program.schema.json`; especificación SWF v19 capítulo 5 (semántica
  de cada uno de los 37 opcodes); este sprint ("Subconjunto AVM1").
- **Pasos:**
  1. `packages/effects-vm/src/{vm,clip-tree,props,math,rng}.ts` más `convert.ts`, `types.ts`, `ir.ts` e `index.ts`. API:
     `createEffect(program, inputs: {level, angle, displayType, seed, params?, cellFrom?, cellTo?, x?, y?}) → Effect`;
     ganchos del anfitrión `setOnInit(hook)` y `setOnEnterFrame(hook)` con `api.setProp/getProp/call`
     (lo que hace `VisualEffectHandler` por displayType);
     `effect.step() → {clips: VisibleClip[], events: EffectEvent[], done: boolean}` (un paso = un frame a 60 fps).
  2. `VisibleClip = {piece, m: Matrix, cx?, mask?, masks?}`; eventos `end`, `remove`, `sound`, `timeout`
     (ADR 0001, "Salida y API").
  3. Generador sembrado (`mulberry32`); `random(n)` y `Math.random()` salen de él.
  4. Corte de seguridad: 20.000 ms (1.200 pasos) → `done: true` con aviso.
- **Checks nombrados (`packages/effects-vm/test/`; los de trazas en `test/rc/traces.rc.test.ts`, proyecto `effects-vm-rc`):**
  - unidad: `Add2 concatenates when one side is a string`, `GotoFrame2 with play flag`,
    `SWF 6 identifiers are case insensitive`, `random is deterministic for a seed`.
  - trazas: `5 spike effects match the approved golden traces` (las de T1 aprobadas por OPUS) y
    `every procedural effect finishes or ends before 1200 steps` (los 145, con 3 semillas y 4 ángulos y el
    displayType por exports de `spike/scenarios.ts`: 1.740 de 1.740 en el spike).
- **Test primero:** sí (los 4 tests de unidad en rojo antes de implementar).
- **Resultado (11-oct-2026):** hecho por SONNET (`s09_vm`) y revisado por OPUS (`s09_vmreview`); informe en `reports/sprint-09-t4.md`.

### T5: revisión visual (OPUS)

- **Lectura:** mosaicos y trazas.
- **Pasos:** generar GIF o tiras de frames de 30 efectos (10 de cada clase) en
  `BUILD/review/spells/`; revisarlos; anotar en `known-issues.json` lo aceptado.
- **Checks nombrados:** tiras adjuntas al informe.
- **Test primero:** no.
- **Resultado (11-oct-2026):** hecho por OPUS (`s09_visual`) con `pnpm pipeline spells-review`
  (tiras en `BUILD/review/spells/t5/`, WebP en `reports/sprint-09/`; programas ejecutados con
  `packages/effects-vm`), aceptados en `tools/pipeline/spells/known-issues.json`; preguntas 20 a 25 e
  informe en `reports/sprint-09.md`. Correcciones: botones como sprites, código de clips de un frame
  que se repetía en el horneado, y programa para los 76 horneados aproximados.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| 4 tests de horneado | `tools/pipeline/test/rc/spells-bake.rc.test.ts` | Efectos no procedurales |
| 3 tests de programas | `tools/pipeline/test/rc/spells-program.rc.test.ts` | IR de los procedurales |
| 4 tests de unidad y 2 de trazas | `packages/effects-vm/test/*.test.ts` y `test/rc/*.rc.test.ts` (proyecto `effects-vm-rc`) | Máquina de efectos |

## Criterios de aceptación

```bash
pnpm check                          # verde (incluye packages/effects-vm)
pnpm pipeline spells                # "spells: 489 efectos (309 timeline, 33 parametric, 2 noAs, 145 procedural), 0 errores"
pnpm test:pipeline -- spells        # verde
```


## Fuera de alcance

- Lógica por `displayType` (parábola, copias en línea, posición): sprint 18.
- Dibujar los efectos en Pixi: sprint 18 (consume `VisibleClip`).
- Iconos de hechizo: sprint 07.

## Trampas conocidas

- **Portar a mano** los 125 patrones no es viable (A §6.3). No lo intentes hechizo a hechizo.
- **`MAth` y compañía**: en SWF 6 o anterior la máquina compara sin mayúsculas; en SWF 7 (todos los
  procedurales) `MAth` es `undefined`, como en Flash Player, y no se corrige.
- **El AS cuenta con 60 fps.** Las velocidades del cliente se dividen por 3 con `TRIPLEFRAMERATE`, pero
  el código de los efectos no: un paso de la máquina es un frame a 60 fps.
- **Efectos que nunca llaman a `end()`**: el sprint 18 continúa el combate con el temporizador de
  seguridad. La máquina debe marcar `done` y no colgarse.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | Efectos procedurales: programa JSON + máquina de efectos (A) u horneado con Ruffle (B) | Firmada (usuario, 10-oct-2026) | Opción A. El spike de T1 fija el IR y mide; si demostrara que A no es viable, se vuelve a preguntar antes de T3 |
| 2 | ¿Los 7 objetos procedurales de mapa y los sprites `special` usan la misma máquina? | Bajo | Sí (la opción A está firmada). Los objetos ya publican su programa (T3, `tiles/programs/<id>/`); los programas de los sprites `special` los decide el sprint 13 |
| 3 | ¿Qué devuelve la máquina por paso? | Bajo | Hojas `{piece, m, cx?, mask?, masks?}` horneadas como piezas del sprint 08 (`p<id>`, `p<id>r<ratio>`), no `{symbol, frame, m, alpha}`. Decisión provisional del orquestador (T1, ADR 0001) |
| 4 | ¿Cómo entra la lógica por `displayType` del cliente en la máquina? | Bajo | `createEffect` recibe `displayType`, `x`, `y` y ganchos `setOnInit`/`setOnEnterFrame` con `setProp`/`getProp`/`call`; evento `timeout` además de `end`, `remove`, `sound`. Decisión provisional del orquestador (T1, ADR 0001) |
| 5 | ¿Se corrigen los `MAth`/`math` de 9 efectos SWF 7? | Bajo | No: mayúsculas como Flash (SWF 7 o superior distingue), dan `undefined`. Decisión provisional del orquestador (T1, ADR 0001) |
| 6 | `GAC.applyColor/applyAnim/applyEnd` llamados desde un efecto | Bajo | No hacen nada, como en Flash (`getSpriteData` no encuentra sprite para un clip del contenedor de efectos); solo aviso. Decisión provisional del orquestador (T1, ADR 0001) |
| 7 | IR de los sprites `special` y los objetos de mapa (744 MB con el SWF entero) | Bajo | Los hechizos llevan el SWF entero (4 MB los 145); sprites y objetos, recortados por alcanzabilidad y comprimidos (T3 o sprint 13). Decisión provisional del orquestador (T1, ADR 0001). En T3, los objetos se recortan con `trimProgram` (785 KB); los 288 sprites `special` no se publican (181 MB de JSON recortado, 39 MB con gzip) y pasan al sprint 13, que decide qué ejecutar (probable recorte por `onClipEvent` concreto) |
| 8 | ¿Cómo se aprueban las trazas de T1 para T4? | Bajo | Resumen sha1 por paso en `tools/pipeline/test/rc/fixtures/spells-spike-golden.json` con el formato de `spike/scenarios.ts`. Decisión provisional del orquestador (T1, ADR 0001) |
| 9 | ¿Dónde van los tests de trazas de la máquina? | Bajo | `packages/effects-vm/test/rc/` como proyecto `effects-vm-rc` (las reglas de capas impiden importar entre `tools/pipeline` y `packages/*`); entrada = `program.json` de `spike/run.ts programs` hasta que T3 escriba `OUT/spells/`. Decisión provisional del orquestador (T4) |
| 10 | ¿Sobre qué clip corre una función llamada como método de otro? | Bajo | Desde SWF 6, sobre el clip donde se definió (destino de `stop()`, `_parent`, `getProperty("")`), como Ruffle; en SWF 5, sobre `this`. No cambia ninguna traza de los 145. Revisión de T4 (OPUS) |
| 11 | ¿Qué cuenta el check 4 de T2 (138 `end`)? | Bajo | Las 138 cadenas `end` de A §6.2 en 116 ficheros; los eventos reales son 131 (7 son variables de `202`, `302` y `507`). El test comprueba las dos cifras y 406 `remove` en 274 ficheros. Decisión provisional del orquestador (T2, rama `carril-a`) |
| 12 | Cobertura de eventos en los tests de T2 | Bajo | Por sitios de llamada (publicados, en frames muertos o huérfanos), como el test 9.6 de sprites, comparados con el total por clase de `src/spells/coverage.ts`; los procedurales se suman por las llamadas del censo. Decisión provisional del orquestador (T2, rama `carril-a`) |
| 13 | ¿Desde qué frame cuentan los `f` de los eventos? | Bajo | Desde el clip colocado: el primer tick vacío de la raíz sin eventos se descarta (`leadIn`); un frame vacío con el clip ya colocado no se descarta. Decisión provisional del orquestador (T2, rama `carril-a`) |
| 14 | Alcance de `removeMovieClip` | Bajo | Por el nivel de anidamiento del clip que lo ejecuta: sin `scope` borra el efecto y corta la grabación; con `scope: "clip"` el clip desaparece desde ese tick. Decisión provisional del orquestador (T2, rama `carril-a`) |
| 15 | Clip ancla colocado lejos del origen (`2021`) | Bajo | El meta publica `anchorOffset` (origen del clip en las coordenadas de los frames) y el runtime lo alinea con la celda, en lugar de hornear una traslación. Decisión provisional del orquestador (T2, rama `carril-a`) |
| 16 | `GAC.applyAnim`, `applyColor` y `applyAccessory` en un hechizo | Bajo | `applyAnim` no termina la grabación (a diferencia de un sprite); `applyColor` y `applyAccessory` (`315`, `2917`, `35391`, `37131`) no tiñen: el horneado sale sin tinte. Decisión provisional del orquestador (T2, rama `carril-a`) |
| 17 | SWF con nombre no numérico (`transition.swf`) | Bajo | `gfx` es cadena y la carpeta, `spells/transition`. Decisión provisional del orquestador (T2, rama `carril-a`) |
| 18 | `1481.swf` (raíz vacía con 18 animaciones de personaje) | Bajo | Sustituida por la 24 (T5): `1481` y `1056` son sprites de personaje huérfanos. Antes: aviso `ignoredExport`; los 14 avisos `emptySymbol` son legítimos. Decisión provisional del orquestador (T2, rama `carril-a`) |
| 19 | `spells/` pesa 247 MB y supera los 150 MB de A §9.9 sin contar los procedurales | Medio | Se deja WebP q92 y escala 2, como los sprites; la reducción (q80 baja un 25 %, escala 1 un 75 %) se decide en el sprint 10 (`docs/backlog.md`). Decisión provisional del orquestador (T2, rama `carril-a`) |
| 20 | ¿`_alpha = 50` lee 50 o 49,609375? | Bajo | Decidido en T5 (provisional del orquestador): 50, como Ruffle. Sin oráculo; con 49,609375 (`trunc(v * 2,55) / 256`) los 230 programas acaban y llaman a `end` en los mismos pasos, solo cambian alfas en menos de un 0,4 %. No se tocan las trazas aprobadas |
| 21 | Orden dentro del frame (`load` frente a DoAction, padre frente a hijo) | Bajo | Decidido en T5 (provisional del orquestador): el de Ruffle; ninguna diferencia visible en las 30 tiras ni frente a FFDec |
| 22 | Los 3 botones de `1214` | Bajo | Decidido en T5 (provisional del orquestador): son gráficos (misma forma en los 4 estados); el exportador convierte cada botón en un sprite de un frame con su estado *up* |
| 23 | ¿Qué horneados `special` o `randomized` pasan a programa? | Bajo | Decidido en T5 (provisional del orquestador): los 76 no procedurales con `special` o `randomized` (sin los 9 desviados ni los sprites huérfanos) llevan `needsProgram`, `program.json` y piezas; el horneado queda como escenario por defecto y, si tiene `anchor`, el ancla lo describe solo a él (se relaja el invariante `anchor`/`needsProgram`) |
| 24 | ¿Qué es `1481.swf` (y `1056.swf`)? | Bajo | Decidido en T5 (provisional del orquestador): sprites de personaje huérfanos en `clips/spells`; ningún hechizo los usa y el bueno está en `clips/sprites/`. Se publica su raíz, sin programa (`ORPHAN_SPRITES`) |
| 25 | ¿Cómo se pinta la suma de alfa de `cx` sobre una pieza? | Bajo | Decidido en T5 (provisional del orquestador): plegada en el multiplicador, `a' = a * (am + aa / 255)`, porque en Flash solo afecta a lo que cubre la forma; sumada a toda la textura pinta su rectángulo (`604`). Exacta con rellenos opacos y aproximada con semitransparentes. Regla para el pintado de los sprints 13 (piezas de sprites, la misma del README de sprites §9) y 18 |
| 26 | ¿Qué símbolos publica el `meta.json` de un procedural? | Bajo | Decidido en T3 (provisional del orquestador): un `ProgramSymbol` `{program: true, frames}` por la raíz y por cada export que exista, sin frames horneados ni eventos (los emite la máquina) |
| 27 | Paramétricos desviados (`needsProgram`): ¿horneado o programa? | Bajo | Decidido en T3 (provisional del orquestador): los dos; horneado por defecto y `program.json` con sus piezas en el mismo atlas, y el sprint 18 reproduce el programa. La 23 lo extiende a los 76 horneados aproximados |
| 28 | Escala de las piezas de programa | Bajo | Decidido en T3 (provisional del orquestador): escala 2 y sin `res` (las piezas de sprites sí lo tienen); si el sprint 18 ve hojas ampliadas borrosas, se añade después |
| 29 | ¿Cómo se detecta un morph vacío? | Bajo | Decidido en T3 (provisional del orquestador): sondeo en los ratios 0, 32768 y 65535; vacío en los tres = vacío en todos, sin rasterizar cada ratio (2 casos hoy, ambos vacíos). Se acepta el riesgo de uno visible solo en medio |
| 30 | Cifra del check `programs use only the 37 known opcodes` | Bajo | Decidido en T3 y ajustado en T5 (provisional del orquestador): se conserva el nombre; los procedurales usan 34 (faltan `ConstantPool` y `EndFunction`, que el exportador resuelve o no emite, y `GoToLabel`) y los programas de línea de tiempo añaden solo `GoToLabel` |
| 31 | ¿`program.json` comprimido? | Bajo | Decidido en T3 (provisional del orquestador): JSON sin comprimir ni ordenar claves (determinista por construcción), 8,0 MB los 230; el servidor de assets lo comprime |
