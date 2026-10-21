PARCIAL

# Sprint 14: movimiento, interacción con el mapa y cambio de mapa

Estado: **PARCIAL** (en curso desde el 21-oct-2026).

**Dependencias.** 11, 12 y 13 están en `PARCIAL` solo por la comparación con el cliente Flash
(capturas de mapas y paridad de caminos grabada con el Flash). El usuario aceptó empezar así el
21-oct-2026, como en el sprint 15. La paridad de caminos con el Flash queda pendiente para cuando
haya capturas.

| Tarea | Ejecutor | Rama y commit | Estado |
|---|---|---|---|
| T1 protocolo de acciones de juego | `s14_t1` (Sonnet 5.5) | worktree, `18b5863` (merge `bb5090f`) | HECHO (golden `move/walk.jsonl` en T6) |
| T2 aritmética del movimiento | `s14_t2` (Sonnet 5.5) | worktree, `06f684b` | HECHO |
| T3 máquina de movimiento y `GKK` | `s14_t3` (Sonnet 5.5) | | en curso |
| T4 objetos interactivos, grupos y salidas | | | pendiente |
| T5 movimiento en pantalla y menú | | | pendiente |
| T6 e2e contra Demonis | | | pendiente |

## T1: protocolo de acciones de juego (HECHO)

- Parser `move.action` (`packages/protocol/src/packets/move.ts`, entrada única `GA`; `GAS`/`GAF` del
  sprint 17 ganarán por prefijo más largo) y emisores en `emit/move.ts` y `emit/demonis.ts` (no
  `out/`: esa ruta la excluyen `.gitignore`, Biome y dependency-cruiser).
- Tests en `packages/protocol/test/packets/move.test.ts` (convención del paquete): los 6 nombrados más
  `flags a malformed GA`.
- Snapshots de golden cambiados a propósito: en `actor/enter.jsonl` y `actor/change.jsonl` la línea
  `GA;2;38;` pasa de `unknown` a `move.action` (`gaId null`, `type 2`, `actorId 38`, `params ""`).
- Líneas Java comprobadas en la 1.8.102 (las del sprint están desplazadas unas 60 en `GameClient.java`):
  `YAC` 410-426, `YAM` 428-449, `sendActions` 6486 (rama `GA001` 6513), `GA500` 6942, `GK` 6435-6437,
  `GKK`/`GKE` 7368-7493; `SocketManager.java` difusión 1840-1850, `GA;0` 1052-1075, `GA;2` 1407-1410.
- `fixtures/golden/move/walk.jsonl` no existía (el sprint 01 no llegó a grabarlo): se graba en T6
  contra el Docker; el paso 4 de T1 queda para entonces.

## T2: aritmética del movimiento (HECHO)

Test primero: `vitest run packages/game-core/test/rules/movement.test.ts` dio 9 de 9 en rojo
(`movementTimeline is not a function`) y tras implementar 9 de 9 en verde. Todos los pasos de
«Casos numéricos» y los dos sintéticos (545.71 y 534.60 ms) salen dentro de ±0.01 ms. Algunos totales
de la tabla difieren en 0.01 porque el documento suma pasos ya redondeados (495.675 × 2 = 991.35 y la
tabla pone 991.34): el test no cambia lo esperado y usa `0.01 + 0.005 × pasos` en los totales.
Un camino sin pasos da `positionAt` `{0,0}`: el llamador (T5) usa la celda del actor.
