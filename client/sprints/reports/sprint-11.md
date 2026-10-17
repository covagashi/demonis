PARCIAL

# Informe sprint 11: núcleo del mapa (T1 a T6)

Ejecutor: `s11_impl` (rama `carril-a`, sobre `a9c2cf5`). Estado PARCIAL por tres cosas: no hay
Demonis levantado (e2e de T5 sin ejecutar), `fixtures/golden/` sigue vacío (sprint 01 PARCIAL: la
paridad de T6 no tiene muestras) y falta la revisión final de OPUS sobre T4. Todo lo demás está
terminado y en verde, con la misma lógica cubierta por tests normales (datos sintéticos, mapas
reales del volcado de la BD y un Demonis falso por TCP real en 127.0.0.1). No se arrancó Docker.
Se tocaron expectativas de tests de los sprints 02 a 04 solo donde el propio sprint 11 cambia el
contrato (ver «Desviaciones», punto 1).

## Qué se hizo

| Tarea | Resultado |
|---|---|
| T1 fixtures, descifrado y celdas | `tools/bot/scripts/export-map-fixtures.ts` (BD por docker o `--dump` del volcado), `fixtures/maps/{10000,6,4,7411,8954,7787,1}.json`, `rules/mapdata.ts` (`decryptMapData`, `decodeCell`, `decodeMapData`, `cellCountFor`, `MapDataError`), `rules/constants.ts` |
| T2 geometría y direcciones | `rules/grid.ts` (`cellToScreen`, `cellToXY`, `xyToCell`, `distance`, `neighbor`, `spriteYOffset`, `rootY`, `directionDeltas`), `rules/directions.ts` (`directionBetween`, `directionFromPixels`, `opposite`, `to4`) |
| T3 rutas | `rules/pathcodec.ts` (`cellToCode`, `codeToCell`, `encodePath`, `decodePath`, `expandPath`, `PathStep`) |
| T4 findPath | `rules/pathfinding.ts` (`findPath`, `PathMap`, `FindPathOptions`); sección propia más abajo para OPUS |
| T5 MapState y sesión | parser `AR` (`account.restrictions`), `map/mapState.ts` (`buildMapState`), `state/selectors.ts` (`selectMapGrid`, `selectCanMoveAllDirections`), reducers `map.dataFull` y `account.restrictions`, `GD` antes de `GI` en `autoReplies`, `tools/bot/e2e/sprint11-map.e2e.ts` |
| T6 paridad | `tools/bot/scripts/path-parity.ts` (CLI y lógica pura), `pathParity.test.ts` (sintético) y `pathParity.golden.test.ts` (capturas reales, PENDIENTE-USUARIO) |

`@dc/game-core/rules` queda exportado desde `packages/game-core/package.json` (`"./rules"`).

## Test primero: salida en rojo antes de implementar

Cada tarea de aritmética se escribió contra un stub que lanza `not implemented` (la firma ya fija
la API). Salida de `pnpm vitest run --project game-core test/rules/<fichero>` antes de implementar:

```
T1 mapdata.test.ts      Tests  35 failed (35)           (descifrado, 14 celdas, histogramas, rechazos)
T2 grid.test.ts         Tests  15 failed | 2 passed (17) (los 2 que pasaban: CELL_COORD y cellCountFor, ya implementados)
T3 pathcodec.test.ts    Tests  8 failed (8)
T4 pathfinding.test.ts  Tests  15 failed | 1 passed (16) (el que pasaba: helper cellToXY del propio test)
```

Después de implementar (los tres primeros a la primera; T2 tuvo un fallo del propio test, ver
«Desviaciones», punto 7): `mapdata` 36, `grid` 17, `pathcodec` 8, `pathfinding` 17 tests en verde.
Los 5 sha1 de la tabla del sprint coinciden con los fixtures a la primera. Las 11 filas de la
tabla de `findPath` también.

## Comandos y salidas

```
$ pnpm exec tsx tools/bot/scripts/export-map-fixtures.ts 10000 6 4 7411 8954 7787 --dump ../Demonis/00-kit/db-1.43.7/demonis_game.sql
OK 10000 15x17 sha1=e827b531f95649907811a1cd8fe1b0a4a5171537
OK 6 15x17 sha1=5feabf5c26dcaba9485130735227b8fcdd70e5a1
OK 4 15x17 sha1=a49032920847fc3111a3c2e65209b7a11a377eed
OK 7411 15x17 sha1=c46f14569487ac7d919aa8b159f919b88d4c9f60
OK 8954 15x17 sha1=82e34fc2cf216524df798e0f28ef87b5f7459236
OK 7787 8x12 sha1=a1e57e8dab20dc30ffa641869bd4804836b73842
(+ el mapa 1: sha1=a8f3ba459c4a48ee6e4c1ea42d60a7b57f800392)

$ pnpm check                                   # exit 0
Checked 297 files in 165ms. No fixes applied.
✔ no dependency violations found (293 modules, 846 dependencies cruised)
 Test Files  82 passed (82)
      Tests  549 passed (549)                  # sprint 04 cerró con 74 ficheros y 430 tests

$ pnpm exec tsx tools/bot/scripts/path-parity.ts fixtures/golden/move   # sin capturas
muestras=0 ignoradas: pelea=0 rechazadas=0 sinMapa=0
exact=0 sameLength=0 mismatches=0
BLOQUEADO parcial: 0 muestras, hacen falta 20 (mapas 10000, 7411 y 6)      # salida 3

$ pnpm vitest run --project transport-golden pathParity     # falla con mensaje claro (esperado sin capturas)
AssertionError: faltan capturas en fixtures/golden/move (sesión del oráculo: ...)
```

