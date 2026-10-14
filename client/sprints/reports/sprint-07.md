HECHO

# Sprint 07: pipeline de formas estáticas (T1-T8)

Estado: T1 a T7 hechas por el implementador; T8 (muestra visual, comparación con FFDec y firma de `known-issues.json`) hecha por OPUS el 11-oct-2026, con dos correcciones del pipeline (ver "Revisión T8 (Opus)" al final). `pnpm check` y `pnpm test:pipeline` en verde.

## Resumen por tarea

### T1: arakne por lotes y trazos finos (HECHO)

- `src/vector/arakne.ts`: `exportSymbols(swf, ids, {fullAnimation, frames, by, allowMissing, errors}, cacheDir)` (200 ids por invocación de PHP, caché por `(sha1 del swf, id, opciones)` en `.pipeline-cache/arakne/`, un `json.gz` por símbolo) y `exportTimeline(swfs, cacheDir)` (frame 1 de la raíz, de 100 en 100 por directorio). Si PHP falla en un lote se conserva lo que sí produjo y se reintentan los ids que faltan uno a uno; el motivo queda en `errors`.
- `src/vector/hairlines.ts`: `fixHairlines(svg, escala)` con la regla exacta (`s_acc = sqrt(|det M|)`, `M` = producto de `<g transform>`, `<use transform>` y referencias a `defs`). Si una definición compartida necesita anchos distintos en dos usos, se expanden los `<use>` (cada uso recibe su copia). Soporte: `src/vector/{xml,matrix,svg-walk}.ts` (árbol XML mínimo fiel byte a byte).
- `src/vector/svg-bounds.ts`: `svgBounds` (tamaño del lienzo y posición del (0,0) del símbolo, leídos de `width/height` o `viewBox` y del `<g transform>` envoltorio de arakne) y `padToGrid` (amplía el lienzo a un múltiplo de `1/escala` para que el raster a escala 2 tenga tamaño entero y escala exacta).
- `PHP_MEMORY_LIMIT = "2G"` y `phpArgs()` en `src/config.ts` (nada de `memory_limit=-1`; `g3_frigost3.swf`, 131 MB, cabe con 1G) con test unitario.
- Test primero. Salida en rojo antes de implementar (stub que lanza `fixHairlines no implementado`):

  ```text
  pnpm vitest run --project pipeline hairlines
   FAIL pipeline test/unit/hairlines.test.ts > fixHairlines > clones a shared definition when two uses need different widths
  Error: fixHairlines no implementado
   Test Files 1 failed (1)
        Tests 5 failed (5)
  ```

  Tras implementar: 5 de 5 en verde (los 3 nombrados más `accumulates the scale through use references and nested groups` y `clones a shared definition when two uses need different widths`).
- RC (`shapes-arakne.rc.test.ts`, en verde): `exports g1 symbol 510 with 3 variants`, `exports 10.swf staticR full animation as 21 svgs`, más `exports g1 symbol 3 with 15 slope frames`.

### T2: rasterizado y bitmaps (HECHO)

- `src/raster/resvg.ts` (`rasterize`, fuentes del sistema desactivadas, zoom) y `stripRegionlessFilters` (ver desviación 6).
- `src/raster/bitmap.ts`: `decodeBitmap` para `DefineBitsLossless/2` (formatos 3, 4 y 5, alfa premultiplicado deshecho), `DefineBitsJPEG2/3/4` (con alfa zlib) y `DefineBits` + `JPEGTables`; `normalizeJpeg` (pareja `FF D9 FF D8` entre tablas e imagen); `detectBitmapOnly(svg)` (formas con solo rellenos `<pattern>`, densidad = `1 / escala del relleno` a 2 decimales).
- `src/swf/shape.ts` y `src/raster/direct.ts`: lector de estilos de relleno de `DefineShape` 1-4 (incluidos los `NewStyles` internos) y `directBitmap(sw, sprite)`, que extrae el bitmap de un símbolo "solo bitmap" sin pasar por SVG. Hace falta porque arakne 0.5.3 no pinta esas formas en `g2_frigost1y2.swf` (los 144 símbolos salen vacíos).
- RC (`shapes-raster.rc.test.ts`, en verde): `g1 symbol 1 is a bitmap-only shape rendered at native density` (1000x631, densidad 1), `frigost background 20694 decodes to 1247x881 rgba` (ver desviación 1), `raster is byte-identical across two runs`.

