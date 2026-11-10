# 01 - Protocolo de red Demonis (login + game) para el cliente nuevo

Fecha: 2026-10-09. Fuentes: servidor Demonis (`01-login/src`, `02-game/src`), cliente Flash 1.43.7 de Demonis
decompilado con JPEXS (`loader.swf` -> `scratchpad/out/loader_as/scripts/__Packages/...`, ficheros AS2 legibles),
README de Demonis. No se ha usado codigo de Hetwan ni de los directorios prohibidos.

Convenciones del documento:

- **VERIFICADO (X:linea)**: leido literalmente en el codigo fuente indicado. Rutas Java relativas a
  `Demonis/02-game/src/` (game) o `Demonis/01-login/src/org/starloco/locos/` (login) salvo que se diga otra cosa.
  Rutas AS2 (cliente Flash original, usado como especificacion de lo que el cliente espera) relativas a
  `scratchpad/out/loader_as/scripts/__Packages/` y marcadas como `AS2 dofus/aks/X.as`. El scratchpad es
  `C:/Users/usuario/AppData/Local/Temp/claude/sesion/475ab62a-159f-4a55-9a47-9a6e34d74a25/scratchpad`
  (temporal); para regenerar los AS2: exportar scripts de `Demonis/03-retro/resources/app/retroclient/loader.swf` con JPEXS
  (`scratchpad/ext/ffdec/ffdec-cli.exe -export script <dir> loader.swf`). Las lineas AS2 citadas son del fichero exportado.
- **INFERIDO**: deducido (por ejemplo, de convenciones Dofus 1.29 o de leer solo un lado del protocolo). Hay que
  comprobarlo en vivo antes de depender de ello.
- `C->S` = cliente a servidor; `S->C` = servidor a cliente. `<campo>` = valor variable. `|`, `;`, `,`, `~`, `^`, `#`
  son separadores literales.
- **Dentro de las tablas**, el separador de paquete aparece escrito `\|` (escape obligatorio de Markdown para que la tabla no se
  rompa). En el protocolo real es un `|` simple, sin barra invertida. Fuera de tablas (bloques de codigo y texto) se escribe `|`.

---

## 1. Transporte

### 1.1 Puertos por defecto

| Servicio | Puerto | Clave de config | Fuente |
|---|---|---|---|
| Login (cliente) | **1135** | `system.server.login.port` (login) | VERIFICADO `01-login/config.properties.example:9` |
| Version esperada por el login | `1.43.7` | `system.server.login.version` | VERIFICADO `01-login/config.properties.example:10` |
| Game (cliente) | **5555** | `server.port` (game) | VERIFICADO `02-game/config.properties.example:9` |
| Exchange login<->game (interno, NO lo usa el cliente) | 6667 | `system.server.exchange.port` / `exchange.port` | VERIFICADO `01-login/config.properties.example:5`, `02-game/config.properties.example:13` |
| Id del servidor de juego | 2 | `server.id` | VERIFICADO `02-game/config.properties.example:2` |

El login hace bind en `system.server.login.ip` si existe y no es `0.0.0.0`; si no, en todas las interfaces
(VERIFICADO `login/LoginServer.java:40-44`). El game hace bind en `0.0.0.0:server.port` (VERIFICADO `game/GameServer.java:75`).

### 1.2 Framing (terminadores) y codificacion

Ambos servidores usan Apache MINA `TextLineCodecFactory`:

- Login: `new TextLineCodecFactory(Charset.forName("UTF8"), LineDelimiter.NUL, new LineDelimiter("\n\0"))`
  (VERIFICADO `login/LoginServer.java:29`).
- Game: `new TextLineCodecFactory(StandardCharsets.UTF_8, LineDelimiter.NUL, new LineDelimiter("\n\0"))` con
  `setDecoderMaxLineLength(16384)` (VERIFICADO `game/GameServer.java:54-55`).

Consecuencias exactas para el cliente nuevo:

| Direccion | Codificacion | Terminador | Detalle |
|---|---|---|---|
| S->C | UTF-8 | cada mensaje termina en un byte `0x00` | El encoder de MINA anade `\0` tras cada `session.write(String)`. Un `write` = un paquete. |
| C->S | UTF-8 | cada mensaje termina en `\n\0` (bytes `0x0A 0x00`) | El decoder corta por la secuencia `\n\0`. El cliente Flash anade `\n` a todo envio (VERIFICADO AS2 `dofus/aks/Aks.as:241-244`) y `XMLSocket.send` anade el `\0` (comportamiento estandar de Flash, INFERIDO pero coherente con el decoder). |
| C->S, varios comandos | UTF-8 | `\n` interno | Dentro de un mensaje, el login y el game hacen `split("\n")` y procesan cada trozo como un paquete (VERIFICADO `login/LoginHandler.java:38-41`, `game/GameHandler.java:64-67`). Asi viaja `login\n#1hash`. |
| Longitud maxima C->S en game | 16384 caracteres por linea | | VERIFICADO `game/GameServer.java:55`. El cliente Flash recorta a `dofus.Constants.MAX_MESSAGE_LENGTH` (AS2 `Aks.as:209-212`). |

Recomendacion de implementacion (proceso principal Electron, `net.Socket`):

- Enviar: `socket.write(Buffer.from(cmd + "\n\0", "utf8"))`.
- Recibir: acumular bytes en un buffer, cortar por `0x00`, decodificar cada trozo como UTF-8 (cortar en bytes,
  no en string, para no partir multibyte). Ignorar trozos vacios.

### 1.3 Politica XML de Flash

- Al **abrir** la conexion de login, el servidor envia primero la politica XML y despues `HC<clave>` (VERIFICADO
  `login/LoginClient.java:20-25,38-39`).
- Al **abrir** la conexion de game, el servidor envia primero la politica XML y despues `HG` (VERIFICADO
  `game/GameClient.java:98-103,129-132`).
- Si el cliente manda `<policy-file-request/>`, el servidor responde la politica y **cierra** la sesion
  (VERIFICADO `login/packet/PacketHandler.java:18-22`, `game/GameHandler.java:35-38`, `game/GameClient.java:172-175`).

Texto exacto de la politica (game, sin saltos; la del constructor de login lleva `\n` tras dos etiquetas):

```
<?xml version="1.0" encoding="UTF-8"?><cross-domain-policy><site-control permitted-cross-domain-policies="all"/><allow-access-from domain="*" to-ports="*" secure="false"/><allow-http-request-headers-from domain="*" headers="*" secure="false"/></cross-domain-policy>
```

**Regla para el cliente nuevo**: no enviar nunca `<policy-file-request/>`. Al recibir, descartar todo paquete que
empiece por `<?xml` (es el primer mensaje de ambas conexiones).

### 1.4 Cifrado de paquetes (`encryptPacket`, `ATK`, `Ak`)

- Interruptor: `options.encryptPacket = false` en el ejemplo (VERIFICADO `02-game/config.properties.example:84`,
  leido en `kernel/Config.java:222`). El README lo declara desactivado para 1.43.7 (VERIFICADO `02-game/README.md:31`).
- Con cifrado desactivado, la respuesta al ticket es literalmente `ATK0` (VERIFICADO `game/GameClient.java:2172-2173`) y
  `GameClient.send` escribe el texto plano (VERIFICADO `game/GameClient.java:10297-10311`).
- Con cifrado activado (no recomendado): el servidor envia `ATK1` + `8fd8ad4a38cdd0432248a76f8f148ceb` (clave fija,
  hex) y prepara la clave (VERIFICADO `game/GameClient.java:2168-2171`). Desde ese momento:
  - S->C: `cryptMessage` = `HEX[1]` + `HEX[checksum]` + XOR hex del mensaje escapado (VERIFICADO `common/CryptManager.java:159-175`).
  - C->S: el servidor descifra todo salvo paquetes que empiecen por `AT`, `Ak`, `CNXN`, `Wp` y salvo el formato `ù`
    (VERIFICADO `game/GameHandler.java:50-62`).
  - El cliente Flash, al recibir `ATK<k><clave>` con k>0, guarda la clave y envia `Ak<k>` (VERIFICADO AS2
    `dofus/aks/Account.as:846-866` y `:169-172`). El handler `Ak` del servidor esta vacio (VERIFICADO `game/GameClient.java:1811-1813`).
- **Decision para el cliente nuevo**: implementar solo `ATK0` (sin cifrado). Si llega `ATK` con primer caracter hex
  distinto de `0`, mostrar error "servidor con cifrado no soportado". Opcionalmente implementar el algoritmo (seccion 7.3
  reutiliza el mismo XOR) pero no es necesario con la configuracion Demonis.

### 1.5 Formato `ù` de 3 partes (`base64ùchecksumùcomando`)

Codigo del servidor (VERIFICADO `game/GameHandler.java:41-48`):

```java
boolean is143Packet = false;
if (packet.contains("ù")) {
    String[] parts = packet.split("ù");
    if (parts.length >= 3) { packet = parts[2]; is143Packet = true; }
}
```

- Solo existe en el **game** (el login no lo trata: `login/LoginHandler.java:35-43` y `login/packet/PacketHandler.java`).
- El servidor **no valida** ni la parte base64 ni el checksum: se queda con el tercer trozo y descarta el resto.
- Quien lo genera: el `send` del AS2 llama a `this.api.electron.applyPacketToSendPostProcessing(sData)` cuando el
  jugador ya esta en juego (VERIFICADO AS2 `dofus/aks/Aks.as:229-232`). Esa funcion vive en el proceso Electron del
  cliente oficial (`resources/app/main.jsc`, bytecode V8 ilegible: no encontre la cadena en el binario). Que sea esa
  funcion la que produce el formato `ù` es **INFERIDO** (el README lo describe como formato del cliente 1.43.7:
  VERIFICADO `02-game/README.md:31`, `01-login/README.md:17`).
- **El cliente nuevo NO debe enviarlo**: el servidor procesa igual un paquete plano (si no contiene `ù`, sigue el flujo
  normal; con `encryptPacket=false` no hay descifrado).
- **Trampa**: si un paquete plano contiene dos o mas `ù` (por ejemplo un mensaje de chat en frances "où ... où"), el
  servidor lo partira y procesara solo el tercer trozo. Si contiene exactamente una `ù`, `split` da 2 partes y no pasa
  nada. Regla para el cliente nuevo: **sustituir `ù` por `u` (o por `%C3%B9` si el destino lo desescapa) en todo texto
  libre enviado** (chat, nombres de gremio, mensajes privados). INFERIDO a partir del codigo anterior; verificar con un
  mensaje de prueba.

### 1.6 Checksums

- No hay checksum de transporte en claro. El checksum de `Aks.checksum` (suma de `charCode % 16`, resultado en hex
  0-F) solo se usa en el cifrado de paquetes y en las claves de mapa (VERIFICADO AS2 `dofus/aks/Aks.as:313-323`,
  Java `common/CryptManager.java:120-131`, `:218-223`).
- La telemetria `HT...` que el cliente Flash envia al recibir `HT` no la pide el servidor Demonis (no hay `HT` en
  `GameClient`) y el `case 'H'` solo atiende `HS` (VERIFICADO `game/GameClient.java:311-317`). El cliente nuevo no la
  necesita.

### 1.7 Keepalive / ping

| Paquete | Dir | Respuesta | Fuente |
|---|---|---|---|
| `ping` | C->S (game) | `pong` | VERIFICADO `game/GameClient.java:178-181`, `common/SocketManager.java:976-980` |
| `qping` | C->S (game) | `qpong` | VERIFICADO `game/GameClient.java:182-185`, `common/SocketManager.java:982-986` |
| `rpong<x>` | C->S (game) | ninguna (ignorado) | VERIFICADO `game/GameClient.java:186-188` |
| `rping<x>` | S->C | el cliente Flash responde `rpong<x>` (`sData.substr(5)`) | VERIFICADO AS2 `dofus/aks/DataProcessor.as` (case `"r"`). En el servidor el envio de `rping` esta **comentado** (`game/GameHandler.java:129-139`). |

El cliente nuevo debe:

- Responder `rpong<resto>` si alguna vez recibe `rping<resto>` (defensivo).
- Enviar `qping` periodicamente solo si quiere medir latencia; no es obligatorio.

### 1.8 Timeouts del servidor

- Game: `setIdleTime(IdleStatus.BOTH_IDLE, 600)` = 10 min (VERIFICADO `game/GameServer.java:57`). El handler
  `sessionIdle` **solo escribe un log** (el kick esta comentado) (VERIFICADO `game/GameHandler.java:127-140`). Es decir:
  el servidor no corta por inactividad de red. Aun asi, recomendacion: enviar `qping` cada 2-5 min por si hay NAT/proxy.
- Login: sin idle time configurado (VERIFICADO `login/LoginServer.java:27-32`).
- `GameClient.lastPacketTime` se actualiza en cada paquete (VERIFICADO `game/GameClient.java:166`) pero no se usa para
  expulsar (no aparece mas en el codigo salvo su declaracion, VERIFICADO por grep).
- Turnos de combate: `gameplay.combat.turnSeconds=60` en la config de ejemplo (VERIFICADO `02-game/config.properties.example:107`).

### 1.9 Respuesta por defecto del cliente Flash a paquetes desconocidos

El AS2 responde a todo paquete S->C con prefijo no reconocido enviando `<2 primeras letras>50` (por ejemplo `Zz50`)
(VERIFICADO AS2 `dofus/aks/Aks.as` funcion `defaultProcessAction` y `DataProcessor.as:16-19`). Es un artefacto del
cliente oficial; **el cliente nuevo no debe imitarlo** (el servidor lo trataria como paquete real).

---

## 2. Login paso a paso (01-login)

Maquina de estados del login (VERIFICADO `login/LoginClient.java:97-99`):
`WAIT_VERSION -> WAIT_ACCOUNT -> WAIT_PASSWORD -> SERVER` (+ `WAIT_NICKNAME`, `WAIT_SWITCH_TICKET`).

### 2.1 Secuencia completa (caso feliz)

| # | Dir | Paquete (ejemplo) | Significado | Fuente |
|---|---|---|---|---|
| 1 | S->C | `<?xml ...cross-domain-policy...>` | politica Flash, ignorar | `login/LoginClient.java:38` |
| 2 | S->C | `HCabcdefghijklmnopqrstuvwxyzabcdef` | `HC` + clave de 32 letras `a-z` aleatorias | `login/LoginClient.java:39`, `login/LoginHandler.java:80-88` |
| 3 | C->S | `1.43.7e\|fr` | version (+ `e` si cliente Electron, + `s` si streaming) + `\|` + idioma | AS2 `dofus/aks/Account.as:36-39`; servidor `login/packet/PacketHandler.java:37-48` |
| 4 | C->S | `admin1\n#1<hash>` | nombre de cuenta y contrasena cifrada, en el mismo envio separados por `\n` | AS2 `Account.as:58`; servidor `PacketHandler.java:50-79` |
| 5 | C->S | `Af` | pide posicion de cola (el cliente lo manda justo despues del logon) | AS2 `dofus/aks/Aks.as` `onHelloConnectionServer` + `Account.as:160-163`; servidor `PacketHandler.java:92-94` |
| 6 | S->C | `Af0\|0\|0\|1\|-1` | cola: posicion 0, totalAbo 0, totalNoAbo 0, boton 1, -1 | `login/packet/AccountQueue.java:130` |
| 7 | S->C | `Ad<pseudo>` | apodo de la cuenta | `AccountQueue.java:131` |
| 8 | S->C | `Ac0` | comunidad 0 | `AccountQueue.java:132` |
| 9 | S->C | `AH2;1;110;1` | lista de servidores (ver 2.4) | `AccountQueue.java:133`, `login/object/Server.java:40-45` |
| 10 | S->C | `AlK0` / `AlK1` | login correcto; `1` = cuenta con GM (abre consola admin) | `AccountQueue.java:134`; AS2 `Account.as:290-299` |
| 11 | S->C | `AQ<pregunta secreta>` | pregunta secreta (texto) | `AccountQueue.java:137` |
| 12 | C->S | `Ax` | pide lista de servidores con personajes | AS2 `Account.as:83-86`; servidor `PacketHandler.java:100-102` |
| 13 | S->C | `AxK31536000000\|2,3` | `AxK` + ms de abono restante + (`\|<serverId>,<numPersonajes>`)* | `login/packet/ServerList.java:11-28` |
| 14 | C->S | `AX2` | elige servidor 2 | AS2 `Account.as:87-95`; servidor `PacketHandler.java:96-98` |
| 15 | S->C | `AYK127.0.0.1:5555;1` | `AYK<ip>:<puerto>;<ticket>` (ticket = id de cuenta) | `login/packet/ServerSelected.java:71-79` |
| 16 | - | el cliente cierra el socket de login y abre `ip:puerto` | | AS2 `Account.as:739-805` (`onSelectServer`, rama `bUseIp=false`) |

