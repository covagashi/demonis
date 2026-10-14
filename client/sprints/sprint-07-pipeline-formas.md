# Sprint 07: pipeline de formas estáticas (suelos, objetos, fondos, iconos, audio)

| Campo | Valor |
|---|---|
| Ejecutor principal | DEVIN (etapas deterministas con reglas cerradas y recuentos comprobables) |
| Revisión | OPUS revisa al final la regla de trazos finos y una muestra de capturas (T8). El resto pasa directo con checks en verde |
| Depende de | Sprints 05 y 06 con informe `HECHO` |
| Carril | B (pipeline de assets) |
| Acerca al modo Héroes | Indirecto: mapas, iconos y sonidos que ve cada héroe |

## Objetivo

Al terminar, `pnpm pipeline shapes` produce todo lo que no es sprite animado ni hechizo:
- los atlas WebP de suelos y objetos de mapa con su índice `tiles/tiles.json`;
- los fondos de mapa sueltos;
- los iconos de objetos y de hechizos a 64 y 128 px;
- los artworks;
- los iconos de UI en SVG;
- el audio en MP3 con su índice;
- las imágenes propias de Demonis en WebP.

Todo sale del SVG maestro (arakne/swf) rasterizado con resvg a escala 2, o del bitmap original
cuando el símbolo es un bitmap. Se comprueba con recuentos, sanidad de tamaños y orígenes, y
determinismo.

## Contexto mínimo

Convenciones del sprint 05 (`RC`, `OUT`, `BUILD`, `CACHE`, `stableStringify`, workers, `sources.json`,
matrices `[a,b,c,d,tx,ty]` en px de Flash). `<ART>` = `docs/research/artifacts`.

### Herramientas (versiones fijas, anotadas en `docs/versions.md`)

| Herramienta | Uso |
|---|---|
| arakne/swf 0.5.3 (ya instalado por el sprint 05 en `tools/pipeline/php/`) | SWF → SVG. CLI `php tools/pipeline/php/vendor/bin/swf-extract`. Opciones medidas (A §7.1): `-c <id>` (cualquier carácter por id; repetible), `-e <export>` (repetible), `--full-animation` (todos los frames de un sprite, no solo el envoltorio), `--frames <lista>`, `--frame-format svg`, `--output-filename "{basename}/{name}{_frame}.{ext}"` |
| `@resvg/resvg-js` 2.6.2 | SVG → PNG; siempre `fitTo: {mode: "zoom", value: escala}` y `font: {loadSystemFonts: false}` |
| `sharp` | PNG → WebP y redimensionado de iconos |
| `maxrects-packer` | Empaquetado de atlas |
| `svgo` | Optimizar los SVG de UI |

PHP se invoca con `-d memory_limit=-1` (`g3_frigost3.swf` pesa 131 MB) y se ignoran en stderr las
líneas `Warning: Module ... already loaded` (sprint 05, "Trampas").

### Trazos finos (defecto medido de arakne, A §7.1)

Los contornos negros de personajes y objetos son trazos de 1 twip (`stroke-width="0.05"` en el SVG
de arakne). Rasterizados tal cual se vuelven invisibles: el objeto pierde contornos y los personajes
los ojos. En Flash, un trazo fino se pinta con al menos 1 píxel de pantalla. Regla del
post-proceso `fixHairlines(svg, escala)`, por cada elemento con `stroke-width`:

```
s_acc  = escala acumulada del elemento = sqrt(|det(M)|), con M = producto de los transform
         de sus ancestros dentro del SVG (sin contar la escala de rasterizado)
w_eff  = stroke-width * s_acc                    (ancho en px de Flash)
si w_eff < 1 / escala:  stroke-width = (1 / escala) / s_acc
```

