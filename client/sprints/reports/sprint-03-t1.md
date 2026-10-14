HECHO

# Informe sprint 03, T1: contrato de transporte, reloj e IPC

Ejecutor: OPUS (`s03_contrato`), rama `carril-a`. Solo T1; T2-T7 quedan para DEVIN.

## Qué fija el contrato

1. **C1 + ampliación** (`packages/game-core/src/transport.ts`): C1 literal; `CONNECT_SPACING_MS`,
   `CONNECT_TIMEOUT_MS`, `MAX_SESSIONS`, `MAX_LINE_LENGTH`, `SESSION_ID_RE`,
   `TransportOpenErrorCode`, `TransportOpenError` (`message === code`), `isValidEndpoint`,
   `isValidLine`, y además `TRANSPORT_OPEN_ERROR_CODES`, `isTransportOpenErrorCode`,
   `isValidSessionId`, `endpointKey` y `LinkClosedDetail` (ver desviaciones). Validadores y error
   implementados (triviales, como `fields.ts` en el sprint 02) y con tests.
2. **Reloj** (`clock.ts`): `TimerHandle`, `Clock`, `FakeClock`; `systemClock` y
   `createFakeClock` lanzan `not implemented (sprint 03 T2)`.
3. **Stubs con firma congelada** para que T2 y T4 pongan sus tests en rojo:
   `transport/connectQueue.ts` (`ConnectQueue`, `ConnectQueueRegistry`, `createConnectQueue`,
   `createConnectQueueRegistry`, `sharedConnectQueues`) y `transport/replay.ts` (`ReplayOptions`,
   `ReplayTransport`, `createReplayTransport`). Todo exportado por `src/index.ts`.
4. **IPC** (`apps/desktop/src/shared/ipc.ts`): `IPC` (11 canales, congelado), `OpenResult`,
   `NetEvent`, `STORE_KEYS`, `PROFILE_KEY_RE`, `MAX_SECRET_LENGTH`, `MAX_STORE_VALUE_BYTES`,
   `MAX_TITLE_LENGTH`, `ASSETS_BASE_URL`, `isStoreKey`, `isProfileKey`, y la forma de las respuestas
   de `store` y `secrets` para T6 (`IpcReply`, `IpcVoidReply`, `StoreErrorCode`,
   `SecretsErrorCode`, `Store*Result`, `Secrets*Result`). Reexporta los validadores de C1.
5. **C2** (`apps/desktop/src/preload/api.ts`): `DcBridge` y `StoreKey` literales, solo tipos.
6. **`docs/ipc.md`**: reglas S1-S12, antiflood con fuentes Java, bytes en el cable y límites del
   servidor, política de destinos, tabla de canales, errores a través del puente, ciclo de vida,
   seguridad, modo Héroes y aviso de empaquetado.
7. **Docs**: bloques «Ampliaciones (sprint 03)» al final de C1, C2 y C4 en `docs/CONTRACTS.md`;
   fila de `@dc/net-node` en `docs/ARCHITECTURE.md`.

Modo Héroes: 8 sesiones `h1`..`h8` sobre un único `Transport`, como mucho un enlace vivo por
sesión (login y después game), cola antiflood por `host:port` compartida por proceso (8 logins
tardan 5,25 s en arrancar; el login banea a 16 en 8 s) y orden garantizado por sesión, incluido
el `closed` síncrono de `close` antes del siguiente `connecting`.

## Ficheros

Nuevos: `packages/game-core/src/{transport,clock}.ts`,
`packages/game-core/src/transport/{connectQueue,replay}.ts`,
`packages/game-core/test/transport.contract.test.ts`, `apps/desktop/src/shared/ipc.ts`,
`apps/desktop/src/preload/api.ts`, `apps/desktop/test/ipc.contract.test.ts`, `docs/ipc.md`.

Modificados: `packages/game-core/src/index.ts`, `packages/game-core/package.json` (subruta
`./transport`), `packages/game-core/tsconfig.json` y `tools/bot/tsconfig.json` (sin
`references`), `apps/desktop/package.json` (`@dc/game-core` en `devDependencies`),
`pnpm-lock.yaml` (solo el enlace del workspace; `pnpm install --offline`), `docs/CONTRACTS.md`,
`docs/ARCHITECTURE.md`, `sprints/sprint-03-transporte-electron.md`. Sin dependencias externas
nuevas: `docs/versions.md` no cambia.

## Comprobaciones

```
$ pnpm check
Checked 163 files in 66ms. No fixes applied.
✔ no dependency violations found (155 modules, 327 dependencies cruised)
 Test Files  38 passed (38)
      Tests  168 passed (168)
```

Tests nuevos: `transport contract: constants and validators are exported` (más 6 de
validadores, error y stubs pendientes) en `packages/game-core/test/transport.contract.test.ts`, y
`ipc contract: channels, payloads and validators` (más 2 de `STORE_KEYS` e `isProfileKey`) en
`apps/desktop/test/ipc.contract.test.ts`.

Verificado en el Java de Demonis: filtros antiflood (`02-game/src/game/filter/PacketFilter.java:13-16,30-36`,
`01-login/.../tool/packetfilter/PacketFilter.java:17-20,35-42`, ventana fija), codecs
(`GameServer.java:54-56`, `LoginServer.java:29`), política y saludo (`GameClient.java:131-132`,
`LoginClient.java:38-39`), cierre tras `<policy-file-request/>` y `AYK`
(`ServerSelected.java:74-79`; el ticket es el UUID de la cuenta). Límite por mensaje C→S: 1024
bytes en el login (por defecto de `TextLineDecoder` en `mina-core-2.0.7.jar`, comprobado con
`javap`) y 16384 en el game (`GameServer.java:55`).

