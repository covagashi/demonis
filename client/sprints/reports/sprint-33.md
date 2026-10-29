HECHO

# Sprint 33: comparación funcional con las capturas del Flash

Estado: **HECHO** (29-oct-2026), tras la revisión final (`sprint-33-final.md`). Hechas T1 a T5. El usuario estaba ausente
la mayor parte del día: las preguntas abiertas se aplicaron con su opción provisional (las tres de impacto bajo). Sin CI
de GitHub (`[skip ci]`); verificado en local en Linux (Ally).

**Dependencias.** 32 en `HECHO` (`docs/flash-retirement.md` firmado; capturas del Flash en `fixtures/visual/flash/panels/`,
hechas el 28-oct-2026 en Windows).

| Tarea | Ejecutor | Commit (merge) | Estado |
|---|---|---|---|
| T1 pares Flash/propia y `pairs.json` | `s33_t1` (Sonnet 5.5) | `262d6904` (`90939276`) | HECHO (38 pares; `conquest` sin captura propia) |
| T2 capturas en vivo con el mismo estado | `s33_t2` (Sonnet 5.5) | `264d162b` | HECHO (43 capturas; PNG reducidos a 256 colores por el orquestador, 25 a 8 MB) |
| T3 revisión por pantalla | `s33_t3-a`, `s33_t3-b`, `s33_t3-c` (Opus 5.5) y orquestador (unión) | `35616a37` | HECHO (0 P0) |
| T4a errores E1 y E4 (interfaz) | `s33_t4a` (Sonnet 5.5) | `d7620dd8` | HECHO |
| T4b errores E2, E3 y E5 (game-core) | `s33_t4b` (Sonnet 5.5) | `29cc5165` (`bd3c6dc1`) | HECHO |
| T5 documentación de la referencia visual | `s33_t5` (Sonnet 5.5) | `c139eb57` | HECHO |

Detalle en `sprint-33-t1.md`, `sprint-33-t2.md`, `sprint-33-t4a.md`, `sprint-33-t4b.md` y `sprint-33-t5.md`. Las tres
revisiones de T3 se escribieron por grupos (a: antes del juego y personaje; b: mundo y social; c: monturas, Gladiatrool,
pelea y conquista) y el orquestador las unió en `docs/parity/review.md`, renumerando sus huecos a H56 a H72 y sus
errores a E1 a E5.

## Qué hay

- `pnpm parity-pairs` (`tools/bot/scripts/parity/pairs.ts`): compone un par Flash/propia por pantalla, con la captura en
  vivo cuando existe; idempotente. 38 pares en `fixtures/visual/parity/*.jpg`.
- Proyecto Playwright `parity-live` (`apps/desktop/e2e/parity/live.spec.ts`): 43 capturas en vivo contra el Docker con
  `Dcuno`, en el mapa de cada captura del Flash, en `fixtures/visual/parity/live/`; deja el mundo como estaba.
- `docs/parity/review.md`, sección «Comparación con el Flash (sprint 33)»: 39 pantallas, 148 diferencias (67 `diseño`,
  38 `hueco`, 6 `error` que son 5 distintos, 28 `extra`, 9 `noAplica`), ningún P0. Columna «Ref. Flash» rellena en
  «Revisión por pantalla» (solo `queue` sigue pendiente).
- Huecos nuevos H56 a H72 (2 P1: trueque con PNJ H60 e inventario de la montura H64; 15 P2) en `docs/backlog.md`,
  «Sprint 33: comparación con el Flash».
- Errores E1 a E5 arreglados con test primero (salida en rojo en los informes de T4a y T4b): pestaña «Búsqueda» pasa a
  «Misión»; nombre de la casa desde `H.h`; los `Im` con `<b>` salen en negrita; nombre de la montura visible en la fila
  del cercado con dos insignias; sin líneas «-1 sale del estado» al entrar en pelea. Capturas del HUD de pelea
  regeneradas (ya no tienen esas líneas) y una nueva, `sprint33-park-row-badges`, revisadas con Read.
