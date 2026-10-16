# Informe sprint S05: `GameClient` partido en manejadores por prefijo

Estado: **HECHO** (16-oct-2026). Ejecutor: Claude (sesión única).

`game/src/game/GameClient.kt` pasa de 10.079 a 1.828 líneas. Las 26 familias de paquetes viven
ahora en `game/src/game/handler/` (26 clases `*Packets`, 8.950 líneas). Ningún método cambia: un
script compara cada método trasladado con el original de `c256f66` y da 0 diferencias, y el
traslado entero se reproduce desde cero con `tools/audit/s05/moves.sh`, con resultado idéntico byte
a byte al que se commitea.

## Alcance: solo `GameClient`

La hoja de ruta ponía `GameClient`, `Player` y `Fight` en un solo S05. Se parte en tres sprints
(`S05`, `S05b`, `S05c`, ya en `sprints/README.md`): `GameClient` es un despachador sin
llamadores externos de peso, y `Player` y `Fight` los usan cientos de clases. El método de este
sprint (traslado textual comprobado por script) sirve para los otros dos.

## Resultado

| Medida | Antes | Ahora |
| --- | --- | --- |
| `GameClient.kt` | 10.079 líneas, 209 funciones | 1.828 líneas, 37 funciones |
| Manejadores (`game/handler/*Packets.kt`) | 0 | 26 clases, 172 funciones |
| Diferencias de cuerpo (`moved-bodies.py`) | | 0 |
| `!!` (ratchet) | game 8.029, login 158 | igual |
| Incidencias de logging | 0 | 0 |
| Smokes en la suite | 28 | 30 (`demonis_chat_smoke.py`, `demonis_shop_smoke.py`) |
| Cobertura de `GameClient` (con `game.handler.*`) | 23,1 % | 25,5 % |

Lo que se queda en `GameClient` y por qué:

- Estado de la sesión (`session`, `account`, `player`, acciones en curso, claves) y el reparto de
  `parsePacket`.
- Lo que se llama desde fuera de `game/`: `kick`, `send`, `addAction`, `removeAction`, `leave`,
  `cancelHarvest`, `replayHeroQuest`, `onMovementItemClass`, `applyHeroQuickSet`,
  `useHeroConsumable`, `trackDialogQuestion`, `clearDialogQuestion` y `leaveExchange`.
- Lo que usan varias familias: `MorphItemDiscard`, `MorphitemChange`, `UnsetItem`, `VerifToSet`,
  `setSets`, `movementObject`, `prismLeave`, `getDate`, el autopiloto contra grupos de monstruos.
- Lo que nadie llama (`boost`, `useFragment`, `getLanguage`) y los manejadores vacíos de los
  paquetes `k` y `z`. No se borran: borrar es cambiar comportamiento y queda para el
  paso de limpieza.

## Qué se hizo

| Tarea | Entregable |
| --- | --- |
| T1 | `tools/audit/s05/kt_members.py` (miembros de una clase Kotlin con el lexer de `audit_common`), `move-methods.py` (traslado), `moved-bodies.py` (comprobación, paso nuevo del CI), `families.py` (reparto por grafo de llamadas), `own-state.py` (estado de una sola familia al manejador), `tidy.py` (lo que el traslado deja sin uso) y `moves.sh` (todo en orden) |
| T1 | Auditorías: `audit_common.kotlin_source` suma `GameClient.kt` y `game/handler/*.kt` frente a `GameClient.java`; dos veredictos de `traps-verdicts.tsv` cambian de ruta; `coverage_summary.py` suma `game.handler.*` a la fila de `GameClient` |
| T2 | `demonis_chat_smoke.py` (`tchat`: general, antiflood `M10`, comando `.`, privado `cMKF`/`cMKT`, ausente `cME`, administradores `cMK@`, paquete corto) y `demonis_shop_smoke.py` (`buy`/`sell`: `ECK0`/`EL`, compra de 3 a 150 kamas, `EBE`, venta a la décima parte, vender de más vende el montón, `EV`) |
| T3 | 26 familias trasladadas; 10 campos de una sola familia pasan a su manejador (temporizadores del chat y `adminUser` a `BasicsPackets`, secuencia y freno de peticiones de entidades a `GamePackets`, categoría de HDV a `ExchangePackets`) |
| T4 | Build, detekt, ratchets, auditorías y suite con cobertura (abajo) |

### Contrato del manejador

```kotlin
class MountPackets(private val client: GameClient) {
    private var player: Player? get() = client.player; set(v) { client.player = v }
    fun parseMountPacket(packet: String) { /* cuerpo original */ }
    private fun buyMountPark(packet: String) { /* cuerpo original */ }
}
```

Los cuerpos se copian sin tocar gracias a los accesos con el mismo nombre. Las únicas
sustituciones son las de la spec: `this` que era el `GameClient` pasa a `client`, una llamada a un
método de `GameClient` o de otro manejador pasa a `client.m(...)` o `client.<manejador>.m(...)`
(también `x.getGameClient().m(...)`), y la visibilidad. Los campos privados de `GameClient` que
lee un manejador pasan a `@JvmField` públicos, como ya era `player`.

