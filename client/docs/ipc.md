# Transporte e IPC

Fijado en el sprint 03 (T1). Describe la semántica del transporte de líneas (C1) y del puente de
Electron (C2) que implementan `NodeTcpTransport`, `ReplayTransport`, `SessionHost`, el preload y
`ElectronTransport`. Los tipos están en el código; este documento manda sobre el comportamiento.

| Pieza | Fichero |
|---|---|
| C1 + ampliación (constantes, `TransportOpenError`, validadores, `endpointKey`) | `packages/game-core/src/transport.ts` (subruta pura `@dc/game-core/transport`) |
| Reloj (`Clock`, `systemClock`, `createFakeClock`) | `packages/game-core/src/clock.ts` |
| Cola antiflood | `packages/game-core/src/transport/connectQueue.ts` |
| Réplica C9 | `packages/game-core/src/transport/replay.ts` |
| TCP de Node | `packages/net-node/src/nodeTcpTransport.ts` (`@dc/net-node`) |
| WebSocket del navegador (sprint 36) | `packages/net-web/src/webSocketTransport.ts` y `routes.ts` (`@dc/net-web`) |
| `DcBridge` del navegador (sprint 36) | `apps/web/src/bridge.ts`, `store.ts`, `windowApi.ts` |
| Canales, cargas y validadores del IPC | `apps/desktop/src/shared/ipc.ts` |
| `DcBridge` y `StoreKey` (C2) | `apps/desktop/src/preload/api.ts` |
| Puente en el `main` | `apps/desktop/src/main/sessionHost.ts`, `endpointPolicy.ts`, `store.ts`, `secrets.ts`, `windowApi.ts` |
| Transporte del renderer | `apps/desktop/src/renderer/net/electronTransport.ts` |

## Vista general

```
renderer (sin Node)                preload (sandbox)             main (Node)
┌──────────────────────┐   window.dc   ┌─────────────────┐  IPC   ┌───────────────────────────┐
│ Session h1..h8       │──────────────►│ DcBridge        │───────►│ SessionHost               │
│  (game-core)         │               │  valida (S6,    │        │  remitente, validación,   │
│ createElectronTrans- │◄──────────────│  sessionId)     │◄───────│  política de destinos,    │
│  port: 1 suscripción │  onLine/      │  1 oyente de    │ dc:net:│  lotes NetEvent[]         │
│  y N oyentes         │  onStatus     │  dc:net:events  │ events │        │                  │
└──────────────────────┘               └─────────────────┘        │        ▼                  │
                                                                  │ backend: Transport        │
                                                                  │  NodeTcpTransport (TCP)   │
                                                                  │  o ReplayTransport        │
                                                                  │  (--replay, sin red)      │
                                                                  └───────────────────────────┘
                                                                     │ cola antiflood por
                                                                     ▼ host:port (proceso)
                                                          login 127.0.0.1:1135 · game :15555
```

El `main` no parsea paquetes: trocea por `0x00`, descarta la política y reenvía cadenas. La única
lectura de contenido que hace es la línea `AYK` del login (política de destinos). `tools/bot` usa
`NodeTcpTransport` directamente, sin Electron.

## Modo Héroes

- Una `Session` por héroe, con `sessionId` fijo de `h1` a `h8` (`SESSION_ID_RE`). Todas comparten
  un único `Transport`; cada una filtra los eventos por su `sessionId`.
- Un héroe pasa por dos enlaces sucesivos (login y después game) con el mismo `sessionId`; nunca
  dos a la vez (S1). Con 8 héroes hay como mucho 8 enlaces vivos (`MAX_SESSIONS`).
- Las conexiones de todos los héroes pasan por la misma cola antiflood por `host:port` (S3): 8
  logins seguidos tardan 8 × 750 ms = 5,25 s en empezar y no llegan al baneo.
- El orden se garantiza por sesión (S9). Entre sesiones distintas también se conserva el orden de
  producción dentro del proceso, pero ningún consumidor debe depender de ello.

## Semántica del transporte (S1-S12)

