HECHO

# Informe sprint 09: pipeline de hechizos (consolidado, con la revisión visual de T5)

Ejecutor de T5 y del consolidado: OPUS (`s09_visual`), worktree `demonis-cliente-a`, rama `carril-a`
(con T1, T2, T3, T4 y la revisión de T4). Informes de cada tarea:

| Tarea | Ejecutor | Estado | Informe |
|---|---|---|---|
| T1 spike de la máquina de efectos | OPUS (`s09_spike`) | HECHO | [sprint-09-t1.md](sprint-09-t1.md), ADR [0001](../../docs/adr/0001-maquina-de-efectos.md) |
| T2 horneado de línea de tiempo, paramétricos y sin AS | SONNET (`s09_bake`) | HECHO | [sprint-09-t2.md](sprint-09-t2.md) |
| T3 exportador del programa JSON | SONNET (`s09_program`) | HECHO | [sprint-09-t3.md](sprint-09-t3.md) |
| T4 máquina de efectos (`packages/effects-vm`) | SONNET (`s09_vm`), revisión OPUS (`s09_vmreview`) | HECHO | [sprint-09-t4.md](sprint-09-t4.md) |
| T5 revisión visual | OPUS (`s09_visual`) | HECHO | este informe |

```text
pnpm pipeline spells --jobs 2
spells: 489 efectos (309 timeline, 33 parametric, 2 noAs, 145 procedural), 0 errores
```

## Resultado del sprint

Los 489 efectos de `clips/spells` se publican sin SWF en `OUT/spells/<gfx>/`: 344 horneados (T2), 145
procedurales como `program.json` más piezas (T3) que ejecuta `packages/effects-vm` (T4), y desde T5
otros 76 horneados aproximados que llevan también su programa. Los 7 objetos procedurales de mapa
salen en `OUT/tiles/programs/` (T3). Los sprites `special` quedan para el sprint 13 (T3, backlog).

## T5: revisión visual

### Qué se revisó

`pnpm pipeline spells-review` (reescrito en `tools/pipeline/src/spells/review.ts`) dibuja tiras de 16
pasos de 30 efectos fijos (`T5_SELECTION`), 10 por clase, con el `displayType` real del hechizo
(`spells.spriteinfo` de `Demonis/00-kit/db-1.43.7/demonis_game.sql`) cuando existe:

- **Línea de tiempo**: 108, 206, 2003, 1213, 4800 y cinco aproximados (705, 1101, 511, 1001, 2019).
- **Paramétricos**: anclados 1009, 309, 2005, 505; anclados y aproximados 2068, 1010; desviados 604,
  912, 709, 2045.
- **Procedurales**: 1214 (botones), 2116 (filtros), 1207 (357 morph), 1210 (160 hojas), 911
  (`cercle`), 601 (nunca se borra), 213 (`math`), 202, 2040 (proyectil), 306 (displayType 21).

Lo horneado se dibuja con los frames del atlas; lo que tiene programa se ejecuta con
`packages/effects-vm` (proceso aparte, `packages/effects-vm/test/support/review-traces.ts`) y se
recompone con las piezas del atlas publicado, que es lo que pintará el sprint 18. Los 15 efectos con
los dos caminos llevan las dos tiras, una encima de otra. Cruz gris = origen del efecto, cruz roja =
destino (200 px a 30 grados).

Tiras (media escala, WebP):

- [t5-timeline.webp](sprint-09/t5-timeline.webp)
- [t5-parametric.webp](sprint-09/t5-parametric.webp)
- [t5-procedural.webp](sprint-09/t5-procedural.webp)
- Comparaciones horneado frente a programa: [t5-511.webp](sprint-09/t5-511.webp),
  [t5-1001.webp](sprint-09/t5-1001.webp), [t5-604.webp](sprint-09/t5-604.webp),
  [t5-709.webp](sprint-09/t5-709.webp)

A tamaño completo en `assets-out/_build/review/spells/t5/` (`<gfx>-bake.png`, `<gfx>-vm.png`,
`t5-<clase>.png`, `index.json` con pasos, `end`, fin y avisos de cada uno).

Contraste con FFDec 26.2 (`java -Xmx1536m`, export de frames de sprite; FFDec no ejecuta AS, así que
solo sirve para las partes de línea de tiempo): `202` (bola negra inicial, garras y fundido: igual
que la máquina), `108` (frames 9, 18, 35, 60 frente al horneado), `309` (siluetas negras: igual que el
horneado) y `511` (las zarzas de `DefineSprite_7` son continuas; la tira de la máquina las muestra
igual de cerca, ver abajo).

