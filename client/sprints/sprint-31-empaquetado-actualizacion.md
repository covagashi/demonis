# Sprint 31: empaquetado para Windows, macOS y Linux, distribución de assets por versión y actualización

| Campo | Valor |
|---|---|
| Ejecutor principal | SONNET (electron-builder para las tres plataformas, almacén de assets por contenido, descarga diferencial, publicación, actualizador por plataforma, escáner del paquete y e2e: todo verificable por comando; más la pantalla de descarga de recursos y el aviso de actualización con maqueta cerrada) |
| Revisión | Ninguna por tarea en T1 a T6 y T8 (checks nombrados); SONNET revisa T7; OPUS final del sprint (seguridad del actualizador, de la apertura de enlaces de descarga y del protocolo `dca://`) |
| Depende de | 00 (electron-vite y Playwright), 03 (`main`, `--dc-user-data`, `store`), 05 (`manifest.json` de C6, `_build/` no distribuible), 12 (protocolo `dca://`, `assetsPath.ts`), 19 (sesiones de Héroes conectadas), 30 (ajustes e i18n) |
| Carril | Serie |
| Acerca al modo Héroes | No. Regla de seguridad: nunca se reinicia para actualizar con sesiones conectadas sin confirmación |

## Objetivo

Al terminar, `pnpm release:build` construye en cada sistema los paquetes de esa plataforma (Windows: instalador NSIS por usuario; macOS: `zip` y `dmg` para x64 y arm64; Linux: `AppImage` y `deb` para x64), ninguno con assets dentro, y `tools/release` publica en una carpeta servible por HTTP la app (con `latest.yml`, `latest-mac.yml` y `latest-linux.yml` para electron-updater) y los assets por versión en un almacén por contenido (`sha1`) común a las tres plataformas. En el primer arranque la app descarga los recursos con progreso, reanudación y verificación de `sha1`; en cada versión nueva de assets descarga **solo los ficheros cuyo `sha1` no tiene** y cambia de versión de forma atómica. La app se actualiza sola donde la plataforma lo permite (NSIS, AppImage y macOS firmado) y, donde no (macOS sin firma, `deb`), avisa y abre la descarga. La firma es opcional y está desactivada por defecto. Se comprueba en Linux con `pnpm release:build`, el escáner del paquete, `release publish` y `pnpm test:ui -- sprint31`, que instala la AppImage, descarga contra un servidor local, aplica una versión diferencial de assets y una actualización de la app. Lo mismo en Windows y macOS (T9) se ejecuta cuando se trabaje en esas máquinas y no bloquea el cierre (regla 10 de `AGENTS.md`, aplicada a los paquetes igual que a las capturas).

## Contexto mínimo

### Ampliaciones de contratos y de la arquitectura

- **C6 sin cambios en forma**: `assets-out/manifest.json` = `{ version, pipelineVersion, sources, files: {<ruta relativa>: sha1}, scales }`; `version` = 12 primeros hex del `sha1` de `stableStringify(files)` (sprint 05). `files` no incluye `manifest.json` ni `_build/`. Hoy: 35.970 ficheros, unos 2,5 GB.
- **Ampliación de C6 (distribución)**: disposición remota y local de abajo, idéntica en las tres plataformas. El renderer sigue pidiendo `dca://assets/<ruta>` (C2, `assetsBaseUrl`); solo cambia de dónde lee el `main`.
- **Ampliación de C2**: canales IPC `dc:assets:*` y `dc:updates:*`, y miembros opcionales:
  ```ts
  assets: { status(): Promise<AssetStatus>; onProgress(cb): () => void; start(): Promise<void>; pause(): void; retry(): void };
  updates: {
    status(): Promise<UpdateStatus>;          // incluye mode: "auto" | "notify" | "disabled" y la versión nueva
    onStatus(cb): () => void;
    restartNow(): void;                       // solo en mode "auto" con la descarga lista
    later(): void;
    openDownload(): void;                     // solo en mode "notify": abre la descarga de esta plataforma
  };
  ```
  Las claves anteriores de `DcBridge` no cambian. Tipos en `apps/desktop/src/shared/ipc.ts`; se anotan en `docs/CONTRACTS.md` (C2) y en `docs/ipc.md`.
- **Ampliación de la tabla de paquetes** (`docs/ARCHITECTURE.md`): `tools/release` (`@dc/release`): construcción, publicación, servidor local de pruebas y escáner. Puede importar `node:*`. No lo importa ningún paquete de runtime (regla en `.dependency-cruiser.cjs`; puntos de entrada en `knip.jsonc`).

### Formatos por plataforma

| Plataforma | Paquetes (`dist/`) | Arquitecturas | Actualización | Se construye en |
|---|---|---|---|---|
| Windows | `Demonis-Setup-<v>.exe` (NSIS por usuario) + `.blockmap` | x64 | Automática (NSIS, diferencial con `.blockmap`) | Windows (desde Linux solo con `wine`, que aquí no hay) |
| macOS | `Demonis-<v>-mac-<arch>.zip` + `.blockmap` (los usa el actualizador) y `Demonis-<v>-<arch>.dmg` (descarga manual) | x64 y arm64, por separado (no universal) | Automática solo si la app está firmada; sin firma, `notify` | macOS (`dmg` y la firma ad hoc de arm64 necesitan herramientas de Apple) |
| Linux | `Demonis-<v>-x86_64.AppImage` (blockmap embebido) y `demonis_<v>_amd64.deb` | x64 | AppImage automática si el fichero se puede reescribir; `deb`, `notify` | Linux (electron-builder descarga su `appimagetool` y su `fpm`; no hacen falta `dpkg`, `fakeroot` ni root) |

- `release:build` construye solo la plataforma del sistema en el que corre (`--linux`, `--win` o `--mac` según `process.platform`); `--platform <p>` lo fuerza para quien tenga las herramientas.
- rpm, arm64 de Linux y de Windows, Snap y Flatpak: backlog (pregunta 6).

### Rutas de datos (todas con `app.getPath`)

- `userData` = `app.getPath("userData")`: Windows `%APPDATA%\Demonis`, macOS `~/Library/Application Support/Demonis`, Linux `$XDG_CONFIG_HOME/Demonis` (por defecto `~/.config/Demonis`). `--dc-user-data=<dir>` lo sustituye (tests).
- Los assets viven en `userData/assets/` en las tres (pregunta 9). Nada de rutas escritas a mano ni de `%LOCALAPPDATA%`, `~/Library` o `~/.config` en el código: siempre `app.getPath` y `node:path`.
- Logs del `main`: `app.getPath("logs")`.

### Disposición remota (lo que publica `tools/release`)

