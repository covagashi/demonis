# Sprint 40: escena de varios mapas en el cliente

**Estado:** PENDIENTE. Fase F4. **Depende de:** sprints 38 y 39.
**Ejecutor:** OPUS (renderer del mundo).

## Objetivo

Que el cliente dibuje el mapa actual y sus vecinos como un solo terreno, con regiones cocidas.

## Lectura

- `../../docs/continuidad.md`, `../docs/continuidad-protocolo.md`.
- `../packages/world/README.md`, `../packages/world/src/WorldView.ts`, `../packages/world/src/map/MapRenderer.ts`.
- `../packages/assets-runtime/src/tiles.ts`.

## Tareas

- **T1. Cocido de regiones** (etapa de pipeline): suelos y decorados estáticos de cada bloque de mapas
  horneados en texturas grandes por región; lo animado y lo interactivo queda aparte.
- **T2. Escena multi-mapa.** `WorldView` mantiene una ventana de 3×3 mapas; al cruzar un borde se
  desplaza la ventana sin destruir la escena. Profundidad (orden z) correcta entre mapas.
- **T3. Memoria.** `TileLibrary` libera las regiones que salen de la ventana; presupuesto de memoria fijo.
- **T4. Entidades vecinas.** Jugadores y monstruos de los vecinos se dibujan en su sitio de mundo.

## Comprobaciones

- `pnpm perf`: fotogramas y memoria al cruzar 20 mapas seguidos, frente a la versión mapa a mapa.
- Capturas aprobadas de Astrub unido.
- `pnpm check` en verde.
