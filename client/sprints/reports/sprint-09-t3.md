HECHO

# Sprint 09, T3: exportador del programa JSON

Ejecutor: Sonnet 5.5 (`s09_program`), worktree `demonis-cliente-a`, rama `carril-a` (con T1 de `main` y T2). Solo T3; la T4 (`packages/effects-vm`) va aparte y no se ha tocado.

```text
pnpm pipeline spells --jobs 2
spells: 489 efectos (309 timeline, 33 parametric, 2 noAs, 145 procedural), 0 errores     (148 s, caché de T2 caliente)
pnpm pipeline tiles-programs
tiles-programs: 7 objetos procedurales con programa, 0 errores
```

## Qué se hizo

- `src/spells/program.ts`: `spike/export.ts` portado sin cambiar el formato del IR (`spike/export.ts` y `spike/ir.ts` quedan como reexportaciones; los tipos viven en `src/spells/ir.ts`).
- `src/spells/program-analysis.ts`: alcanzabilidad desde la raíz y los exports, piezas que hay que hornear (`programPieces`), opcodes (`programOps`), destinos de `attachMovie` por interpretación abstracta de la pila (`attachTargets`, `missingAttachTargets`: literal o prefijo `"feu" + n`) y recorte al subárbol alcanzable con renumeración de bloques y funciones (`trimProgram`).
- `src/spells/program-pieces.ts`: horneado de las hojas como piezas `p<id>` y `p<id>r<ratio>` con la misma textura que `exportPieceTextures` (`textureFromSvg`, escala 2), sin tocar `sprites/pieces.ts` (no se invalida la caché de sprites). Los morph se piden a arakne por carácter y de 24 en 24 ratios (con `exportPieceTextures` serían una llamada de PHP por ratio, hasta 159 en `1207`), y un morph vacío en 0, 32768 y 65535 se da por vacío en todos los ratios sin más llamadas (2 casos).
- `src/spells/program-file.ts`, `file.ts`, `stage.ts`: la etapa `spells` procesa ya los 489. Procedurales: `program.json`, atlas con las piezas y `meta.json` de programa. Los 9 paramétricos desviados conservan su horneado por defecto y añaden `program.json` y las piezas al mismo atlas (`f<k>` y `p...` no chocan).
- `src/spells/object-programs.ts` y etapa `pnpm pipeline tiles-programs`: los 7 objetos procedurales de mapa (389 y 390 de `o1`; 2000, 6554, 7546 y 7547 de `o4`; 6566 de `o6`) salen en `OUT/tiles/programs/<id>/{meta.json, program.json, atlas-*}`, recortados al subárbol del export (6,6 a 141 KB de JSON cada uno, 785 KB en disco los siete) con 1 a 148 piezas propias.
- Contrato: `schemas/spell-meta.schema.json` y `types.ts` ganan `ProgramSymbol` y las invariantes (`program` solo y siempre en procedurales y `needsProgram`; un procedural solo lleva símbolos de programa). Validación del IR con `spike/schema.ts` (ajv) al exportar y en el test. Detalle en `src/spells/README.md` sección 8.

## `meta.json` de un procedural (cierre del detalle)

```jsonc
{"schema":1,"gfx":1207,"cls":"procedural","pattern":"<10 hex del censo>","sourceSha1":"...",
 "swfVersion":7,"authorFps":60,"playFps":60,"params":["angle"],"special":false,
 "atlases":["atlas-0.json"],"program":"program.json",
 "symbols":{"root":{"program":true,"frames":120},"shoot":{"program":true,"frames":40}}}
```

`symbols` lista la raíz y los exports `shoot`, `move`, `duplicate`, `effect`, `effet` que existan, cada uno `{program: true, frames}` (informativo para el sprint 18; el programa lleva las líneas de tiempo). Sin `bakedFrames`, `events` ni `loopFrom`. `index.json`: `hasProgram: true` en 154 efectos (145 + 9).

## Checks nombrados (`test/rc/spells-program.rc.test.ts`)

```text
DC_JOBS_HIGH=2 pnpm vitest run --project pipeline-rc spells-program   -> 3 passed
```

1. `145 procedural effects have a valid program`: meta válido, `pattern` y `sourceSha1` del censo, `program.json` conforme al esquema, `gfx` y frames coherentes, y toda hoja que el programa puede pintar existe en el atlas. Comprueba también los 9 desviados y que el índice tiene 154 `hasProgram`.
2. `every attachMovie target symbol is exported`: la lista de objetivos sin export es exactamente `{911: ["cercle"]}` (excepción documentada: `cercle` tampoco está en el SWF).
3. `programs use only the 37 known opcodes`: se mantiene el nombre del sprint. Los programas (145 y 9) usan **34 opcodes distintos**, todos dentro de los 37 del censo (faltan `ConstantPool` y `EndFunction`, que el exportador resuelve o no emite, y `GoToLabel`, que solo está en efectos de línea de tiempo); el IR admite 59 en total (T1). El test exige conjunto incluido en los 37 y tamaño 34.

Unitarios nuevos: `test/unit/spells-program.test.ts` (3: ratios de morph, prefijo de `attachMovie`, recorte con renumeración).

```text
pnpm check                          -> 95 ficheros, 604 tests en verde
DC_JOBS_HIGH=2 pnpm test:pipeline   -> 24 ficheros, 91 tests en verde (198 s)
```

