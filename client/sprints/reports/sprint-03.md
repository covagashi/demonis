PARCIAL

# Informe sprint 03: transporte Electron (T2 a T7)

Ejecutor: `s03_impl` (rama `carril-a`). T1 la hizo OPUS (`sprints/reports/sprint-03-t1.md`).
Estado PARCIAL solo por lo que necesita servidor Demonis o las capturas del sprint 01
(`fixtures/golden/` está vacío). Todo lo demás está terminado y en verde. Ninguna firma ni tipo
congelado por T1 se ha tocado.

## Qué se hizo

| Tarea | Resultado |
|---|---|
| T2 reloj y cola | `systemClock`, `createFakeClock` (`clock.ts`); `createConnectQueue`, `createConnectQueueRegistry`, `sharedConnectQueues` (`transport/connectQueue.ts`) con la regla exacta del sprint |
| T3 `@dc/net-node` | Paquete nuevo `packages/net-node`: `createNodeTcpTransport` con S1-S12, `stats()`, generación por enlace (identidad del objeto `Link`), oyentes sobre copia; reglas de depcruise |
| T4 réplica | `createReplayTransport` (`transport/replay.ts`): sesiones con cursor, canal, velocidad, puerta con plazo, política descartada |
| T5 host y puente | `main/{args,endpointPolicy,sessionHost,index}.ts`, `preload/index.ts` (`window.dc.net`), `renderer/net/electronTransport.ts`, `renderer/env.d.ts`; Playwright |
| T6 store, secrets, window | `main/{store,secrets,windowApi,jsonFile,fsLike,bridgeHandlers}.ts`; preload `store`, `secrets`, `window` |
| T7 bot | `tools/bot/src/{recordingTransport,jsonlSink,waitFor,harness,cli}.ts`, `flows/rawLogin.ts`; script raíz `pnpm bot`; e2e escritos |

## T2, test primero: salida en rojo contra los stubs de T1

```
$ pnpm vitest run --project game-core connectQueue clock
 FAIL  game-core test/transport/connectQueue.test.ts > connect queue > connect queue: cancel after start returns false
Error: createFakeClock: not implemented (sprint 03 T2)
 ... (los 7 de connectQueue y los 5 de clock)
 Test Files  2 failed (2)
      Tests  12 failed (12)
```

Los 9 tests nombrados del sprint más 3 extra (`runUntilIdle` límite de iteraciones, retardo
negativo, `systemClock`). Tras implementar: `Tests 20 passed (20)` en `game-core`.

## Comprobaciones

```
$ pnpm check                                   # exit 0
Checked 226 files in 120ms. No fixes applied.
✔ no dependency violations found (220 modules, 605 dependencies cruised)
 Test Files  58 passed (58)
      Tests  291 passed (291)

$ pnpm test:ui                                 # proyecto Playwright `ui`
  9 passed (3.0s)        # smoke (sprint 00) + 8 de sprint03.spec.ts

$ pnpm bot replay <C9 sintético mini>          # exit 0
5 login.hello HCa / 9 login.ok AlK / 20 game.hello HG
OK 3 lines unknown=0 malformed=0
$ pnpm bot login --account dctest1             # sin servidor: exit 2
error: refused
```

Tests por proyecto Vitest: `game-core` 31, `net-node` 17, `desktop` 45, `bot` 28.

| Sprint pide | Hecho |
|---|---|
| 9 de T2 | 9 + 3 extra (`connectQueue.test.ts`, `clock.test.ts`) |
| 15 de T3 | 15 + 1 extra (oyente que cierra a mitad de lote) + smoke |
| 8 de T4 | 7 en `replay.test.ts` + 5 extra; el octavo (`ok.jsonl`) es golden (ver pendientes) |
| 9 de T5 | `args` 4, `endpointPolicy` 6, `sessionHost` 10, más `bridgeHandlers` 3 y `electronTransport` 4 |
| 8 de T6 | `store` 6, `secrets` 5, `windowApi` 2, `bridgeHandlers` 3 |
| 7 Playwright de T5 y T6 | 7 en `ui` (el de `ok.jsonl` sustituido por uno sintético, más `window api` extra) y 1 golden |
| 3 unitarios de T7 | `recording splits...`, `waitForPacket rejects...`, `rawLogin picks...` + 25 más, incluida una sesión completa contra un Demonis falso por TCP real (`fakeDemonis.test.ts`: cifrado `#1`, cola antiflood a 750 ms, `AlEf`) |