```
<base>/
  app/
    latest.yml                           Windows: generado por electron-builder (sha512, tamaño, versión)
    latest-mac.yml                       macOS: los dos zip (x64 y arm64)
    latest-linux.yml                     Linux: la AppImage x64
    Demonis-Setup-<v>.exe + .blockmap
    Demonis-<v>-mac-x64.zip + .blockmap, Demonis-<v>-mac-arm64.zip + .blockmap
    Demonis-<v>-x64.dmg, Demonis-<v>-arm64.dmg
    Demonis-<v>-x86_64.AppImage
    demonis_<v>_amd64.deb
    downloads.json                       { "version":"<v>", "files": { "win32-x64":"<fichero>", "darwin-x64":"<dmg>", "darwin-arm64":"<dmg>", "linux-x64-appimage":"<AppImage>", "linux-x64-deb":"<deb>" } }
  assets/
    channels/<canal>.json                { "version":"<manifest.version>", "manifestSha1":"<sha1>", "totalBytes":N, "fileCount":N, "minApp":"<semver>", "pipelineVersion":"<x.y.z>" }
    manifests/<manifest.version>.json    copia byte a byte de assets-out/manifest.json
    manifests/<manifest.version>.sizes.json   { "<sha1>": bytes }  (solo distribución; C6 no cambia; pregunta 1)
    objects/<sha1[0..1]>/<sha1>          contenido de cada fichero de files, sin comprimir
```

- Cada plataforma se construye en su máquina y se publica en la misma `<base>`: `publish` añade lo de la plataforma que encuentra en `--app` y **nunca borra ni pisa** lo de otra; `downloads.json` se fusiona por clave.
- Los assets son los mismos para las tres plataformas: un objeto se sube una vez aunque se publique desde tres máquinas.
- Canal de assets por defecto `stable`; `beta` opcional. La app solo tiene el canal `latest` en este sprint.
- URL base configurable: `DC_UPDATE_BASE_URL` al construir (se escribe en `resources/app-update.yml` y en `resources/dc-release.json`, que lleva además `signed: boolean` y `packageType`) y `--update-base-url=<url>` en tiempo de ejecución (tests).
- En producción la base tiene que ser `https://`; con `http://` solo se acepta `127.0.0.1` o `localhost` (tests).
- `minApp` es una sola versión para las tres plataformas: `publish` falla si es mayor que la versión de algún `latest*.yml` presente en `<base>/app/` (una plataforma sin la app nueva se quedaría en `appTooOld`).

### Disposición local (en `userData`)

```
userData/assets/
  objects/<aa>/<sha1>                  ficheros verificados
  objects/<aa>/<sha1>.part             descarga en curso (se reanuda con Range)
  manifests/<version>.json             manifiestos descargados (verificados con manifestSha1)
  current.json                         { "version":"<manifest.version>", "previous":"<version o null>" }
```

- `dca://assets/<ruta>` → `files[ruta]` del manifiesto de `current.json` → `objects/<aa>/<sha1>`; tipo MIME y rechazos con las funciones que ya existen en `apps/desktop/src/main/assetsPath.ts` (sprint 12: `resolveAssetPath`, `assetMime`; se amplían, no se duplican); rutas con `..`, `\`, `:`, `%2e`, NUL o absolutas → 404. En desarrollo (`--assets=<dir>` o sin empaquetar) se sirve `assets-out/` tal cual, como hoy; desaparece la raíz empaquetada `resources/assets`.
- Al buscar en `files` se compara la ruta exacta (sensible a mayúsculas) en las tres plataformas: el almacén por `sha1` no depende de si el disco distingue mayúsculas (macOS y Windows no).
- Cambio de versión atómico: solo se escribe `current.json` (fichero temporal en la misma carpeta, `fsync` y `rename`) cuando **todos** los objetos del manifiesto nuevo existen y están verificados. En Windows el `rename` se reintenta ante `EPERM`, `EBUSY` o `EACCES` (3 veces, 200 ms); el código de reintento es el mismo en las tres.
- Limpieza: tras un cambio correcto, se borran los objetos que no referencian ni `version` ni `previous`, y los `.part` de más de 7 días.

### Reglas de la descarga diferencial (independientes de la plataforma)

1. Leer `channels/<canal>.json`; si `minApp` > versión de la app → estado `appTooOld` (no se descarga; se espera a la actualización de la app). Si `pipelineVersion` no tiene el mismo mayor que `REQUIRED_PIPELINE` de la app → `incompatible`.
2. Descargar `manifests/<version>.json`, comprobar su `sha1` contra `manifestSha1` y que su `version` coincide con el `sha1` de `stableStringify(files)`.
3. Pendientes = entradas de `files` cuyo `sha1` no existe en `objects/` (sin repetir `sha1`). Bytes pendientes = suma de `sizes.json`; si falta `sizes.json`, `HEAD` por objeto con 8 en paralelo.
4. Comprobar espacio libre (`fs.statfs`, que existe en las tres): pendientes + 10 % + 200 MB; si no, `noSpace`.
5. Descargar con 4 conexiones, reanudar `.part` con `Range: bytes=<n>-`, verificar `sha1` al terminar (si no coincide, borrar y reintentar). Reintentos por fichero: 3, con espera 1 s, 4 s y 16 s. Si un fichero falla tras los reintentos → `error` con la ruta; el resto sigue.
6. Pausa y reanudación desde la UI; cerrar la app a mitad deja los `.part` y la versión actual intacta.
7. Arranque sin red con una versión instalada: se usa la instalada (`offline`). Sin red y sin versión: pantalla de error con «Reintentar».

### Actualización de la app (electron-updater, proveedor `generic`)

Política por plataforma, función pura `updatePolicy({ platform, packageType, signed, appImagePath, appImageWritable, isPackaged })` → `mode`:

| Caso | `mode` | Qué hace |
|---|---|---|
| Sin empaquetar (`!app.isPackaged`) | `disabled` | Nada |
| Windows, NSIS | `auto` | Descarga en segundo plano (diferencial con `.blockmap`) e instala con `quitAndInstall` |
| Linux, AppImage (`APPIMAGE` definido y su fichero y su carpeta se pueden escribir) | `auto` | Descarga la AppImage nueva y la sustituye en el mismo sitio al reiniciar |
| Linux, AppImage sin permiso de escritura, `deb` (`resources/package-type` = `deb`) o `linux-unpacked` sin `APPIMAGE` | `notify` | Solo comprueba la versión y avisa; «Descargar» abre la descarga |
| macOS con `signed: true` en `dc-release.json` | `auto` | Descarga el zip y lo aplica con Squirrel.Mac |
| macOS sin firma | `notify` | Squirrel.Mac rechaza aplicar una actualización sin firma: solo avisa y abre el `dmg` |

- `auto`: comprueba a los 30 s del arranque y cada 6 h; `autoDownload = true`. Con la descarga lista: sin sesiones conectadas, aviso «Actualización lista: reiniciar ahora / más tarde»; con sesiones conectadas (Héroes), el aviso dice cuántas y «Reiniciar ahora» pide confirmación con un `Dialog`. **Nunca** se reinicia sin acción del usuario; `autoInstallOnAppQuit = true` instala al salir (en AppImage y macOS también, con el comportamiento de cada actualizador).
- `notify`: misma cadencia, `autoDownload = false`; con versión nueva, aviso «Hay una versión nueva» y botón «Descargar». `openDownload()` lee `<base>/app/downloads.json`, elige la clave de esta plataforma, arquitectura y tipo de paquete, y solo llama a `shell.openExternal` si la URL resultante está dentro de `<base>/app/` y es `https://` (o `http://127.0.0.1`/`localhost` en tests). En tests (`isTestEnv`) la URL se registra en el log en lugar de abrirse.
- La app se actualiza antes que los assets cuando `minApp` lo exige; en `notify`, `appTooOld` muestra «Descarga la versión nueva» con el mismo botón.
- En todos los modos electron-updater comprueba el `sha512` del `latest*.yml`.

