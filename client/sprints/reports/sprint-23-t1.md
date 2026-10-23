# Sprint 23, T1: capturas sociales y formatos de gremio

Estado: HECHO. Ejecutor: Sonnet 5.5.

## Cómo se grabó

- Script versionado: `tools/bot/scripts/record-sprint23.ts` (pasos `party`, `party8`, `friends`, `chat`, `guild`), con las
  utilidades de `sprint20-lib.ts`. Se lanza desde `client/` con
  `pnpm exec tsx tools/bot/scripts/record-sprint23.ts [paso ...]` (sin argumentos, todos). Requiere el Docker de `server/`
  levantado (desde el checkout principal).
- Cuentas: `dctest1`/Dcuno (GM, administrador y líder), `dctest2`/Dcdos y `dctest3`/Dctres (sin rango), todos en el mapa 10298
  (Incarnam). `party8` usa `dctest1..dctest8`.
- Restauración: `snapshotWorld` al empezar y `restoreWorld` al terminar. **`worldSnapshot.ts` ampliado**: ahora guarda y
  compara también `accounts.friends` y `accounts.enemy` de las cuentas de los personajes, la tabla `world.entity.guilds`
  entera y `demonis_game.guild_members` entera (los amigos y enemigos de Demonis van en columnas de `accounts`, los miembros
  de gremio en `demonis_game`, no en `demonis_login`). La restauración borra los gremios que no estaban en la foto y repone
  las filas de los que sí.
- Comprobación posterior (con el Docker aún en marcha, tras el último paso):

  ```
  select id,name from demonis_login.`world.entity.guilds`;      -> 1  Full-Lunette   (el único; existía antes)
  select guid,guild,name,rank from demonis_game.guild_members;  -> 8 filas, todas del gremio 1 (Loot-Un .. Mully; existían antes)
  select ... from accounts where guid between 16 and 23 and (friends<>'' or enemy<>'');  -> 0 filas
  select name,level,xp,kamas,map,cell from players where name like 'Dc%';
      Dcuno 9 / 16116 / 2254 / 10298 / 314; Dcdos..Dcocho nivel 1, xp 0, kamas 0, mapa 10298, celda 314
  ```

  Ni gremio de test, ni miembro de gremio de las cuentas de test, ni amigos ni enemigos nuevos. Los grupos viven solo en
  memoria del game (`closeTeam` manda `PV` a todos y el game se reinicia al restaurar). Los tiempos de `restoreWorld` fueron
  de 36 a 210 s (hay que parar el game para aplicar el SQL).
- Preparación por consola admin (la única es `BA CREATEGUILD`).

## Crear y borrar un gremio de test (para el e2e de T11)

Crear (el jugador no debe tener gremio, estar en combate ni ocupado, y no estar en el mapa 2196, el templo de creación, que
pide el objeto 1575):

1. Admin (cuenta GM): `BACREATEGUILD <personaje>` (sin nombre = el propio GM). Solo manda `gn` al jugador y la consola
   contesta `BAT0|0||<Personaje>: Panel de creación de gremio abierto.`
   (`server/game/src/command/CommandAdmin.kt:3317-3342`; Java `CommandAdmin.java:3394-3425`, el `gn` en :3422). Es solo un
   atajo: el servidor no exige haber recibido `gn` para aceptar `gC`.
2. El jugador envía `gC<fondo>|<colorFondo>|<símbolo>|<colorSímbolo>|<nombre>` con los cuatro números **en decimal**. Ejemplo
   usado: `gC1|16711680|5|255|Pippoptest`. El nombre solo admite letras, `-` y `'`, hasta 20 caracteres, sin «mj», «modo»,
   «fuck», «admin»; los espacios y los dígitos lo invalidan (`Ean`). Respuesta: `gS...`, `gCK`, `gV`.

Borrar: cuando sale el último miembro (`gK<su propio nombre>`; el líder solo puede salir si es el último) el gremio desaparece
del mundo y de la BD (`GuildPackets.kt` `banToGuild`, rama «salir»; `World.removeGuild`). No hay comando admin de borrado. Si algo falla,
`restoreWorld` de `worldSnapshot.ts` elimina los gremios y miembros posteriores a la foto. Para limpiar a mano con el game
parado: `DELETE FROM demonis_game.guild_members WHERE guild=<id>; DELETE FROM demonis_login.\`world.entity.guilds\` WHERE id=<id>;`.

