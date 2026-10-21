# Sprint 31: empaquetado, instalador de Windows, distribución de assets por versión y actualización

| Campo | Valor |
|---|---|
| Ejecutor principal | SONNET (electron-builder NSIS, almacén de assets por contenido, descarga diferencial, publicación, auto-actualización, comprobadores y e2e, todo verificable por comando, más la pantalla de descarga de recursos y el aviso de actualización) |
| Revisión | Ninguna por tarea en T1 a T6 (checks nombrados); SONNET revisa T7; OPUS final del sprint (seguridad del actualizador y del protocolo `dca://`) |
| Depende de | 00 (electron-vite y Playwright), 03 (`main`, `--dc-user-data`, `store`), 05 (`manifest.json` de C6, `_build/` no distribuible), 12 (protocolo `dca://`), 19 (sesiones de Héroes conectadas), 30 (ajustes e i18n) |
| Carril | Serie |
| Acerca al modo Héroes | No. Regla de seguridad: nunca se reinicia para actualizar con sesiones conectadas sin confirmación |

## Objetivo

Al terminar existe un instalador `Demonis-Setup-<versión>.exe` (NSIS, por usuario, sin assets dentro) y una herramienta que publica, en una carpeta servible por HTTP, la app (con `latest.yml` y `.blockmap` para electron-updater) y los assets por versión en un almacén por contenido (`sha1`). En el primer arranque la app descarga los recursos con progreso, reanudación y verificación de `sha1`; en cada versión nueva de assets descarga **solo los ficheros cuyo `sha1` no tiene**, y cambia de versión de forma atómica. La app se actualiza sola con electron-updater y la firma es opcional. Se comprueba con `pnpm release:build`, `pnpm release:publish --out <dir>`, el escáner del paquete y `pnpm test:ui -- sprint31`, que instala en silencio, descarga contra un servidor local, aplica una versión diferencial y una actualización de la app.

## Contexto mínimo

### Ampliaciones de contratos y de la arquitectura

- **C6 sin cambios en forma**: `assets-out/manifest.json` = `{ version, pipelineVersion, sources, files: {<ruta relativa>: sha1}, scales }`; `version` = 12 primeros hex del `sha1` de `stableStringify(files)` (sprint 05). `files` no incluye `manifest.json` ni `_build/`.
- **Ampliación de C6 (distribución)**: disposición remota y local de abajo. El renderer sigue pidiendo `dca://assets/<ruta>` (C2, `assetsBaseUrl`); solo cambia de dónde lee el `main`.
- **Ampliación de C2**: canal IPC `dc:assets:*` y miembro opcional `window.dc.assets = { status(): Promise<AssetStatus>; onProgress(cb): () => void; start(): Promise<void>; pause(): void; retry(): void }` y `window.dc.updates = { status(): Promise<UpdateStatus>; onStatus(cb): () => void; restartNow(): void; later(): void }`. Las claves anteriores de `DcBridge` no cambian.
- **Ampliación de la tabla de paquetes** (`docs/ARCHITECTURE.md`): `tools/release` (`@dc/release`): construcción, publicación y servidor local de pruebas. Puede importar `node:*`. No lo importa ningún paquete de runtime (regla en `.dependency-cruiser.cjs`).

### Disposición remota (lo que publica `tools/release`)

```
<base>/
  app/
    latest.yml                         generado por electron-builder (sha512, tamaño, versión)
    Demonis-Setup-<appVersion>.exe
    Demonis-Setup-<appVersion>.exe.blockmap
  assets/
    channels/<canal>.json              { "version":"<manifest.version>", "manifestSha1":"<sha1 del manifest>", "totalBytes":N, "fileCount":N, "minApp":"<semver>", "pipelineVersion":"<x.y.z>" }
    manifests/<manifest.version>.json  copia byte a byte de assets-out/manifest.json
    objects/<sha1[0..1]>/<sha1>        contenido de cada fichero de files, sin comprimir
```

