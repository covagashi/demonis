# Sprint 35: limpieza de assets

**Estado:** ABIERTO (2-nov-2026). Fase F1 de `../../docs/hoja-de-ruta.md`.
**Ejecutor:** OPUS para el contrato de uso y el criterio de casi iguales; SONNET para las etapas
del pipeline y sus tests.

## Objetivo

Que `assets-out` contenga solo lo que el juego usa, sin duplicados, y que haya un inventario de
lo que tendrá que rehacerse en la fase F7.

## Tareas

### T1. Informe de uso (`pnpm pipeline usage`)

Etapa nueva que escribe `assets-out/_build/usage.json` y un resumen `usage-summary.txt`.
Fuentes:

- `mapData` de todos los mapas de la BD, descifrado con `decryptMapData` y `decodeMapData` de
  `packages/game-core/src/rules/mapdata.ts`: gfx de suelo y de las dos capas de objeto.
- Tablas de la BD con gfx: `monsters`, `npc_template`, `classes`, `full_morphs`, `pets`,
  `interactive_objects_data`, `interactive_doors`, `houses`, `percepteurs`, `prismes` y las que
  aparezcan al revisar el esquema.
- Lang: monturas, objetos con sprite, invocaciones, mercaderes, fantasmas.
- gfx fijados en el código del cliente y del servidor (búsqueda de constantes conocidas).
- Mapas de `demonis-modern-terrain`, que usan su propia biblioteca.

Para cada asset: usado o no, y quién lo usa (para poder auditarlo). Los 36 gfx usados y no
exportados de la primera medición se listan aparte con su mapa.

### T2. Duplicados exactos

Hash del contenido rasterizado de cada gfx y sprite. Los iguales se unifican en uno solo y el
resto apunta a él con una tabla de alias en `tiles.json` y en el índice de sprites. El render
resuelve el alias; los mapas no cambian.

### T3. Casi iguales

Hash perceptual (por ejemplo dHash o pHash sobre el alfa y el color) y agrupación por distancia.
Cada grupo genera una hoja comparada en `assets-out/_build/review/casi-iguales/` con las variantes
lado a lado y la diferencia marcada. Un grupo se unifica solo si la hoja se revisa y aprueba; la
decisión queda en un fichero versionado (`tools/pipeline/data/near-duplicates.json`) para que el
pipeline sea determinista. Se elige la variante más limpia, no la primera.

### T4. Exportar solo lo usado

`shapes-tiles`, `sprites` y `data-maps` leen `usage.json` y los alias. Los mapas antiguos que no
están en la BD dejan de copiarse.

### T5. Verificación

- `pnpm check` en verde.
- Tamaño de `assets-out` antes y después, y recuento por carpeta.
- Recorrido con el bot de un conjunto de mapas (Astrub, Incarnam, una mazmorra, Frigost moderno)
  sin texturas que falten en el registro del renderer.
- Revisar el diff de la rama antes de unir, por el borrado de `assets-out` del 29-oct.

## Fuera de alcance

Sustituir assets (F7) y borrar contenido del juego (F6).
