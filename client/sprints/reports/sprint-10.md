HECHO

# Sprint 10: verificación del pipeline (T1 a T5)

Ejecutores: `s10_impl` (Sonnet 5.5) en T1-T4 y `s10_t5` (Opus 5.5) en T5, rama `main`. Estado HECHO salvo **T4** (paridad de mapas disco/red), que sigue PENDIENTE-SERVIDOR: el código y el e2e están listos, pero necesitan el servidor de Demonis en Docker y el bot del sprint 04 (comando exacto más abajo). `pnpm pipeline verify` termina en **`verify: OK`** con 0 fallos sin listar (sección T5).

## Resumen

| Tarea | Estado | Dónde |
|---|---|---|
| T1 oráculo FFDec y SSIM | HECHA (el 95 % no se cumple: ver 9.2, lo cierra T5) | `src/verify/{ssim,ffdec,ffdec-svg,imaging,atlas,sample,oracle,known}.ts`, `verify/sample.json` |
| T2 sanidad, eventos y datos | HECHA (498 fallos de 9.4 por firmar en T5) | `src/verify/{sanity,events,data,coverage}.ts` |
| T3 reproducibilidad y presupuesto | HECHA (dos pasadas completas en limpio, idénticas; presupuestos fuera, a decidir en T5) | `src/verify/{repro,budget,levers}.ts`, `verify/budget.json` |
| T4 paridad de mapas disco/red | PENDIENTE-SERVIDOR (código y test listos) | `src/verify/map-parity.ts`, `tools/bot/e2e/map-parity.e2e.ts`, `verify/maps-sample.json` |
| T5 revisión de casos fuera de umbral | HECHA: `verify: OK`, 0 fallos sin listar | `verify/known-issues.json`, `shapes/swf-patch.ts`, `sprites/bitmap-pieces.ts`, `verify/budget.json` (sección T5) |

CLI nueva: `pnpm pipeline verify [--tests 9.2,9.9] [--repro [--limit N]] [--repro-compare A,B] [--levers] [--write-sample] [--no-e2e]`, `pnpm pipeline all [--skip-verify]` (censo, datos, formas, sprites, hechizos, objetos procedurales, `verify` y `publish`) y la opción `--cache <ruta>` (o `DC_CACHE`) en todas las etapas. Con `--tests`, `verify` conserva el informe anterior y solo sustituye las pruebas ejecutadas.

## T1: oráculo FFDec y SSIM (test 9.2)

- `ssim.ts`: SSIM de luminancia, ventana uniforme 8x8 con paso 1 (imágenes integrales), constantes de Wang; el alfa se compone sobre gris medio y solo cuentan las ventanas que tocan contenido en alguna imagen. Test primero: los 4 tests de `ssim.test.ts` en rojo contra un stub (`4 failed (4)`, `ssim no implementado`) y en verde después (`identical images give 1`, `one pixel shift gives below 0.99`, más imágenes vacías y menores que la ventana).
- `ffdec.ts`: una invocación de la JVM por SWF y lote (`-selectid a,b,c`); las animaciones usan `-sublength N` (un SVG por subframe; `-select` no sirve para los sprites del juego porque el export envuelve una línea de tiempo de un solo frame). Caché por sha1 del SWF. Fotograma raíz con `-ignorebackground`.
- `ffdec-svg.ts`: normalización de trazos finos (los de 1 twip por `fixHairlines` y los que FFDec ya ensanchó a 1 px de escenario, que se reajustan a `1/escala`), reubicación del (0,0) y del lienzo (misma fase de píxel que nuestra textura) y ampliación del lienzo de los fotogramas raíz, que FFDec recorta al escenario.
- `sample.json` (versionada, `pnpm pipeline verify --write-sample`): 50 sprites (378 frames: 3 animaciones por sprite, primero, central y último frame; las estáticas de 1 frame dan uno), 200 suelos, 200 objetos, 50 iconos (15 de `loader`, 8 de efectos, 7 de estados y 20 de carpetas de `clips/`) y 20 artworks (ampliación mía: incluye `big/2720`, pendiente del sprint 07). 848 casos.
- Fuera de umbral: pares `BUILD/review/verify/<id>-{ours,ffdec,diff}.png`.

### Resultado (11-oct-2026, sobre la salida de la pasada limpia)

| Categoría | Casos | SSIM >= 0,97 | Media | Mediana | P5 |
|---|---|---|---|---|---|
| sprites | 378 | 58 (15,3 %) | 0,918 | 0,953 | 0,707 |
| suelos | 200 | 190 (95,0 %) | 0,986 | 0,993 | 0,966 |
| objetos | 200 | 177 (88,5 %) | 0,984 | 0,993 | 0,928 |
| iconos | 50 | 29 (58,0 %) | 0,923 | 0,986 | 0,577 |
| artworks | 20 | 8 (40,0 %) | 0,877 | 0,946 | 0,420 |
| **total** | 848 | **462 (54,5 %)** | | | |

