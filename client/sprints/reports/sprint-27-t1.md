# Sprint 27, T1: informe de capturas de logros

Fecha: 24-oct-2026. Ejecutor: `s27_t1` (Sonnet). Rama del worktree: `worktree-agent-a5324ad5bf0220bef`.

## Qué se hizo

- Script `tools/bot/scripts/record-sprint27.ts` (modelo: `record-sprint26.ts`, mismas utilidades de `sprint20-lib.ts`). Una sola
  sesión de `dctest1`/Dcuno (único GM) contra el Docker real: sube a nivel 100 con la consola de admin (`LEVEL 100`, no se
  graba), envía en crudo `BM*|.succes …|` con `|` final y 700 ms de separación, y vuelca a C9 anonimizado (`dump`, que
  elimina `BA`/`BAT`). Foto y restauración del personaje con `snapshotWorld`/`restoreWorld`.
- Goldens en `fixtures/golden/demonis/achievements-{open,category,search,detail,rewards,pinned,claim,antiflood}.jsonl` y
  escenario `fixtures/scenarios/sprint27-achievements.jsonl` (entrada al mundo + open + categoría 1 + filtro 7 + búsqueda +
  detalle + recompensas; 120 líneas, 99 in).
- `category` contiene dos peticiones: `0 1 0` y `0 0 7`.
- Docker levantado desde el árbol principal y parado al terminar (`docker compose stop`). El game no murió.

## Pendiente: paso 4 (oráculo con el cliente Flash)

No hay cliente Flash en esta máquina. No se ha confirmado qué manda el loader real. Se aplica la opción provisional de la
pregunta abierta 3: `BM*|.succes …|` con `|` final. El servidor la acepta (se grabó así). Falta además comprobar si el
loader manda `recuperer` o `récupérer` (ver «Diferencias», punto 9).

## Comandos y salida

```
cd client && pnpm install                                       # ok
pnpm exec tsx tools/bot/scripts/record-sprint27.ts              # 8 goldens + escenario, restauración ok (18,9 s)
node /tmp/s27_check.js "$PWD/fixtures"                          # recuento de ZHA| in por fichero
```

Recuento de líneas `"dir":"in"` con prefijo `ZHA|` por fichero:

| Fichero | `ZHA|` in | de ellas `ZHA|L2` |
|---|---|---|
| open | 2 | 1 |
| category | 4 | 2 |
| search | 2 | 1 |
| detail | 1 | 0 |
| rewards | 2 | 0 |
| pinned | 1 | 0 |
| claim | 2 | 1 |
| antiflood | 2 | 1 (exactamente uno, como pide el sprint) |

- `pnpm test:golden`: 10 tests fallan y 1 pasa, **idéntico con y sin mis ficheros** (comprobado moviéndolos fuera). Los fallos
  son previos: faltan `fixtures/golden/login/*.jsonl` (tampoco existen en el árbol principal), `AlE` sin cobertura,
  `path-parity` con 0 muestras y un snapshot de `reduce` con `demonis: {}`. La tabla de cobertura pasa `ZHA` de 3 a 19
  apariciones.
- `pnpm --filter @dc/oracle-proxy start lint fixtures`: no existe ese subcomando (el paquete solo tiene `start` = `tsx src/cli.ts`
  y `test`); no se ejecutó.
- `biome check` del script: limpio tras `--write`.
- Anonimización (C9 solo cambia contraseñas y `#1...`): `charId` 38 y el nombre `Dcuno` (solo en `ZPR|S` del `claim` y en el
  escenario) se quedan, como en los escenarios de los sprints 21 y 26.

## Diferencias entre el servidor real y el sprint

El game es el Kotlin traducido. **Estructura idéntica; cambian los textos que construye el servidor (francés a español) y
el separador del bloque de categorías.**

