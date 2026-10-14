# Sprint 03: transporte Electron (SessionHost multisesión, IPC tipado y bot headless)

| Campo | Valor |
|---|---|
| Ejecutor principal | OPUS fija el contrato de transporte e IPC (T1); DEVIN implementa reloj, cola antiflood, `NodeTcpTransport`, `ReplayTransport`, `SessionHost`, puente y bot (T2 a T7) |
| Revisión | OPUS revisa T1 antes de que empiecen T3 a T7; el resto pasa directo con sus checks en verde |
| Depende de | Sprints 00, 01 (cuentas `dctest1`…`dctest8`, goldens y C9 en `packages/protocol/src/fixtures/c9.ts`) y 02 (framing, `parseServer`, `out.*`) con informe `HECHO` |
| Carril | A |
| Acerca al modo Héroes | **Sí**: desde el primer socket el `main` admite hasta 8 sesiones simultáneas con `sessionId` estable, cola antiflood compartida y eventos ordenados por sesión; el bot ya conecta varias cuentas a la vez |

## Objetivo

Al terminar existen las tres implementaciones de `Transport` (C1): `NodeTcpTransport` (TCP real,
en un paquete nuevo `@dc/net-node`), `ReplayTransport` (reproduce `.jsonl` C9) y
`ElectronTransport` (renderer, sobre `window.dc.net`). El `main` de Electron tiene un
`SessionHost` con hasta 8 sockets, una cola de conexiones que respeta el antiflood del servidor,
política de destinos permitidos y un puente `window.dc` completo según C2 (`net`, `store`,
`secrets`, `window`). Existe `tools/bot`, un cliente headless por CLI que hace login con una
cuenta hasta la lista de personajes y graba la sesión en C9. Se comprueba con `pnpm check`,
`pnpm test:ui -- sprint03` (puente contra un servidor TCP falso) y `pnpm test:e2e -- sprint03`
(login real de dos cuentas a la vez contra Demonis en docker).

## Contexto mínimo

### Contratos que se respetan (C1 y C2, sin cambios)

```ts
// packages/game-core/src/transport.ts  (C1, texto literal)
export type SessionId = string;            // estable por héroe: "h1".."h8"
export type Endpoint = { host: string; port: number; role: "login" | "game" };
export type LinkStatus = "connecting" | "open" | "closed" | "error";
export interface Transport {
  open(sessionId: SessionId, endpoint: Endpoint): Promise<void>;
  send(sessionId: SessionId, line: string): void;
  close(sessionId: SessionId): void;
  onLine(cb: (sessionId: SessionId, line: string) => void): () => void;
  onStatus(cb: (sessionId: SessionId, status: LinkStatus, detail?: string) => void): () => void;
}
```

```ts
// apps/desktop/src/preload/api.ts  (C2, texto literal)
export interface DcBridge {
  version: string;
  net: Transport;
  store: { get<T>(key: StoreKey): Promise<T | undefined>; set<T>(key: StoreKey, value: T): Promise<void> };
  secrets: { get(profileKey: string): Promise<string | undefined>; set(profileKey: string, secret: string): Promise<void>; delete(profileKey: string): Promise<void> };
  window: { setTitle(t: string): void; flashFrame(on: boolean): void; isFocused(): boolean };
  assetsBaseUrl: string;                            // "dca://assets/"
}
export type StoreKey = "settings" | "heroes.roster" | "heroes.controls" | "heroes.preferences" | "ui.layout";
```

Canales IPC (C2): `dc:net:*`, `dc:store:*`, `dc:secrets:*`, `dc:window:*`. El `main` valida cada
argumento (tipo y longitud de línea ≤ 8192) y nunca evalúa contenido.

### Ampliaciones de contrato de este sprint (añaden, no cambian)

- **Ampliación de C1** (en `packages/game-core/src/transport.ts`):
  ```ts
  export const CONNECT_SPACING_MS = 750;      // C1, antiflood
  export const CONNECT_TIMEOUT_MS = 10_000;
  export const MAX_SESSIONS = 8;              // enlaces vivos a la vez por transporte
  export const MAX_LINE_LENGTH = 8192;        // C2
  export const SESSION_ID_RE = /^h[1-8]$/;
  export type TransportOpenErrorCode = "invalid" | "busy" | "limit" | "forbidden" | "refused" | "timeout" | "closed";
  export const TRANSPORT_OPEN_ERROR_CODES: readonly TransportOpenErrorCode[];
  export class TransportOpenError extends Error { readonly code: TransportOpenErrorCode }   // message === code
  export type LinkClosedDetail = "remote" | "local" | "cancelled" | "error";
  export function isTransportOpenErrorCode(x: unknown): x is TransportOpenErrorCode;
  export function isValidSessionId(x: unknown): x is SessionId; // SESSION_ID_RE
  export function isValidEndpoint(e: unknown): e is Endpoint;   // host 1..255 sin espacios ni control, port entero 1..65535, role válido
  export function isValidLine(line: unknown): line is string;   // string, longitud 1..MAX_LINE_LENGTH, sin "\0"
  export function endpointKey(e: Pick<Endpoint, "host" | "port">): string; // "host:port", host en minúsculas
  ```
  `transport.ts` se publica también como subruta pura `@dc/game-core/transport` (`exports` de
  `packages/game-core/package.json`), para que `apps/desktop/src/shared/ipc.ts` y el preload no
  arrastren el resto de `game-core`. (T1 añadió `TRANSPORT_OPEN_ERROR_CODES`,
  `isTransportOpenErrorCode`, `isValidSessionId`, `endpointKey` y `LinkClosedDetail` para que
  T3, T4 y T5 no repitan esa lógica; `isValidLine` rechaza también la línea vacía.)
- **Ampliación de C4:** `packages/game-core/src/clock.ts` define el `Clock` que C4 menciona:
  ```ts
  export type TimerHandle = { readonly id: number };
  export interface Clock { now(): number; setTimeout(fn: () => void, ms: number): TimerHandle; clearTimeout(h: TimerHandle): void }
  export const systemClock: Clock;
  export interface FakeClock extends Clock { advance(ms: number): void; runUntilIdle(): Promise<void>; pending(): number }
  export function createFakeClock(startMs?: number): FakeClock;
  ```
- **Ampliación de C2:** canal único de eventos `dc:net:events` (main → renderer) con
  `NetEvent[]`, para conservar el orden entre líneas y estados; argumentos de línea de órdenes
  del `main`: `--login-endpoint=<host:port>` (por defecto `127.0.0.1:1135`), `--game-endpoint=<host:port>`
  (repetible, por defecto ninguno), `--replay=<ruta.jsonl>`, `--replay-speed=<n>` (por defecto 1) y
  `--dc-user-data=<dir>` (tests).
