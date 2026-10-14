# Sprint 05: pipeline, censo, clasificación y manifest de los 26.416 SWF

| Campo | Valor |
|---|---|
| Ejecutor principal | DEVIN (parser binario, CLI y clasificación con reglas cerradas y salida comprobable por comando) |
| Revisión | Ninguna por tarea; pasa directo si los checks nombrados están en verde |
| Depende de | Sprint 00 con informe `HECHO` |
| Carril | B (pipeline de assets) |
| Acerca al modo Héroes | No directamente: es la base de todos los assets que verá cada héroe |

## Objetivo

Al terminar existe `tools/pipeline` con un CLI (`pnpm pipeline <etapa>`), un parser SWF y un
desensamblador AVM1 propios en TypeScript, y la etapa `census`, que recorre los 26.416 SWF del
cliente Demonis y asigna a cada fichero una categoría y a cada símbolo relevante una clase.
El resultado es `assets-out/_build/census.json`, con 0 ficheros sin categoría, 0 errores de
parseo y una lista explícita de exclusiones con motivo (test 9.1 de A). Además existe la etapa
`publish`, que escribe `assets-out/manifest.json` (C6) con hashes deterministas. Se comprueba con
`pnpm pipeline census`, `pnpm pipeline publish` y `pnpm test:pipeline -- census`.

## Contexto mínimo

### Rutas y convenciones del pipeline (valen para los sprints 05 a 10)

| Nombre | Valor | Nota |
|---|---|---|
| `RC` | `../Demonis/03-retro/resources/app/retroclient` (relativa a la raíz del repo) | Se puede cambiar con la variable `DC_RC` o `--rc <ruta>`. Solo lectura |
| `OUT` | `assets-out/` | Ya está en `.gitignore` (sprint 00) |
| `BUILD` | `assets-out/_build/` | Informes de build (censo, verificación). **Ampliación de C6**: no se distribuye; el sprint 31 la excluye del paquete |
| `CACHE` | `.pipeline-cache/` | Caché incremental por etapa y `sha1` del SWF. Se añade a `.gitignore` |
| `VENDOR` | `tools/pipeline/vendor/` | FFDec descargado; no versionado (se añade a `.gitignore`) |
| `PHP` | `tools/pipeline/php/` | `composer.json` y `composer.lock` versionados; `php/vendor/` no versionado |

- **JSON estable**: toda salida JSON se escribe con `stableStringify` (claves ordenadas por
  orden de código Unicode, sin espacios, `\n` final). Las listas conservan su orden, que siempre
  se fija ordenando por ruta o por id antes de escribir. Nada de fechas ni rutas absolutas en las
  salidas.
- **Paralelismo**: `--jobs N` (por defecto `os.availableParallelism() - 1`). El resultado no puede
  depender de `N`: los trabajadores devuelven resultados y el proceso principal los ordena antes
  de escribir.
- **Rutas en las salidas**: relativas a `RC`, con separador `/`.
- **Números**: coordenadas en px de Flash (twips / 20). Matrices como `[a, b, c, d, tx, ty]`
  con la convención de PixiJS (`x' = a*x + c*y + tx`, `y' = b*x + d*y + ty`). En SWF:
  `a = ScaleX`, `b = RotateSkew0`, `c = RotateSkew1`, `d = ScaleY`, `tx = TranslateX/20`,
  `ty = TranslateY/20`. `a..d` se redondean a 6 decimales; `tx, ty` son exactos (múltiplos de 0,05).
- **Python**: los scripts de referencia de la investigación se ejecutan siempre con
  `uv run python -I <script>`.

### Inventario real de `RC` (VERIFICADO el 10-oct-2026 con `find`)

26.416 SWF en total. Reglas de categoría por ruta, **la primera que coincide gana**. La columna
"esperado" es el número exacto de ficheros que debe dar el censo.

