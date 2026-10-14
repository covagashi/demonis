HECHO

# Sprint 09, T2: horneado de efectos de línea de tiempo, paramétricos y sin AS

Ejecutor: Sonnet 5.5 (`s09_bake`), worktree `demonis-cliente-a`, rama `carril-a`. La T1 (decisión sobre los procedurales) la hace otro agente; esta tarea deja marcados los paramétricos que no encajan en el patrón de ancla (`needsProgram`) para que T3 los recoja. No incluye T3 ni T4.

```text
pnpm pipeline spells --jobs 2
spells: 344 horneados de 489 efectos (309 timeline, 33 parametric, 2 noAs; 145 procedural pendientes de T3), 0 errores
```

## Qué se hizo

- Etapa `spells` (`tools/pipeline/src/spells/`: `bake`, `symbols`, `anchor`, `file`, `file-worker`, `stage`, `schema`, `cache`, `coverage`, `review`, `README.md`) y contrato `schemas/spell-meta.schema.json` (con validador ajv e invariantes).
- Reutiliza el pipeline del sprint 08 (aplanado, alcanzabilidad, `playback.simulate`, arakne por ticks) con un perfil de hechizo: `this.end()` es `end`, `x.removeMovieClip()` es `remove`, las anclas de posición no cuentan como `script`.
- Símbolos horneados: la raíz del SWF y los exports `shoot`, `move`, `duplicate`, `effect`, `effet` (los iguales salen como `{alias}`).
- `php/spell-tick.php`: copia de `tick.php` con `h` (instancias borradas que no se dibujan). `tick.php` no cambia.
- Anclas: 24 de los 33 paramétricos mueven un solo clip a `cellFrom` o `cellTo` (`anchor` y `anchorOffset` por símbolo). 9 se desvían (`needsProgram`): lista abajo.
- Herramienta de revisión: `pnpm pipeline spells-review` (mosaico en `assets-out/_build/review/spells/efectos.png`, 22 efectos, 12 ticks por fila). Revisada a ojo: los efectos se dibujan completos y legibles; no sustituye a T5.

## Checks nombrados (`test/rc/spells-bake.rc.test.ts`)

```text
DC_JOBS_HIGH=2 pnpm vitest run --project pipeline-rc spells
 Test Files 1 passed (1)   Tests 4 passed (4)
```

1. `309 timeline, 33 parametric and 2 noAs effects have a meta`: valida cada meta (esquema, invariantes, texturas en el atlas, sha1 del censo) e `index.json`.
2. `1009.swf is parametric anchored at cellFrom ...`: sonidos `poupee_vodoo2` en 84 y 120, `end` en 207, `remove` en 309; `anchorOffset` [0,6; 0]; 310 ticks.
3. `207 timeline effects export exactly shoot, move, duplicate and effect`.
4. `end events total 138 and remove events total 406 across all effects`: ver desviación 1.

Unitarios nuevos: `test/unit/spells-script.test.ts` (5) y `test/unit/spells-playback.test.ts` (5: borrado de efecto y de clip anidado, y sin cambios para sprites).

```text
pnpm check                          -> 94 ficheros, 601 tests en verde
DC_JOBS_HIGH=2 pnpm test:pipeline   -> 22 ficheros, 86 tests en verde (189 s)
```

## Recuentos y tamaño

| Concepto | Valor |
|---|---|
| Efectos horneados | 344 (309 timeline, 33 parametric, 2 noAs) |
| Ticks grabados / texturas | 34.641 / 23.944 |
| Anclados / desviados a T3 | 24 / 9 |
| Con `special` (scripts no reproducidos) / `randomized` | 72 / 38 |
| Atlas / `meta.json` | 245,9 MB / 1,3 MB |
| `assets-out/spells/` en disco | 247,2 MB |
| Tiempo (2 workers, caché de render fría) | 474 s |

**Supera el presupuesto de A §9.9 (150 MB, "INFERIDO") y todavía faltan los símbolos de los procedurales (T3).** Mayores: `2924` 23,2 MB (1.017 ticks sin repetir), `37161` 9,9 MB, `2923` 8,8 MB, `2922`, `2921`, `2919`. Palancas medidas sobre `2924/atlas-0.webp` (3,93 MB con q92): q85 3,30, q80 2,96, q80 con alfa 90 3,25 (-25 % con q80); escala 1 en vez de 2 quitaría un 75 %. Decisión provisional del orquestador: se deja q92 y escala 2 (coherente con sprites) y se pospone al sprint 10; anotado en `docs/backlog.md`. Caché local `.pipeline-cache/` 2,4 GB. Sin procesos vivos al terminar; PHP y Java dentro de los límites de `config.ts`.

## Paramétricos desviados a procedurales (`needsProgram: true`, para T3)

| SWF | Parámetros | Motivo |
|---|---|---|
| 2022 | angle, cellFrom | lee `angle` y desplaza `cellFrom.y` |
| 604 | angle, level | rotación y escala por `angle` y `level` |
| 612 | level | escala por `level` |
| 805 | level | escala por `level` |
| 814 | angle | rotación por `angle` |
| 912 | angle, cellFrom, cellTo | `angle` y dos anclas con desplazamiento |
| 709 | cellFrom, cellTo | dos clips anclados a celdas distintas |
| 807 | cellFrom, cellTo | `cellFrom` y `cellTo` en el mismo clip |
| 2045 | cellFrom, cellTo | asignaciones en acciones de clip |

