# Sprint 28, T1: informe de capturas de doble clase, Prestigio y conjuntos

Fecha: 24-oct-2026. Ejecutor: `s28_t1` (Sonnet). Rama del worktree: `worktree-agent-a23ae2b48ee730a43`.

## Qué se hizo

- Script `tools/bot/scripts/record-sprint28.ts` (modelo: `record-sprint27.ts`, utilidades de `sprint20-lib.ts`). Dos sesiones de
  `dctest1`/Dcuno contra el Docker real, goldens C9 anonimizados (`dump` elimina `BA`/`BAT`):
  - Sesión 1: `LEVEL 200`, `ITEM 2469 1` (anillo) equipado con `OM<guid>|2`, doble clase, Prestigio, ciclo de conjuntos, errores,
    pelea (`SPAWN 31,2,2`, `attackGroup`, colocar y «listo», `xL0`/`xS0`/`xE2` dentro, `ENDFIGHT 1`) y deja creado el conjunto 1
    (`xE1|3|Otro` + `xS1`).
  - Sesión 2 (reconexión): ráfaga de entrada con `xC1`/`Os1`, luego `YDQ` y `YPR|OPEN` para el escenario; `xD1`.
- Ficheros: `fixtures/golden/demonis/{dualclass-choose-remove,prestige-open,prestige-after-stats}.jsonl`,
  `fixtures/golden/item/{quickset-cycle,quickset-login,quickset-errors}.jsonl` y `fixtures/scenarios/sprint28-classes.jsonl`
  (105 líneas, 88 in: entrada al mundo en nivel 200 con el conjunto 1 `Otro` y un anillo equipado, más `YDQ`/`YDC` y `YPR|OPEN`/`ZPR|S`/`ZPR|C`).
- Cambio en `tools/bot/src/flows/worldSnapshot.ts`: `COLUMNS` gana `prestige`, `prestige_xp` y `prestige_accounted_xp`. Sin ellas la
  restauración dejaba el XP de Prestigio ganado en la pelea (0 a 30) y `accounted_xp` subido (7407232000 a 7407232030). Comprobado por SQL.
- Desviaciones del sprint: el paso 2 usa `dctest1` (única cuenta GM; `dctest7` no puede mandar `LEVEL`), con `LEVEL 200` sobre sí mismo.
  La consola de admin usa `CAPITAL 1`, no `BACAPITAL 1` (el bot antepone `BA`). Nivel original de Dcuno: 10 (xp 19709, kamas 2992,
  capital 45, prestigio 0/0/7407232000); restaurado y verificado por SQL. Conjuntos de Dcuno: 0 filas al terminar.
- `restoreWorld` para y arranca el game en cada corrida (4 corridas más una restauración de reparación del Prestigio). No hubo OOM.
  No se pararon los contenedores al terminar (lo hace el orquestador).

## Pendiente

- Paso 5 (oráculo con el cliente Flash): no hay Flash aquí. No se ha confirmado qué manda el loader real para abrir «Classe secondaire»
  y Prestigio; se asumen `YDQ` y `YPR|OPEN` del sprint (el servidor los acepta).
- No capturado: Prestigio con rango mayor que 0 (`ZPR|S` con `bonus` distinto de ceros); en nivel 200 y rango 0 el `bonus` son ceros.
  El `ZPR|C` sí trae los 10 rangos. Tampoco se probó el antirrebote (< 300 ms) ni la lista permitida vacía.
- `pnpm check`: 348 ficheros de test pasan y falla 1, `packages/game-core/test/selectors/worldMap.test.ts`, por falta de
  `assets-out/lang/es/maps.json` (no versionado; solo está en el árbol principal). Ajeno a T1. Los goldens nuevos hacen que vitest
  escriba 6 snapshots nuevos (`unknown`) en `golden.test.ts.snap`: **no se commitearon** (revertido con `git checkout`); T2 y T3 los
  regenerarán al añadir parsers. Con `CI` activo vitest los rechazaría hasta entonces.

