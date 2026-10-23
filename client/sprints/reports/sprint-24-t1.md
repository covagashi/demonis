# Sprint 24, T1: capturas de zaap, oficios, monturas y casas

Estado: HECHO. Ejecutor: Sonnet 5.5.

## Cómo se grabó

- Script versionado: `tools/bot/scripts/record-sprint24.ts` (pasos `zaap`, `zaapi`, `harvest`, `craft`, `mount`, `house`), con las
  utilidades de `sprint20-lib.ts`. Se lanza desde `client/` con
  `pnpm exec tsx tools/bot/scripts/record-sprint24.ts [paso ...] [--no-restore] [--snap-file=<ruta>]` (sin pasos, todos).
  Requiere el Docker de `server/` levantado (desde el checkout principal). `--no-restore` y `--snap-file` solo sirven para
  desarrollar el script (la foto se guarda la primera vez y se reutiliza). El `mount` incluye el cercado público y el privado en
  venta; `house` usa dos sesiones.
- Para elegir celdas: `tools/bot/scripts/find-map-objects.ts "<condición SQL sobre maps>" [gfx,...]` descifra el `mapData` de la BD y
  lista las celdas con objeto interactivo y su gfx (la habilidad solo vale con el gfx que pide `GameCase.canDoAction`).
- Cuentas: `dctest1`/Dcuno (GM, administrador y jugador) y `dctest2`/Dcdos (sin rango, segundo jugador de las casas).
- Consola admin usada (`CommandAdmin.java`): `TP <mapa> <celda> <nombre>` (con celda `-1` el servidor elige una al azar), `KAMAS <n>
  [nombre]` (:2085), `ITEM <plantilla> <cantidad> [nombre]` (:2159-2287), `LEVEL <n>` (:2052) y `CREATEGUILD <nombre>` (:3398).
- **Comando admin de montura**: no hay un comando que cree una montura. Se da el **certificado**: `ITEM 7811 1` (7811 es el
  certificado de dragopavo pelirrojo, color 10). Para el tipo `ITEM_TYPE_CERTIF_MONTURE` el `ITEM` crea la montura con
  `new Mount(color, idPersonaje, false)` y `setToMax` y escribe su id en el objeto (stats 995, 996 y 997;
  `CommandAdmin.java:2243-2251`; Kotlin en `CommandAdmin.kt`, mismo orden). La montura nace con nivel 5, nombre `SansNom`, propietario el
  personaje y sin sitio. Se mete en el establo de un cercado con `ErC<guid>` y se equipa con `Erg<id>` (ver la tabla). Montar (`Rr`) exige
  **nivel 60** del personaje (`Player.java:5128`, sin aviso si no se cumple); el script hace `LEVEL 60` antes de grabar y lo deshace al restaurar.
- Restauración: `snapshotWorld` al empezar y `restoreWorld` al terminar. **`worldSnapshot.ts` ampliado**:
  - `players`: ahora también `mount`, `mountxpgive`, `savepos` y `zaaps`.
  - Casas, cofres de casa y cercados: las tablas enteras `demonis_game.houses`, `coffres` y `mountpark_data` (REPLACE y DELETE de lo
    añadido) con huella MD5.
  - Monturas: se borran las monturas nuevas **de los personajes de la foto** (`owner`). El game crea otras sin dueño para los
    certificados de la casa de subastas automática, y esas no se tocan.
  - Objetos que llevan los personajes (`players.objets`): se reponen con `REPLACE` las filas completas. Antes el pan que se fabricaba
    (pila existente `517694`) no se devolvía a su cantidad.
  - Objetos nuevos (`id > maxObjectId`): ya no se cuentan ni se borran los que referencian `hdvs_items` o `demonis_system_hdv_entries`
    (el game genera ventas automáticas cada minuto, de modo que la huella cambiaba sola y el borrado dejaba filas huérfanas).
  - `restoreWorld` agrupa las sentencias en llamadas de unos 90 KB.
- Comprobación posterior (Docker en marcha, tras la última ejecución completa y su restauración):

  ```
  select name,level,xp,kamas,capital,spellboost,map,cell,savepos,mount,mountxpgive from players where name in ('Dcuno','Dcdos');
      Dcdos 1 0 0 0 0 10298 314 10298,314 -1 0
      Dcuno 10 19709 2992 45 9 10298 314 7411,311 -1 0
  select id,quantity from `world.entity.objects` where id=517694;                 -> 517694 40   (pan, antes 40)
  select count(*),min(id),max(id) from `world.entity.mounts`;                      -> 4875 -6474 -1 (más las de la subasta automática)
  select * from demonis_game.houses where id=68;                                   -> 68 0 2000000 0 0 - 0   (sin dueño, en venta)
  select count(*) from demonis_game.coffres;                                       -> 615 (igual)
  select mapid,owner,guild,price,length(data) from demonis_game.mountpark_data where mapid in (8743,4216);
                                                                                   -> 4216 0 -1 785000 0 / 8743 -1 -1 0 0
  select count(*) from `world.entity.guilds`;                                      -> 1   (solo Full-Lunette, el gremio de test se borró)
  ```

  `worldChanged` da `false` tras `restoreWorld` (el game puede crear después monturas o ventas automáticas de la casa de subastas:
  son suyas y no entran en la huella).
- **Foto inicial perdida y reconstruida**: los primeros ensayos con `--no-restore` (que se hicieron para descubrir los mapas y los
  formatos) ensuciaron el mundo antes de que existiera el modo `--snap-file`, y la foto de la primera ejecución solo vivía en memoria.
  El estado de partida de Dcuno se reconstruyó a mano con los datos anotados antes de tocar nada (nivel 10, kamas 2992, mapa 10298
  celda 314, `savepos 7411,311`, lista de objetos tal cual, pan 40) y con el `As` capturado en la primera ejecución
  (`As19709,19200,25200|...|45|9`: xp 19709, capital 45, puntos de hechizo 9). Los hechizos, que no se leyeron antes, se dedujeron de
  `classes.sorts` (los de nivel <= 10 de la clase 8: `141;1;_,142;1;d,143;1;b,144;1;_,145;1;_,146;1;_`, con las posiciones que tenían
  al final) y los oficios se copiaron de Dcdos (todos a XP 0). Puede diferir del estado de antes en algún detalle sin consecuencia
  (por ejemplo la posición en la barra de los hechizos 144 a 146). Desde esa reconstrucción todas las restauraciones se comprobaron
  con la foto original (`worldChanged` en `false`).