- **Paquete nuevo `@dc/net-node`** (`packages/net-node`): `NodeTcpTransport` y el registro de colas.
  Lo importan solo `apps/desktop/src/main/**` y `tools/**`. Puede importar `node:*`, `@dc/protocol`
  y `@dc/game-core`. Se añade una fila a la tabla de paquetes de `docs/ARCHITECTURE.md` y sus reglas
  a `.dependency-cruiser.cjs` (ver pregunta abierta 1).

### Semántica del transporte (la fija T1; las tareas DEVIN la implementan tal cual)

| # | Regla |
|---|---|
| S1 | Un enlace como máximo por `sessionId`. `open` con un enlace en cola, conectando o abierto rechaza con `busy`. |
| S2 | `open` comprueba en este orden: `sessionId` (`isValidSessionId`) y `endpoint` (`isValidEndpoint`), si no `invalid`; enlace vivo en la sesión, `busy`; `MAX_SESSIONS` enlaces vivos (en cola, conectando o abiertos), `limit`. Un rechazo de S2 no emite ningún estado. |
| S3 | Cola antiflood por `endpointKey(endpoint)` (`host:port`, host en minúsculas), FIFO, **compartida por proceso**: entre el inicio de dos intentos de conexión consecutivos al mismo `host:port` pasan al menos `CONNECT_SPACING_MS`. El estado `connecting` se emite cuando empieza el intento (no al encolar). |
| S4 | `open` resuelve después de emitir `open`. Si el intento falla: `error` (detalle = código del sistema, por ejemplo `ECONNREFUSED`, o `timeout`), después `closed` (detalle `error`) y rechazo con `timeout` si venció el plazo o `refused` con cualquier otro error (`ECONNREFUSED`, `EHOSTUNREACH`, `ENOTFOUND`, `ECONNRESET`...). Plazo de conexión: `CONNECT_TIMEOUT_MS`, contado desde `connecting`. |
| S5 | Servidor → cliente: se trocea por `0x00` sobre bytes (`createServerLineDecoder` del sprint 02), se decodifica UTF-8 y **se descartan** los mensajes vacíos y los que cumplen `isPolicyLine` (C1). Cada línea se entrega con `onLine` en el orden de llegada. |
| S6 | Cliente → servidor: `send` lanza `RangeError` si `!isValidLine(line)` (vacía, más de 8192 o con `\0`; error de programación); si el enlace no está abierto (no existe, en cola o conectando), la línea se descarta y se cuenta en `stats().dropped`. Si está abierto, escribe `encodeClientLine(line)` (UTF-8 + `0x0A 0x00`). Una línea puede llevar `\n` internos (credenciales). |
| S7 | Cierre remoto: `closed` con detalle `remote`. Error de socket abierto: `error` (código) y después `closed` (detalle `error`). Cada enlace emite `closed` **exactamente una vez**. |
| S8 | `close(sid)`: en cola, se quita de la cola, se emite `closed` (detalle `cancelled`) y `open` rechaza con `closed`; conectando, se destruye el socket, se emite `closed` (detalle `local`) y `open` rechaza con `closed`; abierto, se destruye el socket y se emite `closed` (detalle `local`). El `closed` se emite **antes de que `close` devuelva** (el rechazo de `open` llega después, como microtarea); sin enlace, no hace nada. Después de `closed` no llega ninguna línea ni estado más de ese socket. |
| S9 | Por `sessionId`, líneas y estados llegan en el orden en que se producen. El `closed` de un enlace llega antes que el `connecting` del siguiente enlace de esa sesión. |
| S10 | Una excepción en un oyente se captura y se registra con `console.error` sin el contenido de la línea; los demás oyentes siguen recibiendo. Vale también para el preload y `ElectronTransport`. |
| S11 | Nada registra el contenido de las líneas en logs (llevan `#1...`). Solo con `DC_NET_DEBUG=1` se registra, pasado antes por `anonymizeRecord` (C9). |
| S12 | Gramática de estados de un enlace (consecuencia de S3-S8): en cola → `closed(cancelled)`; o `connecting` → `open` → `closed(remote \| local)` o `error(código)` → `closed(error)`; o `connecting` → `error(código \| timeout)` → `closed(error)`; o `connecting` → `closed(local)`. |

### Antiflood del servidor (por qué existe S3)

- Game: más de 16 conexiones desde una IP dentro de una ventana de 1 s banean la IP hasta reiniciar
  (`02-game/src/game/filter/PacketFilter.java:13-15,31`; se aplica en `game/GameHandler.java:17-21`).
- Login: 16 dentro de 8 s, mismo baneo (`01-login/src/org/starloco/locos/tool/packetfilter/PacketFilter.java:17-47`).
- Con docker, todas las conexiones del PC llegan desde la IP de la pasarela: Flash, proxy, bot y
  app suman juntos. Con 750 ms entre intentos caben como mucho 2 por segundo y 11 cada 8 s.

### Transporte en bytes (C1, para `NodeTcpTransport`)

| Dirección | Bytes | Fuente |
|---|---|---|
| S→C | UTF-8, cada mensaje termina en `0x00`; varios por trozo TCP o uno partido en varios | `01-login/.../login/LoginServer.java:29`, `02-game/src/game/GameServer.java:54-55` |
| C→S | `UTF-8(línea) + 0x0A 0x00` | mismos ficheros (decoder `\n\0`) |
| Primer mensaje S→C | política XML `<?xml version="1.0" ...</cross-domain-policy>` (la del login con `\n` internos) | `01-login/.../login/LoginClient.java:38`, `02-game/src/game/GameClient.java:131` |
| Nunca enviar | `<policy-file-request/>`: el servidor responde y **cierra** | `GameClient.java:172-175`, `01-login/.../login/packet/PacketHandler.java:18-22` |

### Destinos permitidos en Electron (política de `SessionHost`)

El renderer no puede abrir sockets a cualquier sitio:

- `role: "login"`: solo los `--login-endpoint` configurados (por defecto `127.0.0.1:1135`).
- `role: "game"`: un `--game-endpoint` configurado, o el `host:port` anunciado en la **última**
  línea `AYK<ip>:<puerto>;<ticket>` recibida por el enlace de login de **esa misma sesión** en los
  120 s anteriores (regex `^AYK([^:;|]+):(\d{1,5});`, `01-login/.../login/packet/ServerSelected.java:74-79`).
  Es la única lectura de contenido que hace el `main`.
- Cualquier otro: `open` rechaza con `forbidden`. En modo `--replay` no hay política (no hay red).

### Formatos que usa el bot de este sprint (de `@dc/protocol`, sprint 02)

