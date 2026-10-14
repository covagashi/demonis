# Sprint 04: login, selección de personaje y entrada al mundo (núcleo de sesión y e2e)

| Campo | Valor |
|---|---|
| Ejecutor principal | DEVIN (reducers, máquina de fases, intenciones y bot con spec cerrada y checks por comando; nada visual: las pantallas son del sprint 15) |
| Revisión | OPUS revisa al final T1 y T2 (máquina de fases y respuestas automáticas), porque de ellas dependen las pantallas del 15 y el lanzador de Héroes del 19; T3 y T4 pasan directas con sus checks en verde |
| Depende de | Sprints 00, 01, 02 y 03 con informe `HECHO` |
| Carril | A |
| Acerca al modo Héroes | **Sí**: la sesión es un objeto independiente por `sessionId` sobre un transporte compartido, y el e2e mete dos cuentas a la vez en el mundo con la cola antiflood |

## Objetivo

Al terminar, `@dc/game-core` tiene la sesión de C4 funcionando desde el login hasta el mundo:
`createSession`, un `reduce` puro con la máquina de fases (`idle` → `login` → `queue` →
`serverPick` → `charPick` → `entering` → `world`, y `closed`), reducers básicos de cuenta,
personaje y mapa, un módulo de respuestas automáticas (lo que el cliente contesta solo: versión,
credenciales, `Ax`, `AT`, `AV`/`Ag`/`AL`, `GC1`, `GI`, `rpong`) y las intenciones de esta fase. El
bot usa esa sesión para entrar al mundo, tiene `resetCharacter()` con comandos admin y un comando
`setup` que prepara los personajes de las cuentas de test. Se comprueba con tests de reducer sobre
los goldens del sprint 01, un escenario grabado reproducido con `ReplayTransport` y
`pnpm test:e2e -- sprint04`, que mete a `dctest1` y `dctest2` a la vez en el mundo.

## Contexto mínimo

### Lo que ya existe (sprints 02 y 03)

- `@dc/protocol`: `parseServer(line, { fighting })`, `out.*` y los kinds de la tabla siguiente;
  `FixtureRecord`, `parseRecord`, `serializeRecord`, `anonymizeRecord`, `lintRecord` (C9).
- `@dc/game-core`: `Transport`, `SessionId`, `Endpoint`, `LinkStatus`, `TransportOpenError`
  (`transport.ts`); `Clock`, `systemClock`, `createFakeClock` con `runUntilIdle()` (`clock.ts`);
  `createReplayTransport(records, { clock, speed, gate })` con `sent` (`transport/replay.ts`).
- `@dc/net-node`: `createNodeTcpTransport()` con cola antiflood compartida (750 ms por `host:port`).
- `tools/bot`: `createBotHarness`, `createRecordingTransport` con `log`, `waitForPacket`,
  `waitForLine`, `waitForStatus`, `rawLogin` (flujo de referencia), `createJsonlSink` y la CLI
  `pnpm bot` con `login` y `replay`. Contraseña: `--password`, `DC_TEST_PASSWORD` o `dctest`.
- Semántica del transporte (`docs/ipc.md`): un enlace por sesión; `close` emite `closed` (detalle
  `local`) antes de devolver; nada llega de un socket después de su `closed`; la política XML ya
  viene descartada.

### Paquetes que consume la sesión (kinds y campos del sprint 02)

| Kind | Línea de ejemplo | Campos que usa este sprint | Fuente Java |
|---|---|---|---|
| `login.hello` | `HCabcdefghijklmnopqrstuvwxyzabcdef` | `key` | `01-login/.../login/LoginClient.java:39` |
| `login.queue` | `Af0\|0\|0\|1\|-1` (login), `Af1\|1\|1\|1\|2` (game) | `position` | `01-login/.../login/packet/AccountQueue.java:130`; `02-game/src/common/SocketManager.java:120-122` |
| `account.nickname` | `AdDctest1` | `nickname` | `AccountQueue.java:131` |
| `account.community` | `Ac0` | `id` | `AccountQueue.java:132` |
| `login.servers` | `AH2;1;110;1` | `servers: {id, state, completion, canLog}[]` | `01-login/.../login/object/Server.java:40-45` |
| `login.ok` | `AlK1` | `isGm` | `AccountQueue.java:134` |
| `account.secretQuestion` | `AQDELETE?` | `question` | `AccountQueue.java:137` |
| `login.error` | `AlEf`, `AlEd`, `AlEr`, `AlEs`, `AlEb`, `AlEk0\|2\|15`, `AlEv1.43.7` | `code`, `version?`, `ban?` | `AccountQueue.java:46,72,93,97,104,115,122`; `Version.java:16`; `ChooseNickName.java:19,31,37` |
| `login.serverCharacters` | `AxK86400000\|2,1` | `subscriptionMs`, `servers: {id, characters}[]` | `01-login/.../login/packet/ServerList.java:11-28` |
| `login.serverError` | `AXEd`, `AXEf2\|` | `code`, `servers` | `01-login/.../login/packet/ServerSelected.java:32,39,45` |
| `login.gameServer` | `AYK127.0.0.1:15555;17` | `host`, `port`, `ticket` | `ServerSelected.java:74-79` |
| `game.hello` | `HG` | | `02-game/src/game/GameClient.java:132` |
| `account.ticketAccepted` | `ATK0` | `encrypted` | `GameClient.java:2155-2161` |
| `account.ticketRejected` | `ATE` | | `SocketManager.java:124-127` |
| `char.list` | `ALK86400000\|1\|38;Dcuno;1;80;-1;-1;-1;,,,,;0;2;0` | `subscriptionMs`, `characters: {id, name, level, gfx, colors, accessories, merchant, serverId, dead, deathCount}[]` | `SocketManager.java:151-163`; `client/Player.java:2336-2366` |
| `char.created` | `AAK` | | `SocketManager.java:175-178` |
| `char.createError` | `AAEa` | `code` (`a` nombre en uso o inválido, `f` cinco personajes, `F` fallo) | `SocketManager.java:165-189` |
| `char.deleteError` | `ADE` | | `SocketManager.java:180-183` |
| `char.selected` | `ASK\|38\|Dcuno\|1\|8\|0\|80\|-1\|-1\|-1\|` | `id, name, level, classId, sex, gfx, colors, items` | `SocketManager.java:257-279` |
| `char.selectError` | `ASE` | | `SocketManager.java:191-195` |
| `map.data` | `GDM\|10298\|0802221745\|3a045c...` | `mapId`, `date`, `key` | `SocketManager.java:332-336` |
| `map.loaded` | `GDK` | | `SocketManager.java:351-355` |
| `basic.rping` | `rping123` | `payload` | `game/GameHandler.java:129-139` (comentado; defensivo) |
| `basic.console` | `BAT0\|0\|\|Le joueur Dcdos a ete teleporte.` | `level`, `text` | `command/administration/AdminUser.java:81-96` |