### T3: atlas (HECHO)

- `src/atlas/{pack,pixi-sheet,webp}.ts`: MaxRects de 4.096x4.096 con separación 2, extrusión 1, sin rotación; insertado por orden natural de nombre; spritesheet de PixiJS con `frame`, `sourceSize`, `spriteSourceSize`, `trimmed`, `anchor` y `meta.scale`. `src/shapes/atlas-build.ts` escribe páginas con huella (se salta la página si su contenido no cambió) y admite 2 páginas a la vez.
- Test primero para el fallo encontrado después (ver desviación 7): `every frame and its extruded border fit inside a page of at most 4096` falló en rojo con `expected 4098 to be less than or equal to 4096` y pasa tras restar la separación al límite del empaquetador.
- Tests unitarios (en verde): `packing is stable regardless of input order`, `extrusion copies border pixels`, `anchor is preserved in pixi json`.

### T4: etapas `shapes-tiles` y `shapes-backgrounds` (HECHO)

- `src/shapes/{tiles,tiles-worker,backgrounds,backgrounds-worker,backgrounds-index,common,warnings}.ts`. Un worker por tanda de 100 símbolos y modo de exportación (`own`, `full` = `--full-animation` para `random_child` y `anim_child`, `first` = frame 1 para `procedural`). Cada textura se rasteriza a escala 2 (con `fixHairlines` y `padToGrid`), se recorta a su caja alfa y se guarda en la caché; la etapa principal empaqueta los atlas, escribe `tiles/tiles.json` y `backgrounds/index.json` y aplica la sanidad.
- Resultado: `g=835` (624 de `g1`/`g2` + 211 de Frigost) y `o=6310` ids (duplicados resueltos con `chosen` del censo), 22.640 texturas, 4 páginas de suelos y 116 de objetos, 278 fondos sueltos (211 de las bibliotecas de Frigost, 67 suelos con lienzo mayor de 1.024 px a escala 2) y 921 `frigost_backgrounds/*.swf` a 1247x881 nativos.
- Sanidad (`BUILD/shapes-warnings.json`): 2.171 avisos, 1.581 de ellos `empty` confirmados por la lista de visualización del SWF (explicados por la propia etapa), 0 fuera de `known-issues.json`. `known-issues.json` lleva 213 entradas con motivo (ver "Dudas abiertas" para lo que debe firmar T8).
- RC (`shapes-tiles.rc.test.ts`, 9 tests en verde): los 7 nombrados, más `every atlas frame lies inside its page` y la comprobación de que todo lo de `known-issues.json` tiene motivo. `frigost backgrounds: 921 webp at 1247x881` comprueba las 921 dimensiones.

### T5: etapas de iconos y artworks (HECHO)

- `src/shapes/{icon-common,items,artworks,icons}.ts`. Items y hechizos: SVG del frame 1 a escala 4, recorte a la caja real, encaje centrado en 64 y 128 (lanczos3) y un atlas por tipo (`items/<tipo>-64.webp/.json`, `-128`), `meta.scale = "1"`. Artworks: escala 2, WebP quality 90. Iconos de UI: `fixHairlines` a escala 2, `viewBox` añadido y svgo 4.1.0 con `prefixIds`.
- Resultado: 6.899 iconos de objeto en 125 atlas y 678 de hechizo (675 `up`, 3 `back`) a 64 y a 128; 1.350 artworks; 578 SVG (48 de `loader.swf`, 41 de efectos, 72 de estados, 417 de las carpetas de `clips/`).
- RC (`shapes-icons.rc.test.ts`, 5 tests en verde); desviaciones 2 y 3.

### T6: etapa `shapes-audio` (HECHO)

