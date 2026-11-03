# Sprint S08: lo útil de Demonis 1.14.8

**Estado:** PENDIENTE. **Depende de:** nada. Va antes del sprint 38 del cliente.
**Ejecutor:** SONNET; OPUS para la navegación.

## Objetivo

Traer al servidor Kotlin los arreglos y la navegación de la 1.14.8 que sirven a Pippop, sin
reproducir el resto. A diferencia del S07, no es una sincronización completa: Pippop ya no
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
- **T3. Vecinos y bordes.** `RetroMapNeighborhood`, `ContinuousMapPrefetch` con
  `continuous-retro.tsv`, y `BorderCrossing` sin la parte de héroes. Los paquetes `YMP|NEAR`,
  `YMN` y `YEB` se documentan en `../../client/docs/` y se dejan listos para el sprint 39.
- **T4. Datos de Frigost.** Los dumps ya son los de la 1.14.8, así que una base nueva los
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