| # | Patrón (relativo a `RC`) | Categoría | `sub` | Esperado |
|---|---|---|---|---|
| 1 | `clips/gfx/g1.swf`, `clips/gfx/g2.swf` | `ground` | nombre del fichero | 2 |
| 2 | `clips/gfx/g2_frigost1y2.swf`, `clips/gfx/g3_frigost3.swf` | `background` | `frigostLib` | 2 |
| 3 | `clips/gfx/frigost_backgrounds/*.swf` | `background` | `frigost` | 921 |
| 4 | `clips/gfx/o<n>.swf` (n = 1..12) | `object` | nombre del fichero | 12 |
| 5 | `clips/gfx/cell.swf` | `ui` | `interactionCells` | 1 |
| 6 | `clips/sprites/accessories/*.swf` | `accessory` | `chain` o `outOfChain` (ver abajo) | 12 |
| 7 | `clips/sprites/chevauchor/*.swf` | `rider` | | 86 |
| 8 | `clips/sprites/demonis-creatures/*.swf` | `sprite` | `creature` | 9 |
| 9 | `clips/sprites/[0-8].swf` | `ui` | `challengeClip` | 9 |
| 10 | `clips/sprites/*.swf` (resto) | `sprite` | `actor` | 1222 |
| 11 | `clips/auras/*.swf` | `sprite` | `aura` | 5 |
| 12 | `clips/spells/icons/up/*.swf`, `clips/spells/icons/back/*.swf` | `spellIcon` | `up` / `back` | 675 + 3 |
| 13 | `clips/spells/*.swf` | `spell` | | 489 |
| 14 | `clips/items/<tipo>/*.swf` (125 carpetas) | `item` | `<tipo>` | 6899 |
| 15 | `clips/artworks/<grupo>/**/*.swf` | `artwork` | `<grupo>` (big, breeds, faces, illu, mini, servers, symbols) | 1350 |
| 16 | `clips/cinematics/*.swf` | `cinematic` | | 40 |
| 17 | `clips/maps/*.swf` | `ui` | `worldMap` | 5 |
| 18 | `clips/{alignments,challenges,emblems,emotes,evenementials,extra,gifts,jobs,points,smileys}/**/*.swf` | `ui` | nombre de la carpeta | 29+48+178+21+52+11+18+38+10+25 = 430 |
| 19 | `clips/ground.swf`, `clips/objects.swf` | `rsl` | | 2 |
| 20 | resto de `clips/*.swf` (cells, circle, crafter, defaultcc, demonangel, effectsicons, fallenDemonAngel, flag, forbidden, gift, highlight, ready, smileys, statesicons) | `ui` | `effectsIcons` y `statesIcons` para esos dos; `battlefield` para el resto | 14 |
| 21 | `data/maps/*.swf` | `map` | | 12744 |
| 22 | `data/lang/**/*.swf` | `lang` | `versions` para `versions.swf`; `family` para el resto | 299 |
| 23 | `data/docs/*.swf` | `doc` | | 827 |
| 24 | `data/tutorials/*.swf` | `tutorial` | | 114 |
| 25 | `demonis/achievements/**/*.swf` | `demonis` | `achievement` | 233 |
| 26 | `demonis/ui/*.swf` | `demonis` | `ui` | 5 |
| 27 | `audio/*.swf` | `sound` | `effects` / `musics` | 2 |
| 28 | `loader.swf` | `ui` | `loader` | 1 |
| 29 | `preloader.swf`, `modules/*.swf` | `other` | `code` | 3 |

Totales por categoría (test `census: category totals match inventory`): `sprite` 1236, `rider`
86, `accessory` 12, `ground` 2, `background` 923, `object` 12, `spell` 489, `spellIcon` 678,
`item` 6899, `artwork` 1350, `cinematic` 40, `map` 12744, `lang` 299, `sound` 2, `doc` 827,
`tutorial` 114, `demonis` 238, `rsl` 2, `ui` 460, `other` 3. Suma 26.416.

Las categorías amplían la lista de A §9 (test 9.1) con `rider`, `doc`, `tutorial`, `demonis`,
`rsl` y `other`; no se elimina ninguna.

Firmas de compresión reales (VERIFICADO): `CWS` 20.548, `FWS` 5.868, **ningún `ZWS`**. Versiones
SWF presentes: 6 (14.452), 7 (5.536), 8 (2.662), 9 (2.237), 10 (2), 12 (9), 15 (1.442), 37 (3) y
43 (73). El parser acepta cualquier versión; para `ZWS` lanza un error claro (`ZWS no soportado`)
que el censo cuenta como error de parseo (hoy no hay ninguno).

Accesorios en la cadena RSL (A §2.1): `accessories.swf` importa `[Link a1]`..`[Link a8]`, así que
`accessories.swf` y `a1.swf`..`a8.swf` son `sub: "chain"` (9). `a_capes_frigost.swf`,
`a_chapeaux_frigost.swf` y `accessories_autres.swf` son `sub: "outOfChain"` (3) y se marcan con un
aviso (no se excluyen).

### Exclusiones con motivo (`tools/pipeline/census/exclusions.json`, versionado)

| Patrón | Motivo | Sprint que lo retoma |
|---|---|---|
| `clips/sprites/*.swf` sin ningún export (16 ficheros, ej. `103.swf`) | Sprite vacío o roto: el cliente Flash no dibuja nada | Ninguno |
| `clips/sprites/[0-8].swf` | Clips de reto (`CHALLENGE_CLIP_FILE_*`), no son actores | 18 |
| `clips/cinematics/*.swf` | Se graban a vídeo, prioridad baja (A §8.3) | `docs/backlog.md` |
| `clips/maps/*.swf` | Mapa del mundo y pistas | `docs/backlog.md` |
| `data/docs/*.swf`, `data/tutorials/*.swf` | No son datos en DoAction plano (el evaluador de datos no devuelve variables); formato por estudiar | `docs/backlog.md` |
| `demonis/ui/*.swf` | Existe el SVG equivalente en la misma carpeta | Ninguno |
| `clips/ground.swf`, `clips/objects.swf` | Solo importan librerías (RSL), sin contenido propio | Ninguno |
| `preloader.swf`, `modules/*.swf` | Código, sin assets | Ninguno |

Ficheros no excluidos pero con aviso (`flags` en el censo): 2 hechizos sin AS (`2052.swf`,
`2911.swf`), 3 accesorios fuera de la cadena, ids de objeto duplicados entre `oN.swf`, objetos
procedurales y sprites especiales. Los PNG de `clips/gfx/frigost_backgrounds/` (1051) no son SWF:
se listan en `census.nonSwf` con la nota "no los carga el cliente Flash" (pregunta abierta 3 de A §11).

