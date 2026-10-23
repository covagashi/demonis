# Sprint 23: social (grupo, amigos y enemigos, gremio y chat avanzado)

| Campo | Valor |
|---|---|
| Ejecutor principal | SONNET (protocolo `P*`, `F*`, `i*`, `g*`, `c*`/`BM`, estado y reglas de chat; paneles de grupo, amigos, gremio y chat) |
| Revisión | SONNET por tarea en T7-T10; OPUS final |
| Depende de | 22 (`HECHO`); el chat básico es del sprint 16 y el grupo para Héroes del sprint 20 |
| Carril | Serie |
| Acerca al modo Héroes | Indirecto: el panel de grupo muestra al equipo de héroes con su vida y su jefe, y el chat por pestañas separa lo que dice cada sesión |

## Objetivo

Al terminar, cada sesión mantiene su grupo (miembros, jefe, vida, seguimiento), sus listas de
amigos y enemigos, su gremio (información, miembros, invitaciones, rangos y derechos) y un chat
completo: canales activables, pestañas, mensajes privados con conversación propia, enlaces de
objeto y antiflood local por canal. Se comprueba con goldens, tests de reglas de chat, capturas
aprobadas de cuatro paneles y un e2e con dos cuentas (grupo, amigos, privado y gremio).

## Contexto mínimo

### Maqueta aprobada (manda sobre las maquetas de texto de este sprint)

Aprobada por el usuario en octubre de 2026 (índice y decisiones globales en `docs/maquetas/README.md`). Si el texto de una tarea y la maqueta no coinciden en lo visual, manda la maqueta; los datos y las reglas de protocolo siguen saliendo del Java de Demonis.

Amigos y gremio v13 (20-oct-2026). Capturas `docs/maquetas/capturas/23-amigos.webp` y `23-gremio.webp`; comportamiento en `docs/maquetas/fuente/menu/menus.js`.

- **Amigos (F):** pestañas Amigos (`conectados/total`), Enemigos e Ignorados; campo «Nombre del personaje o *cuenta para añadir» con «Añadir»; filas con la cara de la clase, nombre, clase y nivel (y «en tu grupo»), estado con punto verde y mapa o «Desconectado, hace N», y botones de mensaje privado, unirse, invitar al grupo y quitar; casilla «Avisarme en el chat cuando un amigo se conecte».
- **Gremio (G):** cabecera con el emblema, nombre, nivel y barra de XP, y chips «N miembros · N conectados», «Tu rango» y «Das el N % de tu XP»; «Mensaje del gremio»; pestañas Miembros (cara, nombre, clase y nivel, rango, XP dada, % de XP y estado; tu fila resaltada), Recaudadores (mapa, estado, kamas, pods y XP; el atacado parpadea en rojo con «Defender») y Rangos y derechos (lista de rangos del lang `ranks` y casillas de derechos; el líder los tiene todos).

Regla general: el sprint 20 implementa el grupo que usa Héroes (`PI`/`PA`/`PCK`/`PL`/`PM`). Si
esos kinds ya existen, este sprint **amplía** (`PF`, `PG`, `PW`/`IH`, `PIE`, `IC`) y no duplica.
Lo mismo con el chat del sprint 16 (`cMK`, `BM`).

### Ampliaciones de contratos

- **Ampliación de C3**: kinds `party.invite` (`PIK`), `party.inviteError` (`PIE`),
  `party.create` (`PCK`), `party.leader` (`PL`), `party.members` (`PM`), `party.refused` (`PR`),
  `party.leave` (`PV`), `party.follow` (`PF`), `info.compass` (`IC`), `info.highlight` (`IH`),
  `friends.list` (`FL`), `friends.add` (`FA`), `friends.remove` (`FD`), `friends.spouse` (`FS`),
  `friends.notify` (`FO`), `friends.enemyList` (`iL`), `friends.enemyAdd` (`iA`),
  `friends.enemyRemove` (`iD`), `guild.stats` (`gS`), `guild.general` (`gIG`),
  `guild.members` (`gIM`), `guild.announce` (`gII`), `guild.join` (`gJ`), `guild.kick` (`gK`),
  `guild.create` (`gC`), `guild.createClose` (`gV`), `guild.new` (`gn`), y los que T1 confirme
  (`gIB`, `gIF`, `gIH`, `gIT*`), `chat.message` (`cMK`), `chat.error` (`cME`),
  `chat.channels` (`cC`), `chat.server` (`cs`).