El gremio de test recibió el id 2 (el 1 es Full-Lunette, que ya existía en el servidor local). `haveTenMembers()` es cierto
para los gremios 1 y 2 (`Guild.java:183`), por eso el primer campo de `gIG` salió `1` con un solo miembro; con otro id sería `0`.

## Ficheros grabados

Todos con líneas `in`. `oracle-proxy lint fixtures`: `OK 92 ficheros, 4152 registros`.

| Fichero | Líneas | `in` | Contenido |
|---|---|---|---|
| `party/invite-accept.jsonl` | 26 | 20 | `PI`->`PIK`, `PA`->`PCK`,`PL`,`PM+`; rechazo (`PR` al invitador); reinvitación y entrada de un tercero (`PM+` al grupo) |
| `party/follow.jsonl` | 22 | 18 | `PF+`/`PF-` con `IC`, `Im052`, `Im053`; `PG+`/`PG-` con `Im0178` |
| `party/where.jsonl` | 4 | 2 | `PW` -> `IH` de tres miembros |
| `party/invite-errors.jsonl` | 10 | 5 | `PIEn` (no existe, uno mismo, desconectado), `PIEa` |
| `party/kick-leave.jsonl` | 9 | 7 | `PV<id>` (expulsión: `PM-`, `PV<jefe>`, `IH`), `PV` (salida) |
| `party/invite-8members.jsonl` | 4 | 2 | grupo de 8 (dctest1..8); `PIEa` y `PIEn` desde un grupo lleno. **`PIEf` no capturado**, ver abajo |
| `friends/add-list-remove.jsonl` | 32 | 16 | `FL` vacía y llena, `FAK`, `FAEf`, `FAEa`, `FD`, `FDK`, `FDEf`, `FA%`, `FA*`, `FD%`, `FO+`/`FO-` |
| `friends/enemy.jsonl` | 20 | 10 | `iL`, `iAK`, `iAEA.`, `iDK`, `FDEf`, `iA%`, `iD%` |
| `friends/online-notice.jsonl` | 11 | 8 | intento de `Im0143`; contiene `FADcuno` rechazado (`cs` de staff) y `FAK`. **No llegó el aviso** (ver `server-issues.md`) |
| `chat/antiflood.jsonl` | 19 | 11 | `M10` (general), `Im0115;50` (comercio), `Im0115;30` (Incarnam), `cs` de nivel mínimo |
| `guild/stats-info.jsonl` | 17 | 10 | `gn`, `gCEan`, `gS`,`gCK`,`gV`, `gCEa`, `gIG`, `gIM+`, `gII`, `gV` de vuelta |
| `guild/boosts-houses-farms.jsonl` | 9 | 4 | `gIB`, `gIF`, `gIH`, `gITM`; `gBp` sin capital (sin respuesta) |
| `guild/invite-join.jsonl` | 20 | 12 | `gJEu` x2, `gJR`/`gJr`, `gJE`->`gJEc`, `gJK`->`gJKa`,`gS`,`gJKj`, `gJEa`, `gJEd` |
| `guild/notes-profile.jsonl` | 15 | 10 | `gEN`, `gEI` (`gIG`,`gII`), `gP`->`gS`, `gIM+` antes y después |
| `guild/kick.jsonl` | 8 | 4 | `gKEd`, `gKK<expulsor>\|<expulsado>`, `gKK<expulsor>`, salida propia `gKK<yo>\|<yo>` |

Ya existían del sprint 16 y **no se rehacen**: `chat/channels.jsonl` cubre `cC+` inicial, `cC-` y `cC+`;
`chat/whisper.jsonl` cubre `cMKT` y `cMKF` (ida y vuelta entre `h1` y `h2`); `chat/whisper-offline.jsonl` cubre `cMEf`.
Las tres filas de `INDEX.md` de esas ya estaban. Las 15 nuevas se añadieron a `fixtures/golden/INDEX.md` (generadas con
`oracle-proxy index` y volcadas a mano; regenerarlo entero reescribe filas ajenas).