**El criterio del sprint (95 % de la muestra con SSIM >= 0,97) no se cumple.** Qué hay detrás, medido (cada caso de sprite fuera de umbral lleva en `BUILD/verify-report.md` dos cifras: `ours~arakne` y `arakne~ffdec`, el mismo frame dibujado también por arakne):

1. **Recomposición de piezas (270 de los 316 sprites fuera de umbral).** `ours~arakne` ronda 0,95-0,97 mientras `arakne~ffdec` es 0,997 en los mismos frames: dibujar piezas rasterizadas a escala 2 con la matriz del frame remuestrea y suaviza, y SSIM lo penaliza (unos 0,03-0,04) aunque la imagen se vea igual (`sprites/10/staticR/3`: 0,93, a ojo idéntico). 225 de los 316 están por encima de 0,93.
2. **arakne y FFDec discrepan** en 8 casos de frames animados (`2529`, `2624`, `2718`, `2667`...: `ours~arakne` > 0,97 y `arakne~ffdec` bajo, hasta 0,19). El pipeline sigue a arakne desde el sprint 08; hay que mirar los pares para decidir quién tiene razón (en `2529/walkR/5` las patas están en otra pose).
3. **`9259` y variantes** (halo del envoltorio, ya conocido del sprint 08): `ours~arakne` 0,61.
4. Iconos: cajas de contenido distintas en `icons/challenges/*` (77x77 frente a 80x80), `Flag_xx` más suaves que en FFDec (viñeteado del filtro interior, decisión del sprint 07) y emblemas.
5. **Artworks incompletos: hallazgo nuevo.** 88 de 1.350 `artworks/**.webp` salen totalmente transparentes (2 conocidos: `884` y `2720`); 63 de ellos contienen bitmaps y arakne 0.5.3 no pinta rellenos de bitmap llegados en `NewStyles` (la misma causa que `g2_frigost1y2`, que ya resuelve `directBitmap`). `2669` sale solo con su máscara. 210 artworks tienen bitmaps.
6. Objetos con desenfoque (`feConvolveMatrix`, pendiente del sprint 07): `o2172` 0,973, `o1528` 0,983, `o2987` 0,990, `o2747` **0,855**. Suelos y objetos fuera de umbral (10 y 23): ver el informe.

Los fallos de los sprites y artworks no los he firmado en `known-issues.json` (no he revisado los pares uno a uno: es T5). Para que `pnpm test:pipeline` proteja de regresiones sin ocultar la diferencia, `verify/oracle-acceptance.json` guarda el mínimo por categoría medido menos 3 puntos y el test `oracle sample meets 0.97 ssim on 95 percent` lo comprueba (más: 0 casos sin poder compararse) e imprime `PENDIENTE-T5` mientras el 95 % no se cumpla. **Decisión provisional del orquestador**: T5 sustituye ese fichero por `known-issues.json` revisados o por una decisión de umbral por categoría.

## T2: sanidad, eventos y datos

- **9.1 Cobertura: OK.** 31.443 salidas esperadas comprobadas, 0 ausentes (sprites, jinetes, hechizos, mapas, idiomas es y fr, suelos, objetos, artworks, fondos de Frigost, iconos de objeto y de hechizo, audio y accesorios). Sin correspondencia exacta y solo contados: ui 446, demonis 233, biblioteca de fondos 2, idiomas no convertidos 191.
- **9.4 Sanidad: FALLO, 498 fallos sin firmar** sobre 234.099 texturas (3.928 páginas de atlas y 3.251 imágenes sueltas), 562 en excepciones (las firmadas de `shapes/known-issues.json`) y 4.785 explicadas. Los fallos: `sprites/size` 151 (piezas o frames de más de 1.024 px de Flash), `sprites/origin` 246 (frames horneados con el origen fuera del lienzo ampliado), `spells/size` 15 (`2021` y otros) y `loose-artworks/empty` 86 (el hallazgo 5 de arriba). Están acotados en `verify/sanity-acceptance.json` (el test falla si alguno aumenta). T5 los firma en `verify/known-issues.json` (la `ruta` admite prefijo hasta una barra, `sprites/1626`, o `*` final) y borra ese fichero.
  Decisiones provisionales del orquestador: (a) un 1x1 transparente es el marcador de "nada que dibujar" y se acepta fuera de `tiles/` (3.196: frames horneados vacíos, lados de accesorios sin contenido, piezas vacías); en suelos y objetos sigue exigiendo el aviso de la etapa que lo explica con la lista de visualización del SWF; (b) `origin` solo falla en texturas completas (suelos, objetos, iconos, frames horneados de sprites), no en piezas ni en frames de hechizo (23.043 piezas y 9.916 frames de hechizo caen fuera del rectángulo de forma legítima; contados como informativos); (c) "totalmente negro" significa todo opaco y negro (una sombra semitransparente no cuenta). `groundCenter` usa una tolerancia de 0,001 px por el redondeo de las anclas.