| Kind (`parseServer`) | Línea de ejemplo | Campos | Fuente Java |
|---|---|---|---|
| `login.hello` | `HCabcdefghijklmnopqrstuvwxyzabcdef` | `key` (32 letras `a-z`) | `01-login/.../login/LoginClient.java:39` |
| `login.ok` | `AlK1` | `isGm` | `01-login/.../login/packet/AccountQueue.java:134` |
| `login.error` | `AlEf`, `AlEd`, `AlEk0\|2\|15` | `code`, `version?`, `ban?` | `AccountQueue.java:46,72,93,97,104,115,122` |
| `login.servers` | `AH2;1;110;1` | `servers: {id, state, completion, canLog}[]` | `01-login/.../login/object/Server.java:40-45` |
| `login.serverCharacters` | `AxK86400000\|2,1` | `subscriptionMs`, `servers: {id, characters}[]` | `01-login/.../login/packet/ServerList.java:11-28` |
| `login.serverError` | `AXEd` | `code`, `servers` | `ServerSelected.java:32,39,45` |
| `login.gameServer` | `AYK127.0.0.1:15555;17` | `host`, `port`, `ticket` | `ServerSelected.java:74-79` |
| `game.hello` | `HG` | | `02-game/src/game/GameClient.java:132` |
| `account.ticketAccepted` | `ATK0` | `encrypted` | `GameClient.java:2155-2161` |
| `account.ticketRejected` | `ATE` | | `common/SocketManager.java:124-127` |
| `char.list` | `ALK86400000\|1\|38;Dcuno;1;80;-1;-1;-1;,,,,;0;2;0` | `subscriptionMs`, `count`, `characters[]` | `SocketManager.java:151-163` |
| `char.selected` | `ASK\|38\|Dcuno\|1\|8\|0\|80\|-1\|-1\|-1\|` | `id`, `name`, ... | `SocketManager.java:257-279` |

Emisores (`out`, sprint 02): `out.login.version()` → `1.43.7e|es`; `out.login.credentials(user, pass, key)`
→ `<user>\n#1<cifrado>`; `out.login.queuePosition()` → `Af`; `out.login.serverList()` → `Ax`;
`out.login.selectServer(id)` → `AX<id>`; `out.game.ticket(id)` → `AT<id>`; `out.game.regionalVersion()`
→ `AV`; `out.game.language("es")` → `Ages`; `out.game.characterList()` → `AL`.

Secuencia del login hasta la lista (verificada en `docs/research/01-protocolo.md` §2.1 y §3.1):
login: recibir `HC<clave>` → enviar `1.43.7e|es`, `<cuenta>\n#1<cifrado>`, `Af` → recibir `Af…`, `Ad…`,
`Ac0`, `AH…`, `AlK<0|1>`, `AQ…` (o `AlE<c>` y cierre) → enviar `Ax` → recibir `AxK…` → enviar
`AX<id>` → recibir `AYK<ip>:<puerto>;<ticket>` (o `AXE<c>`) → cerrar. Game: recibir `HG` →
enviar `AT<ticket>` → recibir `ATK0` (o `ATE` y cierre) → enviar `AV`, `Ages`, `AL` → recibir `AV0`
y `ALK…` (o `ASK|…` directamente si un personaje sigue en pelea: `GameClient.java:2090-2102`).

## Entregables

| Ruta | Qué es |
|---|---|
| `packages/game-core/src/transport.ts` | C1 + ampliación (constantes, errores, validadores); subruta `@dc/game-core/transport` |
| `packages/game-core/test/transport.contract.test.ts`, `apps/desktop/test/ipc.contract.test.ts` | Tests del contrato (T1) |
| `packages/game-core/src/clock.ts` | `Clock`, `systemClock`, `createFakeClock` |
| `packages/game-core/src/transport/connectQueue.ts` | `createConnectQueue`, `createConnectQueueRegistry`, `sharedConnectQueues` |
| `packages/game-core/src/transport/replay.ts` | `createReplayTransport` |
| `packages/net-node/` | Paquete `@dc/net-node`: `src/nodeTcpTransport.ts`, `src/index.ts`, tests |
| `apps/desktop/src/shared/ipc.ts` | Nombres de canal, tipos de carga y validadores compartidos por main y preload |
| `apps/desktop/src/preload/api.ts`, `index.ts` | `DcBridge` y su implementación con `contextBridge` |
| `apps/desktop/src/main/sessionHost.ts` | `createSessionHost` (puente IPC sobre un `Transport`) |
| `apps/desktop/src/main/endpointPolicy.ts` | Destinos permitidos y lectura de `AYK` |
| `apps/desktop/src/main/args.ts` | Lectura de los argumentos de línea de órdenes |
| `apps/desktop/src/main/store.ts`, `secrets.ts`, `windowApi.ts` | `store`, `secrets` y `window` de C2 |
| `apps/desktop/src/renderer/net/electronTransport.ts` | `createElectronTransport` |
| `apps/desktop/src/renderer/env.d.ts` | `interface Window { dc: DcBridge }` |
| `apps/desktop/test/main/*.test.ts` | Tests unitarios de main (sin Electron) |
| `apps/desktop/e2e/sprint03.spec.ts` | Playwright `_electron` con servidor TCP falso |
| `tools/bot/src/{harness,recordingTransport,waitFor,jsonlSink,cli}.ts` | Bot headless |
| `tools/bot/src/flows/rawLogin.ts` | Login de referencia paso a paso, sin `game-core` |
| `tools/bot/e2e/sprint03-login.e2e.ts` | E2E contra Demonis |
| `docs/ipc.md` | Semántica del transporte y del puente (T1) |
| `docs/CONTRACTS.md` | Bloques "Ampliaciones (sprint 03)" en C1, C2 y C4 |
| `docs/ARCHITECTURE.md`, `.dependency-cruiser.cjs` | Fila y reglas de `@dc/net-node`; reglas de preload y renderer |
| `sprints/reports/sprint-03.md` | Informe |

## Tareas

### T1: contrato de transporte, reloj e IPC (OPUS, contrato del que dependen la sesión, Héroes y la app entera)