### Clasificación de símbolos de suelo y objeto (A §3.2; reglas exactas de `gfxclassify.py`)

Se clasifica cada export **numérico** (`/^\d+$/`) de `g1, g2, g2_frigost1y2, g3_frigost3`
(familia `g`) y de `o1..o12` (familia `o`). `cell.swf` no se clasifica. Definiciones, sobre el
subárbol del símbolo (acciones de frame y de clip de todos los sprites alcanzables, profundidad
máxima 6, sin repetir ids):

- `proc` = alguna instrucción `Push` empuja una de las cadenas `onEnterFrame`, `setInterval`,
  `attachMovie`, o aparece la instrucción `GetTime` (0x34).
- `rnd` = aparece `RandomNumber` (0x30) o se empuja la cadena `random`.
- `STOP0` = el frame 0 **del propio símbolo** tiene una instrucción `Stop` (0x07) a profundidad 0
  (fuera de funciones).
- `animdesc` = algún sprite descendiente (no el propio símbolo) con más de 1 frame que **no**
  tiene `Stop` en su frame 0.

Orden de decisión (la primera que se cumple), con `n` = frames del símbolo:

1. `proc` → `procedural`
2. `n == 1 && rnd` → `random_child`
3. `n == 1` → `anim_child` si `animdesc`, si no `static`
4. `rnd` → `random_variant`
5. `STOP0` → `stop_multi`
6. resto → `anim_loop`

Recuentos esperados (VERIFICADO, `reference/out/gfxclassify.txt`), contando pares (fichero, id):

| Familia | static | random_variant | random_child | stop_multi | anim_loop | anim_child | procedural | ids únicos |
|---|---|---|---|---|---|---|---|---|
| `g` | 695 | 93 | 43 | 4 | 0 | 0 | 0 | 835 |
| `o` | 5378 | 328 | 429 | 102 | 15 | 80 | 7 | 6310 |

Duplicados de objeto: 27 ids aparecen en más de un `oN.swf`. Para cada uno se guarda la lista de
ficheros, el `sha1` de los bytes del `DefineSprite` en cada uno y `sameContent`. La regla para
elegir (`chosen`) es provisional (pregunta abierta 1): gana el primero en el orden de importación
de `clips/objects.swf`: `o9, o8, o7, o6, o5, o4, o3, o2, o1, o12, o11, o10`; salvo los ids que
`objects.swf` importa sueltos (`6559` de `o6`; `631` y `632` de `o2`), que ganan siempre desde ese
fichero. El censo lee ese orden del `ImportAssets` de `objects.swf`, no lo copia a mano.

### Clasificación de hechizos (A §6.3; reglas exactas de `spellclassify.py`)

Solo los 489 de `clips/spells/*.swf` (no los iconos). Se recogen todas las cadenas empujadas por
`Push` en todas las acciones del fichero (frames de todos los sprites, raíz, `DoInitAction` y
acciones de clip):

- `PROC_STR = {onEnterFrame, attachMovie, duplicateMovieClip, createEmptyMovieClip, setInterval, random, sin, cos, atan2, sqrt, pow, abs, Math, getTimer}`
- `PARAM_STR = {cellFrom, cellTo, angle, level, params, _ACTION, displayType, targetSprite, sprite}`

Decisión: sin ningún bloque de acciones → `noAs`; alguna cadena de `PROC_STR` → `procedural`;
alguna de `PARAM_STR` → `parametric`; resto → `timeline`. Esperado (VERIFICADO): `timeline` 309,
`procedural` 145, `parametric` 33, `noAs` 2. Para los procedurales se guarda además `pattern` =
los 10 primeros hex del `sha1` de la concatenación ordenada de los desensamblados normalizados
(sin offsets) de cada bloque, unidos con `"\n=\n"`. Esperado: 128 patrones distintos con este
hash exacto.

### Clasificación de sprites (A §1.1, §1.4)

Para `sprite` y `rider`:

- `exportStyle`: `none` (sin exports), `legacy` (algún export empieza por `Anim` o existe
  `AnimStatique_1`), `retro` (algún export cumple `/^(.*?)(_C)?([SRLFB])(_Front|_Back)?$/` con
  base no vacía), `other`. Esperado sobre los 1231 de la raíz de `clips/sprites`: `retro` 1126,
  `legacy` 80, `none` 16, `other` 9.
- `usesColor`: alguna llamada `GAC.applyColor` en el fichero (esperado: 406 ficheros de la raíz).
- `usesAccessory`: alguna llamada `GAC.applyAccessory` (esperado: 193).
- `hasMountLayers`: algún export termina en `_Front` o `_Back` (esperado: 14, entre ellos
  `7002.swf`, `7003.swf`, `7005.swf`, `1381.swf`).
- `special`: alguna cadena empujada de `{onEnterFrame, attachMovie, duplicateMovieClip, createEmptyMovieClip, setInterval}` o la instrucción `RandomNumber`, o una llamada `Math.random`. El
  número no está medido; se fija como snapshot en el informe del sprint (lista de ficheros).
- `mode` propuesto para el sprint 08: `parts` si `usesColor || usesAccessory || hasMountLayers`
  o la categoría es `rider`; si no, `baked`.

### Llamadas AS con argumentos literales (base del test 9.6 del sprint 08)