## Comandos y salida

```
cd client && pnpm install
DOCKER_HOST=unix:///run/user/1000/podman/podman.sock pnpm exec tsx tools/bot/scripts/record-sprint28.ts
```

Recuento de líneas `"dir":"in"` por fichero (todas > 0):

| Fichero | in |
|---|---|
| dualclass-choose-remove | 13 |
| prestige-open | 3 |
| prestige-after-stats | 3 |
| quickset-cycle | 24 |
| quickset-login | 85 |
| quickset-errors | 68 (incluye la pelea) |
| scenarios/sprint28-classes | 88 |

`biome check tools/bot` limpio.

## Diferencias entre el servidor real y el sprint

Los formatos coinciden con los del sprint salvo lo anotado. El Kotlin mezcla francés y español en los textos.

### `YDC`

Real: `YDC|8|0|1,2,3,4,5,6,7,9,10,11,12,21,22,23,24,25,26,27` (principal 8, sin secundaria); tras elegir 22:
`YDC|8|22|1,2,...,27`. La lista permitida solo excluye la principal; no cambia al haber secundaria. `YDC` llega siempre el último de cada
`YDQ`/`YDS`/`YDR`, también tras un error. Secuencia real:

| Petición | Respuesta, en orden |
|---|---|
| `YDQ` | `YDC` |
| `YDS\|22` | `SL22017~3~_;22019~3~_;...;141~1~_;...` (lista completa, con los hechizos de la 22), `cs`, `YDC` |
| `YDS\|23` con secundaria | `cs`, `YDC` (sin `SL`) |
| `YDR` | `SL141~1~_;142~1~3;...;1908~1~_;`, `Ow299\|10099`, `As...`, `ZPR\|S\|...`, `cs`, `YDC` |

`YDS` no manda `As`, `Ow` ni `ZPR|S` (el sprint solo cita `SL` y `cs`); `YDR` sí manda `Ow`, `As` y `ZPR|S` entre `SL` y `cs`. Los
hechizos de la secundaria entran en `SL` con ids de cinco cifras (`22017`) y nivel `3`.

Textos `cs` (color `#B9121B`, con `<b>`):

- Elegir: `cs<font color='#B9121B'><b>Double classe active :</b> 8 / 22.</font>` (en francés; id principal / id secundaria).
- Elegir con secundaria: `cs<font color='#B9121B'><b>Doble clase :</b> ya hay una clase secundaria definida.</font>`
- Quitar: `cs<font color='#B9121B'><b>Double classe supprimee :</b> 0 punto(s) de hechizos reembolsado(s).</font>` (mezcla).

### `ZPR|S`

`ZPR|S|38|Dcuno|200|0|10|0|3703616000|3703616000|0|1|0,0,0,0,0,0|100,10,0,0,0,0` (charId, nombre, nivel 200, rango 0, máximo 10, xp 0,
necesaria 3703616000, restante 3703616000, porcentaje 0, activo 1, bonus todo ceros, siguiente `100,10,0,0,0,0`). Coincide con el sprint
campo a campo. Diferencias de contexto:

- `charId` y nombre no se anonimizan (`Dcuno`, 38), como en los sprints 21, 26 y 27.
- Tras una pelea el xp sube: `...|0|10|30|3703616000|3703615970|0|1|...` (restante = necesaria menos xp; el porcentaje se queda en 0).
- Llega en más sitios que los citados: dos veces en la ráfaga de entrada (antes y después de `As`), tras cada `As` (`CAPITAL`, `OM`
  de equipar y desequipar, `xL` que equipa, fin de pelea), tras `YDR` y en cada `YPR|OPEN`/`YPR|STATE`. Al terminar la pelea llega la
  secuencia `GE`, `OQ`, `Ow`, `As`, `ZPR|S`, `Ow`, `As`, `ZPR|S`.