- **Lectura:** `docs/CONTRACTS.md` C1, C2 y C4; `docs/ARCHITECTURE.md` (vista general, flujo de datos y modo Héroes); este sprint, «Semántica del transporte» y «Destinos permitidos»; `docs/research/04-reglas-cliente.md` §8.1 y §8.5.
- **Pasos:**
  1. Escribir `transport.ts` (C1 literal + ampliación) y `clock.ts` (solo firmas y tipos; las
     implementaciones son de T2). `TransportOpenError` guarda `code` y usa `code` como `message`.
  2. Escribir `apps/desktop/src/shared/ipc.ts`:
     ```ts
     export const IPC = {
       netOpen: "dc:net:open",            // invoke(sessionId, endpoint) -> OpenResult
       netSend: "dc:net:send",            // send(sessionId, line)
       netClose: "dc:net:close",          // send(sessionId)
       netEvents: "dc:net:events",        // main -> renderer: NetEvent[]
       storeGet: "dc:store:get", storeSet: "dc:store:set",
       secretsGet: "dc:secrets:get", secretsSet: "dc:secrets:set", secretsDelete: "dc:secrets:delete",
       windowSetTitle: "dc:window:setTitle", windowFlashFrame: "dc:window:flashFrame",
     } as const;
     export type OpenResult = { ok: true } | { ok: false; code: TransportOpenErrorCode };
     export type NetEvent =
       | { type: "lines"; sessionId: SessionId; lines: string[] }
       | { type: "status"; sessionId: SessionId; status: LinkStatus; detail?: string };
     export const STORE_KEYS: readonly StoreKey[];
     export const PROFILE_KEY_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
     export const MAX_SECRET_LENGTH = 4096, MAX_STORE_VALUE_BYTES = 1_048_576, MAX_TITLE_LENGTH = 200;
     export function isStoreKey(x: unknown): x is StoreKey;
     export function isProfileKey(x: unknown): x is string;
     ```
  3. Escribir `apps/desktop/src/preload/api.ts` con `DcBridge` y `StoreKey` literales de C2.
  4. Escribir `docs/ipc.md`: la tabla S1-S11 tal como está en este sprint (corregida si hace falta),
     la política de destinos, el diagrama `renderer ⇄ preload ⇄ main (SessionHost) ⇄ backend Transport`
     (TCP o réplica), el ciclo de vida (recarga o cierre del renderer cierra todos los enlaces) y las
     reglas de seguridad (validación en preload y en main, remitente comprobado, sin logs de líneas).
  5. Añadir a `docs/CONTRACTS.md` un bloque «Ampliaciones (sprint 03)» al final de C1, C2 y C4 con lo
     listado en «Ampliaciones de contrato de este sprint». Nada más.
  6. Añadir la fila de `@dc/net-node` a la tabla de paquetes de `docs/ARCHITECTURE.md`
     («Transporte TCP de Node para main y herramientas» · puede importar `protocol`, `game-core`,
     `node:*` · prohibido: DOM, React, Pixi, ser importado por `packages/*` o por el renderer).
  7. Si alguna regla S1-S11 cambia, se corrige en este fichero de sprint antes de que empiece DEVIN.
- **Checks nombrados:** `pnpm check` en verde con las firmas (implementaciones que lanzan
  `not implemented`); `transport contract: constants and validators are exported`
  (`packages/game-core/test/transport.contract.test.ts`, con `expectTypeOf` sobre `Transport`) e
  `ipc contract: channels, payloads and validators` (`apps/desktop/test/ipc.contract.test.ts`, con
  `expectTypeOf` sobre `NetEvent` y `OpenResult`: `game-core` no puede importar `apps/`).
- **Test primero:** no.

### T2: reloj y cola antiflood (DEVIN, aritmética de tiempos con casos cerrados)

- **Lectura:** este sprint, «Ampliaciones de contrato» (bloque `Clock`) y regla S3; `docs/CONTRACTS.md` C1 (antiflood); `packages/game-core/src/clock.ts` de T1.
- **Pasos:**
  1. `systemClock` sobre `Date.now`, `setTimeout` y `clearTimeout` globales (sin `node:*`).
  2. `createFakeClock(start = 0)`: `now()` devuelve el tiempo virtual; `setTimeout` registra
     `{id, due = now + max(0, ms), seq}`; `advance(ms)` ejecuta, en orden de `due` y después de
     `seq`, todos los temporizadores con `due ≤ now + ms` (también los que se programen durante el
     avance) moviendo `now` a cada `due` antes de ejecutarlo, y deja `now = inicio + ms`;
     `runUntilIdle()` (async) repite: si hay temporizadores, avanza hasta el más próximo y lo
     ejecuta; después espera 3 microtareas (`await Promise.resolve()` tres veces); termina cuando no
     quedan temporizadores tras esas microtareas; lanza `Error("runUntilIdle: 100000 iterations")` si
     no termina. `pending()` = temporizadores pendientes.
  3. `connectQueue.ts`:
     ```ts
     export interface ConnectQueue { enqueue(task: () => void): () => boolean } // cancel(): true si se quitó antes de ejecutarse
     export function createConnectQueue(opts: { clock: Clock; spacingMs: number }): ConnectQueue;
     export interface ConnectQueueRegistry { get(key: string): ConnectQueue }  // key = "host:port"
     export function createConnectQueueRegistry(opts: { clock: Clock; spacingMs: number }): ConnectQueueRegistry;
     export const sharedConnectQueues: ConnectQueueRegistry; // systemClock, CONNECT_SPACING_MS; una por proceso
     ```
     Regla exacta: `lastStart` empieza en `-Infinity`. Al encolar, si la cola está vacía y
     `now ≥ lastStart + spacingMs`, la tarea se ejecuta **en el acto** (dentro de `enqueue`) y
     `lastStart = now`. Si no, se pone a la cola; la cabeza se programa para `lastStart + spacingMs`;
     al ejecutarse, `lastStart = now` y se programa la siguiente. Cancelar una tarea en cola la quita
     sin mover `lastStart`. Una excepción de una tarea se captura (`console.error`) y la cola sigue.
- **Checks nombrados (`packages/game-core/test/transport/connectQueue.test.ts`, reloj falso):**
  - `connect queue: three tasks at t=0 start at 0, 750, 1500`
  - `connect queue: task enqueued at 1600 after three starts runs at 2250`
  - `connect queue: task enqueued at 5000 on an idle queue runs immediately`
  - `connect queue: cancelling the second of three moves the third to 750`
  - `connect queue: cancel after start returns false`
  - `connect queue: different keys do not wait for each other`
  - `connect queue: a throwing task does not stop the queue`
  - `fake clock: advance runs timers in due order including nested ones`
  - `fake clock: runUntilIdle settles promise chains between timers`
- **Test primero:** sí (aritmética de tiempos que protege del baneo del servidor): los 9 tests en
  rojo contra implementaciones vacías, salida en el informe.

### T3: `@dc/net-node` y `NodeTcpTransport` (DEVIN, red con spec cerrada)

- **Lectura:** este sprint, «Semántica del transporte» y «Transporte en bytes»; `docs/CONTRACTS.md` C1; `packages/protocol/src/framing.ts` (sprint 02); `packages/game-core/src/transport.ts` y `transport/connectQueue.ts`.
- **Pasos:**
  1. Crear `packages/net-node` (`@dc/net-node`, `package.json` con versión exacta de dependencias,
     `tsconfig.json` que extiende la base con `types: ["node"]` y **sin** `references` (con `references`, `tsc --noEmit` exige los `.d.ts` construidos del paquete referenciado: TS6305), `src/index.ts`, `test/smoke.test.ts`),
     añadirlo a `vitest.workspace.ts` si no lo recoge un patrón, y las reglas de depcruise:
     `packages/(protocol|game-core|assets-runtime|world|ui)` y `apps/desktop/src/(renderer|preload)`
     no pueden importar `@dc/net-node`.
  2. `createNodeTcpTransport(opts?)`:
     ```ts
     export interface NodeTcpTransportOptions {
       clock?: Clock;                         // systemClock
       queues?: ConnectQueueRegistry;         // sharedConnectQueues
       connectTimeoutMs?: number;             // CONNECT_TIMEOUT_MS
       maxSessions?: number;                  // MAX_SESSIONS
       connect?: (target: { host: string; port: number }) => net.Socket; // net.connect (tests)
     }
     export interface NodeTcpTransport extends Transport {
       stats(): { live: SessionId[]; dropped: number; bytesIn: number; bytesOut: number };
     }
     ```
     Implementa S1-S11 con `node:net`: `net.connect({ host, port })`, `setNoDelay(true)`,
     `setKeepAlive(true, 60_000)`; un `createServerLineDecoder()` por enlace; `isPolicyLine` y
     vacíos descartados; `encodeClientLine` para escribir. Cada enlace lleva un número de generación;
     los eventos de un socket cuya generación ya no es la actual se ignoran (garantiza S8).
  3. Oyentes en arrays copiados antes de iterar (un oyente que se da de baja durante la entrega no
     rompe la iteración).