### Veredicto por efecto

Los 30 se ven completos y coherentes con su código; los tiempos de `end` y `remove` coinciden con los
frames de `this.end()` y `removeMovieClip()`. Detalle de lo que no es trivial:

| Efecto | Qué se ve | Juicio |
|---|---|---|
| 705, 1101, 2068, 1010 | horneado y programa iguales salvo las variantes de `random` | bien |
| 511 | el programa funde las zarzas (`_alpha` 150 menos 1,3) y se borra en 147; el horneado no funde y queda en bucle sin `remove` | horneado aproximado: pasa a programa |
| 1001 | el programa funde la raíz entre 118 y 137; el horneado no | horneado aproximado: pasa a programa |
| 604 | cartas en línea (`duplicate`) y rayo en el destino girado por `angle` | bien tras corregir la suma de alfa en la tira |
| 709 | el programa pone la elipse en `cellFrom` y el pilar en `cellTo`; el horneado, los dos en el mismo sitio | el programa es lo correcto |
| 912, 2045 | calavera y bola que viajan del origen al destino | bien |
| 1214 | tres muñecos que aparecen junto al destino y se funden | bien (botones corregidos) |
| 2116 | tornado de anillos blancos sin resplandor | aceptado: filtros no representados |
| 911 | bola, destello y anillo amarillo; sin `cercle` | aceptado: como Flash |
| 601 | proyectil y chispas; `end` en 19 y `timeout` en 1.199 | aceptado: nunca se borra, como en Flash |
| 213 | chispas amarillas; `math.sin(0)` sin efecto | aceptado |
| 202 | bola negra, garras y luz que se funde | bien (igual que FFDec) |

Lo aceptado está en `tools/pipeline/spells/known-issues.json` (8 entradas: 2116, 911, 601, 213, 511,
1001, 1056, 1481).

### Correcciones (una ronda)

1. **Botones de `1214` (exportador).** Los tres (138, 149, 156) no son zonas de clic: su registro
   tiene la misma forma en los cuatro estados (banderas `0x0f`), así que se ven. Como hoja salían
   vacíos (arakne no exporta botones). `exportProgram` convierte ahora cada botón en un sprite de un
   frame con los registros del estado *up* (`buttonIR` en `program.ts`); las formas 136, 114 y 154 se
   hornean como piezas. Ningún otro procedural ni objeto de mapa tiene botones; las trazas aprobadas no
   cambian.
2. **Código de clips de un frame repetido en el horneado (`sprites/playback.ts`).** Un clip de un solo
   frame que sigue en marcha volvía a ejecutar su frame en cada tick: el `playSound` de la raíz de
   `1001` salía 150 veces, y lo mismo en 25 efectos más (`1100` y `505` sin programa). En Flash un clip
   de un frame no vuelve a entrar en su frame (ADR 0001). Corregido solo con el perfil de hechizo, para
   no cambiar la salida de sprites (backlog). Test primero en `test/unit/spells-playback.test.ts`:

   ```text
   × spell playback > runs the code of a one-frame clip only once (T5)
   + "f": 1, "id": "a", "type": "sound" ... (un sonido por tick)
   Tests  1 failed | 5 passed (6)
   ```

   y en verde tras la corrección (`Tests 6 passed (6)`).
3. **Horneados aproximados con programa (`file.ts`).** Ver la decisión 4.
4. **Suma de alfa en la recomposición (`review.ts`).** La tira de `604` pintaba rectángulos rojos: una
   suma de alfa (`aa` 80 y 107) aplicada a toda la textura de la pieza. En Flash solo afecta a lo que
   cubre la forma; la revisión la pliega en el multiplicador (decisión 6), y queda como regla para el
   sprint 18.

### Decisiones provisionales del orquestador

1. **`_alpha` en 8.8: 50, no 49,609375.** Sin oráculo que ejecute AS. Medido: con la variante citada de
   Flash (`trunc(v * 255 / 100) / 256`) los 230 programas, con 2 ángulos cada uno, acaban y llaman a
   `end` en los mismos pasos (460 de 460); solo cambian alfas en menos de un 0,4 % (244 trazas). Se queda
   como Ruffle y no se tocan las trazas aprobadas.
2. **Orden dentro del frame: el de Ruffle.** Ninguna diferencia visible en las 30 tiras ni frente a
   FFDec; se acepta (riesgo 2 del ADR).
