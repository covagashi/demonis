# Sprint 31, T5: actualizador de la app por plataforma

Fecha: 28-oct-2026. Ejecutor: `s31_t5` (Sonnet). Estado: HECHO.

## Qué se hizo

- `apps/desktop/src/main/updates/updatePolicy.ts`: `updatePolicy(...)` (pura, tabla del sprint) y `readPolicyInputs`/`readReleaseInfo`
  (leen `resources/dc-release.json`, `resources/package-type`, `APPIMAGE` y `fs.access(W_OK)` del fichero y de su carpeta).
- `updates/Updater.ts`: `createUpdater({ autoUpdater, clock, sessionsConnected, mode, baseUrl, openExternal, fetchJson, ... })` con
  los estados `idle | checking | downloading | ready | available | error | disabled`, comprobación a los 30 s y cada 6 h,
  `restartNow`, `later`, `openDownload` y `downloadKey`. Registro solo con nombres de evento, versiones y códigos cortos de error.
- `updates/baseUrl.ts`: `normalizeBaseUrl` e `isAllowedUpdateUrl` (`https://`, o `http://` a `127.0.0.1`/`localhost`).
- `updates/updatesHandlers.ts` (canales `dc:updates:*` con comprobación de remitente) y `updates/createAppUpdater.ts` (pegamento con
  `electron`/`electron-updater`; no se prueba con vitest, lo cubre el e2e de T8).
- `main/index.ts`: crea el actualizador en `ready` (antes de la ventana) y registra los manejadores y el reenvío de estado en `createWindow`.
- `shared/ipc.ts`: canales y tipos `UpdateStatus`, `UpdateMode`, `UpdateState`, `UpdatesStatusResult`. `preload`: `window.dc.updates`.
- Tras `git merge main` (T3 ya había añadido `SessionHost.activeSessions()` y `--update-base-url` normalizado): se usan los de T3, se retiró mi
  `connectedCount()` y mi `normalizeBaseUrl` (el actualizador usa `main/assets/baseUrl.ts`; `updates/baseUrl.ts` conserva solo `isAllowedUpdateUrl`).
- Docs: `docs/ipc.md` (canales y sección `dc:updates:*`), `docs/CONTRACTS.md` (fila de cambios de C2). `knip.jsonc`: `electron-updater` ya
  no está en `ignoreDependencies`.

## Comandos y salida

```
pnpm exec vitest run --project desktop  -> tras ajustar args.test.ts (campo nuevo updateBaseUrl): 55 ficheros en verde
pnpm exec tsc --noEmit -p apps/desktop  -> sin errores
(apps/desktop) pnpm build               -> verde; out/main/index.js importa electron-updater por defecto
pnpm check (antes y después del merge de main) -> exit 0; tras el merge 436 ficheros, 3564 tests
```

Tests nuevos (`apps/desktop/test/main/updates/`): `updatePolicy table`, `updater checks after 30s and every 6h`,
`updater never restarts by itself`, `restartNow requires renderer call`, `restartNow is ignored in notify mode`,
`notify mode never downloads`, `openDownload only opens urls under base`, `openDownload picks platform arch and package type`,
`updater reports connected sessions count`, `updater disabled in dev`, más cuatro de apoyo (base inválida, `later`, errores como
código corto, `setFeedURL`, remitente en los manejadores) y `normalizeBaseUrl`.

## Desviaciones y decisiones

- `window.dc.updates` es **opcional** en `DcBridge` (el sprint dice «miembros opcionales»): los dobles de test no tienen que
  declararlo. El preload siempre lo expone; T7 debe usar `window.dc.updates?.`.
- `UpdateStatus` lleva `dismissed` (tras `later()`, hasta la siguiente comprobación) y `errorCode` (código corto de Node o de
  electron-updater, o `unknown`; nunca mensajes ni rutas).
- «Sesiones conectadas» = `SessionHost.activeSessions()` (entran al pedir `open`, salen en `closed`). Es la aproximación
  conservadora (cuenta también las que están conectando).
- Si la base de actualizaciones no es válida (`dc-release.json` ausente o con esquema no admitido) el modo efectivo es `disabled`.
- Con la descarga en curso o terminada no se vuelve a comprobar (se reprograma a 6 h).
- `later()` solo actúa en `ready` y `available`. `openDownload()` solo en `notify`; en `auto` no hace nada.
- `autoInstallOnAppQuit = true` en `auto` (instala al salir, que es acción del usuario); el reinicio inmediato exige `restartNow()`.
- No hay prueba dentro de Electron real de `electron-updater` (importarlo en Node falla por falta de `app`): queda para T8.

## Dudas

Ninguna abierta.

## Para las tareas siguientes

- T7 (aviso): `window.dc.updates?.status()` y `onStatus(cb)` entregan `UpdateStatus = { state, mode, version, progress,
  sessionsConnected, dismissed, errorCode }`. Mostrar el aviso en `ready` (mode `auto`) y `available` (mode `notify`) si `!dismissed`.
  `sessionsConnected` se lee en cada `status()`; no se empuja al cambiar, así que conviene releerlo al abrir el diálogo de reinicio.
  Con sesiones conectadas, el `Dialog` de confirmación es del renderer: `restartNow()` no pregunta.
- T8: lanzar la app con `--update-base-url=http://127.0.0.1:<puerto>`; sin empaquetar el modo es `disabled`. Con `NODE_ENV=test`,
  `openDownload` solo registra `open-download` con la URL en el log del `main`.
- El merge con T3 tuvo conflictos en `shared/ipc.ts`, `preload/*`, `ipc.contract.test.ts`, `main/index.ts`, `args.ts`, `sessionHost.ts` y `docs/ipc.md`; resueltos conservando ambas partes.
- `window.dc.updates` y `window.dc.assets` conviven; `updates` se crea antes que la ventana (`createAppUpdater` en `ready`).
