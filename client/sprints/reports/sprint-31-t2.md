# Sprint 31, T2: almacén por contenido y protocolo `dca://`

Fecha: 28-oct-2026. Ejecutor: `s31_t2` (Sonnet). Estado: HECHO.

## Qué se hizo

- `apps/desktop/src/main/assets/AssetStore.ts`: `createAssetStore({ dir, fs?, sleep?, now? })` con `current()`, `manifest(version)`,
  `has(sha1)`, `pathFor(sha1)`, `partPathFor(sha1)`, `commit(version)` y `gc()`. `commit` exige el manifiesto y todos sus objetos
  (`AssetStoreError` con `missingObjects` y la lista), escribe `current.json` por temporal + `fsync` + `rename` con 3 intentos y 200 ms ante
  `EPERM`, `EBUSY` o `EACCES`, y conserva `previous`. `gc` borra objetos que no referencian `version` ni `previous`, `.part` de más de 7 días
  y manifiestos (y `.sizes.json`) ajenos a ambas versiones. Disco tras la interfaz `AssetFs` (`nodeAssetFs` real, dobles en tests).
- `apps/desktop/src/main/assets/AssetServer.ts`: `createAssetHandler({ source, fetchFile })` para `protocol.handle`. Modo `store`
  (clave de `files` exacta, sensible a mayúsculas, `Object.hasOwn`, `objects/<aa>/<sha1>` vía `pathToFileURL`; 503 sin versión; 404 fuera
  de `files`) y modo `dev` (`assets-out/` o `--assets`, como hoy). Mismas cabeceras CORS y reenvío de `Range`.
- `assetsPath.ts`: nueva `parseAssetKey` (validación de la petición, extraída de `resolveAssetPath`, que la reutiliza; comportamiento igual).
- `index.ts`: `registerAssetsProtocol` sustituido por el handler. `registerSchemesAsPrivileged` sigue antes de `ready`. Empaquetada usa el
  almacén de `userData/assets`; desaparece la raíz `resources/assets`. Sin empaquetar o con `--assets`, modo `dev` (e2e y capturas sin cambios).
- `docs/ipc.md`, sección «Protocolo `dca://`», actualizada.
- No se tocó `electron-builder` ni `package.json`.

## Comandos

- `npx vitest run test/main` (desktop): `AssetStore` (3 tests) y `AssetServer` (6 tests) con los nombres exactos de la tarea, en verde.
- `pnpm check` desde `client`: exit 0; 425 ficheros y 3499 tests en verde.

## Desviaciones y decisiones

- `URL` normaliza `a/../b` y `%2e%2e/x` a una ruta interior antes de llegar a `parseAssetKey`; es inocuo (queda dentro de la raíz o fuera de
  `files`) y los tests de rechazo usan `%2e%2e%2f` y `\`, que sí llegan decodificados.
- `gc` no borra nada si un manifiesto protegido es ilegible (conservador).
- `commit` de la versión ya actual es un no-op (no pisa `previous`).
- El handler cachea los `files` de la versión actual en memoria; se invalida al cambiar `current()`. `commit` del mismo proceso actualiza el
  puntero en memoria; si otro proceso escribiera `current.json` habría que reiniciar (no ocurre: solo el `main`).
- Los tests inyectan un `fetchFile` basado en `fs` (Node no sirve `file://`); comprueba que la URL de `pathToFileURL` decodifica a la ruta con
  espacios, `#` y `ñ`.

## Dudas

Ninguna.

## Para las tareas siguientes

- T3 (descarga): usar `createAssetStore({ dir: join(app.getPath("userData"), "assets") })`, `partPathFor`, `pathFor`, `has`, escribir el
  manifiesto verificado en `manifests/<version>.json` (y `.sizes.json` opcional) y llamar a `commit(version)` solo con todos los objetos
  verificados; después `gc()`. En `index.ts` hoy el almacén se crea dentro de `assetSource()`: T3 debería elevarlo a una instancia compartida
  con el servidor (el handler lee `store.current()` en cada petición, así que un `commit` se ve sin reiniciar).
- Interfaces: `AssetStore`, `AssetFs`, `AssetManifest`, `CurrentPointer`, `AssetSource`, `parseAssetKey`.
