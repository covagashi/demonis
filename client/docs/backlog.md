# Backlog

> Nota (sprint 43): Electron se retiró en el sprint 43. Las rutas `apps/desktop/...` de abajo son del cliente de escritorio retirado; el cliente actual está en `apps/web/`.

Ideas, deudas y mejoras detectadas fuera de sprint. Todo `TODO` del código debe tener una
línea aquí con contexto.

- `clips/cinematics/*.swf` (40): no se convierten. Desde el 11-nov-2026 (decisión del usuario, 53-7
  de `decisions.md`) el cliente muestra la pantalla de carga en lugar de las cinemáticas.
- `clips/maps/*.swf` (5): mapa del mundo y pistas. Excluidos del censo del sprint 05; se
  retoman con un sprint de UI de mapa.
- `data/docs/*.swf` (827) y `data/tutorials/*.swf` (114): no son datos en DoAction plano
  (el evaluador de datos no devuelve variables); formato por estudiar cuando un sprint de
  UI los necesite. Excluidos del censo del sprint 05.
- `clips/sprites/[0-8].swf` (9): clips de reto (`CHALLENGE_CLIP_FILE_*`), no son actores.
  Excluidos del censo del sprint 05; previsto retomarlos en el sprint 18.

## Sprint 05: opcionales de la revisión

- `stageCensus` devuelve 0 aunque haya errores o ficheros sin categoría; usar `errors + noCategory > 0 ? 1 : 0`.
- Test de que la segunda pasada del censo no reparsea; clavar la caché por sha1 (hoy 1389 ficheros con sha1 repetido se reparsean siempre).
- Sacar `parseMs` y `cacheHits` de `census-summary.txt` (no deterministas).
- Código muerto en `runCensus` (`sources` sin uso, `else { parseMs = 0; }`).
- `ensureFfdec` no verifica el sha256 si `ffdec.jar` ya existe.
- Tests más estrictos: propagación de error en `pool`, `f.category` en lugar de `classifyPath`, las 10 reglas de exclusión y el total 1021.
- Aviso diferenciado para ids duplicados con contenido distinto.

## Sprint 06: pendientes y observaciones

- Mapa `7787_0706131721X`: `mapData` de 3600 caracteres para 8x12 (173 celdas, esperaría 3460). La etapa lo convierte con aviso (listado en `BUILD/data-summary.txt`); el sprint 11 decide qué hacer al descifrar.
- 896 mapas tienen un SWF con `X` y otro sin ella para la misma fecha, con contenido idéntico. Las salidas conservan la `X` en el nombre (`<id>_<fecha>X.json`) para que las 12.744 sean distintas; el runtime puede usar cualquiera de los dos.
- `data-lang` solo escribe los idiomas pedidos; si se publican `de, en, it, nl, pt` hay que decidir qué hace `publish` con ellos (hoy publica todo lo que haya en `OUT`).

## Sprint 07: pendientes y observaciones

- Contenido que arakne/swf 0.5.3 no pinta (listado en `tools/pipeline/shapes/known-issues.json`): `DefineMorphShape` (`o4267`, `o6551`; FFDec también los deja vacíos) y el artwork `artworks/big/2720` (FFDec sí lo pinta: un ave de 400x300; arakne coloca un sprite vacío). ~~Mirar 2720 en el sprint 10.~~ Mirado en el sprint 10: `2720` era un sprite sin `ShowFrame` y ya se dibuja (le falta la sombra, firmada); los 86 artworks transparentes se arreglaron en T5 (ver "Sprint 10"). El resplandor y la sombra interiores (`o6605`, `Flag_xx`, `emblems/customset/5` y `8`) ya salen desde la revisión T8 con `php/overrides/InnerFilters.php`; al subir de versión de arakne, comprobar si sigue haciendo falta.
- `resvg-js` 2.6.2 hace `panic` (tumba el proceso) con `<filter filterUnits="userSpaceOnUse">` sin región. Desde la revisión T8, `fixRegionlessFilters` les da la región del `<use>` que los lleva (antes se quitaban y las sombras salían duras); solo se quitan si ningún `<use>` con tamaño los referencia. Revisar al subir de versión de resvg.
- Caché de `shapes-*`: la etiqueta no incluye `raster/resvg.ts`, `config.ts` ni `php/` (overrides de arakne), y artworks usa la constante `artworks-1`. La revisión T8 cambió lo que pintan e invalidó a mano solo lo afectado (343 símbolos de `shapes-tiles`, 116 sellos de `shapes-artworks`). ~~En la próxima pasada completa (sprint 10), meter esos ficheros en `shapesCacheTag` y subir `artworks-1`.~~ Hecho en el sprint 10: `shapesCacheTag` incluye `raster/resvg.ts`, `config.ts` y `php/` (`swf-extract.php`, `tick.php`, `spell-tick.php`, `overrides/`), y artworks pasa a `artworks-2`.
- `artworks/servers/21` y `servers/6001`: resvg 2.6.2 hace `panic` con sus filtros aun con región; `rasterize` los pinta en un proceso hijo y, al morir este, con los filtros sin región quitados (sombras duras). Mirar al subir de versión de resvg.
- Desenfoques de `feConvolveMatrix` (radio <= 9): el núcleo va en píxeles de salida, así que a escala 2 el desenfoque puede medir la mitad en px de Flash que el del original a escala 1 (a ojo, FFDec a zoom 2 da lo mismo que el pipeline). ~~Medir con SSIM en el sprint 10~~: medido (`tiles/o2747` 0,855 frente a FFDec; `o2172` 0,973); queda a decisión de T5.
- `g2_frigost1y2.swf`: arakne no pinta ninguno de sus 144 símbolos (relleno de bitmap llegado en un `NewStyles` interno). Los fondos salen por `directBitmap` (`src/raster/direct.ts`), que lee el bitmap sin pasar por SVG.
- Presupuesto de tamaño (sprint 10): atlas de suelos y objetos 298 MB (el presupuesto de A §9.9 era 250 MB; 116 páginas de objetos, la mayor parte de `o1:242` y de las animaciones largas), fondos 198 MB, items 57 MB, artworks 39 MB.
- `frigost_backgrounds` 20694-20697 comparten id con símbolos de `g2_frigost1y2`: en `backgrounds/index.json` el fondo de `frigost_backgrounds` conserva la clave `<id>` y el de la biblioteca pasa a `ground/<id>`. ~~El sprint 12 debe elegir según el mapa.~~ Resuelto en la T1 del sprint 12: `backgroundKeys(mapId, backgroundId)` (`packages/world/README.md` §8).
- El censo no guarda los nombres de export de `loader.swf`; `shapes-icons` los lee con `parseSwf` en cada ejecución (rápido, 1 s).
- `shapes-items` rasteriza todos los iconos en cada ejecución (la caché solo cubre el SVG de arakne y la página si no cambia): unos 20 minutos con la caché de SVG caliente. Candidato a caché por icono.

## Sprint 11: pendientes y observaciones

- Mapa 7787: la BD dice 8x12 (173 celdas) y el `mapData` trae 180; las 7 sobrantes (ids 173 a 179) son la fila impar bajo la última fila par, activas y caminables para el servidor. Decisión provisional: se conservan todas (`irregular = true`, `cellCount = 180`). ~~El renderer del sprint 12 decide si dibuja o recorta lo que queda fuera del rectángulo `(w-1)*53 x (h-1)*27`.~~ Decidido en la T1 del sprint 12: se dibujan, la máscara las recorta y no se pueden elegir (pregunta 11 del sprint 12).
- Mapa 1 (`kenzhu`): 15x17 con 2970 celdas y clave vacía; mismo tratamiento (`irregular`). Fixture `fixtures/maps/1.json`.
- `findPath`: el desempate (nodo más reciente) se mide en T6; con datos sintéticos cambia la forma en un 4 % de los caminos de 4 direcciones y nunca la longitud. Si T6 muestra otra regla, solo cambia una línea (`candidate.f < cur.f`).
- Heurística de dato cifrado en `buildMapState` (`looksEncrypted`: solo `[0-9a-fA-F]`): un cifrado con basura final que no sea hexadecimal pasaría por texto plano. No ocurre con el servidor real (cifra todo o nada); revisar si el sprint 14 recibe `GDM` completos de otra fuente.
- `rootY(cellId, mapWidth, groundLevel)` toma el nivel porque `CellData` no conoce su id; el sprint 12 puede cambiarlo a `rootY(cell, y)` si prefiere.

## Sprint 08: pendientes y observaciones

- **Tamaño (revisión T8, resuelto en parte):** de 6.463 MiB (4,1 GB de `meta.json` en piezas y 2,3 GB de atlas, casi todo horneado) a 739 MiB: `meta.json.gz` schema 2 (tablas `mats`/`cxs`/`places`/`poses`, gzip) = 335 MiB (1.753 MB de JSON empaquetado); atlas = 404 MiB (piezas 229, horneados 149, jinetes 9, auras 6, accesorios 11). Pasos medidos para bajar más, sin hacer: brotli q9 en lugar de gzip deja los meta en 277 MB decimales (-21 %; q11 en el Feca, -37 %), pero el runtime necesita descomprimir brotli (zlib del proceso principal de Electron; `DecompressionStream("brotli")` no está garantizado); 88 ficheros repiten exactamente la pista de otro (variantes de clase como 9226/9250, 1616/9213-9215): 74 MB de `meta.json.gz` repetidos que una pista compartida quitaría; matrices en binario (Float32 o int16) bajan el JSON un 30-40 % más; WebP a calidad 85 en los atlas. El presupuesto lo fija el sprint 10 (`budget.json`); propuesta de la revisión: 750 MiB para la categoría sprites con lo medido hoy, 450-500 MiB con brotli, pistas compartidas y WebP 85.
- Presupuesto de A §9.9 (sprites <= 400 MB): ver el punto anterior. El horneado de los 801 ficheros del censo ocupaba 2,2 GB de atlas; desde la revisión T8 solo quedan horneados 32 sprites y 2 auras (`bakedFallback`, 155 MiB de atlas), el mayor `2533.swf` (12,6 MiB).
- **Filtros en el envoltorio del export (revisión T8):** 96 ficheros, casi todas las variantes de clase `9224-9263`, llevan un filtro (resplandor) en la colocación del sprite real dentro del envoltorio; el modo piezas no lo representa (aviso `filterIgnored` "filtros o mezcla en el envoltorio del export") y el halo no sale (`9259.swf`, 19 % en T8). Necesita que `parseSwf` lea la `FILTERLIST` y una ampliación de C6 (por ejemplo `anims[n].rootFilters`) o que el sprint 13 los aplique; los ficheros que no necesitan piezas ya se hornean. Sprint 13 T1 (pregunta 13-5): no entra en el 13; pasa al **sprint 28** (clases modernas), con `pixi-filters` como dependencia nueva para el resplandor.
- **Suma de color sobre piezas con capas semitransparentes:** `cx` con `add` se aplica a la textura compuesta de la pieza, no forma a forma como Flash; en `1302.swf` la cola sale beige en vez de gris (arakne y FFDec la dejan gris). Afecta también al runtime del sprint 13. Remedio posible: bajar un nivel (piezas por forma) cuando la pieza lleve formas semitransparentes y una colocación con `add`.
- **Trazos finos:** las piezas se rasterizan con `fixHairlines` a su escala de rasterizado y no a la de colocación; contornos de menos de 1 px salen más claros (11 entradas de `known-issues.json`, máximo 10 % en `1619.swf`).
- **Caché de atlas por nombre de carpeta:** `writeAtlas` (sprint 07) guarda el hash de cada página como `<carpeta>-atlas-<n>.hash` por `basename(outDir)`; escribir el mismo sprite en otra carpeta con la misma `cacheDir` deja la salida real con un WebP viejo y un JSON nuevo (pasó en la revisión T8 con `10` y `1164`, corregido regenerándolos). Conviene incluir la ruta completa en el nombre del hash.
- **Caché de piezas sin motivo de error:** `pieces.ts` guarda la textura vacía pero no el error de arakne; la revisión T8 lo guarda aparte en `_errors.json` (`file.ts`) para que la política de modo no dependa del estado de la caché. Integrarlo en `pieces.ts` la próxima vez que se toque (invalida la caché de piezas).
- **Sprint 13:** lee `meta.json.gz` (gzip) y resuelve `track -> poses -> places -> mats/cxs`; escala por `1 / res` las piezas con `res`; concatena las `cx` de las subs y aplica la suma de alfa como factor (README §9); `load` admite `creature` y `aura`.
- `arakne/swf` 0.5.3 no implementa el filtro inner glow (aura 6): el tick sale sin filtros y con aviso `filterIgnored`. Si importa, comparar con FFDec en el sprint 10.
- 2 piezas visibles salen vacías en `10.swf` (`p186`, forma sin contenido, y `p579`, línea de ancho 0 al 30 % de opacidad): lienzo de 0 px. Ver `emptyPiece` en `BUILD/sprites-warnings.json`.
- Frames con filtros de colocación fuera de piezas inertes (`filterIgnored`): no se representan en modo piezas.
- `compose-svg` remuestrea las piezas (resvg con `<image>`): con la sensibilidad por defecto de pixelmatch (0,1) sale un 4-10 % de píxeles distintos en bordes; con 0,2 menos del 1 % en casi toda la muestra. Ver informe.
- `exportSymbols` de `vector/arakne.ts` mete la lista de frames en la ruta de la caché: con más de unos 30 frames supera el límite de ruta de Windows. `accessories.ts` lo esquiva pidiendo todos los frames.
- El censo `special` (237 ficheros) y el `special` de `meta.json` ya no coinciden: el censo marca todo `random(n)`; `meta.json` solo lo que el runtime no representa.
- `parseSwf`: un `PlaceObject2` con `move` y carácter (reemplazo) ahora hereda matriz, color, nombre y máscara del anterior, como arakne (`modifyObject`). Antes los perdía (22.678 casos en los 419 ficheros en modo piezas).
- **Sprint 09 T2, tamaño de `spells/`:** 247 MB de atlas para los 344 efectos horneados (34.641 ticks, 23.944 texturas; `2924.swf` solo 23 MB por 1.017 ticks sin repetir) frente a los 150 MB de A §9.9 ("INFERIDO"), antes de añadir los símbolos de los procedurales (T3). Palancas medidas sobre `2924/atlas-0.webp`: WebP quality 80 en vez de 92 ahorra un 25 %; escala 1 en vez de 2 un 75 % a costa de nitidez. Lo decide el sprint 10 junto con el resto de categorías.
- ~~**Sprint 09 T2, `1481.swf`**~~ Resuelto en T5: `1481` y `1056` son sprites de personaje huérfanos (ningún hechizo los usa; los buenos están en `clips/sprites/`). Se publica su raíz sin programa (`ORPHAN_SPRITES`, `known-issues.json`).
- ~~**Sprint 09 T2, efectos con `special` (72) o `randomized` (38)**~~ Resuelto en T5: los 76 no procedurales con `special` o `randomized` llevan `needsProgram` y programa; el horneado queda como escenario por defecto.
- **Sprint 09 T2, caché de sprites:** los cambios en `script.ts`, `reach.ts`, `build.ts`, `playback.ts`, `types.ts` y `tick-render.ts` (perfil de hechizo, sin cambiar el resultado de sprites) alteran `spritesCacheTag()`: la próxima pasada completa de `sprites` re-escribe los atlas (la caché de piezas, `piecesCacheTag`, no cambia).
- **Sprint 09 T2:** `tick-render.ts` no recoge las líneas `W` de `tick.php`/`spell-tick.php` (aviso de filtros que arakne no implementa); el aviso `filterIgnored` del horneado no llega a emitirse.

## Sprint 09: pendientes y observaciones (T1, spike de la máquina de efectos)

- **IR de sprites `special` y objetos de mapa:** el exportador del spike describe el SWF entero; para los 237 `special` y `o1`/`o4`/`o6` son 744 MB de JSON (171 MB con gzip, mediana 3,6 MB por sprite de clase). T3 o el sprint 13 deben recortar al subárbol de símbolos alcanzable y comprimir (ADR 0001, riesgo 5).
- **Filtros en efectos procedurales:** `2116.swf` (SWF 8) lleva filtros en 90 colocaciones; la máquina los ignora con aviso `filters` y se pintan sin ellos.
- ~~**Orden dentro de un frame sin verificar**~~ Aceptado en T5: el de Ruffle; ninguna diferencia visible en 30 efectos ni frente a FFDec en las partes de línea de tiempo (ADR 0001, riesgo 2).
- **`_width`/`_height`** salen de los límites del carácter (no del trazo) y `hitTest`/`getBounds` devuelven vacío en la máquina del spike: si un efecto los usa, el valor es aproximado.

## Sprint 09 T3: programas de los procedurales

- **Tamaño de `spells/` tras T3:** 262 MB en disco (atlas 252,2 MB: +6,3 MB de piezas de los 154 programas; `program.json` 4,3 MB, 0,67 MB con gzip; `meta.json` 1,3 MB). Sigue por encima de los 150 MB de A §9.9; las palancas de T2 (WebP q80, escala 1) valen igual para las piezas. Lo decide el sprint 10.
- **Programas de los sprites `special` sin publicar:** son 288 (no 237) con `special: true` en `meta.json.gz` (clipAction 245, script 77, opaqueCondition 44, computedGoto 5, zoneVariable 1). Medido con `trimProgram` sobre las 288: IR entero 191 MB de JSON; recortado a las animaciones con código alcanzable, 181 MB (39 MB con gzip, mediana 135 KB; el mayor, `1400.swf`, 8,2 MB): las 288 tienen código en casi todas sus animaciones, así que recortar por alcanzabilidad apenas ahorra. Antes de publicar hay que decidir en el sprint 13 qué hace falta ejecutar: probable recorte por `onClipEvent` concreto (qué efecto tiene cada uno) y no por animación, y comprobar que las piezas `p<id>`/`p<id>r<ratio>` del atlas de piezas del sprint 08 cubren las hojas del programa (la alcanzabilidad de `parts` no sigue `attachMovie`). La función `trimProgram` y la etapa `tiles-programs` (objetos) son el punto de partida. Sprint 13 T1 (pregunta 13-6): no se publican en el 13 (se reproduce la pista con `cond` y semilla fija); en las clases solo afectan a `emote18*` y `spGo0*`. Pasa al **sprint 32** (paridad), o antes si una comparación visual encuentra una diferencia.
- ~~**Botones en los programas**~~ Resuelto en T5: los 3 botones de `1214` son gráficos (misma forma en los 4 estados); el exportador convierte un botón en un sprite de un frame con su estado *up*.
- **Morph a ratios altos:** los ratios van de 0 a 65535 y cada uno es una textura (3.489 piezas morph en los 154 programas, máx. 357 en `1207`); si pesan demasiado se pueden cuantizar a pasos de 1/64 en el exportador (cambiaría el nombre de pieza que emite la máquina).
- **`GAC.applyColor` y `attachMovie("cercle")` en `911`:** el exportador avisa (`unresolvedAttach`); el efecto funciona sin ese clip, como en Flash.

