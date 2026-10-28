# Sprint 32, T4.2: huecos P0 `Gc`, `Gt`, `Oa`, `GDO` y `eUK`

Fecha: 28-oct-2026. Ejecutor: `s32_t4.2` (Sonnet). Estado: HECHO.

Huecos cerrados de `docs/parity/review.md`: H08 (`Gc`), H09 (`Gt`), H10 (`Oa`), H13 (`GDO`) y H14 (`eUK`). Motivo del ejecutor: protocolo y
reducers con spec cerrada (SONNET).

## Qué se hizo

- Protocolo (`packages/protocol`), con cita `archivo:línea` del Java (relativa a `02-game/src/`) en cada parser y en `source`:
  - `src/packets/map.ts`: `map.fightFlagAdd` (`Gc+`, `common/SocketManager.java:519-532`, `fight/Fight.java:203`), `map.fightFlagRemove` (`Gc-`, `:534-539`),
    `map.fightTeam` (`Gt`, `:541-562`) y `map.groundObjects` (`GDO+`/`GDO-`, `:693-698,2125-2138`, `area/map/GameMap.java:2228-2252`). Se usan los
    prefijos `Gc+` y `Gc-` por separado (el despacho es por prefijo más largo); `Gt` solo lleva un miembro por línea en el Java.
  - `src/packets/actor.ts`: `actor.accessories` (`Oa`, `client/Player.java:2636-2639`; reutiliza `parseAccessories` del `GM`) y `actor.emote` (`eUK`,
    `common/SocketManager.java:777-782`, `entity/npc/NpcMovable.java:34`).
  - `src/index.ts`: tipos nuevos exportados. Registro: los prefijos entran por `MAP_ENTRIES` y `ACTOR_ENTRIES`, así que `registry.ts` no se toca.
  - `GDO` acepta 3 campos (suelo) o 5 (cercado, `durability: [valor, clave]` tal como lo escribe `getObjDurable`, sin interpretar). `GDO+` admite
    varias entradas separadas por `|` (`GameMap.getObjects`).
- Núcleo (`packages/game-core`):
  - `src/state/mapScene.ts` (nuevo): `MapSceneState` con `fightFlags` (por id de pelea), `fightTeams` (por id de equipo) y `groundObjects` (por celda);
    cuelga de `SessionState.world.mapScene` (`state/world.ts`).
  - `src/reducers/mapScene.ts` (nuevo): `reduceFightFlagAdd/Remove`, `reduceFightTeam`, `reduceGroundObjects`, `clearMapSceneOnNewMap` (cada `GDM` corto
    vacía la escena), `reduceActorAccessories` (sustituye `wire.accessories`) y `reduceActorEmote` (campo opcional nuevo `Actor.emote`, `0` lo borra).
    Todos devuelven el mismo `state` si nada cambia. Cableado en `reduce.ts`.
- Golden: `fixtures/golden/fight/flags.jsonl` (las 3 líneas `in` reales de `Gc+`/`Gt` del escenario `sprint20-fight-3.jsonl`, capturadas por el héroe `h2`),
  porque `Gc` solo existía en `fixtures/scenarios` y la regla 9 pide ejemplo en `fixtures/golden`. Snapshot nuevo en `golden.test.ts.snap`.
- Tests: `packages/protocol/test/golden/mapExtras.test.ts` (`map extras are never unknown`), `packages/protocol/test/packets/mapExtras.test.ts` (parser por
  prefijo con líneas reales y casos malformados) y `packages/game-core/test/reducers/mapScene.test.ts` (`Oa replaces actor accessories` y el resto).

## Test primero (salida en rojo)

Protocolo, test golden sin parsers (`vitest run --project protocol packages/protocol/test/golden/mapExtras.test.ts`):

```
 FAIL  |protocol| test/golden/mapExtras.test.ts > golden map extras > map extras are never unknown
AssertionError: expected [ …(16) ] to deeply equal []
+   "golden/fight/rejoin.jsonl: Gt39|+39;Dcdos;1",
+   "golden/hdv/itemset.jsonl: Oa38|,,,,",
+   "golden/hud/sit.jsonl: eUK38|1",
+   "golden/item/drop.jsonl: GDO+299;289;0",
+   "golden/item/equip-ring.jsonl: Oa38|,,,,",
+   "golden/item/inventory-basic.jsonl: Oa39|,,,,",
+   "golden/item/quickset-cycle.jsonl: Oa38|,,,,",
+   "scenarios/sprint20-fight-3.jsonl: Gc+38;4|38;329;0;-1|-7;314;1;-1",   (x2)
+   "scenarios/sprint20-fight-3.jsonl: Gt38|+38;Dcuno;9",   (x2)
+   "scenarios/sprint20-fight-3.jsonl: Gt-7|+-1;31;2",   (x2)
+   "scenarios/sprint20-fight-3.jsonl: Gt38|+39;Dcdos;2",
+   "scenarios/sprint21-character.jsonl: Oa38|,,,,",
+   "scenarios/sprint21-character.jsonl: GDO+299;289;0",
 Tests  1 failed (1)
```

