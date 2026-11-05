# Informe del sprint 41: telemetría y logs

**Estado:** HECHO (5-nov-2026). Ejecutor: Opus 5.5 (orquestador, sin subagentes).

## Qué se hizo

- **T1. Logs estructurados.** Biblioteca nueva `server/telemetry/` (sin dependencias):
  `JsonLineEncoder` escribe una línea JSON por evento (`ts`, `service`, `level`, `logger`, `thread`,
  `msg`, `error` y, planos, el MDC y los pares clave-valor de slf4j). Los `logback.xml` de login,
  game y pasarela añaden ficheros diarios en `${DEMONIS_LOG_DIR:-Logs/json}` (en Docker,
  `server/logs/`) con 14 días de retención: `<servicio>-*`, `audit-*`, `security-*` y, en la
  pasarela, `client-*`. El game y el login ponen `session`, `account` y `player` en el MDC al tratar
  cada paquete. `kernel/Logging.kt` (game y login) pasa cada categoría a un logger de logback
  (`audit.*`, `security.*` o `game.legacy.*` en ERROR); la API no cambia.
- **T2. Errores del cliente.** `apps/web/src/telemetry/`: `installTelemetry` (antes de cargar el
  renderer) captura `error`, `unhandledrejection`, recursos que no cargan, pérdida de WebGL y
  `console.warn`/`console.error`; `createReporter` junta lotes con versión, navegador, sistema,
  contexto de la partida y rastro, con 100 eventos por pestaña y 5 por huella. La pasarela recibe
  `POST /report`, valida y recorta (`Reports.kt`), limita 30 por minuto y por IP sin guardarla, y
  escribe `client-*.jsonl`. Caddy enruta `/report`; la CSP añade el origen HTTP de la pasarela. Los
  errores de React llegan por `createRoot({ onUncaughtError, onCaughtError, onRecoverableError })`.
- **T3. Métricas.** `/metrics` en `127.0.0.1:9101` (game), `:9102` (login) y `:9103` (pasarela):
  jugadores conectados, conexiones, logins por resultado, combates por tipo y activos, paquetes y
  excepciones, oficios, latencia de la pasarela (conexión al servidor y entrega al navegador),
  WebSockets abiertos, informes del cliente, eventos de log por nivel y memoria, hilos y GC de la JVM.
- **T4. Panel.** Perfil `telemetria` en `docker-compose.yml`: Prometheus 3.5.0 y Grafana 12.1.0 en
  `127.0.0.1`, con tableros provisionados «Pippop: salud» y «Pippop: juego» y dos alertas a Discord
  (`DISCORD_WEBHOOK_URL`): el game sin responder 2 minutos y más de 20 errores por minuto 5 minutos.
- **T5. Enganche.** Tabla `pippop_play_sessions` (cuenta, personaje, inicio, latido, fin) que
  escribe el game (`feature/telemetry/PlaySessions.kt`) y crea al arrancar si falta (también en
  `20-migrations.sql`). Paneles SQL: cuentas nuevas por día, jugadores por día y primera partida,
  horas de juego y minutos por sesión, y retención D1, D7 y D30 por cohorte. Usuario de solo
  lectura `pippop_grafana`.
- **T6. Privacidad.** `../../docs/telemetria.md`: qué se recoge, dónde, cuánto dura y para qué. Las
  IP solo quedan en `security-*`: se quitaron del log de errores de `GameClient`, del nombre del
  logger por cliente (antes era la IP) y de los logs normales de la pasarela.

### Ampliación: telemetría para encontrar bugs de interfaz y de oficios

Lo pedido además del sprint (usuario, 5-nov-2026):

- **Servidor, `game.job`** (`job/JobTelemetry.kt`): cada rechazo al usar un recurso o taller con su
  motivo (`state:<fight|exchange|...>`, `cell`, `noJob`, `jobLevel`, `distance`, `resourceBusy`,
  `pods`), cada `EcEI` con su motivo (`noRecipe` con la receta enviada, `itemMissing`, `itemGone`,
  `notEnough`, `slots`, `workshop`, `signLevel`...), cada fabricación y cada recolección (con las
  cancelaciones por `mapChanged`, `fight`, `tooEarly`, `clientCancel`). Contadores
  `pippop_job_*_total`. Lleva siempre personaje y cuenta: la fabricación corre en `TimerWaiter`,
  fuera del MDC.
