# Sprint 32, T1: inventario de protocolo y tabla de paridad

Fecha: 28-oct-2026. Ejecutor: `s32_t1` (Sonnet). Estado: HECHO (la tarea; `pnpm parity` termina en 1 con huecos reales, ver abajo).

## Qué se hizo

- `packages/protocol/src/registry/outRegistry.ts`: `OUT_REGISTRY` con los 162 emisores de `out` (`{ path, prefix, dir: "out" }`), exportado desde `@dc/protocol`. Los prefijos son el literal estable con el que empieza la línea (`GA001`, `GA300`, `YHT`...). Casos especiales documentados en el fichero: `login.credentials` (el prefijo `#1` es el de su segunda línea), `login.nickname` (texto libre, prefijo vacío) y `demonis.achievementCommand` (`.succes`, el chat lo envía dentro de `BM*|`).
- `packages/protocol/test/outRegistry.test.ts`: `outRegistry covers every out emitter` y `outRegistry output starts with the declared prefix`. Las muestras salen de `EMIT_CASES` (117 emisores) y de una tabla manual para los 45 que no tienen caso golden.
- `tools/bot/scripts/parity/catalog.ts`: extractor puro de las tablas de P §4 (columna «Prefijo», más la tabla 4.7.1 de acciones `GA` y las filas de 4.9 a mano), P §5 (columna «Paquete») y D §1 (con su «Sentido»). Genera `docs/parity/server-packets.json` (206 filas `in`) y `client-packets.json` (219 filas `out`), ordenados por prefijo, con `{ prefix, dir, family, java, note }`. `dir` va desde el punto de vista del cliente, como en los goldens (`in` = lo manda el servidor).
- `tools/bot/scripts/parity/protocol.ts` (`pnpm parity`): cruza catálogos, `PACKET_TABLE`, `OUT_REGISTRY`, `fixtures/golden/**` (conteo por prefijo y dirección, cada línea a la fila de prefijo más largo) y `fixtures/scenarios/**` más los goldens (líneas que acaban en `unknown`, con el mismo contexto de pelea e intercambio que el harness). Escribe `docs/parity/protocol.md` (resumen por familia más una tabla por familia, exclusiones y unknown sin fila). Código 1 si hay `falta` o `desconocido` sin excluir, unknown sin fila o exclusiones sin motivo. `--check` no escribe.
- `tools/bot/scripts/parity/javaCandidates.ts`: comprobación cruzada con el Java (paso 3). No entra en la tabla.
- `docs/parity/exclusions.json`: 7 exclusiones C→S de P §6 con `signedBy: null` (`k`, `z`, `I`, `BK`, `BR`, `Ai`, `HT`).
- `package.json`: script `parity`. `knip.jsonc`: `scripts/parity/*.ts` como entradas de `tools/bot`.

## Comandos ejecutados

```
npx vitest run --project protocol packages/protocol/test/outRegistry.test.ts   -> 2 tests en verde
npx vitest run --project bot tools/bot/test/parity.test.ts                     -> 9 tests en verde
pnpm parity
parity: 425 filas; 244 ok, 34 sinGolden, 131 falta, 6 excluido, 10 desconocido
error: 141 filas falta o desconocido sin excluir
error: 1 prefijos unknown sin fila en el catálogo
(código de salida 1)
pnpm check   -> verde (444 ficheros, 3609 tests), tras `git merge main` (merge limpio con T2)
```

Checks nombrados (todos en `tools/bot/test/parity.test.ts` salvo el primero): `outRegistry covers every out emitter`, `catalog splits slash separated prefixes`, `parity table is deterministic` (dos ejecuciones a carpetas distintas, mismos tres ficheros byte a byte), `parity exits 1 on unexcluded falta` (catálogo de prueba; más casos de exclusión con y sin motivo, `desconocido`, unknown sin fila y asignación por prefijo más largo).

## Resultado de `pnpm parity` (para T3)

