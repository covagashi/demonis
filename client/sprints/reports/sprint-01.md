PARCIAL

# Informe sprint 01: oráculo (proxy grabador, C9, cuentas de test y sonda `GD`)

## Qué se hizo

Ejecutado por Devin SWE-2 (`swe-2-max`) en el worktree `demonis-cliente-a`, rama `carril-a`,
sin servidor Demonis arrancado y sin Docker. Cierre, corrección final e informe: orquestador
Claude.

- **T1 (HECHO):** `tools/oracle-proxy/src/{proxy,splitters,correlate,recorder,record,cli}.ts`.
  Listeners login y game, reenvío byte a byte, reescritura de `AYK` al puerto del proxy con el
  original grabado, correlación de sesión por ticket (`AT` y `#S`), conexiones solo de política
  sin grabar. El arranque de `record` se separó a `src/record.ts` para poder probarlo con
  puertos efímeros (`test/record.test.ts`).
- **T2 (HECHO):** `packages/protocol/src/fixtures/c9.ts` (parsear, serializar, anonimizar,
  validar) con `packages/protocol/test/c9.test.ts`; `cut` y `lint` en el CLI.
- **T3 (PARCIAL):** `tools/bot/sql/test-accounts.sql`, `tools/bot/scripts/db-apply.ts`, script
  raíz `db:test-accounts` y `tools/bot/test/db-apply.test.ts`, que comprueba los argumentos de
  `docker exec` sin ejecutarlo. No se ejecutó contra la BD.
- **T4 (HECHO):** `tools/oracle-proxy/CAPTURAS.md` y `flash-config` con `--apply` y `--disable`,
  probado solo sobre copias temporales; nunca se ejecutó contra `../Demonis`.
- **T5 y T6 (PENDIENTE-USUARIO):** sin capturas no hay goldens. `fixtures/golden/INDEX.md`
  queda generado y vacío; no se inventó ningún golden.
- **T7 (PARCIAL):** `tools/oracle-proxy/src/probe/gd-probe.ts`, fila del mapa 10000 en
  `tools/oracle-proxy/test/data/map-10000.json` (sacada del dump `../Demonis/00-kit/db-1.43.7/`
  con `tools/oracle-proxy/scripts/maps-dump.ts`). Test primero: `gd-probe decrypts map 10000 like
  the research vector` se vio en rojo contra un `decypher` vacío antes de implementarlo (log de
  Devin del 10-oct, 18:2x) y ahora pasa. La sonda en vivo no se lanzó.

## Comandos y salida

```
pnpm check
  no dependency violations found (63 modules, 113 dependencies cruised)
  Test Files  16 passed (16)
  Tests  40 passed (40)
pnpm --filter @dc/oracle-proxy test
  Tests  19 passed (19)
pnpm --filter @dc/oracle-proxy start lint fixtures
  OK 0 ficheros, 0 registros
```

Los 13 tests obligatorios del sprint existen con su nombre exacto (comprobado con `grep` en
`tools/oracle-proxy/test/` y `packages/protocol/test/`).

## Desviaciones del contrato

1. `tools/oracle-proxy/tsconfig.json`: se quitaron las `references` a `packages/protocol`.
   Con `composite` chocaban con `tsc --noEmit` (TS6305); el import se resuelve por el enlace
   de pnpm. Afecta a la convención del sprint 00; revisarlo cuando se fusione con el resto.
2. `tools/bot/tsconfig.json` y el de oracle-proxy incluyen `scripts/`.
3. Dependencia nueva `tsx` 4.23.15 (raíz), anotada en `docs/versions.md`.
4. Corrección del orquestador: `Recorder.close()` ahora es idempotente; el test de `record`
   cerraba dos veces y fallaba con `EBADF`.

## Pendiente

- **OPUS:** `docs/TESTING.md` está protegido. Sustituir "El hash es el de `01-login`; el sprint
  02 documenta el algoritmo exacto." por "La contraseña se guarda en claro en `accounts.pass`
  (`01-login/.../Password.java:8-19`); todas las cuentas de test usan `dctest`.".