## Mapas, celdas y habilidades elegidos

Elegidos con el `mapData` descifrado de `demonis_game.maps` (el gfx de la celda manda: `GameCase.canDoAction`, `area/map/GameCase.java:760-905`,
exige un objeto concreto por habilidad) y con `zaaps`, `zaapi`, `houses` y `mountpark_data`.

| Sistema | Mapa | Celdas | Habilidad | Motivo |
|---|---|---|---|---|
| Zaap A (guardar y usar) | 951 [-2,0], Amakna | objeto 141 (gfx 7000), llegada 126 | 44 guardar, 114 usar | Los mapas de Incarnam (10297, 10304, 10317, 10349) tienen `capabilities & 512` (`mapNoTeleport`, `Player.cantTP`): el zaap se abre pero el viaje se ignora **sin respuesta**. Por eso se usan zaaps de Amakna. |
| Zaap B (destino) | 2191 [-5,-8] | objeto 185 (gfx 7000), llegada 200 | 114 | Coste 100 desde el 951 (`Formulas.calculZaapCost`, `10 * (|dx| + |dy| - 1)`) |
| `WUE` | destino 10304 (Incarnam) | | 114 + `WU10304` | Otra superárea que el mapa de origen: único caso que produce `WUE` (las otras ramas de `WUE` son inalcanzables con datos buenos) |
| Zaapi | 4179 [-28,-58], Bonta (zaapi gfx 7030 en la 279) y 4216 [-33,-60] (celda 649) | | 157 | Neutral en el área 7: lista bontariana a 20 kamas |
| Recolección | 10304 [5,0] | trigo (gfx 7511) en la 336, de pie en la 321 | 45 «Segar» (oficio 28) | Hay que estar a distancia 1 (`DemonisJobs.withinInteractionRange`); duración 5950 ms |
| Taller | 900 [3,0], panadería | horno (gfx 7001) en la 205, de pie en la 192 | 27 «Cocer pan» (oficio 25) | Receta 468 Pan de Amakna = 1 harina de trigo (285) + 1 agua (311); alcance de taller 3 casillas |
| Cercado público | 8743 [-38,-57] | objeto gfx 6767 en la 586 | 175 a 178 | `mountpark_data.owner = -1` |
| Cercado privado en venta | 4216 [-33,-60] | objeto gfx 6767 en la 283 | 176, 177 | `owner 0`, precio 785 000 |
| Casa | puerta: mapa 30 [0,-2], celda 309 (gfx 6701); interior 1524 con cofre gfx 7350 en la 314 | de pie en 324 (Dcuno) y 338 (Dcdos) | 97, 98, 81, 84, 108, 104, 105 | Casa 68 «Petite Maison», 2 000 000 de kamas. Con celda aleatoria (`-1`) el servidor a veces no llegaba a mandar el actor propio y el bot no cargaba el mapa |
| Montura | certificado 7811 | | | ver arriba |

## Ficheros grabados

Todos con líneas `in` y anonimizados con `anonymizeRecord` (ninguno lleva contraseña ni `#1`). `oracle-proxy lint fixtures`:
`OK 108 ficheros, 4665 registros` (92 de antes y 16 nuevos). Las 16 filas se añadieron a `fixtures/golden/INDEX.md`.

| Fichero | Líneas | `in` | Contenido |
|---|---|---|---|
| `zaap/save-list-use.jsonl` | 27 | 20 | `Im06`, `WC`, `WU` con teletransporte (`GA;2`, `GDM`, `Ow`, `As`, `ZPR`, `WV`), `WC` en el destino y `WV` |
| `zaap/use-error.jsonl` | 9 | 3 | `WC`, cuatro `WU` sin respuesta (sin kamas, mapa actual, mapa desconocido) y el `WUE` por otra superárea; `WV` |
| `zaap/zaapi.jsonl` | 36 | 28 | `Wc`, `Wv`, `Wc`, `Wu` (kamas, teletransporte, `Wv`), `Wc` en destino y `Wv`; incluye el `Rp` del mapa de destino |
| `job/harvest.jsonl` | 11 | 8 | `GA500...;45` -> `GA0;501`, `GDF` (2 y 3), `GKK0`, `OAKO`, `IQ`, `Ow`, `YHQ`, `JX` |
| `job/craft-once.jsonl` | 20 | 15 | `ECK3`, `EMO+` x2, `EK`, `OQ`, `EmKO+`, `JX`, `EcK`, `IO`, `EV` |
| `job/craft-fail.jsonl` | 19 | 11 | `EMO+`/`EMO-` parciales y totales (`EMKO+`, `EMKO-`, sin respuesta), `EK` con una sola harina: `EcEI`, `IO38|-` |
| `job/craft-repeat.jsonl` | 62 | 53 | `EMR5` (serie de 5 con subida de nivel de oficio: `JS`, `JN`, `JO`, `As`), `EA0`, `Ea1`; `EMR4` + `EMr`: `Ea2`, `Ea1` |
| `job/replay.jsonl` | 33 | 26 | `EK`, `EL` (`EMKO+` sin rareza), `EK` otra vez |
| `mount/park.jsonl` | 29 | 20 | skill 175 -> `ECK16`, `ErC`, `Efp`, `Rp`, `Efg`, `Erg`, `Erp`, `Erc`, `ErC` |
| `mount/equipped.jsonl` | 30 | 21 | `Erg` (`Re+`, `Ee-`, `Rx`), `EV`, `Rr` x2, `Rx50`, `Rn`, `Rd`, `Rc`, `Rf` |
| `mount/park-sale.jsonl` | 38 | 28 | skills 176 a 178 en cercado público (`Im196`, `Im194`) y en uno privado en venta (`Im1135`, `Im195`, `RD`, `Rb` -> `Rv`+`Im1103`, `Rv`) |
| `house/map-enter.jsonl` | 50 | 44 | `hP68\|;1` (sin dueño) y, ya dueño, `hP68\|Dctest1;0` + `hL+\|68;0;0;0` |
| `house/buy.jsonl` | 9 | 7 | skill 97, `hCK`, `hB`, `hV`, `As`, `hP`, `hL+` |
| `house/code.jsonl` | 87 | 71 | skill 81 -> `KCK1\|8`, `KK1`, `KV`; Dcdos: skill 84 -> `KCK0\|8`, `KKE`+`KV`, código bueno (teletransporte + `KV`); el dueño entra sin código; `hQ<id>` (`Im018`) |
| `house/trunk-code.jsonl` | 39 | 28 | cofre del dueño (`ECK5`, `EL`, `KV`), skill 105 (`KCK1\|8`, `KV`), y Dcdos: `KCK0\|8` sin respuesta al código (ver hallazgos) y `KV` |
| `house/sell.jsonl` | 14 | 10 | skill 98 -> `hCK68\|0`, `hS`, `hV`, `hSK`, `hP`, `hL+`; skill 108 con el precio nuevo |