Tests por ficheros nuevos: `rules/mapdata` 36, `rules/grid` 17, `rules/pathcodec` 8,
`rules/pathfinding` 17, `map/mapState` 9, `reduce/map` 12 (game-core); `packets/map` 11 (+8,
protocol); `pathParity` 6 y `exportMapFixtures` 5 (bot).

### Tests por checks nombrados

| Check del sprint | Estado |
|---|---|
| `decryptMapData: map <id> matches sha1` (×5), `...479 cells and starts with HhfDeaaaaa` | verdes (`mapdata.test.ts`) |
| `decodeCell: <mapa>:<celda>` (×14), histograma, 238 caminables, 220 inactivas, `rejects non HASH input` | verdes |
| `cellToScreen/cellToXY/distance/neighbor` tablas, `xyToCell roundtrip 479 cells`, `neighbor/direction consistency`, `directionFromPixels` 8 sectores y 4 cuadrantes, `spriteYOffset: slope 10 gives -10`, `CELL_COORD has 16 entries...` | verdes (`grid.test.ts`) |
| `cellToCode/codeToCell table`, `encodePath: R examples`, `decodePath: broadcast with origin block`, `expandPath: impossible path returns null`, `path codec roundtrip on findPath cases` | verdes (`pathcodec.test.ts`; los casos están copiados en `pathCases.ts` y `pathfinding.test.ts` comprueba que `findPath` los produce) |
| `findPath: map 10000 table` (11), nivel, `movement 1`, triggers, 7020, truncado, `from == to`, 1000 consultas | verdes (`pathfinding.test.ts`) |
| `parses GDM full for map 10000`, `parses AR6bk as 8192`, `parses AR3K as 128` | verdes (`protocol/test/packets/map.test.ts`) |
| `session sends GD then GI after GDM`, `buildMapState: falls back to local decrypt`, `buildMapState: irregular map flag` | verdes (`reduce/map.test.ts`, `map/mapState.test.ts`) |
| e2e `sprint11: GD returns decrypted map 10000` y `...7411` | escritos en `tools/bot/e2e/sprint11-map.e2e.ts` (PENDIENTE-SERVIDOR); la lógica la cubre el Demonis falso de `fakeDemonis.test.ts` (que ahora contesta a `GD`) y `reduce/map.test.ts` con el `mapData` real descifrado |
| `path-parity ... mismatches=0` | PENDIENTE-USUARIO (sin capturas); lógica verde con captura sintética |

## Decisiones

1. **Mapa 7787 (y mapa 1): irregular, se conservan todas las celdas.** La BD dice 8x12, que son
   173 celdas (`8*12 + 7*11`), y el `mapData` descifrado trae 1800 caracteres = 180 celdas
   (los 3600 hexadecimales del pipeline son el dato cifrado; los "3460 esperados" son 2 x 1730).
   Con 180 no existe ningún `w x h` (`(2w-1)(2h-1) = 359`, primo): son 173 celdas más 7 que
   completan la fila impar bajo la última fila par (`(2w-1)*h = 15*12 = 180`). Esas 7
   (ids 173 a 179) son `active 1`, `movement 4` y `serverWalkable` (test
   `buildMapState: map 7787 trailing cells are active and walkable for the server`).
   Base en el Java: `CryptManager.decompileMapData` (`common/CryptManager.java:78-118`) crea un
   `GameCase` por cada 10 caracteres sin mirar `w` ni `h`, y `GameMap.getCase(id)` las devuelve,
   así que el servidor las valida como celdas reales. El cliente hace lo mismo que con el mapa 1
   que anticipaba el sprint: `irregular = true`, `cellCount = cells.length` (180) y `findPath`
   puede pisarlas (test `findPath: irregular map 7787 uses all its 180 cells`). Queda anotado en
   `docs/backlog.md` y `docs/server-issues.md`; el sprint 12 decide qué dibuja de lo que cae fuera
   del rectángulo `(w-1)*53 x (h-1)*27`. Mapa 1: 15x17 declarado, 2970 celdas, clave vacía
   (fixture incluido para probar el camino sin clave).
2. **El dato cifrado pasa el filtro de alfabeto.** Los pares hexadecimales (`0-9a-fA-F`) caen
   todos dentro de `HASH`, así que un `mapData` aún cifrado pasaría `decodeMapData` (longitud
   múltiplo de 10) y daría el doble de celdas basura. El sprint decía que «el parser comprueba el
   alfabeto»; no basta. `buildMapState` trata como cifrado todo dato par y solo hexadecimal
   (`looksEncrypted`; un mapa real nunca lo es porque cada celda lleva letras fuera de `a-f`) y
   lo descifra con la clave del `GDM` corto; sin clave, error. Tests:
   `buildMapState: falls back to local decrypt`, `... without a key is an error`, `a wrong key is an error`.
3. **`MapState` es una unión, no una interfaz plana.** `MapState = MapHeader | (MapHeader & MapGridData)`.
   Entre el `GDM` corto y el completo solo se conoce la cabecera (`id, date, keyHex, loaded`); si el
   estado llevara las demás claves con valores por defecto, los tests del sprint 04 que fijan la
   cabecera exacta (`reduce.test.ts`) y el snapshot del escenario cambiarían sin motivo, y los
   consumidores no sabrían distinguir «sin rejilla» de «rejilla vacía». `selectMapGrid(state)`
   estrecha a cabecera más rejilla (o `null`) y devuelve algo que `findPath` acepta como `PathMap`.
