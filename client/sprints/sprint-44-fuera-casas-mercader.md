# Sprint 44: fuera casas y modo mercader

**Estado:** PENDIENTE. Fase F6. **Depende de:** sprint 36.
**Ejecutor:** SONNET; OPUS para la migración de datos de jugadores.

## Objetivo

Quitar el housing y el modo mercader (el personaje convertido en tienda) sin perder lo que los
jugadores tengan guardado.

## Lectura

- `../../server/game/src/area/map/entity/House.kt`, tablas `houses` y `coffres`.
- Modo mercader: `../../server/game/src/game/handler/ExchangePackets.kt`, `GamePackets.kt`, `SocketManager.kt`.

## Preguntas para el usuario al empezar

1. Qué se hace con lo guardado en cofres de casas y con lo que hay a la venta en modos mercader:
   devolver al banco del personaje (propuesta) u otra cosa.
2. Si las casas del mapa se quedan como decorado o se quitan sus puertas.
3. Si los cercados de monturas (`mountpark_data`) entran también.

## Tareas

- **T1. Inventario** de código, paquetes, tablas y UI de casas y mercader en los dos lados.
- **T2. Migración** de objetos y kamas al banco, con informe por personaje.
- **T3. Borrado** en servidor y cliente; puertas de casas sin acción.

## Comprobaciones

- La migración se prueba en una copia de la BD con datos reales y cuadra objeto a objeto.
- `pnpm check` y `./gradlew build detekt` en verde.