- Canal por defecto `stable`; `beta` opcional. URL base configurable: `DC_UPDATE_BASE_URL` al construir (se escribe en `resources/app-update.yml` y en `resources/dc-release.json`) y `--update-base-url=<url>` en tiempo de ejecución (tests).
- Los objetos se direccionan por `sha1`: un fichero que no cambia entre versiones no se vuelve a subir ni a descargar.
- En producción la base tiene que ser `https://`; con `http://` solo se acepta `127.0.0.1` o `localhost` (tests).

### Disposición local (en `userData`)

```
userData/assets/
  objects/<aa>/<sha1>                  ficheros verificados
  objects/<aa>/<sha1>.part             descarga en curso (se reanuda con Range)
  manifests/<version>.json             manifiestos descargados (verificados con manifestSha1)
  current.json                         { "version":"<manifest.version>", "previous":"<version o null>" }
```

- `dca://assets/<ruta>` → `files[ruta]` del manifiesto de `current.json` → `objects/<aa>/<sha1>`; tipo MIME por extensión (`.json` `application/json`, `.webp` `image/webp`, `.png` `image/png`, `.svg` `image/svg+xml`, `.mp3` `audio/mpeg`); rutas con `..`, `\`, `%2e` o absolutas → 404. En desarrollo (`--assets-dir=<ruta>` o sin instalar), se sirve `assets-out/` tal cual.
- Cambio de versión atómico: solo se escribe `current.json` (fichero temporal + `rename`) cuando **todos** los objetos del manifiesto nuevo existen y están verificados.
- Limpieza: tras un cambio correcto, se borran los objetos que no referencian ni `version` ni `previous`, y los `.part` de más de 7 días.

### Reglas de la descarga diferencial

1. Leer `channels/<canal>.json`; si `minApp` > versión de la app → estado `appTooOld` (no se descarga; se espera a la actualización de la app). Si `pipelineVersion` no es compatible con `REQUIRED_PIPELINE` de la app (mismo mayor) → `incompatible`.
2. Descargar `manifests/<version>.json`, comprobar su `sha1` contra `manifestSha1` y que su `version` coincide con el `sha1` de `stableStringify(files)`.
3. Pendientes = entradas de `files` cuyo `sha1` no existe en `objects/`. Bytes pendientes = suma de tamaños (cabecera `Content-Length` o `HEAD`; el manifiesto de C6 no lleva tamaños: ver pregunta 1).
4. Comprobar espacio libre (`fs.statfs`): pendientes + 10 % + 200 MB; si no, `noSpace`.
5. Descargar con 4 conexiones, reanudar `.part` con `Range: bytes=<n>-`, verificar `sha1` al terminar (si no coincide, borrar y reintentar). Reintentos por fichero: 3, con espera 1 s, 4 s y 16 s. Si un fichero falla tras los reintentos → `error` con la ruta; el resto sigue.
6. Pausa y reanudación desde la UI; cerrar la app a mitad deja los `.part` y la versión actual intacta.
7. Arranque sin red con una versión instalada: se usa la instalada (`offline`). Sin red y sin versión: pantalla de error con «Reintentar».

### Auto-actualización de la app (electron-updater, proveedor `generic`)

- Comprueba al arrancar (30 s después) y cada 6 h; descarga en segundo plano (usa el `.blockmap` para la descarga diferencial de NSIS).
- Con la descarga lista: si no hay sesiones conectadas, aviso «Actualización lista: reiniciar ahora / más tarde»; si hay sesiones conectadas (Héroes), el aviso dice cuántas y «Reiniciar ahora» pide confirmación con un `Dialog`. **Nunca** se reinicia sin acción del usuario; `autoInstallOnAppQuit = true` instala al salir.
- La app se actualiza antes que los assets cuando `minApp` lo exige.
- Firma opcional: si existen `CSC_LINK` y `CSC_KEY_PASSWORD` al construir, electron-builder firma y se fija `win.publisherName`; si no, se construye sin firmar y el informe recuerda el aviso de SmartScreen. En ambos casos electron-updater comprueba el `sha512` de `latest.yml`.

### Endurecimiento del paquete

- `asar: true`; fusibles de Electron con `@electron/fuses` en `afterPack`: `RunAsNode` desactivado, `EnableNodeOptionsEnvironmentVariable` desactivado, `EnableNodeCliInspectArguments` desactivado, `EnableEmbeddedAsarIntegrityValidation` activado, `OnlyLoadAppFromAsar` activado, `EnableCookieEncryption` activado.
- `app.requestSingleInstanceLock()`: una segunda ejecución enfoca la ventana existente (todas las sesiones viven en una ventana).
- Ningún SWF, PepperFlash ni Ruffle en el paquete (regla 1 de `AGENTS.md`); lo comprueba `scan-package` (T6).

## Entregables

| Ruta | Qué es |
|---|---|
| `apps/desktop/electron-builder.yml` | Configuración NSIS, `asar`, `files`, `extraResources`, `publish: generic` |
| `apps/desktop/build/{icon.ico,installer.nsh}` | Icono y ajustes del instalador |
| `apps/desktop/scripts/afterPack.cjs` | Fusibles |
| `apps/desktop/src/main/assets/{AssetServer,AssetStore,Downloader,channel}.ts` | Protocolo `dca://`, almacén por contenido y descarga diferencial |
| `apps/desktop/src/main/updates/Updater.ts` | electron-updater con las reglas de Héroes |
| `apps/desktop/src/preload/{assets,updates}.ts`, `apps/desktop/src/shared/ipc.ts` | Puente `dc:assets:*` y `dc:updates:*` |
| `tools/release/` (`@dc/release`) | `build`, `publish`, `serve` (servidor local con `Range` y fallos inyectables), `scan-package` |
| `apps/desktop/src/renderer/screens/AssetsScreen.tsx`, `packages/ui/src/panels/update/UpdateNotice.tsx` | UI de descarga y de actualización |
| `.github/workflows/release.yml` | Construcción manual en `windows-latest` |
| `apps/desktop/e2e/sprint31.spec.ts`, `apps/desktop/test/main/assets/*.test.ts`, `tools/release/test/*.test.ts` | Tests |
| `docs/release.md` | Guía de publicación (comandos, variables, firma, canales, cómo revertir) |
| `sprints/reports/sprint-31.md` | Informe |

