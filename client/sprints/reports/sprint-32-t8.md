# Sprint 32, T8a: herramienta de traducción del lang

Fecha: 28-oct-2026. Ejecutor: `s32_t8` (Sonnet). Estado: PARCIAL (herramienta hecha; faltan por traducir 7183 de 7198 claves, tarea de los agentes Haiku).

## Qué se hizo

La decisión del orquestador parte T8 en T8a (herramienta, este informe) y T8b (traducir los lotes). Contenido:

- `tools/pipeline/src/data/lang-translate.ts`: etapa `lang-translate` con cuatro subcomandos (`pnpm pipeline lang-translate <sub>`):
  - `extract`: relee el lang español y el francés originales del pack (en memoria, sin tocar `assets-out`), calcula lo que `fillMissing` copia (mismo recorrido) y se queda con las cadenas de texto de juego (lista de rutas por familia en `TRANSLATABLE`). Aparta vacías, sin letras, URL y nombres del glosario que son todo el texto; deduplica por familia (hash de 10 hex del texto francés); escribe `lang-translate/batches/<familia>-<n>.json` y `lang-translate/index.json` (familia -> ruta de clave -> `k`). Es repetible: conserva los `es` ya escritos.
  - `merge`: lotes + `lang-es-manual.json` -> `tools/pipeline/lang-es-overrides.json` (ordenado, por familia y ruta). Lo manual manda. Rechaza y lista las traducciones que pierdan marcas (`%1`, `#1`, `{x}`, HTML, saltos, `[NO_TRAD]`) o cambien los espacios de los extremos.
  - `check [--strict]`: cobertura N/M, glosario, marcas y hashes; `--strict` falla si falta alguna traducción.
  - `glossary`: regenera `glossary.json` desde el lang original.
- `src/data/lang-overrides.ts`: tipos, lectura y `applyOverrides` (sin dependencia circular con `lang.ts`).
- `src/data/lang.ts`: tras `fillMissing`, `data-lang` aplica `lang-es-overrides.json` solo donde el valor sigue siendo el francés copiado (lo que el lang español trae de origen no se pisa). El manifiesto gana `translated` por familia.
- `lang-translate/README.md` con las reglas para quien traduce; `glossary.json` (348 términos: clases, zonas, mazmorras siempre; monstruos, PNJ y oficios solo si algún texto extraído los nombra; sacados del lang es/fr por id; `manual` lista los añadidos a mano que `glossary` conserva).
- Cada lote lleva además el campo `glossary` con los términos que aparecen en sus textos (ayuda a Haiku; `merge` lo ignora).
- Primer lote traducido a mano: `skills-1`, `titles-1`, `interactiveobjects-1` (15 cadenas).
- `biome.json`: se ignoran los JSON generados (lotes, índice, glosario, overrides).
- Tests: `tools/pipeline/test/unit/lang-translate.test.ts` (los dos checks nombrados más extracción, deduplicado, merge con prioridad manual, validación de marcas, glosario y `applyOverrides`).

## Cifras de `extract`

| Familia | Claves de texto | Cadenas únicas | Se dejan igual | Lotes |
|---|---|---|---|---|
| dialog | 1620 | 1195 | 2 | 3 |
| effects | 227 | 121 | 0 | 1 |
| interactiveobjects | 5 | 5 | 0 | 1 |
| items | 1601 | 1164 | 0 | 3 |
| itemsets | 42 | 42 | 0 | 1 |
| lang | 225 | 223 | 1 | 1 |
| maps | 75 | 64 | 0 | 1 |
| monsters | 185 | 184 | 0 | 1 |
| npc | 218 | 198 | 1 | 1 |
| quests | 1798 | 1557 | 0 | 4 |
| skills | 5 | 5 | 0 | 1 |
| spells | 1198 | 782 | 2 | 2 |
| titles | 5 | 5 | 0 | 1 |
| Total | 7204 | 5545 | 6 | 21 |

Las 14 187 claves de `filledFromFr` son raíces de subárbol; la mayoría son números, códigos, fórmulas y condiciones (`crafts`, `itemstats`, la mayor parte de `maps` y `spells`, `CSR` de `lang`). Las 7204 son las cadenas de texto de juego. Lotes de 400 como máximo por familia (ver desviaciones).

## Comandos ejecutados

- `DC_RC=<Demonis real> pnpm pipeline lang-translate glossary` -> 348 términos. `... extract` -> tabla anterior.
- `... merge` -> `15/7198 claves con traducción, 0 problemas`. `... check` -> cobertura 15/7198, glosario 0 fallos; `check --strict` -> código 1.
- `pnpm pipeline data-lang --out <tmp> --cache <tmp>` (carpeta temporal, no `assets-out`): 0 errores; `skills.json` sale con «Cosechar»/«Recolectar»; manifiesto con `translated: 5` en skills y titles; `dialog.json` idéntico al de `assets-out`.
- `pnpm check`: verde (443 ficheros, 3607 tests, biome, tsc, depcruise, knip).

## Desviaciones y decisiones

- Los lotes no se rellenan a 400 exactos: cada familia se reparte en `ceil(n/400)` lotes iguales (dialog: 3 de 399/398).
- Las cadenas de ruta no traducible (códigos, fórmulas, condiciones, `CSR`, `C/Demonis_LINK`) no entran en los lotes ni en la cobertura: «todas las claves rellenadas» se interpreta como las 7198 claves de texto del índice. `crafts` e `itemstats` no tienen texto.
- La deduplicación es por familia, no global (el overrides es por familia).
- Añadido `glossary` al lote y `index.json` (necesario para que `merge` y los checks funcionen sin el pack ni `assets-out`).
- El check `all filled keys have a Spanish override` es un test que informa de la cobertura con `console.info` y no falla; el modo estricto es `lang-translate check --strict`.
- Glosario: nombres de una sola palabra que aparecen en minúscula en los textos franceses se excluyen (palabras comunes). Los pares fr/es salen de ids iguales en ambos idiomas; algunos son bromas del lang español (p. ej. «Mulou» -> «Milubo»), tal cual son los nombres oficiales de ese lang.

## Dudas

- Traducir nombres de monstruos, PNJ y objetos nuevos sin nombre oficial conocido: la regla 7 del README dice dejarlos si hay duda. Conviene que OPUS o el usuario revise la muestra de 200 claves.

## Para las tareas siguientes (T8b)

- Rellenar `es` en `tools/pipeline/lang-translate/batches/*.json` (quedan 20 lotes; 3 pequeños ya hechos), luego `pnpm pipeline lang-translate merge` y `check`; T8 se cierra con `check --strict` en verde y `pnpm pipeline data-lang` regenerado en `assets-out` por quien tenga permiso.
- Si cambian las rutas traducibles (`TRANSLATABLE`), repetir `extract` (conserva lo hecho).