### Firma (opcional, desactivada por defecto)

- Windows: si existen `CSC_LINK` y `CSC_KEY_PASSWORD` al construir, electron-builder firma y se fija `win.publisherName`; si no, se construye sin firmar y SmartScreen avisa en las primeras descargas.
- macOS: si existen `CSC_LINK` y `CSC_KEY_PASSWORD` (o `CSC_NAME`), se firma con `hardenedRuntime` y `build/entitlements.mac.plist`; si además existen `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` y `APPLE_TEAM_ID`, se notariza. Sin certificado, `mac.identity: "-"` (firma ad hoc, imprescindible para que arm64 arranque) y `signed: false`. Una app sin firma de desarrollador se abre la primera vez con clic derecho y «Abrir» (macOS 14 y anteriores) o en Ajustes del Sistema, «Privacidad y seguridad», «Abrir igualmente» (macOS 15 y posteriores); se explica en `docs/release.md`.
- Linux: sin firma (AppImage y `deb` no la necesitan para instalarse; el `sha512` de `latest-linux.yml` protege la actualización).

### Endurecimiento del paquete (las tres plataformas)

- `asar: true`; fusibles de Electron con `@electron/fuses` en `afterPack`: `RunAsNode` desactivado, `EnableNodeOptionsEnvironmentVariable` desactivado, `EnableNodeCliInspectArguments` desactivado, `EnableEmbeddedAsarIntegrityValidation` activado (tiene efecto en Windows y macOS; en Linux Electron no lo comprueba), `OnlyLoadAppFromAsar` activado, `EnableCookieEncryption` activado. En macOS, `resetAdHocDarwinSignature: true` cuando no hay certificado (los fusibles invalidan la firma ad hoc).
- `app.requestSingleInstanceLock()`: una segunda ejecución enfoca la ventana existente (todas las sesiones viven en una ventana).
- Cerrar la ventana cierra la app en las tres plataformas, también en macOS (pregunta 13).
- macOS: menú de aplicación mínimo (`appMenu`, `editMenu`, `windowMenu`), sin él `Cmd+C`, `Cmd+V` y `Cmd+Q` no funcionan en los campos de texto; en Windows y Linux sigue sin menú (`autoHideMenuBar`).
- Ningún SWF, PepperFlash ni Ruffle en el paquete (regla 1 de `AGENTS.md`); lo comprueba `scan-package` (T6).

## Entregables

| Ruta | Qué es |
|---|---|
| `apps/desktop/electron-builder.yml` | Configuración común (`asar`, `files`, `publish: generic`) y por plataforma (`win`/`nsis`, `mac`/`dmg`/`zip`, `linux`/`appImage`/`deb`) |
| `apps/desktop/build/icon.svg`, `apps/desktop/build/icon.png` (1024×1024), `apps/desktop/build/entitlements.mac.plist` | Icono provisional (pregunta 12) y permisos de macOS firmado |
| `apps/desktop/scripts/afterPack.cjs`, `apps/desktop/scripts/release-build.mjs` | Fusibles; construcción de la plataforma del sistema |
| `apps/desktop/src/main/appMenu.ts` | Plantilla del menú (solo macOS) |
| `apps/desktop/src/main/assets/{AssetServer,AssetStore,Downloader,channel}.ts` | Protocolo `dca://` sobre el almacén, almacén por contenido y descarga diferencial |
| `apps/desktop/src/main/updates/{Updater,updatePolicy}.ts` | electron-updater con la política por plataforma y las reglas de Héroes |
| `apps/desktop/src/preload/{assets,updates}.ts`, `apps/desktop/src/shared/ipc.ts` | Puente `dc:assets:*` y `dc:updates:*` |
| `tools/release/` (`@dc/release`) | `publish`, `diff`, `serve` (servidor local con `Range` y fallos inyectables), `scan-package` |
| `apps/desktop/src/renderer/screens/AssetsScreen.tsx`, `packages/ui/src/panels/update/UpdateNotice.tsx` | UI de descarga y de actualización |
| `.github/workflows/client-release.yml` | Construcción manual (`workflow_dispatch`) en `ubuntu-latest`, `windows-latest` y `macos-latest`; no se ejecuta mientras no haya minutos de CI |
| `apps/desktop/e2e/sprint31.spec.ts`, `apps/desktop/e2e/release/{adapter,linux}.ts` (`win32.ts` y `darwin.ts` en T9) | e2e de instalación, descarga y actualización con un adaptador por plataforma |
| `apps/desktop/test/main/assets/*.test.ts`, `apps/desktop/test/main/updates/*.test.ts`, `apps/desktop/test/main/appMenu.test.ts`, `tools/release/test/*.test.ts` | Tests |
| `docs/release.md` | Guía de publicación por plataforma (comandos, variables, firma, canales, cómo abrir sin firma, cómo revertir) |
| `sprints/reports/sprint-31.md` | Informe |

## Tareas

### T1: electron-builder para las tres plataformas, endurecimiento y construcción de Linux (SONNET, configuración con salida verificable)