## Sprint 09: pendientes y observaciones (revisión de T4, máquina de efectos)

- ~~**`_alpha` en 8.8 sin verificar**~~ Decidido en T5: se queda `trunc(v / 100 * 256) / 256` (`_alpha = 50` lee 50, como Ruffle). Medido con la alternativa de Flash citada (49,609375): ningún programa cambia de paso de fin ni de `end`. Si algún día hay un reproductor real, comprobarlo antes de tocar las trazas aprobadas.
- **Conversiones de SWF 6 o anterior:** `toBool` de un texto no numérico da `true` (NaN distinto de 0); Ruffle y la documentación de Flash dan `false`. `toNum("")` da NaN en todas las versiones. Ninguno de los 145 procedurales es SWF 6 o anterior; revisarlo antes de usar la máquina con sprites `special` u objetos de mapa (sprint 13).
- **`Add2` y `Equals2` con objetos:** un objeto de AS o una función se suman como NaN y nunca son iguales a un primitivo; ECMA (y Flash) los pasan antes a primitivo (`"[object Object]"`, `"[type Function]"`), así que `obj + "x"` concatena. Los clips sí concatenan. Sin uso conocido en los 145.
- **`DefineFunction` con nombre dentro de otra función** se guarda con `SetVariable` (acaba en el clip) en lugar de en el objeto de activación, como hace Flash. Sin uso conocido en los 145.
- **Superficie pública de `Effect`:** la clase expone `root`, `stage`, `holder`, `global`, `mcProto` y `host`, con tipos (`Clip`, `AsObj`) que `index.ts` no exporta. El sprint 18 debería consumir una interfaz (`step`, `setOnInit`, `setOnEnterFrame`, `diag`). Además, los ganchos que se fijan después del primer `step()` no se ejecutan nunca y un evento emitido con `effect.host` fuera de un gancho entre dos pasos se pierde (cada `step()` vacía la lista): documentarlo o rechazarlo con un error.
- **DOM sin comprobar por tipos:** `tsconfig.base.json` no fija `lib`, así que `packages/effects-vm/src` (como `protocol`) ve los tipos del DOM; la prohibición solo la comprueba la revisión. `"lib": ["ES2023"]` en el `tsconfig` de `src` lo cerraría.
- **Dos copias de la máquina:** `tools/pipeline/src/spells/spike/vm.ts` sigue usándose en `pipeline-rc` (`spells-spike.rc.test.ts`) y no lleva la corrección de destino de las funciones de la revisión de T4 (no cambia ninguna traza de los 145). Retirarla, o dejar solo el exportador, cuando T3 sustituya `spike/run.ts programs`.
- **`effects-vm-rc` fuera de `pnpm test:pipeline`:** el criterio del sprint (`pnpm test:pipeline -- spells`) no lo ejecuta; se lanza con `npx vitest run --project effects-vm-rc` o `pnpm test`. Valorar `--project '*-rc'` en `test:pipeline`. Además `ensurePrograms` solo mira si existe `index.json`: tras cambiar el exportador hay que borrar `BUILD/review/spells/programs/` a mano.
- **Tests de unidad de la línea de tiempo:** la conciliación por `pid` al volver a un frame, `removeMovieClip` sobre profundidades de la línea de tiempo y el bloqueo de `modify` tras tocar la transformación solo los cubren las trazas RC (fuera de `pnpm check`). Un test sintético de cada uno los fijaría en `pnpm check`.

## Sincronización de documentos (docs-sync-1)

- `ioError` para `store` y `secrets` (informe del sprint 03): hoy un fallo de escritura en disco se contesta `corrupt` o `unavailable` (`docs/bridge.md`). Añadirlo es una ampliación aditiva de `StoreErrorCode` y `SecretsErrorCode` en `apps/desktop/src/shared/ipc.ts`; decidirlo cuando la UI del sprint 15 muestre esos errores.
- `out/` en `.gitignore`, `biome.json` y `.dependency-cruiser.cjs` casa con cualquier carpeta `out/` del repo (informe de T1 del sprint 02); anclarlo a `apps/desktop/out/` en un sprint de mantenimiento.
- ~~Propuestas de la T3 del sprint 09~~ Aplicadas en docs-sync-2 (sprint 09, C6, filas 09-26 a 09-31), junto con las de la T5.

## Sincronización de documentos (docs-sync-2)

- **Objetos procedurales de mapa en el sprint 12:** el sprint 12 dibuja el frame 1 de los `procedural` de `tiles.json`, pero desde el sprint 09 T3 los 7 (389, 390, 2000, 6554, 7546, 7547, 6566) tienen programa en `tiles/programs/<id>/`. Ejecutarlos con `effects-vm` en el renderer del mundo es una ampliación pendiente (sprint 12 si aún no se ha hecho, o uno posterior); no se ha cambiado el sprint 12. La T1 del sprint 12 confirma el frame 1 en este sprint; el programa queda para cuando el sprint 18 integre `effects-vm` en `@dc/world`.
- ~~**Halos de las variantes de clase (9224-9263) y programas de los sprites `special`:**~~ Decididas en la T1 del sprint 13 (preguntas 5 y 6): fuera del 13; sus entradas de «Sprint 08» (sprint 28) y «Sprint 09 T3» (sprint 32) siguen vigentes.

## Sprint 09 T5: revisión visual

- **Suma de alfa sobre piezas (sprint 18):** en Flash la suma de `cx` solo afecta a lo que cubre la forma; sumada a toda la textura de una pieza pinta su rectángulo (`604`: rectángulos rojos con `aa = 80`). La revisión la pliega en el multiplicador, `a' = a * (am + aa / 255)`, exacto con rellenos opacos y aproximado con rellenos semitransparentes (Flash da `cobertura * clamp(f * am + aa)`). El pintado del sprint 18 (y el de piezas del sprint 13) debe hacer lo mismo: ya está en C6 y en las preguntas 13-7 y 18-8. `spike/strips.ts` no lo hace (solo afecta a las tiras del spike).
- **Código de clips de un frame en sprites:** `simulate` repetía en cada tick el código de un clip de un frame que sigue en marcha (en hechizos, 26 efectos con un `playSound` por tick). T5 lo corrige solo con el perfil de hechizo para no cambiar la salida de sprites; ~~el sprint 10 debe comprobar si algún sprite tiene el mismo patrón~~ Comprobado en el sprint 10: ninguno de los 34 sprites horneados repite un evento en ticks consecutivos (0 casos con 3 o más repeticiones) y los de modo piezas no pasan por `simulate`; `playback.ts` no se toca. El cambio de `playback.ts` vuelve a alterar `spritesCacheTag()`.
- **Tamaño de `spells/` tras T5:** unos 272 MB en disco (atlas 258 MB, +6 MB de piezas de los 76 programas nuevos; programas 8,0 MB entre los 230). Lo decide el sprint 10.
- **Tiempos del horneado frente al programa:** el horneado descarta el primer tick vacío (`leadIn`) y el programa no (paso 0 = frame antes de `onLoadInit`): el mismo `end` sale un paso después en el programa (`2068`: 33 frente a 34). El sprint 18 no debe mezclar tiempos de los dos (C6 y pregunta 18-9).
- **displayType real:** las pruebas eligen el displayType por los exports (`defaultScenario`); el de los hechizos sale de `spells.spriteinfo` y no siempre coincide (`1013` es 11 en la base de datos y el spike lo prueba con 51; `2021`, `2060` y `2068` son 51 y tienen `shoot`). Con 20 los tres acababan antes por el `removeMovieClip` de `shoot`; con 51 duran lo mismo que su horneado. El sprint 18 usa el que manda el servidor.
- **Piezas muy reducidas en las tiras:** las piezas a escala 0,07 (las zarzas de `511`) se ven punteadas al reducir la textura de escala 2 en `resvg`; en runtime hace falta mipmapping o rasterizar a la escala de uso.

## Sprint 10: pendientes y observaciones

- ~~**Oráculo FFDec (9.2): 54,5 % con SSIM >= 0,97.**~~ Cerrado en T5 (decisión provisional del orquestador, pregunta 2 del sprint 10): umbral de sprites 0,93 (coste medido de recomponer desde piezas), resto 0,97, y todo caso por debajo firmado en `tools/pipeline/verify/known-issues.json` con `ssimMin`. Resultado: 696 de 848 sobre el umbral de su categoría (sprites 75,9 %, suelos 95,0 %, objetos 89,0 %, iconos 62,0 %, artworks 50,0 %), 152 firmados, 0 sin listar. Quedan firmados y abiertos: (a) **remuestreo de piezas** en 10 sprites (`1003`, `1040`, `1058`, `1133`, `1361`, `1434`, `1580`, `1609`, `1629`, `9337`; peor `1058` 0,758): piezas finas o muy reducidas que se ven algo más suaves; el sprint 13 debe mirar mipmaps o filtrado al dibujar piezas reducidas (subir `res` empeora: medido; lo mide T6 del sprint 13 con `DEFAULT_SPRITE_MIPMAPS`, pregunta 13-12); (b) **sublíneas sincronizadas en FFDec** (`2529`, `2624`, `1175`, `6001`): el pipeline sigue el modelo de edad de Flash; (c) **filtros en el envoltorio** (`9241`, `9259`, ya en el backlog del sprint 08); (d) **mezclas o filtros que arakne no aplica** en `tiles/o4320`, `o4578` y `artworks/big/8032`; (e) `artworks/big/9249` sale un 3 % más ancho que en FFDec, sin causa localizada; (f) `artworks/big/2720`: falta la sombra (relleno de bitmap en `NewStyles`).
- ~~**Artworks transparentes (88)**~~ Resuelto en T5: 86 eran sprites con `FrameCount = 0` y sin `ShowFrame` (Flash y FFDec los muestran; arakne devuelve una línea de tiempo vacía). `shapes/swf-patch.ts` (`addMissingShowFrames`) da a arakne una copia del SWF con el `ShowFrame`, y los dibujos enormes (hasta 7.128x6.420 px a escala 2) se rasterizan a menos de 2.048 px (`artworkScale`). `2720` era uno de ellos y ya se dibuja (su entrada de `shapes/known-issues.json` se quita; le falta la sombra, firmada en el 9.2); `884` sigue vacío porque su frame 1 no coloca nada (firmado en el sprint 07) y `9058` es un marcador invisible (firmado). Los parches viven en `shapes/` y no en `swf/` para no cambiar `shapesCacheTag` (que recorre `swf/`, `raster/` y `vector/` y habría invalidado todas las cachés de formas, piezas y hechizos).
- **Botones en suelos y objetos (T5):** arakne 0.5.3 no dibuja `DefineButton`/`DefineButton2`; 23 símbolos de `o2`, `o5`, `o6` y `o12` los usan (los tejados de las casas `o2654` a `o2663` faltaban). `shapes-tiles` exporta esos símbolos desde una copia del SWF con cada botón convertido en un sprite de un frame con su estado *up* (`buttonsToSprites`); `tiles/o2660` pasa de 0,881 a 0,978. Si otra etapa de formas usa botones (artworks 2, items 15, ui 2), aplicar el mismo parche.
- **Piezas de bitmap vacías (T5):** en 50 sprites (casi todos `2516` a `2723`) el cuerpo de las animaciones estáticas es una forma rellena solo de un bitmap que arakne dejaba vacía (100 piezas, aviso `emptyPiece`). `sprites/bitmap-pieces.ts` las toma del bitmap (`directBitmap`). Regenerados solo esos 50 sprites con `--only` (el resto no cambia: el arreglo solo toca piezas vacías); `sprites-warnings.json` fusionado a mano (emptyPiece 1.845 a 1.745) y `sprites-summary.txt` conserva los totales de la pasada completa. `bitmap-pieces.ts` no está en `SPRITE_FILES` de `sprites/cache.ts`, igual que `file.ts`: la caché de atlas se indexa por el contenido de las texturas.
- **Sanidad (9.4): 0 fallos sin listar.** Firmados por sprite y regla (campo `regla` de `known-issues.json`): `sprites/size` 151 en 28 sprites y `spells/size` 15 en 5 hechizos (lados de más de 2.048 px a escala 2 que caben en la página de 4.096) y `sprites/origin` 246 en 11 sprites horneados (frames recortados a su contenido, lejos del origen); `loose-artworks/empty` queda en 1 (`9058`).
- **Decisión provisional (sanidad):** un 1x1 transparente se acepta como marcador de "nada que dibujar" fuera de `tiles/` (3.200 casos: frames horneados vacíos, lados de accesorios, piezas vacías); `origin` solo falla en texturas completas (suelos, objetos, iconos, frames horneados de sprites), no en piezas ni en frames de hechizo (23.043 piezas de sprites y 9.916 frames de hechizo caen fuera del rectángulo de forma legítima, informativo en el informe).
- **Presupuesto (9.9): OK con `adjusted`** (pregunta 5 del sprint 10): sprites 740,6 MiB (objetivo 750), suelos y objetos 297,7 (300), hechizos 267,4 (272), mapas 101,2 (105); iconos y artworks suben a 115,9 (150) al dibujarse los artworks. Total 1.885 MiB frente a 1.706 de A §9.9. Para el sprint 31 (distribución): brotli en `meta.json` de sprites (-142 MiB) y en mapas (101 a unos 18), pistas compartidas (-56), WebP q85 (-59 sprites, -74 suelos, -40 hechizos), medidos y no aditivos.
- **Reproducibilidad (9.8):** dos pasadas completas en limpio idénticas antes de T5; los cambios de T5 se comprobaron con la muestra (`pnpm pipeline verify --tests 9.8 --repro --limit 8`). Una pasada completa nueva en limpio queda para la próxima regeneración completa.
- **Firmas que caducan:** el informe de `verify` lista las firmas del 9.2 que ya no cubren ningún caso (el caso mejoró); borrarlas al verlas.
- **Paridad de mapas (T4):** PENDIENTE-SERVIDOR. Comando: `cd ../server && docker compose up -d && cd ../client && pnpm bot setup && pnpm test:e2e -- map-parity`. El e2e usa `TP <id> -1` y compara con `decryptMapData`; los ids de `maps-sample.json` son todos <= 32767 (`Short.parseShort`). Los mapas sin X que el servidor manda con clave vacía no los parsea el protocolo (`nonEmpty` de `GDM.key`); el e2e lee las líneas crudas.

## Sprint 12: pendientes y observaciones (T1, contrato del mundo)

- **Suelo `isBackground` en una celda:** 278 suelos de `tiles.json` son fondos sueltos (sin atlas). Si una celda usa uno como `layerGroundNum`, el renderer no lo dibuja y avisa (no aparece en los 7 mapas de `fixtures/maps/`). Para medirlo en todos los mapas hacen falta las claves (BD o volcado: `tools/bot/scripts/export-map-fixtures.ts --dump`); si aparece, dibujarlo como el fondo (`BackgroundTexture`) en la posición de la celda.
- **`gotoAndStop` más allá del último frame:** el frame de `GDF` y la pendiente de los suelos se acotan a `frames` (provisional, pregunta 9 del sprint 12). Comprobarlo con una captura del Flash si algún recurso o puerta sale con un frame que no tiene.
- **Capa `overlay` sin máscara** (pregunta 12 del sprint 12): el sprint 13 la revisa con capturas del Flash de nombres en la fila superior.
- ~~**Área de clic manual del objeto 7000 en el mapa 20605, celda 239:** se usa el rectángulo de los recursos de Frigost porque el Flash no documenta el suyo (pregunta 14 del sprint 12).~~ Resuelto en la T5: `MapHandler.as:405-419` sí lo documenta (polígono `MANUAL_HIT_POLYGON`) y el símbolo no se dibuja.
- **URL `dca://` y `Assets` de Pixi:** el cargador por defecto de `TileLibrary` usa `Assets.load` sobre `dca://assets/...`; si el protocolo no admite `fetch` desde el renderer, T7 debe registrarlo como privilegiado (`supportFetchAPI`) o inyectar un `TileLoader` propio. Concretado en la T5 (pregunta 20 del sprint 12): esquema privilegiado con CORS, y CSP con `worker-src 'self' blob:` y `connect-src 'self' dca:`; es el encargo de T7.

## Sprint 12: pendientes y observaciones (T5 y T6, escena, cámara y entrada)

- ~~**Memoria de vídeo de las páginas de atlas:**~~ Resuelto en la revisión final del sprint 12 (pregunta 23): páginas de 2.048 llenadas de una en una y `TileLibrary` con dueños y caché acotada; lo que queda, en «Sprint 12: revisión final». Texto original: cada página de `tiles/atlas/` es una textura de unos 4096x4096 RGBA (64 MB en la GPU). El mapa 10000 usa 13, el 4 usa 21 y el 7787 usa 36, y la `TileLibrary` nunca las descarga: con varios héroes en mapas distintos la memoria crece sin techo. Opciones: descargar (`texture.source.unload()`) las páginas que no usa ninguna escena viva (cuenta de referencias por escena en `WorldView`), páginas más pequeñas (2048) o atlas agrupados por zona en el pipeline. Medirlo en la app (T7) con el panel de memoria de Chromium antes de decidir.
- ~~**60 fps con 15 objetos animados:**~~ Resuelto en la revisión final (pregunta 24: criterio relativo a la app vacía). Texto original: sin ventana no se puede medir (57 fps con el mapa estático, 55 con 16 animados en una GTX 1050 Ti). T7 lo mide en la app de escritorio y lo anota en el informe del sprint 12.
- **`anim_loop` de capa 2 con `GDF`:** se para en el frame de `GDF` (corrección de la pregunta 9). En los mapas de prueba no hay ninguno (el único objeto interactivo animado, el 7350 del 7787, es `anim_child`); comprobar con una captura del Flash si aparece uno.
- **Arnés `tools/world-review`:** reutilizable en T8 y en los sprints 13, 14 y 18 para ver escenas con WebGL sin la app. Solo lee mapas de `fixtures/maps/` (con clave) o mapas sin clave de `assets-out/maps/` (1.133, ninguno con objetos `anim_loop`); para más mapas con clave hace falta exportarlos con `tools/bot/scripts/export-map-fixtures.ts --dump`.

## Sprint 12: pendientes y observaciones (T7, integración en la app)

