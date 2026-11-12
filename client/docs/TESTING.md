# Estrategia de tests

Pirámide de tests: la mayoría son rápidos y sin servidor; unos pocos e2e van contra Demonis
real. **Cada sprint indica qué tests concretos tiene que añadir.**

| Nivel | Herramienta | Dónde | Qué prueba | ¿Servidor? |
|---|---|---|---|---|
| Unitario | Vitest | `packages/*/test` | Parsers, emisores, reducers, matemáticas (rejilla, caminos, LdV) | No |
| Componente | Vitest + Testing Library | `packages/ui/test` | Comportamiento de los componentes React | No |
| Golden | Vitest + `fixtures/golden/*.jsonl` | `packages/protocol/test/golden` | Parsear cada línea capturada del oráculo y volver a emitirla sin cambios | No |
| Escenario | Vitest + `fixtures/scenarios/*.jsonl` | `packages/game-core/test/scenarios` | Reproducir una sesión grabada en el reducer y comparar el estado final con un snapshot. Los que leen un fichero real van en `*.golden.test.ts` (`pnpm test:golden`) | No |
| Pipeline | Vitest + muestras SWF | `tools/pipeline/test` | Cobertura del censo, bounds, determinismo, diferencia con JPEXS | No (necesita los SWF de `../Demonis`) |
| Visual | Playwright (screenshots) | `apps/web/e2e/` (`visual/`, `world-host`) y `tools/world-review` (mapas contra el Flash, `compare`) | Escenas y paneles comparados con capturas aprobadas | Sí (o modo réplica) |
| E2E bot | Vitest + `tools/bot` | `tools/bot/e2e` | Login → personaje → mapa → mover → pelea, sin UI | **Sí** |
| E2E app | Playwright sobre el build web en Chromium (desde el sprint 39) | `apps/web/e2e` | Flujos reales en la app | **Sí** |

Los tests del pipeline que leen los SWF de `../Demonis` forman el proyecto Vitest `pipeline-rc`: van solo en `pnpm test:pipeline` y `pnpm check` los excluye (tardan más de un minuto y necesitan `../Demonis`).

Los tests de `pipeline-rc` leen además las salidas de `assets-out/` y de `tools/pipeline/reference/out/` (ignoradas por git): en un worktree nuevo hay que copiarlas de `main` o regenerarlas con las etapas del pipeline antes de `pnpm test:pipeline`. Los de sprites (sprint 08) leen `meta.json.gz` con `readSpriteMetaFile` (`tools/pipeline/src/sprites/packed.ts`).

Los tests `verify-*` de `pipeline-rc` (sprint 10) leen `assets-out/` completo, incluidos `sprites/`, `riders/`, `creatures/`, `auras/`, `accessories/` y `spells/`, que no vienen en git; `verify-repro` lanza dos pasadas de `all --limit 8` (unos 10 minutos) y se ejecuta aparte con `npx vitest run --project pipeline-rc verify-repro`. `verify-oracle` y `verify-sanity` se apoyan en `tools/pipeline/verify/known-issues.json` (`{ruta, test, motivo, revisadoPor}`, más `ssimMin` en las firmas del 9.2): todo caso fuera de umbral tiene que estar firmado ahí, y una firma con `ssimMin` deja de cubrir el caso si baja de ese mínimo.

Los tests de `packages/effects-vm/test/rc/` forman el proyecto `effects-vm-rc` (`npx vitest run --project effects-vm-rc`, en torno a un minuto): leen los `program.json` de la etapa `spells` (`OUT/spells/<gfx>/program.json`, T3; si no existe `OUT/spells/index.json`, el test genera los de los procedurales con `tools/pipeline/src/spells/spike/run.ts programs`, y `DC_PROGRAMS_DIR` fuerza ese formato) y el golden `tools/pipeline/test/rc/fixtures/spells-spike-golden.json`. El tercer test (T5) recorre los 85 efectos no procedurales con `needsProgram` y necesita `OUT/spells/`. Van en `pnpm test` y fuera de `pnpm check`, que excluye todo proyecto `*-rc` con el filtro `--project '!*-rc'`.

La revisión visual de los efectos (sprint 09 T5) es `pnpm pipeline spells-review`: tiras de 30 efectos en `assets-out/_build/review/spells/t5/` (lo horneado con el atlas, lo que tiene programa ejecutado con `packages/effects-vm` en un proceso aparte) y WebP en `sprints/reports/sprint-09/`. Lo aceptado va en `tools/pipeline/spells/known-issues.json` (`match` = gfx, `reason`, `firma`); para comparar con Flash sin ejecutar AS, FFDec exporta los frames de un sprite (`java -Xmx1536m -jar tools/pipeline/vendor/ffdec/ffdec.jar -format sprite:png -selectid <id> -export sprite <dir> <swf>`).

