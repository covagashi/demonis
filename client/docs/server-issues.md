# Posibles bugs del servidor Demonis

El cliente se adapta al servidor tal cual; el Java de `../Demonis` no se toca sin permiso del
usuario. Los comportamientos sospechosos encontrados durante el desarrollo se documentan aquí
con `archivo:línea` del Java y la captura que lo evidencia.

## AR3K se pisa con AR6bk al entrar (sprint 11)

`Player.OnJoinGame` manda `AR3K` si el gfx del personaje no es el de su clase
(`02-game/src/client/Player.java:2390-2391`) y, unas líneas después y siempre,
`SocketManager.GAME_SEND_RESTRICTIONS` = `AR6bk` (`Player.java:2427`,
`common/SocketManager.java:299-303`). Como el cliente se queda con el último `AR`, un personaje
transformado entra con `restrictions = 0x2000` y el cliente lo trata como libre de moverse en
8 direcciones, al revés de lo que busca el `AR3K`. `setGfxId` (`Player.java:1754-1760`) sí
manda `AR3K` o `AR6bK` según el gfx, así que el caso sigue la regla en cuanto se cambia de forma
en el mundo. No bloquea nada: el servidor valida el camino igualmente.

## mapData con celdas de más (sprint 11)

Mapa 7787 (8x12: 173 celdas esperadas, 180 en el `mapData`) y mapa 1 (15x17: 479 esperadas,
2970). `CryptManager.decompileMapData` (`common/CryptManager.java:78-118`) crea un `GameCase`
por cada 10 caracteres sin comprobar `w` ni `h`. En el 7787 las 7 celdas sobrantes son la fila
impar bajo la última fila par. El cliente marca el mapa como `irregular` y conserva todas.

Además, el servidor exige nivel 6 para `:` y `?` (`02-game/src/common/SocketManager.java:1313`, igual en el
Kotlin, `SocketManager.kt:1336`) y solo entrega `^` a jugadores de Incarnam (área 45).
## mapData que se queda cifrado en el servidor (sprint 11, revisión final)

Si `CryptManager.decryptMapData` lanza (clave inválida o `%` mal formado para
`URLDecoder.decode(..., UTF-8)`, `common/CryptManager.java:197-216`), `GameMap` captura la
excepción y guarda el hexadecimal cifrado como `mapData` (`area/map/GameMap.java:150-160`).
`decompileMapData` (`CryptManager.java:78-118`) lo trocea igual en bloques de 10 caracteres, así
que el servidor valida los caminos de ese mapa contra el doble de celdas basura. El cliente
descifra con la clave del `GDM` corto y ve la rejilla real (decisión 11-6 de
`docs/decisions.md`), pero el servidor puede cortar o anular caminos válidos. Con los 7 mapas de
los fixtures no ocurre.

## `AlEf` se pierde al expulsar con `close(true)` (sprint S00 del servidor)

Con contraseña incorrecta el login hace `client.send("AlEf"); client.kick();`
(`01-login/src/org/starloco/locos/login/packet/PacketHandler.java:137-145` y el `Password` del
Kotlin, `server/login/src/org/starloco/locos/login/packet/Password.kt:14-15`), y `kick()` es
`ioSession.close(true)` (`LoginClient.java:51-55`): MINA descarta la escritura pendiente y el
cliente ve el socket cerrado sin `AlEf`. Observado contra el servidor Kotlin (MINA 2.2.8) en
los e2e `wrong password ends with AlEf` de los sprints 03 y 04; el original usa MINA 2.0.7 y
puede comportarse distinto por tiempos. Lo corrige la auditoría S02 del servidor
(`closeOnFlush()`); el cliente no cambia.


## Textos de los comandos MJ en español en el game Kotlin (cierre de los e2e, 17-oct-2026)

