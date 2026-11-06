# Contratos congelados entre fases

Este documento fija las interfaces que comparten los sprints. Un sprint puede **ampliarlas**
(añadir campos, kinds o métodos), pero no puede **cambiar ni quitar** nada sin una decisión
del usuario registrada en `docs/decisions.md`. Los nombres de este fichero son los nombres
reales del código.

Fuentes: `docs/research/01-protocolo.md` (P), `02-funciones-demonis.md` (D),
`03-pipeline-assets.md` (A), `04-reglas-cliente.md` (R).

## C1. Transporte de líneas

- Servidor → cliente: mensajes terminados en `\0`; puede llegar más de uno por trozo TCP, y
  uno puede llegar partido en varios trozos. Codificación UTF-8 (P §1.2).
- Cliente → servidor: `<línea>\n\0`. Lo añade **solo** la capa de transporte; el resto del
  código trabaja con líneas sin terminador.
- Lo primero que llega al conectar es la política XML de Flash. El transporte la descarta
  (P §1.3).
- Sin cifrado de paquetes (`ATK0`). El cliente no usa el formato `ù`, y el texto del chat que
  envía no puede contener `ù` (P §1.5).

```ts
// packages/game-core/src/transport.ts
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

Implementaciones: `bridgeTransport` (renderer, sobre `window.dc.net`, con `WebSocketTransport`), `NodeTcpTransport`
(`tools/bot` y tests) y `ReplayTransport` (reproduce `.jsonl`).

**Antiflood (R §8.5).** Más de 16 conexiones desde una IP en 1 s (game) o en 8 s (login)
banean la IP. Toda implementación con TCP real espacia sus `open()` al mismo `host:port`
como mínimo `CONNECT_SPACING_MS = 750` ms, con una cola FIFO.

### Ampliación (sprint 31, T3): `assets`

`DcBridge.assets?` (opcional en el tipo; el preload siempre lo expone): `status(): Promise<AssetStatus>`,
`onProgress(cb): () => void`, `start(): Promise<void>`, `pause(): void`, `retry(): void` y, añadido por T3,
`apply(): Promise<void>` («Aplicar ahora»). Tipos en el código de Electron (retirado en el sprint 43); semántica en
`docs/bridge.md` («`assets`»). La parte `updates` de la ampliación queda para T5.

### Ampliaciones (sprint 03)

Añaden, no cambian. Semántica completa (reglas S1-S12) en `docs/bridge.md`.

```ts
// packages/game-core/src/transport.ts (también como subruta pura `@dc/game-core/transport`)
export const CONNECT_SPACING_MS = 750;      // antiflood, cola por host:port compartida por proceso
export const CONNECT_TIMEOUT_MS = 10_000;
export const MAX_SESSIONS = 8;              // enlaces vivos a la vez por transporte
export const MAX_LINE_LENGTH = 8192;        // C2
export const SESSION_ID_RE = /^h[1-8]$/;
export type TransportOpenErrorCode = "invalid" | "busy" | "limit" | "forbidden" | "refused" | "timeout" | "closed";
export const TRANSPORT_OPEN_ERROR_CODES: readonly TransportOpenErrorCode[];
export class TransportOpenError extends Error { readonly code: TransportOpenErrorCode } // message === code
export type LinkClosedDetail = "remote" | "local" | "cancelled" | "error";             // detalle de "closed"
export function isTransportOpenErrorCode(x: unknown): x is TransportOpenErrorCode;
export function isValidSessionId(x: unknown): x is SessionId;  // SESSION_ID_RE
export function isValidEndpoint(e: unknown): e is Endpoint;    // host 1..255 sin espacios ni control, port entero 1..65535, role válido
export function isValidLine(line: unknown): line is string;    // string de 1..MAX_LINE_LENGTH sin "\0"
export function endpointKey(e: Pick<Endpoint, "host" | "port">): string; // "host:port", host en minúsculas
```

- `Transport.open` rechaza siempre con `TransportOpenError`.
- Paquete `@dc/net-node` (`createNodeTcpTransport`): implementación TCP de Node para el `main` y
  `tools/**`. `ReplayTransport` en `packages/game-core/src/transport/replay.ts`; cola antiflood en
  `packages/game-core/src/transport/connectQueue.ts`.

## C2. Puente del navegador (`window.dc`)

Desde el sprint 43 el único puente es el del navegador: el contrato está en `apps/web/src/contract/api.ts` y
su implementación en `apps/web/src/bridge.ts`. Entre los sprints 03 y 42 hubo además un puente de Electron
(`preload` y canales IPC entre `main` y renderer); se retiró con Electron y sus ampliaciones de abajo son
historia.

```ts
// apps/web/src/contract/api.ts  (único puente; expuesto como window.dc)
export interface DcBridge {
  version: string;
  net: Transport;               // la mitad renderer de C1: WebSocketTransport, envuelto por bridgeTransport
  store: {                      // localStorage con el prefijo "pippop:"; solo claves de la lista blanca
    get<T>(key: StoreKey): Promise<T | undefined>;
    set<T>(key: StoreKey, value: T): Promise<void>;
  };
  secrets: {                    // el navegador no tiene almacén cifrado: set rechaza `unavailable`
    get(profileKey: string): Promise<string | undefined>;
    set(profileKey: string, secret: string): Promise<void>;
    delete(profileKey: string): Promise<void>;
  };
  window: {
    setTitle(t: string): void;
    flashFrame(on: boolean): void;
    isFocused(): boolean;
    guardLeave?(isPlaying: () => boolean): void;   // sprint 39
  };
  assetsBaseUrl: string;        // "/assets/" por defecto (PIPPOP_ASSETS)
  kofiUrl?: string;             // sprint 42 (PIPPOP_KOFI_URL)
  telemetry?: TelemetryApi;     // sprint 41: report, breadcrumb, setContext
}
export type StoreKey = "settings" | "heroes.roster" | "heroes.controls" | "heroes.preferences" | "ui.layout" | "demonis.achievements";
```

Todo rechazo que cruza el puente llega al renderer como `Error` cuyo `message` es el código. La semántica
y los límites (`MAX_STORE_VALUE_BYTES`, `MAX_TITLE_LENGTH`) están en `docs/bridge.md` y en
`apps/web/src/contract/limits.ts`.

### Ampliaciones (sprint 30, T3: ajustes)

La clave `settings` de `StoreKey` guarda `SettingsV1` (sprint 30, `game-core/src/settings/schema.ts`), el blob entero: `version: 1`, `general`, `display`, `combat`,
`chat`, `audio`, `shortcuts` y `rememberedAccount: string | null`. `rememberedAccount` es una clave tolerada de nivel superior: el login la lee y escribe por
`shell/settings.ts` y el almacén de ajustes nunca la pisa (al escribir relee el blob y conserva la que haya). `parseSettings` migra las claves antiguas
(`chat.showTime`, `fight.*` de los sprints 16 y 18) y descarta las desconocidas. No se añade ninguna clave al puente.

## C3. Paquetes (`@dc/protocol`)

```ts
// Parseo: una línea del servidor -> un objeto tipado. Nunca lanza excepciones.
export function parseServer(line: string, ctx: ParseContext): ServerPacket;
export type ServerPacket =
  | { kind: "login.hello"; key: string }                 // HC
  | { kind: "game.hello" }                               // HG
  | { kind: "map.data"; mapId: number; date: string; key: string } // GDM corto
  | { kind: "map.dataFull"; /* GDM largo, respuesta a GD */ ... }
  // ... un kind por paquete, nombre "<familia>.<nombre>" en lowerCamelCase
  | { kind: "unknown"; raw: string }
  | { kind: "malformed"; raw: string; prefix: string; error: string };

// Emisión: funciones puras que devuelven la línea sin terminador.
export const out: {
  login: { version(v: string): string; credentials(user: string, pass: string, key: string): string; /*...*/ };
  game:  { ticket(accountId: number): string; /*...*/ };
  // ...
};
```

- **Familias de `kind`:** `login`, `account`, `char`, `map`, `actor`, `move`, `fight`,
  `chat`, `item`, `stats`, `spell`, `exchange`, `dialog`, `party`, `friends`, `guild`,
  `quest`, `game`, `job`, `mount`, `house`, `zaap`, `conquest`, `info`, `basic`, `demonis`, `heroes`.
- **Despacho por prefijo más largo:** el registro `PACKET_TABLE` es una lista ordenada de
  `{ prefix, kind, parse }`. `parseServer` busca la coincidencia de prefijo más larga.
- **Cada entrada** cita su origen Java en un comentario (`// SocketManager.java:338`) y tiene
  al menos un caso golden.
- `ParseContext` lleva lo que algunos parsers necesitan (por ejemplo `fighting: boolean`,
  porque `GM` cambia de formato en pelea, R §6.3).

### Ampliaciones (sprint 02)

Añaden, no cambian:

1. `PacketEntry.source: string` (por ejemplo `"common/SocketManager.java:257-279"`), además del
   comentario. Lo usa el informe de cobertura.
2. `PacketEntry.also?: readonly ServerPacket["kind"][]`: kinds adicionales que puede devolver la
   misma entrada (caso `GDM`: corto `map.data` y largo `map.dataFull`).
3. `out.login.version(v: string, lang?: string)`: `lang` por defecto `"es"`.
4. `ParseContext = { fighting: boolean }` en este sprint (se ampliará).

### Ampliaciones (sprint 04)

Añaden, no cambian:

- `out.login.nickname(nickname: string): string` devuelve el apodo en bruto, sin prefijo
  (`01-login/.../login/packet/ChooseNickName.java:10-45`; AS2 `Account.as:71-74`). Lanza
  `RangeError` si está vacío o contiene `|`, `\n`, `\r` o `\0`.

### Ampliaciones (sprint 11)

Añaden, no cambian:

- Kind `account.restrictions` (`AR<base 36>`): `{ kind: "account.restrictions"; value: number }`
  (`SocketManager.java:299-303`, `Player.java:1754-1760, 2391, 2427`). Acepta letras en mayúscula.
- `map.dataFull` (ya registrado en el sprint 02) no cambia. El emisor de `GD` es
  `out.game.mapFull()`; no hay `out.map.requestFull`.

### Ampliaciones (sprint 12)

Añaden, no cambian:

- Kind `map.objectFrames` (`GDF`): `{ kind: "map.objectFrames"; entries: { cell: number; frame: number; interactive?: boolean }[] }`
  (`SocketManager.java:1780-1797, 2604-2607, 2829-2893`, `GameMap.java:1671-1676`,
  `InteractiveDoor.java:178-201`). `GDF` solo da `entries: []`; las entradas vacías (`|` final de
  pelea) se ignoran; `interactive = (tercer campo === "1")` y sin tercer campo la clave no aparece;
  `cell` no entero o negativo, `frame < 1` o menos de dos campos dan `malformed`.

### Ampliaciones (sprint 13)

Añaden, no cambian. Tipos y registro en `packages/protocol/src/packets/actor.ts` (T1); parsers de T2.

- Kinds `actor.list` (`GM`) y `actor.direction` (`eD`):
  `{ kind: "actor.list"; entries: GmEntry[] }` en el orden recibido (el reducer las aplica de la última
  a la primera), `GmEntry = { op: "add" | "alter"; actor: ActorWire } | { op: "remove"; id }`, y
  `{ kind: "actor.direction"; id; dir }`.
- `ActorWire` es una unión por `type` (`player`, `npc`, `monsterGroup`, `monster`, `creature`,
  `merchant`, `collector`, `parkMount`, `prism`, `mutant`, `fighterPlayer`, `fighterMonster`,
  `fighterCollector`) con `cell`, `dir`, `id`, `raw` y los campos ya tipados: `Hex = number | null`,
  `GfxField`, `AccessoriesWire` (siempre 5 huecos), `AlignmentWire`, `GuildWire`, `MountWire`.
  `ParseContext.fighting` elige los formatos de pelea de jugador, monstruo y recaudador.
- El campo 18 del jugador es `speed` (Demonis manda `Player.getSpeed()`, con `-1` delante si está
  muerto), no los bits de restricción que lee el AS2.

### Ampliaciones (sprint 17)

Añaden, no cambian. Tipos en `packages/protocol/src/packets/{fight,control,fightActions}.ts` (T1);
parsers, `parseFightAction` y emisores de T2. Firmas y reglas de lectura en `docs/fight.md` §9 (T2).

- Kinds `fight.join` (`GJK`), `fight.places` (`GP`), `fight.positions` (`GIC`), `fight.positionError`
  (`GICe`), `fight.ready` (`GR`), `fight.start` (`GS`), `fight.turnList` (`GTL`), `fight.turnStart`
  (`GTS`, `total: number | null`), `fight.turnEnd` (`GTF`), `fight.turnReady` (`GTR`), `fight.turnStats`
  (`GTM`), `fight.actionsStart` (`GAS`), `fight.actionsEnd` (`GAF`), `fight.effect` (`GIE`),
  `fight.challenge` (`Gd`), `fight.challengeResult` (`GdOK`/`GdKO`), `fight.zone` (`GDZ`, varias
  entradas), `fight.end` (`GE`, `FightResult`), `fight.leave` (`GV`), `fight.closedNotice` (`FC`),
  `map.cellOverride` (`GDC`, varias entradas), `account.playedId` (`AI`/`Aa`, `source`),
  `account.leaderInfo` (`AB`), `spell.cooldown` (`SC`), `spell.launchedCooldown` (`SLA`), `spell.option`
  (`SLo`) y `demonis.controllableSummons` (`XC`).
- `FightAction` (unión con `t` discriminante) y `parseFightAction(type, params): FightAction`, pura y
  sin excepciones (`{ t: "unknown", error }` si los `params` no cuadran).
- `out.fight.{place, swap, moveControlled, ready, castSpell, weaponAttack, pass, leave, kick, challenge,
  acceptChallenge, refuseChallenge}` en `emit/fight.ts`.

### Ampliaciones (sprint 20)

Añaden, no cambian. Tipos de los paquetes y parsers en T3 y T4; contrato en `docs/heroes.md` §10
a §15.

- Kinds `heroes.team` (`YHT|<uuid>|<json>`, `feature/heroes/HeroTeamProtocol.java:29`) y
  `heroes.questTicket` (`YHQ|<id>|<ticket>`, `HeroQuestSync.java:61`); emisores
  `out.heroes.{teamRead, teamQuests, teamSets, teamConsumables, teamAction, questReplay}`.
- Grupo con los nombres del sprint 23: `party.invite` (`PIK`), `party.inviteError` (`PIE`),
  `party.create` (`PCK`), `party.leader` (`PL`), `party.members` (`PM`), `party.refused` (`PR`),
  `party.leave` (`PV`), `party.follow` (`PF+<id>` / `PF-`) e `info.highlight` (`IH`, posiciones
  del grupo; vacío las borra). Emisores `out.hud.{partyAccept,partyRefuse,partyLeave,partyKick,
  partyFollow,partyFollowAll,partyLocate}`.
- Intercambio con los nombres del sprint 22: `exchange.request` (`ERK`), `exchange.requestError`
  (`ERE`), `exchange.create` (`ECK`), `exchange.localMove` (`EMK`), `exchange.distantMove`
  (`EmK`), `exchange.ready` (`EK`), `exchange.leave` (`EV`).
- Inventario con los nombres del sprint 21: `item.add` (`OAKO`), `item.change` (`OCO`),
  `item.remove` (`OR`), `item.quantity` (`OQ`), `item.move` (`OM`). `Ow` **no** gana kind nuevo:
  sigue siendo `inventory.pods` (sprint 16; `docs/heroes.md` D12).
- `ItemInstance`, `ItemEffect` e `ItemRarity` (firma del sprint 21 T2) en
  `packages/protocol/src/items/itemString.ts` (tipos en T1); `parseItemString` y `parseItemList`
  en T4.

### Ampliaciones (sprint 23 T3)

Añaden, no cambian. Fuentes y diferencias con el sprint en `packages/protocol/src/packets/friends.ts`.

- Kinds `friends.list` (`FL`), `friends.add` (`FAK`), `friends.addError` (`FAE<c>`), `friends.remove` (`FDK`),
  `friends.removeError` (`FDE<c>`), `friends.spouse` (`FS`), `friends.notify` (`FO+`/`FO-`, también llega al entrar al
  mundo), `friends.enemyList` (`iL`), `friends.enemyAdd` (`iAK`, formato fijo heredado), `friends.enemyAddError`
  (`iAE<c>.`), `friends.enemyRemove` (`iDK`), `friends.enemyRemoveError` (`iDE<c>`). Entrada:
  `{account, online, name?, level?: number | null, alignment?, classId?, sex?, gfx?}` (`account` = seudónimo).
- Emisores `out.friends.{list, add, remove, notify, enemyList, enemyAdd, enemyRemove}` con `FriendRef`
  (`{kind: "name" | "account", value}` que se emite como `%` o `*`).

### Ampliaciones (sprint 23 T5)

Añaden, no cambian. Fuentes en `packages/protocol/src/packets/guild.ts` (formatos del informe `sprints/reports/sprint-23-t1.md`).

- Kinds `guild.createOpen` (`gn`), `guild.createClose` (`gV`), `guild.createResult` (`gC<K|Ea|Ean|Eae>`), `guild.stats` (`gS`, todo en
  base 36), `guild.info` (`gIG`), `guild.announce` (`gII`), `guild.members` (`gIM+`, 11 campos, ids y derechos en decimal; **`gIM-` no
  existe**), `guild.boosts` (`gIB`), `guild.farms` (`gIF`), `guild.houses` (`gIH+`), `guild.collectors` (`gITM+`),
  `guild.collectorAttack` (`gITp+`), `guild.collectorDefense` (`gITP+` / `gITP-`), `guild.collectorEvent` (`gT`),
  `guild.inviteResult` (`gJR`, `gJE<u|o|a|d|c>`, `gJKa`), `guild.invited` (`gJr`), `guild.joined` (`gJKj`) y `guild.kick`
  (`gKK`, `gKEa`, `gKEd`).
- Emisores `out.guild.{create, closeCreate, info, invite, accept, refuse, kick, profile, editNote, editAnnounce, boost, boostSpell,
  placeCollector}`.

### Ampliaciones (sprint 24)

Añaden, no cambian. Tipos en `packages/protocol/src/packets/{zaap,job,mount,house,exchange,heroes}.ts`
(T2 a T5) y registro en `packages/protocol/src/registry.ts`. Cada parser cita su origen Java.

- **Zaap** (`zaap.ts`, T2): `zaap.list` (`WC<mapaGuardado>|<mapa>;<coste>|...`, el primer campo es el
  mapa de guardado), `zaap.zaapiList` (`Wc<mapaActual>|<mapa>;<precio>|...|`, con `|` final),
  `zaap.close` (`WV`), `zaap.zaapiClose` (`Wv`) y `zaap.error` (`WUE`).
- **Oficios** (`job.ts`, T3): `job.craftResult` (`Ec`: `{ ok: true; templateId }` con `EcK;<plantilla>`,
  o `{ ok: false; reason: "invalid" | "failed" }` con `EcEI` y `EcEF`), `job.craftRepeat` (`EA0` al
  empezar, `{ event: "start" }`; `Ea<n>` al acabar, `{ event: "end"; result: "done" | "interrupted" | "broken" }`)
  y `job.harvestEnd` (`YHQ|<mapa>|<celda>|<acción>`, `{ mapId, cell, actionId }`). `YHQ` comparte
  prefijo con `heroes.questTicket` (`YHQ|<id>|<ticket>`): `packets/heroes.ts` los reparte por la forma.
- **Información** (`job.ts`, T3): `info.quantity` (`IQ<jugador>|<cantidad>`, `{ actorId, quantity }`)
  e `info.objectSign` (`IO`: `{ actorId, success, templateId }`; `IO<id>|+<plantilla>` éxito,
  `IO<id>|-` receta no válida, `IO<id>|-<plantilla>` fallo).
- **Montura** (`mount.ts`, T4): `mount.equipped` (`Re+<montura>`, `Re-` o `ReEr`, con `error`),
  `mount.description` (`Rd<montura>`), `mount.ride` (`Rr+`/`Rr-`, `riding`), `mount.xp` (`Rx<porcentaje>`),
  `mount.name` (`Rn<nombre>`), `mount.park` (`Rp<mapa>|<dueño>;<precio>;<tamaño>;<objetosMax>;<gremio>;<emblema>;0`),
  `mount.parkSale` (`RD<mapa>|<precio>|0`) y `mount.parkClose` (`Rv`).
- **Establo y cercado** (`mount.ts`, T4): `exchange.stableMove` (`Ee+`/`Ee~` añade o bebé, `Ee-<id>`
  quita) y `exchange.parkMove` (`Ef+<montura>` entra, `Ef-<id>` sale).
- **Casas** (`house.ts`, T5): `house.properties` (`hP`), `house.owned` (`hL+`), `house.saleDialog`
  (`hCK<id>|<precio>`), `house.saleSet` (`hSK<id>|<precio>`), `house.close` (`hV`), `house.guild`
  (`hG`, con `rights` en decimal) y `house.code` en tres formas: `{ mode: "enter" | "set"; digits }`
  (`KCK0`/`KCK1`), `{ wrong: true }` (`KKE`) y `{ close: true }` (`KV`).