Núcleo, con los parsers ya hechos y el cableado de `reduce.ts` retirado (`git stash` de `reduce.ts`, `state/world.ts`, `actors/types.ts`, `index.ts`):

```
 × Oa > Oa replaces actor accessories
 × eUK > eUK stores the last emote of the actor
 × fight flags > Gc and Gt build and clear the fight flags of the map     (TypeError: reading 'fightFlags' de undefined)
 × ground objects > GDO adds and removes objects by cell
 × map change > a new GDM clears flags, teams and ground objects
 Tests  5 failed | 1 passed (6)
```

Tras implementar: todos en verde. Los 7 snapshots de `golden.test.ts.snap` cambiaron solo de `unknown` a su kind nuevo (comprobado con `git diff`: las únicas
líneas eliminadas son `"kind": "unknown"` y los `raw` de estas cinco líneas).

## Comandos ejecutados

- `npx vitest run --project protocol -u`: 49 ficheros, 1001 tests en verde.
- `pnpm parity`: `Gc`, `Gt` S→C, `Oa`, `GDO` y `eUK` en `ok` (antes `desconocido`); `docs/parity/protocol.md` regenerado. El resto de filas `falta`/`desconocido`
  que quedan son de otras subtareas (T4.1: `EW`, `GDD`...) o P1/P2.
- `pnpm check`: ver «Resultado de `pnpm check`» al final.

## Desviaciones y decisiones

- El test `map extras are never unknown` va en `packages/protocol/test/golden/mapExtras.test.ts`, no en `worldEntry.test.ts` (que crea T4.1): así no hay
  conflicto de fusión en un fichero nuevo. Lee también `fixtures/scenarios/**` porque `Gc` solo estaba allí.
- Se añade `fixtures/golden/fight/flags.jsonl` (copia literal de líneas reales). `fixtures/golden/INDEX.md` no se regenera (lo hace `oracle-proxy index` con el proxy).
- `Gt` del servidor de monstruos usa ids negativos y nombres numéricos (`Gt-7|+-1;31;2`); el parser guarda el nombre como texto.
- `GDO` con `mode` entero (`0` suelo, `1` cercado) y `durability` como par crudo: el Java mezcla valor y clave (`GameMap.java:2244-2252`) y no se interpreta hasta H25.
- `Oa` sobre un actor ausente o sin campo `accessories` (prisma, recaudador) deja el estado igual; `Oa` sobre PNJ sí se aplica (su wire lleva accesorios).
- El dibujo en el mundo sigue siendo H19, H25, H26 y H27 (backlog), como indica el plan de T4.

## Dudas

Ninguna abierta.

## Para las tareas siguientes

- `ServerPacket` incorpora `map.fightFlagAdd`, `map.fightFlagRemove`, `map.fightTeam`, `map.groundObjects`, `actor.accessories` y `actor.emote`.
- Estado: `state.world.mapScene.{fightFlags, fightTeams, groundObjects}` (`MapSceneState`, exportado desde `@dc/game-core`) y `Actor.emote?: number`.
  Los selectores y el dibujo (H19, H25, H26, H27) pueden leerlos tal cual; los accesorios nuevos ya salen por `selectActorLook` porque `Oa` sustituye `actor.wire`.
- Al fusionar con T4.1 habrá conflictos esperables en `packages/protocol/src/index.ts`, `packages/protocol/src/packets/actor.ts`, `state/world.ts`, `reduce.ts`
  y el snapshot: conservar ambas partes y rehacer el snapshot con `vitest -u` revisando que solo cambien `unknown`.

## Resultado de `pnpm check`

Biome, tokens, i18n, `tsc`, dependency-cruiser y knip en verde. Vitest: la primera pasada con la máquina cargada (load 35) dio timeouts de 5 s en tests de
`ui` y `desktop`; repetidos con `--maxWorkers=2 --testTimeout=30000`: 148 ficheros y 739 tests en verde. Dos fallos reales de la primera pasada:
`bot-enter.test.ts` (el snapshot incluye ahora `world.mapScene` vacío; actualizado con `-u`, único cambio `mapScene`) y `lang-translate: glossary names untouched`
(pipeline), que **falla igual en `main` sin mis cambios** (lo toca el traductor de lotes del lang, ajeno a T4.2).