- `YPR|OPEN` devuelve `ZPR|S` y `ZPR|C`; `YPR|STATE` solo `ZPR|S` (se pidieron con 600 ms de separación).
- `prestige-after-stats`: `CAPITAL 1` genera `Ow299|10099`, `As...`, `ZPR|S...` y un `BAT` que el golden descarta.

### `ZPR|C`

`ZPR|C|38|1;3703616000;100,10,0,0,0,0;|2;4629520000;150,20,0,0,0,0;|3;5555424000;200,30,5,0,0,0;|4;7407232000;250,40,5,0,0,0;|5;9259040000;300,50,10,0,0,1;|6;11110848000;350,60,10,0,0,1;|7;14814464000;400,70,15,0,0,1;|8;18518080000;450,80,15,0,2,1;|9;25925312000;500,90,20,10,2,1;|10;37036160000;600,100,20,20,3,1;`

Coincide con la configuración del sprint (10 rangos, mismos requisitos y bonus). La clave cosmética va vacía: cada rango acaba en `;`.

### `xC`, `Os`, `OrA`, `OrR`, `OrM`, `cs`

- Crear o guardar: `xC0|1|Prueba` y `cs<font color='#B9121B'>Ensemble « Prueba » registrado por el servidor.</font>`. `xS` sobre uno
  existente y `xE` que lo renombra (`xC0|2|Renombrado`) dan el mismo par.
- Borrar: `xC0|0|` sin `cs`; con acceso, antes `OrR6`. `xD2` de un conjunto inexistente también responde `xC2|0|` (sin error).
- Equipar (`xL0` con el anillo desequipado antes): `OM601690|2`, `Ow300|10099`, `As...`, `ZPR|S...`, `OS+6|2469|`, y al final
  `cs<font color='#B9121B'>Tu equipo rápido 'Prueba' ha sido equipado</font>` (en español; el sprint decía «Votre équipement rapide…»).
  Si todo estaba ya equipado, el `xL` solo manda el `cs`. Desequipar (`OM601690|-1`) da `OM601690|`, `Ow`, `As`, `ZPR|S`, `Oa38|,,,,`, `OT`, `OS-6`.
- Acceso: `OrA5;-1` responde `OrA5;-1;QS`. `OrM5;6` responde `OrR5` y `OrA6;-1;QS`.
- Entrada al mundo con el conjunto 1: `xC1|3|Otro` y `Os1|Otro|3|602718,2;0,17*`. El `Os` lleva `guid,pos` con guid decimal y **siempre
  añade `0,17`** (posición 17, piedra de alma: `SoulStoneSlot.snapshot` en el Kotlin), aunque no haya piedra: un conjunto vacío sale
  `Os1|Otro|3|0,17*`. El parser debe aceptar y descartar `0,17`. Orden de entrada: `Rx0`, `YRC`, `ASK`, ..., `FO+`, `SL`, `Im`, `cs` de
  bienvenida, `xC`, `Os`, `ZHA|N`, `ZPR|S`, `ZPR|C` (llega sin pedirlo), `GCK`, `Ow`, `As`, `ZPR|S`, `GDM`.
- Errores (`cs` todos en `#B9121B`):

| Entrada | Respuesta real |
|---|---|
| `xS9` (sin crear) | `cs...Nombra primero este conjunto.` |
| `xE0\|1\|ab` | `cs...Conjunto inválido : emplazamiento, icono o nombre incorrecto.` |
| `xL9` (vacío o inexistente) | `cs...Este conjunto está vacío.` |
| `xL0`, `xS0`, `xE2\|4\|Combate`, `xD0` o `xD2` en pelea | `cs...Equipamiento rápido : Personnage en combat` (prefijo en español, motivo en francés) |

El sprint daba los textos en francés («Nommez d'abord cet ensemble.», «Ensemble invalide…», «Cet ensemble est vide.»): el servidor los manda
en español. `xD` también se rechaza en pelea, y `xL0` en pelea no produce `OM` ni cambios. La pelea se grabó dentro de `quickset-errors`.
