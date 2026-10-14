HECHO

# docs-sync-2: propuestas del sprint 09 (T3, T5) y preparación de los sprints 13 y 18

Ejecutor: Opus 5.5 (`docs_sync2`), worktree `demonis-cliente-a`, rama `carril-a`. Solo documentos
protegidos y `docs/backlog.md`; ningún cambio de código.

## Aplicado

| Origen | Propuesta | Dónde |
|---|---|---|
| 09-T3 | Entregables: módulos del exportador (`ir`, `program-analysis`, `program-pieces`, `program-file`, `object-programs`) y `OUT/tiles/programs/<id>/` | sprint 09, «Entregables» |
| 09-T3, T5 | `spell-meta`: `ProgramSymbol` `{program: true, frames}` en los procedurales; `program` también con `needsProgram` (9 desviados y 76 aproximados), compatible con `anchor`; botones como sprites de su estado *up*; `hasProgram` en 230 | sprint 09, sección `spell-meta`; C6 «Ampliaciones (sprint 09, T3 y T5)» |
| 09-T3 | Paso de T3 (objetos hechos, 288 sprites `special` al sprint 13 con 181 MB / 39 MB) y checks (`{911: ["cercle"]}`, 34 opcodes más `GoToLabel`); resultado de T3 | sprint 09, T3 |
| 09-T3 | Decisiones 1 a 5 y 7 (la 6 va en las filas 2 y 7) | filas 09-26 a 09-31; filas 09-2 y 09-7 completadas |
| 09-T5 | Filas 20 a 25 ya estaban; se corrige la referencia «preguntas 11 a 16» del resultado de T5 (son 20 a 25), la 23 recoge el invariante `anchor`/`needsProgram` relajado y la 25 nombra los sprints 13 y 18 | sprint 09 |
| 09-T2/T5 | Fila 18 (`1481` como `ignoredExport`) marcada «Sustituida por la 24» | sprint 09, fila 18 |
| 09-T5 | C6: «Un efecto con `needsProgram` se reproduce con su `program.json`»; regla de pintado de `cx` para los sprints 13 y 18; tiempos de horneado frente a programa (`2068`); `tiles/programs/` en el árbol; tipos del IR en `src/spells/ir.ts`; dos filas del registro (09 T3 y 09 T5) | `docs/CONTRACTS.md` |
| 09 | Párrafo «Hechizos» en «Assets» | `docs/ARCHITECTURE.md` |
| 08 (para el 13) | `meta.json.gz` schema 2, lectura `track -> poses -> places -> mats/cxs`, `res` con escala `1 / res`, máscaras `<tex>m` bajo subs, concatenación de `cx` y suma de alfa plegada; `load` con `creature` y `aura`; anclaje del jinete `c<id>` con `m` y `ml` | sprint 13: «Ampliación de C6», T1, T5, T6, «Fuera de alcance», «Trampas» |
| 08, 09-T3 (para el 13) | Halos perdidos de las variantes 9224-9263 y sprites `special` sin programa publicado | preguntas 13-5 y 13-6 (T1 las decide con medidas) |
| 08, 09-T5 (para el 13) | Suma de alfa y lectura por índices | preguntas 13-7 y 13-8 |
| 09-T4, T5 (para el 18) | Sección «Efectos del sprint 09»: qué camino usa cada efecto (259 horneados, 145 procedurales, 85 con los dos), superficie pública de `effects-vm` (`createEffect`, `setOnInit`/`setOnEnterFrame` antes del primer `step()`, `step`, `VisibleClip`, eventos, `diag`), regla de `cx`, `end` un paso después en el programa (`2068`), `displayType` del servidor, casos aceptados y mipmapping | sprint 18: contexto, «Ampliación de C6», T3, T4, «Trampas» |
| 09-T4, T5 (para el 18) | Programa frente a horneado, interfaz de `effects-vm`, suma de alfa y diferencia de un paso | preguntas 18-6 a 18-9; fila 18-1 actualizada |

`docs/backlog.md`: la entrada de docs-sync-1 sobre la T3 queda tachada; las de T5 remiten a C6 y a
las preguntas nuevas; sección nueva «Sincronización de documentos (docs-sync-2)» con los 7 objetos
procedurales de mapa, que el sprint 12 sigue dibujando en su frame 1 aunque ya tienen programa.

## No aplicado

- El texto de `docs/decisions.md` propuesto por la T5 con filas 11 a 16: esas filas ya estaban en el
  sprint como 20 a 25 (docs-sync-1 numeró 11 a 19 con la T2).
- Sprint 12: no se toca (ver backlog).

## Comprobaciones

```text
$ node sprints/_decisiones.cjs .
1 10 172
$ node sprints/_decisiones.cjs . --check
docs/decisions.md al día
$ grep -c "—" (documentos tocados)
0 en todos
$ pnpm check
Checked biome, tsc y dependency-cruiser sin errores
Test Files  97 passed (97)   Tests  613 passed (613)
```