Notas exactas:

- **Version**: el servidor corta en `|` y compara `equalsIgnoreCase` con `Config.version` o con `Config.version + "e"`
  (VERIFICADO `login/packet/Version.java:11-20`). Se aceptan `1.43.7` y `1.43.7e` (no `1.43.7s` ni `1.43.7es`). Si
  falla: `AlEv1.43.7` y cierre. **Recomendacion: enviar `1.43.7e|es`** (o `fr`; el idioma se ignora en login).
- **Cuenta**: longitud >= 3 y regex `[a-zA-Z0-9_@.-]+` o `AlEf` + cierre (VERIFICADO `PacketHandler.java:50-63,123-126`).
  Se busca en minusculas (`AccountName.java:12`). Si no existe: `AlEf`. Si la cuenta ya estaba en login, se expulsa a la
  sesion anterior (`AccountName.java:27-29`).
- **Contrasena**: longitud >= 3, se descifra y se compara **en claro** con la columna `pass` (VERIFICADO
  `login/packet/Password.java:8-19`). Error: `AlEf` + cierre. Exito: no envia nada, pasa a `SERVER`.
- **`Af` en estado SERVER**: lanza `AccountQueue.verify` que, segun `state` de la cuenta, responde (VERIFICADO
  `AccountQueue.java:22-108`):
  - `0` (desconectada): marca 1 y envia el bloque Af/Ad/Ac/AH/AlK/AQ.
  - `1` (en login): si tiene un personaje conectado en un game -> `AlEd` + `WK` al game + cierre; si no, bloque normal.
  - `2` (en juego): `AlEd` + cierre.
  - `3` (baneada, o IP baneada): baneo temporal `AlEk<dias>|<horas>|<minutos>` o permanente `AlEb`, + cierre.
  - otro: `AlEf`.
  - Si `pseudo` vacio: `AlEr` y estado `WAIT_NICKNAME` (`AccountQueue.java:120-125`).
- **Apodo** (`WAIT_NICKNAME`): el cliente envia el apodo en bruto (sin prefijo) (AS2 `Account.as:71-74`). Errores
  `AlEr` (igual al nombre de cuenta), `AlEs` (caracter prohibido o ya existe) (VERIFICADO `login/packet/ChooseNickName.java:18-39`).
  OJO: tras un caracter prohibido envia `AlEs` pero **no hace return** (bug, `ChooseNickName.java:30-34`).
- Otros comandos aceptados en estado SERVER: `AF<apodo>` (buscar servidores de un amigo -> `AF<srv>,<n>;...` o `AF`),
  `BA<x>` (eco: devuelve `<x>`), `Ap`, `Ai` (ignorados). **Cualquier otro prefijo expulsa** (`default: client.kick()`)
  (VERIFICADO `PacketHandler.java:86-117`). Ojo: el `Ap`/`Ai` que el cliente Flash envia estan permitidos; no enviar
  `AV`, `AL`, etc. al login.

### 2.2 Cifrado de la contrasena (`#1`)

Algoritmo del cliente (VERIFICADO AS2 `ank/utils/Crypt.as:7-25`), inverso exacto del servidor
(VERIFICADO `login/packet/Password.java:26-59`):

```
HASH = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_"   (64 caracteres)
cryptPassword(pwd, key):            // key = los 32 caracteres que siguen a "HC"
  out = "#1"
  for i in 0 .. pwd.length-1:
     c  = charCode(pwd[i]);  k = charCode(key[i])
     hi = floor(c / 16);     lo = c % 16
     out += HASH[(hi + k % 64) % 64] + HASH[(lo + k % 64) % 64]
  return out
```

Restricciones: la contrasena no puede tener mas de 32 caracteres (se indexa `key[i]`) y cada caracter debe tener
codigo < 1024 (el servidor reconstruye `APass*16 + AKey`). El servidor quita `#1` si existe.

Ejemplo VERIFICADO ejecutando `scratchpad/tools/protoexamples.py` (port 1:1 del AS2 y del Java, ida y vuelta):

| Clave HC | Contrasena | Resultado enviado | Descifrado por el algoritmo Java |
|---|---|---|---|
| `abcdefghijklmnopqrstuvwxyzabcdef` | `admin` | `#1NIOMPWQTRZ` | `admin` |

Traza del primer caracter: `a` = 97 -> hi = 6, lo = 1; clave `a` = 97, 97 % 64 = 33; `HASH[39]` = `N`, `HASH[34]` = `I`.
Test unitario obligatorio para el sprint de login: `cryptPassword("admin", "abcdefghijklmnopqrstuvwxyzabcdef") === "#1NIOMPWQTRZ"`.

El cliente Flash tiene un metodo alternativo `#2` = `md5(md5(pass) + key)` si `CRYPTO_METHOD == 2`
(AS2 `Account.as:50-55`). **El servidor Demonis NO lo soporta** (solo descifra `#1`); no usarlo.

### 2.3 Codigos de error `AlE*` (login)

| Codigo | Enviado por Demonis en | Significado (texto del cliente) |
|---|---|---|
| `AlEf` | cuenta inexistente, contrasena mala, entrada invalida, ticket de switch invalido | Acceso denegado: cuenta o contrasena incorrectos (`ACCESS_DENIED`) |
| `AlEv<version>` | version distinta | Version incorrecta; el cliente Flash cierra el cliente (`BAD_VERSION`) |
| `AlEb` | baneo permanente | Cuenta baneada |
| `AlEk<d>\|<h>\|<m>` | baneo temporal | Expulsado / baneado durante d dias h horas m minutos |
| `AlEd` | personaje ya conectado en un game (se desconecta) | "Acabas de desconectar un personaje que usaba esta cuenta" |
| `AlEr` | cuenta sin apodo / apodo igual al login | abre la pantalla de eleccion de apodo |
| `AlEs` | apodo prohibido o en uso | apodo ya usado |
| `AlEa`, `AlEc`, `AlEn`, `AlEp`, `AlEw`, `AlEo`, `AlEe`, `AlEm`, `AlEi`, `AlEO` | **no los envia Demonis** | existen en el cliente (ya conectado, ya en game, conexion no terminada, no jugador, servidor lleno, cuenta antigua, mantenimiento, IP anonima, OTP) |

Fuentes: envios VERIFICADOS en `AccountQueue.java`, `AccountName.java`, `Password.java`, `Version.java`,
`ChooseNickName.java`, `PacketHandler.java`; significados VERIFICADOS en AS2 `dofus/aks/Account.as:300-397` (`onLogin`).

### 2.4 Lista de servidores `AH` y `AxK`

- `AH` + entradas separadas por `|`, cada una `<id>;<estado>;<completitud>;<puedeEntrar>` con completitud fija `110` y
  puedeEntrar fijo `1` (VERIFICADO `login/object/Server.java:40-45`). El cliente interpreta `id;state;completion;isAllowed`
  (`isAllowed` = campo 4 == "1") (VERIFICADO AS2 `Account.as:534-566`).
- Estados (INFERIDO de Dofus 1.29 y del uso `server.getState() != 1 -> AXEd`): `0` offline, `1` online, `2` iniciando.
  El game informa su estado por Exchange `SS<n>` (VERIFICADO `game/GameServer.java:126-129`, login
  `exchange/packet/PacketHandler.java:66-69`). Cada cambio de estado reenvia `AH...` a todos los clientes del login
  (VERIFICADO `login/object/Server.java:71-74`, `login/LoginHandler.java:16-26`).
- `AxK<msAbono>|<srvId>,<nPersonajes>|...` (solo servidores con >=1 personaje) (VERIFICADO `login/packet/ServerList.java:11-28`).
  El cliente: abonado si `msAbono > 0` (AS2 `Account.as:406-418`).

### 2.5 Seleccion de servidor `AX` y traspaso al game

- `AX<id>`; errores (VERIFICADO `login/packet/ServerSelected.java:22-55`):
  - id no numerico: `AXEr` + cierre; servidor inexistente: `AXEr`.
  - servidor no en estado 1: `AXEd`.
  - lleno / requiere abono (no GM): `AXEf<id>|<id>|...`.
  - personaje aun conectado en un game: `AlEd` + `WK<accId>#` al game + cierre.
- Exito: el login envia al game por Exchange `WA<accountId>;<versionCliente>#` (VERIFICADO `ServerSelected.java:72`) y al
  cliente `AYK<ip>:<puerto>;<accountId>` (VERIFICADO `ServerSelected.java:74-79`). `ip` = `127.0.0.1` si el socket de login
  es local, si no la IP que el game anuncio con `SH<ip>;<puerto>` (`exchange/packet/PacketHandler.java:28-34`).
- El game guarda la cuenta en espera (`GameServer.addWaitingAccount`) al recibir `WA` (VERIFICADO
  `exchange/ExchangePacketHandler.java:59-77`, game). **Ticket = id numerico de cuenta** (no es secreto).
- El cliente Flash tambien entiende `AXK<ip8><puerto3><ticket>` (IP codificada en 8 caracteres y puerto en base64 de 3) (AS2
  `Account.as:739-760`), pero Demonis **solo envia `AYK`** (formato `ip:puerto;ticket`). El cliente nuevo puede ignorar `AXK`.

### 2.6 Cambio de personaje (`HS`, ticket de switch, `#S`)

Flujo Demonis especifico 1.43.7 (VERIFICADO `game/GameClient.java:311-317,570-599`, `login/packet/PacketHandler.java:24-34,128-154`,
`login/exchange/packet/PacketHandler.java:73-89`, AS2 `dofus/aks/Aks.as` `onCharacterSwitchTicket`/`onHelloConnectionServer`):

1. En juego, C->S game: `HS`.
2. Game genera `SW<accId>_<ms>_<uuid32hex>`, lo envia al login por Exchange (`WS<accId>;<ticket>#`), desconecta el personaje
   (guarda), escribe `HS<ticket>` y cierra con `closeOnFlush`.
3. El cliente reconecta al **login** (1135), recibe `HC<clave>`, envia `1.43.7e|es` y despues `#S\n<ticket>`.
4. El login (antes de la maquina de estados) ve `#S` -> estado `WAIT_SWITCH_TICKET`; el siguiente trozo es el ticket. Si es
   valido (de un solo uso, se borra del mapa), pasa a `SERVER` sin contrasena. Si no: `AlEf` + cierre.
5. El cliente envia `Af` -> bloque normal (`Af`, `Ad`, `Ac`, `AH`, `AlK`, `AQ`), luego `Ax`, `AX<id>`, etc.

### 2.7 Zaap (`#Z`)

El cliente Flash tiene `ACTION_LOGIN_WITH_ZAAP_TOKEN = "#Z"` y envia `#Z\n<token>` (VERIFICADO AS2 `Account.as:6,44-49`).
**El login Demonis no lo soporta**: `#Z` cae en `WAIT_ACCOUNT` como nombre de cuenta, falla la regex (`#` no permitido) y
responde `AlEf` + cierre (VERIFICADO `login/packet/PacketHandler.java:50-63,123-126`). El cliente nuevo usa siempre
login + contrasena.

### 2.8 Exchange login<->game (referencia, el cliente no lo habla)

Mensajes separados por `#` sobre TCP 6667 (VERIFICADO `game/exchange/ExchangePacketHandler.java:18-19`):
`SK<id>;<clave>;<plazas>` (game se presenta), `SKK`/`SKR` (aceptado/rechazado), `SH<ip>;<puerto>` / `SHK`, `SS<estado>`,
`F?` / `F<plazas>`, `WA<accId>;<version>` (cuenta en espera), `WK<accId>` (expulsar), `WS<accId>;<ticket>` (ticket de switch),
`DI<n><...>` (ids globales), `DM...` (chat inter-servidor). Fuente login: `exchange/packet/PacketHandler.java:14-135`.

---

## 3. Entrada al game (socket 5555)

### 3.1 Secuencia completa (cliente Flash 1.43.7 contra Demonis)

Orden real de envios del cliente AS2 (VERIFICADO en `dofus/aks/Aks.as` `onHelloGameServer`, `dofus/aks/Account.as`
`onTicketResponse`, `onRegionalVersion`, `onCharacterSelected`, `dofus/aks/Game.as` `create`/`getExtraInformations`,
`dofus/graphics/battlefield/DofusBattlefield.as:96-100`) y respuestas del servidor (VERIFICADO en Java):

| # | Dir | Paquete | Respuesta / efecto | Fuente servidor |
|---|---|---|---|---|
| 1 | S->C | politica XML, despues `HG` | el cliente responde con el ticket | `game/GameClient.java:129-132` |
| 2 | C->S | `AT<ticket>` (ticket = id cuenta del `AYK`) | `ATK0` si la cuenta estaba en espera; si no `ATE` + cierre | `game/GameClient.java:2145-2181` |
| 3 | C->S | `Ak0` | ignorado (el cliente lo manda al recibir `ATK0`) | `GameClient.java:1811-1813` |
| 4 | C->S | `AV` | `AV0` (version regional 0) | `GameClient.java:1872-1874,2183-2185`; `common/SocketManager.java:145-148` |
| 5 | C->S | `Ag<idioma>` (ej. `Agfr`) | fija idioma de la sesion (`FR`/`EN`/`ES`, otro -> EN); si hay regalos: `Ag1\|<idObjeto>\|Cadeau Dofus\|...\|DOFUS\|<lista>` | `GameClient.java:1802-1804,2012-2035`; `SocketManager.java:2567-2575` |
| 6 | C->S | `AL` (o `ALf`) | `ALK...` lista de personajes (3.2). Si un personaje sigue en combate, en lugar de `ALK` hace auto-rejoin directo (`OnJoinGame`) | `GameClient.java:1814-1816,2103-2115` |
| 7 | C->S | `Af` | `Af1\|1\|1\|1\|<serverId>` | `GameClient.java:1799-1801,2007-2010`; `SocketManager.java:120-122` |
| 8 | C->S | (opcional) `AP` | `APK<nombreAleatorio>` | `GameClient.java:1875-1881` |
| 9 | C->S | (opcional) `AA<nombre>\|<clase>\|<sexo>\|<c1>\|<c2>\|<c3>` | `AAK` + `ALK...` o error (3.3) | `GameClient.java:1770-1771,1885-1944` |
| 10 | C->S | (opcional) `AD<id>\|<respuestaSecreta>` | `ALK...` o `ADE` | `GameClient.java:1776-1778,1991-2005` |
| 11 | C->S | `AS<idPersonaje>` | `OnJoinGame`: rafaga de paquetes (3.5), con `Rx` y `ASK\|...` al principio | `GameClient.java:1866-1868,2128-2143`; `client/Player.java:2373-2581` |
| 12 | C->S | `GC1` (tras recibir `ASK`) | `sendGameCreate`: `GCK\|1\|<nombre>`, `Ow`, `As...`, prestigio, `OrA...`*, `GDM\|<map>\|<fecha>\|<clave>`, `fC<n>` | `GameClient.java:6336-6339`; `client/Player.java:2594-2617` |
| 13 | - | el cliente carga `data/maps/<map>_<fecha>X.swf` y descifra (seccion 7) | | |
| 14 | C->S | `GI` (al terminar de dibujar el mapa) | `sendExtraInformations` (3.6) | `GameClient.java:6359-6383,7255-7313` |
| 15 | C->S | `YEQ` (Demonis) | `YEM\|<mapId>\|<dir>:<cell>,...` salidas de borde | `GameClient.java:468-471,541-562`; cliente `DofusBattlefield.as:97-100` |