- **Ampliación de C4**: `SessionState` gana `social: SocialState` con `{friends, enemies, guild,
  spouse}`. `PartyState` y `ChatState` se detallan en T2 y T6.

### Grupo (VERIFICADO)

| Dir | Formato | Fuente |
|---|---|---|
| C->S | `PI<nombre>` invitar, `PA` aceptar, `PR` rechazar, `PV` salir, `PV<id>` expulsar, `PF+<id>`/`PF-<id>` seguir, `PG+<id>`/`PG-<id>` que todos sigan, `PW` localizar | AS2 `dofus/aks/Party.as:10-38`; `GameClient.java:9458-9665` |
| S->C | `PIK<nombreInvitador>\|<nombreInvitado>` a los dos | `SocketManager.java:1675-1680` |
| S->C | `PIE<c><nombre>`: `n` no existe, `a` ya en grupo; `PIEf` lleno (8) | `GameClient.java:9568-9600` |
| S->C | `PCK<nombreJefe>`, `PL<idJefe>` | `SocketManager.java:1682-1694` |
| S->C | `PM+<m>\|<m>...`, `PM~<m>`, `PM-<id>` con `<m> = <id>;<nombre>;<gfx>;<c1>;<c2>;<c3>;<accesorios>;<pdv>,<pdvMax>;<nivel>;<iniciativa>;<prospeccion>;0`; colores en **decimal** | `SocketManager.java:1708-1745`; `Player.java:4051-4072` |
| S->C | `PR` (también llega al invitador cuando el otro acepta) | `GameClient.java:9458-9487` |
| S->C | `PV` (yo salgo) / `PV<idQuienExpulsa>` (me expulsan) | `GameClient.java:9614-9643` |
| S->C | `PF+<id>` / `PF-`; `IC<x>\|<y>` brújula, `IC\|` borrar; avisos `Im052;<nombre>`, `Im053;<nombre>` | `GameClient.java:9489-9560`; `SocketManager.java:2379-2396` |
| S->C | `IH<x>;<y>;<mapa>;2;<id>;<nombre>\|...` (respuesta a `PW`); `IH` vacío borra | `GameClient.java:9645-9662` |

Ejemplo: `PM+101;Aeren;10;16711680;0;255;,,,,;245,245;12;300;100;0|102;Vevolan;20;-1;-1;-1;,,,,;180,180;10;250;100;0`.

### Amigos y enemigos (VERIFICADO)

- Envíos: `FL` lista, `FA<nombre>` / `FA%<nombre>` / `FA*<cuenta>` añadir, `FD<...>` borrar,
  `FO+`/`FO-` avisar de conexiones (AS2 `Friends.as`, `GameClient.java:6100-6170`). Enemigos:
  `iL`, `iA<...>`, `iD<...>` con los mismos prefijos `%` y `*` (`GameClient.java:8300-8360`).
- `FL` = `FL` + repetición de `|<cuenta>[;<estado>;<nombre>;<nivel o ?>;<alineacion o -1>;<clase>;<sexo>;<gfx>]`;
  sin la parte entre corchetes = desconectado. `estado` vale `?` en Demonis
  (`Account.java:469-487`, `Player.java:5054-5070`). `iL` igual (`Player.java:5072-5088`).
- `FAK<cuenta><mismo bloque>` añadido; `FAEf` no conectado; `FAEa` ya está; `FAEy` eres tú
  (`Account.java:409-442`). `FDK` borrado, `FDEf` no encontrado.
- `iAK<cuenta>;2;<nombre>;36;10;0;100.FL.` añadido (formato fijo heredado), `iAEA.` ya está,
  `iDK` borrado (`SocketManager.java:2292-2318`, `Account.java:489-512`).
- `FS<datos>` cónyuge (si está casado); `FO+`/`FO-` responde `BN`. Aviso de conexión:
  `Im0143;<cuenta> (<b><a href='asfunction:onHref,ShowPlayerPopupMenu,<nombre>'><nombre></a></b>)`
  (`SocketManager.java:1963-1969`): el cliente extrae `<nombre>` y **no** interpreta el HTML.

