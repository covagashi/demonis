# Sprint 06: pipeline de datos (idiomas, mapas y XML de Demonis a JSON)

| Campo | Valor |
|---|---|
| Ejecutor principal | DEVIN (evaluador con semántica cerrada y paridad medible contra la referencia Python) |
| Revisión | Ninguna por tarea; pasa directo si los checks nombrados están en verde |
| Depende de | Sprint 05 con informe `HECHO` (parser SWF, desensamblador AVM1, CLI, `stableStringify`, `publish`) |
| Carril | B (pipeline de assets) |
| Acerca al modo Héroes | Indirecto: nombres de objetos, hechizos, monstruos y mapas que muestran todos los héroes |

## Objetivo

Al terminar, `pnpm pipeline data` convierte a JSON todos los SWF de datos que el cliente
necesita: las 38 familias de idioma de `es` y de `fr` (idioma de reserva), los 12.744 SWF de
mapa y el contenido XML propio de Demonis (bestiario y enciclopedia). El runtime ya no necesita
ningún SWF de datos. Se comprueba con recuentos exactos por familia, paridad byte a byte con la
referencia Python y `pnpm test:pipeline -- data`.

## Contexto mínimo

Valen todas las convenciones de "Rutas y convenciones del pipeline" del sprint 05 (`RC`, `OUT`,
`BUILD`, `CACHE`, `stableStringify`, workers, `sources.json`). `<ART>` = `docs/research/artifacts`.

### Evaluador AVM1 de datos (semántica exacta)

Los SWF de idioma y de mapa solo tienen un `DoAction` en la raíz con código en línea recta: sin
funciones ni saltos (VERIFICADO, A §5.2). El evaluador es un port de `<ART>/py/avm1eval.py` (127
líneas). Estado: pila, `constantPool`, registros y un diccionario `globals`.

| Opcode | Nombre | Efecto |
|---|---|---|
| `0x88` | ConstantPool | Sustituye el pool (cadenas UTF-8) |
| `0x96` | Push | Apila valores (tipos del sprint 05 T3; registro → valor del registro; `undefined` → `null`) |
| `0x1C` | GetVariable | Saca un nombre. `_parent`, `_root`, `this`, `System` y `_global` apilan un marcador externo `{__ext__: nombre}`; cualquier otro, `globals[nombre]` |
| `0x1D` | SetVariable | Saca valor y nombre; `globals[nombre] = valor` |
| `0x4E` | GetMember | Saca miembro y objeto. Objeto → `obj[clave(m)]`; lista → `lista[int(m)]`; otro → `null` |
| `0x4F` | SetMember | Saca valor, miembro y objeto. Objeto → `obj[clave(m)] = v`. Lista con índice entero → rellena con `null` hasta el índice y asigna; lista con clave no entera → se cuenta en `stats.list_strkey` y se descarta |
| `0x40` | NewObject | Saca nombre, número de argumentos y los argumentos. `Array` sin argumentos o con un único número → **objeto vacío** (diccionario disperso); `Array` con otros argumentos → lista; cualquier otro nombre → objeto vacío |
| `0x43` | InitObject | Saca `n` y `n` pares (valor, nombre) → objeto |
| `0x42` | InitArray | Saca `n` y `n` valores → lista, en el orden en que salen de la pila |
| `0x17` | Pop | Saca y descarta |
| `0x4C` / `0x4D` | PushDuplicate / StackSwap | Como en la especificación |
| `0x87` | StoreRegister | `reg[n] = cima` (sin sacar) |
| `0x52` / `0x3D` | CallMethod / CallFunction | Saca los operandos (método y objeto, o nombre), el número de argumentos y los argumentos; apila `null`; cuenta `stats.call`. Es la llamada `System.security.allowDomain` |
| `0x47` / `0x0A` | Add2 / Add | Suma numérica; si falla, concatena como texto |
| `0x21` | StringAdd | Concatena |
| `0x0B` / `0x0C` / `0x50` / `0x51` / `0x12` | Subtract / Multiply / Increment / Decrement / Not | Aritmética con `null` = 0 |
| `0x3C` / `0x41` | DefineLocal / DefineLocal2 | Como `SetVariable` / define a `null` si no existe |
| otro | | `stats["op_<hex>"]++`; `If`, `Jump`, `DefineFunction(2)` además `stats.controlflow++` |

