# Sprint 31, T1: electron-builder para las tres plataformas y construcción de Linux

Fecha: 28-oct-2026. Ejecutor: `s31_t1` (Sonnet). Estado: HECHO.

## Qué se hizo

- Dependencias exactas en `@dc/desktop` (anotadas en `docs/versions.md`): `electron-builder` 26.17.0, `@electron/fuses` 2.1.3,
  `@resvg/resvg-js` 2.6.2 (icono) y `yaml` 2.9.1 (test) en `devDependencies`; `electron-updater` 6.8.10 en `dependencies`.
  `pixi.js`, `react` y `react-dom` pasan a `devDependencies` (mismas versiones). Se fijan 26.17.0 y 6.8.10 y no las
  26.18.0 y 6.8.11 porque estas son del 26-oct (menos de 2 semanas).
- `apps/desktop/electron-builder.yml`: común (`appId`, `asar`, `files` = `out/**` + `package.json`, sin mapas, `afterPack`, `publish: generic`
  con `${env.DC_UPDATE_BASE_URL}/app`, `extraResources` de `build/dc-release.json`) y las tres plataformas con los nombres de artefacto del sprint.
- `build/icon.svg` (monograma D, tokens `--c-wood-950` y `--c-parch-50`), `build/icon.png` 1024x1024 (script `scripts/make-icon.mjs`
  con resvg) y `build/entitlements.mac.plist`.
- `scripts/afterPack.cjs`: fusibles (`RunAsNode`, `NODE_OPTIONS` e `--inspect` desactivados; integridad del asar, `OnlyLoadAppFromAsar` y
  cifrado de cookies activados) y `resetAdHocDarwinSignature` en macOS sin certificado.
- `scripts/release-build.mjs` (`pnpm release:build` en la raíz): elige `--linux`, `--win` o `--mac` por `process.platform` o `--platform <p>`;
  escribe `build/dc-release.json` (`{ baseUrl, signed, packageType }`, ignorado por git) antes de cada pasada; valida `DC_UPDATE_BASE_URL`
  (`https://` o `http://` a localhost/127.0.0.1; sin definir, usa `https://updates.demonis.invalid` con un aviso); firma solo con las variables
  `CSC_*` (macOS sin ellas: `mac.identity=-`; con ellas: `hardenedRuntime` y entitlements).
- `main`: `requestSingleInstanceLock()` tras fijar `userData` y `focusExistingWindow` en `second-instance` (`singleInstance.ts`, pura);
  `appMenu.ts` (`appMenuTemplate(platform)`, solo `darwin`) instalado en `ready`. Cerrar la ventana ya cerraba la app (`window-all-closed`).
- `package.json` de `@dc/desktop`: `description`, `homepage` (`https://demonis.invalid`), `author` y `desktopName` (los exige fpm y la
  integración con el escritorio); `syncDesktopName: true` en `linux`.
- `knip.jsonc`: `scripts/*.{cjs,mjs}` como puntos de entrada de `apps/desktop` y `electron-builder`/`electron-updater` en `ignoreDependencies`.
- `docs/ipc.md` (sección Empaquetado) y `docs/versions.md`.

## Comandos y salida

```
pnpm release:build            -> exit 0, 1 min 13 s (descarga electron, appimage, 7zip y fpm la primera vez)
ls -l apps/desktop/dist
  126435933  Demonis-0.0.0-x86_64.AppImage        (120,6 MiB, limite 150 MB)
  100767884  demonis_0.0.0_amd64.deb
        380  latest-linux.yml                     (url y sha512 de la AppImage, blockMapSize 135684)
npx @electron/fuses read --app apps/desktop/dist/linux-unpacked/demonis
  RunAsNode is Disabled; EnableNodeOptionsEnvironmentVariable is Disabled; EnableNodeCliInspectArguments is Disabled
  EnableEmbeddedAsarIntegrityValidation is Enabled; OnlyLoadAppFromAsar is Enabled; EnableCookieEncryption is Enabled
ar t demonis_0.0.0_amd64.deb  -> debian-binary, control.tar.xz, data.tar.xz
desktop-file-validate (del .desktop del deb)  -> sin avisos (VALID)
npx asar list app.asar        -> /out (main, preload, renderer), /package.json y /node_modules con electron-updater y sus dependencias;
                                 ni pixi.js ni react fuera de los bundles de Vite, ni SWF, Ruffle o Pepper
dist/linux-unpacked/demonis --remote-debugging-port=9333 -> /json lista la página «Demonis» cargada desde app.asar
npx playwright test --project=ui sprint31-t1 smoke -> 2 passed (second instance focuses existing window)
pnpm check (tras git merge main) -> verde: 429 ficheros de test, 3494 tests
```

