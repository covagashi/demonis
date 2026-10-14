HECHO

# Sprint 06: pipeline de datos (idiomas, mapas y XML de Demonis a JSON)

## Resumen por tarea

### T1: evaluador AVM1 de datos (HECHO)

- `tools/pipeline/src/avm1/eval.ts`: `evaluateData(swf)`, `evaluateBlocks(bloques, codificación?)`, `assertDataFile(stats)` e `isExternalMarker`. Tabla de opcodes del sprint portada de `avm1eval.py`; objetos con prototipo nulo (`__proto__` y `constructor` son claves normales); `new Array()` sin argumentos o con un único número da un objeto disperso; las claves de miembro enteras se normalizan (`3.0` a `"3"`); `SetMember` con clave de texto sobre lista se cuenta en `list_strkey` y se descarta.
- `stableStringify` creaba los objetos de salida con `{}`: una clave `__proto__` cambiaba el prototipo y desaparecía. Ahora usa `Object.create(null)` (test nuevo en `json.test.ts`).
- Test primero. Salida en rojo antes de implementar (stub que lanza `evaluateBlocks no implementado`):

  ```text
  pnpm vitest run --project pipeline avm1-eval
   ❯ pipeline test/unit/avm1-eval.test.ts (9 tests | 9 failed)
     × avm1-eval > new Array() without args becomes a sparse object
       → evaluateBlocks no implementado
     × avm1-eval > InitArray pops values in stack order
     × avm1-eval > numeric member keys are normalized (3.0 -> "3")
     × avm1-eval > SetMember with string key on a list is counted and dropped
     × avm1-eval > control flow marks the file as non data
     (y los 4 extras, con el mismo error)
  ```

  Tras implementar: 9 de 9 en verde (los 5 nombrados del sprint más 4 extras: marcadores externos, claves `__proto__`, ConstantPool UTF-8 con registros y `CallMethod`, `Add2` con caída a texto).
- `reference/py/langdump.py`, `mapdump.py` y `datapatch.py` (ver desviación 1).

### T2: etapa `data-lang` (HECHO)

- `src/data/{lang,lang-worker,common}.ts`. Lee `versions_<idioma>.txt` (manda sobre `versions.swf`), un worker por SWF, escribe `OUT/lang/<idioma>/<familia>.json` y `manifest.json` por idioma (`version`, `sourceSwf`, `sourceSha1`, `jsonSha1`, `bytes`), `BUILD/lang-coverage.json` y `sources.json` para `publish`. `--langs es,fr` por defecto y `--langs all` para los 7. Comprueba `FILE_END === true` y quita `FILE_BEGIN`/`FILE_END` y los marcadores externos.
- Caché por sha1 del origen en `.pipeline-cache/data-lang/index.json`; la etiqueta incluye un hash del código que produce los JSON, así que cambiar el evaluador, el parser SWF o las etapas invalida la caché sola (descubierto al cambiar la decodificación: la primera caché devolvió JSON viejos).
- `BUILD/lang-coverage.json`: ningún idioma tiene familias que falten (los 7 `.txt` traen las mismas 38).

### T3: etapa `data-demonis` (HECHO)

- `src/data/{demonis-xml,demonis-xml-convert,demonis-xml-worker}.ts`, dependencia `fast-xml-parser 5.11.1` (fila en `docs/versions.md`).
- Censo de los 1.442 ficheros (1.440 fichas, `index.xml`, `drops.xml`), escrito en `BUILD/demonis-xml-schema.json`:

  ```text
  /bestiary                        1  count:int schema:int generated:string
  /bestiary/monster             1440  id,min,max:int  name,type,family:string  areas,zones:string(447)/vacío(993)
  /drops/item                   3780  id:int
  /monster                      1440  id,gfx:int  name,type,family:string  portrait:string(1430)/vacío(10)
  /monster/locations            1440
  /monster/locations/location   1181  kind,name:string
  /monster/context              1440  enabled,prospecting:bool  multiplier,pity:int
  /monster/grade                7463  index:int  level:int(7401)/vacío(62)
  /monster/grade/stat         104002  name,icon:string  value:int(103478)/vacío(524)
  /monster/grade/resistance    51170  name,icon:string  value:int
  /monster/grade/drop         109437  id,pp:int  name,source,quantity:string  rate:int(17726)/number(91092)/vacío(619)
  ```

- El esquema tipado (`SCHEMA` en `demonis-xml-convert.ts`) sale de ese censo. Etiqueta, atributo o texto fuera del censo, atributo ausente o valor que no es del tipo: error con el nombre del fichero (test unitario). Un test RC comprueba que el censo real coincide con `SCHEMA`.
- El texto `Aboub L\&apos;Antisocial` queda como `Aboub L\'Antisocial` (entidad decodificada, barra invertida conservada).
- Tipos añadidos a los que daba el sprint: `drops` por grado (`MonsterDrop`), `portrait` vacío en 10 fichas, `rate` decimal.