Estos efectos llevan igualmente su horneado como escenario por defecto (sin mover nada a las celdas), para que haya meta. Los 24 anclados incluyen algunos con `special` o `randomized` por scripts ajenos a los parámetros (por ejemplo `1010`, `1012`, `1014`, con `gotoAndPlay(random(n))` fijado a 0): el horneado es aproximado y la lista completa está en `BUILD/spells-summary.txt` (`special`, `randomized`) para que T3 y T5 decidan cuáles pasan al programa.

## Decisiones provisionales del orquestador y desviaciones

1. **El 138 del test 4 son cadenas `end`, no llamadas.** A §6.2 cuenta 138 apariciones de la cadena `end` (131 llamadas `this.end()` y 7 lecturas o escrituras de una variable `end` en `202`, `302` y `507`) en 116 ficheros. Los eventos reales son 131 (115 ficheros; hay además un `this._end()` mal escrito que no hace nada). El test lleva el nombre del sprint y comprueba las dos cifras (138 y 116 cadenas; 131 sitios cubiertos), más 406 `remove` en 274 ficheros (todo `removeMovieClip`: 311 `_parent`, 60 `this`, 22 `_parent._parent`, 11 `this._parent`, 2 `_parent.move`).
2. **Cobertura por sitios y no por eventos.** Los eventos se repiten en cada ciclo y en cada símbolo; el test cuenta sitios de llamada (publicados, en frames muertos o huérfanos), como el 9.6 de sprites, y los compara con el total por clase de `src/spells/coverage.ts`; los procedurales se suman por las llamadas del censo.
3. **Los `f` de los eventos son los del clip colocado.** La raíz de un SWF suele ser un frame vacío y otro que coloca el clip y se para; el primer tick vacío sin eventos se descarta (`leadIn`), de modo que `1009.swf` da 84, 120, 207 y 309. Un frame vacío por dentro (clip ya colocado) no se descarta.
4. **`remove` con alcance.** Se resuelve con el nivel de anidamiento del clip que lo ejecuta: sin `scope` borra el efecto y corta la grabación; con `scope: "clip"` el clip desaparece desde ese tick y `spell-tick.php` no lo dibuja.
5. **`anchorOffset` y no una traslación horneada.** Algunos autores colocaron el clip ancla lejos del origen (`2021`: 395,35 y 282,35); el AS lo sustituye por la celda. El meta publica la posición del origen del clip en las coordenadas de los frames y el runtime la alinea con la celda.
6. **`GAC.applyAnim` no termina la grabación** en un hechizo (a diferencia de un sprite); `applyColor` y `applyAccessory` (`315`, `2917`, `35391`, `37131`) no tiñen: el horneado sale sin tinte.
7. **`gfx` puede ser cadena** (`transition.swf`): carpeta `spells/transition`.
8. **`1481.swf`** (raíz vacía, 18 animaciones de personaje) queda con aviso `ignoredExport`; el aviso `emptySymbol` sale 14 veces, todos legítimos (raíz vacía en efectos que solo dibujan en `shoot` o `move`, y `1481`).
9. **Cambios en código compartido de sprites**, siempre tras el perfil de hechizo y sin cambiar su salida (los tests rc de sprites siguen verdes): `script.ts` (`ScriptCtx.spell`, `findAnchors`, efecto `remove`), `reach.ts`, `build.ts` (opción `spell`), `playback.ts` (`SimOptions.spell`, `hidden`, `removed`), `types.ts` (`RemoveEvent`, `BakedEvent` con `remove`) y `tick-render.ts` (parámetro `script`). Efecto secundario: cambia `spritesCacheTag()`, así que la próxima pasada completa de `sprites` regenera los atlas (anotado en el backlog).
10. Avisos `gotoOutOfRange` (5: `1014`, `2019`, `2030`, `702`, `714`): `gotoAndPlay(random(n)+k)` con destinos fuera de los frames alcanzables; el evento se descarta como en sprites.

## Dudas abiertas

- Presupuesto de `spells/` (ver arriba).
- Qué hacer con `1481.swf`.
- `tick-render.ts` ignora las líneas `W` de PHP (filtros que arakne no implementa): el aviso `filterIgnored` no se emite (también en sprites).

## Texto propuesto para documentos protegidos

- `sprints/sprint-09-pipeline-hechizos.md`, T2, check 4: "end events total 131 (138 cadenas `end` en 116 ficheros; 7 son variables de `202`, `302` y `507`) and remove events total 406". Tabla de `spell-meta`: añadir `leadIn`, `loopFrom`, `boundsPx`, `anchorOffset`, `needsProgram`, `randomized`, `special`, `{alias}` y `scope: "clip"` en `remove`; `gfx` entero o nombre.
- Paso 3 de T2: "el desvío incluye todo uso de `angle`, `level`, `params`, `_ACTION`, las dos celdas a la vez, desplazamientos, anclas en acciones de clip, más de un clip ancla o ancla anidada; el meta lleva `needsProgram: true` y un horneado por defecto".
- `docs/CONTRACTS.md`, C6: "`spells/<nombre>/meta.json` sigue `schemas/spell-meta.schema.json`; símbolos `root`, `shoot`, `move`, `duplicate`, `effect`, `effet`; ver `tools/pipeline/src/spells/README.md`".
- `docs/decisions.md` (impacto bajo, sprint 09 T2): puntos 1 a 8 de las decisiones anteriores.