### Gremio (parcialmente VERIFICADO; el resto se captura en T1)

| Paquete | Formato | Fuente |
|---|---|---|
| `gS` | `gS<nombre>\|<fondo>\|<colorFondo>\|<simbolo>\|<colorSimbolo>\|<derechos>`; los cinco últimos en **base 36** | `SocketManager.java:2200-2203`; `GuildMember.java:86-88`; AS2 `Guild.onStats` |
| `gIG` | `gIG<10miembros 0/1>\|<nivel>\|<xpMin>\|<xp>\|<xpMax o -1>\|<fechaNota>\|<autorNota>\|<nota>` | `SocketManager.java:2213-2223` |
| `gIM` | `gIM+<m>\|<m>...` con `<m> = <id>;<nombre>;<nivel>;<gfx>;<rango>;<xpDada>;<%xp>;<derechosDecimal>;<online 0/1>;<alineacion>;<horasDesdeConexion>`; `gIM-<id>` (INFERIDO, T1) | `SocketManager.java:2170-2178`; `guild/Guild.java:294-316` |
| `gII` | `gII<fecha>\|<autor>\|<anuncio>` | `SocketManager.java:2225-2229` |
| `gIB`, `gIF`, `gIH`, `gITM`, `gITp`, `gITP` | boosts, cercados, casas, recaudadores: **formato a capturar** | `SocketManager.java:2180-2190, 2350-2366` |
| `gJ`, `gK`, `gC`, `gV`, `gn` | `gJ<...>`, `gK<...>` con el resto del paquete; **formato a capturar** | `SocketManager.java:2152-2168, 2205-2216` |

Envíos (AS2 `Guild.as`, P §4.8): `gC<fondo>|<colorFondo>|<simbolo>|<colorSimbolo>|<nombre>`,
`gV`, `gIG`/`gIM`/`gIB`/`gIF`/`gIH`/`gIT`/`gII`, `gJR<nombre>` invitar, `gJK<id>` aceptar,
`gJE<id>` rechazar, `gK<nombre>` expulsar, `gP<id>|<rango>|<%xp>|<derechos>` perfil,
`gE<N|I|R>...` notas, anuncio y rangos.

### Chat (VERIFICADO R §7; `GameClient.java:2236-2515`)

- Envío: `BM<canal>|<mensaje>|<objetos>`. Canales: `*` general (mapa o combate), `#` equipo de
  combate, `$` grupo, `%` gremio, `!` alineación, `:` comercio, `?` reclutamiento, `^` Incarnam,
  `@` admin; cualquier otra cadena de más de 1 carácter = **privado** a ese nombre.
- Reglas locales (si no se cumplen, la intención no se envía): mensaje 1..200 caracteres, sin `|`
  ni `ù` (C1), objetos enlazados como `°0`, `°1`... y `<objetos>` de hasta 1000 caracteres con
  `<guid>!<efectos o .>!<guid>!...`. Antiflood local: `*` 500 ms, `^` 30 s, `!` 30 s, `:` 50 s,
  `?` 40 s; `^` solo con nivel <= 150; `$` exige grupo; `%` exige gremio; `!` exige alineación.
- Recepción: `cMK<canal>|<idEmisor>|<nombre>|<mensaje>|<objetos>`; canal vacío = general, `F` =
  privado recibido, `T` = privado enviado, `e` = eventos. `cMEf<nombre>` destinatario no
  conectado; `Im114;<nombre>` no disponible; `Im184` mensaje repetido; `Im0115;<s>` antiflood;
  `M10` antiflood del canal general (R §7.1).
- Canales activos: al entrar llega `cC+<letras>` (por defecto `*#%!pi$:?` + `^`, más `@` si es
  GM; `Player.java:738, 2422`). Activar/desactivar: `cC+<letra>` / `cC-<letra>`
  (`GameClient.java:2784-2795`), sin respuesta.
- Comandos de jugador: un mensaje del canal `*` que empieza por `.` es comando y el servidor
  responde `BN` (`GameClient.java:2271-2274`); no se pinta como mensaje propio.