- **Intercambio** (`exchange.ts`, T4): el campo opcional `mounts?: { stable, paddock }` de
  `exchange.create` solo existe en `ECK16|<establo>~<cercado>`.

**Desviaciones frente al spec** (`client/sprints/sprint-24-sistemas-mundo.md`, «Ampliaciones de contratos»):

- No hay `job.craftMove` (`Em`) ni `job.harvest`. El objeto creado en el taller llega como `EmKO+`
  (`exchange.distantMove`, sprint 22) y los ingredientes con `EMKO` (`exchange.localMove`, sprint 22); la
  recolección usa `move.action` con tipo 501 (`GA;501`) del sprint 14. Razón en
  `client/packages/game-core/src/state/craft.ts:6-19`.

### Ampliaciones (sprint 25)

Añaden, no cambian. Tipos y parsers en `packages/protocol/src/packets/hdv.ts` (T2), emisores en
`packages/protocol/src/emit/hdv.ts` (`out.hdv`). Formatos verificados con `fixtures/golden/hdv/` y
`sprints/reports/sprint-25-t1.md`; cada parser cita su origen Java.

- **Mercadillo nativo**: `exchange.hdvTemplates` (`EHL<tipo>|<id>;…`), `exchange.hdvLines`
  (`EHl<id>|<línea>|…`, línea `<idLínea>;<efectos>;<p1>;<p10>;<p100>;<idModelo>`, `f186` pasa a `rarity`),
  `exchange.hdvPrice` (`EHP`), `exchange.hdvLineUpdate` (`EHm-<línea>` / `EHm+<línea con '|'>`),
  `exchange.hdvTemplateUpdate` (`EHM-<id>`) y `exchange.hdvSearch` (`EHSK` / `EHS`, `found`).
- **Modo venta**: `exchange.hdvOffers` (`EL` con el intercambio de tipo 10 abierto, ofertas
  `<idLínea>;<lote>;<idModelo>;<efectos>;<precio del lote>;<horas>` separadas por `|`),
  `exchange.hdvOfferAdded` (`EmK+<idLínea>|<lote>|<idModelo>|<efectos>|<precio>|<horas>`, respuesta a
  `EMO+`) y `exchange.hdvOfferRemoved` (`EmK-<idOferta>`, respuesta a `EMO-`). `EL` sigue siendo
  `exchange.list` con cualquier otro tipo (entrada con `also: ["exchange.hdvOffers"]`).
- **Demonis**: `demonis.hdvHistory` (`YHV`), `demonis.hdvMarket` (`YHM`, `mode: "H" | "M"`) y
  `demonis.itemSet` (`YIS`), todos con `reqId`, `playerId` y `status`; los campos de datos solo existen con
  `status: "ok"`.
- **`exchange.create`** gana `hdv?: HdvInfo` (`{ mode: "buy" | "sell", lots, types, tax, levelMax,
  maxAccountItems, sellHours }`), solo en `ECK10` (venta) y `ECK11` (compra); el campo `-1` de la cabecera se descarta.
- **Emisores** `out.hdv`: `types`, `lines`, `price`, `buy(lineId, lot, price)`, `search`,
  `sell(guid, lot, price)`, `withdraw(offerId, quantity)`, `history`, `sales`, `market`, `itemSet`. `lot` es el
  tamaño en unidades (1, 10 o 100); el emisor lo traduce al código 1/2/3 del protocolo. Lanzan `RangeError`
  fuera del rango que acepta el servidor (días ∉ {1,7,30}, origen ∉ 0..2, página, búsqueda codificada > 64,
  línea > 60/420/80).
- `parseEffectsWithRarity` (`items/itemString.ts`): efectos sin `f186` más la rareza, para `EHl`, `EHm`, `EL` y `EmK+`.

**Desviaciones frente al spec** (`sprints/sprint-25-hdv-moderno.md`): `EHM` también acepta `+`;
`EHl` a secas (sin id) es `templateId: null`; las `prices` de una línea son `[p1, p10, p100]` con `null`
para el lote que no existe; la tasa llega como `number` (porcentaje).

### Ampliaciones (sprint 26)

Añaden, no cambian. Tipos y parser en `packages/protocol/src/packets/fm.ts` (T2), emisores en
`packages/protocol/src/emit/demonis.ts` (`out.demonis`). Fuente: `feature/maging/ModernFmRuntime.java:42-143`.

- **Kind `demonis.fm`** (`YFM|<json>`, JSON de `URLEncoder.encode` con `+` sustituido por `%20`):
  `FmPacket { owner, session|null, seq|null, status: "ready"|"confirmed"|"refused"|"uncertain",
  notice|null, runes: FmRuneStock[]|null, equipment: FmEquipment[]|null, result: FmResult|null }`.
  `session`, `seq`, `runes` y `equipment` son `null` en el `refused` previo a la sesión; `result`
  (`object`, `before`, `rune`, `effect`, `outcome` SC/SN/EC, `source` bank/inventory) solo con `confirmed`.
  `guid` se convierte a número; los efectos de `FmObject` van sin `f186`; `schema !== 1` o JSON roto es `malformed`.
- **Emisores** `out.demonis.fmRead()` (`YFM|S`), `fmAttempt(session, seq, objectGuid, runeTemplate,
  signatureGuid)` (`YFM|C|…`, 7 campos) y `fmClose(session)` (`YFM|X|<session>`). Lanzan `RangeError` si un
  número no cumple `^[0-9]{1,15}$`, si `session` no cumple `^[0-9a-f-]{36}$` o si la línea pasa de 250 caracteres.

### Ampliaciones (sprint 30)

Añaden, no cambian (T8, ciclo día/noche; `docs/daynight.md`). Tipos y parsers en
`packages/protocol/src/packets/basic.ts`, emisor en `packages/protocol/src/emit/basic.ts`.

- **Kind `basic.serverTime`** (`BT<ms>`): `{ ms }`, el valor tal cual (`Date.getTime() + 3600000`,
  `02-game/src/game/GameClient.java:2255-2261`).
- **Kind `basic.date`** (`BD<año>|<mes 0-11>|<día>`): `{ year, month, day }` (`GameClient.java:2255-2259`).
- **Emisor** `out.basic.date()` (`BD`): el servidor contesta `BD` y `BT`; es la única forma de recibir `BT`.
- Sin golden: ninguna captura de `fixtures/golden/` tiene `BT` ni `BD` (el Flash solo pide `BD` con `As`
  tras 60 s); el formato sale del Java.

### Ampliaciones (sprint 42)

Añaden, no cambian (donaciones; protocolo en `../docs/donaciones.md`, «Protocolo»). Tipos y parsers en
`packages/protocol/src/packets/demonis/donations.ts`; golden en `fixtures/golden/demonis/donations-shop.jsonl`.

- **Kind `donations.shopList`** (`EY<plantilla>;<efectos>;<puntos>|...`): `{ entries: PointsShopEntry[] }`
  con `PointsShopEntry { templateId, effects: ItemEffect[], points }`. Los efectos usan el parser de
  objetos (`parseItemEffects`); el último `|` sobra y `EY` a secas es una tienda vacía
  (`server/game/src/kernel/Boutique.kt:21-48`).
- **Kind `donations.balance`** (`EYP<saldo>`): `{ balance }`, entero que puede ser negativo.
- **Kind `donations.received`** (`EYD<puntos>|<saldo>`): `{ points, balance }`.
- **Kind `donations.support`** (`EYC<código>|<url>`): `{ code, url }`.
- `EY` va seguido de un dígito y `EYP`/`EYD`/`EYC` de una letra: el registro despacha por el prefijo más
  largo, así que ninguno pisa al otro; `EY` seguido de otra letra es `malformed`.
- `ECK20|1` (abrir la tienda) no es kind nuevo: lo parsea `exchange.create`. Sin emisores nuevos:
  `.boutique` sale como chat general (`out.chat.say`), la compra es `out.exchange.buy` y el cierre
  `out.exchange.leave`.
- Sin captura real: el servidor de donaciones es de Pippop y el Flash no lo conocía; el golden sale de
  `Boutique.kt` y de `docs/donaciones.md`.

### Ampliaciones (sprint 44)

Añaden, no cambian (Kolizeum con fantasmas y liga mensual; protocolo en `../docs/pvp-fantasma.md`,
«Protocolo»). Tipos y parsers en `packages/protocol/src/packets/demonis/league.ts`; emisores en
`src/emit/league.ts`; golden en `fixtures/golden/demonis/league.jsonl`. Paquetes propios de Pippop con el
prefijo `YKZ|`: cada tipo es una entrada del registro con el prefijo completo (`YKZ|R`, `YKZ|C`...).
Campos separados por `|`, listas con `~` y subcampos con `;`. El parser es estricto: un código, un modo, un
perfil o una división desconocidos dan `malformed`, y `YKZ|E`, `YKZ|D` y `YKZ|L` exigen el signo (`+12`,
`-9`) en el cambio de Elo.

- **Kind `league.score`** (`YKZ|R|<temporada>|<elo>|<división>|<victorias>|<derrotas>|<ataquesHoy>|<ataquesMax>|<posición>`):
  `{ season, rating, division, wins, losses, attacksToday, attacksMax, position }`; `season` es `AAAA-MM`,
  `division` va de 0 (Bronce) a 5 (Leyenda) y `position` 0 es «sin combates».
- **Kind `league.ghostConfig`** (`YKZ|C|<perfil>|<hechizos>`): `{ profile: "a" | "d" | "r", spells: number[] }`
  con hasta 3 ids (`"141,161"`; vacío si ninguno).
- **Kind `league.queue`** (`YKZ|S|<estado>|<segundos>`): `{ status: "idle" | "live" | "ghost", seconds }`.
- **Kind `league.match`** (`YKZ|M|<modo>|<idRival>|<nombre>|<clase>|<nivel>|<elo>|<división>`): `{ mode:
  "live" | "ghost", opponentId, name, classId, level, rating, division }`; llega antes del `GJK`.
- **Kind `league.result`** (`YKZ|E|<modo>|<ganado>|<cambio>|<elo>|<división>`): `{ mode, won, change, rating,
  division }`.
- **Kind `league.defense`** (`YKZ|D|<atacante>|<clase>|<nivel>|<ganado>|<cambio>|<elo>|<división>`): `{
  attacker, classId, level, won, change, rating, division }`; `won` es del fantasma.
- **Kind `league.defenses`** (`YKZ|L|<fecha>;<atacante>;<clase>;<nivel>;<ganado>;<cambio>~...`): `{ entries:
  { at, attacker, classId, level, won, change }[] }`; `YKZ|L|` (o `YKZ|L`) es la lista vacía.
- **Kind `league.ranking`** (`YKZ|T|<ámbito>|<filtro>|<página>|<total>|<filas>`): `{ scope: "g" | "d" | "c",
  filter: number | null, page, total, rows }` con `rows: { position, playerId, name, classId, level, rating,
  division, wins, losses }[]`. El filtro va vacío en `g` (`null`) y relleno en `d` y `c`. Se toma `total`
  como número de filas de toda la clasificación (la página es de 20).
- **Kind `league.profile`** (`YKZ|P|<id>|<nombre>|<clase>|<nivel>|<elo>|<división>|<victorias>|<derrotas>|<histórico>`):
  `{ playerId, name, classId, level, rating, division, wins, losses, history }` con `history: { season,
  division, position }[]` de la temporada más reciente a la más vieja. El título («Leyenda de noviembre de
  2026») no viaja: lo compone la UI con `seasonTitle(division, season)`.
- **Kind `league.reject`** (`YKZ|X|<código>`): `{ code }` con `disabled`, `level`, `limit`, `fight`, `busy`,
  `queued`, `none` o `notfound`.
- **Emisores** `out.league`: `info()` (`YKZ|I`), `join()` (`YKZ|J`), `leave()` (`YKZ|Q`),
  `configure(profile, spells)` (`YKZ|C|<perfil>|<ids>`, lanza `RangeError` con un perfil desconocido o más de
  3 hechizos), `ranking(scope, filter, page)` (`YKZ|T|...`, el filtro `null` solo en `g`) y
  `profile(playerId)` (`YKZ|P|<id>`). Los seis están en `OUT_REGISTRY` y en `EMIT_CASES`.
- Sin captura real: el servidor de la liga es de Pippop y no hay Java de Demonis que citar; el golden sale
  de `docs/pvp-fantasma.md` (`source` de cada entrada: `docs/pvp-fantasma.md (Protocolo); feature/league/`).

## C4. Núcleo de sesión (`@dc/game-core`)

```ts
export interface SessionState {
  sessionId: SessionId;
  phase: "idle" | "login" | "queue" | "serverPick" | "charPick" | "entering" | "world" | "closed";
  account: AccountState | null;
  character: CharacterState | null;      // id, nombre, clase, nivel, colores, accesorios...
  map: MapState | null;                  // id, ancho, alto, celdas decodificadas, fondo, capabilities
  actors: ReadonlyMap<number, Actor>;    // por id de actor (negativos = mobs/PNJ)
  fight: FightState | null;
  stats: StatsState | null;
  inventory: InventoryState;
  spells: SpellsState;
  party: PartyState | null;
  social: SocialState;                   // sprint 23 T3/T5: friends, enemies, notifyOnConnect, spouse, guild, guildInvite, guildCreate, guildResult, loaded
  chat: ChatState;
  exchange: ExchangeState | null;
  dialog: DialogState | null;
  demonis: DemonisState;                 // funciones propias (YH*, ZHA, ZPR, YFM...)
  pending: PendingState;                 // GA en curso, GKK pendientes, timeouts
}
export function reduce(state: SessionState, packet: ServerPacket, now: number): SessionState; // puro
export interface Session {
  readonly id: SessionId;
  getState(): SessionState;
  subscribe(listener: (s: SessionState) => void): () => void;
  do(intent: Intent): IntentResult;      // única puerta de salida de paquetes
}
export function createSession(opts: { id: SessionId; transport: Transport; lang: LangData; clock: Clock }): Session;
```

- **Intenciones:** objetos `{ type: "moveTo", cell }`, `{ type: "castSpell", spellId, cell }`,
  `{ type: "passTurn" }`, `{ type: "say", channel, text }`... Cada sprint añade las suyas en
  `game-core/src/intents/<familia>.ts`. `IntentResult = { ok: true } | { ok: false; reason }`;
  si la regla local dice que no, la intención no se envía.
- **Reloj inyectado** (`Clock`): los reducers nunca llaman a `Date.now()`; así los
  escenarios grabados son deterministas.
- **Héroes:** `game-core/src/heroes/` contiene `HeroesManager` (reglas de D §2.3) sobre
  `Map<SessionId, Session>`. Ninguna otra parte del código asume una sola sesión.

### Ampliaciones (sprint 03)

Añaden, no cambian. `packages/game-core/src/clock.ts` define el `Clock` que se inyecta:

```ts
export type TimerHandle = { readonly id: number };
export interface Clock { now(): number; setTimeout(fn: () => void, ms: number): TimerHandle; clearTimeout(h: TimerHandle): void }
export const systemClock: Clock;
export interface FakeClock extends Clock { advance(ms: number): void; runUntilIdle(): Promise<void>; pending(): number }
export function createFakeClock(startMs?: number): FakeClock;
```

### Ampliaciones (sprint 04)

Añaden, no cambian. Código en `packages/game-core/src/{state,reducers,session,intents,lang}`.

```ts
// state/types.ts
export interface ServerEntry { id: number; state: number; completion: number; canLog: boolean }
export type CharacterSummary = PacketOf<"char.list">["characters"][number];
export interface LoginErrorInfo { code: string; version?: string; ban?: { days: number; hours: number; minutes: number } }
export interface AccountState {
  name: string; language: "es" | "fr" | "en"; nickname: string | null; community: number | null;
  isGm: boolean; secretQuestion: string | null; queuePosition: number | null; needsNickname: boolean;
  servers: readonly ServerEntry[]; serverCharacters: readonly { id: number; characters: number }[];
  subscriptionMs: number | null; selectedServerId: number | null;
  gameEndpoint: { host: string; port: number } | null; ticket: string | null;
  characters: readonly CharacterSummary[] | null;
  autoSelect: { serverId: number | null; characterId: number | null };
  lastError: LoginErrorInfo | null; serverError: { code: string; servers: readonly number[] } | null;
  lastCreateError: string | null; lastDeleteError: boolean; lastSelectError: boolean;
}
export interface CharacterState { id: number; name: string; level: number; classId: number; sex: number; gfx: number; colors: readonly [number, number, number]; itemsWire: readonly ItemWire[] }
export interface MapState { id: number; date: string; keyHex: string; loaded: boolean }  // el sprint 11 lo amplía y conserva keyHex y loaded
export interface LinkState { role: "login" | "game" | null; status: LinkStatus | "idle"; detail: string | null }
export interface LinkEvent { role: "login" | "game"; status: LinkStatus; detail?: string; expected: boolean }
export function reduceLink(state: SessionState, ev: LinkEvent, now: number): SessionState;   // pura
// SessionState gana `link: LinkState`; Session gana `dispose(): void`;
// createSession({ id, transport, lang, clock, loginEndpoint? }), loginEndpoint por defecto 127.0.0.1:1135.
export type IntentFailure = "phase" | "invalid" | "notFound" | "dead" | "limit" | "notGm" | "unavailable";
// IntentResult = { ok: true } | { ok: false; reason: IntentFailure }
```

Máquina de fases (`idle` -> `login` -> `queue` -> `serverPick` -> `charPick` -> `entering` -> `world`, y
`closed`), respuestas automáticas (`autoReplies(prev, next, packet): Effect[]`) e intenciones del
sprint: ver `sprints/sprint-04-login-entrada.md`. Los campos de `SessionState` que aún no rellena nadie
llevan un tipo provisional con el comentario `// lo detalla el sprint N` (`actors`, `fight`, `stats`,
`inventory`, `spells`, `party`, `chat`, `exchange`, `dialog`, `demonis`, `pending`).

Reglas del runtime que no dependen del transporte (revisión final del sprint 04):

- `LinkEvent.expected` solo es `true` para el `closed` del enlace de login con
  `account.gameEndpoint !== null` (traspaso tras `AYK`, lo inicie quien lo inicie). Cualquier otro
  cierre, también los que pide la propia sesión (`ATK1`, sin credenciales), deja la fase en
  `closed` con su `lastError`: ninguna fase previa al mundo queda sin enlace.
- La sesión no supone que `close` emita `closed` de forma síncrona (con el puente de Electron, retirado en el sprint 43, llegaba por IPC). Atribuye cada evento al enlace al recibirlo y descarta las líneas de un enlace que ya
  pidió cerrar y todo lo de un enlace abierto por una intención `login` anterior.
- `dispose()` cierra también un enlace que sigue en la cola antiflood sin haber emitido `connecting`.

### Ampliaciones (sprint 11)

Añaden, no cambian. Código en `packages/game-core/src/{state,map,reducers}`.

```ts
export interface MapHeader { id: number; date: string; keyHex: string; loaded: boolean; error?: string }
export interface MapGridData {
  width: number; height: number; cellCount: number; irregular: boolean;   // cellCount = cells.length
  backgroundId: number; musicId: number; ambianceId: number; outdoor: boolean; capabilities: number;
  cells: ReadonlyArray<CellData>;
}
export type MapState = MapHeader | (MapHeader & MapGridData);   // solo cabecera entre el GDM corto y el completo
export function selectMapGrid(state: SessionState): (MapHeader & MapGridData) | null;
// CharacterState gana `restrictions: number` (0 hasta el primer AR)
export function selectCanMoveAllDirections(state: SessionState): boolean;   // (restrictions & 0x2000) != 0
export function buildMapState(packet: PacketOf<"map.dataFull">, fallbackKey?: string):
  { ok: true; grid: MapGridData } | { ok: false; error: string };            // no lanza MapDataError
```

Tras cada `GDM` corto la sesión envía `GD` y después `GI` (orden fijo). Un `GDM` completo de otro
mapa, o fuera de `entering`/`world`, se ignora; si no se puede decodificar (tampoco con la clave del
`GDM` corto) la cabecera conserva `error` y no hay rejilla. Un `mapData` de longitud par y solo
hexadecimal se trata como cifrado (el servidor lo deja así si su descifrado lanza,
`GameMap.java:153-163`).

### Ampliaciones (sprint 12)

Añaden, no cambian (semántica en `packages/world/README.md` §4):

```ts
// MapHeader gana (obligatorios en las dos variantes de MapState):
objectFrames: ReadonlyMap<number, number>;          // GDF: frame 1-based por celda
objectInteractive: ReadonlyMap<number, boolean>;    // GDF: interactividad por celda
// packages/game-core/src/selectors/world.ts
export function selectWorldModel(state: SessionState): WorldModel;           // referencialmente estable
export function diffWorld(prev: WorldModel, next: WorldModel): WorldDiff[];
```