Emisores (sprint 02): `out.login.version(v = "1.43.7e", lang = "es")` → `1.43.7e|es`;
`out.login.credentials(user, pass, key)` → `<user>\n#1<cifrado>`; `out.login.queuePosition()` → `Af`;
`out.login.serverList()` → `Ax`; `out.login.selectServer(id)` → `AX<id>`; `out.game.ticket(id)` →
`AT<id>`; `out.game.regionalVersion()` → `AV`; `out.game.language(lang)` → `Ag<lang>`;
`out.game.characterList()` → `AL`; `out.game.createCharacter({ name, classId, sex, colors })` →
`AA<nombre>|<clase>|<sexo>|<c1>|<c2>|<c3>` (decimal); `out.game.selectCharacter(id)` → `AS<id>`;
`out.game.gameCreate()` → `GC1`; `out.game.extraInfo()` → `GI`; `out.basic.rpong(p)` → `rpong<p>`;
`out.basic.adminCommand(cmd)` → `BA<cmd>`.

**Ampliación de C3:** `out.login.nickname(nickname: string): string` devuelve el apodo en bruto, sin
prefijo (`01-login/.../login/packet/ChooseNickName.java:18-39`; AS2 `Account.as:71-74`); lanza
`RangeError` si está vacío o contiene `|`, `\n`, `\r` o `\0`. Test `emits nickname raw`.

### Orden real del servidor (por qué la máquina es así)

- Login, tras `Af` en estado `SERVER`: `Af0|0|0|1|-1`, `Ad<apodo>`, `Ac0`, `AH…`, `AlK<0|1>`, `AQ<pregunta>`
  (`AccountQueue.java:128-138`). `AH` llega **antes** que `AlK`. Sin apodo: `AlEr` y espera el apodo
  en bruto (`AccountQueue.java:120-125`). Cada cambio de estado de un servidor reenvía `AH` a todos
  (`Server.java:71-74`).
- `AlEd`: la cuenta tiene un personaje conectado en un game; el login lo expulsa (`WK`) y cierra
  (`AccountQueue.java:36-75`; también al elegir servidor, `ServerSelected.java:60-68`). Reintentar
  una vez pasados 2 s funciona.
- El login **no cierra** tras `AYK` (`ServerSelected.java:70-82`): lo cierra el cliente.
- Game: `AT<ticket>` → `ATK0` (`GameClient.java:2132-2168`); `AL` → `ALK…`, salvo que un personaje
  siga en pelea: entonces responde directamente con la ráfaga de `OnJoinGame` (`Rx`, `ASK|…`, …)
  sin `ALK` (`GameClient.java:2090-2102`).
- `AS<id>` → `OnJoinGame`: `Rx…`, `ASK|…` y muchos paquetes más (`Player.java:2373-2580`); `ASE` si
  el id no es de la cuenta. Con `mode.heroic=true` y personaje muerto responde `BN`
  (`GameClient.java:2115-2130`; en el docker local `mode.heroic = false`, `02-game/config.properties:59`).
- `GC1` → `GCK|1|<nombre>`, `As…`, `OrA…`, `GDM|<mapa>|<fecha>|<clave>`, `fC<n>` (`Player.java:2585-2616`).
  Si hay una acción de fin de pelea pendiente, en vez de `GDM` el servidor ejecuta un `GI` interno.
- `GI` → entidades del mapa (`GM…`, `GDF…`) y `GDK` (`GameClient.java:7252-7296`). Un segundo `GI`
  para el mismo mapa en menos de 800 ms se ignora (`GameClient.java:6340-6366`): **un `GI` por `GDM`**.
  Con pelea en curso, `GI` manda los luchadores y `GDK` y reengancha la pelea.
- `ASK` también llega **en el mundo** cuando el servidor devuelve la interfaz al maestro tras un
  turno de un esclavo en modo una ventana (`fight/Fight.java:1983-2008`): ahí no se manda `GC1`.
- Teletransporte admin a **otro** mapa: `GA2`, `GM|-…` y un `GDM` nuevo; al **mismo** mapa solo
  borra y vuelve a añadir el actor, sin `GDM` (`client/Player.java:4176-4204`).

### Ampliaciones de C4 de este sprint

```ts
// packages/game-core/src/state/types.ts
export interface ServerEntry { id: number; state: number; completion: number; canLog: boolean }
export type CharacterSummary = PacketOf<"char.list">["characters"][number];
export interface LoginErrorInfo { code: string; version?: string; ban?: { days: number; hours: number; minutes: number } }
export interface AccountState {
  name: string;                                   // cuenta tal como se escribió
  language: "es" | "fr" | "en";
  nickname: string | null;                        // Ad
  community: number | null;                       // Ac
  isGm: boolean;                                  // AlK
  secretQuestion: string | null;                  // AQ
  queuePosition: number | null;                   // Af del login
  needsNickname: boolean;                         // AlEr / AlEs
  servers: readonly ServerEntry[];                // AH
  serverCharacters: readonly { id: number; characters: number }[];  // AxK
  subscriptionMs: number | null;
  selectedServerId: number | null;
  gameEndpoint: { host: string; port: number } | null;   // AYK
  ticket: string | null;                          // AYK (id de cuenta; no es secreto)
  characters: readonly CharacterSummary[] | null; // ALK; null = aún no llegó
  autoSelect: { serverId: number | null; characterId: number | null };
  lastError: LoginErrorInfo | null;
  serverError: { code: string; servers: readonly number[] } | null;
  lastCreateError: string | null;
  lastDeleteError: boolean;
  lastSelectError: boolean;
}
export interface CharacterState {
  id: number; name: string; level: number; classId: number; sex: number; gfx: number;
  colors: readonly [number, number, number];
  itemsWire: readonly ItemWire[];                 // campo 10 de ASK sin interpretar (el sprint 21 crea InventoryState)
}
export interface MapState { id: number; date: string; keyHex: string; loaded: boolean }  // el sprint 11 añade el resto
export interface LinkState { role: "login" | "game" | null; status: LinkStatus | "idle"; detail: string | null }
// SessionState (C4) gana: link: LinkState
export interface LinkEvent { role: "login" | "game"; status: LinkStatus; detail?: string; expected: boolean }
export function reduceLink(state: SessionState, ev: LinkEvent, now: number): SessionState;   // pura
// Session (C4) gana: dispose(): void   ·   createSession(opts) gana loginEndpoint?: { host; port } (por defecto 127.0.0.1:1135)
export type IntentFailure = "phase" | "invalid" | "notFound" | "dead" | "limit" | "notGm" | "unavailable";
// IntentResult = { ok: true } | { ok: false; reason: IntentFailure }
```