- `src/shapes/audio.ts`: 905 efectos y 48 músicas extraídos sin recodificar (se quitan los 2 bytes de `SeekSamples` y se comprueba la sincronía `FF Ex`/`ID3`), `audio/index.json` con `effects`, `effectNames`, `musics`, `ambiances` (20) y `missing`.
- Tests: `mp3.test.ts` (2, uno nombrado) y `shapes-audio.rc.test.ts` (3 nombrados, en verde). `missing` = `speakingItems_1`, `_2`, `_3`.

### T7: etapa `shapes-demonis` (HECHO)

- `src/shapes/demonis-images.ts`: 469 PNG/JPG a WebP con el mismo tamaño (quality 90), 673 retratos en atlas, 6 SVG copiados, 233 logros a 128 px.
- RC (`shapes-demonis.rc.test.ts`, 3 en verde); desviaciones 4 y 5.

## Comandos de aceptación

```text
pnpm check
  biome check .: Checked 105 files, sin errores
  tsc --noEmit (todos los paquetes): 0 errores
  depcruise: sin violaciones
  vitest run --project '!pipeline-rc': Test Files 43 passed (43), Tests 190 passed (190)

pnpm pipeline shapes --jobs 2          (41 min con los símbolos en caché; la primera pasada completa tardó unas 3 h y media en total)
  shapes-tiles: g=835 o=6310, fondos=278, texturas=22640, páginas g=4 o=116, 7145 símbolos de caché, 1128 s, 0 errores, 2144 avisos (0 sin explicar)
  shapes-backgrounds: 921 fondos de Frigost (0 convertidos, 921 de caché), 0 errores   (600 s en frío)
  shapes-items: 7577 iconos en 127 grupos (x2 tamaños), 0 errores, 2 avisos (0 sin explicar), 1238 s
  shapes-artworks: 1350 de 1350 artworks, 0 errores, 2 avisos (0 sin explicar)
  shapes-icons: 578 SVG, 0 errores, 23 avisos (0 sin explicar), 15 s
  shapes-audio: 905 efectos y 48 músicas, 3 sin fichero, 0 errores, 1 s
  shapes-demonis: 469 imágenes, 673 retratos en 11 páginas, 6 svg, 233 logros, 0 errores, 102 s
  shapes: tiles g=835 o=6310, backgrounds=1199, items=6899, audio=953, 0 errores

pnpm pipeline publish
  publish: 19826 ficheros, version aff58517f926

DC_JOBS_HIGH=2 pnpm test:pipeline
  Test Files 14 passed (14), Tests 59 passed (59), Duration 81.76s

pnpm pipeline shapes-review            (26 s)
  shapes-review: suelos=60 objetos=120 iconos=20 fondos=10 en assets-out/_build/review
```

Tamaños de salida: `tiles/` 298 MB, `backgrounds/` 198 MB, `items/` 57 MB, `spellicons/` 3 MB, `artworks/` 39 MB, `icons/` 11 MB, `audio/` 118 MB, `demonis/` 55 MB. Caché local: 1,8 GB (`.pipeline-cache/`).

Etapas sueltas: `shapes-tiles`, `shapes-backgrounds`, `shapes-items`, `shapes-artworks`, `shapes-icons`, `shapes-audio`, `shapes-demonis` y `shapes-review`; todas aceptan `--only <glob sobre la ruta del SWF>` y `--limit N` (primeros N elementos), pensadas para probar con un subconjunto.

## Muestra para T8

`assets-out/_build/review/` (no versionada; se regenera con `pnpm pipeline shapes-review`):

- `suelos.png` (60: 28 estáticos, 12 `random_variant`, 4 `stop_multi`, 16 `random_child`), `objetos.png` (120: 7 procedurales, 10 `stop_multi`, 10 `random_variant`, 10 `anim_loop`, 10 `anim_child`, 10 `random_child`, 5 de los 27 duplicados y 58 estáticos), `iconos.png` (20 SVG de UI rasterizados a escala 2) y `fondos.png` (10).
- `index.json`: lista por mosaico en el orden de lectura (filas de 12 celdas), con el motivo de la elección y, para suelos y objetos, el comando FFDec del mismo símbolo (`java -Xmx1536m -jar tools/pipeline/vendor/ffdec/ffdec.jar -format sprite:png -selectid <id de carácter> -export sprite <dir> <swf>`). La cruz roja de cada celda es el (0,0) del símbolo según el atlas publicado.
- Pendiente de T8: comparar a ojo con FFDec, dar por buena o ajustar `fixHairlines`, y revisar `tools/pipeline/shapes/known-issues.json`.

