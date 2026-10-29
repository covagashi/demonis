# Sprint 34, revisión final (ronda 1)

Revisor: OPUS (`s34_final`, Opus 5.5). Fecha: 29-oct-2026. Base revisada: `b516407e..f88dac8c` (T3, T1 y T2; el commit
`4d8744f0` del banner del HUD no toca el modo táctico). Árbol de trabajo: el principal, rama `main`. El usuario está
ausente: lo decidido por heurística va marcado como «decisión».

## Resumen

**Veredicto: HECHO.** Dos hallazgos, arreglados en esta ronda:

1. **Bug: el modo táctico se recordaba entre peleas en producción** (contra la decisión de T3 y el objetivo del sprint).
   `FightOptionsButton` limpiaba `tacticStore` en un efecto con `inFight = false`, pero en `main.tsx` el botón va en el
   hueco `options` de `ActiveFightHud`, que devuelve `null` fuera de pelea: el botón se desmonta con la pelea sin llegar
   a ver `inFight = false`, el estado se quedaba en `true` y `WorldHost` volvía a pintar la cuadrícula al entrar en la
   pelea siguiente. El test de T3 (`panels.test.tsx`) montaba el botón suelto en `hudFight` y no lo veía.
2. **Requisito: faltaba el e2e de pelea con el modo activado y desactivado** (check nombrado de T3, que T3 dejó sin hacer
   y T2 cubrió solo con la captura de componente y pruebas en vivo).

Nada pide segunda ronda.

## Comprobaciones

### Regla del Flash (`tacticCells`, `restoreTacticCells`)

Leídas `MapHandler.as:514-597`, `Cell.as:20-45, 173-213`, `Constants.as:8, 354-399` y `Pathfinding.as:245-255` frente a
`packages/world/src/tactic/tactic.ts`:

- Excluidas: `active !== 1` (el campo es `(b0 & 0x20) >> 5`, así que equivale a `!active`) y objeto 2 4561 o 4562; sin
  copia y con la misma referencia (test `no line of sight...`, celdas 6 a 8).
- `turnTactic`: suelo 0, pendiente 1, rotación 0; sin línea de visión `getTacticGfx(sa, 0)`; `movement` 0 o 1, 10002;
  caminable, damero `|x| % 2 == |y| % 2` con `cellToXY` (misma fórmula que `getCaseCoordonnee`, `Math.trunc` sobre un
  cociente exacto) y 1 si par, 3 si no (`!_loc6_ ? 3 : 1`). Objeto 2 salvo 25: `"20" + sa` con color o 0 sin él,
  1030 con `isTrigger` leído antes del cambio (`[1030, 1029, 4088]`, igual que `Constants.as:8`), 0 si no.
- `getTacticGfx` con y sin «ColorfulTactic» y relleno a 3 cifras: test `tacticGfx and tacticObject2 follow...`.
- Objeto 2 = 25 intacto al entrar (celda 3) y al salir (si vale 25 en ese momento, `MapHandler.as:579`).
- Restauración: suelo, pendiente, rotación, objeto 1 y objeto 2; el mapa 10000 entero vuelve `toEqual` al original.
- La diferencia de la copia (propia del modo, no `originalsCellsBackup` con `nPermanentLevel`) está anotada como
  pregunta 5 y es la que pide la trampa del sprint.

### Apagado al acabar la pelea y al cambiar de mapa

`WorldView`: `fight.model` a `null` apaga y repinta; `showSession` sin pelea apaga; cada escena nueva construida sin
`fightScene.model` apaga (cubre el `map.replaced` que llega antes del fin de pelea, hallado en vivo por T2). Con el
arreglo 1, el estado de la app (`tacticStore`) también se borra al acabar la pelea.

### Botón conectado en producción

`main.tsx:271` monta `<FightOptionsButton />` en `ActiveFightHud`; la casilla llama a `toggleTacticMode`; `WorldHost`
(`useTacticMode` + `useSetting("combat.colorfulTactic")`) llama a `applyTacticMode(view, …)` y este a
`WorldView.setTacticMode`. Lo demuestra el e2e nuevo con la app compilada (clic real en «Modo táctico» y lectura de
`__dcTest.tactic()`), además de la prueba en vivo del orquestador con Dcuno en el mapa 10297.

### Pregunta 2

La tabla del sprint y `docs/decisions.md` seguían con la opción provisional («Sí, como ajuste por personaje») mientras T3
había decidido lo contrario. **Decisión** anotada en las dos con su motivo: no se recuerda (el objetivo y T3 piden volver
al mapa normal al acabar la pelea). Se deja constancia de que el Flash sí lo recuerda (`Game._bTacticMode` estático,
`aks/Game.as:165-168`) y de cómo cambiarlo.

## Arreglos de esta ronda

- Test primero en `apps/desktop/test/renderer/fight/panels.test.tsx`, `the tactic mode resets at the fight end with the
  production wiring` (botón dentro de `ActiveFightHud`, como en `main.tsx`). En rojo antes del arreglo:

  ```
  × FightPanels > FightOptionsButton: the tactic mode resets at the fight end with the production wiring 136ms
  AssertionError: expected true to be false // Object.is equality
  ```

- Arreglo: `ActiveFightHud` (siempre montado en `hud-fight`; sus hooks corren antes del `return null`) llama a
  `resetTacticMode(sessionId)` cuando la sesión activa no está en pelea. Comentario de `tacticStore.ts` al día.
- E2e nuevo `apps/desktop/e2e/sprint34-tactic-fight.spec.ts` (`sprint34: tactic mode on and off from the fight options
  button`): réplica de `fight-pvm.jsonl` cortada en `GTS38`, clic en «Opciones del combate» y «Modo táctico», la vista
  pinta más de 200 celdas; segundo clic, `on: false` y `drawn: null`.
- `docs/decisions.md` y tabla de preguntas del sprint: pregunta 2.

## Comandos

| Comando | Resultado |
|---|---|
| `pnpm exec vitest run packages/world/test/tactic.test.ts packages/world/test/tacticRender.test.ts packages/world/test/actors/restPosition.test.ts apps/desktop/test/renderer/fight` | 6 ficheros, 25 tests en verde |
| `cd apps/desktop && pnpm build && xvfb-run -a pnpm exec playwright test --project=ui e2e/sprint34-tactic-fight.spec.ts e2e/visual/tactic.spec.ts e2e/visual/fight.spec.ts` | 8 en verde |
| `pnpm check` | verde: `Test Files 464 passed (464)`, `Tests 3751 passed (3751)` |

## Opcional (no abre ronda)

- Con varias sesiones, el borrado es de la sesión activa: si un héroe no activo acaba una pelea y empieza otra antes de
  volver a él, conserva el modo. Se arreglaría guardando el modo por pelea en lugar de por sesión.
- El efecto de `FightOptionsButton` que limpiaba el estado ya es redundante; se dejó porque no estorba.
- `restoreTacticCells` no repite la comprobación de 4561/4562 y `active` sobre las celdas de salida, como hace el Flash;
  no cambia nada porque las celdas transformadas no pueden acabar con esos valores salvo por un cambio de mapa, que ya
  reconstruye la escena.