Todo `GDM` corto deja los dos mapas vacíos y el completo los conserva; un `GDF` con `map === null`
se ignora y uno que no cambia nada devuelve el mismo estado. `WorldMapModel`, `WorldModel` y
`WorldDiff` están en `packages/game-core/src/world/types.ts` (ver C7). `diffWorld` emite un
`map.objectFrame` cuando cambia la entrada de `GDF` de la celda (su valor o su presencia: una entrada
nueva con frame 1 cuenta, porque fija el frame de un `random_variant` o un `anim_loop`) o su
interactividad efectiva (revisión final del sprint 12; antes comparaba el frame efectivo `?? 1`).

Intención `{ type: "requestMap" }` (T7, `packages/game-core/src/intents/basic.ts`): en fase
`entering` o `world` con `map !== null`, efecto `send GD` (`02-game/src/game/GameClient.java:6343-6344`)
y, si la cabecera tiene `error`, lo quita para que la pantalla vuelva a «cargando»; en otro caso,
`{ ok: false, reason: "phase" }`. La usa el botón «Reintentar» del área del juego.

### Ampliaciones (sprint 13)

Añaden, no cambian. Tipos en `packages/game-core/src/actors/types.ts` (T1); reducer, lang y
selectores de T3. Semántica en `packages/world/README.md` §15.

```ts
export interface Actor { id: number; cell: number; dir: number; kind: ActorKind; wire: ActorWire; addedSeq: number }
export interface ActorLook { gfxId; scaleX; scaleY; colors: LookColors; accessories: readonly (ResolvedAccessory | null)[]; mount: MountLook | null; noFlip }
export interface ResolvedAccessory { templateId: number; symbol: string; frame: number | null }
export interface MountLook { modelId: number; gfxId: number; colors: LookColors; riderGfxId: number }
export interface FollowerLook { look: ActorLook; childIndex: number; linkedTo: "actor" | "previous"; role: "follower" | "groupMember" }
export interface ActorLabel { lines: readonly string[]; title?: string; stars?: number; color: number }
export interface ActorLang { itemLook; npcName; monster; mountModel; collectorName; text }   // adaptador sobre LangData
createActorLang(lang): ActorLang; selectActorLook(actor, lang, warn?); selectActorFollowers(actor, lang);
selectActorLabel(actor, state, lang); clearActorsOnNewMap(prev, next); selectWorldActors(state, lang)
selectWorldModel(state, lang?)   // lang opcional: sin él, actors vacío
```

- `SessionState.actors` guarda `Actor`. `addedSeq = 1 +` el mayor de los actores presentes (0 si no hay):
  no hace falta un contador en el estado. Un `GDM` corto de otro mapa vacía `actors`; del mismo mapa
  los conserva (`Game.as:543-557`).
- `ActorLang.text` sustituye `%1`, `%2`... (`DofusTranslator.getText`), no `#1`.

### Ampliaciones (sprint 14)

Añaden, no cambian. Código en `packages/game-core/src/{movement,intents/move.ts}`; paquetes en
`packages/protocol/src/{packets/move.ts,emit/move.ts,emit/demonis.ts}`.

```ts
// C3: kind "move.action" = { gaId: number | null; type: number; actorId: number | null; params: string }  (prefijo GA)
// out.move.{request(path), ack(gaId), cancel(gaId, cell), useObject(cell, skill)};  out.demonis.{cancelAutopilot(), attackGroup(groupId)}
// C4 (T3):
export interface ActorMovement { gaId: number | null; cells: readonly number[]; startedAt: number; mode: MoveMode; mounted: boolean; timeline: MoveTimeline }
export interface ActorAnim { name: string; loop: boolean; until: number | null }
// Actor gana: movement: ActorMovement | null; anim: ActorAnim | null
export interface OwnMoveState { status: "idle" | "transmitting" | "moving"; gaId: number | null; transmittedAt: number | null; lastRequestAt: number | null; lastResult: "ok" | "rejected" | "refused" | "timeout" | null }
export interface PendingAck { gaId: number; dueAt: number; kind: "move" | "action" }
export interface PendingState { move: OwnMoveState; acks: readonly PendingAck[]; awaitingBn: number }
export type LocalEvent = { type: "move.requested"; at: number } | { type: "move.cancelled"; gaId: number; cell: number } | { type: "ack.sent"; gaId: number } | { type: "move.timeout" };
export function reduceLocal(state: SessionState, ev: LocalEvent, now: number): SessionState;   // puro
export function createMoveScheduler(opts: { clock: Clock; send(line: string): void; apply(ev: LocalEvent): void }): MoveScheduler;  // { sync(state), dispose() }
export function selectOwnLogicalCell(state: SessionState, now: number): number | null;
// Intent { type: "moveTo"; cell } ; IntentResult = { ok: true; moved?: boolean } | { ok: false; reason }
// IntentFailure gana "fight" | "noMap" | "busyMapChange" | "busy" | "unwalkable" | "noPath" | "tooFast"
```

- `reduce` enruta `move.action` y `basic.noop`. El `GKK` lo envía el planificador de la sesión
  (`createSession` lo engancha en `notify()`) con el `Clock` de la sesión, no el renderer: los héroes
  en segundo plano cierran sus movimientos. 5 s en `transmitting` disparan `move.timeout`.
- `Session.do` aplica estado y efectos también cuando la intención devuelve `ok: false` (el clic
  `tooFast` o `unwalkable` ya envió `GKE` y `YAC`); en los rechazos de siempre el estado no cambia
  y no hay efectos.
- `PendingState` pasa de tipo provisional a esta forma; `createInitialState` lo inicializa.
- Puerta de salida (sprint 29 T6, pregunta abierta 2 resuelta): `OutboundGate`
  (`session/outboundGate.ts`, `close(reason, allow)`/`open()`) vive en `createSession` y sigue a
  `demonis.gladiatrool.awaiting`: cerrada mientras haya una transacción de Gladiatrool sin `YGS`.
  Si una intención aceptada produce un envío (`send`, `sendSpaced` o `command`) que `allow` no
  permite (solo `YGA|view`), `Session.do` la descarta entera, sin cambiar el estado, y devuelve
  `{ ok: false, reason: "gladiatroolPending" }`; nada retenido se reenvía al abrir. Las respuestas
  automáticas a un paquete (`GD`/`GI`, `YEQ`, `QL`) no pasan por la puerta. Los envíos de los
  temporizadores de la sesión (acuses `GKK`, `Gt`/`GC1` del planificador, cola de comandos y
  envíos separados) que vencen con la puerta cerrada se retienen y salen en orden al abrirla
  (revisión T6); se descartan si la sesión sale del mundo. El `cs` «Gladiatrool : Resultado SQL
  incierto…» abre o mantiene una espera `server-pending` y pide `YGA|view`; una espera abierta por
  el servidor (`unexpected-bn`, `server-pending`) solo la cierra un `YGS`. Reintentos de
  `YGA|view` cada 3 s (hasta 5) con el reloj de la sesión; `CreateSessionOptions.gladiaRequestId`
  inyecta el generador de `requestId`.

Interacción con objetos (T4, `packages/game-core/src/{intents/move.ts,interactive/objectMenu.ts}`):

```ts
// Intent gana: { type: "useObject"; cell; skillId } | { type: "attackGroup"; groupId } | { type: "showTriggers" }
// IntentResult = { ok: true; moved?: boolean; cells?: readonly number[] } | { ok: false; reason }   // `cells`: salida de showTriggers
selectObjectMenu(state, lang, cell, mods: { shift: boolean; rightClick: boolean }): ObjectMenu   // { kind: "menu" | "direct" | "cell" | "later", ... }
selectTriggerCells(state): number[]            // celdas `isTrigger` del mapa actual; [] sin rejilla
selectCurrentJobSkills(state): ReadonlySet<number>   // vacío hasta el sprint 24 (oficios y herramienta equipada)
```

- `useObject` envía `YAC` y `GA500<celda>;<skill>` desde una celda vecina (decisión provisional de T4);
  `attackGroup` envía `[GKE]`, `YAC`, `[GA001]` y `YAM|<groupId>`; `showTriggers` no envía nada y devuelve las celdas en
  `IntentResult.cells`.

### Ampliaciones (sprint 17)

Añaden, salvo lo marcado como **cambio**. Tipos en `packages/game-core/src/state/fight.ts` (T1);
contrato completo (fases, invariantes F1 a F8, integración con `actors`, firmas de T2 a T7) en
`docs/fight.md`.

```ts
// state/fight.ts: FightPhase, FightTeam, FighterKind, FighterState, FightTurn, FightControlledInfo,
// FightSummons, FightBuffEffect, FightChallenge, FightZone, SpellCastState, FightMarker, FightEvent,
// FightState, PendingFightState, DuelState; FIGHT_EVENTS_MAX, FIGHT_CAST_CLOSE_MS,
// FIGHT_READY_CAST_GUARD_MS, FIGHT_DIE_ANIM_MS
// SessionState gana: lastFightResult: FightResult | null; duel: DuelState | null
// PendingState gana: fight: PendingFightState   // passQueued, castOpenSince, gameCreateDue, lastReadyAt, fightCount
// PendingAck.kind gana "fightMove" (su GKK no recibe BN: ack.sent no suma awaitingBn)
// StatsState gana: range: number                // total del efecto 117 de As (poBonus)
createFightState(fightKey: string): FightState  // state/initial.ts
selectFight(state); selectPlayedId(state): number | null; selectPlayedFighter(state): FighterState | null  // selectors/fight.ts
// intents/types.ts: FightIntent (13 intenciones, fuera de Intent hasta T6), SpellCastFailure,
// IntentFailure gana SpellCastFailure | "notMyPlace" | "occupied" | "ready" | "notAlly" | "noMp" |
// "tooSoonAfterReady" | "sameMap" | "noDuel"; IntentResult gana queued?: boolean
```

- **Cambio:** `FightState` deja de ser el provisional del sprint 16 (`id`, `spectator?`, `self?`).
  `spectator` pasa a obligatorio y `self` desaparece: `selectDisplayedHp` y `selectApMp` leen
  `selectPlayedFighter` (máximo de PV del `As` hasta el primer `GTM`). `FightSelf` ya no existe.
- T5 añade `reduceFightPacket`, `reduceFightAction`, `reduceControl`, `reduceFightEnd`,
  `clearEndedFight`, `syncFightersFromActorList` y `fighterKindOf`; T6 los selectores restantes, las
  intenciones, `handleIntent(state, intent, now, lang?)` y los `LocalEvent` `fight.passSent`,
  `fight.castTimeout` y `fight.gameCreateSent` (firmas en `docs/fight.md` §9).

### Ampliaciones (sprint 18)

Añaden, no cambian. Contrato completo en `docs/fight-ui.md` (§7 y §10).

```ts
// packages/game-core/src/selectors/fightView.ts, fightFx.ts, fightLog.ts, fightResult.ts (firmas T1, cuerpos T2)
selectPlacementView(state): PlacementView; selectTimeline(state, lang): TimelineRow[]; selectTurnRemainingMs(state, now): number | null
selectSpellBar(state, lang, now): SpellBarEntry[]; selectSpellPreview(state, lang, spell: number | "weapon", hoverCell): SpellPreview
selectMovePreview(state, hoverCell): MovePreview; fightFxCommands(events, state, lang): FxCommand[]
fightLogLines(events, state, lang): FightLogLine[]; selectFightResultView(result, state, lang): FightResultView
// ChatLineKind gana "fight" (grupo info, --c-chat-info); ChatPart gana { t: "fightResult"; v: string }
// packages/game-core/src/fight/settings.ts: clave settings.fight del almacén (C2)
export interface FightSettings { resultMode: "full" | "compact"; creatures: boolean; advancedLos: boolean; selfCastKey: "Alt" | "Control" | "Shift" }
export const DEFAULT_FIGHT_SETTINGS; // full, false, true, Alt
export function readFightSettings(raw: unknown): FightSettings;
```

- `settings.fight` lo guarda la app (`apps/web/src/renderer/hud/fightSettings.ts`, mismo patrón que
  `settings.chat`); el núcleo no lo lee.
- Las líneas de pelea no van a `ChatState`: las guarda un registro de la app por sesión y se mezclan con
  `selectChatLines` (`docs/fight-ui.md` §7).

### Ampliaciones (sprint 19)

Añaden, no cambian. Tipos en `packages/game-core/src/heroes/types.ts` (T1); arquitectura,
invariantes I1 a I7, firmas de T2 a T9 y desviaciones en `docs/heroes.md`.

```ts
// heroes/types.ts: HeroRow (con lastError), HeroCharacter, HeroTurn, HeroStatus, HeroEvent (unión por
// type: character, prestige, world, fight-start, fight-end, turn-start, turn-end, disconnect; todos con
// sequence), HeroNotice, HeroState, HeroSessionView, HeroesSnapshot, HeroesManager, OpenerArgs,
// HeroOpener, HeroCloser, ConnectOptions, HeroesManagerOptions, HeroesManagerEvents, HeroCard,
// HeroCardContext, persistencia (HeroesRoster, RosterSlot, Composition, HeroesPreferences,
// HeroesControls, ParseResult<T>, HeroesStore), ShortcutKey, ShortcutAction, AudioBus, AudioRoute,
// HeroLauncher y sus deps; constantes PRIMARY_SESSION_ID, HERO_SESSION_IDS, HERO_PROFILE_KEYS,
// PROFILE_KEY_RE, CHARACTER_ID_RE, HEROES_LIMITS, HERO_EVENT_TYPES, HERO_NOTICE_TEXTS,
// HERO_STATE_LABELS, HEROES_PANEL_SHORTCUT
createHeroesManager({ limit?, opener, closer, clock }): HeroesManager            // T2
deriveHeroEvents(prev: SessionState, next: SessionState, seq: () => number): HeroEvent[]  // T3
selectHeroCard(state: SessionState, ctx: { lang: LangData; now: number }): HeroCard        // T3
parseRoster, putComposition, deleteComposition, rosterWithSessions, parsePreferences,
parseControls, heroesStore(store)                                                // T4
cleanControls, matchShortcut(controls, key: ShortcutKey), cycle, selectSlot, selectLast, selectLeader  // T4
routeAudio(route: AudioRoute, snapshot: HeroesSnapshot): boolean                   // T6
createHeroLauncher({ manager, sessions, secrets, roster, clock }): HeroLauncher    // T5 (connectTeam)
// intents/heroes.ts: HeroesEnableIntent { type: "heroesEnable" } → "YHQE1", una vez por conexión y
// solo tras ASK (marca demonis.heroesEnabled; GameClient.java:411)
```

- Las funciones lanzan `not implemented` hasta que su tarea las implemente; la intención
  `heroesEnable` y los valores por defecto (`EMPTY_HEROES_ROSTER`, `DEFAULT_HEROES_PREFERENCES`,
  `DEFAULT_HEROES_CONTROLS`) ya están hechos.
- `game-core` no ve el DOM: `matchShortcut` recibe `ShortcutKey` (`code`, `keyCode?`, `ctrlKey`,
  `altKey`, `shiftKey`), en el que encaja un `KeyboardEvent`.
- C1, C2 y C7 se usan tal cual (`open`/`close` con la cola antiflood, `secrets`, `store`,
  `showSession`).

### Ampliaciones (sprint 20)

Añaden, salvo lo marcado como **cambio**. Tipos en `packages/game-core/src/heroes/types.ts` y
`state/heroTeam.ts` (T1); arquitectura, invariantes I8 a I13, firmas de T3 a T12 y desviaciones
D10 a D26 en `docs/heroes.md` §10 a §15.

```ts
// state/heroTeam.ts (reexportado por heroes/types.ts): HeroTeamAction, PlanAction, HeroTeamRequestKind,
// ActionStatus, HeroTeamLocalReason, HeroTeamSnapshot (foto read), HeroTeamFight, HeroTeamFighter,
// HeroTeamSet, HeroTeamConsumable, HeroTeamReply, HeroQuestTicket, HeroTeamState, HERO_TEAM_LIMITS, HERO_TEAM_UUID_RE
// SessionState.demonis.heroTeam = { replies: ReadonlyMap<string, HeroTeamReply> /* FIFO 32 */, questTickets: HeroQuestTicket[] /* FIFO 8 */ }
// state/types.ts: PartyState { leaderId: number | null; leaderName: string | null; members: ReadonlyMap<number, PartyMember>; invite: PartyInvite | null }
//   PartyMember { id, name, gfx, colors, accessories, hp: { cur, max }, level, initiative, prospection }
//   ExchangeState { type; peerId?; phase: "requested" | "open" | "closing"; requestedBy?; local: ExchangeSide<ExchangeLocalItem>;
//                   distant: ExchangeSide<ExchangeDistantItem>; ready: { local, distant }; result?: "done" | "cancelled"; lastError: string | null }
//   InventoryState.items: ReadonlyMap<number, ItemInstance>   // ItemInstance de @dc/protocol (sprint 21)
selectHeroFightView(state): HeroFightView | null   // selectors/heroFight.ts (hecho en T1)
// HeroFightView = { fightKey; phase: "placement" | "active" | "ended"; actorId: number | null; turnSerial; ownFighterId; controlledId: number | null; spectator }
createTeamClient({ session, clock, uuid }); createTeamDashboard({ manager, clients, clock }); translateServerMessage(fr)   // T3
deriveHeroFightEvents(prev, next, seq); turnAttention({ notice, focused, name })                                          // T5
createTeamPlanner({ manager, clients, dashboard, prefs, clock, uuid }); planStages(kind, loot) /* hecho */                  // T6
formationTarget(input: FormationInput): number | null                                                                      // T7
createWorldFollow({ manager, sessions, clients, dashboard, prefs, clock })                                                 // T8
createInventoryTransfer({ manager, sessions, clock })                                                                      // T9
createQuestSync({ manager, sessions }); createTeamPreparation({ manager, sessions, clock })                                 // T10
// intents/types.ts (fuera de Intent hasta T3, T4 y T10): HeroTeamIntent = heroTeamRead{uuid} | heroTeamQuery{uuid, what} |
//   heroTeamQuests{uuid, token, page} | heroTeamAction{uuid, action, seq, args} | heroQuestReplay{characterId, ticket} | teamCommand{command}
// ExchangeIntent = requestTrade{playerId} | acceptTrade | offerItem{guid, quantity} | toggleReady | leaveExchange
```

- **Cambio:** `DemonisState` deja de ser `Record<string, unknown>` y pasa a interfaz con
  `heroTeam` obligatorio (vacío en `createInitialState`) más marcas sueltas por conexión
  (`heroesEnabled`, `prestige`). `PartyState`, `ExchangeState` e `ItemInstance` dejan de ser
  provisionales. Nadie llenaba `inventory.items`, así que el cambio de `ItemInstance` no toca datos.
- `FightState.turnSerial` y `controlledId` ya existían (sprint 17); no cambian.
- `Clock` se usa tal cual (`setTimeout` devuelve `TimerHandle`, `clearTimeout`); los tests usan
  `createFakeClock` y nunca `sleep`.
- Las funciones lanzan `not implemented` hasta que su tarea las implemente.

### Ampliaciones (sprint 24)

Añaden, no cambian. `SessionState.world` (`WorldSystemsState`, `state/world.ts`) reúne los campos de
T2 a T5; intenciones en `intents/{zaap,craft,mount,house}.ts`; motivos de rechazo en `intents/types.ts`.

```ts
// state/world.ts
export interface WorldSystemsState extends HouseSystemsState, CraftSystemsState {
  zaap: ZaapState;     // state/zaap.ts: ZaapOpenState | null
  mount: MountState;   // state/mount.ts
  park: ParkState;     // state/mount.ts: ParkInfo | null
}
```

- **Zaap y zaapi** (`zaap`, `state/zaap.ts`): `kind: "zaap" | "zaapi"`, `saveMapId?` (solo en el zaap),
  `currentMapId`, `entries: ZaapDestination[]` (`{ mapId, cost }`), `pending` (destino pedido con `WU`/`Wu`),
  `pendingAt` (el `now` del envío, para la regla de silencio de 5 s), `error`. Constantes
  `ZAAP_SILENCE_TIMEOUT_MS`, `ZAAP_UNAVAILABLE_ERROR` y `ZAAP_TIMEOUT_ERROR`.
- **Montura** (`mount`, `state/mount.ts`): `equipped: Mount | null`, `riding`, `xpShare` (0 a 90) y
  `lastDescription` (extra: último `Rd` pedido).
- **Cercado** (`park`, `state/mount.ts`): `mapId`, `owner` (`0` en venta, `-1` público), `price`, `size`,
  `maxObjects`, `guild`, `stable`, `paddock` y `saleDialog: { mapId, price } | null` (el `RD` abierto hasta
  el `Rv`). `PARK_EXCHANGE_TYPE = 16` (`ECK16`). **Desviación:** el spec ubica `ParkState` en `state/park.ts`;
  vive en `state/mount.ts`.