- ~~**Memoria de vídeo de los atlas**~~ (resuelto en la revisión final; cifras nuevas en su informe) (pregunta 23 del sprint 12), medida en la app con el contador de Windows `GPU Process Memory` (todos los procesos de la app, GTX 1050 Ti de 4 GB): app vacía 40 MB; mapa 10000 sin animados 1.153 MB; mapa 10000 con 15 objetos animados 3.448 MB (el 86 % de la tarjeta). Cada página de atlas es de unos 4096x4096 RGBA (64 MB) y la biblioteca no descarga ninguna. Un mapa con muchos `anim_child` de cientos de frames sube decenas de páginas. Opciones: descargar páginas de mapas ya abandonados, texturas comprimidas (BC7) o páginas más pequeñas para los animados.
- ~~**Fotogramas por segundo máximos de la ventana:**~~ Explicado en la revisión final (pregunta 24): un Chromium con ventana y una página en negro da 55 a 57 fps en este PC; no es la app. Texto original: en esta máquina (monitor a 74 Hz según Windows) la app vacía, sin Pixi, mide 55,6 fps con el contador de `requestAnimationFrame`; los mapas miden entre 54,8 y 57,5. Para saber el coste real por fotograma hay que medir la GPU (contadores `GPU Engine`) o usar `DC_PERF_UNCAPPED=1` (solo mide el coste de JavaScript, unos 0,35 ms por fotograma).
- **`WorldHost` sin pruebas con DOM:** el desktop no tiene `jsdom` ni Testing Library; el componente se prueba con `react-dom/server` (estados) y con Playwright (ciclo de vida, un solo lienzo con `StrictMode`, `Ctrl+G`, hover). Si el sprint 15 añade Testing Library, mover ahí las pruebas de interacción.
- **Registro de sesiones provisional** (`apps/desktop/src/renderer/session/`): `useActiveSession` no existe en `@dc/ui`; lo sustituye el registro del sprint 19 (Héroes I).
- **Valores de `GDM` que `fixtures/maps/` no guarda:** `make-map-scenario.ts` pone música, ambiente, exterior y capacidades a 0; no afectan al dibujo, pero un escenario real los traerá.

## Sprint 12: revisión final (memoria de vídeo, pregunta 23)

- **`anim_child` horneados como producto de los bucles de sus hijos** (sprint 13, OPUS; tiene que estar antes del sprint 19; **asignado a las tareas T9 y T10 del sprint 13**, pregunta 13-11: los 18 objetos animados de más de 16 MiB, 2.316 de 2.701 MiB, compuestos por piezas en `tiles/composed/`): el pipeline exporta el clip compuesto, así que un objeto cuyos hijos tienen bucles de 3, 17 y 19 frames sale con 969 frames (3 x 17 x 19). El objeto 242 son 969 texturas de 551x663 px (1,4 GB en la GPU, él solo); el 591, 646 (2 x 17 x 19) de 163x272 (115 MB); el 244, 120 de 573x783 (215 MB). Entre los 94 animados suman 2,8 GB. Arreglo: exportar cada hijo con su bucle y componerlos en el renderer (como las piezas de los sprites del sprint 08, que el sprint 13 ya compone), con `TileInfo` de capas hijas; o, de forma provisional, hornear a `scale 1` los animados de más de 64 MB (pierde nitidez con zoom). Ningún mapa de prueba los usa (los mapas con clave no se pueden recorrer sin la BD); medir en qué mapas aparecen con `tools/bot/scripts/export-map-fixtures.ts --dump`.
- **Texturas comprimidas en la GPU** (sprint 31): BC7 (o ASTC/ETC2 vía KTX2 con el transcodificador de Basis) dividiría por 4 la memoria de vídeo de todos los atlas. Exige un cargador de Pixi para KTX2, un WASM más en la CSP (`wasm-unsafe-eval`) y otra etapa del pipeline; decidirlo con el tamaño de distribución.
- **Copia en CPU de cada página:** Pixi conserva el `ImageBitmap` de cada página subida (sirve para volver a subirla si se pierde el contexto WebGL). Medir en el sprint 19 la memoria del proceso GPU con 8 héroes y, si pesa, soltar el recurso tras subirlo y recargar la página entera al perder el contexto.
- **Presupuesto de la caché de tiles** (`DEFAULT_TILE_CACHE_BYTES`, 256 MiB): revisar en el sprint 19 con el cambio de héroe entre mapas distintos (cuánto se vuelve a subir al volver a un mapa reciente) y exponerlo en los ajustes (sprint 30) si hace falta para tarjetas de 2 GB.
- **Atlas de sprites y hechizos con todas las páginas abiertas** (sprints 13 y 18): siguen con páginas de 4.096 y el empaquetado de siempre; cada sprite tiene su propia carpeta, así que el reparto queda dentro del sprite, pero conviene medir con `TileLibrary.memory()` (o su equivalente) cuántas páginas sube un actor y pasar a `openPages: 1` si hace falta. Sprint 13 T1 (pregunta 13-10): `SpriteLibrary` sube solo las páginas de las animaciones pedidas y retiene por dueño; el reempaquetado de sprites queda en «Sprint 13: T1».
- **`ready()` lee los `.json` de todas las páginas** (ahora unas 740 de tiles en lugar de 119): medido en la revisión final (ver informe); si el arranque se nota, publicar en `tiles.json` el índice textura a página desde el pipeline (sprint 31).

## Sprint 13: T1 (contrato de actores)

- **Reempaquetar los atlas de sprites por animación** (sprint 19, con la medida de 8 héroes; pregunta 13-10): los atlas de sprites siguen con páginas de 4.096 y todas abiertas, así que una animación arrastra páginas llenas de texturas de otras. Medido en T1 (bytes RGBA de las páginas): mediana 1,3 MiB por sprite, percentil 90 14,8, 59 sprites de más de 64 MiB; el `static` de `33286` sube 3 de sus 12 páginas (192 MiB) para 0,4 MiB de texturas, el de `2684` 2 de 9 (124 MiB), el de `33180` 1 de 7 (64 MiB). Remedio: páginas de 2.048 llenadas de una en una en orden de animación (`packTextures` con `openPages: 1`, como los tiles en el sprint 12), con `static` primero; exige regenerar `sprites/` (unos 20 minutos con 2 workers).
- **Títulos de Frigost en la etiqueta del jugador** (sprint 23; pregunta 13-24): `PlayerActorWire.titleId` y `titleParam` se parsean pero la etiqueta no los muestra (el Flash los pasa a `TextOverHead`; texto y color del lang `titles`).
- **Color del nombre de los PNJ por la alineación de la subárea** (sprint 24; pregunta 13-20): llega por conquista; hasta entonces, `0xFFFF99`.

## Sprint 13: T9 (objetos de mapa compuestos por piezas)

- **`parseSwf` lee mal el modo de mezcla de un `PlaceObject3` con filtros** (`swf/parse.ts`): con la marca de filtros y sin acciones de clip salta al final del registro sin leer la `FILTERLIST` y toma como modo de mezcla el primer byte del tag siguiente (objeto 242 de `o1.swf`: 191 y 134 donde el SWF dice 14, *hardlight*, tras un desenfoque de 3 px). T9 descarta en `flatten.ts` los valores fuera de 2..14 (reservados); arreglar el parser (con `filterSize` de `swf/button.ts`) cambia `shapesCacheTag` (todas las cachés de formas) y la clave de igualdad de frames de `flatten.ts`, así que va con la próxima regeneración completa (sprint 31) y se compara antes y después. Los 4 resplandores del 242 se dibujan sin desenfoque ni mezcla (aviso `filterIgnored`; paridad 0,09 %).
- **Máscaras de los sprites como las de Flash** (sprint 08, con la próxima pasada de `sprites`): T9 publica las piezas que solo son máscara con sus rellenos opacos y sin trazos (`flashMasks` de `SpriteTask`, solo en `tiles-composed`). Los 42 sprites en modo piezas con `clipDepth` usan aún la textura tal cual (alfa del relleno y trazos); activarlo en `stage.ts` y repetir `sprites-compose`.
- **`compose-svg` con regiones de 3.000 px**: resvg dejaba sin pintar el contenido con filtro dentro de una máscara (1542: 3,5 % de diferencia que en realidad era la máscara entera). T9 usa como región de los filtros de `cx` (en un `<g>`) y de las máscaras el lienzo con un margen; los de tinte y blanco (en el `<use>`, espacio local) siguen con 3.000 px.
- **`sprites-compose` en rojo antes de T9:** `2662 staticR f0` (72,95 %) y `2622 staticR f0` (77,27 %) superan el 1 % también con el `compose-svg` de `1f240ac` (comprobado en T9 con la versión anterior del fichero): no lo causa T9. Revisar con la próxima pasada de `sprites` (¿salida o caché de arakne cambiadas desde la revisión T8 del sprint 08?).
- **`pnpm test:pipeline -- <filtro>` ejecuta todo `pipeline-rc`:** pnpm pasa el `--` a vitest, que no filtra; usar `npx vitest run --project pipeline-rc test/rc/<fichero>`. Los criterios de aceptación de los sprints 13 y anteriores lo escriben así.
- **Frames horneados de los 17 objetos compuestos** (sprint 31): siguen en `tiles/atlas/` para el mundo sin `sprites` (unos 85 MiB de su parte de las páginas WebP). Cuando T10 esté en la app y nada dibuje esos ids horneados, se pueden quitar de `tiles.json` (o dejar solo el frame 1) y ahorrar ese disco.
- **Objeto 85 horneado** (pregunta 13-26): sus 6 formas morph dan un ratio por frame; en piezas sube 240 MiB frente a 164. Si importa, cuantizar ratios o hornear la sub morph aparte.
- **Objetos animados de menos de 16 MiB** (76 objetos, 385 MiB de texturas): siguen horneados; la etapa los admite bajando `COMPOSE_MIN_BYTES` si el sprint 19 lo pide.
## Sprint 13: T6 (render de actores)

- **Anclaje del jinete perdido en los `static*_Front` de las monturas** (sprint 08, pipeline): en `7002.swf` (y las demás monturas de `7002` a `7009`) `staticR_Front` sale vacío (`boundsPx [0, 0, 0, 0]`) y sin el anclaje `c4`, que sí está en `staticR` (profundidad 86) y en `walkR_Front`; parece que la raíz del export es el anclaje y el colapso de envoltorios lo pierde. T6 lo suple en runtime con el anclaje del símbolo sin capa en el mismo frame (`anchorAt`, decisión provisional 13-27). Corregirlo en el pipeline (sprint 08) y quitar la reserva cuando todas las capas lo publiquen.
- **Remuestreo de piezas reducidas** (pregunta 13-12, resuelta en T6 sin mipmaps): `1058` sigue en 0,777 de SSIM contra FFDec a escala 2 (igual que la recomposición del pipeline, 0,776), así que lo que falta es la rasterización de las piezas, no el runtime. Remedio posible: rasterizar las piezas que se dibujan muy reducidas a la escala de uso (o con un filtro de área) en el sprint 08; los mipmaps empeoran a escala 2 y cuestan un tercio más de vídeo.
- **`CxSprite` depende de un detalle interno de Pixi 8.21** (`_gpuData` y `BatchableSprite.batcherName`, `packages/world/src/sprite/cxBatcher.ts`): el `SpritePipe` no deja elegir el lote de un `Sprite`. Al subir de versión de Pixi, comprobar que los actores siguen en un solo lote (o usar la API oficial si aparece) y que la suma RGB sigue dibujándose (la prueba es visual: `pnpm --filter @dc/world-review capture s13-`).
- **Posición de las etiquetas** (T8): base a `yMin` de la unión de capas más 10 px; con los `boundsPx` de toda la animación algunas etiquetas (recaudador `6000`, prisma `8101`) quedan altas. Ajustar con las capturas del Flash.
- **Sonidos y `end` de las subs:** `PartsClip` entrega también los eventos `sound` y `end` de las subs y un `anim` dentro de una sub cambia la animación de la capa (en el Flash un `GAC.applyAnim` de una sub actúa sobre el sprite). Revisar con el sprint 18 (`end` de los golpes) si algún sprite emite un `end` doble.

## Sprint 15: T6 (shell, login y servidores)

- **Assets de las pantallas previas** (20-oct-2026): el carrusel sale de la etapa nueva `ui-banners` (`loadingbanners/<n>.webp`); el arte de servidores y las ilustraciones de clase ya los exportaba `shapes-artworks` (`artworks/servers/<id>.webp`, `artworks/breeds/slide/<clase><sexo>.webp`) y los retratos modernos `shapes-demonis` (`demonis/images/personnage/portraits/portrait-<clase>.webp`). La app apunta ya a esas rutas; falta la pasada completa del pipeline sobre el retrocliente 1.8.102 (ver «Pipeline y pack 1.8.102»).
- **Personajes por nombre en «Tus personajes aquí»:** en la elección de servidor el protocolo solo da el número (`AxK`); los nombres y niveles llegan con `ALK` al entrar. La maqueta enseña retratos y niveles: se pintan huecos y el número. Si se quiere la lista, guardar en `settings` la última `ALK` de cada servidor (sprint 19, roster).
- **Web del servidor** para «Crear una cuenta» y «¿Has olvidado la contraseña?»: hoy no hay URL ni API del puente para abrir el navegador (`ShellServices.web`, `openExternal`); los enlaces enseñan un aviso. Añadir la URL a la configuración y `shell.openExternal` al puente (C2) cuando exista la web.
- **Capturas `world-host-loading` y `world-host-error`** (`apps/desktop/e2e/world-host.spec.ts-snapshots/*-win32.png`): el mundo ahora mide 1280×650 dentro de `GameLayout`; rehacerlas en Windows con `--update-snapshots`. La de `world-host-empty` se quitó: sin réplica la app abre el login.

## Sprint 15: T7 (personajes, creación y borrado)

- **Muñecos sin assets en esta máquina:** sin `assets-out/sprites` (ni el gfx 10 de reserva) la vista previa queda vacía. Con la pasada del sprint 08 se ven los muñecos teñidos; revisar entonces el encuadre (80 % del alto, pies a un 6 % del borde) contra las capturas de la maqueta.
- **«Cambiar de servidor»** desconecta y vuelve al login: el game no tiene vuelta a la lista de servidores y la contraseña no se guarda (`safeStorage`, sprint 19). Con el sprint 19 se puede reconectar al login sin pedirla.
- **Muestras de color de 21 unidades con 4 de separación** (la maqueta pide 22 y 5): con las medidas de la maqueta el botón de reinicio se sale de la tarjeta de 360.

## Pipeline y pack 1.8.102 (20-oct-2026)

Primera pasada (`pnpm pipeline all --jobs 2`) en la Ally sobre el retrocliente del pack 1.8.102 (20-oct-2026): se paraba en `data`. Arreglado así:

- **`versions_es.txt` apunta a los ficheros en inglés** (`items,en,1154`…) aunque existen los `*_es_*`. Decisión del usuario: se convierte el `<familia>_es_<v>.swf` más alto que exista y, si no hay, el que pide el fichero (`resolveLangSwf`, `data/lang.ts`). Cambia la regla del test `parseVersions`: ya acepta entradas de otro idioma.
- **`lang_es_1147.swf` escribe constantes con `String(…)` y `Number(…)`** (`ToString` 0x4B y `ToNumber` 0x4A): el evaluador AVM1 ya las convierte (`avm1/eval.ts`).
- **Mapas nuevos sin campos opcionales:** 3.374 mapas del pack (ids 20600 a 20698, 22000 a 23532, 31368 a 31432 y 32000 a 32011) solo traen `id`, `width`, `height`, `backgroundNum` y `mapData`. Como en el Flash (`undefined`), `bOutdoor` ausente es `false` y `ambianceId`, `musicId` y `capabilities` ausentes son 0 (`data/maps-worker.ts`); el juego usa de todos modos los del `GDM` del servidor.
- **Nombre de clase en `G[id].sn`**, no en `G[id].n` como decía el sprint 15 (`ln` es el título largo); `screens/classes.ts` lee `sn`.
- **Contenido de Demonis solo en francés** (resuelto el 21-oct-2026 por decisión del usuario): el lang francés trae más que el español y el inglés (hechizos fr 2.388 / es 1.927 / en 1.851, efectos 594 / 367 / 367…). `data-lang` copia en francés al español las claves que faltan (`fillMissing`; 14.187 claves en 15 familias) y la traducción con Haiku es la T8 del sprint 32. Los recuentos de referencia de `verify` 9.7 se actualizaron el 21-oct-2026 al pack 1.8.102 con el español completado (`verify/data.ts`); 9.7 en verde.
- **35 avisos de tiles nuevos** (resuelto el 21-oct-2026): revisados uno a uno con FFDec. Los 19 de origen fuera del lienzo son decorados de Frigost cuyo dibujo coincide con el del SWF y queda desplazado de la celda; los 16 «arakne vacío» también salen transparentes en FFDec (formas invisibles). Documentados en `shapes/known-issues.json`; `verify` 9.4 en verde.
- **Pendiente, integrar las carpetas nuevas** (excluidas del censo por decisión del usuario): `clips/gfx/modern-context/` (1.667 SWF de un frame, 742×540), `clips/maps/modern-world/` (120) y `clips/maps/original/` (2). Hay que ver en el cargador AS para qué las usa el cliente (fondos de los mapas modernos, por el nombre) y darles su etapa.
- **Resuelto, decorados de los mapas modernos** (sprint 29, T13; `sprints/reports/sprint-29-t13.md`): el loader solo dibuja con decorado propio los 152 mapas de `DemonisModernTerrain.maps` (no los 1.685 bancos ni los 1.685 mapas del servidor). La etapa `demonis-modern-terrain` lee los bancos `DMR1` y publica una biblioteca por mapa en `demonis/modern-terrain/<id>/`; el renderer la usa cuando `admitModernDecor` es cierto, con primer plano, soles, máscara y encuadre del loader (`packages/world/README.md` §18).
- **Pendiente, decorado de los márgenes de los mapas modernos** (sprint 29, T13): `DemonisModernContext` (bloque 3619 de `loader.swf`) rellena lo que queda fuera de la máscara con los mapas vecinos (`clips/gfx/modern-context/<origen>.swf`, uno por mapa de Dofus 2, colocado en `dx * 742`, `dy * 540` y recortado a 742x540), un fondo de color `background` y su propia máscara a pantalla completa. Sin él, los mapas modernos tienen bandas negras a los lados (encuadre a zoom 0,682). Es la carpeta pendiente de la línea anterior; necesita su etapa y una capa de márgenes en `packages/world`.
- ~~**Pendiente, primer plano de los mapas modernos en modo táctico** (sprint 29, T13): el Flash oculta `demonisModernForeground` y los soles en modo táctico (`MapHandler.tacticMode` sustituido); este cliente no tiene modo táctico todavía.~~ Resuelto en el sprint 34 (T2): `MapRenderer.setTactic` oculta el primer plano y los soles (`packages/world/README.md` §20).
- **Modo táctico, color del fondo** (sprint 34, T2): el fondo 631 no está en las bibliotecas de suelos del retrocliente y se pinta `TACTIC_BACKGROUND_COLOR` (negro); falta comparar con una captura del Flash en modo táctico (oráculo con Proton, `CAPTURAS.md` §4) y, si el Flash enseña otro color, cambiar la constante.

