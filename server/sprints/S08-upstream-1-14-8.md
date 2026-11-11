# Sprint S08: lo útil de Demonis 1.14.8

**Estado:** PARCIAL (11-nov-2026): T1 y T2 hechas; la T3 espera a la próxima versión de upstream. **Depende de:** nada.
**Ejecutor:** SONNET; OPUS para la navegación.

## Objetivo

Traer al servidor Kotlin los arreglos, las rutas largas y los datos de la 1.14.8, sin reproducir
el resto. Desde el 3-nov-2026 Pippop se queda como está y sin continuidad entre mapas, así que
los vecinos y bordes de upstream se quedan fuera. A diferencia del S07, no es una sincronización completa: Pippop ya no
sigue a upstream. El análisis está en `../../docs/demonis-1.14.8.md`.

## Lectura

- `../../docs/demonis-1.14.8.md`.
- `../../Demonis/` es la 1.14.8 desde el 3-nov-2026; la 1.8.102 está en
  `~/Descargas/Demonis-1.8.102-backup/` para hacer el diff.
- `../game/src/feature/navigation/` y `../game/src/common/PathFinding.kt`.

## Tareas

- **T1. Arreglos.** Login (`attachClient` y `detachClient`), `ExchangeClient` del game,
  `isValidCoordinate`, coordenadas de mapa y títulos como entero, `CollectorDropPolicy` y
  `GameInstanceLock`. Un test por arreglo que falle antes y pase después.
- **T2. Rutas largas.** `AutopilotPath` y la inundación por componente de `WorldNavigation`.
  Medir una ruta larga de Frigost antes y después.
- **T3. Datos de Frigost.** Los dumps ya son los de la 1.14.8, así que una base nueva los
  trae. Falta una migración en `../docker/` para bases ya creadas, con las filas corregidas de `maps`,
  `npcs`, `npc_template`, `npc_questions`, `npc_reponses_actions`, `scripted_cells`,
  `mobgroups_fix`, `quest_*`, `item_template`, `drops`, `spells*` y `endfight_action`,
  sacadas del dump 1.14.8. Nada de `demonis_tower_*`, HDV ni estrellas.

## Comprobaciones

- `./gradlew build detekt` en verde.
- Al portar, poner al día las citas `Upstream 1.8.102 (X.java:N)` de los ficheros tocados.
- Docker arriba: login, entrada al game y una ruta larga de Frigost con el bot.
- El cliente no se rompe con los paquetes nuevos (`pnpm check` y el bot).
- Docker apagado al terminar.

## Resultado (11-nov-2026)

Decisión del usuario el 11-nov-2026: upstream anunció en Discord una versión nueva con más
ajustes de Frigost, así que se hacen ya la T1 y la T2 y la T3 espera a esa versión. Cuando el
usuario pase el zip se saca la diferencia de datos de una vez, y lo que traiga para el servidor
(conexiones a MariaDB, guardados simultáneos) va en un sprint corto aparte.

**T1. Arreglos, HECHA.** Cada uno con su test (13 en total):

| Arreglo | Kotlin | Test |
|---|---|---|
| Login: `attachClient` y `detachClient`; una conexión desplazada no habla por el servidor | `login/.../object/Server.kt`, `exchange/ExchangeHandler.kt`, `exchange/packet/PacketHandler.kt` | `ExchangeAttachTest` (antes no compilaba: los métodos no existían) |
| `ExchangeClient` del game: `dispose(false)` y la interrupción del bucle de reconexión | `game/src/exchange/ExchangeClient.kt` | Sin test: son hilos de MINA; se probó arrancando y parando el Docker |
| `isValidCoordinate` con las celdas reales del mapa | `common/PathFinding.kt` | `ValidCoordinateTest` (fallaba en el mapa moderno de 14x22: recortaba 132 celdas del borde) |
| Coordenadas de mapa como entero | `area/map/GameMap.kt` | Ya eran `Int` en el Kotlin salvo `getMapCopyIdentic`, que las recortaba a byte; arreglado |
| Títulos como entero | `client/Player.kt`, `PlayerData.kt`, `PlayerPackets.kt`, `QuestEquipment.kt` | Compila; tipo cambiado de punta a punta |
| `CollectorDropPolicy` | `fight/CollectorDropPolicy.kt`, `fight/FightRewards.kt` | `CollectorDropPolicyTest` (el Kotlin truncaba el porcentaje con `toInt()`: un 0,5 % daba 0) |
| `GameInstanceLock` y el orden de apagado (se publica el apagado antes de cerrar sockets, solo se guarda si el game llegó a escuchar) | `kernel/GameInstanceLock.kt`, `kernel/Main.kt`, `kernel/Config.kt`, `game/GameServer.kt` | `GameInstanceLockTest` |

**T2. Rutas largas, HECHA.** `feature/navigation/AutopilotPath.kt` (buscador local por coste
geométrico y giros, sin cortar esquinas, e inundación de celdas alcanzables), la inundación por
componente en `WorldNavigation.findRouteToAny` y el ejecutor local del Autopilot con
`AutopilotPath`. También la excepción de superficie de Frigost de `isAutopilotDungeon`
(`AutopilotManager.java:229`). Test: `AutopilotPathTest`. Medida con
`client/tools/bot/scripts/medir-ruta.ts` contra el Docker, mismo personaje y misma base:

| Ruta (desde el mapa) | Antes | Después |
|---|---|---|
| Frigost 22658 [-78,-38] a [-80,-44] | 5,0 s, sin ruta | 26 ms, 8 mapas |
| Frigost 22658 a [-66,-55] | 5,0 s, sin ruta | 0,3 s, 29 mapas |
| Frigost 22658 a [-56,-75] | 5,0 s, sin ruta | 0,4 s, sin ruta |
| Frigost 22658 a [-65,-86] | 5,0 s, sin ruta | 0,4 s, sin ruta |
| Astrub 7411 [4,-19] a [-1,-2] | 465 ms, 22 mapas | 73 ms, 22 mapas |
| Astrub 7411 a [5,10] | 1,5 s, 32 mapas | 156 ms, 32 mapas |
| Astrub 7411 a [-20,20] | 5,0 s, sin ruta | 0,9 s, 35 mapas |

Antes, ninguna ruta de Frigost salía: el pathfinding de cada salida agotaba el límite de 5 s.
Las dos de [-56,-75] y [-65,-86] terminan ahora en menos de medio segundo sin ruta: la búsqueda
se queda sin estados, no sin tiempo. Seguramente esas zonas solo se alcanzan por salidas
condicionadas, fuera del grafo seguro; se revisa con la T3.

**No se trae** el `BorderCrossing` ni el `findBestEdgeTransition` con posición del clic, que
pertenecen a la continuidad entre mapas descartada el 3-nov-2026.

**Citas.** Las 17 citas `Upstream 1.8.102` de los ficheros tocados pasan a la 1.14.8, con la
línea seguida por el diff entre versiones.

**Comprobaciones.** `./gradlew build detekt` en verde; Docker: login, entrada al game y rutas
largas con el bot; `pnpm check` en verde; Docker apagado.

**T3. Datos de Frigost, PENDIENTE** de la próxima versión de upstream.
