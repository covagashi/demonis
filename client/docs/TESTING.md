# Estrategia de tests

Pirámide de tests: la mayoría son rápidos y sin servidor; unos pocos e2e van contra Demonis
real. **Cada sprint indica qué tests concretos tiene que añadir.**

| Nivel | Herramienta | Dónde | Qué prueba | ¿Servidor? |
|---|---|---|---|---|
| Unitario | Vitest | `packages/*/test` | Parsers, emisores, reducers, matemáticas (rejilla, caminos, LdV) | No |
| Golden | Vitest + `fixtures/golden/*.jsonl` | `packages/protocol/test/golden` | Parsear cada línea capturada del oráculo y volver a emitirla sin cambios | No |
| Escenario | Vitest + `fixtures/scenarios/*.jsonl` | `packages/game-core/test/scenarios` | Reproducir una sesión grabada en el reducer y comparar el estado final con un snapshot. Los que leen un fichero real van en `*.golden.test.ts` (`pnpm test:golden`) | No |
| Pipeline | Vitest + muestras SWF | `tools/pipeline/test` | Cobertura del censo, bounds, determinismo, diferencia con JPEXS | No (necesita los SWF de `../Demonis`) |

Los tests del pipeline que leen los SWF de `../Demonis` forman el proyecto Vitest `pipeline-rc`: van solo en `pnpm test:pipeline` y `pnpm check` los excluye (tardan más de un minuto y necesitan `../Demonis`).

Los tests de `pipeline-rc` leen además las salidas de `assets-out/` y de `tools/pipeline/reference/out/` (ignoradas por git): en un worktree nuevo hay que copiarlas de `main` o regenerarlas con las etapas del pipeline antes de `pnpm test:pipeline`. Los de sprites (sprint 08) leen `meta.json.gz` con `readSpriteMetaFile` (`tools/pipeline/src/sprites/packed.ts`).

Los tests `verify-*` de `pipeline-rc` (sprint 10) leen `assets-out/` completo, incluidos `sprites/`, `riders/`, `creatures/`, `auras/`, `accessories/` y `spells/`, que no vienen en git; `verify-repro` lanza dos pasadas de `all --limit 8` (unos 10 minutos) y se ejecuta aparte con `npx vitest run --project pipeline-rc verify-repro`. `verify-oracle` y `verify-sanity` se apoyan en `tools/pipeline/verify/known-issues.json` (`{ruta, test, motivo, revisadoPor}`, más `ssimMin` en las firmas del 9.2): todo caso fuera de umbral tiene que estar firmado ahí, y una firma con `ssimMin` deja de cubrir el caso si baja de ese mínimo.

Los tests de `packages/effects-vm/test/rc/` forman el proyecto `effects-vm-rc` (`npx vitest run --project effects-vm-rc`, en torno a un minuto): leen los `program.json` de la etapa `spells` (`OUT/spells/<gfx>/program.json`, T3; si no existe `OUT/spells/index.json`, el test genera los de los procedurales con `tools/pipeline/src/spells/spike/run.ts programs`, y `DC_PROGRAMS_DIR` fuerza ese formato) y el golden `tools/pipeline/test/rc/fixtures/spells-spike-golden.json`. El tercer test (T5) recorre los 85 efectos no procedurales con `needsProgram` y necesita `OUT/spells/`. Van en `pnpm test` y fuera de `pnpm check`, que excluye todo proyecto `*-rc` con el filtro `--project '!*-rc'`.

La revisión visual de los efectos (sprint 09 T5) es `pnpm pipeline spells-review`: tiras de 30 efectos en `assets-out/_build/review/spells/t5/` (lo horneado con el atlas, lo que tiene programa ejecutado con `packages/effects-vm` en un proceso aparte) y WebP en `sprints/reports/sprint-09/`. Lo aceptado va en `tools/pipeline/spells/known-issues.json` (`match` = gfx, `reason`, `firma`); para comparar con Flash sin ejecutar AS, FFDec exporta los frames de un sprite (`java -Xmx1536m -jar tools/pipeline/vendor/ffdec/ffdec.jar -format sprite:png -selectid <id> -export sprite <dir> <swf>`).