## Desviaciones del contrato

1. **`17409` no existe como SWF.** Solo hay PNG; los 921 SWF de `frigost_backgrounds/` van de 20694 a 21920. El test `frigost background 17409 decodes to 1247x881 rgba` se llama `frigost background 20694 ...` y comprueba también que `17409.swf` no existe. Los ejemplos del sprint con `17409` son ilustrativos.
2. **Iconos de objeto 6.899, y los de hechizo aparte.** El resumen de `shapes` imprime `items=6899` (objetos) y `shapes-items` imprime 7.577 (objetos más 678 de hechizo). Los atlas de iconos llevan `meta.scale = "1"` (los píxeles son los del icono, no "dos por px de Flash").
3. **Efectos: 41 SVG y no 42.** `effectsicons.swf` exporta 38 `Icon_<n>` y 4 nombres con símbolos (`Icon*`, `Icon+`, `icon-`, `IconQte`), que salen como `times`, `plus`, `minus` y `qte` (los símbolos no valen en un nombre de fichero; `Icon*` se pide a arakne por id de carácter). `IconQte` solo contiene un campo de texto y no genera SVG (entrada de `known-issues.json`). El test de efectos espera 41.
4. **Retratos del bestiario en varias páginas.** 673 retratos de ~512x450 px no caben en una página de 4.096x4.096: salen `bestiary/portraits-<n>.webp/.json` (11 páginas) y no `portraits.webp`. Los 21 iconos de `bestiary/stats/` van sueltos.
5. **Logros: 233 iconos más 18 PNG.** `achievements/artworks/N.png` (9) y `achievements/artworks/N.swf` darían la misma salida `achievements/artworks/N.webp`: el PNG conserva el nombre (regla "mismo nombre, mismo tamaño") y el icono del SWF lleva sufijo `-icon`.
6. **Dos fallos de herramientas que tumbaban el proceso o el lote, resueltos en el pipeline.** `resvg-js` 2.6.2 hace `panic` (aborta el proceso) con `<filter filterUnits="userSpaceOnUse">` sin región, que arakne emite como `feConvolveMatrix` (medido en `o6.swf` 2747 y `artworks/servers/21.swf`): `stripRegionlessFilters` los quita antes de pintar (con test unitario). arakne 0.5.3 sale con código 1 y no exporta el carácter cuando encuentra un filtro que no implementa (inner glow, inner shadow): el lote se reintenta símbolo a símbolo y los que fallan quedan como textura vacía con aviso (`o6605`, `Flag_xx`, `emblems/customset/5` y `8`).
7. **Bug propio del empaquetador, corregido.** `maxrects-packer` deja que un rectángulo llegue hasta `ancho + separación`: varias texturas de objetos quedaban 2 px fuera de la página de 4.096 (descubierto con `shapes-review`, que recorta del atlas publicado: `o7043_f1` empezaba en x=4040 con 57 px de ancho). El límite pasó a `4096 - separación` y se regeneraron todos los atlas. Test añadido (ver T3).
8. **`origin` y `sizePx` de `tiles.json` son los de la textura recortada del frame 1**, como en el ejemplo del sprint (`ground 3`: origen `[26.9, 14]` en `[55, 29.5]`), y los frames llevan `trimmed`, `spriteSourceSize` y `anchor` respecto del lienzo original (la unión de los frames de arakne). La sanidad (origen dentro del lienzo ampliado un 50 %, suelos de 53x27 con el origen a ±1 px del centro, lienzo < 2.048 px) se mide sobre el lienzo original, no sobre la caja recortada.
9. **Frames vacíos explicados por el SWF no cuentan como fallo.** Una textura vacía (1x1 transparente, 1.581 casos) se explica sola si la lista de visualización del SWF también está vacía en ese frame; solo `arakneEmpty` (arakne no pintó lo que sí hay) exige entrada en `known-issues.json`.
10. **WebP:** `effort 6` en tiles, objetos e iconos como pide el sprint; **`effort 4`** en fondos, artworks e imágenes de Demonis (el sprint solo fija `quality 90`; con effort 6 un fondo de 1247x881 tarda 5 s y con 4 unos 0,3 s, a cambio de un 3 % más de peso).
11. **Clave del índice de fondos.** Los ids 20694-20697 existen como símbolo de `g2_frigost1y2` y como `frigost_backgrounds/*.swf`. En `backgrounds/index.json` el de `frigost_backgrounds` conserva la clave `<id>` y el de la biblioteca pasa a `ground/<id>`. `tiles.json` sigue apuntando a `backgrounds/<id>.webp` para el de la biblioteca.
12. **Caché.** Las texturas se cachean en `.pipeline-cache/shapes-tiles/<etiqueta>/` con una etiqueta que incluye un hash del código (`swf/`, `vector/` sin `arakne.ts`, `raster/` sin `resvg.ts`, `shapes/common.ts`, `shapes/tiles-worker.ts`). `arakne.ts` y `resvg.ts` quedan fuera a propósito: el primero solo lanza PHP (su SVG tiene caché propia por sha1) y el segundo solo sanea entradas que tumbaban el proceso, así que cambiarlos no cambia lo ya renderizado. Artworks y Demonis usan una constante de formato (`artworks-1`, `demonis-1`) en lugar del hash.
13. **Presupuesto de tamaño.** Suelos y objetos suman 298 MB frente a los 250 MB de A §9.9 (la mayoría, 116 páginas de objetos por animaciones largas como `o1:242`). Es del sprint 10; queda anotado en `docs/backlog.md`.
14. **Fondos con bitmap menor que la forma.** En `g2_frigost1y2` y `g3_frigost3` la forma mide 800x602 pero el bitmap 743x434: se exporta el bitmap tal cual (tamaño `743x434`, origen `[1,1]`) y se descarta el relleno que Flash estiraría hacia fuera; el mapa se enmascara a 742x432 de todos modos.