`clave(m)`: si `m` es un número con valor entero, se usa `String(Math.trunc(m))` (`3.0` → `"3"`);
si es texto, tal cual. Solo se ejecutan los bloques de la raíz y los `DoInitAction`; cualquier
otro bloque cuenta en `stats.nonroot_action`. **Un fichero de datos válido termina con
`controlflow == 0` y sin `op_*`**: si no, el fichero es un error del pipeline (no se convierte a
medias).

Antes de escribir, se eliminan las variables globales cuyo valor sea un marcador externo y las
claves `FILE_BEGIN` y `FILE_END`. `FILE_END === true` tiene que haber estado presente (integridad).

### Idiomas (A §5)

- Fuente: `RC/data/lang/versions_<idioma>.txt`, una línea `&f=<familia>,<idioma>,<versión>|...`
  con 38 entradas. **El `.txt` manda** sobre `versions.swf` (en `es`, `versions.swf` va atrasado en
  13 familias). Cada entrada apunta a `RC/data/lang/swf/<familia>_<idioma>_<versión>.swf`, que
  existe siempre (VERIFICADO).
- Idiomas que convierte este sprint: `es` y `fr` (reserva). Los demás (`de, en, it, nl, pt`) se
  convierten con `--langs all`, pero no se publican por defecto.
- Salida, una por familia: `OUT/lang/<idioma>/<familia>.json` = los globales del SWF (sin
  `FILE_BEGIN` ni `FILE_END`) con `stableStringify`.
- `OUT/lang/<idioma>/manifest.json` (A §5.3):

```json
{"lang":"es","generatedFrom":"versions_es.txt",
 "families":{"items":{"version":1156,"sourceSwf":"items_es_1156.swf","sourceSha1":"...","jsonSha1":"...","bytes":2859967}}}
```

- Fusión de reserva: **no** se mezclan datos en el pipeline. El runtime (sprint 21 y siguientes)
  carga `fr` si una familia no existe en `es`. Este sprint solo deja escrita la lista de familias
  que faltan en `es` y existen en `fr` en `BUILD/lang-coverage.json`.

Recuentos esperados en `es` (VERIFICADO con la referencia; test `lang es record counts match research`):

| Familia | Variable | Qué se cuenta | Esperado |
|---|---|---|---|
| `items` v1156 | `I` | claves de `I.u` / de `I.t` | 11.932 / 123 |
| `itemstats` v1154 | `ISTA` | claves | 8.926 |
| `itemsets` | `IS` | claves | 220 |
| `crafts` | `CR` | claves | 2.411 |
| `spells` v1149 | `S` | claves | 2.388 |
| `effects` | `E` | claves | 594 |
| `monsters` v1143 | `M` | claves | 1.563 |
| `npc` | `N` | claves de `N.d` / de `N.a` | 1.216 / 10 |
| `dialog` v1152 | `D` | claves de `D.q` / de `D.a` | 5.568 / 6.306 |
| `maps` v1145 | `MA` | claves de `MA.m` / `MA.sa` / `MA.a` | 10.563 / 411 / 48 |
| `interactiveobjects` | `IO` | claves de `IO.g` / de `IO.d` | 196 / 111 |
| `skills` | `SK` | claves | 152 |
| `jobs` | `J` | claves | 39 |
| `houses` | `H` | claves de `H.h` | 1.056 |
| `quests` | `Q` | claves de `Q.q` / `Q.s` / `Q.o` | 604 / 1.035 / 4.742 |
| `classes` | `G` | claves | 12 |
| `audio` | `AUE` / `AUM` / `AUA` | claves | 766 / 42 / 20 |
| `lang` | (globales sueltas) | número de variables sin `VERSION` (el JSON la conserva: 2.786 claves) | 2.785 |

Tamaño total del JSON de `es`: 10.168 KiB sin comprimir (el `TOTAL json KB` de la referencia). Se comprueba ±2 %.