### No capturado y por qué

- **`PIEf` (grupo lleno)**: `inviteParty` comprueba primero «no existe o desconectado» (`n`), luego «ya tiene grupo» (`a`) y
  solo después «el grupo tiene 8» (`f`) (`GameClient.java:9645`). Con ocho cuentas de test todas están dentro del grupo,
  así que cualquier nombre conectado da `PIEa` y uno inexistente `PIEn`. Haría falta una novena cuenta (los Héroes no sirven:
  entran por el flujo `YH*`). Formato por el Java: `PIEf` sin más campos.
- **`gJEo`** (invitado «ocupado», `isAway`), **`Im155;<máx>`** (gremio lleno), **`gCEae`** (emblema en uso por otro gremio),
  mensaje de salida del líder, **`gITp`**, **`gITP`**, **`gITM` con recaudadores**, **`gIF` y `gIH` con cercados y casas**,
  **`gT`**, mejoras `gBp/gBx/gBo/gBk/gbX` con capital > 0: no se pudieron provocar sin objetos de datos (casas, cercados,
  recaudadores y XP de gremio). Están en la tabla de abajo como «del Java, sin captura».
- **`gIM-`**: el servidor no lo envía nunca (ver tabla).
- **`Im0143`** y **`FS`**: ver hallazgos.

## Hallazgos de formato frente a la tabla del sprint

1. **Líneas de Java**: las del sprint son de la 1.8.60. En la 1.8.102 son: `parseGroupPacket` `GameClient.java:9509`,
   `acceptInvitation` :9535, `followMember` :9566, `followAllMember` :9601, `inviteParty` :9645, `refuseInvitation` :9677,
   `leaveParty` :9691, `whereIsParty` :9722; amigos `parseFrienDDacket` :6158, `addFriend` :6187; enemigos
   `parseEnemyPacket` :8362, `addEnemy` :8376; gremio `parseGuildPacket` :7623 (ver tabla).
2. **`FL`** (`Account.java:469-487`, `Player.java:5080-5096`): el primer campo es el **seudónimo de la cuenta** (`Dctest2`), no
   el nombre de cuenta. Lista vacía = `FL` a secas (sin `|`). Cada entrada es `|<seudónimo>` y, **solo si la cuenta está
   conectada**, `;?;<nombre>;<nivel>;<alineación>;<clase>;<sexo>;<gfx>`. El nivel y la alineación **solo salen si el amigo
   también te tiene a ti como amigo** (`account.isFriendWith(guid)`); si no son `?` y `-1`: `FL|Dctest2;?;Dcdos;?;-1;8;0;80`.
   Con amistad mutua sería `...;Dcdos;<nivel>;<alineación>;8;0;80`. El `estado` es siempre `?`. El orden de la lista no es
   estable (`HashSet`): tras borrar y volver a añadir salió `Dctest3` antes que `Dctest2`.
3. **`FAK`**: `FAK<seudónimo>;?;<nombre>;?;-1;<clase>;<sexo>;<gfx>` (el mismo bloque, con `;` inicial que viene de
   `parseToFriendList`). **`FAEf`** también salta para «eres tú»: el handler compara `guid == account.id` antes de llamar a
   `Account.addFriend` y manda `Ef` (`GameClient.java:6187`, `addFriend`); **`FAEy` es inalcanzable** desde el cliente.
   `FAEa` ya está. Añadir a un miembro del staff no manda `FAE`: llega un `cs` rojo «Imposible añadir a un miembro del staff
   como amigo.» (`Account.java:409-442`, `GAME_SEND_MESSAGE`).
4. **`FD`** de un amigo ausente: `FDEf`; borrado: `FDK`. **`FO+`/`FO-`** contestan `BN` (confirmado).
5. **`Im0143`**: no se pudo provocar. `Account.sendOnline` resuelve ids de cuenta con `World.getPlayer` (id de personaje);
   anotado en `docs/server-issues.md`. El cliente de T3 lo implementa por el Java, sin captura. Además el aviso exige amistad
   mutua y `FO+` en el receptor.