Recuentos de referencia sobre los 1231 sprites de la raíz (VERIFICADO, `reference/out/spritecalls.txt`,
producidos por `calls()` de `swflib.py`): `SOMA.playSound` 14.499 llamadas en 815 ficheros;
`GAC.applyColor` 13.334 / 406; `GAC.applyAnim` 12.748 / 966; `GAC.applyEnd` 5.928 / 855;
`GAC.applyAccessory` 3.455 / 193; `GoToLabel` 1.358 / 310; `GAC.registerChevauchor` 51 / 9;
`GAC.registerCarried` 21 / 10; `Object.registerClass` 7.757 / 63. El port TypeScript de `calls()`
debe reproducir estos números **exactamente**, incluidas sus heurísticas (la pila se vacía ante una
instrucción no modelada; `If` quita un elemento; `Jump` no toca la pila).

### Formato de `census.json`

```ts
// tools/pipeline/src/census/types.ts
export type Category = "sprite" | "rider" | "accessory" | "ground" | "background" | "object" | "spell"
  | "spellIcon" | "item" | "artwork" | "cinematic" | "map" | "lang" | "sound" | "doc" | "tutorial"
  | "demonis" | "rsl" | "ui" | "other";
export type SymbolClass = "static" | "random_variant" | "random_child" | "stop_multi" | "anim_loop" | "anim_child" | "procedural";
export interface CensusFile {
  path: string; sha1: string; bytes: number; category: Category; sub: string;
  swf: { signature: "FWS" | "CWS"; version: number; fps: number; frames: number; stagePx: [number, number] } | null;
  error?: string;                                  // error de parseo (debe haber 0)
  excluded?: { reason: string; sprint: string };   // de exclusions.json
  flags: string[];                                 // avisos: "noAs", "outOfChain", "special", ...
  exports: number;                                 // número de exports
  imports: { url: string; names: string[] }[];
  symbols?: Record<string, { cls: SymbolClass; frames: number }>; // ground/object/background (familia g/o)
  sprite?: { exportStyle: "retro" | "legacy" | "none" | "other"; usesColor: boolean; usesAccessory: boolean; hasMountLayers: boolean; special: boolean; mode: "parts" | "baked" };
  spell?: { cls: "timeline" | "parametric" | "procedural" | "noAs"; pattern?: string; params: string[]; proc: string[] };
  calls?: Record<string, number>;                  // "GAC.applyColor" -> n (sprites, riders, spells, objects)
}
export interface Census {
  pipelineVersion: string;
  totals: Record<Category, number>;
  files: CensusFile[];                              // ordenados por path
  duplicates: { family: "o"; id: string; files: string[]; sha1: string[]; sameContent: boolean; chosen: string }[];
  nonSwf: { path: string; note: string }[];        // solo frigost_backgrounds/*.png y demonis/**/* no SWF
}
```

### Formato de `manifest.json` (C6, sin cambios)

`{ version, pipelineVersion, sources: {<ruta relativa a RC>: sha1}, files: {<ruta relativa a OUT>: sha1}, scales: [2] }`.
`files` cubre todo `OUT` salvo `manifest.json` y `_build/`. `sources` = SWF y ficheros no SWF que
alguna etapa haya leído (lo declara cada etapa en `.pipeline-cache/<etapa>/sources.json`).
`version` = los 12 primeros hex del `sha1` de `stableStringify(files)` (no hay fechas: el manifest
es determinista). `pipelineVersion` = campo `version` de `tools/pipeline/package.json`.

### Herramientas externas (versiones fijas)

| Herramienta | Versión | Instalación | Uso en este sprint |
|---|---|---|---|
| JPEXS FFDec | 26.2.1 | `pnpm pipeline vendor` descarga el zip de la release `version26.2.1` de `github.com/jindrapetrik/jpexs-decompiler` a `tools/pipeline/vendor/ffdec/` y anota su `sha256` en `tools/pipeline/vendor.lock.json` (versionado). Si la descarga falla, la tarea queda `BLOQUEADO` parcial y lo anota | Regenerar el descompilado `LOADER_AS` y oráculo (sprint 10) |
| arakne/swf | 0.5.3 (LGPL-3.0, proceso externo) | `composer require arakne/swf:0.5.3` en `tools/pipeline/php/` | No se usa todavía; se instala para el sprint 07 |
| PHP | 8.5.9 (ya instalado) | | |
| Java | 21 (ya instalado) | | FFDec |

`<ART>` = `docs/research/artifacts` (copia versionada de los scripts y salidas de la investigación).

## Entregables

