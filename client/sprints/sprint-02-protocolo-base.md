# Sprint 02: protocolo base (framing, cifrado de login y registro tipado de paquetes)

| Campo | Valor |
|---|---|
| Ejecutor principal | OPUS fija el contrato del registro (T1); DEVIN implementa framing, cifrado y parsers con spec cerrada (T2-T7) |
| Revisión | OPUS revisa T1 antes de que empiecen T4-T7; el resto pasa directo con sus checks en verde |
| Depende de | Sprints 00 y 01 con informe `HECHO` (goldens P1 en `fixtures/golden/`) |
| Carril | A |
| Acerca al modo Héroes | Base: todo lo que hace una sesión empieza por estos paquetes; el registro es puro y sin estado global, así que sirve igual para 1 que para 8 sesiones |

## Objetivo

Al terminar, `@dc/protocol` trocea el flujo TCP (C1), cifra la contraseña `#1`, y convierte
cada línea del servidor del login y de la entrada al juego en un objeto tipado con
`parseServer`, que nunca lanza. Emite con `out.*` todas las líneas que el cliente necesita
para llegar al mundo. Cada paquete cita su `archivo:línea` de Java, tiene test unitario y pasa
los goldens del sprint 01. Se comprueba con `pnpm check` y con el test golden.

## Contexto mínimo

- Ya existe `packages/protocol/src/fixtures/c9.ts` (sprint 01): `FixtureRecord`, `parseRecord`,
  `serializeRecord`, `anonymizeRecord`, `lintRecord`. No se toca salvo para exportarlo en el
  índice.
- `@dc/protocol` no importa `node:*`, DOM, React, Pixi ni Electron (regla de capas). Para
  UTF-8 se usan `TextEncoder`/`TextDecoder`, que son globales en Node y en Chromium.
- Contrato que se respeta (C3): `parseServer(line, ctx): ServerPacket`, nunca lanza; kinds
  `"<familia>.<nombre>"` en lowerCamelCase; `{ kind: "unknown"; raw }` y
  `{ kind: "malformed"; raw; prefix; error }`; registro `PACKET_TABLE` ordenado de
  `{ prefix, kind, parse }` con despacho por **prefijo más largo**; `out.login.version(v)`,
  `out.login.credentials(user, pass, key)`, `out.game.ticket(accountId)`. El ejemplo de C3 usa
  `{ kind: "game.hello" }` para `HG`: se mantiene ese nombre.
- **Ampliaciones de C3 que hace este sprint** (añaden, no cambian):
  1. `PacketEntry.source: string` (por ejemplo `"common/SocketManager.java:257-279"`), además
     del comentario. Lo usa el informe de cobertura.
  2. `PacketEntry.also?: readonly ServerPacket["kind"][]`: kinds adicionales que puede devolver
     la misma entrada (caso `GDM`: corto `map.data` y largo `map.dataFull`).
  3. `out.login.version(v: string, lang?: string)`: `lang` por defecto `"es"`.
  4. `ParseContext = { fighting: boolean }` en este sprint (se ampliará).
- La línea de credenciales lleva un `\n` **interno a propósito** (`<cuenta>\n#1<hash>`): es lo
  que manda el Flash (AS2 `dofus/aks/Account.as:58`) y el login la parte en dos paquetes
  (`login/LoginHandler.java:38-41`). El transporte solo prohíbe `\0` dentro de una línea.

### Formatos de transporte (C1)

| Dirección | Bytes | Fuente |
|---|---|---|
| S→C | cada mensaje UTF-8 termina en `0x00`; varios por trozo TCP o uno partido en varios; `\0` internos producen mensajes vacíos que se ignoran | `login/LoginServer.java:29`, `game/GameServer.java:54-55`, `area/map/GameMap.java:1441-1447` |
| C→S | `UTF-8(línea) + 0x0A 0x00` | mismos ficheros (decoder `\n\0`) |
| Primer mensaje S→C | política XML: empieza por `<?xml` (la del login lleva `\n` internos) | `login/LoginClient.java:38`, `game/GameClient.java:131` |

### Cifrado `#1` (exacto)

Cliente (AS2 `ank/utils/Crypt.as:7-25`), inverso del servidor (`01-login/src/org/starloco/locos/login/packet/Password.java:26-59`):

```
HASH = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_"   // 64 caracteres
cryptPassword(pass, key):          // key = los 32 caracteres a-z que siguen a "HC"
  out = "#1"
  para i en 0..len(pass)-1:
    c = charCode(pass[i]); k = charCode(key[i])
    out += HASH[(floor(c / 16) + k % 64) % 64] + HASH[(c % 16 + k % 64) % 64]
  return out
```

