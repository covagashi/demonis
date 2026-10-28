# Sprint 31, T6: escáner del paquete y flujo manual de construcción

Fecha: 28-oct-2026. Ejecutor: `s31_t6` (Sonnet). Estado: HECHO.

## Qué se hizo

- `tools/release/src/scan.ts`: `scanPackage(dir)`, `findPackages(dist)`, `findAsar(dir)` y `forbiddenReason(ruta)`. Recorre los ficheros en disco y las entradas del `app.asar` (con `@electron/asar`) y rechaza `.swf`, `pepflashplayer*`, `libpepflashplayer*`, `ruffle*`, `flash*.dll`, carpetas `assets-out` o `fixtures`, `.map`, `.env`, `.env.*` y `secrets.json`.
- CLI: `release scan-package --dir <carpeta>` y `--all [--dist apps/desktop/dist]` (recorre `*-unpacked`, `mac/*.app` y `mac-arm64/*.app`). Imprime `OK <n> ficheros, <bytes>` o cada `PROHIBIDO <ruta> (<regla>)` y sale con error.
- `.github/workflows/client-release.yml`: solo `workflow_dispatch` (entrada opcional `update_base_url`), matriz de las tres plataformas, `pnpm install --frozen-lockfile`, `pnpm check`, `pnpm release:build`, escáner `--all`, artefactos (paquetes, `.blockmap`, `latest*.yml`). Acciones fijadas por SHA (las de `client-check.yml` y `upload-artifact` v7.0.1, SHA comprobado con `git ls-remote`). Los secretos de firma van como variables de entorno y quedan vacíos si no existen.
- Dependencias de `@dc/release`: `@electron/asar` 3.4.1 (ya estaba en el lockfile por electron-builder) y `yaml` 2.9.1 (dev, test del workflow). `docs/release.md` y `docs/versions.md` actualizados.
- Tests (`tools/release/test/`): `scan-package fails with a planted .swf`, `scan-package rejects flash plugins, assets, fixtures and secrets`, `scan-package finds app.asar in a mac bundle layout`, `scan-package reports a folder without app.asar` (`scan.test.ts`) y `client-release workflow is manual only and pins actions by sha` (`workflow.test.ts`).

## Comandos ejecutados

```
pnpm release:build   -> exit 0 (deb y AppImage; dist/linux-unpacked)
tsx tools/release/src/cli.ts scan-package --dir apps/desktop/dist/linux-unpacked
  -> OK 290 ficheros, 303677984 bytes
tsx tools/release/src/cli.ts scan-package --all  -> mismo resultado
pnpm exec vitest run --project release -> 16 de 16
git merge main -> ya actualizado
pnpm check -> verde: 431 ficheros de test, 3519 tests
```

## Desviaciones y decisiones

- Un `.map` en cualquier sitio del paquete (también dentro de `node_modules` del asar) se rechaza: el sprint dice «.map de código fuente» y no hay forma barata de distinguirlos.
- `files` cuenta ficheros en disco más entradas de fichero del asar (sin carpetas ni el propio asar); `bytes` es la suma en disco (el asar por su tamaño comprimido en contenedor).
- `--all` falla si no hay ninguna carpeta en `dist/`. `scan-package` se invoca con `tsx` (no hay script de la raíz; el flujo usa `pnpm exec tsx ...`).
- Windows y macOS no se han escaneado (T9). El workflow no se ha lanzado.

## Dudas

Ninguna.

## Para las tareas siguientes

- API: `scanPackage(dir)` devuelve `{ dir, asar, files, bytes, violations }`; exportada desde `@dc/release` (solo `tools/`).
- T8/T9 pueden ejecutar `pnpm exec tsx tools/release/src/cli.ts scan-package --all` tras `pnpm release:build` en cada plataforma.