- **Casas** (`HouseSystemsState`, `state/house.ts`): `houses: ReadonlyMap<number, HouseInfo>` (`houseId`,
  `ownerPseudo`, `forSale`, `guild`, `owned`, `guildRights`), `houseDialog: { houseId, price } | null`,
  `codePad: { mode, digits, wrong, target: "house" | "trunk" } | null`, `codeWrongCount` (extra: veces
  que llegó `KKE`) y `lastSkill` (extra: última skill enviada con `GA500`, decide el `target`).
- **Taller** (`craft: CraftState | null`, `state/craft.ts`): `skillId`, `slots`, `ingredients` (guid a
  cantidad), `templates` (extra: guid a plantilla, para cuando la pila se agota), `result`, `repeat`
  (`{ total, done } | null`), `pendingRepeat` (extra: `n` pedido con `EMR`), `repeatEnd` (extra),
  `noRecipe` (extra), `crafted` (extra), `lastRecipe` (receta del último `EcK`, la usa `EL`).
- **Recolección** (`harvest: HarvestState | null`, `state/craft.ts`): `cell`, `startedAt`, `durationMs`,
  `endedAt` y `lastGain`.

Intenciones nuevas (`type` de cada una):

- `intents/zaap.ts`: `useZaap { mapId }` (`WU`), `useZaapi { mapId }` (`Wu`) y `closeZaap` (`WV` o `Wv`,
  según la ventana). Rechazos posibles: `phase`, `fight`, `notFound`, `invalid`, `busy`, `current` y `kamas`.
- `intents/craft.ts`: `addIngredient { guid, quantity }` (`EMO+`), `removeIngredient { guid, quantity }`
  (`EMO-`), `craft` (`EK`), `craftRepeat { times }` (`EMR<n>`, 1 a 999), `stopRepeat` (`EMr`) y
  `replayLastCraft` (`EL`). Rechazos posibles: `phase`, `fight`, `notFound`, `busy`, `invalid` y `limit`.
- `intents/mount.ts`: `toggleRide` (`Rr`), `setMountXpShare { percent }` (`Rx`, 0 a 90), `renameMount { name }`
  (`Rn`), `castrateMount` (`Rc`), `freeMount` (`Rf`), `describeMount { id, time? }` (`Rd` o `Rp`),
  `moveStableMount { move, id }` (`Er`: `fromCertificate`, `toCertificate`, `equip`, `unequip`),
  `moveParkMount { move, id }` (`Ef`: `toPark`, `toStable`), `buyPark` (`Rb`), `sellPark { price }` (`Rs`) y
  `closeParkDialog` (`Rv`). Rechazos posibles: `noMount`, `notMountable`, `occupied`, `unavailable`, `invalid`,
  `notFound`, `fight` y `phase`.
- `intents/house.ts`: `submitCode { code }` (`KK0`/`KK1`), `closeCode` (`KV`), `buyHouse` (`hB`),
  `sellHouse { price }` (`hS`), `closeHouseDialog` (`hV`) y `leaveHouse` (`hQ`). Rechazos posibles:
  `unavailable`, `invalid`, `phase` y `fight`.

Motivos de rechazo nuevos en `IntentFailure` (`intents/types.ts`, bloque «Sprint 24»): `noMount`,
`notMountable` (montura sin capacidad de montar) y, en el zaap, `kamas` (no alcanza el coste) y `current`
(destino igual al mapa actual). El resto de motivos que usan estas intenciones ya existían.

### Ampliaciones (sprint 25)

Añaden, no cambian. Estado en `state/hdv.ts`, reducers en `reducers/hdv.ts`, intenciones en `intents/hdv.ts` y
selectores de vista en `selectors/hdv.ts`; el detalle y las firmas están en `sprints/reports/sprint-25-t2t5.md`.

- `ExchangeState.hdv?: HdvState`: existe solo mientras dura el intercambio `ECK10`/`ECK11` (estado nuevo en
  cada apertura). Campos: `info`, `type`, `soulType`, `templates`, `selected`, `lines` (por `lineId`),
  `average`, `pendingBuy`, `lastMessage`, `searchFound`, `templatesPending`, `linesPending` y
  `sell: { offers, listed, session }`. `EHl` y `EHP` solo se aplican si son del modelo seleccionado; `EHL`, si es
  de la categoría abierta. `templatesPending` va de `EHT`/`EHS` a su `EHL` (o a un `EHS` sin resultado) y
  `linesPending` de `hdvSelect`/`hdvSearch` a su `EHl` (o `EHM-`); la vista los da como `loadingModels` y
  `selected.loadingLines` (sprint 25 T6).
- `DemonisState.hdv: DemonisHdvState`: `nextReqId` (contador por sesión desde 1), una ranura por clase
  (`history`, `sales`, `market`, `itemSet`) con `reqId`, `query`, `status`, `data`, `sentAt`, `retried`, `dueAt` y
  `resend`, la caché `itemSets` por modelo y `lastSentAt` por ventana del servidor. Solo cuenta la respuesta
  del último `reqId` de cada clase.
- Eventos locales (`movement/local.ts`): `hdv.retryDue` y `hdv.sent`; los atiende `movement/scheduler.ts`
  (reintento único tras `busy` y envíos diferidos de `YIS`).
- Intenciones (`intents/hdv.ts`): `hdvOpenType { category }`, `hdvSelect { templateId }`, `hdvBuy { lineId, lot }`,
  `hdvSearch { category, templateId }`, `hdvSell { guid, lot, price }`, `hdvWithdraw { offerId }`,
  `hdvHistoryPage { page }`, `hdvSalesQuery { page, days, itemType, search }` y
  `hdvMarketQuery { templateId, days, source }`. Rechazos: `phase`, `fight`, `invalid`, `notFound`, `busy`,
  `kamas` y `limit` (ya existían). **Desviación:** el campo del tipo de objeto se llama `category` o `itemType`
  porque `type` es el discriminante de la intención.
- `hdv/rules.ts`: `hdvTax(price, tax)` (aritmética `float` de Java, truncada), `hdvLotIndex`, `isHdvLot`.
- (T7) `hdvSwitchMode { mode: "buy" | "sell" }` manda `ER11`/`ER10` con el mercadillo abierto en el otro modo;
  el servidor cierra el intercambio con `EV` y abre el nuevo (`GameClient.java:5644-5647, 5694-5699`). Selectores
  `selectHdvSellable(state, index)` (bolsa del modo venta: sin equipar, de los tipos del `ECK10`, con los lotes que
  permite la cantidad), `selectHdvMarketQuery(state)` (consulta de la última `YHM … M`) y
  `hdvMarketSeries(data, days)` (cubetas continuas de 1 h o 1 día con el precio medio por unidad y los totales).

### Ampliaciones (sprint 26)

Añaden, no cambian. Estado en `state/fm.ts`, intenciones en `intents/fm.ts`, conductor en `fm/series.ts` y vista en
`selectors/fm.ts`; el detalle está en `sprints/reports/sprint-26-t4t5.md`.

- `DemonisState.fm: FmState | null`: existe solo con un `ECK3` cuya skill está en `FM_WORKSHOP_TYPES` (talleres de
  forjamagia) y lo borran el `EV` y cualquier otro intercambio. Campos: `skillId`, `expectedType`, `phase`
  (`opening`, `ready`, `attempting`, `refusedLocked`, `uncertain`, `native`), `session`, `seq` (el último recibido, nunca
  se supone 0), `runes`, `equipment`, `selected`, `notice`, `history` (máximo 200) con `historyTotal`, `series`
  (`active`, `done`, `stopReason`), `pending` (`seq`, `sentAt`, `resent` y los tres datos del `C`) y `readPending`
  para el reenvío único de `YFM|S`. Solo cuenta un `demonis.fm` del personaje de la sesión; un `confirmed` con un
  `seq` ya visto (copia reenviada) se ignora y `uncertain` y `native` son pegajosos.
- `reduceFm` se aplica antes del reducer del taller nativo. Mientras `fm.phase !== "native"`, el reducer del
  `CraftState` (sprint 24) no reacciona a `exchange.distantMove`, `job.craftResult` ni `job.craftRepeat`: el `craft`
  se crea con el `ECK3`, no abre resultado y la ventana `craft` solo debe verse con `phase === "native"` (T7). La mesa
  (`exchange.localMove`, `EMKO+`/`EMKO-`) sí se sigue, porque tras cada intento moderno el servidor deja el objeto en
  ella (`JobAction.java:1807`); `fmToModern` exige vaciarla (revisión final del sprint 26).
- Intenciones: `fmRead`, `fmSelectObject { guid }`, `fmSelectRune { template }`, `fmSelectEffect { effectId }`,
  `fmSelectSignature { guid | null }`, `fmAttempt`, `fmSeriesStart`, `fmSeriesStop { reason? }`, `fmToNative`,
  `fmToModern`, `fmClose` y `fmClearHistory`; las del conductor son `fmResend`, `fmReadResend` y `fmTimeout`.
  Motivos de rechazo nuevos en `IntentFailure`: `noWorkshop`, `selection`, `exhausted`, `uncertain`, `locked`,
  `nativeBusy` y `jobLevel` (más `tooFast` y `busy`, que ya existían).
- `fm/series.ts`: `nextFmStep(fm, now)` (pura: `attempt`, `resend`, `timeout`, `readResend` o `null`) y
  `attachFmSeriesDriver(session, clock, { active? })`, que devuelve `{ detach(), setActive(boolean) }`; el host de
  Héroes llama a `setActive(false)` cuando la sesión deja de ser la activa y la serie para con `session`.
- `selectFmView(state, lang, text?)` (`selectors/fm.ts`) devuelve `FmView | null`. Los textos del historial son las
  claves `fm.*` de `packages/ui/src/i18n/es.json`; `game-core` trae la misma tabla en `FM_TEXTS` y un test de la UI
  comprueba que coinciden.
- Escenario de réplica `fixtures/scenarios/sprint26-fm.jsonl` (goldens `fm/*` re-numerados, más un `uncertain`
  sintético) y su test `scenario sprint26-fm reduces to snapshot`.

### Ampliaciones (sprint 30)

Añaden, no cambian. Todo puro, sin DOM; los tipos y las funciones salen de `@dc/game-core`.

```ts
// packages/game-core/src/audio/ (formas de assets-out/audio/index.json: C6, sprint 30)
export interface AudioIndex { version: 1; effects; effectNames; musics; musicNames; ambiances; ambianceNames; missing: number[] }
export interface ResolvedSound { id: number; file: string; volume: number; loop: boolean }
export interface AudioMapState { musicId: number; ambianceId: number }   // lo que usa de MapState
export interface AmbientNoise { effectId: number; at: number }           // `at` en ms del reloj inyectado

// sounds.ts: número o texto numérico = id; texto = effectNames[nombre.toUpperCase()]. null si no existe o está en `missing`
export function resolveSound(nameOrId: string | number, index: AudioIndex): ResolvedSound | null;
// music.ts: musicId > 0 y presente en `musics`; si no, null (se mantiene la que suena: lo decide el AudioManager)
export function selectMusic(state: AudioMapState, index: AudioIndex): ResolvedSound | null;
export function selectAmbiance(state: AudioMapState, index: AudioIndex): (AudioAmbiance & { id: number }) | null;
// ambient.ts: at = now + (minDelaySec + rng() * (maxDelaySec - minDelaySec)) * 1000;
// effectId = noises[floor(rng() * noises.length)]; rng se consume primero para el retardo. null sin ruidos
export function nextAmbientNoise(ambiance: AudioAmbiance, rng: () => number, now: number): AmbientNoise | null;
```

### Ampliaciones (sprint 30, T4: atajos)

`game-core/src/shortcuts/` (puro, sin DOM), exportado desde `@dc/game-core`:

- Tipos: `Binding { key, ctrl, shift, alt }` (`key` es la tecla canónica), `ShortcutBindings = Record<actionId, { main: Binding | null, alt: Binding | null }>`,
  `Context = "world" | "chatInput" | "dialog" | "codePad" | "fm" | "all"`, `KeyLike { code, key, ctrlKey, shiftKey, altKey, metaKey }` (un `KeyboardEvent` encaja tal cual),
  `ShortcutDef` (`id`, `category`, `defaults`, `context`, `whileTyping`, `fixed`, `hold`, `fightOnly`, `flashId?`) y `ActiveContext { active: Context[], typing: boolean }`.
- Registro: `SHORTCUT_ACTIONS` (lista inmutable, 64 acciones) y `DEFAULT_SHORTCUTS`. Defectos de la distribución 3 de `SSK`; el test
  `registry defaults match lang SSK layout 3` los compara. Acciones nuevas frente al lang: `openOptions` (`O`), `openJobs` (`J`), `replyLastWhisper` (`R`) y el
  alternativo `Space` de `passTurn`. `whileTyping` sale de `!o` del lang salvo `toggleFightInfos` y las de `codePad`, que fija el sprint.
- `canonicalKey(e): string | null` (letra latina en mayúscula si `code` es `KeyX` y `key` es una letra A a Z; si no, `code`; `null` si es solo un modificador),
  `eventToBinding(e): Binding | null` (`null` con `Meta`), `formatBinding(binding, layoutMap?)` en español.
- `matchBinding(e, binding)` (modificadores exactos, `Meta` nunca coincide), `sameBinding(a, b)` y `resolveAction(e, ctx, shortcuts): string | null`.
  Precedencia: contextos específicos en el orden de `ctx.active`, luego `all`, luego `world`. Con `typing` solo cuentan las acciones `whileTyping` y, además,
  nunca una combinación sin Ctrl ni Alt que escriba un carácter (letra, dígito, `Space`): así el `Space` alternativo de `passTurn` no pasa turno al escribir.
  Un id ausente de `shortcuts` usa su defecto.
- `validateBindings(shortcuts, heroesControls): { conflicts: { a, b, binding }[], fixed: string[] }`. `b` es otra acción o `heroes.next|previous|last|leader|slot1..8|panel`
  (`Alt+H` reservado; los atajos de `heroes.controls` en formato `Alt+2` se convierten a `Binding`; `portraitModifier` no cuenta). Dos acciones chocan si sus
  contextos se solapan (`all` con cualquiera). `fixed` lista las acciones fijas cambiadas o vacías.

### Ampliaciones (sprint 30, T3: ajustes)

`game-core/src/settings/` (puro), exportado desde `@dc/game-core`:

- `SettingsV1`, `DEFAULT_SETTINGS` (congelado), `SettingPath` (`"audio.music"`, `"shortcuts"`, `"shortcuts.<acción>"`, `"rememberedAccount"`) y `SettingValue<P>`.
- `parseSettings(raw, heroesControls = DEFAULT_HEROES_CONTROLS) → { settings, errors: { path, reason }[] }`. Nunca lanza; sin `version` es v1; claves desconocidas
  se descartan sin error; tipo erróneo o fuera de rango vuelve al defecto con error. `shortcuts` conserva solo ids de `SHORTCUT_ACTIONS`, valida cada `Binding`
  (`null` vale) y pasa por `validateBindings`: un conflicto entre acciones se conserva sin error; una acción fija cambiada vuelve a su defecto con error.
  Rangos: `uiScale` `"auto"` o 0.75 a 2 en pasos de 0.05; `fpsCap` 30, 60 o 0; `creaturesMode` 0 a 64; `audio.*` 0 a 100; `chat.opacity` 20 a 100 (defecto 70);
  `combat.selfCastKey` `"Alt" | "Control" | "Shift"` (defecto `"Alt"`); `chat.generalWarned` sin control en la UI.
- Migración previa a la validación (solo rellena claves nuevas ausentes): `chat.showTime` a `chat.timestamps`; `fight.resultMode === "compact"` a `combat.lightEndFight`;
  `fight.creatures === true` a `combat.creaturesMode = 1`; `fight.advancedLos` a `combat.highlightTargets`; `fight.selfCastKey` a `combat.selfCastKey`.

### Ampliaciones (sprint 30, T8: hora del servidor)

Añaden, no cambian (T8). Estado en `packages/game-core/src/state/serverTime.ts`.

- `WorldSystemsState.serverTime: ServerTimeState { offsetMs: number | null; requestedAt: number | null }`:
  `basic.serverTime` guarda `offsetMs = BT - now` (el `now` del `Clock` que recibe `reduce`).
- `serverNow(state, clockNow): number | null` (exportada): hora del servidor en la escala de `BT`.
- Intención `requestServerTime` (fase `world`): manda `BD` y anota `requestedAt`; rechaza con `busy` si ya
  hay `BT` o una petición de menos de 60 s. La lanza el mundo de la app (`useDaylight`) solo en mapas
  exteriores con el ciclo activo; la sesión no la manda sola, así que el bot y las réplicas envían lo mismo
  que antes.

### Ampliaciones (sprint 42)

Añaden, no cambian (donaciones). Estado en `packages/game-core/src/state/donations.ts`, selectores en
`selectors/donations.ts` e intenciones en `intents/donations.ts`.

- `DemonisState.donations: DonationsState { shop: PointsShopEntry[] | null; balance: number | null;
  support: { code, url } | null; lastDonation: { points, balance, count } | null }`. `reduceDonations` va
  al final de `reduce`: `donations.shopList`, `donations.balance`, `donations.received` (suma 1 a
  `lastDonation.count`, para repetir el aviso) y `donations.support`. `exchange.create` de tipo 20 borra
  `shop` (el `EY` llega detrás) y `char.selected` lo borra todo.
- La tienda abierta es `SessionState.exchange` con `type === POINTS_SHOP_EXCHANGE` (20) en fase `open`.
  `selectPointsShop(state): PointsShopView { open, loaded, articles, balance, negative, buyError,
  buyErrorCount, support }` y `canAffordPoints(view, points)` (con saldo negativo nunca).
- Intenciones `pointsShopOpen` (`.boutique` por la cola de comandos del sprint 27, clave
  `donations.boutique`; rechaza `fight` y `busy`) y `pointsShopBuy { templateId, quantity? }` (`EB` con
  `ECK20` abierto; rechaza `invalid`, `notFound` si el artículo no está y `kamas` si el saldo no llega o es
  negativo). El cierre es `leaveExchange` (`EV`). `EBK`/`EBE` siguen siendo `exchange.buyOk`/`buyError`.
- `Intent` gana `DonationsIntent`; `IntentFailure` no cambia.

### Ampliaciones (sprint 44)

Añaden, no cambian (Kolizeum con fantasmas y liga). Estado en `packages/game-core/src/state/league.ts`,
selectores en `selectors/league.ts` e intenciones en `intents/league.ts`.

- `DemonisState.league: LeagueState { score, ghost, queue: { status, seconds, receivedAt }, match, result:
  { ..., count }, missedDefenses, liveDefenses, ranking, rankingRequest, profile, profileRequest, lastReject:
  { code, count }, notices, lastNoticeId }`. `reduceLeague(state, packet, now)` va al final de `reduce`:
  `league.score`, `league.ghostConfig`, `league.queue` (guarda `now` en `receivedAt` para contar los
  segundos entre paquetes; empezar a buscar olvida el rival anterior), `league.match`, `league.result`
  (borra `match`), `league.defense` (se apila en `liveDefenses`), `league.defenses`, `league.ranking` y
  `league.profile` (cierran la petición en vuelo si coinciden) y `league.reject` (`notfound` cierra las
  peticiones). `char.selected` lo borra todo.
- `notices` es la lista de las 10 últimas tostadas (`match`, `result`, `defense`, `missed`, `reject`), cada
  una con `id` creciente; la UI enseña las que aún no ha mostrado. `league.defenses` con filas deja un solo
  aviso `missed` con el resumen (cuántas, victorias, derrotas y suma del Elo).
- `selectLeague(state, now): LeagueView { enabled, score, attacksLeft, nextDivisionRating, ghost, ownSpells,
  queue: { status, seconds, secondsToGhost }, match, result, defenses, ranking, rankingLoading, profile,
  profileLoading, inFight }`. `queue.seconds` suma al último `YKZ|S` el tiempo de sesión transcurrido y
  `secondsToGhost` (solo en `live`) cuenta atrás de `LEAGUE_GHOST_WAIT_SECONDS` (30). `defenses` junta las
  de la sesión (`at: null`) y las de la ausencia. `leagueClassName(classId, lang)` resuelve la clase.
- Intenciones `leagueInfo` (`YKZ|I`), `leagueJoin` (`YKZ|J`; rechaza `phase`, `fight` en combate y `busy` ya
  en la cola o con un intercambio o diálogo abiertos), `leagueLeave` (`YKZ|Q`; `invalid` sin cola),
  `leagueConfigure { profile, spells? }` (`YKZ|C`; `invalid` con un perfil desconocido, más de 3 hechizos,
  repetidos o que el personaje no tenga), `leagueRanking { scope, filter?, page? }` (`YKZ|T`; `invalid` si
  el filtro no cuadra con el ámbito o la página es negativa; anota `rankingRequest`) y `leagueProfile {
  playerId }` (`YKZ|P`; anota `profileRequest`). El servidor decide el resto (nivel, ataques de hoy).
- `Intent` gana `LeagueIntent`; `IntentFailure` no cambia.
- UI: ventana `KolizeumWindow` (`packages/ui/src/panels/league/`) abierta desde la fila «Kolizeum» del menú
  «+» (`PlusWindowId` `"league"`), con el host `apps/web/src/renderer/panels/LeagueHost.tsx` (pide `YKZ|I`
  al abrir) y las tostadas de `apps/web/src/renderer/league/LeagueNotices.tsx`.

