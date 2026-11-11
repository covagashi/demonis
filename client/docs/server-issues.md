# Posibles bugs del servidor Demonis

El cliente se adapta al servidor tal cual; el Java de `../Demonis` no se toca sin permiso del
usuario. Los comportamientos sospechosos encontrados durante el desarrollo se documentan aquí
con `archivo:línea` del Java y la captura que lo evidencia.

## AR3K se pisa con AR6bk al entrar (sprint 11)

`Player.OnJoinGame` manda `AR3K` si el gfx del personaje no es el de su clase
(`02-game/src/client/Player.java:2390-2391`) y, unas líneas después y siempre,
`SocketManager.GAME_SEND_RESTRICTIONS` = `AR6bk` (`Player.java:2428`,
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
excepción y guarda el hexadecimal cifrado como `mapData` (`area/map/GameMap.java:153-163`).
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

**Resuelto en el sprint 46 (T4, 5-nov-2026):** todos los textos de `CommandAdmin.kt` que llegan al MJ
están en español («ha sido teletransportado»); el bot sigue aceptando las dos formas.

## `GDM` corto con clave vacía (cierre de los e2e, 17-oct-2026)

`GAME_SEND_MAPDATA` concatena `maps.key` tal cual (`02-game/src/common/SocketManager.java:331-335`)
y en la BD 1.8.102 hay 2.677 de 11.911 mapas con clave vacía (sin cifrar; por ejemplo el 21000).
El parser del cliente exigía clave no vacía y la sesión se quedaba en `entering`. El parser la
acepta y `decryptMapData` ya devolvía el dato tal cual con clave vacía.

## `cMK` general sin datos de objetos (sprint 16, T1, 21-oct-2026)

En el canal `*`, `tchat` lee el mensaje con `packet.split("\\|", 3)[1]` y reenvía solo ese campo
(`02-game/src/game/GameClient.java:2303`; el comentario del propio código dice que se evita pasar el
delimitador al intérprete de comandos), así que `datosObjetos` se pierde: el receptor ve `°0` sin nada
que lo resuelva. Captura: `fixtures/golden/chat/items-general.jsonl` (`BM*|vendo °0|2411!...` sale,
`cMK|38|Dcuno|vendo °0` llega). El privado (`GameClient.java:2504-2540`) y los canales `^`, `:`, `?`
que usan `split("\\|", 2)` sí los reenvían (`chat/items.jsonl`). El sprint 16 (T6) esperaba que el general los reenviase
(`02-game` los reenvía en los demás canales). Posible arreglo en el servidor: `split("\\|", 2)` y pasar `packet.split` solo a
`CommandPlayer.analyse`. El cliente ya envía los datos; no se toca el servidor sin permiso.

Además, el servidor exige nivel 6 para `:` y `?` (`02-game/src/common/SocketManager.java:1313`, igual en el
Kotlin, `SocketManager.kt:1336`) y solo entrega `^` a jugadores de Incarnam (área 45).

## `eU1` no levanta al personaje sentado (sprint 16, revisión final, 22-oct-2026)

`useEmote` (`02-game/src/game/GameClient.java:6116`) escribe `if (emote != 1 || emote != 19 && this.player.isSitted()) setSitted(false)`: con `emote == 1` y el personaje sentado la condición es verdadera, así que lo levanta (`ILS500`) y la línea 6106 (`setSitted(!isSitted())`) lo vuelve a sentar (`ILS250`). Un segundo `eU1` no levanta; de pie se vuelve moviéndose (`GameClient.java:6711`, `GA001` → `ILS500`). Captura: `fixtures/golden/hud/sit.jsonl` (sentar y mover). El cliente (sprint 23, emotes) debe levantar al personaje moviéndolo. Posible arreglo en el servidor: `&&` en lugar de `||`. No se toca el servidor sin permiso.

## PM al cortar por placaje (sprint 17, T4, 22-oct-2026)

Cuando el camino de un luchador se corta, `PathFinding.isValidPath` devuelve los pasos con signo negativo:
`return -Steps` si `ValidSinglePath` contesta `stop` (`02-game/src/common/PathFinding.java:60-64`; `-Steps - 10000`
para `stoptp`, :69-73). El corte al empezar un tramo con enemigos o trampas devuelve `Steps` positivo (:42-55).
`Fight.onFighterDeplace` solo rechaza `nStep > curPm || nStep == -1000` (`02-game/src/fight/Fight.java:3724`), así
que un valor negativo pasa, y a continuación hace `setCurFighterPm(getCurFighterPm() - nStep)` y
`curFighterUsedPm += nStep` (`Fight.java:3738-3739`): con `nStep < 0` **suma** PM en el servidor. El signo se
normaliza después (`if (nStep < 0) nStep = nStep * (-1)`, `Fight.java:3809-3811`) solo para el
`GA;129;<id>;<id>,-<n>` que se difunde, de modo que el paquete anuncia un gasto de `n` PM mientras el servidor
los acredita. **Confirmado en vivo (T7, 22-oct-2026, `sprint17-fight.e2e.ts`):** el corte lo causa el `stop:` de
`ValidSinglePath` cuando una celda intermedia de un tramo recto queda junto a un enemigo
(`PathFinding.java:~565`, `getEnemyFighterArround`), no el tiro de placaje. Con 3 PM, un `GA001` de 3 celdas hacia
un monstruo se cortó tras 2 pasos (`GA0;1;38;aaOdbe`, `GA;129;38;38,-2`); el cliente quedó con 1 PM. Un segundo
`GA001` enviado en crudo desde esa celda dio un placaje fallido (`GA1;104;38;;`) con `GA1;129;38;38,-5`: el servidor
perdió 5 PM, es decir 3 + 2 acreditados por el corte, y no 1 (el placaje fallido quita todos los PM que el
servidor cree tener). El cliente
no lo corrige: muestra lo que digan `GA;129` y `GTM`. Posible arreglo en el servidor: usar `Math.abs(nStep)` en
`Fight.java:3738-3739`. No se toca el servidor sin permiso.

## Un duelo expulsa a los dos jugadores (sprint 17, T7, 22-oct-2026) [ARREGLADO]

**Arreglado el 22-oct-2026 con permiso del usuario** (commit `server:` del mismo día): era un fallo de la conversión a
Kotlin, no de upstream. `getMobGroup()` vuelve a ser nulable como en el Java (`Fight.java:1184-1186`); las
llamadas de peleas contra monstruos llevan `!!` (equivale al NPE del Java ahí) y las de Frigost reciben el nulo.
Había un segundo NPE con la misma causa al cerrar el duelo (`getGE`, `FightRewards.kt:221`). El e2e del duelo pasa.

Con el Docker de pruebas (`game/frigost-quests/enabled` presente), aceptar un duelo (`GA901`) lanza una
`NullPointerException` y el servidor desconecta a los dos jugadores:

```
fight.Fight.getMobGroup(Fight.kt:1228)               return mobGroup!!
fight.Fight.getFrigostEncounterId(Fight.kt:1225)
feature.frigost.quests.FrigostQuestRuntime$Companion.combatEntered(FrigostQuestRuntime.kt:312)
client.Player.setFight(Player.kt:1208)
fight.Fight.<init>(Fight.kt:342)
area.map.GameMap.newFight(GameMap.kt:825)
game.handler.GamePackets.gameAcceptDuel(GamePackets.kt:692)
```

`combatEntered` cae en su `catch` y hace `p.getGameClient().kick()` (`FrigostQuestRuntime.kt:312`). El Java original
devuelve `mobGroup` sin comprobar (`02-game/src/fight/Fight.java:1184-1185`) y `QuestCombats.identity` acepta `null`
(`QuestCombats.kt:24`: devuelve 0), así que en un duelo, sin grupo de monstruos, el identificador es 0. La
conversión a Kotlin (`getMobGroup(): Monster.MobGroup`, `mobGroup!!`) rompe esa ruta. Los combates PvM no fallan
porque ya tienen `mobGroup`. Reproducción: `dctest1` reta a `dctest2` en el mapa 10000 y `dctest2` acepta: el
servidor responde `GJK2|1|1|0|0|0` y cierra las dos conexiones; el combate queda abierto sin jugadores (al
reconectar, `GJK3|0|0|0|0|0` devuelve al luchador a una pelea ya empezada por `verifIfAllReady` desde la
desconexión). Posible arreglo en el servidor: `getFrigostEncounterId()` con `mobGroup` nulable
(`QuestCombats.identity(this.mobGroup)`). No se toca el servidor sin permiso. Bloquea el e2e
`sprint17: duel placement turns spell and leave` y la grabación de `fight-duel.jsonl`.

## NPE intermitente al aceptar un duelo (sprint 18, T7, 22-oct-2026)

En el e2e de la pelea en la app (`apps/web/e2e/sprint18-fight.spec.ts`), aceptar el duelo (`GA901`) falló 3 de
8 veces con una `NullPointerException` en el constructor del duelo, llamado desde `GamePackets.gameAcceptDuel`
(`GamePackets.kt:692`, `GameMap.newFight`). La línea del Kotlin es `Fight.kt:338`:

```
getInit0().getPlayer()!!.getCurCell()!!.removePlayer(getInit0().getPlayer())
```

que convierte `02-game/src/fight/Fight.java:314-317`:

```java
this.getInit0().setCell(this.getRandomCell(this.start0));
this.getInit1().setCell(this.getRandomCell(this.start1));
this.getInit0().getPlayer().getCurCell().removePlayer(this.getInit0().getPlayer());
this.getInit1().getPlayer().getCurCell().removePlayer(this.getInit1().getPlayer());
```

Las dos llamadas trabajan sobre celdas que pueden ser nulas: `getRandomCell` devuelve `null` si la lista de celdas
de salida está vacía o si tras 80 intentos no encuentra una libre (`Fight.java:4143-4158`), y `getCurCell()` del
jugador puede ser nula (en el Java la llamada encadenada lanza el mismo NPE; el `!!` del Kotlin solo lo hace
explícito). Con una celda de salida nula, el `getCell().addFighter(...)` siguiente (`Fight.java:318-319`) también
fallaría. No se ha aislado cuál de las dos es nula en las ejecuciones fallidas; el resto de veces el duelo arranca
bien. El cliente no puede hacer nada salvo repetir el reto. No se toca el servidor sin permiso; cuando se
aborde, valorar comprobar las dos celdas y cancelar el duelo con un aviso en lugar de lanzar.

## ~~`gTJ`/`gTV` nunca encuentran el recaudador; `gITP-` lleva el id equivocado~~ RESUELTO (10-nov-2026, sprint 49)

`joinOrLeaveTaxCollector` (`Demonis/02-game/src/game/GameClient.java:8306-8340`) convierte el id a base 36 y lo vuelve
a leer en decimal: `Integer.parseInt(Integer.toString(-50, 36))` lanza con cualquier id de -10 hacia abajo, y los ids de
recaudador empiezan en -50 (`CollectorData.getId`). Además, al dejar la defensa manda `gITP-<id>|<jugador>` con el id de
cada miembro que lo recibe (`:8330-8331`, la variable de la lambda tapa a `this.player`). Arreglado en
`server/game/src/game/handler/GuildPackets.kt`: el id se lee en decimal (sin el `|<defensor>` que añade el Flash) y el
`gITP-` lleva el id de quien se va. Probado con `record-sprint49.ts collector`: `gTJ-10000` da `gITP+`, `gTV-10000` da
`gITP--10000|12` (Dcuno) y el defensor entra en la pelea al acabar la colocación (`fixtures/golden/guild/collector-defense.jsonl`).

## ~~`gITp+` sin atacantes; sin `gAS` cuando el atacante abandona~~ RESUELTO (10-nov-2026)

El combate contra el recaudador avisa al gremio desde su constructor (`Demonis/02-game/src/fight/Fight.java`, constructor
con `Collector`), antes de que `GameMap.startFightVersusPercepteur` lo meta en la lista de combates del mapa, así que
`Collector.parseAttaqueToGuild` no lo encontraba y `gITp+<id>` salía sin atacantes (el equipo, `getFighters(1)` = equipo 0,
era el correcto). Arreglado en `server/game/src/entity/Collector.kt` (`parseAttaque` y `parseAttaqueToGuild` aceptan el
combate en curso) y `fight/Fight.kt` (lo pasa el constructor). Si el atacante se iba en la colocación, la rama de
abandono de `FightEnd.kt` solo mandaba el texto «Tu recaudador gana la victoria» y no vaciaba la defensa; ahora manda
`gAS` como al ganar (`GAME_SEND_PERCO_INFOS_PACKET` con la `S`) y llama a `clearDefenseFight`. Probado con
`record-sprint49.ts boosts collector`: `gITp+-10000|13;Dcdos;30;0;` y, tras el `GQ` de Dcdos, `gAS2o,z|-1|-1|2`
(`fixtures/golden/guild/collector-defense.jsonl`, regrabado).


## ~~La ruleta del bouftou (respuesta 1273) contesta «Sin dev»~~ RESUELTO (11-nov-2026, sprint 52)

La acción 36 (`Demonis/02-game/src/other/Action.java:1249-1294`) cobra un minijuego de la tabla `tutoriel` y sale con
«Pas dev» si no tiene acción de inicio (`:1265-1268`). La única respuesta que la usa, la 1273 del PNJ 408 del mapa 3336,
paga la ruleta (`tutoriel` 30, o la 31 una vez de cada 200), que no tiene acción de inicio ni premios en la base, así que
nunca se jugaba aunque su guion está en el retrocliente (`data/tutorials/30_7001010000.swf`). Además, al recibir `TV1`
el premio vacío lanzaba una excepción (`game/GameClient.java:10210-10241`, `getReward().get(0).apply` sobre `null`).
Arreglado en `server/game/src/other/Action.kt` (la acción de inicio es opcional) y
`server/game/src/game/handler/TrollFairPackets.kt` (premio ausente o vacío: nada). Probado con `record-sprint52.ts`:
`DR1646|1273` da `Im046;100` y `TC30|7001010000`; el cliente contesta `TV0|213|7` al acabar el guion o al abandonarlo, y
el personaje vuelve a hablar con el PNJ (`DQ`; durante el minijuego, `ERES`) y a andar
(`fixtures/golden/tutorial/roulette.jsonl`).

## ~~Dos `case` del Java que caían al siguiente se convirtieron sin caída~~ RESUELTO (11-nov-2026, sprint 53, T4)

Auditoría de todos los `switch` clásicos del Java del game y del login (551 `switch`, script
`server/tools/fallthrough/fallthrough.py`): ocho `case` con cuerpo que cae al siguiente, uno falso positivo y seis ya
bien convertidos. Los dos que quedaban mal, ambos sin efecto visible hoy:

1. **`GA34` (cartel de misiones) no cae en `GA300`.** El `case 34` no tiene `break` (`Demonis/02-game/src/game/GameClient.java:6548-6551`)
   y sigue con `gameTryCastSpell(packet)` del `case 300`. Con `GA34<misión>` el paquete no lleva `;`, así que
   `gameTryCastSpell` sale en la primera comprobación y no se nota. Arreglado en `server/game/src/game/handler/GamePackets.kt`
   (rama `34`).
2. **`JobAction.setNewPuit` no encadena `"over"` -> `"exo"` -> `"normal"`.** Los `case "over"` y `"exo"` no tienen `break`
   (`Demonis/02-game/src/job/JobAction.java:1915` y `:1929`), de modo que con `"over"` el pozo se descuenta dos veces y con
   `"exo"` una (el cuerpo de `"normal"`). El Kotlin los trataba como excluyentes. La función no la llama nadie (el Java
   la marca «FONCTION PAS UTILISE»), así que no cambia nada en juego. Arreglado en `server/game/src/job/JobAction.kt`
   (el cuerpo de `"normal"` se factoriza y se ejecuta también tras `"over"` y `"exo"`).

Ya replicaban la caída el `case 9052` de `ConditionParser.haveNPC` (`common/ConditionParser.kt`), el `case 265` de
`Function.java:4903` (`fight/ia/util/Function.kt`, queda en `-1000`), el `case 'E'` de `GameClient.java:1795`
(`game/handler/AccountPackets.kt`, un `Af` tras cada `AE`) y el `case 26` de `Constant.tpCim` (`kernel/Constant.kt`).

## ~~Ramas `when` del Kotlin que juntaban etiquetas que en el Java no compartían cuerpo~~ RESUELTO (11-nov-2026, sprint 53, T4, segunda pasada)

La primera pasada solo buscaba caídas. Esta busca el otro error de conversión: etiquetas que el Kotlin junta (`a, b ->`)
cuando en el Java el primer `case` tenía su propio `break` (o al revés, `case` apilados que el Kotlin separa). Script
`server/tools/fallthrough/etiquetas.py` (`cd server && python3 -I tools/fallthrough/etiquetas.py game/src login/src --
../Demonis/02-game/src ../Demonis/01-login`): 310 ramas Kotlin con varias etiquetas (números, cadenas, caracteres y
constantes, también en varias líneas) y 340 grupos de `case` apilados del Java. Cada rama se busca en los métodos Java del
mismo nombre y, si el método cambió, en los `switch` del fichero Java del mismo nombre; el inverso mira los grupos Java
con varias etiquetas contra las ramas Kotlin del mismo método. Se revisó a mano cada diferencia: 8 errores reales (más el
de `changeClasse`, ya arreglado antes), el resto falsos positivos (código solo Kotlin como `RegisterHttp.statusOf`, o
`default` apilado sin cuerpo propio como `Formulas.getWeightByStat` y `RoublardBombManager.bombVisualForSpell`).

| Kotlin | Java | Error | Efecto |
| --- | --- | --- | --- |
| `client/PlayerLook.kt` `changeClasse` | `Player.java:7676-7680` (`case 1: break; case 2: point = 1;`) | `1, 2 -> point = 1` | el hechizo de nivel 1 devolvía un punto al cambiar de clase (ya arreglado) |
| `game/GameClient.kt` `'I', 'H'` | `GameClient.java:310-311` (`case 'I': break;`) | `'I'` ejecutaba el cambio de personaje | un paquete `IS...` expulsaba al cliente como `HS` |
| `game/handler/BasicsPackets.kt` `'R', 'W'` | `GameClient.java:2222-2223` (`case 'R': break;`) | `'R'` hacía whois | un paquete `R...` lanzaba `whoIs` |
| `game/world/World.kt` `getPotentialBlackItem` (`0, 1`) | `World.java:3244-3245` | `case 0` no hace nada y el 1 suma 5 | con dificultad 0 el rango de nivel crecía 5 de más (0 debía quedar en 0) |
| `World.kt` `getPotentialMount` | `World.java:3268-3269` | igual, `boostdiff` inicial 1 | con dificultad 0 el multiplicador de la probabilidad era 5 en vez de 1 |
| `World.kt` `getPotentialRuneReini` | `World.java:3311-3312` | igual | igual |
| `area/map/labyrinth/PigDragon.kt` `close` (rama `262`) | `PigDragon.java:83-94` | el mapa `9393` estaba escrito `9373` | el `9373` («bas», `:97`) cerraba la casilla 248 y el `9393` no cerraba nada |
| `object/ObjectTemplate.kt` (cuatro `createNewItem...`: `:498`, `:567`, `:644`, `:1106`) | `ObjectTemplate.java:497`, `:572`, `:654`, `:1127` (`case 8` con el cuerpo de 1 a 7) | faltaba el tipo 8 | los objetos de tipo 8 no copiaban su resistencia (`Stat`) al crearse |
| `command/CommandAdmin.kt` `command2` (`90, 89, 88, ... 36`) | `CommandAdmin.java:6494-6509` (apilados con `default`) | rama vacía | esos comandos no contestaban; ahora dicen «Comando inútil» como el `default` |

Cada arreglo lleva un comentario con el `archivo:línea` del Java. Los dos de `World` y `PigDragon` además estaban
duplicando etiquetas (`9373` dos veces en el mismo `when`, que Kotlin acepta sin avisar).

## Notas del sprint 53 sobre `GM|GM|` y `AC` (sin cambios en el servidor)

1. **`GM|GM|+...` al poner un recaudador.** `SocketManager.java:2118-2123` antepone `GM|` a `Collector.parseGM`, que ya
   empieza por `GM|` (`entity/Collector.java:73-75`). Es comportamiento del Java original, copiado igual en el Kotlin; el
   cliente lo acepta (sprint 53).
2. **`AC` solo sale de `wL<clase>`.** El cambio de clase con puntos de la tienda (`GameClient.java:740-752`) es el único
   origen de `AC` (`Player.java:7703`, `GAME_SEND_AC_CHANGE_CLASSE`). El loader 1.43.7 no manda `w*`, así que `AC` no
   llega en el juego normal. Una prueba del bot del sprint 53 mandó `wL` sin recibir respuesta: no es un error de
   conversión. `PanelPackets.kt:112-160` hace lo mismo que `GameClient.java:706-751`: sale en silencio si `isDispo`
   falla, y con una cuenta sin puntos suficientes (`prix.prix-changement-classe = 1000` en `docker/game.config.properties`,
   `mode.azuriom=false`, puntos en `Account.oldpoints`) solo manda un mensaje de chat «Te faltan <b>N</b>PB...» y vuelve.
   Además `changeClasse` (`PlayerLook.kt`) rechaza la misma clase y las clases no jugables con un mensaje. Para ver `AC`
   hay que dar al bot al menos 1000 `oldpoints` y pedir una clase jugable distinta de la suya.

## ~~`OM` de equipar y desequipar no hace nada: bloque convertido en lambda sin invocar~~ RESUELTO (23-oct-2026, con permiso del usuario)

Arreglado en `server/game/src/game/GameClient.kt:1505` con `run { }` (el bloque anónimo de `GameClient.java:9077`); `server/tools/audit/lambda-blocks.py` vigila ahora los bloques sueltos (era el único del servidor). E2E `sprint21 equip ring round trip` en verde. Texto original:

El servidor Kotlin ignora `OM<guid>|<posición>` para equipar, desequipar o mover un objeto: no cambia la posición, no
contesta `OM<guid>|<posición>` y solo manda lo que va después (`Ow`, `As`, `ZPR`, `OS-<panoplia>`; `Oa` y `OT` al
desequipar un arma). Se reprodujo con Dcuno a nivel 100 (`LEVEL 100`, descarta el nivel como causa) con el anillo Gelano
(2469, posición 2) y el Amuleto en Crabe (610, posición 0), sin condiciones: `fixtures/golden/item/equip-ring.jsonl`. El
objeto sigue en la mochila (`OS-6` indica 0 piezas de la panoplia 6 puestas).

Causa: en `server/game/src/game/GameClient.kt:1505-1561` (`movementObject`) el bloque que reubica el objeto y manda
`GAME_SEND_OBJET_MOVE_PACKET` es un bloque suelto `{ ... }` tras el `if (exObj != null) { ... }` anterior. En Java un
bloque suelto se ejecuta (`Demonis/02-game/src/game/GameClient.java:9079-9141`, 1.8.102, con el comentario «Le remplacement
doit terminer l'action demandee en equipant le nouvel objet», `:9057-9058`), pero en Kotlin `{ ... }` suelto es una lambda
literal que nunca se invoca, así que el código queda muerto. Las comprobaciones previas (posición válida, condiciones,
nivel, `hasEquipedExcept`) sí se ejecutan, por eso los avisos `Im119`/`OAEL` y los rechazos funcionan, y el final del método
(`refreshStats`, `GAME_SEND_STATS_PACKET`, `OS`) sí se ejecuta, lo que da la mezcla de paquetes vista. Arreglo: invocar el
bloque con `run { ... }` (o quitar las llaves). Equipar solo funciona por la rama de alimentar mascota, la de
alimentar Dragodinda y la de Obvijevan, que tienen su propio código fuera de ese bloque.

Efecto en el cliente: el e2e y el panel de inventario de los sprints 21 y siguientes no pueden equipar contra el servidor
hasta que se arregle. El golden `item/equip-ring.jsonl` documenta el comportamiento real (salida `OM…|2`, entrada sin
`OM`); la respuesta esperada por el Java, `OM<guid>|<posición>` seguido de `As`, `OS+` y `Ow`, se prueba con tests
sintéticos. No se ha tocado `server/`.

## Textos de `YHT` y `YHQ` en español y francés mezclados (sprint 20, T2)

El game Kotlin devuelve los `message` de `YHT` a medias: «Plan autorizado durante 30 segundos», «Grupo unido» y
«Mismo grupo requerido» en español, pero «Déjà sur la carte du maître», «Suivi actuel compatible» y «Personnage
indisponible» en francés (`server/game/src/feature/heroes/HeroTeamActions.kt`). No es un bug de protocolo, pero
`heroes/messages.ts` tiene que traducir las dos lenguas. Lista completa en `sprints/reports/sprint-20-t2.md`.

**Resuelto en el sprint 46 (T4, 5-nov-2026):** `HeroTeamActions.kt`, `HeroTeamProtocol.kt` y `HeroTeamJournal.kt`
mandan todos los `message` en español; `heroes/messages.ts` conserva las entradas francesas para servidores antiguos.

## `ER19`, `ER17` y `ER20` mandan `ECK` y después `ERE O` (sprint 22, T1; mismo comportamiento que el Java, no es fallo de conversión)

Al pedir la venta a un PNJ de recompra (`ER19|<npc>`, Rachet & B(l)ank), el servidor contesta `ECK2|<npc>` y a continuación
un `EREO` espurio (`fixtures/golden/exchange/npc-shop-rachet-sell.jsonl`). Causa: las ramas `19`, `17` y `20` de `request`
no hacen `return` tras abrir el intercambio y el código siguiente (`if (exchangeAction != null) { ERE 'O'; return }`) se
ejecuta ya con el intercambio puesto (Java 1.8.102 `Demonis/02-game/src/game/GameClient.java:5757-5760` (la comprobación) y `:5674-5684` (la rama 19); el
Kotlin lo conserva igual). El intercambio queda abierto y funciona (`EMO+`, `EK`, `EVa`), así que el cliente tiene que
ignorar un `ERE` que llegue con el intercambio ya abierto (`ECK` recibido antes). No se ha tocado `server/`.

## Precio de compra a PNJ: el servidor cobra `item_template.prix`, que no coincide con el `p` del lang (sprint 22, revisión final)

**Resuelta en el cliente (23-oct-2026, pregunta 5 del sprint 22, firmada por el usuario):** la tienda lee `prix` de `assets-out/data/item-prices.json` (etapa `pnpm pipeline item-prices`, generada del dump `Demonis/00-kit/db-1.43.7/demonis_game.sql`); compra a `prix`, venta a `floor(prix / 10)`, y una plantilla ausente cae al `p` del lang con «Precio sin confirmar». El servidor no se ha tocado; el texto siguiente es el hallazgo original.

`EB<plantilla>|<cantidad>` cobra `template.getPrice() * qua` (`Demonis/02-game/src/game/GameClient.java:3536`, columna
`prix` de `item_template`) y `ES` paga `prix / 10` por unidad (`client/Player.java:3380`). El `EL` de la tienda no trae ese
precio (solo `newPrice` si es > 0, que con `money = -1` no se cobra: `object/ObjectTemplate.java:952-955`), así que el cliente,
como el Flash, muestra el `p` de `items.I.u[id]` del lang. Comparado el 23-oct-2026 en el Docker de pruebas: de las 5765
plantillas que venden los PNJ (`npc_template.ventes`), 1272 tienen `prix` distinto del `p` del lang (por ejemplo 492
«Rodillo de panadero»: lang 10, servidor 100; 1575 «Gremialogema»: lang 1000, servidor 1; 8558 «Sombrero del Cunejo»: lang
1200, servidor 12000). Consecuencia: en esas plantillas la tienda enseña un precio que no es el cobrado y el botón «Comprar»
se habilita o deshabilita con ese precio (el servidor contesta `EBE` si faltan kamas). Arreglo posible en el servidor o en los
datos: igualar `prix` al lang, o que el cliente lea `prix` de los datos del servidor en el pipeline. Decidido: el cliente lee `prix`.
No se ha tocado `server/`.

## Amigos y enemigos: `iAK` lleva el nombre de login y los errores de enemigos salen como `FDEf` (sprint 23, T3)

`iAK` envía `pr.getAccount().getName()` (nombre de login de la cuenta) como primer campo
(`Demonis/02-game/src/common/SocketManager.java:2294`), mientras que `FL`, `FAK` e `iL` usan `getPseudo()`
(`client/Account.java:469-487,528-546`). Consecuencias: el nombre de login de otro jugador llega al cliente, y la clave
de la entrada recién añadida no coincide con la de `iL`; además `iD*<cuenta>` busca por seudónimo (`GameClient.java:8437-8490`).
Los errores de añadir y borrar enemigos salen como `FDEf` (`GameClient.java:8396-8490`) y el de enemigo repetido como `iAEA.`,
sin distinguirse de los de amigos. El cliente lo absorbe: al llegar `iAK` sustituye la entrada que ya tuviera el mismo
nombre de personaje, y la UI puede pedir `iL` (intención `refreshEnemies`) para recuperar la clave canónica. No se ha tocado `server/`.

## `Im0143` (amigo conectado) nunca llega: `Account.sendOnline` busca jugadores con ids de cuenta (sprint 23, T1)

`Account.sendOnline` recorre `this.friends`, que guarda **ids de cuenta** (`parseFriendListToDB`; `addFriend(int id)` recibe
`Account.getId()`), pero resuelve cada uno con `World.world.getPlayer(id)`, que busca por **id de personaje**
(`Demonis/02-game/src/client/Account.java:401-407`; el Kotlin lo conserva en `server/game/src/client/Account.kt:315-320`). El
aviso solo sale si el id de cuenta del amigo coincide por casualidad con el id de un personaje conectado que cumpla el resto de
condiciones. Comprobado el 23-oct-2026 con dos cuentas amigas en los dos sentidos y `FO+` activo (Dcdos cuenta 17, Dctres cuenta
18; los personajes son 39 y 40): al reconectar Dctres, Dcdos no recibe `Im0143` (`fixtures/golden/friends/online-notice.jsonl`).
El formato del aviso solo se conoce del Java (`SocketManager.java:1963-1969`): el cliente lo implementa igual, pero no se puede
probar contra el servidor local. No se ha tocado `server/`.

## Códigos de cofre de casa: no se pueden poner ni comprobar (sprint 24, T1)

Capturado el 23-oct-2026 (`fixtures/golden/house/trunk-code.jsonl`, Docker de pruebas):

1. **Poner código al cofre (skill 105) cambia el código de la casa.** La habilidad envía `KCK1|8` (`area/map/GameCase.java:1191-1197`,
   `Trunk.Lock`, `Trunk.java:172`), pero la respuesta `KK1|<código>` solo va a `Trunk.lock` si el jugador tiene la
   `ExchangeAction` `IN_TRUNK` (`GameClient.java:8516-8540`, `sendKey`, rama `'1'`). `startAction` sale al principio si hay
   cualquier `ExchangeAction` (`GameCase.java:917-918`), así que el skill 105 siempre llega sin ella y `sendKey` cae en
   `HouseManager.lockIt` (`HouseManager.java:185-193`), que guarda el código en la **casa**. Comprobado: tras
   `105` + `KK1|87654321`, Dcdos ya no entraba en la casa con `12345678` (`KKE`) y sí con `87654321`.
2. **Un no dueño no puede abrir un cofre aunque sepa el código.** `Trunk.enter` (`Trunk.java:176-190`) manda `KCK0|8` a quien no
   es dueño ni de la guilda con derecho, pero no deja ninguna `ExchangeAction`; el siguiente `KK0|<código>` solo llega a
   `Trunk.open` si existe `IN_TRUNK`, y a `House.open` si `getInHouse() != null`. Tras entrar por la puerta con el código,
   `House.open` ya ha llamado a `closeCode` y `inHouse` está en `null`, de modo que el servidor ignora el código sin
   responder (ni `KKE` ni `ECK5`). El teclado se cierra solo con `KV` del cliente. El cofre sin código tiene `key = "-"`
   (`Trunk.java`, `setKey("-")` en `GameCase.java:1165-1180`), y los MJ (`getGroupe().getId() > 0`) y el dueño de la casa lo abren sin código.

Consecuencia para el sprint 24: el teclado de cofre (`KCK0|8` / `KCK1|8` al abrir o poner código a un cofre) debe esperar
que la respuesta no llegue (cerrar con `KV`), y el cliente no puede ofrecer «poner código al cofre» como algo que funcione:
el mismo envío cambia el de la casa. No se ha tocado `server/`.

## HDV nativo en Kotlin: la compra echa al comprador y otros fallos (sprint 25, T1)

Capturado el 24-oct-2026 con el Docker de pruebas (`hdvGlobal = true`, `server/docker/game.config.properties:63`;
`fixtures/golden/hdv/`). El Java de `Demonis/02-game` es la referencia; los fallos 1 a 4 eran de la conversión a Kotlin y se arreglaron
en `91cc0460` (capturas regrabadas, ver el anexo de `sprints/reports/sprint-25-t1.md`); los fallos 5 y 6 siguen como están.

1. **ARREGLADO en `91cc0460`.** **Comprar (`EHB`) cierra la conexión del comprador y deja su cuenta bloqueada.** `HdvSaleRuntime.resolve` llama a
   `GameObject.publishHdvState` (`server/game/src/object/GameObject.kt:701-705`), que asigna `this.quantity = ...` y
   `this.position = ...`. En Kotlin eso ejecuta los *setters* de la propiedad (`GameObject.kt:40-60`, que comprueban
   `QuestPersistenceFence.objectAllowed` y escriben en SQL), mientras que el Java asigna el campo directo
   (`object/GameObject.java:756-760`, `this.quantity=quantity;this.position=position;`). Como `HdvSaleRuntime.buy` acaba de
   hacer `QuestPersistenceFence.begin(buyer, ids)` (`feature/hdv/HdvSaleRuntime.java`, método `buy`), el setter lanza
   `IllegalStateException: Object reconciliation pending` y el catch de `buy` expulsa al comprador. La transacción SQL **ya
   está confirmada** (recibo en `demonis_hdv_sales`, kamas del comprador, banco del vendedor y objeto), pero no llegan `EHm-`,
   `EHm+`, `As`, `Ow` ni `Im068`, y el comprador no puede volver a entrar hasta reiniciar el game (`PENDING` en memoria,
   «Achat HDV en attente de verification»). Evidencia original: `buy-kick.jsonl` (borrado); con el arreglo, `fixtures/golden/hdv/buy.jsonl` trae `EHm-`, `EHm+` e `Im068`. Arreglo: asignar `_quantity` y `_position` directamente, como el Java.
2. **ARREGLADO en `91cc0460`.** **Todas las líneas del HDV tienen `lineId = 0`.** `HdvTemplate.kt:25` lee `World.world.nextLineHdvId` (el campo
   `@JvmField`) en vez de llamar a `getNextLineHdvId()` (`World.kt:1860`, que incrementa); el Java llama al método
   (`hdv/HdvTemplate.java:36`). Efecto: `EHl` devuelve siempre `0;...`, `EmK+` lleva `0` como id de oferta y `Hdv.path[0]` apunta a
   la última oferta añadida (también por el HDV automático, cada 60 s), así que `EHB0|...` solo resuelve bien la plantilla
   añadida en último lugar.
3. **ARREGLADO en `91cc0460`.** **`EL` (ofertas propias en modo venta) llega siempre vacío.** `Account.kt:70` hace
   `World.world.getMyItems(guid).toMutableMap()`, una copia superficial hecha al crear la cuenta (el Java comparte el mapa,
   `client/Account.java:64`), de modo que las listas que `World.addHdvItem` crea después no llegan al `getHdvEntries` de la
   cuenta. Comprobado: tras `EMO+` (que sí crea la fila en `hdvs_items`), `EL` sale vacío y sigue vacío tras reiniciar el game.
   Consecuencia: `EMO-` no puede retirar nada (`recoverItem` no encuentra la oferta) y contesta con el `cs` de error.
4. **ARREGLADO en `91cc0460`.** **`YHM|<id>|H|...` con la búsqueda vacía no recibe respuesta.** `HdvMarketProtocol.kt:15` usa `javaSplit`, que descarta los
   campos vacíos finales; el Java usa `packet.split("\\|",-1)` (`feature/hdv/HdvMarketProtocol.java:16`). Con `H|0|30|0|` quedan
   6 campos en vez de 7, la rama de ventas propias no se ejecuta y tampoco hay `invalid`. Con una búsqueda de al menos un
   carácter funciona. `fixtures/golden/hdv/market.jsonl` (ya con la respuesta a la búsqueda vacía).
5. **Diferencia, no fallo: horas de venta.** El Java nunca asigna `sellTime` en el constructor (`hdv/Hdv.java:40-47`), así que el
   último campo de `ECK10`/`ECK11` sería `0`; el Kotlin manda el de la tabla `hdvs` (`1500`). El cliente usa lo que llegue.
6. **Comportamiento heredado del Java: la tasa se cobra aunque la venta falle.** `EMO+` descuenta la tasa
   (`GameClient.java:4810`) antes de comprobar que hay cantidad para el lote (`:4798`): x100 con 11 unidades no pone nada a la
   venta y cuesta la tasa. Comprobado: 3390 a 3380 kamas con precio 1000 y tasa 1,0 %.
7. **Posible fallo de upstream: resistencias fijas 240 a 244 en otro orden que el lang.** El lang `es`/`fr` (`lang.effects.E`) rotula
   240 tierra, 241 agua, 242 aire, 243 fuego y 244 neutra (el mismo orden que las % 210 a 214). El Java del servidor las trata
   como 240 fuego, 241 neutra, 242 tierra, 243 agua y 244 aire (`Demonis/02-game/src/fight/spells/EffectConstant.java:131-135`,
   `common/Formulas.java:843` y `:869`, `client/Player.java:2874-2886`). Efecto: un objeto con resistencia fija se ve con un
   elemento y resiste otro. Sin comprobar en combate; no se toca el servidor. El cliente muestra el texto del lang (pregunta 6
   del sprint 25).
8. **`YFM` descarta los campos vacíos finales (sprint 26, T1).** `ModernFmRuntime.kt:91` usa `javaSplit("|")`, que descarta los
   campos vacíos finales; el Java usa `packet.split("\\|",-1)` (`feature/maging/ModernFmRuntime.java:44`). Observado: `YFM|S|`
   se trata como `YFM|S` y contesta `ready` (el Java contestaría `refused` «Session différente»), y
   `YFM|C|<s>|<n>|<guid>|<runa>|` (firma vacía) da `refused` «Comando FM inválido.» sin reservar `seq` (el Java llega a
   `number("")` y rechaza con «Identifiant invalide.» reservando `seq`). Sin impacto para un cliente que siempre manda `0` como
   firma; en `fixtures/golden/fm/bot-edge.jsonl`. No se toca el servidor.
9. **Diferencia, no fallo: textos de `YFM` traducidos.** El Kotlin traduce al español los `notice` y el `label` de rareza
   (`Común` en vez de `Commun`; `ModernFmRuntime.kt:84-149`, tabla en `sprints/reports/sprint-26-t1.md`), salvo «Utilisez
   l'amélioration dédiée du Bouclier Runique.» (`:120`). El cliente no debe comparar textos: usar `status`.