- **Checks nombrados (`packages/net-node/test/nodeTcpTransport.test.ts`, servidores `node:net` en puertos efímeros, sin Demonis):**
  - `delivers lines split across chunks and several per chunk`
  - `drops the policy line and empty messages`
  - `keeps a multibyte char split across chunks`
  - `send writes utf8 plus newline and null and keeps inner newlines`
  - `send throws RangeError on a null char or a line over 8192`
  - `send on a closed link is dropped and counted`
  - `open twice on the same session rejects busy`
  - `open beyond maxSessions rejects limit` (con `maxSessions: 2`, el tercer `open` vivo)
  - `refused connection emits error then closed and rejects refused`
  - `connect timeout rejects timeout` (socket que nunca conecta, inyectado con la opción `connect` de `NodeTcpTransportOptions`, con `connectTimeoutMs: 200`; sin salir de 127.0.0.1)
  - `local close emits closed local once and no later lines`
  - `remote close emits closed remote once`
  - `close while queued rejects closed and emits closed cancelled`
  - `two opens to the same host and port start 750 ms apart` (reloj real, tolerancia +100 ms)
  - `a throwing listener does not block the others`
- **Test primero:** no.

### T4: `ReplayTransport` (DEVIN, reproducción determinista de C9)

- **Lectura:** este sprint, «Semántica del transporte» (S1, S5, S8, S9); `docs/CONTRACTS.md` C1 y C9; `packages/protocol/src/fixtures/c9.ts` (sprint 01); `docs/TESTING.md` («Modo réplica»).
- **Pasos:**
  1. `packages/game-core/src/transport/replay.ts`:
     ```ts
     export interface ReplayOptions {
       clock: Clock;
       speed?: number;          // 1 = tiempos grabados; 0 = sin esperas; 2 = el doble de rápido
       gate?: boolean;          // true: antes de seguir tras un registro "out", espera a que el cliente haya enviado tantas líneas como registros "out" lleva
       gateTimeoutMs?: number;  // 5000: pasado este plazo sigue aunque el cliente no haya enviado
     }
     export interface ReplayTransport extends Transport {
       readonly sent: ReadonlyArray<{ sessionId: SessionId; line: string }>;
       finished(sessionId: SessionId): boolean;   // true si ya no quedan registros de esa sesión
     }
     export function createReplayTransport(records: readonly FixtureRecord[], opts: ReplayOptions): ReplayTransport;
     ```
  2. Reglas exactas:
     - Los registros se agrupan por `s`; el orden dentro de cada grupo es el del fichero. Cada sesión
       tiene un cursor (índice) que empieza en 0.
     - `open(sid, ep)`: sin registros para `sid`, rechaza `refused`; con enlace vivo, `busy`. Si no,
       programa con `clock.setTimeout(0)`: emite `connecting`, `open`, resuelve la promesa y empieza
       a emitir desde el cursor.
     - Emisión: el registro del cursor se procesa si su `ch` es `undefined` o igual a `ep.role`; si
       es de otro canal, la emisión se **pausa** (el cliente tendrá que cerrar y abrir el otro rol).
       Registro `in`: espera `(t - tAnterior) / speed` ms (0 si `speed = 0`; `tAnterior` = `t` del
       último registro procesado de esa sesión, 0 al principio), lo descarta si `isPolicyLine`, y si
       no lo entrega con `onLine`. Registro `out`: incrementa `expectedOut`; con `gate`, no sigue
       hasta que `sentCount ≥ expectedOut` o pasen `gateTimeoutMs`.
     - `send(sid, line)`: valida con `isValidLine` (`RangeError` si no); la guarda en `sent`; suma a
       `sentCount` el número de trozos no vacíos de `line.split("\n")` (las credenciales son dos);
       si la emisión espera a la puerta, la reanuda.
     - `close(sid)`: emite `closed` (detalle `local`), pausa la emisión y conserva el cursor.
     - Al acabar los registros de una sesión no se cierra el enlace (`finished` pasa a `true`).
  3. Todas las esperas usan `opts.clock` (nunca timers globales), para que los tests con
     `createFakeClock` sean deterministas.
- **Checks nombrados (`packages/game-core/test/transport/replay.test.ts`):**
  - `replay emits in lines with recorded timing at speed 1`
  - `replay at speed 0 emits everything without waiting except at gates`
  - `replay gate waits for client lines and counts inner newlines`
  - `replay gate times out after gateTimeoutMs`
  - `replay pauses at a channel change and resumes on open with the other role`
  - `replay skips policy lines`
  - `replay open for an unknown session rejects refused`
  - `replay of fixtures/golden/login/ok.jsonl delivers HC first` (fichero real del sprint 01, cargado con `import.meta.glob` como en el sprint 02), en `packages/game-core/test/transport/replay.golden.test.ts` (proyecto `transport-golden`, `pnpm test:golden`)
- **Test primero:** no.

### T5: `SessionHost`, política de destinos, puente `net` y `ElectronTransport` (DEVIN, cableado con reglas cerradas; sin trabajo visual)

