# Sprint 01: oráculo, cuentas de test y golden packets

| Campo | Valor |
|---|---|
| Ejecutor principal | DEVIN (proxy TCP, CLI, SQL y sonda: todo verificable por comando); el USUARIO lanza el cliente Flash a mano para las capturas |
| Revisión | Ninguna por tarea (checks nombrados); OPUS revisa el resultado de la sonda `GD` (T7) antes de proponer la decisión al usuario |
| Depende de | Sprint 00 con informe `HECHO` |
| Carril | A |
| Acerca al modo Héroes | Base, con un paso directo: el proxy graba N sesiones simultáneas y la captura C11 deja grabado el protocolo de equipo `YHT` del lanzador Héroes actual, que es la especificación viva del modo Héroes |

## Objetivo

Al terminar existe `tools/oracle-proxy`: un proxy TCP que se pone entre el cliente Flash de
`../Demonis/03-retro` y el servidor docker, y graba cada paquete en `.jsonl` (formato C9) ya
anonimizado. Existen las cuentas `dctest1`…`dctest8` (script SQL idempotente), una batería
de capturas reales curadas en `fixtures/golden/` y `fixtures/scenarios/`, y el resultado de
probar en vivo el paquete `GD` (mapa completo descifrado), con una propuesta de decisión sobre
si el cliente necesita los SWF de mapas. Se comprueba con `pnpm --filter @dc/oracle-proxy test`,
`oracle-proxy lint fixtures` y el informe de la sonda.

## Contexto mínimo

### Servidor y cliente Flash

- Servidor docker (proyecto compose `demonis`, en `../Demonis`): login `127.0.0.1:1135`,
  game `127.0.0.1:15555`, MariaDB `127.0.0.1:3307`. Contenedores `demonis-login`,
  `demonis-game`, `demonis-mariadb`. Bases: `demonis_login` (cuentas **y personajes**:
  tablas `accounts`, `players`) y `demonis_game` (mundo: tabla `maps`).
- El cliente Flash lee su destino de
  `../Demonis/03-retro/resources/app/retroclient/config.json` (VERIFICADO: el loader AS2 lee
  `login.host`, `login.port`, `server.host` y `server.ports` de ese JSON). Contenido actual:

```json
{ "server.name": "Demonis", "login.host": "127.0.0.1", "login.port": 1135,
  "server.host": "127.0.0.1", "server.ports": [15555],
  "lang.url": "http://localhost:4545/dofus/", "lang.code": "es", "lang.isLocal": true }
```

- El cliente Flash conecta al game con la IP y el puerto del paquete `AYK` del login
  (VERIFICADO AS2 `dofus/aks/Account.as:739-805`, rama `bUseIp=false`), salvo IP propia en
  `config`. Por eso el proxy **reescribe `AYK`** y, por si acaso, se cambia también
  `server.ports`.
- `Lancer-Heros.bat` (Héroes, hasta 8 cuentas en una ventana) usa los recursos de
  `resources/app/retroclient` (`heroes/installation-paths.cjs:9`); se supone (INFERIDO) que
  lee el mismo `config.json`. Si el proxy no ve conexiones al usarlo, la captura C11 se salta y
  se anota.

### Transporte (lo que el proxy tiene que respetar)

| Dirección | Terminador | Detalle | Fuente |
|---|---|---|---|
| S→C | un byte `0x00` por mensaje | UTF-8. Un trozo TCP puede traer varios mensajes y un mensaje puede llegar partido. Algún `write` del servidor trae `\0` internos (`GM\|+a\0GM\|+b`): al partir salen varios mensajes, alguno vacío; los vacíos se ignoran | `login/LoginServer.java:29`, `game/GameServer.java:54-55`, `area/map/GameMap.java:1441-1447` |
| C→S | `\n\0` (bytes `0x0A 0x00`) | El servidor parte además por `\n` dentro de un mismo envío: el Flash manda `<cuenta>\n#1<hash>` en un solo envío y son **dos** paquetes | `login/LoginHandler.java:38-41`, `game/GameHandler.java:64-67` |
| Ambas | política XML | Lo primero que manda el servidor al abrir (login y game) es `<?xml version="1.0" ...</cross-domain-policy>` (la del login lleva `\n` internos). Si el cliente manda `<policy-file-request/>`, el servidor responde la política y cierra | `login/LoginClient.java:38-39`, `game/GameClient.java:131-132,172-175` |

### Paquetes que el proxy interpreta (solo estos)

| Paquete | Dir | Formato exacto | Ejemplo | Fuente |
|---|---|---|---|---|
| `AYK` | S→C (login) | `AYK<ip>:<puerto>;<ticket>`; `ticket` = id numérico de cuenta | `AYK127.0.0.1:15555;17` | `01-login/.../login/packet/ServerSelected.java:77` |
| `AT` | C→S (game) | `AT<ticket>` (primer paquete del cliente en el game) | `AT17` | `game/GameClient.java:2132-2168` |
| `HS` | S→C (game) | `HS<ticket de cambio>` y cierre; ticket `SW<accId>_<ms>_<uuid32hex>` | `HSSW17_1791566118877_0f3a...` | `game/GameClient.java:567-586` |
| `#S` | C→S (login) | `#S` y en la línea siguiente el ticket de cambio | `#S` / `SW17_...` | `01-login/.../login/packet/PacketHandler.java:24-34` |
| `#1` | C→S (login) | contraseña cifrada, línea que empieza por `#1` | `#1NIOMPWQTRZ` | `01-login/.../login/packet/Password.java:8-19` |
| `Im0152`, `Im0153` | S→C (game) | `Im0152;<fecha>~<ip>` última conexión, `Im0153;<ip>` IP actual | `Im0153;172.18.0.1` | `client/Player.java:2437,2439` |
| `AD` | C→S (game) | `AD<idPersonaje>\|<respuestaSecreta>` borrar personaje | `AD38\|DELETE` | `game/GameClient.java:1978-1992` |