### T4: etapa `data-maps` (HECHO)

- `src/data/{maps,maps-worker}.ts`. 12.744 SWF a `OUT/maps/<id>_<fecha>[X].json` (ver desviación 2), índice `OUT/maps/index.json`, `BUILD/data-summary.txt`.
- Recuentos exactos (coinciden todos con el sprint): 12.744 ficheros, 0 errores; con `X` 11.611, sin `X` 1.133; cifrados 9.819; en claro con `X` 1.792; en claro sin `X` 1.133; 10.595 ids; 1.253 ids con más de una fecha. Las `can*` ausentes (337 mapas) salen como `null`.
- `10000_0706131721X`: 15x17, `backgroundNum` 341, `ambianceId` 0, `musicId` 128, `outdoor` `true`, `capabilities` 98, `mapData` de 9.580 caracteres, `encrypted` `true`.

### T5: integración y determinismo (HECHO)

- `pnpm pipeline data` ejecuta las tres etapas y `data-lang`, `data-maps`, `data-demonis` por separado. `publish` incluye las salidas: 14.265 ficheros (78 de `lang/`, 12.745 de `maps/`, 1.442 de `demonis/`) y 27.860 entradas en `sources`.
- Segunda pasada con la caché caliente: 0 convertidos y 6,4 s en total.

## Comandos de aceptación

```text
pnpm check
  biome check .: Checked 152 files in 73ms. No fixes applied.
  tsc --noEmit (todos los paquetes): 0 errores
  depcruise: no dependency violations found (145 modules, 352 dependencies)
  vitest run --project '!pipeline-rc': Test Files 26 passed (26), Tests 80 passed (80)

pnpm pipeline data --jobs 2
  data-lang: es=38 fr=38, 76 convertidas, 0 de caché, 0 errores
  data-demonis: bestiary=1440, monsters=1440, drops=3780 (0 convertidos, 1440 de caché), 0 errores
  data-maps: 12744 mapas (12744 convertidos, 0 de caché), 0 errores, 1 avisos
  data: lang es=38 fr=38, maps=12744, bestiary=1440, 0 errores

pnpm pipeline publish
  publish: 14265 ficheros, version 856af21ceb3c

DC_JOBS_HIGH=2 pnpm test:pipeline
  Test Files 8 passed (8), Tests 33 passed (33), Duration 79.87s
  (data-lang 7, data-maps 6, data-demonis 5, data-determinism 1, más los 14 del sprint 05)
```

## Paridad con la referencia Python

| Comprobación | Resultado |
|---|---|
| `es`: familias comparadas con `langdump.py` (igualdad profunda de objetos parseados) | 38 de 38 iguales |
| Recuentos de `es` (18 familias de la tabla del sprint) | todos iguales, salvo dos cifras del sprint (desviación 3) |
| Tamaño del JSON de `es` | 10.412.946 bytes (10.168 KiB, el `TOTAL json KB` de `langall_es.txt`); el test admite ±2 % |
| `fr` | 38 familias, 10.502.348 bytes |
| Mapas: muestra fija de 200 (los 200 primeros nombres en orden alfabético) contra `mapdump.py` | 200 de 200 iguales |
| Mapas: 12.744 SWF | recuentos exactos de "Mapas" |
| Determinismo: `lang/es` + 500 mapas, `jobs 1` frente a `jobs 2` (hash del árbol de salida) | idéntico |

## Desviaciones del contrato