4. **Error de decodificación: cabecera con `error`, no `map = null`.** El sprint dice
   `map = null` y registrar un `map.error`. No existe un campo de estado para ello (añadir uno a
   `SessionState` cambia el snapshot y el tipo congelado de C4) y dejar `null` pierde el id del
   mapa que falló. Se conserva la cabecera con `error: string` y sin rejilla
   (`reduce: undecodable GDM full keeps the header with an error and no grid`). `selectMapGrid`
   da `null` en los dos casos.
5. **`GDM` completo de otro mapa se ignora** (respuesta tardía de un `GD` anterior a un cambio de
   mapa) y fuera de las fases `entering`/`world` también. Un `GDM` corto nuevo descarta la rejilla
   anterior.
6. **Restricciones (`AR`).** `CharacterState.restrictions` (0 hasta el primer `AR`) y
   `selectCanMoveAllDirections = (restrictions & 0x2000) != 0`. Un `AR` sin personaje se ignora
   y gana el último. El Java manda `AR3K` antes de `ASK` y `AR6bk` después, siempre
   (`Player.java:2391, 2427`), así que un transformado entra con 0x2000 (posible bug del servidor,
   anotado en `docs/server-issues.md`). `AR6bK` con K mayúscula (`Player.java:1754-1760`) se acepta
   (base 36 sin distinguir mayúsculas). Un segundo `ASK` en el mundo conserva las restricciones.
7. **Emisor `GD`.** Ya existía `out.game.mapFull()` (sprint 02); se reutiliza, no se crea
   `out.map.requestFull`. `account.restrictions` y `map.dataFull` (este ya estaba) quedan como los
   pide el sprint.
8. **`decryptMapData` y `unescape`.** Se sigue la especificación (latin1, sin `+`); el Java usa
   `URLDecoder.decode(..., UTF-8)`, que convierte `+` en espacio y falla con `%` mal formados
   (`CryptManager.java:210-216`). Los 7 sha1 coinciden, así que con las claves y datos reales no
   hay diferencia. Tests con `%41+` y `%E9`.

## Revisión de T4 (findPath) para OPUS

Fichero: `packages/game-core/src/rules/pathfinding.ts` (cabecera con los 7 pasos). Tests:
`packages/game-core/test/rules/pathfinding.test.ts`.

**Algoritmo.** Exactamente los pasos 1 a 7 del sprint:

- Vecindario de 8 direcciones: deltas `[+1, +w, +(2w-1), +(w-1), -1, -w, -(2w-1), -(w-1)]`, coste base
  `[1.5, 1, 1.5, 1, 1.5, 1, 1.5, 1]`. De 4: deltas `[+w, +(w-1), -w, -(w-1)]`, coste 1. El índice
  `i` del vecindario es la «dirección» que se compara con `cur.d` y la que decide el `+3`
  (`i % 2 == 0`); en 4 direcciones son los índices 0 y 2 (`b` y `f`), tal como está escrito en
  la especificación (la paridad se aplica al índice, no a la dirección 0..7).
- Descartes de vecino: fuera de rango o salto de borde (`|dx pantalla| > 53`), `|nivel(n) - nivel(cur)| >= 2`,
  inactiva, `movement 1` que no es destino, bloqueador (en pelea también el destino), trigger fuera de
  pelea salvo destino, objeto 7020 salvo destino. `movement 0` no se descarta (cuesta +1000, +3 si `i` par).
- Coste: `v' = cur.v + base[i] + (movement in {0,1} ? 1000 + (i par ? 3 : 0) : 0) + (destino con movement 1 ? -1000 : (i == cur.d ? 0 : 0.5) + (5 - movement)/3)`;
  `g' = cur.g + base[i]`; se abre si no estaba en abierto/cerrados o `v` guardado `> v'`, y `g' <= maxSteps` (500 por defecto).
  Heurística: euclídea en coordenadas lógicas. `f = v' + h`.
- Selección: `Map` abierto (orden de inserción); se recorre de la entrada más reciente a la más
  antigua y gana la primera de `f` estrictamente menor (empate: el insertado más tarde). Reasignar
  un nodo ya abierto no cambia su posición (`Map.set` sobre clave existente); uno que vuelve de
  cerrados entra como nuevo.
- Reconstrucción: del destino hacia atrás; un nodo con `movement 0` vacía lo acumulado y no se añade.
  `from == to` da `[]`; origen o destino fuera de rango dan `null`.

**Casos probados.** Las 11 filas de la tabla del sprint (mapa 10000, con sus `GA001`), 8 y 4
direcciones, `maxSteps` 5 y 4, `blockers` en medio y en destino (pelea y no pelea); además de los
sintéticos del paso 3 del sprint (pared de nivel 9, nivel 8 sí se cruza, celdas inactivas,
`movement 1` rodeado y alcanzable como destino, trigger rodeado fuera de pelea y atravesado en
pelea, 7020 rodeado en los dos modos, destino `movement 0`, barrera completa de `movement 0`,
`maxSteps` con coste 1.5 del paso ortogonal), el mapa irregular 7787, un test de propiedades (200
pares aleatorios del 10000 en 3 modos: cada paso es un vecino válido del modo, ninguna celda con
`movement < 2`, longitud >= distancia Manhattan en 4 direcciones) y el rendimiento
(`1000 random queries under 1s`: 61 ms en 8 dir y 49 ms en 4 dir en esta máquina, umbral 1000 ms).

**Medición del desempate** (no es un test; script desechable): 500 pares aleatorios por mapa (los 5
de la tabla), fuera de pelea, comparando la regla «más reciente» con la contraria («más antigua»):