Aplica a `NodeTcpTransport` y, a través del puente, a `ElectronTransport`. `ReplayTransport`
cumple S1, S5, S8 y S9 con sus propias reglas (sprint 03, T4). «Enlace vivo» = en cola,
conectando o abierto.

| # | Regla |
|---|---|
| S1 | Un enlace como máximo por `sessionId`. `open` con un enlace vivo en esa sesión rechaza con `busy`. |
| S2 | `open` comprueba en este orden: `sessionId` (`isValidSessionId`) y `endpoint` (`isValidEndpoint`), si no `invalid`; enlace vivo en la sesión, `busy`; `MAX_SESSIONS` enlaces vivos en el transporte, `limit`. Un rechazo de S2 no emite ningún estado. |
| S3 | Cola antiflood FIFO por `endpointKey(endpoint)` (`host` en minúsculas + `:` + puerto), **compartida por proceso** (`sharedConnectQueues`): entre el inicio de dos intentos consecutivos al mismo `host:port` pasan al menos `CONNECT_SPACING_MS` (750 ms). `connecting` se emite cuando empieza el intento, no al encolar. Destinos distintos no se esperan entre sí. |
| S4 | `open` resuelve después de emitir `open`. Si el intento falla: `error` (detalle = código del sistema, por ejemplo `ECONNREFUSED`, o `timeout`), después `closed` (detalle `error`) y rechazo con `timeout` si venció el plazo o `refused` con cualquier otro error (`ECONNREFUSED`, `EHOSTUNREACH`, `ENOTFOUND`, `ECONNRESET`...). El plazo, `CONNECT_TIMEOUT_MS` (10 s), cuenta desde `connecting`. |
| S5 | Servidor → cliente: se trocea por `0x00` sobre bytes (`createServerLineDecoder` del sprint 02, uno por enlace), se decodifica UTF-8 y **se descartan** los mensajes vacíos y los que cumplen `isPolicyLine`. Cada línea se entrega con `onLine` en el orden de llegada. |
| S6 | Cliente → servidor: `send` lanza `RangeError` si `!isValidLine(line)` (vacía, más de `MAX_LINE_LENGTH` unidades UTF-16 o con `\0`): es un error de programación. Si el enlace no está abierto (no existe, en cola o conectando), la línea se descarta y se cuenta en `stats().dropped`. Si está abierto, escribe `encodeClientLine(line)` (UTF-8 + `0x0A 0x00`). Una línea puede llevar `\n` internos (credenciales). |
| S7 | Cierre remoto: `closed` con detalle `remote`. Error de un socket abierto: `error` (código) y después `closed` (detalle `error`). Cada enlace emite `closed` **exactamente una vez**. |
| S8 | `close(sid)`: en cola, se quita de la cola, se emite `closed` (detalle `cancelled`) y `open` rechaza con `closed`; conectando, se destruye el socket, se emite `closed` (detalle `local`) y `open` rechaza con `closed`; abierto, se destruye el socket y se emite `closed` (detalle `local`). En todos los casos `closed` se emite **antes de que `close` devuelva** (el rechazo de `open` llega después, como microtarea). Sin enlace, no hace nada. Después de `closed` no llega ninguna línea ni estado más de ese socket (número de generación por enlace). Excepción: en `ElectronTransport`, `close` viaja por IPC y el `closed` llega después de que `close` devuelva, en orden con los demás eventos de la sesión (S9), y antes de él pueden llegar líneas que ya venían de camino; ningún consumidor debe suponerlo síncrono (la sesión del sprint 04 no lo hace). |
| S9 | Por `sessionId`, líneas y estados llegan en el orden en que se producen. El `closed` de un enlace llega antes que el `connecting` del siguiente enlace de esa sesión. |
| S10 | Una excepción en un oyente se captura y se registra con `console.error` sin el contenido de la línea; los demás oyentes siguen recibiendo. Los oyentes se recorren sobre una copia del array (darse de baja durante la entrega no rompe la iteración). Vale también para el preload y `ElectronTransport`. |
| S11 | Nada registra el contenido de las líneas en logs (llevan `#1...`). Solo con `DC_NET_DEBUG=1` (proceso de Node) se registra, pasado antes por `anonymizeRecord` (C9). |
| S12 | Gramática de estados de un enlace (consecuencia de S3-S8): en cola → `closed(cancelled)`; o `connecting` → `open` → `closed(remote \| local)` o `error(código)` → `closed(error)`; o `connecting` → `error(código \| timeout)` → `closed(error)`; o `connecting` → `closed(local)`. Los detalles de `closed` son `LinkClosedDetail`. |

