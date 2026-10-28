# Sprint 31, revisión final (ronda 1)

Revisor: OPUS (`s31_final`, Opus 5.5). Fecha: 28-oct-2026. Base revisada: `95031223..7ae4b89d` (T1 a T8). Árbol de trabajo: el
principal, rama `main`. Foco: seguridad del actualizador, de la apertura de enlaces de descarga y del protocolo `dca://`.

## Resumen

Ocho hallazgos de seguridad, corrección o requisitos, los ocho arreglados en esta ronda con test: la regla de Héroes (no
reiniciar con sesiones conectadas sin confirmación) solo la cumplía el renderer; `dc:updates:*` no validaba argumentos; las
DevTools remotas (pregunta 11) y `--update-base-url` se aceptaban en cualquier paquete; la ventana podía navegar a cualquier URL
(también a un SVG de `dca://`); `dca://` no llevaba `nosniff` ni CSP; el cambio de `userData` de T8 dejaba sin ajustes,
roster ni contraseñas a quien usaba `pnpm dev`; y dos e2e del proyecto `ui` que el sprint había roto (`smoke` por la versión
que T8 pasa al preload y `sprint03` por la superficie ampliada de C2). La pregunta 3 queda diferida y en el backlog; el fusible
`GrantFileProtocolExtraPrivileges` se mantiene (decisión anotada). `pnpm check`, `pnpm test:ui -- sprint31` y el proyecto `ui`
completo en verde. Nada pide segunda ronda.

## Hallazgos de corrección y requisitos

| # | Hallazgo | Gravedad | Estado |
|---|---|---|---|
| 1 | `restartNow` reiniciaba con sesiones conectadas si el renderer lo pedía; la confirmación solo existía en `UpdateNotice` | Seguridad (regla de Héroes del sprint) | Arreglado |
| 2 | `dc:updates:*` no validaba argumentos (los `send` y `status` aceptaban cualquier cosa) | Seguridad (norma del sprint 03) | Arreglado |
| 3 | Un paquete normal aceptaba `--remote-debugging-port` (pregunta 11) | Seguridad | Arreglado (decisión) |
| 4 | Un paquete normal aceptaba `--update-base-url` (otra base de assets y de app) | Seguridad | Arreglado |
| 5 | La ventana no bloqueaba navegación ni `window.open` | Seguridad (endurecimiento) | Arreglado |
| 6 | `dca://` sin `X-Content-Type-Options` ni CSP en la respuesta | Seguridad (cabeceras de `dca://`) | Arreglado |
| 7 | `userData` pasó de `<appData>/@dc/desktop` a `<appData>/Demonis` (T8): ajustes, Héroes, `ui.layout` y contraseñas «perdidos» | Regresión de datos | Arreglado (migración) |
| 8 | `smoke` (versión `44.4.5`, la de Electron) y `sprint03` (claves `assets` y `updates`) fallaban en el proyecto `ui` | Corrección (regresión de T8) y requisito (C2 ampliado) | Arreglado |

### 1. Confirmación del reinicio también en el `main`

`Updater.restartNow()` llamaba a `quitAndInstall` en `auto` + `ready` sin mirar las sesiones; la única barrera era el `Dialog` de
`UpdateNotice`, y entre la relectura de la cifra y el clic podía conectarse una sesión. Ahora es `restartNow(confirmedSessions?)`:
con N sesiones conectadas solo reinicia si `confirmedSessions >= N`; si no, registra `restart-needs-confirmation` y reemite el
estado con la cifra nueva (el aviso vuelve a pedir confirmación). `UpdateNotice` pasa `0` sin sesiones y la cifra del `Dialog`
al confirmar; el preload valida el entero. Ampliación de C2 anotada en `docs/CONTRACTS.md` y `docs/ipc.md`.

Test `Updater.test.ts` «restartNow with connected sessions needs them all confirmed», en rojo con el `Updater.ts` de `HEAD`:

```
   × Updater > restartNow with connected sessions needs them all confirmed 5ms
```

y `UpdateNotice.test.tsx` comprueba `restartNow(3)` tras confirmar y `restartNow(0)` sin sesiones.