- **Lectura:** este sprint, «Formatos por plataforma», «Firma» y «Endurecimiento del paquete»; documentación de electron-builder (`files`, `nsis`, `mac`, `dmg`, `linux`, `appImage`, `deb`, `publish` generic) y de `@electron/fuses`; `apps/desktop/package.json`; `docs/ipc.md`, «Empaquetado».
- **Pasos:**
  1. Dependencias exactas (regla del sprint 00, anotadas en `docs/versions.md`): `electron-builder` y `@electron/fuses` en `devDependencies`; `electron-updater` en `dependencies` de `@dc/desktop` (el `main` lo externaliza y electron-builder lo copia con sus dependencias). `pixi.js`, `react` y `react-dom` pasan a `devDependencies` (solo los usa el renderer, que los empaqueta Vite) para que no entren en `app.asar`.
  2. `electron-builder.yml`: `appId: es.demonis.cliente`, `productName: Demonis`, `directories.output: dist`, `files` solo con `out/**` y `package.json` (nunca `assets-out`, `fixtures`, `tools`, `*.map`), `asar: true`, `afterPack: scripts/afterPack.cjs`, `publish: { provider: generic, url: "${env.DC_UPDATE_BASE_URL}/app" }`.
     - `win: { target: [{ target: nsis, arch: [x64] }] }`; `nsis: { oneClick: false, perMachine: false, allowToChangeInstallationDirectory: true, createDesktopShortcut: true, createStartMenuShortcut: true, deleteAppDataOnUninstall: false, artifactName: "Demonis-Setup-${version}.${ext}" }`.
     - `mac: { category: public.app-category.role-playing-games, target: [{ target: zip, arch: [x64, arm64] }, { target: dmg, arch: [x64, arm64] }], identity: "-" salvo con certificado, hardenedRuntime y entitlements solo con certificado }`; `zip.artifactName: "Demonis-${version}-mac-${arch}.${ext}"`, `dmg.artifactName: "Demonis-${version}-${arch}.${ext}"`.
     - `linux: { target: [{ target: AppImage, arch: [x64] }, { target: deb, arch: [x64] }], category: Game, executableName: demonis, maintainer: "Demonis <noreply@demonis.invalid>" }`; `appImage.artifactName: "Demonis-${version}-${arch}.${ext}"`; `deb.artifactName: "demonis_${version}_${arch}.${ext}"`. Si `deb` no se construye en esta máquina sin herramientas del sistema, se quita del objetivo, se anota en el informe y queda en el backlog (pregunta 6).
  3. `build/icon.svg` provisional (monograma «D» con los tokens `--c-wood-950` y `--c-parch-50`) rasterizado a `icon.png` de 1024×1024 con `@resvg/resvg-js` (ya fijado en `tools/pipeline`) mediante un script de `tools/release`; electron-builder deriva `.ico`, `.icns` y los PNG de Linux.
  4. `afterPack.cjs` con los fusibles del contexto y `resetAdHocDarwinSignature` en macOS sin certificado. `main`: `requestSingleInstanceLock` y foco de la ventana existente en `second-instance`; `appMenu.ts` con la plantilla de macOS (función pura `appMenuTemplate(platform)`, `null` fuera de `darwin`).
  5. `dc-release.json` en `extraResources` con `{ baseUrl, signed, packageType }`, escrito por `release-build.mjs` antes de llamar a electron-builder.
  6. Scripts: `pnpm release:build` (raíz) → `pnpm --filter @dc/desktop build && node apps/desktop/scripts/release-build.mjs`, que elige `--linux`, `--win` o `--mac` por `process.platform` (o `--platform <p>`) y llama a `electron-builder --publish never`.
- **Checks nombrados (en Linux):** `pnpm release:build` termina con `dist/Demonis-<v>-x86_64.AppImage`, `dist/demonis_<v>_amd64.deb` (o su ausencia anotada) y `dist/latest-linux.yml`; `npx @electron/fuses read --app apps/desktop/dist/linux-unpacked/demonis` muestra `RunAsNode is Disabled` y `OnlyLoadAppFromAsar is Enabled`; `ar t` del `deb` lista `control.tar.*` y `data.tar.*` y `desktop-file-validate` acepta su `.desktop`; tamaño de la AppImage ≤ 150 MB (salida de `ls -l` en el informe); tests `electron-builder config covers three platforms` (lee el YAML y comprueba objetivos, arquitecturas, `artifactName` y `files`), `appMenuTemplate has edit roles on darwin and is null elsewhere`, `second instance focuses existing window` (Playwright).
- **Test primero:** no.

### T2: almacén por contenido y protocolo `dca://` (SONNET, reglas cerradas con tests sin red)