- Campos de `SessionState` que **todavía no** rellena nadie, con su valor inicial: `actors: new Map()`,
  `fight: null`, `stats: null` (el sprint 21 reduce `As`), `inventory: { items: new Map(), kamas: 0, pods: { used: 0, max: 0 }, setBonuses: new Map(), tool: null, lastError: null }`
  (forma del sprint 21; `ItemInstance` provisional = `ItemWire`), `spells: { byId: new Map() }`,
  `party: null`, `chat: { lines: [], channels: "", lastSendAt: {} }` (forma del sprint 16),
  `exchange: null`, `dialog: null`, `demonis: {}`, `pending: {}`. Cada tipo provisional lleva el
  comentario `// lo detalla el sprint N`.
- `LangData`: si el sprint 06 aún no lo ha definido, `export interface LangData { readonly [family: string]: unknown }`
  y `EMPTY_LANG` en `game-core/src/lang/types.ts`; si ya existe, se usa el suyo.
- `MapState` mínimo: el sprint 11 lo amplía con `width`, `height`, `cells`… y **conserva** `keyHex`
  y `loaded`.

### Máquina de fases (`reduce` y `reduceLink`, exacta)

| Entrada | Fase previa | Fase nueva | Cambios de estado |
|---|---|---|---|
| intención `login` | `idle`, `closed` | `login` | estado inicial nuevo con `account = { name, language, autoSelect, …vacío }`, `link = { role: "login", status: "connecting" }` |
| `login.queue` | `login`, `queue` | `queue` si `position > 0`; si no `login` | `queuePosition`. En cualquier otra fase se ignora (el `Af` del game) |
| `login.error` `r` o `s` | `login` | `login` | `needsNickname = true`, `lastError` |
| `login.error` otro | cualquiera | sin cambio | `lastError` (el cierre lo trae el enlace) |
| `account.nickname`, `account.community`, `account.secretQuestion`, `login.servers` | cualquiera previa al mundo | sin cambio | campo correspondiente |
| `login.ok` | `login`, `queue` | `login` | `isGm`, `needsNickname = false`, `queuePosition = null`, `lastError = null` |
| `login.serverCharacters` | `login`, `serverPick` | `serverPick` | `serverCharacters`, `subscriptionMs`; si `autoSelect.serverId` está en `servers` con `state = 1` y `selectedServerId` es `null`: `selectedServerId = autoSelect.serverId` y `autoSelect.serverId = null` |
| `login.serverError` | `serverPick` | `serverPick` | `serverError`, `selectedServerId = null` |
| `login.gameServer` | `serverPick` | `serverPick` | `gameEndpoint`, `ticket`, `serverError = null` |
| `account.ticketAccepted` con `encrypted` | `serverPick` | `serverPick` | `lastError = { code: "encrypted" }` |
| `account.ticketRejected` | `serverPick` | `serverPick` | `lastError = { code: "ATE" }` |
| `char.list` | `serverPick`, `charPick`, `entering` | `charPick`, o `entering` si `autoSelect.characterId` está en la lista y no está muerto | `characters`, `subscriptionMs`; con autoselección: `autoSelect.characterId = null`, `lastSelectError = false` |
| `char.created` | `charPick` | `charPick` | `lastCreateError = null` |
| `char.createError` | `charPick` | `charPick` | `lastCreateError = code` |
| `char.deleteError` | `charPick` | `charPick` | `lastDeleteError = true` |
| `char.selectError` | `entering`, `charPick` | `charPick` | `lastSelectError = true` |
| `char.selected` | `serverPick` (pelea pendiente), `charPick`, `entering` | `entering` | `character` desde el paquete |
| `char.selected` | `world` | `world` | solo actualiza `character` (modo una ventana) |
| `map.data` | `entering`, `world` | sin cambio | `map = { id: mapId, date, keyHex: key, loaded: false }` |
| `map.loaded` | `entering` | `world` | `map.loaded = true` (si `map` existe) |
| `map.loaded` | `world` | `world` | `map.loaded = true` |
| cualquier otro kind (`unknown`, `malformed` incluidos) | cualquiera | sin cambio | ninguno: **devuelve el mismo objeto** |
| `reduceLink` `connecting`, `open` | cualquiera | sin cambio | `link = { role, status, detail: null }` |
| `reduceLink` `error` | cualquiera | sin cambio | `link = { role, status: "error", detail }` |
| `reduceLink` `closed`, `expected` | cualquiera | sin cambio | `link = { role, status: "closed", detail }` |
| `reduceLink` `closed`, no esperado | distinta de `idle` | `closed` | `link`; se conserva el resto (la UI enseña `lastError`) |
| intención `disconnect` | distinta de `idle` y `closed` | `closed` | `link.status = "closed"`, `detail = "local"` |

`ParseContext` para `parseServer`: `{ fighting: state.fight !== null }`.

### Respuestas automáticas (`autoReplies(prev, next, packet): Effect[]`, pura)

```ts
export type Effect =
  | { type: "send"; line: string }
  | { type: "sendCredentials"; key: string }        // el runtime pone cuenta y contraseña (nunca están en el estado)
  | { type: "openLogin" }                          // el runtime usa opts.loginEndpoint
  | { type: "openGame"; host: string; port: number }
  | { type: "closeLink" };                         // cierre esperado del enlace actual
```

| Paquete recibido | Condición | Efectos, en este orden |
|---|---|---|
| `login.hello` | `next.phase === "login"` | `send(out.login.version("1.43.7e", next.account.language))`, `sendCredentials(key)`, `send(out.login.queuePosition())` |
| `login.ok` | | `send(out.login.serverList())` |
| `login.serverCharacters` | `prev.account.selectedServerId === null` y `next.account.selectedServerId !== null` | `send(out.login.selectServer(id))` |
| `login.gameServer` | | `closeLink`, `openGame(host, port)` |
| `game.hello` | `next.account.ticket !== null` | `send(out.game.ticket(Number(ticket)))` |
| `account.ticketAccepted` | `!encrypted` | `send("AV")`, `send(out.game.language(language))`, `send("AL")` |
| `account.ticketAccepted` | `encrypted` | `closeLink` (servidor con cifrado: no soportado, P §1.4) |
| `char.list` | `prev.phase !== "entering"` y `next.phase === "entering"` | `send(out.game.selectCharacter(id))` |
| `char.selected` | `prev.phase !== "world"` | `send(out.game.gameCreate())` |
| `map.data` | | `send(out.game.extraInfo())` (el sprint 11 antepone `GD`) |
| `basic.rping` | | `send(out.basic.rpong(payload))` |
| resto | | ninguno |

No se manda `Ak0` ni el `Af` del game (el servidor los ignora o no los necesita) ni se responde a
prefijos desconocidos (`DataProcessor.as:16-19` del Flash: el servidor lo tomaría como paquete).