El Java contesta a los comandos MJ en francés (`02-game/src/command/CommandAdmin.java:256-271`,
`KICKFIGHT`: "Le personnage n'a pas ete trouve ou il n'est pas en combat."). El game Kotlin
trae unos cien de esos textos traducidos al español desde el primer commit del monorepo
(`server/game/src/command/CommandAdmin.kt:336-350`: "El personaje no ha sido encontrado o no
está en combate."; también `RES`, `ENERGIE` y `LIFE`), y otros siguen en francés (`TP`, "a ete
teleporte"). No es protocolo, pero `resetCharacter` del bot los reconocía solo en francés y
los e2e de los sprints 04 y 11 fallaban. El bot acepta ahora los dos idiomas
(`tools/bot/src/flows/resetCharacter.ts`).

## `GDM` corto con clave vacía (cierre de los e2e, 17-oct-2026)

`GAME_SEND_MAPDATA` concatena `maps.key` tal cual (`02-game/src/common/SocketManager.java:331-335`)
y en la BD 1.8.102 hay 2.677 de 11.911 mapas con clave vacía (sin cifrar; por ejemplo el 21000).
El parser del cliente exigía clave no vacía y la sesión se quedaba en `entering`. El parser la
acepta y `decryptMapData` ya devolvía el dato tal cual con clave vacía.

## `cMK` general sin datos de objetos (sprint 16, T1, 21-oct-2026)

En el canal `*`, `tchat` lee el mensaje con `packet.split("\\|", 3)[1]` y reenvía solo ese campo
(`02-game/src/game/GameClient.java:2289`; el comentario del propio código dice que se evita pasar el
delimitador al intérprete de comandos), así que `datosObjetos` se pierde: el receptor ve `°0` sin nada
que lo resuelva. Captura: `fixtures/golden/chat/items-general.jsonl` (`BM*|vendo °0|2411!...` sale,
`cMK|38|Dcuno|vendo °0` llega). El privado (`GameClient.java:2490-2526`) y los canales `^`, `:`, `?`
que usan `split("\\|", 2)` sí los reenvían (`chat/items.jsonl`). El sprint 16 (T6) esperaba que el general los reenviase
(`02-game` los reenvía en los demás canales). Posible arreglo en el servidor: `split("\\|", 2)` y pasar `packet.split` solo a
`CommandPlayer.analyse`. El cliente ya envía los datos; no se toca el servidor sin permiso.

Además, el servidor exige nivel 6 para `:` y `?` (`02-game/src/common/SocketManager.java:1313`, igual en el
Kotlin, `SocketManager.kt:1336`) y solo entrega `^` a jugadores de Incarnam (área 45).

## `eU1` no levanta al personaje sentado (sprint 16, revisión final, 22-oct-2026)

`useEmote` (`02-game/src/game/GameClient.java:6099`) escribe `if (emote != 1 || emote != 19 && this.player.isSitted()) setSitted(false)`: con `emote == 1` y el personaje sentado la condición es verdadera, así que lo levanta (`ILS500`) y la línea 6106 (`setSitted(!isSitted())`) lo vuelve a sentar (`ILS250`). Un segundo `eU1` no levanta; de pie se vuelve moviéndose (`GameClient.java:6694`, `GA001` → `ILS500`). Captura: `fixtures/golden/hud/sit.jsonl` (sentar y mover). El cliente (sprint 23, emotes) debe levantar al personaje moviéndolo. Posible arreglo en el servidor: `&&` en lugar de `||`. No se toca el servidor sin permiso.

## PM al cortar por placaje (sprint 17, T4, 22-oct-2026)

Cuando el camino de un luchador se corta, `PathFinding.isValidPath` devuelve los pasos con signo negativo:
`return -Steps` si `ValidSinglePath` contesta `stop` (`02-game/src/common/PathFinding.java:60-64`; `-Steps - 10000`
para `stoptp`, :69-73). El corte al empezar un tramo con enemigos o trampas devuelve `Steps` positivo (:42-55).
`Fight.onFighterDeplace` solo rechaza `nStep > curPm || nStep == -1000` (`02-game/src/fight/Fight.java:3715`), así
que un valor negativo pasa, y a continuación hace `setCurFighterPm(getCurFighterPm() - nStep)` y
`curFighterUsedPm += nStep` (`Fight.java:3729-3730`): con `nStep < 0` **suma** PM en el servidor. El signo se
normaliza después (`if (nStep < 0) nStep = nStep * (-1)`, `Fight.java:3800-3802`) solo para el
`GA;129;<id>;<id>,-<n>` que se difunde, de modo que el paquete anuncia un gasto de `n` PM mientras el servidor
los acredita. Leído en el código, sin comprobar contra el servidor en marcha (no se usó el Docker). El cliente
no lo corrige: muestra lo que digan `GA;129` y `GTM`. Posible arreglo en el servidor: usar `Math.abs(nStep)` en
`Fight.java:3729-3730`. No se toca el servidor sin permiso.