- **Cliente, `renderer/telemetry/gameWatch.ts`**: `job.craftNoAnswer`, `job.craftRejected` (el
  cliente veía receta válida y el servidor no), `job.recipeUnknownToClient`, `job.useRefused` y
  `job.useNoAnswer` (skill de oficio ofrecida por la interfaz), `job.harvestStuck`; además
  `ui.noAnswer` (hablar con PNJ, tienda, comprar, vender, zaap, zaapi, subir hechizo, pedir
  intercambio), `ui.intentRefused`, `protocol.unknown`/`malformed`, `game.serverError` y
  `session.closed`. Cada informe lleva las últimas 20 acciones (`h1 do craft`, `h1 <- job.craftResult`).
- **`server/tools/telemetria/resumen.mjs`**: agrupa errores y avisos del servidor, rechazos de
  oficio por motivo y skill, e informes del cliente por tipo con pestañas afectadas, versiones,
  navegadores, la última aparición y su rastro. `--tipo job.`, `--detalle <tipo>`, `--horas`, `--json`.

## Comandos y resultados

- `cd server && DEMONIS_METRICS_ADDR=off ./gradlew build detekt`: verde. Tests nuevos:
  `MetricsTest` (3), `JsonLineEncoderTest` (1), `ReportsTest` (4, con un `POST /report` real: 204,
  429 por límite y 400 con basura). `tools/logging-ratchet.sh`: 0 incidencias.
- `cd client && pnpm check`: verde, 476 ficheros, 3847 tests. Nuevos: `gameWatch.test.ts` (6) y
  `reporter.test.ts` (3); `ipc.contract.test.ts` incluye `telemetry` en `DcBridge`.
- Docker con las imágenes del sprint, `20-migrations.sql` aplicado y el perfil `telemetria`:
  - Prometheus: los tres objetivos `up`. Con `dctest2` y `dctest3` en el mundo,
    `pippop_players_online` = 2 en Prometheus y el panel «Jugadores conectados» del tablero de
    juego, consultado por la API de Grafana, da `…, 1, 2, 2, 2`. Los paneles SQL responden con el
    usuario `pippop_grafana` (jugadores por día 2, horas 0,8, cohorte de 2 cuentas).
  - Error forzado: Chromium (Playwright) sobre `pnpm dev:web` lanza un `Error` y un rechazo sin
    capturar; `server/logs/client-2026-11-05.jsonl` tiene las dos líneas (`js.error` «Uncaught Error:
    error forzado sprint 41» y `js.unhandledRejection`) con versión 1.0.0, Chrome 153/Linux, pila y
    rastro.
  - E2E nuevo `tools/bot/e2e/sprint41-telemetry.e2e.ts` (`pnpm exec vitest run --project e2e
    sprint41`): Dcuno en el horno del mapa 900; solo harina recibe `EcEI`, sube
    `pippop_job_rejected_total{reason="noRecipe"}` y el log del game tiene la línea `game.job` con
    receta `285*1`, mapa 900 y personaje; harina y agua fabrican pan y sube
    `pippop_job_crafts_total`. Resultado: `1 passed` (10,4 s).
  - Alerta: con el game parado, la regla «El game no responde» pasa a `firing` a los 2 minutos y
    Grafana la manda al punto de contacto de Discord (sin webhook configurado falla, como se espera).
  - `resumen.mjs --tipo job.` tras el e2e: `2  craft noRecipe skill 27: … receta 285*1, mapa 900`.
- Docker parado al terminar.

## Desviaciones

- El e2e del sprint 24 falla en el paso del zaapi, antes de llegar a los oficios: el servidor
  contesta al `GA500279;157` con `Wc4179|;20|` (lista vacía) y el test espera un destino. No toca
  nada de este sprint (ni zaapis ni su lista); queda en `docs/backlog.md`.
- La última línea tocada en el servidor (`GameServer`: «se ha detenido» de ERROR a INFO, para no
  contar un apagado normal como error) está compilada y probada con `./gradlew build`, pero no en la
  imagen Docker usada en la verificación.
- Ningún cambio en el juego: lo nuevo solo observa.

## Pendiente

- `DISCORD_WEBHOOK_URL` en `server/.env` del servidor publicado (sprint 43). Sin él, las alertas se
  ven en Grafana pero no salen.
- Propuestas para el usuario, no hechas porque cambian el juego o su interfaz: un comando `/bug
  <texto>` que mande un informe con el rastro de las últimas acciones, y un aviso de rendimiento por
  mapa (fps medianas bajas) para los equipos modestos.
