# Sprint 39: el servidor envía los mapas vecinos

**Estado:** PENDIENTE. Fase F4. **Depende de:** sprint 38 aprobado.
**Ejecutor:** OPUS para el contrato; SONNET para la implementación y los tests.

## Objetivo

Que el cliente reciba lo que pasa en los mapas vecinos (jugadores, monstruos, PNJ, objetos
interactivos) sin cambiar de mapa en el servidor.

## Lectura

- `../../docs/continuidad.md` (decisiones del sprint 38).
- `../../server/game/src/area/map/GameMap.kt` (`send()` línea 2428, `onPlayerArriveOnCell` línea 2386).
- `../../server/game/src/feature/navigation/MapPrefetch.kt`.
- `../../server/game/src/common/SocketManager.kt` (`GDM`, línea 370).

## Tareas

- **T1. Contrato** en `../docs/continuidad-protocolo.md`: suscripción a vecinos (qué mapas, cuándo se
  da de alta y de baja), paquetes nuevos con el id de mapa delante, y qué no se envía de los vecinos
  (chat local, peleas en curso salvo su marcador).
- **T2. Servidor.** Interés por mapa: cada jugador está en su mapa y suscrito a sus vecinos exteriores
  del grafo. `GameMap.send` difunde también a los suscritos. Altas y bajas al cambiar de mapa.
- **T3. Cliente (`protocol`, `game-core`).** Parsers y estado por mapa para los vecinos.
- **T4. Carga.** Prueba con el bot: N jugadores moviéndose por Astrub; medir paquetes por segundo y CPU
  frente a la versión sin vecinos.

## Comprobaciones

- Fixtures en `fixtures/golden/` y tests de cada paquete nuevo (regla 9 de `../AGENTS.md`).
- Dos bots en mapas vecinos se ven moverse.
- `pnpm check` y `./gradlew build detekt` en verde.