### Antiflood del servidor (por qué existe S3)

- Game: 16 conexiones desde una IP dentro de una ventana de 1 s banean la IP hasta reiniciar
  (`02-game/src/game/filter/PacketFilter.java:13-16,30-36`; se aplica en
  `game/GameHandler.java:17,21-22`, que cierra la sesión sin `HG`).
- Login: 16 dentro de 8 s, mismo baneo (`01-login/.../tool/packetfilter/PacketFilter.java:17-20,35-42`;
  `login/LoginHandler.java:62-63`).
- La ventana es fija: empieza en la primera conexión y se reinicia con la primera que llega
  después de vencida. Con 750 ms entre intentos caben como mucho 2 por segundo y 11 cada 8 s.
- Con docker, todas las conexiones del PC llegan desde la IP de la pasarela: Flash, proxy, bot y
  app suman juntos. La cola es por proceso; varios procesos no se coordinan.

### Bytes en el cable

En el navegador (sprint 36) no hay sockets: el cliente habla con la pasarela WebSocket del sprint
35, que pone y quita estos terminadores (un mensaje de texto por paquete) y pasa al servidor la IP
real del jugador. Contrato y códigos de cierre en `adr/0002-pasarela-websocket.md`.

| Dirección | Bytes | Fuente |
|---|---|---|
| S→C | UTF-8, cada mensaje termina en `0x00`; varios por trozo TCP o uno partido en varios | `01-login/.../login/LoginServer.java:29`, `02-game/src/game/GameServer.java:54-56` |
| C→S | `UTF-8(línea) + 0x0A 0x00` | mismos ficheros (delimitador del decoder `\n\0`) |
| Primer mensaje S→C | política XML (la del login con `\n` internos), después `HC<clave>` o `HG` | `01-login/.../login/LoginClient.java:38-39`, `02-game/src/game/GameClient.java:131-132` |
| Nunca enviar | `<policy-file-request/>`: el servidor responde y **cierra** | `GameClient.java:172-175`, `01-login/.../login/packet/PacketHandler.java:18-22` |

Límite del servidor por mensaje C→S (en bytes UTF-8, no en caracteres): **1024** en el login
(valor por defecto de `TextLineDecoder` en `01-login/libs/mina-core-2.0.7.jar`; `LoginServer.java:29`
no lo cambia) y **16384** en el game (`GameServer.java:55`). `MAX_LINE_LENGTH` es el límite del
IPC: una línea válida para el IPC puede superar el del servidor si lleva caracteres no ASCII. Las
intenciones que envían texto libre (chat, sprint 23) acotan su longitud.

## `WebSocketTransport` (navegador, sprint 36)

Misma semántica S1 a S12 que `NodeTcpTransport`, sobre la pasarela del sprint 35
(`adr/0002-pasarela-websocket.md`). Tests en `packages/net-web/test/` con una pasarela falsa.

- **Destinos (T4).** `createGatewayRoutes({ base })` traduce cada `Endpoint` a una URL: rol
  `login` a `<base>/login` y rol `game` a `<base>/game`, sea cual sea el `host:port` del `AYK`;
  `byEndpoint` puede fijar otra ruta para un `host:port` concreto. Un destino que la tabla no
  admite rechaza con `forbidden` sin abrir nada; es el equivalente de `endpointPolicy`, que en el
  navegador no hace falta porque la URL nunca sale de la configuración.
