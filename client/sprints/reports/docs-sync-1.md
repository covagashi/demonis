HECHO

# docs-sync-1: propuestas pendientes de los informes 00 a 09

Ejecutor: Opus 5.5 (`docs_sync`), rama `main`. Solo documentos protegidos y `sprints/_decisiones.cjs`; ningún cambio de código de producción.

## Aplicado

| Informe | Propuesta | Dónde |
|---|---|---|
| 01 | Contraseña en claro en `accounts.pass` (comprobado en `01-login/.../Password.java:8-19`), cuentas con `dctest` | `docs/TESTING.md` |
| 02 | T7 paso 3 y tabla de tests: `coverage.golden.test.ts` en el proyecto `protocol-golden`; criterios con `pnpm test:golden` | `sprints/sprint-02-protocolo-base.md` |
| 02, 03 | Proyectos `protocol-golden` y `transport-golden` | `docs/TESTING.md` |
| 03 | `connect?` en `NodeTcpTransportOptions` y check de plazo sin salir de 127.0.0.1; ubicación de `replay.golden.test.ts` y `replay-fixture.golden.spec.ts`; `test:ui` con 8 tests | `sprints/sprint-03-transporte-electron.md` |
| 03 | Fallo de escritura de `store`/`secrets` contestado `corrupt`/`unavailable` (estado real; `ioError` va al backlog) | `docs/ipc.md` |
| 03 | Exclusión de e2e y goldens con `--exclude` porque Vitest 3 no combina negaciones de `--project` | fila 03-5 |
| 04 | Tests con capturas en `reduce.golden.test.ts` y `bot-enter.golden.test.ts`; `admin` con `expect` y sin respuesta rechaza con `AdminTimeoutError` | `sprints/sprint-04-login-entrada.md`, `docs/TESTING.md` (fila «Escenario») |
| 04 | Decisiones provisionales 2 a 5 de la revisión final (`xxx`, `Intent`, goldens, doble envío, código del sistema en `LinkState`) | filas 04-5 a 04-9 |
| 06 | `AUA` = 20, `lang` = 2.785 sin `VERSION`, 10.168 KiB, nombre `<id>_<fecha>[X].json`, mapa 7787 aceptado con aviso, búsqueda con o sin `X` | `sprints/sprint-06-pipeline-datos.md` |
| 06 | Decisiones provisionales 1 a 3 (UTF-8 en `Push`, nombre con `X`, 7787) | filas 06-4 a 06-6 |
| 08, 09 | Filas que solo estaban en `decisions.md` (08-4, 7, 9 a 12; 09-3 a 10) llevadas a la tabla de su sprint | sprints 08 y 09 |
| 11 | Filas 11-4 a 11-9, que solo estaban en `decisions.md` | `sprints/sprint-11-nucleo-mapa.md` |
| 09-T2 (`carril-a`) | Check 4 (138 cadenas, 131 sitios), paso 3 (qué desvía a `needsProgram`), campos nuevos de `spell-meta` | `sprints/sprint-09-pipeline-hechizos.md` |
| 09-T2 | C6 «Ampliaciones (sprint 09, T2)» y fila del registro | `docs/CONTRACTS.md` |
| 09-T2 | Decisiones 1 a 8 y presupuesto de `spells/` (q92 y escala 2 hasta el sprint 10) | filas 09-11 a 09-19 |

Las propuestas de 07, 08, 08-T1, 09-T1, 09-T4 y 11 (CONTRACTS, ARCHITECTURE, TESTING) ya estaban aplicadas; solo faltaba llevar sus filas de decisiones a las tablas de los sprints. Las de la T2 tocan ficheros que no chocan con la fusión de `carril-a` (esa rama no edita documentos protegidos salvo `docs/backlog.md`). Remiten a `spell-meta.schema.json` y `src/spells/README.md`, que solo existen en `carril-a` hasta que se fusione.

## Descartado u obsoleto

- 02, punto 3 (nombres de kind del sprint 15): el sprint 15 ya usa `char.created`, `char.createError`, `char.deleteError` y `account.secretQuestion`.
- 02-T1, duda 2 (familia `game` en C3): ya está en la lista de familias.
- 02, punto 4 (dos negaciones de `--project`): resuelto, porque `pnpm check` usa ahora una sola negación con comodín (`!*-rc`).
- 03, `ioError` en `docs/ipc.md`: no se añade al contrato porque el código no lo tiene; queda en el backlog.
- 09-T2, punto 9 (cambios en código compartido de sprites) y punto 10 (avisos `gotoOutOfRange`): son notas de implementación, no decisiones; el punto 9 ya está en el backlog de `carril-a`.

## `_decisiones.cjs`

La causa de que regenerar borrara filas era que la fuente (las tablas «Preguntas abiertas» de los sprints) no tenía las filas añadidas a mano en `decisions.md`. Se sincronizaron las tablas de los sprints 08, 09 y 11 con el `decisions.md` vigente, así que el script no necesitaba cambiar de lógica. Se le añadió una cabecera que dice cuál es la fuente y el modo `--check`, que sale con código 1 si `decisions.md` no coincide. `sprints/README.md` lo documenta.

```text
$ node sprints/_decisiones.cjs . --check      # antes de añadir filas nuevas, contra HEAD
docs/decisions.md al día
$ node sprints/_decisiones.cjs . && git diff --stat docs/decisions.md
 docs/decisions.md | 18 ++++++++++++++++++   (solo inserciones: 03-5, 04-5..9, 06-4..6, 09-11..19)
$ node sprints/_decisiones.cjs . && node sprints/_decisiones.cjs . --check
docs/decisions.md al día                       (regenerar dos veces no cambia nada)
```

## Backlog

Se quitaron las entradas resueltas (UTF-8 en `Push` sin anotar, cifras del sprint 06, `_decisiones.cjs` desincronizado, texto propuesto del 7787). Sección nueva «Sincronización de documentos (docs-sync-1)» con lo pendiente: `ioError`, el patrón `out/` demasiado amplio y las propuestas de la T3 del sprint 09 (`carril-a`), que no se aplicaron porque la rama no está fusionada ni revisada.
