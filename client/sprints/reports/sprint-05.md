HECHO

# Sprint 05: pipeline, censo, clasificación y manifest de los 26.416 SWF

## Resumen por tarea

### T1: paquete, CLI, vendor y referencias (HECHO)

- `tools/pipeline` (`@dc/pipeline@0.1.0`) con `src/cli.ts` (`vendor`, `census`, `publish`),
  `src/config.ts` (rutas RC/OUT/BUILD/CACHE/VENDOR/PHP, `PIPELINE_VERSION`,
  `JAVA_HEAP = "-Xmx1536m"` y `javaArgs`) y `src/util/{json,hash,pool,fs}.ts`.
- `pnpm pipeline <etapa>` acepta `--rc`, `--out`, `--jobs N` (por defecto
  `min(3, availableParallelism() - 1)`, mínimo 1) y `--only <glob>`; etapa desconocida
  sale con código 2 y lista las válidas.
- Pool de workers con `worker_threads` y `execArgv: ["--import", tsx]` con la ruta de
  `tsx` resuelta de forma absoluta (los workers lanzados desde Vitest no resolvían `tsx`
  por nombre desde la raíz del repo).
- Etapa `vendor`: descarga FFDec 26.2.1, verifica `vendor.lock.json`
  (sha256 `0333b56998a55bd83f4e0deb678a811fcdc45607582b4f5dd438309c8c3ad5ce`),
  `java -Xmx1536m -jar ffdec.jar --help` sale 0, `composer install` de `arakne/swf:0.5.3`
  en `tools/pipeline/php/` y regenera `.pipeline-cache/loader_as/` con heap limitado.
  Las dos invocaciones de Java llevan `-Xmx1536m`; hay test unitario (`java.test.ts`).
- Scripts y salidas de `<ART>` copiados a `tools/pipeline/reference/{py,out}/` con
  `README.md`; `vitest.workspace.ts` con proyectos `pipeline` (unit) y `pipeline-rc`
  (`*.rc.test.ts`, `pool: "forks"`, `testTimeout: 600000`); script `test:pipeline`.
- `.gitignore`: `.pipeline-cache/`, `tools/pipeline/vendor/`, `tools/pipeline/php/vendor/`.
- `docs/versions.md`: `tsx 4.23.15`, `arakne/swf 0.5.3`, `FFDec 26.2.1`.

### T2: parser SWF en TypeScript (HECHO)

- `src/swf/{bits,header,tags,records,parse,types}.ts`: FWS/CWS (ZWS -> `ZWS no soportado`),
  RECT/MATRIX/CXFORM bit-packed, tags con longitud larga, tabla de nombres de `swflib.py`,
  `characters`, `exports`, `imports`, `initActions`, `sounds`, `bitmaps`, sprites con
  `frames` (lista de visualización tras cada ShowFrame), `labels`, `frameActions`,
  `clipActions`, `move` sin `characterId` que actualiza, tags desconocidos saltados por
  longitud, cadenas latin1/utf-8 según versión.
- Checks RC (todos en verde): `parses 10.swf header and staticR tree` (132 exports,
  `staticR` -> 215, hijo en profundidad 1 -> 214 con 21 frames y `{6: "static"}`),
  `parses g1.swf numeric exports` (498 ids, 1..579), `matrix matches python reference`
  (42 colocaciones del fixture `test/rc/fixtures/matrix-10.json`, generado con
  `uv run python -I reference/py/dumpmatrix.py <RC> <salida>`), `parses every swf under
  RC without error` (26.416 ficheros, 0 excepciones, pool con 3 workers).

### T3: desensamblador AVM1 y extracción de llamadas (HECHO)

- `src/avm1/{opcodes,iter,disasm,calls,pyformat}.ts`: `pushVals` con los 10 tipos
  (incluido el double con mitades de 32 bits intercambiadas), `iterOps` con profundidad
  entrando en `DefineFunction/2` y `With` (copia del `ConstantPool`), `disasm` con
  `normalize: true` (sin offsets, saltos `+n`, formato `repr` de Python para paridad),
  `calls()` port exacto del evaluador simbólico con `fmt` de `spritecalls.py`,
  `allActions` en el orden de la referencia.
- Test primero (rojo -> verde). Rojo capturado antes de implementar:

  ```text
  FAIL test/unit/avm1-push.test.ts > decodes push double with swapped halves
  Error: pushVals no implementado
  ```

  Tras implementar `pushVals` (y corregir el fixture a objetos etiquetados
  `{t:"num", v, int:false}`), el test quedó en verde y sigue pasando.