Así, a escala 2 ningún trazo queda por debajo de 1 píxel de salida. Hetwan resuelve lo mismo
marcando `vector-effect="non-scaling-stroke"`; aquí no se usa porque resvg no lo implementa igual.
La revisión visual de la regla la hace OPUS en T8 y se mide contra FFDec en el sprint 10.
Revisión T8 (11-oct-2026): regla aceptada sin cambios. Contra FFDec a zoom 2, los contornos y los
ojos de personajes y objetos salen con el mismo grosor visible (capturas en `sprints/reports/sprint-07/`).

### Suelos, objetos y fondos (A §3)

- Bibliotecas: suelos `g1.swf` (498 exports numéricos, ids 1..579) y `g2.swf` (126, 489..635);
  fondos Frigost `g2_frigost1y2.swf` (144, 14001..40071) y `g3_frigost3.swf` (67, 50000..51001);
  objetos `o1..o12.swf` (6.310 ids únicos, 1..201000). Los duplicados de objeto se resuelven con
  `duplicates[].chosen` del censo (sprint 05).
- Origen: el (0,0) del símbolo es el **centro del rombo de la celda** (suelos y objetos). Los
  fondos grandes de `g1`/`g2` y los de Frigost se colocan en el (0,0) del contenedor del mapa.
- Clases de símbolo (del censo, campo `symbols[id].cls`) y cómo se exportan:

| Clase | Recuento g / o | Qué se exporta | Campo en `tiles.json` |
|---|---|---|---|
| `static` | 695 / 5.378 | frame 1 | `{"kind":"static"}` |
| `random_variant` | 93 / 328 | los N frames del símbolo | `{"kind":"random_variant","variants":N}` |
| `random_child` | 43 / 429 | los N frames del hijo que lleva el azar, con la matriz del hijo aplicada | `{"kind":"random_variant","variants":N,"child":true}` |
| `stop_multi` | 4 / 102 | los N frames (suelos: 15 = pendientes 1..15; objetos: estados de `GDF`) | `{"kind":"stop_multi","frames":N}` |
| `anim_loop` | 0 / 15 | los N frames | `{"kind":"anim_loop","frames":N,"fps":60}` |
| `anim_child` | 0 / 80 | los frames del hijo animado, con su matriz | `{"kind":"anim_loop","frames":N,"fps":60,"child":true}` |
| `procedural` | 0 / 7 | frame 1 como imagen fija | `{"kind":"procedural","frames":1}` (el sprint 09 decide si se animan) |

  Los frames se numeran desde 1, como en Flash (`gotoAndStop(slope)`, `GDF`).
- Atlas o fondo suelto: un símbolo de suelo (g) cuyo ancho o alto a escala 2 supere 1.024 px se
  escribe como `backgrounds/<id>.webp` y en `tiles.json` lleva `"isBackground": true` (los suelos
  y los fondos comparten el espacio de ids, A §3.1). Todo símbolo de `g2_frigost1y2`, `g3_frigost3`
  y `frigost_backgrounds` es fondo suelto.
- Formas rellenas solo con bitmap (fondos, muchos suelos JPEG3): se rasterizan a la densidad
  nativa del bitmap, no a escala 2. La densidad sale de la matriz del relleno. Ejemplo medido:
  `g1:1` a 3x da 3000x1893 y 7,3 MB sin ganar detalle.
- `frigost_backgrounds/*.swf` (921): cada uno es una forma con un `DefineBitsLossless2` de
  1247x881. Se extrae el bitmap directamente (zlib + ARGB premultiplicado → RGBA) sin pasar por
  SVG, y se guarda como `backgrounds/frigost/<id>.webp` a resolución nativa. Los 1.051 PNG de la
  misma carpeta **no** se usan (el cliente Flash pide los `.swf`; pregunta abierta 1).
- Mapas especiales de Demonis (qué fondo usa cada mapa) son lógica del runtime (sprint 12, A §3.1);
  este sprint solo exporta.

Formato de `OUT/tiles/tiles.json` (A §3.4; `origin` = posición del (0,0) del símbolo dentro de la
textura, en px de Flash):

