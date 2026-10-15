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

