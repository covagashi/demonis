# Informe del sprint 36: cliente en el navegador

**Estado:** HECHO (5-nov-2026). Ejecutor: Opus 5.5 (orquestador, sin subagentes).

## Qué se hizo

- **T1. `WebSocketTransport`** en `packages/net-web` (`@dc/net-web`), con la semántica S1 a S12
  de `docs/bridge.md` y 26 tests con una pasarela falsa (los de `NodeTcpTransport` adaptados, más
  apertura con el primer mensaje, cierres 1003, 1006, 1011 y 1013, y ocho héroes). La cola
  antiflood sigue en el cliente, por destino. El enlace pasa a `open` con el primer mensaje del
  servidor (la política XML), porque la pasarela acepta el WebSocket antes de conectar con el
  servidor; un 1013 antes de ese mensaje rechaza con `refused`.
- **T2. Puente web** en `apps/web/src/bridge.ts`: `net` es el `WebSocketTransport`, `store` va a
  `localStorage` (prefijo `pippop:`, mismas reglas y códigos que el `main` de Electron), `window`
  cambia el título de la pestaña y lo hace parpadear con `(!) ` mientras no tiene el foco. Sin
  `assets`, `updates` ni `importer`: el renderer ya los trataba como opcionales.
- **T3. Contraseñas:** no se guardan. El login guarda solo la cuenta y su formulario ya llevaba
  `autocomplete="username"` y `"current-password"`, así que el gestor del navegador la recuerda.
  Héroes recibe `unavailable` y enseña su aviso. Anotado en `docs/decisions.md` (sprint 36, 1).
- **T4. Destinos:** `createGatewayRoutes` (`packages/net-web/src/routes.ts`) traduce el rol
  `login` a `/login` y el `game` a `/game` de la pasarela, sea cual sea el `host:port` del `AYK`,
  con una tabla `byEndpoint` por si hay más de un game. Sin pasarela configurada, el build usa la
  del propio origen (`wss://pippop.shop`).
- **T5. Héroes:** un WebSocket por héroe con el mismo `MAX_SESSIONS` (test «eight heroes get
  eight sockets»).
- **T6.** `pnpm dev:web` (Vite en `http://127.0.0.1:5174`, pasarela `ws://127.0.0.1:8090`,
  `/assets/` desde `assets-out/` con `Range`) y `pnpm build:web` (`apps/web/dist`, código en
  `/app/`). CSP del build igual a la de Electron con `dca:` cambiado por el origen de los assets
  y la pasarela en `connect-src`; sin `unsafe-inline` ni `unsafe-eval`.
- **Bot:** con `DC_GATEWAY=ws://127.0.0.1:8090`, `createBotHarness` usa el `WebSocketTransport`.
- Reglas nuevas de `dependency-cruiser` para `net-web` y `apps/web`; documentación en
  `docs/bridge.md` («`WebSocketTransport`») y `docs/ARCHITECTURE.md`.
- **Arreglo del renderer:** `startAudio` no pasaba `assetsBaseUrl` al gestor de audio, que caía
  en su `dca://assets/audio/` por defecto. En escritorio coincidía y no se notaba; en el navegador
  los efectos de sonido no cargaban (`apps/desktop/src/renderer/audio/startAudio.ts`).
- **CSP:** `data:` en `connect-src` porque Firefox pide con `fetch` las texturas `data:` de Pixi
  (Chromium no lo hace y Electron no lo necesitaba).

## Comandos

```
pnpm check                                   exit 0; 466 ficheros, 3793 tests (26 de net-web, 11 de web)
pnpm build:web                               built in 6 s; index-*.js 2,5 MB (816 kB gzip)
DC_GATEWAY=ws://127.0.0.1:8090 pnpm bot enter --account dctest2
  OK enter dctest2 character=Dcdos(39) map=10000 phase=world
DC_GATEWAY=ws://127.0.0.1:8090 vitest --project e2e   (los 23 ficheros, en tres tandas)
  20 pasan; fallan sprint21-character, sprint23-social y sprint24-world, igual que por TCP
```

Partida automática con Playwright (`?test=1`, cuenta `dctest1`): login, servidor y personaje por la
UI, teletransporte al mapa 10000, mensaje en el chat, ventana de inventario y una pelea PvM entera
(`SPAWN 31,2,2`, ataque, colocación, turnos hasta el final). En `pnpm dev:web` y en el build con
`vite preview` (CSP estricta), en Chromium 1248 y Firefox 155 (Playwright 1.63):

```
[chromium] login en 410 ms · chat ok · inventario ok · pelea acabada en 25139 ms · OK
[firefox]  login en 698 ms · chat ok · inventario ok · pelea acabada en 29545 ms · OK
```

Héroes en Chromium: `dctest1` por la UI y `dctest2` y `dctest3` añadidos y conectados; las tres
filas en `connected` y `stats().live` = `h1, h2, h3` (un WebSocket por héroe).

Capturas en `sprint-36/`: `chromium-pelea-build.png`, `firefox-inventario-build.png`,
`firefox-mapa-dev.png` y `chromium-heroes-3.png`.

## Desviaciones y decisiones

- El enlace se abre con el primer mensaje del servidor, no con el `open` del WebSocket (decisión 2
  del sprint 36 en `docs/decisions.md`). El detalle de `error` es `WS<código>`.
- `localStorage` y no IndexedDB (decisión 3). El código del build va a `/app/` para no chocar con
  los recursos en `/assets/` (decisión 4).
- `apps/web` monta el renderer de `apps/desktop` tal cual (lo importa `src/main.ts` después de
  instalar `window.dc`); no se ha movido el renderer a un paquete propio. Las reglas de
  `dependency-cruiser` solo le dejan tocar `src/renderer/`, el contrato C2 y, en la configuración
  de Vite, `assetsPath.ts`.
- El aviso «servidor caído» del login sigue enseñando `127.0.0.1:1135` (el destino lógico de la
  sesión) y no la URL de la pasarela.
- e2e: los fallos de `sprint04`, `sprint19` y los cuatro `sprint20` venían de un personaje de más
  en `dctest1` (`Tinstastaand`, id 46). Apartado de forma reversible (servidor 99 y reinicio de
  login y game), los siete pasan por WebSocket; después se devolvió al servidor 2. Los tres que
  siguen fallando lo hacen igual por TCP. Todo anotado en `docs/backlog.md` («Sprint 36»).
- Se instaló el Firefox de Playwright 1.63 (`playwright install firefox`) para la prueba.

## Pendiente

- Nada del sprint. Para el 37: publicar `assets-out` con caché. Para el 38: el bundle de 2,5 MB.
  Para el 39: pasar el guion de la partida en el navegador a `test:ui` sin Electron.
