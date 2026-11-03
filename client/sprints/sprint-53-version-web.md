# Sprint 53: versión web

**Estado:** PENDIENTE. Fase F11. **Depende de:** sprints 48 y 49 (sin assets ni contenido de Ankama).
**Ejecutor:** SONNET; OPUS para la pasarela.

## Objetivo

Publicar Pippop en el navegador para medir si engancha. Decidido por el usuario el
3-nov-2026: la web pública espera a que terminen F7 y F8. Antes solo cabe una prueba
cerrada por invitación. Steam queda fuera de los sprints: solo se planifica si la web
funciona (ver "Ideas por valorar" en `../../docs/hoja-de-ruta.md`).

## Preguntas para el usuario al empezar

1. Dónde se publica la web: dominio propio, itch.io o un portal de juegos de navegador.
2. Cuenta en el navegador: la misma del juego o acceso con un proveedor externo.
3. Qué métricas se recogen para saber si funciona (por ejemplo, retención a 7 días).

## Tareas

- **T1. Pasarela WebSocket con TLS** delante del login y del game, que siguen en TCP con
  MINA. Pasa la IP real del jugador al servidor: el `PacketFilter` banea por IP y, sin
  ella, vería a todos con la de la pasarela.
- **T2. `WebSocketTransport`** en el cliente, con la semántica de `docs/ipc.md` (S1 a S11)
  y los mismos tests que `NodeTcpTransport`.
- **T3. Build web** de `apps/` sin Electron: una variante de `window.dc` para el navegador
  (versión, rutas de assets, sin actualizador) y su configuración de Vite.
- **T4. Assets por HTTP** con caché, compresión y carga bajo demanda; medir la descarga de
  la primera partida.

## Comprobaciones

- El bot de `tools/bot` juega una sesión completa contra el Docker a través de la pasarela.
- Dos jugadores desde la misma pasarela no se banean entre sí.
- `pnpm check` y `./gradlew build detekt` en verde.
