# Sprint 32, T4.1: huecos P0 eL, ZS, al, YRC, GDD y EW

Fecha: 28-oct-2026. Ejecutor: `s32_t4.1` (Sonnet). Estado: HECHO.

Motivo del ejecutor: parsers y reducers con spec cerrada (Plan de T4 de `docs/parity/review.md`). Huecos H01, H02, H03, H05, H06 y H07.

## Qué se hizo

- Protocolo (`packages/protocol`), fuentes relativas a `02-game/src/`:
  - `src/packets/worldEntry.ts`: `eL` (`char.emotes`, `common/SocketManager.java:2275-2277`, `client/Player.java:903-907`), `ZS` (`char.alignment`, `SocketManager.java:281-285`) y `al` (`conquest.subareas`, `SocketManager.java:293-297`, `game/world/World.java:1168-1180`).
  - `src/packets/demonis/runeShield.ts`: `YRC` (`demonis.runeShield`, `client/Player.java:2418`).
  - `src/packets/map.ts`: `GDD` (`map.capabilities`, `game/GameClient.java:7354`, `area/map/GameMap.java:1090-1115`), con la máscara y sus 10 banderas.
  - `src/packets/job.ts`: `EW` (`job.publicCrafts`, `client/Player.java:7382-7416`, `SocketManager.java:2592-2596`), `EW+<id>|<skills>` y `EW-<id>`.
  - Registro (`registry.ts`) e `index.ts` con los tipos nuevos.
- Núcleo (`packages/game-core`): `state/worldEntry.ts` (`SessionState.worldEntry`): gestos conocidos, alineación, escudo rúnico, máscara de capacidades del mapa y artesanos públicos por actor. Se aplica tras el reducer principal en `reduce.ts`. `char.selected` lo reinicia; `map.data` borra capacidades y artesanos. `al` no deja rastro (conquista excluida).
- Snapshots: `golden.test.ts.snap` de protocolo (`unknown` 134 a 7, es decir exactamente las 127 líneas de estos seis prefijos; `malformed` sigue en 1; comprobado contando `"kind"` por tipo) y `bot-enter.test.ts.snap` del núcleo (solo el bloque `worldEntry` inicial).
- `docs/parity/protocol.md` regenerado: los seis prefijos S→C pasan de `desconocido` a `ok`.

## Test primero (salida en rojo)

`world entry packets are never unknown` (`packages/protocol/test/golden/worldEntry.test.ts`) antes de implementar:

```
FAIL  |protocol| test/golden/worldEntry.test.ts > world entry packets > world entry packets are never unknown
AssertionError: expected [ ...127 items ] to deeply equal []
+   "item/quickset-login.jsonl: al|0;0|1;0|2;0|3;0|4;0|5;0|6;0|7;0|8;0|9 -> unknown",
+   "item/quickset-login.jsonl: eL-2145386498|0 -> unknown",
+   "item/quickset-login.jsonl: EW+38| -> unknown",
+   "item/quickset-login.jsonl: GDD777 -> unknown",
 Test Files  1 failed (1)   Tests  1 failed (1)
```

Líneas `unknown` por prefijo en esa salida: `eL` 4, `ZS` 4, `al` 4, `YRC` 4, `GDD` 35, `EW` 76 (127 en total).
Test del núcleo (`packages/game-core/test/state/worldEntry.test.ts`) antes de crear el estado: 3 de 4 en rojo con `TypeError: Cannot read properties of undefined (reading 'emotes' | 'mapCapabilities' | 'publicCrafts')`.
Tras implementar: ambos en verde, más 8 tests de parser en `packages/protocol/test/packets/worldEntry.test.ts` con líneas reales.

## Comandos ejecutados

- `npx vitest run packages/protocol` : 990 pasan; el único fallo es `golden coverage lists every prefix` (proyecto `protocol-golden`, excluido de `pnpm check`, ya fallaba).
- `pnpm parity` : `428 filas; 250 ok, 34 sinGolden, 68 falta, 71 excluido, 5 desconocido`. Ninguno de los seis prefijos S→C aparece ya como `desconocido`. Quedan otras filas de T4.2 y de otras familias.
- `pnpm check` (tras `git merge main`): biome, tokens, i18n, tsc, depcruise y knip en verde; vitest `3644 passed, 1 failed`. El fallo es `lang-translate: glossary names untouched` (`tools/pipeline/test/unit/lang-translate.test.ts`), que viene de los lotes de T8 fusionados desde `main` y no toca nada de esta tarea. Una primera pasada con la máquina cargada dio además 47 tiempos de espera de tests de `ui` y `desktop` que pasan sueltos y en la segunda pasada; y un `reduce.test.ts` (GDM ignorado fuera de partida debe devolver el mismo estado) que obligó a que `reduceWorldEntry` devuelva el mismo `state` si no hay nada que borrar al cambiar de mapa.

## Desviaciones y decisiones

- `eL`: la máscara es un `int` de Java con signo (el gesto 32 desborda: la captura trae `-2145386498`). `mask` conserva el valor y `emotes` los ids 1 a 32 (bit `id - 1`).
- `EW-<id>` no aparece en el Java de esta distribución (`refreshCraftSecure` solo manda `EW+<id>|<lista>`); se acepta por el plan y por `setPublicMode`, y se trata como quitar al actor.
- `YRC`: `colorMode` se guarda como texto (en las capturas, `base`); `enabled` debe ser `true` o `false`.
- Estado propio `worldEntry` en vez de repartir los campos en otros estados, para no tocar reducers ajenos (T4.2 toca `map` y `actor`).
- La fila `falta C→S EW` de `pnpm parity` es el sentido cliente a servidor, fuera de esta subtarea.
- Los catálogos de `docs/parity/*-packets.json` citan algunas líneas Java antiguas (por ejemplo `eL` en `SocketManager.java:1419`); las reales están en los parsers. No se tocaron.
- Los proyectos `transport-golden` y `protocol-golden` fallan en este worktree por capturas ausentes (`fixtures/golden/login/ok.jsonl`); su snapshot `bot-enter.golden.test.ts.snap` no se regeneró.

## Dudas

Ninguna.

## Para las tareas siguientes

- Kinds nuevos: `char.emotes`, `char.alignment`, `conquest.subareas`, `demonis.runeShield`, `map.capabilities`, `job.publicCrafts`.
- `SessionState.worldEntry: WorldEntryState` (`emotes`, `alignment`, `runeShield`, `mapCapabilities`, `publicCrafts`), exportado con `createWorldEntryState` y `reduceWorldEntry`.
- Conflictos esperados con T4.2 en `registry.ts` e `index.ts` (listas de entradas y exportaciones): conservar ambas partes.