### Intenciones de este sprint (`do(intent)`, únicas puertas de salida)

| Intención | Fase | Validación local (si falla: `{ ok:false, reason }` y no se envía nada) | Efecto |
|---|---|---|---|
| `{ type:"login", account, password, serverId?, characterId?, language? }` | `idle`, `closed` (si no, `phase`) | `account` cumple `^[a-zA-Z0-9_@.-]{3,40}$` (`01-login/.../login/packet/PacketHandler.java:50-63,123-126`); `password` de 3 a 32 caracteres, todos con código < 1024 (P §2.2); `serverId`, `characterId` enteros positivos; `language` en `es`, `fr`, `en` (por defecto `es`): si no, `invalid` | estado nuevo (tabla), `openLogin`; el runtime guarda `{ account, password }` en memoria privada |
| `{ type:"submitNickname", nickname }` | `login` con `needsNickname` | 3 a 40 caracteres sin `\|`, `\n`, `\r`, `\0` | `send(out.login.nickname(nickname))` |
| `{ type:"selectServer", serverId }` | `serverPick` | servidor en `servers` (`notFound`); `state === 1` (`unavailable`) | `selectedServerId`, `serverError = null`, `send(AX<id>)` |
| `{ type:"selectCharacter", characterId }` | `charPick` | en `characters` (`notFound`); `dead` falso (`dead`) | fase `entering`, `lastSelectError = false`, `send(AS<id>)` |
| `{ type:"createCharacter", name, classId, sex, colors }` | `charPick` | nombre de 3 a 20 letras `a-zA-Z` y como mucho un `-` (la regla completa la añade el sprint 15); `classId` en `1..12 ∪ 21..27`; `sex` 0 o 1; cada color `-1` o entero `0..0xFFFFFF`: si no, `invalid`; 5 personajes ya: `limit` | `lastCreateError = null`, `send(AA…)` |
| `{ type:"adminCommand", command }` | `world` | `account.isGm` (`notGm`); 1 a 200 caracteres sin `\n`, `\r`, `\0` (`invalid`) | `send(out.basic.adminCommand(command))` |
| `{ type:"disconnect" }` | distinta de `idle` y `closed` | | fase `closed`, `closeLink` |

Las intenciones viven en `game-core/src/intents/login.ts` (`login`, `submitNickname`, `selectServer`,
`disconnect`), `intents/account.ts` (`selectCharacter`, `createCharacter`; el sprint 15 añade aquí
`deleteCharacter` y `requestRandomName`) y `intents/basic.ts` (`adminCommand`). Cada una es una
función pura `(state, intent, now) => { result, state, effects }`.

### Runtime de `createSession`

- Se suscribe a `transport.onLine` y `onStatus` y **filtra por su `sessionId`**.
- Cola interna de eventos (líneas, estados, intenciones) con una bandera `processing`: un evento que
  llega mientras se procesa otro (por ejemplo, el `closed` síncrono que provoca su propio `close`) se
  encola y se procesa después, en orden.
- Por cada línea: `parseServer` → `reduce` → `autoReplies` → asigna el estado → ejecuta efectos →
  avisa a los suscriptores **solo si el estado cambió** (comparación por referencia).
- `sendCredentials`: si tiene credenciales, envía `out.login.credentials(account, password, key)` y
  **borra la contraseña** de su memoria; si no tiene, ejecuta `closeLink` y pone
  `lastError = { code: "noCredentials" }`.
- `closeLink`: marca el enlace actual como «cerrándose» (sus líneas ya no cuentan) y llama a
  `transport.close(id)` si hay un enlace vivo o en cola.
- Estados del transporte → `LinkEvent` con el rol del enlace al que pertenecen, atribuido al
  recibirlos; `expected = true` solo si el rol es `login` y `account.gameEndpoint !== null` (tras
  `AYK` el cierre del login es normal, lo inicie quien lo inicie). Cualquier otro cierre, también
  los que pide la propia sesión (`ATK1`, sin credenciales), deja la fase en `closed` con su
  `lastError`. No se supone que `close` emita `closed` de forma síncrona (`ElectronTransport` lo
  recibe por IPC): se descarta todo lo de un enlace abierto por una intención `login` anterior.
  (Corregido en la revisión final: con `expectedClose` la sesión se quedaba en `serverPick` o
  `login` sin enlace.)
- `openLogin`/`openGame`: `transport.open(id, endpoint)`; un rechazo de la promesa se captura (los
  estados `error` y `closed` ya los emite el transporte).
- `dispose()`: se da de baja del transporte, cierra el enlace si lo hay (también uno que aún espera en la
  cola antiflood) y no procesa nada más.
- Ninguna parte del estado, de los efectos registrados ni de los errores contiene la contraseña.

### Comandos admin que usa el bot (`BA<comando>`, cuenta MJ)

Respuesta: `BAT0|0||<texto>` al propio admin (`AdminUser.java:81-96`). Sin grupo MJ en el game, el
servidor **no responde nada** (`GameClient.java:2210-2223`). Comando fuera del grupo: `Commande invalide !`.
El grupo 1 (Fondateur) tiene `all` en `demonis_login.administration.groups` (comprobado en la BD local).

| Comando | Textos posibles (`CommandAdmin.java`) | Líneas |
|---|---|---|
| `WHO` | `<u>Liste des joueurs en ligne :</u>` y una línea por jugador | 310-343 |
| `KICKFIGHT <nombre>` | `Le personnage <nombre> a ete expulse de son combat.` · `Le personnage n'a pas ete trouve ou il n'est pas en combat.` | 256-271 |
| `RES <nombre>` | `Vous avez ramene e la vie <nombre>.` · `Le personnage est en combat.` · `Le personnage n'est pas connecte.` · `Le personnage n'existe pas.` | 2641-2659 |
| `ENERGIE <n> <nombre>` | `Vous avez fixe l'energie de <nombre> e <total>.` (suma `n` con tope 10000; sin nombre, excepción silenciosa y **sin respuesta**) | 2621-2640 |
| `LIFE <0..100> [nombre]` | `Vous avez fixe le pourcentage de vitalite de <nombre> e <n>%.` · `Valeur incorecte.` | 2432-2461 |
| `TP <mapa> <celda> [nombre]` | `Le joueur <nombre> a ete teleporte.` (se manda **aunque** el teletransporte no ocurra: celda no caminable, pelea) · `Le personnage n'a pas ete trouve ou est en combat.` · `MapID invalide.` · `cellID invalide.` | 440-513; `Player.java:5592-5601` |

- Los nombres se buscan sin distinguir mayúsculas (`game/world/World.java:278-283`).
- Posición de casa: mapa **10298**, celda **314** (`options.start.map`/`options.start.cell`,
  `02-game/config.properties:74-75`; los personajes nuevos nacen ahí, `Player.java:735-741`).