3. **Botones como sprites de su estado *up*** (corrección 1).
4. **Los 76 horneados aproximados llevan programa.** Todo efecto no procedural con `special` (72) o
   `randomized` (38), salvo los 9 desviados (ya lo llevaban) y los sprites huérfanos, sale con
   `needsProgram: true`, `program.json`, piezas en el mismo atlas y aviso `approximateBake`; el
   horneado queda como escenario por defecto (como en los desviados de T3) y con `anchor`, el ancla
   describe solo el horneado (se relaja el invariante `anchor`/`needsProgram`). Motivo: el horneado no
   ejecuta `onClipEvent` ni `SetProperty` (fundidos de `511` y `1001`), no ve un `RemoveSprite` de
   `_parent` (`511` en bucle) y fija las tiradas. Los 85 programas nuevos acaban o llaman a `end` antes
   de 1.200 pasos en 1.020 ejecuciones (test nuevo de `effects-vm-rc`). Coste: 230 programas, 8,0 MB de
   JSON, y unos 6 MB más de atlas.
5. **`1481.swf` y `1056.swf` son sprites de personaje huérfanos** en `clips/spells` (animaciones
   `staticR`, `walkR`..., `GAC.applyAnim`): ningún hechizo los usa (`spells.sprite`) y los buenos están
   en `clips/sprites/`. Se publica su raíz como hasta ahora, sin programa (`ORPHAN_SPRITES`).
6. **Suma de alfa de `cx` sobre una pieza**: `a' = a * (am + aa / 255)`, exacto con rellenos opacos.
   Regla para el pintado del sprint 18 (y del 13 con piezas de sprites).

## Comandos y salidas

```text
$ pnpm pipeline spells --jobs 2                     # tras las correcciones (horneado recalculado, 497 s)
spells: 489 efectos (309 timeline, 33 parametric, 2 noAs, 145 procedural), 0 errores
con programa además del horneado (needsProgram): 85
  paramétricos desviados: 9: 2022 604 912 612 709 814 2045 805 807
  horneado aproximado (special o random, T5): 76: 315 2917 705 2021 2068 1008 ...
programas: 230, JSON 8.0 MB, piezas 8848 (formas 1910, morph 6938, textos o botones 0)
avisos: {"approximateBake":76,"emptyPiece":92,"gotoOutOfRange":5,"emptySymbol":14,"ignoredExport":4,
         "divertedToProcedural":9,"programFilters":1,"unresolvedAttach":1}     # arakneEmpty 3 -> 0 (botones)

$ pnpm pipeline tiles-programs
tiles-programs: 7 objetos procedurales con programa, 0 errores

$ pnpm pipeline spells-review
1214: dt 51, 172 pasos, fin 171, end 12, máx 76 hojas
601: dt 31, 1200 pasos, fin 1199, end 19, máx 36 hojas
...                                                  # 21 efectos con programa
spells-review: 30 efectos (timeline 15 tiras, parametric 16 tiras, procedural 10 tiras)

# sonidos repetidos por tick en los meta.json (script de un solo uso): 26 símbolos antes, 0 después

# _alpha 50 frente a 49,609375 (script de un solo uso, props.ts parcheado y restaurado con git checkout)
runs 460 fin/end distinto 0 solo trazas distintas 244

$ pnpm check
Checked 428 files. No fixes applied.
no dependency violations found (420 modules, 1478 dependencies cruised)
Test Files  97 passed (97)   Tests  613 passed (613)

$ DC_JOBS_HIGH=2 pnpm test:pipeline
Test Files  24 passed (24)   Tests  91 passed (91)     (179 s)

$ npx vitest run --project effects-vm-rc
✓ effects-vm traces > 5 spike effects match the approved golden traces
✓ effects-vm traces > every procedural effect finishes or ends before 1200 steps   (19 s)
✓ effects-vm traces > every needsProgram effect finishes or ends before 1200 steps (7 s)
Tests  3 passed (3)
```

El primer intento de `test:pipeline` falló en `programs use only the 37 known opcodes` (35 en vez de
34): los programas de los efectos de línea de tiempo traen `GoToLabel`, que es uno de los 37. El test
comprueba ahora 34 en los procedurales y `GoToLabel` como único añadido.

## Recuentos y tamaño

| Concepto | T3 | T5 |
|---|---|---|
| Efectos con programa | 154 (145 + 9) | 230 (145 + 9 + 76) |
| JSON de programas | 4,3 MB | 8,0 MB |
| Piezas de programa | 4.848 (3 botones vacíos) | 8.848 (1.910 formas, 6.938 morph, 0 botones) |
| Atlas de `spells/` | 252,2 MB | 258,1 MB |
| `assets-out/spells/` en disco | 262 MB | 272 MB |
| Ticks horneados | 34.641 | 34.641 (sin cambios) |