## Decisiones provisionales (impacto bajo)

- Preguntas abiertas 1, 2 y 3 del sprint: opciones provisionales aplicadas (SWF de Frigost; sin `frigost_resources`; iconos de objeto en WebP).
- Nombres de `icons/effects/` para los 4 símbolos especiales (desviación 3) y sufijo `-icon` en los logros que chocan con un PNG (desviación 5).
- `known-issues.json` se generó clasificando los avisos por clase; las razones dicen qué se comprobó y qué queda para T8.

## Dudas abiertas

- T8 debe firmar `known-issues.json`: 158 símbolos `origin` (objetos cuyo contenido queda lejos del (0,0), p. ej. `o448` con 291 frames y `o449`), 13 `size` (objetos de decorado de más de 1.024 px de lado, por ejemplo `o4279` a 3.092x2.128), 8 `groundCenter`, 6 `arakneEmpty` (2 por `DefineMorphShape`, 4 frames vacíos de hijos anidados), 1 `arakneError` (`o6605`, inner glow), 11 `noSvg` y 14 `emptyIcon` en iconos de UI (banderas del loader con inner glow, 2 emblemas con inner shadow, textos sueltos y SWF vacíos), 2 `emptyArtwork`. Si algún objeto de `size` debe ser fondo, hay que cambiar la regla de `isBg` (hoy solo suelos).
- `Flag_xx` de `loader.swf` (9 banderas de idioma) no tienen SVG por el filtro inner glow: ¿se rehacen a mano en React o se parchea arakne?
- `random_child` y `anim_child` usan `--full-animation`: el número de frames lo decide arakne (máximo de los hijos). El sprint 08/09 debe confirmar que los frames "muertos" (p. ej. `o1:14` exporta 11 variantes, de las que 7 son idénticas en tamaño) no se publican como variantes.
- Los tiempos de la primera pasada completa fueron largos (unas 3,5 h con `--jobs 2`: 22 min de símbolos y 20-40 de atlas por familia, 10 min de fondos, 25 min de iconos, 50 min de artworks). La caché deja la segunda pasada en 41 min, casi todo `shapes-items`, que rasteriza todo cada vez (en `docs/backlog.md`).

