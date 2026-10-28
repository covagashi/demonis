# Sprint 31, T3: descarga diferencial

Fecha: 28-oct-2026. Ejecutor: `s31_t3` (Sonnet). Estado: HECHO.

## Qué se hizo

- `apps/desktop/src/main/assets/channel.ts`: `parseChannel` (valida cada campo de `channels/<canal>.json`), `checkChannel` (`minApp` antes que
  el mayor del pipeline), `compareSemver`, `REQUIRED_PIPELINE = "0.1.0"` (es la `pipelineVersion` actual de `assets-out`).
- `manifestHash.ts` (`stableStringify`, `sha1Hex`, `manifestVersionOf`, `parseRemoteManifest`), `baseUrl.ts` (`normalizeBaseUrl`: https, o http
  solo hacia `127.0.0.1` y `localhost`).
- `Downloader.ts`: `createDownloader(...)` con los estados `idle | checking | downloading | paused | verifying | ready | offline | appTooOld |
  incompatible | noSpace | error` y las reglas 1 a 7 del sprint: canal, manifiesto verificado por `sha1` y por `version`, pendientes por `sha1`
  único, tamaños de `sizes.json` con `HEAD` (8 en paralelo) como respaldo, espacio con `fs.statfs` (pendiente + 10 % + 200 MB), 4 conexiones,
  `.part` reanudable con `Range`, verificación de `sha1`, 3 reintentos (1 s, 4 s, 16 s), pausa, `commit` y `gc`.
- `assetsHandlers.ts`: `registerAssetsHandlers` (canales `dc:assets:*`, remitente y argumentos validados) y `createDevAssetsController` (estado
  fijo `ready` en desarrollo).
- Puente: tipos `AssetStatus` y canales en `shared/ipc.ts`; `DcBridge.assets?` en `preload/api.ts`; implementación en `preload/index.ts`.
- `index.ts`: el almacén es ya una instancia compartida (`assetStore()`) entre `dca://` y la descarga; con la app empaquetada y sin `--assets`
  se crea el `Downloader`, se llama a `applyPendingAtBoot()` antes de registrar el protocolo y a `start()` tras abrir la ventana.
- `args.ts`: `--update-base-url=<url>` (validada; `ParsedArgs.updateBaseUrl`). `sessionHost.ts`: `activeSessions()`.
- Documentación: `docs/ipc.md` (sección «`assets`» y tabla de canales) y `docs/CONTRACTS.md` (ampliación de C2).
- `knip.jsonc`: `test/main/assets/killChild.ts` como entrada de `apps/desktop` (proceso hijo del test de `SIGKILL`).

## Comandos ejecutados

- `npx vitest run --project desktop apps/desktop/test/main/assets`: 39 de 39 en verde, repetido 3 veces sin fallos intermitentes.
  `downloader.test.ts` (17 tests) levanta el `serve` real de T4 como proceso hijo (`node --import tsx tools/release/src/cli.ts serve --port 0`,
  con `--fail` y `--slow`) y no importa `@dc/release` (lo prohíbe la regla de dependencias).
- `pnpm check` desde `client`: exit 0 (431 ficheros, 3538 tests); repetido tras el merge de `main`.

Tests con los nombres exactos de la tarea: `downloads only files with unknown sha1`, `uses sizes.json and falls back to HEAD`,
`resumes part file with Range`, `retries 3 times then reports path`, `rejects manifest with wrong sha1`,
`rejects manifest whose version does not match files`, `appTooOld when minApp is newer`, `noSpace before downloading`,
`offline uses installed version`, `kill mid download keeps current version` (hijo `killChild.ts` matado con `SIGKILL` a mitad; la versión
instalada sigue intacta; relanzado en proceso termina y deja la nueva pendiente). Además: pausa/reanudación, corte de conexión que se
recupera, `incompatible`, sin red y sin versión, `apply` con sesiones, `applyPendingAtBoot`, límite de 250 ms, canal, `baseUrl`, manejadores IPC,
`--update-base-url` y `activeSessions`.

