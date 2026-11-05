# Sprint 35: pasarela WebSocket

**Estado:** HECHO (4-nov-2026, informe en `reports/sprint-35.md`). Fase W1 de `../../docs/hoja-de-ruta.md`. **Depende de:** nada.
**Ejecutor:** OPUS. Es un contrato nuevo entre cliente y servidor del que dependen los demás sprints.

## Objetivo

Que un navegador pueda hablar con el login y el game, que siguen en TCP con MINA, a través de
WebSocket con TLS, sin que el servidor pierda la IP real de cada jugador.

## Lectura

- `../docs/bridge.md` (semántica S1 a S12 del transporte, cola antiflood).
- `../../server/README.md` y `../../server/docker-compose.yml`.
- `../../server/login/src/org/starloco/locos/login/LoginServer.kt` y
  `../../server/game/src/game/GameServer.kt` (aceptadores MINA).
- Dónde usa el servidor la IP del cliente: `PacketFilter`, baneos por IP y control de
  multicuenta (buscar `getRemoteAddress` en `../../server/`).

## Tareas

- **T1. Diseño** en `../docs/adr/`: pasarela aparte (proceso propio en `../../server/gateway/`,
  Kotlin con Netty o Ktor) frente a aceptador WebSocket dentro de MINA. Propuesta: pasarela aparte,
  para no tocar el núcleo. Una ruta por destino (`/login`, `/game`), un mensaje de texto por paquete
  (sin el `0x00`, que añade la pasarela) y cierre limpio en los dos sentidos.
- **T2. IP real.** La pasarela pasa la IP del navegador al servidor (cabecera PROXY v1 en el
  primer envío TCP, o un paquete interno que solo acepta desde la red de Docker). El servidor la usa
  en lugar de la del socket en todos los sitios de la lectura. Solo se acepta desde la IP de la
  pasarela configurada.
- **T3. Antiflood y límites.** Límite de conexiones por IP y de tamaño de mensaje en la
  pasarela; el antiflood del servidor sigue funcionando con la IP real.
- **T4. Docker.** Servicio `gateway` en `docker-compose.yml`, más un proxy con TLS (Caddy) que
  sirve también los estáticos del sprint 37. En local, `ws://127.0.0.1:<puerto>` sin TLS.
- **T5. Tests**: unitarios de la pasarela (troceo, cierre, límites) y uno de integración contra el
  Docker con un cliente WebSocket de prueba que hace login y entra al game.

## Comprobaciones

- `./gradlew build detekt` en verde.
- Dos clientes desde la misma pasarela con IP distintas simuladas no se banean entre sí; un
  baneo por IP afecta solo a la IP real.
- Docker arriba: login y entrada al game por WebSocket.