- **Lectura:** este sprint, «Semántica del transporte», «Destinos permitidos» y «Ampliaciones»; `docs/ipc.md` (T1); `apps/desktop/src/shared/ipc.ts`; `docs/CONTRACTS.md` C2; documentación de Electron sobre `contextBridge` e `ipcMain.handle` (sección de seguridad).
- **Pasos:**
  1. `args.ts`: `parseArgs(argv: string[]): { loginEndpoints: HostPort[]; gameEndpoints: HostPort[]; replay: string | null; replaySpeed: number; userData: string | null }`
     con los argumentos de la ampliación de C2. Errores de formato: mensaje en stderr y salida con código 2.
  2. `endpointPolicy.ts`: `createEndpointPolicy({ loginEndpoints, gameEndpoints, clock, announceTtlMs = 120_000 })`
     con `allows(sessionId, endpoint): boolean` y `observe(sessionId, role, line): void` (solo mira
     líneas de enlaces `login` que casen la regex de `AYK`; guarda el anuncio por sesión con su hora).
     `createOpenPolicy()` (todo permitido) para `--replay`.
  3. `sessionHost.ts`:
     ```ts
     export interface IpcMainLike {
       handle(channel: string, fn: (event: { senderId: number }, ...args: unknown[]) => unknown): void;
       on(channel: string, fn: (event: { senderId: number }, ...args: unknown[]) => void): void;
       removeHandler(channel: string): void; removeAllListeners(channel: string): void;
     }
     export interface NetEventTarget { id: number; send(channel: string, payload: NetEvent[]): void; isDestroyed(): boolean } // no `EventTarget`: choca con el global del DOM
     export function createSessionHost(opts: { backend: Transport; ipc: IpcMainLike; target: NetEventTarget; policy: EndpointPolicy }): { closeAll(): void; dispose(): void };
     ```
     - `dc:net:open`: comprueba `event.senderId === target.id` (si no, `{ ok:false, code:"forbidden" }`),
       valida (`invalid`), aplica la política (`forbidden`) y llama a `backend.open` con una copia
       `{ host, port, role }`; devuelve `OpenResult` (nunca lanza al renderer; un rechazo que no sea
       `TransportOpenError` se contesta `refused`).
     - `dc:net:send` y `dc:net:close`: mismas comprobaciones; las entradas inválidas se ignoran y se
       registran (sin contenido).
     - Eventos del backend: se acumulan en una única cola de `NetEvent` y se envían en un solo
       `target.send(IPC.netEvents, batch)` en la siguiente microtarea (`queueMicrotask`); las líneas
       consecutivas de la misma sesión se agrupan en un único `{ type: "lines" }` sin cambiar el orden
       relativo con los estados (S9). Antes de pasar una línea, `policy.observe(...)`.
     - `closeAll()` cierra todos los enlaces vivos. `index.ts` del main lo llama en
       `webContents` `did-start-navigation` (recarga), `render-process-gone`, `destroyed` y en
       `before-quit`; con la ventana cerrada, `app.quit()`.
  4. `main/index.ts`: si hay `--replay`, lee el fichero con `node:fs`, lo valida con `parseRecord`
     (C9; error de formato → salida con código 2) y usa `createReplayTransport(records, { clock: systemClock, speed })`
     como backend con `createOpenPolicy()`; si no, `createNodeTcpTransport()` con la política normal.
     Con `--dc-user-data`, `app.setPath("userData", dir)` antes de `ready`.
  5. `preload/index.ts`: implementa `net` de `DcBridge`: `open` → `ipcRenderer.invoke` y convierte
     `{ ok:false, code }` en rechazo con `TransportOpenError(code)` (al cruzar `contextBridge` solo
     sobrevive `message === code`); `send` lanza `RangeError` síncrono si `!isValidSessionId` o
     `!isValidLine` y si no hace `ipcRenderer.send`; `close` con `sessionId` inválido no hace nada; un único
     `ipcRenderer.on(IPC.netEvents)` reparte a los oyentes de `onLine` y `onStatus` (S10). El preload
     solo importa `electron` y `../shared/ipc` (que reexporta los validadores de la subruta pura
     `@dc/game-core/transport`). Los paquetes `@dc/*` van en `devDependencies` de `@dc/desktop`:
     `electron-vite` externaliza las `dependencies` en `main` y `preload`, y un paquete del workspace
     externalizado no carga (docs/ipc.md, «Empaquetado»).
  6. `renderer/net/electronTransport.ts`: `createElectronTransport(net: Transport = window.dc.net): Transport`
     que reparte a varios oyentes del renderer con una sola suscripción al puente, repite las
     validaciones síncronas y convierte el rechazo de `open` en `TransportOpenError(message)` si
     `isTransportOpenErrorCode(message)` (si no, `TransportOpenError("refused")`). `env.d.ts` declara `window.dc`.
  7. Regla de depcruise: `apps/desktop/src/renderer/**` no importa `node:*`, `electron` ni `@dc/net-node`;
     `apps/desktop/src/preload/**` solo importa `electron`, `apps/desktop/src/shared/**` y tipos.
- **Checks nombrados:**
  - Unitarios (`apps/desktop/test/main/sessionHost.test.ts`, `endpointPolicy.test.ts`, `args.test.ts`, con `IpcMainLike` y `EventTarget` falsos y un backend `ReplayTransport` o un `Transport` falso):
    `host rejects a sender that is not the window`, `host returns invalid for a bad session id`,
    `host batches lines and keeps order with status events`, `host closeAll closes every live link`,
    `policy allows the configured login endpoint only`, `policy allows a game endpoint announced by AYK on the same session`,
    `policy forgets an AYK announcement after 120 s`, `policy ignores AYK seen on another session`,
    `args parse login, game, replay and speed`.
  - Playwright (`apps/desktop/e2e/sprint03.spec.ts`, servidor TCP falso arrancado en el test):
    `bridge exposes only the C2 surface` (claves de `window.dc` = `assetsBaseUrl, net, secrets, store, version, window`; `typeof require === "undefined"`),
    `net round-trip with a fake login server` (el servidor manda la política, `\0` y `HCabcdefghijklmnopqrstuvwxyzabcdef\0`; el renderer recibe solo la línea `HC…`; manda `1.43.7e|es` y el servidor recibe `1.43.7e|es\n\0`; estados `connecting, open, closed`),
    `unknown endpoint is forbidden`,
    `game endpoint allowed after AYK` (el servidor de login falso manda `AYK127.0.0.1:<puertoJuego>;17`),
    `replay mode serves the fixture` (`--replay=fixtures/golden/login/ok.jsonl`: la primera línea recibida es la primera `in` del fichero que no es política), en `apps/desktop/e2e/replay-fixture.golden.spec.ts` (proyecto Playwright `golden`, `pnpm --filter @dc/desktop test:ui:golden`); `sprint03.spec.ts` lo cubre con un fichero sintético (`replay mode serves a synthetic fixture`),
    `renderer reload closes the sockets` (el servidor falso ve el cierre en menos de 2 s).
- **Test primero:** no.

### T6: `store`, `secrets` y `window` del puente (DEVIN, persistencia con reglas cerradas)