- Mapa alternativo para tests: **7423**, celda **233** (posición real de personajes `sl2`…`sl8` en la BD local).

### Personajes de las cuentas de test (`bot setup`)

| Cuenta | Personaje | Clase, sexo, colores |
|---|---|---|
| `dctest1` (MJ) | `Dcuno` | 8, 0, `-1,-1,-1` (lo crea la captura C02 del sprint 01 si existe) |
| `dctest2` | `Dcdos` | 8, 0, `-1,-1,-1` |
| `dctest3` | `Dctres` | ídem |
| `dctest4` | `Dccuatro` | ídem |
| `dctest5` | `Dccinco` | ídem |
| `dctest6` | `Dcseis` | ídem |
| `dctest7` | `Dcsiete` | ídem |
| `dctest8` | `Dcocho` | ídem (puede existir por la sonda `GD` del sprint 01) |

El rango MJ es por personaje (`demonis_login.players.groupe = 1`) y el game lo **cachea**: si `Dcuno`
se creó con el game arrancado, el `UPDATE` de `tools/bot/sql/test-accounts.sql` no vale hasta reiniciar
el contenedor `demonis-game` (unos 95 s; listo cuando su log dice `Server is ready ! Waiting for connection..`,
`02-game/src/kernel/Main.java:69`). El login sí relee los personajes en cada entrada (`AccountQueue.java:128`),
así que `AlK1` aparece antes de que el game lo sepa.

## Entregables

| Ruta | Qué es |
|---|---|
| `packages/game-core/src/state/types.ts`, `state/initial.ts` | Tipos de la ampliación de C4 y `createInitialState(sessionId)` |
| `packages/game-core/src/reduce.ts` | `reduce` raíz (C4) que delega por familia |
| `packages/game-core/src/reducers/{account,character,map}.ts` | Reducers de este sprint |
| `packages/game-core/src/session/link.ts` | `reduceLink` |
| `packages/game-core/src/session/autoReplies.ts` | `Effect` y `autoReplies` |
| `packages/game-core/src/session/createSession.ts` | Runtime de `createSession` |
| `packages/game-core/src/intents/{index,login,account,basic}.ts` | `Intent`, `IntentResult` e intenciones |
| `packages/game-core/src/lang/types.ts` | `LangData` provisional (si no existe) |
| `packages/protocol/src/out/login.ts` | `out.login.nickname` |
| `packages/game-core/test/**` | Tests de T1, T2 y T4 |
| `tools/bot/src/session.ts` | `createBotSession`, `waitForPhase`, `waitForState` |
| `tools/bot/src/flows/{enterWorld,admin,resetCharacter,setup}.ts` | Ayudas del bot |
| `tools/bot/src/cli.ts` | Comandos `enter`, `admin`, `reset`, `setup` |
| `tools/bot/README.md` | Uso del bot y de sus ayudas |
| `tools/bot/e2e/sprint04-enter.e2e.ts`, `tools/bot/e2e/global-setup.ts` | E2E contra Demonis |
| `fixtures/scenarios/bot-enter-dctest1.jsonl` | Escenario grabado por el bot |
| `packages/game-core/test/scenarios/bot-enter.test.ts` | Escenario reproducido con `ReplayTransport` |
| `docs/CONTRACTS.md` | Bloques «Ampliaciones (sprint 04)» en C3 y C4 |
| `sprints/reports/sprint-04.md` | Informe (indica los ficheros de reducer y de respuestas automáticas para el sprint 11) |

## Tareas

### T1: estado inicial, reducers y máquina de fases (DEVIN, reducer puro con tabla cerrada)

- **Lectura:** este sprint, «Paquetes que consume la sesión», «Ampliaciones de C4» y «Máquina de fases»; `docs/CONTRACTS.md` C3 y C4; `packages/protocol/src/registry.ts` (tipos `ServerPacket` y `PacketOf`).
- **Pasos:**
  1. `state/types.ts` y `state/initial.ts` con los tipos y valores iniciales del Contexto mínimo.
     `createInitialState(sessionId)`: `phase: "idle"`, `account: null`, `character: null`, `map: null`,
     `link: { role: null, status: "idle", detail: null }` y los demás campos según la lista.
  2. `reduce.ts` con un `switch` por `packet.kind` que delega en `reducers/account.ts`,
     `reducers/character.ts` y `reducers/map.ts`; sigue la tabla de la máquina de fases al pie de la
     letra; nunca muta (copias superficiales) y devuelve **el mismo objeto** si no hay cambios.
  3. `session/link.ts` con `reduceLink` según las filas `reduceLink` de la tabla.
  4. Añadir a `docs/CONTRACTS.md` C4 el bloque «Ampliaciones (sprint 04)» con los tipos del
     Contexto mínimo, y a C3 la línea de `out.login.nickname`.
- **Checks nombrados (`packages/game-core/test/reduce/*.test.ts`; los cuatro que leen capturas
  reales viven en `reduce.golden.test.ts`, proyecto `transport-golden`):**
  - `reduce: login/ok golden ends in serverPick with servers and isGm` (líneas `in` de `fixtures/golden/login/ok.jsonl` sobre el estado que deja la intención `login`)
  - `reduce: login/bad-password golden stores AlEf`
  - `reduce: account/ticket-and-list golden ends in charPick`
  - `reduce: char/select-and-enter golden ends in world with map loaded` (desde un estado `charPick`)
  - `reduce: AlEr sets needsNickname and keeps phase login`
  - `reduce: queue position moves login to queue and back`
  - `reduce: the game Af does not change the phase`
  - `reduce: autoSelect server picks only an online server`
  - `reduce: autoSelect character enters only if present and alive`
  - `reduce: ASK in world keeps phase world`
  - `reduce: ASK in serverPick (fight rejoin) goes to entering`
  - `reduce: unknown and malformed return the same object`
  - `reduceLink: closed after AYK on login is expected and keeps the phase`
  - `reduceLink: unexpected game close moves to closed and keeps lastError`
- **Test primero:** no (spec cerrada; los goldens existen desde el sprint 01).

### T2: respuestas automáticas, intenciones y runtime de sesión (DEVIN, cableado con tablas exactas)

- **Lectura:** este sprint, «Respuestas automáticas», «Intenciones» y «Runtime de `createSession`»; `docs/CONTRACTS.md` C1 y C4; `docs/ipc.md` (sprint 03, reglas S1-S11); `packages/game-core/src/transport/replay.ts`.
- **Pasos:**
  1. `out.login.nickname` en `@dc/protocol` con su test `emits nickname raw`.
  2. `session/autoReplies.ts` según la tabla.
  3. `intents/*.ts` según la tabla de intenciones; `intents/index.ts` exporta la unión `Intent` y
     `handleIntent(state, intent, now)`.
  4. `session/createSession.ts` según «Runtime»; `createSession({ id, transport, lang, clock, loginEndpoint? })`.