## Desviaciones y decisiones

- «3 reintentos» se entiende como 1 intento + 3 reintentos (4 peticiones en total, esperas 1 s, 4 s y 16 s). Comprobado con el contador de `serve`.
- Una versión nueva con otra ya instalada **no se activa sola**: cambiar `current.json` bajo una partida mezclaría versiones de assets. Queda
  descargada y verificada, `pending.json` (`{version}`, en `userData/assets/`) la recuerda y se activa con `apply()` (rechaza con `busy` si
  `activeSessions() > 0`) o en el siguiente arranque. La primera instalación se activa sola (`commit` + `gc`). `pending.json` se borra si el canal
  vuelve a la versión instalada (reversión).
- `onProgress` entrega el `AssetStatus` completo (no solo el avance) en cada cambio de estado y, descargando, cada 250 ms como mucho; incluye
  `progress = { doneFiles, totalFiles, doneBytes, totalBytes, currentPath }`. `totalFiles` cuenta objetos únicos pendientes, no rutas.
- `start()` por IPC vuelve en cuanto arranca la ejecución (no espera a que termine; el avance va por `dc:assets:progress`). En proceso,
  `Downloader.start()` sí devuelve cuando la ejecución termina.
- Añadido `apply()` al puente (no estaba en los cinco miembros de C2): es el «Aplicar ahora» del paso 4.
- Sin red y sin versión instalada: `error` con `detail: "network"`; con versión: `offline`. Un canal ilegible es `error` (`channelInvalid`) aunque
  haya versión instalada.
- Si falta `sizes.json`, el objeto cuyo `HEAD` falla cuenta 0 bytes (el progreso es inexacto, la descarga no se bloquea).
- Peticiones cortas (canal, manifiesto, `sizes`, `HEAD`) con tiempo límite de 30 s; el cuerpo de los objetos no tiene límite de inactividad
  (se queda para una tarea posterior si hace falta; sin `TODO` en el código).
- Las rutas de `files` no se validan en la descarga (solo se usan como clave: los objetos van por `sha1`); la validación de rutas sigue en `dca://`.
- Pregunta 3 (`--assets-from <dir>`): no hecha, el sprint la deja a aprobación del usuario.

## Dudas

Ninguna abierta.

## Para las tareas siguientes

- T7 (pantalla de recursos): `window.dc.assets` (`status`, `onProgress`, `start`, `pause`, `retry`, `apply`). `AssetStatus` en `shared/ipc.ts`.
  Mapa de estados: `checking` y `verifying` (indeterminada), `downloading` (barra con `progress`), `paused` («Reanudar» = `start()`), `error`/`noSpace`
  (con `errorPath` o `detail`; «Reintentar» = `retry()`), `appTooOld` (`minApp`), `incompatible`, `offline` (se juega con la instalada),
  `ready` con `pendingApply: true` («Aplicar ahora» = `apply()`, que rechaza con `busy` si hay sesiones; el mensaje de `Error` es el código).
  Con versión instalada la app abre sin pantalla de recursos; sin versión (`installedVersion: null`) hay que mostrarla. En desarrollo el estado es
  `ready` fijo.
- T5 (actualizador): `args.updateBaseUrl` y `updateBaseUrl()` de `index.ts` (argumento o `baseUrl` de `resources/dc-release.json`) resuelven la base;
  `SessionHost.activeSessions()` da el número de sesiones para el aviso de reinicio. `normalizeBaseUrl` está en `assets/baseUrl.ts`.
- T8 (e2e): para forzar la descarga, `--update-base-url=http://127.0.0.1:<puerto>` y `--dc-user-data` temporal; servidor con
  `tools/release serve`. La app necesita estar empaquetada para usar el almacén (sin empaquetar sirve `assets-out/`).
- Interfaces: `Downloader`, `AssetsController`, `DownloaderOptions`, `ApplyOutcome`, `AssetChannel`, `REQUIRED_PIPELINE`.
