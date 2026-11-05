# Arquitectura

El cliente es una aplicación web: se juega en el navegador (desde el 3-nov-2026) y se publica como
sitio estático junto a la pasarela WebSocket del servidor. La retirada de Electron se hizo en el
sprint 43; su historia está en `sprints/`.

## Vista general

```
┌──────────────────────────── apps/web (navegador) ────────────────────────────────┐
│ renderer (Chromium, Firefox o Safari)                                            │
│   game-core   estado por sesión + máquinas (login, mapa, pelea, intercambio…)    │
│   world       PixiJS v8: mapa, actores, efectos (solo la sesión activa)          │
│   ui          React 19: HUD, ventanas, paneles Demonis, panel Héroes             │
│        │                                                                         │
│        ▼  DcBridge = window.dc (bridge.ts): net, store, secrets, window          │
│   WebSocketTransport ── una conexión por enlace (h1..h8)                         │
│        │  WebSocket (un mensaje por línea)                                       │
└────────┼─────────────────────────────────────────────────────────────────────────┘
         ▼
   pasarela WebSocket (sprint 35) ──► servidor Kotlin: login :1135 · game :15555
          ▲ recursos: HTTP con service worker (sprint 37, docs/assets-web.md)
          assets-out/ (generado offline por tools/pipeline desde los SWF de Demonis)
```

## Paquetes (pnpm workspaces)

| Paquete | Responsabilidad | Puede importar | Prohibido |
|---|---|---|---|
| `packages/protocol` | Framing, cifrado de login, parsers y emisores AKS tipados, registro de paquetes | nada del proyecto | DOM, React, Pixi, `node:*` |
| `packages/game-core` | Estado por sesión (reducers puros), máquinas de estado, reglas (rejilla, caminos, LdV, zonas), datos de lang | `protocol` | DOM, React, Pixi |
| `packages/assets-runtime` | Carga de manifests/atlas (`TileLibrary` sobre Pixi, sprint 12; `SpriteLibrary` de sprites, jinetes y accesorios con páginas por animación, sprint 13), caché y memoria de vídeo por dueños | `game-core` (tipos) | React |
| `packages/effects-vm` | Máquina de efectos de los hechizos procedurales (sprint 09, ADR 0001): ejecuta `program.json` y devuelve por paso las hojas con matriz, color y máscaras | nada del proyecto | DOM, React, Pixi, `node:*` en `src/`; ser importado por `protocol`, `game-core`, `net-node`, `assets-runtime` o `ui` |
| `packages/world` | Escena Pixi: capas, cámara, actores (sprint 13: `ActorView`, `PartsClip`, tinte por zonas y accesorios), efectos, picking. Contrato en `packages/world/README.md`; el modelo que dibuja (`WorldModel`) lo define y lo produce `game-core` | `game-core`, `assets-runtime`, `effects-vm` (sprint 18) | `protocol` (no conoce paquetes), React |
| `packages/ui` | Sistema de diseño React (ventanas, botones, listas, tooltips, 9-slice) y paneles | `game-core` (tipos y selectores) | `protocol`, Pixi |
| `packages/net-node` | Transporte TCP de Node para herramientas (`NodeTcpTransport`) | `protocol`, `game-core`, `node:*` | DOM, React, Pixi; ser importado por `packages/*` o por `apps/web` |
| `packages/net-web` | Transporte del navegador sobre la pasarela WebSocket (`WebSocketTransport`, sprint 36) y tabla de destinos (`createGatewayRoutes`) | `protocol`, `game-core` | DOM más allá de `WebSocket`, React, Pixi, `node:*` |
| `apps/web` | Cliente en el navegador (sprint 36, único cliente desde el sprint 43): Vite monta el renderer con un `DcBridge` web (`src/bridge.ts`: `net-web`, `localStorage`, título de la pestaña, sin `assets`, `updates` ni `importer`) y el service worker de los recursos (`src/sw/`, sprint 37, `docs/assets-web.md`). El renderer está en `src/renderer/`; el contrato del puente, en `src/contract/` (`api.ts`, `limits.ts`) | `net-web`, `game-core` y los paquetes de render | `net-node`, `node:*` en `src/` |
| `tools/oracle-proxy` | Proxy TCP que graba sesiones del cliente Flash ↔ Demonis | `protocol` | (ninguno) |
| `tools/bot` | Cliente headless CLI (sin UI) para e2e y diagnóstico; con `DC_GATEWAY` va por la pasarela WebSocket (sprint 36) | `protocol`, `game-core`, `net-node`, `net-web` | DOM |
| `tools/pipeline` | SWF → SVG/PNG/WebP/JSON (Node + PHP `arakne/swf`) | (ninguno) | ser importado por el runtime |
| `tools/world-review` | Arnés de revisión visual del mundo (sprint 12): Vite y Chromium de Playwright con WebGL dibujan mapas reales con `@dc/world` y guardan capturas en `assets-out/_build/review/`; `compare` las compara con las del cliente Flash (T8) | `world`, `game-core`, `assets-runtime` | ser importado por nadie; no se distribuye |

