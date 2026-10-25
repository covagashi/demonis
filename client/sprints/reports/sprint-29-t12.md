# Sprint 29, T12: e2e de misiones, navegación y Gladiatrool

Fecha: 25-oct-2026. Ejecutor: `s29_t12` (Sonnet). Estado: HECHO.

## Qué se hizo

- `tools/bot/e2e/sprint29-quests-nav.e2e.ts` (test `sprint29 quests and navigation`, `dctest1`/Dcuno, MJ):
  1. `questsOpen` recibe `quest.list`. Dcuno no tiene misiones, así que se añade la nativa 181 con `ADDQUEST` y `questsRefresh` trae el `QL` con ella.
  2. `questDetail` de la primera de la lista recibe `quest.detail` (etapa 343, un objetivo); `questsClose`.
  3. `TP 7411`: tras la carga llega solo el `YEM` (`demonis.edgeExits`, 4 salidas). `edgeGo` de la primera salida (`bottom`) manda `YED|...` y el planificador manda `GKK`; el mapa pasa a 7412.
  4. `autopilotTo(4,-17)` desde 7411 (T1): `autopilot.active` pasa a verdadero, llega el `cs` «destination atteinte» y termina en 7413 con `active === false`.
  5. `autopilotTo(4,-14)` y, tras el primer `GA` propio, `autopilotCancel`: `active === false`, sale `YAC` y sigue apagado 3 s después.
  6. En 21826, `searchSpot` manda `BM*|.fouiller|` y llega un `cs`: «Actualmente no se busca ningún préstamo de misión.» (cualquier `cs` de Frigost valía, como dice T1).
- `tools/bot/e2e/sprint29-gladiatrool.e2e.ts` (test `sprint29 gladiatrool`, `dctest3`/Dctres; Dcuno solo hace de MJ para `LEVEL 55 Dctres` e `ITEM 12804`):
  1. `gladiaView` recibe `demonis.gladiaState` (rev 0, `canStart: false`, sin `run`).
  2. `moveTo` a la casilla 181 del mapa 12277 elige la encarnación (8, Iop) y `canStart` pasa a verdadero (mismo recurso que T1).
  3. `gladiaAction start`: con `awaiting` abierto, un `moveTo` lanzado a propósito devuelve `{ ok:false, reason:"gladiatroolPending" }` y un segundo `gladiaAction` también se rechaza; no sale ningún `GA001`. Llega el `YGS` con `run` en `READY`, sala 1, y el mapa 15000.
  4. `gladiaExit`: `YGS` en `ABANDONED` (sin partida activa) y vuelta al 12277.
- Los dos tests hacen `snapshotWorld`, al final `restoreWorld` (con las tablas de Frigost y Gladiatrool que añadió T1) y comprueban `worldChanged(snap) === false`. El de Gladiatrool además llama a `resetCharacter` en las dos cuentas; el de misiones usa `closeTeam`, que lo hace también.
- SmartLoot (paso 3): ningún e2e de combate (17, 20) recoge el botín (el plan del 20 usa `loot: false`), por lo que la comprobación no es posible sin un e2e de botín nuevo. Anotado en `docs/backlog.md`.

## Comprobaciones

```
pnpm test:e2e sprint29   (dos veces seguidas)
 ✓ sprint29-quests-nav.e2e.ts (1 test)     83 s / 105 s
 ✓ sprint29-gladiatrool.e2e.ts (1 test)    67 s / 78 s
 Tests  2 passed (2)                       las dos veces
```

Nota: `pnpm test:e2e -- sprint29` no filtra (el `--` hace que vitest ejecute todos los e2e); el filtro correcto es `pnpm test:e2e sprint29`.

`pnpm check`: biome, tsc, dependency-cruiser y knip en verde; vitest 3197 de 3207 en la primera pasada, con 10 fallos que son todos `Test timed out in 5000ms` de tests de `ui`/`desktop` (la máquina estaba a carga 15 por otros ejecutores). Con `--maxWorkers=2 --testTimeout=30000`, `ui` y `desktop` pasan completos (485 de 485). No se tocó `golden.test.ts.snap`.

## Fallos encontrados

- Ninguno del núcleo. Un primer intento falló en el paso `.fouiller` con `admin(TP ...): rechazado (phase)`: la sesión de Dcuno no estaba en `world`. No se reprodujo en las cuatro ejecuciones siguientes; el contexto era una ejecución anterior que maté a medias (lanzada sin filtro por el `--`), que dejó a Dcuno en el mapa 8743 celda 479 y quizá una conexión colgada. Se devolvió a 10298/314 por SQL antes de las pasadas buenas.
- Residuo ajeno: esa ejecución interrumpida pudo dejar otras cosas de los e2e antiguos que no estaban en la foto; solo se comprobó posición, nivel (Dcuno 10, Dctres 1) y el recuento de estado de Frigost.

## Ficheros

`client/tools/bot/e2e/sprint29-quests-nav.e2e.ts`, `client/tools/bot/e2e/sprint29-gladiatrool.e2e.ts`, `client/docs/backlog.md`, `client/sprints/reports/sprint-29-t12.md`. Los contenedores siguen en marcha.