Vector obligatorio: `cryptPassword("admin", "abcdefghijklmnopqrstuvwxyzabcdef") === "#1NIOMPWQTRZ"`
(traza: `a` = 97 → 6 y 1; clave `a` = 97, 97 % 64 = 33; `HASH[39]` = `N`, `HASH[34]` = `I`).
Límites: `len(pass) <= len(key)` y cada `charCode < 1024`; fuera de eso, `RangeError`.
La contraseña se compara **en claro** en el servidor; no hay hash (`Password.java:8-19`).

## Entregables

| Ruta | Qué es |
|---|---|
| `packages/protocol/src/registry.ts` | `PacketEntry`, `PACKET_TABLE`, `parseServer`, `createPacketParser`, `ServerPacket`, `PacketOf` (T1; T4-T6 solo añaden entradas en `packets/*`) |
| `packages/protocol/src/entry.ts` | `FamilyEntry<P>`: tipo de las listas `XXX_ENTRIES` de cada familia y reglas para escribir un parser (T1) |
| `packages/protocol/src/context.ts` | `ParseContext`, `DEFAULT_PARSE_CONTEXT` |
| `packages/protocol/src/fields.ts` | Ayudas de parseo que lanzan `PacketFormatError` (T1, implementadas: `rest`, `nonEmpty`, `int`, `hex`, `color`, `flag`, `splitExact`, `splitAtLeast`, `at`, `matchOrFail`, `fail`) |
| `packages/protocol/src/framing.ts` | Decodificador S→C, codificador C→S, `isPolicyLine`, decodificador C→S para tests |
| `packages/protocol/src/crypt.ts` | `HASH`, `cryptPassword`, `decryptPassword` (T1 deja `HASH` y las firmas que lanzan; T3 implementa) |
| `packages/protocol/src/packets/{login,account,char,map,stats,basic,game}.ts` | Tipos (T1) y parsers (T4-T6) por familia; cada uno exporta su lista `XXX_ENTRIES` (vacía tras T1) |
| `packages/protocol/src/emit/{index,login,game,basic,pending}.ts` | Emisores `out.*`. Carpeta `emit/` y no `out/`: `.gitignore`, Biome y dependency-cruiser excluyen toda ruta `out/`. T1 deja las interfaces `LoginOut`, `GameOut`, `BasicOut` y los emisores sin implementar como `pending(...)`; T4-T5 los sustituyen y borran `pending.ts` |
| `packages/protocol/src/index.ts` | Exporta lo anterior y `fixtures/c9.ts` (T1 exporta lo suyo; la línea de `c9.ts` se añade al integrar la rama del sprint 01, que crea el fichero) |
| `packages/protocol/test/**` | Tests nombrados abajo |
| `packages/protocol/test/golden/README.md` | Convenciones del test golden (T1 paso 3) |
| `packages/protocol/test/golden/golden.test.ts`, `emit-cases.ts` | Test golden y casos de reemisión |
| `docs/CONTRACTS.md` | Sección C3: solo las ampliaciones listadas (T1) |
| `tools/oracle-proxy/src/splitters.ts` | Se sustituye por `@dc/protocol` framing (T2) |
| `sprints/reports/sprint-02.md` | Informe con el informe de cobertura de goldens |

## Tareas

### T1: contrato del registro y de `out` (OPUS, contrato que usan todos los sprints de red)

- **Lectura:** `docs/CONTRACTS.md` C1, C3 y C9; `docs/ARCHITECTURE.md` (flujo de datos); este sprint entero; `docs/research/01-protocolo.md` §5 (introducción y regla de framing).
- **Pasos:**
  1. Escribir `context.ts`, `fields.ts` (solo firmas y `PacketFormatError`) y `registry.ts` con:
     ```ts
     export interface PacketEntry<K extends ServerPacket["kind"] = ServerPacket["kind"]> {
       prefix: string;                 // literal, sensible a mayúsculas
       kind: K;
       also?: readonly ServerPacket["kind"][];
       source: string;                 // "fichero.java:línea[-línea]" relativo a 02-game/src o 01-login/src/org/starloco/locos
       parse(line: string, ctx: ParseContext): ServerPacket;   // puede lanzar; parseServer lo envuelve
     }
     export const PACKET_TABLE: readonly PacketEntry[];
     export function parseServer(line: string, ctx: ParseContext): ServerPacket;
     export type PacketOf<K extends ServerPacket["kind"]> = Extract<ServerPacket, { kind: K }>;
     ```
     Reglas que fija T1 por escrito en el comentario de cabecera de `registry.ts`:
     despacho por prefijo más largo (empate imposible: test que falla si dos entradas tienen el
     mismo prefijo); `parseServer` captura cualquier excepción y devuelve `malformed` con
     `prefix` = prefijo de la entrada y `error` = mensaje; sin entrada → `unknown`; los objetos
     devueltos son datos planos (sin clases, sin `Map`), congelables y serializables con
     `JSON.stringify`; los números de 64 bits que caben en `Number.MAX_SAFE_INTEGER` van como
     `number`; los ids hex se convierten a `number`.
  2. Fijar la forma de `ServerPacket` como unión de uniones por familia
     (`LoginPacket | AccountPacket | CharPacket | MapPacket | StatsPacket | BasicPacket | GamePacket | UnknownPacket | MalformedPacket`)
     y la de `out` (objeto congelado `out.login`, `out.game`, `out.basic`, funciones puras que
     devuelven la línea sin terminador). Confirmar o corregir los nombres de kind y de emisor
     de las tablas de T4, T5 y T6; cualquier cambio se escribe en esas tablas de este fichero
     antes de que empiece DEVIN.
  3. Convenciones de test golden que T7 implementa: líneas `in` → `parseServer` + snapshot
     por fichero; nunca `malformed`; un prefijo registrado nunca da `unknown`. Líneas `out` →
     se reconstruyen con el emisor correspondiente (tabla `EMIT_CASES`) y deben coincidir byte
     a byte; `#1<REDACTED>` se salta.
  4. Añadir a `docs/CONTRACTS.md` C3 un bloque "Ampliaciones (sprint 02)" con las 4
     ampliaciones del Contexto mínimo. Nada más.
