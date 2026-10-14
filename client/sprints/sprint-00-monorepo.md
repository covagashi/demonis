# Sprint 00: monorepo, calidad y CI local

| Campo | Valor |
|---|---|
| Ejecutor principal | DEVIN (andamiaje mecánico con checks verificables por comando) |
| Revisión | Ninguna; pasa directo si los checks están en verde |
| Depende de | Nada |
| Carril | A y B (los dos parten de aquí) |
| Acerca al modo Héroes | Base: sin este sprint no hay donde construir |

## Objetivo

Al terminar existe un monorepo pnpm con todos los paquetes vacíos de `docs/ARCHITECTURE.md`.
Tiene TypeScript estricto, lint y formato con Biome, tests con Vitest, una regla de capas con
dependency-cruiser y una app Electron mínima que abre una ventana. Playwright la arranca y la
comprueba. `pnpm check` y `pnpm test:ui` pasan en verde en una máquina limpia.

## Contexto mínimo

- Node 24 y pnpm ya están instalados en el PC del usuario. Fija la versión de Node en
  `.nvmrc` y en `"engines"`, y la de pnpm en `"packageManager"`.
- **Versiones**: para cada dependencia, usa la última versión estable publicada hace al menos
  2 semanas. Fíjala exacta (sin `^` ni `~`) y apúntala en `docs/versions.md` con la fecha.
  Mínimos: TypeScript 5.9, React 19, PixiJS 8, Electron 38, Vitest 3, Playwright 1.55,
  Biome 2.
- Herramienta de build de Electron: **electron-vite** (main, preload y renderer con Vite).
  El empaquetado (electron-builder) **no** entra en este sprint; va en el 31.
- Seguridad de Electron desde el día 0: `contextIsolation: true`, `nodeIntegration: false`,
  `sandbox: true` en el renderer y CSP estricta en el HTML.
- El repo **todavía no es git**. La primera tarea lo inicializa.

## Entregables

| Ruta | Qué es |
|---|---|
| `.gitignore`, `.gitattributes`, `.nvmrc`, `.editorconfig` | Higiene del repo |
| `package.json` (raíz), `pnpm-workspace.yaml`, `pnpm-lock.yaml` | Workspace y scripts |
| `tsconfig.base.json` | Opciones estrictas comunes |
| `biome.json` | Lint y formato |
| `.dependency-cruiser.cjs` | Regla de capas |
| `vitest.workspace.ts` | Un proyecto Vitest por paquete |
| `packages/{protocol,game-core,assets-runtime,world,ui}/` | Paquetes vacíos con `src/index.ts`, `test/smoke.test.ts`, `package.json`, `tsconfig.json` |
| `tools/{oracle-proxy,bot,pipeline}/` | Ídem |
| `apps/desktop/` | Electron mínimo: `src/main/index.ts`, `src/preload/index.ts`, `src/renderer/index.html`, `src/renderer/main.tsx` |
| `apps/desktop/e2e/smoke.spec.ts` | Playwright `_electron` |
| `.github/workflows/check.yml` | CI (para cuando haya remoto) |
| `docs/versions.md`, `docs/backlog.md`, `docs/decisions.md`, `docs/server-issues.md` | Documentos vivos (vacíos con cabecera) |
| `sprints/reports/sprint-00.md` | Informe |

## Tareas

### T1: repositorio y workspace (DEVIN, mecánico)

- **Lectura:** `AGENTS.md`; `docs/ARCHITECTURE.md` (tabla de paquetes).
- **Pasos:**
  1. `git init` en `demonis-cliente/`. Rama `main`.
  2. `.gitignore` con al menos: `node_modules/`, `dist/`, `out/`, `assets-out/`,
     `fixtures/raw/`, `*.log`, `.env*` (excepto `.env.example`), `test-results/`,
     `playwright-report/`.
  3. `.gitattributes`: `* text=auto eol=lf`; los binarios (`*.png *.webp *.swf *.jpg`)
     como `binary`.
  4. `pnpm-workspace.yaml` con `packages/*`, `tools/*`, `apps/*`.
  5. `package.json` raíz con `"private": true`, `"type": "module"`, `packageManager` y
     `engines`, y estos scripts:
     - `check`: `biome check . && pnpm -r exec tsc --noEmit && depcruise packages tools apps --config .dependency-cruiser.cjs && vitest run`
     - `test`: `vitest run`
     - `test:e2e`: `vitest run --project e2e` (vacío por ahora; no debe fallar si no hay tests: `--passWithNoTests`)
     - `test:ui`: `pnpm --filter @dc/desktop test:ui`
     - `dev`: `pnpm --filter @dc/desktop dev`
     - `pipeline`: `pnpm --filter @dc/pipeline start`
  6. Nombres de paquete: `@dc/protocol`, `@dc/game-core`, `@dc/assets-runtime`,
     `@dc/world`, `@dc/ui`, `@dc/oracle-proxy`, `@dc/bot`, `@dc/pipeline`, `@dc/desktop`.
- **Checks nombrados:** `pnpm install` sin avisos de peer dependencies sin resolver;
  `git status` muestra los ficheros nuevos sin `node_modules`.

### T2: TypeScript, Biome y Vitest (DEVIN, mecánico)