- `*texto*` en general = emote; `!THINK!texto` = pensamiento (R §7.2).
- El texto recibido es **texto plano**: el servidor quita `<` y `>` al enviar, pero `cs` trae HTML
  (`<font color='#..'>`). `cs` se muestra con un saneador que solo admite `font color`, `b`, `i`,
  `u` y `br`; nunca `innerHTML` directo.

## Entregables

| Ruta | Qué es |
|---|---|
| `fixtures/golden/party/*.jsonl`, `friends/*.jsonl`, `guild/*.jsonl`, `chat/*.jsonl` | Capturas (T1) |
| `fixtures/scenarios/sprint23-social.jsonl` | Escenario de réplica |
| `packages/protocol/src/packets/party.ts`, `friends.ts`, `guild.ts`, `chat.ts` | Parsers y emisores |
| `packages/game-core/src/state/party.ts`, `social.ts`, `guild.ts`, `chat.ts` | Reducers |
| `packages/game-core/src/intents/party.ts`, `friends.ts`, `guild.ts`, `chat.ts` | Intenciones |
| `packages/game-core/src/chat/rules.ts`, `packages/game-core/src/chat/sanitize.ts` | Reglas y saneador |
| `packages/ui/src/panels/party/*`, `friends/*`, `guild/*`, `chat/*` | Paneles |
| `packages/ui/test/*.test.tsx`, `apps/desktop/e2e/visual/sprint23-*.spec.ts` | Componentes y capturas |
| `tools/bot/e2e/sprint23-social.e2e.ts` | E2E |
| `sprints/reports/sprint-23.md` | Informe |

## Tareas

### T1: capturas sociales y formatos pendientes de gremio (SONNET, captura con el oráculo)

- **Lectura:** `tools/oracle-proxy/README.md`; C9; este sprint (tablas de grupo, amigos, gremio).
- **Pasos:**
  1. Con `dctest1` y `dctest2` en el mismo mapa graba: `party/invite-accept.jsonl`,
     `party/invite-errors.jsonl` (n, a, f), `party/follow.jsonl` (PF+, IC, Im052, PF-),
     `party/where.jsonl` (PW, IH), `party/kick-leave.jsonl`, `friends/add-list-remove.jsonl`,
     `friends/enemy.jsonl`, `chat/channels.jsonl` (cC+ inicial, cC- y cC+), `chat/private.jsonl`
     (T y F), `chat/private-offline.jsonl` (cMEf), `chat/antiflood.jsonl` (M10 o Im0115).
  2. Gremio: crea uno con `BA CREATEGUILD <nombre>` (`CommandAdmin.java:3394`, comprueba la
     sintaxis) o con el flujo `gC` si hay un objeto de gremio; graba `guild/stats-info.jsonl` (gS,
     gIG, gIM+, gII), `guild/invite-join.jsonl` (gJR, gJr, gJK, gJ*), `guild/kick.jsonl`,
     `guild/boosts-houses-farms.jsonl` (gIB, gIF, gIH, gIT*).
  3. Escribe en el informe una tabla con el formato **exacto** (campo a campo, con ejemplo) de
     `gIB`, `gIF`, `gIH`, `gITM`, `gJ*`, `gK*`, `gC*` y `gIM-`, citando el método Java que lo
     construye. T5 no empieza hasta que esa tabla exista.
- **Checks nombrados:** ficheros con líneas `in`; tabla de formatos de gremio en el informe.
- **Test primero:** no.

### T2: grupo en el núcleo (SONNET, reducer con spec cerrada)