| # | Campo | Sprint | Real |
|---|---|---|---|
| 1 | Separador del bloque de categorías | `~` | `%7E` en la línea de red (`URLEncoder` codifica `~`). Tras `decodeURIComponent` sale `~`, como dice el sprint. El parser debe **decodificar primero y trocear después**. |
| 2 | Primera categoría | `Synthèse` | `Síntesis` (índice 0). El resto, en francés: `Progression`, `Donjons / Boss`, `Monstres`, `Méta-succès`, `Métiers`, `Exploration`, `Demonis`. Totales de categoría: 184 entradas, igual que el sprint (11, 14, 39, 1, 99, 12, 8). |
| 3 | Resumen de `ZHA|L2` | `15 / 179 terminés` | `11 / 184 terminados` (español). Puntos `31`. |
| 4 | Detalle `ZHA|D`, recompensa | `… 1 points de succès` | `500 XP · 30 kamas · 1 puntos de logros` (`·` = `%C2%B7`). |
| 5 | Detalle `ZHA|D`, alcance | `Lié au personnage` | `Vinculado al personaje`. |
| 6 | Detalle `ZHA|D`, condiciones | `Validé : <desc>` | `Validado : <desc>`. |
| 7 | Resumen de `ZHA|R` | `""` o `"<a> récupérée(s) · …"` | `""` en `recompenses` (campo vacío, así que hay un `||` tras el charId). El de `lot` no se grabó. |
| 8 | Mensaje de `cs` al reclamar | n/d | `cs<font color='#B9121B'>Recompensa de logro reclamada.</font>`. |
| 9 | Subcomando de reclamar | `recuperer <id>` | `recuperer 3` funcionó. No se probó `récupérer`. |
| 10 | Nombres, descripciones, objetivos, líneas de seguidos | francés | Siguen en francés (datos del catálogo): `Débutant`, `Atteindre le niveau 10.`. Las etiquetas de objetivo también (`Atteindre le niveau 10. : 10 / 10`). |
| 11 | Tamaño de página de `ZHA|L2` | no indicado | 7 entradas por página (7 en la página 0; `pages=27` para 184; la categoría 1 tiene 11 y `pages=2`). |
| 12 | Campo de búsqueda | `<enc query>` | Sin búsqueda, campo vacío (`…\|31\|\|3;…`, es decir, `puntos`, query vacío y primera entrada). Con `niveau` va el texto tal cual (`\|31\|niveau\|3;…`). |
| 13 | Filtro 7 (misión) | no indicado | 1 página, 0 entradas: la línea acaba en `…\|31\|` sin entradas. |
| 14 | Estados | 0 a 3 | Confirmados: antes de reclamar, `3;Débutant;2;1/1;…` (terminado); después, `…;3;1/1;…` (reclamado). `Cadet` (nivel 120) sale `1;0/1;…;83` (en curso, 83 %). |
| 15 | Entrada de `ZHA|L2` | `id;nombre;estado;hechos/total;nivel;puntos;sourceId;desc;%` | Confirmado campo a campo (9 campos). El `sourceId` de las entradas vistas es igual a la `id`. |
| 16 | `ZHA|N` tras reclamar | `ZHA|N` + `ZHA|L2` | Confirmado, y el contador baja (11 a 10). |
| 17 | Respuesta de reclamar | `cs`, `ZHA|N`, `ZHA|L2` | Antes llegan paquetes de personaje que el sprint no cita: `Ow295\|10099`, `As…` (estadísticas) y `ZPR\|S\|38\|Dcuno\|100\|…`. Orden: `Ow`, `As`, `ZPR\|S`, `cs…`, `ZHA\|N`, `ZHA\|L2`, `BN`. |
| 18 | `BN` | tras la respuesta | Confirmado: cada `.succes` termina en `BN`, también el de `antiflood`. |

### Antiflood (paso 3)

`.succes` y, 100 ms después, otro `.succes`: la primera da `ZHA|N`, `ZHA|L2`, `BN`; la segunda **`M10` sin ninguna `ZHA`**. Es lo
que espera el sprint.

