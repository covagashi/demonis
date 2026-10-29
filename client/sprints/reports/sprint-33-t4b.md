# Sprint 33, T4b: errores E2, E3 y E5 en `game-core`

Fecha: 29-oct-2026. Ejecutor: `s33_t4b` (Sonnet). Estado: HECHO.

## Qué se hizo

- **E2 (nombre de la casa)**: `selectors/house.ts` busca el nombre por `H.h[id]` con el id de `hP`/`hCK` y usa `H.m[mapa]` solo como respaldo (dentro de la casa). Afecta a las filas y al diálogo.
- **E3 (etiquetas HTML en los `Im`)**: `resolveInfo` (`chat/inline.ts`) pasa el texto resuelto por `sanitizeServerHtml`. El chat ya pinta `bold`, así que `<b>1000</b>` sale en negrita. La clave inexistente sigue dando «Mensaje <clave>» en texto plano.
- **E5 (líneas «-1 sale del estado»)**: `fightLogLines` (`selectors/fightLog.ts`) no escribe líneas de estado para un luchador que aún no está en `state.actors` (el `GA;950` llega antes del `GM`, como el Flash, `GameActionsEx.as:389-400`).
- `docs/parity/review.md`: filas E2, E3 y E5 de «Errores (T4)» pasan a «Arreglado (test ...)».

## Test primero (salida en rojo)

Tests escritos y sin arreglo (`pnpm exec vitest run` de los tres ficheros):

```
FAIL |game-core| test/chat/model.test.ts > Im034 renders bold instead of raw tags
  (v: "Has perdido <b>1000</b> puntos de energía." en lugar de tres partes, la central con bold)
FAIL |game-core| test/selectors/fightView.test.ts > fightLogLines > ...
  expected [ '-77 sale del estado estado 8' ] to deeply equal []
FAIL |game-core| test/state/house.test.ts > selectHouseView > dialog uses the house name from H.h outside the house
  name: null, esperado "Casa pequeña de Astrub"
Tests  3 failed | 41 passed (44)
```

(La aserción de E5 estaba entonces dentro de «fightLogLines: spanish lang keys»; después se separó en su propio test, `fightLog skips state lines for fighters not yet on the map`, que además comprueba que un luchador con actor sigue dando su línea.)

## Comandos

- `pnpm exec vitest run packages/game-core`: 156 ficheros, 1464 tests en verde.
- `pnpm exec biome check --write packages/game-core`: sin errores.
- `pnpm check`: exit 0 (460 ficheros, 3721 tests).
- `electron-vite build` y `xvfb-run -a pnpm exec playwright test --project=ui` (desde `apps/desktop`; el proyecto necesita el build previo): 126 pasan, 9 fallan, 1 saltado, 6 no ejecutados. Los 3 de `fightHud.spec.ts` fallaban por E5 (la captura aprobada llevaba las líneas «-1 sale del estado»): regeneradas con `--update-snapshots` (`fight-hud-placement`, `fight-hud-turn-other`, `fight-hud-turn-mine`, linux) y revisadas con Read: las líneas «-1» ya no están; quedan las de «Larva Azul» y «Dcuno» porque ahí el estado de prueba sí tiene actores. Tras regenerar, los 3 pasan. Los otros 6 (`sprint15`, `sprint18-fight`, `sprint19`, `sprint20`, `sprint30` música, `sprint31 @release`) necesitan el Docker de `server/` (login 1135 rechaza la conexión en esta máquina), no tienen relación con el cambio; quedan pendientes de correr con el servidor arriba.

## Desviaciones y decisiones

- E2: el test del revisor está en `house.test.ts` con el nombre exacto. La **descripción** de la casa (`H.h[id].d`) que mencionaba el revisor no se añade: es un dato extra, no el error; queda como hueco de T3 si procede.
- E5: se eligió la condición «sin actor» y no «nombre igual al id», más simple y conservadora. Test en `fightView.test.ts` con unitario, no reproduciendo `pvm.jsonl` entero.
- Ninguna captura aprobada cambia por el texto (comprobado con el proyecto `ui`, ver abajo).

## Dudas

Ninguna.

## Para las tareas siguientes

- `resolveInfo` ahora puede devolver varias partes `text` (con `bold`, `italic`, `color`); cualquier consumidor que asumiera una sola parte debe recorrer el array.
- `HouseView.houses[].name` y `dialog.name` usan primero `H.h[houseId]`.