| Modo | Caminos con otra forma | Con otra longitud |
|---|---|---|
| 8 direcciones | 0 a 2 de 500 por mapa | 0 |
| 4 direcciones | 12 a 29 de 500 por mapa (2 a 6 %) | 0 |

Es decir, la regla del desempate solo cambia la forma y casi solo con 4 direcciones; T6 decide si
coincide con el Flash.

**Lo que revisar con más atención:**

1. El `+0.5` por cambio de dirección es una inferencia del bytecode (el código descompilado suma 0
   en las dos ramas, `docs/research/04-reglas-cliente.md` §3.1); la tabla de referencia ya lo
   incluye y la reproduce, pero solo T6 lo confirma contra el Flash.
2. La regla de desempate (arriba) y la paridad del `+3` aplicada al índice del vecindario.
3. `g` frente a `v`: `maxSteps` limita `g` (coste base) y no `v`; en pelea `maxSteps = PM` con
   coste 1 por paso coincide con «no más de PM pasos».
4. Las celdas con `movement 0` entran en el abierto con +1000: `findPath` puede devolver un camino
   truncado antes de la primera celda no caminable en lugar de `null` (paso 7). Quien llama (sprint 14)
   debe decidir si manda el truncado o rechaza el clic, como hace el Flash con destino `movement 0`
   (`InteractionsManager.as:29-71`, ver R §3.1 «Destino inválido»).
5. `neighbor`/`findPath` miran la `x` de pantalla al nivel 7 (no depende del nivel) para el filtro
   de borde; con mapas de ancho distinto de 15 la propiedad `neighbor/direction consistency` solo
   está probada en 15x17 (el ida y vuelta `cellToXY`/`xyToCell` sí en los anchos 8, 9, 12, 15 y 16).

## Desviaciones y decisiones menores

1. **Tests de los sprints 02 a 04 que cambian por contrato de este sprint** (única excepción a
   «no tocar lo que espera un test», porque el sprint 11 antepone `GD`, añade `restrictions` y
   amplía C4): `reduce.test.ts` (`character` gana `restrictions: 0`), el snapshot
   `bot-enter.test.ts.snap` (misma línea `"restrictions": 0`, revisado en `git diff`),
   `autoReplies.test.ts` (`GDM` envía `GD` y `GI`), `createSession.test.ts` (últimas 4 líneas
   `AS38, GC1, GD, GI`), `enterRecords.ts` (`GD` en el escenario sintético y en
   `ENTER_SENT_PREFIXES`), `cliWorld.test.ts`, `fakeDemonis.test.ts` y `sprint04-enter.e2e.ts`
   (14 líneas enviadas; el recuento de `GI` por `GDM` cuenta solo los `GDM` cortos de 4 campos,
   porque el servidor real y los falsos contestan a `GD` con un `GDM` completo). Los falsos
   (`fakeDemonis.test.ts`, `fakeServer.ts`) contestan a `GD`.
2. **Un fichero más de reglas, cero ciclos.** `directionDeltas` vive en `grid.ts` y no en
   `directions.ts` (el sprint lo pone en este último): `directions.ts` necesita `cellToXY` y
   `grid.ts` necesita los deltas, y `dependency-cruiser` prohíbe ciclos. `index.ts` los reexporta
   a los dos.
3. **`rootY(cellId, mapWidth, groundLevel)`.** El sprint escribe `rootY(cell)`, pero `CellData` no
   conoce su id; la firma devuelve `cellToScreen(...).y - (7 - groundLevel) * 20` (la `y` plana). `spriteYOffset`
   acepta `Pick<CellData, "height">`.
4. **`decodeCell` y `decryptMapData` también lanzan `MapDataError`.** El sprint reserva la excepción
   a `decodeMapData`; `decodeCell` es la primitiva que valida longitud y alfabeto y `decryptMapData`
   rechaza pares no hexadecimales (el servidor deja el dato cifrado en ese caso). `buildMapState`
   captura ambas y nunca lanza.
5. **Scripts con `tsx`, no con `node`.** `node tools/bot/scripts/...ts` no resuelve los imports sin
   extensión de los paquetes del monorepo; se ejecutan con `pnpm exec tsx` (ya es dependencia
   raíz). Lo mismo para `path-parity` (que además resuelve la carpeta contra el cwd y contra la
   raíz del repo: `pnpm --filter ... exec` cambia el cwd a `tools/bot`).
6. **Exportador con `--dump`.** Además de `docker exec` (sin arrancar Docker aquí), lee el volcado
   `../Demonis/00-kit/db-1.43.7/demonis_game.sql`. Los fixtures salen del volcado; reproducirlos
   con la BD viva debe dar los mismos ficheros (comando en PENDIENTE-SERVIDOR).
7. **Ajuste de un test propio tras verlo en rojo.** En `directionFromPixels: 8 sectors` el caso
   límite `-pi/8` exacto cae en el sector 7 por redondeo de `atan2`; se sustituyó por valores a
   ±0,01 rad de cada frontera (la regla del cliente es la misma).
8. **Fixture 7787 y 1 añadidos** a los 5 del sprint (para las decisiones 1 y 2); el mapa 1 pesa 30 KB.
9. **`docs/versions.md` sin cambios**: ninguna dependencia nueva. Sin `TODO` en el código.
10. **Pelea y `AR` en `path-parity`:** los movimientos en pelea se ignoran (sus caminos dependen
    de los PM y de los bloqueadores del momento); si el usuario quiere medirlos, hace falta
    reconstruir PM y ocupación desde `GTM`/`GM` (sprint 17).

## Pendientes por tipo