- **Checks nombrados:** `pnpm check` en verde con los tipos y un `PACKET_TABLE` vacío;
  `registry rejects duplicate prefixes` y `parseServer returns unknown for an empty table`
  (en `packages/protocol/test/registry.test.ts`).
- **Test primero:** no.

### T2: framing (DEVIN, bytes con spec exacta)

- **Lectura:** este sprint (Formatos de transporte); `docs/CONTRACTS.md` C1; `docs/research/01-protocolo.md` §1.2-§1.3.
- **Pasos:**
  1. `framing.ts`:
     ```ts
     export function createServerLineDecoder(): { push(chunk: Uint8Array): string[]; reset(): void };
     export function encodeClientLine(line: string): Uint8Array;   // UTF-8(line) + [0x0A, 0x00]; RangeError si line contiene "\0"
     export function isPolicyLine(line: string): boolean;          // line.startsWith("<?xml") || line.startsWith("<cross-domain-policy")
     export function createClientLineDecoder(): { push(chunk: Uint8Array): string[] }; // corta por 0x0A 0x00 y después por "\n"; descarta vacíos
     ```
     El decodificador S→C acumula bytes, corta por `0x00` **sobre bytes**, decodifica cada
     mensaje completo con `TextDecoder("utf-8")` y omite los vacíos. No descarta la política
     (eso es del transporte, C1).
  2. Sustituir `tools/oracle-proxy/src/splitters.ts` por estas funciones (el reenvío de bytes
     del proxy no cambia: el proxy sigue necesitando los bytes originales, así que conserva un
     corte por bytes propio y usa `createClientLineDecoder` solo para grabar). Los tests del
     sprint 01 siguen en verde.
- **Checks nombrados (`packages/protocol/test/framing.test.ts`):**
  `server decoder splits several messages in one chunk`,
  `server decoder joins a message split across chunks`,
  `server decoder keeps a multibyte char split across chunks intact` (por ejemplo `cMK|...|añadir` partido entre los dos bytes de `ñ`),
  `server decoder skips empty messages from inner nulls` (`GM|+a\0GM|+b\0\0` → 2 líneas),
  `client encoder appends newline and null`,
  `client encoder rejects a null inside the line`,
  `client encoder keeps an inner newline` (`dctest1\n#1abc` → bytes con un `0x0A` interno y `0x0A 0x00` final),
  `isPolicyLine detects the login and game policies` (con los dos textos reales).
- **Test primero:** no.

### T3: cifrado `#1` (DEVIN, aritmética exacta)

- **Lectura:** este sprint (Cifrado `#1`); `01-login/src/org/starloco/locos/login/packet/Password.java` (entero, 60 líneas).
- **Pasos:**
  1. `crypt.ts`: `export const HASH`, `cryptPassword(pass, key)`, y `decryptPassword(enc, key)`,
     port literal de `Password.decryptPassword` (quita `#1` si existe; por cada par:
     `APass = (indexOf(c1) + 64 - code(key[i/2]))`, si < 0 suma 64, ×16; `AKey` igual con
     `c2` sin multiplicar; carácter `APass + AKey`). `decryptPassword` existe para los tests y
     para el bot; no se usa para enviar nada.
- **Checks nombrados (`packages/protocol/test/crypt.test.ts`):**
  `cryptPassword matches the research vector` (`admin` + `abcdefghijklmnopqrstuvwxyzabcdef` → `#1NIOMPWQTRZ`),
  `decryptPassword inverts cryptPassword for 500 random passwords` (PRNG con semilla fija, longitudes 3-32, caracteres ASCII imprimibles y `ñáéíóú`),
  `cryptPassword rejects a password longer than the key`,
  `cryptPassword rejects char codes >= 1024`.
- **Test primero:** sí (aritmética): los cuatro tests en rojo contra funciones vacías, salida en el informe.