### 2. Argumentos de `dc:updates:*`

`updatesHandlers.ts` comprobaba el remitente pero no los argumentos. Ahora `status` con argumentos responde `invalid`;
`restartNow` acepta nada o un entero `>= 0` y `later`/`openDownload` ningún argumento (lo demás se ignora), como `dc:assets:*`.
Test «updates handlers reject other senders» ampliado (`"3"`, `-1`, `1.5`, dos argumentos y `status("x")`), en rojo con el
`updatesHandlers.ts` de `HEAD`:

```
   × Updater > updates handlers reject other senders 7ms
```

### 3. DevTools remotas en producción (pregunta 11)

Decisión (provisional, opción conservadora, anotada en la tabla del sprint y en `docs/decisions.md`): un paquete normal las
rechaza. Con ellas cualquier proceso local tendría el puente entero, también `secrets.get` (contraseñas descifradas con
`safeStorage`, que en macOS saltaría el permiso del llavero). `main/hardening.ts`: `isTestPackage` (sin empaquetar, o con
`dcE2E: true` en el `package.json` de `app.asar`) y `remoteDebugArgs`; en un paquete normal el `main` quita
`remote-debugging-port`, `-pipe` y `-address` de la línea de órdenes de Chromium y, si se pasaron, sale con código 2.
`release-build.mjs --e2e` fija `dcE2E` con `-c.extraMetadata` (dentro del asar, protegido por el fusible de integridad en
Windows y macOS) y el adaptador `e2e/release/linux.ts` lo usa. `_electron.launch` sigue funcionando (sin empaquetar).

Comprobado con dos AppImage construidas igual salvo `--e2e`:

```
normal:  sin la marca en el package.json del asar; --remote-debugging-port=9555
         -> "--remote-debugging-*: no se admite en esta versión de la app", exit=2; /json/version sin respuesta
--e2e:   con la marca -> /json/version responde ("Browser": "Chrome/152.0.7977.130")
```

Test `hardening.test.ts` «remote debugging is refused in a packaged app unless built for e2e» y «remoteDebugArgs finds every
remote debugging switch».

### 4. `--update-base-url` solo en paquetes de pruebas

El sprint lo define «en tiempo de ejecución (tests)», pero el paquete normal lo aceptaba: un acceso directo con
`--update-base-url=https://otro` cambiaba de dónde se bajan los assets y la app (electron-updater solo comprueba el `sha512` del
`latest*.yml` que sirve esa misma base). Ahora el mismo `isTestPackage` lo exige; si no, salida con código 2. El e2e del paquete
lo sigue usando (construye con `--e2e`).

### 5. Navegación y ventanas nuevas

No había `will-navigate` ni `setWindowOpenHandler`. Con assets bajados de la red, un enlace o una redirección a
`dca://assets/x.svg` habría cargado ese documento en la ventana con el preload (y el remitente válido, porque sería el marco
principal). `hardenWebContents` cancela `will-navigate` y `will-redirect` y deniega `window.open`; la app no navega nunca (la
recarga no dispara `will-navigate`). Test «hardenWebContents blocks navigation and new windows».

### 6. Cabeceras de `dca://`

Toda respuesta lleva además `X-Content-Type-Options: nosniff` y `Content-Security-Policy: default-src 'none'; sandbox`. No afecta a
`<img>`, texturas, `fetch` ni `<audio>` (la CSP de una respuesta solo rige si se abre como documento); lo confirman las capturas
y el proyecto `ui` completo. Test: aserciones nuevas en «AssetServer resolves path through manifest sha1».

### 7. Migración del directorio de datos

Comprobado con Electron 44 y un `package.json` mínimo: con `name: "@dc/desktop"` y sin `productName`, `pnpm dev` (`electron .`)
usaba `~/.config/@dc/desktop`; con el `productName` de T8 usa `~/.config/Demonis` (lanzado con un script, `~/.config/Electron`,
que es lo de los e2e). Quien jugara con `pnpm dev` perdía `store.json` (ajustes, `heroes.*`, `ui.layout`, logros) y
`secrets.json`. El paquete no se había publicado nunca, así que no hay más origen que ese.