- **Lectura:** este sprint ("Grupo"); el código de grupo del sprint 20 si existe; C3 y C4.
- **Pasos:**
  1. Parsers de la tabla de grupo (reutilizando los del sprint 20). `party.members` devuelve
     `{op:"+"|"~"|"-", members:PartyMember[] | ids:number[]}` con `PartyMember = {id, name, gfx,
     colors:[number,number,number] /* decimal, -1 = sin color */, accessories, hp:{cur,max}, level,
     initiative, prospection}`.
  2. `PartyState = { leaderId, leaderName, members: ReadonlyMap<number, PartyMember>, following:
     number|null, invite: {from:string, to:string}|null, compass: {x,y}|null, locations:
     Array<{x,y,mapId,id,name}> } | null`. `PIK` donde yo soy el invitado crea `invite`; `PCK`
     crea el grupo; `PV` sin id o con id lo borra; `PR` borra `invite`.
  3. Intenciones: `inviteToParty{name}`, `acceptParty`, `refuseParty`, `leaveParty`,
     `kickFromParty{id}` (solo si soy jefe), `followMember{id, on}`, `allFollow{id, on}` (solo
     jefe), `locateParty`. Regla: invitar con 8 miembros se rechaza localmente.
- **Checks nombrados:** `reduces invite accept sequence`, `parses PM colors as decimal`,
  `clears party on PV`, `blocks invite when party full`, golden `party/*` en verde.
- **Test primero:** no.

### T3: amigos y enemigos (SONNET, reducer con spec cerrada)

- **Lectura:** este sprint ("Amigos y enemigos"); C3 y C4.
- **Pasos:**
  1. Parsers `friends.*` y `friends.enemy*`. Entrada de lista: `{account, online:boolean, name?,
     level?:number|null /* "?" = null */, alignment?, classId?, sex?, gfx?}`.
  2. `SocialState.friends`, `SocialState.enemies` como `ReadonlyMap<cuenta, Entrada>`;
     `notifyOnConnect: boolean`; avisos de conexión (`Im0143`) generan un evento de chat del canal
     `e` con el nombre extraído por expresión regular, sin HTML.
  3. Intenciones `addFriend{name}` (`FA%<nombre>`), `addFriendByAccount{account}` (`FA*`),
     `removeFriend`, `addEnemy`, `removeEnemy`, `refreshFriends` (`FL`), `setFriendNotify{on}`.
- **Checks nombrados:** `parses FL online and offline entries`, `parses iAK fixed format`,
  `extracts name from Im0143 without html`, golden `friends/*` en verde.
- **Test primero:** no.

### T4: chat avanzado en el núcleo (SONNET, test primero)

- **Lectura:** este sprint ("Chat"); `docs/research/04-reglas-cliente.md` §7; el chat del
  sprint 16 (`ChatState`, intención `say`).
- **Pasos:**
  1. Tests primero de las reglas.
  2. `chat/rules.ts`: `validateOutgoing({channel, text, items, now, lastSent, level, hasParty,
     hasGuild, aligned}) => {ok:true, line} | {ok:false, reason, retryInMs?}` con los límites de
     longitud, caracteres prohibidos y antiflood por canal (tabla del contexto). Construye la línea
     `BM<canal>|<texto>|<objetos>` y sustituye enlaces `[Nombre]` por `°n`.
  3. `ChatState` ampliado: `{ channels: Set<string>, messages: RingBuffer<ChatMessage>(1000),
     privates: Map<nombre, RingBuffer<ChatMessage>(200)>, unread: Map<pestaña, number>,
     lastSent: Map<canal, number> }`. `ChatMessage = {channel, senderId, senderName, text,
     items: Array<{templateId, effects}>, at, kind:"normal"|"emote"|"think"|"server"|"error"}`.
  4. Parsers `chat.message` (con `objetos` partidos por `!` en pares plantilla/efectos),
     `chat.error` (`cME<c>[<nombre>]`), `chat.channels` (`cC+...`/`cC-...`), `chat.server` (`cs`).
  5. `chat/sanitize.ts`: `sanitizeServerHtml(s) => Array<{text, color?, bold?, italic?,
     underline?} | {br:true}>`; todo lo demás se descarta como texto.
  6. Intenciones: `say{channel, text, items?}` (amplía la del 16 con `rules.ts`),
     `whisper{name, text}`, `toggleChannel{letter, on}` (`cC+x`/`cC-x`).
- **Casos obligatorios:** mensaje con `|` rechazado; 201 caracteres rechazado; dos mensajes `:` a
  10 s rechaza el segundo con `retryInMs = 40000`; `.groupe` en `*` se envía y no se pinta;
  `cMKF|5|Vevolan|hola|` va a la conversación privada de Vevolan; `<script>` en `cs` sale como
  texto.