| Ruta | Qué es |
|---|---|
| `tools/pipeline/package.json` | `@dc/pipeline`, `"version": "0.1.0"`, script `start: tsx src/cli.ts` |
| `tools/pipeline/src/cli.ts` | Despachador de etapas: `vendor`, `census`, `publish` (los sprints 06 a 10 añaden las suyas) |
| `tools/pipeline/src/config.ts` | Rutas `RC`, `OUT`, `BUILD`, `CACHE`, `VENDOR`, `PHP` y `PIPELINE_VERSION` |
| `tools/pipeline/src/util/{json,hash,pool,fs}.ts` | `stableStringify`, `sha1File`, pool de workers, utilidades de ficheros |
| `tools/pipeline/src/swf/{bits,header,tags,records,parse,types}.ts` | Parser SWF |
| `tools/pipeline/src/avm1/{opcodes,disasm,iter,calls}.ts` | Desensamblador AVM1 y extracción de llamadas literales |
| `tools/pipeline/src/census/{rules,classify-gfx,classify-spell,classify-sprite,census,types}.ts` | Etapa `census` |
| `tools/pipeline/src/manifest/publish.ts` | Etapa `publish` |
| `tools/pipeline/census/exclusions.json` | Exclusiones con motivo |
| `tools/pipeline/vendor.lock.json` | Versión y `sha256` de FFDec |
| `tools/pipeline/php/composer.json`, `composer.lock` | arakne/swf 0.5.3 |
| `tools/pipeline/reference/py/*.py`, `reference/out/*` | Scripts y salidas de la investigación (referencia de paridad) |
| `tools/pipeline/reference/README.md` | Qué es cada script y cómo se ejecuta con `uv run python -I` |
| `tools/pipeline/test/unit/**` | Tests sin `RC` (en `pnpm check`) |
| `tools/pipeline/test/rc/**/*.rc.test.ts` | Tests que leen `RC` (`pnpm test:pipeline`) |
| `assets-out/_build/census.json` | Salida (no versionada) |
| `sprints/reports/sprint-05.md` | Informe |

## Tareas

### T1: paquete, CLI, vendor y referencias (DEVIN, andamiaje mecánico)

- **Lectura:** este sprint ("Rutas y convenciones", "Herramientas externas"); `docs/ARCHITECTURE.md`
  (fila `tools/pipeline`); `AGENTS.md` ("Comandos"); `docs/TESTING.md` (fila "Pipeline").
- **Pasos:**
  1. Crear `tools/pipeline/src/config.ts` y `src/cli.ts`. `pnpm pipeline <etapa> [--rc <ruta>] [--out <ruta>] [--jobs N] [--only <glob>]`;
     etapa desconocida: código de salida 2 y lista de etapas válidas.
  2. Dependencias fijadas (versión exacta, anotadas en `docs/versions.md`): `tsx`. Nada más en
     este sprint.
  3. Pool de workers (`src/util/pool.ts`) con `worker_threads`. Los workers cargan TypeScript con
     `execArgv: ["--import", "tsx"]`. API: `runPool<I, O>(items: I[], workerModule: string, jobs: number): Promise<O[]>`
     que devuelve los resultados **en el orden de `items`**.
  4. Etapa `vendor`: descarga FFDec 26.2.1 (ver tabla), descomprime en `tools/pipeline/vendor/ffdec/`,
     escribe `vendor.lock.json` `{ "ffdec": { "version": "26.2.1", "sha256": "..." } }` y verifica que
     `java -jar tools/pipeline/vendor/ffdec/ffdec.jar --help` sale con código 0. En `tools/pipeline/php/`
     ejecuta `composer install` (si no hay `composer.lock`, `composer require arakne/swf:0.5.3`).
     Con `vendor.lock.json` presente, un `sha256` distinto es error.
  5. Regenerar el descompilado del cliente: `java -jar tools/pipeline/vendor/ffdec/ffdec.jar -export script .pipeline-cache/loader_as <RC>/loader.swf`.
     Es la referencia `LOADER_AS/` de los informes (`LOADER_AS/ank/...` = `.pipeline-cache/loader_as/scripts/__Packages/ank/...`).
     No se versiona.
  6. Copiar de `<ART>/py/` a `tools/pipeline/reference/py/`: `swflib.py`, `avm1eval.py`,
     `langall.py`, `sprtree.py`, `spritecensus.py`, `spritecalls.py`, `acccensus.py`, `gfxcensus.py`,
     `gfxclassify.py`, `bounds.py`, `mapcensus.py`, `spellclassify.py`, `spellgroups2.py`,
     `opcensus.py`, `render.cjs`. Copiar de `<ART>/out/` a `tools/pipeline/reference/out/`:
     `spritecalls.txt`, `spritecensus.txt`, `gfxclassify.txt`, `gfxcensus.txt`, `spellclassify.txt`,
     `spellclassify.json`, `spellgroups2.txt`, `spellops.txt`, `mapcensus.txt`, `langall_es.txt`.
     Son scripts propios de la investigación (no de Hetwan).
  7. Vitest: en `vitest.workspace.ts`, el proyecto de `tools/pipeline` incluye solo
     `tools/pipeline/test/unit/**/*.test.ts`. Se añade el proyecto `pipeline-rc`
     (`tools/pipeline/test/rc/**/*.rc.test.ts`, `pool: "forks"`, `testTimeout: 600000`) y el script
     raíz `test:pipeline` = `vitest run --project pipeline-rc`. Si `RC` no existe, el `beforeAll`
     del proyecto falla con el mensaje `RC no encontrado: <ruta>; define DC_RC` (no se salta).
  8. `.gitignore`: añadir `.pipeline-cache/`, `tools/pipeline/vendor/`, `tools/pipeline/php/vendor/`.
- **Checks nombrados:** `pnpm pipeline vendor` termina con código 0 y crea `vendor.lock.json`;
  `pnpm pipeline nada` sale con código 2; `test/unit/pool.test.ts` → `pool returns results in input order for any job count` (con `jobs` 1, 2 y 7);
  `test/unit/json.test.ts` → `stableStringify sorts keys and is byte-identical across runs`.
- **Test primero:** no.