`main/userDataMigration.ts`: al arrancar la primera instancia sin `--dc-user-data`, copia `store.json` y `secrets.json` de
`<appData>/@dc/desktop` si el destino no tiene ninguno de los dos (`COPYFILE_EXCL`, `secrets.json` a `0600`); no borra ni toca el
origen y no se repite. Limitación anotada en `docs/ipc.md` y `docs/backlog.md`: la clave de `safeStorage` del llavero va por nombre
de app, así que una contraseña guardada puede no descifrarse con el nombre nuevo; `secrets.get` ya devuelve `undefined` en ese caso
y se vuelve a pedir. Tests `userDataMigration.test.ts` (copia una vez y conserva el origen, nunca pisa un destino, sin datos
antiguos, fallo sin excepción).

### 8. `smoke` y `sprint03` en el proyecto `ui`

- T8 pasaba `--dc-app-version=<app.getVersion()>` siempre; lanzado con un script (`_electron.launch` con `out/main/index.js`)
  Electron no lee el `package.json` y `getVersion()` es la de Electron: `smoke` vio `44.4.5` en lugar de `0.0.0`. Ahora
  `appVersionArguments` solo lo pasa empaquetada (sin empaquetar, el preload usa la compilada, como antes de T8). Test
  `appVersion.test.ts` «passes the package version only when packaged». El paso 6 del e2e (`0.31.1` tras actualizar) sigue en verde.
- `sprint03` comprobaba las claves exactas de `window.dc`; T3 y T5 añadieron `assets` y `updates` por especificación (ampliación de
  C2). Se actualiza la lista esperada.

## Comprobado sin hallazgos

- **`dc:assets:*`**: remitente (marco principal de la ventana) y `invalid` con argumentos de más en los cinco canales; `start` no
  espera a la ejecución.
- **`openDownload`**: solo en `notify`; clave por plataforma, arquitectura y paquete; `new URL(file, <base>/app/)` y aceptación solo si
  queda bajo `<base>/app/` y es `https://` o `http://` a `127.0.0.1`/`localhost` (rechaza `../`, URL absolutas ajenas y otros
  esquemas); en tests se registra en lugar de abrirse.
- **`dca://`**: `parseAssetKey` rechaza `..`, `.`, `\`, `:`, NUL, `%2e%2e`, codificación inválida, otro host, usuario o puerto;
  `Object.hasOwn` sobre `files` (sin `__proto__` ni `constructor`) y `sha1` con `^[0-9a-f]{40}$` antes de `pathFor`; 503 sin versión.
- **Verificación**: `manifestSha1` sobre los bytes descargados, `version` igual a `sha1(stableStringify(files))[0..12]` y a la del
  canal, cada `sha1` de `files` validado; cada objeto se verifica por `sha1` antes del `rename` a `objects/`. El canal valida todos
  sus campos (`version` de 12 hex, así que no hay traversal al escribir `manifests/<version>.json`) y el nombre del canal.
- **Escritura atómica y `gc`**: `current.json` por temporal, `fsync` y `rename` con 3 intentos ante `EPERM`/`EBUSY`/`EACCES`;
  `commit` exige todos los objetos; `gc` solo dentro de `objects/` y `manifests/`, conserva `version` y `previous`, no borra nada si
  un manifiesto protegido es ilegible y quita `.part` de más de 7 días.
- **Base de distribución**: `normalizeBaseUrl` (runtime) y `release-build.mjs` aceptan `https://` o `http://` a localhost; el runtime
  además rechaza usuario, contraseña, query y fragmento (una base así deja el actualizador en `disabled`).
- **Fusible `GrantFileProtocolExtraPrivileges`** (lo dejó T1 para la revisión): se mantiene activado. El renderer se carga con
  `loadFile` y módulos ES desde `file://`, que sin ese privilegio no cargan; quitarlo exige servir el renderer por un esquema propio.
  Con la navegación bloqueada (hallazgo 5) no entra contenido ajeno en `file://`. Decisión conservadora, en `docs/ipc.md` y en
  `docs/backlog.md`.
