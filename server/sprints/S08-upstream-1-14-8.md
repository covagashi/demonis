# Sprint S08: lo útil de Demonis 1.14.8

**Estado:** HECHO (11-nov-2026). **Depende de:** nada.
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

Upstream anunció en Discord el 11-nov-2026 una versión nueva. Primero la T3 iba a esperarla,
pero el usuario pidió hacerla ya con la 1.14.8. Revisar esa versión nueva queda como deuda técnica
del sprint 43 (`../../client/sprints/sprint-43-publicacion-web.md`), antes de contratar la VPS.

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
Las rutas a [-56,-75] y [-65,-86] siguen sin salir, aunque ahora terminan en menos de medio
segundo. Revisado tras la T3: los tramos existen (de 22658 a [-66,-55], 29 mapas, y de ahí a
[-56,-75], otros 29), pero la ruta entera agota las cotas de la búsqueda (10.000 estados y 40.000
comprobaciones de salida con `autopilot.maxMaps=250`), que son las mismas en la 1.14.8
(`WorldNavigation.java:171-173`). Se deja como está, por paridad; el jugador lo hace en dos tramos.

**No se trae** el `BorderCrossing` ni el `findBestEdgeTransition` con posición del clic, que
pertenecen a la continuidad entre mapas descartada el 3-nov-2026.

**Citas.** Las 17 citas `Upstream 1.8.102` de los ficheros tocados pasan a la 1.14.8, con la
línea seguida por el diff entre versiones.

**Comprobaciones.** `./gradlew build detekt` en verde; Docker: login, entrada al game y rutas
largas con el bot; `pnpm check` en verde; Docker apagado.

**T3. Datos de Frigost, HECHA** (con la 1.14.8, a petición del usuario). Medido fila a fila
entre los dumps 1.8.102 y 1.14.8: de las tablas estáticas solo cambia `maps`. Los PNJ, sus
preguntas y respuestas, las celdas con acción, los grupos fijos, las misiones, los objetos, los
drops, los hechizos y `endfight_action` son idénticos, así que la lista de tablas de arriba sobraba
(`../../docs/demonis-1.14.8.md` decía «unas 30 tablas», y no era así). En `maps` cambian 850
mapas:

| Cambio | Mapas |
|---|---|
| Solo la clave | 474 |
| Fecha, clave y `mapData` (SWF nuevo) | 245 |
| Las 65 salas de Frigost y Sakaï (subáreas 813 a 826): fecha, alto, `places`, `mapData`, posición y fondo | 65 |
| Grupos de monstruos (`monsters`, `numgroup`) | 49 |
| Otros (fondo, fecha) | 17 |

Los 440 mapas nuevos son de la Torre (`modern_tour_*`, subárea 54) y de las dimensiones (5000 a
5008 y 9990): no se importan. HDV, `demonis_tower_*` y los objetos del login son datos de uso.

- `../docker/migrate-1.14.8.sh`: carga `maps` del dump 1.14.8 en una tabla temporal y reemplaza
  solo los mapas que ya existen y difieren; se puede repetir (la segunda vez reemplaza 0). Aplicado
  a la base del Docker: 850 reemplazados, 0 distintos después. La base local era idéntica al dump
  1.8.102 en `maps`, así que no había cambios propios que proteger.
- Cliente: el pipeline no podía con los SWF de la 1.14.8. Unos 3.800 traen `canUseObject` y
  compañía como 0 y 1 (`maps-worker.ts` los acepta, igual que el Flash), y las 65 salas traen
  además `<id>.swf`, copia idéntica de `<id>_<fecha>.swf` (`maps.ts` las salta). `data-maps`
  regenerado: 16.955 mapas, 0 errores (antes 16.120); después `asset-indexes`, `publish` y
  `web-publish`. Los mapas que ya estaban solo cambian en los indicadores `can*` y algún dato
  suelto del SWF; `mapData` no cambia en ninguno. El cliente monta la rejilla con el `mapData` del
  `GDM` del servidor, así que la base es la que manda.
- Comprobado con el bot contra el Docker migrado: el game arranca sin errores nuevos (los avisos
  de los mapas 6528, 9467 y 10693 ya salían antes); en 8 mapas cambiados el `GDM` trae la fecha
  nueva y el cliente tiene su JSON; los 850 `mapData` se descifran con su clave y dan las celdas
  de su tamaño.