### T2: parser SWF en TypeScript (DEVIN, formato binario con especificación cerrada)

- **Lectura:** especificación SWF v19, capítulos 1-2 (estructura, tipos básicos, `RECT`, `MATRIX`,
  `CXFORMWITHALPHA`), 3 (`PlaceObject2/3`, `RemoveObject`, `ShowFrame`, `FrameLabel`), 4 (control
  tags: `ExportAssets`, `ImportAssets/2`, `DoAction`, `DoInitAction`), y la cabecera de
  `DefineShape*`, `DefineSprite`, `DefineSound`, `DefineBits*` (mirror público:
  `https://open-flash.github.io/mirrors/swf-spec-19.pdf`); `tools/pipeline/reference/py/swflib.py`
  (funciones `Bits`, `rect`, `matrix`, `cxform`, `load`, `tags`, `parse_place2`, `parse`).
- **Pasos:**
  1. `header.ts`: `FWS` sin compresión; `CWS` = zlib desde el byte 8 (`node:zlib.inflateSync`);
     `ZWS` → `throw new Error("ZWS no soportado")`. Devuelve `{signature, version, fileLength, stageTwips: RECT, fps: u16/256, frameCount, body, firstTagOffset}`.
  2. `bits.ts`: lector de bits MSB primero con `ub(n)`, `sb(n)` (extensión de signo), `fb(n)` (16.16),
     `align()`. `records.ts`: `RECT`, `MATRIX` (devuelve `[a,b,c,d,tx,ty]` en px con la convención
     de "Rutas y convenciones"), `CXFORM` y `CXFORMWITHALPHA` (`{mul:[r,g,b,a] en 8.8, add:[r,g,b,a]}`; sin
     multiplicador = 256; sin suma = 0).
  3. `tags.ts`: cabecera de tag (`code = h >> 6`, `len = h & 0x3f`, `0x3f` → longitud u32 larga).
     Tabla de nombres igual que `TAGS` de `swflib.py` (incluye 7, 17, 90 y 91).
  4. `parse.ts` → `SwfFile`:
     - `characters: Map<id, CharacterInfo>` con el tipo y, para formas y morph, el `RECT` de bounds
       (en twips y en px); para `DefineSprite`, un `SpriteDef` con `frameCount`, `frames`
       (lista de visualización tras cada `ShowFrame`, clave `depth`), `labels: Map<frame, string>`
       (0-based), `frameActions: Map<frame, Uint8Array[]>`, `clipActions` por `(frame, depth)` con
       la lista `{eventFlags: u32, body}`.
     - `PlaceObject2/3`: flags, `depth`, `characterId`, `matrix`, `cxform`, `ratio`, `name`,
       `clipDepth`, `clipActions` (formato SWF 6+: 2 bytes reservados, 4 de "all event flags", luego
       registros `{u32 flags, u32 size, body}` hasta flags 0). `PlaceObject3`: `className` si el bit
       `0x08` del segundo byte; filtros (`0x01`) y `blendMode` (`0x02`) se registran como presentes
       aunque no se interpreten. Un `move` sin `characterId` actualiza la entrada existente.
     - La raíz se trata como un sprite con id 0.
     - `exports: Map<nombre, id>`, `imports: {url, id, name}[]`, `initActions: Map<spriteId, Uint8Array>`,
       `sounds: Map<id, {format, rateHz, is16bit, stereo, sampleCount, dataOffset, dataLength}>`
       (`format = flags >> 4`; 2 = MP3), `bitmaps: Map<id, {tag, width?, height?}>`.
     - Cadenas: `latin1` si `version <= 5`, `utf-8` si `version >= 6`.
  5. El parser nunca lanza por un tag desconocido: lo salta por su longitud.
- **Checks nombrados (`test/rc/swf-parse.rc.test.ts`):**
  - `parses 10.swf header and staticR tree`: `10.swf` tiene 132 exports; `staticR` → id 215, 1 frame;
    su hijo en profundidad 1 es el sprite 214, con 21 frames y etiqueta `{6: "static"}`.
  - `parses g1.swf numeric exports`: 498 exports numéricos, rango 1..579.
  - `parses every swf under RC without error`: 26.416 ficheros, 0 excepciones (con `--jobs`).
  - `matrix matches python reference`: para 10 colocaciones de `10.swf` (sprite 214, frames 0 y 6),
    la matriz coincide con la de `swflib.py` (el test genera la referencia una vez con
    `uv run python -I tools/pipeline/reference/py/<script de volcado>.py` y la guarda en
    `test/rc/fixtures/matrix-10.json`; el script de volcado lo escribe esta tarea en `reference/py/`).
- **Test primero:** no.

### T3: desensamblador AVM1 y extracción de llamadas (DEVIN, port con paridad medible)

- **Lectura:** especificación SWF v19, capítulo 5 (acciones SWF 3 a 7, `ActionPush` y sus tipos,
  `ActionConstantPool`, `ActionDefineFunction/2`, `ActionWith`); `reference/py/swflib.py`
  (`OPS`, `decode_push`, `disasm`, `iter_ops`, `push_vals`, `calls`, `all_actions`);
  `reference/out/spritecalls.txt`; `reference/out/spellops.txt`.
