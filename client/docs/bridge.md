# Transporte y puente del renderer

Fijado en el sprint 03 (T1) y llevado al navegador en el sprint 36. Describe la semántica del transporte de líneas (C1), que implementan `NodeTcpTransport` (Node, para `tools/bot` y las herramientas) y `WebSocketTransport` (el cliente web), y el puente del renderer (C2, `DcBridge`) que monta `apps/web`. Los tipos están en el código; este documento manda sobre el comportamiento.

Hasta el sprint 43 había además un puente de Electron (`window.dc` por IPC entre `main`, `preload` y el renderer). Se retiró con Electron y sus reglas de IPC ya no aplican. Su historia está en `sprints/sprint-03-transporte-electron.md` y en `sprints/sprint-43-publicacion-web.md`.

| Pieza | Fichero |
|---|---|
| C1 + ampliación (constantes, `TransportOpenError`, validadores, `endpointKey`) | `packages/game-core/src/transport.ts` (subruta pura `@dc/game-core/transport`) |
| Reloj (`Clock`, `systemClock`, `createFakeClock`) | `packages/game-core/src/clock.ts` |
| Cola antiflood | `packages/game-core/src/transport/connectQueue.ts` |
| Réplica C9 | `packages/game-core/src/transport/replay.ts` |
| TCP de Node | `packages/net-node/src/nodeTcpTransport.ts` (`@dc/net-node`) |
| WebSocket del navegador (sprint 36) | `packages/net-web/src/webSocketTransport.ts` y `routes.ts` (`@dc/net-web`) |
| `DcBridge` (C2): tipos, lista blanca y límites | `apps/web/src/contract/api.ts`, `apps/web/src/contract/limits.ts` |
| `DcBridge` del navegador (sprint 36) | `apps/web/src/bridge.ts`, `store.ts`, `windowApi.ts` |
| Transporte que usa el renderer | `apps/web/src/renderer/net/bridgeTransport.ts` |

## Vista general

```
renderer (navegador, sin Node)                                    servidor de Pippop
Session h1..h8 (game-core)
  └─ bridgeTransport ── window.dc.net ──► WebSocketTransport ══ WebSocket ══► pasarela ─► login :1135 · game :15555
```

El transporte no parsea paquetes: entrega líneas al renderer, que las parsea con `protocol`.
`tools/bot` usa `NodeTcpTransport` directamente, sin navegador. En el cliente web no hay política de
destinos: `createGatewayRoutes` solo lleva el rol `login` a `<base>/login` y el rol `game` a
`<base>/game`, y la URL base sale siempre de la configuración del despliegue (`PIPPOP_GATEWAY`).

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

Aplica a `NodeTcpTransport` y a `WebSocketTransport`. `ReplayTransport`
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
| S8 | `close(sid)`: en cola, se quita de la cola, se emite `closed` (detalle `cancelled`) y `open` rechaza con `closed`; conectando, se destruye el socket, se emite `closed` (detalle `local`) y `open` rechaza con `closed`; abierto, se destruye el socket y se emite `closed` (detalle `local`). En todos los casos `closed` se emite **antes de que `close` devuelva** (el rechazo de `open` llega después, como microtarea). Sin enlace, no hace nada. Después de `closed` no llega ninguna línea ni estado más de ese socket (número de generación por enlace). Excepción: con el puente de Electron (retirado en el sprint 43), `close` viajaba por IPC y el `closed` llegaba después de que `close` devuelva, en orden con los demás eventos de la sesión (S9), y antes de él pueden llegar líneas que ya venían de camino; ningún consumidor debe suponerlo síncrono (la sesión del sprint 04 no lo hace). |
| S9 | Por `sessionId`, líneas y estados llegan en el orden en que se producen. El `closed` de un enlace llega antes que el `connecting` del siguiente enlace de esa sesión. |
| S10 | Una excepción en un oyente se captura y se registra con `console.error` sin el contenido de la línea; los demás oyentes siguen recibiendo. Los oyentes se recorren sobre una copia del array (darse de baja durante la entrega no rompe la iteración). Vale también para `bridgeTransport`. |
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
- Con docker, todas las conexiones del PC llegan desde la IP de la pasarela: Flash, proxy y bot suman juntos, y el navegador entra por la pasarela. La cola es por proceso; varios procesos no se coordinan.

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
no lo cambia) y **16384** en el game (`GameServer.java:55`). `MAX_LINE_LENGTH` es el límite del transporte: una línea válida puede superar el del servidor si lleva caracteres no ASCII. Las
intenciones que envían texto libre (chat, sprint 23) acotan su longitud.

## `WebSocketTransport` (navegador, sprint 36)

Misma semántica S1 a S12 que `NodeTcpTransport`, sobre la pasarela del sprint 35
(`adr/0002-pasarela-websocket.md`). Tests en `packages/net-web/test/` con una pasarela falsa.