- **Checks nombrados:** `rejects pipe and too long messages`, `applies per channel antiflood`,
  `routes F and T to private conversations`, `sanitizes cs html to safe spans`, golden `chat/*`.
- **Test primero:** sí (reglas de chat y saneado).

### T5: gremio en el núcleo (SONNET, reducer con spec cerrada tras T1)

- **Lectura:** tabla de formatos de gremio del informe de T1; este sprint ("Gremio"); C3 y C4.
- **Pasos:**
  1. Parsers `guild.*` con los formatos verificados y los capturados en T1 (cada uno con su
     `archivo:línea`). `gS`: emblema y derechos con `parseInt(x, 36)`.
  2. `SocialState.guild = { name, emblem:{bg, bgColor, symbol, symbolColor}, myRights:number,
     level, xp:{min,cur,max}, note:{date, author, text}, announce:{date, author, text},
     members: Map<id, GuildMember>, invite:{fromId, fromName, guildName}|null, ... } | null`.
     `GuildMember` con los 11 campos de `gIM`.
  3. Derechos: tabla de bits de `Constant` (`G_*`) copiada del Java en `guild/rights.ts` con
     `archivo:línea`; `can(rights, flag)` con la regla "derechos == 1 lo puede todo"
     (`GuildMember.java:108-111`).
  4. Intenciones: `requestGuildInfo{section:"G"|"M"|"B"|"F"|"H"|"T"|"I"}`, `inviteToGuild{name}`,
     `acceptGuildInvite`, `refuseGuildInvite`, `kickFromGuild{name}`, `setMemberProfile{id, rank,
     xpPercent, rights}` (solo con el derecho correspondiente), `editGuildNote{text}`,
     `editGuildAnnounce{text}`.
- **Checks nombrados:** `parses gS base36 emblem and rights`, `parses gIM member list`,
  `full rights value one allows everything`, golden `guild/*` en verde.
- **Test primero:** no.

### T6: soporte de enlaces y menú de jugador (SONNET, lógica sin maquetación)

- **Lectura:** el menú contextual del sprint 16; este sprint.
- **Pasos:** `selectPlayerActions(target, session)` devuelve las acciones sociales disponibles
  (susurrar, invitar al grupo, añadir amigo, añadir enemigo, invitar al gremio, intercambiar)
  según las reglas de T2-T5 y del sprint 22; `parseChatLinks(text)` detecta `[x,y]` (posición) y
  nombres de jugador para que la UI los pinte como enlaces. Sin JSX.
- **Checks nombrados:** `offers guild invite only with right`, `detects position links`.
- **Test primero:** no.

### T7: panel de grupo (SONNET, UI)

- **Lectura:** `tokens.css`, componentes del 15; `PartyState` (T2); captura
  `Demonis/docs/screenshots/mode-heros.png` (solo como referencia de densidad, no de diseño).
- **Maqueta:** columna vertical fija a la izquierda de la escena, debajo del banner: una tarjeta
  de 168×40 por miembro (máx. 8, separación 4): retrato 32×32, nombre (truncado a 14 caracteres),
  nivel, barra de vida de 100×6 (verde > 50 %, naranja > 25 %, rojo), corona de 12 si es jefe e
  icono de ojo si lo sigo. Clic derecho: menú (seguir, dejar de seguir, expulsar si soy jefe,
  susurrar, localizar). Una invitación entrante aparece como tarjeta de 240×72 con "Aceptar" y
  "Rechazar".
- **Estados:** sin grupo (no se pinta nada), invitación pendiente, normal, miembro en otro mapa
  (opacidad 0,6), deshabilitado en combate (menú reducido a susurrar).
- **Checks nombrados:** `PartyFrames shows leader crown`, `PartyFrames renders invite card`;
  captura `sprint23-party.png` aprobada.
- **Test primero:** no.

### T8: amigos y enemigos (SONNET, UI)

