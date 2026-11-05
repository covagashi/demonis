# Informe del sprint 35: pasarela WebSocket

**Estado:** HECHO (4-nov-2026). Ejecutor: Opus 5.5 (orquestador, sin subagentes).

## Qué se hizo

- **T1. Diseño:** `docs/adr/0002-pasarela-websocket.md`. Pasarela aparte en `server/gateway`
  (Kotlin, Ktor 3.1.3 sobre Netty), rutas `/login` y `/game`, un mensaje de texto por paquete
  (la pasarela pone el `\n\0` y quita el `\0`), cierre en los dos sentidos y tabla de códigos de
  cierre para el sprint 36.
- **T2. IP real:** cabecera PROXY v1. La pasarela conecta desde `127.0.0.2` y
  `ProxyProtocolFilter` (primer filtro MINA del login y del game) solo la acepta desde
  `DEMONIS_PROXY_TRUSTED`; para esas IP es obligatoria y retiene `sessionCreated` hasta leerla.
  `ProxyProtocolFilter.remoteIp` sustituye a la IP del socket en `GameHandler`, `GameClient`,
  `AccountPackets.sendTicket`, `LoginHandler` y `AccountQueue.verify`. La IP de la pasarela sale de
  `X-Forwarded-For` solo si quien conecta es un proxy de confianza (el Caddy).
- **T3. Límites:** 16 conexiones abiertas por IP real y 4000 en total, 8192 caracteres por mensaje,
  sin binarios ni `\0`, 4 MiB por paquete del servidor, filtro opcional por `Origin`. El antiflood
  del servidor sigue igual, ahora por IP real.
- **T4. Docker:** servicio `gateway` (`ws://127.0.0.1:8090`, sale con `docker compose up -d`) y
  `caddy` con TLS bajo el perfil `tls` (`docker/caddy/Caddyfile`, sirve también `apps/web/dist`).
  `server/README.md` lo explica.
- **T5. Tests:** 5 del filtro con un aceptador MINA real (`game/test/game/filter/`), 12 de la
  pasarela (`gateway/test/`, troceo, UTF-8 partido, cabecera, límites, cierres) y 2 de integración
  (`gateway/itest/`, `./gradlew :gateway:integrationTest`).

## Comandos

```
./gradlew build detekt                      BUILD SUCCESSFUL (17 tests nuevos, 0 saltados)
docker compose up -d --build                login, game, gateway healthy
./gradlew :gateway:integrationTest
  AYK: AYK127.0.0.1:15555;3
  GM: GM|+155;1;0;30;Mully;9;91^100;...
  GatewayIT > login y entrada al game por WebSocket() PASSED
  GatewayIT > el antiflood banea la IP real y no la de la pasarela() PASSED
python3 tools/smoke/demonis_smoke.py        PASS (TCP directo sin pasarela, sin cambios)
```

Logs: el login registra `la ip 198.51.109.66 ha sido baneada por intentos fraudulentos` (la IP
simulada, no `127.0.0.2`) y el game `sl1 > 198.51.118.10` en `AccountIpConnect`.

## Desviaciones y decisiones

- La pasarela no filtra la política XML del servidor: la descarta el cliente, como en S5 de
  `docs/bridge.md`, para que la pasarela no sepa nada del juego.
- `ProxyProtocolFilter` está copiado en login y game (no comparten módulo, como `PacketFilter`).
- La prueba de integración usa IP de documentación aleatorias (`198.51.x.y`) porque el antiflood
  recuerda los baneos hasta reiniciar.
- El Caddy no se ha arrancado: necesita un dominio y los puertos 80 y 443. Se comprueba en el
  sprint 43 (publicación). `docker compose --profile tls config` valida el servicio.

## Añadido tras cerrar (4-nov-2026, pedido del usuario)

- **Multicuenta:** 3 cuentas conectadas a la vez por IP real en el game, contando Héroes. El
  game rechaza la cuarta con `ATEi` (`AccountsPerIp.kt`, `options.maxAccountsPerIp`, loopback
  exento); el cliente lo parsea (`reason: "ipLimit"`), lo enseña en el login y Héroes abre 3
  sesiones por defecto. Golden real en `fixtures/golden/account/ticket-ip-limit.jsonl` y prueba de
  integración `la cuarta cuenta de una IP se rechaza con ATEi` (PASSED; la misma cuenta entra desde
  otra IP).
- **Dominio:** `pippop.shop`, por defecto en el Caddy (`PIPPOP_DOMAIN`) y anotado en el sprint 43.

## Pendiente

- Nada del sprint. El 36 usa los códigos de cierre de la tabla del ADR.