### Formato de grabación (C9, con ampliación)

Una línea JSON por paquete, en este orden de claves:

```json
{"t":1534,"dir":"in","s":"h1","ch":"login","line":"HCabcdefghijklmnopqrstuvwxyzabcdef"}
```

- `t`: ms desde el inicio de la grabación (en un golden curado, desde su primer registro).
- `dir`: `"in"` = servidor → cliente; `"out"` = cliente → servidor.
- `s`: id de sesión `h1`, `h2`… (una por héroe/cuenta, se mantiene al pasar de login a game).
- **Ampliación de C9**: campo opcional `"ch": "login" | "game"`, el socket por el que viajó.
  Lo necesita `ReplayTransport` (sprint 03) para saber cuándo el cliente cambia de socket.
- `line`: el paquete sin terminador. Una línea C→S con `\n` interno se graba como varios
  registros `out`.
- Anonimizado **antes de escribir a disco** (reglas en T2).

### Cuentas de test

- La contraseña se guarda **en claro** en `accounts.pass` y el login la compara en claro tras
  descifrar `#1` (VERIFICADO `01-login/.../login/packet/Password.java:8-19`: "Comparaison directe
  en clair (pas de hash)"). No hay hash que calcular.
- Columnas usadas de `demonis_login.accounts` (VERIFICADO `00-kit/db-1.43.7/demonis_login.sql:26-63`):
  `guid` (auto), `account` (único, `latin1_swedish_ci`), `pass`, `pseudo` (**no puede estar
  vacío**: si lo está, el login manda `AlEr` y pide apodo, `AccountQueue.java:120-125`),
  `question` (def. `DELETE?`), `reponse` (def. `DELETE`), `banned`, `bannedTime`, `logged`
  (0 = desconectada; 1/2 provocan `AlEd`, `AccountQueue.java:36-75`), `subscribe` (0).
- El rango de MJ es **por personaje**: `demonis_login.players.groupe` (`-1` = jugador; `1` =
  Fondateur, con todos los comandos según `administration.groups`). El login marca la cuenta
  como MJ (`AlK1`) si algún personaje tiene `groupe > 0` (`01-login/.../object/Account.java:106-114`).
- El **game cachea** cuentas y personajes en memoria al cargarlos (`database/statics/data/AccountData.java:30-55`,
  `game/world/World.java:1705-1708`): un cambio de `groupe` por SQL con el game arrancado **no
  tiene efecto hasta reiniciar el contenedor `game`** (tarda unos 95 s; listo cuando su log
  dice `Server is ready ! Waiting for connection..`).
- Hoy existen las cuentas `sl1`…`sl8` y `test`: **no se tocan**.

### Antiflood del servidor

Más de 16 conexiones desde una IP en 1 s (game) o en 8 s (login) banean la IP **hasta reiniciar
el servidor** (`game/filter/PacketFilter.java:13-15,31`, `01-login/.../tool/packetfilter/PacketFilter.java:17-47`).
Con docker, todas las conexiones del PC llegan desde la misma IP de la pasarela: proxy, bot y
Flash suman juntos.

## Entregables

| Ruta | Qué es |
|---|---|
| `tools/oracle-proxy/src/proxy.ts` | Listeners login y game, reenvío, reescritura de `AYK` |
| `tools/oracle-proxy/src/splitters.ts` | Troceo temporal S→C y C→S (el sprint 02 lo sustituye por `@dc/protocol`) |
| `tools/oracle-proxy/src/correlate.ts` | Asignación de `sessionId` por ticket |
| `tools/oracle-proxy/src/recorder.ts` | Escritor `.jsonl` (anonimiza antes de escribir) |
| `tools/oracle-proxy/src/cli.ts` | Comandos `record`, `cut`, `lint`, `flash-config`, `probe-gd` |
| `tools/oracle-proxy/src/probe/gd-probe.ts` | Sonda en vivo del paquete `GD` |
| `tools/oracle-proxy/CAPTURAS.md` | Guía paso a paso de capturas para el usuario |
| `tools/oracle-proxy/test/*.test.ts` | Tests del proxy, del recorder y del curado |
| `packages/protocol/src/fixtures/c9.ts` | Tipos y funciones puras de C9: parsear, serializar, anonimizar, validar |
| `packages/protocol/test/c9.test.ts` | Tests de C9 |
| `tools/bot/sql/test-accounts.sql` | Cuentas `dctest1`…`dctest8`, idempotente |
| `tools/bot/scripts/db-apply.ts` | Aplica un `.sql` en `demonis-mariadb` |
| `fixtures/golden/<familia>/<caso>.jsonl` | Goldens curados (lista en T6) |
| `fixtures/golden/INDEX.md` | Qué captura origina cada golden y qué paquetes contiene |
| `fixtures/scenarios/*.jsonl` | Sesiones completas |
| `docs/TESTING.md` | Corrección: contraseña en claro, no hay hash (solo esa frase) |
| `sprints/reports/sprint-01.md` | Informe con el resultado de la sonda `GD` |

## Tareas

### T1: núcleo del proxy grabador (DEVIN, red y CLI con spec cerrada)

- **Lectura:** este sprint (Contexto mínimo); `docs/CONTRACTS.md` C1 y C9; `docs/research/01-protocolo.md` §1.2, §1.3, §2.1 y §2.6.
- **Pasos:**
  1. `splitters.ts` (temporal, sin dependencias):
     - `createServerSplitter()` → `{ push(chunk: Buffer): Buffer[] }`: acumula bytes y
       devuelve cada mensaje completo (sin el `0x00`), **cortando por bytes** (nunca decodificar
       antes de cortar: un carácter UTF-8 multibyte puede quedar partido entre trozos).
       Mensajes vacíos: se devuelven (para reenviarlos tal cual) pero no se graban.
     - `createClientSplitter()` → `{ push(chunk: Buffer): string[] }`: acumula, corta por la
       secuencia `0x0A 0x00`, decodifica UTF-8 y divide cada frame por `\n`; descarta trozos
       vacíos.
  2. `proxy.ts`: `createProxy(opts)` con `loginListen` (def. `127.0.0.1:11135`), `loginTarget`
     (def. `127.0.0.1:1135`), `gameListen` (def. `127.0.0.1:25555`), `gameTarget`
     (def. `127.0.0.1:15555`) y un `recorder`. Por cada conexión entrante abre una al destino.
     - C→S: reenvía cada trozo **inmediatamente y sin cambios**; graba una copia troceada.
     - S→C: reenvía mensaje a mensaje (bytes originales + `0x00`). Única modificación: en la
       conexión de login, un mensaje que empiece por `AYK` se reenvía como
       `AYK<gameListen.host>:<gameListen.port>;<ticket>`. **Se graba el original**.
     - Si uno de los dos lados cierra, cierra el otro.
  3. `correlate.ts`:
     - Conexión de login: graba en un búfer hasta identificarla. Si entre sus 3 primeras
       líneas C→S hay `#S` seguido de un ticket de cambio conocido, hereda el `s` de ese ticket;
       si no, recibe `h<k>` (k = 1, 2, 3… en orden de llegada). Se identifica a los 10 s como
       muy tarde.
     - Al ver S→C `AYK...;<ticket>` en una conexión con `s`, guarda `ticket → s`.
     - Conexión de game: búfer hasta la primera línea C→S `AT<ticket>`; si el ticket es
       conocido hereda su `s` (y se borra del mapa), si no recibe `g<n>`. A los 10 s sin `AT`,
       `g<n>`.
     - Al ver S→C `HS<ticket>` en el game, guarda `ticketDeCambio → s`.
     - Una conexión cuya única línea C→S es `<policy-file-request/>` no se graba (solo cuenta
       en las estadísticas del cierre).
  4. `recorder.ts`: `createRecorder(path)` → `{ write(rec: FixtureRecord): void; close(): Promise<void> }`;
     usa `serializeRecord` y `anonymizeRecord` de `@dc/protocol` (T2). Escribe en modo append,
     una línea por registro, y vacía el búfer en cada `write` (si el proceso muere, lo grabado
     queda en disco).
  5. CLI `record`: `pnpm --filter @dc/oracle-proxy start record --name <captura> [--login-listen h:p] [--game-listen h:p] [--login-target h:p] [--game-target h:p]`.
     Escribe en `fixtures/raw/<AAAAMMDD-HHMMSS>-<captura>.jsonl`; imprime `REC <ruta>` al
     arrancar, una línea por conexión (`+ login h1 desde 127.0.0.1:53211`) y, con `Ctrl+C`, un
     resumen (`h1: 312 in, 41 out`).
- **Checks nombrados:**
  - `proxy forwards server messages byte-exact and records them`
  - `server splitter handles several messages and a partial one in the same chunk`
  - `server splitter does not break a multibyte UTF-8 char split across chunks`
  - `client frame with internal newline is recorded as two out lines`
  - `proxy rewrites AYK to the proxy game port and records the original`
  - `game connection inherits the session of its AT ticket`
  - `login connection with #S inherits the session of the switch ticket`
  - `policy-only connection is not recorded`
  (todos en `tools/oracle-proxy/test/proxy.test.ts`, con servidores y clientes falsos de
  `node:net` en puertos efímeros; sin Demonis).
- **Test primero:** no.

### T2: C9 puro, anonimizado, `lint` y `cut` (DEVIN, funciones puras con reglas exactas)

- **Lectura:** este sprint (Formato de grabación y tabla de paquetes); `docs/CONTRACTS.md` C9.
- **Pasos:**
  1. `packages/protocol/src/fixtures/c9.ts` (sin `node:*`; lo usarán también el bot, el
     `ReplayTransport` y los tests golden):
     ```ts
     export type FixtureDir = "in" | "out";
     export type FixtureChannel = "login" | "game";
     export interface FixtureRecord { t: number; dir: FixtureDir; s: string; ch?: FixtureChannel; line: string }
     export function parseRecord(jsonLine: string): FixtureRecord;        // lanza Error con el número de columna si no es C9
     export function serializeRecord(r: FixtureRecord): string;           // claves en orden t,dir,s,ch,line; sin espacios
     export function anonymizeRecord(r: FixtureRecord, extraSecrets?: readonly string[]): FixtureRecord;
     export function lintRecord(r: FixtureRecord): string[];              // lista de problemas; vacía si está bien
     ```
  2. Reglas de `anonymizeRecord` (exactas, en este orden):
     1. `out` y `line` empieza por `#1` → `#1<REDACTED>`.
     2. `out` y `line` casa `^AD(\d+)\|` → `AD<id>|<REDACTED>`.
     3. `in` y `line` empieza por `Im`: toda IPv4 (`\b\d{1,3}(\.\d{1,3}){3}\b`) → `0.0.0.0`.
     4. Cada cadena de `extraSecrets` (longitud ≥ 3) se sustituye por `<REDACTED>` en
        cualquier `line`.
  3. Reglas de `lintRecord`: claves exactas (`t` entero ≥ 0, `dir`, `s` no vacío, `ch` opcional
     válido, `line` cadena sin `\0` ni `\n`); ningún `#1` seguido de algo distinto de
     `<REDACTED>`; ninguna IPv4 distinta de `127.0.0.1` y `0.0.0.0`.
  4. CLI `lint <ruta...>`: recorre `.jsonl` (recursivo en directorios), imprime
     `ruta:línea: problema` y sale con código 1 si hay alguno; si no, `OK <n> ficheros, <m> registros`.
  5. CLI `cut <raw.jsonl> --session <s> [--from <n>] [--to <n>] [--ch login|game] --out <ruta>`:
     copia los registros de esa sesión entre los números de línea indicados (1-based, del
     fichero raw), **re-etiqueta** la sesión como `h1` (con `--sessions h3,h5` re-etiqueta en
     orden a `h1`, `h2`…), rebasa `t` para que el primero sea 0, vuelve a anonimizar y valida
     con `lintRecord`.
- **Checks nombrados:** `c9 round-trips a record`, `c9 anonymizes #1 password`,
  `c9 anonymizes secret answer in AD`, `c9 replaces IPs in Im0152 and Im0153`,
  `c9 lint rejects unredacted #1`, `c9 lint rejects foreign IPv4` (en `packages/protocol/test/c9.test.ts`);
  `cut relabels sessions and rebases time` (en `tools/oracle-proxy/test/cut.test.ts`).
- **Test primero:** no.

### T3: cuentas de test `dctest1`…`dctest8` (DEVIN, SQL idempotente con salida verificable)

- **Lectura:** este sprint (Cuentas de test); `docs/TESTING.md`.
- **Pasos:**
  1. `tools/bot/sql/test-accounts.sql` (se ejecuta sobre `demonis_login`). Contenido mínimo:
     ```sql
     -- Cuentas de test del cliente nuevo. Idempotente. Contraseña en claro (Password.java:8-19).
     INSERT INTO accounts (account, pass, pseudo, question, reponse, banned, bannedTime, logged, subscribe)
     VALUES
       ('dctest1','dctest','Dctest1','DELETE?','DELETE',0,0,0,0),
       ('dctest2','dctest','Dctest2','DELETE?','DELETE',0,0,0,0),
       ('dctest3','dctest','Dctest3','DELETE?','DELETE',0,0,0,0),
       ('dctest4','dctest','Dctest4','DELETE?','DELETE',0,0,0,0),
       ('dctest5','dctest','Dctest5','DELETE?','DELETE',0,0,0,0),
       ('dctest6','dctest','Dctest6','DELETE?','DELETE',0,0,0,0),
       ('dctest7','dctest','Dctest7','DELETE?','DELETE',0,0,0,0),
       ('dctest8','dctest','Dctest8','DELETE?','DELETE',0,0,0,0)
     ON DUPLICATE KEY UPDATE pass = VALUES(pass), pseudo = VALUES(pseudo),
       banned = 0, bannedTime = 0, logged = 0;
     -- Personajes desconectados (por si un test murió a medias).
     UPDATE players p JOIN accounts a ON a.guid = p.account SET p.logged = 0
       WHERE a.account LIKE 'dctest%';
     -- dctest1 es MJ (Fondateur). Sin efecto en el game hasta reiniciar el contenedor game.
     UPDATE players p JOIN accounts a ON a.guid = p.account SET p.groupe = 1
       WHERE a.account = 'dctest1';
     SELECT a.account, a.pseudo, a.logged, COUNT(p.id) AS personajes, MAX(p.groupe) AS grupo
       FROM accounts a LEFT JOIN players p ON p.account = a.guid
       WHERE a.account LIKE 'dctest%' GROUP BY a.guid ORDER BY a.account;
     ```
  2. `tools/bot/scripts/db-apply.ts <fichero.sql> [--db demonis_login]`: ejecuta
     `docker exec -i demonis-mariadb sh -c 'mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" <db>'`
     pasando el fichero por stdin; muestra la salida; código de salida del proceso hijo. Nunca
     escribe la contraseña de root en pantalla ni en logs (la lee el `sh` del contenedor).
  3. Script raíz `db:test-accounts`: `tsx tools/bot/scripts/db-apply.ts tools/bot/sql/test-accounts.sql`.
     Si `tsx` no está ya, añadirlo con versión exacta y apuntarlo en `docs/versions.md`.
  4. En `docs/TESTING.md`, sustituir "El hash es el de `01-login`; el sprint 02 documenta el
     algoritmo exacto." por "La contraseña se guarda en claro en `accounts.pass`
     (`01-login/.../Password.java:8-19`); todas las cuentas de test usan `dctest`.".
- **Checks nombrados:** `pnpm db:test-accounts` dos veces seguidas; la segunda imprime
  exactamente 8 filas `dctest1`…`dctest8` con `logged` = 0 y sin errores de clave duplicada.
- **Test primero:** no.

### T4: guía de capturas y cambio de configuración del Flash (DEVIN, documento y script con salida fija)

- **Lectura:** este sprint (Servidor y cliente Flash, lista de capturas de T5).
- **Pasos:**
  1. CLI `flash-config --enable|--disable [--file <ruta>]` (por defecto
     `../Demonis/03-retro/resources/app/retroclient/config.json`):
     - `--enable`: si no existe `config.json.oracle-backup`, copia el original ahí; pone
       `login.port` = puerto de `--login-listen` (11135) y `server.ports` = `[25555]`; no toca
       nada más. Imprime el diff de las dos claves.
     - `--disable`: restaura desde `config.json.oracle-backup` y borra la copia.
     - Sin `--apply` solo imprime lo que haría (simulación). Con `--apply`, escribe.
  2. `tools/oracle-proxy/CAPTURAS.md`: para cada captura de la tabla de T5, una sección con:
     comando exacto del proxy, cuentas, pasos numerados para el usuario en el Flash, qué
     paquetes tienen que aparecer (para que el usuario compruebe con
     `findstr` o con `oracle-proxy lint`) y cómo detener. Incluye al principio: arrancar
     docker, `pnpm db:test-accounts`, `flash-config --enable --apply`; y al final
     `flash-config --disable --apply`.
- **Checks nombrados:** `flash-config edits only login.port and server.ports` y
  `flash-config --disable restores the backup byte-exact` (en `tools/oracle-proxy/test/flash-config.test.ts`,
  sobre una copia temporal del JSON de arriba).
- **Test primero:** no.

### T5: capturas en vivo con el cliente Flash (USUARIO, acción manual: lanza el Flash y juega)

- **Lectura:** `tools/oracle-proxy/CAPTURAS.md`.
- **Qué hace DEVIN antes:** comprobar que docker está arriba (`docker compose -p demonis ps`
  con los 3 servicios `Up`), ejecutar `pnpm db:test-accounts` y dejar al usuario el comando de
  cada captura. **DEVIN no lanza el Flash ni juega.**
- **Qué hace el usuario** (una ejecución del proxy por captura, `--name` = id):

| Id | Prioridad | Cuentas | Pasos | Paquetes que deben aparecer |
|---|---|---|---|---|
| C01 | P1 (sprints 02-04) | dctest1 | Login, elegir servidor, llegar a la lista de personajes (vacía) y cerrar | `HC`, `#1`, `Af`, `Ad`, `Ac`, `AH`, `AlK`, `AQ`, `Ax`, `AxK`, `AX`, `AYK`, `HG`, `AT`, `ATK0`, `AV`, `AV0`, `Ag`, `AL`, `ALK` |
| C02 | P1 | dctest1 | Crear el personaje `Dcuno`, clase 8 (Yopuka), sexo masculino, colores por defecto | `AA`, `AAK`, `ALK` con 1 personaje |
| C03 | P1 | dctest1 | Entrar al mundo con `Dcuno`, esperar 5 s quieto y cerrar | `AS`, `Rx`, `ASK`, `SL`, `Im189`, `GC1`, `GCK`, `As`, `GDM`, `GI`, `GM`, `GDK` |
| C04 | P1 | dctest1 | En el mismo mapa: andar 3 veces a celdas distintas; la cuarta, pulsar otra celda a mitad de camino | `GA001`, `GA<n>;1;`, `GKK`, `BN`, `GKE` |
| C07 | P1 | dctest1 | Login con contraseña `malamala` | `#1`, `AlEf` |
| C12 | P1 | dctest1 | En juego, "cambiar de personaje" y volver a entrar con `Dcuno` | `HS`, `#S` (login), `AlK`, `ALK`, `ASK` |
| C13 | P1 | dctest1 y dctest2 | Con `Lancer-Heros.bat`, conectar las dos cuentas a la vez (crear `Dcdos` en dctest2 si hace falta) | dos sesiones `h1` y `h2` intercaladas |
| C15 | P1 | dctest1 (MJ) | Requiere haber reiniciado el game tras T3 con `Dcuno` creado. Consola admin: `TP 10298 314`, `LIFE 100` | `BATP...`, `BAT0\|0\|\|...`, `GDM` |
| C05 | P2 | dctest1 | Salir del mapa por un borde y entrar en otro | segundo `GDM`, `GI`, `GDK` |
| C06 | P2 | dctest1 y dctest2 | Chat general `hola mundo`; chat general `où où où` (tres letras ù, para la trampa del formato `ù`); privado a `Dcdos`; comando `.infos` | `BM*`, `cMK`, `BM<nombre>` |
| C08 | P2 | dctest1 | Pelea contra un grupo de monstruos débil cerca del inicio (con `TP` de admin si hace falta): colocarse, listo, lanzar un hechizo, moverse, pasar turno, terminar | `GJK`, `GP`, `Gp`, `GR1`, `GS`, `GTL`, `GTS`, `GA300`, `GA001`, `Gt`, `GE` |
| C09 | P2 | dctest1 y dctest2 | Intercambio: `Dcuno` invita, `Dcdos` acepta, añadir un objeto y kamas, validar los dos | `ER1`, `ERK`, `EA`, `ECK1`, `EMO+`, `EK`, `EV` |
| C10 | P2 | dctest1 y dctest2 | Invitar a grupo y aceptar | `PI`, `PIK`, `PA`, `PCK`, `PL`, `PM+` |
| C11 | P2 | dctest1, dctest2, dctest3 | Con `Lancer-Heros.bat`: abrir el panel Héroes (`Alt+H`), "Preparar la selección" con `Dcuno` de maestro y botín al maestro | `YHQE1`, `YHT\|<uuid>\|read`, `YHT\|...\|grant\|`, respuestas `YHT\|<uuid>\|{...}`, `PCK`, `PM` |
| C14 | P2 | dctest1 | Empezar una pelea y cerrar el cliente; volver a entrar | `AL` respondido con `ASK` sin `ALK` (auto-rejoin, `GameClient.java:2090-2102`) y después paquetes de pelea (`GJK`, `GTL`...) |

- **Checks nombrados:** existen en `fixtures/raw/` las capturas P1; `oracle-proxy lint fixtures/raw`
  imprime `OK`. Las P2 que no se hayan podido hacer se listan en el informe con el motivo.
- **Test primero:** no.

### T6: curado de goldens y escenarios (DEVIN, cortes mecánicos con el CLI `cut`)

- **Lectura:** T2 (CLI `cut`); `docs/CONTRACTS.md` C9; la tabla de T5.
- **Pasos:**
  1. Con `oracle-proxy cut` producir como mínimo estos ficheros (una fila por fichero; si la
     captura no existe, se omite y se anota en `INDEX.md`):

| Fichero | Origen | Contenido |
|---|---|---|
| `fixtures/golden/login/ok.jsonl` | C01, `--ch login` | de `HC` a `AYK` |
| `fixtures/golden/login/bad-password.jsonl` | C07 | de `HC` a `AlEf` |
| `fixtures/golden/account/ticket-and-list.jsonl` | C01, `--ch game` | de `HG` a `ALK` |
| `fixtures/golden/char/create.jsonl` | C02 | de `AA` a `ALK` |
| `fixtures/golden/char/select-and-enter.jsonl` | C03 | de `AS` a `GDK` |
| `fixtures/golden/login/switch-character.jsonl` | C12 | de `HS` a `ASK` |
| `fixtures/golden/move/walk.jsonl` | C04 | todos los `GA`, `GKK`, `GKE`, `BN` y sus respuestas |
| `fixtures/golden/basic/console.jsonl` | C15 | `BA...` y `BAT...` |
| `fixtures/golden/map/gd-full.jsonl` | T7 | `GD` y su `GDM` largo |
| `fixtures/golden/map/change.jsonl`, `chat/*.jsonl`, `fight/pvm.jsonl`, `exchange/trade.jsonl`, `party/invite.jsonl`, `heroes/yht.jsonl`, `fight/rejoin.jsonl` | C05, C06, C08, C09, C10, C11, C14 | si existen |
| `fixtures/scenarios/login-enter-dctest1.jsonl` | C01 + C03 | sesión completa, login y game |
| `fixtures/scenarios/heroes-two-sessions.jsonl` | C13 | dos sesiones (`--sessions`) |

  2. `fixtures/golden/INDEX.md`: tabla fichero → captura → lista de prefijos distintos que
     contiene (generada con un pequeño comando `oracle-proxy index fixtures/golden`).
  3. `oracle-proxy lint fixtures` en verde.
- **Checks nombrados:** `pnpm --filter @dc/oracle-proxy start lint fixtures` → `OK`;
  `git status` muestra los `.jsonl` curados y ningún fichero de `fixtures/raw/`.
- **Test primero:** no.

### T7: sonda en vivo del paquete `GD` (DEVIN, script determinista con informe)

- **Lectura:** este sprint (Contexto mínimo); `docs/research/01-protocolo.md` §2.2, §3.1, §7.1-§7.3; `docs/research/03-pipeline-assets.md` §4.3.
- **Datos exactos que necesita:**
  - Secuencia mínima (sin cifrado): login `1135`: recibir `<?xml...` (ignorar) y
    `HC<clave32>`; enviar `1.43.7e|es`, después `dctest8` y `#1<cifrado>` (dos líneas), después
    `Af`; esperar `AlK`; enviar `Ax`; esperar `AxK`; enviar `AX2`; esperar `AYK<ip>:<puerto>;<ticket>`;
    cerrar. Game: esperar `HG`; enviar `AT<ticket>`; esperar `ATK0`; enviar `AV`, `Ages`, `AL`;
    esperar `ALK`. Si `ALK<ms>|0` (sin personajes): enviar `AADcocho|8|0|-1|-1|-1` y esperar
    `AAK` y el nuevo `ALK`. Enviar `AS<id>`; esperar `ASK`; enviar `GC1`; esperar
    `GDM|<id>|<fecha>|<claveHex>`; enviar `GI`; esperar `GDK`; enviar `GD`; esperar el `GDM` largo.
  - Cifrado `#1` (`01-login/.../Password.java:26-59`, inverso exacto; AS2 `ank/utils/Crypt.as:7-25`):
    ```
    HASH = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_"
    out = "#1"; para cada i: c = code(pass[i]); k = code(key[i])
      out += HASH[(floor(c/16) + k % 64) % 64] + HASH[(c % 16 + k % 64) % 64]
    vector: cryptPassword("admin", "abcdefghijklmnopqrstuvwxyzabcdef") = "#1NIOMPWQTRZ"
    ```
  - `GDM` largo (`common/SocketManager.java:338-349`):
    `GDM|<id>|<fecha>||<w>|<h>|<bgID>|<musicID>|<ambianceID>|<outDoor int>|<capabilities>|<mapData>|1`
    (13 campos al partir por `|`; la clave va vacía; `mapData` ya descifrado en `GameMap.java:150-162`).
  - Descifrado local (`common/CryptManager.java:120-156,197-216`):
    ```
    prepareKey(hex): s = concat(chr(parseInt(hex[i..i+2],16)) para i par); return decodeURIComponent-latin1(s)  // %XX -> char
    checksum(s): "0123456789ABCDEF"[(suma de code(c) % 16) % 16]
    decypher(dataHex, k): c = parseInt(checksum(k),16)*2
      out = concat(chr(parseInt(dataHex[i..i+2],16) XOR code(k[(i/2 + c) % len(k)])) para i par)
      return unescape-latin1(out)
    ```
    Vector: mapa 10000, clave de `maps.key`, checksum `F`, desplazamiento 30, resultado de
    4790 caracteres que empieza por `HhfDeaaaaa` (479 celdas × 10).
  - Datos de BD: `docker exec demonis-mariadb sh -c 'mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" -N -B -e "SELECT date,width,heigth,bgID,musicID,ambianceID,outDoor,capabilities,\`key\`,mapData FROM demonis_game.maps WHERE id=<id>"'`
    (la columna de alto se llama `heigth`, con la errata).
- **Pasos:**
  1. `src/probe/gd-probe.ts` implementa la secuencia con `node:net` y `splitters.ts`, graba con
     el `recorder` en `fixtures/raw/<ts>-probe-gd.jsonl` y compara, para el mapa en que aparece
     el personaje: `id`, `date`, `width`, `heigth`, `bgID`, `musicID`, `ambianceID`, `outDoor`,
     `capabilities` y `mapData` (GD) contra `decypher(maps.mapData, prepareKey(maps.key))`
     (o `maps.mapData` tal cual si `key` está vacía). Longitud esperada:
     `(w*h + (w-1)*(h-1)) * 10`.
  2. Opción `--account <cuenta> --maps 10298,7423,10000,11975,126`: si la cuenta es MJ en el
     game (comprobado enviando `BAWHO` y recibiendo un `BAT` en 3 s), para cada mapa envía
     `BATP <id> -1` (celda libre aleatoria), espera `GDM`, `GI`, `GDK`, `GD` y compara. Estos
     mapas cubren: inicio (10298), dos con clave (7423, 10000), uno con clave vacía (11975) y
     uno de 11×16 (126).
  3. Salida: `fixtures/raw/probe-gd-report.json` con una fila por mapa
     (`{mapId, gdFields, dbFields, cellsEqual, firstDiffIndex, lengthGd, lengthExpected}`) y un
     resumen en stdout. Cierra la sesión limpia (cerrar socket tras `GDK`).
  4. Escribir en el informe del sprint una sección "Resultado de `GD`" con el resumen y una
     propuesta: si `cellsEqual` es cierto en todos los mapas probados, el runtime puede tomar
     celdas, fondo, música, ambiente, exterior y capabilities de `GD` y **no necesita los SWF
     de mapas**; los SWF siguen siendo útiles offline para `canAggro`, `canUseObject`,
     `canUseInventory`, `canChangeCharac` (que `GD` no trae) y para previsualizar mapas sin
     servidor. La decisión la firma el usuario (pregunta abierta 1).
- **Checks nombrados:** el comando `pnpm --filter @dc/oracle-proxy start probe-gd`
  termina con código 0 y la línea `GD 10298: cellsEqual=true` (o el mapa en que esté
  `Dcocho`); `oracle-proxy lint fixtures/raw` en verde tras la sonda.
- **Test primero:** sí: antes de conectar, `gd-probe decrypts map 10000 like the research vector`
  (test con la fila de BD del mapa 10000 guardada en `tools/oracle-proxy/test/data/map-10000.json`)
  tiene que fallar contra un `decypher` vacío y pasar después.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| `proxy forwards server messages byte-exact and records them` | `tools/oracle-proxy/test/proxy.test.ts` | Reenvío transparente |
| `server splitter handles several messages and a partial one in the same chunk` | ídem | Framing S→C |
| `server splitter does not break a multibyte UTF-8 char split across chunks` | ídem | Corte por bytes |
| `client frame with internal newline is recorded as two out lines` | ídem | `cuenta\n#1hash` |
| `proxy rewrites AYK to the proxy game port and records the original` | ídem | Traspaso al game por el proxy |
| `game connection inherits the session of its AT ticket` | ídem | Correlación login→game |
| `login connection with #S inherits the session of the switch ticket` | ídem | Cambio de personaje |
| `policy-only connection is not recorded` | ídem | Ruido de Flash |
| `c9 round-trips a record` y los 5 de anonimizado y lint | `packages/protocol/test/c9.test.ts` | C9 |
| `cut relabels sessions and rebases time` | `tools/oracle-proxy/test/cut.test.ts` | Curado |
| `flash-config edits only login.port and server.ports` | `tools/oracle-proxy/test/flash-config.test.ts` | No rompe la config del usuario |
| `flash-config --disable restores the backup byte-exact` | ídem | Vuelta atrás |
| `gd-probe decrypts map 10000 like the research vector` | `tools/oracle-proxy/test/gd-probe.test.ts` | Descifrado local correcto |

## Criterios de aceptación

```bash
pnpm check                                              # verde
pnpm --filter @dc/oracle-proxy test                     # todos los tests de arriba en verde
pnpm db:test-accounts                                   # 8 filas dctest1..dctest8, logged=0 (dos veces)
pnpm --filter @dc/oracle-proxy start lint fixtures      # OK <n> ficheros, <m> registros
pnpm --filter @dc/oracle-proxy start probe-gd           # GD <mapa>: cellsEqual=true ; código 0
ls fixtures/golden/login fixtures/golden/char fixtures/scenarios   # ficheros de T6
```

## Fuera de alcance

- Parsers tipados de paquetes y registro `PACKET_TABLE` (sprint 02).
- Bot headless reutilizable y transporte del cliente (sprint 03); la sonda de T7 es un
  script de un solo uso y no se reutiliza.
- Crear los personajes de `dctest3`…`dctest7` y la promoción a MJ efectiva con reinicio
  automático (sprint 04, comando `bot setup`).
- Convertir SWF de mapas (sprint 06, según la decisión de T7).

## Trampas conocidas

- **No decodificar antes de cortar** los mensajes S→C: un `TextDecoder` sobre un trozo TCP
  partido en mitad de una letra con tilde produce `U+FFFD` y el golden queda corrupto.
- **Antiflood**: no lanzar `probe-gd`, el Flash y los tests a la vez. Si aparece un baneo
  (conexiones cerradas nada más abrir, sin `HC`/`HG`), reiniciar con
  `docker compose -p demonis restart login game`; el baneo vive en memoria.
- `docker compose ps` sin `-p demonis` desde otra carpeta sale vacío: no significa que esté caído.
- El Flash a veces abre una conexión solo para pedir la política (`<policy-file-request/>`):
  el servidor responde y cierra. No es un error.
- Una cuenta con `logged` ≠ 0 tras un cierre brusco recibe `AlEd` y se desconecta: volver a
  lanzar `pnpm db:test-accounts` o esperar 2 s y reintentar una vez (el login manda `WK` al game).
- `GD` con `player` nulo hace NPE y el servidor **cierra la sesión** (`GameClient.java:6326-6328`
  no comprueba `player`): enviar `GD` solo tras `ASK`.
- `GI` repetido para el mismo mapa en menos de 800 ms se ignora (`GameClient.java:6353-6362`):
  un `GI` por `GDM`.
- El `config.json` del Flash es del usuario: `flash-config` siempre deja copia y `--disable`
  la restaura. Nunca editarlo a mano desde un script sin copia.
- El `t` de los ficheros raw es global a la grabación; el de los goldens curados empieza en 0.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | Si la sonda `GD` sale bien, ¿el runtime carga el mapa por red? | Firmada (usuario, 10-oct-2026) | Sí: el runtime pide `GD` tras cada `GDM` y usa el `mapData` descifrado que devuelve. Los JSON del sprint 06 quedan para previsualizar sin servidor, el test de paridad y los cuatro flags `can*`. Si la sonda falla, se vuelve a preguntar |
| 2 | Contraseña común `dctest` en claro, versionada en `tools/bot/sql/test-accounts.sql` | Bajo | Se acepta: servidor local de pruebas; nunca se usa en otro servidor |
| 3 | ¿Puede el script `flash-config` editar `../Demonis/03-retro/.../config.json` (con copia) o lo cambia el usuario a mano? | Bajo | El script solo simula; el usuario ejecuta `--apply` |
| 4 | Promover `Dcuno` (dctest1) a Fondateur (`groupe = 1`) en la BD local para tener consola admin en tests | Bajo | Se aplica en T3; se anota en `docs/decisions.md` |