- **Destinos (T4).** `createGatewayRoutes({ base })` traduce cada `Endpoint` a una URL: rol
  `login` a `<base>/login` y rol `game` a `<base>/game`, sea cual sea el `host:port` del `AYK`;
  `byEndpoint` puede fijar otra ruta para un `host:port` concreto. Un destino que la tabla no
  admite rechaza con `forbidden` sin abrir nada; es el equivalente en el navegador de una política de destinos: la URL nunca sale de la configuración.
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
- **Cola antiflood (S3)** por `endpointKey`: el game banea 16 conexiones por
  segundo por IP real. **Héroes (T5):** un WebSocket por héroe y el mismo `MAX_SESSIONS`.
- `stats().bytesIn` y `bytesOut` cuentan el UTF-8 de los mensajes, sin los terminadores.

En el navegador, `DcBridge` (`apps/web/src/bridge.ts`) envuelve este transporte: `net` es un `WebSocketTransport` (el renderer lo envuelve con `bridgeTransport`), `store` va a `localStorage` con el prefijo `pippop:` y las reglas de `store` de abajo, `window` cambia el título de la pestaña y lo alterna con `(!) ` mientras no tiene el foco, y `secrets` no guarda nada (`set` rechaza `unavailable`; `decisions.md`, sprint 36). No hay `assets`, `updates` ni `importer`: el renderer oculta lo que los usa. Los recursos se piden por HTTP (`assets-web.md`). Ampliación del sprint 39: `window.guardLeave(isPlaying)` cancela `beforeunload` mientras `isPlaying()` sea `true` (alguna sesión en `entering` o `world`), y el navegador pregunta con su propio diálogo antes de cerrar o recargar la pestaña. La pantalla de login no pregunta.

## Puente del navegador (`DcBridge`)

Lo que el renderer pide a su entorno. Los tipos están en `apps/web/src/contract/api.ts` (C2) y los
límites y la lista blanca en `apps/web/src/contract/limits.ts`.

- Todo rechazo que cruza el puente llega al renderer como `Error` cuyo `message` es el código (por
  ejemplo `invalidKey` o `tooLarge`). `net.open` rechaza con un código de `TransportOpenErrorCode`, y
  `bridgeTransport` lo vuelve a convertir en `TransportOpenError`.
- `net.send` lanza `RangeError` síncrono si `!isValidSessionId(sid)` o `!isValidLine(line)`;
  `net.close` con un `sessionId` inválido no hace nada. `net.open` valida igual y rechaza con
  `invalid` sin abrir nada.

### `store`

- Solo claves de `STORE_KEYS` (lista blanca). Cualquier otra se rechaza con `invalidKey`.
- Cada valor cabe en `MAX_STORE_VALUE_BYTES` (1 MiB en UTF-8); si no, `tooLarge`. Un valor que no se
  puede serializar, `notSerializable`.
- Se guarda en `localStorage` con el prefijo `STORE_PREFIX` (`pippop:`). Los fallos de lectura y de
  escritura usan `corrupt`; no hay código de E/S propio (`backlog.md`).
- `store.get` de una clave que no existe devuelve `undefined`.

### `secrets`

El navegador no tiene almacén cifrado, así que no se guarda ninguna contraseña. `set` rechaza
`unavailable` (Héroes lo enseña con «Este equipo no permite recordar contraseñas») y el formulario de
login deja que la recuerde el gestor del navegador (`decisions.md`, sprint 36).

### `window`

- `setTitle` recorta a `MAX_TITLE_LENGTH` (200 caracteres) y quita los caracteres de control.
- Sin foco, el título alterna con `FLASH_PREFIX` (`(!) `) hasta que la pestaña recupera el foco.
- `guardLeave` se describe en la sección del transporte del navegador (sprint 39).

### Telemetría

`TelemetryApi` (sprint 41) recibe `report`, `breadcrumb` y `setContext`. Al ocultarse la página
(`pagehide`) se manda el lote pendiente con `sendBeacon` (`apps/web/src/telemetry/install.ts`).

## Ciclo de vida

- Recargar o cerrar la pestaña cierra los WebSocket de la página anterior. El renderer nuevo arranca
  sin enlaces y todos los `sessionId` están libres.
- Un `Session` no abre un enlace nuevo mientras el anterior de la misma sesión esté vivo (S1).

## Assets

Los assets no pasan por el puente. El navegador los pide por HTTP al origen de `assetsBaseUrl`, con
el service worker delante desde el sprint 37 (`assets-web.md`).

## Seguridad

- Sin Node ni IPC en el renderer: lo único que el código de la página ve del entorno es `window.dc`,
  con la superficie exacta de C2.
- La Content-Security-Policy la genera el build (`apps/web/vite/csp.ts`, en `index.html` por
  `%PIPPOP_CSP%`): sin `unsafe-eval` ni `unsafe-inline` en producción, `connect-src` limitado a la
  pasarela y al origen de los assets, y `worker-src 'self' blob:` para los workers de Pixi.
- El cliente no guarda contraseñas (`secrets`) y no registra el contenido de las líneas (S11).