Los tests que leen capturas reales del oráculo (`fixtures/golden/`, `fixtures/scenarios/`) van en ficheros `*.golden.test.ts` y los e2e contra Demonis en `**/e2e/**`: `pnpm check` excluye ambos; se ejecutan con `pnpm test:golden` y `pnpm test:e2e`. El test de cobertura de goldens del sprint 02 forma el proyecto `protocol-golden` y los de transporte y bot el `transport-golden`. La misma lógica se cubre con datos sintéticos en los tests normales.

## Cliente web y pasarela

Por la pasarela WebSocket (sprint 36): `DC_GATEWAY=ws://127.0.0.1:8090 pnpm test:e2e` (o cualquier
`pnpm bot ...`) hace que el bot use el `WebSocketTransport` del cliente web en lugar del TCP directo.
El cliente web se prueba con `pnpm dev:web` (o `pnpm build:web` y `vite preview` en `apps/web`, con
`PIPPOP_GATEWAY=ws://127.0.0.1:8090`) y `?test=1`, que instala los mismos ganchos de prueba que la app.

## Servidor de pruebas

```bash
cd ../server
docker compose up -d          # mariadb (127.0.0.1:3307), login :1135, game :15555 (servidor Kotlin)
docker compose logs -f game   # esperar a que el game se registre en el login
```

- Cuentas: el sprint 01 crea `dctest1`…`dctest9` con un script SQL idempotente
  (`tools/bot/sql/test-accounts.sql`). La contraseña se guarda en claro en `accounts.pass`
  (`01-login/.../Password.java:8-19`); todas las cuentas de test usan `dctest`.
- Personajes: `dctest1` `Dcuno` (MJ), `dctest2` `Dcdos`, `dctest3` `Dctres`, `dctest4` `Dccuatro`,
  `dctest5` `Dccinco`, `dctest6` `Dcseis`, `dctest7` `Dcsiete`, `dctest8` `Dcocho`, `dctest9` `Dcnueve` (sprint 54: cuenta de un solo personaje para los e2e que entran sin nombrarlo; `dctest1` puede tener personajes de más)
  (`pnpm bot setup` los crea; pregunta abierta 4 del sprint 04).
- Cada e2e **deja el mundo como lo encontró**: mismo mapa, sin pelea abierta y con el
  personaje vivo. El helper `resetCharacter()` (sprint 04) usa los comandos admin del
  servidor.
- Puntos de mejora del gremio (sprint 47, H61): no hay orden de MJ que los dé. Se sube `capital`
  en la tabla `world.entity.guilds` de `demonis_login` (el gremio 2 lo lidera `Dcuno`), se
  reinicia el contenedor `game` (carga los gremios al arrancar) y, al acabar, se para el `game`
  antes de devolver la fila a sus valores, porque el servidor la reescribe en cada mejora:

  ```bash
  docker exec demonis-mariadb mariadb -uroot -pdemonis -P3307 demonis_login \
    -e 'update `world.entity.guilds` set capital=20 where id=2;'
  docker compose restart game
  ```
- Desde el sprint 49 `tools/bot/scripts/record-sprint49.ts` hace eso solo: sube el gremio 2 a nivel 10 y 20 puntos con
  el game parado (`withGameStopped` de `tools/bot/src/flows/worldSnapshot.ts`), graba y al acabar devuelve la fila, borra
  sus recaudadores y restaura casas y cercados.
- Desde el sprint 53 `tools/bot/scripts/record-sprint53.ts [forget|loot|obvi|npc|cert]` graba las pruebas reales de H04, H22,
  H38, H60 y H67 (`fixtures/golden/spell/forget`, `exchange/collector-loot`, `item/obvi`, `exchange/npc-trade` y
  `mount/certificate`). Con el game parado añade lo que el servidor de pruebas no tiene (la orden `UNLSPELL` en
  `administration.commands`, el botín de un recaudador, un certificado de montura y `maxCollectors` del gremio 2) y al acabar
  lo devuelve todo con `restoreWorld`.
- Los e2e se ejecutan **en serie** (`--pool=forks --poolOptions.forks.singleFork`): el
  servidor es un recurso compartido.

## Pruebas de interfaz en el navegador (sprint 39, T5)

`pnpm test:ui` (`apps/web/scripts/test-ui.mjs`, proyecto `ui` de `apps/web/playwright.config.ts`) primero
pasa el catálogo de `@dc/ui` y después Playwright. Su `webServer` construye el cliente web en
`apps/web/dist-test/` (sin service worker, `PIPPOP_SW=0`) y lo sirve con `vite preview` en
`http://127.0.0.1:5176`, con los recursos de `assets-out/` (`PIPPOP_ASSETS_DIR`) y la pasarela del
Docker de `server/` (`PIPPOP_GATEWAY`, por defecto `ws://127.0.0.1:8090`). `launchApp` de
`apps/web/e2e/harness.ts` abre una pestaña de Chromium a 1280x800 (GPU por Vulkan; `DC_UI_GPU=software`
la quita).

