# Sprint S05: `GameClient` partido en manejadores por prefijo

| Campo              | Valor                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------- |
| Ejecutor principal | Claude. Criterio en el contrato del manejador (T1) y en los smokes previos (T2); mecánico en los traslados (T3) |
| Revisión           | Automática: `tools/audit/s05/moved-bodies.py` compara cada método trasladado con su original |
| Depende de         | S04b `HECHO` (16-oct-2026)                                                                  |
| Carril             | S                                                                                           |
| Desbloquea         | S05b (`Player`) y S05c (`Fight`); hace legible el delta 1.8.102 que toca `GameClient`        |

## Objetivo

Al terminar, `game/src/game/GameClient.kt` (10.079 líneas) solo guarda el estado de la sesión, el
reparto de `parsePacket` y los métodos que usan otras clases. Cada familia de paquetes (primera letra
del paquete) vive en su propia clase de `game/src/game/handler/`. El comportamiento no cambia: cada
método trasladado es textualmente el original salvo las sustituciones permitidas, lo comprueba un
script, y la suite de smokes y la cobertura siguen igual.

## Por qué solo `GameClient`

La tabla de sprints ponía `GameClient`, `Player` y `Fight` en un solo S05. Son 25.000 líneas con
contratos distintos: `GameClient` es un despachador de paquetes sin herencia ni llamadas desde fuera
(salvo `kick`, `addAction`, `send` y poco más), mientras que `Player` y `Fight` los usan cientos de
clases. Se hace primero el caso fácil y medible; `Player` y `Fight` pasan a S05b y S05c con su propia
spec, escrita con lo aprendido aquí.

## Contexto mínimo

### Familias de paquetes (`parsePacket`, `GameClient.kt:307`)

| Prefijo | Método de entrada | Clase nueva | Huecos de cobertura (líneas sin cubrir de la familia) |
| --- | --- | --- | --- |
| `A` | `parseAccountPacket` | `AccountPackets` | 210 |
| `B` | `parseBasicsPacket` | `BasicsPackets` | 240 (`tchat` 189) |
| `C` | `parseConquestPacket` | `ConquestPackets` | 45 |
| `c` | `parseChanelPacket` | `ChannelPackets` | 0 |
| `D` | `parseDialogPacket` | `DialogPackets` | 150 (`response` 65) |
| `d` | `parseDocumentPacket` | `DocumentPackets` | 0 |
| `E` | `parseExchangePacket` | `ExchangePackets` | 1.700 (`movementItemOrKamas` 667, `request` 191, `buy` 177, `ready` 126) |
| `e` | `parseEnvironementPacket` | `EnvironmentPackets` | 26 |
| `F` | `parseFrienDDacket` | `FriendPackets` | 60 |
| `f` | `parseFightPacket` | `FightPackets` | 38 |
| `G` | `parseGamePacket` | `GamePackets` | 650 (`actionAck` 82, `gameParseDeplacementPacket` 74) |
| `g` | `parseGuildPacket` | `GuildPackets` | 500 |
| `h`, `K` | `parseHousePacket`, `parseHouseKodePacket` | `HousePackets` | 35 |
| `i` | `parseEnemyPacket` | `EnemyPackets` | 34 |
| `J` | `parseJobOption` | `JobPackets` | 14 |
| `O` | `parseObjectPacket` | `ObjectPackets` | 500 (`movementObject` 198) |
| `P` | `parseGroupPacket` | `PartyPackets` | 85 |
| `Q` | `parseQuestData` | `QuestPackets` | 0 |
| `R` | `parseMountPacket` | `MountPackets` | 120 |
| `S` | `parseSpellPacket` | `SpellPackets` | 40 |
| `T` | `parseFoireTroll` | `TrollFairPackets` | 26 |
| `W` | `parseWaypointPacket` | `WaypointPackets` | 15 |
| `w` | `parsePanel` (y morfos, títulos, sets) | `PanelPackets` | 450 |
| `Y`, `X`/`Z`, `x` | `parseDemonisClientPacket`, `parseMapPacket`, `parseNativeRapidStuff` | `DemonisPackets`, `MapPackets`, `RapidStuffPackets` | 600 |

### Contrato del manejador (T1 lo fija en código)

```kotlin
package game.handler

class MountPackets(private val client: GameClient) {
    // Accesos con el mismo nombre que tenían en GameClient: los cuerpos se copian sin tocar.
    private var player: Player? get() = client.player; set(v) { client.player = v }
    ...
    fun parseMountPacket(packet: String) { ...cuerpo original... }
    private fun buyMountPark(packet: String) { ...cuerpo original... }
}
```

- Un manejador por familia, sin estado propio salvo el que solo usa esa familia (`hdvBrowseCategory`
  va a `ExchangePackets`, por ejemplo). El estado compartido sigue en `GameClient`.
- `GameClient` crea los manejadores una vez (`@JvmField val mountPackets = MountPackets(this)`) y
  `parsePacket` llama a `mountPackets.parseMountPacket(packet)`.
- Los métodos públicos de `GameClient` que usan otras clases (`kick`, `addAction`, `removeAction`,
  `send`, `leave`, `replayHeroQuest`, `onMovementItemClass`, `changeName`, `parsePacket`) se quedan
  donde están o delegan: ningún llamador de fuera de `game/` cambia en este sprint.
- Los campos privados de `GameClient` que necesite un manejador pasan a `@JvmField var` públicos,
  como ya lo es `player`. Nada de `internal` (`MIGRATION.md`).

### Sustituciones permitidas en un método trasladado