Tests nuevos (`apps/desktop/test/main/packaging.test.ts`): `electron-builder config covers three platforms`,
`appMenuTemplate has edit roles on darwin and is null elsewhere`, y dos de `focusExistingWindow`. E2e:
`apps/desktop/e2e/sprint31-t1.spec.ts` con `second instance focuses existing window` (minimiza la ventana, lanza una segunda ejecución con el
mismo `--dc-user-data`, comprueba que sale con código 0 y que la primera se restaura y sigue con una sola ventana).

## Desviaciones y decisiones

- **Linux en dos pasadas** (deb y luego AppImage): `packageType` va dentro del paquete (`dc-release.json`) y el actualizador lo necesita para
  decidir `notify` o `auto`. electron-builder escribe `latest-linux.yml` en cada pasada, incluso para el deb; la AppImage va la última para
  que el `latest-linux.yml` final sea el suyo. Con una sola pasada el `deb` y la AppImage compartirían `packageType`.
- **`resources/package-type`**: lo escribe electron-builder solo en el deb (`deb`); la AppImage no lo lleva. T3 puede usar tanto eso como
  `dc-release.json.packageType` (`appimage`, `deb`, `nsis`, `mac`).
- **`artifactName` del zip de macOS**: electron-builder no admite `zip.artifactName`; se usa `mac.artifactName` (el dmg lo sustituye con el suyo).
- **Fusible `GrantFileProtocolExtraPrivileges`** queda en su valor por defecto (activado): el renderer se carga con `loadFile`. Candidato a
  revisar en la revisión OPUS final.
- **Icono**: el script de rasterizado vive en `apps/desktop/scripts/make-icon.mjs` y no en `tools/release` (es de T4); `icon.png` está versionado.
- `deb` sí se construye sin herramientas del sistema (electron-builder descarga `fpm`), así que se queda en el objetivo.
- Los `dist/` no se versionan (`dist/` ya estaba en `.gitignore`).
- Windows y macOS no se han construido (sin `wine` ni Mac): T9.

## Dudas

- Ninguna bloqueante. Con el sandbox de `chrome-sandbox` sin SUID, una AppImage en un sistema sin espacios de nombres de usuario necesita
  `--no-sandbox`; no se ha tocado (documentable en `docs/release.md`).

## Para las tareas siguientes

- `resources/dc-release.json` = `{ baseUrl, signed, packageType }` con `packageType` en `nsis | mac | appimage | deb`; `resources/app-update.yml`
  lo genera electron-builder desde `publish` (genérico, `<base>/app`). `process.resourcesPath` los contiene también en el `linux-unpacked`.
- `pnpm release:build` deja en `apps/desktop/dist/` los paquetes y `latest-linux.yml` (Linux); `DC_UPDATE_BASE_URL` fija la base.
- `electron-updater` 6.8.10 ya está en `dependencies` y dentro del asar; el `main` solo tiene que importarlo (quitar entonces la línea de
  `knip.jsonc`).
- `focusExistingWindow` y `mainWindow` están en `src/main/index.ts`; T3 puede reutilizar `mainWindow` para el aviso de actualización.
- El e2e del paquete (T7) debe lanzar el binario con `--remote-debugging-port` (los fusibles quitan `--inspect`); ya se comprobó a mano.
