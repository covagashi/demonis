# Sprint 29, T6: protocolo de Gladiatrool y puerta de salida

Fecha: 25-oct-2026. Ejecutor: `s29_t6` (Sonnet). Estado: HECHO (pendiente de la revisión OPUS de la tarea).

## Qué se hizo

- Parser `demonis.gladiaState` (`YGS|`) con validador a mano en `packages/protocol/src/packets/demonis/gladiatrool.ts`. Valida las claves reales de T1
  (`run` ausente sin partida, `incarnation` `null`, `stats` con claves numéricas, `actions = { reroll, resale[5] }`, `slots[4]`). Campo desconocido se conserva
  (firma de índice en cada interfaz); obligatorio ausente o de tipo erróneo, o `schema !== 1`, da `malformed`.
- Emisores `out.demonis.gladiaView()`, `gladiaExit()`, `gladiaAction(action, requestId, revision, arg, slot)` (lanzan `RangeError` si algo incumple el contexto).
- `OutboundGate` (`game-core/src/session/outboundGate.ts`) integrada en `Session.do`; ampliación de C4 anotada en `docs/CONTRACTS.md`.
- `GladiatroolState` en `DemonisState.gladiatrool`, reducer, intenciones `gladiaAction`/`gladiaView`/`gladiaExit` (`intents/gladiatrool.ts`), selectores
  (`selectors/gladiatrool.ts`).
- Merge de `main` (T1, T5, T9) hecho: los goldens `demonis/gladia-*` son los de T1; snapshots de esos cuatro ficheros regenerados y revisados (13 `demonis.gladiaState`,
  0 `malformed`; los `unknown` que aparecen en esos snapshots son `GM` de monstruos, `EW`, `GDD` y `YAM|` de S→C, ajenos a T6).

## API para T10 (ventana) y T12 (e2e)

Importable desde `@dc/game-core`:

- Estado: `state.demonis.gladiatrool: { view: GladiaView|null, awaiting: {requestId, action, sentAt}|null, lastError: string|null, lastCs: string|null }`.
- Selector `selectGladiatrool(state)`: `{ view, run, awaiting, lastError, lastCs, inFight, level, classId, levelOk, classOk, eligible }`
  (`levelOk` = nivel >= 50, `classOk` = clase 1 a 12; constantes `GLADIATROOL_MIN_LEVEL`, `GLADIATROOL_MAX_CLASS`).
- Intenciones (`session.do`):
  - `{ type: "gladiaAction", action, arg?, slot?, requestId? }`. `requestId` lo pone la sesión (`CreateSessionOptions.gladiaRequestId`, por defecto `"g"` + 16 `[a-z0-9]`). Usa
    `view.revision`. Rechazos: `phase`, `unavailable` (sin `YGS` aún), `gladiatroolPending`, `slot` (fuera de -2..3), `tooLong` (`arg` > 120), `invalid`.
  - `{ type: "gladiaView" }`: `YGA|view`, mínimo 300 ms entre dos (`sendSpaced`, clave `gladia-view`); permitida con la puerta cerrada.
  - `{ type: "gladiaExit" }`: `YGA|exit`; `fight` en combate; `gladiatroolPending` con la puerta cerrada.
- Tipos de `GladiaView`, `GladiaRun`, `GladiaOffer`, `GladiaTonic`, `GladiaQuest`, `GladiaReward`, `GladiaLegacyReward` exportados desde `@dc/protocol`.
- Vistas por `cs`: `lastCs` es el texto sin etiquetas (en francés, p. ej. «Gladiatrool : Vista obsoleta : actualiza antes de reintentar»); `lastError === "timeout"`
  indica 5 reintentos agotados (la puerta sigue cerrada hasta un `YGS`).
- Para T12: con la puerta cerrada, `session.do({type:"moveTo",...})` devuelve `{ ok:false, reason:"gladiatroolPending" }` y no envía nada.

## Comportamiento de la puerta

- Cerrada si y solo si `gladiatrool.awaiting !== null` (la sincroniza `syncGladia()` tras cada cambio de estado). Abre con el siguiente `YGS`, con un `cs` que
  (sin etiquetas HTML) empieza por «Gladiatrool : », al desconectar o al reiniciar el estado.
- Si una intención aceptada produce un envío (`send`, `sendSpaced` o `command`) que la regla (`line === "YGA|view"`) no permite, se descarta entera, sin cambiar el estado, y
  no se reenvía al abrir. Intenciones sin envío (locales) y `disconnect` pasan.