- **9.5 Frames muertos (informativo).** 2.035.685 frames publicados y 164.660 muertos descartados en 39.311 animaciones; 1.246 con más de la mitad de frames muertos (casi todas `static*` y `emote*`).
- **9.6 Eventos: OK, igualdad exacta.** Llamadas del censo 43.112 = sitios publicados 42.850 + de frames muertos 218 + huérfanos 44, 0 ficheros de los 1.306 que no cuadran (el mismo cálculo del test RC del sprint 08, ahora en `events.ts`). Publicados por tipo: `sound` 25.809, `anim` 22.651, `end` 13.091, `goto` 2.328, `stop` 9.553, `play` 1.
- **9.7 Datos: OK, 42 de 42** recuentos (familias de `es` del sprint 06, 38 familias y versiones de `es` y `fr`, 8 totales de mapas, bestiario).

## T3: reproducibilidad y presupuesto

### 9.8 Reproducibilidad

- `repro.ts`: dos ejecuciones de `all --skip-verify` en procesos nuevos, cada una con `--out` y `--cache` limpios, y comparación de `manifest.json` (rutas, sha1 y `sources`). La limpieza exige un directorio de salida y otro de caché nuevos.
- **Muestra** (`pnpm vitest run --project pipeline-rc verify-repro`, `all --limit 8`): `two clean runs produce the same manifest` en verde, 577 s con otra pasada completa en marcha.
- **Pasada completa en limpio** (3 h 13 min con `--jobs 2`, con mis otras mediciones en paralelo): census 41 s, data 11 s, shapes 6.615 s, sprites 4.090 s, spells 761 s, tiles-programs 28 s, publish 24 s. 30.493 ficheros, versión `802659023e8e`, 0 errores. Esa salida es ahora `assets-out/`.
- **Comparada con el árbol incremental anterior** (las salidas de los informes 07 a 09 con cachés calientes): 30.471 ficheros, 11 distintos, 6 solo en el viejo, 28 solo en el limpio. Los 28 son `tiles/programs/` (la etapa `tiles-programs` no se había ejecutado en ese árbol) y los atlas de `auras/3`, `auras/4` y `sprites/9065`; los distintos son los atlas de `sprites/9218`, `9221`, `33633`, `riders/9261` y `artworks/servers/602.webp`. **No es no determinismo**: volví a construir `9218`, `9221`, `33633` y `9261` dos veces más, cada una en un directorio y una caché nuevos, y las dos veces los sha1 de los atlas son idénticos entre sí y a los de la pasada limpia; el árbol viejo era anterior al último cambio del código.
- Segunda pasada completa en limpio (`clean2`) y comparación de los dos manifiestos: **idénticas**. Segunda pasada completa en limpio (3 h 12 min: shapes 6.666 s, sprites 3.999 s, spells 720 s; hecha con el código de `shapesCacheTag` ya cambiado, la primera con el anterior): 30.493 ficheros, versión `802659023e8e`, **0 ficheros distintos, 0 en solo una de las dos y 0 fuentes distintas** (`pnpm pipeline verify --tests 9.8 --repro-compare <salida1>,<salida2>`, que deja el 9.8 en `OK` en `BUILD/verify-report.md`). Hay, pues, dos pasadas completas en limpio con el mismo manifiesto, y una de ellas contra una muestra en dos procesos nuevos más. Ambas en la misma máquina (no se probó entre máquinas)

Fuentes de no determinismo que se vigilaban y no han aparecido: orden de los workers (resultados ordenados), fechas (`manifest.json` y atlas no llevan marcas), fuentes del sistema en resvg (desactivadas), orden del atlas (nombre natural) y metadatos de WebP.

### 9.9 Presupuesto (MiB, como `mb()`)

`verify/budget.json` guarda, por categoría, el objetivo de A §9.9 (`target`), el provisional de los informes (`provisional`) y un `adjusted` vacío con su razón, que es lo que debe rellenar T5 (si existe, manda sobre `target`). Los sprites incluyen `creatures/` y `auras/`.