## Tareas

### T1: instalador NSIS y endurecimiento (SONNET, configuración con salida verificable)

- **Lectura:** este sprint, «Endurecimiento del paquete»; documentación de electron-builder (NSIS, `files`, `publish` generic) y de `@electron/fuses`; `apps/desktop/package.json` (sprint 00).
- **Pasos:**
  1. Dependencias exactas (regla del sprint 00, anotadas en `docs/versions.md`): `electron-builder`, `electron-updater`, `@electron/fuses`.
  2. `electron-builder.yml`: `appId: es.demonis.cliente`, `productName: Demonis`, `directories.output: dist`, `files` solo con `out/**` y `package.json` (nunca `assets-out`, `fixtures`, `tools`), `asar: true`; `win.target: nsis` x64; `nsis: { oneClick: false, perMachine: false, allowToChangeInstallationDirectory: true, createDesktopShortcut: true, createStartMenuShortcut: true, deleteAppDataOnUninstall: false, artifactName: "Demonis-Setup-${version}.exe" }`; `publish: { provider: generic, url: "${env.DC_UPDATE_BASE_URL}/app" }`; firma condicionada a `CSC_LINK`.
  3. `afterPack.cjs` con los fusibles del contexto. `main`: `requestSingleInstanceLock` y foco de la ventana existente en `second-instance`.
  4. Scripts: `pnpm release:build` (raíz) → `pnpm --filter @dc/desktop build && electron-builder --win --publish never`.