Notas (A §5.2): hay textos en francés dentro de `es`, y es el contenido real, no un error. El JSON
no debe depender del orden de inserción (lo garantiza `stableStringify`).

### Mapas (A §4)

- 12.744 SWF `RC/data/maps/<id>_<fecha>[X].swf`. La `fecha` es una cadena opaca (puede ser texto,
  por ejemplo `14000_Serre du Royalmouth - Salle finale.swf`). `X` = el servidor envía una clave
  no vacía en `GDM`; no implica que el contenido esté cifrado.
- Variables (todas presentes en los 12.744 salvo las cuatro `can*`, presentes en 12.407-12.408):
  `id`, `width`, `height`, `backgroundNum`, `ambianceId`, `musicId`, `bOutdoor`, `capabilities`,
  `mapData`, `canAggro`, `canUseObject`, `canUseInventory`, `canChangeCharac`.
- Salida `OUT/maps/<id>_<fecha>[X].json` (la fecha tal cual, con espacios incluidos; el nombre del
  fichero se normaliza solo sustituyendo `/` y `\` por `_`). La `X` del SWF se conserva en el
  nombre porque 896 mapas tienen dos SWF de la misma fecha, con y sin `X`, de contenido idéntico;
  el campo `date` va sin ella:

```json
{"id":10000,"date":"0706131721","keyed":true,"encrypted":true,"width":15,"height":17,"backgroundNum":341,
 "ambianceId":0,"musicId":128,"outdoor":true,"capabilities":98,
 "canAggro":true,"canUseObject":true,"canUseInventory":true,"canChangeCharac":true,"mapData":"771f2665..."}
```

  - `keyed` = el nombre lleva `X`.
  - `encrypted` = `mapData` solo tiene `[0-9a-fA-F]` **y** su longitud es `20 * celdas`, con
    `celdas = w*h + (w-1)*(h-1)` (R §1.1; 15x17 → 479 celdas → 9.580 caracteres). En claro, la
    longitud es `10 * celdas` con el alfabeto `a-zA-Z0-9-_`. Cualquier otra longitud es un error,
    salvo un `mapData` hexadecimal de longitud múltiplo de 20 que no cuadra con `w`x`h` (el mapa
    7787: 3.600 caracteres para 8x12), que se acepta como cifrado con un aviso no fatal en
    `BUILD/data-summary.txt`; el sprint 11 lo trata como mapa irregular.
  - Las `can*` ausentes se escriben como `null` (no se inventa un valor).
  - `mapData` se guarda tal cual. El descifrado es del runtime (sprint 11, `decryptMapData`).
- Índice `OUT/maps/index.json`: `{ "<id>": ["<fecha>", ...] }` con las fechas ordenadas y sin
  repetir. El runtime busca `<id>_<fecha>X` si `GDM` trae clave y `<id>_<fecha>` si no, como el
  cliente original.
- Recuentos esperados: 12.744 ficheros; 11.611 con `X` y 1.133 sin `X`; 1.253 ids con más de una
  fecha; cifrados 9.819; en claro con `X` 1.792; en claro sin `X` 1.133.

### Contenido XML de Demonis (D §5)

| Fuente (`RC/demonis/...`) | Salida (`OUT/demonis/...`) |
|---|---|
| `bestiary/index.xml` (`<bestiary schema="1" count="1440">` con `<monster id name min max type family areas zones>`) | `bestiary/index.json`: lista ordenada por `id` |
| `bestiary/monsters/<id>.xml` (1.440) | `bestiary/monsters/<id>.json` |
| `encyclopedia/drops.xml` (`<drops><item id/>...`) | `encyclopedia/drops.json`: lista de ids ordenada |

Ejemplo real de `monsters/100.xml` (recortado):

```xml
<monster id="100" name="Fire Beule" gfx="1139" type="Autre monstre" family="pnjs" portrait="portraits/1139.png">
  <locations></locations>
  <context enabled="true" multiplier="2" prospecting="true" pity="10"></context>
  <grade index="1" level="20">
    <stat name="Vie" value="200" icon="pv"></stat> ...
    <resistance name="Feu" value="100" icon="rfp"></resistance> ...
  </grade> ...
</monster>
```

El esquema completo **no está medido**: la T3 empieza con un censo de etiquetas y atributos en
los 1.440 ficheros. Los atributos numéricos se convierten a número y `"true"`/`"false"` a
booleano, solo cuando el censo demuestra que el atributo es siempre de ese tipo. Las imágenes
(`portraits/*.png`, `stats/*.png`) **no** son de este sprint: las convierte el 07.

## Entregables

| Ruta | Qué es |
|---|---|
| `tools/pipeline/src/avm1/eval.ts` | Evaluador de datos (tabla de opcodes de arriba) |
| `tools/pipeline/src/data/{lang,maps,demonis-xml}.ts` | Etapas `data-lang`, `data-maps`, `data-demonis` |
| `tools/pipeline/src/cli.ts` | Añade `data` (las tres), `data-lang`, `data-maps` y `data-demonis` |
| `tools/pipeline/reference/py/langdump.py`, `mapdump.py` | Volcado de referencia para la paridad (nuevos, de este sprint) |
| `tools/pipeline/test/unit/avm1-eval.test.ts` | Tests del evaluador con bytecode construido a mano |
| `tools/pipeline/test/rc/data-*.rc.test.ts` | Tests contra `RC` |
| `OUT/lang/{es,fr}/**`, `OUT/maps/**`, `OUT/demonis/{bestiary,encyclopedia}/**` | Salidas (no versionadas) |
| `BUILD/lang-coverage.json`, `BUILD/data-summary.txt` | Informes de build |
| `sprints/reports/sprint-06.md` | Informe |

## Tareas

### T1: evaluador AVM1 de datos (DEVIN, semántica cerrada)

- **Lectura:** este sprint ("Evaluador AVM1 de datos"); `<ART>/py/avm1eval.py`; sprint 05 T3
  (tipos de `Push`); `tools/pipeline/src/avm1/opcodes.ts`.
- **Pasos:**
  1. `eval.ts`: `evaluateData(swf: SwfFile): { globals: Record<string, Json>; stats: Record<string, number> }`
     con la tabla exacta de opcodes. Representación: objetos JS planos con prototipo nulo
     (`Object.create(null)`), así que una clave `"__proto__"` o `"constructor"` es una clave más.
  2. `assertDataFile(stats)`: lanza `Error("no es un SWF de datos: <stats>")` si
     `controlflow > 0` o hay algún `op_*`.
  3. Script de paridad `reference/py/langdump.py <rc> <idioma> <salida>` (envoltura de
     `langall.py` que escribe un JSON por familia con `json.dumps(..., ensure_ascii=False, sort_keys=True, separators=(",",":"))`)
     y `reference/py/mapdump.py <carpeta> <salida>` (lo mismo con `avm1eval.evaluate` por mapa).
- **Checks nombrados (`test/unit/avm1-eval.test.ts`):**
  - `new Array() without args becomes a sparse object`
  - `InitArray pops values in stack order`
  - `numeric member keys are normalized (3.0 -> "3")`
  - `SetMember with string key on a list is counted and dropped`
  - `control flow marks the file as non data`
- **Test primero:** sí (los 5 tests en rojo antes de implementar, salida en el informe).

### T2: etapa `data-lang` (DEVIN, mecánico con paridad)

- **Lectura:** este sprint ("Idiomas"); `<ART>/py/langall.py`; `<ART>/out/langall_es.txt`;
  sprint 05 ("Formato de `manifest.json`").
- **Pasos:**
  1. Leer `versions_<idioma>.txt`, comprobar que empieza por `&f=` y separar por `|` y `,`.
  2. Para cada familia, en workers: evaluar, comprobar `FILE_END`, quitar `FILE_BEGIN`/`FILE_END`
     y los marcadores externos, y escribir el JSON y su entrada del manifest.
  3. `--langs es,fr` por defecto; `--langs all` para los 7.
  4. `BUILD/lang-coverage.json`: `{ "es": { "missing": [...], "fromFr": [...] } }`.
  5. Declarar `sources` (los `.txt` y los SWF leídos) para `publish`.
- **Checks nombrados (`test/rc/data-lang.rc.test.ts`):**
  - `lang es has 38 families and versions match txt`
  - `lang es record counts match research` (tabla de recuentos)
  - `lang es json equals python reference` (igualdad de objetos parseados, familia por familia,
    contra `langdump.py`)
  - `lang es total size is about 10.2 MB` (±2 %)
  - `lang fr has 38 families`
- **Test primero:** no.

### T3: etapa `data-demonis` (DEVIN, censo y conversión con esquema medido)

- **Lectura:** este sprint ("Contenido XML de Demonis"); un `monsters/<id>.xml` real; la
  documentación de `fast-xml-parser`.
- **Pasos:**
  1. Dependencia fijada `fast-xml-parser` (versión exacta en `docs/versions.md`).
  2. Censo: recorre los 1.440 `monsters/*.xml`, `index.xml` y `drops.xml`, y escribe
     `BUILD/demonis-xml-schema.json` con cada ruta de etiqueta, sus atributos, el tipo observado
     de cada atributo (`int`, `number`, `bool`, `string`) y cuántas veces aparece. Pega el resumen
     en el informe.
  3. Conversión tipada según ese esquema, con estos tipos:
     `MonsterIndexEntry {id, name, min, max, type, family, areas, zones}` y
     `Monster {id, name, gfx, type, family, portrait, locations: ..., context: {...}, grades: [{index, level, stats: [{name, value, icon}], resistances: [{name, value, icon}]}], ...}`.
     Las claves que el censo encuentre y no estén en estos tipos se añaden al tipo (no se descartan).
  4. Una etiqueta o atributo que no estaba en el censo hace fallar la conversión con un mensaje
     que nombre el fichero.
  5. Entidades: el texto `\&apos;` real del índice (`Aboub L\&apos;Antisocial`) se decodifica
     como lo haría el XML estándar (`L\'Antisocial`); la barra invertida se conserva porque está
     en el dato.
- **Checks nombrados (`test/rc/data-demonis.rc.test.ts`):**
  - `bestiary index has 1440 monsters sorted by id`
  - `every monster xml converts and matches index ids`
  - `monster 100 is Fire Beule with gfx 1139 and grade 1 level 20`
  - `drops json is a sorted list of item ids`
- **Test primero:** no.

### T4: etapa `data-maps` (DEVIN, mecánico con recuentos exactos)

- **Lectura:** este sprint ("Mapas"); `<ART>/py/mapcensus.py`; `<ART>/out/mapcensus.txt`;
  `docs/research/04-reglas-cliente.md` §1.1 (número de celdas).
- **Pasos:**
  1. Para cada SWF de `data/maps`: evaluar, validar `assertDataFile`, construir el JSON de arriba
     y calcular `keyed` y `encrypted`.
  2. Validación de `mapData`: longitud `20*celdas` en hex o `10*celdas` en el alfabeto de celda. Si
     no cumple ninguna, error con el nombre del fichero.
  3. Escribir `OUT/maps/index.json`.
  4. `BUILD/data-summary.txt` con los recuentos de "Mapas".
- **Checks nombrados (`test/rc/data-maps.rc.test.ts`):**
  - `maps: 12744 files converted with 0 errors`
  - `maps: keyed and encrypted counts match research` (11.611 / 1.133 / 9.819 / 1.792)
  - `maps: 10000_0706131721 fields` (15, 17, 341, 0, 128, `true`, 98, longitud 9.580, `encrypted: true`)
  - `maps: index lists 1253 ids with several dates`
  - `maps json equals python reference on a fixed sample of 200` (muestra fija: los 200 primeros
    nombres en orden alfabético)
- **Test primero:** no.

### T5: integración y determinismo (DEVIN, mecánico)

- **Lectura:** sprint 05 T5.
- **Pasos:**
  1. `pnpm pipeline data` ejecuta `data-lang`, `data-demonis` y `data-maps`, y declara `sources`.
  2. Caché por `sha1` de origen, como en el censo.
  3. `pnpm pipeline publish` incluye las nuevas salidas en `manifest.json`.
- **Checks nombrados:**
  - `test/rc/data-determinism.rc.test.ts` → `data outputs are byte-identical with jobs 1 and jobs 8`
    (sobre `lang/es` y una muestra de 500 mapas).
  - Comando: `pnpm pipeline data` termina con
    `data: lang es=38 fr=38, maps=12744, bestiary=1440, 0 errores`.
- **Test primero:** no.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| 5 tests del evaluador | `tools/pipeline/test/unit/avm1-eval.test.ts` | Semántica exacta de AVM1 de datos |
| `lang es record counts match research` y 4 más | `tools/pipeline/test/rc/data-lang.rc.test.ts` | Idiomas (test 9.7 de A) |
| `maps: keyed and encrypted counts match research` y 4 más | `tools/pipeline/test/rc/data-maps.rc.test.ts` | Mapas (test 9.7 de A) |
| `bestiary index has 1440 monsters sorted by id` y 3 más | `tools/pipeline/test/rc/data-demonis.rc.test.ts` | XML de Demonis |
| `data outputs are byte-identical with jobs 1 and jobs 8` | `tools/pipeline/test/rc/data-determinism.rc.test.ts` | Reproducibilidad |

## Criterios de aceptación

```bash
pnpm check                                   # verde
pnpm pipeline data                           # "data: lang es=38 fr=38, maps=12744, bestiary=1440, 0 errores"
pnpm pipeline publish                        # manifest con lang/, maps/ y demonis/
pnpm test:pipeline -- data                   # todos en verde
```

## Fuera de alcance

- Imágenes de Demonis (`portraits`, `stats`, `images`, `commands`, `classes`), iconos y audio: sprint 07.
- Descifrar `mapData` y decodificar celdas: sprint 11 (`decryptMapData`, `decodeCell`).
- Comparar el mapa de disco con el de red (`GD`): sprint 10, cuando el bot del sprint 04 esté `HECHO`.
- Cargar los JSON en el runtime y la reserva `fr`: sprint 21 y siguientes (`LangData` de C4).
- `data/docs` y `data/tutorials`: excluidos en el censo (sprint 05).

## Trampas conocidas

- **Arrays de AS2 como diccionarios.** `new Array()` sin argumentos se usa con claves de texto y con
  huecos (`VERSIONS['es']`, `ISTA`). Convertirlo a lista JSON llena el fichero de `null` o pierde claves.
- **Prototipo de los objetos.** Con objetos JS normales, una clave `__proto__` cambia el prototipo
  en lugar de guardarse. Usar `Object.create(null)` y escribir con `stableStringify`.
- **Double de AVM1** con las mitades intercambiadas (sprint 05). Si los recuentos cuadran pero
  algún valor decimal sale absurdo, es esto.
- **Nombres de mapa con espacios y texto** en la parte de la fecha. No usar la fecha como número.
- **`versions.swf` atrasado** en `es`: usar siempre el `.txt`.
- **Textos en francés dentro de `es`**: son contenido real, no hay que "arreglarlos".

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | ¿Publicar también `de, en, it, nl, pt`? | Bajo | No; se convierten con `--langs all` pero solo se publican `es` y `fr` |
| 2 | Política de reserva cuando falta una familia en `es` (A §5.3 la marca como INFERIDA) | Bajo | Cargar la de `fr`; la decide el runtime, no el pipeline |
| 3 | `GD` del servidor puede hacer innecesarios los JSON de mapa en runtime (A §4.3) | Bajo | Se convierten igual: previsualizar sin servidor y test de paridad disco/red |
| 4 | Cadenas literales de `Push` de los SWF de datos (versión 6) | Bajo | Se decodifican como UTF-8, no como latin1: la referencia Python dejaba mojibake (`NÂ°243`) en 633 cadenas de `es`. Reversible pasando `"latin1"` en `evaluateData`. Decisión provisional del orquestador |
| 5 | Nombre de las salidas de mapa | Bajo | `<id>_<fecha>[X].json`: 896 mapas tienen variante con y sin `X` en la misma fecha. Decisión provisional del orquestador |
| 6 | Mapa 7787 (`mapData` de 3.600 caracteres para 8x12) | Bajo | Se acepta como cifrado con aviso; el sprint 11 lo carga como mapa irregular. Decisión provisional del orquestador |
