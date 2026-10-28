PARCIAL

# Sprint 32: paridad final y retirada del cliente Flash

Estado: **PARCIAL** (28-oct-2026). Hechas T1 a T6 y T8, T7 con la propuesta escrita y sin firma, y la revisión final
(`s32_final`, Opus 5.5) con una sola ronda. Lo único que impide `HECHO` es la firma del usuario en T7 (exclusiones,
diferidos, exención del cambio de mapa, criterios, fechas y pasos E1 a E10 de `docs/flash-retirement.md`, sección «Para
firmar»); sin ella no hay etiqueta `v1.0.0`. El usuario estaba ausente: las preguntas abiertas se decidieron por heurística y
van marcadas como «decisión». Capturas revisadas por el ejecutor y el orquestador, aprobadas por delegación del usuario
(24-oct-2026). Sin CI de GitHub (`[skip ci]`); verificado en local en Linux.

**Dependencias.** 00 a 31 en `HECHO` o `PARCIAL` con sus huecos en `docs/backlog.md`.

| Tarea | Ejecutor | Commit (merge) | Estado |
|---|---|---|---|
| T1 inventario de protocolo y tabla de paridad | `s32_t1` (Sonnet 5.5) | `33e7b8e8` (`7810a6e7`) | HECHO |
| T2 inventario de pantallas del Flash | `s32_t2` (Sonnet 5.5) | `b849ee9e` (`f77dcb53`) | HECHO |
| T3 revisión de paridad y decisión de huecos | `s32_t3` (Opus 5.5) | `62879784` (`d544d799`) | HECHO (11 P0, escalados y resueltos en T4) |
| T4.1 huecos P0 `eL`, `ZS`, `al`, `YRC`, `GDD`, `EW` | `s32_t4.1` (Sonnet 5.5) | `2a49d2e5` (`ed1123aa`) | HECHO |
| T4.2 huecos P0 `Gc`, `Gt`, `Oa`, `GDO`, `eUK` | `s32_t4.2` (Sonnet 5.5) | `41659000` (`e061f454`) | HECHO |
| T4.3 huecos P0 `OC\|` y `Gf` | `s32_t4.3` (Sonnet 5.5) | `c3df5fff` (`5551b30e`) | HECHO |
| T5 importador del Héroes Flash | `s32_t5` (Sonnet 5.5) | `5c841312` (`bd43caf2`) | HECHO (falta probarlo con la carpeta real, C7) |
| T6 banco de rendimiento y resistencia | `s32_t6` (Sonnet 5.5) | `c149b799` (`49096fbb`) | HECHO (resistencia en verde tras T4.3) |
| T7 plan de retirada del Flash | orquestador (Opus 5.5) | `07fde9e8` (en `main`) | PARCIAL: sin firma |
| T8 traducción del lang al español | `s32_t8` (Sonnet 5.5) y lotes `tra` a `trd` (Haiku 5.5) | `462bdd10` (`fd36a81b`), lotes `25e07ebb`, `6dad18ff`, `17e1ff03`, `d81d3246`; unión `d247df5b` | HECHO (7198/7198 claves) |
| Revisión final, ronda 1 | `s32_final` (Opus 5.5) | `ec3daa97` (en `main`) | HECHO, sin ronda 2 |

Detalle en `sprint-32-t1.md` a `sprint-32-t8-trd.md` y `sprint-32-final.md`.

## Qué hay

- `pnpm parity` y `docs/parity/protocol.md`: 428 filas (257 `ok`, 33 `sinGolden`, 67 `falta`, 71 `excluido`, 0
  `desconocido`). Los 67 `falta` son P1 y P2, están en `docs/backlog.md` y se proponen como diferidos en el grupo B de «Para
  firmar»; las 72 exclusiones de `exclusions.json` esperan la firma (grupos A1 a A5).
- Inventario de pantallas del Flash (`docs/parity/panels.md`) y revisión por pantalla (`docs/parity/review.md`) sin P0
  abiertos: los 11 P0 se implementaron en T4.1 a T4.3 con parser, reducer, test y golden real.
- Importador del Héroes Flash en Ajustes: vista previa, «Reemplazar» o «Combinar» con confirmación, solo ficheros regulares
  de hasta 1 MB y claves de lista blanca; nunca toca credenciales.
- Banco de rendimiento (`perf`) y prueba de resistencia (`soak`) de Playwright, fuera del proyecto `ui`; la resistencia sale con
  0 `unknown`, 0 `malformed` y 0 desconexiones.
- Lang español traducido entero (7198 claves) con glosario de nombres oficiales y correcciones a mano en
  `tools/pipeline/lang-es-manual.json`.
- `docs/flash-retirement.md`: fases 0 a 3, criterios C1 a C9 medidos, pasos E1 a E10, vuelta atrás y anuncio en español y
  francés.
- Goldens de login, cuenta y entrada (pendientes desde el sprint 01) grabados con el bot contra el Docker.

## Revisión final

Siete hallazgos arreglados con test o comando: el importador podía colgarse leyendo una FIFO; `GDO` de un objeto de cercado
sin durabilidad salía `malformed`; dos líneas de golden construidas a mano (ahora capturas reales); los goldens de login,
cuenta y entrada no existían; T8 dejaba nombres de objeto incoherentes en 27 textos; `sprint03` y `docs/CONTRACTS.md` no
recogían `window.dc.importer`; y el lang traducido reordenaba el diario de misiones (dos capturas y un e2e del sprint 29).

## Verificación final

```
$ pnpm check
 Test Files  459 passed (459)
      Tests  3710 passed (3710)

$ pnpm test:e2e                                  23 passed, 56 tests (18,3 min)
$ xvfb-run -a pnpm exec playwright test --project=ui
  6 skipped (SSIM contra el Flash, sin capturas del Flash)
  142 passed (18,7 min)
$ pnpm test:golden                               1 failed | 10 passed (solo path-parity, falta captura del Flash)
$ pnpm parity                                    428 filas; 257 ok, 33 sinGolden, 67 falta, 71 excluido; código 1
$ pnpm pipeline lang-translate check --strict    7198/7198 (100,0 %); 0 fallos de glosario
$ scan-package --all                             OK 290 ficheros, 303827155 bytes
```

`pnpm parity` termina en 1 hasta que se firmen las exclusiones y los diferidos de T7.

## Pendiente

- T7: firma del usuario (sección «Para firmar» de `docs/flash-retirement.md`). Con ella el sprint pasa a `HECHO` y se etiqueta
  `v1.0.0`.
- C7: importar la carpeta real del Héroes Flash del usuario.
- `path-parity golden`: captura del oráculo con el cliente Flash (`fixtures/golden/move`).
- Windows y macOS (sprint 31, T9) y la medida de rendimiento en el PC de referencia (pregunta 7).
- Opcionales de la revisión final en `docs/backlog.md`.