- **Apertura (S4).** La pasarela acepta el WebSocket antes de conectar con el servidor. El enlace
  sigue `connecting` hasta el **primer mensaje** del servidor (la política XML) y entonces pasa a
  `open`. Un cierre antes de ese mensaje es `error(WS<código>)` y `closed(error)`, y `open`
  rechaza con `refused` (1013: servidor caído o demasiadas conexiones de la IP; 1006: pasarela
  inalcanzable). El plazo de `CONNECT_TIMEOUT_MS` cuenta desde `connecting` y cierra el socket.
- **Cable.** Un mensaje de texto por línea en los dos sentidos: `send` manda la línea tal cual (la
  pasarela pone el `\n\0`) y cada mensaje recibido es una línea (la pasarela quita el `0x00`). Se
  descartan los vacíos, la política XML (S5) y los binarios (con un `console.error` sin contenido).
- **Cierres tras `open` (S7).** 1000 es `closed(remote)`; cualquier otro, `error(WS<código>)` y
  `closed(error)`. 1003 (mensaje rechazado por la pasarela) además registra un error de
  programación sin el contenido.
- **Cola antiflood (S3)** por `endpointKey`, como en escritorio: el game banea 16 conexiones por
  segundo por IP real. **Héroes (T5):** un WebSocket por héroe y el mismo `MAX_SESSIONS`.
- `stats().bytesIn` y `bytesOut` cuentan el UTF-8 de los mensajes, sin los terminadores.

En el navegador, `DcBridge` lo da `apps/web/src/bridge.ts`: `net` es este transporte (el renderer
lo envuelve igual con `createElectronTransport`), `store` va a `localStorage` con el prefijo
`pippop:` y las reglas de `store` de abajo, `window` cambia el título de la pestaña y parpadea con
`(!) ` mientras no tiene el foco, `secrets` no guarda nada (`set` rechaza `unavailable`;
`decisions.md`, sprint 36) y no hay `assets`, `updates` ni `importer`. Ampliación del sprint 39:
`window.guardLeave(isPlaying)`, solo en el navegador, cancela `beforeunload` mientras `isPlaying()`
sea `true` (alguna sesión en `entering` o `world`), y el navegador pregunta con su propio diálogo
antes de cerrar o recargar la pestaña. Electron no lo define: en su ventana, cancelar
`beforeunload` impediría cerrar sin ningún aviso. Los recursos (`assetsBaseUrl`,
`/assets/`) los sirve el Caddy con un service worker delante desde el sprint 37:
`assets-web.md`.

## Destinos permitidos (`endpointPolicy`)

El renderer no puede abrir sockets a cualquier sitio. Se compara con `endpointKey`.

- `role: "login"`: solo los `--login-endpoint` configurados (por defecto `127.0.0.1:1135`).
- `role: "game"`: un `--game-endpoint` configurado, o el `host:port` anunciado en la **última**
  línea `AYK<ip>:<puerto>;<ticket>` recibida por el enlace de login de **esa misma sesión** en los
  120 s anteriores (regex `^AYK([^:;|]+):(\d{1,5});`, puerto de 1 a 65535;
  `01-login/.../login/packet/ServerSelected.java:74-79`). El reloj es el `Clock` inyectado.
- Cualquier otro: `open` contesta `forbidden` sin tocar el backend. En modo `--replay` no hay
  política (`createOpenPolicy()`; no hay red).

## IPC

### Canales (`IPC` en `shared/ipc.ts`)

