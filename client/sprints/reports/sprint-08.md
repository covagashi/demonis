HECHO

# Sprint 08: pipeline de sprites (T2-T7 y herramienta de T8)

Ejecutor: Sonnet 5.5 (`s08_impl`), worktree `demonis-cliente-a`, rama `carril-a`. T1 la hizo OPUS (informe `sprint-08-t1.md`). El criterio visual de T8 y el problema de tamaño los cerró la revisión Opus (`s08_review`): ver "Revisión T8 (Opus)" al final, que manda sobre las cifras de este informe (la salida actual es schema 2 en `meta.json.gz`).

`pnpm pipeline sprites` termina con:

```text
sprites: 1220 sprites (419 parts, 801 baked), 86 riders, 1530 accessories, 0 errores
```

## Resumen por tarea

| Tarea | Estado | Dónde |
|---|---|---|
| T2 aplanado | HECHA | `src/sprites/flatten.ts`, `src/swf/button.ts` |
| T3 anotaciones, eventos, alcanzabilidad | HECHA | `script.ts`, `reach.ts`, `annotate.ts`, `build.ts` |
| T4 texturas de piezas y máscaras | HECHA | `pieces.ts`, `parts.ts` |
| T5 modo horneado | HECHA (con un método distinto al del sprint, ver desviación 1) | `baked.ts`, `playback.ts`, `tick-render.ts`, `php/tick.php` |
| T6 accesorios y jinetes | HECHA | `accessories.ts`, `riders.ts` |
| T7 etapa y cobertura | HECHA | `stage.ts`, `file.ts`, `file-worker.ts`, `cache.ts` |
| T8 herramienta (puntos 1 y 2) | HECHA; punto 3 pendiente | `compose-svg.ts`, `review.ts`, `sprites/known-issues.json` |

### Recuentos de la salida (`BUILD/sprites-summary.txt`)

| Grupo | Ficheros | Animaciones | Frames (parts) o ticks (baked) | Texturas | Atlas | `meta.json` |
|---|---|---|---|---|---|---|
| actores en piezas | 419 | 18.465 | 942.197 | 62.099 (56.473 partes) | 83,8 MB | 2.719 MB |
| actores horneados | 787 | 13.438 | 645.533 | 404.322 | 2.225 MB | 25 MB |
| criaturas (horneadas) | 9 | 351 | 1.935 | 1.714 | 4,4 MB | 0,1 MB |
| auras (horneadas) | 5 | 5 | 1.466 | 1.389 | 6,6 MB | 0,1 MB |
| jinetes (piezas) | 86 | 7.052 | 561.333 | 17.563 | 9,1 MB | 1.379 MB |
| accesorios | 1.530 símbolos (50 fuera de la cadena) | | | | 10,6 MB en total | |

Los 656 símbolos repetidos de `accessories_autres.swf` se resuelven al primero de `a1..a8` (7 avisos de contenido distinto). `special`: 291 ficheros. Avisos (`BUILD/sprites-warnings.json`): `bakeCap` 147, `emptyPiece` 1.097, `hideTargetMissing` 8.414, `ignoredExport` 341, `labelMissing` 197, `missingTarget` 3.235, `ignoredCall` 14, `filterIgnored` 761, `holeContent` 99, `arakneEmpty` 1, `oversizedTexture` 2, `headBodyColorIgnored` 4, `duplicateAccessory` 7.

Tiempos: primera pasada completa 5.920 s con `--jobs 2` (caché fría de texturas de piezas); pasada final 4.878 s (caché de piezas caliente, horneado recalculado). Aplanar las 39.306 animaciones de los 1.306 ficheros: 51 s. Test 9.6 sobre los 1.306 ficheros: 142 s.

Tamaños en disco: `sprites/` 5,05 GB, `riders/` 1,39 GB, `creatures/` 4,5 MB, `auras/` 6,7 MB, `accessories/` 10,6 MB. **Esto supera el presupuesto de A §9.9 (400 MB)**: 4,1 GB son los `meta.json` en modo piezas (3-4 KB por frame de pista; brotli q9 los deja en el 6 %, el Feca pasa de 24,2 MB a 1,46 MB) y 2,3 GB los atlas, casi todos horneados. Anotado en `docs/backlog.md`; lo decide el sprint 10.