Las líneas `Ow`/`As`/`ZPR` que aparecen en algunos ficheros son respuestas reales del servidor (cambian los pods o los kamas); las
que provocan los comandos admin `KAMAS`/`ITEM`/`LEVEL`/`TP` no se graban (la consola `BA`/`BAT` se filtra y, en `zaap/use-error`, el `KAMAS`
queda fuera por rangos de `seq`).

### No capturado y por qué

- **`Ee~<montura>`** (bebés, tamaño 50, 500 ms después de abrir el cercado): hace falta una cría, que sale de una pareja de monturas
  fecundada y paridas varias horas después (`Mount.checkBaby`, `Mount.java:249-290`). Formato por el Java: `Ee~` + la misma cadena
  de montura (`Player.java:4864`, `GAME_SEND_Ee_PACKET_WAIT`, `SocketManager.java:2098`).
- **`EcEF`** (fallo de fabricación): es inalcanzable en las fabricaciones normales. `JobConstant.getChanceByNbrCaseByLvl`
  devuelve siempre 100 (`JobConstant.java:183-188`), así que `success` es siempre cierto (y el skill 109 lo fuerza,
  `JobAction.java:418-420`); solo habría fallo en el reforjado (`craftMaging`). Formato del Java: `EcEF`, luego
  `IO<id>|-<plantilla>` e `Im0118` (`JobAction.java:433-435`).
- **Errores de `Er*`/`Ef*`** (`Im1104`, `Im1105`, `Im1106`, `Im1107`, `BN`): no se provocaron (hace falta un establo lleno o una montura con
  objetos). Líneas en la tabla.
- **Compra real de un cercado y de una casa de gremio** (`Rb` correcto, `hG`): un gremio de test es de nivel 1 y el máximo de cercados es
  `nivel / 10` (`GameClient.java:9803-9808`), así que `Rb` contesta `Im1103`. No se grabó la compra con éxito ni la venta del cercado
  (`Rs<precio>`).
- **Cofre con código para un no dueño**: el servidor no lo permite (ver hallazgo 11 y `docs/server-issues.md`).
- **`Im183`** del zaapi con deshonor >= 2 y la salida `Im1118`/`Im1117` de montar en casa: no se provocaron.

## Hallazgos de formato frente al spec

1. **`GA;501` (recolección)** no lo manda `GameCase` (`:994-997`) sino `JobAction.start` (`JobAction.java:169`) y lleva **dos** valores,
   no tres: `GA<idAcción>;501;<idJugador>;<celda>,<duraciónMs>` (`GA0;501;38;336,5950`). Antes llega un `GDF|<celda>;2;0` (recurso
   en uso) y la espera es del cliente: a los `duración - 500` ms o más manda `GKK<idAcción>` (`GKK0`). Si lo manda antes, el
   servidor cancela la recolección y devuelve el recurso (`JobAction.finishHarvest`, `JobAction.java:192-218`).
2. **Respuesta a `GKK`** (recolección): `GDF|<celda>;3;0` (agotado), `OAKO<...>` (pila nueva) o `OQ<guid>|<cantidad>` (se suma a una pila),
   `IQ<idJugador>\|<cantidad>`, `Ow<usados>\|<máximo>`, `YHQ\|<mapa>\|<celda>\|<idAcción>` (extensión de Demonis para la cola de la UI; **comparte prefijo con `heroes.questTicket`**, `YHQ\|<idPersonaje>\|<uuid>`, y el parser actual lo da por malformado: `job/harvest.jsonl` figura en `KNOWN_MALFORMED` de `packages/protocol/test/golden/harness.ts` hasta que T3 distinga las dos formas) y
   `JX\|<oficio>;<nivel>;<xpMin>;<xp>;<xpMax>;` (`JobAction.java:230-300`). Después el recurso reaparece con un `GDF` de renovación
   (no se esperó).
3. **`EMO+` en el taller** no responde `EMKO+<guid>\|<cantidad>` a secas: añade la **rareza** (`\|100` en objetos normales) y la cantidad
   es el **total** de esa pila en la mesa, no lo que se acaba de añadir (`JobAction.java:784-803`).
4. **`EMO-`** responde `EMKO+<guid>\|<resto>\|<rareza>` si queda algo y `EMKO-<guid>` si llega a 0; si se quita más de lo que hay, **no hay
   respuesta** (`:786`).
5. **Tras `EK`** el orden es `Ow`, `OQ` de cada pila de ingrediente (o `OR<guid>` si se agota), `OQ<guid>\|<total>` del resultado (o `OAKO` si es pila
   nueva), `Ow`, `EmKO+<guid>\|1\|<plantilla>\|<efectos con # en lugar de ;>`, `JX`, `EcK;<plantilla>` e `IO<idJugador>\|+<plantilla>`. El `EV` de cerrar
   el taller se contesta **dos veces** (`EV`, `EV`).