```json
{"ground":{"3":{"kind":"stop_multi","frames":15,"origin":[26.8,13.9],"sizePx":[55,29],"tex":["g3_f1","g3_f2"]},
           "1":{"kind":"static","isBackground":true,"origin":[0,0],"sizePx":[1000,631],"file":"backgrounds/1.webp"}},
 "object":{"26":{"kind":"anim_loop","frames":246,"fps":60,"origin":[...],"sizePx":[...],"tex":["o26_f1","..."]}},
 "duplicates":[{"id":"632","files":["o1.swf","o2.swf"],"chosen":"o2.swf","sameContent":false}],
 "atlases":["tiles/atlas/ground-0.json","tiles/atlas/object-0.json"]}
```

Nombres de textura: suelo `g<id>_f<k>`, objeto `o<id>_f<k>` (con `k` desde 1, también si solo hay
un frame).

Índice de fondos `OUT/backgrounds/index.json` (lo consume el sprint 12 para colocar los fondos;
**ampliación de C6**):

```json
{"1":{"file":"backgrounds/1.webp","originPx":[0,0],"sizePx":[1000,631]},
 "20694":{"file":"backgrounds/frigost/20694.webp","originPx":[0,0],"sizePx":[743,434],"bitmapPx":[1247,881]}}
```

`frigost_backgrounds/17409` solo existe como PNG; los SWF van de 20694 a 21920 (ejemplo corregido en
la revisión T8). Si un id está en la biblioteca de suelos y en `frigost_backgrounds` (20694-20697),
el de `frigost_backgrounds` conserva la clave `<id>` y el de la biblioteca pasa a `ground/<id>`.

`originPx` = posición del (0,0) del símbolo dentro de la imagen y `sizePx` = tamaño que ocupa en el
mundo, los dos en px de Flash (los bounds de la forma); `bitmapPx` = resolución real de la imagen
cuando difiere de `sizePx * 2`. El runtime escala la imagen a `sizePx`.

### Atlas

- Formato **spritesheet de PixiJS** (`frames`, `meta.image`, `meta.scale`), con `meta.scale = "2"`,
  así que una unidad del mundo es un px de Flash (C6). Cada frame lleva `anchor` = `origin / sizePx`
  para que `Sprite.anchor` caiga en el (0,0) de Flash.
- Páginas de como mucho 4.096x4.096 px, separación de 2 px y borde extruido 1 px. Las texturas se
  insertan ordenadas por nombre, así el resultado es estable.
- WebP: tiles y objetos con `quality 92`, `alphaQuality 100`, `effort 6`; fondos con `quality 90`.
  Los iconos de UI van en SVG, sin rasterizar.
- Los atlas de iconos (`items/`, `spellicons/`, `demonis/bestiary/portraits-<n>`) llevan
  `meta.scale = "1"`: sus píxeles son los del icono, no dos por px de Flash.

### Iconos, artworks y UI (A §8.4)

| Fuente | Salida | Regla |
|---|---|---|
| `clips/items/<tipo>/<gfx>.swf` (6.899) | `items/<tipo>-64.webp` + `.json` y `items/<tipo>-128.webp` + `.json` | frame 1 de la raíz; caja = bounds reales (el escenario 550x400 no sirve); encajado centrado en un cuadrado de 64 y de 128 px; textura `<gfx>` |
| `clips/spells/icons/up/*.swf` (675) y `back/` (3) | `spellicons/up-{64,128}.webp` + `.json`, `spellicons/back-*.webp` | igual que los objetos |
| `clips/artworks/<grupo>/**` (1.350) | `artworks/<grupo>/<id>.webp` | frame 1 de la raíz, escala 2, WebP `quality 90` |
| `loader.swf`: exports que cumplen `/Icon/` o `/^Flag/` | `icons/loader/<export>.svg` | SVG de arakne, `fixHairlines` a escala 2 y svgo. Las pantallas `UI_*` **no** se exportan (se rehacen en React) |
| `clips/effectsicons.swf` (42 exports: 38 `Icon_<n>` y `Icon*`, `Icon+`, `icon-`, `IconQte`), `clips/statesicons.swf` (72 `State_<n>`) | `icons/effects/<n>.svg` (38) y `times`, `plus`, `minus` (3; `IconQte` es solo texto), `icons/states/<n>.svg` | igual |
| `clips/{smileys,emotes,alignments,emblems,jobs,challenges,points,gifts,evenementials,extra}/**` | `icons/<carpeta>/<nombre>.svg` | frame 1 de la raíz; SVG |
| `demonis/achievements/**/*.swf` (233) | `demonis/achievements/<id>.webp` (128 px) | como los objetos |