Detalles VERIFICADOS:

- **`GI` y la I cirilica**: el cliente Flash envia la primera vez `G` + `І` (U+0406), o `Gi` minuscula si detecta maquina
  virtual, y despues `GI` (AS2 `dofus/aks/Game.as` `getExtraInformations`). El servidor normaliza solo `І`->`I`
  (`GameClient.java:6330`); `Gi` minuscula no tiene case y se ignora. **El cliente nuevo envia siempre `GI` (ASCII)**.
- **Throttle de `GI`**: si llega otro `GI` para el mismo mapa antes de 800 ms, se ignora (`GameClient.java:125-127,6370-6379`).
  Enviar un unico `GI` por cada `GDM`.
- `GI` durante "fin de combate pendiente" (`needEndFight() != -1`) aplica la accion de fin de combate (normalmente un
  teletransporte) y no envia entidades; llegara un `GDM` nuevo y hay que volver a mandar `GI` (`GameClient.java:6360-6368,7255-7267`).
- `AS` en servidor heroico (`mode.heroic=true`) con personaje muerto responde `BN` (`GameClient.java:2135-2136`).
- `AS` con id que no es de la cuenta: `ASE` (`SocketManager.java:189-193`).
- `GD` (C->S) existe y devuelve el mapa completo **ya descifrado** (ver 7.5) (`GameClient.java:6343-6345`, `SocketManager.java:338-349`).

### 3.2 `ALK` lista de personajes

Formato (VERIFICADO `common/SocketManager.java:150-162`, `client/Player.java:2336-2366`):

```
ALK<msAbono>|<numPersonajes>(|<id>;<nombre>;<nivel>;<gfx>;<c1hex>;<c2hex>;<c3hex>;<accesorios>;<mercader>;<serverId>;<muerto>[;<muertes>])*
```

| Campo | Valor Demonis |
|---|---|
| msAbono | `86400000` fijo si `options.subscription=false` (ejemplo); si no, ms restantes |
| gfx | `gfxId` del personaje (8037 si lleva el objeto rol 10681) |
| c1..c3 | hex sin `#`, o `-1` |
| accesorios | `getGMStuffString()` = 5 ids de plantilla en hex separados por `,`: arma, sombrero, capa, mascota, escudo (vacio si no hay). Sombrero/capa obvijevan: `<hexObvi>~16~<look>` / `~17~` (`Player.java:2717-2798`). Mimibiote (txt 915) sustituye la apariencia |
| mercader | `1` si esta en modo mercante, `0` si no |
| muerto | `0`; en modo heroico con personaje muerto: `1;0` |

El cliente lee `id;nombre;nivel;gfx;c1;c2;c3;accesorios;mercader;serverID;isDead;deathCount;lvlMax` (VERIFICADO AS2
`Account.as:568-605`). Ejemplo (INFERIDO a partir del formato): `ALK86400000|1|7;Aeren;12;10;-1;-1;-1;,,,,;0;2;0`.

### 3.3 Creacion `AA` y borrado `AD`

- C->S `AA<nombre>|<clase>|<sexo>|<c1>|<c2>|<c3>` con colores en **decimal** (AS2 `Account.as:114-117`). Servidor:
  `infos[1]`=clase, `infos[2]`=sexo, `infos[3..5]`=colores (`GameClient.java:1938`).
- Validacion de nombre (`GameClient.java:1887-1933`): 3-20 caracteres, solo `a-z` y un `-` como maximo (se compara en
  minusculas), sin tres letras iguales seguidas, sin `modo`, `admin`, `putain`, `administrateur`, `puta`.
- Respuestas: `AAK` exito (seguido de `ALK...`), `AAEa` nombre en uso o invalido, `AAEf` 5 personajes ya (limite 5),
  `AAEF` fallo de creacion (`SocketManager.java:164-187`). El cliente conoce tambien `AAEs` (abono) y `AAEn` (nombre
  invalido) (AS2 `Account.as:696-731`) pero Demonis usa `AAEa` para nombre invalido.
- Clases: 1-12 historicas; Demonis anade clases modernas (Roublard, Zobal, Steamer, Eliotrope, Huppermage, Ouginak,
  Forgelance) via `feature/modernclass` (ids exactos: ver informe de funciones; INFERIDO que llegan como ids > 12).
- C->S `AD<id>|<respuesta>`; para nivel >= 20 la respuesta debe coincidir con la secreta de la cuenta (espacios como
  `%20`). Exito: `ALK...`; error: `ADE` (`GameClient.java:1991-2005`). El cliente limpia `|`, `\r`, `\n`, `\0` de la
  respuesta (AS2 `Account.as:118-130`).

### 3.4 `ASK` personaje seleccionado

Formato (VERIFICADO `common/SocketManager.java:257-279`):

```
ASK|<id>|<nombre>|<nivel>|<clase>|<sexo>|<gfx>|<c1hex>|<c2hex>|<c3hex>|<inventario>
```

- `clase` = `-1` si esta transformado (morph).
- `inventario` = concatenacion de objetos con `GameObject.parseItem()` (VERIFICADO `client/Player.java:3294-3303`,
  `object/GameObject.java:867-874`), cada uno terminado en `;`:

```
<guidHex>~<plantillaHex>~<cantidadHex>~<posicionHex o vacio>~<efectos>~<rareza>;
```

  - `efectos` = lista separada por `,` de `<efectoHex>#<p1Hex>#<p2Hex>#<p3Hex>#<dados>` (formato Dofus clasico; INFERIDO del
    `parseStatsString` y del texto `0d0+0`). Para tipos con rareza Demonis anade al final `f186#<tierHex>#0#0#0d0+0`
    (`GameObject.java:898-903`).
  - `rareza` (6o campo) es **extension Demonis**; el cliente AS2 solo lee 5 campos (AS2
    `dofus/managers/CharactersManager.as:480-495`), asi que es seguro ignorarlo o usarlo para colorear.
- El cliente AS2 lee `id|nombre|nivel|guild(=clase)|sexo|gfx|c1|c2|c3|items` (AS2 `Account.as:878-919`, `substr(4)` tras `ASK|`).

### 3.5 Rafaga de `OnJoinGame` (tras `AS`) y de `GC`

Orden VERIFICADO en `client/Player.java:2373-2581` (OnJoinGame) y `:2593-2616` (sendGameCreate):

| Orden | Paquete | Formato | Fuente |
|---|---|---|---|
| 1 | `Re+<montura>` | solo si tiene montura (`Mount.parse()`) | `Player.java:2387-2388` |
| 2 | `AR3K` | solo si el gfx no coincide con la clase moderna | `Player.java:2389-2390` |
| 3 | `Rx<xpMontura%>` | | `SocketManager.java:229-233` |
| 4 | `ASK\|...` | 3.4 | `SocketManager.java:257-279` |
| 5 | `OS+<pano>\|<items;>\|<efectos>` | una por panoplia equipada | `SocketManager.java:2005-2066` |
| 6 | `ILS2000` o `ILF0` | regeneracion de vida (2000 ms) / parada en combate | `Player.java:2402-2403` |
| 7 | `JS\|<oficio>;<skill>~<min>~<max>~0~<chance>,...`, `JX\|<oficio>;<nivel>;<xp...>;...`, `JO<idx>\|<opciones>\|<slots>`, `OT<oficio>` | si tiene oficios | `Player.java:2405-2420`, `SocketManager.java:1864-1896`, `job/JobStat.java:136-150` |
| 8 | `ZS<alineacion>` | | `SocketManager.java:281-285` |
| 9 | `cC+<canales>^[@]` | canales activos (letras), `@` si es GM | `SocketManager.java:287-291` |
| 10 | `gS<nombre>\|<emblema con \|>\|<derechos>` | si tiene gremio | `SocketManager.java:2200-2203` |
| 11 | `al\|<subarea>;<alin>\|...` | estado de subareas conquistables | `SocketManager.java:293-297`, `game/world/World.java:1172-1184` |
| 12 | `eL<emotes>` | lista compilada | `SocketManager.java:2275-2277` |
| 13 | `AR6bk` | restricciones fijas | `SocketManager.java:299-303` |
| 14 | `Ow<pods>\|<podsMax>` | | `SocketManager.java:305-309` |
| 15 | `FO+` / `FO-` | avisar conexion de amigos | `SocketManager.java:319-324` |
| 16 | `SL<hechizo>~<nivel>~<posHex>;...` | lista de hechizos; posicion en barra en hex 1-1f o `_` | `Player.java:2236-2263` |
| 17 | `Im189`, `Im0152;<fecha>~<ip>`, `Im0153;<ip>` | bienvenida, ultima conexion, IP actual | `Player.java:2437-2442` |
| 18 | `cs<font color='#..'>MOTD</font>` | si `options.start.message` | `Player.java:2465-2466` |
| 19 | prismas, `Im025` mascotas, reboot, eventos | variables | `Player.java:2462-2501` |
| 20 | `xC<n>\|<icono>\|<nombre>` y `SetsPacket` | sets rapidos Demonis | `SocketManager.java:205-214` |
| 21 | paquetes de Frigost, logros, prestigio | extensiones Demonis | `Player.java:2561-2580` |

Tras `GC1` (`sendGameCreate`, `Player.java:2594-2617`): `GCK|1|<nombre>`, `Ow...`, `As...` (3.7), prestigio, `OrA<pos>;<plantilla>;<efectos>`
(un paquete por atajo de inventario, o `OrA<pos>;<-n>;QS` para sets rapidos, `Player.java:223-245`), `GDM|<mapId>|<fecha>|<claveHex>`,
`fC<numCombates>`. Si el personaje tenia una accion de fin de combate pendiente, en lugar de `GDM` el servidor ejecuta un `GI` interno.

El cliente AS2 espera `GCK|1|...` (tipo 1 = solo; otro tipo se rechaza) (VERIFICADO AS2 `dofus/aks/Game.as:103-136`).

### 3.6 `sendExtraInformations` (respuesta a `GI`)

Orden VERIFICADO `game/GameClient.java:7269-7313`:

1. Si esta en combate no terminado: `GM...` de luchadores, `GDK`, y reconexion al combate (`playerReconnect`); fin.
2. Casas del mapa (`HouseManager.load`).
3. `GM|+<jugador>` por cada jugador **concatenados con `\0`** en un solo write (equivale a varios paquetes)
   (`area/map/GameMap.java:1450-1456`). Ademas bots Demonis (`WorldBotManager.sendBots`).
4. `GM|<grupo1>|<grupo2>...` grupos de monstruos + paquete de marcadores de archimonstruo `YAM|...`
   (`SocketManager.java:357-363`, `GameMap.java:1481-1499`).
5. `GM|<pnj1>|<pnj2>...` (`GameMap.java:1516-1534`).
6. `GM|<recaudador>` (`Collector.parseGM`).
7. `GDF|<cell>;<estado>;<interactivo 0/1>|...` objetos interactivos (`GameMap.java:1671-1676`).
8. `GDK` (fin de carga de mapa).
9. `fC<n>` numero de combates en el mapa.
10. `GM` prisma, `GM|~<mercader>|...` mercaderes desconectados (`SocketManager.java:2503-2520`).
11. `Gc+...` banderas de combate (`Fight.FightStateAddFlag`).
12. `Rp<map>|<owner>;<precio>;<tamano>;<maxObj>;<gremio>;<emblema>;0` cercado (`SocketManager.java:1983-2003`).
13. `GDO+<cell>;<plantilla>;1;<durabilidad>|...` objetos de cercado, `GM` monturas del cercado.
14. `GDO+<cell>;<plantilla>;0` objetos tirados en el suelo (`GameMap.java:950-952`).
15. `GDF|...` puertas interactivas (`InteractiveDoor.show`).
16. `GDD<capabilitiesCompiladas>` (bits: 1 sin agresion, 2 arena, 4 mazmorra, 8 sin desafio, ...) (`GameMap.java:1096-1109`).

### 3.7 `As` estadisticas del personaje

Formato (VERIFICADO `client/Player.java:2878-2922`):

```
As<xp>,<xpMinNivel>,<xpMaxNivel>|<kamas>|<capital>|<puntosHechizo>|<alin>~<alin>,<nivelAlin>,<grado>,<honor>,<deshonor>,<alas 0/1>|<pdv>,<pdvMax>|<energia>,10000|<iniciativa>|<prospeccion>|<42 bloques>
```

Cada uno de los 42 bloques: `<base>,<equipo>,<dones>,<buff>,<total>|` (el paquete termina en `|`). Orden de ids de efecto
(VERIFICADO `Player.java:2912-2913`) y significado en el cliente (VERIFICADO AS2 `Account.as:921-1150`, indice = posicion
tras `split("|")`):

| Idx | Efecto | Stat | Idx | Efecto | Stat |
|---|---|---|---|---|---|
| 9 | 111 | PA | 30 | 161 | esquiva PM |
| 10 | 128 | PM | 31 | 244 | res fija neutra |
| 11 | 118 | fuerza | 32 | 214 | res % neutra |
| 12 | 125 | vitalidad | 33 | 264 | res fija neutra PvP |
| 13 | 124 | sabiduria | 34 | 254 | res % neutra PvP |
| 14 | 123 | suerte | 35 | 240 | res fija tierra |
| 15 | 119 | agilidad | 36 | 210 | res % tierra |
| 16 | 126 | inteligencia | 37 | 260 | res fija tierra PvP |
| 17 | 117 | alcance | 38 | 250 | res % tierra PvP |
| 18 | 182 | invocaciones | 39 | 241 | res fija agua |
| 19 | 112 | danos | 40 | 211 | res % agua |
| 20 | 142 | danos fisicos | 41 | 261 | res fija agua PvP |
| 21 | 165 | dominio de arma | 42 | 251 | res % agua PvP |
| 22 | 138 | % danos | 43 | 242 | res fija aire |
| 23 | 178 | curas | 44 | 212 | res % aire |
| 24 | 225 | danos de trampa | 45 | 262 | res fija aire PvP |
| 25 | 226 | % trampa | 46 | 252 | res % aire PvP |
| 26 | 220 | reenvio | 47 | 243 | res fija fuego |
| 27 | 115 | criticos | 48 | 213 | res % fuego |
| 28 | 122 | fallos criticos | 49 | 263 | res fija fuego PvP |
| 29 | 160 | esquiva PA | 50 | 253 | res % fuego PvP |