6. **Series (`EMR<n>`)**: el servidor las hace de golpe, no con retardo. Manda antes un `cs` rojo «La creación es instantánea, puede
   crear un bug de interfaz», luego `EA0`, todas las fabricaciones (`OQ`, `Ow`, `EmKO+`, `JX` por unidad, más `JS`/`JN`/`JO`/`As`/`ZPR`
   si sube el nivel del oficio) y al final **una sola** `EcK;<plantilla>` y **una sola** `IO...\|+<plantilla>`, y por último `Ea1`.
   Los ingredientes se consumen `n` veces desde lo puesto en la mesa (con 1 harina y 1 agua en la mesa, `EMR5` gastó 5 de cada una).
   `EMr` justo después de `EMR<n>` da `Ea2` y `Ea1` y no fabrica nada; si se manda cuando la serie ya terminó no hace nada.
7. **`Ec` y `IO` de la receta no válida**: `EcEI` e `IO<idJugador>\|-` (sin plantilla). El de fallo sería `EcEF` e `IO\|-<plantilla>` (no capturado).
8. **`EL`**: contesta `EMKO+<guid>\|<cantidad>` (**sin rareza**) por cada ingrediente de la última receta que aún se tenga en cantidad
   suficiente (`JobAction.java:820-828`); si falta alguno, solo salen los otros.
9. **Zaap `WC`**: el primer campo es el mapa guardado; la lista **incluye el mapa actual con coste 0** y **no acaba en `\|`**. Pueden salir
   zaaps de más allá del continente conocido de la superárea (el 20605 salió en Amakna). En esta captura salieron 29 destinos. Al viajar el orden es
   `GA;2;<id>;`, `GM\|-<id>`, `GDM\|...` (sin celdas), `GD`/`GI` (los manda el cliente), `Ow`, `As`, `ZPR`, `WV` y el `GDM` completo.
10. **Zaapi `Wc`**: lleva `\|` final y **también incluye el mapa actual** (a 20). Al viajar el orden es otro: `Ow`, `As`, `ZPR`, `GA;2;<id>;`, `GM\|-<id>`,
   `GDM\|...`, `Wv` y el `GDM` completo. `Wv` del cliente se contesta con `Wv`.
11. **Códigos de cofre**: ver `docs/server-issues.md`. El skill 105 cambia el código de la **casa**, y un no dueño que recibe `KCK0\|8` en el cofre no
    obtiene respuesta al código.
12. **`Rp` al entrar en el mapa de un cercado** (sale al entrar en 4216, por ejemplo tras el zaapi): `Rp<mapa>\|<dueño>;<precio>;<tamaño>;<objetosMax>;<nombreGremio>;<emblema>;0` o
    con el gremio vacío `Rp<mapa>\|<dueño>;<precio>;<tamaño>;<objetosMax>;;;0` (`Rp4216\|0;785000;3;3;;;0`).
13. **`Rd` y `Rp` de cliente**: `Rd<id sin signo>\|<tiempo>` (para una montura propia: equipada o en el establo) y `Rp<id con signo>` (para una del cercado).
    El servidor busca `getMountById(-id)` en `Rd` y `getMountById(id)` en `Rp` (`GameClient.java:9839-9846`). La respuesta de los dos es `Rd` + la cadena de montura,
    con el id **negativo**.
14. **Cadena de montura** (`Mount.parse`, `Mount.java:1136-1138`): `montable` y `fecunda` son **enteros** (`1`/`0` y `10`/`0`), no `true`/`false`. Ver el desglose abajo.
15. **`Rr`** contesta primero `GM\|~...` (el jugador) y `Re+<montura>`, luego `Rr+` (montado) o `Rr-` (desmontado), y después `Ow`, `As`, `ZPR`. Con `+`/`-` sin más campos.
16. **Casas**: `hP<id>\|<seudónimoDeLaCuenta>;<0\|1>` (el seudónimo de la **cuenta**, `Dctest1`, no el del personaje); sin dueño `hP68\|;1`. El dueño recibe
    además `hL+\|<id>;<acceso>;<0\|1 en venta>;<precio>` (`hL+\|68;0;0;0` sin venta, `hL+\|68;0;1;3000000` en venta). `hCK<id>\|<precio>` en
    la compra es el `sale` de la casa y, al vender (98/108), el precio actual (`hCK68\|0` si no está en venta). `hB<precio>` ignora el precio; contesta
    `hV`, `As`, `hP` y `hL+`. `hS<precio>` contesta `hV`, `hSK<id>\|<precio>`, `hP` y `hL+`.
17. **Código de casa**: pedir código al entrar: `KCK0\|8`; el código malo: `KKE` y `KV`; el bueno: teletransporte (`GA;2`, `GD`, `GI`, `GDM`) y `KV`. El dueño
    entra sin código. `hQ<idPersonaje>` del dueño manda al otro a la puerta con `Im018;<nombreDelDueño>`.
18. **`Im` de guardar posición**: `Im06`, sin parámetros.

## Tabla de formatos exactos

Java: `Demonis/02-game/src` (1.8.102); las líneas del sprint son de la 1.8.60. El Kotlin (`server/game/src`) es la conversión literal y se
cita donde se verificó. Separadores literales; los números van en decimal salvo los marcados «hex».

### Taller y recolección

