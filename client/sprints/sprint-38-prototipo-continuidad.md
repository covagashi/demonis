# Sprint 38: prototipo de continuidad visual

**Estado:** PENDIENTE. Fase F3. **Depende de:** sprint 35.
**Ejecutor:** OPUS. Es una prueba con decisión al final.

## Objetivo

Saber si unir los mapas actuales de Dofus da un mundo continuo aceptable, con datos y capturas.

## Lectura

- `../packages/world/README.md` (§11 cámara), `../packages/world/src/WorldView.ts` (`requestScene`, línea 580),
  `../packages/world/src/map/MapRenderer.ts`, `../packages/world/src/camera.ts`.
- `../packages/assets-runtime/src/tiles.ts` (`TileLibrary`, memoria por dueños).
- `mappos` de la tabla `maps` (x, y, subárea) y `scripted_cells` para las salidas.
- `../../docs/demonis-1.14.8.md`: tras el S08, `RetroMapNeighborhood` elige vecinos por salidas reales y
  `continuous-retro.tsv` lista los 5.037 exteriores aptos. Partir de ahí en T1.

## Tareas

- **T1. Grafo de vecinos.** Herramienta que, para una subárea, arma la rejilla de mapas por (x, y),
  separa exteriores e interiores (mismas coordenadas, `outDoor`) y detecta huecos.
- **T2. Unión offline.** Renderizar una zona exterior de Astrub (unos 5×5 mapas) como una sola imagen,
  colocando cada mapa en su posición isométrica de mundo. Se prueban dos encajes: borde con borde y con
  solape de una fila de celdas.
- **T3. Medida de costuras.** Por cada borde: diferencia de altura de suelo, decorados cortados,
  celdas caminables que no casan y diferencia de color. Informe por borde y global.
- **T4. Prototipo en el cliente.** Escena que dibuja el mapa actual y sus 8 vecinos con la cámara
  libre, sin servidor nuevo (vecinos leídos de `assets-out`), para ver la sensación de juego.
- **T5. Recomendación** en `../../docs/continuidad.md`: seguir (y cómo: borde o solape, qué hacer con
  interiores), seguir solo en zonas buenas, o quedarse mapa a mapa.

## Comprobaciones

- Capturas de la unión de Astrub en `../docs/research/continuidad/`.
- Informe de costuras con cifras.
- El usuario decide con la recomendación delante. Si es "mapa a mapa", los sprints 39 a 41 se cierran como DESCARTADO.