6. **`iL`**: igual que `FL` (`iL|Dctest2;?;Dcdos;?;-1;8;0;80`, `Player.java:5098-5114`; la regla de nivel/alineación también
   usa `isFriendWith`, no `isEnemyWith`).
7. **`iAK`**: `iAK<nombre de cuenta en minúsculas>;2;<nombre de personaje>;36;10;0;100.FL.`; aquí el primer campo es el
   **nombre de cuenta** (`getName()`), no el seudónimo como en `FAK` (`SocketManager.java:2292-2298`). Los números `36;10;0;100`
   y `.FL.` son literales. **`iAEA.`** lleva punto final. Los errores de `iA` y `iD` salen como **`FDEf`** (no `iAE...`): un
   `iD` de alguien que no es enemigo contesta `FDEf` (`GameClient.java:8376`, `addEnemy`; `EnemyPackets.kt`); `iDK` es el borrado correcto. Añadir como
   enemigo a uno mismo envía `FAEy` (`Account.addEnemy`, `Account.java:489`), que tampoco se alcanza (el handler lo corta antes con `FDEf`).
8. **`PM`**: el formato de la tabla se cumple: `PM+38;Dcuno;80;-1;-1;-1;,,,,;90,90;9;8;100;0|39;...`; colores en decimal (-1
   sin color), 12 campos. `PM+` de un solo miembro (sin `|`) a los miembros que ya estaban cuando entra uno nuevo; `PM-<id>` al
   salir o ser expulsado; el que sale/expulsado recibe `PV` (`PV<idJefe>` si fue expulsado), luego `IH` vacío.
9. **`PR`**: lo recibe el **invitador** tanto al rechazar como al aceptar el invitado (se observó al final de `PCK/PL/PM` en
   la aceptación). Quien rechaza no recibe eco. Al aceptar, `PCK`, `PL` y `PM+` van al invitado y también al invitador (primer
   grupo) o a todo el grupo (`PM+` del nuevo).
10. **`IC`/`IH`**: `IC<x>|<y>` del mapa del seguido (`IC-1|2`), `IC|` borra, siempre antes de `PF+<id>`/`PF-`.
    `Im052;<nombre>` va al seguido al empezar a seguir, `Im053;<nombre>` al dejar de seguir. `PG+<id>` hace que todos los
    miembros salvo el objetivo sigan (también el que lo envía): cada uno recibe `IC`, `PF+<id>` y el objetivo recibe **`Im0178`
    una vez por seguidor**; `PG-<id>` manda `IC|`, `PF-` y `Im053;<nombre>` por cada uno (`GameClient.java:9601`).
    `IH<x>;<y>;<mapa>;2;<id>;<nombre>|...` (`IH-1;2;10298;2;38;Dcuno|-1;2;10298;2;39;Dcdos|...`) coincide con la tabla; el
    cuarto campo es el literal `2`.
11. **`cC`**: el `cC+` inicial para un GM es **`cC+*#!pi$:?%^@`** (orden `*#!pi$:?%^@`, no `*#%!pi$:?^@`). **`cC-`/`cC+`
    reciben eco**: el servidor devuelve `cC-%` y `cC+%` (`channels.jsonl`), el sprint dice «sin respuesta».
12. **`cMK`**: en general (canal vacío) llega **sin `|` final**: `cMK|39|Dcdos|rafaga 0`; en los demás canales con él:
    `cMK^|39|Dcdos|incarnam uno|` (campo de objetos vacío). El parser tiene que aceptar las dos formas.
13. **Antiflood**: general, 500 ms: `M10` a secas (3 de 4 mensajes seguidos); Incarnam `^`: `Im0115;30` (segundos + 1); comercio
    `:`: para un personaje de nivel 1, `cs<font color='#B9121B'>Este canal solo es accesible a partir del nivel <b>6</b>.</font>`
    seguido de `BN`, y el segundo intento llegó como `Im0115;50` (el reloj del canal se arma aunque el primero fuera
    rechazado por nivel). Hay que distinguir el rechazo por nivel (`cs`) del antiflood (`Im0115`).