## Desviaciones y correcciones al sprint

| # | Cambio | Motivo |
|---|---|---|
| 1 | Contrato de `NetEvent`/`OpenResult` en un test aparte, `apps/desktop/test/ipc.contract.test.ts` | El sprint lo ponía en `game-core/test`, pero `game-core` no puede importar `apps/` (regla `game-core-solo-protocol` de depcruise) |
| 2 | Extras en C1: `TRANSPORT_OPEN_ERROR_CODES`, `isTransportOpenErrorCode`, `isValidSessionId`, `endpointKey`, `LinkClosedDetail` | Los necesitan T3 (clave de cola), T5 (política, preload, reconstruir el error) y el sprint 04 (detalles de `closed`); así no se duplican |
| 3 | `isValidLine` rechaza la línea vacía | Nunca tiene sentido y en el login un paquete inesperado expulsa |
| 4 | Subruta pura `@dc/game-core/transport`; `shared/ipc.ts` reexporta de ahí | El preload solo puede importar `electron` y `shared`; con la subruta no arrastra el resto de `game-core` |
| 5 | Validadores y `TransportOpenError` implementados en T1 | Ninguna tarea posterior los tiene asignados |
| 6 | S2 con orden de comprobación; S4 `refused` para todo error salvo plazo, plazo desde `connecting`; S6 vacía inválida y «no abierto» incluye cola y conectando; S8 `close` mientras conecta rechaza `open` con `closed`; S10 extendida al preload; S12 nueva (gramática de estados) | Huecos de la tabla original (S8 no decía qué pasaba con `open` al cerrar mientras conecta) |
| 7 | T5: `EventTarget` → `NetEventTarget`; el preload rechaza con `Error(code)` y `ElectronTransport` reconstruye `TransportOpenError`; el preload valida también `sessionId`; `@dc/*` en `devDependencies` | `EventTarget` choca con el global del DOM; `contextBridge` pierde clases y propiedades propias de los `Error`; `electron-vite` 5 externaliza `dependencies` (`build.externalizeDeps: true` por defecto) y un paquete del workspace externalizado no carga |
| 8 | T3: `tsconfig.json` de `net-node` sin `references`; quitadas de `game-core` y `tools/bot` | Con `references`, `tsc --noEmit` da TS6305 al importar un paquete referenciado sin construir (reproducido en `tools/bot` con una importación de prueba). `packages/world` tiene el mismo problema latente (sprint 12) |
| 9 | T7, lectura: `out/index.ts` → `emit/index.ts` | Decisión 1 del sprint 02 |
| 10 | `docs/ARCHITECTURE.md`: además de la fila de `@dc/net-node`, `tools/bot` puede importar `net-node`, y el diagrama nombra `NodeTcpTransport` y la superficie real de `window.dc` | El diagrama contradecía C2 (`{ sessions, assets, settings }`) |

## Qué deben respetar T2-T7

- **T2**: las firmas de `clock.ts` y `connectQueue.ts`; la clave de cola es `endpointKey`. Los 9
  tests en rojo contra los stubs actuales.
- **T3**: S1-S12 de `docs/ipc.md` tal cual; `open` rechaza solo con `TransportOpenError`; cola por
  `queues.get(endpointKey(ep))`; sin `references` en `tsconfig.json`.
- **T4**: firmas de `replay.ts`; usar solo `opts.clock`.
- **T5**: nombres de `IPC`, `OpenResult` y `NetEvent` de `shared/ipc.ts`; el `main` contesta
  siempre `{ ok, ... }` y nunca lanza; errores por `message`; `@dc/*` en `devDependencies`; preload
  solo con `electron` y `../shared/ipc`.
- **T6**: códigos y formas `Store*Result` y `Secrets*Result`; `forbidden` e `invalid` comunes.
- **T7**: `waitFor` y `rawLogin` sobre los estados de S12.

## Dependencias pendientes

El sprint 01 está PARCIAL (sin cuentas `dctest1`..`dctest8` en BD ni goldens) y el 02 también
(cobertura golden). No afecta a T1. Quedarán **PENDIENTE-SERVIDOR** o **PENDIENTE-USUARIO**:

- T7 entero en vivo: los 4 e2e (`sprint03: ...`) y `pnpm bot login --account dctest1` necesitan
  Demonis en docker y las cuentas de test.
- T4 `replay of fixtures/golden/login/ok.jsonl delivers HC first`, T5 Playwright
  `replay mode serves the fixture`, T7 `pnpm bot replay fixtures/golden/login/ok.jsonl` y los
  unitarios del bot sobre `ok.jsonl` y `account/ticket-and-list.jsonl`: necesitan los goldens del
  sprint 01.

## Dudas abiertas

1. `MAX_LINE_LENGTH` (8192 unidades UTF-16) es el límite del IPC; el servidor corta a 1024 bytes
   en el login y 16384 en el game. Las intenciones de texto libre (chat, sprint 23) deben acotar
   su longitud en bytes.
2. `packages/world/tsconfig.json` conserva `references`; fallará con TS6305 cuando `world`
   importe `game-core` (sprint 12).