## Sprint 15: revisión final (mejoras opcionales, `s15_final`)

- `ServerSelectScreen`: «Jugar» sin estado de envío (un doble clic manda dos `AX`) y las cartas apagadas o llenas se pueden seleccionar aunque no dejen entrar (el sprint dice «no se puede elegir»).
- `selectServerList` ordena por el nombre del lang («Demonis») y la marca renombra después a «Pippop»: el orden puede no ser alfabético con la marca.
- Creación: `ArrowUp`/`ArrowDown` suman ±5 en la lista plana de 19 clases y no siguen las columnas al pasar de un grupo a otro.
- Retrato de clase femenino: la app pide `demonis/classes/<id>f.webp`; alinear con lo que produzca el pipeline (el sprint dice `<id>.webp`).
- `WindowManager`: un `savePosition` antes de que termine la lectura de `ui.layout` sobrescribe las posiciones guardadas de otras ventanas.
- Login: «servidor caído» se decide por «sin lista de servidores» y no por «antes de `HC`»; un cierre por error entre `HC` y `AH` también se ve como caído.

## Hallazgos del sprint S00 del servidor (14-oct-2026, primer e2e contra servidor real)

- **Ráfaga perdida tras `GD`+`GI`:** el servidor Kotlin responde con el `GDM` completo (4.834
  bytes) seguido de `GM`, `GDF`, `GDK`, `fC0`, `EW`, `GDD` en el mismo envío; el bot solo ve el
  `GDM` corto y `fC0` y espera `GDK` 30 s. Reproducido con socket crudo (llega todo): es del
  cliente, probablemente el framing al recibir un paquete largo
  (`packages/net-node/src/nodeTcpTransport.ts`, `packages/protocol/src/framing.ts`). Rompe 4 de
  los 5 e2e del sprint 04 y el del sprint 11. Ver `../../server/sprints/reports/sprint-S00.md`.
- **`AlEf` no llega con contraseña incorrecta:** es del servidor (cierre inmediato tras el
  envío). Documentado en `docs/server-issues.md`; lo arregla la auditoría S02. Hasta entonces los
  tests `wrong password ends with AlEf` (sprints 03 y 04) fallan con enlace cerrado.


## Hallazgos de la investigación del `AXEd` en la suite del servidor (16-oct-2026)

- ~~**Cada objeto se reescribe dos veces por arranque.**~~ Arreglado el 17-oct-2026 (ver
  `docs/devlog/2026-10-17.md`). Tres causas en `GameObject`: el constructor de carga llamaba a
  `parseStringToStats(..., true)` (un `UPDATE` por objeto; también en el Java, cambio deliberado) y
  asignaba `stats` y `mimibiote` a través de setters que marcan el objeto (fallo de la conversión: en
  el Java eran campos). Arranque con 102 `UPDATE` en vez de ~450.000 y primer guardado de 1 s en vez
  de 50 s.
- **Parada ordenada del game sin causa conocida:** en la primera suite del cierre de S05b el game
  envió `SS0` a las 20:36:05 UTC, guardó y se reinició en mitad de la suite. Su log se perdió al
  recrear el contenedor de cobertura. Desde ahora `run_all_demonis.sh` guarda el log del game en
  `server/build/smoke-logs/`; si vuelve a pasar, buscar `Start closing server : <motivo>` (una
  parada interna); si no está, fue una señal desde fuera (`docker stop`/`restart` o un `kill`), que solo deja el guardado en el log.

## Contrato del cliente con el game 1.8.102 (sprint S07 del servidor, 17-oct-2026)

- **`YSS1` antes de `GC`:** desde la 1.8.102 el game rechaza la entrada al juego (`GC`) si el cliente
  no anunció antes `YSS1` (casilla dedicada de piedra de alma, posición 17). El cliente de upstream lo
  envía; el cliente TS tiene que enviarlo tras la selección de personaje (`AS`) y mostrar la casilla 17.
  Los smokes del servidor ya lo hacen (`server/tools/smoke/dofus_proto.py`). **Envío hecho** el
  17-oct-2026 (`out.game.soulStoneSlot`, `autoReplies`); falta mostrar la casilla 17 (sprint 21).
- **`map-parity.e2e.ts` (sprint 10):** necesita `assets-out/maps/` (salida del pipeline), que no existe
  en la máquina Linux. Además, la muestra incluye mapas nuevos de la 1.8.102 cuya `date` es un nombre
  (`14000`: "Serre du Royalmouth - Salle finale") o fechas de 2026 (`21000`, `20600`): comprobar al
  regenerar si el pipeline los tiene.
- **Paquetes nuevos del game:** `YRC1|<modo de color>|<activo>` al entrar (bouclier runique),
  `~RUI1:...` como séptimo campo opcional de los objetos del bouclier, `~82~1~RSV2:<n>` en el `GM` del
  escudo, y las peticiones del cliente `YPV|` (previsualización de combate), `YCF|` (fabricación desde el
  banco) y `YMP|` (precarga de mapa).

- **Sprint 14 T4: criterios de skill con datos de casa y oficio.** RESUELTO en el sprint 24 (revisión final): `selectCurrentJobSkills` sale de `state.jobs` (`JS`) y de `SK[id].j` frente a los oficios aprendidos (sin herramienta, como `DemonisJobs.TOOLLESS`); `owner`, `forSale` y `novice` salen de `world.houses` (`hP`/`hL+`, con `houses.H.d` para la puerta) y `world.park` (`Rp`); `locked` de casa y cofre sigue a `false` y decide el servidor. Puertas, cofres y cercados ya llevan menú.

- **Sprint 14 T5: migrar `WorldPopupMenu` a `ContextMenu.openAt` en el sprint 24.** El menú del mundo
  (`apps/desktop/src/renderer/world/WorldPopupMenu.tsx`) es provisional con la maqueta del sprint (fondo
  `#2b2118`, borde `#8a6d3b`, entradas de 24 px). El `ContextMenu` del sprint 15 ya existe en `@dc/ui`,
  pero es otro diseño (pergamino, Base UI, motivo bajo la entrada en lugar de en `title`, sin cierre por
  cambio de mapa ni teclas del mundo), así que no se usa todavía. Se migra en el sprint 16 y se borran
  `WorldPopupMenu*`, `--c-wpm-*` y `--shadow-wpm` de `tokens.css`.
  **Sprint 16 T6: no migrado.** El menú de actores del sprint 16 ya usa `ContextMenu.openAt`, pero el de
  objetos interactivos sigue con `WorldPopupMenu`: migrarlo cambia las capturas aprobadas de
  `move-menu-zaap` y `move-menu-disabled` (sprint 14) y el motivo pasa de `title` a texto bajo la entrada.
  Decidido (orquestador, 22-oct-2026, `docs/decisions.md`): se migra en el sprint 24, que amplía ese menú
  con casas, cofres y cercados y rehace sus capturas.
- **Sprint 14 T5: reloj de capturas del movimiento.** `DC_TEST_CLOCK` (main) y `window.__dcWorldAdvance`
  (renderer) congelan el reloj de la sesión en modo réplica para las capturas de `visual/move.spec.ts`.
  Si algún día hay un reloj falso inyectable en el renderer (Héroes, sprint 19), sustituirlo.
- **Sprint 14 T5: escenario de salida de mapa.** `fixtures/scenarios/move-showcase.jsonl` trae la salida
  (`GA;2` y mapa 4) 300 s después de empezar para que las capturas no la vean; con
  `--replay-speed=1000` se ve entera. Su generador fue un script de usar y tirar sobre
  `actors-showcase.jsonl` y `tools/bot/scripts/make-map-scenario.ts` (mapa 4, fondo 71 provisional).


- **Sprint 16 T3: entradas de PNJ del menú contextual.** `buildActorMenu` deja todas las entradas de PNJ
  (Hablar y las acciones de `N.d[plantilla].a`) deshabilitadas con «Disponible en el sprint 22», igual que
  Intercambiar, Desafiar (sprint 18) y Ver ficha, Sentarse y Emotes (sprint 23): ninguna de esas intenciones
  existe en `Intent`. Al añadirlas, cambiar la entrada correspondiente en `selectors/actorMenu.ts` para que
  lleve su `intent` (`DC<idActor>` para Hablar) cuando `availableIntents` la contenga.
- **Sprint 16 T3: `GTM` y `FightState.self`.** `selectDisplayedHp` y `selectApMp` leen `state.fight.self`
  (`{ hp, hpMax, ap, mp }`) en pelea; aún no hay parser de `GTM`, así que el test cubre esa rama con un estado
  construido. El sprint 17 debe rellenar `fight.self` desde `GTM`. **Sprint 17 T1:** `self` desaparece; el HUD
  lee `selectPlayedFighter` y T5 rellena `fight.fighters` desde `GM` y `GTM` (`docs/fight.md` §8).
- **Sprint 16 T3: `SLA` y `SLo-` sin parser.** `SL` también es prefijo de `SLA<id>,<hechizo>,<celda>,<enfriamiento>`
  (enfriamientos en pelea, `SocketManager.java:3011,3028`) y de `SLo-` (`Player.java:2155`); hoy salen como
  `malformed` por el despacho de prefijo más largo. Registrar `SLA` y `SLo` en el sprint 17. **Sprint 17 T1:**
  tipos `spell.launchedCooldown` y `spell.option` en `packets/control.ts`; los registra T2 y T5 aplica `SLA`.
  **Sprint 17 T2: hecho** (`SLA` y `SLo` registrados en `CONTROL_ENTRIES`).

## Sprint 16, T1 (chat: protocolo y estado)

- **Filtros del chat sin oráculo.** La tabla «grupo de filtro a letras de `cC`» queda la del sprint (inferida) porque el cliente Flash no estaba disponible: no hay `fixtures/golden/chat/filters.jsonl`. Confirmarla con el oráculo (pasos 1 y 2 de T1) antes de que T4 mande `cC` desde las casillas.
- **`Im` en francés.** T2 ya genera las líneas `Im` (`resolveInfo`, con `selectChatLines(state, lang)`), pero muchas claves `INFOS_`/`ERROR_` del lang `es` están en francés hasta que haya traducción (no traducir a mano).
- **`cMK` general sin datos de objetos.** El servidor descarta `datosObjetos` en `*` (ver `docs/server-issues.md`); el e2e del sprint 16 (T6) debe enlazar el objeto por privado.
- **Partes con lang (T2).** El reducer no tiene el lang: guarda `text`, `itemsData` e `info` crudos en la línea y unas `parts` provisionales (sin nombre de objeto ni texto `Im` real). La vista debe usar `selectChatLines(state, lang)`, nunca `line.parts` directamente. `cs` conserva `<b>`, `<i>` y `<u>` como `bold`/`italic`/`underline` de la parte `text`.
- (Resuelto en la revisión final del sprint 32) **Snapshot `bot-enter.golden` desfasado.** Regenerado con `-u` al grabar los goldens de login con el bot.

## Sprint 16, T5 (chat: vista)

- **Pegamento del chat (T6).** `ChatPanel` es presentacional: `apps/desktop` debe pasarle `selectChatLines(state, lang)`, `state.chat.channels`, `onSay` (intención `say`), `onSetChannel` (`setChannel`), `onPosition` (bandera del minimapa), `onInviteToParty` (`partyInvite`) y `itemType` (tipo del lang). Guardar en `ui.*` el ajuste local de hora `[hh:mm]` (`showTime`, apagado) y el aviso del canal general ya mostrado (`generalWarned`/`onGeneralWarned`); hoy el aviso se recuerda solo mientras el panel está montado.
- **`chatInsertItem`.** Los paneles con objetos (inventario, sprint 21) deben llamar a `chatInsertItem(sessionId, item)` con `Mayús+clic`; hoy solo lo hace `ItemLink`.
- **Canal `/q` (admin) y `/t` (equipo).** La entrada admite ambos por comando, pero el menú de canales omite `/t` (como la maqueta) y `/q` hasta que se sepa si el personaje es GM.
- **Hora de las líneas.** `ChatLine.at` usa el reloj de la sesión; `showTime` lo formatea con `Date` local, a revisar cuando el reloj de sesión sea el del sistema.
- **Filtros del chat.** La tabla grupo a letras (`hud/Chat/groups.ts`) es la inferida del sprint; ver «Sprint 16, T1». El grupo privado envía `cC` para `p`, `$` y `#`.
- **Capturas del chat sobre el mundo.** Las historias usan un fondo liso, no `mundo.webp`: el desenfoque y la transparencia sobre el mapa real se verán en la captura de `apps/desktop` (T6).

- **Sprint 16 T6: iconos de la barra de accesos rápidos.** `ActiveBanner` pasa `icon: null` a `QuickBar` (se ven
  las iniciales del hechizo y del objeto): `assets-out/` no exporta iconos de hechizo (solo `spellicons/up` y
  `back`) y los de objeto van en atlas `items/<grupo>-64.webp` sin cargador en `@dc/ui`. Hace falta una pieza
  de `@dc/assets-runtime` que resuelva icono de hechizo y de objeto a URL o recorte de atlas (sprints 21 y 18).
- **Sprint 16 T6: captura de pelea sobre el mundo real.** `hud.spec.ts` no tiene captura en combate: el reducer
  no puebla `state.fight` hasta el sprint 18, así que el modo réplica no puede simularla. El estado del banner
  en pelea queda cubierto por el catálogo de `@dc/ui`; en el sprint 18 se añade a `hud.spec.ts` con un
  escenario con `GJK`, `GTS` y `GTM`.
- **Sprint 16 T6: `ITEM` deja un pan en el inventario de `dctest1`.** El e2e `sprint16` y
  `record-hud-scenario.ts` crean un pan de Amakna con la consola de MJ (`ITEM 468 1 <nombre>`; el servidor lo
  apila con el anterior). Sin comando de borrado y sin intención de `OD` (sprint 21), no se retira; no afecta a
  otros tests. Retirarlo cuando exista la intención de borrar objetos.
- **Sprint 16 T6: el reducer aún no guarda el inventario.** El e2e lee el pan de `OAKO` y `OQ` del log porque
  `state.inventory.items` sigue vacío hasta el sprint 21; `ActiveBanner` ya suma las cantidades de ese mapa
  para el tooltip de los accesos de objeto.

## Sprint 17, T1 (contrato de pelea)

- **`path-parity` en pelea.** `tools/bot/scripts/path-parity.ts` sigue ignorando los movimientos en pelea
  (informe del sprint 11). Con `fight.fighters` (PM y ocupación) ya se pueden reconstruir; medirlos cuando
  haga falta comparar caminos de pelea con el servidor.
- **Caducidad de `FightState.effects` (`GIE`).** Sin regla en el sprint 17; la fija el sprint 18, que los
  muestra (`docs/fight.md` §12, pregunta 2).

## Sprint 17, T7 (escenarios y e2e de pelea)

- **Reincorporación (`GJK` estado 3): `GM` en formato de pelea antes del `GJK3`.** El golden `fight/rejoin.jsonl`
  (salió de la pelea que deja abierta el NPE del duelo, reconectando a `dctest2`) trae un primer `GM` en formato
  de pelea antes del `GJK3`, con la sesión aún fuera de pelea: `parseServer` lo da `malformed`
  (`KNOWN_MALFORMED` en `test/golden/harness.ts`); el `GM` repetido tras el `GJK3` sí se parsea y deja el estado
  correcto (test `scenario fight-rejoin`). Valorar si la sesión debe reintentar un `GM` malformado con
  `fighting: true` (T5/T6) o si basta el segundo `GM`. Además `GTS<id>|1662832157` trae un segundo campo enorme
  (probablemente un `long` mal restado en el servidor): `turn.durationMs` queda en 1662832157. **Resuelto en la
  UI (revisión final del sprint 18):** `selectTurnDurationMs` la acota a 60000 ms para la línea de turnos y los
  controles; el estado sigue guardando el valor crudo.
- **Reincorporación de un luchador conectado de verdad.** El golden salió de una pelea sin jugadores conectados;
  repetirlo con un duelo sano cuando el servidor lo permita (mismo comando que el duelo).

## Sprint 18, T6 (iconos de botín)

- **Iconos de objeto en el resultado de pelea.** `FightResultHost` no pasa `itemIcon`, así que el botín sale con
  «?». `assets-out/items/` guarda atlas por gfx (`<n>-64.webp` más su `.json` de frames) y ningún código del
  renderer resuelve todavía un icono de objeto a partir del `templateId` (lang `items` para el gfx y recorte
  del atlas). Resolverlo es trabajo del sprint 21 (inventario); después, cablear `itemIcon` en
  `FightResultHost`.

## Sprint 18, T4 (render de la pelea en el mundo)

- **Máscaras de los efectos procedurales.** `SpellFxPlayer` no pinta las hojas de máscara (`VisibleClip.mask`) y
  dibuja sin recortar las que llevan `masks` (aviso una vez por gfx). Recortar con máscaras de Pixi por grupo si
  la revisión visual o las capturas del Flash lo piden.
- **Clips extra con sus assets.** `extraClip` (`critical`, `turn`) y `bubble` se dibujan con gráficos sustitutos
  (estrella, anillo y recuadro); cambiarlos por `highlight.swf` y el aviso de crítico del Flash cuando haya assets
  y capturas (`docs/fight-ui.md` §12, pregunta 1).
- **Color del elemento en el efecto genérico.** `FxCommand` no trae el elemento del hechizo, así que el destello
  de un efecto sin asset es siempre blanco; añadir el elemento al comando (T2) si se quiere el color.
- **Duración real de `casterAnim`.** La animación pasajera vuelve al reposo a `max(blockMs, 1000)` ms, no al
  acabar su línea de tiempo; leer la duración del símbolo en `ActorView` si se nota un corte.
- **Horneado de 20 y 21.** El horneado no separa el hijo `rotate`: se gira la raíz entera con el ángulo. Los
  efectos de 20/21 con programa (la mayoría) no lo necesitan.

## Sprint 18, merge de T5 (UI de combate)

- **Centrar la cámara al pulsar un luchador en la línea de turnos.** `TurnTimeline.onSelect` no se conecta:
  `WorldView` no tiene API para centrar la cámara en una celda o actor (solo `setZoom`; el paneo es interno a
  `Camera.panBy`). Hace falta un método nuevo en C7 (por ejemplo `centerOn(cell)`, que con zoom 1 no mueve nada
  porque el mapa entra entero) y conectarlo en `ActiveFightHud` con la celda de `selectTimeline`.

## Sprint 18, revisión final

- **Parpadeo rojo de la casilla rechazada (`GICe`).** El Flash suena y hace parpadear en rojo 300 ms la casilla
  de colocación rechazada; hoy solo queda la línea de chat «No puedes colocarte ahí» (`fight/reducer.ts`). Hace
  falta recordar en la app la última celda pedida con `fightPlace` y llamar a `flashCells` de la vista al ver la
  línea (o un evento de pelea nuevo).