- Paridad RC (3 tests en verde): los 9 recuentos de llamadas sobre `clips/sprites`
  (`SOMA.playSound` 14.499/815, `GAC.applyColor` 13.334/406, `GAC.applyAnim` 12.748/966,
  `GAC.applyEnd` 5.928/855, `GAC.applyAccessory` 3.455/193, `GoToLabel` 1.358/310,
  `GAC.registerChevauchor` 51/9, `GAC.registerCarried` 21/10, `Object.registerClass`
  7.757/63); igualdad por fichero contra `dumpcalls-sprites.json` (1.231 ficheros,
  generado con `uv run python -I reference/py/dumpcalls.py`); censo de opcodes de
  `clips/spells` igual a `spellops.txt` (37 opcodes con totales y recuento de ficheros;
  eventos de clip flag 1: 523, flag 2: 394).

### T4: etapa `census` y clasificación (HECHO)

- `src/census/{types,rules,classify-gfx,classify-spell,classify-sprite,census,
  census-worker}.ts` y `census/exclusions.json` (versionado, 10 reglas que cubren las
  8 filas del sprint, en español, con `reason` y `sprint`).
- Reglas por ruta en el orden del inventario; ruta sin regla -> `error` del censo
  (no categoría `other`).
- Workers por fichero: sha1, bytes, cabecera, exports, imports agrupados, `calls` para
  `sprite`/`rider`/`spell`/`object`, `symbols` para las familias `g`/`o`, `sprite` para
  `sprite`/`rider`/raíz de `clips/sprites`, `spell` para `spell`.
- Duplicados de `o*`: agrupados por id, sha1 del cuerpo del tag en cada fichero,
  `sameContent`, `chosen` por orden de `ImportAssets` de `clips/objects.swf` (los ids
  importados sueltos `6559`, `631` y `632` ganan desde su fichero). 27 ids duplicados.
- Accesorios: `sub` `chain` (9) / `outOfChain` (3) leyendo los imports de
  `accessories.swf` (aviso `outOfChain`).
- `nonSwf`: 3.641 entradas (los PNG de `frigost_backgrounds` y los no SWF de `demonis/`).
- Caché por fichero en `.pipeline-cache/census/<sha1>.json` con etiqueta de formato
  (`<version>-c2`) e `sources.json` para `publish`; segunda ejecución sin parsear
  (`cache 25027/26416`, `parse ~300 ms`; los 1.389 restantes son ficheros con contenido
  idéntico y ruta distinta, que repasa el sha1 por diseño).
- Salida real: `census: 26416 ficheros, 0 sin categoría, 0 errores, 1021 excluidos`.
  `BUILD/census.json` y `BUILD/census-summary.txt` (totales, clases y flags).
- Checks RC (6 tests en verde): categoría para todos, totales exactos del inventario,
  clases `g`/`o` (`g`: static 695, random_variant 93, random_child 43, stop_multi 4;
  `o`: 5378/328/429/102/15/80/7; 835 y 6.310 ids únicos; 27 duplicados), hechizos
  309/145/33/2 con 128 patrones, flags de sprite (estilos 1126/80/16/9, usesColor 406,
  usesAccessory 193, hasMountLayers 14) y exclusiones con motivo.
- Snapshot `special` (no medido en la referencia): 237 ficheros, lista completa en
  `assets-out/_build/census-summary.txt`.

### T5: etapa `publish` y determinismo (HECHO)

- `src/manifest/publish.ts`: recorre `OUT` (sin `manifest.json` ni `_build/`), sha1 por
  fichero, `sources` = unión de `.pipeline-cache/<etapa>/sources.json`, `version` = 12
  primeros hex del sha1 de `stableStringify(files)`, `scales: [2]`, `stableStringify`.
- Tests en verde: `manifest version is content hash and has no timestamps` (OUT en tmp)
  y `census is byte-identical with jobs 1 and jobs 8` (dos ejecuciones con caché vacío,
  mismo sha1 de `census.json`).

## Comandos de aceptación