| Categoría | Medido | A §9.9 | Provisional | Estado |
|---|---|---|---|---|
| Sprites, jinetes, criaturas, auras y accesorios | 739,0 | 400 | 750 (sprint 08) | FALLO (+84,8 %); dentro del provisional |
| Suelos y objetos | 298,0 | 250 | 298 (sprint 07) | FALLO (+19,2 %) |
| Fondos | 194,4 | 400 | | OK |
| Hechizos | 267,4 | 150 | 272 (sprint 09) | FALLO (+78,2 %) |
| Iconos, objetos y artworks | 102,7 | 150 | | OK |
| Audio | 115,4 | 121 | | OK |
| Idiomas (gzip 9, por fichero; solo es y fr) | 3,9 | 25 | | OK |
| Mapas | 101,2 | 60 | | FALLO (+68,7 %) |
| Demonis | 48,6 | 150 | | OK |

Test `budget fails above 10 percent over target` (con el objetivo `adjusted` y las categorías sin medida) en verde.

### Palancas medidas (no cambié calidad ni escala de WebP)

Ahorro estimado en MiB, recodificando una muestra de páginas (de 12 a 60 por categoría, unos 24 MiB como mínimo) y extrapolando; **no son aditivas** entre sí. `pnpm pipeline verify --levers`.

| Categoría | MiB | WebP | JSON | q85 | q80 | q80 + alfa 90 | Escala 1 | Brotli | Deduplicación |
|---|---|---|---|---|---|---|---|---|---|
| Sprites | 739,0 | 376,0 | 363,0 | 58,8 | 88,4 | 91,9 | 131,1 | 142,5 | 89,7 |
| Suelos y objetos | 298,0 | 292,7 | 5,3 | 73,8 | 101,2 | 96,3 | 148,5 | | 0,1 |
| Hechizos | 267,4 | 252,4 | 15,0 | 39,9 | 55,3 | 46,7 | 100,6 | 12,8 | 1,0 |
| Mapas | 101,2 | | 101,2 | | | | | 83,5 | 4,3 |
| Fondos | 194,4 | 194,3 | | 44,9 | 73,8 | 73,2 | 124,1 | | |
| Iconos y artworks | 102,7 | 91,1 | 11,6 | 13,7 | 20,5 | 20,8 | 48,1 | | |
| Demonis | 48,6 | 30,4 | 18,2 | 4,5 | 7,5 | 8,4 | 15,1 | | 0,0 |

Notas de la medición:
- Calidad actual 92 (sprites, tiles, iconos) y 90 (fondos), `alphaQuality` 100. `q80 + alfa 90` es el valor combinado ya medido en el sprint 09.
- **Escala 1** se midió reduciendo las páginas a la mitad (lanczos3) con la calidad actual; rasterizar a escala 1 nativa puede salir algo distinto. Quita un 35-45 % del WebP.
- **Brotli** es brotli 11 con ventana de 16 MiB frente a lo que cuenta el presupuesto: en las metas de sprites frente al gzip actual deja el 61 % (ahorro de 142,5 MiB sobre 363 de JSON); en los mapas, que se publican sin comprimir, frente al JSON crudo (gzip 9 los deja en 24,6 MiB y brotli en unos 17,6). El runtime necesita descomprimir brotli (backlog del sprint 08).
- **Deduplicación:** sprites 71 metas con la pista idéntica a otra (55,8 MiB) más un 9 % del área de texturas repetida dentro de la categoría (33,8 MiB de WebP); 896 mapas con `X` idénticos a su gemelo sin `X` (4,3 MiB; los demás ahorros por duplicados son despreciables); 167 ficheros del `manifest.json` con sha1 repetido (3,2 MiB).
- Combinaciones razonables (cuentas mías, no medidas juntas): sprites 739 a unos 480 con brotli y pistas compartidas, más a unos 400 con q85; suelos y objetos 298 a 225 con q85; hechizos 267 a 210 con q85 o 170 con q80 + alfa 90; mapas 101 a unos 25 publicando gzip.

## T4: paridad de mapas disco/red (PENDIENTE-SERVIDOR)

Hecho sin servidor: `tools/bot/e2e/map-parity.e2e.ts` (test `GD mapData equals decrypted disk mapData for 20 maps`, proyecto `e2e`), `verify/maps-sample.json` (20 mapas: 10000, 7411, 21000, cuatro de Frigost con X, seis sin X de Frigost, seis más con X y el irregular `7787`) y `map-parity.ts`, que valida la muestra contra las salidas (`maps/<id>_<fecha>[X].json` presentes, mapas con y sin X, Frigost, ids <= 32767 porque `TP` usa `Short.parseShort`) y sondea el login (`127.0.0.1:1135`) y el game (`127.0.0.1:15555`); sin servidor devuelve `PENDIENTE` con el comando, y no falla. El e2e entra con `dctest1`/`Dcuno`, teletransporta con `TP <id> -1` (celda libre al azar, `CommandAdmin.java:440-500`), lee el `GDM` corto (fecha y clave) y el largo (`SocketManager.java:332-349`) de las líneas crudas (el protocolo exige clave no vacía y los mapas sin X pueden mandarla vacía), descifra el JSON de disco con `decryptMapData` de `@dc/game-core/rules` y compara con el de red. No lancé Docker.