14. **`PIE`**: `PIEn<nombre>` y `PIEa<nombre>` llevan el nombre enviado; `PIEf` va sin nombre.

## Tabla de formatos de gremio (T5 puede empezar)

Java: `Demonis/02-game/src`, 1.8.102. Kotlin equivalente en `server/game/src/game/handler/GuildPackets.kt` y
`server/game/src/common/SocketManager.kt`. Los campos entre `<>` son obligatorios; los separadores son literales. Las cantidades
numéricas que no se indican como base 36 van en decimal.

### Envíos del cliente (referencia)

| Paquete | Formato | Java |
|---|---|---|
| `gC` | `gC<fondo>\|<colorFondo>\|<símbolo>\|<colorSímbolo>\|<nombre>` (decimal) | `GameClient.java:7733` |
| `gV` | `gV` (cerrar panel de creación) | `GameClient.java:8322` |
| `gIB` `gIF` `gIG` `gIH` `gII` `gIM` `gIT` | un carácter tras `gI`, sin más campos | `GameClient.java:8025-8059` |
| `gB<p\|x\|o\|k>` / `gb<hechizo>` | mejora de prospección, sabiduría, pods, recaudadores / hechizo | `GameClient.java:7670` |
| `gJR<nombre>`, `gJK<id>`, `gJE<id>` | invitar, aceptar, rechazar (`<id>` = id del invitador) | `GameClient.java:8060` |
| `gK<nombre>` | expulsar; con el nombre propio = salir | `GameClient.java:8130` |
| `gP<id>\|<rango>\|<%xp>\|<derechos decimal>` | perfil de un miembro | `GameClient.java:8203` |
| `gE<N\|I><texto>` | nota o anuncio (`\|` y NUL pasan a espacio, máximo 2048) | `GameClient.java:7991` |
| `gH` | colocar recaudador; `gF<id>` quitar; `gT<J\|V><id36>` unirse o dejar la defensa | `GameClient.java:7906, 8286` |

### Respuestas del servidor

