# Sprint 43: combate sobre el terreno, cliente

**Estado:** PENDIENTE. Fase F5. **Depende de:** sprint 42.
**Ejecutor:** OPUS (UI de combate y renderer).

## Objetivo

Que el cliente dibuje la pelea en el mundo sin cambiar de escena y que quien está fuera la vea.

## Lectura

- `../../docs/combate-terreno.md`, `../docs/fight.md`, `../docs/fight-ui.md`.
- `../packages/world/src/fight/` (Highlights, TeamMarks, Points, FxSequencer, SpellFxPlayer, Creatures).
- `../packages/world/src/tactic/tactic.ts`.

## Tareas

- **T1. Burbuja visible**: borde y suelo de la zona de pelea, colocación generada con clic o arrastre.
- **T2. Entrar y salir de la pelea** sin cambio de escena: la cámara se centra en la burbuja y vuelve.
- **T3. Espectadores**: quien está fuera ve la burbuja y los luchadores, y puede mirar la pelea.
- **T4. Modo táctico** limitado a la burbuja.

## Comprobaciones

- e2e: pelea contra un grupo de monstruos en Astrub mientras otro bot pasea por el mismo mapa.
- Capturas aprobadas de colocación, pelea y espectador.
- `pnpm check` en verde.