| Paquete | Dirección | Formato exacto | Ejemplo real | Método (Java; Kotlin) |
|---|---|---|---|---|
| Abrir el taller | C->S | `GA500<celda>;<skill>` | `GA500205;27` | `GameClient.java:6542-6544, 6942-6967` |
| `ECK3` | S->C | `ECK3\|<casillas>;<skill>` | `ECK3\|2;27` | `JobAction.java:176, 187`; `SocketManager.java:1426` |
| `GDF` al abrir | S->C | `GDF\|<celda>;2;1` (mapa entero) | `GDF\|205;2;1` | `JobAction.java:177` |
| `EMO+` | C->S | `EMO+<guid decimal>\|<cantidad>` (varios con `+a\|n+b\|m`) | `EMO+557368\|1` | `GameClient.java:4829-4869` |
| respuesta a `EMO+` | S->C | `EMKO+<guid>\|<total en la mesa>\|<rareza>` | `EMKO+557368\|1\|100` | `JobAction.java:784-803` (`addIngredient`); `JobAction.kt:738-754`; `SocketManager.java:1614` |
| `EMO-` | C->S | `EMO-<guid>\|<cantidad>` | `EMO-557865\|2` | igual |
| respuesta a `EMO-` | S->C | `EMKO+<guid>\|<resto>\|<rareza>` si queda; `EMKO-<guid>` si llega a 0; nada si se quita de más | `EMKO+556865\|1\|100`, `EMKO-556866` | `JobAction.java:786-802` |
| `EK` | C->S | `EK` | `EK` | `GameClient.java:3744-3756` (`ready`), `JobAction.java:127, 307-620` |
| `EcK` | S->C | `EcK;<plantilla>` (una sola vez por `EK` o por serie) | `EcK;468` | `JobAction.java:474, 557, 607`; `JobAction.kt:1048` |
| `EcEI` | S->C | `EcEI`, receta no válida o faltan ingredientes | `EcEI` (`IO38\|-` va después) | `JobAction.java:341, 366, 376-395, 482` |
| `EcEF` | S->C | `EcEF` fallo de la fabricación; sin captura | (del Java) | `JobAction.java:433`; `JobAction.kt:444` |
| `EmKO+` | S->C | `EmKO+<guid de la pila resultado>\|1\|<plantilla>\|<efectos>` (efectos `<hex>#<a>#<b>#<c>#<texto>` separados por `,`; los `;` del objeto se envían como `#`) | `EmKO+517694\|1\|468\|6e#a#0#0#0d0+10` | `JobAction.java:455, 553, 606`; `JobAction.kt:466, 559` |
| `OQ` | S->C | `OQ<guid>\|<cantidad>`: ingrediente que baja o resultado que se suma a una pila (`OR<guid>` si la pila se agota; `OAKO...` si es nueva) | `OQ557368\|11`, `OQ517694\|41` | `SocketManager.java:1504` |
| `IO` | S->C | `IO<idJugador>\|+<plantilla>` éxito; `IO<idJugador>\|-` receta no válida; `IO<idJugador>\|-<plantilla>` fallo | `IO38\|+468`, `IO38\|-` | `SocketManager.java:1947-1952`; `JobAction.java:367, 434, 475` |
| `JX` | S->C | `JX\|<oficio>;<nivel>;<xpMin>;<xp>;<xpMax>;` (una por unidad en las series) | `JX\|25;1;0;30;50;` | `SocketManager.java:1864` |
| subida de nivel de oficio | S->C | `JS\|<oficio>;<skill>~<casillas>~0~0~<minMax>,...`, `JN<oficio>\|<nivel>`, `JO<oficio>\|0\|0` | `JS\|25;27~2~0~0~50,109~3~0~0~100`, `JN25\|2` | `JobStat.java:107-130`; `SocketManager.java:1774, 1873-1895` |
| `EMR` | C->S | `EMR<n>` (sin `EK` antes) | `EMR5` | `GameClient.java:4870-4876` |
| serie: aviso | S->C | `cs<font color='#B9121B'>La creación es instantánea, puede crear un bug de interfaz</font>` | idem | `JobCraft.java:39`; `JobCraft.kt:31` |
| serie: inicio | S->C | `EA0` | `EA0` | `JobCraft.java:51`; `JobCraft.kt:43` |
| serie: fin normal | S->C | `Ea1` | `Ea1` | `JobCraft.java:63`; `JobCraft.kt:55` |
| serie: interrumpida | S->C | `Ea2` (la manda `EMr`); `Ea4` si la serie se rompe por otra causa (`broke`, sin captura) | `Ea2` y luego `Ea1` | `JobCraft.java:47`; `JobCraft.kt:39` |
| `EMr` | C->S | `EMr` | `EMr` | `GameClient.java:4877-4882` |
| `EL` | C->S | `EL` | `EL` | `GameClient.java:3224-3225, 4006-4010` |
| respuesta a `EL` | S->C | `EMKO+<guid>\|<cantidad>` (sin rareza) por ingrediente | `EMKO+556361\|1` | `JobAction.java:820-828`; `JobAction.kt:773-780` |
| cerrar | C->S / S->C | `EV` / `EV` dos veces | `EV` | `GameClient.java:3258` |
| `GA;501` | S->C | `GA<idAcción>;501;<idJugador>;<celda>,<duraciónMs>` | `GA0;501;38;336,5950` | `JobAction.java:169` |
| `GDF` de recurso | S->C | `GDF\|<celda>;<estado>;<interactivo>`: 2 en uso, 3 agotado | `GDF\|336;2;0`, `GDF\|336;3;0` | `JobAction.java:170, 230-240` |
| `GKK` | C->S | `GKK<idAcción>` a los `duración - 500` ms o más | `GKK0` | `GameClient.java:7481-7489`; `JobAction.java:192-201` |
| `IQ` | S->C | `IQ<idJugador>\|<cantidad>` | `IQ38\|2` | `JobAction.java:282`; `SocketManager.java:1768` |
| `YHQ` | S->C | `YHQ\|<mapa>\|<celda>\|<idAcción>` | `YHQ\|10304\|336\|0` | `JobAction.java:299` |

### Zaap y zaapi

