HECHO

# Informe sprint 00: monorepo, calidad y CI local

## Qué se hizo

Monorepo pnpm inicializado desde cero (`git init`, rama `main`) con los 9 paquetes de
`docs/ARCHITECTURE.md`:

- `packages/{protocol,game-core,assets-runtime,world,ui}` y `tools/{oracle-proxy,bot,pipeline}`,
  cada uno con `package.json` (`@dc/<nombre>`, `exports` a `./src/index.ts`, dependencias
  `workspace:*` según la tabla), `tsconfig.json` que extiende `tsconfig.base.json`,
  `src/index.ts` y `test/smoke.test.ts`.
- `apps/desktop`: Electron mínimo con electron-vite. `main` crea la `BrowserWindow` 1280×800
  (mínimo 1024×768) con `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.
  `preload` compilado a CommonJS (`out/preload/index.cjs`, trampa del sprint) expone
  `window.dc = { version }` leída del `package.json` por `contextBridge`. El renderer monta
  React 19 y muestra `Demonis` y la versión. CSP del sprint en `index.html`.

Calidad y regla de capas:

- `tsconfig.base.json` estricto (todas las opciones del sprint) y `references` entre
  paquetes según la tabla de dependencias.
- `biome.json` (Biome 2.5): formateador 2 espacios y comillas dobles, `preset: "recommended"`
  más `noExplicitAny: error`, `noNonNullAssertion: warn`, `useImportType: error`;
  `vcs.useIgnoreFile` activo e `includes` que excluye `docs`, `sprints`, `.devin`,
  `fixtures`, `dist` y `out`.
- `vitest.workspace.ts`: 8 proyectos unitarios (`test/**/*.test.ts`) + proyecto `e2e`
  (`**/e2e/**/*.e2e.ts`, `pool: "forks"`, `singleFork`, `testTimeout: 60000`,
  `passWithNoTests`).
- `.dependency-cruiser.cjs`: 18 reglas `forbidden`, una por restricción de la tabla de
  `docs/ARCHITECTURE.md` (incluye `node:*`/core para `protocol`, React/Pixi según fila,
  aislamiento de `@dc/pipeline` en ambos sentidos y veto a ciclos).
- `.github/workflows/check.yml` en `windows-latest`, con `actions/checkout` v7.0.1,
  `pnpm/action-setup` v6.1.0 y `actions/setup-node` v7.1.0 fijadas por SHA, que ejecuta
  `pnpm install --frozen-lockfile` y `pnpm check`.
- Documentos vivos creados: `docs/versions.md` (tabla completa), `docs/backlog.md` y
  `docs/server-issues.md` (cabecera). `docs/decisions.md` ya existía y no se tocó.

## Criterios de aceptación: comandos y salidas

`rm -rf node_modules` no se ejecutó (instrucción del usuario: la instalación ya estaba
hecha y funcional). El resto:

```
$ pnpm install --frozen-lockfile
Lockfile is up to date, resolution step is skipped
Already up to date
Done in 463ms using pnpm v10.14.0        (sin avisos de peers ni de build scripts)
```

```
$ pnpm check
> biome check . && pnpm -r exec tsc --noEmit && depcruise packages tools apps --config .dependency-cruiser.cjs && vitest run
Checked 47 files in 18ms. No fixes applied.
(tsc --noEmit por paquete: sin errores)
✔ no dependency violations found (35 modules, 31 dependencies cruised)
RUN  v3.2.7  → 8 proyectos, test/smoke.test.ts ✓ en cada uno
Test Files  8 passed (8)   Tests  8 passed (8)
```

```
$ pnpm test:ui
electron-vite build → out/main/index.js, out/preload/index.cjs, out/renderer/
playwright test → 1 e2e\smoke.spec.ts › desktop window shows Demonis (363ms)
1 passed (861ms)
```

```
$ pnpm test:e2e
No test files found, exiting with code 0     (proyecto e2e vacío, no falla)
```

```
$ pnpm pipeline
@dc/pipeline: sin etapas todavia (sprint 05)     (exit 0)
```

```
$ git status --short            (T1: ficheros nuevos, sin node_modules)
?? .dependency-cruiser.cjs  ?? .editorconfig  ?? .gitattributes  ?? .github/
?? .gitignore  ?? .nvmrc  ?? apps/  ?? biome.json  ?? docs/backlog.md
?? docs/server-issues.md  ?? docs/versions.md  ?? package.json  ?? packages/
?? pnpm-lock.yaml  ?? pnpm-workspace.yaml  ?? tools/  ?? tsconfig.base.json
?? vitest.workspace.ts
```

## T3: salida del fallo provocado de la regla de capas

Fichero temporal `packages/world/src/__layer_violation.ts` con `import "@dc/protocol"` y
`export { name } from "../../protocol/src/index"` (los dos especificadores, paquete y ruta).
`pnpm check` con el fichero presente:

```
$ pnpm check
Checked 48 files in 16ms. No fixes applied.
(tsc --noEmit por paquete: sin errores)

  error world-sin-protocol: packages/world/src/__layer_violation.ts → packages/protocol/src/index.ts
  error world-sin-protocol: packages/world/src/__layer_violation.ts → @dc/protocol