**PENDIENTE-SERVIDOR** (Demonis en docker, `pnpm bot setup` hecho):

```bash
cd ../Demonis && docker compose -p demonis up -d
pnpm exec tsx tools/bot/scripts/export-map-fixtures.ts 10000 6 4 7411 8954 7787 1
git diff --stat fixtures/maps        # vacío: la BD viva reproduce los fixtures del volcado
pnpm test:e2e -- sprint11            # 2 passed (sprint11-map.e2e.ts)
pnpm test:e2e -- sprint04            # 5 passed (ahora con 14 líneas, GD antes de GI)
```

Puntos a vigilar: que `TP <mapa> <celda>` por consola teletransporte a `Dcuno` sin respuesta de
texto (el e2e no espera texto, espera el `GDM` completo); que el `GDM` completo de cada mapa
llegue descifrado (`GameMap.java:150-160`); y que `resetCharacter` devuelva a `Dcuno` a 10298.

**PENDIENTE-USUARIO** (sesión del oráculo de unos 10 minutos, sprint 01):

```bash
# Guion: teletransporte a cada mapa (10000, 7411, 6) y 7 clics a celdas lejanas en cada uno,
# fuera de pelea. Guardar en fixtures/golden/move/*.jsonl (formato C9).
pnpm exec tsx tools/bot/scripts/path-parity.ts fixtures/golden/move
# esperado: exact=<n> sameLength=<m> mismatches=0   (salida 0; hacen falta >= 20 muestras)
pnpm vitest run --project transport-golden pathParity     # 1 passed
```

Si hay desempates o discrepancias, la salida lista cada muestra con el camino grabado y el de
`findPath`; una discrepancia de longitud obliga a corregir el coste del paso 5 (regla del sprint:
la línea grabada es la prueba y manda sobre la tabla).

**REVISIÓN OPUS:** T4 (sección de arriba).

**PENDIENTE-UI:** ninguno (nada visual).

## Propuestas de texto para documentos protegidos (no modificados)

### `docs/CONTRACTS.md`, C3, «Ampliaciones (sprint 11)»

```markdown
### Ampliaciones (sprint 11)

Añaden, no cambian:

- Kind `account.restrictions` (`AR<base 36>`): `{ kind: "account.restrictions"; value: number }`
  (`SocketManager.java:299-303`, `Player.java:1754-1760, 2391, 2427`). Acepta letras en mayúscula.
- `map.dataFull` (ya registrado en el sprint 02) no cambia. El emisor de `GD` es
  `out.game.mapFull()`; no hay `out.map.requestFull`.
```

### `docs/CONTRACTS.md`, C4, «Ampliaciones (sprint 11)»

````markdown
### Ampliaciones (sprint 11)

Añaden, no cambian. Código en `packages/game-core/src/{state,map,reducers}`.

```ts
export interface MapHeader { id: number; date: string; keyHex: string; loaded: boolean; error?: string }
export interface MapGridData {
  width: number; height: number; cellCount: number; irregular: boolean;   // cellCount = cells.length
  backgroundId: number; musicId: number; ambianceId: number; outdoor: boolean; capabilities: number;
  cells: ReadonlyArray<CellData>;
}
export type MapState = MapHeader | (MapHeader & MapGridData);   // solo cabecera entre el GDM corto y el completo
export function selectMapGrid(state: SessionState): (MapHeader & MapGridData) | null;
// CharacterState gana `restrictions: number` (0 hasta el primer AR)
export function selectCanMoveAllDirections(state: SessionState): boolean;   // (restrictions & 0x2000) != 0
export function buildMapState(packet: PacketOf<"map.dataFull">, fallbackKey?: string):
  { ok: true; grid: MapGridData } | { ok: false; error: string };            // nunca lanza
```

Tras cada `GDM` corto la sesión envía `GD` y después `GI` (orden fijo). Un `GDM` completo de otro
mapa, o fuera de `entering`/`world`, se ignora; si no se puede decodificar (tampoco con la clave del
`GDM` corto) la cabecera conserva `error` y no hay rejilla.
````

### `docs/CONTRACTS.md`, C5

Sustituir la línea de `neighbor` y de `findPath` por las firmas finales y añadir las nuevas:

```ts
neighbor(cellId, dir, mapWidth, cellCount = Infinity): number | null
findPath(map: PathMap, from, to, opts: { fight: boolean; diagonals: boolean; maxSteps?: number; blockers?: ReadonlySet<number> }): number[] | null
// PathMap = { width; cellCount; cells: ReadonlyArray<CellData> }   (MapState con rejilla lo cumple)
xyToCell, cellToCode, codeToCell, expandPath(steps, mapWidth, cellCount): number[] | null,
directionBetween, directionFromPixels, opposite, to4, directionDeltas, spriteYOffset(cell: {height}),
rootY(cellId, mapWidth, groundLevel), cellCountFor(w, h), decodeMapData(plain): CellData[]
```

### `docs/decisions.md`, impacto bajo, fila del sprint 11

| # | Decisión | Estado |
|---|---|---|
| 1 | Mapas irregulares (7787: 180 celdas con 8x12; 1: 2970 con 15x17): se conservan todas las celdas, `irregular = true`, `cellCount = cells.length` | Se aplica |
| 2 | `MapState` es cabecera o cabecera más rejilla; un `GDM` completo no decodificable deja `error` en la cabecera en lugar de `map = null` | Se aplica |
| 3 | Un `mapData` solo hexadecimal se trata como cifrado y se descifra con la clave del `GDM` corto | Se aplica |
| 4 | Scripts de `tools/bot/scripts` con `tsx` | Se aplica |