## Texto propuesto para documentos protegidos

- `sprints/sprint-07-pipeline-formas.md`, pregunta abierta 1 y ejemplos: "`frigost_backgrounds/17409` solo existe como PNG; los SWF van de 20694 a 21920."
- `sprints/sprint-07-pipeline-formas.md`, tabla de salidas: "`bestiary/portraits-<n>.webp` + `.json` (11 páginas)", "`icons/effects/<n>.svg` (38) y `times`, `plus`, `minus` (3; `IconQte` es solo texto)", "`items=6899` cuenta solo los iconos de objeto".
- `docs/CONTRACTS.md`, C6: "`backgrounds/index.json`: si un id está en la biblioteca de suelos y en `frigost_backgrounds`, el de `frigost_backgrounds` conserva la clave `<id>` y el de la biblioteca pasa a `ground/<id>`." y "los atlas de iconos (`items/`, `spellicons/`, `demonis/bestiary/portraits-<n>`) llevan `meta.scale = "1"`".
- `docs/decisions.md` (impacto bajo, sprint 07): "Sprint 07: WebP con `effort 4` en fondos, artworks e imágenes de Demonis; `effort 6` en tiles, objetos e iconos. `known-issues.json` clasifica por clase y se revisa en T8."

## Revisión T8 (Opus)

Veredicto: **aceptado** tras una ronda de corrección. La muestra (60 suelos, 120 objetos, 20 iconos, 10 fondos) coincide con FFDec en forma, color, recorte y origen; la regla de trazos finos se da por buena sin cambios. Aparecieron dos defectos de filtros que afectaban a cientos de texturas y se corrigieron en esta revisión.

Mosaicos y comparaciones adjuntos en `sprints/reports/sprint-07/` (WebP): `suelos`, `objetos`, `iconos` y `fondos` (los de `assets-out/_build/review/`, regenerados después de las correcciones) y `t8-*-vs-ffdec` (izquierda, atlas publicado; derecha, FFDec a zoom 2 con `-Xmx1536m`).

### Qué se comprobó

- **Orígenes y recortes, medidos y no solo a ojo.** Un script de comparación (fuera del repo) exporta con FFDec el PNG (zoom 2) y el SVG del frame 1 de los 180 suelos y objetos de la muestra, toma el (0,0) del `<g transform>` de FFDec y lo compara con el `anchor` del atlas, relativo a la caja alfa. Resultado: 171 de 180 coinciden a ±1,5 px de Flash y con la misma caja; 3 están vacíos en los dos lados (`o25` f1, `o3666`, `o6566`); los 6 restantes (`o2172`, `o4352`, `o4641`, `o20469`, `g171`, `o1630`) solo difieren porque FFDec añade al PNG el margen de sus filtros y no al SVG, o por píxeles casi transparentes del borde (a ojo, el dibujo es el mismo). Ejemplo con aviso `origin`: en `o1528` FFDec da el (0,0) en (-12,15; 37,3) de un lienzo de 20,25x18,45 y el atlas en (-12,2; 36,3) de 20,5x17,5, tras recortar 1 px por arriba.
- **Trazos finos (`fixHairlines`).** El personaje `o2000` y los objetos `o2987`, `o3274` y `o12180` contra FFDec a zoom 2, ampliados con vecino más próximo: contornos y ojos presentes y con el mismo grosor visible. Regla aceptada tal cual (anotado en el sprint, sección "Trazos finos").
- **Fondos.** Los 10 de la muestra y `backgrounds/1` y `283` (suelos de más de 1.024 px) son idénticos a FFDec (las "burbujas" de `283` son parte del dibujo). Los de Frigost tienen el mismo aspecto que `../Demonis/docs/screenshots/frigost.png`.
- **Texturas vacías.** Las 6 `arakneEmpty` (`o25` f1, `o515` f3, `o7529` f5, `o7544` f5 y los `DefineMorphShape` `o4267` y `o6551`) también salen vacías en FFDec: no se pierde nada visible. El artwork `big/2720` sí lo pinta FFDec (un ave de 400x300) y arakne no: queda en `known-issues.json` y en `docs/backlog.md` para el sprint 10.