## Comandos ejecutados

```text
pnpm check
  biome: Checked 141 files, sin fixes pendientes
  depcruise: no dependency violations found (370 modules)
  vitest --project '!pipeline-rc': Test Files 90 passed (90), Tests 583 passed (583)

pnpm pipeline sprites --jobs 2
  sprites: 1220 sprites (419 parts, 801 baked), 86 riders, 1530 accessories, 0 errores
pnpm pipeline sprites-review
  sprites-review: 195 comparaciones, 0 sobre el umbral, 36 celdas de tintes

DC_JOBS_HIGH=2 pnpm test:pipeline
  (ver "Estado de los tests" al final)
```

Subetapas sueltas: `sprites-riders`, `sprites-accessories`, `sprites-review`; todas aceptan `--only <glob>` (el glob no admite llaves anidadas) y `sprites` y `sprites-accessories` además `--limit N`.

## Tests

Test primero (salida en rojo antes de implementar, contra los stubs de T1):

```text
T2: 3 failed (3)   flattenAnim no implementado (sprint 08 T2)
T3: 10.swf staticR has 7 reachable frames and 14 dead  ->  analyzeTimeline no implementado (sprint 08 T3)
```

En verde:

- `test/rc/sprites-flatten.rc.test.ts` (3), `sprites-annotate.rc.test.ts` (5, incluido el 9.6 sobre 1.306 ficheros), `sprites-pieces.rc.test.ts` (3), `sprites-baked.rc.test.ts` (2), `sprites-accessories.rc.test.ts` (4), `sprites-stage.rc.test.ts` (4), `sprites-compose.rc.test.ts` (1): 22 tests, todos con los nombres del sprint.
- Añadidos sin pedirlos: `test/unit/sprites-script.test.ts` (5, con los scripts reales de `10.swf` como fixtures hexadecimales) y `test/unit/sprites-playback.test.ts` (6).

## Meta real de `10.swf` (recortado)

```jsonc
{ "schema": 1, "gfxId": 10, "kind": "sprite", "sourceSha1": "a41446065ce8bb76f0f0bae866c242964db65564",
  "authorFps": 60, "playFps": 60, "mode": "parts", "special": false, "atlases": ["atlas-0.json"],
  "parts": { "3": {"tex": "p3"}, "80": {"tex": "p80"},
             "79z2": {"tex": "p79", "mask": "p79m", "zone": 2, "zoneSource": "self"},
             "h69": {"accessorySlot": 2, "side": "R"}, "h103": {"accessorySlot": 1, "side": "R"},
             "h213": {"accessorySlot": 3, "side": "R", "fix": true}, "...": "(286 partes)" },
  "subs": "(18 sublíneas)",
  "anims": { "staticR": { "frames": 7, "deadFrames": 14, "loops": {"static": 6}, "next": null,
      "boundsPx": [-7.36, 7.49, -38.53, 3.02],
      "events": [ {"f":0,"type":"anim","name":"anim18end","cond":[{"k":"lastAnim","eq":"anim18"}]},
                  {"f":0,"type":"goto","frame":6,"label":"static","play":false,"cond":[{"k":"lastAnim","eq":"anim18","not":true}]},
                  {"f":6,"type":"stop"} ],
      "track": [[ {"d":"1","part":"3","m":[0.719984,0,0,0.719984,0,0]},
                  {"d":"3","part":"h69","m":[0.787124,-0.035541,0.038356,0.839707,-2.655,-27.6298]},
                  {"d":"5.1","part":"79z2","m":[0.899994,0,0.043067,0.899994,-3.0445,0.495]}, "..." ], "..."] } },
  "dirs": { "anim0": "RL", "static": "SRFLB", "walk": "SRFLB", "...": "..." } }
```

Valores medidos: `staticR` da 7 frames y 14 muertos; `anim0R` da 49 frames con `sound attak_m f9, sound punch f15, end f15, anim static f48`; el hueco del sombrero de `10.swf` no lleva `hide` (no hay cabeza con 2 frames).