- **Nombre del punto de guardado en la derrota.** La ventana de derrota dice «Pierdes N puntos de energía y
  vuelves a tu punto de guardado» con la cifra de `Im034`, pero no el nombre del sitio («(Astrub)» en la maqueta
  v10): el servidor no lo manda en la pelea y la acción de fin de pelea (`setNeededEndFightAction`,
  `Fight.java:5202`) llega después.
- **NPE intermitente al aceptar un duelo.** Documentado en `docs/server-issues.md`; el e2e de T7 lo sufre 3 de 8
  veces. Pendiente de permiso para tocar el servidor.

## Sprint 18, e2e

- **Preparación intermitente de `sprint18-fight`.** 1 de 4 ejecuciones (22-oct) falló antes del desafío: el bot
  (`dctest2`) esperó 10 s en `waitForState` a ver a los personajes en sus celdas del mapa 10000 justo después del
  `resetCharacter` de la ejecución anterior. Subir esa espera o esperar a que el login suelte las cuentas antes
  de colocar.

## Sprint 20 (Héroes II)

- ~~Resolutor de iconos de objeto en `@dc/assets-runtime`~~ Hecho en el sprint 21 (`createItemIconLibrary`, también en la pestaña Inventarios).
- ~~`OM` de equipar no tiene efecto en el servidor~~ Arreglado el 23-oct-2026 (`GameClient.kt:1505`, `run { }`).
- Paginación de 42 en 42 de la pestaña Inventarios sin test ni captura.
- Mejoras opcionales de la revisión final: límite local de 8 héroes en el planificador; `fight-start` comparando `fightKey`; `uncertain` del planificador cuando falta el `TeamClient` sin haber enviado nada.

## Sprint 21 (personaje)

- Umbral de capturas más bajo para los paneles del personaje: el 1 % no detectó el color de los iconos ni la columna XP.
- `OS+<id>|` con solo dos campos haría fallar el parser de `item.setBonus`.
- Dos errores de inventario idénticos seguidos: el segundo no se vuelve a mostrar (`lastError` no cambia).
- Barra de hechizos del HUD con letras en vez de iconos (sprint 16): usar el atlas `spellicons`.
- Oficios: decidir si se ocultan los 33 oficios de nivel 1 sin XP que el servidor da a todo personaje.
- Bonus de panoplia sin interpretar en el inventario (`setBonuses` guarda texto).
- Diálogo con PNJ (sprint 22, T6): las etiquetas «Fin», «Oficio», «Boda» y coste de la maqueta v11 salen de `npc_reponses_actions`, que ni el `DQ` ni el lang traen; `NpcDialog` ya acepta `tag` y `kind` por respuesta, pero hoy se pintan sin etiqueta. Hace falta que el servidor las mande o un volcado de esa tabla en el pipeline.
- Diálogo con PNJ (sprint 22, T6): el retrato usa `artworks/big/<gfx del actor>.webp`; el `customArtwork` del `GM` (campo 13) no se consulta. Si falta el fichero se muestra la inicial del nombre.
- Captura `sprint22-dialog.png`: el bocadillo sobre la cabeza del PNJ queda tapado por el chat en este escenario; sustituir por el golden `fixtures/golden/dialog/` cuando esté en main.

## Sprint 22 (intercambio, T3)

- `EL` de los tipos 4 (tienda de jugador), 6, 8 (recaudador) y 15 (montura) se guarda en `ExchangeState.rawList` sin interpretar; los rellenan los sprints que abran esas ventanas.
- `EsK` no trae rareza: los objetos del banco que llegan por `EsKO+` salen con rareza 0 aunque el `EL` inicial la trajera (100); si la UI la necesita, conservar la del `EL` por guid.
- `buy` no comprueba kamas (el precio sale de la plantilla del lang, no del `EL`); sin kamas suficientes el servidor no responde nada, y la UI de T7 debe comprobar el precio.

## Sprint 22 (PNJ, tiendas, intercambio y banco)

- La etapa `pnpm pipeline item-prices` (precios `prix` del servidor) no está en `pipeline all`: añadirla o documentarla en el arranque de cada checkout.
- Goldens reales del `EmKO+` de 4 campos (retirada parcial vista por el otro) y del `EV` sobre una petición pendiente.
- Tienda: foco inicial en la pestaña y alto de los botones frente a la maqueta; borrar el aviso `EBE`/`ESE` al cambiar de pestaña o cantidad.
- Captura de intercambio: cortar el escenario por tiempo como las otras tres.

## Sprint 23: chat avanzado (T4)

- Conectar `isAligned` a la alineación definitiva si T1 aporta otra fuente: hoy usa `stats.alignment.id !== 0`.

## Sprint 23: chat avanzado (T10)

- Chat redimensionable (420x220 hasta 640x400 en el texto de T10): no se hace, manda la maqueta v8 (390x320 fijo). Pedir al usuario si quiere el asa de tamaño.
- Filtros por grupo de color y casillas del engranaje hacen lo mismo con `toggleChannel`; revisar si el engranaje debe sustituir a las casillas de color cuando haya captura del Flash.
- Capturas del estado antiflood (entrada bloqueada con cuenta atrás): solo cubierto por test de componente, no hay captura porque el reloj de la réplica va congelado.
- Tooltip de objeto del sprint 21 en los enlaces `[objeto]` del chat: sigue el globo del sprint 16 (`ItemLink`); unificarlo con el tooltip de inventario.
- Pestañas Grupo, Gremio, Comercio y Reclutamiento no filtran por canal activo: aparecen siempre aunque el canal esté apagado.

## Sprint 23: gremio (T5)

- `guild.collectorEvent` (`gT`) se parsea pero el reducer lo ignora: T9 pide `gIT` de nuevo para refrescar recaudadores. Reducirlo si hace falta la alerta de ataque inmediata.
- `gIF`, `gIH`, `gITM`, `gITp`, `gITP` con datos y `gJEo`, `gCEae` están parseados por el Java sin captura (ver informe de T1); contrastar si el usuario autoriza insertar datos por SQL.
- Tras `gP` o `gJK` la lista `members` queda obsoleta (el servidor no manda `gIM-`); la UI de T9 debe pedir `gIM` otra vez.
- Emisores `out.guild.boost`/`boostSpell`/`placeCollector` existen sin intención: añadirlos cuando T9 muestre capital o recaudadores.

## Sprint 23: T6

- `parseChatLinks` queda sin consumidor: `ChatLog` pinta `[x,y]` con `splitMessage`; los nombres de jugador clicables esperan a T10/T11 (la UI debe pasar los nombres conocidos: grupo, amigos, gremio y actores del mapa).

## Sprint 23: gremio (T9)

- Recaudadores: sin botón «Defender» ni kamas, pods y XP (la maqueta los pinta; `gIT` solo trae estado, coordenadas y quién lo puso). Falta una intención de defensa (`gITP`/`GA`) y el nombre del recaudador (`nameId1`/`nameId2`); hasta entonces se muestra «Recaudador N».
- Sin pestañas Casas ni Cercados (la maqueta v13 no las tiene): `gIH`/`gIF` se parsean pero la UI no los pide. Añadir si el usuario las quiere.
- Sin invitar al gremio desde la ventana (la maqueta no tiene campo): lo cubre el menú de jugador de T6 con `inviteToGuild`. Mejoras (`gIB`, capital) y panel de creación (`gn`) sin UI.
- Rangos y derechos: el servidor guarda los derechos por miembro (`gP`), no por rango; la pestaña edita los del miembro elegido. Cambiar el rango o el % de XP de un miembro no tiene control todavía (la intención `setMemberProfile` ya los acepta).
- Emblema: círculo con iniciales y colores del emblema hasta que el pipeline exporte `clips/emblems/` (decisión 3 del sprint).
- `guild.collectorEvent` (`gT`) sigue sin reducirse: el panel solo refresca recaudadores al abrir la pestaña.

## Sprint 23: serie e2e completa

- RESUELTO (sprint 62, 20-nov-2026): los 26 ficheros seguidos pasan (60 de 60) tras los arreglos de la T5 del 62 (estado de la base, reintento de `enterWorld` al cierre sin código, margen de 10 ms en `sprint19` y plazo propio de `sprint21`). Nota antigua: `pnpm test:e2e` sin filtro (los 16 ficheros seguidos) deja 5 fallos que pasan sueltos (`sprint17-fight`, `sprint20-fight`, `sprint20-quest`, `sprint20-transfer`, `sprint22-exchange`): tras un `restoreWorld` la huella `objects` sigue distinta porque aparecen filas nuevas en `world.entity.objects` (posición -1) creadas por el game después de la foto. No es la parte social del sprint 23. Revisar qué crea esos objetos al arrancar o al entrar y si la huella debe ignorarlos.
- El filtro del criterio de aceptación `pnpm test:e2e -- sprint23` no filtra (el `--` llega a vitest como separador); usar `pnpm test:e2e sprint23`.

## Sprint 23: mejoras opcionales de las revisiones

- Grupo: no pedir `PW` (`locateParty`) durante un combate; test de que `PartyHost` no lo pide con menos de 2 miembros.
- Chat: no contar como no leídos mis propios mensajes que vuelven como `cMK` en las pestañas de canal; no marcar leída la pestaña con el panel plegado.
- Menú de jugador: ofrecer «Invitar al gremio» solo cuando `guild.members` esté cargado (hoy el servidor contesta `gJEa` si ya es miembro).
- `sanitizeServerHtml` devuelve los saltos como `\n`; unificar con el `{br:true}` que describe el sprint en `CONTRACTS.md`.
- Falta `fixtures/scenarios/sprint23-social.jsonl`: las capturas montan su escenario en memoria, como en el 22.

## Sprint 24: sistemas del mundo

- Etiqueta de dueño sobre la puerta (`HouseTag`, pregunta 4): el componente existe pero no se monta, porque el protocolo no da la celda de la puerta (`hP` solo trae el id de la casa). Hace falta sacar las puertas de los datos del mapa (objeto interactivo con skill 84) y engancharlo al ratón del renderer.
- Retrato de la montura (pregunta 3): `RaceSwatch` pinta los colores de la raza; falta hornear el sprite 7002 con las zonas `c_peau`, `c_ray` y `c_patte` separadas para teñirlo como en la maqueta.
- Montura: «Bonus al montarla» usa el texto largo del lang (`+5 a la vitalidad`), la maqueta pone «+5 Vitalidad»; hace falta una tabla de nombres cortos de característica.
- Montura: sin botón en el menú del HUD (solo tecla D) y sin «Al establo» en la ventana de montura (se hace desde el cercado).
- Cercado: el certificado no muestra nivel ni sexo de la montura (el cliente no parsea esos efectos del objeto); la cabecera dice «Cercado de otro jugador» porque `Rp` solo trae el id del dueño.
- Taller: `ItemSlot` no pinta la cantidad 1, que la maqueta sí muestra; el estado «Esta combinación no es una receta» es casi inalcanzable porque «Fabricar» exige receta detectada.
- Sin captura real (implementado según el Java): `EcEF`, `Ea4`, `Ee~` (crías), errores de `Er*`/`Ef*`, compra de cercado con éxito y `Rs`, `Im183` del zaapi.
- Biome: aviso `noDescendingSpecificity` nuevo en `CraftWindow.module.css`, de la misma clase que los ya existentes en otras hojas.
- Mapa del mundo (T12): «Ir a» se reserva para el Autopilot (el bloque actual se llama «Buscar coordenadas» y solo mueve la vista, decisión del usuario del 23-oct-2026); el doble clic solo deja la bandera del minimapa; el Autopilot (`YAP`/`YAC`, antes citado en el sprint 16) no existe aún y queda para el sprint 29 (T8, `autopilotTo`).
- Mapa del mundo (T12): la capa «Misiones en curso» va vacía porque el estado no guarda misiones hasta el sprint 29; `selectWorldMapView` ya devuelve `quests` para cuando existan.
- Mapa del mundo (T12): las tintas de zona se reparten por tamaño, no igual que la maqueta (que seguía el orden del fichero de lang); la aprobación visual del usuario queda pendiente.
- `useObject` manda `GA500` justo detrás de `GA001`, antes de que el personaje llegue; con el personaje lejos, el servidor a veces ignora la skill (visto en el zaapi del e2e, que por eso se coloca junto al objeto). Valorar esperar al fin del camino.
- Taller: un `EMO+` mandado justo al abrir (`ECK3`) a veces no tiene respuesta; el e2e espera 600 ms tras abrir.
- HDV (sprint 25): HDV automático y su panel de administrador (`YHM` origen 1 sale en «Estadísticas», pero no hay pantalla para configurarlo).
- HDV (sprint 25): tienda de Rachet & B(l)ank y vendedores de piedras (otras tiendas de PNJ con el mismo diseño moderno).
- HDV (sprint 25): mercaderes y tienda de jugador (`ER4`, `ER6`).
- HDV (sprint 25): «Precio medio» en el formulario del modo venta; todo `EH*` exige el modo compra, así que haría falta cambiar de modo o un `EHP` fuera de él.
- HDV (sprint 25): elegir el lote al retirar una oferta; el servidor retira la primera oferta de la línea (`EMO-<idOferta>`).
- Forjamagia (sprint 26, T6): el atajo `MERGE_RUNE` («Fusionar una vez») no queda registrado porque aún no hay sistema de acciones de atajos; `Enter` con el foco en la ventana del taller ya fusiona una vez. El sprint 30 debe registrar `mergeRune` (sin tecla por defecto) y llamar a la misma acción (`fmAttempt`).
- Forjamagia (sprint 26, pregunta 3): si el servidor manda en `runes` un `effect` o un `bonus` distinto del de `game-core/src/fm/runeTable.ts`, la rejilla y la selección usan el del servidor, pero las celdas Runa/Pa/Ra siguen la tabla estática y no se registra ningún aviso. Falta comparar y avisar (y que las celdas sigan al servidor).
- Forjamagia (sprint 26, revisión final): mejoras opcionales. Un `refused` reenviado con un `seq` viejo que llegue con otro intento en vuelo se toma como respuesta de ese intento (solo pasa si un reenvío a 5 s se cruza con un intento manual); al cambiar de héroe durante un cierre del taller, `fmClosing` se olvida y la vuelta a esa sesión podría mandar un `YFM|S` de más antes del `EV`.
- Menú «+» (sprint 27, T8): la fila «Comandos» queda deshabilitada con «Pendiente (backlog)». Faltan los paneles de comandos General y Multi de Demonis (iconos ya convertidos en `assets-out/demonis/commands/general/` y `multi/`, botones `general.webp` y `multi.webp`).
- Enciclopedia (sprint 27, revisión final): `sources.json` guarda como 0 la tasa vacía del XML (`buildSources`, `rate ?? 0`), así que «Lo sueltan» enseña «0 %» donde la ficha del monstruo enseña «-» (8 de 21 202 entradas). Conservar `null` en el pipeline y mostrarlo con `fmtRate`.
- Logros (sprint 27, revisión final): los iconos de categoría a 24 px (`category-icons/<slug>.webp`, cuadros naranjas de 128) son distintos por fila pero se distinguen mal entre sí; valorar las siluetas planas `categories/<n>-icon.webp` o un tamaño mayor cuando el usuario revise las capturas.
- Logros (sprint 27, revisión final): «Recuperar todo» con más ids de los que caben en un comando manda varios `lot` y el cofre solo enseña el resumen del último `ZHA|R`; sumar los resúmenes de la tanda.
- Logros (sprint 27, revisión final): sin test de integración de `createSession` con la cola de comandos (del efecto `command` a la línea `BM*|`); hoy hay unitarios de la cola y de las intenciones, más el e2e.
- Capturas Playwright (sprint 27, revisión final): fallan igual en `ea625dfe` (antes del sprint) `hud.spec` (3: banner y chat, barra rápida vacía, menú contextual), `fightHud.spec` (3), `heroes.spec` «compositions section» y `world-host.spec` (4, tamaño de ventana bajo Xvfb). Revisar por qué cambió el chat y regenerarlas.
- Conjuntos rápidos (sprint 28, revisión final): un acceso de conjunto en la barra queda pendiente 3 s con el temporizador propio de `QuickBar` aunque el `cs` «ha sido equipado» llegue antes; liberarlo con `inventory.quickSetPending` del núcleo.
- Doble clase (sprint 28, revisión final): `DualClassHost` pasa `fighting` también durante un intercambio y la ventana dice «No disponible en combate»; dar un texto propio para el intercambio.
- Grimorio (sprint 28, revisión final): `upgradeSpellIntent` no rechaza en local un hechizo moderno (sube solo, `ModernSpellProgressionPolicy.canSpendSpellPoints`); el grimorio ya no ofrece el botón y el servidor lo rechaza igual.
- Capturas Playwright (sprint 28, revisión final): `world-perf` falla con la máquina cargada (fps frente al de la app vacía medido en otro momento); repetido solo pasa. Valorar medir los dos en la misma ventana de tiempo.
- SmartLoot (sprint 29, T12): ningún e2e de combate (17, 20) recoge el botín (el plan del 20 usa `loot: false`), así que no hay comprobación de que un drop de un monstruo con SmartLoot aparece en el resultado (`GE`). Hace falta un e2e de combate con un monstruo con drop SmartLoot conocido (`SPAWN`) que lea el `GE` y compare con el bestiario del sprint 27.
- Barras de borde en mapas modernos (sprint 29, revisión final): un sol del loader (`suns`) cuya celda no viene en el `YEM` de su borde no recibe el clic (la franja sí). Valorar asignar cada sol al borde más cercano.
- Autopilot (sprint 29, revisión final): la parada por `cs` depende de una lista de palabras clave (`AUTOPILOT_STOP_RULES`); en el Kotlin todo aviso «Autopilot :» (sin «activo») cierra la ruta (`AutopilotManager.removeSession`). Valorar parar con cualquier «Autopilot :» y dejar las palabras clave solo para «Navegación :».
- Gladiatrool (sprint 29, revisión final): `YEQ` (y `GD`/`GI`) salen como respuesta automática aunque la puerta esté cerrada; con una confirmación pendiente real el servidor los contesta con `BN`. Inofensivo hoy (el `BN` no se toma por inesperado con la espera abierta), pero `YEQ` podría retenerse como los envíos de los temporizadores.
- Mapa del mundo (sprint 29, revisión final): la capa «Misiones en curso» sigue vacía; ya hay diario (`state.quests`) y coordenadas de objetivos en `questView`, así que se puede rellenar.
- Gladiatrool (sprint 29, revisión de T6): `arg` con caracteres de control no se rechaza en local; `onGladiaTimer` repite `"gladia-view"` y `300` en vez de las constantes; la cola retenida de la puerta no tiene tope.

## Sprint 30, T6a: opciones ocultas (`HIDDEN_SETTINGS` en `packages/ui/src/settings/uiSchema.ts`)