- **Pasos:**
  1. `opcodes.ts`: tabla `OPS` completa de `swflib.py`. Instrucciones `>= 0x80` llevan `u16` de longitud.
  2. Tipos de `Push`: 0 cadena (terminada en `\0`), 1 float32, 2 null, 3 undefined, 4 registro (u8),
     5 booleano (u8), **6 double con las dos mitades de 32 bits intercambiadas** (leer los bytes
     `4..7` y luego `0..3` como `float64` little-endian), 7 int32, 8 constante (u8), 9 constante (u16).
  3. `iter.ts`: recorrido plano con profundidad, como `iter_ops` (entra en el cuerpo de
     `DefineFunction/2` y `With`, cada uno con su copia del `ConstantPool`).
  4. `disasm.ts`: texto línea a línea; con `normalize: true` sin offsets y saltos relativos (`+n`),
     igual que `disasm(..., normalize=True)`; su salida se usa para el `pattern` de hechizos.
  5. `calls.ts`: port **exacto** de `calls()` (evaluador simbólico de pila), con el mismo formato de
     clave que `spritecalls.py` (`fmt`): `GAC.applyColor`, `SOMA.playSound`, `GoToLabel`,
     `GotoFrame`, `GotoFrame2`, `Object.registerClass`...; argumentos literales o `"mc"` si no
     son literales. `allActions(swf)` recorre, en este orden: frames de cada sprite (por id),
     acciones de clip, frames de la raíz, acciones de clip de la raíz, `DoInitAction` (por id).
  6. Script de paridad `reference/py/dumpcalls.py <carpeta> <salida.json>` (nuevo, de esta tarea):
     vuelca por fichero `{clave: n}` con `swflib.calls`. El test compara con la salida TS.
- **Checks nombrados (`test/rc/avm1.rc.test.ts`):**
  - `calls census on clips/sprites matches research totals`: los 9 recuentos de "Llamadas AS con
    argumentos literales" exactos (llamadas y ficheros).
  - `calls per file match python dumpcalls`: igualdad exacta por fichero en `clips/sprites` (1231).
  - `opcode census on clips/spells matches spellops.txt`: los 37 opcodes con sus totales
    (`Push` 16614 en 282 ficheros, `DefineFunction` 82 en 66, `CallFunction` 1 en 1...) y los
    eventos de clip (flag 1: 523; flag 2: 394).
  - `test/unit/avm1-push.test.ts` → `decodes push double with swapped halves` (bytes construidos a
    mano para 3.5 y -0.1).
- **Test primero:** sí (`decodes push double with swapped halves` en rojo antes de implementar `Push`).

### T4: etapa `census` y clasificación (DEVIN, reglas cerradas)