### `sprints/sprint-11-nucleo-mapa.md`

- «Descifrado»: añadir que el dato cifrado (pares hexadecimales) cae dentro de `HASH` y pasa el
  filtro de alfabeto; la detección es «solo `[0-9a-fA-F]` y longitud par».
- Mapas de prueba: añadir 7787 (8x12, 180 celdas, irregular, sha1 `a1e57e8dab20dc30ffa641869bd4804836b73842`)
  y 1 (15x17, 2970 celdas, clave vacía, sha1 `a8f3ba459c4a48ee6e4c1ea42d60a7b57f800392`).
- T1 paso 1 y criterios de aceptación: `node ...ts` pasa a `pnpm exec tsx ...ts`; añadir `--dump`.
- T6 y criterios: el comando es `pnpm exec tsx tools/bot/scripts/path-parity.ts fixtures/golden/move`
  (`pnpm --filter @dc/bot exec node` no resuelve los imports ni la ruta relativa).
- Entregables: `directionDeltas` en `grid.ts`; `rootY(cellId, mapWidth, groundLevel)`; `selectors.ts`.

## Dudas abiertas

1. ¿El Flash dibuja o pisa las 7 celdas sobrantes del 7787? Si el cliente real no las ofrece al
   clic (están fuera de la máscara), `findPath` podría ir por ellas cuando el servidor las acepta;
   no cambia la validez del camino, solo su forma. Se mide con una captura en ese mapa si el
   usuario la graba.
2. Orden real de `AR3K`/`AR6bk` para transformados: la lectura del Java dice que gana `AR6bk`; el
   e2e del sprint 11 no lo cubre (se vería con un personaje transformado y `account.restrictions`
   en el log).

## Revisión final (OPUS)

Revisor: `s11_final` (Opus 5.5), rama `carril-a` sobre `4804f38`. Una ronda de corrección.

**Veredicto: T4 APROBADA con una corrección obligatoria (tests) ya aplicada.** `findPath`
reproduce paso a paso el A* del Flash y produce caminos que la validación del servidor acepta
geométricamente. El sprint sigue `PARCIAL` solo por lo que ya decía el informe (e2e sin Demonis y
T6 sin capturas del oráculo).

### Cómo se revisó

- **Contra el Flash, no solo contra la especificación.** Se desensambló `pathFind` de
  `Demonis/03-retro/resources/app/retroclient/loader.swf` con `docs/research/artifacts/py/swfdump2.py`
  (salida en el scratchpad, no versionada) y se comparó instrucción a instrucción: deltas
  (`InitArray` de 8: `[1, w, 2w-1, w-1, -1, -w, -(2w-1), -(w-1)]`; de 4: `[w, w-1, -w, -(w-1)]`),
  costes `[1.5, 1, 1.5, 1, ...]`, descartes (borde `|x| > 53`, nivel `< 2`, `active`, `movement 1`
  salvo destino, sprites, triggers, 7020), coste (offsets `0x091d` a `0x0a11`: `+1000`, `+3` si
  `i % 2 == 0` sobre el índice del vecindario, `-1000` para destino `movement 1`, `+0.5` si
  `i != parent.d`), `g <= nMaxLength`, reasignación en sitio de `open["oCell"+n]`, selección con
  `Enumerate2` y `<` estricto desde 500000, y reconstrucción con vaciado en `m == 0`. Todo coincide.
  El `+0.5` deja de ser una inferencia: está en el bytecode (rama `0x09df Push 0.5`).
  `goalDistEstimate` es `Math.sqrt(Math.pow(dx,2) + Math.pow(dy,2))` en coordenadas lógicas.
- **Contra el servidor.** `PathFinding.isValidPath`/`ValidSinglePath` (`PathFinding.java:27-83,
  505-590`) recorre cada bloque con `GetCaseIDFromDirrection` (`:706-729`, sin filtro de borde ni de
  nivel; en pelea `a, c, e, g` dan `-1`) y comprueba `isWalkable(true, fight, target)` en cada
  celda; fuera de pelea corta en `onCellStop` y aggro. `GameClient.java:6683-6693` rechaza con
  `GA;0` un destino `!isWalkable(false)`. Como los caminos de `findPath` solo usan vecinos reales
  (sin salto de borde), nunca pisan `movement 0` ni `1` salvo el destino `movement 1`, y el tramo
  truncado acaba en una celda caminable, el servidor los acepta. Los cortes por triggers
  (`scripted_cells`), objetos interactivos con `movement >= 2`, aggro, placaje y trampas son la
  predicción del sprint 14. En pelea solo es válido con `diagonals: false` (anotado en C5).
- **Port de referencia independiente** (script desechable en el scratchpad) con interruptores de
  mutación: 3000 pares por mapa en los 5 mapas de la tabla y 3 modos coinciden al 100 % con
  `findPath`.

### Hallazgos