## C5. Rejilla y reglas (`@dc/game-core/rules`)

Constantes (R §1): `CELL_W = 53`, `CELL_H = 27`, `LEVEL_H = 20`; número de celdas
`w*h + (w-1)*(h-1)`. Funciones con estos nombres exactos:

```ts
cellToScreen(cellId, mapWidth, groundLevel): { x: number; y: number }   // px Flash
cellToXY(cellId, mapWidth): { x: number; y: number }                     // coordenadas lógicas
distance(a, b, mapWidth): number                                         // Manhattan lógica
neighbor(cellId, dir, mapWidth, cellCount = Infinity): number | null    // dir 0..7; filtro de borde del cliente
decodeCell(chars10: string): CellData                                    // P §7.3 / A §4.2
decryptMapData(hex: string, key: string): string                         // P §7.2
encodePath(cells: number[], mapWidth): string; decodePath(s: string): PathStep[]  // R §2.2
findPath(map: PathMap, from, to, opts: { fight: boolean; diagonals: boolean; maxSteps?: number; blockers?: ReadonlySet<number> }): number[] | null
lineOfSight(map, from, to, occupied: ReadonlySet<number>): boolean       // algoritmo del SERVIDOR (R §4.6)
zoneCells(zone: string, center, origin, mapWidth): number[]              // R §4.7
```

### Ampliaciones (sprint 11)

Añaden, no cambian:

```ts
// PathMap = { width; cellCount; cells: ReadonlyArray<CellData> }   (MapState con rejilla lo cumple)
xyToCell, cellToCode, codeToCell, expandPath(steps, mapWidth, cellCount): number[] | null,
directionBetween, directionFromPixels, opposite, to4, directionDeltas, spriteYOffset(cell: { height }),
rootY(cellId, mapWidth, groundLevel), cellCountFor(w, h), decodeMapData(plain): CellData[], MapDataError
```

Semántica de `findPath` (A* del cliente Flash, `sprints/sprint-11-nucleo-mapa.md` «A* del cliente»,
comprobado contra el bytecode de `Pathfinding.pathFind` en la revisión final del sprint 11):

- Devuelve las celdas **sin** la de origen; `from == to` da `[]`; origen o destino fuera de
  `[0, cellCount)`, o sin camino, dan `null`.
- `maxSteps` limita el coste base acumulado (`g`: 1.5 los pasos `a, c, e, g`, 1 el resto); por
  defecto 500. En pelea se pasa `maxSteps = PM`.
- `fight: true` exige `diagonals: false`: el servidor invalida `a, c, e, g` en pelea
  (`PathFinding.java:705-728`). Fuera de pelea, `diagonals = selectCanMoveAllDirections(state)`.
- Las celdas `movement 0` no se descartan (cuestan +1000) y la reconstrucción corta antes de la
  primera: con destino `movement 0` o detrás de una barrera puede devolver un tramo parcial. Quien
  llama decide si lo envía (el Flash no calcula caminos hacia destinos `movement 0`).
- `blockers` los calcula quien llama: en pelea, toda celda con luchador; fuera, solo otros
  jugadores. Fuera de pelea el destino ocupado sí se alcanza.

### Ampliaciones (sprint 12)

Añaden, no cambian (`packages/game-core/src/rules/picking.ts`):

```ts
export interface PickMap { width: number; cells: ReadonlyArray<Pick<CellData, "active" | "groundLevel" | "groundSlope">> }
export type CellPolygon = readonly [Point, Point, Point, Point];   // [izquierda, arriba, derecha, abajo]
cellPolygon(map: PickMap, cellId): CellPolygon     // CELL_COORD[groundSlope] + cellToScreen(cellId, width, groundLevel)
pickCell(map: PickMap, x, y): number | null        // celdas activas de id mayor a menor; borde = dentro; sin máscara
```

### Ampliaciones (sprint 17)

Añaden, no cambian (`packages/game-core/src/rules/{lineOfSight,zones,spellCast,reach,tackle}.ts`, T3 y
T4; firmas exactas en `docs/fight.md` §9):

```ts
lineOfSightTrace(map, from, to, occupied): LosTrace; lineOfSight(map, from, to, occupied): boolean   // algoritmo del servidor
zoneInfo(zone, center, origin, mapWidth, mapHeight, cellCount?): ZoneInfo   // ZoneInfo.targets: lista del servidor con repeticiones
zoneCells(zone, center, origin, mapWidth, mapHeight, cellCount?): number[]; isValidCoordinate(x, y, w, h)
serverHeight(cell): number; fightMovement(cell): number   // terreno moderno de la 1.8.102 (T3b)
applyModernTerrain(...); admitModernTerrain(...); modernFloorHeight(floor)
spellGrade(lang, spellId, level): SpellGradeData | null; effectivePoMax(poMin, poMax, poModifiable, poBonus)
spellCooldown(casts, spellId, interval): number; checkSpellCast(input: SpellCastInput): SpellCastResult
reachableCells(map, from, mp, occupied): ReadonlyMap<number, number>
tackleEscapeChance(agiM, escapeM, agiP, tackleP, tacklerHasState95?); enemiesAround(cell, w, cellCount, enemyCells); truncateAtTackle(cells, map, enemyCells)
```

`zoneInfo` y `zoneCells` llevan `mapHeight` obligatorio (los mapas modernos son 15x21; el 17 por defecto falseaba
`isValidCoordinate`) y `cellCount` opcional. `CellData` gana `modernHeight`, `modernFightWalkable` y
`modernRoleplayWalkable` (`null` en los mapas clásicos); la LdV lee `serverHeight` y las reglas de pelea
`fightMovement` (T3b, `docs/fight.md` §9).

## C6. Assets (`assets-out/`)

```
assets-out/
  manifest.json                   { version, pipelineVersion, sources:{<swf>:sha1}, files:{<ruta>:sha1}, scales:[2] }
  lang/<idioma>/manifest.json     A §5.3
  lang/<idioma>/<familia>.json
  maps/<id>_<date>.json           A §4.2 (mapData tal cual; se descifra en runtime)
  tiles/tiles.json                A §3.4
  tiles/atlas/{ground,object}-<n>.webp + .json
  backgrounds/<id>.webp
  sprites/<gfxId>/meta.json.gz    A §1.6 (modo "parts" o "baked"; schema 2, ver ampliaciones)
  sprites/<gfxId>/atlas-<n>.webp + .json
  accessories/<tipo>_<gfxId>/meta.json + atlas
  spells/<gfx>/meta.json + atlas  (+ program.json si es procedural o needsProgram, ver sprint 09)
  tiles/programs/<id>/            objetos procedurales de mapa: meta.json + program.json + atlas (sprint 09 T3)
  tiles/composed/<id>/            objetos animados de mapa por piezas: meta.json.gz + atlas (sprint 13 T9); índice tiles/composed/index.json
  items/<tipo>.webp + .json       iconos a 64 y 128 px
  icons/<nombre>.svg              iconos de UI (svgo)
  artworks/<grupo>/<id>.webp
  audio/index.json + audio/fx/<id>.mp3 + audio/music/<nombre>.mp3
  demonis/...                     contenido propio de Demonis convertido (JSON + WebP)
```

- Los atlas usan el **formato spritesheet de PixiJS** (`frames`, `meta.image`, `meta.scale`).
  `meta.scale = 2` hace que una unidad del mundo sea un px de Flash.
  Excepción: los atlas de iconos (`items/`, `spellicons/`, `demonis/bestiary/portraits-<n>`) llevan
  `meta.scale = "1"` (sus píxeles son los del icono).
- `backgrounds/index.json`: si un id está en la biblioteca de suelos y en `frigost_backgrounds`, el de
  `frigost_backgrounds` conserva la clave `<id>` y el de la biblioteca pasa a `ground/<id>`.
- **Las coordenadas de los JSON van en px de Flash** (twips / 20).
- **Línea de tiempo a 60 fps** para sprites, objetos y hechizos (A §0, `TRIPLEFRAMERATE`).
- **Zonas de color:** cada pieza con zona 1-3 se exporta como máscara blanca con su alfa; en
  runtime se pinta con `tint = color` (color plano). Con color `-1` se usa la textura
  original (A §1.4).
- El runtime solo lee `assets-out/` a través de `@dc/assets-runtime`, nunca directamente.

### Ampliaciones (sprint 08)

Añaden; la revisión T8 cambia además `sprites/<gfx>/meta.json` por `meta.json.gz` (schema 2). Fuente
de verdad: `tools/pipeline/schemas/{sprite-meta,accessory-meta}.schema.json`
(JSON Schema 2020-12); tipos en `tools/pipeline/src/sprites/types.ts`, validador con invariantes en
`src/sprites/schema.ts`, ejemplos en `src/sprites/examples.ts` y semántica completa (aplanado,
alcanzabilidad y runtime) en `tools/pipeline/src/sprites/README.md`.

```
  sprites/<gfx>/   riders/<gfx>/   creatures/<gfx>/   auras/<id>/     meta.json.gz + atlas-<n>.{webp,json}
  accessories/<tipo>_<gfx>/                                        meta.json + atlas-<n>.{webp,json}
```

- `meta.json.gz` = gzip del JSON `SpriteMeta` (schema 2 desde la revisión T8; lo lee `readSpriteMeta`
  en el pipeline y, en runtime, `DecompressionStream("gzip")` o zlib). El directorio de salida conserva
  el nombre del SWF (`sprites/2720a/`) y `gfxId` son sus dígitos.
- `SpriteMeta` = `{schema: 2, gfxId, kind: "sprite"|"rider"|"creature"|"aura", sourceSha1, authorFps,
  playFps: 60, mode: "parts"|"baked", special, specialReasons?, atlases, parts, subs, anims, dirs, mats, cxs, places, poses}`.
  Las auras (`clips/auras`, sin exports) tienen una sola animación `_root`.
- `parts` por clave: `<id>[r<ratio>]` pieza (`tex`, `res?`); `<id>[r<ratio>]z<1-3>[m]` pieza con zona
  (`tex`, `mask`, `zone`, `zoneSource`, `res?`; `m` = color de la montura). `res` (1,5..4) = la
  textura se rasterizó a escala `2 * res` porque una colocación la amplía: el runtime escala el
  sprite por `1 / res`; `h<id>` hueco (`accessorySlot`
  0-4, `side`, `hide?`, `fix?`); `c<id>` anclaje del jinete; `k<id>` anclaje del personaje llevado.
- Modo `parts`: cada animación y cada sub es una línea de tiempo `{frames, deadFrames, loops, boundsPx,
  events, track}` (+ `next` en animaciones). `frames` = último frame alcanzable + 1 (índices de
  Flash). `track[f]` = índice en `poses`; `poses[k]` = índices en `places` en orden de pintado;
  `places[k]` = pieza `{d, part, m, cx?, clip?, blend?, mf?, ml?}` o sublínea animada
  `{d, sub, i, m, cx?, clip?, blend?, name?, zone?, zoneSource?}` con su propia cabeza lectora
  (`subs[<charId>]`), donde `m`, `mf`, `ml` son índices en `mats` (6 números por matriz; a-d con 4
  decimales, tx y ty con 2) y `cx` es índice en `cxs`. `clip` = máscara de Flash (`clipDepth`).
- Todo sale en modo `parts` salvo los ficheros que no exigen piezas y en piezas perderían filtros
  (de colocación o del envoltorio del export), necesitarían más de 1.000 texturas, piezas de más de
  4.096 px o piezas que arakne no exporta (horneados, aviso `bakedFallback`). La máscara de una pieza es `<tex>m`: existe para toda pieza
  con zona propia y para toda pieza que dibuje una sublínea con `zone` heredada.
- Eventos: `sound`, `end`, `anim` (nombre en minúsculas), `goto {frame, label?, play, span?, draw?}`,
  `stop`, `play`, cada uno con `cond?` = conjunción de átomos `lastAnim`, `random` u `opaque`.
- Modo `baked`: `{frames, loopFrom, loops: {}, next, boundsPx, events, bakedFrames: [{tex, origin}]}`,
  reproducción grabada por ticks; `parts` y `subs` vacíos y `mats`, `cxs`, `places`, `poses` = `[]`.
- `AccessoryMeta` = `{schema: 1, symbol, type, gfx, inChain, source, sourceSha1, atlases, default,
  sides: {<etiqueta>: {tex, origin}}}` en `meta.json` sin comprimir. `default` es la etiqueta que
  cubre el frame 0, o `_0`.
- `@dc/assets-runtime` no puede importar `tools/pipeline` (dependency-cruiser): el sprint 13 copia los
  tipos o los adapta en `adapters/sprint08.ts`.

### Ampliaciones (sprint 09, T1)

Fuente de verdad: `tools/pipeline/schemas/effect-program.schema.json` (JSON Schema 2020-12); tipos en
`tools/pipeline/src/spells/ir.ts` (desde T3; `spike/ir.ts` lo reexporta); semántica de la máquina en
`docs/adr/0001-maquina-de-efectos.md`.

- `spells/<gfx>/program.json` (procedurales) = `EffectProgram` schema 1: `{schema: 1, gfx, swfVersion,
  caseInsensitive, fps, root, sprites, leaves, exports, blocks, functions}`. Líneas de tiempo con
  etiquetas `place`/`modify`/`remove`/`do` por frame (0-based, en orden de etiqueta; `pid` identifica
  la colocación), código con el pool de constantes resuelto y saltos como índices.
- Las hojas del programa (formas, morph por ratio, textos) se publican como piezas en el atlas del
  hechizo con los nombres del modo `parts` del sprint 08: `p<id>` y `p<id>r<ratio>`.
- `packages/effects-vm`: `createEffect(program, {level, angle, displayType, seed, params?, cellFrom?,
  cellTo?, x?, y?})`, ganchos `setOnInit`/`setOnEnterFrame` (`setProp`, `getProp`, `call`) y
  `step() -> {clips, events, done}` con `VisibleClip = {piece, m, cx?, mask?, masks?}` (matriz de mundo
  en el espacio del contenedor del efecto, orden de pintado) y eventos `end`, `remove`, `sound`,
  `timeout` (1.200 pasos).

### Ampliaciones (sprint 09, T2)

- `spells/<gfx>/meta.json` sigue `tools/pipeline/schemas/spell-meta.schema.json`; símbolos horneados
  `root`, `shoot`, `move`, `duplicate`, `effect` y `effet` (los iguales como `{alias}`); `gfx` entero
  o nombre del SWF; `leadIn`, `loopFrom`, `boundsPx` y `anchorOffset` por símbolo; `remove` con
  `scope: "clip"`; `needsProgram`, `randomized` y `special` por efecto. Detalle en
  `tools/pipeline/src/spells/README.md`.

### Ampliaciones (sprint 09, T3 y T5)

Fuente de verdad: `tools/pipeline/schemas/spell-meta.schema.json` (tipo `ProgramSymbol` en
`src/spells/types.ts`) y `tools/pipeline/src/spells/README.md` §8.

- `spells/<gfx>/meta.json` de un **procedural**: `program: "program.json"` y `symbols` con un
  `ProgramSymbol` `{program: true, frames}` por la raíz y por cada export de `shoot`, `move`,
  `duplicate`, `effect` y `effet` que exista; sin `bakedFrames`, `events` ni `loopFrom` (`end`,
  `remove` y `sound` los emite la máquina). Un procedural solo lleva símbolos de programa. Sus hojas
  son las piezas `p<id>` y `p<id>r<ratio>` del atlas, a escala 2 y sin `res`.
- **`needsProgram: true`** marca los efectos no procedurales que llevan también `program.json` y sus
  piezas en el mismo atlas: los 9 paramétricos desviados y los 76 horneados aproximados (`special` o
  `randomized`). Es compatible con `anchor`: el ancla describe solo el horneado. **Un efecto con
  `needsProgram` se reproduce con su `program.json`; su horneado es solo el escenario por defecto.**
  `program` aparece si y solo si el efecto es procedural o tiene `needsProgram`; `index.json` marca
  `hasProgram: true` en los 230.
- Los botones del SWF van en `program.json` como sprites de un frame con los registros de su estado
  *up*, no como hojas.
- `tiles/programs/<id>/{meta.json, program.json, atlas-<n>.{webp,json}}`: los 7 objetos procedurales
  de mapa (389 y 390 de `o1`; 2000, 6554, 7546 y 7547 de `o4`; 6566 de `o6`), con el mismo formato y
  el programa recortado al subárbol que alcanza el export del objeto. Los sprites `special` no
  publican programa (pendiente del sprint 13).
- **Regla de pintado de `cx`** (sprints 13 y 18, piezas de sprites y hojas de `VisibleClip`): la
  suma de alfa se pliega en el multiplicador, `a' = a * (am + aa / 255)`, porque en Flash solo afecta
  a lo que cubre la forma; sumada a toda la textura pinta su rectángulo. Es exacta con rellenos
  opacos y aproximada con semitransparentes. Las `cx` anidadas se concatenan antes (README de sprites
  §9).
- **Tiempos:** el horneado descarta el primer tick vacío (`leadIn`) y el programa no (el paso 0 es el
  frame anterior a `onLoadInit`): el mismo `end` sale un paso después en el programa (`2068`: 33
  frente a 34). Un consumidor no mezcla tiempos de los dos caminos.

### Ampliaciones (sprint 12, lectura en `@dc/assets-runtime`)

Añaden, no cambian. Tipos en `packages/assets-runtime/src/tileTypes.ts`; formatos medidos, traducción y
regla de fondos en `packages/world/README.md` §8. `@dc/assets-runtime` depende de `pixi.js`.

```ts
export type TileLayer = "ground" | "object";
export type TileKind = "static" | "random_variant" | "random_child" | "stop_multi" | "anim_loop" | "anim_child" | "procedural";
export interface TileInfo { kind: TileKind; frames: number; variants?: number; fps?: number;
  originPx: readonly [number, number]; sizePx: readonly [number, number]; isBackground?: boolean }
export interface BackgroundTexture { key: string; texture: Texture; originPx: readonly [number, number]; sizePx: readonly [number, number] }
export interface TileLoader { json(url): Promise<unknown>; atlas(imageUrl, data): Promise<Record<string, Texture>>; image(url): Promise<Texture>;
  release?(url: string): void }                                    // revisión final: libera la memoria de vídeo
export interface TileLibrary {
  ready(): Promise<void>;                                          // tiles.json, backgrounds/index.json y los .json de las páginas
  info(layer: TileLayer, id: number): TileInfo | undefined;
  load(layer: TileLayer, ids: Iterable<number>, owner?: object): Promise<void>;    // imágenes de página bajo demanda; nunca rechaza
  loadBackground(mapId: number, backgroundId: number, owner?: object): Promise<void>;
  release(owner: object): void;                                    // revisión final: suelta lo retenido por `owner`
  memory(): TileMemory;                                            // { bytes, pinnedBytes, pages, images }
  texture(layer: TileLayer, id: number, frameOrVariant: number): Texture | undefined;   // 1-based, síncrona
  background(mapId: number, backgroundId: number): BackgroundTexture | undefined;
}
export function createTileLibrary(baseUrl: string, options?: { loader?: TileLoader; warn?: (m: string) => void;
  cacheBudgetBytes?: number }): TileLibrary;                       // por defecto DEFAULT_TILE_CACHE_BYTES = 256 MiB
export function backgroundKeys(mapId: number, backgroundId: number): string[];
```

- En `tiles/tiles.json` las clases `random_child` y `anim_child` son `kind` + `child: true`;
  `frames = tex.length`. El ancla de cada textura es la del atlas (`texture.defaultAnchor`), distinta
  por frame en 1.786 texturas; `originPx` y `sizePx` son la caja del frame 1.
- La biblioteca es dueña de las texturas: `@dc/world` nunca las destruye.
- **Memoria de vídeo (revisión final del sprint 12, pregunta 23).** `load` y `loadBackground` con
  `owner` retienen las páginas e imágenes a su nombre (al llamar, antes de cargar) hasta
  `release(owner)`. Lo que no retiene nadie queda en una caché de como mucho `cacheBudgetBytes`; al
  pasarse se descarga lo usado hace más tiempo (`TileLoader.release`, que en producción es
  `Assets.unload`) y una petición posterior lo vuelve a leer, JSON incluido. Lo retenido nunca se
  descarga. Una página se pide una sola vez **mientras esté cargada**. `WorldView` retiene a nombre
  de cada escena y suelta la anterior cuando la nueva ya retiene las suyas.
- **Páginas de tiles de 2.048 (revisión final del sprint 12).** `tiles/atlas/{ground,object}-<n>`
  miden como mucho 2.048x2.048 y se llenan de una en una en orden natural de nombre (`openPages: 1`
  en `tools/pipeline/src/atlas/pack.ts`): los frames de un símbolo quedan en páginas consecutivas.
  Una textura de más de 2.046 px va sola en una página a su medida (como mucho 4.096). El resto de
  atlas (sprites, hechizos, iconos) sigue con páginas de 4.096 y todas abiertas.