| Constante | Canal | Tipo | Argumentos | Respuesta |
|---|---|---|---|---|
| `netOpen` | `dc:net:open` | invoke | `sessionId, endpoint` | `OpenResult` |
| `netSend` | `dc:net:send` | send | `sessionId, line` | (ninguna) |
| `netClose` | `dc:net:close` | send | `sessionId` | (ninguna) |
| `netEvents` | `dc:net:events` | main → renderer | `NetEvent[]` | (ninguna) |
| `storeGet` | `dc:store:get` | invoke | `key` | `StoreGetResult` |
| `storeSet` | `dc:store:set` | invoke | `key, value` | `StoreSetResult` |
| `secretsGet` | `dc:secrets:get` | invoke | `profileKey` | `SecretsGetResult` |
| `secretsSet` | `dc:secrets:set` | invoke | `profileKey, secret` | `SecretsSetResult` |
| `secretsDelete` | `dc:secrets:delete` | invoke | `profileKey` | `SecretsDeleteResult` |
| `windowSetTitle` | `dc:window:setTitle` | send | `title` | (ninguna) |
| `windowFlashFrame` | `dc:window:flashFrame` | send | `on` | (ninguna) |
| `updatesStatus` | `dc:updates:status` | invoke | (ninguno) | `UpdatesStatusResult` |
| `updatesEvent` | `dc:updates:event` | main → renderer | `UpdateStatus` | (ninguna) |
| `updatesRestartNow` | `dc:updates:restartNow` | send | `confirmedSessions?` (entero >= 0) | (ninguna) |
| `updatesLater` | `dc:updates:later` | send | (ninguno) | (ninguna) |
| `updatesOpenDownload` | `dc:updates:openDownload` | send | (ninguno) | (ninguna) |
| `assetsStatus` | `dc:assets:status` | invoke | (ninguna) | `AssetsStatusResult` |
| `assetsStart` | `dc:assets:start` | invoke | (ninguna) | `AssetsVoidResult` |
| `assetsPause` | `dc:assets:pause` | send | (ninguna) | (ninguna) |
| `assetsRetry` | `dc:assets:retry` | send | (ninguna) | (ninguna) |
| `assetsApply` | `dc:assets:apply` | invoke | (ninguna) | `AssetsApplyResult` |
| `assetsProgress` | `dc:assets:progress` | main → renderer | `AssetStatus` | (ninguna) |
| `importHeroesFlashPreview` | `dc:import:heroesFlashPreview` | invoke | (ninguna) | `ImportHeroesFlashPreviewResult` (abre el selector de carpeta; no escribe) |
| `importHeroesFlashApply` | `dc:import:heroesFlashApply` | invoke | `"replace" \| "merge"` | `ImportHeroesFlashApplyResult` (escribe en `store` lo previsualizado) |

`DcBridge.version` (de `package.json`), `assetsBaseUrl` (`ASSETS_BASE_URL`) y
`window.isFocused()` (`document.hasFocus()`) se resuelven en el preload, sin IPC.

### `dc:net:*` en el `main` (`SessionHost`)

- `dc:net:open`: remitente distinto de la ventana → `{ ok:false, code:"forbidden" }`; argumentos
  inválidos → `invalid`; política → `forbidden`; si no, `backend.open(sessionId, copia)` con una
  copia `{ host, port, role }` del endpoint, y su rechazo se traduce a `{ ok:false, code }`
  (`TransportOpenError.code`; cualquier otro error, `refused`). Nunca lanza al renderer.
- `dc:net:send` y `dc:net:close`: mismas comprobaciones; lo inválido se ignora y se registra sin
  contenido.
- Eventos del backend: una cola única de `NetEvent`, enviada con un solo
  `send(IPC.netEvents, lote)` en la siguiente microtarea. Las líneas consecutivas de la misma
  sesión se agrupan en un `{ type:"lines" }` sin alterar el orden relativo con los estados (S9).
  Antes de encolar una línea de un enlace de login, `policy.observe(sessionId, role, line)`.
- El objeto de destino se llama `NetEventTarget` (no `EventTarget`, que choca con el global del
  DOM).

### Preload y `ElectronTransport`

- El preload solo importa `electron` y `../shared/ipc`; `shared/ipc.ts` solo importa la subruta
  pura `@dc/game-core/transport`. `ipcRenderer` nunca se expone.
- `net.send` lanza `RangeError` síncrono si `!isValidSessionId(sid)` o `!isValidLine(line)`;
  `net.close` con un `sessionId` inválido no hace nada. `net.open` valida igual y rechaza con
  `invalid` sin IPC.
- Un único `ipcRenderer.on(IPC.netEvents)` reparte a los oyentes de `onLine` y `onStatus` en el
  orden del lote (S10). `createElectronTransport` hace una sola suscripción al puente y reparte a
  sus propios oyentes.