Indices 0-8: 0 xp (tres valores), 1 kamas, 2 capital, 3 puntos de hechizo, 4 alineacion (`a~b,nivel,grado,honor,deshonor,alas`;
si `a != b` es alineacion falsa), 5 `pdv,pdvMax`, 6 `energia,energiaMax`, 7 iniciativa, 8 prospeccion.

`Ak<xpMin>,<xp>,<xpMax>|<kamas>|...` es una variante corta Demonis (xp/kamas/pdv) seguida de `Ab` (`Player.java:3515-3531`,
`SocketManager.java:1580-1587`). **Ojo**: el `DataProcessor` AS2 enruta `A`+`k` a `Account.onKey` (cambio de clave de cifrado),
asi que este paquete probablemente es codigo heredado sin uso (INFERIDO; comprobar en vivo si se emite). El cliente nuevo
debe tratar `Ak` + digito hex + clave como `onKey` solo si el resto parece una clave hex; si no, ignorarlo.

---

## 4. Catalogo de paquetes cliente -> servidor (game)

Dispatcher: `game/GameClient.java:165-332` (`parsePacket`), por **primer caracter**; cada familia tiene su sub-switch
por segundo (y a veces tercer) caracter. Antes del switch: `ping`/`qping`/`rpong`, bloqueo de Gladiatrool (solo acepta
`YGA|view`, el resto recibe `BN`) y hook de eventos (`GameClient.java:178-209`).

Columnas: **Formato** = lo que envia el cliente Flash (VERIFICADO en AS2 `dofus/aks/<Modulo>.as`, salvo marca);
**Java** = metodo y linea en `game/GameClient.java` (si no se indica otro fichero); **Respuesta** = paquetes S->C
principales (VERIFICADO en el metodo salvo marca INFERIDO).

Reglas generales VERIFICADAS:

- `GA` sin personaje/ocupado: si `player.getDoAction()` responde `GA;0` (accion rechazada) (`GameClient.java:6457-6460`).
- La mayoria de handlers asumen `this.player != null`; enviar paquetes de juego antes de `AS` provoca NPE (se traga
  en el handler de MINA y **cierra la sesion**: `GameHandler.exceptionCaught` -> `kick`, `game/GameHandler.java:81-87`).
  INFERIDO: respetar estrictamente el orden de 3.1.
- Bugs de fallthrough del servidor (sin `break`): `AE` cae en `Af` (`GameClient.java:1779-1801`), `GA034` cae en `GA300`
  (`GameClient.java:6481-6485`). No enviar esos paquetes salvo necesidad.

### 4.1 Cuenta (`A`) - `parseAccountPacket` :1755

| Prefijo | Formato | Java | Respuesta |
|---|---|---|---|
| `AA` | `AA<nombre>\|<clase>\|<sexo>\|<c1>\|<c2>\|<c3>` | `addCharacter` :1872 | `AAK`+`ALK`, `AAEa`, `AAEf`, `AAEF` |
| `AB` | `AB<idStat>\|<cantidad>` (1.43.7; stat 10 fuerza, 11 vita, 12 sabiduria, 13 suerte, 14 agilidad, 15 inteligencia; INFERIDO ids Dofus) | `boostStats` :1961 -> `Player.boostStats2` | `As...`; error: `cs` "Boost Invalide" |
| `AD` | `AD<id>\|<respuestaSecreta>` | `deleteCharacter` :1978 | `ALK...` / `ADE` |
| `AEc` | `AEc<c1>\|<c2>\|<c3>` (cambio de colores de pago) | :1769-1774 -> `Player.changeColor` | INFERIDO `GM\|~` + `ALK` |
| `AEi1` / `AEi0` | `AEi1\|<idObjeto>\|<idApariencia>` / `AEi0\|<id>` (mimibiote) | `MorphitemChange` :859 / `MorphItemDiscard` :809 | `OCO`, `OCK`, `GM\|-`, `GM\|+`, `Ow`, `cs` |
| `Af` | `Af` | `getQueuePosition` :1994 | `Af1\|1\|1\|1\|<srvId>` |
| `Ag` | `Ag<idioma>` | `getGifts` :1999 | `Ag1\|...` si hay regalos |
| `AG` | `AG<plantilla>\|<idPersonaje>` | `attributeGiftToCharacter` :2024 | `AG` |
| `Ai` | `Ai<identidad>` | `sendIdentity` :2088 (vacio) | ninguna |
| `Ak` | `Ak<hex>` | :1798 (vacio) | ninguna |
| `AL` / `ALf` | `AL` | `getCharacters` :2090 | `ALK...` o auto-rejoin a combate |
| `AP` | `AP` | :1862-1868 | `APK<nombre>` |
| `Apc` / `Apk` / `Aps<id>` | reinicio de stats con/sin parchotage, bajar nivel de hechizo (Demonis) | :1807-1852 | `cs` mensaje |
| `AR` | `AR<idPersonaje>` (revivir, heroico) | `retry` :2104 | `ALK...` o `BN` |
| `AS` | `AS<idPersonaje>` | `setCharacter` :2115 | rafaga 3.5 / `ASE` / `BN` |
| `AT` | `AT<ticket>` | `sendTicket` :2132 | `ATK0` / `ATE` |
| `AV` | `AV` | `requestRegionalVersion` :2170 | `AV0` |

### 4.2 Basicos (`B`) - `parseBasicsPacket` :2178

| Prefijo | Formato | Java | Respuesta |
|---|---|---|---|
| `BA` | `BA<comando consola admin>` | `authorisedCommand` :2210 -> `command/CommandAdmin` | `BAT2\|0\|\|<texto>` (salida de consola; formato Demonis `BAT{tipo}\|0\|\|{msg}`, `SocketManager.java:2578-2584`, README :44) |
| `BaM` | `BaM<x>,<y>` teletransporte MJ por coordenadas | `goToMap` :2577 | teleport o `cs` |
| `BD` | `BD` | `getDate` :2225 | `BD<anio>\|<mes0-11>\|<dia>` y `BT<msEpoch+3600000>` |
| `BK` | `BK<sancion>\|<palabra>` | :2186-2188 | `BN` |
| `BM` | `BM<canal o nombre>\|<mensaje>\|<objetos>` | `tchat` :2236 | `cMK...` (ver 5.6), `cMEf<nombre>` destinatario desconocido, `Im184` repetido, `M10` antiflood |
| `BR` | `BR<id>\|<msg>\|<uid>\|<motivo>` (reporte) | :2192 (ignorado) | ninguna |
| `BS` | `BS<idSmiley>` | `Player.useSmiley` | `cS<id>\|<smiley>` al mapa |
| `BW` | `BW<nombre>` (o vacio = yo) | `whoIs` :2517 | `BWK<pseudo>\|1\|<nombre>\|<area>` o `PIEn<nombre>` |
| `BYA` / `BYI` | ausente / invisible | `chooseState` :2553 | `Im037`/`Im038`, `Im050`/`Im051` |

Canales de `BM` (tercer caracter) (VERIFICADO `GameClient.java:2272-2484`): `*` general (mapa o combate), `#` equipo de
combate, `$` grupo, `%` gremio, `!` alineacion, `:` comercio, `?` reclutamiento, `^` Incarnam, `@` admin; cualquier otra
cosa = **mensaje privado** a ese nombre. Los mensajes `*` pasan antes por `CommandPlayer.analyse` (comandos `.xxx`; si
es comando, responde `BN`). Antiflood del canal `*`: 500 ms (`M10`).

### 4.3 Chat de canales (`c`) - `parseChanelPacket` :2776

| Prefijo | Formato | Java | Respuesta |
|---|---|---|---|
| `cC` | `cC+<letra>` / `cC-<letra>` activar/desactivar canal | `subscribeChannels` :2784 | ninguna (se persiste) |

### 4.4 Dialogo PNJ (`D`) - `parseDialogPacket` :2802

| Prefijo | Formato | Java | Respuesta |
|---|---|---|---|
| `DC` | `DC<idPnj>` (id negativo del PNJ en el mapa) | `create` :2898 | `DCK<id>` + `DQ<idPregunta>[;<args>]\|<resp1>;<resp2>...` (`entity/npc/NpcQuestion.java` `parse`) o `ERES` |
| `DR` | `DR<idPregunta>\|<idRespuesta>` | `response` :3001 | `DQ...` siguiente, acciones, o `DV` |
| `DV` | `DV` | `leave` :3146 | `DV` |

Modo heroes servidor: si el jugador tiene esclavos (`getSlaves()`) y **no** envio `YHQE1`, el servidor replica el mismo
paquete `D*` a cada esclavo del mapa con 20 ms de retraso (`GameClient.java:2816-2846`).

### 4.5 Documentos (`d`), entorno (`e`), amigos (`F`), enemigos (`i`)

| Prefijo | Formato | Java | Respuesta |
|---|---|---|---|
| `dV` | cerrar documento | `parseDocumentPacket` :3159 | INFERIDO `dV` |
| `eD` | `eD<dir 0-7>` | `setDirection` :6016 | `eD<id>\|<dir>` al mapa |
| `eU` | `eU<idEmote>` | `useEmote` :6030 | `eUK<id>\|<emote>` al mapa / `eUE` |
| `FA` | `FA<nombre o *cuenta>` | `addFriend` :6128 | `FAK...` / `FAE<f\|a\|...>` (`GAME_SEND_FA_PACKET`) |
| `FD` | `FD<nombre>` | `removeFriend` :6170 | `FDK` / `FDE`, `FL...` |
| `FL` | `FL` | :6107 | `FL<lista>` + `FS...` si casado (`SocketManager.java:1954-1962`) |
| `FO+` / `FO-` | avisar conexion de amigos | :6110-6120 | `BN` |
| `FJ...` | unirse al conyuge | `joinWife` :6212 | variable |
| `iA` / `iD` / `iL` | anadir/borrar/listar enemigo | `addEnemy` :8313, `removeEnemy` :8354, :8307 | `iAK<cuenta>;2;<nombre>;36;10;0;100.FL.` / `iAEA.` / `iD...` / `iL...` |

### 4.6 Intercambio (`E`) - `parseExchangePacket` :3172 (ignorado si el personaje esta muerto)

| Prefijo | Formato | Java | Respuesta |
|---|---|---|---|
| `ER` | `ER<tipo>\|<id>[\|<celda>]` | `request` :5396 | `ECK<tipo>\|<datos>`, `ERK<yo>\|<otro>\|<tipo>`, `ERE<c>` |
| `EA` | aceptar intercambio propuesto | `accept` :3228 | `ECK1` etc. |
| `EB` | `EB<idObjeto>\|<cantidad>` comprar a PNJ | `buy` :3272 | `EBK` / `EBE` |
| `ES` | `ES<guid>\|<cantidad>` vender a PNJ | `sell` :5800 | `ESK` / `ESE` |
| `EM` | `EMO+<guid>\|<cant>[\|<precio>]`, `EMO-...`, `EMG<kamas>` mover objeto/kamas | `movementItemOrKamas` :3972 | `EMK<O\|G><+\|->...`, `EmK...` al otro |
| `EP` | `EP<n>O+<id>\|<cant>`... (dones/pago) | `movementItemOrKamasDons` :5084 | `Ep...` |
| `EK` | listo / validar | `ready` :3708 | `EK1<id>` / `EK0<id>`, `EV<c>` |
| `EV` | salir | `leaveExchange` | `EV` |
| `EL` | repetir craft anterior | `replayCraft` :3966 | `Ec...` |
| `EH` | `EHT<tipo>`, `EHl<plantilla>`, `EHB<linea>\|<cant>\|<precio>`, `EHP<plantilla>`, `EHS<tipo>\|<plantilla>`, `EHM<...>` HDV | `bigStore` :3530 | `EHL...`, `EHl...`, `EHP<id>\|<precio>`, `EHm`, `EHM` |
| `Eq` / `EQ` | modo mercante (pedir tasa / confirmar) | `askOfflineExchange` :5108 / `offlineExchange` :5146 | `Eq<tasa>` (INFERIDO de `GAME_SEND_Eq_PACKET`), desconexion |
| `Er` | `Erp<id>`, `Erg<id>`, `Erc<id>`, `ErC<cert>`, `Erf<id>` monturas/establo | `putInInventory` :5179 | `Ee...`, `Er...` |
| `Ef` | `Efp<id>`, `Efg<id>`, `Eff<id>` cercado | `putInMountPark` :5326 | `Ef...` |
| `EJ` | `EJF<oficio>` libro de artesanos | `bookOfArtisant` :5818 | `EJ...` |
| `EW` | `EW+` / `EW-` oficio publico | `setPublicMode` :5856 | `EW...` |

Tipos de `ER` tratados por Demonis (VERIFICADO `GameClient.java:5423-5817`): `0` comprar a PNJ, `1` intercambio con jugador,
`2` intercambio con PNJ, `4` tienda de jugador, `6` objetos en venta propios, `8` recaudador, `9` mascotas, `10` HDV venta,
`11` HDV compra, `12`/`13` craft seguro, `15` montura, `17` resurreccion de mascota, `19`/`20` (vender/romper, Demonis).
El cliente nuevo debe basarse en el `ECK<tipo>` recibido, no en el enviado.

### 4.7 Combates (`f`) y juego (`G`)

| Prefijo | Formato | Java | Respuesta |
|---|---|---|---|
| `fL` | lista de combates del mapa | :6276 | `fL<id>;<inicio>;<equipo0>;<equipo1>\|...` |
| `fD` | `fD<idCombate>` | :6265-6275 | `fD<id>\|<nombre~nivel;...>\|<...>` |
| `fH` / `fN` / `fP` / `fS` | pedir ayuda / bloquear / solo grupo / bloquear espectadores | :6278-6302 | `Go<+\|-><opcion><id>` (INFERIDO via `toggle*`) |
| `GA` | `GA<accion 3 digitos><params>`; ver tabla 4.7.1 | `sendActions` :6423 | `GA<id>;<accion>;<actor>;<datos>` o `GA;0` |
| `GC` | `GC1` | :6319-6322 -> `Player.sendGameCreate` | `GCK\|1\|...`, `As`, `GDM`, ... |
| `GD` | `GD` (pide mapa completo) | :6326-6328 | `GDM\|id\|fecha\|\|w\|h\|bg\|musica\|ambiente\|exterior\|capabilities\|mapData\|1` |
| `Gd` | `Gdi<idReto>` mostrar objetivo de reto | `showMonsterTarget` :7212 | `Gf...` / `Gd...` |
| `Gf` | `Gf<celda>` marcar celda al equipo | `setFlag` :7222 | `Gf<id>\|<celda>` al equipo |
| `GF` | liberar alma (fantasma) | :6332-6333 | INFERIDO cambio de apariencia |
| `GI` | `GI` | :6342-6366 | 3.6 |
| `GK` | `GKK<idAccion>` fin OK / `GKE<idAccion>\|<celdaParada>` fin interrumpido | `actionAck` :7305 | `BN` (ack de movimiento) |
| `GP` | `GP+`/`GP-`/`GP*` alas PvP | `Player.toggleWings` | INFERIDO `GM\|~` |
| `Gp` | `Gp<celda>` colocacion en combate | `setPlayerPosition` :7432 | `GIC\|<id>;<celda>;1` |
| `Gm` | `Gm<celda>` o `Gm<idLuchador>;<celda>` (intercambio de sitio / mover controlado, Demonis) | `echangePlayerPosition` :6403 | `GIC...` |
| `GQ` | `GQ` abandonar / `GQ<id>` expulsar | `leaveFight` :7443 | `GE...`/`GV`, `FC` al expulsado |
| `GR` | `GR1` listo / `GR0` | `readyFight` :7506 | `GR<0\|1><id>` al combate; los esclavos (heroes) heredan el estado |
| `Gt` | pasar turno | :6382-6391 | `GTF<id>`, `GTR`, siguiente `GTS` |
| `GT` | `GT<id>` ack de turno | sin case en el switch | ignorado |