x 2 dependency violations (2 errors, 0 warnings). 37 modules, 33 dependencies cruised.
ELIFECYCLE  Command failed with exit code 2.
```

La regla `world-sin-protocol` dispara tanto sobre el especificador de paquete como sobre la
ruta relativa resuelta. El fichero se borró (`rm packages/world/src/__layer_violation.ts`),
se revirtió un `exclude` temporal del `tsconfig.json` de `world` y `pnpm check` volvió a verde
(35 módulos, 0 violaciones).

## Versiones elegidas

Última estable publicada antes del 26-sep-2026 (2 semanas), exacta, en `docs/versions.md`.
Decisiones con motivo:

- `vitest@3.2.7`: el entregable `vitest.workspace.ts` dejó de soportarse en Vitest 4
  (sustituido por `test.projects`), así que se fija la última 3.x. El aviso DEPRECATED que
  imprime vitest en cada run es esperado y desaparecerá al migrar.
- `vite@7.3.6` + `@vitejs/plugin-react@5.2.0`: `electron-vite@5.0.0` admite `vite ^5||^6||^7`
  y `plugin-react@6.x` exige `vite ^8`; la 5.2.0 es la última compatible.
- `typescript@5.9.3` (mínimo del sprint), `electron@44.4.5` (mínimo 38), `react`/`react-dom`
  `19.3.0`, `pixi.js@8.21.0`, `@playwright/test@1.63.0`, `@biomejs/biome@2.5.14`,
  `dependency-cruiser@18.4.0`, `@types/node@24.19.0`.
- `packageManager: pnpm@10.14.0`, `engines.node = 24.18.0` = lo instalado en el PC (`.nvmrc`).

## Desviaciones del contrato

1. `tsconfig`: las `references` pedidas exigen `composite: true` en el proyecto referenciado
   (error TS6306). Se añadió `composite` a `protocol`, `game-core` y `assets-runtime`, que son
   los referenciados; `tsc --noEmit` lo acepta y la resolución real entre paquetes sigue
   yendo por los symlinks de pnpm (`exports: "./src/index.ts"`).
2. Prueba negativa de T3: con `references`+`composite`, cualquier import de `protocol` desde
   `world` falla antes en `tsc` (TS6305 por ruta relativa; TS2307 por especificador). Para
   que el paso que fallara dentro de `pnpm check` fuera depcruise, el fichero infractor se
   excluyó temporalmente del `include` de `world` durante la prueba. La regla se demostró
   sobre los dos especificadores (salida arriba).
3. `biome.json`: el campo `recommended` está obsoleto en Biome 2.5; `biome migrate` lo
   convirtió a `"preset": "recommended"` (misma semántica).
4. `onlyBuiltDependencies` (`electron`, `esbuild`) declarado en `pnpm-workspace.yaml`, que es
   donde pnpm 10 lo lee; después de `pnpm rebuild` el aviso de "ignored build scripts"
   desapareció.
5. Spec de Playwright: `appDir` se deriva de `test.info().file` y el ejecutable de Electron
   de `createRequire(appDir)("electron")` (trampa del sprint aplicada), sin `import.meta` ni
   destructuring vacío de fixtures (chocaba con `noEmptyPattern` de Biome).
6. Formato de línea: los ficheros generados por herramienta salían en CRLF y `biome check`
   los normalizó a LF (`--write`). `.editorconfig` y `.gitattributes` fijan LF en adelante.

## Dudas abiertas

- Pregunta abierta nº 1 del sprint (¿repo remoto en GitHub para CI?): sin resolver; se aplica
  la opción provisional (CI escrita pero sin remoto). Figura en `docs/decisions.md`.
- El script `pnpm dev` abría una ventana en blanco en la primera versión (ver "Ronda de
  corrección 1"): `main` siempre cargaba el fichero construido y la CSP bloqueaba el
  preámbulo de React refresh. Corregido con `ELECTRON_RENDERER_URL` y una CSP relajada
  solo en `serve`.
- El `main` de Electron se emite como ESM (`"type": "module"`, Electron 44). Funciona; el
  sprint 31 decidirá si el empaquetado prefiere CJS.
- Ningún `TODO` pendiente en el código; `docs/backlog.md` queda con cabecera.

## Definición de HECHO

- [x] Entregables en las rutas indicadas (tabla del sprint).
- [x] `pnpm check` en verde, sin `.skip`/`.only` ni `@ts-ignore`.
- [x] Tests nombrados: `smoke: <paquete> loads` (8/8) y `desktop window shows Demonis` (1/1).
- [x] Este informe.
- [x] Commit `sprint-00: monorepo y calidad` (local, sin remoto).

## Ronda de corrección 1

Hallazgo obligatorio de la revisión: `pnpm dev` abría una ventana en blanco porque `main`
siempre hacía `loadFile(out/renderer/index.html)` (inexistente en dev) y nunca usaba
`process.env.ELECTRON_RENDERER_URL`. Cambios:

1. `apps/desktop/src/main/index.ts`: si `!app.isPackaged && process.env.ELECTRON_RENDERER_URL`,
   `win.loadURL(devUrl)`; si no, `loadFile` como antes.
2. Nuevo `apps/desktop/electron.vite.csp.ts`: exporta `T4_CSP` (la política exacta de T4),
   `DEV_CSP` (añade `'unsafe-inline'` a `script-src`, `style-src 'self' 'unsafe-inline'` y
   `connect-src 'self' ws://localhost:* http://localhost:*` para React refresh y HMR),
   `relaxCspForDev(html)` y `devCspPlugin()` con `apply: "serve"` y `transformIndexHtml`.
   En `renderer.plugins` va `react()` + `devCspPlugin()`; en `build` no se aplica y la CSP
   queda intacta.