Los parámetros de la URL que sustituyeron a la línea de órdenes de la app de escritorio (retirada en el
sprint 43) son estos:

| Antes (línea de órdenes, Electron) | Ahora (URL del navegador) |
|---|---|
| `--replay=<ruta>` | `?replaySrc=/__dc-replay/scenario.jsonl` (una ruta de Playwright sirve el fichero) |
| `--replay-speed=<n>`, `--replay-interactive` | `?replaySpeed=<n>`, `?replayInteractive=1` |
| `--dc-user-data=<dir>` | el `localStorage` se guarda en `<dir>/web-storage.json` al cerrar y se carga al volver a abrir (lo hace `apps/web/e2e/harness.ts`) |
| `NODE_ENV=test`, `DC_TEST_CLOCK`, `DC_PERF=1` | `?test=1`, `?clock=`, `?perf=1` |
| `setContentSize` de la ventana | `sizeWindow(launched, w, h)` o `page.setViewportSize` |

`apps/web/src/replay.ts` lee esos parámetros, cambia `window.dc.net` por un `ReplayTransport` y
acepta solo rutas del mismo origen.

Lo que solo existía en escritorio (transporte TCP del `main`, recursos y actualizaciones del sprint
31, instancia única, `world-perf` con las métricas de Electron, el `smoke`, `pnpm perf`, `pnpm soak` y
`parity-live`) se retiró con Electron en el sprint 43. Las medidas de rendimiento del navegador están en
la sección siguiente.

Pase por navegadores (T6): `node apps/web/scripts/browsers.mjs --target <origen>` abre el build en
Chromium, Firefox y WebKit y comprueba login, mundo, audio, clic derecho, selección del chat,
`Alt+←`, pantalla completa y el aviso al salir. En Linux sin las bibliotecas de WebKit (Bazzite),
con la imagen oficial de Playwright:
`podman run --rm --network host -v "$PWD:/w:ro" -w /w mcr.microsoft.com/playwright:v1.63.0-noble node apps/web/scripts/browsers.mjs --target http://127.0.0.1:5177`.

## Rendimiento en el navegador (sprint 38, T1)

`node apps/web/scripts/perf.mjs --target <origen> --quality low|medium|high [--cpu 4] [--gpu hardware|software]
[--seconds 10] [--account dctest1] [--shots <dir>]`: fps, memoria de texturas y memoria de JS en Astrub
(mapa 7411), en un mapa cargado y en un combate, con la CPU ralentizada. Necesita el Docker de `server/`
y el build web servido (la cuenta debe ser MJ, porque usa `TP` y `SPAWN`). `--gpu software` deja
SwiftShader, lo que ve un equipo sin aceleración. El banco de escritorio (`pnpm perf`, sprint 32) se
retiró con Electron.

## Modo réplica (sin servidor)

`tools/bot` acepta `--replay fixtures/scenarios/<x>.jsonl`, y la app web lo acepta como
`?replaySrc=<ruta>`. Reproducen los paquetes del servidor con sus tiempos y aceptan cualquier envío del
cliente, así que sirven para los tests visuales en CI sin docker. Es un test de render, no de protocolo.

En el navegador (sprint 12, T7): `pnpm dev:web` y la URL `?replaySrc=/fixtures/scenarios/map-7411.jsonl`
(la ruta tiene que ser del mismo origen; `vite` no sirve `fixtures/` por defecto). Un escenario que llega a elegir personaje (`AS<id>`)
abre esa sesión en el renderer y la lleva al mundo sin pantallas de login; uno de solo login no abre nada.
`DC_PERF=1` (o `?perf=1`) muestra el panel de rendimiento (fps, tiempos de la escena y memoria de vídeo de
la biblioteca de tiles). Escenarios de un mapa de `fixtures/maps/`:
`pnpm exec tsx tools/bot/scripts/make-map-scenario.ts <mapa> --bg <fondo> --gdf <celda;frame;interactivo> [--animated <n>]`.

Réplica interactiva (sprint 15, T8): con `?replayInteractive=1` la app no abre sola la sesión del
escenario; arranca en el login (sesión `h1`) y la réplica avanza cuando la interfaz manda lo mismo
que se grabó (puerta del transporte, plazo de 5 s). Así `apps/web/e2e/visual/preGame.spec.ts`
recorre login, servidores, personajes, borrado y creación con `fixtures/scenarios/ui-pregame*.jsonl`
sin servidor. `pnpm test:ui -- <filtro>` pasa el filtro a Playwright (por ejemplo `-- sprint15`, el
login real contra el Docker, o `-- preGame`, las capturas de las pantallas previas).

Comparación visual de los mapas con el cliente Flash (sprint 12, T8):
`pnpm --filter @dc/world-review compare`, con las capturas de `docs/visual-capture.md` en
`fixtures/visual/flash/maps/` y lo esperado en `fixtures/visual/known-diffs.json`.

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
