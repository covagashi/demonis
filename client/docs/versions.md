# Versiones fijadas

Regla del sprint 00: última versión estable publicada al menos 2 semanas antes de la fecha de
fijación (corte: 26-sep-2026), siempre exacta (sin `^` ni `~`) y con lockfile versionado.

| Dependencia | Versión | Publicada | Fecha de fijación |
|---|---|---|---|
| node (`.nvmrc`, `engines`) | 24.18.0 | instalada en el PC | 10-oct-2026 |
| pnpm (`packageManager`, `engines`) | 10.14.0 | instalada en el PC | 10-oct-2026 |
| typescript | 5.9.3 | 30-sep-2025 | 10-oct-2026 |
| react | 19.3.0 | 09-sep-2026 | 10-oct-2026 |
| react-dom | 19.3.0 | 09-sep-2026 | 10-oct-2026 |
| @types/react | 19.3.0 | 09-sep-2026 | 10-oct-2026 |
| @types/react-dom | 19.3.0 | 09-sep-2026 | 10-oct-2026 |
| @types/node | 24.19.0 | 25-sep-2026 | 10-oct-2026 |
| pixi.js | 8.21.0 | 17-sep-2026 | 10-oct-2026 |
| electron | 44.4.5 | 23-sep-2026 | 10-oct-2026 |
| electron-vite | 5.0.0 | 07-dic-2025 | 10-oct-2026 |
| electron-builder (`apps/desktop`, sprint 31) | 26.17.0 | 26-sep-2026 | 28-oct-2026 |
| electron-updater (`dependencies` de `apps/desktop`, sprint 31) | 6.8.10 | 26-sep-2026 | 28-oct-2026 |
| @electron/fuses (`apps/desktop`, sprint 31) | 2.1.3 | 29-jun-2026 | 28-oct-2026 |
| yaml (test de la configuración de electron-builder) | 2.9.1 | ya en el lockfile (knip) | 28-oct-2026 |
| @resvg/resvg-js (`apps/desktop`, icono; misma versión que `tools/pipeline`) | 2.6.2 | ya en el lockfile | 28-oct-2026 |
| vite | 7.3.6 | 25-jun-2026 | 10-oct-2026 |
| @vitejs/plugin-react | 5.2.0 | 12-mar-2026 | 10-oct-2026 |
| vitest | 3.2.7 | 06-jul-2026 | 10-oct-2026 |
| @playwright/test | 1.63.0 | 04-sep-2026 | 10-oct-2026 |
| @biomejs/biome | 2.5.14 | 16-sep-2026 | 10-oct-2026 |
| dependency-cruiser | 18.4.0 | 20-sep-2026 | 10-oct-2026 |
| tsx | 4.23.15 | 20-sep-2026 | 10-oct-2026 |
| fast-xml-parser (`tools/pipeline`) | 5.11.1 | 27-ago-2026 | 10-oct-2026 |
| sharp (`tools/pipeline`) | 0.35.4 | 26-ago-2026 | 10-oct-2026 |
| @resvg/resvg-js (`tools/pipeline`) | 2.6.2 | 26-mar-2024 | 10-oct-2026 |
| maxrects-packer (`tools/pipeline`) | 2.7.3 | 02-feb-2022 | 10-oct-2026 |
| svgo (`tools/pipeline`) | 4.1.0 | 24-ago-2026 | 10-oct-2026 |
| pixelmatch (`tools/pipeline`, comparación de frames recompuestos, sprint 08 T8) | 7.2.0 | 29-abr-2026 | 11-oct-2026 |
| ajv (`tools/pipeline`, validación de `meta.json` con JSON Schema 2020-12) | 8.20.0 | 24-abr-2026 | 11-oct-2026 |
| @base-ui/react (`packages/ui`, primitivas accesibles, sprint 15) | 1.8.0 | 04-sep-2026 | 20-oct-2026 |
| @tanstack/react-virtual (`packages/ui`, lista virtualizada) | 3.14.13 | 14-sep-2026 | 20-oct-2026 |
| @ladle/react (`packages/ui`, catálogo) | 5.1.1 | 04-nov-2025 | 20-oct-2026 |
| @testing-library/react (`packages/ui`, tests de componente) | 16.3.3 | 27-ago-2026 | 20-oct-2026 |
| @testing-library/dom | 10.4.2 | 13-sep-2026 | 20-oct-2026 |
| @testing-library/user-event | 14.6.7 | 02-sep-2026 | 20-oct-2026 |
| jsdom (entorno de los tests de `packages/ui`) | 30.1.2 | 04-oct-2026 | 20-oct-2026 |
| arakne/swf (composer, proceso externo) | 0.5.3 | lock en `tools/pipeline/php/composer.lock` | 10-oct-2026 |
| JPEXS FFDec (vendor, no npm) | 26.2.1 | lock en `tools/pipeline/vendor.lock.json` | 10-oct-2026 |

Notas de elección:

- `fast-xml-parser` se queda en 5.11.1: la 5.11.2 se publicó el 29-sep-2026, menos de 2 semanas antes del corte.
- `sharp` se queda en 0.35.4: la 0.35.5 se publicó el 27-sep-2026, un día después del corte.
- `pixelmatch` se queda en 7.2.0: la 8.0.0 se publicó el 6-oct-2026, menos de 2 semanas antes de la fijación.
- `vitest` se queda en 3.x: el entregable `vitest.workspace.ts` dejó de soportarse en Vitest 4
  (sustituido por `test.projects` en el config). Revisar al migrar.
- `electron-builder` y `electron-updater` se quedan en 26.17.0 y 6.8.10: las 26.18.0 y 6.8.11 se publicaron el 26-oct-2026,
  menos de 2 semanas antes de la fijación.
- `pixi.js`, `react` y `react-dom` pasan a `devDependencies` de `@dc/desktop` (sprint 31): los empaqueta Vite en el
  renderer y así no entran en `app.asar`; la versión no cambia.
- `@vitejs/plugin-react` se queda en 5.2.0: la 6.x exige `vite ^8` y `electron-vite@5.0.0`
  admite `vite ^5 || ^6 || ^7`.
- `typescript` se queda en 5.9.x: mínimo del sprint y rama probada; TS 6/7 ya existen pero
  no hacen falta aquí.
- Acciones de CI fijadas por SHA en `.github/workflows/check.yml`:
  `actions/checkout` v7.0.1, `pnpm/action-setup` v6.1.0, `actions/setup-node` v7.1.0.
- `@electron/asar` 3.4.1 en `tools/release` (escáner del paquete): la misma versión que ya traía electron-builder.
  `actions/upload-artifact` v7.0.1 (`043fb46d1a93c77aae656e7c1c64a875d1fc6a0a`) en `client-release.yml`.