### T4: paquetes del login (DEVIN, parsers con formato cerrado)

- **Lectura:** este sprint (T1 y esta tabla); `registry.ts` (cabecera), `entry.ts`, `fields.ts` y `packets/{login,account}.ts` de T1 (los tipos ya están: solo se rellenan `LOGIN_ENTRIES` y `ACCOUNT_ENTRIES`); `fixtures/golden/login/ok.jsonl`, `bad-password.jsonl`; `docs/research/01-protocolo.md` §2.1-§2.5.
- **Parsers** (`packets/login.ts` y `packets/account.ts`). Fuentes relativas a `01-login/src/org/starloco/locos/`:

| Prefijo | Kind | Formato exacto | Ejemplo | Campos del objeto | Fuente |
|---|---|---|---|---|---|
| `HC` | `login.hello` | `HC<clave>`, clave de 32 letras `a-z` | `HCabcdefghijklmnopqrstuvwxyzabcdef` | `key: string` (malformed si vacía) | `login/LoginClient.java:39`; `login/LoginHandler.java:80-88` |
| `AlK` | `login.ok` | `AlK<0\|1>` | `AlK1` | `isGm: boolean` | `login/packet/AccountQueue.java:134` |
| `AlE` | `login.error` | `AlE<código>[<resto>]`; `v<versión>`, `k<d>\|<h>\|<m>`; resto de códigos sin datos: `f`, `b`, `d`, `r`, `s`, `w`; `code` vacío → malformed | `AlEf`, `AlEv1.43.7`, `AlEk0\|2\|15` | `code: string` (1 carácter); `version?: string` (solo con `v`); `ban?: { days: number; hours: number; minutes: number }` (solo con `k`); los opcionales se omiten, nunca `undefined` | `AccountQueue.java:46,72,93,97,104,115,122`; `login/packet/Version.java:16`; `ChooseNickName.java:19,31,37`; `ServerSelected.java:65`; game: `02-game/src/client/Player.java:1675` (`AlEr`), `common/SocketManager.java:2285-2289` (`AlEw`, sin llamadores) |
| `Af` | `login.queue` | `Af<pos>\|<totalAbo>\|<totalNoAbo>\|<botón>\|<serverId>` | login `Af0\|0\|0\|1\|-1`; game `Af1\|1\|1\|1\|2` | `position, totalSubscribers, totalNonSubscribers, button, serverId: number` | `AccountQueue.java:130`; game `common/SocketManager.java:120-122` |
| `Ad` | `account.nickname` | `Ad<apodo>` | `AdDctest1` | `nickname: string` | `AccountQueue.java:131` |
| `Ac` | `account.community` | `Ac<n>` | `Ac0` | `id: number` | `AccountQueue.java:132` |
| `AH` | `login.servers` | `AH` + entradas `<id>;<estado>;<completitud>;<puedeEntrar>` separadas por `\|` | `AH2;1;110;1` | `servers: { id, state, completion: number; canLog: boolean }[]` (`canLog` = campo 4 `"1"`); `AH` sin entradas → `servers: []` | `object/Server.java:40-45` |
| `AQ` | `account.secretQuestion` | `AQ<texto>` (texto libre, puede llevar `+`) | `AQDELETE?` | `question: string` (tal cual) | `AccountQueue.java:137` |
| `AxK` | `login.serverCharacters` | `AxK<msAbono>` + (`\|<serverId>,<nPersonajes>`)* (solo servidores con ≥ 1) | `AxK0\|2,1` | `subscriptionMs: number; servers: { id, characters: number }[]` | `login/packet/ServerList.java:11-28` |
| `AXE` | `login.serverError` | `AXEr`, `AXEd`, `AXEf<id>\|<id>\|...` (con `\|` final) | `AXEd`, `AXEf2\|` | `code: string`; `servers: number[]` (vacía salvo `f`) | `login/packet/ServerSelected.java:32,39,45,85-99` |
| `AYK` | `login.gameServer` | `AYK<ip>:<puerto>;<ticket>` | `AYK127.0.0.1:15555;17` | `host: string; port: number; ticket: string` (no vacío; en Demonis es el id de cuenta, `account.getUUID()`, y el game lo lee con `Integer.parseInt`, `02-game/src/game/GameClient.java:2134`) | `ServerSelected.java:77` |

- **Emisores** (`emit/login.ts`; `version` y `credentials` ya los deja T1, el resto son `pending(...)`):

| Emisor | Línea | Fuente (lado servidor que la consume) |
|---|---|---|
| `out.login.version(v = "1.43.7e", lang = "es")` | `1.43.7e\|es` | `login/packet/Version.java:11-20` (acepta `1.43.7` y `1.43.7e`, corta en `\|`) |
| `out.login.credentials(user, pass, key)` | `<user>\n#1<...>` | `login/packet/PacketHandler.java:50-79` |
| `out.login.queuePosition()` | `Af` | `PacketHandler.java:92-94` |
| `out.login.serverList()` | `Ax` | `PacketHandler.java:100-102` |
| `out.login.selectServer(id: number)` | `AX<id>` | `PacketHandler.java:96-98` |