El ajuste existe en `SettingsV1` y se guarda, pero no tiene consumidor en el cliente, así que no se enseña en «Opciones»:

- `display.transparentPlayers` (`OPTION_TRANSPARENCY`): el renderer del mundo no tiene transparencia de jugadores (sprint 13 solo hizo `showAllNames` y `viewAllMonstersInGroup`). Hace falta un `setActorOptions({ transparentPlayers })` en `@dc/world` con alfa sobre los actores `player`.
- `combat.fightAnimations` (`OPTION_FIGHT_ANIMATIONS`): el secuenciador de efectos (`WorldFx`) no distingue una pelea «sin animaciones»; hace falta un modo que salte los movimientos y proyectiles y aplique solo el resultado.
- `combat.hideLevelPopup` (`DemonisHideLevelPopup`): el cliente no tiene ventana de subida de nivel; se activa cuando exista.
- (Resuelto en el sprint 51, H46: filtro hecho; como el Flash, solo con el lang francés, que lo activa, y la fila se oculta porque en español no haría nada) `chat.censorship` (`OPTION_CENSORSHIP_FILTER`): no hay filtro de palabras ofensivas en el chat; hace falta la lista de palabras (lang) y un filtro en `ChatLog`.
- (Resuelto en T6b) La ventana «Opciones» ya tenía las filas de pantalla y combate (T7); T6b solo oculta las de `HIDDEN_SETTINGS`.
- (Resuelto en la revisión final) `general.language`: además del texto de la interfaz (T5/T7) y del idioma del login para conexiones nuevas, los datos del juego (`LangData`) se recargan en caliente (`session/langSwitch.ts`, `Session.setLang`); ver «Sprint 30, revisión final» para lo que queda.
- Los héroes extra (`launcher.ts`) conectan con el idioma `es` por defecto, no con `general.language`.

## Sprint 30, T6b: acciones del registro de atajos sin consumidor

La acción está en el registro y es configurable en la pestaña Atajos, pero ningún manejador la atiende (no se inventa la función):

- `monsterTooltips` (`Z`, mantener) y `hideSprites` (`E`, mantener): el mundo no tiene tooltips de monstruos al mantener ni modo «ocultar sprites». Hace falta un `setActorOptions({ hideSprites })` en `@dc/world` y un tooltip de grupo. El despachador ya entrega `keydown` y `keyup` (`onRelease`).
- (Resuelto en el sprint 51, H33) `chatMinimize` y `chatMaximize` (`NumpadSubtract`, `NumpadAdd`): el chat flotante del sprint 16 no tiene estados minimizado y maximizado.
- (Resuelto en el sprint 51, H33) `whisperHistoryUp` y `whisperHistoryDown` (`Mayús+↑/↓`, `Re Pág`/`Av Pág`): el campo del chat no recorre los destinatarios de privados anteriores. `autocomplete` (`Ctrl+→`): no hay autocompletado de nombres.
- (Resuelto en el sprint 51, H46) `toggleTransparency` (`Mayús+2`): sin transparencia de jugadores en el renderer (ver `display.transparentPlayers`).
- `toggleBuffs`, `toggleTurnIllustration` (resuelto en el sprint 51), `toggleSpriteInfos` (`Mayús+6`, `Mayús+1`, `Mayús+3`) y `toggleFightInfos` (`Ctrl+I`): la UI de pelea del sprint 18 no tiene esos conmutadores (buffs sobre los luchadores, ilustración del turno, información de sprites, panel de información de combate).
- `openConsole` (`Ctrl+Acento grave`): no existe la consola de administración en el cliente (solo el canal `@` del chat).
- `showCell` (sin tecla): resaltar una casilla en pelea no existe.
- `codeNext` y `codePrevious` (`→`, `←`): el teclado de código es secuencial (no tiene cursor entre cifras); `codeClear` sí vacía el visor.

Otras notas de T6b:

- (Resuelto en la revisión final) `passTurn` con `Espacio` alternativo: el atajo arma el pase en `keydown` (`armSpacePass`) y `WorldInput` pasa el turno al soltar sin arrastrar solo si estaba armado, así que quitar o cambiar el alternativo en la pestaña Atajos lo desactiva. El paneo con `Espacio` (sprint 12) sigue fijo, sin acción propia en el registro.
- (Resuelto en la revisión final) `mergeRune` tiene `Enter` por defecto (ampliado; el lang no trae tecla) y solo fusiona con el foco dentro del taller y fuera de un control, como en el sprint 26.
- `Dialog` confirma con `Enter` (`acceptDialog`) salvo con `tone="danger"` (`acceptOnEnter`, revisión final): borrar personaje, abandonar el combate, liberar o castrar una montura, expulsar o dejar el gremio y quitar héroes o equipos solo se confirman con el botón.
- Las acciones de Combate comparten el contexto `world` (el tipo `Context` de `game-core` no tiene `fight`); cada consumidor comprueba la pelea.
- `escape` es fija: la ventana superior se cierra en captura (`useHudEscape`, `WindowManager`), el chat quita el foco con su `Esc` y solo después el despachador, ya sin `Esc` atendida, sale del modo hechizo o arma.

## Sprint 30, revisión final

- Música de combate (pregunta abierta 1 del sprint 30): el cliente mantiene la música del mapa durante la pelea. La regla del Flash, que T8 encontró en el AS2 y no se implementó: al empezar la pelea (`GS`, `Game.onStartToPlay`, `dofus/aks/Game.as:279-283`) suena una música al azar de la lista `m` de la subárea del mapa en el lang `maps` (`AudioEvents.onGameStart`, `dofus/sounds/AudioEvents.as:21-29`; `DofusMap.musics`, `dofus/datacenter/DofusMap.as:37-41`), sin bucle; al terminar (`GameManager.terminateFight`, `dofus/managers/GameManager.as:223-230`) vuelve `Map.musicID`, y durante la pelea construir un mapa no cambia la música. Hace falta que `selectMusic` o el `bridge` del audio sepan de la pelea y de la lista `m` de la subárea.
- Sonido de mensaje de gremio (`OPTION_GUILDMESSAGESOUND`, pregunta abierta 2 del sprint 30): la opción no se ofrece hasta saber qué efecto usa el Flash.
- Recarga del idioma en caliente (revisión final): `LangData` se recarga y llega a las sesiones (`Session.setLang`) y a los hosts, pero los textos ya compuestos en el estado (líneas del chat recibidas, títulos guardados) se quedan en el idioma en que llegaron, y los héroes en marcha no reconectan con el idioma nuevo (solo las conexiones nuevas lo mandan en el login).

## Sprint 31, revisión final

- Importar los assets desde una carpeta o un USB (`--assets-from <dir>`, pregunta 3 del sprint 31): diferida a la espera del usuario. Si se aprueba, con la misma verificación de `sha1` que la descarga y el mismo `commit` atómico del `AssetStore`.
- Fusible `GrantFileProtocolExtraPrivileges`: sigue activado porque el renderer se carga con `loadFile` (módulos ES desde `file://`). Para desactivarlo hay que servir el renderer por un esquema propio privilegiado (como `dca://`) y comprobar el e2e del paquete.
- Descarga de objetos sin tope de tamaño: si `sizes.json` trae el tamaño, `Downloader` podría cortar el cuerpo al pasarlo (hoy lo descarta al verificar el `sha1`, pero un servidor comprometido puede llenar el disco antes).
- `apply()` («Aplicar ahora», sin botón todavía) con una descarga en curso: el `gc` posterior al `commit` borra los objetos ya bajados de la versión en curso, que quedaría pendiente con objetos que faltan (el `commit` del arranque siguiente lo rechaza y se vuelven a bajar). Cuando se añada el botón, que `apply()` espere a que no haya ejecución o que `gc` respete la versión en curso.
- Contraseñas guardadas tras el cambio de `userData` de `@dc/desktop` a `Demonis`: la migración copia `secrets.json`, pero la clave de `safeStorage` del llavero va por nombre de app y puede no descifrarse con el nombre nuevo (se vuelven a pedir). Comprobarlo con un llavero real en Linux, Windows y macOS.

## Sprint 32, T6: rendimiento y resistencia

- Perfilar el cambio de mapa (p95 de 244 a 259 ms; presupuesto de 250 ms): de 100 a 120 ms son la carga y la construcción de la escena; el resto ocurre entre la llegada del `GDM` y el inicio de la escena (mapas 6 y 7411, los mayores). Firmado en `waivers` de `docs/parity/perf-baseline.json`.
- Medir en el PC de referencia del usuario (Windows, GPU real y pantalla real): `pnpm perf -- --update-baseline` allí sustituye la línea base de la Ally. Bajo xvfb los fotogramas salen a 120 Hz fijos y el p95 no distingue una escena pesada de una ligera; la CPU y la carga de escena son lo único útil.
- Referencia del Flash (paso 4): el usuario lanza `tools/bot/scripts/measure-processes.ts` con el Héroes Flash y las 8 cuentas y pega la fila en `docs/parity/performance.md`.
- (Resuelto en T4.3: la ejecución 6 de la resistencia dio `0 unknown, 0 malformed, 0 disconnects`) Los 11 `unknown` que deja la resistencia tras T4.1 y T4.2: `OC|<objeto>` (`GAME_SEND_UPDATE_ITEM`, SocketManager.java:113-118; el registro solo conoce `OCO`) y `Gf<id>|<celda>` (SocketManager.java:1904-1921): implementar o excluir con motivo.
- La planificación de Héroes rechaza agrupar a un héroe «en combate» tras un teletransporte a un mapa con grupo agresivo; la resistencia lo evita jugando la pelea, pero una pelea ajena en pleno «Preparar la selección» deja a ese héroe fuera del plan (sin reintento automático).

## Sprint 32, revisión final

- RESUELTO (28-oct-2026): `pnpm test:golden` en verde. `fixtures/golden/move/flash-oracle.jsonl` tiene 28 `GA001` del cliente Flash en los mapas 10000, 7411 y 6, grabados en la Ally con Proton (`tools/oracle-proxy/CAPTURAS.md`, apartado 4): `exact=28 sameLength=0 mismatches=0`.
- `YMP|` (precarga de mapa de Demonis 1.8.102): el Flash la pide con `YMP|HELLO` y el game contesta `YMP|<seq>|<id>|<mapa>|...` en cada movimiento. No está en el catálogo de `pnpm parity` ni en el cliente; se quitó del golden de movimiento.
- Coherencia de nombres de objeto en las traducciones de T8: la revisión unificó en `tools/pipeline/lang-es-manual.json` los 27 textos donde un objeto traducido por T8 aparecía con su nombre francés o con otro nombre (`Perce-neige`, `Campanilla de Nieve`, `Friswein`, `Ortyde`, `Mysterbe`, `Tamarin Gard`, `Zobie la mousse`, `Pyrute`, `Bar Rikain`). Quedan sin revisar los nombres de monstruos y de PNJ citados en diálogos y misiones (el glosario de T8 solo cubre clases, zonas y nombres propios) y los genéricos como `Chacha` o `Chienchien`, que T8 tradujo como palabras.
- Importador del Héroes Flash, «Combinar»: los conflictos de los atajos nativos importados se resuelven contra los atajos por defecto y los de Héroes importados, no contra los que el usuario ya tenía cambiados en `settings.shortcuts`; un choque así no rompe la carga (`parseSettings` solo corrige las acciones fijas), pero deja dos acciones con la misma tecla hasta que el usuario lo cambie en Opciones.

## Sprint 32: huecos de paridad

Huecos P1 y P2 de la tabla «Huecos» de `docs/parity/review.md` (T3), con su número y gravedad. Copiados por T7 (T4 no lo hizo). Los prefijos `falta` de cada hueco siguen `falta` en `docs/parity/protocol.md` hasta que se implementen o el usuario firme su diferido (pregunta 5 del sprint 32, `docs/flash-retirement.md`, «Para firmar», grupo B).

P1 (molesto, hay alternativa):

- RESUELTO (9-nov-2026, sprint 47; 11-nov-2026, sprint 53: probado contra el Docker con `record-sprint53.ts forget`, que añade la orden `UNLSPELL` a `administration.commands` con el game parado y la borra al acabar; captura `spell/forget`) H04 (P1), SpellForget, `SF`: Olvidar un hechizo en el Dopeul (`Dopeul.java:97`): sin ventana; el personaje queda en `FORGETTING_SPELL` hasta reconectar.
- RESUELTO (9-nov-2026, sprint 47; probado contra el Docker) H11 (P1), CreateGuild, PopupHexa: Crear gremio y su emblema: el estado ya reduce `guild.createOpen`, pero no hay ventana.
- RESUELTO (9-nov-2026, sprint 47; probado contra el Docker) H12 (P1), Gifts, `Ag`, `AG`: Regalos de cuenta en la elección de personaje (`GameClient.java:2049`).
- RESUELTO (9-nov-2026, sprint 47) H15 (P1), MainMenu, AskMainMenu, `HS`: Sin menú de juego para desconectar, cambiar de personaje (`HS`, D §3.20 «Necesario») o salir; solo cerrando la ventana.
- RESUELTO (9-nov-2026, sprint 47; etapa `pnpm pipeline docs`, 112 documentos en español) H16 (P1), DocumentBook, DocumentParchment, DocumentRoadSign, `dCK`, `dV`: Carteles, libros y pistas de caza (`InteractiveObject.java:240-305`) no se abren.
- RESUELTO (11-nov-2026, sprint 52: guiones de `data/tutorials` con la etapa `tutorials`, motor en `game-core/src/tutorial`, `TC` y `TV`; el servidor arranca la ruleta sin acción de inicio, decisión 52-1) H17 (P1), Tutorial, AskGameBegin, `TC`, `TV`: El minijuego del PNJ de pago (respuesta 1273, acción 36) deja al personaje en `IN_TUTORIAL` y ausente hasta reconectar, porque nadie contesta `TV`.
- RESUELTO (9-nov-2026, sprint 47; probado contra el Docker tras arreglar `parseFightInfos` en el servidor) H18 (P1), FightsInfos, `fL`, `fD`: Lista de peleas del mapa y espectar.
- RESUELTO (9-nov-2026, sprint 47; sprint 50: espadas del Flash, `clips/sprites/0.swf` a `8.swf` por `shapes-icons`, con el anillo del color de la pelea; capturas `sprint50-swords` y `sprint50-fights`) H19 (P1), `GA903`, espadas en el mapa: Unirse a la pelea de otro jugador pulsando sus espadas (dibujar `Gc`/`Gt` y mandar `GA903`).
- RESUELTO (9-nov-2026, sprint 47; botones en la colocación) H20 (P1), FightOptionButtons, `fN`, `fP`, `fH`, `fS`, `Go`: Bloquear la pelea, solo grupo, pedir ayuda y espectadores.
- RESUELTO (9-nov-2026, sprint 47; probado contra el Docker: tienda propia, tasa, modo mercante y compra) H21 (P1), PlayerShop, PlayerShopModifier, `EP`, `EQ`, `Eq`: Comprar a un mercante, preparar la tienda y el modo mercante (`EL` de tipo 4 y 6 sin interpretar).
- RESUELTO (9-nov-2026, sprint 47; 11-nov-2026, sprint 53: probado contra el Docker con `record-sprint53.ts loot`, recaudador del gremio 2 con botín puesto en `percepteurs` y objetos con el game parado; captura `exchange/collector-loot`) H22 (P1), TaxCollectorStorage: Recoger el botín de un recaudador (`ECK8`, `EL` sin interpretar).
- RESUELTO (10-nov-2026, sprint 48; probado contra el Docker con dos cuentas: invitar, ingredientes, pago, fabricar; `record-sprint48.ts secure` y `ask`) H23 (P1), SecureCraft: Taller del artesano público con un cliente.
- RESUELTO (9-nov-2026) H24 (P1), Gestos, `eU`, sentarse: Usar gestos (sentarse duplica la regeneración); el menú de actor los tiene deshabilitados desde el sprint 16.
- RESUELTO (9-nov-2026, sprint 47; 11-nov-2026, sprint 53: captura `sprint53-ground-objects` de `test:ui` y arreglo de los iconos, que se quedaban en saquito al llegar el atlas después) H25 (P1), `GDO` en el mundo: Dibujar los objetos del suelo y los del cercado (tras H13).
- RESUELTO (ya funcionaba; comprobado con un test el 9-nov-2026, sprint 47) H26 (P1), `Oa` en el mundo: Repintar el actor con los accesorios nuevos (tras H10).

P2 (cosmético o de uso raro):