### Audio (A §8.2)

- `audio/effects.swf`: 905 `DefineSound`, todos MP3. `audio/musics.swf`: 48, MP3 estéreo.
- Extracción: el cuerpo de un `DefineSound` MP3 es `SeekSamples` (int16) seguido de los frames MP3.
  Se quitan esos 2 bytes y queda un `.mp3` válido sin recodificar.
- Nombre del sonido = nombre de export (`fx_466.mp3`, `Tynril_Hit`, `cls_cra.mp3`...).
- Índice `OUT/audio/index.json`, construido con la familia `audio` de `lang/es` (sprint 06):

```json
{"effects":{"466":{"file":"audio/fx/fx_466.mp3","volume":70,"loop":false}},
 "effectNames":{"HIT_DEFAUT":466},
 "musics":{"128":{"file":"audio/music/cls_cra.mp3","loop":true}},
 "ambiances":{"3":{"noises":[...],"background":[...],"minDelay":10,"maxDelay":40}},
 "missing":["speakingItems_1","speakingItems_2","speakingItems_3"]}
```

  `effects` sale de `AUE[id] = {f, v, l, s, o}`; `effectNames` de `AUEC` (claves en mayúsculas;
  los SWF llaman `playSound('hit_defaut')` en minúsculas y el runtime pasa a mayúsculas antes de
  buscar, A §11 duda 5); `musics` de `AUM`; `ambiances` de `AUA = {n, bg, mind, maxd}`.
- Recodificar a Opus **no** entra en este sprint (solo si el presupuesto del sprint 10 lo exige).

### Imágenes propias de Demonis (D §5)

| Fuente (`RC/demonis/...`) | Salida (`OUT/demonis/...`) |
|---|---|
| `bestiary/portraits/*.png` (673), `bestiary/stats/*.png` | `bestiary/portraits-<n>.webp` + `.json` (atlas, 11 páginas), `bestiary/stats/<nombre>.webp` |
| `images/**/*.png` (364) | `images/<misma ruta>.webp` |
| `commands/**/*.png` y `commands/buttons/plus.svg` | `commands/<misma ruta>.webp` y el SVG copiado |
| `classes/*.jpg` (19) | `classes/<nombre>.webp` |
| `archimonstre.png` | `archimonstre.webp` |
| `ui/*.svg` | `ui/<nombre>.svg` (copiado tal cual) |

WebP `quality 90`; mismo tamaño en píxeles que el original.

## Entregables