- Reintentos: a los 3 s del envío manda `YGA|view` (vía `SpacedSender`, 300 ms) y repite cada 3 s hasta 5; 3 s después del quinto sin `YGS` deja `lastError = "timeout"`.
- `BN` inesperado: con `view.run`, sin espera abierta, `pending.awaitingBn === 0` y sin movimiento en `transmitting`, el reducer abre una espera
  `{ requestId: "unexpected-bn", action: "unexpectedBn" }` y `autoReplies` manda `YGA|view`.
- El bot headless y Héroes no se ven afectados con la puerta abierta (suite completa verde).

## Test primero (salida en rojo)

Se escribieron los tests y, como la implementación se había adelantado, el rojo se obtuvo neutralizando temporalmente la puerta, los reintentos, el `BN` inesperado y la
validación de hueco (mutación de `createSession.ts`, `intents/gladiatrool.ts` y `state/gladiatrool.ts`, ya restaurados). Para el parser se desactivó `GLADIATROOL_ENTRIES`.

```
 × gladiaAction > gladiaAction rejects slot out of range
 × session outbound gate > gate blocks moves while awaiting gladia
 × session outbound gate > gate lets YGA view through
 × session outbound gate > gate opens on next YGS
 × session outbound gate > retries view every 3s up to five
 × session outbound gate > unexpected BN closes gate and asks view
 Tests  6 failed | 20 passed (26)
parser (entrada del registro desactivada):
 × YGS parser > parses YGS with run and shop   (6 failed | 3 passed)
```

En verde con el código real: `Tests 26 passed (26)` (game-core) y `9 passed` (protocol).

## Comprobaciones

- `pnpm check` en `client/`: exit 0, 367 ficheros de test, 3137 tests pasan (una primera ejecución falló por timeouts de 5 s de tests de `desktop`/`effects-vm` bajo carga y por el
  snapshot `bot-enter`, que ahora incluye `demonis.gladiatrool`; actualizado y repetido en verde).
- Nota: `pnpm check` reescribe `golden.test.ts.snap` con los snapshots nuevos de otras tareas; se restauró y se dejaron solo los 4 de `gladia-*`.

## Ficheros

Nuevos: `packages/protocol/src/packets/demonis/gladiatrool.ts`, `packages/game-core/src/{state,intents,selectors}/gladiatrool.ts`,
`packages/game-core/src/session/{outboundGate,gladiaRequestId}.ts`, tests `packages/protocol/test/packets/demonis/gladiatrool.test.ts`,
`packages/game-core/test/session/outboundGate.test.ts`, `packages/game-core/test/state/gladiatrool.test.ts`, `packages/game-core/test/gladia/lines.ts`.
Modificados (solo añadidos): `protocol/src/{registry,index}.ts`, `protocol/src/emit/demonis.ts`, `game-core/src/{index,reduce}.ts`, `intents/{index,types}.ts`,
`session/{createSession,autoReplies}.ts`, `state/{types,initial}.ts`, `test/movement/harness.ts` (opción `gladiaRequestId`), snapshots `golden.test.ts.snap` y `bot-enter.test.ts.snap`,
`docs/CONTRACTS.md`.

## Desviaciones

- Texto real del error de revisión: «Gladiatrool : Vista obsoleta : actualiza antes de reintentar» (el sprint dice «Vue obsolète…»). La detección compara `startsWith("Gladiatrool : ")` tras quitar etiquetas.
- `shop[].id = "<run.id>-<sala>-0-<n>"`; `stats` con claves numéricas; `actions = { reroll: number|null, resale: [null|number x5] }`; sin partida `run` no existe e `incarnation` es `null`;
  dos `YGA|view` en 60 ms dan un solo `YGS` (de ahí el hueco de 300 ms).
- `lastError` solo vale `"timeout"`; el `cs` de error va aparte en `lastCs` (el sprint los mezclaba).
- El `timeout` llega 3 s después del quinto reintento (no justo en él), para darle plazo de respuesta.
- `requestId` se inyecta en `Session.do` (campo opcional de la intención) en vez de en el manejador puro; `handleIntent` sigue sin dependencias.
- Los envíos de respuestas automáticas y del planificador de `GKK` no pasan por la puerta (solo `Session.do`).
- `kind`/`grade`/`phase` desconocidos dan `malformed` (los valores están cerrados en el Java).
- No se capturó el `BN` por confirmación pendiente real (ver T1); el caso se cubre con un `BN` sintético.

## Pendiente

Revisión OPUS de la puerta (T6); T10 usa la API de arriba.