- **Checks nombrados:** `pnpm release:build` termina con `dist/Demonis-Setup-<v>.exe`, `.blockmap` y `latest.yml`; `npx @electron/fuses read --app dist/win-unpacked/Demonis.exe` muestra `RunAsNode is Disabled` y `OnlyLoadAppFromAsar is Enabled`; tamaño del instalador ≤ 150 MB (salida de `dir` en el informe); test `second instance focuses existing window` (Playwright).
- **Test primero:** no.

### T2: almacén por contenido y protocolo `dca://` (SONNET, reglas cerradas con tests sin red)

- **Lectura:** este sprint, «Disposición local»; C2 y C6; sprint 12 (registro actual de `dca://`, si existe en `apps/desktop/src/main`); documentación de `protocol.handle` de Electron.
- **Pasos:**
  1. `AssetStore({ dir, fs })`: `current()`, `manifest(version)`, `has(sha1)`, `pathFor(sha1)`, `commit(version)` (escribe `current.json` atómico con `previous`), `gc()` con la regla de limpieza.
  2. `AssetServer`: registra `dca` con `protocol.handle` (privilegios `standard`, `secure`, `supportFetchAPI`, `stream`) antes de `ready`; resuelve como en el contexto; en desarrollo sirve `assets-out/`. Si ya existe un manejador del sprint 12, se sustituye por este y se borra el antiguo (anotado).
  3. Rechazos: ruta con `..`, `\`, `%2e`, absoluta o fuera de `files` → 404; sin versión instalada → 503.
- **Checks nombrados:** `AssetStore commit is atomic`, `AssetStore gc keeps current and previous`, `AssetServer resolves path through manifest sha1`, `AssetServer rejects traversal`, `AssetServer serves mp3 with audio/mpeg`, `AssetServer 503 without installed version`, `dev mode serves assets-out directly`.
- **Test primero:** no.

### T3: descarga diferencial (SONNET, máquina de estados con servidor local y fallos inyectados)

- **Lectura:** este sprint, «Reglas de la descarga diferencial»; T2; `tools/release` `serve` (T4, se puede escribir primero su versión mínima).
- **Pasos:**
  1. `channel.ts`: lee y valida `channels/<canal>.json`; compara `minApp` (semver) y `pipelineVersion` (mismo mayor que `REQUIRED_PIPELINE`, constante en `apps/desktop/src/main/assets/channel.ts`).
  2. `Downloader`: estados `idle | checking | downloading | paused | verifying | ready | offline | appTooOld | incompatible | noSpace | error`; eventos de progreso `{ doneFiles, totalFiles, doneBytes, totalBytes, currentPath }` cada 250 ms como mucho; reglas 2 a 7 del contexto; `commit` al terminar y `gc`.
  3. Puente `dc:assets:*` y `window.dc.assets` (ampliación de C2) con validación de argumentos en `main` como en el sprint 03.
  4. Al arrancar: si hay versión instalada, la app abre con ella y comprueba el canal en segundo plano; la nueva versión se aplica en el siguiente arranque o con «Aplicar ahora» cuando no hay sesiones conectadas.
- **Checks nombrados:** `downloads only files with unknown sha1`, `resumes part file with Range`, `retries 3 times then reports path`, `rejects manifest with wrong sha1`, `rejects manifest whose version does not match files`, `appTooOld when minApp is newer`, `noSpace before downloading`, `offline uses installed version`, `kill mid download keeps current version` (proceso hijo matado y relanzado).
- **Test primero:** no.

### T4: herramienta de publicación y servidor de pruebas (SONNET, CLI con salida determinista)

- **Lectura:** este sprint, «Disposición remota»; sprint 05, formato de `manifest.json` y `stableStringify`.
- **Pasos:**
  1. Paquete `tools/release` (`@dc/release`) con CLI: `release publish --assets assets-out --app apps/desktop/dist --out <dir> --channel stable --min-app <semver>`: verifica que cada `sha1` de `files` coincide con el fichero (si no, falla con la ruta), copia los objetos que falten en `<dir>/assets/objects/`, copia el manifiesto, escribe el canal y copia `latest.yml`, el `.exe` y el `.blockmap` a `<dir>/app/`. Nunca copia `_build/`. Idempotente: una segunda ejecución sin cambios no escribe nada y lo dice (`0 objetos nuevos`).
  2. `release diff --from <manifest> --to <manifest>`: lista de rutas nuevas, cambiadas y borradas, y bytes a descargar.
  3. `release serve --dir <dir> --port <p> [--fail <patrón>:<n>] [--slow <ms>]`: servidor HTTP estático con `Range`, `HEAD` y fallos inyectables (los `n` primeros intentos a rutas que cumplen el patrón devuelven 500 o cortan la conexión a mitad).
  4. `docs/release.md`: pasos para publicar (pipeline → `release:build` → `release publish` → subir `<dir>` a la base), variables (`DC_UPDATE_BASE_URL`, `CSC_LINK`, `CSC_KEY_PASSWORD`), canales y cómo volver a la versión anterior (reescribir el canal con la versión previa; los objetos siguen publicados).
- **Checks nombrados:** `publish copies only new objects`, `publish fails on sha1 mismatch with path`, `publish never copies _build`, `publish second run writes nothing`, `diff reports bytes to download`, `serve honors Range`, `serve injects failures n times`.
- **Test primero:** no.

### T5: actualizador de la app (SONNET, reglas cerradas; sin parte visual)

- **Lectura:** este sprint, «Auto-actualización de la app»; documentación de electron-updater (`autoUpdater`, eventos, `generic`); sprint 19 (`HeroesManager`, sesiones conectadas).
- **Pasos:**
  1. `Updater({ autoUpdater, clock, sessionsConnected })`: estados `idle | checking | downloading | ready | error | disabled`; comprobación a los 30 s y cada 6 h; `autoDownload = true`, `autoInstallOnAppQuit = true`; `restartNow()` llama `quitAndInstall` solo si el renderer lo pide; `later()` silencia el aviso hasta la siguiente comprobación. En desarrollo (`!app.isPackaged`) queda `disabled`.
  2. URL base: `resources/app-update.yml` o `--update-base-url` (tests). Registro de cada evento en el log de `main` sin datos personales.
  3. Puente `dc:updates:*` y `window.dc.updates`.
- **Checks nombrados:** `updater checks after 30s and every 6h`, `updater never restarts by itself`, `restartNow requires renderer call`, `updater reports connected sessions count`, `updater disabled in dev`.
- **Test primero:** no.

### T6: escáner del paquete y CI (SONNET, comprobación por comando)

- **Lectura:** `AGENTS.md` regla 1; T1; `.github/workflows/check.yml` (sprint 00).
- **Pasos:**
  1. `release scan-package --dir apps/desktop/dist/win-unpacked`: lista el `app.asar` (con `@electron/asar`) y `resources/`; falla si encuentra `.swf`, `pepflashplayer*`, `ruffle*`, `flash*.dll`, `assets-out`, `fixtures`, `.map` de código fuente o secretos (`.env`, `secrets.json`). Imprime `OK <n> ficheros, <bytes>`.
  2. `.github/workflows/release.yml`: disparo manual; `pnpm install --frozen-lockfile`, `pnpm check`, `pnpm release:build`, `release scan-package`, artefactos `dist/*.exe`, `*.blockmap`, `latest.yml`. Acciones fijadas por SHA. La firma solo si existen los secretos del repositorio.
- **Checks nombrados:** `scan-package` → `OK`; `scan-package fails with a planted .swf` (prueba negativa con un fichero temporal, salida en el informe).
- **Test primero:** no.

### T7: pantalla de recursos y aviso de actualización (SONNET, UI con maqueta cerrada)

- **Lectura:** `docs/design-system.md`; pantallas del sprint 15 (`LoadingScreen`); `window.dc.assets` y `window.dc.updates` (T3 y T5); textos con `t()` (sprint 30).
- **Maqueta `AssetsScreen`** (antes del login, sobre `--c-wood-950`): tarjeta centrada de 520×280 en `--c-parch-50`: título «Recursos del juego» (`--fs-xl`); texto de estado; `Gauge` de 480 con `doneBytes / totalBytes` y la etiqueta «1,2 GB de 1,5 GB · 14 MB/s · quedan 2 min» (velocidad media de los últimos 10 s); línea pequeña con `currentPath` recortado por la izquierda; botones «Pausar»/«Reanudar» (`secondary`) y, en error, «Reintentar» (`primary`).
- **Estados:** comprobando, descargando, en pausa, verificando, listo (pasa solo al login en 600 ms), sin conexión con versión instalada (no se muestra la pantalla; aviso discreto en el login «Sin conexión: usando recursos instalados»), sin conexión sin versión, `appTooOld` («Hay que actualizar la aplicación primero»), `incompatible`, `noSpace` («Falta espacio: hacen falta N GB libres»), error con la ruta que falló.
- **Maqueta `UpdateNotice`**: tostada abajo a la derecha de 360×96 (`--z-toast`): «Actualización <versión> lista», botones «Reiniciar ahora» (`primary`) y «Más tarde» (`ghost`). Con sesiones conectadas, «Reiniciar ahora» abre un `Dialog`: «Se cerrarán N sesiones de Héroes conectadas. ¿Reiniciar?».
- **Checks nombrados:** `AssetsScreen shows bytes and speed`, `AssetsScreen pause and resume`, `AssetsScreen noSpace message`, `UpdateNotice asks confirmation with connected sessions`; capturas `sprint31-assets-downloading.png`, `sprint31-assets-error.png`, `sprint31-update.png` aprobadas (umbral 1 %).
- **Test primero:** no.

### T8: e2e de instalación, descarga y actualización (SONNET, flujo real en Windows)

- **Lectura:** `docs/TESTING.md`; T1 a T5; `docs/release.md`.
- **Pasos:** `apps/desktop/e2e/sprint31.spec.ts` (solo Windows, marcado `@release`):
  1. Construye la versión `A` de la app y publica en un directorio temporal con un `assets-out` de muestra (40 ficheros); arranca `release serve`.
  2. Instala en silencio (`Demonis-Setup-A.exe /S /D=<tmp>`), arranca con `--update-base-url` y `--dc-user-data` temporales: la pantalla de recursos llega a «listo» y el login aparece.
  3. Publica assets `B` con 3 ficheros cambiados y 1 nuevo: en el siguiente arranque se descargan exactamente 4 objetos (contador del servidor) y `current.json` pasa a `B` con `previous = A`.
  4. Con `--fail objects/:2` la descarga se recupera sola; con la app matada a mitad, el siguiente arranque reanuda y la versión `A` siguió sirviéndose.
  5. Publica la app `A+1`: aparece `UpdateNotice`; «Reiniciar ahora» instala y la app vuelve con la versión nueva y los mismos ajustes.
  6. Desinstala en silencio y comprueba que `userData` sigue (no se borra la descarga de 1,5 GB).
- **Checks nombrados:** `pnpm test:ui -- sprint31 --grep @release` con todos los pasos en verde (duración en el informe).
- **Test primero:** no.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| `AssetStore *`, `AssetServer *` | `apps/desktop/test/main/assets/store.test.ts`, `server.test.ts` | Almacén y protocolo |
| Checks de T3 | `apps/desktop/test/main/assets/downloader.test.ts` | Descarga diferencial |
| `publish *`, `diff *`, `serve *` | `tools/release/test/*.test.ts` | Publicación |
| `updater *` | `apps/desktop/test/main/updates/updater.test.ts` | Reglas del actualizador |
| `scan-package` | `tools/release/test/scan.test.ts` y comando | Paquete limpio |
| Componentes y capturas `sprint31-*.png` | `packages/ui/test/update`, `apps/desktop/e2e/visual` | UI |
| `sprint31 @release` | `apps/desktop/e2e/sprint31.spec.ts` | Instalar, descargar, actualizar |

## Criterios de aceptación

```bash
pnpm check
pnpm release:build                                            # dist/Demonis-Setup-<v>.exe, .blockmap, latest.yml
pnpm --filter @dc/release start scan-package --dir apps/desktop/dist/win-unpacked   # OK <n> ficheros
pnpm --filter @dc/release start publish --assets assets-out --app apps/desktop/dist --out <tmp> --channel stable --min-app <v>
pnpm test:ui -- sprint31 --grep @release                      # en verde
```

## Fuera de alcance

- Alojamiento real de la base de distribución y su dominio: decisión del usuario (pregunta 2); aquí todo funciona con cualquier carpeta servida por HTTPS.
- macOS y Linux: backlog.
- Instalador completo sin conexión con los assets dentro: backlog (la importación desde carpeta, pregunta 3, cubre el caso).
- Compresión de objetos (Brotli) en el servidor: el servidor HTTP puede comprimir al vuelo; los objetos se publican sin comprimir.
- Retirada del cliente Flash: sprint 32.

## Trampas conocidas

- **`files` de electron-builder** incluye por defecto todo el paquete: sin lista explícita se cuela `assets-out` (gigas) o `fixtures`.
- **`protocol.handle` antes de `ready`**: `registerSchemesAsPrivileged` tiene que llamarse antes del evento `ready`, o `fetch("dca://…")` falla.
- **Antivirus y `.part`**: Windows Defender puede bloquear un fichero recién escrito unos segundos; el `rename` final se reintenta 3 veces con 200 ms.
- **`latest.yml` y la URL**: electron-updater busca `latest.yml` en la URL del proveedor `generic`; la ruta `/app` tiene que coincidir con la de `publish`.
- **Sin firma**: SmartScreen avisa en las primeras descargas; no es un fallo del instalador.
- **`perMachine: false`**: la app se instala en `%LOCALAPPDATA%\Programs\Demonis`; los tests no necesitan permisos de administrador.
- **Rutas largas**: `objects/<aa>/<sha1>` mantiene las rutas cortas aunque `userData` sea profundo.
- **Héroes**: un reinicio con 8 sesiones conectadas tumba 8 personajes; la confirmación es obligatoria.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | El manifiesto de C6 no lleva tamaños por fichero: la barra de progreso necesita `HEAD` por objeto | Bajo | `HEAD` en paralelo al empezar; se propone al usuario añadir `sizes` al manifiesto como ampliación de C6 en el pipeline |
| 2 | ¿Dónde se aloja la base de distribución (servidor de Demonis, CDN, otro)? | Bajo | Configurable por `DC_UPDATE_BASE_URL`; hasta decidir, solo pruebas locales |
| 3 | ¿Se ofrece importar los assets desde una carpeta o un USB (`--assets-from <dir>`) para quien no tenga buena conexión? | Bajo | Sí, con la misma verificación de `sha1`; tarea pequeña dentro de T3 si el usuario lo aprueba |
| 4 | ¿Certificado de firma de código? | Bajo | Sin firma; la construcción firma sola si se configuran `CSC_LINK` y `CSC_KEY_PASSWORD` |
| 5 | El cliente es multiplataforma (Windows, macOS y Linux): este sprint solo planea el instalador NSIS de Windows | Firmada (usuario, 21-oct-2026) | Antes de empezar el sprint se reescribe para las tres plataformas: `electron-builder` con NSIS (Windows), `dmg` (macOS, con la firma y la notarización como pregunta aparte) y AppImage o `deb` (Linux); el e2e de T8 corre en cada una |
