# Sprint 31, T8: e2e de instalación, descarga y actualización en Linux

Fecha: 28-oct-2026. Ejecutor: `s31_t8` (Sonnet). Estado: HECHO.

## Qué se hizo

- `apps/desktop/e2e/sprint31.spec.ts` (`@release`, 7 pasos en serie) contra la AppImage real y `release serve`:
  1. Primer arranque: la pantalla de recursos aparece con su `meter`, el estado pasa por `downloading` con `doneFiles` creciente, el login
     aparece, `current.json` = `{A, previous: null}` y el servidor recibe exactamente un `GET` por objeto (148).
  2. Versión B (3 ficheros cambiados y 1 nuevo): con A instalada la app abre sin pantalla de recursos, baja en segundo plano exactamente los
     4 objetos nuevos (rutas comprobadas una a una, sin ninguno más), `apply()` deja `current.json` = `{B, previous: A}`.
  3. Versión C con `--fail '*/objects/*:2'`: la descarga se recupera sola (peticiones = objetos nuevos + 2, sin `errorPath`).
  4. Versión D con `--fail '*/objects/*:1:cut'`: se mata el proceso (grupo entero) con un `.part` a medias; `current.json` sigue en C; en el
     arranque siguiente `dca://assets/...` sigue sirviendo (200), la descarga reanuda con `Range` (peticiones `range:` > 0), pide los objetos
     que tenían `.part` y solo de D, y no queda ningún `.part`.
  5. AppImage en carpeta de solo lectura (`chmod 555`): aviso con `data-update-mode="notify"` y 0.31.1; «Descargar» registra en el log del
     `main` la URL `<base>/app/Demonis-0.31.1-x86_64.AppImage` (la de `downloads.json`, clave `linux-x64-appimage`).
  6. Actualización de 0.31.0 a 0.31.1 desde `latest-linux.yml`: aviso `auto`, «Reiniciar ahora», la AppImage instalada pasa a tener el
     `sha512` de la 0.31.1 y electron-updater relanza la nueva; se vuelve a lanzar con DevTools y `window.dc.version` = `0.31.1`, el ajuste
     guardado en `settings` sigue y los assets siguen en D.
  7. «Desinstalar» (borrar la AppImage): `userData/assets` sigue intacto.
- Adaptador por plataforma: `e2e/release/adapter.ts` (interfaz `build`, `install`, `launch`, `running`, `killAll`, `installedVersion`,
  `uninstall`, `userDataDir`; `adapterFor` devuelve `null` si no hay adaptador y el spec falla con «sin adaptador para <plataforma>: ver T9 del
  sprint 31», sin saltarse), `e2e/release/linux.ts` (AppImage, `chromium.connectOverCDP`) y `e2e/release/support.ts` (muestra de assets,
  `release publish` y `release serve` como procesos).
- Muestra de assets (desviación pedida): no se publican los 40.000 ficheros. La versión A son 152 ficheros (148 objetos, 13,3 MB): el subconjunto
  real de `assets-out` que necesita el login (`data/`, `lang/es/`, `ui/`, `demonis/gladiatrool/`, `demonis/modern/spells.json`,
  `demonis/itemstats-extra.json`) más 6 ficheros propios en `e2e/`. B, C y D solo cambian o añaden ficheros `e2e/` (D con tres de 3 MB). Cada
  versión tiene su propio `manifest.json` válido (`version` = sha1 de `stableStringify(files)`). El e2e necesita `assets-out/manifest.json`.
- `docs/release.md`: sección «e2e del paquete (Linux)» y la clave `range:<ruta>` de `/_stats`.

## Arreglos de bugs reales

1. **`window.dc.version` valía siempre la del `package.json` compilado** (`0.0.0`), no la del paquete (`-c.extraMetadata.version`). Lo vio el
   paso 6. Ahora el `main` pasa `--dc-app-version=<app.getVersion()>` en `additionalArguments` y el preload lo lee con `parseAppVersion`
   (`shared/ipc.ts`, validada con regex; cae a la compilada si falta). Test: `test/main/appVersion.test.ts` (3 casos).
2. **`userData` se llamaba `@dc` (`~/.config/@dc`) en el paquete**, no `Demonis` como dice el sprint (la AppImage usaba el `name` del
   `package.json`). Se añadió `"productName": "Demonis"` a `apps/desktop/package.json`; comprobado con la AppImage (`~/.config/Demonis`).
   Test: `test/main/packaging.test.ts` (`productName`). Efecto lateral: el `userData` de desarrollo (`pnpm dev`) también pasa a `Demonis`.