1. `this` como argumento o receptor que debía ser el `GameClient` pasa a `client`.
2. Llamadas a un método que se quedó en `GameClient` o fue a otro manejador: `client.x(...)` o
   `client.<manejador>.x(...)`.
3. Visibilidad de la firma (`private` a público) cuando otro manejador lo llama.

Cualquier otra diferencia es un cambio de comportamiento y va en `tools/audit/s05/moved-allow.tsv`
con su motivo, o no entra.

## Entregables

| Ruta | Qué es |
| --- | --- |
| `game/src/game/handler/*.kt` | Un manejador por familia |
| `game/src/game/GameClient.kt` | Estado de sesión, `parsePacket` y métodos usados desde fuera |
| `tools/audit/s05/move-methods.py` | Traslada una lista de métodos de `GameClient` a un manejador |
| `tools/audit/s05/moves.sh` | Todos los traslados en orden; reproduce el reparto desde `c256f66` |
| `tools/audit/s05/moved-bodies.py` | Compara cada método de `game/handler/` con el de `GameClient.kt` en `c256f66`; paso del CI |
| `tools/audit/s05/moved-allow.tsv` | Diferencias aceptadas, con motivo |
| `tools/smoke/coverage_summary.py` | La fila `game.GameClient` suma `game.handler.*` |
| `tools/smoke/demonis_*_smoke.py` nuevos | Los de T2 |
| `sprints/reports/sprint-S05.md` | Informe |

## Tareas

### T1: contrato y herramienta (Claude, criterio)

1. `move-methods.py`: recibe la clase destino y la lista de métodos; los saca de `GameClient.kt` con
   un lexer que respeta cadenas y comentarios, escribe el manejador con los accesos de arriba y
   cambia las llamadas de `parsePacket`.
2. `moved-bodies.py`: normaliza `client.` y la visibilidad y compara con el original. Sale con 1 si
   hay una diferencia sin entrada en `moved-allow.tsv`.
3. Primer traslado de prueba con una familia pequeña y cubierta (`R`, monturas). Build, smokes de
   monturas y cobertura.
4. Ajustes de las auditorías que leen rutas: `traps-verdicts.tsv` y `literal-diff.py` emparejan
   `GameClient.java` con `GameClient.kt` más `game/handler/*.kt`; la línea base de detekt se
   regenera sin que suba el total de incidencias.

### T2: smokes antes de los traslados con huecos (Claude, criterio)

Regla del S04b: un método de la lista de huecos no se traslada sin un smoke que lo ejecute. Para este
sprint, como el traslado es textual y lo vigila `moved-bodies.py`, basta con que cada **familia**
tenga al menos un smoke que entre por su método de entrada. Se añaden smokes para los huecos más
grandes que se puedan ejercitar con el dump:

| Smoke | Familia | Qué comprueba |
| --- | --- | --- |
| `demonis_chat_smoke.py` | `B` | Mensaje en canal general, privado a otro jugador conectado, canal desactivado, comando de jugador `.` |
| `demonis_shop_smoke.py` | `E` | Tienda de PNJ: lista, compra (`EBK`, kamas, objeto) y venta (`ESK`) |

Las familias sin ningún smoke (`J`, `T`, `h`/`K`) se trasladan igual: `moved-bodies.py` es la garantía
y se apunta en el informe.

### T3: traslados (Claude, mecánico)

Por orden de tamaño creciente, una familia por paso: compilar, `moved-bodies.py`, smokes de la
familia. Commit cada pocas familias. `E`, `G` y `O` al final.

### T4: cierre

Suite completa tres veces, `coverage.sh` sin bajar, informe.

## Criterios de aceptación

```bash
cd server
./gradlew build detekt && tools/unsafe-calls-ratchet.sh && tools/logging-ratchet.sh
python3 tools/audit/s05/moved-bodies.py           # 0 diferencias sin permiso
python3 tools/audit/traps.py && python3 tools/audit/literal-diff.py
sg docker -c tools/smoke/run_all_demonis.sh       # fail=0, tres veces
sg docker -c tools/smoke/coverage.sh              # sin bajadas frente a coverage-baseline.tsv
wc -l game/src/game/GameClient.kt                 # menos de 2.000 líneas
```

## Fuera de alcance

- Cambiar lo que hace un método trasladado, aunque sea un bug evidente: se apunta en el backlog.
- Retirar los `!!` de los métodos trasladados (el ratchet no puede subir; bajar es S03 continuo).
- Renombrar métodos heredados (`parseFrienDDacket`, `LinkItem`...): siguen igual para que
  `moved-bodies.py` los empareje. Se renombran en un paso aparte cuando todo esté trasladado.
- `Player` (S05b) y `Fight` (S05c).

## Trampas conocidas

- `this` dentro de una lambda de un método trasladado sigue siendo el manejador; si el original lo
  pasaba como `GameClient`, el compilador avisa por tipo. Si lo pasaba como `Any` (log, `equals`), no:
  `move-methods.py` lista todos los `this` que deja en el cuerpo para revisarlos.
- Los cuerpos con `{` o `}` dentro de cadenas: el lexer de `audit_common.py` ya los resuelve.
- detekt empareja su línea base por clase y firma: lo trasladado aparece como incidencia nueva.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
| - | -------- | ------- | ------------------ |
| 1 | ¿Paquete `game.handler` o uno por familia? | bajo | `game.handler`, un fichero por familia |
| 2 | ¿Los manejadores se exponen para tests unitarios? | bajo | No en este sprint: necesitan `World` cargado |