## Desviaciones y decisiones

1. **Timeout de conexión sin salir de 127.0.0.1.** El test del sprint usa `10.255.255.1:9`; la
   orden de esta tarea prohíbe conexiones fuera de 127.0.0.1. `NodeTcpTransportOptions` gana
   una costura opcional `connect?: (target) => net.Socket` (por defecto `net.connect`); el test
   pasa un `net.Socket()` que nunca conecta. Solo añade; no cambia el contrato.
2. **Goldens: proyectos aparte, sin `.skip`.** `*.golden.test.ts` se excluye de los proyectos
   `unit(...)` y vive en el proyecto Vitest nuevo `transport-golden` (`pnpm test:golden`, que
   ahora ejecuta también `protocol-golden`). Playwright se divide en `ui` (`pnpm test:ui`) y
   `golden` (`pnpm --filter @dc/desktop test:ui:golden`). La misma lógica está cubierta con C9
   sintético en los tests normales.
3. **`pnpm check` no ejecuta los e2e.** Con el proyecto `e2e` nuevo (`tools/bot/e2e`) habría
   fallado sin servidor. Vitest 3 no combina dos `--project '!x'` (se unen con OR: ejecuta todo)
   ni admite llaves en el patrón, así que se añadió `--exclude '**/e2e/**'` al script `check`.
   `pnpm test:e2e` no cambia.
4. **Depcruise:** reglas nuevas `net-node-sin-frameworks`, `net-node-solo-protocol-game-core`,
   `paquetes-sin-net-node`, `renderer-preload-sin-net-node`, `renderer-sin-node-ni-electron`,
   `renderer-sin-electron` y `preload-solo-electron-y-shared`; `net-node` añadido a las listas
   prohibidas de las demás reglas de paquete. Comprobadas con importaciones de prueba (las 4
   violaciones saltaron) y retiradas.
5. **Test de T1 actualizado:** `transport.contract.test.ts` tenía un test de que los stubs
   lanzaban `not implemented`; se eliminó al implementarse T2 y T4 (no cambia ningún contrato).
6. **`connectQueue`: espera de seguridad.** Si el temporizador salta antes de cumplir
   `lastStart + spacingMs` (los temporizadores reales de Node van atrasados unos ms), la cola
   reprograma lo que falta. Con `FakeClock` no cambia nada; evita separaciones de 743 ms. Un
   test salió flaky antes del arreglo (743 < 745).
7. **`ReplayTransport`:** `send` anota y cuenta aunque no haya enlace vivo; los `send` que
   reanudan la puerta lo hacen con `clock.setTimeout(0)` para que `send` no entregue líneas
   antes de volver; `open` comprueba `invalid`, `busy`, `refused`, `limit` en ese orden; con
   `speed = 0` y sin puerta entrega el tramo entero de forma síncrona dentro del `open`.
8. **Códigos de error de `store`/`secrets` al fallar la escritura:** `StoreErrorCode` y
   `SecretsErrorCode` no tienen un código de E/S. Se usan `corrupt` (store) y `unavailable`
   (secrets). Propuesta abajo.
9. **Ciclo de vida del `main`:** `did-start-navigation` usa el objeto `details` de Electron 44
   (`isMainFrame && !isSameDocument`); con la ventana cerrada siempre `app.quit()` (también en
   macOS) y se quitó `activate`, porque registraría dos veces los manejadores IPC.
10. **`waitForPacket`/`waitForLine`:** si llega un `closed` NUEVO de la sesión mientras esperan,
    rechazan al instante en lugar de agotar el plazo (el `closed` anterior a la llamada no
    cuenta). Mejora el diagnóstico de `AlEf`.
11. **Observación sobre anonimizado:** el arnés pasa la contraseña a `extraSecrets`; con la
    contraseña `dctest` la cuenta `dctest1` se graba como `<REDACTED>1` (es subcadena). No rompe
    el lint C9. Si el sprint 01 graba con `bot login --record`, conviene decidir si se quiere.
