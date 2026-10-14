HECHO

# Informe sprint 09, T1: spike de la máquina de efectos

Ejecutor: OPUS (`s09_spike`), rama `main` en `demonis-cliente`. Solo T1; T2 va en paralelo en
`demonis-cliente-a` y no se ha tocado. Decisión completa, IR, semántica, medidas y riesgos en
`docs/adr/0001-maquina-de-efectos.md`.

## Resultado

**La opción A es viable** y se adopta sin cambiar de opción (no hizo falta la alternativa). Los 145
procedurales se exportan al IR y corren en la máquina del spike sin opcode desconocido; los 1.740
casos de prueba (145 efectos, 3 semillas, 4 ángulos) acaban o llaman a `end` antes de 1.200 pasos, y
un paso de 3 efectos a la vez cuesta 0,03 ms de mediana y 0,2 ms en el p95.

Cambio de diseño respecto al texto del sprint (decisión provisional del orquestador, ver abajo): la
máquina no devuelve "símbolo y frame" de clips horneados, sino las **hojas** (formas, morph por ratio,
textos) con su matriz de mundo, su color y sus máscaras. Simula el árbol entero porque el código y la
animación de línea de tiempo están mezclados a todos los niveles (`2900`: los símbolos que pide
`attachMovie` tienen hijos con eventos de clip). Las hojas se hornean como piezas del modo `parts` del
sprint 08 (`p<id>`, `p<id>r<ratio>`).

## Entregables

| Ruta | Qué es |
|---|---|
| `docs/adr/0001-maquina-de-efectos.md` | ADR con el IR, la semántica, la API, las medidas y los riesgos |
| `tools/pipeline/schemas/effect-program.schema.json` | Contrato del IR (`program.json`, schema 1) |
| `tools/pipeline/src/spells/spike/ir.ts` | Tipos del IR (T4 los copia) |
| `tools/pipeline/src/spells/spike/export.ts` | Exportador SWF -> IR (prototipo de `program.ts`, T3) |
| `tools/pipeline/src/spells/spike/vm.ts` | Máquina de referencia (TS puro, sin `node:*`; base de `packages/effects-vm`, T4) |
| `tools/pipeline/src/spells/spike/scenarios.ts` | Entradas de los 5 efectos, lógica mínima por displayType (20/21, 30/31, 40/41) y formato de traza |
| `tools/pipeline/src/spells/spike/{run,strips,schema}.ts` | Runner de trazas y medidas, tiras de frames, validación ajv |
| `tools/pipeline/test/rc/spells-spike.rc.test.ts` + `fixtures/spells-spike-golden.json` | Las 5 trazas aprobadas (resumen sha1 por paso) y validación del esquema |
| `BUILD/review/spells/spike/` | `<gfx>.program.json`, `<gfx>.trace.json` (traza completa por paso), `<gfx>.trace.txt`, `<gfx>-strip.png`, `golden.json`, `perf.json`, `coverage.json` |
| `sprints/reports/sprint-09/spike/<gfx>-strip.webp` | Copias versionadas de las tiras |

Documentos: `sprints/sprint-09-pipeline-hechizos.md` (resultado de T1, pasos de T3, API de T4, trampa
de `MAth`, preguntas 3-8), `docs/CONTRACTS.md` (C6, ampliaciones del sprint 09 y fila del registro),
`docs/decisions.md` (sprint 09, filas 3-8, a mano, sin `_decisiones.cjs`), `docs/backlog.md`.

## Comandos y salidas