| Ruta | Qué es |
|---|---|
| `tools/pipeline/src/vector/{arakne,hairlines,svg-bounds}.ts` | Invocación de arakne por lotes, post-proceso de trazos, bounds del SVG |
| `tools/pipeline/src/raster/{resvg,bitmap}.ts` | Rasterizado y extracción directa de bitmaps (`DefineBitsLossless2`, JPEG2/3 con alfa) |
| `tools/pipeline/src/atlas/{pack,pixi-sheet,webp}.ts` | Empaquetado y escritura de spritesheets |
| `tools/pipeline/src/shapes/{tiles,backgrounds,items,artworks,icons,audio,demonis-images}.ts` | Etapas |
| `tools/pipeline/src/cli.ts` | Añade `shapes` y una etapa por fila (`shapes-tiles`, `shapes-items`...) |
| `tools/pipeline/test/unit/{hairlines,pack,mp3}.test.ts` | Tests sin `RC` |
| `tools/pipeline/test/rc/shapes-*.rc.test.ts` | Tests contra `RC` |
| `OUT/tiles/**`, `OUT/backgrounds/**`, `OUT/items/**`, `OUT/spellicons/**`, `OUT/artworks/**`, `OUT/icons/**`, `OUT/audio/**`, `OUT/demonis/**` | Salidas |
| `BUILD/shapes-summary.txt`, `BUILD/shapes-warnings.json` | Informes |
| `sprints/reports/sprint-07.md` | Informe con capturas de una muestra |

## Tareas

### T1: arakne por lotes y trazos finos (DEVIN, mecánico con regla cerrada)

- **Lectura:** este sprint ("Herramientas", "Trazos finos"); A §7.1; sprint 05 ("Trampas", PHP).
- **Pasos:**
  1. `arakne.ts`: `exportSymbols(swfPath, ids: string[], opts: {fullAnimation?: boolean, frames?: number[]}) → Map<id, string[] (SVG por frame)>`.
     Agrupa como mucho 200 ids por invocación de PHP; directorio de salida temporal dentro de
     `CACHE/arakne/<sha1 del swf>/`; caché por `(sha1, id, frames)`.
  2. `hairlines.ts`: `fixHairlines(svg: string, scale: number): string` con la regla exacta.
     Recorre el árbol del SVG (`<g transform>`, `<use transform>` y referencias a `defs`)
     multiplicando matrices.
  3. `svg-bounds.ts`: bounds del contenido en px de Flash a partir del `viewBox` que emite arakne y
     de la transformación del envoltorio.
- **Checks nombrados:**
  - `test/unit/hairlines.test.ts` → `hairline of 0.05 under scale 1 becomes 0.5 at raster scale 2`,
    `hairline inside a 0.25 scaled group becomes 2.0`, `strokes already wider than 1 output pixel are untouched`.
  - `test/rc/shapes-arakne.rc.test.ts` → `exports g1 symbol 510 with 3 variants` (`g1:510` da 3 SVG)
    y `exports 10.swf staticR full animation as 21 svgs` (comprobación de la CLI; los frames muertos son del sprint 08).
- **Test primero:** sí (los 3 tests de `hairlines` en rojo antes de implementar).

### T2: rasterizado y bitmaps (DEVIN, mecánico)

- **Lectura:** este sprint ("Suelos, objetos y fondos", bitmaps); especificación SWF v19 capítulo 8
  (`DefineBitsLossless2`, `DefineBitsJPEG2/3`); A §7.3.
- **Pasos:**
  1. `resvg.ts`: `rasterize(svg, scale) → {png: Buffer, width, height}` con fuentes del sistema desactivadas.
  2. `bitmap.ts`: decodificar `DefineBitsLossless2` (formato 5 = ARGB de 32 bits, zlib, alfa
     premultiplicado → RGBA sin premultiplicar), formato 3 con paleta y `DefineBitsJPEG3` (JPEG +
     canal alfa zlib). Devuelve RGBA y tamaño.
  3. Detección "forma rellena solo con bitmap": la forma tiene un único estilo de relleno de tipo
     bitmap (0x40-0x43) que cubre toda la forma; la escala de salida = densidad del bitmap
     (`1 / escala de la matriz del relleno`, redondeada a 2 decimales).
- **Checks nombrados (`test/rc/shapes-raster.rc.test.ts`):**
  - `g1 symbol 1 is a bitmap-only shape rendered at native density` (tamaño de salida 1000x631 ±1).
  - `frigost background 17409 decodes to 1247x881 rgba` (implementado como `frigost background 20694 ...`: 17409 no existe como SWF).
  - `raster is byte-identical across two runs` (10 símbolos).