### Errores a través del puente

`contextBridge` copia los valores: las clases y las propiedades propias de un `Error` se pierden
y solo queda `message`. Por eso:

1. Por IPC viaja `{ ok:false, code }`, nunca un `Error`.
2. El preload rechaza con un `Error` cuyo `message` es el código (por ejemplo
   `new TransportOpenError(code)`, que ya cumple `message === code`).
3. `createElectronTransport` convierte el rechazo de `net.open` en `TransportOpenError(message)`
   si `isTransportOpenErrorCode(message)`; si no, en `TransportOpenError("refused")`.
4. `store` y `secrets` rechazan con `Error(code)` (`StoreErrorCode`, `SecretsErrorCode`).

### `store`, `secrets` y `window`

- Todo `invoke` contesta `{ ok:true, ... } | { ok:false, code }`. Códigos comunes:
  `forbidden` (remitente) e `invalid` (tipo de argumento). `store`: `invalidKey` (fuera de
  `STORE_KEYS`), `tooLarge` (más de `MAX_STORE_VALUE_BYTES` en UTF-8), `notSerializable`,
  `corrupt`. `secrets`: `invalidKey` (no cumple `PROFILE_KEY_RE`), `tooLong` (más de
  `MAX_SECRET_LENGTH`), `unavailable` (`safeStorage` sin cifrado). No hay código propio de E/S: un fallo de
  escritura en disco se contesta `corrupt` en `store` y `unavailable` en `secrets` (informe del
  sprint 03; un código `ioError` queda en `docs/backlog.md`).
- `store.get` y `secrets.get` de algo que no existe: `{ ok:true, value: undefined }`.
- Los secretos nunca viajan por `dc:net:*` ni se registran; el `main` no los descifra salvo en
  `dc:secrets:get`.
- `window.setTitle` recorta a `MAX_TITLE_LENGTH` y quita caracteres de control en el `main`.

### `assets` (sprint 31, T3)

Descarga diferencial de recursos (`apps/desktop/src/main/assets/Downloader.ts`, reglas en el sprint 31).
`window.dc.assets` es opcional en el tipo `DcBridge`, pero el preload siempre lo expone; en desarrollo
(`assets-out/` o `--assets`) el `main` responde un estado fijo `ready` con `installedVersion: "dev"`.

- `status()` devuelve `AssetStatus`: `state` (`idle | checking | downloading | paused | verifying |
  ready | offline | appTooOld | incompatible | noSpace | error`), `installedVersion`, `targetVersion`,
  `pendingApply`, `progress` (`doneFiles`, `totalFiles`, `doneBytes`, `totalBytes`, `currentPath`),
  `errorPath`, `detail` (`network`, `manifestSha1`, `manifestVersion`, `manifestInvalid`,
  `channelInvalid`, `download`, `noBaseUrl`, `unexpected`) y `minApp`.
- `onProgress(cb)` recibe el `AssetStatus` completo en cada cambio de estado y, descargando, como
  mucho cada 250 ms. Devuelve la función de baja.
- `start()` vuelve en cuanto la descarga arranca (el avance llega por `onProgress`); `pause()` cancela
  las peticiones y deja los `.part`; `retry()` equivale a `start()` tras un error, y `start()` también
  reanuda una pausa. `pause` y `retry` son `send` y no contestan.
- `apply()` activa una versión nueva ya descargada (`pendingApply: true`). Rechaza con `busy` si hay
  sesiones conectadas, `nothingPending` si no hay nada y `failed` si la activación falla. Una versión
  nueva se descarga con la app abierta pero no se activa sola: se aplica con `apply()` o al
  arrancar (`applyPendingAtBoot`, antes de abrir la ventana). La primera instalación se activa sola.
- El `main` arranca la comprobación al abrir la ventana. Sin versión instalada y sin red, `state` es
  `error` con `detail: "network"`; con versión instalada, `offline`.