#### 4.7.1 Acciones `GA` (`sendActions` :6423)

| Accion | Formato C->S | Java | Respuesta |
|---|---|---|---|
| `001` movimiento | `GA001<camino>`; camino = bloques de 3 chars `<dir><celda 2 chars>` (`ank/battlefield/utils/Compressor.as:135-157`), solo puntos de cambio de direccion, el ultimo es el destino | `gameParseDeplacementPacket` :6636 | Fuera de combate: `GA<idAccion>;1;<idActor>;a<celdaOrigen><camino>` al mapa; errores `GA;0`, `BN` (muerto), `Im112` (sobrecarga). En combate: via `Fight.onFighterDeplace` (`GA0;1;...` + `GA;129;...` PM). Tras animar, el cliente **debe** enviar `GKK<idAccion>` |
| `034` | `GA034<idQuest>` (cartel de mision) | `gameCheckSign` :6800 | **cae tambien en 300** (bug) |
| `300` hechizo | `GA300<idHechizo>;<celda>` | `gameTryCastSpell` :6809 | `GAS<id>`, `GA;300;...`, `GA;10x;...`, `GAF...` (5.5) |
| `303` arma | `GA303<celda>` | `gameTryCac` :6859 | idem |
| `500` accion sobre objeto del mapa | `GA500<celda>;<skill>` | `gameAction` :6879 | `GA<id>;500;...`, oficio, `GDF`; si esta andando se encola (`actions.put(-1)`) y se ejecuta al `GKK` |
| `507` casa | `GA507<accion>` (81 cerrar, 97 comprar, 98/108 vender) | `houseAction` :6906 | `h...`/`K...` |
| `512` | prisma (menu) | :6474-6478 | `Wp...` |
| `618` / `619` | boda si / no | :6480-6497 | `cMK` al mapa |
| `900` | `GA900<idJugador>` desafio | `gameAskDuel` :6925 | `GA;900;<yo>;<otro>` / `GA;903;<id>;<o\|z>` |
| `901` | `GA901<id>` aceptar | `gameAcceptDuel` :6968 | `GA;901;...` + inicio de combate |
| `902` | `GA902<id>` rechazar | `gameCancelDuel` :6990 | `GA;902;...` |
| `903` | `GA903<idCombate>` espectar, `GA903<idCombate>;<idJugador>` unirse | `gameJoinFight` :7005 | `GJK...` |
| `906` | `GA906<idJugador>` agresion PvP | `gameAggro` :7096 | combate |
| `909` | `GA909<idRecaudador>` | `gameCollector` :7160 | combate |
| `912` | `GA912<idPrisma>` | `gamePrism` :7188 | combate |

PvM no tiene accion de ataque en 1.29, pero **Demonis anade `YAM|<idGrupo>`** (4.12) para lanzar el combate contra un
grupo concreto al llegar a su lado; ademas los grupos agresivos lanzan combate por proximidad al terminar el movimiento
(`onPlayerArriveOnCell`, :7350-7360).

### 4.8 Gremio (`g`) - `parseGuildPacket` :7560

| Prefijo | Formato (AS2 `Guild.as`) | Java |
|---|---|---|
| `gC` | `gC<fondo>\|<colorFondo>\|<simbolo>\|<colorSimbolo>\|<nombre>` | `createGuild` :7670 -> `gCK` / `gCEa`, `gCEan` ... |
| `gV` | cerrar panel de creacion | `leavePanelGuildCreate` :8259 |
| `gI<G\|M\|B\|F\|H\|T\|I>` | info general/miembros/boosts/cercados/casas/recaudadores | `getInfos` :7962 -> `gIG`, `gIM+`, `gIB`, `gIF`, `gIH`, `gITM`, `gII` |
| `gJR<nombre>` / `gJK<id>` / `gJE<id>` | invitar / aceptar / rechazar | `invitationGuild` :7997 -> `gJR`, `gJr`, `gJK`, `gJE<a\|c\|d\|o\|u>` |
| `gK<nombre>` | expulsar | `banToGuild` :8067 |
| `gP<id>\|<rango>\|<%xp>\|<derechos>` | cambiar perfil | `changeMemberProfil` :8140 |
| `gB<stat>` / `gb<hechizo>` | boost de recaudador | `boostCaracteristique` :7607 / `boostSpellGuild` :7651 |
| `gH` | poner recaudador | `placeTaxCollector` :7843 |
| `gF<id>` | retirar recaudador | `removeTaxCollector` :7786 |
| `gT<J\|V><idRecaudador>[\|<id>]` | defender recaudador | `joinOrLeaveTaxCollector` :8223 |
| `gf<id>` / `gh<casa>\|<instancia>` | teleport a cercado / casa de gremio | :7763 / :7814 |
| `gE<N\|I\|R>...` | notas, info, rangos | `editGuildText` :7928 |

### 4.9 Casas (`h`) y codigos (`K`)

| Formato | Java |
|---|---|
| `hB<precio>` comprar, `hG[+\|-\|<derechos>]` casa de gremio, `hQ<id>` salir/expulsar, `hS<precio>` vender, `hV` cerrar | `parseHousePacket` :8268 -> `HouseManager` |
| `KV` cerrar teclado, `KK<tipo>\|<codigo>` enviar codigo | `parseHouseKodePacket` :8422, `sendKey` :8433 |


### 4.10 Oficios (`J`), objetos (`O`), grupo (`P`), monturas (`R`), misiones (`Q`), hechizos (`S`), zaaps (`W`)

| Prefijo | Formato | Java | Respuesta |
|---|---|---|---|
| `JO` | `JO<idxOficio>\|<opciones>\|<slotsMin>` | `parseJobOption` :8400 | `JO<idx>\|<opc>\|<slots>` |
| `OM` | `OM<guid>\|<posicion>[\|<cantidad>]` (posicion -1 = mochila) | `movementObject` :8681 | `OM<guid>\|<pos>`, `OQ`, `OAKO...`, `Oa<id>\|<stuff>` al mapa, `As`, `Ow`, `OS` |
| `Od` | `Od<guid>\|<cantidad>` destruir | `destroyObject` :8581 | `OR<guid>` o `OQ<guid>\|<cant>`, `Ow`, `As` / `OdE` |
| `OD` | `OD<guid>\|<cantidad>` tirar al suelo | `dropObject` :8622 | `OR`/`OQ`, `GDO+<celda>;<plantilla>;0` |
| `OU` / `Ou` | `OU<guid>\|<idObjetivo o vacio>\|<celda o vacio>\|<cantidad>` usar objeto (`Ou` = confirmado) | `useObject` :9242 | variable (`OQ`, `OR`, efectos) |
| `OS` | envio rapido de objeto (Demonis) | `quickSendObject` :9166 | variable |
| `Ox` / `Of` / `Os` | `Ox<id>\|<pos>` disociar obvijevan, `Of<id>\|<pos>\|<comida>` alimentar, `Os<id>\|<pos>\|<skin>` | `dissociateObvi` :9310, `feedObvi` :9360, `setSkinObvi` :9400 | `OCO...`, `Oa...` |
| `Om` / `Ol` | mimibiote quitar / vincular objeto (Demonis) | :809 / :789 | `cs` |
| `OrA` / `OrM` / `OrR` | `OrA<pos>;<guid>`, `OrM<pos>;<nuevaPos>`, `OrR<pos>` atajos de inventario 1-30 | `inventoryShortcut` :8512 | eco `OrA<pos>;<plantilla>;<efectos>`, `OrR<pos>` |
| `PI` | `PI<nombre>` invitar | `inviteParty` :9568 | `PIK<yo>\|<invitado>` a ambos / `PIEn<nombre>`, `PIEa<nombre>`, `PIEf` |
| `PA` / `PR` | aceptar / rechazar | :9458 / :9600 | `PCK<jefe>`, `PL<idJefe>`, `PM+<miembros>`, `PR` |
| `PV` | `PV` salir / `PV<id>` expulsar | `leaveParty` :9614 | `PV`/`PV<id>`, `PM-<id>` |
| `PF` / `PG` | `PF+<id>`/`PF-<id>` seguir, `PG+<id>` que todos sigan | :9489 / :9524 | `PF+<id>`, `IC<x>\|<y>` brujula, `Im052`/`Im053` |
| `PW` | localizar grupo | `whereIsParty` :9645 | `IH<x>;<y>;<map>;...` |
| `Rb` / `Rs` / `Rv` | comprar / vender cercado / cerrar | :9707, :9808 | `Rv`, `Rp...` |
| `Rd` / `Rp` | `Rd<idMontura>\|<tiempo>` descripcion (objeto) / `Rp<id>` (cercado) | `dataMount` :9762 | `Rd<montura>` |
| `Rf` / `Rn` / `Rr` / `Rx` / `Rc` / `Ro` | liberar / renombrar / montar-desmontar / xp donada / castrar / retirar objeto del establo | :9771-9856 | `Re`, `Rn`, `Rr+`/`Rr-`, `Rx` |
| `QL` / `QS` | `QL` lista; `QS<idQuest>` detalle | `parseQuestData` :9897 | `QL<id>;<terminada>;...`, `QS<...>` (`SocketManager.java:2900-2918`) |
| `SB` / `SD` / `SF` | `SB<id>` subir, `SD<id>` bajar, `SF<id>` olvidar hechizo | :9936, :9951, :9970 | `SUK<id>~<nivel>` / `SUE`, `As`, `SL` |
| `SM` / `SR` | `SM<id>\|<posicion>` colocar en barra, `SR<posicion>` quitar | :9983, :10002 | `SM<id>\|<pos>` + `SL` / `SR<pos>` |
| `WU` / `WV` | `WU<idMapaZaap>` usar zaap, `WV` cerrar | :10051, :10094 | teleport (`GDM`...) o `WUE`; `WV` |
| `Wu` / `Wv` | `Wu<idMapa>` zaapi, `Wv` cerrar | :10069, :10098 | `Wv`, teleport |
| `Wp` / `Ww` | `Wp<idMapa>` prisma, `Ww` cerrar | :10086, :10102 | `Ww`, teleport |

### 4.11 Conquista (`C`), tutorial (`T`), varios Demonis (`w`, `X`/`Z`, `x`)

| Prefijo | Formato | Java | Notas |
|---|---|---|---|
| `Cb` | balance | `requestBalance` :2672 | `Cb...` |
| `CB` | bonus | `getAlignedBonus` :2684 | `CB...` |
| `CW<J\|V>` | mundo conquista | `worldInfos` :2692 | `CW...` |
| `CI<J\|V>` | info prisma | `prismInfos` :2704 | `CIJ...` / `CIV` |
| `CF<J\|L\|S>` | combate de prisma | `prismFight` :2719 | `CP`/`Cp` |
| `TV<n>\|<celda>\|<dir>` | fin de tutorial (solo si `IN_TUTORIAL`) | `parseFoireTroll` :10111 | |
| `wa` `wc<n>` `wC` `wG<txt>` `wg` `wl` `wL<clase>` `wn` `wmm...` | tienda/paneles Demonis (tonico, cambio de clase, anuncio de gremio, morph) | `parsePanel` :588 | `wEa;`, `wEc;`, `wEn;`, `wg<txt>`, `bOC<puntos>^<precio>`, `bV` |
| `XC` / `Xc` | mostrar/ocultar posiciones de combate | `fightCell` :10268 | |
| `XE<id>` / `Xe<id>` | info / localizacion de monstruo (bestiario) | `showMonsterInfo` :1494 / `showMonsterLoc` :1470 | |
| `XM...` | mercader | `showMerchant` :1014 | |
| `XN` | bestiario del mapa | `bestiaireUse` :1656 | |
| `XS`/`Xs` + `N\|C\|U\|B` | renombrar, crear/usar/borrar equipo rapido | `DemonisService` :1452 | |
| `XV...` / `Xv...` | buscar por monstruo / por drop | :1675 / :1710 | |
| `Xw` / `Xt` / `XT<titulo>` | cerrar prisma, lista de titulos, poner titulo | :1002-1009 | |
| (mismo con `Z` en lugar de `X`) | | `GameClient.java:290-299` | `X` y `Z` comparten `parseMapPacket` |
| `xE<n>\|<icono>\|<nombre>`, `xS<n>`, `xL<n>`, `xD<n>` | equipos rapidos nativos 1.43.7 (guardar, sobrescribir, cargar, borrar), n 0-9, icono 1-30, nombre 3-20 | `parseNativeRapidStuff` :1362 | `xC<n>\|<icono>\|<nombre>`, `OrR<pos>` |
| `I...`, `k...`, `z...`, `r...` | no-op (`Ir`, Kolizeum, encuestas/almanax, `rpong`) | :300-307,321 | |
| `HS` | cambio de personaje | `handleCharacterSwitch` :567 | `HS<ticket>` + cierre |

### 4.12 Paquetes privados Demonis (`Y`) - `parseDemonisClientPacket` :381

| Prefijo | Formato | Efecto / respuesta |
|---|---|---|
| `YAC` | cancelar Autopilot | sin respuesta; la accion de movimiento sigue hasta `GKK`/`GKE` |
| `YAM\|<idGrupo>` | apuntar un grupo de monstruos para atacarlo al llegar | combate si ya es adyacente; si no, se recuerda 15 s |
| `YAP\|<x>\|<y>` | Autopilot hacia coordenadas | movimientos `GA...` generados por el servidor |
| `YED\|<direccion>` | navegar por el borde del mapa | Autopilot |
| `YEQ` | salidas de borde accesibles | `YEM\|<mapId>\|<dir>:<celda>,...` |
| `YDQ` / `YDS\|<clase>` / `YDR` | estado / elegir / quitar clase secundaria | `YDC\|<clase>\|<secundaria>\|<permitidas,coma>` |
| `YFM\|...` | forjamagia moderna | `feature/maging/ModernFmRuntime` |
| `YPR\|...` | prestigio | `feature/prestige/PrestigeRuntime` |
| `YGA\|...` | Gladiatrool | `feature/gladiatrool/GladiaProtocol` |
| `YHV\|...` / `YHM\|...` | historial / mercado HDV | `feature/hdv/*Protocol` |
| `YIS\|...` | vista previa de panoplia | `object/ItemSetPreview` |
| `YHQE1` | el cliente declara que gestiona las misiones de heroes (desactiva la replica de dialogos a esclavos) | flag `heroQuestClient` |
| `YHT\|...` / `YHQ\|...` | protocolo de equipo de heroes / replay de misiones (solo si `YHQE1`) | `feature/heroes/HeroTeamProtocol`, `HeroQuestSync` |