Los tests que leen capturas reales del oráculo (`fixtures/golden/`, `fixtures/scenarios/`) van en ficheros `*.golden.test.ts` y los e2e contra Demonis en `**/e2e/**`: `pnpm check` excluye ambos; se ejecutan con `pnpm test:golden` y `pnpm test:e2e`. El test de cobertura de goldens del sprint 02 forma el proyecto `protocol-golden` y los de transporte y bot el `transport-golden`. La misma lógica se cubre con datos sintéticos en los tests normales.

Por la pasarela WebSocket (sprint 36): `DC_GATEWAY=ws://127.0.0.1:8090 pnpm test:e2e` (o cualquier
`pnpm bot ...`) hace que el bot use el `WebSocketTransport` del cliente web en lugar del TCP directo.
El cliente web se prueba con `pnpm dev:web` (o `pnpm build:web` y `vite preview` en `apps/web`, con
`PIPPOP_GATEWAY=ws://127.0.0.1:8090`) y `?test=1`, que instala los mismos ganchos de prueba que la app.
| Componente | Vitest + Testing Library | `packages/ui/test` | Comportamiento de los componentes React | No |
| Visual | Playwright (screenshots) | `apps/desktop/e2e/` (`world-host`) y `tools/world-review` (mapas contra el Flash, `compare`) | Escenas y paneles comparados con capturas aprobadas | Sí (o modo réplica) |
| E2E bot | Vitest + `tools/bot` | `tools/bot/e2e` | Login → personaje → mapa → mover → pelea, sin UI | **Sí** |
| E2E app | Playwright sobre el build web en Chromium (desde el sprint 39; `_electron` solo en el proyecto `electron`) | `apps/desktop/e2e` | Flujos reales en la app | **Sí** |

## Servidor de pruebas

```bash
cd ../server
docker compose up -d          # mariadb (127.0.0.1:3307), login :1135, game :15555 (servidor Kotlin)
docker compose logs -f game   # esperar a que el game se registre en el login
```

- Cuentas: el sprint 01 crea `dctest1`…`dctest8` con un script SQL idempotente
  (`tools/bot/sql/test-accounts.sql`). La contraseña se guarda en claro en `accounts.pass`
  (`01-login/.../Password.java:8-19`); todas las cuentas de test usan `dctest`.
- Personajes: `dctest1` `Dcuno` (MJ), `dctest2` `Dcdos`, `dctest3` `Dctres`, `dctest4` `Dccuatro`,
  `dctest5` `Dccinco`, `dctest6` `Dcseis`, `dctest7` `Dcsiete`, `dctest8` `Dcocho`
  (`pnpm bot setup` los crea; pregunta abierta 4 del sprint 04).
- Cada e2e **deja el mundo como lo encontró**: mismo mapa, sin pelea abierta y con el
  personaje vivo. El helper `resetCharacter()` (sprint 04) usa los comandos admin del
  servidor.
- Los e2e se ejecutan **en serie** (`--pool=forks --poolOptions.forks.singleFork`): el
  servidor es un recurso compartido.

## Pruebas de interfaz en el navegador (sprint 39, T5)

`pnpm test:ui` (proyecto `ui` de `apps/desktop/playwright.config.ts`) ya no lanza Electron: el
`webServer` de la configuración construye el cliente web en `apps/web/dist-test/` (sin service
worker, `PIPPOP_SW=0`) y lo sirve con `vite preview` en `http://127.0.0.1:5176`, con los recursos de
`assets-out/` (`PIPPOP_ASSETS_DIR`) y la pasarela del Docker de `server/` (`PIPPOP_GATEWAY`, por
defecto `ws://127.0.0.1:8090`). `launchApp` de `apps/desktop/e2e/harness.ts` abre una pestaña de
Chromium a 1280x800 (GPU por Vulkan; `DC_UI_GPU=software` la quita) y traduce lo que antes recibía
Electron:

| Electron | Navegador |
|---|---|
| `--replay=<ruta>` | `?replaySrc=/__dc-replay/scenario.jsonl` (una ruta de Playwright sirve el fichero) |
| `--replay-speed=<n>`, `--replay-interactive` | `?replaySpeed=<n>`, `?replayInteractive=1` |
| `--dc-user-data=<dir>` | el `localStorage` se guarda en `<dir>/web-storage.json` al cerrar y se carga al volver a abrir |
| `NODE_ENV=test`, `DC_TEST_CLOCK`, `DC_PERF=1` | `?test=1`, `?clock=`, `?perf=1` |
| `setContentSize` de la ventana | `sizeWindow(launched, w, h)` o `page.setViewportSize` |

`apps/web/src/replay.ts` lee esos parámetros, cambia `window.dc.net` por un `ReplayTransport` y
reescribe la query como la que pondría el `main` de Electron (`rendererQuery`). Cualquier build web
lo admite, pero solo con rutas del mismo origen.

Lo que solo existe en escritorio (transporte TCP del `main`, recursos y actualizaciones del sprint
31, instancia única, `world-perf` con las métricas de Electron y el `smoke`) va en el proyecto
`electron`: `pnpm --filter @dc/desktop test:ui:electron`, con `launchElectron`. Hasta que el sprint
43 retire Electron. `perf`, `soak`, `parity-live` y `golden` siguen sobre Electron.

Pase por navegadores (T6): `node apps/web/scripts/browsers.mjs --target <origen>` abre el build en
Chromium, Firefox y WebKit y comprueba login, mundo, audio, clic derecho, selección del chat,
`Alt+←`, pantalla completa y el aviso al salir. En Linux sin las bibliotecas de WebKit (Bazzite),
con la imagen oficial de Playwright:
`podman run --rm --network host -v "$PWD:/w:ro" -w /w mcr.microsoft.com/playwright:v1.63.0-noble node apps/web/scripts/browsers.mjs --target http://127.0.0.1:5177`.

## Modo réplica (sin servidor)

`tools/bot` y la app aceptan `--replay fixtures/scenarios/<x>.jsonl`. Reproducen los paquetes
del servidor con sus tiempos y aceptan cualquier envío del cliente, así que sirven para los
tests visuales en CI sin docker. Es un test de render, no de protocolo.

En la app (sprint 12, T7): `pnpm dev -- --replay fixtures/scenarios/map-7411.jsonl`. `--replay` y
`--assets <dir>` aceptan `=` o un espacio, y una ruta relativa se resuelve contra el directorio desde
el que se lanzó la orden (`INIT_CWD`). Un escenario que llega a elegir personaje (`AS<id>`) abre esa
sesión en el renderer y la lleva al mundo sin pantallas de login; uno de solo login no abre nada.
`DC_PERF=1` muestra el panel de rendimiento (fps, tiempos de la escena y memoria de vídeo de la
biblioteca de tiles). Escenarios de un mapa de `fixtures/maps/`:
`pnpm exec tsx tools/bot/scripts/make-map-scenario.ts <mapa> --bg <fondo> --gdf <celda;frame;interactivo> [--animated <n>]`.

Réplica interactiva (sprint 15, T8): con `--replay-interactive` la app no abre sola la sesión del
escenario; arranca en el login (sesión `h1`) y la réplica avanza cuando la interfaz manda lo mismo
que se grabó (puerta del transporte, plazo de 5 s). Así `apps/desktop/e2e/visual/preGame.spec.ts`
recorre login, servidores, personajes, borrado y creación con `fixtures/scenarios/ui-pregame*.jsonl`
sin servidor. `pnpm test:ui -- <filtro>` pasa el filtro a Playwright (por ejemplo `-- sprint15`, el
login real contra el Docker, o `-- preGame`, las capturas de las pantallas previas).

Comparación visual de los mapas con el cliente Flash (sprint 12, T8):
`pnpm --filter @dc/world-review compare`, con las capturas de `docs/visual-capture.md` en
`fixtures/visual/flash/maps/` y lo esperado en `fixtures/visual/known-diffs.json`.

