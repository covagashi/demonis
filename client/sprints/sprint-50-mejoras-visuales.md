# Sprint 50: mejoras visuales en 2.5D

**Estado:** PENDIENTE. Fase F9 de `../../docs/hoja-de-ruta.md`. **Depende de:** sprint 41 (o 38 si la continuidad se descarta).
**Ejecutor:** OPUS (renderer del mundo).

## Objetivo

Que el juego se note distinto de Dofus sin salir del 2.5D isométrico ni girar la cámara.

## Lectura

- `../packages/world/README.md`, `../docs/daynight.md`, `../packages/effects-vm/`.

## Tareas

- **T1. Luz**: ciclo de día y noche completo, luces puntuales (antorchas, hechizos) y sombras
  proyectadas por los sprites.
- **T2. Clima y partículas**: lluvia, niebla, nieve y hojas por subárea, con coste acotado.
- **T3. Vida en el decorado**: agua animada y vegetación movida por el viento (por shader, sin rehacer gfx).
- **T4. Profundidad**: parallax en los fondos y desenfoque ligero en los bordes, desactivables.
- **T5. Opciones gráficas** con niveles para equipos modestos.

## Comprobaciones

- `pnpm perf` en un equipo modesto con todo activado y con todo desactivado.
- Capturas aprobadas de día, noche y lluvia en Astrub.
- `pnpm check` en verde.

## Fuera de alcance

Cámara rotatoria o 3D en tiempo real: el juego es 2.5D por decisión del usuario.