Comando exacto cuando haya servidor:

```bash
cd ../Demonis && docker compose -p demonis up -d && cd ../demonis-cliente && pnpm bot setup && pnpm test:e2e -- map-parity
```

## Comandos y resultados

```text
pnpm pipeline verify --levers          # informe completo, 2.340 s
  verify 9.1: OK  31443 salidas comprobadas, 0 ausentes
  verify 9.2: FALLO  462/848 casos con SSIM >= 0.97 (54.5 %)
  verify 9.4: FALLO  234099 texturas, 498 fallos sin listar
  verify 9.5: INFORMATIVO  164660 frames muertos
  verify 9.6: OK  censo 43112 = publicados 42850 + muertos 218 + huérfanos 44
  verify 9.7: OK  42/42 recuentos iguales
  verify 9.7-red: PENDIENTE-SERVIDOR
  verify 9.9: FALLO  sprites, tiles, spells y maps sobre el objetivo +10 %
pnpm check                             # biome, tsc, depcruise y vitest (100 ficheros, 628 tests en verde, depcruise sin violaciones)
DC_JOBS_HIGH=2 pnpm test:pipeline      # 27 ficheros, 97 tests en verde (722 s; incluye los 5 tests nuevos de verify, el de reproducibilidad con `--limit 8`)
```

## Desviaciones del contrato y decisiones provisionales del orquestador

1. `pnpm test:pipeline -- repro` **no filtra** (pnpm pasa el `--` y vitest ejecuta todos los RC): para el test lento se usa `npx vitest run --project pipeline-rc verify-repro`.
2. El test `oracle sample meets 0.97 ssim on 95 percent` y el de sanidad comprueban "sin regresión frente a la aceptación provisional" y no el criterio completo, porque este no se cumple (T5).
3. Muestra del oráculo ampliada con 20 artworks; sprites con `-sublength` de FFDec; fotogramas raíz con `-ignorebackground` y lienzo ampliado (FFDec los recorta al escenario).
4. Creaturas y auras suman en la categoría de sprites del presupuesto (A §9.9 no las nombra).
5. `verify` sin `--repro` marca 9.8 como NO EJECUTADO (no falla); con `--repro-compare A,B` registra la comparación de dos salidas completas.
6. Etapa `all` no ejecuta `vendor` (necesita red); una etapa que falla no detiene las siguientes salvo el censo.
7. Cambios de cachés pendientes del sprint 07, hechos: `shapesCacheTag` incluye `raster/resvg.ts`, `config.ts` y `php/` (`swf-extract.php`, `tick.php`, `spell-tick.php`, `overrides/`) y artworks pasa a `artworks-2`. No cambian las salidas (la segunda pasada limpia, hecha con ese código, es la prueba) pero invalidan las cachés existentes.
8. **Bug de código de un frame en sprites (sprint 09 T5):** comprobado, no aplica. Ningún sprite horneado (34) ni criatura o aura repite un evento en ticks consecutivos y el modo piezas no pasa por `simulate`; no se toca `playback.ts`.
9. `artworks/big/2720`: causa (rellenos de bitmap que arakne no pinta) y alcance (88 artworks) descritos arriba; no lo arreglo (decide T5).
10. Los `known-issues.json` anteriores (`shapes/`, `sprites/`, `spells/`) siguen siendo la fuente de las excepciones de sus etapas; `verify/known-issues.json` (formato `{ruta, test, motivo, revisadoPor}`) nace vacío.

## T5: revisión de los casos fuera de umbral (Opus)

El usuario delegó las decisiones; las cuatro van como decisión provisional del orquestador en la tabla "Preguntas abiertas" del sprint 10 (filas 2 a 5) y en `docs/decisions.md` (`node sprints/_decisiones.cjs .` y `--check` en verde).

### Correcciones de etapa (con test primero)