### Correcciones (ronda 1)

1. **Sombras y desenfoques quitados.** `stripRegionlessFilters` eliminaba todo `<filter filterUnits="userSpaceOnUse">` sin región para esquivar el `panic` de resvg. arakne emite así todos los desenfoques de radio <= 9 (`feConvolveMatrix`), las sombras y resplandores pequeños y la identidad 1x1: en la caché había 342 símbolos de mapa y 421 SVG de línea de tiempo (iconos de objeto, artworks e iconos de UI) afectados, con sombras de borde duro (ver `o2172` en `t8-filtros-vs-ffdec`). Ahora `fixRegionlessFilters` (`src/raster/resvg.ts`) les da la región que arakne da a los gaussianos: el rectángulo `0,0,width,height` del `<use>` que los lleva, ampliado con el radio del núcleo (en píxeles de salida, dividido por la escala acumulada), `3·stdDeviation` y el `feOffset`. Si ningún `<use>` con tamaño los referencia, se siguen quitando. Aun con región, resvg 2.6.2 aborta con 2 artworks concretos, `servers/21` y `servers/6001` (una combinación de filtros que no se pudo aislar), así que un SVG con filtros corregidos se pinta en un proceso hijo (`src/raster/resvg-child.cjs`) y, si el hijo muere, se repinta con los filtros quitados como antes. Test primero: `rasterizes a blurred use without dropping the blur` en rojo con el comportamiento anterior (`expected 0 to be greater than 0`) y en verde después, más 3 tests de la región (`test/unit/svg-filters.test.ts`, 6 en total).
2. **Resplandor y sombra interiores.** arakne 0.5.3 lanza `Not implemented: inner glow filter` o `Inner shadow is not supported` y pierde el carácter entero: `o6605` (un asador de mapa, visible en el juego), las 9 `Flag_xx` y `emblems/customset/5` y `8` salían vacíos. `ARAKNE_BIN` apunta ahora a `tools/pipeline/php/swf-extract.php`, que carga `php/overrides/InnerFilters.php` antes del autoloader: sustituye `SvgGlowFilter` y `SvgDropShadowFilter` (el `outer` es copia literal de arakne, LGPL-3.0) e implementa el interior como complemento del alfa, desplazado, difuminado y recortado con el alfa de la forma, con región explícita. No se toca `vendor/` (que no se versiona).

Invalidación de caché: la etiqueta de `shapes-*` no incluye `resvg.ts`, `config.ts` ni `php/`, así que se borraron a mano solo las entradas afectadas (343 símbolos de `shapes-tiles` y 116 sellos de `shapes-artworks`); los SVG de arakne siguen valiendo y los fallos no se cacheaban. Anotado en `docs/backlog.md` para meter esos ficheros en la etiqueta en la próxima pasada completa.

### `known-issues.json` firmado

213 entradas pasan a 201, todas con `"review": "T8 Opus, 11-oct-2026"` y el motivo revisado. Salen las 12 que ya no avisan (9 `Flag_xx`, `customset/5` y `8`, `o6605`). Quedan 158 `origin` (verificados contra FFDec), 8 `groundCenter` (rombos incompletos; el origen es correcto), 13 `size`, 6 `arakneEmpty` (vacíos también en FFDec), 14 `emptyIcon` (solo texto o SWF vacío) y 2 `emptyArtwork` (`884` sin contenido; `2720` pendiente).

### Decisiones provisionales del orquestador

El usuario delegó estas decisiones; se anotan en las preguntas abiertas 4 a 7 del sprint y en `docs/decisions.md`:

- **Objetos de más de 1.024 px** (13, por ejemplo `o4279`, de 1505x1058 px de Flash: árboles gigantes, un barco, un acantilado): siguen siendo objetos de celda en el atlas. Caben en una página de 4.096 y un fondo suelto comparte espacio de ids con los suelos, no con los objetos; cambiarlo obligaría a otro índice sin ganar nada. El presupuesto de tamaño lo revisa el sprint 10.
- **`Flag_xx` de `loader.swf`**: ni a mano en React ni parche del paquete; salen del SWF con el override de filtros interiores (589 SVG de UI en lugar de 578). El viñeteado queda algo más suave que en FFDec; suficiente para un selector de idioma.
- **WebP `effort 4`** en fondos, artworks e imágenes de Demonis (desviación 10 del implementador): aceptado.
- **Filtros sin región**: darles región en lugar de quitarlos (corrección 1).