- **Lectura:** este sprint, «Disposición local» y «Rutas de datos»; C2 y C6; `apps/desktop/src/main/assetsPath.ts` y `registerAssetsProtocol` de `apps/desktop/src/main/index.ts` (sprint 12); `docs/ipc.md`, «Protocolo `dca://`»; documentación de `protocol.handle` de Electron.
- **Pasos:**
  1. `AssetStore({ dir, fs })`: `current()`, `manifest(version)`, `has(sha1)`, `pathFor(sha1)`, `commit(version)` (escribe `current.json` atómico con `previous`, `fsync` y reintento del `rename`), `gc()` con la regla de limpieza. `dir` = `join(app.getPath("userData"), "assets")`.
  2. `AssetServer`: sustituye a `registerAssetsProtocol` (mismo registro privilegiado antes de `ready`, mismas cabeceras CORS y el `Range` que necesita la música del sprint 30); resuelve la ruta con `resolveAssetPath` sobre las claves de `files` y sirve `objects/<aa>/<sha1>` con `pathToFileURL` (las rutas con espacios de macOS y Windows se codifican bien así); en desarrollo sirve `assets-out/` o `--assets` como hoy. Se retira la raíz `resources/assets` y se anota en `docs/ipc.md`.
  3. Rechazos: ruta con `..`, `\`, `:`, `%2e`, NUL, absoluta o fuera de `files` → 404; sin versión instalada → 503.
- **Checks nombrados:** `AssetStore commit is atomic`, `AssetStore commit retries rename on EPERM`, `AssetStore gc keeps current and previous`, `AssetServer resolves path through manifest sha1`, `AssetServer rejects traversal`, `AssetServer serves mp3 with audio/mpeg and honors Range`, `AssetServer 503 without installed version`, `AssetServer serves from a userData path with spaces`, `dev mode serves assets-out directly`.
- **Test primero:** no.

### T3: descarga diferencial (SONNET, máquina de estados con servidor local y fallos inyectados)

- **Lectura:** este sprint, «Reglas de la descarga diferencial»; T2; `tools/release` `serve` (T4, se puede escribir primero su versión mínima); sprint 03, validación de argumentos en `bridgeHandlers.ts`.
- **Pasos:**
  1. `channel.ts`: lee y valida `channels/<canal>.json`; compara `minApp` (semver) y `pipelineVersion` (mismo mayor que `REQUIRED_PIPELINE`, constante en este fichero).
  2. `Downloader`: estados `idle | checking | downloading | paused | verifying | ready | offline | appTooOld | incompatible | noSpace | error`; eventos de progreso `{ doneFiles, totalFiles, doneBytes, totalBytes, currentPath }` cada 250 ms como mucho; reglas 2 a 7 del contexto; `commit` al terminar y `gc`.
  3. Puente `dc:assets:*` y `window.dc.assets` (ampliación de C2) con validación de argumentos en `main` como en el sprint 03.
  4. Al arrancar: si hay versión instalada, la app abre con ella y comprueba el canal en segundo plano; la nueva versión se aplica en el siguiente arranque o con «Aplicar ahora» cuando no hay sesiones conectadas.
- **Checks nombrados:** `downloads only files with unknown sha1`, `uses sizes.json and falls back to HEAD`, `resumes part file with Range`, `retries 3 times then reports path`, `rejects manifest with wrong sha1`, `rejects manifest whose version does not match files`, `appTooOld when minApp is newer`, `noSpace before downloading`, `offline uses installed version`, `kill mid download keeps current version` (proceso hijo matado con `kill("SIGKILL")` y relanzado; funciona igual en las tres plataformas).
- **Test primero:** no.

### T4: herramienta de publicación y servidor de pruebas (SONNET, CLI con salida determinista)

- **Lectura:** este sprint, «Disposición remota» y «Formatos por plataforma»; sprint 05, formato de `manifest.json` y `stableStringify`; `knip.jsonc` y `.dependency-cruiser.cjs` (para declarar el paquete nuevo).
- **Pasos:**
  1. Paquete `tools/release` (`@dc/release`) con CLI: `release publish --assets assets-out --app apps/desktop/dist --out <dir> --channel stable --min-app <semver>`: verifica que cada `sha1` de `files` coincide con el fichero (si no, falla con la ruta), copia los objetos que falten en `<dir>/assets/objects/`, copia el manifiesto, escribe `sizes.json` y el canal; copia a `<dir>/app/` los `latest*.yml`, los paquetes y los `.blockmap` que haya en `--app` (de cualquier plataforma) y fusiona `downloads.json`. Nunca copia `_build/` ni borra ficheros de otra plataforma. Falla si `--min-app` es mayor que la versión de algún `latest*.yml` de `<dir>/app/`. Idempotente: una segunda ejecución sin cambios no escribe nada y lo dice (`0 objetos nuevos`).
  2. `release diff --from <manifest> --to <manifest>`: lista de rutas nuevas, cambiadas y borradas, y bytes a descargar.
  3. `release serve --dir <dir> --port <p> [--fail <patrón>:<n>] [--slow <ms>]`: servidor HTTP estático con `Range`, `HEAD`, contador de peticiones por ruta (`GET /_stats`) y fallos inyectables (los `n` primeros intentos a rutas que cumplen el patrón devuelven 500 o cortan la conexión a mitad).
  4. `docs/release.md`: pasos por plataforma (pipeline → `release:build` en cada máquina → `release publish` a la misma `<dir>` → subir `<dir>` a la base), variables (`DC_UPDATE_BASE_URL`, `CSC_LINK`, `CSC_KEY_PASSWORD`, `CSC_NAME`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`), canales, cómo instalar y abrir en cada sistema (SmartScreen, Gatekeeper sin firma, `chmod +x` de la AppImage, `apt install ./demonis_<v>_amd64.deb`) y cómo volver a la versión anterior (reescribir el canal con la versión previa; los objetos siguen publicados).
- **Checks nombrados:** `publish copies only new objects`, `publish fails on sha1 mismatch with path`, `publish never copies _build`, `publish second run writes nothing`, `publish keeps other platforms files and merges downloads.json`, `publish fails when minApp is newer than a published app`, `publish writes sizes.json`, `diff reports bytes to download`, `serve honors Range`, `serve injects failures n times`, `serve counts requests per path`.
- **Test primero:** no.

### T5: actualizador de la app por plataforma (SONNET, reglas cerradas en tabla; sin parte visual)

- **Lectura:** este sprint, «Actualización de la app» y «Firma»; documentación de electron-updater (`autoUpdater`, eventos, `generic`, `AppImageUpdater`, `MacUpdater`); sprint 19 (`HeroesManager`, sesiones conectadas).
- **Pasos:**
  1. `updatePolicy(...)`: función pura con la tabla del contexto. Entradas: `process.platform`, `resources/package-type` (si existe), `dc-release.json`, `process.env.APPIMAGE` y `fs.access(..., W_OK)` del fichero y de su carpeta.
  2. `Updater({ autoUpdater, clock, sessionsConnected, policy, openExternal, fetchJson })`: estados `idle | checking | downloading | ready | available | error | disabled` (`available` = versión nueva en `notify`); comprobación a los 30 s y cada 6 h; en `auto`, `autoDownload = true` y `autoInstallOnAppQuit = true`; `restartNow()` llama `quitAndInstall` solo si el renderer lo pide y solo en `auto`; `later()` silencia el aviso hasta la siguiente comprobación; `openDownload()` con la regla de `downloads.json` y la comprobación de URL del contexto.
  3. URL base: `resources/app-update.yml` o `--update-base-url` (tests, con `setFeedURL`). Registro de cada evento en el log de `main` sin datos personales.
  4. Puente `dc:updates:*` y `window.dc.updates`.
- **Checks nombrados:** `updatePolicy table` (un caso por fila del contexto, más AppImage sin permiso de escritura), `updater checks after 30s and every 6h`, `updater never restarts by itself`, `restartNow requires renderer call`, `restartNow is ignored in notify mode`, `notify mode never downloads`, `openDownload only opens urls under base`, `openDownload picks platform arch and package type`, `updater reports connected sessions count`, `updater disabled in dev`.
- **Test primero:** no.

### T6: escáner del paquete y flujo manual de construcción (SONNET, comprobación por comando)