1. **Cadenas literales de `Push` en UTF-8, no en latin1.** `swflib.push_vals` (y por tanto `avm1eval.py` y el `pushVals` del sprint 05) lee las cadenas literales del tipo 0 como latin1, mientras que el `ConstantPool` lo lee como UTF-8. Los SWF de datos son versión 6 (13.042 de 13.042), así que sus cadenas son UTF-8, y la referencia deja mojibake: `N°243` sale como `NÂ°243`, `« Inferno »` como `Â« Inferno Â»`, `(raya larga)` como `â\x80\x94`. Afecta a 633 cadenas de `es` repartidas en 5 familias (`items` 499, `dialog` 102, `lang` 16, `quests` 15, `spells` 1). Se decodifican como UTF-8 en el evaluador (`pushVals` ganó un parámetro `encoding` con latin1 por defecto, así que el desensamblador del sprint 05 no cambia) y `reference/py/datapatch.py` aplica lo mismo a la referencia de los dos volcados, con `swflib.py` y `avm1eval.py` intactos. Un test (`lang es string literals are utf-8`) falla si reaparece `Â°`, `Â«` o U+FFFD. Si el usuario prefiere la paridad literal con el `avm1eval.py` original, basta pasar `"latin1"` en `evaluateData`. Texto propuesto para `docs/decisions.md` (documento protegido): "Sprint 06: las cadenas literales de Push de los SWF de datos (versión >= 6) se decodifican como UTF-8. La referencia Python las leía como latin1 y producía mojibake en 633 cadenas de `es`. Impacto bajo".
2. **Nombre de las salidas de mapa: `<id>_<fecha>[X].json`, no `<id>_<fecha>.json`.** 896 mapas tienen dos SWF con la misma fecha, uno con `X` y otro sin ella, con contenido idéntico (comprobado campo a campo). Con el nombre del sprint, 896 salidas chocarían y no habría 12.744 ficheros. La `X` final se conserva en el nombre del JSON (el campo `date` sigue sin ella, y `keyed` la refleja); el runtime elige `<id>_<fecha>X` si `GDM` trae clave y `<id>_<fecha>` si no, igual que el cliente original, y cualquiera de las dos vale. `index.json` lista las fechas sin repetir, como pedía el sprint.
3. **Dos cifras del sprint no cuadran con la referencia ni con los datos.** `audio`: `AUA` tiene 20 ids (`langall_es.txt` dice `AUA = {<20 ids 12..6>`), no 21. `lang`: 2.785 variables es sin contar `VERSION` (que toda familia define y se conserva en el JSON); el fichero tiene 2.786 claves. Los tests comprueban 20 y 2.786 menos `VERSION`. Propuesta de corrección del sprint: "`AUE` / `AUM` / `AUA` = 766 / 42 / 20" y "número de variables sin `VERSION` = 2.785".
4. **"Unos 10,2 MB" son 10.168 KiB** (el `TOTAL json KB` de la referencia, que el sprint llama MB). El test usa `10168 * 1024` bytes con ±2 %; contado en MiB (9,93) o en MB decimales (10,41) no cabría en el 2 % de 10,2.
5. **Mapa 7787 (`7787_0706131721X`)**: `mapData` de 3.600 caracteres hex para 8x12 (173 celdas, 3.460 esperados). El sprint pide error, pero también 12.744 ficheros y 0 errores y 9.819 cifrados (que lo incluye). Se acepta como cifrado con un aviso (no fatal) listado en `BUILD/data-summary.txt`; cualquier longitud que no sea múltiplo de 20 (hex) o de 10 sigue siendo error. Pendiente para el sprint 11: decidir qué hacer al descifrar ese mapa.
6. **Atributos vacíos del XML**: el censo muestra `level`, `value` y `rate` vacíos en algunos grados (62, 524 y 619 casos). Se convierten a `null` en lugar de dejarlos como texto, que rompería el tipo numérico del resto. `areas`, `zones` y `portrait` vacíos se conservan como cadena vacía. El censo añade un tipo observado `empty` a los cuatro que daba el sprint.
7. **Caché con hash de código** en lugar de una etiqueta fija (ver T2), y `StageCache` en un único `index.json` por etapa (12.744 entradas de mapa no caben bien en 12.744 ficheros sueltos).
8. **`jobs` de los tests**: los tests nuevos usan `DC_JOBS` (por defecto 2) y `DC_JOBS_HIGH` (por defecto 8, que es lo que pide el nombre del test). Aquí se ejecutó todo con `DC_JOBS_HIGH=2` por la RAM compartida; `census-determinism.rc.test.ts` lee ahora la misma variable (cambio de una línea). Los tests del sprint 05 `avm1`, `swf-parse` y `census` siguen usando 3 workers de Node.
9. `--only` no se aplica a `data-lang` ni a `data-demonis` (solo a `data-maps`, más `limit` por API para la muestra de 500).

## Tareas pendientes de OPUS/SONNET

Ninguna: todas las tareas eran DEVIN.

## Dudas abiertas

- Desviación 1: ¿se acepta UTF-8 en las cadenas literales? Es el cambio con más efecto en el contenido (633 cadenas) y es reversible con un argumento.
- Desviación 2: ¿el runtime del sprint 11 quiere el nombre con `X`, o prefiere un único fichero por `<id>_<fecha>` (dejando fuera los 896 duplicados)? Cambiarlo es una línea en `mapOutName`.
- Desviación 5: el mapa 7787 (¿mapa de pruebas con las dimensiones mal puestas?).
- Los idiomas `de, en, it, nl, pt` solo se convierten con `--langs all`; `publish` publica todo lo que haya en `OUT`, así que quien los convierta los publica. Pregunta abierta 1 del sprint sin resolver (anotada en `docs/backlog.md`).
- Observaciones de formato y pendientes menores en `docs/backlog.md` (sección "Sprint 06").

## Decisiones provisionales del orquestador (impacto bajo, pendientes de firma del usuario)

1. Literales `Push` leídos como UTF-8 (no latin1): se mantiene. La referencia Python dejaba mojibake (`NÂ°`) en 633 cadenas de `es`; UTF-8 es lo correcto para el cliente.
2. Nombre de salida de mapas `<id>_<fecha>[X].json`: se mantiene, porque 896 mapas tienen variante con y sin X en la misma fecha.
3. Mapa 7787 (`mapData` de 3.600 caracteres para 8x12): se acepta con aviso; se revisa en el sprint 11 al cargar celdas.