### Ampliaciones (sprint 13, lectura de sprites en `@dc/assets-runtime`)

Añaden, no cambian. Tipos en `packages/assets-runtime/src/spriteTypes.ts` (T1); biblioteca y
adaptador de T5. Semántica en `packages/world/README.md` §15.5 y §15.6.

```ts
export type SpriteKind = "sprite" | "rider" | "creature" | "aura" | "object";   // "object" = tiles/composed (T9)
export interface SpriteLibrary {
  load(kind, gfxId): Promise<SpriteMeta | null>;             // meta.json.gz + .json de páginas; 404 = null recordado
  meta(kind, gfxId): SpriteMeta | null | undefined;
  loadAnims(kind, gfxId, anims: readonly string[], owner: object): Promise<void>;   // páginas de esas animaciones
  texture(kind, gfxId, tex: string): Texture | undefined;
  accessory(symbol, owner: object): Promise<AccessoryMeta | null>;
  accessoryTexture(symbol, tex: string): Texture | undefined;
  release(owner: object): void;
  memory(): SpriteMemory;
}
createSpriteLibrary(baseUrl, options?: { loader?; warn?; cacheBudgetBytes?; mipmaps? }): SpriteLibrary
spriteFolder(kind, gfxId); findAnim(meta, name); animTextureNames(meta, anim); matrixAt(meta, k)
adaptSpriteMeta(json); adaptAccessoryMeta(json)               // única conversión desde el JSON del sprint 08
DEFAULT_SPRITE_CACHE_BYTES = 128 MiB; SPRITE_META_CACHE_COUNT = 64; DEFAULT_SPRITE_MIPMAPS = false
```

- La vista de runtime (`SpriteMeta`) no expande las pistas: `track[f] -> poses -> places -> mats/cxs`
  se resuelve al dibujar; `mats` es `Float32Array`; `animKeys` busca sin mayúsculas.
- Memoria de vídeo como `TileLibrary`: lo pedido con dueño queda retenido hasta `release`; lo que no
  retiene nadie va a una caché LRU de 128 MiB. La granularidad es la página por animación.
- `TileInfo.composed?: true` y `tiles/composed/<id>/` + `tiles/composed/index.json` para los objetos
  de mapa animados compuestos por piezas (T9 publica, T10 lee).

### Ampliaciones (sprint 13, T9: objetos de mapa compuestos)

Formato y reglas en `packages/world/README.md` §15.14; etapa `pnpm pipeline tiles-composed`
(`tools/pipeline/src/shapes/tiles-composed.ts`).

- `tiles/composed/<id>/meta.json.gz` = `SpriteMeta` schema 2 con `kind: "object"` (añadido al enum del
  esquema), `gfxId = id`, `mode: "parts"`, una sola animación `_root` (el export `<id>` de su `o<n>.swf`) y
  `dirs: {}`; atlas como los sprites. El (0,0) de `_root` es el ancla de las texturas horneadas y el tick
  `n` es el frame horneado `n + 1`.
- `tiles/composed/index.json` = `{ "objects": [<id>, ...] }` en orden creciente: los objetos `anim_loop`
  de capa objeto con más de 16 MiB de texturas horneadas (`COMPOSE_MIN_BYTES`) que pasan la paridad
  (1 % con pixelmatch 0,2 o firma `object/<id>` en `tools/pipeline/sprites/known-issues.json`) y pesan
  menos en piezas. Hoy 17 de 18 (el 85 se queda horneado). Los frames horneados siguen en `tiles/atlas/`.
- Las piezas que solo son máscara (`clip`) de un objeto compuesto se publican con sus rellenos
  opacos y sin trazos, como enmascara Flash.

### Ampliaciones (sprint 18)

Añaden, no cambian. Firmas en `docs/fight-ui.md` §10 (T3).

```ts
// packages/assets-runtime/src/spellFxTypes.ts y spellFx.ts
export interface SpellFxLibrary { load(gfx: string): Promise<SpellFxMeta | null>; texture(ref: TextureRef): Texture | undefined }
export function createSpellFxLibrary(baseUrl: string): SpellFxLibrary;
export interface SpellFxMeta { gfx; cls; anchor; params; symbols: Partial<Record<"root" | "move" | "shoot" | "duplicate", SpellFxSymbol>>; program: SpellFxProgram | null }
// adapters/sprint09.ts: adaptSpellFxMeta(meta, program): SpellFxMeta (único sitio que conoce el JSON del sprint 09)
// creatures.ts: creatureFor(source: CreatureSource): CreatureSprite | null
```

- `creatures/<gfx>/` (criaturas de `clips/sprites/demonis-creatures/`, mismo formato que `sprites/`) se
  lee con `SpriteLibrary.load("creature", gfx)`; nunca `sprites/1537` ni `sprites/1538` como criatura.
- `program` es opaco en `assets-runtime` (no puede importar `effects-vm`); `@dc/world` lo convierte a
  `EffectProgram`. Si hay programa, se reproduce el programa y no el horneado.

### Ampliaciones (sprint 30)

Añaden, no cambian. `assets-out/audio/index.json` pasa a esta forma (JSON estable, claves y ficheros por id; la genera
`pnpm pipeline shapes-audio` y, sin reconvertir ningún MP3, `pnpm pipeline audio-index`). Las rutas son relativas a
`audio/` (se piden como `<assetsBaseUrl>audio/<file>`):

```json
{ "version": 1,
  "effects":   { "<id>": { "file": "fx/fx_<id>.mp3", "volume": 100, "loop": false } },
  "effectNames": { "<NOMBRE>": <id> },
  "musics":    { "<id>": { "file": "music/<nombre>.mp3", "volume": 100, "loop": true } },
  "musicNames": { "<NOMBRE>": <id> },
  "ambiances": { "<id>": { "noises": [<idEfecto>], "backgrounds": [<idEfecto>], "minDelaySec": 15, "maxDelaySec": 30 } },
  "ambianceNames": { "<NOMBRE>": <id> },
  "missing": [<idEfecto sin fichero>] }
```

- `volume` es el porcentaje del lang (`v`, de 10 a 150). Cambios respecto a la forma del sprint 07: `version`, `musicNames`,
  `ambianceNames`, `volume` en músicas, `background`, `minDelay` y `maxDelay` pasan a `backgrounds`, `minDelaySec` y
  `maxDelaySec`, las rutas dejan de llevar el prefijo `audio/` y `missing` lista ids (antes nombres de export).
- Los ficheros de efecto se llaman `fx_<id>.mp3` salvo los de nombre propio del lang (`Otomai_*`, `speakingItems_*`); el
  nombre de fichero real es el que figura en `file`.
- `missing` (4 ids en el export actual): 758 a 760 (`speakingItems_1..3`, el SWF las exporta en minúsculas) y 766
  (`GAME_EVENT`, cuyo `f` es `EVENT`, que no es un sonido de juego). Un id en `missing` no tiene entrada en `effects`.

## C7. Mundo (`@dc/world`)

```ts
export interface WorldView {
  mount(canvasParent: HTMLElement): Promise<void>;
  showSession(model: WorldModel): void;          // reconstruye la escena (al cambiar de héroe)
  apply(diff: WorldDiff): void;                  // cambios incrementales
  on(event: "cellClick" | "cellHover" | "actorClick" | "actorHover" | "objectClick", cb: (e: WorldEvent) => void): () => void;
  destroy(): void;
}
```

- `WorldModel` y `WorldDiff` los producen **selectores de `game-core`**
  (`selectWorldModel(state)`, `diffWorld(prev, next)`). `world` no ve `SessionState` entero
  ni paquetes.
- Profundidad de pintado según R §5: suelo, capa de objetos 1, y después una capa ordenada
  por `celda*100` (objeto de capa 2 en `+0`, actores en `+30..129`).

### Ampliaciones (sprint 12)

Añaden, no cambian. Contrato completo (capas, unidades, `zIndex`, colocación, variantes, picking,
eventos, cámara y destrucción) en `packages/world/README.md`.

```ts
// packages/game-core/src/world/types.ts (reexportado por @dc/world)
export interface WorldMapModel { mapId: number; width: number; height: number; cellCount: number; backgroundId: number;
  cells: ReadonlyArray<CellData>; objectFrames: ReadonlyMap<number, number>; objectInteractive: ReadonlyMap<number, boolean> }
export interface WorldModel { sessionId: SessionId; map: WorldMapModel | null }      // actores: sprint 13
export type WorldDiff =
  | { kind: "map.replaced"; map: WorldMapModel | null }
  | { kind: "map.objectFrame"; cell: number; frame: number; interactive?: boolean };
// packages/world/src/types.ts
export interface WorldViewOptions { animate: boolean; showGrid: boolean; assets: TileLibrary }
export interface WorldEvent { cellId: number | null; gfxId?: number; actorId?: number; button: 0 | 1 | 2;
  shift: boolean; ctrl: boolean; screen: { x: number; y: number }; world: { x: number; y: number } }
// WorldView gana: setGridVisible(on: boolean); setZoom(z: number); sceneReady(): Promise<void>
// packages/world/src/variant.ts
export function variantIndex(mapId: number, cellId: number, layer: "ground" | "object1" | "object2", n: number): number;   // FNV-1a 32
```

- Capas de abajo arriba: `ground`, `object1`, `grid`, `zone`, `select`, `pointer`, `object2`
  (bajo la máscara del mapa) y `overlay` (sin máscara). Constantes y `object2ZIndex`,
  `externalZIndex`, `spriteZIndex` en `packages/world/src/layers.ts`.
- `showSession` y `map.replaced` destruyen la escena anterior sin destruir texturas; la construcción
  es asíncrona (`sceneReady`).
- Fábrica (T5 y T6): `createWorldView(options: WorldViewOptions, hooks?: WorldViewHooks): WorldView`,
  con `WorldViewHooks = { onSceneBuilt?(s: SceneStats): void; warn?(m: string): void }` y
  `SceneStats = { mapId, loadMs, buildMs, animated, textureBytes, pinnedBytes }` (diagnóstico,
  opcional; la memoria es la de la biblioteca tras construir, revisión final). Se exportan también
  `clientFrame(w, h)` y `fitStage(W, H)` (encuadre del Flash y ajuste al lienzo, README §11).

### Ampliaciones (sprint 13)

Añaden, no cambian (salvo `WorldModel`, que gana un campo obligatorio). Contrato completo en
`packages/world/README.md` §15.

```ts
// packages/game-core/src/world/types.ts (reexportado por @dc/world)
export interface WorldActorModel { id; cell; dir; look: ActorLook; followers: readonly FollowerLook[]; anim: string; label: ActorLabel | null; addedSeq }
export interface WorldModel { sessionId; map: WorldMapModel | null; actors: ReadonlyMap<number, WorldActorModel> }
// WorldDiff gana: { kind: "actor.added"; actor } | { kind: "actor.removed"; id } | { kind: "actor.changed"; actor }
// packages/world/src/types.ts
// WorldViewOptions gana: sprites?: SpriteLibrary; showAllNames?: boolean; viewAllMonstersInGroup?: boolean
// WorldView gana: setActorOptions(o: Partial<ActorOptions>); onActorAnimEvent(cb: (e: ActorAnimEvent) => void): () => void
export interface ActorAnimEvent { actorId: number; anim: string; type: "end" | "sound"; soundId?: string }
```

- `diffWorld` con `map.replaced`: detrás, un `actor.added` por actor del modelo nuevo. Sin él: objetos,
  `actor.removed`, `actor.changed` y `actor.added`.
- `actorClick` y `actorHover` se emiten con `actorId` y tienen prioridad sobre `objectClick` y
  `cellClick`. Los eventos de animación van por `onActorAnimEvent` y no por `on` (otro tipo de evento).

### Ampliaciones (sprint 14)

Cambia un campo (`anim`) y añade el resto. Código en `packages/world/src/actors/{ActorMotion,ActorLayer}.ts`.

```ts
// packages/game-core/src/world/types.ts (reexportado por @dc/world)
// CAMBIO: WorldActorModel.anim pasa de `string` a `WorldActorAnim | null` (null = static)
export interface WorldActorAnim { name: string; loop: boolean; until: number | null }   // `until` en ms del reloj de la sesión
// WorldActorModel gana: movement: ActorMovement | null   // el movimiento en curso o el último; `cell` ya es la celda final
// WorldDiff gana: { kind: "actor.moved"; id; movement: ActorMovement | null } | { kind: "actor.anim"; id; anim: WorldActorAnim | null }
// packages/world/src/types.ts
// WorldViewOptions gana: now?: () => number      // reloj de la sesión; por defecto Date.now
// WorldView gana: flashCells(cells: number[], kind: "trigger"): void
```

- `actor.moved` va detrás de `actor.changed` del mismo actor. La vista dibuja al actor donde dicen
  `positionAt`/`dirAt` con `options.now()`, así que una escena reconstruida a mitad de movimiento lo
  coloca en su posición actual. Los seguidores parten de su posición actual si el padre se mueve otra
  vez antes de que lleguen.
- `flashCells` pinta en la capa `select` un rombo blanco al 50 % con borde de 2 px que se desvanece
  en 1500 ms.

### Ampliaciones (sprint 18)

Añaden, no cambian (salvo `WorldModel`, que gana un campo obligatorio). Contrato completo en
`docs/fight-ui.md` (§2 a §5).

```ts
// packages/game-core/src/world/types.ts (reexportado por @dc/world)
// WorldModel gana: fight: WorldFightModel | null
export type FxCommand = { kind: "spell" | "visual" | "casterAnim" | "points" | "bubble" | "extraClip" | "slide" | "teleport" | "remove"; ... };
export interface WorldFightModel { teams; ready; hidden; showTeamCircles; creatures; fightKey; phase; playedId; playedTeam;
  sources: ReadonlyMap<number, CreatureSource>; lastSeq: number; fx: readonly WorldFxBatch[] }
export type CreatureResolver = (source: CreatureSource) => CreatureSprite | null;
// WorldDiff gana: { kind: "fight.model"; fight: WorldFightModel | null } | { kind: "fight.fx"; fromSeq: number; commands: readonly FxCommand[] }
// selectWorldModel(state, lang?, options?: { creatures?: boolean; lang?: LangData })
// packages/world/src/types.ts
export type HighlightLayer = "zone" | "select" | "pointer";
export interface CellHighlight { key: string; layer: HighlightLayer; cells: readonly number[]; color: number; alpha: number }
// WorldView gana: setHighlights(list); setCursor(kind: "default" | "spell" | "forbidden"); readonly fx: { idle(): boolean; onDrained(cb): () => void }
// WorldViewOptions gana: creatures?: CreatureResolver; spellFx?: SpellFxLibrary
// WorldEventName gana "dragDrop"; WorldEvent gana from?: { cellId: number | null; actorId?: number }
// packages/world/src/fight/constants.ts: HIGHLIGHT_KEYS, HIGHLIGHT_STYLES, TEAM_COLORS, FX_TIMINGS
```

- `diffWorld` emite al final `fight.model` (si cambia la escena de pelea) y `fight.fx` (comandos de los
  eventos con `seq` posterior al modelo anterior); tras `map.replaced`, solo `fight.model`.
  `showSession` nunca reproduce comandos viejos (V2).
- El secuenciador de efectos es solo de pantalla: nunca envía nada al servidor.

### Ampliaciones (sprint 29, T8)

Añaden, no cambian (los dos campos nuevos de `WorldModel` son opcionales: ausente = ninguno).
Semántica en `packages/world/README.md` §17.

```ts
// packages/game-core/src/world/types.ts (reexportado por @dc/world)
export type WorldEdgeDir = "left" | "right" | "top" | "bottom";
export interface WorldEdge { dir: WorldEdgeDir; cell: number }
export interface WorldMarker { actorId: number; kind: "archimonster" }
// WorldModel gana: edges?: readonly WorldEdge[] (selectEdgeOverlay); markers?: readonly WorldMarker[] (selectArchimonsterMarkers)
// WorldDiff gana: { kind: "overlay.edges"; edges } | { kind: "overlay.markers"; markers } (detrás de los de actores, antes de los de pelea)
// packages/world/src/types.ts
// WorldEventName gana "edgeClick"; WorldEvent gana dir?: WorldEdgeDir
// WorldViewOptions gana: edgeColor?: number (0xRRGGBB, la app pasa --c-accent-soft); archimonsterUrl?: string
// WorldViewDebug gana: overlays(): WorldOverlaysState
```

- `edgeClick` gana a actores, objetos y celdas (sin `cellClick`); `WorldHost` lo convierte en
  `edgeGo` (`YED|<dir>`). En pelea no hay barras ni logos.

### Ampliaciones (sprint 29, T13: decorados de los mapas modernos)

Añaden, no cambian: sin la opción nueva (o con un mapa que el loader no admite) todo es como
antes. Semántica en `packages/world/README.md` §18.

```ts
// packages/assets-runtime/src/modernDecor.ts (C6, lectura)
export interface ModernDecor {
  mapId: number; tiles: TileLibrary; foregroundObject: number | null;
  suns: readonly number[]; groundLevels: ReadonlyMap<number, number>;
}
export interface ModernDecorSource { decorFor(map): Promise<ModernDecor | null> }
export function createModernDecorSource(baseUrl: string, options?): ModernDecorSource;
// packages/game-core/src/rules/modernDecor.ts (C5)
export function admitModernDecor(map, graphics): boolean; // DemonisModernTerrain.admit
export function modernDecorGroundLevel(floor: number): number; // 7 + floor * 27 / 860
// packages/world/src/types.ts
// WorldViewOptions gana: modernDecor?: ModernDecorSource
// packages/world/src/camera.ts: boundsFrame(b), Camera.setMaskBounds(b)
```

- C6 gana `assets-out/demonis/modern-terrain/index.json` y, por mapa,
  `demonis/modern-terrain/<id>/{map.json, tiles/tiles.json, tiles/atlas/*, backgrounds/index.json}`
  (etapa `demonis-modern-terrain`; formato de `tiles/` y objeto `0` = primer plano).

### Ampliaciones (sprint 30, T8: ciclo día/noche)

**Cambia** la firma prevista en el sprint 30 (`setDaylight(level: number)`, 0 noche y 1 día): la regla del
Flash es una tabla de transformaciones de color por canal (`docs/daynight.md` §3), no un nivel, y un número
no la reproduce. «Nivel 1» es `DAYLIGHT_DAY`, la transformación neutra.

```ts
// packages/world/src/daylight/ (exportado por @dc/world salvo lo marcado)
export interface DaylightTint { ra: number; rb: number; ga: number; gb: number; ba: number; bb: number } // Color.setTransform
export const DAYLIGHT_DAY: Readonly<DaylightTint>;                 // {100,0,100,0,100,0}
export function daylightFor(i: { serverMs: number | null; outdoor: boolean; enabled: boolean }): DaylightTint;
export function sameDaylight(a: DaylightTint, b: DaylightTint): boolean;
// internos (tests): NIGHT_SEQUENCE (lang timezones T.tz), daylightAt(serverMs), daylightMatrix(tint)
// packages/world/src/types.ts
// WorldView gana: setDaylight(tint: DaylightTint): void
// WorldViewDebug gana: daylight(): DaylightTint | null
```

- `setDaylight` pone un `ColorMatrixFilter` en el contenedor `masked` (suelo, capas 1 y 2, actores, rejilla
  y marcas) y nunca en `overlay` (nombres, burbujas, números, barras de borde) ni en la interfaz. Se conserva
  al reconstruir la escena; la neutra quita el filtro.
- La app (`apps/web/src/renderer/world/useDaylight.ts`) recalcula con `daylightFor` al cambiar de sesión,
  de mapa, de `BT` o de ajuste y una vez por minuto. `WorldHost` gana la prop `dayNight?: boolean` (por defecto
  `true`), que T6 conecta a `display.dayNight`.

### Ampliaciones (sprint 34, T1 y T2: modo táctico)

Añaden, no cambian: sin llamar a `setTacticMode` todo es como antes. Semántica en `packages/world/README.md` §20.

```ts
// packages/world/src/tactic/ (exportado por @dc/world)
export function tacticCells(map: { width: number; cells: readonly CellData[] }, subarea: number | null, colorful: boolean): TacticCells; // { cells, backup }
export function restoreTacticCells(cells: readonly CellData[], backup: ReadonlyMap<number, TacticCellBackup>): CellData[];
export function tacticGfx(subarea: number | null, type: 0 | 1 | 3, colorful: boolean): number; // getTacticGfx
export function tacticObject2(subarea: number | null, colorful: boolean): number;            // getTacticLayerObject2
export function tacticBackground(backgroundId: number, on: boolean): number;                // 631 / 632
// packages/world/src/types.ts
// WorldView gana: setTacticMode(on: boolean, colorful: boolean): void
// WorldViewOptions gana: subareaOf?: (mapId: number) => number | null
// WorldViewDebug gana: tactic(): WorldTacticState
// packages/game-core/src/selectors/hud.ts (C4): mapSubarea(lang, mapId): number | null
```

## C8. Interfaz (`@dc/ui`)