- **Lectura:** `docs/CONTRACTS.md` C2; `apps/desktop/src/shared/ipc.ts`; este sprint, esta tarea; documentación de Electron `safeStorage`.
- **Pasos:**
  1. `store.ts`: `createStore({ dir, fs: FsLike })` sobre `userData/store.json` con forma
     `{ "<StoreKey>": <valor JSON> }`. `get(key)`: `undefined` si no existe. `set(key, value)`: rechaza
     `"invalidKey"` si no es `StoreKey`, `"tooLarge"` si `JSON.stringify(value)` supera
     `MAX_STORE_VALUE_BYTES` en UTF-8, `"notSerializable"` si `JSON.stringify` lanza o devuelve
     `undefined`. Escritura atómica (`store.json.tmp` + `rename`), serializada con una cadena de
     promesas. Si al arrancar `store.json` no es JSON válido: `get` devuelve `undefined` para todo,
     `set` rechaza `"corrupt"` y el fichero **no se toca**.
  2. `secrets.ts`: `createSecrets({ dir, fs: FsLike, safeStorage: SafeStorageLike })` sobre
     `userData/secrets.json` (`{ "<profileKey>": "<base64>" }`, permisos `0o600`, escritura atómica).
     `set` rechaza `"invalidKey"` (no cumple `PROFILE_KEY_RE`), `"tooLong"` (> `MAX_SECRET_LENGTH`) y
     `"unavailable"` si `safeStorage.isEncryptionAvailable()` es `false`. `get` devuelve `undefined`
     si falta o si el descifrado falla (se registra el fallo sin el valor). `delete` es idempotente.
  3. `windowApi.ts`: `setTitle(t)` recorta a `MAX_TITLE_LENGTH` y quita caracteres de control;
     `flashFrame(on)` con booleano. En el preload, `isFocused()` = `document.hasFocus()` (sin IPC).
  4. Handlers `dc:store:*`, `dc:secrets:*`, `dc:window:*` con la misma comprobación de remitente que T5.
     Los rechazos viajan como `{ ok:false, code }` y el preload los convierte en `Error(code)`.
- **Checks nombrados:** `store returns undefined for a missing key`, `store rejects a key outside the whitelist`,
  `store write is atomic and survives a reload`, `store keeps a corrupt file untouched`,
  `secrets round-trip through a fake safeStorage`, `secrets reject when encryption is unavailable`,
  `secrets file never contains the plain secret`, `window title is trimmed and stripped`
  (`apps/desktop/test/main/{store,secrets,windowApi}.test.ts`, directorio temporal y `safeStorage` falso);
  Playwright `store survives an app restart` (en `sprint03.spec.ts`, con `--dc-user-data` temporal).
- **Test primero:** no.

### T7: bot headless con login de referencia (DEVIN, CLI y flujo de protocolo con formato cerrado)

- **Lectura:** este sprint, «Formatos que usa el bot» y «Antiflood»; `docs/CONTRACTS.md` C1 y C9; `packages/protocol/src/registry.ts` y `emit/index.ts` (sprint 02; `src/out/` pasó a `src/emit/`); `packages/net-node/src/index.ts` (T3).
- **Pasos:**
  1. `recordingTransport.ts`: `createRecordingTransport(inner: Transport, opts: { clock: Clock; sink?: (r: FixtureRecord) => void })`
     devuelve `Transport & { log: BotLog }`. Registra cada línea recibida (`in`), cada línea enviada
     (`out`, una entrada por trozo de `split("\n")`, como C9) y cada estado, con
     `seq` creciente, `t = clock.now() - inicio`, `sessionId` y el `role` del último `open` de esa
     sesión. `BotLog = { entries: readonly LogEntry[]; mark(): number; subscribe(cb): () => void }`.
     El `sink` recibe solo líneas (no estados) ya como `FixtureRecord` con `ch = role`.
  2. `jsonlSink.ts`: `createJsonlSink(path, { extraSecrets })` escribe con `anonymizeRecord` +
     `serializeRecord` y `fs.appendFileSync` (si el proceso muere, lo grabado queda en disco).
  3. `waitFor.ts`:
     ```ts
     waitForPacket(log, sessionId, pred: ServerPacket["kind"] | ((p: ServerPacket) => boolean), opts?: { timeoutMs?: number; since?: number }): Promise<ServerPacket>;
     waitForLine(log, sessionId, pred: RegExp, opts?): Promise<string>;
     waitForStatus(log, sessionId, status: LinkStatus, opts?): Promise<void>;
     ```
     Buscan desde `since` (por defecto la marca actual) entre las entradas existentes y las nuevas;
     `timeoutMs` por defecto 10 000; al vencer rechazan con un `Error` que incluye las 20 últimas
     líneas de esa sesión pasadas por `anonymizeRecord`. `parseServer(line, { fighting: false })`.
  4. `harness.ts`: `createBotHarness(opts?: { transport?: Transport; clock?: Clock; recordPath?: string; password?: string })`
     → `{ transport, log, close(): Promise<void> }` (por defecto `createNodeTcpTransport()` envuelto en
     `createRecordingTransport`; `close` cierra todas las sesiones y espera sus `closed`).
  5. `flows/rawLogin.ts`: `rawLogin(h, sessionId, { account, password, serverId?, login?: { host, port } }): Promise<RawLoginResult>`
     con la secuencia del Contexto mínimo, paso a paso con `waitForPacket`.
     `RawLoginResult = { isGm, servers, serverId, ticket, game: { host, port }, characters, rejoin: boolean }`.
     `serverId` por defecto: el único servidor de `AH` con `state = 1`; si hay 0 o más de 1,
     `RawLoginError("ambiguousServer")`. Cualquier `login.error` → `RawLoginError(code)` (por
     ejemplo `"f"`); `login.serverError` → `RawLoginError("AXE" + code)`; `account.ticketRejected` →
     `RawLoginError("ATE")`. Deja el enlace de juego abierto y lo devuelve; quien llama lo cierra.
     Es el flujo de referencia: el sprint 04 compara contra él las líneas que envía la sesión.
  6. `cli.ts` (raíz: script `"bot": "tsx tools/bot/src/cli.ts"`, `tsx` con versión exacta en `docs/versions.md` si no estaba):
     - `pnpm bot login --account <a> [--password <p>] [--server <id>] [--login <host:port>] [--record <ruta.jsonl>]`
       → `OK login <a> gm=<0|1> server=<id> characters=<n>` y código 0; error de servidor →
       `ERROR <código>` y código 1; uso o red → mensaje y código 2.
     - `pnpm bot replay <ruta.jsonl> [--session h1]` → `ReplayTransport` con `speed 0`, sin puerta,
       abre el rol de cada cambio de canal e imprime `<t> <kind> <prefijo3>` por línea `in`, y al
       final `OK <n> lines unknown=<u> malformed=<m>` (código 1 si `m > 0`).
     - Contraseña: `--password`, si no `DC_TEST_PASSWORD`, si no `dctest` para cuentas `^dctest[1-8]$`;
       nunca se imprime. Destino: `--login`, si no `DC_LOGIN`, si no `127.0.0.1:1135`.
  7. `tools/bot/e2e/sprint03-login.e2e.ts` (proyecto `e2e`, en serie, sin `sleep` fijos):
     - `sprint03: raw login reaches the character list` (dctest1; `char.list` o `char.selected` recibidos).
     - `sprint03: two parallel logins are spaced by the connect queue` (dctest1 y dctest2 con
       `Promise.all`; en `log`, los dos `connecting` de login distan ≥ 750 ms y los dos de game también; ambos terminan bien).
     - `sprint03: wrong password ends with AlEf` (dctest3 con `malamala`: `RawLoginError("f")` y `closed` en el login).
     - `sprint03: recorded session passes C9 lint` (graba con `recordPath` temporal; cada línea pasa
       `parseRecord` y `lintRecord` sin problemas; no aparece `dctest` como contraseña).