- RESUELTO (10-nov-2026, sprint 51) H27 (P2), `eUK` en el mundo: Animación del gesto del actor (tras H14).
- RESUELTO (10-nov-2026, sprint 48; el Flash no dibuja icono: menú «Preguntar a» / «Invitar a» con las skills de `EW`, `docs/decisions.md` 48-1) H28 (P2), `EW` en el mundo: Icono de artesano público sobre el actor (tras H07).
- SUSTITUIDO por la pantalla de carga (11-nov-2026, decisión 53-7). Antes RESUELTO (11-nov-2026, sprint 52: etapa `cinematics` a MP4 y `CinematicOverlay`, decisión 52-4) H29 (P2), Cinematic, `GA;2`: Cinemáticas (molino del pueblo brigandino).
- RESUELTO (11-nov-2026, sprint 52: «Herramientas de MJ» con consola, objetos, monstruos y apariencia; `whois`, `/away`, `/invisible` y `BaM`, decisión 52-8) H30 (P2), Debug, ItemSummoner, ItemSelector, MonsterAndLookSelector, `BaM`, `BW`, `BWK`, `BYA`, `BYI`: Consola y herramientas de MJ, `whois`, ausente e invisible (el canal `@` del chat cubre parte).
- RESUELTO (10-nov-2026, sprint 51) H31 (P2), MovableContainerBar: Barras de accesos móviles (`MOVABLEBAR*` sin registrar, sprint 30).
- RESUELTO (10-nov-2026, sprint 51) H32 (P2), `hud/Banner`: Barra rápida con iniciales en vez de iconos de hechizo y objeto (backlog del sprint 21); sin botón de montura (solo tecla D).
- RESUELTO (10-nov-2026, sprint 51) H33 (P2), `hud/Chat`: Minimizar y maximizar, historial de privados, autocompletar nombres (acciones sin consumidor del sprint 30).
- RESUELTO (10-nov-2026, sprint 51) H34 (P2), Smileys, `BS`, `cS`: Caritas del chat sobre la cabeza del personaje.
- RESUELTO (9-nov-2026, sprint 47) H35 (P2), Login y servidores: Enlaces «Crear una cuenta» y «¿Has olvidado la contraseña?» sin web; doble clic en «Jugar» manda dos `AX` (backlog del sprint 15).
- RESUELTO (9-nov-2026, sprint 47; los duelos ya no existen desde el sprint 40) H36 (P2), AskYesNoIgnore: Peticiones de intercambio, grupo, gremio y duelo sin «Ignorar a este jugador».
- RESUELTO (10-nov-2026, sprint 49; probado contra el Docker: casa 641 compartida con `hG+` y derechos 426, cercado 4216 comprado para el gremio, `gf`, `gh`, defensa `gTJ`/`gTV` con el arreglo del servidor, `gF` y `gT`; `gU` sin captura, lo mandan las pociones) H37 (P2), `panels/guild`, `gA`, `gU`, `gF`, `gT`, `gf`, `gh`, `hG`, GuildHouseRights: Casas y cercados del gremio, teletransporte a ellos, defensa y retirada de recaudadores, aviso de ataque, rango y % de XP del miembro.
- RESUELTO (9-nov-2026, sprint 47; 11-nov-2026, sprint 53: `Ol` implementado como lo lee el servidor (vincular o desvincular, `Ol<guid>`) y probado contra el Docker con `record-sprint53.ts obvi`: asociar, `Os`, `Of`, `Ol` dos veces y `Ox`; captura `item/obvi`) H38 (P2), ChooseFeed, ChooseItemSkin, `Of`, `Os`, `Ox`, `Ol`, `OCK`: Objetos vivos: alimentar, apariencia, disociar, bloquear.
- RESUELTO (10-nov-2026, sprint 48; probado contra el Docker: `EW+`, `EW-`, libro (skill 170) y `EJF`; `record-sprint48.ts public` y `book`) H39 (P2), CrafterList, CrafterCard, `EJ`, `Ej`, `EW` C→S: Libro de artesanos y activar el modo público desde el oficio.
- RESUELTO (10-nov-2026, sprint 49; probado contra el Docker: `Ew0;524` con `ER15`, `OU` y `Ro169` en el cercado del gremio) H40 (P2), MountAncestorsViewer, `Ew`, `Ro`: Árbol genealógico, pods de la montura en el intercambio, quitar objetos del cercado.
- RESUELTO (9-nov-2026, sprint 47; la opción de ocultarla ya sale en Opciones) H41 (P2), Ventana de subida de nivel: No existe (`combat.hideLevelPopup` sin consumidor, sprint 30); el chat avisa.
- RESUELTO (10-nov-2026, sprint 50; clic en la línea de turnos: apunta el hechizo elegido o centra la cámara y abre la ficha del luchador con efectos, resistencias, esquivas y el conmutador «Estados»; sin la marca «No desencantable», que Demonis no manda) H42 (P2), `fight/*`: Línea de turnos sin centrar la cámara, sin conmutadores de estados, ilustración e información de sprites; detalle de efectos del luchador (PlayerInfos).
- RESUELTO (10-nov-2026, sprint 50; probado contra el Docker con `record-sprint50.ts`: Dcdos ve la marca de Dcuno y `Gdi` devuelve la celda del objetivo) H43 (P2), FightChallenge, `Gd`, `Gf`: Mostrar el objetivo de un reto y marcar una casilla al equipo.
- RESUELTO (9-nov-2026, sprint 47; lista de nombres, sin la ficha de cada hechizo) H44 (P2), SpellViewerOnCreate: Hechizos de la clase en la creación de personaje.
- NO APLICA (9-nov-2026, sprint 47: el servidor no manda esas respuestas, no hay nada que pintar) H45 (P2), `panels/dialog`: Respuestas sin etiqueta (Fin, Oficio, Boda): el servidor no las manda.
- RESUELTO (10-nov-2026, sprint 51) H46 (P2), `panels/options`: Cuatro opciones ocultas sin consumidor (transparencia, animaciones de pelea, ventana de nivel, censura).
- RESUELTO (9-nov-2026, sprint 47) H47 (P2), StatsJob, `Apc`, `Apk`: Reiniciar características desde la ficha.
- RESUELTO (10-nov-2026, sprint 48; Triturador probado contra el Docker con `record-sprint48.ts decraft`; ficha con efectos, condiciones, características, panoplia y recetas asociadas) H48 (P2), Decraft, ItemViewer, ItemUtility: Vista propia de rotura (skill 181) y ficha de objeto desde el clic derecho.
- RESUELTO (10-nov-2026, sprint 49; `HouseDoorLayer` con `H.d[mapa]` del lang, sin captura del mundo) H49 (P2), `panels/house`: Etiqueta de dueño sobre la puerta sin montar (backlog del sprint 24).
- RESUELTO (10-nov-2026, sprint 51; el sprint 47 hizo ir junto a la pareja y seguirla. `StringCourse` no es el nombre al pasar el ratón, que ya existía desde el sprint 13, sino la ilustración de quien empieza turno en pelea, `Game.as:383-390`) H50 (P2), `FJ`, StringCourse: Ir junto a la pareja; nombre del actor al pasar el ratón.
- RESUELTO (10-nov-2026, sprint 50: la parte de combate; `GA909` desde el menú del recaudador, `GA906` y `GP` quitados a propósito por el sprint 40, decisiones 50-1 y 50-2; 11-nov-2026, sprint 52: boda, `GF`, `GDE`, `AC`, `AR`, `eD` y la capa de misiones; `GA507`, `OrM` S→C y `eUE` fuera con la cita del Java, decisión 52-6) H51 (P2), Acciones menores del mundo: `GA507` (skill sin objeto), `GA618`/`GA619` (boda), `GA906` (agresión), `GA909` (atacar recaudador), `GP` (modo JcJ), `GF`, `GDE`, `AC` (cambio de clase), `AR`, `OrM` S→C, `eD`, `eUE`; capa de misiones del mapa del mundo vacía.
- RESUELTO (11-nov-2026, sprint 53; capturas `sprint53-nickname`, `sprint53-nickname-error`, `sprint53-queue` y `sprint53-loading` de `test:ui`, escenarios `ui-pregame-nickname`, `ui-pregame-queue` y `ui-pregame-loading`) H52 (P2), Capturas propias: Sin captura en modo réplica de apodo, cola y carga.
- RESUELTO (9-nov-2026, sprint 47 («Cerrar» del HDV; los iconos de categoría de logros siguen distintos)) H53 (P2), Comparación con el Flash: HDV sin botón «Cerrar» en el pie; iconos de categoría de logros distintos.

## Sprint 33: comparación con el Flash

Huecos P1 y P2 nuevos de la sección «Comparación con el Flash (sprint 33)» de `docs/parity/review.md` (T3), con su número, gravedad y arreglo propuesto. Ninguno es P0.

P1 (molesto, hay alternativa):

- RESUELTO (9-nov-2026, sprint 47; 11-nov-2026, sprint 53: probado contra el Docker con `record-sprint53.ts npc`, PNJ 38 del mapa 753; arreglados `EK` sin id y el primer `EMKO+` de dos campos; captura `exchange/npc-trade`) H60 (P1), trade: Trueque con PNJ (`ER2|<id>`): acción 2 del lang `npc` deshabilitada. `npcTrade` está en `packages/game-core/src/selectors/npcActions.ts:21-28, 48` sin intención en `AVAILABLE_INTENTS` (`intents/index.ts:589`). Servidor: `GameClient.java:5815` (`PlayerExchange.NpcExchange`) Arreglo: Intención `npcTrade` que mande `ER2|<id>` y `TradeWindow` para el tipo 2 (PNJ en la columna del otro)
- RESUELTO (9-nov-2026, sprint 47; probado contra el Docker) H64 (P1), mount: El Flash abre el inventario de la montura con `ER15` (`Mount.as:118-119`; el Java responde `ECK15`, `EL` de la montura y `Ew` de pods, `GameClient.java:5668-5678`). El cliente no tiene intención que mande `ER15` (`intents/exchange.ts`) y guarda `EL` de tipo 15 sin interpretar (`reducers/exchange.ts:121`). H40 solo cubría los pods (`Ew`) Arreglo: Intención `openMountInventory` con `ER15`, `EL` de tipo 15 como almacén y la ventana de banco reutilizada con los pods de `Ew`

P2 (cosmético o de uso raro):

- RESUELTO (9-nov-2026, sprint 47) H56 (P2), servers, characters: El Flash enseña el apodo de la cuenta (`Ad<apodo>`, `01-login/.../login/packet/AccountQueue.java:131`; `Basics.dofusPseudo` en `ChooseServer.as:76` y en la pestaña de `ChooseCharacter`). Nosotros lo parseamos (`packages/protocol/src/packets/account.ts:80`) y lo guardamos (`packages/game-core/src/reducers/account.ts:163-166`, `AccountState.nickname`), pero `ServerSelectScreen.tsx:168` enseña el nombre de cuenta tecleado y `CharacterSelectScreen.tsx` ninguno Arreglo: Enseñar `account.nickname` (con el nombre de cuenta de respaldo) en la cabecera de servidores y de personajes
- RESUELTO (10-nov-2026, sprint 51) H57 (P2), chat, hud: Bocadillo con el texto sobre el personaje que habla en el canal del mapa (`dofus/aks/Chat.as:354-384`, `api.gfx.addSpriteBubble`, también el de «pensar»). `cMK` trae el id del emisor (`packages/protocol/src/packets/chat.ts:11,81`), y el mundo ya sabe dibujar bocadillos (`packages/world/src/WorldView.ts:299`, `fight/Bubbles.ts`), pero solo se generan para fallos críticos (`packages/game-core/src/selectors/fightFx.ts:149`). La maqueta v13 tiene la opción «Bocadillos sobre los personajes» activada Arreglo: Emitir un comando `bubble` por cada `cMK` del canal general con emisor en el mapa, y una opción `chat.bubbles` en Opciones > Chat
- RESUELTO (10-nov-2026, sprint 48; probado contra el Docker con `craft-bank/enabled` encendido y apagado al acabar: harina de la bolsa, agua del banco y pan a la bolsa; `record-sprint48.ts bank`) H58 (P2), craft: El Flash de Demonis abre por defecto la fabricación por recetas con ingredientes de bolsa y banco, cantidad y firma (`YCF|S` pide el estado, `YCF|C|<sesión>|<seq>|<plantilla>|<n>|<firma>` fabrica, `YCF|X|<sesión>` cierra; S→C `YCF|<json>`). Falta en `protocol.md` y en el cliente. Java: `Demonis/02-game/src/feature/craft/BankCraftRuntime.java:50-93`, `game/GameClient.java:393`. Solo activo con `craft-bank/enabled`; el craft clásico sigue funcionando Arreglo: Fila `YCF` en `protocol.md` con exclusión o parser JSON, intención `bankCraft` y modo «Bolsa + banco» en `CraftWindow.tsx`
- RESUELTO (9-nov-2026, sprint 47) H59 (P2), shop: El Flash enseña la ficha del artículo de la tienda (peso, categoría, descripción, Efectos, Condiciones). El servidor manda los efectos en `EL` (`NpcTemplate.java:273-279`; parser `packages/protocol/src/packets/exchange.ts:329-345`), pero `packages/ui/src/panels/shop/NpcShop.tsx` no los enseña Arreglo: Ficha del objeto (la del inventario) al pasar el ratón o elegir una fila, con `entry.effects`
- RESUELTO (10-nov-2026, sprints 47 y 49; probado contra el servidor real: `gBp`, `gBx`, `gBo`, `gBk` y `gb452` cobran 1, 1, 1, 10 y 5 puntos y vuelven con `gIB`; captura `guild/boosts-points`, ficha del hechizo y «+» gris sin puntos, decisión 49-1) H61 (P2), guild: Mejoras del gremio («Personnalisation»): puntos, características del recaudador (`gB` con `w`, `p`, `x`, `c`) y hechizos (`gb`), lista por `gIB`. Parser y reducer existen (`packages/protocol/src/packets/guild.ts:141`, `packages/game-core/src/reducers/guild.ts:204`), pero no hay intención ni pestaña. AS2: `GuildBoostsViewer.as:104-150`; Java `GameClient.java:7627` Arreglo: Pestaña «Mejoras» en `GuildPanel.tsx` que pida `gIB` y mande `gB`/`gb` con el derecho «Gestionar las mejoras»
- RESUELTO (9-nov-2026, sprint 47) H62 (P2), party: «Que el grupo me siga» y «Que el grupo le siga» (`PG+<id>`/`PG-<id>`, `PartyItem.as:191-220`, `GameClient.java:9623-9665`): la intención `allFollow` existe (`packages/game-core/src/intents/party.ts:153`) y nadie la usa Arreglo: Dos entradas más en `menuFor` de `packages/ui/src/panels/party/PartyFrames.tsx` solo para el jefe
- RESUELTO (11-nov-2026, sprint 52: capa «Lugares» con iconos de `clips/maps/hints.swf`, filtros por categoría y plano de mazmorra, decisión 52-5) H63 (P2), world-map: Iconos del mapa del mundo del lang `hints` (zaaps, talleres, bancos, etc.) con filtros por categoría y plano de mazmorra (`MapExplorer.as:576`). Sin paquete: sale del lang y es útil para orientarse. `packages/ui/src/panels/worldMap/WorldMapWindow.tsx` y `draw.ts` no lo dibujan Arreglo: Capa «Lugares» en `draw.ts` con `hints.json` y una casilla por categoría en «Capas»
- RESUELTO (9-nov-2026, sprint 47) H65 (P2), mount: Castrar solo aparece con la montura fecundable (`MountPanel.tsx:325`); el Flash lo ofrece siempre (`Mount.as:125`) y el Java castra cualquier montura (`GameClient.java:9946-9953`) Arreglo: Enseñar «Castrar» siempre que no esté castrada (`reproductions.cur !== -1`)
- RESUELTO (9-nov-2026, sprint 47) H66 (P2), mount: «Salvaje», reproducciones (x/20) y horas desde la fecundación llegan en `Rd`/`Re` (`packets/mount.ts:38-52`) y están en `selectMountView` (`selectors/mount.ts:71,197-199`), pero la ventana no los pinta Arreglo: Añadirlos a la caja de datos de `MountPanel` (Reproducción con «n / 20» y horas si está fecundada; Salvaje si lo es)
- RESUELTO (9-nov-2026, sprint 47; nivel y sexo de los certificados del cercado con `Rd` el 10-nov, sprint 49, decisión 49-6; 11-nov-2026, sprint 53: probado contra el Docker con `record-sprint53.ts cert`, certificado de la montura -1 dado con el game parado; captura `mount/certificate`) H67 (P2), mount-certificate: El Flash enseña la montura de un certificado con `Rd<id>|<tiempo>` (`GameClient.java:9773-9775,9861-9868`). `describeMountIntent` rechaza ids que no sean la equipada, el establo o el cercado (`intents/mount.ts:139-145`) y no hay vista desde el inventario; en el cercado el certificado sale sin nivel ni sexo (backlog del sprint 24) Arreglo: Leer el id de montura de los efectos del certificado, permitir ese id en `describeMountIntent` y abrir `MountPanel` en solo lectura con la respuesta `Rd`
- RESUELTO (9-nov-2026, sprint 47) H68 (P2), park-mount: Las capacidades de la montura elegida en el cercado no se ven: el Flash las tiene en su pestaña y la maqueta v15 `24-establo-cercado` en el detalle; `ParkWindow.tsx:314-333` solo pone nombre, raza, sexo, nivel y fecundable (la montura entera ya está en el estado) Arreglo: Añadir `capacities` a `ParkMountRow` y pintar las pastillas en el pie, como la maqueta
- RESUELTO (9-nov-2026, sprint 47) H69 (P2), gladiatrool: El Flash dice si Karnage está desbloqueado y si el recorrido Valeroso está cerrado; `karnage` y `bouftea` llegan en `YGS` (`GladiaProtocol.java:29,37`; `packets/demonis/gladiatrool.ts:346,362`) y no se enseñan Arreglo: Línea de estado en la cabecera de cartera de `GladiatroolWindow` con los dos valores
- RESUELTO (9-nov-2026, sprint 47: retos arriba a la izquierda durante el turno y línea en el chat al cumplirse o fallar; en la ventana de resultado aún no) H70 (P2), fight-turn, fight-result: Los retos solo se ven en la colocación (`ActiveFightHud.tsx:115`, `PlacementBar.tsx:112-152`): en el turno no hay icono ni bonus, y ni el resultado ni el chat dicen si se cumplieron (`GdOK`/`GdKO` se guardan en `fight/reducer.ts:357-375`). El Flash los tiene arriba a la izquierda y en «Bonus de challenges» Arreglo: Pintar los retos de `fight.challenges` con su estado en `FightHud` durante toda la pelea y una línea en el chat y en el resultado
- RESUELTO (9-nov-2026, sprint 47) H71 (P2), fight-turn: La esquiva de PA y PM del luchador llega en `GM` (campos 22 y 23, `packets/actor.ts:305`), pero `fighterTooltipData` corta a 5 resistencias (`apps/desktop/src/renderer/fight/fighterData.ts:117-120`); el Flash las enseña en la ficha del luchador Arreglo: Pasar los 7 valores y añadir esquiva PA y PM a `FighterTooltip`
- RESUELTO (9-nov-2026, sprint 47) H72 (P2), conquest: Grado de alineación, puntos de honor y de deshonor llegan en `As` (`packets/stats.ts:29,81-86`) y solo se ve el nombre de la alineación (`CharacteristicsPanel.tsx:383-388`); el Flash los enseña en «Conquête et Traque» Arreglo: Bloque de alineación en la ficha de características con grado, honor y deshonor

## Sprint 53: huecos de la auditoría

Huecos que encontró la auditoría del sprint 53 (T1) y que el mismo sprint cierra; con su número, gravedad y cómo se probó.