| Paquete | Campos y orden | Ejemplo real | Construye (Java) | Estado |
|---|---|---|---|---|
| `gn` | sin campos. Abre el panel de creación. También lo mandan `Action.java:294` (acción de PNJ) e `InteractiveObject.java:179` (objeto interactivo) | `gn` | `SocketManager.java:2152` ; `CommandAdmin.java:3422` | capturado |
| `gV` | sin campos. Cierra el panel de creación; llega tras `gCK` y como eco de `gV` | `gV` | `SocketManager.java:2164`; `GameClient.java:7820, 8323` | capturado |
| `gC` + sufijo | `gCK` creado; `gCEa` ya tienes gremio; `gCEan` nombre ocupado o inválido; `gCEae` emblema ocupado | `gCK`, `gCEan`, `gCEa` | `SocketManager.java:2158`; `GameClient.java:7737, 7751, 7793, 7799, 7819` | `K`, `Ea`, `Ean` capturados; `Eae` del Java, sin captura |
| `gS` | `gS<nombre>\|<fondo36>\|<colorFondo36>\|<símbolo36>\|<colorSímbolo36>\|<derechos36>`. Los cinco últimos en base 36. Líder: derechos `1` (todo) | `gSPippoptest\|1\|9y6tc\|5\|73\|1`; miembro nuevo: `...\|0`; tras `gP` 29694: `...\|mwu` | `SocketManager.java:2200`; `GuildMember.java:86` | capturado |
| `gIG` | `gIG<haveTenMembers 0/1>\|<nivel>\|<xpMin>\|<xp>\|<xpMax o -1>\|<fechaNota>\|<autorNota>\|<nota>` (fecha en ms epoch; vacíos = `0\|\|`) | `gIG1\|1\|0\|0\|1100\|0\|\|` y `gIG1\|1\|0\|0\|1100\|1792745863201\|Dcuno\|nota de prueba` | `SocketManager.java:2222`; `Guild.java:183` | capturado |
| `gII` | `gII<fechaAnuncio>\|<autor>\|<anuncio>` | `gII0\|\|`, `gII1792745863564\|Dcuno\|anuncio de prueba` | `SocketManager.java:2234` | capturado |
| `gIM+` | `gIM+<m>\|<m>...`, `<m> = <idPersonaje>;<nombre>;<nivel>;<gfx>;<rango>;<xpDada>;<%xp>;<derechos decimal>;<conectado 0/1>;<alineación>;<horasDesdeConexión>`; el **id va en decimal**, los derechos en decimal | `gIM+38;Dcuno;9;80;1;0;0;1;1;0;0\|39;Dcdos;1;80;2;0;10;29694;1;0;0` | `SocketManager.java:2170`; `Guild.java:294-312` | capturado |
| `gIM-` | **no existe**: `GAME_SEND_gIM_PACKET` solo construye el caso `'+'` y su único llamador usa `'+'` (`GameClient.java:8044`). Salir o expulsar no refresca a los demás miembros: el servidor solo manda `gK` al que expulsa y al expulsado. La lista se reconstruye pidiendo `gIM` otra vez | (no hay) | `SocketManager.java:2170-2178` | confirmado por el Java |
| `gIB` | `gIB<100*nivel>\|<nivel>\|<pods(158)>\|<prospección(176)>\|<sabiduría(124)>\|<recaudadoresMáx>\|<capital>\|<hechizo>;<nivel>\|...` (siete campos numéricos y luego 12 pares `hechizo;nivel`; hechizos 451..462) | `gIB100\|1\|1000\|100\|100\|0\|0\|451;0\|452;0\|...\|462;0` | `Guild.java:285-288`; `SocketManager.java:2181`; `GameClient.java:8029` | capturado |
| `gIF` | `gIF<cercadosMáx = nivel/10>` y, por cada cercado del gremio, `\|<idMapa>;<tamaño>;<objetosMáx>[;<color>,<nombre>,<dueño>,...]` (las monturas criando, sin `\|` entre ellas) | `gIF0` | `World.java:1955-1980`; `SocketManager.java:2350` | `gIF0` capturado; entradas del Java, sin captura |
| `gIH` | `gIH+` y, por casa del gremio con derechos > 0, `<idCasa>;<seudónimoDueño>;<x>,<y>;0;<derechosCasa>` (casas separadas por `\|`; la primera sin `\|` previo) | `gIH+` | `HouseManager.java:195-229`; `SocketManager.java:2187` | `gIH+` capturado; entradas del Java, sin captura |
| `gITM` | `gITM+<recaudadoresActuales>;<máx>;<coste = 1000+10*nivel>` y, por cada recaudador, `\|<id>;<N1 36>,<N2 36>,<colocador>,<fechaColocación>,<últimoRecolector>,<fechaÚltimaRecolección = -1>,<próximaRecolección = fecha+600000*nivel>;<mapa36>,<x>,<y>;<estado 0/1/2>;<timerActual>;<timerInicial 45000>;<plazasMáx>;` (si está en combate: timerActual = 45000 - transcurrido; si no `0;45000;7;`). Sin gremio: `+0;0;0` | `gITM+0;0;1010` | `Collector.java:131-262`; `SocketManager.java:2355`; `GameClient.java:8044-8050` | sin recaudadores capturado; recaudador del Java, sin captura |
| `gITp` | `gITp+<idRecaudador>` y, por cada atacante del equipo 1, `\|<idJugador36>;<nombre>;<nivel>;0;`. Se manda con `gIT` mientras haya un recaudador en combate | (no hay) | `Collector.java:266-296`; `SocketManager.java:2361` | del Java, sin captura |
| `gITP` | `gITP+<idRecaudador>` y, por cada defensor, `\|<idJugador36>;<nombre>;<gfx>;<nivel>;<color1 36>;<color2 36>;<color3 36>;`. **`gITP-<idRecaudador>\|<idJugador36>`** al dejar la defensa | (no hay) | `Collector.java:272-310`; `Fight.java:1328`; `GameClient.java:8311`; `SocketManager.java:2367` | del Java, sin captura |
| `gJ` + sufijo, al invitador | `gJR<nombreInvitado>` invitación enviada; `gJEu` el invitado no existe, no está conectado, eres tú o no tienes gremio; `gJEo` invitado ocupado; `gJEa` el invitado ya tiene gremio; `gJEd` no tienes derecho de invitar; `gJEc` el invitado rechazó; `gJKa<nombre>` el invitado aceptó | `gJRDctres`, `gJEu`, `gJEa`, `gJEd`, `gJEc`, `gJKaDcdos` | `SocketManager.java:2205`; `GameClient.java:8060-8128` (`Eu` :8065-8069, `Eo` :8073, `Ea` :8077, `Ed` :8081, `R` :8093, `Ec` :8104, `Ka` :8122) | todas capturadas salvo `gJEo` (del Java, sin captura) |
| `gJ` + sufijo, al invitado | `gJr<idInvitador>\|<nombreInvitador>\|<nombreGremio>` invitación recibida (el `<id>` va en **decimal**, y es el que se manda en `gJK`/`gJE`); `gJKj` te has unido (va después de `gS`) | `gJr38\|Dcuno\|Pippoptest`, `gJKj` | `GameClient.java:8095, 8124` | capturado |
| `gK` + sufijo | `gKK<nombreExpulsor>\|<nombreExpulsado>` al que expulsa (y, cuando uno se va, `gKK<yo>\|<yo>`); `gKK<nombreExpulsor>` al expulsado; `gKEa` el objetivo no es de tu gremio o no hay gremio; `gKEd` sin derecho de expulsar. Al líder que intenta irse con otros miembros solo le llega un `cs` («¡Debes poner otro líder para poder abandonar el gremio!»). Expulsar al líder o a un nombre inexistente: **sin respuesta** | `gKKDcuno\|Dcdos`, `gKKDcuno`, `gKKDctres\|Dctres`, `gKEd` | `SocketManager.java:2216`; `GameClient.java:8130-8201` (`Ea` :8159, :8224, :8231; `Ed` :8165; `K` :8178, :8181, :8199) | `K` y `Ed` capturados; `Ea` y el `cs` del líder, del Java, sin captura |
| `gT` | notificaciones de recaudadores al gremio: `gT<S\|R><N1 36>,<N2 36>\|<mapa>\|<x>\|<y>\|<nombre>` (colocado o retirado; otras letras para ataque y defensa). Ver `GameClient.java:7872, 7986` | (no hay) | `SocketManager.java:2398` | del Java, sin captura |

