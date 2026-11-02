# Sprint 42: combate sobre el terreno, servidor

**Estado:** PENDIENTE. Fase F5. **Depende de:** sprint 41 (o 38 si la continuidad se descarta).
**Ejecutor:** OPUS para el modelo de burbuja; SONNET para tests.

## Objetivo

Que la pelea se juegue en el mapa compartido, en una burbuja de celdas, sin copia del mapa ni
celdas de colocación fijas.

## Lectura

- `../../server/game/src/fight/Fight.kt` (`setMap(map.getMapCopy())`, línea 305 y siguientes).
- `../../server/game/src/fight/FightPlacement.kt` (campo `places`).
- `../../server/game/src/area/map/GameMap.kt` (`startFightVersusMonstres`, línea 1816; `getMapCopy`, línea 982).
- Hoy 255 mapas no tienen `places` y no admiten pelea.

## Tareas

- **T1. Diseño** en `../../docs/combate-terreno.md`: forma y tamaño de la burbuja según el número de
  luchadores, qué pasa con quien está dentro sin pelear, si se puede unir alguien después, recorte al
  mapa del encuentro si la burbuja toca un borde.
- **T2. Generación de colocación** sobre el terreno: celdas caminables, con línea de visión razonable,
  enfrentadas y a distancia justa. Determinista por semilla para poder testearla.
- **T3. Pelea sin copia.** Las celdas de la burbuja se bloquean para quien no pelea; el resto del mapa
  sigue vivo (movimiento, chat, otras peleas).
- **T4. Protocolo** de la burbuja para el cliente (celdas, límites, colocación) con fixtures.

## Comprobaciones

- Tests de generación en mapas de los cuatro tipos (llano, con obstáculos, estrecho, sin `places`).
- Dos peleas a la vez en el mismo mapa.
- `./gradlew build detekt` en verde.