- RESUELTO (11-nov-2026, sprint 53; probado contra el Docker con `record-sprint53.ts signquest`: `GA03429` da la misión 29 (`Im054;29`), la segunda vez avisa de que ya se tiene y `GA034999999` no contesta; captura `document/sign-quest`; capturas `sprint53-parchment-quest` de `test:ui`) H73 (P1), DocumentParchment, `GA034`: «Ponerse en busca de…» de los pergaminos se pintaba como texto. Emisor `out.basic.signQuest`, intención `acceptDocumentQuest` (manda `GA034<misión>` y `dV`) y enlace como botón solo en pergaminos.
- RESUELTO (11-nov-2026, sprint 53; probado contra el Docker con `record-sprint53.ts begin`: `dctest8` crea y borra `Dcnuevo`, el servidor manda `TB` justo antes de `AAK`; captura `tutorial/game-begin`; captura `sprint53-game-begin` de `test:ui`; la cinemática 8 sale sin sonido y con los subtítulos en francés del SWF, como las otras dos) H75 (P0 la línea, P2 la ventana), AskGameBegin y Cinematic, `TB`: parser, reducer `world.gameBegin`, cinemática `clips/cinematics/8.swf` (etapa `cinematics`, tope de 120 s), ventana de bienvenida con los `POPUP_GAME_BEGINNING_*` y música 129.
- RESUELTO (11-nov-2026, sprint 53; tests en `apps/web/test/renderer/fight/panels.test.tsx` y `test/selectors/fightInitiator.test.ts`) H74 (P2), FightOptionButtons, `fS` en el turno: «Bloquear espectadores» en `FightOptionsButton.tsx` con la pelea empezada, solo para quien la inició (`selectIsFightInitiator`, primer jugador de su equipo; el servidor solo atiende `fS` del iniciador, `fight/Fight.java:2910-2913`) y con confirmación al activarla.
- RESUELTO (11-nov-2026, sprint 53; capturas `sprint53-buff-bar` y `sprint53-buff-sheet`) H76 (P2), Buff y BuffInfos: barra `hud/BuffBar` con los objetos de las posiciones 20 a 27 y 66 a 74 (`selectBuffItems`), globo con el nombre y ficha al pulsar; opción `display.buffBar` y atajo `toggleBuffs` (`Mayús+6`, ya registrado). No se pinta en pelea. Cierra también la línea del sprint 18 sobre `toggleBuffs`.
- RESUELTO (11-nov-2026, sprint 53; captura `sprint53-create-spells`) H77 (P2), CreateCharacter y SpellViewerOnCreate: rejilla de iconos de los hechizos de la clase (`screens/ClassSpells.tsx`) y ficha compacta de nivel 1 del elegido (`SpellSheetBody` en modo `compact`). Cierra lo que H44 dejó.
- RESUELTO (11-nov-2026, sprint 53; test en `test/selectors/actorMenu.test.ts`) H78 (P2), menú del actor, `hQ<id>`: «Expulsar» en `playerMenu` dentro de la casa propia, con la intención `leaveHouse` existente.
- RESUELTO (11-nov-2026, sprint 53; test en `test/fight/resultChallenges.test.ts`, capturas `sprint53-result-full` y `sprint53-result-compact`) H79 (P2), GameResult y GameResultLight: «Bonus de retos» con el icono y el estado de cada reto en el resultado completo y el compacto (`FightState.resultChallenges`, congelado en el `GE` como `GameIn.as:960`). Cierra lo que H70 dejó anotado.
- RESUELTO (11-nov-2026, sprint 53; `game-core/test/items/living.test.ts`, `ui/test/panels/Sprint53W1.test.tsx`, captura `sprint53-w1-living`) H81 (P2)
- RESUELTO (11-nov-2026, sprint 53; `ui/test/panels/Sprint53W1.test.tsx` «taller con cliente: Recetas») H83 (P2)
- RESUELTO (11-nov-2026, sprint 53; `ui/test/panels/Sprint53W1.test.tsx`, capturas `sprint53-w1-merchant` y `-merchant-sheet`) H85 (P1)
- RESUELTO (11-nov-2026, sprint 53; `ui/test/panels/Sprint53W1.test.tsx`, captura `sprint53-w1-collector`) E6 (P2)
- RESUELTO (11-nov-2026, sprint 53; `game-core/test/state/sprint48.test.ts` «E7») E7 (P2)
- RESUELTO (11-nov-2026, sprint 53; `game-core/test/items/effectText.test.ts` «efectos null») E10 (P2)
- RESUELTO (11-nov-2026, sprint 53; `game-core/test/items/living.test.ts` feedCandidates, `ui/test/panels/Sprint53W1.test.tsx`) E11 (P2)
- RESUELTO (11-nov-2026, sprint 53; `ui/test/panels/Sprint53W1.test.tsx` «E14») E14 (P2)
- RESUELTO (11-nov-2026, sprint 53; `actorMenu.test.ts`, captura `sprint53-w2-own-menu`) H80 (P2)
- RESUELTO (11-nov-2026, sprint 53; `FightsWindow.test.tsx` con reloj falso) H82 (P2)
- RESUELTO (11-nov-2026, sprint 53; `sprint49.test.ts`, `Sprint49.test.tsx`; probado contra el Docker con `record-sprint53-gold.ts`: el líder del gremio 2 pone el recaudador con `gH` y lo retira con `gF`, captura `guild/collector-place`) H84 (P1)
- RESUELTO (11-nov-2026, sprint 53; `CharacterScreens.test.tsx`, captura `sprint53-w2-gifts`) E8 (P1)
- RESUELTO (11-nov-2026, sprint 53; `ContextMenu.test.tsx`, captura `sprint53-w2-own-menu`) E9 (P1)
- RESUELTO (11-nov-2026, sprint 53; `Sprint51.test.tsx`) E12 (P2)
- SUSTITUIDO por la pantalla de carga (11-nov-2026, decisión 53-7). Antes RESUELTO (11-nov-2026, sprint 53; `cinematics-subtitles.test.ts`, `cinematics.rc.test.ts`, `Sprint52.test.tsx`, capturas `sprint53-w2-cinematic`) E13 (P2)
- SUSTITUIDO por la pantalla de carga (11-nov-2026, decisión 53-7). Antes RESUELTO (11-nov-2026, sprint 53; `Sprint52.test.tsx`, captura `sprint53-w2-cinematic`, `sprint52-cinematic`) Diseño 4: cinemática sin HUD
- RESUELTO (11-nov-2026, sprint 53; `ForgetSpellDialog.test.tsx`, capturas `sprint53-w2-forget-1` y `-2`) Diseño 6: segunda confirmación al olvidar un hechizo
- RESUELTO (11-nov-2026, sprint 53; capturas del carril w2) Capturas propias pendientes: olvidar hechizo, crear gremio, regalos, libro y cartel, «Ignorar a este jugador», derechos de casa de gremio, ventana de nivel y Combate de Opciones

## Sprint 33: verificación

- **`pipeline-rc` con recuentos de antes del pack 1.8.102:** 18 tests en rojo en 9 ficheros (`census.rc.test.ts`, `data-maps.rc.test.ts` y otros esperan, por ejemplo, 12.744 registros de `lang/es` y hay 16.119; 835 tiles y hay 947). También faltan en la Ally `kb_en_1141.swf`, `tools/pipeline/reference/out/spellops.txt` y el entorno de `langdump`. Actualizar las referencias al pack actual como se hizo con `verify/data.ts` el 21-oct-2026.
- **`sprint31 release @release` y el tmpfs de `/tmp`:** con `/tmp` de 5,7 GB el AppImage no cabe y falla con el error -122; pasa con `TMPDIR=/var/tmp/<carpeta>`. Valorar que el test use un temporal en disco.

## Prueba manual del 29-oct (pelea)

- **Una `ActorView` nueva por movimiento.** `selectActorLook` memoiza por identidad del `Actor`, así que cada `GA` produce un `ActorLook` nuevo y `ActorLayer.change` rehace la vista. Medir el coste y, si compensa, memoizar el aspecto por el `wire` (informe `sprints/reports/prueba-manual-fight.md`).
- **Hallazgo 11 sin reproducir.** Repetir la primera pelea de la prueba manual con la consola registrada: los avisos «estaba fuera de su celda» o «no dibujaba su modelo vigente» dicen qué red de seguridad actuó.

## Sprint 36: e2e que ya fallaban por TCP

Salen igual por TCP directo que por la pasarela (4-nov-2026), así que no son del transporte.

RESUELTO (sprint 62, 20-nov-2026): los cuatro puntos eran estado de la base del Docker y se tratan en los
propios e2e sin tocar los datos. `Tinstastaand` se queda: los equipos del lanzador de Héroes pasan el id de
Dcuno como `expectedCharacters` (`primaryCharacter()` en `sprint20-support.ts`, `playerIdByName` en
`worldSnapshot.ts`), que es lo que haría el cliente con el personaje guardado en el hueco. `LEVEL` del
servidor solo sube (`CommandAdmin.kt`), así que `sprint21` espera nivel 100 o más (Dcuno llegó a 200 con
el `LEVEL 200` del `sprint28`). `sprint23` deshace por el protocolo el gremio previo de Dcuno
(«Jajajaja», de pruebas anteriores: sale en las capturas de los sprints 48 y 49) antes del flujo y la foto lo devuelve al final. `sprint24`
fallaba de verdad en la casa, no en el zaapi: Dcuno conserva la 641 de las pruebas del sprint 49 y el
servidor no vende una segunda (`Im132`); `freeHouses` la libera con el game parado y la foto la devuelve.
Además `give` acepta que el servidor amplíe una pila existente (`OQ`) en vez de crear otra.

- **Personaje de más en `dctest1`.** `Tinstastaand` (id 46, nivel 7, servidor 2) no es de ningún
  script de pruebas: con dos personajes, `enterWorld` da `characterNotFound` y Héroes se queda en
  `charPick`, y por eso fallan `sprint04` (2 tests), `sprint19` y los cuatro `sprint20`. Pasándolo
  al servidor 99 y reiniciando login y game pasan todos por WebSocket; se dejó como estaba porque
  no se sabe quién lo creó. Decidir si se borra o si `bot setup` debe apartarlo.
- **`sprint21-character`** (los 2 tests): `LEVEL 100` contesta «Has fijado el nivel de Dcuno e 100» pero
  `As` y `ZPR` siguen en nivel 200 y la espera de `character.level === 100` vence (Dcuno está en
  nivel 200; probablemente cambio de la 1.14.8, b7fe8ce2).
- **`sprint24-world`**: la espera del zaapi vence (`zaap=null map=4179`).
- **`sprint23-social`**: `CREATEGUILD Dcuno` contesta «ya tiene un gremio»; `restoreWorld` no quita el
  gremio de Dcuno.

## Sprint 37

- **Firefox en caliente sin medir.** Bajo Playwright, Firefox conserva el registro del service worker
  y la Cache API entre lanzamientos, pero sus navegaciones no pasan por él (`controller` es `null`
  tras recargar) y tampoco guarda la caché HTTP: la segunda visita vuelve a bajarlo todo. En frío
  funciona igual que Chromium. Comprobarlo a mano en un Firefox normal (segunda visita sin
  peticiones a `/assets/_o/`).
- **`pnpm test:pipeline` con 32 fallos que no son del sprint:** recuentos fijados antes de que
  `Demonis/` pasara a la 1.14.8 (b7fe8ce2): suelos (947 frente a 835), mapas (1.750 frente a
  1.685), iconos de objetos (6.904 frente a 6.899), logros (238 frente a 233), bestiario, censos de
  AVM1 y el lang de referencia en Python. Actualizar las cifras con la 1.14.8 o fijar la versión.
- **Bundle de 2,5 MB** (816 kB en gzip) en un solo `index-*.js`: el sprint 38 no lo trató (no era
  una de sus tareas); sigue abierto para el 43 (publicación).

## Sprint 38

- **Medida en un equipo modesto real.** T1 se midió en la Ally con la CPU ralentizada 4x y con
  SwiftShader como equipo sin GPU; falta un portátil viejo con gráfica integrada.
- **Memoria retenida por el mapa visible:** el techo de texturas solo descarga lo que no usa ninguna
  escena; Astrub retiene 150 MB aunque el techo sea 128. Para bajar de ahí harían falta páginas de
  atlas más pequeñas o descargar las del mapa anterior antes de cargar el siguiente.
- **Aviso de WebGL por software fuera de Chromium:** la detección por nombre (`renderInfo.ts`) está
  probada con SwiftShader; llvmpipe (Firefox en Linux) y «Microsoft Basic Render Driver» solo por
  test unitario.

## Sprint 39

- Las comprobaciones a mano que quedaron del sprint (audio con una ventana real, teclas de cambiar de
  pestaña, Safari en un Mac y el test `sprint31 release`) pasan a la QA de publicación:
  `docs/qa-release.md`.
- **Atajos de Héroes contra los del navegador.** `cleanControls` no rechaza `Alt+F4`; los de
  fábrica no chocan.

## Sprint 41

- **E2E del sprint 24 en el zaapi:** el servidor contesta al `GA500279;157` del mapa 4179 con
  `Wc4179|;20|` (lista de zaapis vacía) y el test espera el destino 4216. El paso de oficios del mismo
  e2e no llega a correr; la fabricación sí la cubre `sprint41-telemetry.e2e.ts`.
- **Propuestas de telemetría que cambian el juego** (para el usuario): comando `/bug <texto>` que
  manda un informe con las últimas acciones, y aviso de rendimiento por mapa con fps bajas.

## Sprint 42

- **Prueba real de Ko-fi en la VPS** (deuda, usuario 5-nov-2026): token y URL en el
  `config.properties` de la VPS, `pippop.shop/kofi.php` apuntando al game nuevo, donación de prueba
  y compra. Detalle en la T7 de `sprints/sprint-43-publicacion-web.md`.

## Sprints 44 y 45

- **Fantasma con arma e invocaciones:** `IAGhost` solo usa hechizos de ataque, buffs y curas; el
  arma va equipada por el aspecto y no invoca.
- **Montura en el aspecto del fantasma:** el clon no la lleva (sus estadísticas sí cuentan).
- **Equilibrio de la IA** (decisión 6 del sprint 44): cuando haya jugadores, mirar con `.liga stats`
  si los atacantes ganan a los fantasmas mucho más de la mitad de las veces y mejorar la IA.
- **Icono de la fila «Kolizeum»** del menú «+»: provisional (`general.webp`).
- **Francés de las claves de la liga:** `fr.json` cae a español.
- **Kolizeum por equipos con fantasmas:** descartado para la liga (usuario, 6-nov-2026: solo 1
  contra 1); si se quiere, sería otro sprint.

## Revisión de la interfaz (9-nov-2026)

RESUELTO (sprint 62, 17-nov-2026): las pestañas de Héroes y «Ir al taller» se conectaron en los sprints 49 y 52, «Ir junto a» en el 51 (H50), la instantánea de `bot-enter.golden` se regeneró el 11-nov y todas las intenciones de la segunda pasada las lanza alguna pantalla (`kickFromFight` desde el menú de un compañero en la colocación, `selectors/actorMenu.ts`), salvo `prestigeRefresh` (`YPR|STATE`), que no hace falta: el servidor manda `ZPR|S` al entrar y al cambiar el prestigio y la ventana pide `YPR|OPEN` al abrirse.

- Menú contextual del personaje propio: «Sentarse» y «Emotes…» no hacían nada. Arreglado: intención `useEmote` (`eU<id>`) con un gesto por entrada de `eL` y nombres de `lang/emotes`. «Ver ficha» de otro jugador quitado: el servidor no tiene paquete para ver la ficha ajena.
- Panel Héroes: las pestañas «Características» y «Hechizos» siguen deshabilitadas con «Disponible en el sprint 21» (`packages/ui/src/heroes/HeroesPanel/HeroesPanel.tsx:98-102`). Hay que conectarlas a los paneles del héroe o quitarlas.
- Oficios, recetas: el botón «Ir al taller» sale siempre deshabilitado con «Disponible en el sprint 24» (`packages/ui/src/panels/jobs/JobsPanel.tsx:284-303`). Conectarlo al piloto automático hacia un taller (necesita H63) o quitarlo.
- `bot-enter.golden.test.ts` (transport-golden, fuera de `pnpm check`) tiene la instantánea vieja: le faltan `donations` y otros estados de los sprints 42 a 45. Regenerarla con `pnpm test:golden -u` tras revisar el diff.
- Segunda pasada: intenciones de `game-core` que ninguna pantalla lanza. `createGuild` y `closeGuildCreate` (H11), `allFollow` (H62), `describeMount` (H67), `kickFromFight` (echar a un luchador en la colocación), `replayLastCraft` (`EL`, repetir la última receta en el taller), `hdvSearch` (`EHS`, buscar en el HDV) y `prestigeRefresh`.
- Amigos: el botón «Ir junto a» sale siempre deshabilitado porque el servidor no lo permite (`panels.friends.joinUnavailable`); es H50. Quitarlo o implementarlo con `FJ`.
- Gestos (9-nov-2026): la máscara de `eL` nunca lleva «Sentarse» porque `2 shl (1 - 2)` desborda a 0 en el servidor (`server/game/src/client/Player.kt:181-184`, igual en el Java). El cliente lo añade siempre (`state/worldEntry.ts`); probado contra el Docker: `eU1` devuelve `eUK` con el gesto 1.
- RESUELTO (10-nov-2026: la nota va junto al título de la sección) (Sprint 49, 10-nov-2026) Opciones: en el pie, la nota «Los cambios se aplican al momento» queda partida en cinco líneas junto a «Cambiar de personaje» y «Desconectar» (captura `sprint30-options-general`). Cosmético; para el sprint 51.

## Informes del usuario (21-nov-2026)

RESUELTO (sprint 63, 24-nov-2026; ver [informe](../sprints/reports/sprint-63.md)).

Errores que el usuario va encontrando al probar el cliente web (primera tanda en el servidor de pruebas
de oracle-1, ya retirado; se sigue probando en local). Pantalla de servidores
(`apps/web/src/renderer/screens/ServerSelectScreen.tsx`):

- **No se adapta al tamaño de la ventana.** Al estrechar la ventana del navegador la pantalla no se
  redimensiona: el panel se corta por la derecha (el apodo, «Cuenta dctes…», la tarjeta «Tus personajes
  aquí» y el botón «Jugar» quedan fuera).
- **«Tus personajes aquí» con círculos vacíos.** Salen tantos círculos como personajes (hasta 5,
  `styles.portraits`, líneas 282-290) pero sin nada dentro, y el texto dice «Los verás al entrar». El
  usuario lo ve raro: o se enseñan las caras (el servidor no manda los personajes hasta elegir servidor)
  o se quitan los círculos.
- **Doble clic sobre el servidor no entra y la pista sobra.** La pista «Doble clic o Intro sobre un
  servidor para entrar» (`servers.hint`, línea 327) se quita. El doble clic de la tarjeta
  (`onDoubleClick`, línea 195) no hace nada: revisar por qué antes de decidir si se arregla o se quita.

Segunda tanda, mismo día (creación de personaje, HUD, logros y servidor):

- Creación: la descripción del hechizo sale dentro de la tarjeta de la clase y no como aviso flotante;
  el personaje de la vista previa es demasiado grande; no se separan las clases en «Dofus» y «Demonis»;
  con una clase de Demonis no salen sus 21 hechizos.
- HUD: el retrato sale sin la cara del personaje; las etiquetas de tecla de los atajos se ven siempre;
  la barra inferior tapa el borde del mapa y no deja caminar ni cambiar de mapa por abajo.
- Hechizos: no se ve cómo subir de nivel un hechizo.
- Mapa del mundo: no enseña la vista previa del mapa como el Flash.
- Logros: la ventana sigue con la interfaz antigua y categorías y logros están en francés; «Recuperar
  todo» de las recompensas no hace nada.
- Servidor: mensajes automáticos en francés («(Message Auto) : Si vous avez des questions sur Demonis…»,
  tabla `demonis_login.pubs`).

Todo pasa al [sprint 63](../sprints/sprint-63-fallos-prueba-usuario.md).