Notas útiles para T5:

- Entrar con un gremio: tras el `AS`/`ASK` el servidor manda `gS` (`Player.java:2447`).
- Las mejoras `gB*` con capital 0 no contestan (`gBp` capturado sin respuesta). Con capital > 0 contestan un `gIB` completo.
- El `gP` correcto contesta `gS` al que lo manda y al afectado (`GameClient.java:8275-8278`). Si el que lo envía no tiene derecho,
  el Kotlin manda un mensaje («No tienes los derechos necesarios para realizar esta acción»).
- `gE` reenvía `gIG` a todos los miembros conectados y, si es anuncio (`I`), también `gII` (`GameClient.java:8020-8022`).
- Cuando alguien se une (`gJK`) no se refresca la lista a los demás; el invitador solo recibe `gJKa<nombre>`.

## Dudas abiertas

- `PIEf`, `gIF`/`gIH`/`gITM`/`gITp`/`gITP` con datos, `gJEo`, `gCEae`: sin captura (arriba). Para tenerlas haría falta insertar
  por SQL un cercado, una casa y un recaudador del gremio de test y XP de gremio; cambia datos del servidor local, así que
  queda a decisión del usuario.
- `Im0143`: ver `docs/server-issues.md`. T3 lo implementa por el Java.
- `pnpm check`: biome, `tsc`, tokens, `dependency-cruiser` y `knip` en verde; Vitest 2116 pasan y 1 (`LoginScreen: disables submit under 3 chars`) agotó 5 s por la carga de la máquina y pasa suelto (5 de 5). `pnpm check` reescribió `golden.test.ts.snap` (15 snapshots nuevos): se descartó con `git checkout`; lo regenera quien implemente los parsers.