3. **`sprint31-assets.spec.ts` (T7) dependía de `NODE_ENV=test` del entorno**: sin él, `pnpm test:ui -- sprint31` fallaba en sus 4 casos (la
   query `?assetsDemo=` solo se acepta con `NODE_ENV=test`). Ahora el spec lo pasa al lanzar la app. Lo que comprueba no cambia.
4. `tools/release serve`: las peticiones con `Range` se cuentan además como `range:<ruta>` en `/_stats` (hacía falta para probar la
   reanudación). Test añadido en `tools/release/test/serve.test.ts`.
5. `scripts/release-build.mjs`: opciones `--version`, `--only appimage|deb` y `--out <dir>` (sin ellas el e2e tendría que ensuciar `dist/` y
   construir el `deb` dos veces). Sin opciones se comporta igual.

## «second instance focuses existing window» (aviso de T7)

No se pudo reproducir. Ejecuciones: dentro de `sprint31` completo (4, con y sin `NODE_ENV=test`) y 4 sueltas con 24 bucles de CPU
ocupando los 16 hilos; las 8 en verde. El fallo que sí había al lanzar `sprint31` entero era el de la causa 3 (T7 lo ejecutó con
`NODE_ENV=test`, que oculta ese fallo, y su fallo en T1 coincidió con la máquina cargada por otros ejecutores). No se tocó el test ni el código
de instancia única. Si reaparece, la sospecha es la espera sin tope de `exit` del hijo en el propio test.

## Comandos y salida

Orden «Checks nombrados» (cada una dos veces seguidas, todas en verde; incluyen `ladle build` y 93 capturas del catálogo, unos 12 s):

```
xvfb-run -a pnpm test:ui -- sprint31 --grep @release   ->  7 passed (2.2m); total 159,9 s y 159,8 s
xvfb-run -a pnpm test:ui -- sprint31                   ->  12 passed (2.4m y 2.3m); total 170,9 s y 167,5 s
```

Duración de los pasos (una ejecución): 5,3 s primera descarga, 2,6 s versión B, 3,0 s fallos inyectados, 4,6 s matar y reanudar, 31,6 s aviso
`notify` (espera a la comprobación de los 30 s), 1,1 min actualización de la app, 0,02 s desinstalar. Construir las dos AppImage en `beforeAll`
tarda unos 15 s.

Otros:

```
pnpm release:build                      ->  27 s; dist/: demonis_0.0.0_amd64.deb, Demonis-0.0.0-x86_64.AppImage, latest-linux.yml
pnpm exec tsx tools/release/src/cli.ts scan-package --all  ->  OK 290 ficheros, 303742122 bytes
pnpm check                              ->  exit 0 (439 ficheros de test, 3582 tests)
```

## Desviaciones

- El e2e construye con `node apps/desktop/scripts/release-build.mjs --version ... --only appimage --out <tmp>` en lugar de `pnpm release:build`
  a secas (es el mismo script; `pnpm release:build` se ejecutó aparte y pasó el escáner). El paso 1 del sprint pedía `-c.extraMetadata.version`:
  lo hace `--version`.
- Muestra de 152 ficheros en lugar de 40: el login real necesita idioma, UI y catálogos, que no caben en 40 ficheros sintéticos.
- Pasos 5 y 6 del sprint en orden inverso al escrito (primero `notify`, luego la actualización): la AppImage ya actualizada no puede probar
  `notify` con la misma versión publicada. Los pasos 3 y 4 usan versiones C y D de assets porque B ya está bajada.
- `window.dc.version` tras el relanzado de electron-updater se comprueba volviendo a lanzar la AppImage con DevTools: el actualizador relanza
  sin argumentos (no hay `--remote-debugging-port`), y los fusibles impiden otra vía. Que el relanzado ocurre se comprueba con el entorno
  heredado (`DC_E2E_INSTALL`) de los procesos nuevos.
- «Reanuda con Range» se comprueba con el contador `range:` del servidor y la ausencia de `.part` al terminar; no se mide cuántos bytes se
  ahorran.

## Dudas abiertas

- Si reaparece el fallo de instancia única hay que capturar su salida (no se pudo reproducir).
- El relanzado de electron-updater pierde `--dc-user-data` y `--update-base-url`; en producción es lo esperado (rutas por defecto y
  `dc-release.json`), pero conviene saberlo para T9 (Windows y macOS tienen sus propios relanzados).
