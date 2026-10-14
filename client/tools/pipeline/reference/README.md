# Referencia de paridad del pipeline

Copia versionada de los scripts y salidas de la investigación
(`docs/research/03-pipeline-assets.md`, fuente A). Los tests `test/rc/**` comparan
la salida del port TypeScript (`src/`) con estos ficheros. Son scripts propios de
la investigación, no de terceros.

- `py/`: scripts Python sin dependencias. Se ejecutan con
  `uv run python -I tools/pipeline/reference/py/<script>.py ...` desde la raíz
  del repo. `RC` = `../Demonis/03-retro/resources/app/retroclient`.
- `out/`: salidas de referencia (censos, clasificaciones, recuentos) producidas
  sobre `RC` durante la investigación.

## Scripts

| Script | Qué hace | Uso |
|---|---|---|
| `swflib.py` | Parser SWF (zlib), árbol de sprites, desensamblador AVM1 y evaluador simbólico de llamadas (`calls`). Es la referencia que portan `src/swf/` y `src/avm1/` | lo importan el resto |
| `sprtree.py <swf> <export> [prof]` | Árbol de un símbolo: piezas, nombres, frames, etiquetas, llamadas AS | `uv run python -I tools/pipeline/reference/py/sprtree.py <RC>/clips/sprites/10.swf staticR` |
| `spritecensus.py <dir>` | Censo de estilos de export, direcciones, fps | salida: `out/spritecensus.txt` |
| `spritecalls.py <dir> [pat]` | Censo de llamadas AS con argumentos literales | salida: `out/spritecalls.txt` |
| `acccensus.py <dir>` | Censo de símbolos de accesorio y etiquetas | investigación |
| `gfxcensus.py <dir>` | Censo de exports/bitmaps de `clips/gfx` | salida: `out/gfxcensus.txt` |
| `gfxclassify.py <dir>` | Clasificación de símbolos g*/o* (static, random_variant, ...) | salida: `out/gfxclassify.txt` |
| `bounds.py <swf> <ids..>\|--stats` | Bounds en px componiendo matrices | investigación |
| `mapcensus.py <dir>` | Variables de los SWF de mapa | salida: `out/mapcensus.txt` |
| `avm1eval.py <swf> [--json f] [--summary]` | Evaluador AVM1 de datos (lang, mapas) -> JSON | sprint 06 |
| `langall.py <data/lang> <idioma> [outdir]` | Convierte todas las familias de un idioma según `versions_<idioma>.txt` | salida: `out/langall_es.txt` |
| `spellclassify.py <dir>` | Clasificación de hechizos + hash de patrón | salida: `out/spellclassify.txt`, `out/spellclassify.json` |
| `spellgroups2.py <dir>` | Agrupación de hechizos procedurales por patrón | salida: `out/spellgroups2.txt` |
| `opcensus.py <dir>` | Censo de opcodes AVM1 | salida: `out/spellops.txt` |
| `render.cjs` | SVG -> PNG con resvg-js | `node tools/pipeline/reference/py/render.cjs <dirResvg> <escala> <out.png> <in.svg>` |

## Scripts de volcado escritos en el sprint 05

| Script | Qué hace |
|---|---|
| `dumpmatrix.py <swf> <spriteId> <f0,f1,...> <out.json>` | Vuelca las colocaciones con matriz de los frames dados de un sprite (referencia del test `matrix matches python reference`) |
| `dumpcalls.py <dir> <out.json>` | Vuelca por fichero el recuento `{clave: n}` de `swflib.calls` con el formato de `spritecalls.py` (referencia del test `calls per file match python dumpcalls`) |

## Scripts de volcado escritos en el sprint 06

| Script | Qué hace |
|---|---|
| `datapatch.py` | Parche que hace `avm1eval` leer las cadenas literales de `Push` como UTF-8 (`swflib.push_vals` las lee como latin1 y deja "N°" como "NÂ°"). Lo importan los dos volcados |
| `langdump.py <data/lang> <idioma> <carpeta>` | Un JSON por familia de `versions_<idioma>.txt` (referencia del test `lang es json equals python reference`) |
| `mapdump.py <data/maps> <salida.json> [N]` | Globales de los N primeros mapas en orden alfabético (referencia del test de la muestra de 200) |