- **Checks nombrados:** un test por fila de cada tabla en `packages/protocol/test/packets/login.test.ts`
  con el nombre `parses <prefijo>` (por ejemplo `parses AlE with temporary ban`,
  `parses AXEf with free servers`) y `emits <emisor>`; además
  `login prefixes AlK and AlE do not collide`.
  `emits credentials` depende de T3 (`cryptPassword`): con `credentials("admin", "admin", "abcdefghijklmnopqrstuvwxyzabcdef")`
  espera `"admin\n#1NIOMPWQTRZ"` (con `\n` real). Emisores con argumentos numéricos: `RangeError` si no es entero seguro
  (regla 3 de `emit/index.ts`), con un test `rejects a non integer id` por emisor numérico.
- **Test primero:** no.

### T5: paquetes de entrada al juego (DEVIN, parsers con formato cerrado)

- **Lectura:** este sprint (T1 y estas tablas); `registry.ts` (cabecera), `entry.ts`, `fields.ts` y los tipos de `packets/{game,account,char,map,basic}.ts`; `fixtures/golden/account/ticket-and-list.jsonl`, `char/create.jsonl`, `char/select-and-enter.jsonl`, `basic/console.jsonl`; `docs/research/01-protocolo.md` §3.1-§3.4.
- **Parsers** (`packets/{game,account,char,map,basic}.ts`). Fuentes relativas a `02-game/src/`:

