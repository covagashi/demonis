# Sprint 36: cliente en el navegador

**Estado:** HECHO (4-nov-2026, informe en `reports/sprint-36.md`). Fase W2. **Depende de:** sprint 35.
**Ejecutor:** SONNET; OPUS revisa `WebSocketTransport` (contrato C1).

## Objetivo

Jugar a Pippop completo desde un navegador de escritorio, con el mismo renderer y la misma lógica
que el exe, contra el Docker a través de la pasarela.

## Lectura

- `../docs/bridge.md` y `../docs/ARCHITECTURE.md`.
- `../apps/desktop/src/preload/api.ts` (`DcBridge`, lo único que el renderer pide a Electron).
- `../packages/net-node/src/nodeTcpTransport.ts` y sus tests.
- `../apps/desktop/electron.vite.config.ts` y `electron.vite.csp.ts`.
- `../apps/desktop/src/main/sessionHost.ts` (modo Héroes: hasta 8 enlaces).

## Tareas

- **T1. `WebSocketTransport`** en un paquete nuevo `packages/net-web`, con la semántica S1 a S12 de
  `../docs/bridge.md` y los mismos tests que `NodeTcpTransport` (adaptados a un servidor WebSocket
  falso). La cola antiflood va en el cliente por destino, como ahora.
- **T2. Puente web.** `apps/web` (Vite) monta el mismo renderer con un `DcBridge` de navegador:
  `store` en IndexedDB (o `localStorage` para lo pequeño), `window` con `document.title`, `hasFocus`
  y parpadeo del título, `assetsBaseUrl` por configuración. Sin `assets`, `updates` ni `importer`:
  la UI que los usa se oculta si faltan (ya son opcionales).
- **T3. Contraseñas.** Sin almacén seguro en el navegador: se guarda solo el nombre de cuenta y
  el formulario de login se marca para que lo rellene el gestor de contraseñas del navegador. Se
  documenta en `../docs/decisions.md`.
- **T4. Destinos.** El login devuelve la IP del game (`AYK`); el cliente web la traduce a la ruta
  `/game` de la misma pasarela. Lo hace una tabla de configuración, no el código del protocolo.
- **T5. Modo Héroes** con varios WebSocket, uno por héroe, y el mismo límite de 8.
- **T6. `pnpm dev:web`** y `pnpm build:web`, con la CSP equivalente a la de Electron.

## Comprobaciones

- `pnpm check` en verde, con los tests de `net-web`.
- El bot de `tools/bot` juega una sesión completa con `WebSocketTransport` contra el Docker.
- Partida a mano en Chromium y Firefox: login, mapa, combate, inventario y chat.