- **Checks nombrados:**
  - `packages/game-core/test/session/autoReplies.test.ts`: `autoReplies: HC sends version, credentials and Af in order`,
    `autoReplies: AlK sends Ax`, `autoReplies: AxK with autoSelect sends AX once`,
    `autoReplies: AYK closes login and opens game`, `autoReplies: HG sends AT with the ticket`,
    `autoReplies: ATK0 sends AV, Ages and AL`, `autoReplies: ATK1 closes the link`,
    `autoReplies: ALK with autoSelect sends AS`, `autoReplies: ASK before world sends GC1 and in world sends nothing`,
    `autoReplies: each GDM sends one GI`, `autoReplies: rping answers rpong`.
  - `packages/game-core/test/intents/*.test.ts`: `login: rejects a two-char password locally`,
    `login: rejects a password with a char code over 1023`, `login: only from idle or closed`,
    `selectServer: rejects an offline server as unavailable`, `selectCharacter: rejects a dead character`,
    `createCharacter: emits decimal colors`, `createCharacter: refuses a sixth character with limit`,
    `adminCommand: requires gm and world`, `disconnect: closes and marks closed`.
  - `packages/game-core/test/session/createSession.test.ts` (con `ReplayTransport` sobre
    `fixtures/golden/login/ok.jsonl` + `account/ticket-and-list.jsonl` + `char/select-and-enter.jsonl`
    unidos con los `ch` correctos, o con un `Transport` falso): `session: password never appears in state, effects or errors`
    (`JSON.stringify` de cada estado notificado no contiene la contraseña), `session: credentials are wiped after HC`,
    `session: ignores lines of other sessions`, `session: processes the synchronous closed of its own close in order`,
    `session: notifies only when the state changes`, `session: sends nothing after dispose`.
- **Test primero:** no.

### T3: sesiones del bot, entrada al mundo, comandos admin, `resetCharacter` y `setup` (DEVIN, CLI y ayudas con spec cerrada)

- **Lectura:** este sprint, «Comandos admin que usa el bot», «Personajes de las cuentas de test» y «Orden real del servidor»; `tools/bot/src/{harness,waitFor,flows/rawLogin}.ts` (sprint 03); `tools/bot/scripts/db-apply.ts` y `tools/bot/sql/test-accounts.sql` (sprint 01); `packages/game-core/src/intents/index.ts` (T2).
- **Pasos:**
  1. `session.ts`: `createBotSession(h: BotHarness, id: SessionId): BotSession` con
     `{ id, session, get state(), do(intent), waitForPhase(phase, { timeoutMs = 15000 }), waitForState(pred, { timeoutMs }), waitForPacket(pred, opts), mark(), dispose() }`.
     `waitForPhase` y `waitForState` rechazan al vencer con la fase actual, `lastError` y las 20 últimas
     líneas anonimizadas. Usan `session.subscribe`, nunca sondeo con `sleep`.
  2. `flows/enterWorld.ts`:
     ```ts
     enterWorld(bs, { account, password?, serverId?, character?: string | number, timeoutMs = 30000, retryOnAlreadyConnected = true }):
       Promise<{ characterId: number; name: string; mapId: number }>
     ```
     `login` con `serverId`; si no se dio, en `serverPick` elige el único servidor con `state = 1`
     (`Error("ambiguousServer")` si no hay exactamente uno) con `selectServer`. En `charPick` busca el
     personaje por nombre (sin mayúsculas) o id, o el único que haya; si no, `Error("characterNotFound: ejecuta pnpm bot setup")`;
     `selectCharacter`. Si llega directamente a `entering` (pelea pendiente), sigue. Espera `world`.
     Si la sesión acaba `closed` con `lastError.code === "d"` y `retryOnAlreadyConnected`, espera 2000 ms
     con el `Clock` del arnés y reintenta **una** vez.
  3. `flows/admin.ts`: `admin(bs, command, { expect?: RegExp, timeoutMs = 3000, quietMs = 300 }): Promise<string[]>`:
     toma una marca, `do({ type:"adminCommand", command })` (si `ok:false`, rechaza con el motivo),
     recoge los `text` de `basic.console` de esa sesión; con `expect`, resuelve en cuanto uno casa y
     rechaza al vencer con los textos recogidos; sin `expect`, resuelve `quietMs` después del último
     `BAT` o con `[]` al vencer. Con `expect` y sin respuesta rechaza con `AdminTimeoutError`
     (`texts: []`).
  4. `flows/resetCharacter.ts`:
     ```ts
     export const HOME = { mapId: 10298, cellId: 314 } as const;
     resetCharacter(target: BotSession | string, opts?: { admin?: BotSession; home?: { mapId: number; cellId: number }; harness?: BotHarness }):
       Promise<{ name: string; steps: { command: string; replies: string[] | null }[] }>
     ```
     - `name`: el del personaje de `target` (sesión) o la cadena.
     - Admin: `opts.admin`; si no, `target` si es una sesión con `account.isGm`; si no, una sesión
       temporal `h8` con `dctest1` (`enterWorld`), que se cierra al terminar.
     - Pasos, en orden, cada uno con `admin(...)` y su `expect` de la tabla de comandos:
       `KICKFIGHT <name>`, `RES <name>`, `ENERGIE 10000 <name>` (sin respuesta se acepta y se anota
       `replies: null`), `LIFE 100 <name>`, `TP <mapId> <cellId> <name>`.
     - Verificación: si `target` es una sesión y su `map.id` era distinto de `home.mapId`, espera
       `phase === "world"`, `map.id === home.mapId` y `map.loaded` (10 s). Si ya estaba en ese mapa no
       llega `GDM` (Contexto mínimo) y basta la respuesta de `TP`. Si `target` es una cadena, basta
       la respuesta `a ete teleporte`. Si falla, lanza con los pasos.
  5. `flows/setup.ts` y comando `pnpm bot setup [--restart-game auto|never|always]` (por defecto `auto`):
     1. Aplica `tools/bot/sql/test-accounts.sql` (función de `db-apply.ts`).
     2. Para `dctest1`…`dctest8`, en serie con un único arnés: `login` hasta `charPick`; si no hay
        personajes, `createCharacter` con la tabla de personajes y espera el nuevo `char.list`;
        `AAEa` → error con el nombre; `disconnect`.
     3. Vuelve a aplicar el SQL (pone `groupe = 1` al `Dcuno` recién creado).
     4. Comprueba el MJ en el game: `enterWorld(dctest1, "Dcuno")` y `admin("WHO")`; con al menos un
        `BAT`, listo. Sin respuesta: con `never`, imprime `MJ PENDIENTE: reinicia demonis-game` y sale
        con código 1; con `auto` o `always`, `docker restart demonis-game` (`node:child_process`
        `spawn` sin shell), sondea `docker logs --since <hora ISO> demonis-game` cada 2 s hasta ver
        `Server is ready ! Waiting for connection..` (300 s como mucho), después hace `rawLogin` de
        `dctest1` cada 5 s (12 intentos como mucho) hasta que `AH` muestre el servidor 2 con estado 1, y
        repite la comprobación una vez.
     5. Imprime una tabla `cuenta | personaje | id | AlK | MJ en game` y `OK setup` (código 0).
  6. CLI (`tools/bot/src/cli.ts`):
     - `pnpm bot enter --account <a> [--character <nombre|id>] [--server <id>] [--record <ruta.jsonl>] [--stay <ms>]`
       → `OK enter <a> character=<nombre>(<id>) map=<mapa> phase=world`; `--stay` mantiene la sesión
       ese tiempo antes de desconectar (por defecto 0).
     - `pnpm bot admin "<comando>" [--account dctest1]` → una línea por `BAT` recibido.
     - `pnpm bot reset --name <personaje> [--map <id> --cell <id>]` → `OK reset <nombre>`.
     - `pnpm bot setup [...]` (paso 5).
  7. `tools/bot/README.md`: requisitos (docker arriba, `pnpm bot setup` una vez), variables
     (`DC_TEST_PASSWORD`, `DC_LOGIN`), comandos con ejemplos y salida, API para tests
     (`createBotHarness`, `createBotSession`, `enterWorld`, `admin`, `resetCharacter`, `waitForPacket`,
     `waitForPhase`, `waitForState`), reglas (e2e en serie, sin `sleep` fijos, cada e2e deja el mundo
     como lo encontró, nunca lanzar el bot a la vez que el Flash o el proxy) y cómo grabar un escenario.