| Prefijo | Kind | Formato exacto | Ejemplo (construido del formato salvo que el golden diga otra cosa) | Campos | Fuente |
|---|---|---|---|---|---|
| `HG` | `game.hello` | `HG` | `HG` | (ninguno) | `game/GameClient.java:132` |
| `ATK` | `account.ticketAccepted` | `ATK<cifrado>`; Demonis: `ATK0`; con cifrado `ATK1<clave32hex>` | `ATK0` | `encrypted: boolean` (primer carácter ≠ `0`); `key?: string` | `game/GameClient.java:2155-2161` |
| `ATE` | `account.ticketRejected` | `ATE` | `ATE` | (ninguno) | `common/SocketManager.java:124-127` |
| `AV` | `account.regionalVersion` | `AV<n>` | `AV0` | `version: number` | `SocketManager.java:145-148` |
| `ALK` | `char.list` | `ALK<msAbono>\|<n>` + (`\|<id>;<nombre>;<nivel>;<gfx>;<c1hex>;<c2hex>;<c3hex>;<accesorios>;<mercader>;<serverId>;<muerto>[;<muertes>]`)* | `ALK86400000\|1\|38;Dcuno;1;80;-1;-1;-1;,,,,;0;2;0` | `subscriptionMs, count: number; characters: { id, name, level, gfx; colors: [number, number, number]; accessories: [string, string, string, string, string]; merchant: boolean; serverId: number; dead: boolean; deathCount: number \| null }[]` | `SocketManager.java:151-163`; `client/Player.java:2336-2366` |
| `AAK` | `char.created` | `AAK` | `AAK` | (ninguno) | `SocketManager.java:175-178` |
| `AAE` | `char.createError` | `AAE<c>`: `a` nombre en uso o inválido, `f` 5 personajes, `F` fallo, `n` nombre vacío al renombrar | `AAEa` | `code: string` | `SocketManager.java:165-189,2988-2991`; `client/Player.java:7817,7821` |
| `ADE` | `char.deleteError` | `ADE` | `ADE` | (ninguno) | `SocketManager.java:180-183` |
| `ASK` | `char.selected` | `ASK\|<id>\|<nombre>\|<nivel>\|<clase o -1>\|<sexo>\|<gfx>\|<c1hex>\|<c2hex>\|<c3hex>\|<objetos>` | `ASK\|38\|Dcuno\|1\|8\|0\|80\|-1\|-1\|-1\|` | `id, level, classId, sex, gfx: number; name: string; colors: [n, n, n]; items: ItemWire[]` | `SocketManager.java:257-279`; `Player.java:3293-3302` |
| `ASE` | `char.selectError` | `ASE` | `ASE` | (ninguno) | `SocketManager.java:191-195` |
| `GCK` | `char.gameCreated` | `GCK\|<tipo>\|<nombre>` | `GCK\|1\|Dcuno` | `mode: number; name: string` | `SocketManager.java:326-330` |
| `GDM` | `map.data` y `map.dataFull` (`also`) | corto: `GDM\|<id>\|<fecha>\|<claveHex>` (4 campos); largo: `GDM\|<id>\|<fecha>\|\|<w>\|<h>\|<bg>\|<música>\|<ambiente>\|<exterior int>\|<capabilities>\|<mapData>\|1` (13 campos) | `GDM\|10298\|0802221745\|3a045c...` | corto: `mapId: number; date: string; key: string`. Largo: `mapId, width, height, backgroundId, musicId, ambianceId, capabilities: number; date, mapData: string; outdoor: boolean` (`exterior != 0`). Otro número de campos → malformed | `SocketManager.java:332-349`; `area/map/GameMap.java:1150-1152` |
| `GDK` | `map.loaded` | `GDK` | `GDK` | (ninguno) | `SocketManager.java:351-355` |
| `fC` | `map.fightCount` | `fC<n>` | `fC0` | `count: number` | `SocketManager.java:479-483,511-515` |
| `BN` | `basic.noop` | `BN[<texto>]`: casi siempre pelado; `GAME_SEND_BN_OUT` añade un texto libre | `BN`, `BNChangement de Classe - Classe invalide` | `text: string` (lo que sigue a `BN`; `""` si nada) | `SocketManager.java:1116-1126,2930-2933`; `client/Player.java:7542,7546` |
| `pong` | `basic.pong` | `pong` | `pong` | `quick: false` | `SocketManager.java:976-980` |
| `qpong` | `basic.pong` | `qpong` | `qpong` | `quick: true` | `SocketManager.java:982-986` |
| `rping` | `basic.rping` | `rping<carga>` (el servidor no lo emite hoy; defensivo) | `rping123` | `payload: string` | `game/GameHandler.java:129-139` (comentado) |
| `BAT` | `basic.console` | `BAT<tipo>\|0\|\|<mensaje>`; tipo 0 info, 1 error, 2 éxito; el mensaje puede contener `\|` | `BAT0\|0\|\|Le joueur Dcuno a ete teleporte.` | `level: number; text: string` (regex `^BAT(\d)\|0\|\|(.*)$`) | `command/administration/AdminUser.java:81-96`; `SocketManager.java:2578-2584` (tipo 2) |

  `ItemWire` (de `GameObject.parseItem`, `object/GameObject.java:867-874`): objetos
  concatenados, cada uno terminado en `;`:
  `<guidHex>~<plantillaHex>~<cantidadHex>~<posiciónHex o vacío>~<efectos>~<rareza decimal>`.
  Objeto: `{ guid, templateId, quantity, position: number; effects: string; rarity: number | null }`;
  posición vacía → `-1`; `effects` se guarda **sin interpretar** (sprint 21); `rarity` es
  extensión Demonis (6.º campo) y puede faltar → `null`.
  Colores (`ALK`, `ASK`): hex sin `#` o `-1` → `parseInt(hex, 16)` o `-1`.
  Accesorios (`ALK`): 5 trozos por `,` (arma, sombrero, capa, mascota, escudo), cada uno
  vacío, hex, o `hex~16~look`/`hex~17~look` (obvijevan): se guardan como texto (sprint 13).
  `ALK` cola: con 11 campos, `dead = campo[10] == "1"`, `deathCount = null`; con 12 campos
  (modo heroico, `1;0`), `deathCount = Number(campo[11])` (`Player.java:2359-2363`); otro número
  de campos → malformed. Si `count` no coincide con el número de entradas → malformed (el servidor
  escribe `persos.size()` y una entrada por personaje, `SocketManager.java:159-161`).

- **Emisores** (`emit/game.ts`, `emit/basic.ts`; T1 deja las firmas como `pending(...)`):

| Emisor | Línea | Fuente |
|---|---|---|
| `out.game.ticket(accountId: number)` | `AT<id>` | `game/GameClient.java:2132-2168` |
| `out.game.regionalVersion()` | `AV` | `GameClient.java:1859-1861` |
| `out.game.language(lang: GameLanguage)` (`GameLanguage = "es" \| "fr" \| "en"`) | `Ag<lang>` | `GameClient.java:1789-1791,1999-2005` |
| `out.game.characterList()` | `AL` | `GameClient.java:1801-1803,2090-2102` |
| `out.game.queuePosition()` | `Af` | `GameClient.java:1786-1788,1994-1997` |
| `out.game.createCharacter({ name, classId, sex, colors })` | `AA<nombre>\|<clase>\|<sexo>\|<c1>\|<c2>\|<c3>` (colores en **decimal**, `-1` por defecto) | `GameClient.java:1872-1931`; AS2 `Account.as:114-117` |
| `out.game.deleteCharacter(id, answer)` | `AD<id>\|<respuesta>`: espacios → `%20`; se quitan `\|`, `\r`, `\n`, `\0` | `GameClient.java:1978-1992` |
| `out.game.selectCharacter(id)` | `AS<id>` | `GameClient.java:1853-1855,2115-2130` |
| `out.game.gameCreate()` | `GC1` | `GameClient.java:6319-6322` |
| `out.game.extraInfo()` | `GI` (ASCII; nunca la `І` cirílica) | `GameClient.java:6313,6343-6370` |
| `out.game.mapFull()` | `GD` | `GameClient.java:6326-6328` |
| `out.basic.ping()` / `qping()` | `ping` / `qping` | `GameClient.java:178-185` |
| `out.basic.rpong(payload)` | `rpong<payload>` | `GameClient.java:186-188` |
| `out.basic.adminCommand(cmd)` | `BA<cmd>` (sin validar el comando) | `GameClient.java:2180-2181,2210-2223` |