Los formatos internos de `YFM`, `YPR`, `YGA`, `YHV`, `YHM`, `YIS`, `YHT`, `YHQ` viven en `02-game/src/feature/*`; quedan fuera
de este informe (prioridad baja para el cliente base; ver informe de funciones Demonis).

---

## 5. Catalogo de paquetes servidor -> cliente

Casi todos se construyen en `common/SocketManager.java` (3149 lineas, metodos `GAME_SEND_*`, `SEND_*`, `ENVIAR_*`); el resto
con `player.send(...)` / `SocketManager.send(...)` directos en `GameClient`, `Player`, `Fight` y `feature/*`. Para despachar,
el cliente nuevo debe imitar al `DataProcessor` AS2 (VERIFICADO `dofus/aks/DataProcessor.as`): mirar `charAt(0)`, `charAt(1)`
y `charAt(2)=='E'` como marca de error (por ejemplo `AlE`, `ASE`, `PIE`, `EBE`).

**Regla de framing importante**: algunos `write` contienen `\0` internos (`GM|+...\0GM|+...` en `GameMap.getGMsPackets`,
`GM|-<id>\0GM|+...` en `GAME_SEND_ALTER_FIGHTER_MOUNT`, `GTL...\0`). Al partir por `\0` salen varios paquetes, alguno vacio:
ignorar vacios (VERIFICADO `area/map/GameMap.java:1450-1456`, `common/SocketManager.java:408-428`, `fight/Fight.java:7002-7009`).

### 5.1 Nucleo de mapa y actores

| Paquete | Formato exacto | Cuando | Fuente |
|---|---|---|---|
| `GDM` | `GDM\|<mapId>\|<fecha>\|<claveHex>` | cambio de mapa / `GC` | `SocketManager.java:332-336` |
| `GDM` (completo) | `GDM\|<id>\|<fecha>\|\|<w>\|<h>\|<bg>\|<musica>\|<ambiente>\|<exterior>\|<capabilities>\|<mapDataDescifrado>\|1` | solo como respuesta a `GD` | `SocketManager.java:338-349` |
| `GDK` | `GDK` | fin del bloque de entidades tras `GI` | `SocketManager.java:351-355` |
| `GDF` | `GDF\|<celda>;<estado>;<interactivo>` (puede repetirse `\|<celda>;...`); puertas `GDF\|<celda>;<1-4>[;0]` | objetos interactivos (estado = frame de animacion), puertas | `SocketManager.java:1780-1793, 2829-2893`; `GameMap.java:1671-1676` |
| `GDC` | `GDC<celda>` o `GDC<celda>;<datos10><mascara>;<permanente>` (cambio de celda) | trampas/celdas dinamicas en combate, mapas especiales | `SocketManager.java:1393-1405, 2849-2872` (formato largo INFERIDO de AS2 `extendIn.onCellData`) |
| `GDO` | `GDO<+\|-><celda>;<plantilla>;<0\|1>[;<durabilidad>]` | objeto en el suelo / objeto de cercado | `SocketManager.java:2125-2138, 661-666, 693-698` |
| `GDZ` | `GDZ<+\|-><celda>;<tamano>;<color>` | zonas (glifos/trampas visibles) | `SocketManager.java:1355-1368` |
| `GDE` | `GDE\|<datos>` | frame de objeto externo | `SocketManager.java:700-711` |
| `GDD` | `GDD<capabilitiesCompiladas>` | tras `GI` (Demonis) | `GameClient.java:7308` |
| `GM` | `GM\|<entrada>\|<entrada>...` donde cada entrada empieza por `+` (anadir), `~` (modificar) o `-<id>` (quitar) | entidades del mapa / combate | ver 5.1.1 |
| `GA` (rol) | `GA<idAccion>;<tipo>;<idActor>;<datos>` | acciones visibles | `SocketManager.java:683-691, 1053-1075, 1841-1850` |
| `GA;0` | literal | accion rechazada (mover a celda invalida, ocupado...) | `SocketManager.java:1053-1060` con `s0="0"` |
| `BN` | literal | ack generico ("nada"); tras `GKK` de movimiento | `SocketManager.java:1116-1126` |
| `fC` | `fC<n>` | numero de combates en el mapa | `SocketManager.java:479-483` |
| `Gc+` / `Gc-` | `Gc+<idCombate>;<tipo>\|<id1>;<celda1>;<equipo;alin>\|<id2>;<celda2>;<...>` / `Gc-<id>` | espadas de combate en el mapa | `SocketManager.java:518-539` |
| `Gt` | `Gt<idEquipo>\|<+\|-><id>;<nombre>;<nivel>` | miembros de un equipo (vista desde fuera) | `SocketManager.java:541-563` |
| `eD` / `eUK` / `eUE` / `eL` | `eD<id>\|<dir>`, `eUK<id>\|<emote>`, `eUE`, `eL<lista>` | direccion / emote | `SocketManager.java:1419-1424, 777-782, 2275-2283` |
| `IO` | `IO<id>\|<datos>` | objeto/icono sobre un actor | `SocketManager.java:1947-1952` |
| `YEM` / `YAM` | `YEM\|<mapId>\|<dir>:<celda>,...` / `YAM\|...` | Demonis: salidas de borde / marcadores de archimonstruo | `GameClient.java:541-562`, `feature/archimonster/ArchimonsterMarkerManager` |

#### 5.1.1 Entradas `GM` (actores)

Campos tras `+`/`~`, separados por `;` (VERIFICADO servidor y AS2 `dofus/aks/extend/GameIn.as:11-560` `onMovement`). El
campo 5 decide el tipo; su primer subcampo (antes de `,`) es el tipo/clase; despues de `,` va un titulo `id*params`.
El campo 6 es `gfx^escala` (escala `100` o `XxY`); `*` al final = no voltear; `*` al principio = no mostrar nombre.

**Jugador fuera de combate** (VERIFICADO `client/Player.java:2619-2698`):

| Idx | Campo | Valor |
|---|---|---|
| 0 | celda | |
| 1 | orientacion 0-7 | |
| 2 | bonus | `0` |
| 3 | id | |
| 4 | nombre | |
| 5 | clase[,titulo] | `,<titulo>` solo si lleva titulo Frigost |
| 6 | gfx^tamano | + apariencia de escolta Frigost y `,<mascota>^100` si lleva PNJ seguidor |
| 7 | sexo | |
| 8 | alineacion | `<alin>,0,<grado o 0>,<nivel+id>[,<deshonor 0/1>]` |
| 9-11 | colores | hex o `-1` |
| 12 | accesorios | `getGMStuffString` |
| 13 | aura | `0`, `1` (>=100), `2` (>=200), `3` (objetos especiales) |
| 14 | emote | vacio |
| 15 | temporizador emote | vacio |
| 16 | nombre del gremio | solo si gremio con >= 10 miembros |
| 17 | emblema | idem |
| 18 | restricciones | `getSpeed()`; si muerto y no fantasma, prefijo `-1` (rareza del servidor) |
| 19 | montura | `getStringColor(...)` o vacio |
| 20 | muerto | `0/1` (extra Demonis; el AS2 lee `[21]` como coleccion TTG) |

**Grupo de monstruos** (tipo `-3`) (VERIFICADO `entity/monster/Monster.java` `MobGroup.parseGM`):
`+<celda>;<dir>;<estrellas>;<idGrupo>;<idsPlantilla,coma>;-3;<gfx^tam,gfx^tam...>;<niveles,coma>;<colores mob1 c1,c2,c3>;<accesorios mob1>;<colores mob2>;<acc mob2>...`
Ejemplo (INFERIDO del formato): `+254;3;0;-1;100,101;-3;1001^100,1002^100;3,5;-1,-1,-1;0,0,0,0;-1,-1,-1;0,0,0,0`.
`estrellas` = bonus de estrellas (0-200%). Los ids de grupo son negativos (INFERIDO, convencion StarLoco).

**PNJ** (tipo `-4`) (VERIFICADO `entity/npc/Npc.java` `parse`):
`+<celda>;<dir>;0;<idPnjEnMapa>;<idPlantilla>;-4;<gfx>^<escala o XxY>;<sexo>;<c1>;<c2>;<c3>;<accesorios>;<icono 4=quest disponible o -1>;<artwork>`.

**Mercader desconectado** (tipo `-5`) (VERIFICADO `Player.java:2700-2715`): `~<celda>;<dir>;0;<id>;<nombre>;-5;<gfx^tam>;<c1>;<c2>;<c3>;<acc>;<gremio>;<emblema>;0;`.

**Luchador jugador en combate** (VERIFICADO `fight/Fighter.java` `getGmPacket`, caso 1):
`<+|~><celda>;1;0;<id>;<nombre>;<clase>;<gfx^tam>;<sexo>;<nivel>;<alin,0,grado,nivel+id[,des]>;<c1>;<c2>;<c3>;<acc>;<pdv>;<PA>;<PM>;<resNeu%>;<resTie%>;<resFue%>;<resAgu%>;<resAir%>;<esqPA>;<esqPM>;<equipo>;<montura>;`
(equipo en indice 24; el AS2 espera `LPmax` en `[28]` que Demonis no envia: usar `pdv` de `GTM`).

**Luchador monstruo** (tipo `-2`): `<+|~><celda>;1;0;<id>;<idPlantilla>;-2;<gfx^tam>;<grado>;<c1>;<c2>;<c3>;<acc>;<pdvMax>;<PA>;<PM>;<resNeu>;<resTie>;<resFue>;<resAgu>;<resAir>;<esqPA>;<esqPM>;<equipo>`
(VERIFICADO `Fighter.java` caso 2 y `Monster.java:1718-1728`). Recaudador en combate: tipo `-6`; prisma: `-2` con gfx 8100/8101;
doble: igual que jugador.

Otros tipos que el AS2 conoce: `-1` criatura, `-7`/`-8` mutante, `-9` montura de cercado, `-10` prisma (AS2 `GameIn.as`).

### 5.2 Movimiento

- Rol: `GA<idAccion>;1;<idActor>;a<celdaOrigen2><camino>` (VERIFICADO `GameClient.java:6782-6787`). `<camino>` = bloques
  `<dir 1 char><celda 2 chars>`. `idAccion` es un contador por cliente (`getNextGameActionId`, `GameClient.java:6610-6616`).
- El cliente anima y envia `GKK<idAccion>`; el servidor responde `BN` y aplica la celda final
  (`GameClient.java:7335-7357`). Si el usuario cancela a mitad: `GKE<idAccion>|<celda>` (`GameClient.java:7403-7424`).
- Combate: `GAS<id>`, `GA<idAccion>;1;<id>;a<celda><camino>`, y al `GKK`: `GA;129;<id>;<id>,-<pmGastados>` + `GAF2|<id>`
  (VERIFICADO `fight/Fight.java:3734-3806, 5188-5200`). Placaje fallido: `GA<n>;104;<id>;`, perdida PM/PA `GA<n>;129;...`/`;102;...`
  (`Fight.java:3698-3705`).
- Celda codificada en 2 chars: `HASH[c/64] + HASH[c%64]` (VERIFICADO `common/CryptManager.java:24-28`). Ejemplos verificados:
  0 -> `aa`, 314 -> `e6`, 478 -> `hE`.

### 5.3 Combate

| Paquete | Formato | Notas / fuente |
|---|---|---|
| `GJK` | `GJK<estado>\|<botonCancelar 0/1>\|<duelo 0/1>\|<espectador 0/1>\|<msTiempo>\|<tipoCombate>` | estado 2 = colocacion; tiempo 45000 PvM. `SocketManager.java:485-496, 2534-2553`; `Fight.java:242,701,802` |
| `GP` | `GP<celdasEquipo0>\|<celdasEquipo1>\|<miEquipo>` | celdas en codigos de 2 chars concatenados (`map.places`). `SocketManager.java:498-509` |
| `GM` | luchadores (5.1.1) | `Fight.java:211`, `GameMap.java:1458-1479` |
| `GA;950` | `GA;950;<id>;<id>,<estado>,<0\|1>` | estados (portado/portador...). Solo ids validos para el cliente (`SocketManager.java:52-90`) |
| `GIC` | `GIC\|<id>;<celda>;1\|<id>;<celda>;1\|...` | posiciones (colocacion y al empezar). `SocketManager.java:629-640, 824-869` |
| `GR` | `GR<0\|1><id>` | listo / no listo (solo en estado 2). `SocketManager.java:721-741` |
| `GS` | `GS` | el combate empieza (no se reenvia GJK). `SocketManager.java:871-888`; `Fight.java:1396-1397` |
| `GTL` | `GTL\|<id>\|<id>...` + `\0` | orden de turnos (vivos). `Fight.java:7002-7009` |
| `GTM` | `GTM\|<id>;<muerto 0/1>;<pdv>;<PA>;<PM>;<celda o -1 invisible>;;<pdvMax>\|...` (muerto: `<id>;1`) | stats de todos. `SocketManager.java:908-947` |
| `GTS` | `GTS<id>\|<ms>\|<turnoTotal>` | inicio de turno; ms = `gameplay.combat.turnSeconds`*1000 (60000 en el ejemplo). `SocketManager.java:949-968`; `Fight.java:2181-2193` |
| `GTF` | `GTF<id>` | fin de turno. `SocketManager.java:1128-1140` |
| `GTR` | `GTR<id>` | siguiente listo. `SocketManager.java:1142-1153` |
| `GAS` / `GAF` | `GAS<id>` / `GAF<n>\|<id>` | inicio / fin de secuencia de acciones. `SocketManager.java:988-1000, 1102-1109` |
| `GA` | `GA;<accion>;<idLanzador>;<datos>` | 300 hechizo `<idHechizo>,<celda>,<gfx>,<nivel>,<tipoVisual>,<anim>,<delante>` (`Fight.java` `buildSpellVisualPacket`); 301 critico; 302 fallo critico; 303 arma `<celda>`; 305 fallo critico arma; 100 dano/cura `<objetivo>,<valor>[,<efecto>]`; 102 PA `<id>,<-n>`; 129 PM; 103 muerte `<id>`; 104 placaje; 105/108/120/130/132/138/180/181 efectos (`fight/spells/Effect.java`); 950 estado; 999 texto | 
| `GIE` | `GIE<tipoEfecto>;<objetivo>;<v1>;<v2>;<v3>;<v4>;<turnos>;<idHechizo>[;<idLanzador>]` | buffs visibles. `SocketManager.java:1192-1235` |
| `Gd` | `Gd<datos reto>`, `GdK<id>` / `GdO<id>` | retos. `SocketManager.java:2625-2645` |
| `Gf` | `Gf<id>\|<celda>` | marca de celda. `SocketManager.java:1904-1921` |
| `Go` | `Go<+\|-><opcion><idCombate>` | opciones del combate (bloqueo, ayuda...). `SocketManager.java:713-719` |
| `GE` | `GE<msDuracion>[;<estrellas>]\|<idIniciador>\|<tipo>\|<fila>\|<fila>...` | fin de combate; **no hay `GV` despues** salvo salidas previas. Fila PvM ganador: `2;<id>;<nombre>;<nivel>;<%bonus>;<muerto 0/1>;<xpMin>;<xp>;<xpMax>;<xpGanada>;<xpGremio>;<xpMontura>;<drops plantilla~cant[~rareza],...>;<kamas>\|`; perdedor empieza por `0;`. Tipo 0 = desafio/PvM, 1 = agresion/conquista (filas con honor). `Fight.java:5275-6645` |
| `GV` | `GV` | salir de la vista de combate. `SocketManager.java:970-974` |
| `FC` | `FC` | Demonis: combate cerrado / expulsado. `GameClient.java:7511`, `Fight.java:1388` |
| `ILF0` / `ILS<ms>` | parada / arranque de regeneracion de vida | `Player.java:2402-2403` |
| `SLA` | `SLA<id>,<hechizo>,<celda>,<cooldown>` | cooldowns al cambiar de controlado (heroes) | `SocketManager.java:3003-3035` |
| `XC` | `XC<invocaciones>,<max>\|<id>;<id>;...` | invocaciones controlables (Demonis) | `SocketManager.java:3127-3142` |

