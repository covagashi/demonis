HECHO

# Sprint 32: paridad final y retirada del cliente Flash

Estado: **HECHO** (28-oct-2026), etiqueta `v1.0.0`. Hechas T1 a T8 y la revisión final (`s32_final`, Opus 5.5) con
una sola ronda. La firma de T7 la delegó el usuario («toma la decisión heurísticamente»): se firmaron las
recomendaciones de T7, ajustadas a que el servidor no tiene jugadores (sin convivencia, C7 no aplica; ver «Firmas» en
`docs/flash-retirement.md`). El usuario estaba ausente: las preguntas abiertas se decidieron por heurística y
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
| T7 plan de retirada del Flash | orquestador (Opus 5.5) | `07fde9e8` y `sprint-32: paridad final` (en `main`) | HECHO (firma delegada) |
| T8 traducción del lang al español | `s32_t8` (Sonnet 5.5) y lotes `tra` a `trd` (Haiku 5.5) | `462bdd10` (`fd36a81b`), lotes `25e07ebb`, `6dad18ff`, `17e1ff03`, `d81d3246`; unión `d247df5b` | HECHO (7198/7198 claves) |
| Revisión final, ronda 1 | `s32_final` (Opus 5.5) | `ec3daa97` (en `main`) | HECHO, sin ronda 2 |

Detalle en `sprint-32-t1.md` a `sprint-32-t8-trd.md` y `sprint-32-final.md`.

## Qué hay

- `pnpm parity` y `docs/parity/protocol.md`: 428 filas (257 `ok`, 33 `sinGolden`, 0 `falta`, 138 `excluido`, 0
  `desconocido`), código 0. `exclusions.json` tiene 139 entradas firmadas: las 72 exclusiones (grupos A1 a A5) y los 67
  huecos P1 y P2 diferidos (grupo B), que siguen en `docs/backlog.md`.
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
$ pnpm test:golden                               11 passed (path-parity con la captura del Flash, ver abajo)
$ pnpm parity                                    428 filas; 257 ok, 33 sinGolden, 0 falta, 138 excluido; código 0
$ pnpm pipeline lang-translate check --strict    7198/7198 (100,0 %); 0 fallos de glosario
$ scan-package --all                             OK 290 ficheros, 303827155 bytes
```


## Captura del Flash para `path-parity` (después del cierre)

El mismo 28-oct-2026, con el permiso del usuario («hazlo»), se grabó la sesión del oráculo que faltaba desde el sprint 11
sin Windows: el Flash de `Demonis/03-retro` con Proton dentro de un Xvfb, manejado con `xdotool` y pasando por
`oracle-proxy record`. Resultado: `fixtures/golden/move/flash-oracle.jsonl`, con 28 `GA001` del Flash en los mapas 10000
(13), 7411 (7) y 6 (8), y `path-parity` da `exact=28 sameLength=0 mismatches=0`: nuestro A* elige los mismos caminos que
el Flash. Cómo repetirlo y qué hubo que resolver (fuentes de Flash, límite de almacenamiento, firma `ù` de los paquetes
del cliente) en `tools/oracle-proxy/CAPTURAS.md`, apartado 4. `config.json` del Flash se creó solo para la sesión y se borró.

```
$ pnpm exec tsx tools/bot/scripts/path-parity.ts fixtures/golden/move
muestras=28 ignoradas: pelea=0 rechazadas=0 sinMapa=0
exact=28 sameLength=0 mismatches=0
$ pnpm test:golden        Test Files 6 passed; Tests 11 passed
$ pnpm parity             428 filas; 260 ok, 30 sinGolden, 0 falta, 138 excluido, 0 desconocido; código 0
$ pnpm check              Test Files 459 passed; Tests 3714 passed
```

## Pendiente

- Fase 3 de la retirada (solo el cliente nuevo en la descarga pública): cuando C4 y C6 se repitan en Windows.
- Windows y macOS (sprint 31, T9) y la medida de rendimiento en el PC de referencia (pregunta 7).
- Opcionales de la revisión final en `docs/backlog.md`.