| Arreglo | Dónde | Test (rojo y luego verde) | Efecto medido |
|---|---|---|---|
| Sprites con `FrameCount = 0` y sin `ShowFrame` (Flash y FFDec los muestran; arakne devuelve una línea de tiempo vacía): copia del SWF con el `ShowFrame` para arakne | `shapes/swf-patch.ts` (`addMissingShowFrames`), `shapes/artworks.ts` | `swf-showframe.test.ts`: `adds the missing ShowFrame of a sprite that has placements` y `returns null when every sprite with placements already has a frame` (rojo: `2 failed`, "no implementado") | 86 artworks dejan de ser transparentes (`loose-artworks/empty` 86 a 1, `2720` incluido) |
| Artworks enormes (los 86 dibujan el monstruo entero y el juego lo encaja en `_mcMask`; salían de hasta 7.128x6.420 px) | `artworkScale` en `shapes/artworks.ts` | `artworks scale` en `swf-showframe.test.ts` | lado mayor 2.047 px; iconos y artworks 115,9 MiB |
| Botones en suelos y objetos (arakne no dibuja `DefineButton`): cada botón pasa a ser un sprite de un frame con su estado *up*, solo en los 23 símbolos que llegan a un botón | `buttonsToSprites` y `symbolsWithButtons` en `shapes/swf-patch.ts`, `shapes/tiles.ts` | `swf buttons as sprites` (rojo: `2 failed`) | tejados de `o2654` a `o2663` (9 entradas de `tiles.json` cambian); `tiles/o2660` 0,881 a 0,978 |
| Piezas de sprite rellenas solo de un bitmap que arakne dejaba vacías | `sprites/bitmap-pieces.ts`, enganchado en `sprites/file.ts` | RC `sprites-bitmap-pieces.rc.test.ts` (rojo: "no implementado"; comprueba que arakne deja vacía `p65` de `2667` y que la pieza sale de 164x200 px con origen (41, 50)) | 100 piezas en 50 sprites (`emptyPiece` 1.845 a 1.745); `2667/staticR/0` 0,460 a 0,782 y `2718/staticR/0` 0,186 a 0,812 |
| Alineación de iconos y artworks: búsqueda del mejor desplazamiento a +-3 px (un píxel semitransparente movía la caja de contenido) | `ssimBestShift` en `verify/ssim.ts`, `compareBoxes` en `verify/oracle.ts` | `best shift search realigns a one pixel offset` (rojo: "no implementado") | iconos 29 a 31; `artworks/big/1047` y `1097` pasan (0,753 y 0,835 antes) |

Los parches de SWF viven en `shapes/` y no en `swf/` a propósito: `shapesCacheTag` recorre `swf/`, `raster/` y `vector/`, y un fichero nuevo allí habría invalidado todas las cachés de formas, piezas y hechizos (horas de regeneración sin cambiar ninguna salida). Por la misma razón `raster/direct.ts` no se toca: `bitmap-pieces.ts` llama a `directBitmap` con un sprite de un frame que coloca la forma.

Regenerado: `shapes-artworks` completo (la etiqueta `artworks-2` del sprint 10 no tenía sellos en la caché por defecto: 4.028 s; luego 501 s con el tope de tamaño), `shapes-tiles` completo (1.400 s, 0 errores, 2.142 avisos explicados), `sprites --only` sobre los 50 sprites afectados (el arreglo solo toca piezas vacías, así que el resto saldría idéntico; `sprites-warnings.json` fusionado con un script) y `publish` (30.491 ficheros, versión `39cf6f592754`). La entrada de `artworks/big/2720` en `shapes/known-issues.json` se quita: ya se dibuja.

### Decisión 1: oráculo (9.2)

- **Subir `res` de las piezas: descartado con medidas.** Con `res` mínimo 2 en `1003`, `1195` y `1629` (experimento temporal, revertido) el WebP de atlas crece x2,03 a x2,14 (99.474 a 202.232 bytes en `1003`) y el SSIM **baja** (medias 0,916 a 0,808, 0,957 a 0,908 y 0,852 a 0,823): reducir una textura mayor sin mipmaps da más aliasing. Extrapolado, las piezas pasarían de 229 a unos 470 MiB.
- **Umbral por categoría:** sprites 0,93, el resto 0,97 (`CATEGORY_THRESHOLD`). En los 279 frames de sprite donde arakne y FFDec coinciden, `ours~arakne` tiene mediana 0,952 y `arakne~ffdec` 0,995: recomponer desde piezas cuesta unos 0,04.
- **Criterio vigente:** todo caso bajo el umbral de su categoría está firmado en `verify/known-issues.json` con motivo, `revisadoPor` y `ssimMin` (el SSIM medido menos 0,02: si el caso baja de ahí, vuelve a fallar) y ninguno queda sin comparar. La proporción del 95 % de A §9.2 pasa a ser informativa; el informe lista además las firmas que ya no cubren ningún caso.
- **Los 8 casos arakne/FFDec:** `2667` y `2718` eran cuerpos de bitmap (corregido arriba); en `2529` y `2624` (y en `1175` y `6001`) hay sublíneas en otra fase: FFDec las sincroniza con el padre (`-sublength`) y el pipeline sigue el modelo de edad de Flash, como arakne (sprint 08). Firmados.
- **Iconos (58 % a 62 %):** la causa principal era la alineación por caja. Quedan los filtros interiores más suaves de `Flag_xx` y `challenges/*` (`InnerFilters.php`, decisión del sprint 07), el resplandor de `temporis/3/ui/1` recortado al escenario y detalle fino; firmados caso a caso tras mirar cada par.
- **Artworks (40 % a 50 %):** la causa principal eran los artworks vacíos y la alineación. Quedan `2573` y `2669` (FFDec recorta el dibujo enorme al escenario), `2720` (sombra de bitmap en `NewStyles`), `8032` (brillo de una capa con mezcla), `9249` (un 3 % más ancho, sin causa localizada) y detalle fino.