```text
$ cd tools/pipeline && npx tsx src/spells/spike/run.ts all
2906: 388 pasos, fin 387, end -, máx 5 hojas, program 6.3 KB (gzip 1.0 KB), traza 91 KB, determinista true, semilla cuenta true, instr 33508, avisos {}, sin resolver {}
1203: 102 pasos, fin 101, end 30, máx 18 hojas, program 9.3 KB (gzip 1.3 KB), traza 68 KB, determinista true, semilla cuenta true, instr 83112, avisos {}, sin resolver {}
2900: 319 pasos, fin 318, end -, máx 35 hojas, program 40.9 KB (gzip 3.7 KB), traza 245 KB, determinista true, semilla cuenta true, instr 126232, avisos {}, sin resolver {}
101: 187 pasos, fin 186, end 84, máx 33 hojas, program 12.8 KB (gzip 1.6 KB), traza 279 KB, determinista true, semilla cuenta true, instr 110921, avisos {}, sin resolver {}
1013: 122 pasos, fin 121, end 82, máx 49 hojas, program 120.0 KB (gzip 27.4 KB), traza 240 KB, determinista true, semilla cuenta true, instr 1678, avisos {}, sin resolver {}
perf {"effects":["2900","2906","101"],"steps":1600,"p50ms":0.031,"p95ms":0.185,"p99ms":0.206,"maxms":0.675,"maxLeaves":76}
coverage: 145 ficheros, 0 errores de exportación, 0 fuera de esquema, 1740 ejecuciones, 1692 acaban (remove) antes de 1200, 1188 llaman a end, 1740 acaban o llaman a end, 34 opcodes, IR 4.07 MB (gzip 0.67 MB)
sin resolver {"undefined.sin":108,"undefined.random":708,"MovieClip._end":12,"undefined.removeMovieClip":24,"undefined.cos":360,"attachMovie.cercle":216}
avisos {"ignored:GAC.applyColor":1716,"filters":288}
ni remove ni end

$ npx tsx src/spells/spike/strips.ts
2906: 16 pasos, 3 piezas -> ...\assets-out\_build\review\spells\spike\2906-strip.png
1203: 16 pasos, 2 piezas -> ...\1203-strip.png
2900: 16 pasos, 6 piezas -> ...\2900-strip.png
101: 16 pasos, 4 piezas -> ...\101-strip.png
1013: 16 pasos, 19 piezas -> ...\1013-strip.png

$ npx vitest run --project pipeline-rc spells-spike
 ✓ pipeline-rc test/rc/spells-spike.rc.test.ts (2 tests) 177ms

$ pnpm check
 Test Files 92 passed (92)   Tests 591 passed (591)
```

Todo lo "sin resolver" es comportamiento de Flash, no un hueco de la máquina: `MAth`/`math` en SWF 7
(`213`, `317`, `909`, `902`), `this._end()` (errata de `401`), `_parent.move.removeMovieClip()` cuando el
cliente ya ha sustituido `move` por `shoot` en la misma profundidad (`601`, `611`) y `attachMovie("cercle")`
sin ese export en `911`. Los `GAC.applyColor` (`1200`) no hacen nada en Flash desde un efecto.

Medidas adicionales (scripts de un solo uso en el directorio temporal, no versionados):

- Opcodes fuera del IR en los 237 sprites `special` y en `o1`/`o4`/`o6`: ninguno tras añadir `Delete`
  y `Delete2` (las librerías de objetos tenían 1 `Delete`).
- Exportador sobre esos 240 SWF enteros: 0 errores, 744 MB de JSON y 171 MB con gzip (riesgo 5 del ADR).
- Piezas que necesitan los 145 procedurales: 1.255 formas, 3.123 morph por ratio (68 ficheros, máximo
  357 en `1207.swf`) y 3 textos o botones.
- Líneas: `vm.ts` 1.794 con el formato de Biome (1.634 sin blancos ni comentarios), `export.ts` 576,
  `ir.ts` 205.

## Trazas de los 5 efectos

Revisadas a ojo con las tiras (16 pasos repartidos por efecto, recompuestos desde las piezas de arakne):