- **Checks nombrados:** en `packages/protocol/test/packets/{game,char,map,basic}.test.ts`, un
  test `parses <prefijo>` por fila (con variantes: `parses ALK with zero characters`,
  `parses ALK heroic dead entry`, `parses ASK items with empty position and rarity`,
  `parses GDM short`, `parses GDM full`, `GDM with 7 fields is malformed`,
  `parses BAT message containing a pipe`) y `emits <emisor>` por emisor.
- **Test primero:** no.

### T6: estadísticas `As` (DEVIN, parser posicional largo)

- **Lectura:** este sprint (esta tarea); `entry.ts`, `fields.ts` y `packets/stats.ts` de T1 (tipo `StatsFullPacket` y `STATS_EFFECT_ORDER` ya escritos); `client/Player.java:2877-2925` (`stringStatsComplemento`, `stringStats`); `fixtures/golden/char/select-and-enter.jsonl`.
- **Formato exacto** (`client/Player.java:2877-2925`): al partir el resto tras `As` por `|`
  salen 52 trozos (el último vacío porque el paquete acaba en `|`):

| Índice | Contenido | Campos |
|---|---|---|
| 0 | `<xp>,<xpMinNivel>,<xpMaxNivel>` | `xp: { current, min, max }` |
| 1 | `<kamas>` | `kamas` |
| 2 | `<capital>` | `capital` |
| 3 | `<puntosHechizo>` | `spellPoints` |
| 4 | `<alin>~<alinMostrada>,<nivelAlin>,<grado>,<honor>,<deshonor>,<alas 0/1>` | `alignment: { id, displayedId, level, grade, honor, dishonor; wings: boolean }` |
| 5 | `<pdv>,<pdvMax>` | `hp: { current, max }` |
| 6 | `<energía>,10000` | `energy: { current, max }` |
| 7 | `<iniciativa>` | `initiative` |
| 8 | `<prospección>` | `prospecting` |
| 9..50 | 42 bloques `<base>,<equipo>,<dones>,<buff>,<total>` | `stats[effectId] = { base, equipment, gifts, buff, total }` |

  Orden de `effectId` de los bloques 9..50 (`Player.java:2911-2912`):
  `111, 128, 118, 125, 124, 123, 119, 126, 117, 182, 112, 142, 165, 138, 178, 225, 226, 220, 115, 122, 160, 161, 244, 214, 264, 254, 240, 210, 260, 250, 241, 211, 261, 251, 242, 212, 262, 252, 243, 213, 263, 253`
  (111 PA, 128 PM, 118 fuerza, 125 vitalidad, 124 sabiduría, 123 suerte, 119 agilidad,
  126 inteligencia, 117 alcance, 182 invocaciones; el resto, daños, curas, críticos, esquivas y
  resistencias).
  Kind `stats.full`; `stats` como objeto plano `Record<number, StatBlock>` con las 42 claves.
  Menos de 51 trozos → malformed; más → se ignoran los sobrantes (posible extensión futura).
- **Checks nombrados (`packages/protocol/test/packets/stats.test.ts`):**
  `parses As header fields`, `parses As 42 stat blocks in server order`,
  `As with 40 blocks is malformed`, `parses As from the golden select-and-enter`.
- **Test primero:** no.

### T7: test golden, reemisión y cobertura (DEVIN, harness con reglas fijadas en T1)