- **Lectura:** `docs/TESTING.md` (tabla de niveles).
- **Pasos:**
  1. `tsconfig.base.json`: `strict`, `noUncheckedIndexedAccess`,
     `exactOptionalPropertyTypes`, `noImplicitOverride`, `verbatimModuleSyntax`,
     `module: "ESNext"`, `moduleResolution: "Bundler"`, `target: "ES2023"`,
     `isolatedModules`, `skipLibCheck: true`.
  2. Cada paquete tiene un `tsconfig.json` que extiende la base, con `references` a los
     paquetes de los que depende según `docs/ARCHITECTURE.md`.
  3. `biome.json`: formateador con 2 espacios y comillas dobles; linter `recommended` más
     `noExplicitAny: error`, `noNonNullAssertion: warn` y `useImportType: error`. Ignora
     `assets-out`, `fixtures` y `out`.
  4. `vitest.workspace.ts`: un proyecto por paquete (`test/**/*.test.ts`) más un proyecto
     `e2e` (`**/e2e/**/*.e2e.ts`, `pool: "forks"`, `singleFork: true`,
     `testTimeout: 60000`).
  5. Cada paquete tiene `test/smoke.test.ts` que importa su `src/index.ts` y comprueba que
     se carga.
- **Checks nombrados:** `pnpm check` en verde; `smoke` pasa en los 8 paquetes.

### T3: regla de capas (DEVIN, mecánico)

- **Lectura:** `docs/ARCHITECTURE.md` (columnas "Puede importar" y "Prohibido").
- **Pasos:**
  1. `.dependency-cruiser.cjs` con una regla `forbidden` por fila de la tabla. Mínimo:
     - `protocol` no importa `react`, `pixi.js`, `electron`, `node:*` ni otros `@dc/*`.
     - `game-core` no importa `react`, `pixi.js`, `electron` ni `@dc/world|ui|assets-runtime`.
     - `world` no importa `@dc/protocol` ni `react`.
     - `ui` no importa `@dc/protocol` ni `pixi.js`.
     - Nada fuera de `tools/pipeline` importa `@dc/pipeline`.
  2. Prueba negativa: un fichero temporal `packages/world/src/__layer_violation.ts` que
     importa `@dc/protocol` debe hacer fallar `pnpm check`. Comprueba el fallo, borra el
     fichero y deja la salida del fallo en el informe.
- **Checks nombrados:** `depcruise` en verde; salida del fallo provocado copiada en el informe.

### T4: Electron mínimo y Playwright (DEVIN, mecánico)

- **Lectura:** documentación de electron-vite (sección de inicio rápido); documentación de
  Playwright sobre `_electron`.
- **Pasos:**
  1. `apps/desktop` con electron-vite: `main` crea una `BrowserWindow` de 1280×800 (mínimo
     1024×768) con `contextIsolation: true`, `nodeIntegration: false` y `sandbox: true`.
  2. `preload` expone `window.dc = { version: string }` con `contextBridge`. Es el único
     puente; el sprint 03 lo amplía.
  3. El `renderer` monta React y muestra `Demonis` y la versión leída de `window.dc.version`.
  4. CSP en `index.html`: `default-src 'self'; img-src 'self' data: dca:; script-src 'self'`.
  5. `e2e/smoke.spec.ts`: lanza la app con `_electron.launch`, espera el texto `Demonis` y
     comprueba que `window.dc.version` coincide con `apps/desktop/package.json`.
  6. Script `test:ui` en `apps/desktop`: build con electron-vite y después `playwright test`.
- **Checks nombrados:** `pnpm test:ui` en verde; `smoke.spec.ts` pasa.

### T5: CI y documentos vivos (DEVIN, mecánico)

- **Pasos:**
  1. `.github/workflows/check.yml`: en `windows-latest`, con `pnpm/action-setup` y
     `actions/setup-node` (versión de `.nvmrc`), ejecuta `pnpm install --frozen-lockfile` y
     `pnpm check`. Las acciones se fijan por SHA, no por etiqueta.
  2. Crear `docs/versions.md` (tabla dependencia, versión, fecha) y `docs/backlog.md`,
     `docs/decisions.md` y `docs/server-issues.md` con solo una cabecera.
  3. Informe `sprints/reports/sprint-00.md` y primer commit `sprint-00: monorepo y calidad`.
- **Checks nombrados:** `pnpm install --frozen-lockfile` en verde tras borrar `node_modules`.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| `smoke: <paquete> loads` (×8) | `*/test/smoke.test.ts` | Cada paquete compila y se importa |
| `desktop window shows Demonis` | `apps/desktop/e2e/smoke.spec.ts` | Electron arranca con preload seguro |
| Violación de capas provocada | Manual en T3 | La regla de capas realmente falla |

## Criterios de aceptación

```bash
rm -rf node_modules && pnpm install --frozen-lockfile   # sin errores
pnpm check                                             # verde
pnpm test:ui                                           # 1 passed
git log --oneline                                      # sprint-00: ...
```

## Fuera de alcance

- Empaquetado e instalador (sprint 31).
- Cualquier código de protocolo o de render (sprints 02 y 12).
- Tailwind o una librería de componentes: el sistema de diseño se decide en el sprint 15.

## Trampas conocidas

- En Windows, `pnpm -r exec tsc` necesita `typescript` en la raíz; añádelo como dependencia
  de desarrollo de la raíz.
- Playwright `_electron` necesita la ruta al ejecutable de Electron del paquete
  (`require('electron')` devuelve la ruta) y el `main` compilado (`out/main/index.js`).
- `sandbox: true` impide usar `require` en el preload compilado como ESM; compila el preload
  a CommonJS (`.cjs`), que es lo que hace electron-vite por defecto si se configura
  `build.rollupOptions.output.format: 'cjs'` en preload.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | ¿Repo remoto en GitHub (privado) para CI? | Bajo | CI preparado pero sin remoto; lo decide el usuario |