### Logro reclamado (queda reclamado en ese personaje)

`ZHA|R` traía 11 entradas. Se reclamó la primera: **id 3 (`Débutant`)**. La foto del mundo no se verificó para las tablas de logros,
así que puede que siga reclamado en la base. Si algún test posterior espera `ZHA|N|38|11`, recuérdese que ahora puede dar 10.

### Ejemplos reales (charId 38, ya tal cual están en los goldens)

```
ZHA|N|38|11
ZHA|L2|38|0|27|0|0|<categorías enc>|11%20%2F%20184%20terminados|31||3;D%C3%A9butant;2;1/1;10;1;3;Atteindre%20le%20niveau%2010.;100|4;Novice;2;1/1;20;1;4;Atteindre%20le%20niveau%2020.;100|…|9;Cadet;1;0/1;120;1;9;Atteindre%20le%20niveau%20120.;83
categorías decodificadas: "Síntesis~11~184~31\nProgression~6~11~6\nDonjons / Boss~0~14~0\nMonstres~0~39~0\nMéta-succès~0~1~0\nMétiers~3~99~15\nExploration~0~12~0\nDemonis~2~8~10"
ZHA|L2|38|0|1|0|7|<categorías enc>|11%20%2F%20184%20terminados|31|                         (filtro 7: sin entradas)
ZHA|L2|38|0|24|0|0|<categorías enc>|…|31|niveau|3;…                                       (búsqueda: pages=24)
ZHA|D|38|3|D%C3%A9butant|2|Atteindre%20le%20niveau%2010.|Atteindre%20le%20niveau%2010.%20%3A%2010%20%2F%2010|500%20XP%20%C2%B7%2030%20kamas%20%C2%B7%201%20puntos%20de%20logros|Vinculado%20al%20personaje|Validado%20%3A%20Atteindre%20le%20niveau%2010.
ZHA|R|38||3;D%C3%A9butant;500%20XP%20%C2%B7%2030%20kamas%20%C2%B7%201%20puntos%20de%20logros|4;Novice;2000%20XP…|…|100620;Cordomage%20%E2%80%94%20niveau%2020;2000%20XP%20%C2%B7%2060%20kamas%20%C2%B7%205%20puntos%20de%20logros|…|300010;Demonis%20%E2%80%94%2010%20victoires;500%20XP%20%C2%B7%2030%20kamas%20%C2%B7%205%20puntos%20de%20logros
ZHA|P|38|3;D%C3%A9butant;2;Atteindre%20le%20niveau%2010.%20%3A%2010%20%2F%2010|12;Senior;1;Atteindre%20le%20niveau%20180.%20%3A%20100%20%2F%20180
cs<font color='#B9121B'>Recompensa de logro reclamada.</font>
```

Otras notas:

- En `ZHA|R`, los nombres con raya (`Cordomage — niveau 20`) usan U+2014 codificado (`%E2%80%94`); los ids van de 3 a 300010 (hay ids
  fuera del rango 3..~180, p. ej. `100620`, `300001`), así que los tipos numéricos no deben asumir densidad.
- `ZHA|P` con `suivis 3,12`: cada entrada es `id;nombre;estado;líneas enc`; el estado de la 12 (`Senior`) es 1, y las líneas
  de seguidos llevan `%3A` y `%2F` (codificación de `:` y `/`).

## Pendientes

1. Paso 4: grabar con el Flash lo que manda el loader (`|` final, `recuperer`/`récupérer`, textos en español o francés del
   menú) y comparar con estos goldens.
2. Comprobar `lot <ids>` y `suivis` con ids sin logro (resúmenes de `ZHA|R` con texto; no se grabaron, T1 no los pedía).
3. Verificar que la restauración del personaje no deshace el reclamo del logro 3 (afecta a recompensas en re-grabaciones).
4. El subcomando de lint de fixtures del oráculo no existe; los fallos de `pnpm test:golden` son previos a T1 y no los causa este trabajo.