- **Lectura:** T1 paso 3 y `packages/protocol/test/golden/README.md`; `packages/protocol/src/fixtures/c9.ts`; `fixtures/golden/INDEX.md`; `docs/TESTING.md`.
- **Pasos:**
  1. `test/golden/golden.test.ts`: carga todos los `fixtures/golden/**/*.jsonl` con
     `import.meta.glob("../../../../fixtures/golden/**/*.jsonl", { query: "?raw", import: "default", eager: true })`
     (sin `node:fs`, por la regla de capas); por fichero, un `describe(<ruta>)` con:
     - `in lines parse without malformed` y `registered prefixes never return unknown`;
     - `matches snapshot` (lista de paquetes parseados de las líneas `in`);
     - `out lines re-emit byte-exact`: cada línea `out` que case un patrón de `EMIT_CASES`
       se reconstruye con su emisor y se compara.
  2. `test/golden/emit-cases.ts`: un caso por emisor de T4 y T5, por ejemplo
     `{ match: /^AS(\d+)$/, build: (m) => out.game.selectCharacter(Number(m[1])) }`; las
     credenciales no se reemiten (redactadas).
  3. `test/golden/coverage.golden.test.ts` → `golden coverage lists every prefix`, en el proyecto
     Vitest `protocol-golden` (`pnpm test:golden`); `pnpm check` lo excluye con
     `--exclude '**/*.golden.test.ts'` y `pnpm vitest run --project protocol` ya no lo incluye.
     Imprime una tabla
     prefijo (3 primeros caracteres) → nº de apariciones → registrado sí/no, y **falla** si
     alguno de estos no aparece en los goldens: `HC AlK AlE Af Ad Ac AH AQ AxK AYK HG ATK AV ALK AAK ASK GCK GDM GDK As BN BAT`
     (si falta, el problema es de captura del sprint 01: se anota y se para).
  4. `test/never-throws.test.ts` → `parseServer never throws on 20000 random lines`: PRNG con
     semilla fija; líneas formadas por un prefijo registrado (o aleatorio) + 0-60 caracteres de
     `|;,~-0123456789abcdefABCDEF\0é`.
- **Checks nombrados:** los cuatro anteriores; la tabla de cobertura copiada en el informe.
- **Test primero:** no.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| `registry rejects duplicate prefixes` | `packages/protocol/test/registry.test.ts` | Despacho sin ambigüedad |
| `parseServer returns unknown for an empty table` | ídem | Contrato C3 |
| 8 tests de framing de T2 | `packages/protocol/test/framing.test.ts` | C1 |
| 4 tests de cifrado de T3 | `packages/protocol/test/crypt.test.ts` | `#1` exacto |
| `parses <prefijo>` / `emits <emisor>` | `packages/protocol/test/packets/*.test.ts` | Cada paquete de T4-T6 |
| `golden: <fichero>` (4 por fichero) | `packages/protocol/test/golden/golden.test.ts` | Paquetes reales |
| `golden coverage lists every prefix` | `packages/protocol/test/golden/coverage.golden.test.ts` (proyecto `protocol-golden`) | Las capturas cubren el sprint |
| `parseServer never throws on 20000 random lines` | `packages/protocol/test/never-throws.test.ts` | Robustez |

## Criterios de aceptación

```bash
pnpm check                                         # verde (incluye depcruise: protocol sin node:*)
pnpm vitest run --project protocol                 # todos los tests de arriba salvo la cobertura
pnpm test:golden                                   # cobertura de goldens (necesita las capturas del sprint 01)
pnpm vitest run --project protocol -t "never throws"   # 1 passed
pnpm --filter @dc/oracle-proxy test                # sigue en verde tras sustituir splitters.ts
```

## Fuera de alcance

- Transporte TCP, IPC y bot (sprint 03).
- Máquina de fases y reducers (sprint 04).
- `GM`, `GA`, `Ow`, `SL`, `Im`, `ZPR` y el resto de la ráfaga de entrada: en este sprint dan
  `unknown` y aparecen en la tabla de cobertura (sprints 11, 13, 14, 16, 21).
- Descifrado de `mapData` y decodificación de celdas (sprint 11, C5).
- Cambio de personaje `HS`/`#S` (sprint 19).

## Trampas conocidas

- `As` (minúscula) y `ASK`/`ASE` (mayúscula) son prefijos distintos: el despacho es sensible a
  mayúsculas.
- `GDM` corto y largo comparten prefijo: se distinguen por número de campos (4 o 13), no por
  la clave vacía.
- `AQ` y `Ad` llevan texto libre: no partir por `|` ni decodificar `%`.
- `BAT` puede traer `|` dentro del mensaje: usar la regex, no `split("|")`.
- Las cuentas de `ALK` con accesorio obvijevan llevan `~` dentro del campo de accesorios: no
  partir por `~` al nivel del personaje.
- Un paquete del cliente con dos o más `ù` lo trocea el game (`GameHandler.java:41-48`): no
  afecta a este sprint, pero ningún emisor debe generar `ù` (se comprueba en el sprint de chat).
- No responder a prefijos desconocidos con `<2 letras>50` como hace el Flash
  (`DataProcessor.as:16-19`): el servidor lo tomaría como un paquete real.
- `import.meta.glob` necesita una ruta relativa literal; si Vitest no resuelve fuera de la raíz
  del paquete, configurar `server.fs.allow` con la raíz del repo en el proyecto `protocol`.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | `TESTING.md` dice "parsear cada línea capturada y volver a emitirla sin cambios"; para líneas del servidor no hay emisor. ¿Basta con snapshot para `in` y reemisión solo para `out`? | Bajo | Sí: snapshot para `in`, reemisión para `out` (T1 paso 3) |
| 2 | `out.game.deleteCharacter` codifica solo los espacios (`%20`), no todo `escape()` de AS2 | Bajo | Solo espacios, que es lo que compara el servidor (`GameClient.java:1983`) |