- `useSession(sessionId, selector)` y `useActiveSession(selector)` sobre
  `useSyncExternalStore`. Ningún componente guarda una copia del estado del juego.
- `useHeroes()` devuelve el estado de `HeroesManager` (filas, cola, sesión activa).
- **Escala:** toda la UI usa la variable CSS `--ui-scale`, calculada sobre un lienzo lógico
  de 1280×800.
- Sistema de diseño (sprint 15): tokens en `packages/ui/src/tokens.css`. Las ventanas usan
  `<Window id title onClose>`. Ningún panel define colores o tamaños fuera de los tokens.
- HUD (sprint 16): los componentes de `packages/ui/src/hud` son presentacionales; reciben datos ya
  seleccionados y devuelven intenciones por callbacks, y el pegamento con la sesión activa vive en
  `apps/web/src/renderer/hud` (`ActiveHudLeft`, `ActiveBanner`). Todos los que pintan estado de
  una sesión llevan `sessionId` explícito (`data-session`): `Banner`, `MapInfo`, `Minimap`,
  `QuickBar`, `ChatPanel`, `ChatInput`, `ChatLog`. Un cambio de sesión remonta el HUD (`key`).
  - `ChatPanel { sessionId, lines, channels, ownName?, connected?, onSay(SayRequest), onSetChannel(letra, on), onPosition?, onInviteToParty?, itemType?, showTime?, isAdmin?, generalWarned?, onGeneralWarned?, onEscape? }`.
  - `Banner { sessionId, sheet, hp, apMp, xp, fighting, minimap, menu, quickBar }`; `minimap` y
    `quickBar` son las props de `Minimap` y `QuickBar` sin `sessionId` (lo pone el banner).
  - `MapInfo { sessionId, info, fight? }`, `Minimap { sessionId, cells }` (`selectMinimap`),
    `QuickBar { sessionId, tab, page, slots, onTabChange, onPageChange, onIntent, spellInfo?, itemInfo?, onSpellActivate?, forcePending? }`,
    `MenuButtons { availablePanels?, onOpenPanel(PanelId) }`, `HeartGauge { hp }` (`selectDisplayedHp`).
  - Bus del chat por sesión (`hud/Chat/bus.ts`): `chatInsertItem(sessionId, item: ChatItemRef)`
    pone `[nombre]` en la entrada, `chatPrefill(sessionId, texto)` la rellena (por ejemplo
    `/w <nombre> `) y `subscribeChatInput(sessionId, listener)` es lo que usa `ChatInput`.
  - Ajustes locales del chat (`apps/web/src/renderer/hud/chatSettings.ts`, clave `settings.chat`
    del almacén): `generalWarned` y `showTime` (apagado por defecto). La bandera del minimapa
    (`hud/flagStore.ts`) la ponen los enlaces `[x,y]` del chat y la brújula `IC`; la última gana.

- Pelea (sprint 18, `packages/ui/src/fight/`): `FightHud`, `PlacementBar`, `TurnTimeline`,
  `TurnControls`, `FighterTooltip`, `FightResultWindow`, `FightResultCompact` y `DuelDialog`, todos con
  `sessionId`; `QuickBar` gana `mode?: "world" | "fight"` y `availability?(spellId)` (opcionales; sin
  ellas, el comportamiento del sprint 16). Props en cada componente y modos en `docs/fight-ui.md`.

### Ampliaciones (sprint 19)

Añaden, no cambian. Solo firmas: los hooks los implementan T7 y T8 (`docs/heroes.md` §5).

```ts
useHeroes(): HeroesSnapshot                    // snapshot del gestor (useSyncExternalStore sobre on("change"))
useHeroCard(sessionId: SessionId): HeroCard    // selectHeroCard del estado de esa sesión con el lang y la hora de la app
```

- `useHeroes()` concreta la línea de C8 «devuelve el estado de `HeroesManager`»: filas
  (`sessions`, con `state`), cola, sesión activa, `lastConsultedId`, `servingId` y avisos.
- Panel Héroes en `packages/ui/src/heroes/` (T8, T9): componentes presentacionales con
  `sessionId` explícito, como el HUD.

### Ampliaciones (sprint 20)

Añaden, no cambian. Firma en T1; el hook lo implementa T11 en `HeroesHost.tsx`.

```ts
useHeroTeam(): HeroTeamView   // { dashboard: TeamDashboardSnapshot; plan: PlannerSnapshot; follow: WorldFollowSnapshot; transfer: TransferProgress }
```

- Cada instantánea es estable (mismo objeto mientras no cambia) para `useSyncExternalStore`.
- `ReadySection`, `FollowSection`, `InventoriesTab` y `TurnQueueStrip` (`packages/ui/src/heroes/`)
  son presentacionales, con `sessionId` explícito donde pintan una sesión.

### Ampliaciones (sprint 30, T4: atajos)

- `useShortcut(actionId, handler, { context?, onRelease? })` registra el manejador mientras el componente está montado (siempre se llama a la última versión). Registro de
  módulo: `registerShortcutHandler(actionId, handler, opts)` (devuelve la función que lo quita) y `getShortcutHandler(actionId)`; el último registrado de una acción es el
  vigente. `context` limita el manejador a ese contexto activo; `onRelease` es el `keyup` de las acciones de «mantener» (`monsterTooltips`, `hideSprites`).
- `apps/web/src/renderer/shortcuts/ShortcutDispatcher.ts`: `attachShortcutDispatcher({ getShortcuts, getContext, target? })`. Un `keydown` en burbuja sobre `window`
  (Héroes va en captura), `keyup` para «mantener» y `blur` suelta lo pulsado. `getShortcuts()` y `getContext(): { active, typing }` los inyecta quien lo monta (el almacén de
  ajustes es de T3); `typing` se completa con el foco real en `input`, `textarea` o `contenteditable`. Sin manejador registrado la tecla sigue su curso.
- T6b: el manejador puede devolver `false` (tecla no atendida: no se hace `preventDefault`) y el despachador ignora los `keydown` ya marcados con `preventDefault`. `useShortcuts(ids, handler, opts)`
  registra un grupo de acciones. El contexto activo sale del DOM (`shortcutContext` en `shell/settingsRuntime.ts`): `data-shortcut-context="chatInput" | "dialog" | "codePad" | "fm"` en
  el campo o la ventana, y `data-world-status` para `world`.

### Ampliaciones (sprint 30, T5: i18n)

Añaden, no cambian. Todo se exporta por `@dc/ui`; el código vive en `packages/ui/src/i18n/`.

```ts
t(key: I18nKey | string, params?: I18nParams): string   // con plurales y respaldo
setLanguage(lang: Language): void                        // "es" | "fr"; notifica a los suscriptores
getLanguage(): Language
useLanguage(): Language                                  // useSyncExternalStore
LANGUAGES: readonly Language[]
formatNumber(value: number): string                      // espacio fino U+202F como separador de miles
formatDate(value: Date | number, options?: Intl.DateTimeFormatOptions, lang?: Language): string
getLangOverrides(locale: string): Readonly<Record<string, string>>
```

- Plurales: con `params.count` numérico, `t` busca `<clave>_one` o `<clave>_other` (`Intl.PluralRules`
  del idioma activo; cualquier otra categoría cuenta como `other`) y, si no existen, la clave sin sufijo.
- Respaldo: idioma activo, luego `es`, luego la propia clave (aviso `console.warn` solo en desarrollo,
  una vez por clave).
- Repintado: los componentes llaman a `t()` al renderizar, así que basta con que la raíz de la app
  (`AppShell`) llame a `useLanguage()`.
- `formatNumber` pasa a vivir en `i18n/format.ts` (`src/format.ts` la reexporta); su salida no cambia.
- `loadLang` (`apps/web/src/renderer/session/lang.ts`) toma de `fr` la familia que falta en el idioma
  pedido y fusiona `lang-overrides/<idioma>.json` sobre la familia `lang`.
- `check-i18n` (`pnpm check`) falla con claves inexistentes, sin uso o fuera de `es.json`, y con texto
  JSX literal; excepciones con `{/* i18n-ignore */}`, claves dinámicas con `// i18n-dynamic: <prefijo>`.

### Ampliaciones (sprint 30, T3: ajustes)

Exportado desde `@dc/ui` (`packages/ui/src/settings/`):

- `createSettingsStore(bridge, clock, heroesControls?) → SettingsStore`, con `bridge = { store: { get, set } }` (la mitad `store` de C2) o `undefined` (solo memoria).
  `load()` lee una vez; `get()`, `subscribe()`, `status()` (`{ loaded, corrupt, errors }`), `corrupt` y `errors`; `set(path, value)` valida el objeto resultante con
  `parseSettings` y devuelve `{ ok: true }` o `{ ok: false, error }` sin cambiar nada (ruta desconocida y `set` antes de `load` también se rechazan);
  `reset(section?)` (sin argumento conserva `rememberedAccount`); `flush()`. La escritura se agrupa con retardo de 300 ms (`WRITE_DELAY_MS`): relee el blob, lo mezcla con
  los ajustes y conserva `rememberedAccount`. Si `get` o `set` rechazan con `"corrupt"`, `corrupt` pasa a `true`, los valores quedan en memoria y no se escribe más.
- `installSettingsStore(store | undefined)` registra el almacén real (sin él, defectos en memoria); `useSettings()`, `useSetting(path)`, `useSettingsStatus()` y
  `setSetting(path, value)`.

## Ampliaciones aceptadas (registro)

