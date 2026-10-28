# Publicación del cliente (sprint 31)

La app (paquetes de cada sistema) y los assets (almacén por contenido) se publican en una misma carpeta `<dir>` que luego se sube a la base `https://...`. Los assets son los mismos para Windows, macOS y Linux; la app se construye en cada sistema.

## Pasos

1. Generar los assets: `pnpm pipeline all` (produce `assets-out/` con `manifest.json`).
2. En cada máquina, construir la app de ese sistema: `pnpm release:build` (lo define T1; deja los paquetes y los `latest*.yml` en `apps/desktop/dist/`). La URL de actualización se fija al construir con `DC_UPDATE_BASE_URL=https://ejemplo.org/demonis`.
3. En cada máquina, publicar sobre la misma `<dir>`:
   ```bash
   pnpm release:publish --out <dir> --assets assets-out --app apps/desktop/dist --channel stable --min-app 0.1.0
   ```
   - Comprueba el `sha1` de cada fichero de `files` contra el manifiesto; si uno no coincide, falla con su ruta y no escribe nada.
   - Copia a `<dir>/assets/objects/<aa>/<sha1>` solo los objetos que faltan, y escribe `manifests/<version>.json`, `manifests/<version>.sizes.json` y `channels/<canal>.json`.
   - Copia a `<dir>/app/` los `latest*.yml`, `.blockmap`, `.exe`, `.zip`, `.dmg`, `.AppImage` y `.deb` de `--app` y fusiona `downloads.json`. Nunca copia `_build/` ni borra lo de otra plataforma.
   - Falla si `--min-app` es mayor que la versión de algún `latest*.yml` de `<dir>/app/` (esa plataforma quedaría en `appTooOld`).
   - Es idempotente: una segunda ejecución sin cambios informa `0 objetos nuevos` y no escribe nada.
4. Subir `<dir>` a la base (rsync, S3, nginx, lo que sea; solo ficheros estáticos con `Range`).

## Otras órdenes

```bash
pnpm release:diff --from <dir>/assets/manifests/<v1>.json --to <dir>/assets/manifests/<v2>.json
pnpm serve --dir <dir> --port 8080 [--fail '*/objects/*:2'] [--fail '*/objects/ab/*:1:cut'] [--slow 200]
```

- `release:diff` lista rutas nuevas (`+`), cambiadas (`~`) y borradas (`-`) y los bytes que descargaría una app que tiene el primero (cada `sha1` nuevo cuenta una vez). Lee los tamaños de `<v2>.sizes.json`, o de `--assets <carpeta>` si no existe.
- `serve` es un servidor estático de pruebas en `127.0.0.1` con `Range` y `HEAD`. `GET /_stats` devuelve el número de peticiones por ruta. `--fail <patrón>:<n>[:500|cut]` hace fallar las `n` primeras peticiones cuya ruta case con el patrón (`*` comodín): `500` responde error y `cut` corta la conexión a mitad del cuerpo. El contador es de la regla, no de cada ruta. Las peticiones con cabecera `Range` se cuentan además bajo `range:<ruta>`. En producción la base tiene que ser `https://`; la app solo acepta `http://` para `127.0.0.1` y `localhost`.

## Escáner del paquete y construcción manual

```bash
pnpm exec tsx tools/release/src/cli.ts scan-package --dir apps/desktop/dist/linux-unpacked
pnpm exec tsx tools/release/src/cli.ts scan-package --all [--dist apps/desktop/dist]
```

- Acepta `*-unpacked`, `mac/Demonis.app` y `mac-arm64/Demonis.app` (busca `app.asar` en `resources/` o `Contents/Resources/`). Falla si hay `.swf`, `pepflashplayer*`, `ruffle*`, `flash*.dll`, `assets-out`, `fixtures`, `.map` o secretos (`.env`, `secrets.json`), tanto en disco como dentro del asar. Imprime `OK <n> ficheros, <bytes>`.
- `.github/workflows/client-release.yml` solo tiene `workflow_dispatch` (matriz de Linux, Windows y macOS: `pnpm check`, `pnpm release:build`, escáner y artefactos). No se lanza mientras no haya minutos de CI; la firma solo se activa si existen los secretos `CSC_LINK`, `CSC_KEY_PASSWORD` y `APPLE_*`.

