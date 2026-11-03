# Sprint S08: lo útil de Demonis 1.14.8

**Estado:** PENDIENTE. **Depende de:** nada. Va antes del sprint 38 del cliente.
**Ejecutor:** SONNET; OPUS para la navegación.

## Objetivo

Traer al servidor Kotlin los arreglos y la navegación de la 1.14.8 que sirven a Pippop, sin
reproducir el resto. A diferencia del S07, no es una sincronización completa: Pippop ya no
sigue a upstream. El análisis está en `../../docs/demonis-1.14.8.md`.

## Lectura

- `../../docs/demonis-1.14.8.md`.
- Java nuevo en `~/Descargas/demonis-1.14.8/extract/Demonis/` (no está en el repo).
- `../game/src/feature/navigation/` y `../game/src/common/PathFinding.kt`.

## Pregunta para el usuario al empezar

1. Reemplazar `Demonis/` del repo por la 1.14.8 como referencia, como se hizo con la
   1.8.102. Sin permiso, el sprint cita las rutas de `~/Descargas`.

## Tareas

- **T1. Arreglos.** Login (`attachClient` y `detachClient`), `ExchangeClient` del game,
  `isValidCoordinate`, coordenadas de mapa y títulos como entero, `CollectorDropPolicy` y
  `GameInstanceLock`. Un test por arreglo que falle antes y pase después.
- **T2. Rutas largas.** `AutopilotPath` y la inundación por componente de `WorldNavigation`.
  Medir una ruta larga de Frigost antes y después.
- **T3. Vecinos y bordes.** `RetroMapNeighborhood`, `ContinuousMapPrefetch` con
  `continuous-retro.tsv`, y `BorderCrossing` sin la parte de héroes. Los paquetes `YMP|NEAR`,
  `YMN` y `YEB` se documentan en `../../client/docs/` y se dejan listos para el sprint 39.
- **T4. Datos de Frigost.** Migración en `../docker/` con las filas corregidas de `maps`,
  `npcs`, `npc_template`, `npc_questions`, `npc_reponses_actions`, `scripted_cells`,
  `mobgroups_fix`, `quest_*`, `item_template`, `drops`, `spells*` y `endfight_action`,
  sacadas del dump 1.14.8. Nada de `demonis_tower_*`, HDV ni estrellas.

## Comprobaciones

- `./gradlew build detekt` en verde.
- Docker arriba: login, entrada al game y una ruta larga de Frigost con el bot.
- El cliente no se rompe con los paquetes nuevos (`pnpm check` y el bot).
- Docker apagado al terminar.