| Paquete | Dirección | Formato exacto | Ejemplo real | Método |
|---|---|---|---|---|
| guardar posición | C->S | `GA500<celda>;44` | `GA500141;44` | `GameCase.java:987-994` |
| **`Im` al guardar** | S->C | `Im06` (sin parámetros) | `Im06` | `GameCase.java:993`; `SocketManager.java:765` |
| abrir zaap | C->S | `GA500<celda>;114` | `GA500141;114` | `GameCase.java:1022-1025`; `Player.java:5409-5422` |
| `WC` | S->C | `WC<mapaGuardado>\|<mapa>;<coste>\|...` (sin `\|` final; incluye el actual a 0) | `WC951\|4739;330\|1158;330\|...\|2191;100\|...\|951;0\|...` | `Player.java:5345-5367`; `SocketManager.java:2245` |
| `WU` | C->S | `WU<idMapa>` | `WU2191` | `GameClient.java:10128-10144`; `PlayerTravel.kt:460-501` |
| viaje correcto | S->C | `GA;2;<id>;`, `GM\|-<id>`, `GDM\|<mapa>\|<fecha>\|<clave>`, [`GD`,`GI` del cliente], `Ow`, `As`, `ZPR`, `WV`, `GDM` completo | ver `zaap/save-list-use.jsonl` | `Player.java:5637-5685` |
| `WU` fallido | S->C | **silencio** (sin kamas, mapa actual, mapa que no se conoce, mapa inexistente, `cantTP`) | `WU2191` sin respuesta | `Player.java:5637-5650` |
| `WUE` | S->C | `WUE` solo si el zaap de destino está en otra superárea (u otro fallo de celda) | `WUE` tras `WU10304` desde Amakna | `Player.java:5659-5673`; `SocketManager.java:2269` |
| `WV` | C->S / S->C | `WV` / `WV` | `WV` | `GameClient.java:10171`; `Player.java:5765-5771` |
| abrir zaapi | C->S | `GA500<celda>;157` | `GA500279;157` | `GameCase.java:1027-1058` |
| `Wc` | S->C | `Wc<mapaActual>\|<mapa>;<precio>\|...\|` (con `\|` final; incluye el actual) | `Wc4179\|2214;20\|...\|8760;20\|` | `SocketManager.java:2257`; `GameCase.java:1057` |
| `Wu` | C->S | `Wu<idMapa>` | `Wu4216` | `GameClient.java:10146-10170`; `Player.java:5795-5830` |
| viaje del zaapi | S->C | `Ow`, `As`, `ZPR`, `GA;2;<id>;`, `GM\|-<id>`, `GDM...`, `Wv`, `GDM` completo | ver `zaap/zaapi.jsonl` | `Player.java:5820-5826` |
| `Wv` | C->S / S->C | `Wv` / `Wv` | `Wv` | `GameClient.java:10175`; `Player.java:5773-5778` |

### Monturas, establo y cercado

Cadena de montura, 21 campos separados por `:` y un `:` final (`Mount.parse`, `Mount.java:1136-1138`). Ejemplo real de `Re+` (y de `Rd`, `Ee+`, `Ef+`):

```
Re+-6476:10:?,?,?,?,?,?,?,?,?,?,?,?,?,?:,,0:SansNom:1:4000,4000,5500:5:1:524:0:10000,10000:1000,1000:1109,1109:0,-10000,10000:10000,10000:-1:10:7d#5#0#0:0,240:0,20:
```

| # | Campo | Valor del ejemplo |
|---|---|---|
| 1 | id (negativo) | `-6476` |
| 2 | color (`RI` del lang) | `10` |
| 3 | 14 ancestros, `?` si no hay | `?,?,...` |
| 4 | `,,` + capacidades (`0` si no hay) | `,,0` |
| 5 | nombre | `SansNom` |
| 6 | sexo (0 o 1) | `1` |
| 7 | xp, xp del nivel, xp del siguiente | `4000,4000,5500` |
| 8 | nivel | `5` |
| 9 | montable, **entero** 0 o 1 | `1` |
| 10 | pods máximos | `524` |
| 11 | salvaje (0 o 1) | `0` |
| 12 | resistencia, 10000 | `10000,10000` |
| 13 | madurez, máxima | `1000,1000` |
| 14 | energía, máxima | `1109,1109` |
| 15 | serenidad, mínimo, máximo | `0,-10000,10000` |
| 16 | amor, 10000 | `10000,10000` |
| 17 | horas desde la fecundación, `-1` si no | `-1` |
| 18 | fecunda, **entero** `10` o `0` | `10` |
| 19 | efectos (`<hex>#<valor>#0#0`, separados por `,`) | `7d#5#0#0` |
| 20 | cansancio, 240 | `0,240` |
| 21 | reproducciones, 20 (`-1` si está castrada) | `0,20` |

Tras castrar (`Rc`) el campo 18 pasa a `0` y el 21 a `-1,20` (`...:-1:0:7d#5#0#0:0,240:-1,20:`).

