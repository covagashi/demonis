# Sprint 31, T4: herramienta de publicación y servidor de pruebas

Fecha: 28-oct-2026. Ejecutor: `s31_t4` (Sonnet). Estado: HECHO.

## Qué se hizo

- Paquete nuevo `tools/release` (`@dc/release`, solo `node:*`): `src/manifest.ts` (tipos de C6, `stableStringify` propio porque nada puede importar `@dc/pipeline`, `manifestVersion`, `compareSemver`), `src/publish.ts`, `src/diff.ts`, `src/serve.ts`, `src/cli.ts`, `src/index.ts`.
- Scripts de la raíz: `release:publish`, `release:diff` y `serve` (`tsx tools/release/src/cli.ts <orden>`). `release:build` lo define T1.
- Cableado: proyecto `release` en `vitest.workspace.ts`, entrada `src/cli.ts` en `knip.jsonc`, reglas `release-sin-internas` y `nadie-importa-release` en `.dependency-cruiser.cjs`, fila en la tabla de `docs/ARCHITECTURE.md`, `docs/release.md` nuevo.
- Tests (11) en `tools/release/test/{publish,diff,serve}.test.ts` con los nombres exactos del sprint; usan `assets-out` y `dist` sintéticos (`test/support.ts`, con `latest-linux.yml` y ficheros falsos).

## Comandos ejecutados

- `pnpm exec vitest run --project release`: 11 de 11 en verde (tras corregir un fallo propio: `Demonis-Setup-<v>.exe.blockmap` se tomaba por el instalador en `downloads.json`).
- `pnpm check` desde `client`: verde (426 ficheros, 3501 tests).
- `pnpm release:publish --out <tmp> --app /nonexistent` contra el `assets-out` real: falla con 2 ficheros cuyo `sha1` no coincide con `manifest.json` (`audio/index.json`, `demonis/archimonstre.webp`). Es un dato del entorno (manifiesto desfasado respecto a esos dos ficheros), no del código; hay que regenerar el pipeline antes de publicar de verdad.

## Desviaciones y decisiones

- `publish` también exige que `manifest.version` sea el `sha1[0..12]` de `stableStringify(files)` y rechaza rutas `_build/` o `manifest.json` dentro de `files` (en lugar de ignorarlas en silencio).
- `--min-app` por defecto `0.0.0`, `--assets` por defecto `assets-out`, `--app` por defecto `apps/desktop/dist`; si `--app` no existe solo se publican los assets.
- `downloads.json`: se fusiona por clave; `version` es la mayor entre la existente y la de los `latest*.yml` entrantes. No se purgan entradas de otra plataforma aunque sean de una versión anterior.
- `channels/<canal>.json`: `totalBytes` y `fileCount` cuentan todas las entradas de `files` (no los objetos únicos).
- `--fail <patrón>:<n>[:500|cut]`: el contador `n` es de la regla (global), no por ruta; `*` es el único comodín. `/_stats` no se cuenta a sí mismo; `HEAD` y `GET` cuentan.
- `release diff` toma los tamaños de `<to>.sizes.json` y, si no existe, de `--assets`.

## Dudas

Ninguna abierta.

## Para las tareas siguientes

- Disposición publicada exactamente como en «Disposición remota» del sprint; `sizes.json` es `{ "<sha1>": bytes }` con claves ordenadas.
- API: `publish({ assets, app, out, channel, minApp, log? })`, `diff({ from, to, assets? })`, `startServer({ dir, port, fail?, slow? })` (port 0 para efímero; devuelve `{ port, url, stats(), close() }`) y `parseFailRule`. Un e2e (T8) puede importar `@dc/release` solo desde `tools/` o lanzar el CLI como proceso: la regla de dependencias impide importarlo desde `apps/`.
- `ymlVersion` y `downloadKey` (en `publish.ts`) fijan cómo se leen `latest*.yml` y qué nombres entran en `downloads.json`: `Demonis-Setup-*.exe`, `*-x64|arm64.dmg`, `*.AppImage`, `*.deb`. T1 debe producir esos nombres.