3. Tests nuevos en `apps/desktop/test/csp.test.ts` (`dev csp allows react refresh preamble`,
   `build csp is exactly the T4 policy`), con proyecto `desktop` añadido a
   `vitest.workspace.ts` para que corran dentro de `pnpm check`.
4. Opcional aplicado: `options.exclude: { path: "(^|/)out/" }` en `.dependency-cruiser.cjs`
   para no analizar el bundle generado en `apps/desktop/out`.

Salidas:

```
$ pnpm check
Checked 49 files. (tsc sin errores)
✔ no dependency violations found (37 modules, 35 dependencies cruised)
desktop  test/csp.test.ts (2 tests) ✓ + 8 smoke ✓
Test Files  9 passed (9)   Tests  10 passed (10)
```

```
$ pnpm --filter @dc/desktop build
out/main/index.js, out/preload/index.cjs, out/renderer/index.html + assets
out/renderer/index.html conserva exactamente:
  content="default-src 'self'; img-src 'self' data: dca:; script-src 'self'"
```

```
$ pnpm test:ui
1 e2e\smoke.spec.ts › desktop window shows Demonis ✓
1 passed
```

`pnpm dev` queda con la rama `loadURL` verificada por construcción (misma condición que usa
`electron-vite dev` para fijar `ELECTRON_RENDERER_URL`); no se dejó el proceso corriendo por
ser no terminante.