- **Lectura:** `AGENTS.md` regla 1; T1; `../.github/workflows/client-check.yml` (acciones fijadas por SHA); memoria del proyecto: sin minutos de CI, nada se lanza con `gh workflow run`.
- **Pasos:**
  1. `release scan-package --dir <carpeta>` acepta `dist/linux-unpacked`, `dist/win-unpacked`, `dist/mac/Demonis.app` y `dist/mac-arm64/Demonis.app` (busca `app.asar` en `resources/` o en `Contents/Resources/`); `--all` recorre todas las que haya en `dist/`. Lista el `app.asar` (con `@electron/asar`) y los recursos; falla si encuentra `.swf`, `pepflashplayer*`, `libpepflashplayer*`, `ruffle*`, `flash*.dll`, `assets-out`, `fixtures`, `.map` de código fuente o secretos (`.env`, `secrets.json`). Imprime `OK <n> ficheros, <bytes>`.
  2. `../.github/workflows/client-release.yml`: solo `workflow_dispatch`; matriz `ubuntu-latest`, `windows-latest`, `macos-latest`; `pnpm install --frozen-lockfile`, `pnpm check`, `pnpm release:build`, `release scan-package --all`, artefactos de `dist/` (paquetes, `.blockmap`, `latest*.yml`). Acciones fijadas por SHA (las de `client-check.yml`). La firma solo si existen los secretos del repositorio. No se ejecuta en este sprint.
- **Checks nombrados:** `scan-package --dir apps/desktop/dist/linux-unpacked` → `OK`; `scan-package fails with a planted .swf` y `scan-package finds app.asar in a mac bundle layout` (`tools/release/test/scan.test.ts`, con carpetas sintéticas); `client-release workflow is manual only and pins actions by sha` (test que lee el YAML).
- **Test primero:** no.

### T7: pantalla de recursos y aviso de actualización (SONNET, UI con maqueta cerrada)

- **Lectura:** `docs/design-system.md`; pantallas del sprint 15 (`LoadingScreen`); `window.dc.assets` y `window.dc.updates` (T3 y T5); textos con `t()` y `fr.json` (sprint 30).
- **Maqueta `AssetsScreen`** (antes del login, sobre `--c-wood-950`): tarjeta centrada de 520×280 en `--c-parch-50`: título «Recursos del juego» (`--fs-xl`); texto de estado; `Gauge` de 480 con `doneBytes / totalBytes` y la etiqueta «1,2 GB de 1,5 GB · 14 MB/s · quedan 2 min» (velocidad media de los últimos 10 s); línea pequeña con `currentPath` recortado por la izquierda; botones «Pausar»/«Reanudar» (`secondary`) y, en error, «Reintentar» (`primary`).
- **Estados:** comprobando, descargando, en pausa, verificando, listo (pasa solo al login en 600 ms), sin conexión con versión instalada (no se muestra la pantalla; aviso discreto en el login «Sin conexión: usando recursos instalados»), sin conexión sin versión, `appTooOld` («Hay que actualizar la aplicación primero», con «Descargar» en modo `notify`), `incompatible`, `noSpace` («Falta espacio: hacen falta N GB libres»), error con la ruta que falló.
- **Maqueta `UpdateNotice`**: tostada abajo a la derecha de 360×96 (`--z-toast`). Modo `auto`: «Actualización <versión> lista», botones «Reiniciar ahora» (`primary`) y «Más tarde» (`ghost`); con sesiones conectadas, «Reiniciar ahora» abre un `Dialog`: «Se cerrarán N sesiones de Héroes conectadas. ¿Reiniciar?». Modo `notify`: «Hay una versión nueva: <versión>», botones «Descargar» (`primary`) y «Más tarde» (`ghost`); sin `Dialog` (no se reinicia nada).
- **Checks nombrados:** `AssetsScreen shows bytes and speed`, `AssetsScreen pause and resume`, `AssetsScreen noSpace message`, `UpdateNotice asks confirmation with connected sessions`, `UpdateNotice notify mode offers download`; capturas `sprint31-assets-downloading-linux.png`, `sprint31-assets-error-linux.png`, `sprint31-update-linux.png` y `sprint31-update-notify-linux.png` aprobadas (umbral 1 %); las de `-win32` y `-darwin` se generan en T9.
- **Test primero:** no.

### T8: e2e de instalación, descarga y actualización en Linux (SONNET, flujo real con la AppImage)

- **Lectura:** `docs/TESTING.md`; T1 a T5; `docs/release.md`; `apps/desktop/e2e/harness.ts` (cómo arrancan hoy los e2e).
- **Pasos:** `apps/desktop/e2e/sprint31.spec.ts` (marcado `@release`) con un adaptador por plataforma (`e2e/release/adapter.ts`: `build(version)`, `install(dir)`, `launch(args)`, `uninstall()`, `installedVersion()`); el spec elige el adaptador de `process.platform` y, si no existe, falla con «sin adaptador para <plataforma>: ver T9 del sprint 31» (no se salta). En este sprint solo `linux.ts`:
  1. Construye la versión `0.31.0` de la app (`-c.extraMetadata.version`) y publica en un directorio temporal con un `assets-out` de muestra (40 ficheros); arranca `release serve`.
  2. «Instala» la AppImage (copia a `<tmp>/bin/Demonis.AppImage`, `chmod 755`) y la arranca con `--update-base-url`, `--dc-user-data` temporal, `--password-store=basic` y `--remote-debugging-port=<libre>`; Playwright se conecta con `chromium.connectOverCDP` (pregunta 11). La pantalla de recursos llega a «listo» y el login aparece.
  3. Publica assets `B` con 3 ficheros cambiados y 1 nuevo: en el siguiente arranque se descargan exactamente 4 objetos (`/_stats` del servidor) y `current.json` pasa a `B` con `previous = A`.
  4. Con `--fail objects/:2` la descarga se recupera sola; con la app matada a mitad, el siguiente arranque reanuda y la versión `A` siguió sirviéndose.
  5. Publica la app `0.31.1`: aparece `UpdateNotice` en modo `auto`; «Reiniciar ahora» sustituye la AppImage, la app vuelve con `window.dc.version` = `0.31.1` y los mismos ajustes.
  6. Con la AppImage en una carpeta sin permiso de escritura, el aviso sale en modo `notify` y «Descargar» registra la URL de `downloads.json` (`linux-x64-appimage`).
  7. «Desinstala» (borra la AppImage) y comprueba que `userData` sigue.
- **Checks nombrados:** `xvfb-run -a pnpm test:ui -- sprint31 --grep @release` con todos los pasos en verde (duración en el informe); `xvfb-run -a pnpm test:ui -- sprint31` entero en verde.
- **Test primero:** no.

### T9: Windows y macOS en su máquina (SONNET, pendiente de plataforma; no bloquea el cierre)