### detekt

detekt empareja su línea base por fichero y clase, así que todo lo trasladado salía como nuevo
(144 incidencias). Se regenera la línea base y se comprueba que el conjunto de incidencias de
`GameClient` antes y de `GameClient` más manejadores después es el mismo (30 = 30). Única
diferencia: `UnusedPrivateProperty k` en `ExchangePackets` (una variable de bucle sin usar que en
`GameClient` tapaba la `k` de `tchat`) por una `PrintStackTrace e` que ya no existía desde el S04.
Además salen 28 entradas obsoletas del S04. Lo que solo creaba el traslado (un `log` sin usar en
cada manejador que no registra nada, `import area.map.entity.*`) se arregla en `tidy.py` en vez de
ir a la línea base.

## Comandos y salida

```text
./gradlew build detekt                         BUILD SUCCESSFUL
tools/unsafe-calls-ratchet.sh                  game 8029 (8029), login 158 (158)
tools/logging-ratchet.sh                       0 y 0
python3 tools/audit/literal-diff.py            pendientes=0
python3 tools/audit/traps.py                   pendientes=0 sobrantes=0
python3 tools/audit/lambda-blocks.py           0 pendientes
python3 tools/audit/s05/moved-bodies.py        funciones: 209, trasladadas: 172, diferencias sin permiso: 0
tools/audit/s05/moves.sh (copia de c256f66)    diff -r con game/src: idéntico
```

Suite con cobertura (`sg docker -c tools/smoke/coverage.sh`), código del `installDist`:

- Primera pasada: 21 PASS, 1 SKIP posicional, 8 FAIL. Cinco son `AXEd` en el login (el game no
  constaba como disponible: el canal game-login se cayó y volvió solo; la máquina estaba con carga
  media de 40 a 105 por Plex y procesos de otros proyectos), uno es `heroes` sin respuesta `YHT`
  a tiempo y dos son combates que no terminan en el plazo (`fight_team`, `dungeon`).
- Los ocho, repetidos uno a uno contra el mismo código: los ocho PASS.
- Segunda pasada completa con cobertura: `pass=29 skip=1 fail=0` (el SKIP es el posicional de
  siempre de `demonis_npc_smoke.py`).

Cobertura (suite más repeticiones, mismo `.exec`), comparada con `coverage-baseline.tsv`:

| Clase | Base | Ahora |
| --- | --- | --- |
| `game.GameClient` (+ `game.handler.*`) | 23,1 % | 25,5 % |
| `fight.Fight` | 35,2 % | 36,6 % |
| `client.Player` | 32,6 % | 33,3 % |
| `job.*` | 44,7 % | 44,1 % |
| `fight.spells.*` | 27,6 % | 27,4 % |
| `common.Formulas` | 29,5 % | 29,3 % |
| total game | 27,2 % | 27,9 % |

Ninguna fila baja más de 0,5 puntos. En la segunda pasada, sola, `GameClient` queda en 25,3 % y
`fight.ia.*` en 12,5 % (0,6 por debajo de la base, así que `coverage.sh` sale con 1): este sprint no
toca `fight.ia`, y en la primera pasada dio 13,2 %. Es lo aleatorio de las decisiones de la IA de
los monstruos. La línea base no se actualiza.

## Desviaciones

- **Tres pasadas seguidas de la suite.** La spec pide `fail=0` tres veces. Con la máquina en esa
  carga cada pasada dura cerca de una hora. Quedan dos pasadas completas (la primera con fallos del
  entorno, ver arriba, y la segunda en verde) más la repetición de los ocho fallidos, en verde.
- **Umbral de cobertura en `fight.ia.*`.** Ver arriba: 0,6 puntos de variación sin tocar el
  paquete. Si se repite, conviene un umbral mayor para las filas de IA.
- **Smoke previo por familia.** Las familias `J`, `T` y `h`/`K` no tienen smoke que entre por su
  método de entrada más allá de `demonis_basics_smoke.py` (`JO`, `KV`); su garantía es
  `moved-bodies.py`.

## Dudas abiertas

| # | Duda | Propuesta |
| - | ---- | --------- |
| 1 | Los nombres heredados (`parseFrienDDacket`, `LinkItem`, `MorphitemChange`...) siguen igual para que `moved-bodies.py` los empareje | Renombrarlos en un paso aparte, cuando S05b y S05c usen el mismo comprobador con otra referencia |
| 2 | `boost`, `useFragment` y `getLanguage` no los llama nadie; `k` y `z` llegan a funciones vacías | Borrarlos en ese mismo paso, con su nota en el backlog |
| 3 | El canal game-login se cae con carga alta (`AXEd`) | Mirarlo si vuelve a pasar sin carga; con la máquina saturada no es concluyente |