Resumen por familia (ok/sinGolden/falta/excluido/desconocido, el detalle fila a fila está en `docs/parity/protocol.md`): account 5/1/9/1/0, basic 2/6/10/2/2, char 9/1/2/0/0, chat 5/0/1/0/0, conquest 0/0/15/0/0, demonis 33/2/37/2/2, dialog 6/0/0/0/0, exchange 23/1/3/0/0, fight 15/4/13/0/2, friends 15/1/1/0/0, guild 17/3/6/0/0, heroes 0/0/2/0/0, house 7/1/1/0/0, info 8/0/1/1/0, item 15/5/9/0/1, job 8/0/4/0/1, login 1/0/0/0/0, map 17/5/11/0/2, mount 20/1/3/0/0, party 15/0/0/0/0, quest 4/0/0/0/0, spell 9/3/2/0/0, zaap 9/0/4/0/0.

Pendiente de decisión (T3 fija gravedades y exclusiones; yo no he excluido nada más):

- **`desconocido` (10, bloqueantes)**: S→C `eL`, `eUK` (emotes), `ZS`, `al` (alineación), `Gc` (espadas de combate), `Gt` (miembros de equipo), `Oa` (aspecto tras equipar, sale en `hdv/itemset`), `EW` (oficio público), `GDD`, `GDO`. Más `YRC1|<modo>|<activo>` (escudo rúnico, `Player.java:2418`, 23 líneas en goldens y escenarios), que no está en ninguna tabla de P ni D; ya constaba en `docs/backlog.md:267`. Sale en «Líneas unknown sin fila».
- **`falta` (131)**, por bloques: conquista completa (15), bestiario antiguo `XE/XF/XR/Xr` (D dice que el actual no los usa), paneles `w*`/`b*`, `X*` C→S (bestiario, títulos, mercaderes), gremio (`gA`, `gF`, `gT`, `gU`, `gf`, `gh`), `GA` de casa/prisma/boda/espectar/agresión/recaudador (`GA507`, `GA512`, `GA618`, `GA619`, `GA903`, `GA906`, `GA909`, `GA912`, `GA034`), `Ww/Wp`, `fL/fD/fH/fN/fP/fS`, objetos vivos y mimibiote (`Ox`, `Of`, `Os`, `Om`, `Ol`), `HS`, `YGS`/`YEM` C→S espurios, etc.
- **`k` y `z` C→S** y el resto de no-op de P §6 ya están excluidos con `signedBy: null`.

## Revisión a mano de los casos dudosos

Reglas generales del extractor: se quitan parámetros (`<...>`, `[...]`), comodines (`*`, `...`), separadores (`|`, `;`) y `+`/`-` finales; una casilla con ` / ` dentro de un solo par de comillas da una fila por trozo. Lo que no sale así está en `CELL_OVERRIDES` de `catalog.ts` (unas 74 casillas), revisado casilla a casilla:

- `GA` (4.7) y `GA` (rol, 5.1): C→S se sustituye por las acciones de 4.7.1 (`GA001`, `GA034`, `GA300`...); S→C queda `GA`. `GA;0` y `GA;950` se descartan (son variantes de `GA`). `GT` (4.7, sin `case` en el switch) se descarta.
- Casillas con grupos mal formados: `XS`/`Xs` + `N|C|U|B` (solo `XS`, `Xs`), `I...`, `k...`, `z...`, `r...` (cuatro filas; `r` lo cubre `basic.rpong`), `wa wc<n> ...` (nueve), `gI<G|M|...>`, `CW<J|V>`, `gT<J|V>...`.
- Wildcards de D: `x?` se expande a `xE`, `xS`, `xL`, `xD`; `X?`/`Z?` y `w?` se descartan porque P §4.11 ya enumera cada prefijo; la variante `Z` de `X` ("mismo con Z") no se genera. «Rareza en objetos» no es un paquete y se descarta.
- Sentido de los prefijos agrupados de D (`C→S / S→C` sobre varios): `DIR_OVERRIDES` fija `YDQ/YDS/YDR/YEQ/YGA` como C→S y `YDC/YEM/YGS` como S→C.
- P §4.9 no tiene columna de prefijo: filas `hB hG hQ hS hV KV KK` a mano (`EXTRA_ROWS`). `h...`/`K...` de 5.7 quedan como filas `h` y `K` de una letra (comodín de familia: se corresponden con cualquier parser que empiece por esa letra, así que son laxas).
- La familia de cada fila se deduce por reglas de prefijo (`familyOf`); es solo agrupación, no el `kind` de C3.