| Fecha | Contrato | Ampliación | Sprint que la introduce |
|---|---|---|---|
| 10-oct-2026 | C4 | `LocalEvent` y `reduceLocal(state, event)` para registrar envíos y acuses del cliente | 14 |
| 10-oct-2026 | C4 | `IntentResult.reason = "gladiatroolPending"`: `Session.do` rechaza intenciones mientras hay una transacción de Gladiatrool pendiente | 29 |
| 25-oct-2026 | C4 | `OutboundGate` integrada en `Session.do`; `DemonisState.gladiatrool`; intenciones `gladiaAction`, `gladiaView`, `gladiaExit`; `CreateSessionOptions.gladiaRequestId`; kind `demonis.gladiaState` y emisores `out.demonis.gladia*` | 29 T6 |
| 27-oct-2026 | C4, C6 | `game-core/src/audio/` (`resolveSound`, `selectMusic`, `selectAmbiance`, `nextAmbientNoise`) y nueva forma de `audio/index.json` (`version`, `musicNames`, `ambianceNames`, `backgrounds`, `minDelaySec`, `maxDelaySec`, `missing` por id); etapa `audio-index` | 30 T1 |
| 27-oct-2026 | C2, C4, C8 | `settings` guarda `SettingsV1` (con `rememberedAccount` tolerado); `game-core/src/settings/` (`parseSettings`, `DEFAULT_SETTINGS`); `createSettingsStore`, `installSettingsStore`, `useSettings`, `useSetting`, `setSetting` | 30 T3 |
| 28-oct-2026 | C2 | `DcBridge.updates?` (`status`, `onStatus`, `restartNow`, `later`, `openDownload`), canales `dc:updates:*`, tipos `UpdateStatus`/`UpdateMode`/`UpdateState`; `SessionHost.connectedCount()`; argumento `--update-base-url` | 31 T5 |
| 28-oct-2026 | C2 | `DcBridge.importer?` (`previewHeroesFlash`, `applyHeroesFlash("replace" \| "merge")`), canales `dc:import:*`, tipos `ImportHeroesFlash*`; el `main` solo escribe en `store` tras `apply` y lee como mucho 1 MB de ficheros regulares | 32 T5 y final |
| 28-oct-2026 | C2 | `DcBridge.updates.restartNow(confirmedSessions?)`: con sesiones conectadas el `main` solo reinicia si se confirman todas; `--update-base-url` y `--remote-debugging-*` solo en paquetes de e2e o sin empaquetar | 31 final |
| 25-oct-2026 | C5, C6, C7 | Decorados de los mapas modernos: `admitModernDecor` y `modernDecorGroundLevel`; `demonis/modern-terrain/` y `createModernDecorSource` (`ModernDecor`, `ModernDecorSource`); `WorldViewOptions.modernDecor`, `boundsFrame` y `Camera.setMaskBounds` | 29 T13 |
| 10-oct-2026 | C6 | `riders/<gfx>/`, `creatures/<gfx>/` y `tools/pipeline/schemas/{sprite-meta,accessory-meta}.schema.json` | 08 |
| 11-oct-2026 | C6 | `auras/<id>/` (`kind: "aura"`), `SpriteMeta` con `subs` (sublíneas animadas), `cond` en eventos y `bakedFrames` grabados por tick; `AccessoryMeta.default` (sprint 08 T1, provisional) | 08 |
| 11-oct-2026 | C6 | `SpriteMeta` schema 2 en `meta.json.gz`: tablas `mats`, `cxs`, `places`, `poses` y `track` por índice; todo en modo `parts` salvo filtros de colocación o del envoltorio, más de 1.000 piezas, piezas de más de 4.096 px o que arakne no exporta (`bakedFallback`); `res` por pieza; máscara `<tex>m` también bajo subs con zona (revisión T8 del sprint 08, provisional del orquestador) | 08 |
| 10-oct-2026 | C6 | `backgrounds/index.json` con `originPx`, `sizePx` y `bitmapPx` | 07 |
| 11-oct-2026 | C6 | `backgrounds/index.json` con clave `ground/<id>` cuando el id choca con `frigost_backgrounds`; atlas de iconos con `meta.scale = "1"` (revisión T8) | 07 |
| 10-oct-2026 | C6 | `spells/<gfx>/{meta.json, program.json}` y `schemas/{spell-meta,effect-program}.schema.json` | 09 |
| 10-oct-2026 | C6 | `_build/` (informes del pipeline, no se distribuye) | 05 |
| 10-oct-2026 | Paquetes | `packages/effects-vm` (TS puro; sin DOM, Pixi, React ni Electron); opción A del sprint 09, firmada el 10-oct-2026 | 09 |
| 11-oct-2026 | C6 | `program.json` = `EffectProgram` schema 1 (`schemas/effect-program.schema.json`), piezas `p<id>[r<ratio>]` en el atlas de los procedurales y API de `effects-vm` con `VisibleClip = {piece, m, cx?, mask?, masks?}` (sprint 09 T1, ADR 0001, provisional del orquestador) | 09 |
| 11-oct-2026 | C6 | `spell-meta` de T2: `{alias}`, `leadIn`, `loopFrom`, `boundsPx`, `anchorOffset`, `remove` con `scope: "clip"`, `needsProgram`, `randomized`, `special`, `gfx` entero o nombre (provisional del orquestador) | 09 T2 |
| 11-oct-2026 | Paquetes | `packages/effects-vm` implementado: `createEffect(program, inputs) -> Effect`, `step()`, ganchos `setOnInit`/`setOnEnterFrame`, `VisibleClip`, eventos `end`/`remove`/`sound`/`timeout`; proyecto de tests `effects-vm-rc`; `world` puede importarlo (sprint 18) | 09 T4 |
| 11-oct-2026 | C6 | `ProgramSymbol` `{program: true, frames}` en el `meta.json` de los procedurales (sin frames horneados); `program` también en los paramétricos con `needsProgram`; `tiles/programs/<id>/` para los 7 objetos procedurales de mapa; tipos del IR en `src/spells/ir.ts` (sprint 09 T3, provisional del orquestador) | 09 T3 |
| 11-oct-2026 | C6 | `spells/<gfx>/meta.json`: `needsProgram` también en los horneados aproximados (`special` o `randomized`, 76 efectos), compatible con `anchor` (el ancla describe solo el horneado); los botones del SWF van en `program.json` como sprites de un frame (estado *up*), no como hojas; la suma de alfa de `cx` se pinta plegada en el multiplicador, `a' = a * (am + aa / 255)`, regla de los sprints 13 y 18 (sprint 09 T5, provisional del orquestador) | 09 T5 |
| 11-oct-2026 | C3 | Kind `account.restrictions` (`AR`) | 11 |
| 11-oct-2026 | C4 | `MapState = MapHeader \| (MapHeader & MapGridData)`, `CharacterState.restrictions`, `selectMapGrid`, `selectCanMoveAllDirections`, `buildMapState` | 11 |
| 11-oct-2026 | C5 | `neighbor(..., cellCount)`, `findPath(..., { blockers })`, `PathMap`, `xyToCell`, `cellToCode`, `codeToCell`, `expandPath`, `directionBetween`, `directionFromPixels`, `opposite`, `to4`, `directionDeltas`, `spriteYOffset`, `rootY`, `cellCountFor`, `decodeMapData` | 11 |
| 12-oct-2026 | C3 | Kind `map.objectFrames` (`GDF`) | 12 |
| 12-oct-2026 | C4 | `MapHeader.objectFrames` y `objectInteractive`; `selectWorldModel` y `diffWorld` | 12 |
| 12-oct-2026 | C5 | `PickMap`, `CellPolygon`, `cellPolygon`, `pickCell` | 12 |
| 12-oct-2026 | C6 | `TileLibrary` (`ready`, `info`, `load`, `loadBackground`, `texture`, `background(mapId, bg)`), `TileInfo`, `TileLoader`, `BackgroundTexture`, `createTileLibrary`, `backgroundKeys`; `pixi.js` en `@dc/assets-runtime` (provisional del orquestador) | 12 T1 |
| 12-oct-2026 | C7 | `WorldMapModel`, `WorldModel`, `WorldDiff` en `game-core`; `WorldViewOptions`, `WorldEvent` (con `world`), `setGridVisible`, `setZoom`, `sceneReady`, `variantIndex`, capas y `zIndex` de `layers.ts` (provisional del orquestador) | 12 T1 |
| 12-oct-2026 | C7 | `createWorldView(options, hooks?)` con `WorldViewHooks` y `SceneStats`; `clientFrame` y `fitStage`; `MANUAL_HIT_POLYGON` en `layers.ts` (provisional del orquestador) | 12 T5, T6 |
| 12-oct-2026 | C4 | Intención `requestMap` (reenvía `GD`, quita `map.error`) | 12 T7 |
| 12-oct-2026 | C4 | `diffWorld` compara la entrada de `GDF` (valor y presencia) en lugar del frame efectivo (provisional del orquestador) | 12 revisión final |
| 12-oct-2026 | C6 | `TileLibrary`: `owner` en `load` y `loadBackground`, `release`, `memory`, `cacheBudgetBytes`, `TileLoader.release`, `TileMemory`, `DEFAULT_TILE_CACHE_BYTES`; páginas de tiles de 2.048 llenadas de una en una (provisional del orquestador) | 12 revisión final |
| 12-oct-2026 | C7 | `SceneStats.textureBytes` y `pinnedBytes` | 12 revisión final |
| 12-oct-2026 | C3 | Kinds `actor.list` (`GM`) y `actor.direction` (`eD`), `ActorWire` por tipo con `speed` en el campo 18 (provisional del orquestador) | 13 T1 |
| 12-oct-2026 | C4 | `Actor`, `ActorLook`, `ResolvedAccessory`, `MountLook`, `FollowerLook` (con `role`), `ActorLabel`, `ActorLang`, selectores de actores, `clearActorsOnNewMap`; `addedSeq` sin contador en el estado; `selectWorldModel(state, lang?)` (provisional del orquestador) | 13 T1 |
| 12-oct-2026 | C6 | `SpriteLibrary` con dueños, caché LRU de 128 MiB y páginas por animación; `SpriteKind` `"object"`; vista de runtime `SpriteMeta` sin expandir; `TileInfo.composed` y `tiles/composed/` (provisional del orquestador) | 13 T1 |
| 12-oct-2026 | C7 | `WorldActorModel`, `WorldModel.actors` (obligatorio), diferencias `actor.*`, `WorldViewOptions.sprites`/`showAllNames`/`viewAllMonstersInGroup`, `setActorOptions`, `onActorAnimEvent` (provisional del orquestador) | 13 T1 |
| 12-oct-2026 | C6 | `tiles/composed/<id>/` (`SpriteMeta` `kind: "object"`, `_root`, `dirs` vacío) e índice `tiles/composed/index.json` con los objetos que pasan la paridad y pesan menos en piezas; máscaras de objetos compuestos con rellenos opacos y sin trazos (provisional del orquestador) | 13 T9 |
| 12-oct-2026 | C7 | `SceneStats.actors`, `spriteBytes`, `spritePinnedBytes`; README §15 corregido: suma RGB de las `cx` en el lote (`CxBatcher`), reserva del anclaje del jinete, base de la etiqueta montado, eventos de las subs (provisional del orquestador, preguntas 13-26 a 13-29) | 13 T6 |
| 20-oct-2026 | C3 | Kind `account.randomName` (`APK<nombre>`) y emisor `out.game.requestRandomName()` (`AP`) (`GameClient.java:1875-1881`) | 15 T5 |
| 20-oct-2026 | C4 | Intenciones `deleteCharacter { characterId, secretAnswer }` y `requestRandomName {}`; `AccountState.randomName`; `validateCharacterName` (`rules/characterName.ts`); selectores `selectServerList(state, lang)`, `selectCharacterList(state)`, `selectLoginError(state)` (`selectors/preGame.ts`); `MODERN_CLASSES` (`data/modernClasses.ts`). `createCharacter` aplica ahora la regla completa del nombre del servidor | 15 T5 |
| 20-oct-2026 | C8 | `SessionSource { subscribe, activeState, active }`, `SessionProvider`, `useActiveSession(selector)` (selector con valor estable) y `useActiveSessionDo()`; `useUiScale`, `startUiScale`, `setUiScale` y `t(key, params)` exportados por `@dc/ui`; el registro de `apps/desktop` gana `active()`. `useSession(sessionId, selector)` queda para el sprint 19 (varias sesiones) | 15 T1, T6 |
| 20-oct-2026 | C7 | `mountActorPreview(parent, look, { sprites, dir?, fill?, createApp?, warn? }): { update, setDirection, destroy, ready, placeholder }` en `@dc/world` (`preview/actorPreview.ts`), con `PreviewApp` inyectable para los tests; `setDirection`, `ready` y `placeholder` amplían la firma del sprint | 15 T7 |
| 20-oct-2026 | C4 | `classGfx(classId, sex)`, `classOfGfx(gfx)`, `CLASS_IDS`, `creationLook(classId, sex, colors)` y `characterLook(item, actorLang)` (`data/classLook.ts`); `reduce` enruta `account.randomName` (faltaba en T5) | 15 T7 |
| 21-oct-2026 | C3 | Kind `move.action` (`GA`), emisores `out.move.{request,ack,cancel,useObject}` y `out.demonis.{cancelAutopilot,attackGroup}` | 14 T1 |
| 21-oct-2026 | C4 | `ActorMovement`, `ActorAnim`, `Actor.movement`/`anim`, `OwnMoveState`, `PendingAck`, `PendingState` con forma (`move`, `acks`, `awaitingBn`), `LocalEvent`/`reduceLocal` (nombres de evento del contrato), `createMoveScheduler`, `selectOwnLogicalCell`, intención `moveTo`, `IntentResult.moved` y razones `fight`, `noMap`, `busyMapChange`, `busy`, `unwalkable`, `noPath`, `tooFast`; `Session.do` aplica estado y efectos de un rechazo (provisional del orquestador) | 14 T3 |
| 21-oct-2026 | C4 | Intenciones `useObject`, `attackGroup` y `showTriggers` (`IntentResult.cells`) y selectores `selectObjectMenu`, `selectTriggerCells` y `selectCurrentJobSkills` | 14 T4 |
| 21-oct-2026 | C7 | **Cambio:** `WorldActorModel.anim` pasa de `string` a `WorldActorAnim \| null` (con `until`); añade `WorldActorModel.movement`, `WorldDiff` `actor.moved` y `actor.anim`, `WorldViewOptions.now` (opcional) y `WorldView.flashCells` | 14 T5 |
| 21-oct-2026 | C3 | Kinds `inventory.pods` (`Ow`), `stats.regenStart`/`stats.regenStop` (`ILS`/`ILF`), `spell.list` (`SL`), `spell.moved` (`SM`), `spell.removed` (`SR`), `item.shortcutAdded` (`OrA`), `item.shortcutRemoved` (`OrR`); `stats.full` (`As`) ya existía y ahora lo reduce `game-core`; emisores `out.hud.{moveSpell,removeSpell,setItemShortcut,moveItemShortcut,removeItemShortcut,partyInvite}` | 16 T3 |
| 21-oct-2026 | C4 | `StatsState` concreto (`xp`, `hp`, `energy`, `ap`, `mp`, `regen`), `FightState.self`, `SpellsState.shortcuts`, `InventoryState.shortcuts`; intenciones `moveSpellShortcut`, `removeSpellShortcut`, `setItemShortcut`, `moveItemShortcut`, `removeItemShortcut`, `partyInvite`; `AVAILABLE_INTENTS`; selectores `selectDisplayedHp`, `selectApMp`, `selectXpProgress`, `selectBannerSheet(state, lang)`, `selectMapInfo`, `selectMinimap`, `selectQuickBar` (`selectors/hud.ts`) y `buildActorMenu` (`selectors/actorMenu.ts`) | 16 T3 |
| 21-oct-2026 | C3 | Kinds `chat.message` (`cMK`), `chat.error` (`cME`), `chat.server` (`cs`), `chat.channels` (`cC`), `info.message` (`Im`), `info.server` (`M`) e `info.compass` (`IC`); emisores `out.chat.say` y `out.chat.channel` | 16 T1 |
| 21-oct-2026 | C4 | `ChatState.lines: ChatLine[]` (máximo 500), `ChatState.lastSendAt` (último envío por canal, antiflood local de `*`) con `ChatPart` mínimo (`{ t: "text" }`, lo amplía T2), `FightState.spectator?`, intenciones `say { channel, text, items? }` y `setChannel { letter, on }`, `IntentFailure` `channelOff`, `selfWhisper` y `tooLong` | 16 T1 |
| 22-oct-2026 | C4 | Chat de T2: `selectChatLines(state, lang)` (memoiza cada línea resuelta), `parseChatInput(text, ctx)`, `splitMessage(text, itemsData, lang)` (partes `item`, `pos`, `emote`, `think`), `resolveInfo(entry, lang)`, `sanitizeServerHtml(html)` (`cs` a partes `text` con `color`, `bold`, `italic`, `underline`, nunca HTML) y `linePrefix(channel, sender)`; `ChatPart` completo (`text`, `item { templateId, effects, name, level }`, `pos { x, y }`, `emote`, `think`); `ChatLine.text`, `ChatLine.itemsData` y `ChatLine.info` (datos crudos para re-trocear con el lang) y `ChatItemRef { templateId, name, effects? }` | 16 T2 |
| 22-oct-2026 | C8 | `ChatPanel`, `ChatInput`, `ChatLog`, `ChatFilters`, `ItemLink`, `Banner`, `MapInfo`, `Minimap`, `QuickBar`, `MenuButtons` y `HeartGauge` con las props de la sección C8 (presentacionales, `sessionId` explícito; pegamento en `apps/desktop`), y el bus `chatInsertItem`, `chatPrefill` y `subscribeChatInput` | 16 T4, T5, T6 |
| 22-oct-2026 | C4 | Revisión final del 16: `cME` pasa a línea de error con texto en español (`f`, `S`, `e`, `n`), `M1<id>` a línea informativa (`M10` = antiflood) e `IC<x>\|<y>` guarda `ChatState.compass?: { x, y }` (`IC\|` la borra); `reduce` enruta `info.server` e `info.compass`. La brújula alimenta la bandera del minimapa de `apps/desktop` | 16 revisión final |
| 23-oct-2026 | C4 | Chat avanzado (T4 del 23): `ChatState.lines` hasta 1000, `ChatState.privates: ReadonlyMap<nombre, ChatLine[]>` (200 por conversación) y `ChatState.unread: ReadonlyMap<pestaña, number>`; `chat/rules.ts` (`validateOutgoing`, `ANTIFLOOD_MS`), `chat/tabs.ts` (`ChatTab`, `tabForChannel`, `privateTab`, `markChatTabRead`), `serverHtml.ts` pasa a `sanitize.ts`; intenciones `whisper { name, text }`, `toggleChannel` (alias de `setChannel`) y `readChatTab { tab }` (local, sin envío); `IntentFailure` `levelTooHigh`, `noParty`, `noGuild` y `noAlignment` | 23 T4 |
| 22-oct-2026 | C3 | Kinds de pelea (`fight.*`, `map.cellOverride`) y de control (`account.playedId`, `account.leaderInfo`, `spell.cooldown`, `spell.launchedCooldown`, `spell.option`, `demonis.controllableSummons`), `FightAction` y `parseFightAction`, `out.fight` (tipos en T1; parsers y emisores en T2) | 17 T1 |
| 22-oct-2026 | C4 | `state/fight.ts` (`FightState`, `FighterState`, `SpellCastState`, `FightEvent`, `PendingFightState`, `DuelState` y constantes), `SessionState.lastFightResult` y `duel`, `PendingState.fight`, `PendingAck.kind "fightMove"`, `StatsState.range`, `createFightState`, `selectFight`/`selectPlayedId`/`selectPlayedFighter`, `FightIntent` y motivos de rechazo de pelea, `IntentResult.queued`. **Cambio:** `FightState.self` e `id` del sprint 16 desaparecen y el HUD lee `selectPlayedFighter`; `spectator` obligatorio. Contrato en `docs/fight.md` | 17 T1 |
| 22-oct-2026 | C5 | `lineOfSightTrace`, `zoneInfo`, `isValidCoordinate`, `zoneCells` (en T3b `mapHeight` pasa a obligatorio y `ZoneInfo` gana `targets`), `spellGrade`, `effectivePoMax`, `spellCooldown`, `checkSpellCast`, `reachableCells`, `tackleEscapeChance`, `enemiesAround`, `truncateAtTackle` (firmas en T1; implementación en T3 y T4) | 17 T1 |
| 22-oct-2026 | C5 | Terreno moderno de la 1.8.102: `CellData.modernHeight`, `modernFightWalkable`, `modernRoleplayWalkable`; `serverHeight`, `fightMovement`, `applyModernTerrain`, `admitModernTerrain`, `modernFloorHeight` | 17 T3b |
| 22-oct-2026 | C4 | Selectores de presentación de pelea (firmas), `ChatLineKind "fight"`, `ChatPart "fightResult"`, `FightSettings` (`settings.fight`) y exportación de `FightAction`, `FightDrop`, `FightResult` y `FightResultLine` (`docs/fight-ui.md`) | 18 T1 |
| 22-oct-2026 | C6 | `SpellFxLibrary`, `SpellFxMeta`, `TextureRef`, `createSpellFxLibrary`, `adaptSpellFxMeta` y `creatureFor(source)` (firmas; cuerpos en T3) | 18 T1 |
| 22-oct-2026 | C7 | `WorldModel.fight`, `WorldFightModel`, `FxCommand`, `CreatureSource`/`CreatureSprite`/`CreatureResolver`, diffs `fight.model` y `fight.fx`, `selectWorldModel(state, lang?, options?)`, `CellHighlight`, `setHighlights`, `setCursor`, `fx`, `WorldViewOptions.creatures`/`spellFx`, evento `dragDrop` (`docs/fight-ui.md`, desviaciones en §11) | 18 T1 |
| 22-oct-2026 | C8 | Componentes de pelea de `packages/ui/src/fight/` (stubs con props) y `QuickBar.mode`/`availability` | 18 T1 |
| 22-oct-2026 | C3 | Emisor `out.demonis.heroesEnable()` (`YHQE1`, `GameClient.java:411`) | 19 T1 |
| 22-oct-2026 | C4 | Módulo `heroes/` (tipos, `createHeroesManager`, `deriveHeroEvents`, `selectHeroCard`, persistencia, atajos, `routeAudio`, `createHeroLauncher`; firmas) e intención `heroesEnable`; `HeroRow.lastError` y `HeroCard.phase` (`docs/heroes.md` §7) | 19 T1 |
| 22-oct-2026 | C8 | Firmas de `useHeroes()` y `useHeroCard(sessionId)` | 19 T1 |
| 22-oct-2026 | C3 | Kinds `heroes.team`, `heroes.questTicket`, `party.*`, `exchange.*` e `item.*` del sprint 20 (sin `item.weight`: `Ow` sigue siendo `inventory.pods`), emisores `out.heroes.*` y tipos `ItemInstance`, `ItemEffect`, `ItemRarity` (`docs/heroes.md` §10 y D12) | 20 T1 |
| 22-oct-2026 | C4 | Héroes II: `state/heroTeam.ts`, tipos de orquestadores en `heroes/types.ts`, `selectHeroFightView`, `PartyState`, `ExchangeState`, `ItemInstance` del sprint 21, intenciones `HeroTeamIntent` y `ExchangeIntent` (fuera de `Intent`). **Cambio:** `DemonisState` con `heroTeam` obligatorio (`docs/heroes.md` §10 a §15) | 20 T1 |
| 23-oct-2026 | C3 | `ParseContext.exchangeType?`; kinds `exchange.list` (`EL`), `exchange.storageMove` (`EsK`), `exchange.buyOk`/`buyError`/`sellOk`/`sellError`; emisores `out.exchange.buy`/`sell`/`kamas` | 22 T3 |
| 23-oct-2026 | C4 | `ExchangeState` gana `npcId`, `shop`, `storage`, `rawList`, `shopResult`; intenciones `openNpcShop`, `buy`, `sell`, `withdrawOffer`, `offerKamas`, `storeItem`, `takeItem`, `storeKamas` | 22 T3 |
| 22-oct-2026 | C8 | Firma de `useHeroTeam()` (`HeroTeamView`) | 20 T1 |
| 23-oct-2026 | C3/C4 | Kinds `party.follow` (`PF`) e `info.highlight` (`IH`); emisores `out.hud.{partyAccept,partyRefuse,partyLeave,partyKick,partyFollow,partyFollowAll,partyLocate}`; `PartyState.following` y `PartyState.locations` (la brújula sigue en `ChatState.compass`); intenciones `acceptParty`, `refuseParty`, `leaveParty`, `kickFromParty`, `followMember`, `allFollow`, `locateParty`; `partyInvite` rechaza con `limit` si el grupo tiene 8 | 23 T2 |
| 23-oct-2026 | C4 | Gremio (T5 del 23): `GuildState` ampliado sin renombrar `name` (`emblem`, `myRights`, `level`, `xp`, `haveTenMembers`, `note`, `announce`, `members: Map<id, GuildMember>`, `boosts`, `farms`, `houses`, `collectors`, `collectorFights`; las secciones son `null` hasta que llegan); `SocialState` gana `guildInvite` (la invitación llega sin gremio, por eso vive fuera de `guild`), `guildCreate` y `guildResult`; `guild/rights.ts` (`GUILD_RIGHTS`, `can`); intenciones `requestGuildInfo`, `inviteToGuild`, `acceptGuildInvite`, `refuseGuildInvite`, `kickFromGuild`, `setMemberProfile`, `editGuildNote`, `editGuildAnnounce`, `createGuild`, `closeGuildCreate`; `IntentFailure` `noRights`; kinds y emisores `guild.*` en C3 | 23 T5 |
| 23-oct-2026 | C3 | Kinds `zaap.*` (`WC`, `Wc`, `WV`, `Wv`, `WUE`), `job.craftResult`, `job.craftRepeat`, `job.harvestEnd` (`YHQ`), `info.quantity` (`IQ`), `info.objectSign` (`IO`), `mount.*` (`Re`, `Rd`, `Rr`, `Rx`, `Rn`, `Rp`, `RD`, `Rv`), `exchange.stableMove` (`Ee`), `exchange.parkMove` (`Ef`), `house.*` (`hP`, `hL`, `hCK`, `hSK`, `hV`, `hG`, `KCK`/`KKE`/`KV`) y `mounts` en `exchange.create` (`ECK16`); sin `job.craftMove` ni `job.harvest` (se reutilizan `EmK`/`EMK` y `move.action` 501) | 24 T2 a T5 |
| 23-oct-2026 | C4 | `SessionState.world` (`WorldSystemsState`: `zaap`, `mount`, `park`, `houses`, `codePad`, `craft`, `harvest`), intenciones de `zaap`, `craft`, `mount` y `house` y motivos `noMount`, `notMountable`, `kamas` y `current`; `ParkState` vive en `state/mount.ts` | 24 T2 a T5 |
| 24-oct-2026 | C3 | Kinds `exchange.hdvTemplates`, `exchange.hdvLines`, `exchange.hdvPrice`, `exchange.hdvLineUpdate`, `exchange.hdvTemplateUpdate`, `exchange.hdvSearch`, `exchange.hdvOffers` (`EL` con tipo 10), `exchange.hdvOfferAdded` (`EmK+`), `exchange.hdvOfferRemoved` (`EmK-`), `demonis.hdvHistory`, `demonis.hdvMarket`, `demonis.itemSet`; `hdv?: HdvInfo` en `exchange.create` (`ECK10`/`ECK11`); `out.hdv` | 25 T2 |
| 24-oct-2026 | C4 | `ExchangeState.hdv` (`HdvState`), `DemonisState.hdv` (`DemonisHdvState`, correlación por `reqId`), eventos locales `hdv.retryDue`/`hdv.sent`, intenciones `hdv*` y selectores `selectHdvBuyView`/`selectHdvSellView`/`selectHdvHistory`/`selectHdvStats` | 25 T5 |
| 24-oct-2026 | C4 | `HdvState.templatesPending` y `HdvState.linesPending`; `HdvBuyView.loadingModels` y `HdvSelectedView.loadingLines` | 25 T6 |
| 24-oct-2026 | C3 | Kind `demonis.fm` (prefijo `YFM`; `FmPacket`, `FmRuneStock`, `FmEquipment`, `FmRarity`, `FmResult`, `FmObject`) y emisores `out.demonis.{fmRead,fmAttempt,fmClose}` | 26 T2 |
| 24-oct-2026 | C3/C4 | Emisor `out.hdv.open(mode)` (`ER11`/`ER10`); intención `hdvSwitchMode { mode }`; selectores `selectHdvSellable`, `selectHdvMarketQuery` y `hdvMarketSeries` (con `HdvSellableItem` y `HdvMarketSlot`); `HDV_HISTORY_WINDOW_MS`, `HDV_MARKET_WINDOW_MS` y `HdvMarketQuery` exportados | 25 T7 |
| 24-oct-2026 | C4 | `DemonisState.fm` (`FmState`), `reduceFm`, intenciones `fm*` y motivos `noWorkshop`, `selection`, `exhausted`, `uncertain`, `locked`, `nativeBusy`, `jobLevel`; `fm/series.ts` (`nextFmStep`, `attachFmSeriesDriver`); `selectFmView` y `FM_TEXTS`; el `CraftState` ignora el resultado nativo de un intento mientras `fm.phase !== "native"` (la mesa sí la sigue, revisión final) | 26 T4 y T5 |
| 24-oct-2026 | C2/C3/C4 | `StoreKey` gana `"demonis.achievements"`; kinds `demonis.achievement{Count,List,Detail,Rewards,Pinned}` (`ZHA|N`, `ZHA|L2`, `ZHA|D`, `ZHA|R`, `ZHA|P`), `out.demonis.achievementCommand(args)` (texto del comando `.succes`), `decodeJavaUrl`/`encodeJavaUrlQuery`; `DemonisState.achievements` (`AchievementsState`, con `disabled`), `reduceAchievements`, intenciones `achievement*`, `pinnedStore`/`togglePinned` y selectores `selectAchievement*`/`selectClaimableBadge` | 27 T3 |
| 29-oct-2026 | C4/C7 | Modo táctico: `tacticCells`, `restoreTacticCells`, `tacticGfx`, `tacticObject2`, `tacticBackground`; `WorldView.setTacticMode(on, colorful)`, `WorldViewOptions.subareaOf`, `WorldViewDebug.tactic`; `mapSubarea(lang, mapId)` | 34 T1 y T2 |
| 27-oct-2026 | C3/C4/C7 | Ciclo día/noche: kinds `basic.serverTime` (`BT`) y `basic.date` (`BD`), `out.basic.date()`; `WorldSystemsState.serverTime`, `serverNow` e intención `requestServerTime`; `DaylightTint`, `DAYLIGHT_DAY`, `daylightFor`, `sameDaylight`, `WorldView.setDaylight(tint)` (no `level`) y `WorldViewDebug.daylight` | 30 T8 |
| 5-nov-2026 | C3 | Kinds `donations.shopList` (`EY`), `donations.balance` (`EYP`), `donations.received` (`EYD`) y `donations.support` (`EYC`); sin emisores nuevos (`.boutique` es chat, `EB` y `EV` ya existían) | 42 T2 |
| 5-nov-2026 | C4 | `DemonisState.donations` (`DonationsState`), `reduceDonations`, `selectPointsShop`, `canAffordPoints`, `POINTS_SHOP_EXCHANGE` e intenciones `pointsShopOpen` y `pointsShopBuy`. **Cambio:** `DemonisState` gana `donations` obligatorio (el snapshot de `bot-enter` se regeneró) | 42 T2 |
| 5-nov-2026 | C2/C8 | `DcBridge.kofiUrl?` (solo navegador, `PIPPOP_KOFI_URL`); `ShellServices.web.support` y `openExternal` real (`window.open` con `noopener`); `PointsShop`, `SupportWindow` y dos filas nuevas («Tienda» y «Apoyar») en `PLUS_ENTRIES` | 42 T2 y T3 |

## C9. Fixtures

- `fixtures/golden/<familia>/<caso>.jsonl`: una línea JSON por paquete,
  `{"t":<ms relativos>,"dir":"in"|"out","s":"<sessionId>","line":"..."}`.
- `fixtures/scenarios/<nombre>.jsonl`: mismo formato, una sesión completa. Lo produce el
  oráculo (sprint 01) o el bot (sprint 04).
- Antes de guardar se anonimizan: las contraseñas y el campo `#1...` se sustituyen por
  `#1<REDACTED>`.