La regla de capas se comprueba con `dependency-cruiser` en `pnpm check`. El puente y el transporte
(semántica, cola antiflood, cierre, errores): `docs/bridge.md`.

## Flujo de datos de una sesión

```
Pasarela WebSocket ─línea─► WebSocketTransport ─► bridgeTransport ─► protocol.parse() ─► Packet tipado
   ─► session.dispatch(packet) ─► reducer de game-core ─► nuevo SessionState
   ─► world.sync(selectores) / ui (useSession(selector))
Acción del jugador ─► game-core intent (p. ej. moveTo(cell)) ─► protocol.emit() ─► WebSocket ─► pasarela
```

- El parseo ocurre en el renderer, así que los tests de `protocol` y `game-core` corren sin
  navegador. El transporte solo entrega líneas.
- **Las intenciones** (`moveTo`, `castSpell`, `passTurn`…) son la única puerta para enviar
  datos. La UI nunca construye cadenas de paquete.

## Modo Héroes (diseño desde el día 0)

- Hasta **8** sesiones (héroes) a la vez, cada una con un `sessionId` estable (`h1`..`h8`).
- En el renderer: `heroes: Map<sessionId, SessionStore>` + `activeSessionId`.
- `world` dibuja **solo la sesión activa**. Las demás siguen procesando paquetes en segundo
  plano, así que al cambiar de héroe la escena se reconstruye desde su estado, sin pedir nada
  al servidor.
- La UI recibe `sessionId` explícito en cada panel. Nada de singletons globales de
  "el personaje".
- Las reglas de grupo, el seguimiento del maestro y el turno en pelea están en
  `game-core/heroes/` (sprints 21–22).

## Assets

- `tools/pipeline` produce `assets-out/` (no versionado): `manifest.json` con versión y
  hashes, atlas WebP 1x/2x, JSON de animaciones, `lang/*.json` y `maps/*.json`.
- El navegador los pide por HTTP desde el origen de `assetsBaseUrl`, con el service worker delante
  (`docs/assets-web.md`). El despliegue los publica junto al sitio (`docs/release.md`).
- El runtime nunca abre un SWF.
- Sprites (sprint 08): personajes, monturas y jinetes en modo piezas (una textura por pieza,
  pista de matrices por frame, máscaras blancas de zona, huecos de accesorio) con las líneas de
  tiempo anidadas como `subs` de reproducción propia, igual que los MovieClip de Flash; el resto
  horneado por ticks. Contrato en `tools/pipeline/src/sprites/README.md` y C6.
- Hechizos (sprint 09): los efectos de línea de tiempo se hornean a frames; los procedurales, los
  paramétricos desviados y los horneados aproximados (`needsProgram`) publican además `program.json`
  con sus hojas como piezas, que ejecuta `packages/effects-vm` en runtime (el sprint 18 pinta sus
  `VisibleClip`). Los 7 objetos procedurales de mapa usan el mismo formato en `tiles/programs/`.
  Contrato en `tools/pipeline/src/spells/README.md`, ADR 0001 y C6.

## Decisiones (ADR resumidos)

| # | Decisión | Motivo |
|---|---|---|
| 1 | Electron y no navegador (superada en el sprint 43) | Al principio, TCP nativo sin pasarela y Chromium idéntico en todos los PCs. Con la pasarela WebSocket (sprint 35) y el cliente web (sprint 36) dejó de hacer falta |
| 2 | PixiJS v8 con WebGL2 (WebGPU opcional) | Rendimiento probado en isométrico 2D; WebGPU no es obligatorio |
| 3 | React solo para la UI, Pixi solo para el mundo | Cada herramienta en lo suyo; la UI densa es mucho más rápida en DOM |
| 4 | Reducers puros en `game-core` | Testables sin UI; deterministas; fáciles de seguir para cualquier agente |
| 5 | Atlas raster desde un SVG maestro | Lo más simple que funciona; el SVG permite regenerar a otra escala o pasar a vectorial (Vello) más adelante |
| 6 | Biome (lint + formato) | Una sola herramienta, rápida y sin configuración extensa |
| 7 | pnpm workspaces | Monorepo estricto, instalación reproducible con lockfile |
| 8 | Navegador como único cliente; Electron retirado (sprint 43) | El juego se publica como web (decisión del usuario, 3-nov-2026); una sola superficie que mantener y probar |
