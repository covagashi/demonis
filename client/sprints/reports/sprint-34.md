HECHO

# Sprint 34: modo táctico en pelea

Estado: **HECHO** (29-oct-2026), tras la revisión final (`sprint-34-final.md`). Hechas T1 a T3. El usuario estaba ausente:
las preguntas abiertas (todas de impacto bajo) se decidieron por heurística y están en `docs/decisions.md`. Sin CI de
GitHub (`[skip ci]`); verificado en local en Linux (Ally) y en vivo contra el Docker de `server/`.

**Dependencias.** 33 en `HECHO`.

| Tarea | Ejecutor | Commit (merge) | Estado |
|---|---|---|---|
| Especificación | orquestador | `b516407e` | HECHO |
| T3 botón, ajuste y atajo | `s34_t3` (Sonnet 5.5) | `18815218` (`4f548457`) | HECHO (e2e de pelea añadido en la revisión final) |
| T1 transformación de celdas | `s34_t12` (Sonnet 5.5) | `f88dac8c` | HECHO (test primero, salida en rojo en `sprint-34-t12.md`) |
| T2 render del modo táctico | `s34_t12` (Sonnet 5.5) | `f88dac8c` | HECHO (con la integración en `WorldHost`) |
| Revisión final | `s34_final` (Opus 5.5) | commit `client: sprint-34: revisión final` | HECHO (un bug y un e2e que faltaba, arreglados) |

Detalle en `sprint-34-t3.md`, `sprint-34-t12.md` y `sprint-34-final.md`. El commit `4d8744f0` (banner del HUD) entró en
medio y no es del sprint.

## Qué hay

- `packages/world/src/tactic/tactic.ts` (exportado por `@dc/world`): `tacticCells(map, subarea, colorful)` y
  `restoreTacticCells` con la regla de `Cell.turnTactic` y `MapHandler.tacticModeRefreshCell` (celdas inactivas y con
  objeto 2 4561 o 4562 fuera, objeto 2 = 25 intacto), `tacticGfx`, `tacticObject2`, `tacticBackground` y constantes.
- `WorldView.setTacticMode(on, colorful)` y `MapRenderer.setTactic`: sin recargar el mapa, oculta suelo, decorado,
  rejilla, primer plano y soles modernos, pinta fondo plano y baldosas del retrocliente (color plano si falta un id);
  actores, zonas y efectos encima. Se apaga sola al acabar la pelea y en cada escena nueva sin pelea.
- Entrada «Modo táctico» en el botón de opciones de pelea, ajuste «Táctico en color» (`combat.colorfulTactic`) en
  Opciones > Combate y atajo `toggleTactic` sin tecla por defecto; estado por sesión en `fight/tacticStore.ts`, borrado
  al acabar la pelea (`ActiveFightHud`).
- `mapSubarea(lang, mapId)` en `@dc/game-core`; `__dcTest.tactic()` y `__dcTest.setTactic()` en modo de pruebas.
- Captura de componente `world tactic mode` (neutra y en color, mapa 10298 de Incarnam) y e2e
  `sprint34: tactic mode on and off from the fight options button`. Capturas en vivo en `sprints/reports/sprint-34/`.
- Docs: `packages/world/README.md` §18 y §20, `docs/CONTRACTS.md` (C7), `docs/decisions.md` (preguntas 1 a 6) y
  `docs/backlog.md` (color del fondo táctico).

## Comandos

| Comando | Resultado |
|---|---|
| `pnpm check` | verde: `Test Files 464 passed (464)`, `Tests 3751 passed (3751)` |
| `pnpm exec vitest run packages/world/test/tactic.test.ts` | los tres tests obligatorios y el de ids en verde |
| `cd apps/desktop && pnpm build && xvfb-run -a pnpm exec playwright test --project=ui e2e/sprint34-tactic-fight.spec.ts e2e/visual/tactic.spec.ts e2e/visual/fight.spec.ts` | 8 en verde |
| En vivo (orquestador, Docker): Dcuno en el mapa 10297 | el botón activa la cuadrícula en colocación y en turno; al desmarcar vuelve el decorado |

`e2e/world-host.spec.ts` tiene 4 fallos que ya estaban en `main` antes del sprint (tamaño de ventana y hover; comprobado
por T2 con `git stash`), ajenos al modo táctico.

## Desviaciones

- El ajuste es `combat.colorfulTactic` (el esquema no tiene sección `fight` desde el sprint 30).
- Pregunta 2: no se recuerda el modo entre peleas (el Flash sí lo recuerda); decisión con motivo en `docs/decisions.md`.
- `getTacticLayerObject2` es `"20" + subárea` con color y 0 sin él; el sprint decía «igual» que `getTacticGfx`.
- El fondo 631 no existe en las bibliotecas de suelos: se pinta negro (`TACTIC_BACKGROUND_COLOR`).
- Copia de celdas propia del modo, no compartida con `originalsCellsBackup`.
- Los actores no bajan medio nivel en las celdas con pendiente (el Flash los recoloca con `groundSlope = 1`).
- Revisión final: el borrado del estado al acabar la pelea pasó de `FightOptionsButton` (que se desmonta con la pelea y no
  llegaba a hacerlo) a `ActiveFightHud`, con test primero.

## Pendiente

- Comparar el color del fondo táctico con una captura del Flash (oráculo con Proton), en `docs/backlog.md`.
- Baldosas en color de 85 subáreas y objeto 2 de 313 no están en `tiles.json` (se pintan con color plano o no se pintan,
  como el Flash con un símbolo que no existe).
- Opcional de la revisión final: guardar el modo por pelea en lugar de por sesión para los héroes no activos.