- **Test primero:** no.

### T3: atlas (DEVIN, mecánico)

- **Lectura:** este sprint ("Atlas"); documentación de `maxrects-packer` y del formato spritesheet de PixiJS v8.
- **Pasos:**
  1. `pack.ts`: entrada `{name, png, width, height, anchor}`; salida páginas ordenadas. Parámetros
     fijos: 4.096x4.096, separación 2, extrusión 1, sin rotación.
  2. `pixi-sheet.ts`: escribe `<nombre>-<n>.json` con `frames[name] = {frame, sourceSize, spriteSourceSize, anchor}`
     y `meta = {image, format: "RGBA8888", size, scale: "2"}`.
  3. `webp.ts`: `sharp` con los parámetros de "Atlas".
- **Checks nombrados:** `test/unit/pack.test.ts` → `packing is stable regardless of input order`,
  `extrusion copies border pixels`, `anchor is preserved in pixi json`.
- **Test primero:** no.

### T4: etapa `shapes-tiles` y `shapes-backgrounds` (DEVIN, reglas cerradas)

- **Lectura:** este sprint ("Suelos, objetos y fondos"); sprint 05 (`census.json`, `symbols`, `duplicates`); A §3.2-3.4.
- **Pasos:**
  1. Leer `BUILD/census.json`. Para cada símbolo de `g1`, `g2` y de los `oN` elegidos, aplicar la
     tabla de clases.
  2. `random_child` y `anim_child`: localizar el hijo con varios frames (el sprint 05 ya lo
     identifica) y exportar sus frames con la matriz del hijo compuesta.
  3. Suelos de más de 1.024 px a escala 2 y todos los de Frigost → `backgrounds/`.
  4. `frigost_backgrounds/*.swf` → `backgrounds/frigost/<id>.webp` con el bitmap nativo.
  5. Escribir `tiles/tiles.json`, `backgrounds/index.json` y los atlas `tiles/atlas/{ground,object}-<n>.{webp,json}`.
  6. Sanidad (test 9.4 de A, versión de este sprint), por textura: ancho y alto > 0 y < 2.048 px
     a escala 2 (salvo fondos); el origen cae dentro del rectángulo ampliado un 50 %; los suelos de
     1 frame de 53x27 ±3 px tienen el origen a ±1 px del centro. Cada fallo va a
     `BUILD/shapes-warnings.json`; un fallo no listado en `tools/pipeline/shapes/known-issues.json`
     (versionado, empieza vacío) hace fallar la etapa.
- **Checks nombrados (`test/rc/shapes-tiles.rc.test.ts`):**
  - `tiles index covers 835 ground ids and 6310 object ids`
  - `ground 3 has 15 slope frames with centered origin`
  - `ground 510 has 3 random variants`
  - `object 26 is an anim_loop of 246 frames at 60 fps`
  - `duplicates follow census chosen file` (27)
  - `frigost backgrounds: 921 webp at 1247x881`
  - `backgrounds index has origin and size for every background file`
  - `no texture breaks the size and origin sanity rules` (o están en `known-issues.json` con motivo)
- **Test primero:** no.

### T5: etapas de iconos y artworks (DEVIN, mecánico)

- **Lectura:** este sprint ("Iconos, artworks y UI"); A §8.4.
- **Pasos:** una función por fila de la tabla. Exports de `loader.swf`: lista por expresión regular
  sobre `exports`; resultado ordenado. Encajado de iconos con `sharp.resize({fit: "contain", background: transparente})`
  partiendo del render a escala 4 para no perder detalle al reducir.
- **Checks nombrados (`test/rc/shapes-icons.rc.test.ts`):**
  - `items: 6899 icons in 125 type atlases at 64 and 128`
  - `spell icons: 675 up and 3 back`
  - `artworks: 1350 webp`
  - `loader icons are svg and contain no UI_ screens`
  - `effects and states icons: 42 and 72 svg`