- `docs/visual-capture.md` §6 y §7: la referencia del Flash es funcional, sin `pixelmatch` ni el 6 % de las peleas.
- Sprint 18 cerrado en `HECHO`: la comparación de la pelea con el Flash (T4 paso 8) la cubre T3, sin P0.

## Comandos ejecutados (en `main`, tras unir todo)

```
pnpm parity-pairs                     parity-pairs: 38 pares; 8 sin tocar; 1 sin captura propia (conquest)
node sprints/_decisiones.cjs . --check     docs/decisions.md al día
pnpm check                            verde: 460 ficheros, 3723 tests (tras regenerar assets-out)
playwright test --project=parity-live (T2, Docker arrancado)   13 passed
xvfb-run -a playwright test --project=ui (Docker arrancado)     138 passed, 2 failed (18 min)
  repetidos sueltos: sprint15 login to world        passed (fallo de sesión puntual con la máquina cargada)
                     sprint31 release @release (7)  passed con TMPDIR=/var/tmp (en /tmp: error -122, tmpfs lleno)
```

## Incidente: `assets-out` borrado

El commit de T4a incluyó el enlace simbólico `client/assets-out` de su worktree (el `.gitignore` solo ignoraba
`assets-out/` como carpeta) y, al unir la rama, git sustituyó la carpeta real (no versionada, sin copia) por el enlace.
Arreglo: `a74de2c4` quita el enlace y el `.gitignore` pasa a `/assets-out` (cubre también el enlace). La carpeta se
regeneró entera (`s33_assets`, Sonnet 5.5, unas 3 horas): `lang-translate merge`, `pipeline all --skip-verify`, las
etapas fuera de `all` (`data-demonis`, `demonis-*`, `item-prices`, `itemstats-extra`, `shapes-demonis`,
`sprites-riders`, `sprites-accessories`, audio, `ui-art`, `ui-inventory`, `panels-map`), `demonis-modern-terrain` y
`publish` (39.971 ficheros, 2,5 GB). Registros en `/var/tmp/s33_log_*.log`.

## Desviaciones y decisiones

- Preguntas 1 a 3 con su opción provisional: se cierra sin `queue`; los 6 tests SSIM del proyecto `ui` se borran; lo
  que quitó la maqueta y es útil se trata como `diseño` con nota (tres notas para el usuario en `review.md`: filtro por
  tipo de hechizo, cinco opciones del Flash y estadísticas de la montura en el cercado).
- T3 en tres revisores Opus en paralelo en vez de uno, por tamaño (39 pantallas); escribían fuera del árbol y el
  orquestador unió sus tablas.
- Pares: 38 y no 32 (extras con captura propia reutilizada de una pantalla afín, anotado en `pairs.json`).
- Capturas en vivo que no reproducen el estado del Flash (victoria frente a derrota, nivel 200 frente a 11, trueque con
  PNJ frente a intercambio entre jugadores, otra casa): sus valores no se comparan (informe de T2).

## Pendiente

- Revisión final hecha (`sprint-33-final.md`): HECHO, con un arreglo de documentación (H58, H60 y H67).
- `pnpm test:pipeline` (proyecto `pipeline-rc`): 18 tests en rojo en 9 ficheros por recuentos de antes del pack
  1.8.102 (por ejemplo, `lang/es` 16.119 frente a 12.744 en `census.rc.test.ts` y `data-maps.rc.test.ts`, del
  14-oct-2026) y ficheros que no están en esta máquina (`kb_en_1141.swf`, `reference/out/spellops.txt`, entorno de
  `langdump`). No los causa este sprint; línea en `docs/backlog.md`.
- El test `sprint31 release @release` necesita más espacio del que deja el tmpfs de `/tmp`: lanzarlo con
  `TMPDIR=/var/tmp/...`. Línea en `docs/backlog.md`.