- **Lectura:** este sprint ("Inventario real", "Exclusiones", las tres "Clasificación", "Formato de
  `census.json`"); `reference/py/gfxclassify.py`; `reference/py/spellclassify.py`;
  `reference/py/spritecensus.py`; `reference/py/acccensus.py`.
- **Pasos:**
  1. `rules.ts`: tabla de reglas por ruta en el orden del inventario. Una ruta sin regla es un error
     del censo (no una categoría `other`).
  2. Por fichero (en workers): `sha1`, bytes, cabecera, exports, imports, `calls` (para `sprite`,
     `rider`, `spell`, `object`), y según categoría `symbols`, `sprite` o `spell`.
  3. `classify-gfx.ts`, `classify-spell.ts`, `classify-sprite.ts` con las reglas de este sprint.
  4. Duplicados de objeto: agrupa por id los símbolos de `o1..o12`; `sha1` de los bytes del tag
     `DefineSprite` de cada candidato; `chosen` según la regla provisional, con el orden leído del
     `ImportAssets` de `clips/objects.swf`.
  5. Accesorios: `sub` según la cadena real (leer los imports de `accessories.swf`).
  6. `nonSwf`: los 1051 PNG de `clips/gfx/frigost_backgrounds/` y los ficheros no SWF de `demonis/`
     (PNG, JPG, SVG, XML), cada uno con su nota.
  7. Aplica `exclusions.json`. Escribe `BUILD/census.json` y `BUILD/census-summary.txt` (totales por
     categoría, por clase de símbolo y de hechizo, y las listas de `flags`).
  8. Caché: `.pipeline-cache/census/<sha1>.json` por fichero; una segunda ejecución sin cambios
     no vuelve a parsear (lo mide el test por tiempo de parseo nulo en los ficheros cacheados).
- **Checks nombrados (`test/rc/census.rc.test.ts`):**
  - `census: every swf has a category` (9.1): 26.416 ficheros, 0 sin categoría, 0 `error`.
  - `census: category totals match inventory`: los 20 totales de "Totales por categoría".
  - `census: gfx symbol classes match research`: tabla de recuentos `g`/`o` exacta, 835 y 6310
    ids únicos, 27 duplicados.
  - `census: spell classes match research`: 309/145/33/2 y 128 patrones.
  - `census: sprite flags match research`: estilos 1126/80/16/9, `usesColor` 406, `usesAccessory`
    193, `hasMountLayers` 14.
  - `census: exclusions have reasons`: toda entrada `excluded` tiene `reason` y `sprint`; los 16
    sprites sin exports están excluidos.
  - Comando: `pnpm pipeline census` imprime una línea final `census: 26416 ficheros, 0 sin categoría, 0 errores, <k> excluidos`.
- **Test primero:** no.

### T5: etapa `publish` y determinismo del censo (DEVIN, mecánico)

- **Lectura:** este sprint ("Formato de `manifest.json`", "Rutas y convenciones"); `docs/CONTRACTS.md` C6.
- **Pasos:**
  1. `publish.ts`: recorre `OUT` (sin `manifest.json` ni `_build/`), calcula `sha1` de cada fichero,
     junta `sources` de `.pipeline-cache/*/sources.json` y escribe `manifest.json` con `stableStringify`.
  2. La etapa `census` declara sus `sources` (todos los SWF de `RC` con su `sha1`).
  3. `pnpm pipeline publish` con `OUT` vacío escribe un manifest válido con `files: {}`.
- **Checks nombrados:**
  - `test/unit/publish.test.ts` → `manifest version is content hash and has no timestamps` (OUT de prueba en un directorio temporal).
  - `test/rc/census-determinism.rc.test.ts` → `census is byte-identical with jobs 1 and jobs 8`
    (dos ejecuciones con `CACHE` vacío y distinto número de workers; mismo `sha1` de `census.json`).
- **Test primero:** no.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| `pool returns results in input order for any job count` | `tools/pipeline/test/unit/pool.test.ts` | Orden estable con paralelismo |
| `stableStringify sorts keys and is byte-identical across runs` | `tools/pipeline/test/unit/json.test.ts` | JSON determinista |
| `decodes push double with swapped halves` | `tools/pipeline/test/unit/avm1-push.test.ts` | Peculiaridad de AVM1 |
| `manifest version is content hash and has no timestamps` | `tools/pipeline/test/unit/publish.test.ts` | Manifest determinista |
| `parses every swf under RC without error` (y 3 más) | `tools/pipeline/test/rc/swf-parse.rc.test.ts` | Parser |
| `calls census on clips/sprites matches research totals` (y 2 más) | `tools/pipeline/test/rc/avm1.rc.test.ts` | Paridad con la referencia Python |
| `census: every swf has a category` (9.1) y 5 más | `tools/pipeline/test/rc/census.rc.test.ts` | Cobertura 100 % y clasificación |
| `census is byte-identical with jobs 1 and jobs 8` | `tools/pipeline/test/rc/census-determinism.rc.test.ts` | Reproducibilidad del censo |

## Criterios de aceptación

```bash
pnpm check                                  # verde (incluye test/unit del pipeline)
pnpm pipeline vendor                        # código 0; vendor.lock.json con sha256 de FFDec
pnpm pipeline census                        # "census: 26416 ficheros, 0 sin categoría, 0 errores, <k> excluidos"
pnpm pipeline publish                       # escribe assets-out/manifest.json
pnpm test:pipeline -- census avm1 swf-parse # todos en verde
```

## Fuera de alcance

- Conversión de datos (lang, mapas, XML de Demonis): sprint 06.
- Exportar formas, iconos, audio: sprint 07. Sprites y accesorios: sprint 08. Hechizos: sprint 09.
- Verificación visual, presupuestos y reproducibilidad del pipeline completo: sprint 10.
- Cinemáticas, mapa del mundo, `data/docs` y `data/tutorials`: excluidos con línea en `docs/backlog.md`.

## Trampas conocidas

- **Double de AVM1**: las dos palabras de 32 bits van intercambiadas. Leerlo como `float64` directo
  da números absurdos sin error.
- **Mayúsculas en SWF 6**: en SWF 6 y anteriores los identificadores AS no distinguen mayúsculas
  (hay un `MAth` real en un hechizo). El censo no lo necesita, pero el sprint 09 sí.
- **`move` sin `characterId`** en `PlaceObject2` modifica la entrada de esa profundidad; no la sustituye.
- **Bits**: `RECT` y `MATRIX` empiezan alineados a byte y terminan con `align()`; el campo `NBits`
  de `MATRIX` puede ser 0 (valor 0).
- **Workers con `tsx`**: sin `execArgv: ["--import", "tsx"]` el worker no carga `.ts` y falla en
  silencio en algunos casos; el pool debe propagar el error del worker.
- **PHP 8.5.9** escribe en stderr avisos `Warning: Module ... already loaded`: no son errores. Al
  invocar PHP se ignoran las líneas de stderr que cumplan `/Warning: Module .* already loaded/`.
- `clips/gfx` pesa 1,9 GB; `g3_frigost3.swf` 131 MB. No leer ficheros enteros en el hilo
  principal; los workers procesan de uno en uno.
- No confundir `stop_multi` de suelos (15 frames = 15 pendientes) con animaciones.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | Regla de prioridad entre ids de objeto duplicados (27) y nombres de accesorio duplicados | Bajo | Primero en el orden de importación de `objects.swf` (y `a1` antes que `a8`); aviso por cada duplicado con contenido distinto. Se valida visualmente en el sprint 10 |
| 2 | ¿Versionar unos pocos SWF de muestra para que los tests corran sin `RC` (CI)? | Bajo | No: los tests que leen `RC` van en `pnpm test:pipeline`, fuera de `pnpm check` |
| 3 | `data/docs` y `data/tutorials` no se evalúan como datos planos: ¿qué contienen y quién los usa? | Bajo | Excluidos con línea en `docs/backlog.md`; se estudian cuando un sprint de UI los necesite |