- **Checks nombrados:**
  - Unitarios (`tools/bot/test/*.test.ts`, con un `Transport` falso que contesta `BA…` con líneas `BAT…`):
    `admin resolves on the expected text`, `admin rejects with collected texts on timeout`,
    `resetCharacter sends KICKFIGHT, RES, ENERGIE, LIFE and TP in order`,
    `resetCharacter accepts no answer to ENERGIE`, `enterWorld retries once after AlEd`,
    `enterWorld fails with characterNotFound`.
  - Comandos: `pnpm bot setup` dos veces seguidas; la segunda no crea nada y termina en `OK setup`
    con la columna `MJ en game` a `sí` para `dctest1`; `pnpm bot enter --account dctest2` imprime
    `OK enter dctest2 character=Dcdos(<id>) map=<mapa> phase=world`; `pnpm bot reset --name Dcdos` imprime `OK reset Dcdos`.
- **Test primero:** no.

### T4: e2e de dos cuentas, escenario grabado y reproducción (DEVIN, tests contra servidor y réplica)

- **Lectura:** `docs/TESTING.md`; `tools/bot/README.md` (T3); este sprint, «Orden real del servidor»; `docs/CONTRACTS.md` C9; `packages/game-core/test/session/createSession.test.ts` (T2, para el patrón de réplica).
- **Pasos:**
  1. `tools/bot/e2e/global-setup.ts` como `globalSetup` del proyecto `e2e` en `vitest.workspace.ts`:
     comprueba con `node:net` que `127.0.0.1:1135` y `127.0.0.1:15555` aceptan conexión en 2 s
     (cierra sin enviar nada: cuenta para el antiflood, son 2 conexiones); si no, falla con
     `Demonis no responde: cd ../Demonis && docker compose -p demonis up -d`.
  2. `tools/bot/e2e/sprint04-enter.e2e.ts` (en serie; contraseña de `DC_TEST_PASSWORD` o `dctest`;
     cada test termina con `resetCharacter` de los personajes que movió y `harness.close()`):
     - `sprint04: dctest1 enters the world`: fase `world`, `map.loaded`; los 13 primeros `out` de `h1`
       en el `log` empiezan, en orden, por `1.43.7e|es`, `dctest1`, `#1`, `Af`, `Ax`, `AX2`, `AT`, `AV`,
       `Ages`, `AL`, `AS`, `GC1`, `GI`; los 10 primeros coinciden con los de `rawLogin` (sprint 03) para
       la misma cuenta en otra sesión ejecutada antes; exactamente un `GI` por `GDM` recibido.
     - `sprint04: two accounts enter the world at once`: `h1` (dctest1) y `h2` (dctest2) con
       `Promise.all(enterWorld…)`; las dos en `world` en menos de 30 s; los `connecting` de login de
       ambas distan ≥ 750 ms y los de game también; cada una envió `AT` con su propio ticket.
     - `sprint04: wrong password ends closed with AlEf`: dctest3 con `malamala`: fase `closed`,
       `lastError.code === "f"`, `link.status === "closed"`.
     - `sprint04: resetCharacter brings Dcdos home from another map`: `h1` admin (Dcuno) y `h2` (Dcdos) en
       el mundo; `admin(h1, "TP 7423 233 Dcdos", { expect: /a ete teleporte/ })`; `h2` recibe `map.data`
       de 7423; `resetCharacter(h2, { admin: h1 })`; `h2` en `world` con `map.id === 10298`.
     - `sprint04: a second login of a connected account gets AlEd and the retry enters`: dctest4 en
       `h1` en el mundo; `h2` con dctest4 y `retryOnAlreadyConnected: false` acaba `closed` con
       `lastError.code === "d"` y `h1` pasa a `closed` en menos de 10 s; después `enterWorld(h2)` entra.
       Si el servidor se comporta distinto, el test no se ajusta: se anota en `docs/server-issues.md`
       y la tarea queda `BLOQUEADO` en el informe.
  3. Grabar `fixtures/scenarios/bot-enter-dctest1.jsonl` con
     `pnpm bot enter --account dctest1 --record fixtures/scenarios/bot-enter-dctest1.jsonl` y validarlo con
     `pnpm --filter @dc/oracle-proxy start lint fixtures/scenarios` (sin `#1` en claro ni IPs ajenas).
  4. `packages/game-core/test/scenarios/bot-enter.test.ts` (fichero cargado con `import.meta.glob`):
     `createReplayTransport(records, { clock: fake, speed: 0, gate: true })`, `createSession` con
     reloj falso, `do(login { account: "dctest1", password: "xxx", serverId: 2, characterId: <id del ALK del fichero> })`
     y `await clock.runUntilIdle()`.