## Recuentos y tamaño

| Concepto | Valor |
|---|---|
| Programas escritos | 154 (145 procedurales + 9 desviados), 4,3 MB de JSON (0,67 MB con gzip en el spike) |
| Piezas horneadas | 4.848: 1.356 formas, 3.489 morph por ratio, 3 botones |
| Piezas vacías | 56 (morph a ratios sin contenido y 3 botones de `1214`: 138, 149 y 156, que arakne no exporta) |
| Avisos | `emptyPiece` 56, `arakneEmpty` 3, `unresolvedAttach` 1 (`911`), `programFilters` 1 (`2116`) |
| `assets-out/spells/` | 262 MB en disco (antes 247 MB): atlas 252,2 MB (+6,3 MB), `meta.json` 1,3 MB, programas 4,3 MB |
| `assets-out/tiles/programs/` | 785 KB |
| Tiempo | 148 s con 2 workers (caché de arakne y de bakes caliente) |

Supera todavía el presupuesto de A §9.9 (150 MB) por el horneado de T2, no por T3 (+6,3 MB). Sin procesos vivos; PHP y Java dentro de los límites de `config.ts`; disco libre 51 GB.

## Sprites `special` y objetos: lo que se hizo y lo que queda

- **Objetos de mapa (7): hecho** (arriba).
- **Sprites `special`: no publicados, especificado con cifras.** Son 288 con `special: true` en `meta.json.gz` (no 237: el 237 era del censo). Medido con `trimProgram` sobre las 288 SWF de `clips/sprites`: IR entero 191 MB de JSON; recortado a las animaciones con código alcanzable, 181 MB (39 MB con gzip, 135 KB de media, máximo 8,2 MB en `1400.swf`). Recortar por alcanzabilidad no ahorra casi nada porque las 288 llevan `onClipEvent` en casi todas sus animaciones. Hay que decidir antes, en el sprint 13, qué hace falta ejecutar (recorte por evento concreto, no por animación) y comprobar que las piezas del atlas del sprint 08 cubren las hojas del programa (su alcanzabilidad no sigue `attachMovie`). La pieza reutilizable ya está (`trimProgram`, `programPieces`, `bakeProgramPieces`); anotado en `docs/backlog.md`.

## Decisiones provisionales del orquestador

1. Los procedurales no llevan frames horneados: `symbols` de tipo `ProgramSymbol` (`{program: true, frames}`), y el esquema de `spell-meta` lo admite (T2 era dueño del esquema; no es un documento protegido).
2. Los 9 paramétricos desviados llevan ambas cosas (horneado por defecto y programa); el sprint 18 elige. Las piezas del programa van en el mismo atlas.
3. Piezas a escala 2 y sin variantes de resolución (el modo `parts` de sprites sí las tiene por `res`); si el sprint 18 amplía hojas de un efecto, se puede añadir después.
4. Los morph se dan por vacíos con un sondeo (ratios 0, 32768 y 65535) en vez de rasterizar cada ratio; se acepta el riesgo de un morph vacío en los tres y visible en medio (2 casos hoy, ambos vacíos).
5. El nombre del check `programs use only the 37 known opcodes` se conserva y la cifra 34 se fija en el test.
6. Los sprites `special` no se publican en T3 (ver arriba).
7. `program.json` sin comprimir en disco y sin ordenar claves (`JSON.stringify` del IR, determinista por construcción); 4,3 MB en total, el servidor lo comprime.

## Desviaciones y dudas abiertas

- `spike/ir.ts` y `spike/export.ts` pasan a ser reexportaciones: si T4 los copia desde `main`, el contenido de los tipos no cambia.
- No se ha tocado `spike/run.ts` (T4 le añadió el comando `programs` en `main`; al fusionar no debería haber conflicto).
- Botones: la máquina no los expande; ver backlog.
- Las tiras visuales de los procedurales con sus piezas reales son T5.

## Texto propuesto para documentos protegidos

- `sprints/sprint-09-pipeline-hechizos.md`, T3, tercer check: "`programs use only the 37 known opcodes`: los 154 programas usan 34 de los 37 opcodes del censo (el IR admite 59)". Pasos de T3: "los sprites `special` (288) quedan para el sprint 13: el recorte por alcanzabilidad deja 181 MB de JSON (39 MB con gzip)". Entregables: añadir `OUT/tiles/programs/<id>/` y `tools/pipeline/src/spells/{program,program-analysis,program-pieces,program-file,object-programs,ir}.ts`.
- Tabla de `spell-meta` del sprint: añadir `ProgramSymbol` `{program: true, frames}` para los procedurales y `program` también en los paramétricos con `needsProgram`.
- `docs/CONTRACTS.md` C6: "`spells/<gfx>/meta.json`: los procedurales llevan `symbols` de programa y `program.json` (`effect-program.schema.json`); sus hojas son las piezas `p<id>` y `p<id>r<ratio>` del atlas. Los objetos procedurales de mapa publican `tiles/programs/<id>/` con el mismo formato".
- `docs/decisions.md` (sprint 09 T3, impacto bajo): decisiones 1 a 7 de arriba.
- Pregunta abierta 2 del sprint: "Sí, para los objetos (hecho en T3); los sprites `special` quedan al sprint 13".