- **Lectura:** `tokens.css`, `<Window>`; `SocialState` (T3).
- **Maqueta:** `<Window id="friends" title="Amigos">` 380×520 con pestañas Amigos / Enemigos.
  Arriba: campo "Añadir" (240) con botón. Lista con dos secciones plegables "Conectados (n)" y
  "Desconectados (n)"; fila de 36: icono de clase 24, nombre de personaje (o cuenta si no está
  conectado), nivel, icono de alineación; botón `x` al pasar el ratón. Casilla abajo "Avisarme
  cuando se conecten".
- **Estados:** vacío, cargando (antes del primer `FL`), error (`FAEf` en franja roja), normal.
- **Checks nombrados:** `FriendsPanel splits online and offline`, `FriendsPanel adds by name`;
  captura `sprint23-friends.png` aprobada.
- **Test primero:** no.

### T9: gremio (SONNET, UI)

- **Lectura:** `tokens.css`, `<Window>`; `SocialState.guild` (T5).
- **Maqueta:** `<Window id="guild">` 640×520 con pestañas General / Miembros / Casas /
  Cercados / Recaudadores (las tres últimas muestran "Próximamente" si T5 no tiene datos).
  General: emblema 96×96 (composición de fondo y símbolo con sus colores; si los assets de
  emblema no están, un círculo con las iniciales), nombre, nivel y barra de XP, nota y anuncio
  editables si hay derecho. Miembros: tabla con columnas nombre, rango, nivel, % XP, XP dada,
  conectado (punto verde), última conexión ("hace n h"); orden por columna; menú por fila
  (perfil, expulsar). Invitación entrante: diálogo modal 360×140.
- **Estados:** sin gremio ("No perteneces a ningún gremio"), cargando, normal, deshabilitado
  (acciones sin derecho en gris con tooltip), error.
- **Checks nombrados:** `GuildPanel sorts members by column`, `GuildPanel hides kick without
  right`; captura `sprint23-guild.png` aprobada.
- **Test primero:** no.

### T10: chat avanzado (SONNET, UI)

- **Lectura:** `tokens.css`; el chat del sprint 16; `ChatState`, `rules.ts`, `sanitize.ts` (T4).
- **Maqueta:** ampliación del chat del 16 (abajo a la izquierda, 420×220 redimensionable hasta
  640×400). Fila de pestañas de 24: General, Grupo, Gremio, Comercio, Reclutamiento, y una pestaña
  por conversación privada abierta (con `x` y contador de no leídos). Botón de engranaje que abre
  las casillas de canales activos (llama `toggleChannel`). Línea de entrada con selector de canal
  (prefijos `/g`, `/p`, `/w <nombre>` también admitidos), contador `n/200` y error en línea cuando
  `validateOutgoing` devuelve `retryInMs` ("Espera 12 s"). Colores por canal desde tokens. Enlaces
  de objeto con tooltip del sprint 21; enlaces `[x,y]` resaltados.
- **Estados:** vacío, normal, antiflood (entrada bloqueada con cuenta atrás), destinatario
  desconectado (mensaje de sistema en la conversación).
- **Checks nombrados:** `ChatTabs opens private tab on whisper`, `ChatInput shows antiflood
  countdown`, `ChatLine renders sanitized server message`; captura `sprint23-chat.png` aprobada.
- **Test primero:** no.

### T11: e2e social (SONNET, test contra Demonis)

- **Lectura:** `docs/TESTING.md`; helpers del bot; este sprint, T1.
- **Pasos:** `tools/bot/e2e/sprint23-social.e2e.ts` con `dctest1` y `dctest2`: grupo (invitar,
  aceptar, seguir, salir), amistad (añadir, lista con online, borrar), privado de ida y vuelta,
  gremio (invitar y aceptar si T1 dejó un gremio de test; si no, se salta solo esa parte con
  `test.runIf` documentado en el informe). Deja todo como estaba.