| Paquete | Dirección | Formato exacto | Ejemplo real | Método |
|---|---|---|---|---|
| abrir el cercado | C->S | `GA500<celda>;175` | `GA500586;175` | `GameCase.java:1060-1080`; `Player.java:4807-4865` |
| `ECK16` | S->C | `ECK16\|<establo: cadenas propias separadas por ;>~<cercado: cadenas separadas por ;>` | `ECK16\|~` (vacíos) | `Player.java:4825-4862` |
| `Ee~` (bebés) | S->C | `Ee~<cadena>` a los 500 ms por cada montura propia de tamaño 50; sin captura | (del Java) | `Player.java:4864`; `SocketManager.java:2098` |
| `ErC` | C->S | `ErC<guid decimal del certificado>` (certificado -> establo) | `ErC556463` | `GameClient.java:5239-5296` (`putInInventory`); `ExchangePackets.kt:2007` |
| respuesta a `ErC` | S->C | `OR<guid>` (se quita el certificado), `Ee+<cadena>` | `OR556463`, `Ee+-6476:10:...` | `GameClient.java:5289-5295` |
| `Erc` | C->S | `Erc<id con signo>` (establo -> certificado) | `Erc-6476` | `GameClient.java:5297-5316` |
| respuesta a `Erc` | S->C | `OAKO<certificado nuevo>`, `Ee-<id>` | `OAKO87db0~1e83~1~~3e4#0#0#0#Dcuno,3e5#0#0#0#SansNom,3e3#194c#0#0#0d0+6476,7d#5#0#0#0d0+5~0;`, `Ee--6476` | idem |
| `Erg` | C->S | `Erg<id>` (establo -> equipada) | `Erg-6476` | `GameClient.java:5317-5343` |
| respuesta a `Erg` | S->C | `Re+<cadena>`, `Ee-<id>`, `Rx<porcentaje>` | `Re+-6476:...`, `Ee--6476`, `Rx50` | idem |
| `Erp` | C->S | `Erp<id>` (equipada -> establo) | `Erp-6476` | `GameClient.java:5344-5376` |
| respuesta a `Erp` | S->C | `Ee+<cadena>`, `Re-`, `Rx<porcentaje>` | `Ee+-6476:...`, `Re-`, `Rx50` | idem |
| `Efp` | C->S | `Efp<id>` (establo -> cercado) | `Efp-6476` | `GameClient.java:5409-5444` (`putInMountPark`) |
| respuesta a `Efp` | S->C | `Ef+<cadena>`, `Ee-<id>`, `GM\|+<celda>;1;0;<id>;<nombre>;-9;7002^100;<dueño>;<nivel>;<color>` (a todo el mapa) | `Ef+-6476:...`, `Ee--6476`, `GM\|+567;1;0;-6476;SansNom;-9;7002^100;Dcuno;5;10` | idem; `Mount.parseToGM` `Mount.java:1140-1153` |
| `Efg` | C->S | `Efg<id>` (cercado -> establo) | `Efg-6476` | `GameClient.java:5385-5408` |
| respuesta a `Efg` | S->C | `Ef-<id>`, `Ee+<cadena>`, `GM\|-<id>` | `Ef--6476`, `Ee+-6476:...`, `GM\|--6476` | idem |
| errores `Er*`/`Ef*` | S->C | `Im1104` certificado o montura no válidos; `Im1105` establo lleno; `Im1106` equipada con objetos; `Im1107` cercado lleno; `BN` ya llevas montura o está fecundada (sin captura) | | `GameClient.java:5243-5263, 5321, 5347, 5367, 5387, 5412` |
| `Ee`/`Ef` formato | S->C | `Ee+<cadena>` entra en el establo, `Ee-<id>` sale (`Ee--6476`: signo `-` + id `-6476`); `Ef+<cadena>`, `Ef-<id>` | | `SocketManager.java:676, 2092` |
| `Re+` | S->C | `Re+<cadena>` | `Re+-6476:10:...` | `SocketManager.java:247-255`; `SocketManager.kt:285` |
| `Re-` | S->C | `Re-` | `Re-` | idem |
| `ReEr` | S->C | `ReEr` (montar sin montura o no montable; castrar sin montura) | (del Java) | `Player.java:5140-5143`; `GameClient.java:9890-9893` |
| `Rr` | C->S | `Rr` | `Rr` | `GameClient.java:9871-9883`; `MountPackets.kt:150` |
| respuesta a `Rr` | S->C | `GM\|~<jugador>`, `Re+<cadena>`, `Rr+` (montado) o `Rr-` (desmontado), `Ow`, `As`, `ZPR` | `Rr+`, `Rr-` | `Player.java:5127-5190` (`:5180`); `SocketManager.java:2076-2079` |
| `Rx` | C->S / S->C | `Rx<0..90>` / `Rx<porcentaje>` | `Rx50` | `GameClient.java:9910-9922`; `SocketManager.java:229` |
| `Rn` | C->S / S->C | `Rn<nombre>` / `Rn<nombre>` | `RnPippoplo` | `GameClient.java:9863-9869`; `SocketManager.java:235` |
| `Rd` | C->S / S->C | `Rd<id sin signo>\|<tiempo>` / `Rd<cadena>` | `Rd6476\|0` -> `Rd-6476:10:...:Pippoplo:...` | `GameClient.java:9839-9846`; `SocketManager.java:2068-2072` |
| `Rp` (petición) | C->S | `Rp<id con signo>` -> `Rd<cadena>` | `Rp-6476` | idem |
| `Rc` | C->S | `Rc` -> `Re+<cadena>` ya castrada | | `GameClient.java:9924-9931` |
| `Rf` | C->S | `Rf` -> `Re-` (la montura se borra) | | `GameClient.java:9848-9861` |
| `Rp` (cercado, al entrar al mapa) | S->C | `Rp<mapa>\|<dueño>;<precio>;<tamaño>;<objetosMax>;<nombreGremio>;<emblema>;0` o `...;;;0` sin gremio | `Rp4216\|0;785000;3;3;;;0` | `SocketManager.java:1983-2003`; `SocketManager.kt:1961` |
| skill 176 | C->S | `GA500<celda>;176`: público `Im196`; no en venta `Im197`; sin gremio `Im1135`; no líder `Im198` | `Im196`, `Im1135` | `GameCase.java:1081-1104` |
| skill 177/178 | C->S | público `Im194`; no es tuyo `Im195`; si no, `RD` | `Im194`, `Im195` | `GameCase.java:1105-1119` |
| `RD` | S->C | `RD<mapa>\|<precio>\|0` | `RD4216\|785000\|0` | `GameCase.java:1103, 1116` |
| `Rb` | C->S | `Rb` compra: primero `Rv` y luego `Im196`/`Im197`/`Im1135`/`Im198`/`Im1103`/`Im182` | `Rv`, `Im1103` | `GameClient.java:9784-9830` |
| `Rs` | C->S | `Rs<precio>` venta (cierra con `Rv`); sin captura | | `GameClient.java:9885-9908` |
| `Rv` | C->S / S->C | `Rv` / `Rv` | `Rv` | `GameClient.java:9769-9770` |

### Casas, cofres y códigos