- Se rechazan con `invalid` los argumentos de más y con `forbidden` el remitente que no es la ventana.
- Base de distribución: `--update-base-url=<url>` o `baseUrl` de `resources/dc-release.json` (https, o
  http hacia `127.0.0.1` o `localhost`). Un paquete normal rechaza `--update-base-url` (sale con
  código 2); solo lo aceptan los paquetes de e2e (`release-build.mjs --e2e`) y la app sin empaquetar.

### `dc:updates:*` (sprint 31, T5)

`window.dc.updates` (opcional en `DcBridge`) = `status()`, `onStatus(cb)`, `restartNow(confirmedSessions?)`, `later()`, `openDownload()`.
`UpdateStatus` = `{ state, mode, version, progress, sessionsConnected, dismissed, errorCode }`; `mode` = `auto | notify | disabled`
(política en `main/updates/updatePolicy.ts`, tabla del sprint 31); `state` = `idle | checking | downloading | ready | available | error | disabled`.
Comprueba a los 30 s del arranque y cada 6 h. Solo el remitente de la ventana es válido (`forbidden` en `status`, silencio en los `send`).
`restartNow` actúa solo en `auto` con `state: "ready"`; `openDownload` solo en `notify`, y abre la URL de `downloads.json` únicamente si
queda dentro de `<base>/app/` y es `https://` (o `http://` a `127.0.0.1`/`localhost`); en tests (`NODE_ENV=test`) se registra en el log.
`--update-base-url=<url>` sustituye la base de `dc-release.json` y fija el feed con `setFeedURL`. `sessionsConnected` sale de
`SessionHost.activeSessions()`. La confirmación con sesiones conectadas la pide el renderer (`Dialog`, T7) y la exige
también el `main`: con N sesiones, `restartNow(c)` solo reinicia si `c >= N` (revisión final del sprint 31); si no, reemite
el estado con la cifra nueva. Los `send` con argumentos de forma incorrecta se ignoran y `status` con argumentos da `invalid`.

## Protocolo `dca://` (assets)

Sprint 12, T7 (`assetsPath.ts`); desde el sprint 31, T2, lo sirve `apps/desktop/src/main/assets/AssetServer.ts`. No es IPC: el renderer pide los
assets con `fetch` y `Assets.load` de Pixi a `window.dc.assetsBaseUrl` (`"dca://assets/"`).

- El `main` registra `dca` como esquema privilegiado **antes** de `app.whenReady()` (`standard`,
  `secure`, `supportFetchAPI`, `corsEnabled`, `stream`) y lo sirve con `protocol.handle` y
  `net.fetch(pathToFileURL(...))`.
- Origen: `--assets <dir>` o, sin empaquetar, `assets-out/` del repositorio (modo `dev`, se sirve
  tal cual). Empaquetada, almacén por contenido (modo `store`): `files[ruta]` del manifiesto de
  `userData/assets/current.json` -> `objects/<aa>/<sha1>`, con la ruta exacta (sensible a
  mayúsculas). Sin versión instalada responde 503; ruta fuera de `files`, 404. Sprint 31 retira la
  raíz empaquetada `resources/assets`. El `Range` se reenvía (la música del sprint 30 lo necesita).
- `parseAssetKey(url)` (clave de `files`) y `resolveAssetPath(root, url)` (modo `dev`) solo aceptan `dca://assets/<ruta>` dentro de la raíz: otro host,
  usuario o puerto, `..` (también codificado), barras invertidas, `:` y NUL dan 404, igual que un
  fichero que no existe.
- Respuesta con `Access-Control-Allow-Origin: *` (la página es otro origen y WebGL rechaza imágenes
  sin CORS) y `Content-Type` por extensión, más `X-Content-Type-Options: nosniff` y
  `Content-Security-Policy: default-src 'none'; sandbox` (un SVG o JSON abierto como documento no
  ejecuta nada; para `<img>`, texturas y `fetch` no cuenta).
- CSP del renderer: `worker-src 'self' blob:` (Pixi decodifica las imágenes en un worker `blob:`; sin
  él la carga se cuelga sin error) y `connect-src 'self' dca:`; sin `unsafe-eval` (`@dc/world`
  importa `pixi.js/unsafe-eval`).