| Categoría | Casos | Sobre su umbral | Firmados | Sin listar |
|---|---|---|---|---|
| sprites (0,93) | 378 | 287 (75,9 %) | 91 (18 sprites, por prefijo) | 0 |
| suelos | 200 | 190 (95,0 %) | 10 | 0 |
| objetos | 200 | 178 (89,0 %) | 22 | 0 |
| iconos | 50 | 31 (62,0 %) | 19 | 0 |
| artworks | 20 | 10 (50,0 %) | 10 | 0 |
| **total** | 848 | **696 (82,1 %)** | **152** | **0** |

### Decisiones 2 y 3: artworks y sanidad (9.4)

De los 498 fallos, los 86 artworks vacíos se corrigen (queda `9058`, un marcador de trazos con alfa 0, firmado). El resto se firma por sprite y regla (campo nuevo `regla` en `known-issues.json`, que limita la firma a esa regla): `sprites/size` 151 en 28 sprites y `spells/size` 15 en 5 hechizos (lado de 2.048 px o más a escala 2; caben en la página de 4.096 px) y `sprites/origin` 246 en 11 sprites horneados (frames recortados a su contenido que se alejan del origen; los 11 se hornean por `bakedFallback`). **Sanidad: 0 fallos sin listar**, 974 en excepciones, 4.685 explicadas.

### Decisión 4: presupuesto (9.9)

Sin cambiar calidad ni escala del WebP: es una decisión de nitidez que encaja con la pregunta 1 (tamaño de distribución, sprint 31). `budget.json` lleva `adjusted` con su razón medida en las cuatro categorías que superaban A §9.9 (MiB):

| Categoría | Medido | A §9.9 | Objetivo vigente (`adjusted`) | Palancas medidas, sin aplicar |
|---|---|---|---|---|
| Sprites | 740,6 | 400 | 750 | brotli en metas -142,5, pistas compartidas -55,8, q85 -58,8 |
| Suelos y objetos | 297,7 | 250 | 300 | q85 -73,8 |
| Hechizos | 267,4 | 150 | 272 | q85 -39,9, q80 + alfa 90 -46,7 |
| Mapas | 101,2 | 60 | 105 | gzip los deja en 24,6, brotli en unos 17,6 |
| Iconos y artworks | 115,9 | 150 | (A §9.9) | +13,2 por los 86 artworks que ya se dibujan |

Total 1.885 MiB frente a 1.706 de la suma de A §9.9 (+10,5 %): lo que sobra en sprites, suelos, hechizos y mapas lo compensan fondos (194,4 de 400), iconos, Demonis (48,6 de 150) e idiomas.

### Resultado de T5

```text
pnpm pipeline verify --levers          # 2.355 s
  verify 9.1: OK  31443 salidas comprobadas, 0 ausentes
  verify 9.2: OK  696/848 casos sobre el umbral de su categoría (82,1 %), 152 firmados, 0 fuera de umbral sin listar
  verify 9.4: OK  234099 texturas, 0 fallos sin listar, 974 en excepciones, 4685 explicadas
  verify 9.5: INFORMATIVO  164660 frames muertos en 39311 animaciones; 1246 con más del 50 %
  verify 9.6: OK  censo 43112 = publicados 42850 + muertos 218 + huérfanos 44; 0 ficheros no cuadran
  verify 9.7: OK  42/42 recuentos iguales
  verify 9.7-red: PENDIENTE  PENDIENTE-SERVIDOR
  verify 9.9: OK  todas las categorías dentro del objetivo +10 %
  verify: OK (0 pruebas con fallo)
pnpm pipeline verify --tests 9.8 --repro --limit 8   # 544 s
  verify 9.8: OK  muestra --limit 8: 0 ficheros distintos, 0 en solo una ejecución
npx vitest run --project pipeline-rc verify-oracle verify-sanity sprites-bitmap-pieces   # 523 s
  9.4: 0 fallos sin listar ({}), 974 en excepciones, 4685 explicados
  9.2: 696/848 casos sobre el umbral de su categoría (82.1 %), 152 firmados; sprite 287/378, ground 190/200, object 178/200, icon 31/50, artwork 10/20
  Test Files  3 passed (3)
pnpm check
  biome: 462 ficheros sin cambios; depcruise: no dependency violations found (450 modules)
  Test Files  101 passed (101); Tests  637 passed (637)
```