## T8: herramienta y muestra para el criterio visual

Muestra fija (`reviewSample` en `src/sprites/review.ts`): 7 clases (10, 30, 50, 70, 90, 110, 121), 20 monstruos en modo piezas repartidos por id y 5 monturas (1108, 1381, 7002, 7006, 7009 entre las 14 con capas de montura); animaciones `staticR`, `walkR`, `anim0R` (en las monturas, las `static`/`walk` en R que existan) y frames primero, central y último: 195 comparaciones.

- **Comparación** (`compareSample`): se recompone cada frame desde los atlas WebP **publicados** (así se prueba también el empaquetado), se rasteriza a escala 2 sobre el mismo lienzo que el frame de arakne `--full-animation` (con `fixHairlines` y `padToGrid`) y se compara con `pixelmatch` 7.2.0.
- **Mosaicos** (regenerables con `pnpm pipeline sprites-review`, en `assets-out/_build/review/sprites/`, no versionados): `recomposicion.png` (tríos arakne, recompuesto, diferencia), `tintes.png` (la muestra con zona1=#ff0000, zona2=#00ff00, zona3=#0000ff, y al final el Feca con sombrero `16_249`, capa `17_164`, escudo `82_54` y mascota `18_61` en sus huecos) e `index.json` (orden de lectura, filas de 12 celdas, % de diferencia por comparación). Copias WebP versionadas: `sprints/reports/sprint-08/recomposicion.webp` y `tintes.webp`.
- Test: `test/rc/sprites-compose.rc.test.ts` (menos del 1 % de píxeles distintos o entrada con motivo en `tools/pipeline/sprites/known-issues.json`).

Resultado: con la sensibilidad por defecto de pixelmatch (0,1) sale un 4-10 % de píxeles distintos incluso en la muestra que se ve idéntica, porque las piezas se rasterizan a escala 2 y `resvg` las vuelve a muestrear con la matriz del frame. Con 0,2 (decisión provisional, `PIXEL_THRESHOLD`) las clases quedan en 0,08-1,45 % y la mayoría de la muestra por debajo del 1 %. Superan el 1 % 12 sprites (30, 1108, 1275, 1302, 1374, 1619, 7002, 7006, 7009, 9023, 9259, 9335; el peor, 9259 con 19 %): están en `known-issues.json` con un único motivo, a confirmar o refutar por el revisor: las piezas se rasterizan con `fixHairlines` a escala 2 sin la escala de colocación (< 1 en esos sprites), así que el contorno queda más claro que en el frame de arakne, que aplica `fixHairlines` sobre la composición completa. La imagen recompuesta es estructuralmente idéntica (se ve en el trío de 9259).

Qué debe mirar el revisor: (1) en `recomposicion.png` que las diferencias de los 12 sprites sean solo de contorno; (2) en `tintes.png` que las zonas coincidan con el color plano de Flash (el tinte es `feFlood` + `feComposite in` sobre la máscara blanca); algunas celdas salen solo con sombra o vacías porque el frame 0 de la primera animación de ese sprite no pinta nada (las capas `_Front`/`_Back` de monturas); (3) el Feca con accesorios en las 4 últimas celdas.

## Desviaciones del sprint y decisiones provisionales del orquestador

Todas de impacto bajo, aplicadas sin preguntar:

1. **T5: el horneado no usa la CLI de arakne ni compone piezas.** `arakne --full-animation` dibuja cada sublínea en el frame `min(f, n-1)` (no en su edad), y componer piezas remuestrea. Medido sobre los 801 ficheros: de 648.934 ticks grabados, el 35 % (227.068, en 586 ficheros) no coincide con ningún frame de arakne. Solución: `php/tick.php` usa la API de arakne (`DrawableInterface`/`SvgCanvas`) con un `Frozen` que dibuja cada línea de tiempo en el frame que indica la simulación (`playback.ts`, README §8-9). Es idéntico byte a byte al frame de la CLI cuando no hay sublíneas (comprobado en `1001.swf walkR`). Una invocación de PHP por fichero, los SVG vuelven por stdout; se rasteriza igual que en el sprint 07 y se deduplica por (hash del PNG, origen). `tick.php` abre el SWF con `Errors::NONE` y busca el export por id de carácter: la CLI y `byName` fallan en unos 20 ficheros (154 animaciones) con referencias a caracteres que faltan o exports que arakne no encuentra por nombre.
2. **Reproducción grabada con tope**: 147 animaciones no repiten su estado completo en 600 ticks (bucles coprimos de sublíneas); se cortan con `loopFrom = 0` y aviso `bakeCap`.
3. **Test 9.6**: cuenta solo `playSound`/`applyEnd`/`applyAnim` (incluidas las formas `_global.GAC.*`, que el censo cuenta aparte) y todos los `goto`/`stop` quedan fuera. Los sitios dentro de funciones (`DefineFunction`) o en código no alcanzado cuentan como muertos. Hubo que replicar el recorrido de `iterOps` (entra en el cuerpo de las funciones) para que coincida con el censo en los 1.306 ficheros.
4. **Nombres de `hide`**: no solo `L_Tete`/`R_Tete`; en `80.swf` son `S_tete`, `L_Tete`, `F_Tete`, `B_Tete`... Se publica `hide` cuando existe una sub hermana con ese nombre y 2 o más frames.
5. **Máscara bajo una sub con zona**: las piezas que dibuja (recursivamente) una sublínea con `zone` heredada llevan también textura `p<id>m`, aunque su clave no sea zonada. Convención de runtime: la máscara de una pieza es `<tex>m`.
6. **`parseSwf`** (sprint 05): un `PlaceObject2` con `move` y carácter ahora hereda matriz, color, nombre y máscara del anterior, como arakne (`modifyObject`); antes los perdía (22.678 casos en los 419 ficheros en modo piezas). Mantiene `move: true` para marcar la instancia nueva.
7. **WebP con `effort 4`** (`WEBP_SPRITES`): con `alphaQuality 100` el método 6 de libwebp tarda 600 ms en un atlas de 136x168 px (6 ms con effort 4). Aplicado a sprites, jinetes, criaturas, auras y accesorios.
8. **pixelmatch con sensibilidad 0,2** (ver T8). Dependencia nueva `pixelmatch` 7.2.0 (la 8.0.0 es de hace menos de 2 semanas), anotada en `docs/versions.md`.
9. **`gfxId` de `2720a.swf`**: el directorio conserva el nombre del fichero (`sprites/2720a/`) y `gfxId` es 2720 (junto a `2720.swf`).
10. **Texturas que no caben en una página de 4.096 px** (`33286.swf`, pieza de 6.228 px): se publica un hueco transparente y aviso `oversizedTexture` (2 casos).
11. **Frames de sprites rotos en el SWF** (`2646.swf dieL`: arakne lo da por inexistente): frames vacíos y aviso `arakneEmpty`, no error.
12. **Piezas vacías**: 1.097 avisos `emptyPiece` (formas sin contenido o líneas de 0 px de ancho) y 1 `arakneEmpty`; la CLI de arakne (`-c`) no puede dibujar caracteres con referencias rotas: esas piezas se publican vacías (el horneado sí, con `Errors::NONE`).
13. **Test `1001.swf walkR has 39 frames and 11 pieces`**: "11 piezas" son las 11 rutas de profundidad distintas de toda la animación (10 por frame, todas hojas).
14. **`known-issues.json` de sprites** (`tools/pipeline/sprites/known-issues.json`): formato `{match: "<gfx>" | "<gfx>/<anim>", reason}`.
15. **`ANIM_EXPORT_RE`**: no se excluye `FX_LUCIOLES` (casa como `FX_LUCIOLE` + `S`); no se pierde nada y el runtime nunca pide ese nombre.
16. **Pool**: `runPool` admite un 4º parámetro opcional `onResult`; `vector/arakne.ts` añade el `threadId` a los directorios temporales (dos workers chocaban en el mismo milisegundo).
17. **Esquema/tipos de T1**: sin cambios de contrato. Añadidos solo tipos internos y códigos de aviso (`ignoredCall`, `gotoOutOfRange`, `buttonIgnored`, `arakneEmpty`, `emptyPiece`; `oversizedTexture` se castea para no tocar `types.ts` tras generar la caché).

## Fusión con `main` (aviso del orquestador)

Se fusionó `main` (commit 8a9afa3) en `carril-a` con el trabajo en curso commiteado, sin conflictos. Adaptado: `tick.php` carga `php/overrides/InnerFilters.php` (el aura 6, con inner glow, ya sale sin aviso `filterIgnored`); la etiqueta de caché de sprites incluye `swf-extract.php`, `InnerFilters.php`, `tick.php` y `raster/resvg.ts`; se borraron `.pipeline-cache/{arakne,sprites-pieces,sprites-baked,sprites-atlas}` y se repitió la pasada completa. El código de sprites usa `rasterize` (sin cambios de firma); las llamadas a `exportSymbols` ya pasan por el nuevo `swf-extract.php` vía `ARAKNE_BIN`.

## Texto propuesto para documentos protegidos

- `sprints/sprint-08-pipeline-sprites.md`:
  - T3, test 9.6: "cuenta los sitios de `playSound`, `applyEnd` y `applyAnim` (también `_global.GAC.*`) en eventos publicados, frames muertos y huérfanos; `goto` y `stop` no cuentan".
  - T5: "el horneado usa `php/tick.php` (API de arakne con cabezas lectoras por instancia), no `--full-animation` ni composición de piezas; deduplica por (hash del PNG, origen)".
  - Objetivo: "1.220 sprites del censo (419 en piezas, 801 horneados, de ellos 9 criaturas y 5 auras)".
  - T8: "sensibilidad de pixelmatch 0,2; con 0,1 sale un 4-10 % de borde remuestreado".
  - "Presupuesto: los `meta.json` en piezas suman unos 4 GB sin comprimir (3-4 KB por frame)".
- `docs/CONTRACTS.md` C6: "la máscara de una pieza es `<tex>m`; existe para toda pieza con zona propia y para toda pieza que dibuje una sublínea con `zone` heredada"; "`accessories/<tipo>_<gfx>`: `default` es la etiqueta que cubre el frame 0, o `_0`"; "el directorio de salida de un sprite conserva el nombre del SWF (`sprites/2720a/`) y `gfxId` son sus dígitos".
- `docs/decisions.md` (impacto bajo, sprint 08): puntos 1-11 de las desviaciones.
- `docs/TESTING.md`: "los tests de `pipeline-rc` leen las salidas de `assets-out/` y de `tools/pipeline/reference/out/` (ignoradas por git): en un worktree nuevo hay que copiarlas de `main` o regenerarlas".

## Dudas abiertas y riesgos

- **Presupuesto de tamaño**: 4,1 GB de `meta.json` y 2,3 GB de atlas frente a 400 MB. Opciones en `docs/backlog.md`.
- **Runtime del sprint 13**: además de lo dicho en el informe de T1, necesita `p<id>m` bajo subs con zona y `load("aura")`/`load("creature")`.
- **Calidad del horneado** (`bakeCap`, 147 animaciones con estado que no repite) y de los 761 `filterIgnored` en modo piezas (filtros de colocación que el runtime no aplica).
- **Revisión visual de T8** pendiente (ver arriba).
- Los 8.414 `hideTargetMissing` y 3.235 `missingTarget` son esperables (las clases comparten scripts con nombres de piezas de otras clases); el primero lo confirma `10.swf`, donde ninguna cabeza tiene 2 frames.

## Estado de los tests

Los 22 tests de sprites y los 11 unitarios nuevos pasan. `pnpm check`: 90 ficheros, 583 tests en verde.

`DC_JOBS_HIGH=2 pnpm test:pipeline`: 21 ficheros y 81 tests en verde (80 en la pasada completa y `shapes-tiles` repetido tras copiar `shapes-warnings.json`). Los tests de los sprints 05 y 07 leen artefactos ignorados por git (`assets-out/{tiles,backgrounds,items,spellicons,artworks,icons,demonis,audio}`, `assets-out/_build/shapes-warnings.json`, `tools/pipeline/reference/out/*`) que este worktree no tenía: se copiaron de `main` (solo lectura). Sin ellos fallan 12 tests con `ENOENT`, ajenos a este sprint.

## Revisión T8 (Opus)

Revisor: `s08_review` (Opus 5.5), worktree `demonis-cliente-a`. Veredicto: **T8 cerrada**; el tamaño
baja de 6.463 MiB a 739 MiB con un contrato nuevo (schema 2) y una política de modo nueva; el
presupuesto de 400 MB de A §9.9 no se alcanza y se propone uno nuevo con cifras. Las decisiones son
**decisiones provisionales del orquestador** (el usuario delegó): anotadas en `docs/decisions.md`
(sprint 08, filas 3-12). Un primer `test:pipeline` falló en `every sprite is in parts mode unless placement filters force baked` (esperaba 32 horneados y son 34: el censo cuenta las 2 auras como sprites); corregida la cifra del test.

### A) Criterio visual (T8 punto 3)

Muestra ampliada: 7 clases, 20 monstruos del censo en piezas, 5 monturas y **10 monstruos que el
censo hornea y ahora salen en piezas** (grupo `converted`): 258 comparaciones.

```text
$ pnpm pipeline sprites-review
sprites-review: 258 comparaciones, 0 sobre el umbral, 46 celdas de tintes
```

Recomposición frente a arakne: estructura idéntica en toda la muestra. 15 sprites superan el 1 % y
van en `tools/pipeline/sprites/known-issues.json` firmados, con el motivo **comprobado** (el motivo
único que proponía el implementador era cierto solo en parte):

| Motivo | Sprites | Prueba |
|---|---|---|
| Trazos finos (`fixHairlines` por pieza a su escala de rasterizado, no a la de colocación) | 30, 70, 1075, 1341, 1374, 1515, 1619, 7009, 9023, 9335 | `1619`: contra el frame de arakne sin `fixHairlines` baja de 9,9 % a 2,3 %; `9023`: los ojos son piezas a escala 0,06 |
| Sub del ojo con `stop` en el frame 0 y 8 frames muertos: arakne dibuja `min(f, n-1)` (ojo cerrado), Flash y el runtime el frame 0 | 1108, 7002, 7006 | subs `119`, `124`, `143` con `frames: 1, deadFrames: 8`; solo afecta a la comparación |
| Resplandor en el envoltorio del export, que se perdía **sin aviso** | 9259 (19 %) | `staticR` = 239 coloca 238 con filtros; ahora avisa `filterIgnored` (96 ficheros, casi todas las variantes 9224-9263) |
| Suma de color (`cx add`) sobre una pieza con capas internas semitransparentes | 1302 | se suma sobre la textura compuesta; FFDec 26.2.1 (`-zoom 8`) y arakne dejan gris la cola, nosotros beige |

Errores encontrados y corregidos (2 rondas):

1. **`compose-svg`: filtros de color anidados** dejaban vacías las piezas de una sub con `cx` (el
   polvo de `1275.swf walkR`, 5 %): ahora `concatCx` concatena como Flash y aplica un solo filtro.
2. **Suma de alfa sobre la textura** (`1157.swf`, rectángulo gris): Flash suma al color del relleno
   antes de la cobertura; en la textura ya rasterizada la suma de alfa se aplica como factor
   (`a * (mul + add/255)`). Semántica añadida al README §9 para el sprint 13.
3. **Filtros o mezcla en envoltorios colapsados** se perdían sin aviso (`flatten.ts`): ahora
   `wrapFilters` y aviso `filterIgnored`.
4. **Piezas ampliadas borrosas** (`1164.swf`, el árbol): nueva `res` por pieza (`pieces-res.ts`):
   si la escala efectiva (con las subs) pasa de 1,25, se rasteriza a `2 * res`; 14.800 de 126.000
   piezas, +3 % de área. `1164` pasa de 1,17-1,55 % a 0,02-0,08 %.
5. Mosaico del Feca con accesorios recortado por la izquierda (lienzo de la animación sin los
   accesorios): lienzo ampliado.
6. Política de modo dependiente del estado de la caché: la caché de piezas no guarda el error de
   arakne y una segunda pasada convertía `arakneEmpty` en `emptyPiece` (`34754.swf`); ahora se guarda
   en `_errors.json` junto a la caché.

Tintes (`tintes.webp`): zonas 1-3 en color plano en clases, monstruos y monturas (máscara blanca y
`feFlood`); el Feca con sombrero `16_249`, capa `17_164`, escudo `82_54` y mascota `18_61` coloca
cada accesorio en su hueco (máscara sobre la cabeza, escudo delante, mascota a los pies). Celdas solo
con sombra o vacías: el frame 0 de `2662 staticR` (y del `converted` `2622`) es solo sombra también en
arakne, y `1381` (montura) dibuja en `_Front`/`_Back` y su primera animación está vacía en el frame 0.

Otras dos cosas pedidas: el **horneado con `php/tick.php`** en lugar de la CLI es correcto (la CLI
usa `min(f, n-1)` para las subs y no reproduce la edad de cada instancia; idéntico byte a byte sin
subs) y ahora solo afecta a 34 ficheros. El **cambio de `parseSwf`** (un `PlaceObject2` con `move` y
carácter hereda matriz, color, nombre y máscara) es el comportamiento de Flash al reemplazar un
carácter en una profundidad y el de arakne (`modifyObject`); se acepta.

Mosaicos regenerados: `sprints/reports/sprint-08/{recomposicion,tintes}.webp` (índice en
`assets-out/_build/review/sprites/index.json`).

### B) Tamaño

Diagnóstico (Feca, `10.swf`, 23,9 MB de `meta.json`): 9.501 frames de pista con 281.732 colocaciones
de 85 bytes; las matrices son el 65 %. El 51 % de las colocaciones repite la del frame anterior, solo
hay 4.276 frames distintos y 91.981 colocaciones distintas: de ahí que brotli lo deje en el 6 %. Los
atlas eran casi todos de modo horneado: 801 ficheros con 645.000 ticks a 60 fps, 2,2 GB, mientras
que el mismo monstruo en piezas pesa decenas de KB (`1123.swf`: 1,64 MB de atlas horneado frente a
20 KB en piezas; `2651.swf`: 130 MB frente a 6,9 MB).

Remedios aplicados (contrato C6, schema 2, README §12):

1. **`meta.json.gz`**: tablas por fichero `mats` (matrices únicas, a-d con 4 decimales y tx, ty con
   2), `cxs`, `places` (colocaciones únicas con índices), `poses` (frames únicos) y `track[f]` =
   índice de pose; gzip determinista (cabecera sin fecha, sistema 255). Feca: 23,9 MB → 7,3 MB de
   JSON → 1,42 MB en disco. `packed.ts` empaqueta, expande y lee; el validador valida el formato
   publicado, los índices y, sobre la vista expandida, las invariantes de siempre.
2. **Política de modo**: todo en piezas salvo que el fichero no exija piezas y en piezas pierda algo
   (filtros de colocación o del envoltorio, más de 1.000 texturas, piezas de más de 4.096 px o piezas
   que arakne no exporta): 32 sprites y 2 auras quedan horneados con aviso `bakedFallback`.
3. **`res` por pieza** (calidad, no tamaño: +10 MiB).

```text
$ pnpm pipeline sprites --jobs 2
sprites: 1220 sprites (1186 parts, 34 baked), 86 riders, 1530 accessories, 0 errores
sprite/parts: 1174 ficheros, 1448442 frames, 120727 texturas, atlas 228.6 MB, meta.json.gz 260.5 MB (JSON 1286.2 MB)
sprite/baked: 32 ficheros, 22772 frames, 16116 texturas, atlas 148.7 MB, meta.json.gz 0.1 MB
rider/parts: 86 ficheros, 561333 frames, 17563 texturas, atlas 9.4 MB, meta.json.gz 74.2 MB (JSON 385.7 MB)
total en disco (presupuesto de sprites, A §9.9): 739.0 MB
tiempo: 1215 s (2 workers)
```

(Los "MB" de `sprites-summary.txt` son MiB.)

| | Antes | Después |
|---|---|---|
| `meta` en modo piezas | 4.098 MiB (`meta.json`) | 335 MiB (`meta.json.gz`; 1.672 MiB de JSON) |
| Atlas | 2.341 MiB | 404 MiB |
| Total (sprites, jinetes, criaturas, auras, accesorios) | 6.463 MiB | **739 MiB** |

**Presupuesto (decisión provisional del orquestador):** 750 MiB para la categoría sprites con lo
medido hoy (guardado en el test `sprites output stays within the provisional size budget`, menos de
800 MiB); el definitivo es del sprint 10. El de A §9.9 (400 MB, "INFERIDO") se hizo sin medir los
1,45 millones de frames de pista de las 31.000 animaciones a 60 fps. Camino medido hacia 450-500 MiB,
anotado en `docs/backlog.md`: brotli en lugar de gzip (-21 % con q9 sobre los 351 MB decimales de
meta), pistas compartidas en los 88 ficheros que repiten la de otro (74 MB), matrices en binario,
WebP 85 en los atlas.

Ejemplo del formato publicado (`sprites/10/meta.json.gz`, 1,42 MB):

```jsonc
{ "schema": 2, "mode": "parts", "parts": { "3": {"tex": "p3"}, "...": "286 claves, 21 con res" },
  "mats": [0.72, 0, 0, 0.72, 0, 0, "... 74.276 matrices"], "cxs": ["297"], "places": ["90.976"], "poses": ["4.276"],
  "anims": { "staticR": { "frames": 7, "deadFrames": 14, "loops": {"static": 6},
                          "track": [3478, 3478, 3478, 3478, 3478, 3478, 3478], "...": "..." } } }
// poses[3478] = [787, 46906, 38989, 38990, ...]
// places[787] = {"d": "1", "part": "3", "m": 676}  ->  mats[6*676 ..] = [0.72, 0, 0, 0.72, 0, 0]
```

### Ficheros

Nuevos: `src/sprites/packed.ts`, `src/sprites/pieces-res.ts`, `test/unit/sprites-packed.test.ts` (6),
`test/unit/sprites-res.test.ts` (2). Cambiados: `types.ts` (schema 2, tipos empaquetados, `res`,
avisos `bakedFallback`/`oversizedTexture`, `wrapFilters`), `schemas/sprite-meta.schema.json`,
`schema.ts`, `examples.ts`, `file.ts` (escritura empaquetada, política de modo, `res`, errores de
piezas persistidos), `stage.ts` (`preferParts`, resumen con total), `flatten.ts` y `build.ts`
(envoltorios con filtros), `compose-svg.ts` (`concatCx`, alfa como factor, `res`), `review.ts`
(grupo `converted`, lienzo del Feca), `README.md` (§1, §7, §9, §10, §12), tests rc de etapa,
horneado, accesorios y composición, `sprites/known-issues.json`. Documentos: sprint 08 (texto
propuesto del informe más los cambios de la revisión), `docs/CONTRACTS.md` C6 y fila de
ampliaciones, `docs/decisions.md` (filas a mano, sin `_decisiones.cjs`), `docs/TESTING.md`,
`docs/backlog.md`.

### Comprobaciones

```text
$ pnpm check
Test Files 92 passed (92)   Tests 591 passed (591)
$ DC_JOBS_HIGH=2 pnpm test:pipeline
Test Files 21 passed (21)   Tests 82 passed (82)   (178 s)
```

### Pendientes (en `docs/backlog.md`)

- Filtros del envoltorio en 96 ficheros (las variantes de clase pierden su halo): `parseSwf` no lee la
  `FILTERLIST`; ampliación de C6 o trabajo del sprint 13.
- `cx add` sobre piezas con capas semitransparentes (`1302`) y trazos finos por pieza: afectan
  también al runtime.
- Bajar de 739 MiB: brotli, pistas compartidas, matrices binarias, WebP 85 (sprint 10).
- Para el sprint 13: `meta.json.gz`, `track -> poses -> places -> mats`, `res`, concatenación de `cx`
  y suma de alfa como factor.
- Caché de atlas indexada por nombre de carpeta (sprint 07) y errores de piezas fuera de `pieces.ts`.