Rendimiento del mundo: `pnpm --filter @dc/desktop exec playwright test --project=ui world-perf`
(ventana real y GPU). El criterio de fps es relativo: la escena tiene que dar al menos el 95 % de los
fps de la app vacía en la misma ventana, porque el techo lo pone el sistema (en el PC de desarrollo,
Chromium con ventana da unos 56 fps con una página en negro y un monitor a 74 Hz).

## Capturas en vivo para la comparación con el Flash (sprint 33, T2)

`pnpm --filter @dc/desktop exec electron-vite build` y después, con el Docker de `server/` arrancado:
`xvfb-run -a pnpm --filter @dc/desktop exec playwright test --project=parity-live` (sin pantalla gráfica;
con ella basta quitar `xvfb-run -a`). Proyecto aparte, fuera de `ui`, de unos 6 minutos: entra con
`dctest1`/`Dcuno` (y `dctest2`/`Dcdos`, `dctest3`/`Dctres` en una segunda y una tercera ventana para grupo,
intercambio e invitación de gremio), lleva al personaje al mapa del Flash con `TP`, abre la pantalla y guarda
`fixtures/visual/parity/live/<id>.png` a 1280x800. No compara con ninguna captura: `DC_PARITY_ONLY=hud,chat`
limita las pantallas. Al terminar comprueba con la foto de `snapshotWorld` que el mundo no cambió (salvo
`lastConnection` del gremio, que conectar siempre actualiza) y deja a `Dcuno` en su mapa y celda.

## Rendimiento y resistencia (sprint 32, T6)

- `pnpm perf [-- --compare] [-- --update-baseline] [-- --only <filtro>] [-- --no-build]`: banco de
  `apps/desktop/e2e/perf/` a 1920x1080 (proyecto `perf` de Playwright). Escenarios de réplica
  `fixtures/scenarios/perf-map-busy.jsonl`, `perf-fight-16.jsonl` y `perf-map-20.jsonl` (los genera
  `pnpm exec tsx tools/bot/scripts/make-perf-scenarios.ts`), arranque en frío, cambio de mapa y
  `perf-heroes-8` (la app con las 8 cuentas contra Demonis local, no es una réplica). Presupuestos en
  `apps/desktop/e2e/perf/budgets.ts`; línea base y firmas en `docs/parity/perf-baseline.json`;
  tabla y datos de la máquina en `docs/parity/performance.md`. En Linux sin `DISPLAY` usa
  `xvfb-run -a -s "-screen 0 1920x1080x24"`. Con la máquina ocupada las medidas se ensucian:
  `performance.md` anota la carga (`uptime`) de la medida de referencia.
- `pnpm soak -- --heroes 8 --minutes 30`: resistencia de la app con 8 cuentas contra Demonis local
  (`apps/desktop/e2e/perf/soak.long.ts`, proyecto `soak`; el CLI es `tools/bot/scripts/soak.ts`). Las
  exclusiones de `unknown` salen de `docs/parity/exclusions.json` (entradas `in`) y de `tools/bot/e2e/soak-excluded.json` (`[{prefix, reason}]`). Deja el
  mundo como estaba (`resetCharacter` por cuenta y `restoreWorld`). Resumen en
  `apps/desktop/.perf-out/soak/summary.json`.

## Reglas para los tests

- Nombre de test = comportamiento: `parses GM player with mount colors`.
- Nada de `sleep` fijos: usar `waitForPacket(pred, {timeoutMs})` del bot o `expect.poll`.
- Los tests de pantalla tienen un umbral de diferencia documentado. Las capturas aprobadas
  solo se actualizan con `--update` y con una justificación en el informe del sprint.
- Las capturas son por plataforma (`-win32`, `-darwin`, `-linux`; el cliente es multiplataforma):
  las de una bastan para cerrar un sprint. Al cambiar el entorno (por ejemplo, al aparecer
  `assets-out`) se rehacen con `--update-snapshots=all`: el `--update-snapshots` a secas solo
  rehace las que fallan, y un cambio pequeño (la pastilla del servidor, 36 px) cabe en el umbral y
  deja aprobada una captura vieja.
- Un bug encontrado en el juego real se convierte en un test (golden o escenario) **antes**
  de corregirlo.