- **Checks nombrados:** los cuatro e2e; `pnpm bot login --account dctest1` imprime `OK login dctest1 gm=1 server=2 characters=<n>`
  (o `gm=0` si el informe del sprint 01 dice que aún no tiene personaje MJ); `pnpm bot replay fixtures/golden/login/ok.jsonl`
  termina con `OK … malformed=0`; unitarios `recording splits credentials into two out records`,
  `waitForPacket rejects with the last lines on timeout`, `rawLogin picks the only online server`
  (`tools/bot/test/*.test.ts`, con `ReplayTransport` sobre `fixtures/golden/login/ok.jsonl` y `account/ticket-and-list.jsonl`).
- **Test primero:** no.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| `transport contract: constants and validators are exported` | `packages/game-core/test/transport.contract.test.ts` | Ampliación de C1 |
| `ipc contract: channels, payloads and validators` | `apps/desktop/test/ipc.contract.test.ts` | Ampliación de C2 (`NetEvent`, `OpenResult`, `STORE_KEYS`) |
| 9 tests de T2 | `packages/game-core/test/transport/connectQueue.test.ts` | Antiflood y reloj falso |
| 15 tests de T3 | `packages/net-node/test/nodeTcpTransport.test.ts` | S1-S11 sobre TCP real |
| 8 tests de T4 | `packages/game-core/test/transport/replay.test.ts` | Modo réplica |
| 9 tests unitarios de T5 | `apps/desktop/test/main/*.test.ts` | Host, política, argumentos |
| 7 tests Playwright de T5 y T6 | `apps/desktop/e2e/sprint03.spec.ts` | Puente real en Electron |
| 8 tests unitarios de T6 | `apps/desktop/test/main/{store,secrets,windowApi}.test.ts` | Persistencia y secretos |
| 3 unitarios y 4 e2e de T7 | `tools/bot/test/*.test.ts`, `tools/bot/e2e/sprint03-login.e2e.ts` | Bot y login real |

## Criterios de aceptación

```bash
pnpm check                                         # verde (depcruise incluye @dc/net-node, preload y renderer)
pnpm vitest run --project game-core -t "connect queue|replay|transport contract"
pnpm vitest run --project net-node                 # 15 passed
pnpm test:ui -- sprint03                           # 8 passed (más el smoke con pnpm test:ui)
cd ../Demonis && docker compose -p demonis ps      # login, game y mariadb Up
pnpm test:e2e -- sprint03                          # 4 passed
pnpm bot login --account dctest1                   # OK login dctest1 gm=... server=2 characters=...
pnpm bot replay fixtures/golden/login/ok.jsonl     # ... OK <n> lines unknown=<u> malformed=0
```

## Fuera de alcance

- Máquina de fases, reducers e intenciones de la sesión (sprint 04).
- Entrada al mundo con `GC1`/`GI`, `resetCharacter()` y `bot setup` (sprint 04).
- Protocolo `dca://` y servidor de assets (sprint 12); aquí solo se expone `assetsBaseUrl`.
- Lanzador de Héroes, roster y uso de `secrets` desde la UI (sprint 19).
- Keepalive `qping` periódico: el servidor no corta por inactividad (`game/GameHandler.java:127-140`); se decide en el sprint 19 si hace falta.

## Trampas conocidas

- **Cortar por bytes, no por texto**: decodificar un trozo TCP partido en mitad de una `ñ` produce
  `U+FFFD`. Usar siempre `createServerLineDecoder` del sprint 02.
- **El `closed` del socket viejo no puede pisar al nuevo**: tras `close`, los eventos tardíos del
  socket destruido se ignoran por número de generación (S8). Sin eso, la sesión creería que se cayó
  el juego al cerrar el login tras `AYK`.
- **Cola por proceso, no por instancia**: dos `NodeTcpTransport` en el mismo proceso (por ejemplo,
  dos arneses del bot en un test) comparten `sharedConnectQueues`. Varios procesos a la vez (Flash,
  proxy, bot y tests) no se coordinan: no lanzarlos juntos. Si hay baneo (conexiones cerradas al
  abrir, sin `HC`/`HG`), `cd ../Demonis && docker compose -p demonis restart login game`.
- `docker compose ps` sin `-p demonis` desde otra carpeta sale vacío: no significa que esté caído.
- `contextBridge` copia los objetos: no pasar clases (como `TransportOpenError`) por IPC; viaja
  `{ ok:false, code }` y el preload construye el error.
- `sandbox: true` impide `require` de módulos de Node en el preload: el preload se empaqueta con
  electron-vite (CommonJS) y solo usa `electron`.
- Una recarga del renderer (`Ctrl+R` en desarrollo) deja sockets vivos si nadie los cierra; por eso
  `closeAll()` en `did-start-navigation`. El servidor vería la cuenta conectada y el siguiente login
  recibiría `AlEd`.
- `AYK` lleva `127.0.0.1` solo si la IP local del socket de login es `127.0.0.1`; si no, la IP
  anunciada por el game (`ServerSelected.java:74-76`). En docker se anuncia `SERVER_HOST=127.0.0.1`.
- No enviar nada al login fuera de la secuencia: cualquier prefijo no previsto en estado `SERVER`
  expulsa (`01-login/.../login/packet/PacketHandler.java:86-117`).

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | Paquete nuevo `@dc/net-node` (no está en la tabla de `docs/ARCHITECTURE.md`) para compartir el TCP de Node entre el `main` y el bot | Bajo (añade un paquete; no cambia ningún contrato) | Se crea y se añade la fila y sus reglas (T1); se anota en `docs/decisions.md` |
| 2 | Política de destinos: solo el login configurado y el game anunciado por `AYK` en esa sesión | Bajo | Se aplica; un servidor remoto se configura con `--login-endpoint` |
| 3 | `send` sobre un enlace cerrado se descarta en silencio (contado en `stats().dropped`) en vez de lanzar | Bajo | Se descarta; la sesión del sprint 04 ve el `closed` y deja de enviar |
| 4 | `isFocused()` de C2 es síncrono: se implementa en el preload con `document.hasFocus()` en lugar de IPC | Bajo | Se aplica |
| 5 | ¿Cómo excluye `pnpm check` los e2e y los goldens? | Bajo | Con `--exclude '**/e2e/**'` y `--exclude '**/*.golden.test.ts'`, porque Vitest 3 combina con OR varias negaciones de `--project` y no excluye ninguno (informes de los sprints 02 y 03); los proyectos lentos se excluyen con una sola negación con comodín, `--project '!*-rc'` |