## Ciclo de vida

- Recargar el renderer (`did-start-navigation`), su caída (`render-process-gone`), la destrucción
  de su `webContents` y `before-quit` llaman a `closeAll()`: se cierran todos los enlaces vivos
  (S8). Sin eso el servidor seguiría viendo la cuenta conectada y el siguiente login recibiría
  `AlEd`. Los `closed` de `closeAll()` pueden no llegar a un renderer que se está recargando: el
  renderer nuevo arranca sin enlaces y todos los `sessionId` libres.
- Con la ventana cerrada, `app.quit()`.

## Seguridad

- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`; un único puente
  (`window.dc`) con la superficie exacta de C2.
- Doble validación: en el preload (para fallar pronto y síncrono) y en el `main` (la que cuenta).
- Remitente comprobado en cada canal (`event.senderId === target.id`; el adaptador de Electron
  comprueba además que el `senderFrame` es el marco principal).
- El `main` nunca evalúa contenido, solo lee `AYK` con una regex anclada.
- Sin logs de líneas ni de secretos (S11).
- Sprint 31 (revisión final): la ventana no navega (`will-navigate` y `will-redirect` se cancelan)
  ni abre ventanas (`setWindowOpenHandler` deniega); `main/hardening.ts`.
- DevTools remotas: un paquete normal quita `--remote-debugging-*` de la línea de órdenes de
  Chromium y, si se pasaron, sale con código 2 (darían el puente entero, también los secretos
  descifrados, a cualquier proceso local). Solo los admiten la app sin empaquetar y los paquetes
  de e2e (`release-build.mjs --e2e` fija `dcE2E: true` en el `package.json` de `app.asar`).
- Fusible `GrantFileProtocolExtraPrivileges`: sigue activado porque el renderer se carga con
  `loadFile` (módulos ES desde `file://`); desactivarlo exige servir el renderer por un esquema
  propio (backlog). Con la navegación bloqueada no entra contenido ajeno en `file://`.
- `userData` se llama `Demonis` desde el sprint 31 (`productName`); antes, `pnpm dev` usaba
  `<appData>/@dc/desktop`. Al arrancar sin `--dc-user-data`, `main/userDataMigration.ts` copia
  `store.json` y `secrets.json` de la carpeta antigua si el destino no tiene ninguno de los dos
  (sin pisar ni borrar el origen). Las contraseñas cifradas con `safeStorage` pueden no
  descifrarse con el nombre nuevo (la clave del llavero va por nombre de app): `secrets.get`
  devuelve `undefined` y se vuelven a pedir.

## Empaquetado (aviso para T5 y sprint 31, T1)

`electron-vite` 5 externaliza por defecto (`build.externalizeDeps: true`) todo lo que está en
`dependencies` del `package.json` de `@dc/desktop` en `main` y `preload`. Un paquete del
workspace externalizado no carga (sus `exports` apuntan a `.ts`) y el preload con sandbox no
puede hacer `require` de nada salvo `electron`. Por eso los paquetes `@dc/*` van en
`devDependencies` de `@dc/desktop` (se empaquetan dentro del bundle).

Sprint 31, T1: `electron-builder` (`apps/desktop/electron-builder.yml`) empaqueta `out/**` y
`package.json` en `app.asar`; `electron-updater` es el único `dependencies` de `@dc/desktop` (el
`main` lo externaliza y electron-builder lo copia con sus dependencias). `pixi.js`, `react` y
`react-dom` van en `devDependencies` porque solo los usa el renderer, que Vite empaqueta. Los
fusibles de Electron se fijan en `scripts/afterPack.cjs`: sin `RunAsNode`, sin
`NODE_OPTIONS` ni `--inspect`, con validación de integridad del asar (Windows y macOS) y
`OnlyLoadAppFromAsar`. `requestSingleInstanceLock()` va tras fijar `userData`, de modo que
`--dc-user-data` da una instancia por directorio. El menú de aplicación solo existe en macOS
(`appMenuTemplate`).