- **Preguntas abiertas**: la 3 (importar desde carpeta) queda diferida a la espera del usuario y en el backlog; la 11 actualizada con
  la decisión del hallazgo 3. `docs/decisions.md` regenerado.
- **Definición de HECHO**: ningún `.skip`, `.only`, `@ts-ignore` ni `TODO` nuevo en `95031223..` (más esta ronda).

## Capturas Playwright del proyecto `ui` completo

| Ejecución | Resultado | Fallan |
|---|---|---|
| `HEAD` con los arreglos 1 a 7 | 2 failed, 6 skipped, 140 passed (18,3 min) | `smoke`, `sprint03` (hallazgo 8) |
| Tras el arreglo 8 | `smoke` y `sprint03`: 9 passed | ninguno |

Ninguna captura cambió: no se regeneró ninguna. Los 6 saltados son los SSIM contra el Flash (sin capturas del Flash).

## Estilo y mejoras opcionales (no abren ronda)

- La descarga de un objeto no corta el cuerpo al pasar su tamaño de `sizes.json` (lo descarta al verificar, pero un servidor
  comprometido puede llenar el disco antes). En el backlog.
- `apply()` con una descarga en curso: el `gc` posterior borra objetos ya bajados de la versión en curso; el `commit` siguiente lo
  detecta y se vuelven a bajar. Hoy no hay botón «Aplicar ahora». En el backlog.
- `release-build.mjs` sin `DC_UPDATE_BASE_URL` usa `https://updates.demonis.invalid` con un aviso; para una publicación real podría
  fallar en lugar de avisar.
- `second instance focuses existing window` (T1) falló una vez de tres ejecuciones de `pnpm test:ui -- sprint31`, en la espera de
  `isMinimized` bajo `xvfb` (antes de lanzar la segunda instancia, así que no es la lógica de instancia única); suelto pasó 3 de 3 y
  la ejecución final de `sprint31` y la del proyecto `ui` completo lo pasaron. Si vuelve, la espera de la minimización bajo `xvfb`.
- El relanzado de electron-updater no conserva argumentos (duda de T8): con el hallazgo 4 es lo que se quiere en producción.

## Comandos finales

```
pnpm exec vitest run --project desktop apps/desktop/test/main/updates/Updater.test.ts   (con Updater.ts y updatesHandlers.ts de HEAD)
                                                  -> 2 rojos (arriba); con los arreglos, 16 passed
pnpm exec vitest run --project desktop apps/desktop/test/main   -> 20 ficheros, 119 passed (antes de hallazgo 8)
node apps/desktop/scripts/release-build.mjs --platform linux --only appimage --out <tmp> [--e2e]   -> las dos AppImage del hallazgo 3
pnpm check                                        -> exit 0; Test Files 441 passed, Tests 3591 passed
cd server && docker compose up -d
xvfb-run -a pnpm test:ui -- sprint31              -> catálogo 93 passed; Electron 12 passed (2,4 min); total 173 s, exit 0
                                                  (una ejecución intermedia: 1 failed, `second instance focuses existing window`
                                                  al esperar `isMinimized`; suelto, 3 de 3 en verde; ver abajo)
pnpm --filter @dc/desktop exec electron-vite build
cd apps/desktop && xvfb-run -a pnpm exec playwright test --project=ui   -> 2 failed / 6 skipped / 140 passed (18,3 min); los 2 del hallazgo 8
xvfb-run -a pnpm exec playwright test --project=ui e2e/smoke.spec.ts e2e/sprint03.spec.ts  -> 9 passed
node sprints/_decisiones.cjs . && node sprints/_decisiones.cjs . --check   -> docs/decisions.md al día
docker compose stop
```

El servidor queda parado.

## Pendiente

- T9 (Windows y macOS en su máquina) y las capturas `-win32` y `-darwin`: sin esas máquinas.
- Comprobar con un llavero real en las tres plataformas si las contraseñas migradas se descifran con el nombre nuevo (backlog).
- `sprints/reports/sprint-31.md` (informe del sprint): lo escribe el orquestador al cerrar.