| Paquete | Dirección | Formato exacto | Ejemplo real | Método |
|---|---|---|---|---|
| `hP` | S->C | `hP<id>\|<seudónimoCuenta>;<0\|1 en venta>` (+ `;<gremio>;<emblema>` si procede); sin dueño `hP<id>\|;<0\|1>` | `hP68\|;1`, `hP68\|Dctest1;0` | `HouseManager.java:35-79`; `HouseManager.kt:34` |
| `hL+` | S->C (solo al dueño) | `hL+\|<id>;<acceso>;<0\|1 en venta>;<precio>` | `hL+\|68;0;0;0`, `hL+\|68;0;1;3000000` | `HouseManager.java:80-90` |
| comprar | C->S | `GA500<celda>;97` | `GA500309;97` | `GameCase.java:1158-1164`; `House.java:159-166` |
| `hCK` | S->C | `hCK<id>\|<precio>` (compra: el `sale`; venta: el precio actual, 0 si no se vende) | `hCK68\|2000000`, `hCK68\|0` | `House.java:159-176`; `SocketManager.java:2332` |
| `hB` | C->S | `hB<precio>` (el servidor ignora el precio) | `hB2000000` | `GameClient.java:8333-8336`; `HouseManager.java:94-153` |
| respuesta a `hB` | S->C | `hV`, `As`, `hP`, `hL+` | | idem |
| vender / precio | C->S | `GA500<celda>;98` / `;108` | `GA500309;98` | `GameCase.java:1210-1217` |
| `hS` | C->S | `hS<precio>` | `hS3000000` | `GameClient.java:8347-8350`; `HouseManager.java:155-170` |
| respuesta a `hS` | S->C | `hV`, `hSK<id>\|<precio>`, `hP...;1`, `hL+\|<id>;<acceso>;1;<precio>` | `hSK68\|3000000` | idem |
| `hV` | S->C / C->S | `hV` | `hV` | `HouseManager.java:181` |
| `hQ` | C->S | `hQ<idPersonaje>`; el otro recibe `GA;2`, `GDM...` y `Im018;<nombreDelDueño>` | `hQ39` | `GameClient.java:8343-8346`; `HouseManager.java:289-300` |
| bloquear / cambiar código | C->S | `GA500<celda>;81` -> `KCK1\|8`; luego `KK1\|<8 cifras>` -> `KV` | `KCK1\|8`, `KK1\|12345678` | `GameCase.java:1129-1135`; `House.java:182-184`; `GameClient.java:8496-8520`; `HouseManager.java:185-193` |
| entrar | C->S | `GA500<celda>;84`: del dueño, entra; con otro dueño `KCK0\|8`; sin dueño entra | `KCK0\|8` | `House.java:148-157`; `GameCase.java:1136-1157` |
| enviar código | C->S | `KK0\|<8 cifras>`: bueno -> teletransporte y `KV`; malo -> `KKE` y `KV` | `KKE` | `House.java:56-65`; `GameClient.java:8496-8520` |
| `KV` | C->S / S->C | `KV` cierra el teclado | `KV` | `GameClient.java:8487`; `HouseManager.java:176` |
| cofre | C->S | `GA500<celda>;104`: dueño -> `ECK5`, `EL<contenido>`, `KV`; no dueño -> `KCK0\|8` | `ECK5` | `GameCase.java:1165-1190`; `Trunk.java:62-80, 176-190` |
| cofre: código | C->S | `GA500<celda>;105` -> `KCK1\|8`; `KK1\|<código>` -> `KV` (cambia el código de **la casa**) | | `GameCase.java:1191-1197`; `Trunk.java:48-60` |
| cofre de casa abierto con 153 | | `ECK5`, `EL...` sin código (código `-`) | | `GameCase.java:1198-1209` |

## Diferencias con el spec (resumen para T2 a T10)

- `GA;501`: dos valores tras el jugador (`celda,duración`), la manda `JobAction`; el cierre lo manda el cliente con `GKK<idAcción>`.
- `EMO+`: respuesta `EMKO+<guid>|<total>|<rareza>` (rareza 100); `EMO-`: `EMKO-<guid>` al vaciar; `EL`: sin rareza.
- Series: instantáneas; avisos `EA0`, `Ea1`, `Ea2`; `EcK` e `IO` una sola vez al final.
- `IO` con receta no válida: `IO<id>|-` sin plantilla.
- `Rr+`/`Rr-` van con signo y sin más campos; el montar exige nivel 60 y no avisa si falla.
- Cadena de montura: `montable` y `fecunda` son enteros (`1`/`0`, `10`/`0`).
- `Rd` pide con el id sin signo (propias) y `Rp` con signo (cercado); la respuesta lleva el id negativo.
- `WC` incluye el mapa actual a 0 y no acaba en `|`; `Wc` sí acaba en `|` e incluye el actual.
- Zaap: en Incarnam se abre pero no se puede viajar (mapas `noTeleport`); `WU` fallidos son siempre silencio salvo `WUE` por otra superárea.
- Zaapi: el orden de `As` y `Wv` es distinto del zaap (primero el cobro, después la desaparición y `Wv`).
- Casas: `hP` usa el seudónimo de la **cuenta**; `hCK` al vender lleva el precio actual (0 si no se vende).
- `KKE` va seguido de `KV`. El código de cofre no funciona (ver `docs/server-issues.md`).
- `Im06` sin parámetros al guardar posición.

## Verificación

- `pnpm --filter @dc/oracle-proxy start lint fixtures`: `OK 108 ficheros, 4665 registros`.
- `pnpm check`: biome, `tsc`, tokens, `dependency-cruiser` y `knip` en verde. Vitest: 2298 pasan y fallan 3 tests de UI por tiempo
  (`ChatFilters`, `InventoryPanel`, `TradeWindow`; en la primera pasada otros 7, también de UI) que pasan sueltos (11 de 11). El único
  fallo propio fue `job/harvest.jsonl` (el `YHQ` de la recolección choca con el parser de Héroes) y se firmó en `KNOWN_MALFORMED`.
  `pnpm check` reescribió `golden.test.ts.snap` (16 snapshots nuevos): se descartó con `git checkout`; lo regenera quien implemente los parsers.
- Contenedores del Docker de `server/` parados al terminar (`docker compose stop`).

## Dudas abiertas

- El golden `golden.test.ts` crea 16 snapshots nuevos al pasar `pnpm check`; se descartaron con `git checkout` y los regenera quien
  implemente cada parser (mismo criterio que el T1 del sprint 23).
- Pendientes de grabar con datos que el servidor local no da: `Ee~`, `EcEF`, errores de `Er*`/`Ef*`, compra con éxito de un cercado
  (hace falta un gremio de nivel 10 o más) y `Rs`.