- **SERVIDOR** (con `cd ../Demonis && docker compose up -d`):
  - `pnpm db:test-accounts` dos veces; la segunda debe listar 8 filas `dctest1`…`dctest8` con
    `logged` = 0 y sin errores de clave duplicada.
  - `pnpm --filter @dc/oracle-proxy start probe-gd`: código 0 y `GD <mapa>: cellsEqual=true`;
    después `pnpm --filter @dc/oracle-proxy start lint fixtures/raw` en verde. El resultado va
    a una sección "Resultado de `GD`" de este informe (pregunta abierta 1).
- **USUARIO:** T5 (capturas con el cliente Flash siguiendo `tools/oracle-proxy/CAPTURAS.md`) y,
  con ellas, T6 (curado de goldens y escenarios).

## Dudas abiertas

Ninguna nueva. La pregunta abierta 1 del sprint (si el runtime prescinde de los SWF de mapas
gracias a `GD`) sigue esperando el resultado de la sonda.

## Cierre de PENDIENTE-SERVIDOR (17-oct-2026)

Contra el Docker de `../server` (game Kotlin = Java 1.8.102, `docker compose up -d --build`).
Antes hubo que arreglar cuatro cosas en el cliente, todas con test:

- `YSS1` antes de `GC1` (`out.game.soulStoneSlot`, `autoReplies`): sin él el game 1.8.102 ignora
  el `GC` (`02-game/src/game/GameClient.java:396-404,6378-6382`). Los servidores falsos de los
  tests (`fakeServer.ts`, `fakeDemonis.test.ts`) se comportan igual; `map-7411.jsonl` regenerado.
- `GDM` corto con clave vacía (mapas sin cifrar; `Dcuno` estaba en el 21000): el parser la
  rechazaba y la sesión se quedaba en `entering` (`docs/server-issues.md`).
- `resetCharacter` reconoce los textos MJ del game Kotlin, que están en español
  (`docs/server-issues.md`), y sigue adelante si `RES` contesta "no conectado".
- `lintRecord` (C9) solo busca la contraseña `#1` en líneas `out`, como `anonymizeRecord`: el
  `ASK` de `Dcuno` trae efectos de objeto con `#1` y daba falso positivo.
- `export-map-fixtures`: la consulta iba entre comillas dobles en el `sh -c` del contenedor y
  `` `key` `` se ejecutaba como comando; ahora va entre simples.

```text
$ pnpm db:test-accounts            # dos veces: 8 filas dctest1..dctest8, logged=0, sin errores
$ pnpm bot setup                   # dos veces: OK setup (la segunda no crea nada)
$ pnpm bot login --account dctest1
OK login dctest1 gm=1 server=2 characters=1
$ pnpm bot enter --account dctest1
OK enter dctest1 character=Dcuno(38) map=10298 phase=world
$ pnpm bot enter --account dctest2
OK enter dctest2 character=Dcdos(39) map=10298 phase=world
$ pnpm bot reset --name Dcdos
OK reset Dcdos
$ pnpm --filter @dc/oracle-proxy start probe-gd --db <filas de maps>
GD 10298: cellsEqual=true (lengthGd=4790 lengthExpected=4790)
$ pnpm --filter @dc/oracle-proxy start lint ../../fixtures/raw
OK 2 ficheros, 196 registros
$ pnpm bot enter --account dctest1 --record fixtures/scenarios/bot-enter-dctest1.jsonl
$ pnpm --filter @dc/oracle-proxy start lint ../../fixtures/scenarios
OK 3 ficheros, 171 registros
$ pnpm vitest run --project transport-golden bot-enter
Snapshots 1 written; Tests 2 passed
$ pnpm exec tsx tools/bot/scripts/export-map-fixtures.ts 10000 6 4 7411 8954 7787 1
OK x7; mismo contenido que fixtures/maps (solo cambia el orden de claves JSON; no se reescriben)
$ pnpm test:e2e
sprint03-login 4 passed; sprint04-enter 5 passed; sprint11-map 2 passed
map-parity 1 failed: falta assets-out/maps (salida del pipeline, no existe en esta máquina)
$ pnpm check
Tests 803 passed
```

Lo que queda del sprint es solo PENDIENTE-USUARIO (capturas con el cliente Flash), así que el
estado sigue en `PARCIAL`. `map-parity` (sprint 10) queda pendiente de una pasada del pipeline.