- **Test primero:** no.

### T6: etapa `shapes-audio` (DEVIN, mecánico)

- **Lectura:** este sprint ("Audio"); A §8.2; `OUT/lang/es/audio.json` (sprint 06).
- **Pasos:** extraer los `DefineSound` con formato 2 (MP3) quitando 2 bytes; escribir
  `audio/fx/<export>` y `audio/music/<export>` (añadir `.mp3` si el nombre no lo lleva); construir
  `audio/index.json`. Un `DefineSound` que no sea MP3 es un error (hoy no hay ninguno).
- **Checks nombrados:**
  - `test/unit/mp3.test.ts` → `strips seekSamples and keeps the mp3 frame sync` (los 2 primeros
    bytes de salida son `0xFF 0xE?` o `ID3`).
  - `test/rc/shapes-audio.rc.test.ts` → `905 effects and 48 musics extracted`,
    `HIT_DEFAUT resolves to fx_466.mp3`, `only speakingItems 1..3 are missing`.
- **Test primero:** no.

### T7: etapa `shapes-demonis` (DEVIN, mecánico)

- **Lectura:** este sprint ("Imágenes propias de Demonis"); D §5.
- **Pasos:** conversión con `sharp`, mismo tamaño, `quality 90`; atlas de retratos del bestiario
  con el empaquetador de T3; SVG copiados sin tocar.
- **Checks nombrados (`test/rc/shapes-demonis.rc.test.ts`):** `673 bestiary portraits in atlas`,
  `every demonis png and jpg has a webp of the same size`, `achievements: 233 icons`.
- **Test primero:** no.

### T8: muestra visual y revisión (OPUS, criterio visual)

- **Lectura:** este sprint completo; `BUILD/shapes-warnings.json`; las capturas de
  `../Demonis/docs/screenshots/frigost.png`.
- **Pasos:**
  1. Generar `BUILD/review/` con un mosaico de 60 suelos, 120 objetos (incluidos los 7 procedurales,
     10 `stop_multi`, 10 `random_variant` y 5 de los 27 duplicados), 20 iconos de UI y 10 fondos.
  2. Comparar a ojo con el mismo símbolo exportado por FFDec
     (`java -jar tools/pipeline/vendor/ffdec/ffdec.jar -format sprite:png -selectid <id> -export sprite <dir> <swf>`).
  3. Dar por buena o ajustar la regla de trazos finos y anotar en `known-issues.json` cualquier
     diferencia aceptada, con motivo.
- **Checks nombrados:** mosaicos adjuntos al informe; `known-issues.json` revisado.
- **Test primero:** no.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| 3 tests de `hairlines` | `tools/pipeline/test/unit/hairlines.test.ts` | Regla de trazos finos |
| 3 tests de `pack` | `tools/pipeline/test/unit/pack.test.ts` | Atlas estable y anclas |
| `strips seekSamples and keeps the mp3 frame sync` | `tools/pipeline/test/unit/mp3.test.ts` | Audio sin recodificar |
| `tiles index covers 835 ground ids and 6310 object ids` y 6 más | `tools/pipeline/test/rc/shapes-tiles.rc.test.ts` | Suelos, objetos y fondos |
| 5 tests de iconos | `tools/pipeline/test/rc/shapes-icons.rc.test.ts` | Iconos y artworks |
| 3 tests de audio | `tools/pipeline/test/rc/shapes-audio.rc.test.ts` | Audio e índice |
| 3 tests de Demonis | `tools/pipeline/test/rc/shapes-demonis.rc.test.ts` | Imágenes propias |
| `raster is byte-identical across two runs` y 2 más | `tools/pipeline/test/rc/shapes-raster.rc.test.ts` | Rasterizado y bitmaps |

## Criterios de aceptación

