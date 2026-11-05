# ADR 0002: pasarela WebSocket delante del login y del game

| Campo | Valor |
|---|---|
| Estado | Aceptada (4-nov-2026). Propuesta del sprint aplicada sin firma: impacto acotado al servidor y a la pasarela |
| Fecha | 4-nov-2026 |
| Sprint y tarea | 35, T1 a T3 |
| Afecta a | Sprint 36 (`WebSocketTransport`), 37 (estáticos en el Caddy), 41 (informes de errores por la pasarela), 43 (publicación) |
| Código | `../../server/gateway/` (pasarela), `ProxyProtocolFilter.kt` en `../../server/game/src/game/filter/` y `../../server/login/src/org/starloco/locos/tool/packetfilter/` |

## Contexto

Un navegador no abre sockets TCP. El login (`:1135`) y el game (`:15555`) hablan TCP con MINA y
usan la IP del socket para el antiflood (`PacketFilter`), los baneos por IP (`AccountQueue.verify`)
y el control de multicuenta (`Account.currentIp`, que fija `AccountPackets.sendTicket`). Detrás de
una pasarela todas las conexiones llegarían desde su IP: un jugador que abriera 16 conexiones
banearía a todos.

## Decisión

1. **Pasarela aparte** (`server/gateway`, Kotlin con Ktor sobre Netty, un proceso y un contenedor
   propios) en lugar de un aceptador WebSocket dentro de MINA. El núcleo del servidor solo gana un
   filtro de unas 150 líneas; la pasarela se puede reiniciar, escalar o sustituir sin tocar el juego.
2. **Rutas**: `/login` va al login y `/game` al game. El host y el puerto del `AYK` se ignoran en el
   navegador: el cliente web abre `/game` y presenta el ticket como siempre. `/health` responde `ok`.
3. **Un mensaje de texto por paquete** en los dos sentidos:
   - navegador → servidor: el mensaje es la línea sin terminador; la pasarela añade `\n\0`. Se
     rechaza (cierre 1003) un mensaje binario, uno con `\0` o uno de más de `GATEWAY_MAX_MESSAGE`
     caracteres (8192). Los límites del servidor siguen valiendo: 1024 bytes UTF-8 en el login y
     16384 en el game (`bridge.md`, «Bytes en el cable»).
   - servidor → navegador: la pasarela trocea por `0x00` sobre bytes, decodifica UTF-8 por paquete y
     manda cada uno como un mensaje. Descarta los vacíos; **no** descarta la política XML que manda
     el servidor al abrir: lo hace el cliente, como en S5.
4. **IP real por PROXY v1.** La pasarela conecta al servidor desde `127.0.0.2`
   (`GATEWAY_SOURCE_ADDRESS`) y su primer envío es `PROXY TCP4|TCP6 <ip navegador> <ip servidor>
   <puerto> <puerto>\r\n`. `ProxyProtocolFilter`, el primero de la cadena MINA, solo la acepta desde
   las IP de `DEMONIS_PROXY_TRUSTED` (por defecto `127.0.0.2`) y para esas es obligatoria: retiene
   `sessionCreated` y `sessionOpened` hasta leerla (5 s como mucho; si no llega o no es válida, cierra
   sin que el handler sepa nada). Desde cualquier otra IP no se interpreta, así que nadie puede
   hacerse pasar por otro. Se usa una IP de loopback distinta de `127.0.0.1` para que el cliente de
   escritorio, el bot y los smokes sigan entrando directos por TCP sin cabecera.
   `ProxyProtocolFilter.remoteIp(session)` sustituye a `getRemoteAddress` en los cinco sitios que
   leían la IP del jugador.
5. **IP del navegador en la pasarela.** La del socket, salvo que quien conecte sea un proxy de
   `GATEWAY_TRUSTED_PROXIES` (por defecto `127.0.0.1` y `::1`, el Caddy): entonces la última entrada
   de `X-Forwarded-For`. Una cabecera que no es un literal IP cierra la conexión (1002).
6. **Límites en la pasarela**: `GATEWAY_MAX_PER_IP` conexiones abiertas a la vez por IP real (16:
   ocho héroes más el login y margen para reconexiones) y `GATEWAY_MAX_TOTAL` en total (4000); por
   encima, cierre 1013. `GATEWAY_ALLOWED_ORIGINS` filtra por `Origin` (vacío en local; el sprint 43
   pone el dominio). El antiflood de `PacketFilter` sigue igual, ahora por IP real.
7. **Cierre en los dos sentidos.** Si el servidor cierra el TCP, la pasarela cierra el WebSocket con
   1000. Si el navegador cierra el WebSocket o se cae, la pasarela cierra el TCP y el servidor ve el
   fin de sesión. Si la pasarela no llega al servidor, cierra con 1013.
8. **TLS fuera de la pasarela**: un Caddy (`docker compose --profile tls`) con certificado
   automático sirve `wss://pippop.shop/login`, `/game` y los estáticos del cliente web (sprint 37;
   dominio decidido el 4-nov-2026, otro con `PIPPOP_DOMAIN`). En local la pasarela escucha en
   `ws://127.0.0.1:8090` sin TLS.

## Códigos de cierre para el cliente (sprint 36)

| Código | Cuándo | Qué hace el cliente |
|---|---|---|
| 1000 | El servidor cerró la conexión | `closed(remote)` |
| 1002 | IP de origen ilegible | error de configuración del despliegue |
| 1003 | Mensaje rechazado (binario, `\0`, demasiado largo) | error de programación, como el `RangeError` de S6 |
| 1008 | `Origin` no admitido | error de configuración del despliegue |
| 1011 | Paquete del servidor de más de 4 MiB sin terminar | `closed(error)` |
| 1013 | Demasiadas conexiones de esa IP, o servidor caído | `refused`; la cola de S3 sigue aplicando |

## Alternativas descartadas

- **Aceptador WebSocket dentro de MINA**: MINA 2.2 no trae códec WebSocket. Habría que escribir el
  handshake y el troceo de frames en el núcleo, y el game y el login tendrían que hablar TLS o ir
  detrás de un proxy igualmente.
- **Paquete interno con la IP en lugar de PROXY v1**: obligaba a tocar el codec y el parser de los
  dos servidores y a reservar un prefijo de paquete. PROXY v1 es un estándar que entienden HAProxy y
  nginx, por si algún día sustituyen a la pasarela delante de otro servicio.
- **Confiar en `127.0.0.1`**: rompía las conexiones directas de escritorio, bot y smokes, que llegan
  desde esa misma IP sin cabecera.

## Consecuencias

- El servidor no cambia de protocolo de juego: un cliente TCP directo sigue funcionando igual.
- Los baneos por IP y la multicuenta ven la IP del navegador; detrás de la pasarela, la del
  navegador según el Caddy.
- El sprint 41 puede añadir a la pasarela una ruta para los informes de errores del cliente.