| Efecto | displayType | `end` | `remove` | Qué se ve |
|---|---|---|---|---|
| `2906` | 11 | no | 387 | globo rojo que sube con el viento, cuerda en péndulo de 3 clips, se desvanece |
| `1203` | 30 | 30 | 101 | proyectil en parábola, destello al impactar, chispas que se dispersan y se apagan |
| `2900` | 11 | no | 318 | cohete que sube y estalla en chispas; el frame de `feux` depende de `level` |
| `101` | 11 | 84 | 186 | estrellas azules que rebotan y polvo que cae |
| `1013` | 51 | 82 | 121 | criatura con ojos en espiral sobre `cellTo`, burbujas y chispas, se disuelve |

Tiras: `sprints/reports/sprint-09/spike/{2906,1203,2900,101,1013}-strip.webp`. Las apruebo como trazas
de referencia: son coherentes con el código desensamblado (tiempos de `end` y `remove` iguales a los
frames de `this.end()` y `removeMovieClip()`, el péndulo de `2906`, la parábola del cliente en `1203`,
`gotoAndStop(level + 1)` de `feux` en `2900`, el frame 0 vacío de `1013` antes de `onLoadInit`).

## Decisiones provisionales del orquestador

El usuario delegó las decisiones. Ninguna sustituye a la opción A (firmada); todas concretan el contrato
y están en `docs/decisions.md` (sprint 09, filas 3-8) y en las preguntas abiertas del sprint:

1. **Salida por hojas**: `VisibleClip = {piece, m, cx?, mask?, masks?}` en lugar de
   `{symbol, frame, m, alpha}`; piezas `p<id>`/`p<id>r<ratio>` como el sprint 08.
2. **API del anfitrión**: `createEffect` con `displayType`, `x`, `y` y ganchos `setOnInit`/`setOnEnterFrame`
   (`setProp`, `getProp`, `call`); evento `timeout` además de `end`, `remove` y `sound`.
3. **Mayúsculas como Flash**: SWF 7 o superior distingue; los `MAth` de 9 ficheros dan `undefined`.
   Corrige una suposición del sprint (todos los procedurales son SWF 7, 8 o 12).
4. **`GAC.*` no hace nada** desde un efecto, como en Flash.
5. **IR del SWF entero** para hechizos; recorte y compresión para sprites `special` y objetos.
6. **Trazas aprobadas** como resumen sha1 por paso (formato en `scenarios.ts`).

## Desviaciones del contrato

- La salida y la API de T4 cambian como dicen las decisiones 1 y 2 (texto del sprint actualizado).
- T3 ya no hornea frames de los símbolos que pide `attachMovie`: hornea las hojas como piezas (texto
  del sprint actualizado). El ejemplo de `spell-meta` del sprint no cubre ese caso; queda anotado bajo
  el ejemplo para que lo cierre T3 (T2 es dueño de `spell-meta.schema.json`).
- El spike vive en `tools/pipeline/src/spells/spike/` (no en `packages/effects-vm`) para no adelantar
  el test primero de T4 ni chocar con los ficheros de T2.

## Qué necesitan T3 y T4

- **T3**: portar `spike/export.ts` a `src/spells/program.ts` sin cambiar el formato; hornear las hojas
  como piezas (`exportPieceTextures`, con los ratios que aparecen en `place` y `modify`); validar con
  `spike/schema.ts`; el único `attachMovie` sin export es `cercle` de `911` (tampoco existe en el SWF).
- **T4**: `packages/effects-vm` con la semántica del ADR, tipos copiados de `spike/ir.ts` y `vm.ts` como
  referencia; los 4 tests de unidad en rojo primero; el de trazas compara con
  `spells-spike-golden.json` usando los escenarios de `spike/scenarios.ts`; el de los 145 usa el
  displayType por exports, 3 semillas y 4 ángulos.

## Riesgos (detalle en el ADR)

Fidelidad sin oráculo que ejecute AS (solo revisión visual); orden dentro de un frame tomado de Ruffle
sin verificar; filtros de `2116` no representados; IR de sprites `special` y objetos demasiado grande sin
recorte; la lógica real por displayType es del sprint 18; 4 efectos nunca se borran y dependen del corte
de 20 s.