Disco libre al terminar: 49 GB. Sin procesos vivos (la primera pasada de `spells` se paró a mano para
formatear `playback.ts` antes de recalcular la caché, y se comprobó que no quedaba ningún `node` ni
`php` de este árbol).

## Desviaciones del contrato

- El check de T5 pide GIF o tiras: son tiras PNG (16 pasos) con copias WebP a media escala; los
  GIF no aportan más para revisar y pesan más.
- `needsProgram` ya no es solo de paramétricos (decisión 4): cambian el invariante de `schema.ts`, la
  comprobación de `spells-bake.rc.test.ts` y las cifras de `spells-program.rc.test.ts` (145 + 9 + 76
  programas; opcodes y destinos de `attachMovie` sobre los 230).
- `effects-vm-rc` lee ya los programas de `OUT/spells/` (T3) en lugar de los del spike, y suma el test
  `every needsProgram effect finishes or ends before 1200 steps`.
- No se regenera el golden: los 5 efectos aprobados siguen idénticos (ninguna corrección les afecta).

## Pendientes (a `docs/backlog.md`)

- Pintado de la suma de alfa en el sprint 18 (y 13), con su caso aproximado (rellenos
  semitransparentes).
- El mismo bug de código de clips de un frame puede estar en sprites; el sprint 10 lo comprueba.
  `playback.ts` cambia otra vez `spritesCacheTag()`.
- Tiempos: el horneado descarta el primer tick vacío y el programa no (`end` un paso después en
  `2068`); el sprint 18 no debe mezclarlos.
- displayType real frente al de las pruebas (`1013` es 11 en la base de datos y el spike lo prueba
  con 51).
- Piezas muy reducidas (escala 0,07 en `511`) se ven punteadas al reducir la textura: mipmapping o
  rasterizado a la escala de uso en runtime.
- Tamaño de `spells/` (unos 272 MB frente a 150 MB de A §9.9): sprint 10.

## Texto propuesto para documentos protegidos

**`docs/decisions.md`**, sprint 09 (filas nuevas, impacto bajo, decisión provisional del orquestador, T5):

```text
| 09 | 11 | ¿`_alpha = 50` lee 50 o 49,609375? | 50, como Ruffle. Con la variante citada de Flash los 230 programas acaban y llaman a `end` en los mismos pasos (460 de 460 ejecuciones); no se tocan las trazas aprobadas. Decisión provisional del orquestador (T5) |
| 09 | 12 | Orden dentro del frame (`load` frente a DoAction, padre frente a hijo) | El de Ruffle; ninguna diferencia visible en 30 efectos ni frente a FFDec. Decisión provisional del orquestador (T5) |
| 09 | 13 | Los 3 botones de `1214.swf` | Son gráficos (misma forma en los 4 estados): el exportador convierte cada botón en un sprite de un frame con su estado *up*. Decisión provisional del orquestador (T5) |
| 09 | 14 | ¿Qué horneados `special` o `randomized` pasan a programa? | Los 76 no procedurales con `special` o `randomized` (sin los 9 desviados ni los sprites huérfanos): `needsProgram`, `program.json` y piezas; el horneado queda como escenario por defecto y el ancla, si la hay, lo describe solo a él. Decisión provisional del orquestador (T5) |
| 09 | 15 | `1481.swf` y `1056.swf` | Sprites de personaje huérfanos en `clips/spells` (ningún hechizo los usa; los buenos están en `clips/sprites/`): se publica su raíz, sin programa. Decisión provisional del orquestador (T5) |
| 09 | 16 | ¿Cómo se pinta la suma de alfa de `cx` sobre una pieza? | Plegada en el multiplicador, `a' = a * (am + aa / 255)` (en Flash solo afecta a lo que cubre la forma). Regla para el pintado de los sprints 13 y 18. Decisión provisional del orquestador (T5) |
```

**`docs/CONTRACTS.md`**, C6 y registro de cambios:

```text
| 11-oct-2026 | C6 | `spells/<gfx>/meta.json`: `needsProgram` también en los horneados aproximados (`special` o `randomized`, 76 efectos), compatible con `anchor` (el ancla describe solo el horneado); los botones del SWF van en `program.json` como sprites de un frame (estado *up*), no como hojas; la suma de alfa de `cx` se pinta plegada en el multiplicador, `a' = a * (am + aa / 255)` (sprint 09 T5, provisional del orquestador) | 09 T5 |
```

En C6, junto a `spells/`: "Un efecto con `needsProgram` se reproduce con su `program.json`; su
horneado es solo el escenario por defecto."