- **Checks nombrados:** `pnpm test:e2e -- sprint23` con `1 passed`.
- **Test primero:** no.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| `reduces invite accept sequence` | `packages/game-core/test/state/party.test.ts` | Grupo |
| `parses PM colors as decimal` | `packages/protocol/test/packets/party.test.ts` | Trampa de colores |
| `parses FL online and offline entries` | `packages/protocol/test/packets/friends.test.ts` | Amigos |
| `rejects pipe and too long messages` | `packages/game-core/test/chat/rules.test.ts` | Reglas de chat |
| `applies per channel antiflood` | ídem | Antiflood local |
| `sanitizes cs html to safe spans` | `packages/game-core/test/chat/sanitize.test.ts` | Seguridad |
| `parses gS base36 emblem and rights` | `packages/protocol/test/packets/guild.test.ts` | Gremio |
| Golden `party/*`, `friends/*`, `guild/*`, `chat/*` | `packages/protocol/test/golden` | Ida y vuelta |
| Componentes T7-T10 y capturas `sprint23-*.png` | `packages/ui/test`, `apps/desktop/e2e/visual` | UI |
| `sprint23 social flow` | `tools/bot/e2e/sprint23-social.e2e.ts` | Flujo real |

## Criterios de aceptación

```bash
pnpm check
pnpm test:ui -- sprint23       # 4 capturas aprobadas
pnpm test:e2e -- sprint23      # 1 passed
```

## Fuera de alcance

- Orquestación de grupo de Héroes, `YHT grant/group` y seguimiento a pie (sprints 19-20).
- Recaudadores en combate (`gT`, defensa) y boosts de recaudador (`gB`, `gb`): backlog.
- Matrimonio (`FJ`, `FS` más allá de mostrarlo): backlog.
- Conquista y alineación (`C*`, `Z*`): backlog.
- Comandos de jugador con paneles (`.xxx`): sprint 28.

## Trampas conocidas

- Colores en **decimal** en `PM` y en hexadecimal en `GM` y `ASK`.
- `gS` va en base 36; `gIM` trae los derechos en decimal.
- `PR` llega también al invitador cuando el otro **acepta**: no es siempre un rechazo; si a la vez
  hay `PCK`, es aceptación.
- `IH` sirve también para otras marcas (fénix): si no hay grupo, no tocar `PartyState`.
- Un mensaje `.comando` en `*` recibe `BN` y no vuelve como `cMK`: no esperar eco.
- Nunca insertar `cs` ni nombres de jugador como HTML.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | Forma de `PartyState` si el sprint 20 ya la definió | Resuelta (orquestador, 10-oct-2026) | Se amplía la existente con los campos que falten; no se redefine |
| 2 | Formatos de `gIB`, `gIF`, `gIH`, `gIT*`, `gJ*`, `gK*`, `gC*` | Bajo | Se capturan en T1; T5 espera a esa tabla |
| 3 | Assets de emblemas de gremio (`clips/emblems/`, 178) en el pipeline | Bajo | Círculo con iniciales hasta que el pipeline los exporte |
| 4 | ¿El chat guarda historial en disco entre sesiones? | Bajo | No; solo memoria (1000 mensajes) |
| 5 | ¿`PartyState` guarda su propia brújula (`compass`) si `ChatState.compass` ya guarda el `IC` del sprint 16? | Resuelta (orquestador, 23-oct-2026) | No se duplica: la brújula sigue en `ChatState.compass` (la usa el minimapa) y la UI de grupo la lee con un selector |
| 6 | Gremio de test para el e2e de T11 | Resuelta (orquestador, 23-oct-2026) | T1 no deja un gremio permanente; documenta cómo crearlo y borrarlo y el e2e lo crea y lo borra él mismo |
| 7 | Variantes de gremio sin captura (`gJEo`, `gCEae`, `Im155`, `gIF`, `gIH`, `gITM`, `gITp`, `gITP` con datos) | Resuelta (orquestador, 23-oct-2026) | Se implementan según el Java con `archivo:línea` y se marcan «del Java, sin captura»; no se insertan cercados, casas ni recaudadores por SQL en el servidor local |
| 8 | `PIEf` (grupo lleno) sin captura: haría falta una novena cuenta | Resuelta (orquestador, 23-oct-2026) | Se cubre con test de parser sobre el formato del Java y con el rechazo local a 8 miembros; no se crea otra cuenta de test |
| 9 | Mapa de cada miembro del grupo para la opacidad «en otro mapa» (el servidor no lo manda en `PM`) | Resuelta (orquestador, 23-oct-2026) | Se deduce de la última respuesta `IH` a `PW`, que el cliente pide al cambiar de mapa o de miembros; sin posición conocida se pinta como en mi mapa |