- **Lectura:** este sprint, «Formatos por plataforma», «Firma» y «Actualización de la app»; T1, T6 y T8; `docs/release.md`.
- **Pasos (en cada máquina, cuando se trabaje en ella):**
  1. `pnpm release:build` y `release scan-package --all`.
  2. Adaptador `e2e/release/win32.ts`: instala en silencio (`Demonis-Setup-<v>.exe /S /D=<tmp>`), arranca `<tmp>/Demonis.exe`, actualiza en modo `auto` y desinstala con `"Uninstall Demonis.exe" /S`; `userData` sigue.
  3. Adaptador `e2e/release/darwin.ts`: descomprime el zip con `ditto -x -k` en una carpeta temporal y arranca `Demonis.app/Contents/MacOS/Demonis`; sin firma, el aviso sale en modo `notify` y «Descargar» registra la URL del `dmg` de su arquitectura; con firma, el paso 5 de T8 en modo `auto`.
  4. Capturas `sprint31-*-win32.png` y `sprint31-*-darwin.png`.
- **Checks nombrados:** en cada plataforma, `pnpm test:ui -- sprint31 --grep @release` en verde y `scan-package` → `OK`.
- **Test primero:** no.
- **Cierre:** si el sprint se cierra sin estas máquinas, T9 va a la sección «Pendiente» del informe y a `docs/backlog.md` (pregunta 10); el sprint puede quedar en `HECHO` con T1 a T8 en verde en Linux.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| `electron-builder config *`, `appMenuTemplate *` | `apps/desktop/test/main/builderConfig.test.ts`, `appMenu.test.ts` | Configuración de las tres plataformas y menú de macOS |
| `AssetStore *`, `AssetServer *` | `apps/desktop/test/main/assets/store.test.ts`, `server.test.ts` | Almacén y protocolo |
| Checks de T3 | `apps/desktop/test/main/assets/downloader.test.ts` | Descarga diferencial |
| `publish *`, `diff *`, `serve *` | `tools/release/test/*.test.ts` | Publicación multiplataforma |
| `updatePolicy table`, `updater *`, `openDownload *` | `apps/desktop/test/main/updates/{policy,updater}.test.ts` | Política por plataforma y reglas del actualizador |
| `scan-package *`, `client-release workflow *` | `tools/release/test/{scan,workflow}.test.ts` y comando | Paquete limpio y flujo manual |
| Componentes y capturas `sprint31-*-linux.png` | `packages/ui/test/update`, `apps/desktop/e2e/visual` | UI |
| `sprint31 @release` | `apps/desktop/e2e/sprint31.spec.ts` | Instalar, descargar, actualizar (Linux; Windows y macOS en T9) |

## Criterios de aceptación

En Linux (cierran el sprint):

```bash
pnpm check
pnpm release:build                                            # dist/Demonis-<v>-x86_64.AppImage, demonis_<v>_amd64.deb, latest-linux.yml
pnpm --filter @dc/release start scan-package --dir apps/desktop/dist/linux-unpacked   # OK <n> ficheros
pnpm --filter @dc/release start publish --assets assets-out --app apps/desktop/dist --out <tmp> --channel stable --min-app <v>
xvfb-run -a pnpm test:ui -- sprint31                          # en verde, @release incluido
node sprints/_decisiones.cjs . --check
```

En Windows y macOS (T9, cuando se trabaje en ellas):

```bash
pnpm release:build                                            # Windows: Demonis-Setup-<v>.exe, .blockmap, latest.yml; macOS: zip y dmg x64 y arm64, latest-mac.yml
pnpm --filter @dc/release start scan-package --all            # OK
pnpm test:ui -- sprint31 --grep @release                      # en verde
```

## Fuera de alcance

- Alojamiento real de la base de distribución y su dominio: decisión del usuario (pregunta 2); aquí todo funciona con cualquier carpeta servida por HTTPS.
- rpm, Snap, Flatpak, arm64 de Linux y de Windows, binario universal de macOS: backlog (pregunta 6).
- Actualización automática del `deb` (necesita root) y de macOS sin firma: solo aviso y descarga (preguntas 7 y 8).
- Ejecutar el flujo `client-release.yml`: cuando haya minutos de CI y el usuario lo pida.
- Revisar en macOS los atajos del sprint 30 con `Cmd`: se mira en T9 con la máquina; lo que falte va al backlog.
- Instalador completo sin conexión con los assets dentro: backlog (la importación desde carpeta, pregunta 3, cubre el caso).
- Compresión de objetos (Brotli) y las palancas de tamaño del backlog del sprint 10: el servidor HTTP puede comprimir al vuelo; los objetos se publican sin comprimir.
- Retirada del cliente Flash: sprint 32.

## Trampas conocidas