### Documentos protegidos aplicados

- `sprints/sprint-07-pipeline-formas.md`: ejemplo de `17409` corregido a `20694` con la nota del rango; regla `ground/<id>`; `meta.scale = "1"` en los atlas de iconos; tabla de iconos de efectos (38 más `times`, `plus` y `minus`); retratos en `portraits-<n>` (11 páginas); `items=6899` cuenta solo objetos; veredicto de trazos finos; preguntas abiertas 4 a 7.
- `docs/CONTRACTS.md`, C6: excepción `meta.scale = "1"` y clave `ground/<id>`, con su fila en el registro de ampliaciones.
- `docs/decisions.md`: filas 07/4 a 07/7 añadidas a mano. **No** se regeneró con `node sprints/_decisiones.cjs .`: el generador borraría las filas 4 a 9 del sprint 11 (solo viven en `decisions.md`) y reescribiría las del sprint 08. Anotado en `docs/backlog.md`.
- `docs/backlog.md`: líneas del sprint 07 actualizadas (filtros, caché, tamaño del desenfoque, generador de decisiones).

### Comandos

```text
pnpm vitest run --project pipeline svg-filters      # 6 passed (antes de la corrección: 1 failed, expected 0 to be greater than 0)
pnpm pipeline shapes --jobs 2                         # primera pasada tras invalidar
  shapes-tiles: g=835 o=6310, fondos=278, texturas=22640, páginas g=4 o=116, 6802 símbolos de caché, 1186 s, 0 errores, 2142 avisos (0 sin explicar)
  shapes-backgrounds: 921 fondos de Frigost (0 convertidos, 921 de caché), 0 errores
  shapes-items: 7577 iconos en 127 grupos (x2 tamaños), 0 errores, 2 avisos (0 sin explicar), 730 s
  shapes-artworks: panic de resvg en 2 artworks; corregido con el proceso hijo y repetido por etapas:
pnpm pipeline shapes-artworks / shapes-icons / shapes-audio / shapes-demonis
  shapes-artworks: 1350 de 1350 artworks, 0 errores, 2 avisos (0 sin explicar), 33 s
  shapes-icons: 589 SVG, 0 errores, 12 avisos (0 sin explicar), 8 s
  shapes-audio: 905 efectos y 48 músicas, 3 sin fichero, 0 errores, 1 s
  shapes-demonis: 469 imágenes, 673 retratos en 11 páginas, 6 svg, 233 logros, 0 errores, 0 avisos (0 sin explicar), 122 s
pnpm pipeline shapes-review                           # suelos=60 objetos=120 iconos=20 fondos=10, 27 s
pnpm pipeline publish                                 # 19837 ficheros, version ab3d9023e3f6
pnpm check                                            # biome sin errores; tsc 0 errores; depcruise sin violaciones; 88 ficheros, 572 tests
DC_JOBS_HIGH=2 pnpm test:pipeline                     # 14 ficheros, 59 tests
pnpm pipeline shapes --jobs 2                         # pasada completa final, todo de caché salvo items y demonis
  shapes: tiles g=835 o=6310, backgrounds=1199, items=6899, audio=953, 0 errores
```

### Pendientes (en `docs/backlog.md`)

- `artworks/big/2720`: FFDec lo pinta y arakne no (sprint 10).
- La etiqueta de caché de `shapes-*` no incluye `resvg.ts`, `config.ts`, `php/` ni versión de artworks (sprint 10, próxima pasada completa).
- Tamaño de los desenfoques de `feConvolveMatrix` respecto al original (medir con SSIM en el sprint 10).
- 2 artworks que resvg aborta aun con región se pintan con los filtros quitados (sombra dura).
- Sincronizar `sprints/_decisiones.cjs` con `docs/decisions.md`.