```bash
pnpm check                          # verde
pnpm pipeline shapes                # termina con "shapes: tiles g=835 o=6310, backgrounds=<n>, items=6899, audio=953, 0 errores" (items cuenta solo los iconos de objeto)
pnpm pipeline publish               # manifest con las nuevas salidas
pnpm test:pipeline -- shapes        # todos en verde
```

## Fuera de alcance

- Sprites, accesorios, monturas y jinetes: sprint 08.
- Hechizos y la animación de los 7 objetos procedurales: sprint 09.
- Comparación automática con FFDec (SSIM), presupuesto de tamaño y reproducibilidad completa: sprint 10.
- Cinemáticas a vídeo: `docs/backlog.md`.
- Escala 3 (pantallas 4K): opción `--scales 2,3`, no se publica por defecto.

## Trampas conocidas

- **Fondos que comparten ids con suelos.** `backgroundNum` usa el mismo espacio que `layerGroundNum`.
  No los separes en dos espacios de nombres en `tiles.json`.
- **El escenario de los iconos no sirve de caja** (550x400 nominal): usar los bounds reales.
- **Un atlas enorme y vacío o negro** suele ser un símbolo pequeño mal acotado. La regla de sanidad
  de T4 existe para cazarlo antes de que llegue al juego.
- **Alfa premultiplicado** en `DefineBitsLossless2`: sin deshacerlo, los bordes salen oscuros.
- **`random_variant`**: el cliente original elige al azar en cada carga. Aquí solo se exportan las
  variantes; la elección determinista por `(mapId, cellId)` es del sprint 12.
- **Objetos con `applyColor`** en las librerías `oN` (copias de piezas de sprite): en un mapa esas
  llamadas no hacen nada (A §3.2). Se exportan con su color original.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | `frigost_backgrounds`: ¿los PNG de 743x434 o los SWF con bitmap de 1247x881? | Bajo | Los SWF, que son los que carga el cliente Flash |
| 2 | `clips/gfx/frigost_resources/<mapa>_<celda>.png` lo referencia el loader pero no existe | Bajo | No se exporta nada; el sprint 12 dibuja el hitbox sin cubierta |
| 3 | ¿Iconos de objeto en vectorial (SVG) en lugar de WebP? | Bajo | WebP a 64 y 128: 6.899 SVG en el DOM pesan demasiado |
| 4 | WebP de fondos, artworks e imágenes de Demonis: ¿`effort 6` como en tiles? | Bajo | `effort 4` (un fondo de 1247x881 baja de 5 s a 0,3 s por un 3 % más de peso); tiles, objetos e iconos siguen con `effort 6`. Decisión provisional del orquestador (T8) |
| 5 | Los 13 objetos de decorado de más de 1.024 px de Flash (`o3085`, `o3661`, `o3683`, `o4279`...`o4299`): ¿pasan a fondo suelto? | Bajo | No: siguen siendo objetos de celda en el atlas (caben en una página de 4.096; un fondo suelto comparte espacio de ids con los suelos, no con los objetos). Anotados en `known-issues.json`. Decisión provisional del orquestador (T8) |
| 6 | Banderas `Flag_xx` de `loader.swf` (filtro inner glow que arakne 0.5.3 no implementa): ¿a mano o parche? | Bajo | Ni a mano ni parche del paquete: `php/swf-extract.php` carga `php/overrides/InnerFilters.php`, que implementa resplandor y sombra interiores. Arregla también `o6605` y `emblems/customset/5` y `8`. Decisión provisional del orquestador (T8) |
| 7 | Filtros de arakne sin región (desenfoques de radio <= 9, sombras pequeñas): ¿quitarlos o darles región? | Bajo | Darles región a partir del `<use>` que los lleva (`fixRegionlessFilters`); quitarlos dejaba sombras duras en unos 340 símbolos de mapa, 116 artworks e iconos. Decisión provisional del orquestador (T8) |