12. Sin dependencias externas nuevas: `docs/versions.md` no cambia (`tsx` ya estaba). Solo
    enlaces de workspace en `pnpm-lock.yaml`.

## Pendientes por tipo

**PENDIENTE-SERVIDOR** (Demonis en docker y cuentas `dctest1`..`dctest8`):

```bash
cd ../Demonis && docker compose -p demonis ps        # login, game y mariadb Up
pnpm db:test-accounts
pnpm test:e2e -- sprint03                            # 4 e2e de tools/bot/e2e/sprint03-login.e2e.ts
pnpm bot login --account dctest1                     # OK login dctest1 gm=... server=2 characters=...
```

Hoy el e2e falla con `refused` (sin servidor), como se espera. Un Demonis falso en el propio
test (`fakeDemonis.test.ts`) ya cubre el flujo `rawLogin` por TCP real, el cifrado y la cola.

**PENDIENTE-USUARIO** (capturas del sprint 01 en `fixtures/golden/`):

```bash
pnpm test:golden                                     # replay de ok.jsonl y bot.golden.test.ts
pnpm --filter @dc/desktop test:ui:golden             # replay mode serves the fixture
pnpm bot replay fixtures/golden/login/ok.jsonl       # OK <n> lines unknown=<u> malformed=0
```

Hoy fallan con "falta fixtures/golden/login/ok.jsonl". El segundo test de `bot.golden.test.ts`
(`rawLogin` sobre `ok.jsonl` + `account/ticket-and-list.jsonl`) asume que ambas capturas son de
la misma sesión y completan el flujo: ajustarlo al ver los goldens reales.

**PENDIENTE-UI:** ninguno (T5 es cableado; `main.tsx` no cambia).

## Propuestas de texto para documentos protegidos (no modificados)

- `sprints/sprint-03-transporte-electron.md`, T3, check `connect timeout rejects timeout`:
  sustituir «destino no enrutable `10.255.255.1:9` ... acepta `refused`» por «socket que nunca
  conecta inyectado con la opción `connect` de `NodeTcpTransportOptions`; sin salir de
  127.0.0.1». Añadir `connect?` a la interfaz de opciones de T3.
- Mismo fichero, T4: último check `replay of fixtures/golden/login/ok.jsonl delivers HC first`
  vive en `replay.golden.test.ts` (proyecto `transport-golden`). T5: `replay mode serves the
  fixture` vive en `replay-fixture.golden.spec.ts` (proyecto Playwright `golden`); `test:ui`
  pasa 8 tests de `sprint03.spec.ts` más el smoke.
- `docs/TESTING.md`: `pnpm test:golden` ejecuta `protocol-golden` y `transport-golden`;
  `pnpm check` excluye `**/e2e/**` y `**/*.golden.test.ts`.
- `docs/ipc.md`, «`store`, `secrets` y `window`»: añadir `ioError` a `StoreErrorCode` y
  `SecretsErrorCode` (y a `IpcCommonErrorCode` si se prefiere común) para fallos de escritura;
  hoy se contestan `corrupt` y `unavailable`.
- `docs/decisions.md`: «`--exclude '**/e2e/**'` en `pnpm check` porque Vitest 3 no combina
  negaciones de `--project`».

## Dudas abiertas

1. Los e2e reales no se han podido ejecutar (sin servidor); la tolerancia de 745 ms entre
   `connecting` se basa en el redondeo de `Date.now()` y debe confirmarse contra Demonis.
2. `MAX_LINE_LENGTH` y los límites del servidor por mensaje en bytes (duda 1 de T1) siguen
   abiertos para el sprint 23.

## Corrección del orquestador

- Desviación 8 resuelta: la regla 4 de anonimizado de C9 (`anonymizeRecord`, secretos extra) solo redacta el secreto como token completo, sin letra ni cifra pegada a los lados. Así la contraseña `dctest` ya no convierte la cuenta `dctest1` en `<REDACTED>1`, y sigue borrándose si aparece suelta en otra línea. Test nuevo: `c9 extra secrets only match whole tokens`. `pnpm check`: 58 ficheros, 292 tests.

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