### 5.4 Personaje, inventario y hechizos

| Paquete | Formato | Fuente |
|---|---|---|
| `As` | 3.7 | `Player.java:2878-2922` |
| `Ak` / `Ab` | variante corta de stats / refresco de barra XP (ver 3.7) | `SocketManager.java:1580-1588` |
| `AN` | `AN<nivel>` subida de nivel | `SocketManager.java:1575-1578` |
| `AC` | `AC<clase>` cambio de clase | `SocketManager.java:2935-2938` |
| `AI` | `AI<id>` cambio de id (Demonis) | `SocketManager.java:2950-2953` |
| `AR` | `AR6bk` restricciones; `AR3K` | `SocketManager.java:299-303`, `Player.java:2390` |
| `AB` / `Aa` | `AB<id>\|<nombre>\|<nivel>\|<clase>\|<sexo>\|<gfx>\|<c1>\|<c2>\|<c3>\|<items>` personaje esclavo enviado al lider; `Aa<id>` turno del esclavo | modo heroes servidor (OneWindows). `SocketManager.java:3037-3090` |
| `OAKO` | `OAKO<objeto parseItem>` anadir objeto | `SocketManager.java:1511-1515` |
| `OAEL` | error al anadir | `SocketManager.java:1569-1573` |
| `OCO` | `OCO<objeto parseItem>` actualizar objeto | `SocketManager.java:241-245` |
| `OCK` | `OCK<objeto con look>` | `SocketManager.java:128-143` |
| `OC\|` | `OC\|<objeto>` | `SocketManager.java:113-118` |
| `OR` | `OR<guid>` quitar objeto | `SocketManager.java:1529-1533` |
| `OQ` | `OQ<guid>\|<cantidad>` | `SocketManager.java:1504-1509` |
| `OM` | `OM<guid>\|<posicion o vacio>` | `SocketManager.java:1541-1548` |
| `Ow` | `Ow<pods>\|<podsMax>` | `SocketManager.java:305-309` |
| `OS` | `OS+<pano>\|<plantillas;>\|<efectos>` / `OS-<pano>` | `SocketManager.java:2005-2066` |
| `Oa` | `Oa<id>\|<accesorios>` (aspecto tras equipar, al mapa) | `Player.java` `parseToOa`, `SocketManager.java:606-627` |
| `OT` | `OT[<oficio>]` herramienta equipada | `SocketManager.java:311-317` |
| `OrA` / `OrR` | atajos de inventario | `Player.java:223-245`, `GameClient.java:8532` |
| `OdE` | error al destruir | `SocketManager.java:1535-1539` |
| `SL` | 3.5 (`<id>~<nivel>~<posHex>;`) | `Player.java:2236-2263` |
| `SUK` / `SUE` | `SUK<id>~<nivel>` / error | `SocketManager.java:1162-1173` |
| `SB` | `SB<efecto>;<hechizo>;<valor>` boost de hechizo | `SocketManager.java:1048-1051` |
| `SM` / `SR` / `SF` | mover / quitar de la barra / interfaz olvidar | `GameClient.java:10012,10024`; `SocketManager.java:2338-2342` |
| `Re` / `Rx` / `Rn` / `Rd` / `Rr` / `Rp` / `Rv` | montura equipada `Re+<datos>`/`Re-`, xp donada, nombre, descripcion, montar, cercado, cerrar | `SocketManager.java:229-255, 1983-2003, 2068-2080, 2344-2348` |

### 5.5 Chat e informacion

| Paquete | Formato | Fuente |
|---|---|---|
| `cMK` | `cMK<canal>\|<idEmisor>\|<nombre>\|<mensaje>\|<objetos>` (canal vacio = general; `F` privado recibido, `T` privado enviado; `#`,`$`,`%`,`!`,`:`,`?`,`^`,`@`) | `SocketManager.java:1274-1353, 1747-1754` |
| `cMEf` | `cMEf<nombre>` destinatario no conectado | `SocketManager.java:1413-1417` |
| `cs` | `cs<html>` mensaje de servidor (ej. `<font color='#..'>...</font>`) | `SocketManager.java:797-815` |
| `cS` | `cS<id>\|<smiley>` | `SocketManager.java:1155-1160` |
| `cC` | `cC+<canales>` / `cC<c><s>` | `SocketManager.java:287-291, 2102-2106` |
| `Im` | `Im<tipo 0/1/2><idTexto>[;<p1~p2~...>]` y varios separados por `\|` (0 info, 1 error) | `SocketManager.java:758-795`; AS2 `dofus/aks/Infos.as` `onMessage` |
| `M` | `M0<id>\|<params>` mensaje al desconectar; `M1<id>\|<params>\|<nombre>` caja; `M145\|<texto>` panel | `SocketManager.java:2211-2243, 2671-2675, 2704-2713`; AS2 `Aks.as` `onServerMessage` |
| `IH` | `IH<datos>` resaltado de coordenadas | `SocketManager.java:2373-2377, 2686-2690` |
| `IC` | `IC<x>\|<y>` brujula / `IC\|` borrar | `SocketManager.java:2379-2396` |
| `IQ` | `IQ<id>\|<cantidad>` | `SocketManager.java:1768-1772` |
| `BT` / `BD` | `BT<msEpoch>`, `BD<anio>\|<mes>\|<dia>` | `GameClient.java:2239-2248`, `GameServer.java:63-65` |
| `BWK` | `BWK<pseudo>\|1\|<nombre>\|<area>` | `SocketManager.java:2320-2324` |
| `BAT2` | `BAT2\|0\|\|<texto>` consola admin | `SocketManager.java:2578-2584` |
| `BN` | ack | |
| `ZS` / `ZC` / `al` / `am` / `aM` | alineacion, cambio, subareas | `SocketManager.java:281-297, 2140-2144, 2741-2803` |

### 5.6 Intercambio, HDV, oficios

| Paquete | Formato | Fuente |
|---|---|---|
| `ECK` | `ECK<tipo>[\|<datos>]` apertura de intercambio | `SocketManager.java:1426-1440, 1608-1612` |
| `ERK` / `ERE` | `ERK<yo>\|<otro>\|<tipo>` / `ERE<codigo>` | `SocketManager.java:1595-1606` |
| `EL` | `EL<lista>` (PNJ, banco, cofre, recaudador, tienda, montura, HDV en venta) | `SocketManager.java:1442-1458, 1852-1862, 648-652, 2470-2486` |
| `EMK` / `EmK` | `EMK<O\|G><+\|-><datos>` movimiento local / del otro | `SocketManager.java:1614-1649, 2611-2618` |
| `EK` | `EK<0\|1><id>` listo | `SocketManager.java:1651-1661` |
| `EV` | `EV[<c>]` fin | `SocketManager.java:1460-1464, 1663-1667` |
| `EBK` / `EBE` / `ESK` / `ESE` | compra / venta OK o error | `SocketManager.java:1486-1522` |
| `EH*` | `EHL<categoria>\|<plantillas>`, `EHl<lineas>`, `EHP<plantilla>\|<precioMedio>`, `EHm<+\|-><...>`, `EHM<+\|-><...>` | `SocketManager.java:2419-2468, 224-227` |
| `Ea` / `EA` / `Ec` / `Em` / `Ej` / `EJ` / `EW` / `EsK` / `Ew` / `Ee` / `Ef` / `Eq` | craft, libro de artesanos, almacen, monturas, mercante | `SocketManager.java:1898-1945, 2586-2602, 642-646, 676-681, 2092-2100, 2682-2684` |
| `Ep` / `ErK` | taller con cliente: pago `Ep<1\|2>;<G\|O>...` y casilla común `ErKO+<guid>\|<cant>\|<plantilla>\|<efectos>` (sprint 48) | `entity/exchange/CraftSecure.java:132-221`, `job/JobAction.java:761-762` |
| `JS` / `JX` / `JO` / `JN` | oficios: skills, xp, opciones, nivel `JN<oficio>\|<nivel>` | `SocketManager.java:1774-1778, 1864-1896` |

### 5.7 Grupo, amigos, gremio, casas, conquista, zaaps, misiones

| Paquete | Formato | Fuente |
|---|---|---|
| `PIK` | `PIK<invitador>\|<invitado>` | `SocketManager.java:1675-1680` |
| `PIE` | `PIE<a\|f\|n><nombre>` (ya en grupo, lleno, no existe) | `SocketManager.java:1669-1673`, `GameClient.java:9590-9622` |
| `PCK` | `PCK<nombreJefe>` | `SocketManager.java:1682-1687` |
| `PL` | `PL<idJefe>` | `SocketManager.java:1689-1694` |
| `PM` | `PM+<m>\|<m>...` / `PM~<m>` / `PM-<id>`; `<m>` = `<id>;<nombre>;<gfx>;<c1 dec>;<c2 dec>;<c3 dec>;<acc>;<pdv>,<pdvMax>;<nivel>;<iniciativa>;<prospeccion>;0` (colores en **decimal**) | `SocketManager.java:1708-1745`, `Player.java:4052-4073` |
| `PR` / `PV` / `PF` | rechazado / salida `PV[<id>]` / seguir `PF+<id>` | `SocketManager.java:1696-1706, 2497-2500` |
| `FL` / `FA` / `FD` / `FS` / `FO` | amigos | `SocketManager.java:1954-1981, 319-324` |
| `iL` / `iAK` / `iAEA.` / `iD` | enemigos | `SocketManager.java:2292-2318` |
| `gS` / `gC` / `gV` / `gn` / `gI*` / `gJ` / `gK` / `gT` / `gA` / `gU*` | gremio | `SocketManager.java:2152-2235, 2350-2414, 2715-2718` |
| `h...` / `K...` | casas (`GAME_SEND_hOUSE`) y codigos (`GAME_SEND_KODE`) con el resto del paquete | `SocketManager.java:2326-2336` |
| `WC` | `WC<mapaRespawn>\|<mapaZaap>;<coste>\|...` (primer campo = mapa de guardado, NO el actual) | `SocketManager.java:2245-2249`, `Player.java:5324-5348` |
| `WV` / `WUE` | cerrar / error | `SocketManager.java:2251-2273` |
| `Wc` / `Wv` | `Wc<mapaActual>\|<lista>` zaapis / cerrar | `SocketManager.java:2257-2267` |
| `Wp` / `Ww` | prismas | `SocketManager.java:2731-2739` |
| `CB` / `Cb` / `CW` / `CIJ` / `CIV` / `CP` / `Cp` / `CA` / `CS` / `CD` | conquista | `SocketManager.java:2749-2827` |
| `QL` / `QS` | `QL<id>;<terminada>;...` / `QS<id>\|<objetivo>\|<etapas>\|<prev>\|<sig>\|<dialogo>\|<params>` | `SocketManager.java:2900-2918` |
| `DCK` / `DQ` / `DV` | `DCK<idPnj>`, `DQ<pregunta>[;<args>]\|<resp;...>`, `DV` | `SocketManager.java:1466-1484` |
| `fL` / `fD` | lista / detalle de combates | `SocketManager.java:1281-1291, 1756-1766` |

### 5.8 Paquetes propios de Demonis (S->C)

| Paquete | Formato | Fuente |
|---|---|---|
| `YDC` | `YDC\|<clase>\|<secundaria>\|<permitidas,coma>` | `GameClient.java:511-535` |
| `YEM` | `YEM\|<mapId>\|<dir>:<celda>,...` | `GameClient.java:541-562` |
| `YAM` | marcadores de archimonstruo | `feature/archimonster/ArchimonsterMarkerManager` |
| `xC` | `xC<n>\|<icono>\|<nombre>` equipos rapidos (`xC<n>\|0\|` = borrado) | `SocketManager.java:205-214`, `GameClient.java:1375-1407` |
| `w*` | `wEa;<precio>`, `wEc;<precio>`, `wEn;<precio>`, `wg<anuncio>`, `wr...` (toniques) | `GameClient.java:601-772`; `SocketManager.java:1524-1527` |
| `bOC` / `bV` / `bn` | `bOC<puntos>^<precio>` cambio de clase, cerrar panel, nombre confirmado | `GameClient.java:684-687`; `SocketManager.java:2983-2996` |
| `ÑJ` | `ÑJ<datos>` stats de monstruo por defecto (caracter no ASCII) | `SocketManager.java:1111-1114` |
| `HS` | `HS<ticket>` ticket de cambio de personaje | `GameClient.java:597` |
| otros `Y*` | prestigio, forjamagia, HDV, Gladiatrool, logros, Frigost, heroes (`YHT`, `YHQ`) | `02-game/src/feature/*` |

#### 5.8.1 Protocolo de heroes Demonis (`YHT`, `YHQ`) - relevante para el modo heroes

VERIFICADO `feature/heroes/HeroTeamProtocol.java:18-38` y `feature/heroes/HeroQuestSync.java:37-80`:

- C->S `YHT|<uuid36>|read` -> S->C `YHT|<uuid>|<json estado del equipo>` (limitado a 1 lectura cada 400 ms por personaje).
- C->S `YHT|<uuid>|quests|<x>|<n>`, `YHT|<uuid>|sets`, `YHT|<uuid>|consumables`, o `YHT|<uuid>|<accion>|<idNumerico>|<v1 urlencoded>|...`
  -> S->C `YHT|<uuid>|<json respuesta>` (o `{"error":"..."}`). Longitud maxima 2048. El uuid es un id de peticion del cliente.
- Requiere haber enviado `YHQE1` en esa sesion.
- `YHQ`: cuando un dialogo con PNJ (`DC`/`DR`) cambia misiones, el servidor envia `YHQ|<idPersonaje>|<token36>`; otro personaje de la
  **misma IP**, en el mismo mapa y junto al mismo PNJ, puede enviar `YHQ|<idOrigen>|<token>` para reproducir el mismo dialogo (tickets
  de un uso por personaje, como maximo 8 recientes).
- En el modelo Demonis cada heroe es **una cuenta con su propio socket** (el cliente Flash abre una sesion por cuenta, ver
  `03-retro/heroes/README.md`); el servidor ademas conserva el modo heredado "esclavos" (`getSlaves`, `PlayerList1`, `oneWindows`)
  que replica dialogos, listo de combate y paquetes `GA0` al lider (`GameClient.java:2816-2846, 7506-7556`, `SocketManager.java:1066-1068`).

---

## 6. Dialecto 1.43.7 de Demonis frente a Dofus 1.29 clasico