- **Checks nombrados:** los cinco e2e de arriba (`pnpm test:e2e -- sprint04` → 5 passed);
  `scenario bot-enter-dctest1 reaches world deterministically` (fase `world`, `map.id` = el del `GDM`
  del fichero, `character.name === "Dcuno"`, y `ReplayTransport.sent` con los prefijos de la lista de
  arriba) y `scenario bot-enter-dctest1 matches snapshot` (estado final pasado a datos planos:
  `Map` → lista de pares) en `packages/game-core/test/scenarios/bot-enter.golden.test.ts` (proyecto
  `transport-golden`, `pnpm test:golden`); `bot-enter.test.ts` lleva la misma lógica sobre un
  escenario sintético (`scenario synthetic bot-enter ...`); `lint` del escenario en verde.
- **Test primero:** no.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| 14 tests de reducer de T1 | `packages/game-core/test/reduce/*.test.ts` | Máquina de fases sobre goldens reales |
| `emits nickname raw` | `packages/protocol/test/packets/login.test.ts` | Ampliación de C3 |
| 11 tests de `autoReplies` | `packages/game-core/test/session/autoReplies.test.ts` | Lo que el cliente contesta solo |
| 9 tests de intenciones | `packages/game-core/test/intents/*.test.ts` | Validación local y emisión |
| 6 tests de runtime | `packages/game-core/test/session/createSession.test.ts` | Credenciales, orden y aislamiento por sesión |
| 6 unitarios del bot | `tools/bot/test/*.test.ts` | `admin`, `resetCharacter`, `enterWorld` |
| 5 e2e | `tools/bot/e2e/sprint04-enter.e2e.ts` | Login real, dos cuentas, reset, `AlEd` |
| 2 de escenario | `packages/game-core/test/scenarios/bot-enter.golden.test.ts` (y su versión sintética en `bot-enter.test.ts`) | Reproducción determinista |

## Criterios de aceptación

```bash
pnpm check                                               # verde
pnpm vitest run --project game-core                      # incluye reduce, session, intents y scenarios
pnpm vitest run --project bot                            # unitarios del bot
cd ../Demonis && docker compose -p demonis ps            # login, game y mariadb Up
pnpm bot setup                                           # tabla de 8 cuentas y OK setup
pnpm test:e2e -- sprint04                                # 5 passed
pnpm bot enter --account dctest1                         # OK enter dctest1 character=Dcuno(<id>) map=<mapa> phase=world
pnpm --filter @dc/oracle-proxy start lint fixtures       # OK <n> ficheros, <m> registros
```

## Fuera de alcance

- Pantallas de login, servidor, personaje, creación y borrado; `validateCharacterName` completo,
  `deleteCharacter`, `requestRandomName` y selectores de la UI (sprint 15).
- Pedir el mapa completo con `GD`, descifrar y decodificar celdas (sprint 11).
- `GM`, actores y movimiento (sprints 13 y 14); estadísticas `As`, inventario y hechizos (sprint 21).
- Cambio de personaje `HS`/`#S` y lanzador de Héroes con `YHQE1` (sprint 19).
- Pantalla de cola con sondeo de `Af`: Demonis siempre responde posición 0 (`AccountQueue.java:130`).
- Keepalive `qping` periódico.

## Trampas conocidas

- **`ASK` no siempre significa «entrar»**: en el mundo llega con el modo una ventana; mandar `GC1`
  ahí rehace la entrada. La condición es `prev.phase !== "world"`.
- **El cierre del login tras `AYK` no es una caída**: lo marca `expected`, lo inicie quien lo inicie.
- **Un `GI` por `GDM`**: el servidor ignora el segundo en menos de 800 ms y la sesión se quedaría sin
  `GDK`.
- **`AH` llega antes que `AlK`**: no asumir que la lista de servidores se pide tras `AlK`; solo `AxK`
  depende de `Ax`.
- El `Af` del game responde `Af1|1|1|1|2` (posición 1): no confundirlo con la cola del login; por
  eso `login.queue` solo cuenta en fase `login` o `queue`.
- `TP` responde «a ete teleporte» aunque el teletransporte no ocurra (celda no caminable o
  personaje en pelea): verificar con el estado de la sesión, no con el texto.
- `ENERGIE` sin nombre no responde nada (excepción silenciosa): pasar siempre el nombre.
- Sin `groupe` en el game, `BA…` no tiene respuesta ni error: si `admin` vence sin `BAT`, el MJ no
  está activo en el game (ver `bot setup`).
- Una sesión cerrada a lo bruto deja la cuenta como conectada unos segundos: el siguiente login
  recibe `AlEd`; reintentar una vez a los 2 s (lo hace `enterWorld`).
- Antiflood: los e2e van en serie y comparten la cola del proceso; no lanzar a la vez el Flash, el
  oráculo o un segundo `pnpm bot`.
- La contraseña nunca entra en `SessionState`, ni en los efectos, ni en los mensajes de error: el
  test del runtime lo vigila con `JSON.stringify`.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | Las fases `serverPick` y `charPick` cubren también la espera entre `AX` y `ALK` (traspaso al game); la UI distingue «cargando» con `account.gameEndpoint !== null` en vez de con una fase propia | Bajo (no cambia C4) | Se aplica así; el sprint 15 usa ese campo para el estado «cargando» |
| 2 | `createCharacter` valida aquí solo lo básico; la regla exacta del servidor la añade el sprint 15 sobre la misma intención | Bajo | Se aplica |
| 3 | `bot setup` reinicia `demonis-game` por su cuenta (modo `auto`) cuando el MJ no está activo | Bajo | Se aplica; con `--restart-game never` solo avisa |
| 4 | Nombres de personaje de las cuentas 3 a 7 (`Dctres`, `Dccuatro`, `Dccinco`, `Dcseis`, `Dcsiete`) | Bajo | Se aplican; se anotan en `docs/TESTING.md` |
| 5 | Contraseña del escenario reproducido: `login` exige de 3 a 32 caracteres | Bajo | `password: "xxx"` (con `"x"` la propia intención lo rechaza). Decisión provisional del orquestador (revisión final) |
| 6 | ¿Dónde vive el tipo `Intent`? | Bajo | En `intents/types.ts`, reexportado desde `intents/index.ts`. Decisión provisional del orquestador (revisión final) |
| 7 | Tests que leen capturas reales | Bajo | En `*.golden.test.ts` (`reduce.golden.test.ts`, `bot-enter.golden.test.ts`, proyecto `transport-golden`) con una versión sintética en los tests normales; `pnpm check` los excluye. Decisión provisional del orquestador (revisión final) |
| 8 | Doble `selectServer` o `submitNickname` mientras el primero está en curso | Bajo | La UI del sprint 15 rechaza el segundo (un segundo apodo hace que el login expulse al cliente). Decisión provisional del orquestador (revisión final) |
| 9 | ¿Se conserva el código del sistema (`ECONNREFUSED`) en el estado del enlace? | Bajo | Sí: el sprint 15 lo añade a `LinkState` (ampliación aditiva) para que la UI muestre un mensaje claro; hoy `closed(error)` lo sustituye y solo queda en el log. Decisión provisional del orquestador (revisión final) |