## Candidatos del Java (paso 3, `javaCandidates.ts`)

Prefijos de envío en `../Demonis/02-game/src` que no están en el catálogo ni en `PACKET_TABLE` (tras filtrar mensajes de texto): `AG` (`GameClient.java:2097`), `BAI` (`BAIC`, `CommandAdmin.java:3601`), `CK0`/`CK1` (códigos de casa, `House.java:154,183`), `EF`/`EI` (subpaquetes `Ec`, `JobAction.java:674,751`), `EY` (`Boutique.java:28`), `Ep`/`Ep1`/`Ep2` (`CraftSecure.java:151-195`), `Er` (`Player.java:5141`), `ErK` (`JobAction.java:761`), `GO` (`Player.java:6293`), `GZB` (`Player.java:7549`), `TB` (`SocketManager.java:2678`), `TC` (tutorial, `Action.java:1278`), `XM` (`ObjectAction.java:863`), `YRC` (`Player.java:2418`), `bt` (`GameClient.java:1217`), `dCK` (documentos, `InteractiveObject.java:240`, 31 usos), `dV` (`GameClient.java:3198`), `eA` (`Player.java:7196`). Los demás (`DI`, `SH`, `SK`, `SS`, `WS`) son del intercambio entre servidores, `YPR` es lectura del prestigio, `ok|` es interno de HDV y `bN` está comentado: no son paquetes del cliente. Ninguno entra en la tabla por sí solo.

## Desviaciones y decisiones

- **`Ap` no se excluye.** P §6 lo lista como no-op, pero `Ap*` tiene manejador real (`Apc/Apk/Aps`, reinicio de estadísticas, `GameClient.java:1823`) y P §4.1 lo documenta; excluir `Ap` taparía una función. `HT` sí, pero el catálogo no tiene fila `HT`, así que figura como «Exclusión sin fila». `BK` se excluye pese a que el servidor responde `BN` (no hace nada útil con ello).
- `parity` **no se añade a `pnpm check`**: termina en 1 (huecos reales). Cuando T3 deje el resultado en verde se puede encadenar. Los tests de `parity.test.ts` sí corren en `check`.
- `OUT_REGISTRY` vive en `src/registry/outRegistry.ts` como pide el sprint, junto a `src/registry.ts`; TypeScript y Vite resuelven `./registry` al fichero, no a la carpeta.
- `demonis.autopilotCancel` y `cancelAutopilot` comparten `YAC` (dos nombres, mismo emisor); ambos están en el registro.
- Correspondencia prefijo del catálogo con prefijo del registro: uno es prefijo del otro. Es laxa para filas de una letra (`h`, `K`, `M`, `w`, `I`); el estado `ok` de esas filas no prueba cobertura completa.
- No se comprueba que cada entrada tenga «test»: se da por cumplida la regla 9 (la comprueban los tests de `packages/protocol`).
- No hay pregunta nueva para la tabla «Preguntas abiertas» del sprint.

## Dudas

- Las filas `falta` con prefijos de una letra y las agrupadas en D (p. ej. `w`, `K`) pueden ser ruido del catálogo y no huecos: T3 debería revisar `protocol.md` por familia, no solo el resumen.

## Para las tareas siguientes

- T3: `docs/parity/exclusions.json` (array `{ prefix, dir, reason, signedBy }`, `dir` `in`/`out` desde el cliente) y regenerar con `pnpm parity`; la tabla no se edita a mano. Las exclusiones sin motivo hacen fallar el script. Para añadir una fila que falta en el doc, `CELL_OVERRIDES`/`EXTRA_ROWS` de `catalog.ts`.
- T7: rellena `signedBy` en `exclusions.json`; `computeParity`/`runParity` están exportados desde `tools/bot/scripts/parity/protocol.ts` si se quiere encadenar `parity` a `check`.
- T5/T6: no usan nada de esta tarea. Si T6 graba una prueba de resistencia con `unknown`, basta con meter su `.jsonl` en `fixtures/scenarios/` para que `parity` lo cuente.
- Interfaz pública nueva: `OUT_REGISTRY` y `OutRegistryEntry` en `@dc/protocol`.
