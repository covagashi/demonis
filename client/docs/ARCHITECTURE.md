# Arquitectura

## Vista general

```
┌──────────────────────────── apps/desktop (Electron) ─────────────────────────────┐
│ main (Node)                                                                      │
│   SessionHost ── NodeTcpTransport: hasta 8 enlaces (h1..h8), login → game        │
│   AssetServer ── protocolo `dca://` que sirve assets-out/ (atlas, JSON)          │
│   Ventana única · atajos globales · persistencia (equipos, ajustes)              │
│        │  IPC tipado (contextBridge, sin nodeIntegration)                        │
│ preload ──► window.dc = { version, net, store, secrets, window, assetsBaseUrl }  │
│        ▼                                                                         │
│ renderer (Chromium)                                                              │
│   game-core   estado por sesión + máquinas (login, mapa, pelea, intercambio…)    │
│   world       PixiJS v8: mapa, actores, efectos (solo la sesión activa)          │
│   ui          React 19: HUD, ventanas, paneles Demonis, panel Héroes             │
└──────────────────────────────────────────────────────────────────────────────────┘
          ▲ assets-out/ (generado offline por tools/pipeline desde los SWF de Demonis)
```

## Paquetes (pnpm workspaces)

| Paquete | Responsabilidad | Puede importar | Prohibido |
|---|---|---|---|
| `packages/protocol` | Framing, cifrado de login, parsers y emisores AKS tipados, registro de paquetes | nada del proyecto | DOM, React, Pixi, Electron, `node:*` |
| `packages/game-core` | Estado por sesión (reducers puros), máquinas de estado, reglas (rejilla, caminos, LdV, zonas), datos de lang | `protocol` | DOM, React, Pixi, Electron |
| `packages/assets-runtime` | Carga de manifests/atlas (`TileLibrary` sobre Pixi, sprint 12; `SpriteLibrary` de sprites, jinetes y accesorios con páginas por animación, sprint 13), caché y memoria de vídeo por dueños | `game-core` (tipos) | React |
| `packages/effects-vm` | Máquina de efectos de los hechizos procedurales (sprint 09, ADR 0001): ejecuta `program.json` y devuelve por paso las hojas con matriz, color y máscaras | nada del proyecto | DOM, React, Pixi, Electron, `node:*` en `src/`; ser importado por `protocol`, `game-core`, `net-node`, `assets-runtime` o `ui` |
| `packages/world` | Escena Pixi: capas, cámara, actores (sprint 13: `ActorView`, `PartsClip`, tinte por zonas y accesorios), efectos, picking. Contrato en `packages/world/README.md`; el modelo que dibuja (`WorldModel`) lo define y lo produce `game-core` | `game-core`, `assets-runtime`, `effects-vm` (sprint 18) | `protocol` (no conoce paquetes), React |
| `packages/ui` | Sistema de diseño React (ventanas, botones, listas, tooltips, 9-slice) y paneles | `game-core` (tipos y selectores) | `protocol`, Pixi |
| `packages/net-node` | Transporte TCP de Node para main y herramientas (`NodeTcpTransport`) | `protocol`, `game-core`, `node:*` | DOM, React, Pixi; ser importado por `packages/*` o por el renderer y el preload de `apps/desktop` |
| `packages/net-web` | Transporte del navegador sobre la pasarela WebSocket (`WebSocketTransport`, sprint 36) y tabla de destinos (`createGatewayRoutes`) | `protocol`, `game-core` | DOM más allá de `WebSocket`, React, Pixi, Electron, `node:*` |
| `apps/web` | Cliente en el navegador (sprint 36): Vite monta el renderer de `apps/desktop` con un `DcBridge` web (`src/bridge.ts`: `net-web`, `localStorage`, título de la pestaña, sin `assets`, `updates`, `importer` ni contraseñas) y el service worker de los recursos (`src/sw/`, sprint 37, `docs/assets-web.md`) | `net-web`, `game-core`; de `apps/desktop`, solo `src/renderer/`, `preload/api.ts` y `shared/ipc.ts` (y `main/assetsPath.ts` en la config de Vite) | `net-node`, `node:*` en `src/` |
| `apps/desktop` | Electron main/preload/renderer, une todo. En el `main`, `src/main/assetsPath.ts` resuelve el protocolo `dca://` (sprint 12, T7). En el renderer, `src/renderer/world/` (`WorldHost`: un `WorldView` y una `TileLibrary` por ventana, estados vacío, cargando y error) y `src/renderer/session/` (registro provisional de sesiones y sesión activa, hasta el roster del sprint 19) | todo | (ninguno) |
| `tools/oracle-proxy` | Proxy TCP que graba sesiones del cliente Flash ↔ Demonis | `protocol` | (ninguno) |
| `tools/bot` | Cliente headless CLI (sin UI) para e2e y diagnóstico; con `DC_GATEWAY` va por la pasarela WebSocket (sprint 36) | `protocol`, `game-core`, `net-node`, `net-web` | DOM |
| `tools/pipeline` | SWF → SVG/PNG/WebP/JSON (Node + PHP `arakne/swf`) | (ninguno) | ser importado por el runtime |
| `tools/release` (`@dc/release`) | Publicación (`publish`, `diff`), servidor local de pruebas con `Range` y fallos inyectables (`serve`) y, en T6, el escáner del paquete. Sprint 31 | `node:*` | ser importado por cualquier paquete de runtime; importar el proyecto |
| `tools/world-review` | Arnés de revisión visual del mundo (sprint 12): Vite y Chromium de Playwright con WebGL dibujan mapas reales con `@dc/world` y guardan capturas en `assets-out/_build/review/`; `compare` las compara con las del cliente Flash (T8) | `world`, `game-core`, `assets-runtime` | ser importado por nadie; no se distribuye |

La regla de capas se comprueba con `dependency-cruiser` en `pnpm check`. Transporte e IPC
(semántica, política de destinos, seguridad): `docs/ipc.md`.

## Flujo de datos de una sesión

```
TcpConnection (main) ─bytes─► framing (\0) ─string─► IPC ─► protocol.parse() ─► Packet tipado
   ─► session.dispatch(packet) ─► reducer de game-core ─► nuevo SessionState
   ─► world.sync(selectores) / ui (useSession(selector))
Acción del jugador ─► game-core intent (p. ej. moveTo(cell)) ─► protocol.emit() ─► IPC ─► TCP
```

- El parseo ocurre en el renderer (así los tests de `protocol` y `game-core` corren sin Electron).
  `main` solo trocea por `\0` y reenvía cadenas.
- **Las intenciones** (`moveTo`, `castSpell`, `passTurn`…) son la única puerta para enviar
  datos. La UI nunca construye cadenas de paquete.

## Modo Héroes (diseño desde el día 0)

- `SessionHost` admite hasta **8** conexiones simultáneas; cada una tiene un `sessionId` estable.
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
- En desarrollo, Electron lo sirve con el protocolo `dca://`. En distribución se empaqueta
  aparte (por versión), para no inflar el instalable.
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
| 1 | Electron y no navegador | TCP nativo sin pasarela, Chromium idéntico en todos los PCs |
| 2 | PixiJS v8 con WebGL2 (WebGPU opcional) | Rendimiento probado en isométrico 2D; WebGPU no es obligatorio |
| 3 | React solo para la UI, Pixi solo para el mundo | Cada herramienta en lo suyo; la UI densa es mucho más rápida en DOM |
| 4 | Reducers puros en `game-core` | Testables sin UI; deterministas; fáciles de seguir para cualquier agente |
| 5 | Atlas raster desde un SVG maestro | Lo más simple que funciona; el SVG permite regenerar a otra escala o pasar a vectorial (Vello) más adelante |
| 6 | Biome (lint + formato) | Una sola herramienta, rápida y sin configuración extensa |
| 7 | pnpm workspaces | Monorepo estricto, instalación reproducible con lockfile |