## Variables

| Variable | Para qué |
|---|---|
| `DC_UPDATE_BASE_URL` | Base de actualización escrita en `resources/app-update.yml` y `dc-release.json` al construir |
| `CSC_LINK`, `CSC_KEY_PASSWORD` | Certificado de firma (Windows y macOS) |
| `CSC_NAME` | Identidad de firma de macOS ya instalada en el llavero |
| `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID` | Notarización en macOS |

Sin certificado se construye sin firmar (en macOS, firma ad hoc y `signed: false`).

## Canales y versiones

- `channels/stable.json` apunta a la versión de assets vigente; `beta` es opcional (`--channel beta`).
- Volver a la versión anterior: reescribir `channels/<canal>.json` con los datos de la versión previa (`version`, `manifestSha1`, `totalBytes`, `fileCount`, `minApp`, `pipelineVersion`). Los objetos y manifiestos antiguos siguen publicados, así que no hay que subir nada más. Para la app, volver a publicar el `latest*.yml` anterior.

## Instalar y abrir en cada sistema

- **Windows** (`Demonis-Setup-<v>.exe`, por usuario): sin firma, SmartScreen avisa en las primeras descargas; «Más información» y «Ejecutar de todas formas».
- **macOS** (`Demonis-<v>-<arch>.dmg`): sin firma de desarrollador, la primera vez se abre con clic derecho y «Abrir» (macOS 14 y anteriores), o en Ajustes del Sistema, «Privacidad y seguridad», «Abrir igualmente» (macOS 15 y posteriores). Sin firma, la app avisa de las versiones nuevas y abre la descarga en lugar de actualizarse sola.
- **Linux AppImage**: `chmod +x Demonis-<v>-x86_64.AppImage && ./Demonis-<v>-x86_64.AppImage`. Se actualiza sola si el fichero y su carpeta se pueden escribir.
- **Linux deb**: `sudo apt install ./demonis_<v>_amd64.deb`. Avisa de las versiones nuevas y abre la descarga.

## e2e del paquete (Linux)

```bash
xvfb-run -a pnpm test:ui -- sprint31 --grep @release   # solo el e2e del paquete (unos 2 min 20 s)
xvfb-run -a pnpm test:ui -- sprint31                   # además la instancia única y las capturas
```

- `apps/desktop/e2e/sprint31.spec.ts` construye la AppImage 0.31.0 y la 0.31.1 con `scripts/release-build.mjs` (`--version`, `--only appimage`, `--out`; es la misma construcción que `pnpm release:build`, sin el `deb` ni `dist/`), publica con `release publish` en una carpeta temporal y sirve con `release serve`. HOME y `XDG_CONFIG_HOME` apuntan a una carpeta temporal; no toca `~/.config`.
- Los assets son un subconjunto de `assets-out` (idioma `es`, UI y catálogos que pide el login, unos 150 ficheros) más ficheros propios en `e2e/`; las versiones B, C y D solo cambian o añaden ficheros `e2e/`. Necesita `assets-out/manifest.json`.
- La AppImage se construye con `--e2e` (fija `dcE2E: true` en el `package.json` del asar; un paquete normal rechaza `--remote-debugging-*` y `--update-base-url`) y se conecta con `chromium.connectOverCDP` a `--remote-debugging-port` (los fusibles quitan `--inspect`). El relanzado de electron-updater no conserva los argumentos: el spec comprueba la sustitución por el `sha512` de la AppImage y vuelve a lanzar a mano.
- Windows y macOS: un adaptador por sistema en `apps/desktop/e2e/release/` (T9).