| Tema | Dofus 1.29 (StarLoco clasico) | Demonis 1.43.7 | Fuente |
|---|---|---|---|
| Version enviada al login | `1.29.1` | `1.43.7` o `1.43.7e` (+`\|idioma`); otras -> `AlEv1.43.7` | `login/packet/Version.java:11-20`; AS2 `Account.as:36` |
| Cifrado de paquetes | opcional (`ATK<k><clave>`) | desactivado: `ATK0` | `GameClient.java:2168-2174`; README :31 |
| Contrasena en BD | hash MD5/SHA | **texto plano** comparado tras descifrar `#1` | `login/packet/Password.java:8-19`; `01-login/README.md` |
| Formato `ù` | no existe | `base64ùchecksumùcomando` aceptado (sin validar) en el game | `game/GameHandler.java:41-48` |
| Politica Flash | igual | el servidor la envia al conectar (login y game) | `LoginClient.java:38`, `GameClient.java:131` |
| Cambio de personaje | reconectar con usuario/clave | `HS` -> `HS<ticket>`; login `#S\n<ticket>` | `GameClient.java:580-599`; `login/packet/PacketHandler.java:24-34` |
| Zaap launcher | n/a | `#Z` no soportado | `login/packet/PacketHandler.java` |
| `GI` | `GI` | el cliente oficial manda `GІ` cirilico o `Gi`; servidor normaliza `І`; throttle 800 ms | `GameClient.java:6330,6370-6379`; README :33-34 |
| `GDM` | `GDM\|id\|fecha\|clave` | igual (README: "vuelta al formato corto"); `GD` opcional devuelve el mapa completo descifrado | `SocketManager.java:332-349`; README :35 |
| Claves de mapa | en BD | restauradas desde `static_maps` (9218 mapas) | README :36 |
| Boost de stats | `AB<id>` (uno a uno) | `AB<id>\|<cantidad>` | `GameClient.java:1974-1988`; README :45 |
| Consola admin | `BAT0<msg>` | `BAT2\|0\|\|<msg>` (`BAT{tipo}\|0\|\|{msg}`) | `SocketManager.java:2578-2584`; README :44 |
| Grupo de monstruos en `GM` | `...;<niveles>;<totalExp>;<colores>` | sin `totalExp`; colores+accesorios por monstruo | `Monster.java` `parseGM`; README :48 |
| Objeto (`parseItem`) | 5 campos `guid~tpl~cant~pos~efectos;` | 6 campos (+`rareza`) y efecto extra `f186#<tier>` | `GameObject.java:867-903` |
| Posicion de hechizo en `SL` | char HASH | hex 1-1f o `_` (el AS2 1.43.7 hace `parseInt(pos,16)`) | `Player.java:2236-2263` |
| Duracion de turno | 30 s | `gameplay.combat.turnSeconds` (60 s en el ejemplo); `GTS<id>\|<ms>\|<turno>` | `Fight.java:2181-2193` |
| Paquetes nuevos del cliente 1.43.7 | n/a | stubs no-op: `k` Kolizeum, `z` almanax/encuestas, `I` (`Ir` ventana), `BK` (responde `BN`), `BR` (ignorado), `Ai`, `Ap`, `HT` | `GameClient.java:303-325,2199-2206`; README :32,38-41 |
| Atajos de inventario | n/a | `OrA/OrM/OrR` (posiciones 1-30) y eco `OrA<pos>;<tpl>;<efectos>` en el login de personaje | `GameClient.java:8532-8600`, `Player.java:223-245,2603-2609` |
| Equipos rapidos | n/a | `xE/xS/xL/xD` + `xC` | `GameClient.java:1375-1407` |
| Extensiones Demonis | n/a | `Y*` (4.12, 5.8), `X*`/`Z*` (bestiario, titulos, sets), `w*` (tienda), `b*`, `Gm`, `Gd`, `GD`, `GDD`, `YEM`, `FC`, `ÑJ` | secciones 4 y 5 |
| Mensaje de chat | `BM<canal>\|<msg>\|` | igual; el AS2 elimina `\|` del texto y adjunta objetos `°n` + `<uid>!<efectos>` | AS2 `Chat.as:11-88` |
| Comandos de jugador | `.xxx` por chat | se interceptan en el canal `*` (`CommandPlayer.analyse`) y responden `BN` | `GameClient.java:2285-2288` |
| Heroes | multicliente con `.master` (StarLoco) | sesiones separadas + `YHT`/`YHQ` + esclavos heredados | 5.8.1 |

---

## 7. Datos de mapa (`mapData`) y celdas

### 7.1 De donde salen los datos

1. El servidor envia `GDM|<mapId>|<fecha>|<claveHex>` (VERIFICADO `SocketManager.java:332-336`; `fecha` y `clave` de la tabla
   `maps`, columnas `date` y `key`, VERIFICADO esquema `00-kit/db-1.43.7/demonis_game.sql:212185-212208`).
2. El cliente Flash carga el SWF `data/maps/<mapId>_<fecha>X.swf` si la clave no esta vacia, o `<mapId>_<fecha>.swf` si lo esta
   (VERIFICADO AS2 `dofus/managers/MapsServersManager.as:34-48`). En el cliente Demonis hay 12744 SWF de mapa, 11611 con `X`
   (VERIFICADO contando `03-retro/resources/app/retroclient/data/maps`).
3. El SWF de mapa contiene un DoAction con las variables `id`, `width`, `height`, `backgroundNum`, `ambianceId`, `musicId`,
   `bOutdoor`, `capabilities`, `mapData` (hex cifrado), `canAggro`, `canUseInventory`, `canUseObject`, `canChangeCharac`
   (VERIFICADO con `scratchpad/tools/mapswfvars.py` sobre `10000_0706131721X.swf`).
4. El cliente descifra `mapData` con la clave del `GDM` (7.2) y lo pasa a `Compressor.uncompressMap` (VERIFICADO AS2
   `MapsServersManager.as:130-150`, `ank/battlefield/utils/Compressor.as:7-37`).

**Alternativa sin SWF (servidor)**: C->S `GD` -> S->C `GDM|<id>|<fecha>||<w>|<h>|<bg>|<musica>|<ambiente>|<exterior>|<capabilities>|<mapData>|1`
donde `mapData` ya esta **descifrado** (`GameMap.mapData` se descifra al cargar en `area/map/GameMap.java:153-163`) (VERIFICADO
`GameClient.java:6343-6345`, `SocketManager.java:338-349`). Esto permite al cliente nuevo no parsear SWF de mapas para las celdas
(sigue necesitando los graficos del fondo/tiles). INFERIDO: no probado en vivo; si la clave de un mapa es invalida el servidor
deja el dato cifrado (`GameMap.java:157-161`). Ademas la BD tiene la misma informacion: la columna `mapData` de `maps` es
**identica** al hex cifrado del SWF (VERIFICADO con `scratchpad/tools/mapkeycheck.py`, mapa 10000).

### 7.2 Algoritmo de descifrado (identico en Java y AS2)

Fuentes VERIFICADAS: Java `common/CryptManager.java:120-156,197-216`; AS2 `dofus/aks/Aks.as:301-381`
(`prepareKey`, `checksum`, `decypherData`).

```
prepareKey(claveHex):
    s = ""
    for i in 0, 2, 4, ...: s += chr(parseInt(claveHex[i..i+2], 16))
    return unescape(s)            // decodificacion %XX (URL); en Java URLDecoder UTF-8
checksum(s):
    suma = sum(charCode(c) % 16 for c in s)
    return "0123456789ABCDEF"[suma % 16]
decypher(datosHex, k, c):          // c = parseInt(checksum(k), 16) * 2
    out = ""
    for i in 0, 2, 4, ... < len(datosHex):
        out += chr(parseInt(datosHex[i..i+2], 16) XOR charCode(k[(i/2 + c) % len(k)]))
    return unescape(out)
mapData = decypher(mapDataHexDelSwf, prepareKey(claveHexDelGDM), parseInt(checksum(prepareKey(clave)),16)*2)
```

Ejemplo VERIFICADO (mapa 10000, clave de la BD `demonis_game.maps` + SWF del cliente; `scratchpad/tools/mapkeycheck.py`):

| Dato | Valor |
|---|---|
| `GDM` | `GDM\|10000\|0706131721\|55473D4D5D5A214F...` (clave hex de 278 caracteres) |
| clave preparada | 137 caracteres; `checksum` = `F`; desplazamiento c = 30 |
| `mapData` SWF | 9580 caracteres hex, empieza `771f266559044934335e...` |
| descifrado | 4790 caracteres = **479 celdas** x 10; empieza `HhfDeaaaaa HhfDeaaaaa ...`; todos los caracteres en el alfabeto HASH |
| tamano | `width=15`, `height=17` -> celdas = `(2*w - 1) * (h - 1) + w` = `w*h + (w-1)*(h-1)` = 479 |

Implementacion TS recomendada: trabajar con `string` de code units (no bytes); `unescape` = reemplazar `%XX` por el caracter
latin1 (equivale al `unescape` de AS2; el `URLDecoder` de Java ademas trata `+` como espacio, pero `+` no aparece en datos de mapa).

### 7.3 Decodificacion de la celda (10 caracteres)

Cada caracter se convierte a su indice en `HASH = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_"` (0-63),
obteniendo `b[0..9]` (VERIFICADO AS2 `ank/battlefield/utils/Compressor.as` `uncompressCell`; Java `CryptManager.java:78-118`
usa los mismos bits para `walkable`, `los`, `level`, `slope`, `active`, `layerObject2`, `interactive`):

| Campo | Formula | Rango / significado |
|---|---|---|
| `active` | `(b0 & 0x20) >> 5` | si 0, el resto no se decodifica (celda fuera del mapa) |
| `lineOfSight` | `b0 & 1` | 1 = no bloquea vision |
| `layerGroundRot` | `(b1 & 0x30) >> 4` | rotacion del suelo 0-3 |
| `groundLevel` | `b1 & 0x0F` | altura (7 = nivel base) |
| `movement` | `(b2 & 0x38) >> 3` | 0 = no transitable, 1 = transitable "dificil"/especial, 4 = normal, otros valores especiales (INFERIDO: 2 trigger, 3..7 pesos de pathfinding) |
| `layerGroundNum` | `((b0 & 0x18) << 6) + ((b2 & 7) << 6) + b3` | id grafico del suelo (0-2047) |
| `groundSlope` | `(b4 & 0x3C) >> 2` | pendiente 1 = plano |
| `layerGroundFlip` | `(b4 & 2) >> 1` | |
| `layerObject1Num` | `((b0 & 4) << 11) + ((b4 & 1) << 12) + (b5 << 6) + b6` | id grafico capa objeto 1 |
| `layerObject1Rot` | `(b7 & 0x30) >> 4` | |
| `layerObject1Flip` | `(b7 & 8) >> 3` | |
| `layerObject2Flip` | `(b7 & 4) >> 2` | |
| `layerObject2Interactive` | `(b7 & 2) >> 1` | objeto interactivo (cosecha, zaap, puerta...) |
| `layerObject2Num` | `((b0 & 2) << 12) + ((b7 & 1) << 12) + (b8 << 6) + b9` | id grafico capa objeto 2 |

Notas VERIFICADAS del servidor (`CryptManager.java:89-109`): el servidor considera una celda caminable si `movement != 0` y el
texto no es `bhGaeaaaaa` ni `Hhaaeaaaaa`; el objeto interactivo del servidor es `layerObject2Num` cuando `interactive` y el mapa no
es "sniffed". Ejemplo decodificado (VERIFICADO con `protoexamples.py`): `HhfDeaaaaa` -> `active=1, los=1, groundLevel=7,
movement=0, layerGroundNum=349, groundSlope=1`; `Hhaaeaaaaa` -> `active=1, los=1, groundLevel=7, movement=0, slope=1`.

### 7.4 Coordenadas de celda y codificacion en paquetes

- Codigo de celda de 2 caracteres: `HASH[id >> 6] + HASH[id & 63]` (VERIFICADO `CryptManager.java:24-49`). Ejemplos: 0 = `aa`,
  314 = `e6`, 478 = `hE`.
- Posiciones de inicio de combate (`places`, enviadas en `GP`): concatenacion de codigos de 2 caracteres, equipo 0 `|` equipo 1
  (VERIFICADO `CryptManager.java:62-76`, AS2 `Game.as:192-240`).
- Proyeccion de pantalla: ver informe de renderizado (no forma parte del protocolo). INFERIDO de la memoria del proyecto
  (no verificado en este informe): fila `floor(id/(2w-1))`, columna `id%(2w-1)`, si columna >= w es media fila desplazada.

### 7.5 Otros paquetes que tocan celdas

- `GDC<celda>;<10 chars><mascaraHex>;<permanente>`: sustituye datos de una celda (formato largo INFERIDO del AS2
  `GameIn.onCellData`; Demonis envia `GDC<celda>` y `GDC<datos>` desde `SocketManager.java:1393-1405, 2849-2872`).
- `GDF|<celda>;<frame>;<interactivo>`: estado de animacion del objeto interactivo de la celda.
- `GDZ`: zonas coloreadas. `GDO`: objetos en el suelo.

---

## 8. Dudas abiertas y verificaciones pendientes (para el primer sprint de red)

1. **Formato `ù`**: confirmar en vivo que un cliente plano no lo necesita para ningun paquete (todo indica que no) y probar un mensaje
   de chat con dos `ù`.
2. **`GD` completo**: probar que el `mapData` devuelto viene descifrado para un mapa con `X` y comparar con el descifrado local.
3. **`Ak` de stats**: comprobar si el servidor emite `Ak...` (podria confundirse con `onKey`).
4. **`LPmax` de luchadores**: el servidor no envia el campo 28 que espera el AS2; usar `GTM` (`pdvMax`) y `As`.
5. **Tipos de `ER`/`ECK` y formatos internos de `EL`, `EH*`, `JS`, `QS`, `gI*`, `h*`**: listados a nivel de prefijo; detallar campo a
   campo en el sprint de cada sistema leyendo los metodos citados.
6. **Clases modernas**: ids de clase > 12 y sus gfx: ver `feature/modernclass/ModernClassRegistry` (fuera de este informe).
7. **Extensiones `Y*`** (forjamagia, HDV, prestigio, Gladiatrool): formatos en `02-game/src/feature/*`; no documentados aqui.
8. Errores de servidor a tener en cuenta en el cliente: fallthrough `AE`->`Af` y `GA034`->`GA300`; `AlEs` sin `return` en el apodo;
   un NPE en un handler cierra la sesion (`exceptionCaught` -> `kick`).

### 8.1 Checklist minima para el sprint "conectar y andar"

1. TCP 1135, partir por `\0`, ignorar `<?xml`, leer `HC<clave>`.
2. Enviar `1.43.7e|es\n\0`, luego `<cuenta>\n#1<cryptPassword>\n\0`, luego `Af\n\0`.
3. Recibir `Af`, `Ad`, `Ac`, `AH`, `AlK`, `AQ`; enviar `Ax`; recibir `AxK`; enviar `AX<id>`; recibir `AYK<ip>:<puerto>;<ticket>`; cerrar.
4. TCP game, ignorar `<?xml`, esperar `HG`, enviar `AT<ticket>`; recibir `ATK0`; enviar `AV`, `Ag<idioma>`, `AL`, `Af`.
5. Recibir `ALK`; enviar `AS<id>`; procesar rafaga (`ASK`, `SL`, `Im`...); enviar `GC1`.
6. Recibir `GCK`, `As`, `GDM`; cargar mapa (SWF o `GD`); enviar `GI`; recibir `GM`, `GDF`, `GDK`...
7. Mover: `GA001<camino>`; recibir `GA<n>;1;<id>;a<origen><camino>`; animar; enviar `GKK<n>`; recibir `BN`.