1. **OBLIGATORIO. Los tests no fijaban el desempate, la reasignación en sitio ni el `+3`.**
   `packages/game-core/test/rules/pathfinding.test.ts:269-275` (en `4804f38`) se llamaba
   `tie-break prefers the most recently opened node`, pero solo comprobaba que dos llamadas dan lo
   mismo. Evidencia (mutando `pathfinding.ts` y ejecutando sus 17 tests): con `<=` en la selección
   (gana el más antiguo), con `open.delete(n)` antes de `open.set` (el reasignado pasa a ser el más
   reciente), sin el `+3`, o con la paridad aplicada a la dirección 1, 3, 5, 7: **17 passed** en
   los cuatro casos. Son los pasos 3, 5 y 6 de T4, que el sprint pide reproducir exactamente.
   Corrección: el test reescrito y dos nuevos, con casos calculados a mano y casos de regresión del
   port de referencia en mapas reales.
   - `findPath: tie-break prefers the most recently opened node`: plano 15x17, 100 → 129 en 4
     direcciones da `[114, 129]` (con la regla contraria, `[115, 129]`); 7411 242 → 271 y 10000
     140 → 256.
   - `findPath: updating an open node keeps its insertion position`: 7411 265 → 349 (8 dir) y
     6 436 → 320 (4 dir).
   - `findPath: +3 on even neighborhood index for movement 0 and 1`: 129 con `movement 1`, 100 → 129
     en 4 direcciones, fuera y dentro de pelea, da `[115, 129]` (sin el `+3`, `[114, 129]`); 4 380 → 265.

   Salida con cada mutación tras la corrección (sin mutar: `Tests 19 passed (19)`):

   ```
   == tie oldest        FAIL ... tie-break prefers the most recently opened node
                        FAIL ... updating an open node keeps its insertion position   Tests 2 failed | 17 passed
   == reinsert moves    FAIL ... updating an open node keeps its insertion position   Tests 1 failed | 18 passed
   == no +3             FAIL ... +3 on even neighborhood index for movement 0 and 1   Tests 1 failed | 18 passed
   == parity on dir     FAIL ... +3 on even neighborhood index for movement 0 and 1   Tests 1 failed | 18 passed
   ```

2. **OPCIONAL (aplicado). Heurística con `Math.hypot`.** `pathfinding.ts:116` (en `4804f38`). En
   V8, `Math.hypot(a, b)` difiere en 1 ulp de `Math.sqrt(a*a + b*b)` en 507 de 1681 pares enteros
   de `0..40`, y la selección compara `f` con `<` estricto. Medido: 0 caminos distintos en una
   comparación casi exhaustiva (un par de cada dos entre celdas caminables, 8 y 4 direcciones) en
   el mapa plano, el 10000 y el 7411. Se cambia a `Math.sqrt(dx*dx + dy*dy)`, que es bit a bit lo
   que calcula el Flash (`pathfinding.ts:122-128`). Decisión 11-9.
3. **OPCIONAL (decisión, sin código). Dos rarezas del Flash que no se replican.** El bucle que
   precalcula `isUnwalkableLayerObject` e `isTrigger` va hasta `cells.length - 1` (la última celda
   nunca cuenta como trigger ni 7020), y los triggers solo se esquivan si `!bIgnoreSprites && !isFight`
   (el reintento «ignorando sprites» de `InteractionsManager` los atraviesa). Replicarlo haría que
   un héroe pisara una salida a mitad de camino y el servidor lo teletransportara. Se mantiene el
   comportamiento seguro; queda anotado en la cabecera de `pathfinding.ts` y en la decisión 11-8.
   Si T6 lo ve, se lista como diferencia conocida.
4. **OPCIONAL. El `-1000` del destino `movement 1` no se puede observar.** Quitarlo no cambia
   ningún camino en 45.000 consultas: solo retrasa la extracción del destino, que se alcanza igual.
   Se deja como está (es lo que hace el Flash) y sin test propio.
5. **OPCIONAL. `fight: true` con `diagonals: true` no se rechaza.** El servidor anula los bloques
   `a, c, e, g` en pelea. El contrato lo deja a quien llama; queda escrito en C5 para el sprint 14.
6. **OPCIONAL. Servidor con `mapData` aún cifrado.** Si el descifrado del Java lanza, su rejilla es
   el hexadecimal troceado (basura) y puede cortar caminos válidos que el cliente calcula con la
   rejilla real. Anotado en `docs/server-issues.md`.

### Puntos pedidos

- **Aritmética de rejilla y rutas.** `cellToXY` = `getCellXCoord`/`getCellYCoord`
  (`PathFinding.java:2279-2292`, división entera con `Math.trunc`), `xyToCell` = `getCaseByPos`
  (`:2631-2634`), deltas = `GetCaseIDFromDirrection`, `distance` = `getDistanceBetween` (`:732-741`),
  `cellToCode` = `cellID_To_Code` (`CryptManager.java:24-28`). Comprobado a mano: 14 → (14,-14),
  43 → (15,-13), 478 → (30,2), `neighbor(28,1) = 43`, `neighbor(29,3) = null` (salto de 742 px),
  `neighbor(465,1) = null` y `cbwdbK` (28 → 57 → 86 por `c`, 100 por `d`). La expansión del
  servidor recorre cada bloque con el mismo delta que `expandPath`, así que el light path de
  `encodePath` describe exactamente las mismas celdas. Sin hallazgos.
- **Desviación 1 (tests de los sprints 02 a 04).** Todos los cambios están justificados por el
  sprint 11 y el Java; no se revierte nada. `GD` antes de `GI` es T5 paso 2 (y
  `GameClient.java:6326-6328` contesta a `GD` con el `GDM` completo); `restrictions: 0` en
  `reduce.test.ts` y en el snapshot es la ampliación de C4 (`CharacterState.restrictions`); las 14
  líneas son la consecuencia directa del `GD`; contar solo los `GDM` de 4 campos para «un `GI` por
  `GDM`» es correcto porque el `GDM` completo (`SocketManager.java:338-349`) es la respuesta a
  `GD`, no un cambio de mapa; los servidores falsos que contestan a `GD` imitan ese mismo Java.