`oracle-acceptance.json` y `sanity-acceptance.json` se han borrado: `verify-oracle.rc.test.ts` y `verify-sanity.rc.test.ts` exigen ahora 0 casos sin firmar (y 0 sin comparar) contra `known-issues.json`.

### Pendiente tras T5

- T4 con servidor (comando arriba).
- Una pasada completa nueva en limpio de `all` (9.8 completo): los cambios de T5 solo se han comprobado con la muestra `--limit 8`.
- Abiertos y firmados, con detalle en `docs/backlog.md` (Sprint 10): remuestreo de piezas reducidas (sprint 13: mipmaps o filtrado), sublíneas en otra fase frente a FFDec, filtros del envoltorio (`9241`, `9259`), mezclas que arakne no aplica (`o4320`, `o4578`, `8032`), `9249` más ancho y la sombra de `2720`.

## Texto propuesto para documentos protegidos (aplicado en T5)

Aplicado en `sprints/sprint-10-pipeline-verificacion.md`, `docs/TESTING.md` y `docs/decisions.md` (este último regenerado desde las filas 2 a 5 de la tabla del sprint).

- `sprints/sprint-10-pipeline-verificacion.md`: en T1, "las animaciones se exportan con `-sublength N` (un SVG por subframe), no con `-selectid` solo"; en 9.2, "muestra ampliada con 20 artworks"; en el criterio de T3, "el test lento se ejecuta con `npx vitest run --project pipeline-rc verify-repro` (`pnpm test:pipeline -- repro` no filtra)"; en 9.9, "creatures/ y auras/ cuentan en la categoría de sprites"; en la tabla de entregables, `verify/{known-issues,oracle-acceptance,sanity-acceptance}.json`.
- `docs/TESTING.md`: "los tests `verify-*` de `pipeline-rc` leen `assets-out/` completo, incluidos `sprites/`, `riders/`, `creatures/`, `auras/`, `accessories/` y `spells/`, que no vienen en git; `verify-repro` lanza dos pasadas de `all --limit 8` (unos 10 minutos)".
- `docs/decisions.md` (impacto bajo, sprint 10, provisional del orquestador): "9.4: un 1x1 transparente es el marcador de vacío fuera de `tiles/`; `origin` solo falla en texturas completas; negro = opaco y todo 0. 9.2: la comparación de sprites sigue a arakne; el criterio del 95 % lo cierra T5. 9.9: `budget.json` lleva `target`, `provisional` y `adjusted`."

## Pasada completa tras T5

Pasada `pnpm pipeline all --jobs 2` en limpio (salida y caché nuevas, sin reutilizar nada) sobre f4e585f, en el worktree `carril-a`, lanzada el 12-oct y comprobada por el orquestador.

- Duración: 229 min 38 s.
- `verify: OK` (0 pruebas con fallo). 9.4: 234.099 texturas, 0 fallos sin listar, 974 en excepciones. 9.6: censo 43.112 = 42.850 publicados + 218 muertos + 44 huérfanos. 9.7: 42/42. 9.9: todas las categorías dentro del objetivo +10 %. 9.7-red sigue PENDIENTE-SERVIDOR.
- Publicación: 30.491 ficheros, versión `39cf6f592754`.
- Comparación por sha1 con `../demonis-cliente/assets-out/` (estado de main tras el sprint 12): idénticos todos los ficheros de `accessories`, `artworks`, `audio`, `auras`, `backgrounds`, `creatures`, `demonis`, `icons`, `items`, `lang`, `maps`, `riders`, `spellicons`, `spells`, `sprites` y `manifest.json`. Solo difiere `tiles/` (28 iguales, 239 distintos, 1.242 solo en main), lo esperado por el cambio de páginas de tiles de la revisión final del sprint 12 (2.048 px, una página abierta), posterior a f4e585f.

Conclusión: los cambios de T5 se comportan igual en una pasada completa que en la muestra `--limit 8`.