```text
pnpm check
  biome check .: Checked 94 files, sin errores
  tsc --noEmit (todos los paquetes): 0 errores
  depcruise: no dependency violations found (83 modules, 152 dependencies)
  vitest run --project '!pipeline-rc': Test Files 14 passed, Tests 18 passed
  (los 4 ficheros RC, 14 tests, van aparte en pnpm test:pipeline)

pnpm pipeline vendor                       (código 0; FFDec 26.2.1 + arakne/swf 0.5.3,
                                            LOADER_AS regenerado; FFDec emite avisos
                                            del detector de clases AS2, no fatales)
pnpm pipeline nada                         (código 2 y lista de etapas válidas)
pnpm pipeline census --jobs 3
  census: 26416 ficheros, 0 sin categoría, 0 errores, 1021 excluidos
  census: parse 335 ms, cache 25027/26416   (pasada con caché caliente;
                                           la primera pasada en frío parseó
                                           los 26416 ficheros con jobs 3)
pnpm pipeline publish
  publish: 0 ficheros, version 5f36b2ea2906 (assets-out solo tiene _build)
pnpm test:pipeline -- census avm1 swf-parse
  Test Files 4 passed (4), Tests 14 passed (14)
```

## Ronda de corrección 1 (revisión independiente)

1. `pnpm check` ejecutaba también el proyecto `pipeline-rc` (determinismo con 8 workers, más de 65 s y dependiente de `../Demonis`). El sprint lo pone fuera de check: ahora `vitest run --project '!pipeline-rc'`, con una línea en `docs/TESTING.md`.
2. `tools/pipeline/reference/py/__pycache__/` se habría versionado: `.gitignore` cubre `__pycache__/` y `*.pyc`.

Hallazgos opcionales, anotados en `docs/backlog.md`: código de salida de `census` con errores, test de caché en segunda pasada y caché por sha1, `parseMs`/`cacheHits` fuera de `census-summary.txt`, código muerto en `runCensus`, sha256 de `ffdec.jar` ya presente, tests más estrictos (propagación de error en el pool, las 10 reglas de exclusión), aviso de duplicados con contenido distinto.

## Desviaciones del contrato

1. Regla de `data/docs`: el patrón del inventario (`data/docs/*.swf`, esperado 827) solo
   cuadra contando el subdirectorio `data/docs/swf/` (32 ficheros); la regla quedó
   recursiva (`data/docs/.*\.swf`, igual que `data/lang`).
2. La exclusión de código se escribió como dos entradas (`preloader.swf` y
   `modules/*.swf`): la alternancia `{a,b}` del glob solo admite literales, no globs
   internos. `clips/{ground,objects}.swf` sí funciona (alternativas literales).
3. La caché de fichero queda etiquetada con `<PIPELINE_VERSION>-c2` y categoría/sub se
   recalculan siempre en el post-paso: durante el desarrollo una caché generada con
   reglas antiguas devolvió categorías obsoletas (doc 797). Con esto basta etiquetar;
   si cambian los clasificadores hay que subir la etiqueta.
4. El campo `sprite` se calcula también para los 9 clips de reto (`ui`) de la raíz de
   `clips/sprites`, para que los recuentos de referencia (1231 ficheros) sean
   reproducibles desde `census.json`.
5. `SymbolClass` del censo admite además `missing` y `shape` (exports numéricos que no
   apuntan a un `DefineSprite`); en la práctica no aparecen en las familias `g`/`o`.
6. El test `census is byte-identical with jobs 1 and jobs 8` usa `--jobs 8` porque el
   sprint lo exige por nombre; la ejecución manual del censo se hizo con `--jobs 3`
   según la regla de memoria. Sin OutOfMemoryError en ningún caso.
7. `census-summary.txt` incluye el snapshot de `special` (237 ficheros).

## Tareas pendientes de OPUS/SONNET

Ninguna: todas las tareas del sprint eran DEVIN.

## Dudas abiertas

- Pregunta abierta 1 del sprint (prioridad entre ids duplicados): aplicada la opción
  provisional (orden de `ImportAssets` de `objects.swf` + sueltos `6559`, `631`, `632`);
  se valida visualmente en el sprint 10.
- Pregunta abierta 3 (`data/docs`, `data/tutorials`): excluidos con línea en
  `docs/backlog.md`, formato por estudiar.
- Pregunta abierta 2 (SWF de muestra en CI): aplicada la opción (los tests RC solo van
  en `pnpm test:pipeline`).
- Los 1.389 "misses" de caché en la segunda pasada son ficheros distintos con el mismo
  sha1 (contenido idéntico); la entrada de caché verifica `file.path === rel`, así que
  se repasan por diseño. Coste despreciable.