- **Mapa 7787 y dato hexadecimal.** Las dos decisiones son correctas.
  `CryptManager.decompileMapData` (`CryptManager.java:78-118`) crea un `GameCase` con id `f/10`
  por cada 10 caracteres sin mirar `w` ni `h`, y `GameMap.getCase` (`GameMap.java:668-673`) los
  busca por id: las 180 celdas existen para el servidor y `cellCount = cells.length` es lo
  coherente. El servidor solo deja el dato sin descifrar cuando `decryptMapData` lanza
  (`GameMap.java:150-160`), y entonces es el hexadecimal de la BD (pares `0-9a-fA-F`, longitud par).
  Un `mapData` descifrado nunca es solo hexadecimal, y uno ya descifrado en BD hace lanzar el
  `Integer.parseInt(sub, 16)` del Java y llega tal cual.

### Documentación aplicada

- `docs/CONTRACTS.md`: «Ampliaciones (sprint 11)» en C3, C4 y C5 con los textos propuestos. En C4
  se corrige «nunca lanza» por «no lanza `MapDataError`» (los errores de programación se relanzan) y
  se añade la regla del dato hexadecimal; C5 se completa con la semántica de `findPath` (resultado
  sin origen, `null`, `maxSteps` sobre el coste base, pelea con 4 direcciones, tramo truncado en
  `movement 0` y quién calcula `blockers`). Firmas nuevas de `neighbor` y `findPath`, y tres filas
  en el registro de ampliaciones.
- `docs/decisions.md`: filas 11-4 a 11-9 (las 4 propuestas, en el formato de la tabla, más las
  decisiones de esta revisión).
- `sprints/sprint-11-nucleo-mapa.md`: detección del dato cifrado, mapas 7787 y 1, `+0.5`
  verificado en el bytecode, cálculo de la heurística, emisor `out.game.mapFull()`, entregables
  (`directionDeltas` en `grid.ts`, `rootY(cellId, mapWidth, groundLevel)`, `selectors.ts`,
  fixtures 7787 y 1) y comandos con `pnpm exec tsx` en T1, T6 y criterios.
- `docs/server-issues.md`: entrada del `mapData` que se queda cifrado.

```
$ pnpm check
Checked 297 files in 160ms. No fixes applied.
✔ no dependency violations found (293 modules, 846 dependencies cruised)
 Test Files  82 passed (82)
      Tests  551 passed (551)
```

## Cierre de PENDIENTE-SERVIDOR (17-oct-2026)

Contra el Docker de `../server` (game Kotlin = Java 1.8.102, `docker compose up -d --build`).
Antes hubo que arreglar cuatro cosas en el cliente, todas con test:

- `YSS1` antes de `GC1` (`out.game.soulStoneSlot`, `autoReplies`): sin él el game 1.8.102 ignora
  el `GC` (`02-game/src/game/GameClient.java:396-404,6378-6382`). Los servidores falsos de los
  tests (`fakeServer.ts`, `fakeDemonis.test.ts`) se comportan igual; `map-7411.jsonl` regenerado.
- `GDM` corto con clave vacía (mapas sin cifrar; `Dcuno` estaba en el 21000): el parser la
  rechazaba y la sesión se quedaba en `entering` (`docs/server-issues.md`).
- `resetCharacter` reconoce los textos MJ del game Kotlin, que están en español
  (`docs/server-issues.md`), y sigue adelante si `RES` contesta "no conectado".
- `lintRecord` (C9) solo busca la contraseña `#1` en líneas `out`, como `anonymizeRecord`: el
  `ASK` de `Dcuno` trae efectos de objeto con `#1` y daba falso positivo.
- `export-map-fixtures`: la consulta iba entre comillas dobles en el `sh -c` del contenedor y
  `` `key` `` se ejecutaba como comando; ahora va entre simples.

```text
$ pnpm db:test-accounts            # dos veces: 8 filas dctest1..dctest8, logged=0, sin errores
$ pnpm bot setup                   # dos veces: OK setup (la segunda no crea nada)
$ pnpm bot login --account dctest1
OK login dctest1 gm=1 server=2 characters=1
$ pnpm bot enter --account dctest1
OK enter dctest1 character=Dcuno(38) map=10298 phase=world
$ pnpm bot enter --account dctest2
OK enter dctest2 character=Dcdos(39) map=10298 phase=world
$ pnpm bot reset --name Dcdos
OK reset Dcdos
$ pnpm --filter @dc/oracle-proxy start probe-gd --db <filas de maps>
GD 10298: cellsEqual=true (lengthGd=4790 lengthExpected=4790)
$ pnpm --filter @dc/oracle-proxy start lint ../../fixtures/raw
OK 2 ficheros, 196 registros
$ pnpm bot enter --account dctest1 --record fixtures/scenarios/bot-enter-dctest1.jsonl
$ pnpm --filter @dc/oracle-proxy start lint ../../fixtures/scenarios
OK 3 ficheros, 171 registros
$ pnpm vitest run --project transport-golden bot-enter
Snapshots 1 written; Tests 2 passed
$ pnpm exec tsx tools/bot/scripts/export-map-fixtures.ts 10000 6 4 7411 8954 7787 1
OK x7; mismo contenido que fixtures/maps (solo cambia el orden de claves JSON; no se reescriben)
$ pnpm test:e2e
sprint03-login 4 passed; sprint04-enter 5 passed; sprint11-map 2 passed
map-parity 1 failed: falta assets-out/maps (salida del pipeline, no existe en esta máquina)
$ pnpm check
Tests 803 passed
```

Lo que queda del sprint es solo PENDIENTE-USUARIO (capturas con el cliente Flash), así que el
estado sigue en `PARCIAL`. `map-parity` (sprint 10) queda pendiente de una pasada del pipeline.