- **`files` de electron-builder** incluye por defecto todo el paquete y las `dependencies`: sin lista explícita se cuela `assets-out` (gigas) o `fixtures`, y con `pixi.js` o `react` en `dependencies` entran copias inútiles en `app.asar`.
- **pnpm y electron-builder**: comprobar con `scan-package` que `app.asar` lleva `node_modules/electron-updater` y sus dependencias resueltas (el diseño de enlaces de pnpm puede dejarlas fuera); si faltan, se anota y se ajusta la configuración, no se copia a mano.
- **`protocol.handle` antes de `ready`**: `registerSchemesAsPrivileged` tiene que llamarse antes del evento `ready`, o `fetch("dca://…")` falla. Ya lo hace el sprint 12; `AssetServer` no lo puede mover.
- **Playwright y los fusibles**: `_electron.launch` necesita `--inspect` en el proceso principal, que el fusible `EnableNodeCliInspectArguments` desactiva. Los e2e del paquete usan `--remote-debugging-port` y `connectOverCDP`; los demás e2e siguen con el Electron de desarrollo.
- **AppImage y FUSE**: la AppImage necesita `libfuse.so.2` (en esta máquina está). Donde no esté, `APPIMAGE_EXTRACT_AND_RUN=1`; el actualizador sigue funcionando porque `APPIMAGE` se define igual.
- **Sandbox de Chromium en Linux**: en distribuciones que restringen los espacios de nombres sin root (Ubuntu 24.04 con AppArmor), la AppImage puede negarse a arrancar. No se arregla con `--no-sandbox`; se documenta en `docs/release.md` (el `deb` instala `chrome-sandbox` con SUID).
- **Llavero en Linux**: sin servicio de secretos, `safeStorage` puede bloquearse esperando al llavero bajo `xvfb`; los e2e pasan `--password-store=basic`.
- **macOS sin firma**: Squirrel.Mac no aplica una actualización sin firma (por eso `notify`); arm64 no arranca sin al menos firma ad hoc (`identity: "-"`); los fusibles invalidan esa firma si no se rehace (`resetAdHocDarwinSignature`). Gatekeeper marca el `dmg` descargado: instrucciones en `docs/release.md`.
- **`dmg` solo en macOS**: necesita `hdiutil`. Desde Linux no se intenta.
- **NSIS desde Linux**: electron-builder necesita `wine` para editar el `.exe` (icono y versión); aquí no hay `wine`, así que Windows se construye en Windows (T9).
- **Antivirus y `.part`**: Windows Defender puede bloquear un fichero recién escrito unos segundos; el `rename` final se reintenta 3 veces con 200 ms.
- **`latest*.yml` y la URL**: electron-updater busca `latest.yml`, `latest-mac.yml` o `latest-linux.yml` en la URL del proveedor `generic`; la ruta `/app` tiene que coincidir con la de `publish`, y las tres plataformas comparten esa carpeta.
- **Publicar desde varias máquinas**: `publish` no puede limpiar `<dir>/app/` ni reescribir `downloads.json` entero; si lo hiciera, la última plataforma publicada borraría las otras.
- **Sin firma en Windows**: SmartScreen avisa en las primeras descargas; no es un fallo del instalador.
- **`perMachine: false`**: la app se instala en la carpeta de programas del usuario (`app.getPath` decide; no se escribe a mano); los tests no necesitan permisos de administrador.
- **Rutas largas y con espacios**: `objects/<aa>/<sha1>` mantiene las rutas cortas aunque `userData` sea profundo; `Application Support` lleva un espacio, así que nada de concatenar rutas en URL a mano (`pathToFileURL`).
- **Sprint 32**: su criterio de aceptación llama a `scan-package --dir apps/desktop/dist/win-unpacked`; en Linux la carpeta equivalente es `linux-unpacked` y `--all` vale en cualquier plataforma. La interfaz `--dir` no cambia.
- **Héroes**: un reinicio con 8 sesiones conectadas tumba 8 personajes; la confirmación es obligatoria.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | El manifiesto de C6 no lleva tamaños por fichero: la barra de progreso necesita el total de bytes | Bajo | `publish` escribe `manifests/<versión>.sizes.json` (`{sha1: bytes}`) junto al manifiesto, solo en la distribución; C6 no cambia. Si falta, `HEAD` por objeto con 8 en paralelo |
| 2 | ¿Dónde se aloja la base de distribución (servidor de Demonis, CDN, otro)? | Bajo | Configurable por `DC_UPDATE_BASE_URL`; hasta decidir, solo pruebas locales |
| 3 | ¿Se ofrece importar los assets desde una carpeta o un USB (`--assets-from <dir>`) para quien no tenga buena conexión? | Bajo | Sí, con la misma verificación de `sha1`; tarea pequeña dentro de T3 si el usuario lo aprueba. Diferida en la revisión final (28-oct-2026): no se implementa sin la aprobación del usuario; anotada en `docs/backlog.md` |
| 4 | ¿Certificado de firma de código? | Bajo | Sin firma en las tres plataformas; la construcción firma sola si se configuran `CSC_LINK` y `CSC_KEY_PASSWORD` (y notariza en macOS con `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` y `APPLE_TEAM_ID`) |
| 5 | El cliente es multiplataforma (Windows, macOS y Linux): este sprint solo planea el instalador NSIS de Windows | Firmada (usuario, 21-oct-2026) | Reescrito el 28-oct-2026 para las tres plataformas: NSIS x64 (Windows), `zip` y `dmg` x64 y arm64 (macOS), AppImage y `deb` x64 (Linux), electron-updater en las tres con aviso y descarga donde no puede aplicar la actualización; el e2e cierra en Linux y Windows y macOS se prueban en su máquina (T9) |
| 6 | ¿Qué formatos y arquitecturas se publican? | Bajo | NSIS x64; macOS x64 y arm64 por separado (sin binario universal, que necesita `lipo`); AppImage x64 y `deb` x64 (este solo si se construye sin herramientas del sistema). rpm, Snap, Flatpak y arm64 de Linux y Windows al backlog. Decisión provisional del orquestador (28-oct-2026) |
| 7 | macOS sin firma: Squirrel.Mac no aplica actualizaciones sin firma | Bajo | Modo `notify`: avisa y abre el `dmg` de su arquitectura; firma ad hoc para que arm64 arranque; instrucciones de Gatekeeper en `docs/release.md`. Con certificado, modo `auto`. Decisión provisional del orquestador (28-oct-2026) |
| 8 | ¿El `deb` se actualiza solo (electron-updater lo instala con `pkexec dpkg -i`)? | Bajo | No: modo `notify`, avisa y abre la descarga del `deb`; pedir la contraseña de administrador desde el juego es peor que una descarga. Decisión provisional del orquestador (28-oct-2026) |
| 9 | ¿Dónde se guardan los assets (unos 2,5 GB)? En Linux `userData` es `~/.config/Demonis` | Bajo | `userData/assets` en las tres plataformas, con `app.getPath`; sin ruta distinta por sistema (`XDG_DATA_HOME` o caché) para no tener tres reglas. Decisión provisional del orquestador (28-oct-2026) |
| 10 | ¿Se puede cerrar el sprint sin construir ni probar en Windows y macOS (no hay `wine` ni Mac aquí, ni minutos de CI)? | Bajo | Sí, como las capturas (regla 10 de `AGENTS.md`): `HECHO` con T1 a T8 en verde en Linux; T9 queda en «Pendiente» del informe y en `docs/backlog.md`, y `client-release.yml` queda escrito sin ejecutar. Decisión provisional del orquestador (28-oct-2026) |
| 11 | Los e2e del paquete no pueden usar `_electron.launch` (el fusible quita `--inspect`): ¿se relajan los fusibles en una construcción de pruebas? | Bajo | No: se prueba el paquete real con `--remote-debugging-port` y `connectOverCDP`. Revisión OPUS final (28-oct-2026, provisional, opción conservadora): un paquete normal rechaza `--remote-debugging-*` (y `--update-base-url`) y sale con código 2, porque las DevTools darían a cualquier proceso local el puente entero, también los secretos descifrados; solo los paquetes de e2e (`release-build.mjs --e2e`, `dcE2E` en el `package.json` del asar) y la app sin empaquetar los aceptan |
| 12 | Identidad del paquete: icono y responsable del `deb` | Bajo | Icono provisional dibujado en `build/icon.svg` (monograma con los colores del sistema de diseño) hasta que el usuario dé uno; `appId` `es.demonis.cliente`; responsable `Demonis <noreply@demonis.invalid>`, sin correos personales. Decisión provisional del orquestador (28-oct-2026) |
| 13 | ¿En macOS la app sigue viva en el Dock al cerrar la ventana, como es costumbre allí? | Bajo | No: cerrar la ventana cierra la app en las tres plataformas (todas las sesiones viven en esa ventana y seguir conectado sin ventana sería peligroso con Héroes). Decisión provisional del orquestador (28-oct-2026) |
