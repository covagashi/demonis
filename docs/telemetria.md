# Telemetría y logs de Pippop

Sprint 41 (5-nov-2026). Qué se recoge, dónde queda, cuánto dura y para qué sirve. Es la base de la
página de privacidad del sprint 43. Regla general: solo lo necesario para saber si el servidor
funciona, encontrar bugs y ver si el juego engancha. Sin herramientas de terceros: todo se queda en
el servidor de Pippop.

## Dónde está cada cosa

| Qué | Dónde | Retención |
|---|---|---|
| Logs del login, el game y la pasarela, una línea JSON por evento | `server/logs/<servicio>-AAAA-MM-DD.jsonl` | 14 días |
| Auditoría heredada de Demonis (objetos, ventas, fabricación, chat) | `server/logs/audit-*.jsonl`, `audit-login-*.jsonl` | 14 días |
| Seguridad: lo único que guarda IP | `server/logs/security-*.jsonl`, `security-login-*`, `security-gateway-*` | 14 días |
| Informes del cliente web | `server/logs/client-*.jsonl` | 14 días |
| Métricas (contadores, sin datos personales) | Prometheus del perfil `telemetria` | 15 días |
| Sesiones de juego (enganche) | tabla `demonis_login.pippop_play_sessions` | mientras exista la cuenta |
| Donaciones de Ko-fi (sprint 42, `docs/donaciones.md`) | tabla `demonis_login.pippop_donations` y log `audit` (`audit.donations`) | la tabla, mientras exista la cuenta; el log, 14 días |

Los logs rotan cada día y logback borra los de más de 14 días (`maxHistory`, con un tope de 2 GB por
tipo de fichero). La consola (`docker compose logs`) sigue en texto y no se guarda aparte.

## Qué se recoge

### Logs del servidor

Cada línea lleva `ts`, `service`, `level`, `logger`, `thread`, `msg` y, si hay excepción, `error`
con la traza. Cuando el evento ocurre al tratar un paquete de un jugador lleva también `session`
(id de la conexión), `account` (nombre de la cuenta) y `player` (nombre del personaje).
**Para qué:** encontrar errores y saber a quién afectan para poder reproducirlos.

Eventos estructurados propios:

| Logger | Campos | Para qué |
|---|---|---|
| `login.auth` | `result` (`ok`, `unknownAccount`, `badPassword`, `invalidPacket`), `account` solo si existe | Logins fallidos y ataques de fuerza bruta. Un nombre de cuenta inexistente no se guarda (podría ser una contraseña escrita en el campo equivocado) |
| `game.job` | `event` (`use`, `craft`, `harvest`), `skill`, `reason` o `result`, `map`, `cell`, `recipe` (`plantilla*cantidad`), `template`, `message` | Bugs de oficios: qué rechaza el servidor y por qué |
| `client.report` | `kind`, `sid`, `report` (el informe, ver abajo) | Errores del cliente web |

### Auditoría heredada

Las categorías de `kernel/Logging.kt` de Demonis (`Object`, `SellStuff`, `Craft`, `*Message`...) se
mantienen tal cual: compras, ventas, objetos tirados y recogidos, fabricaciones y los mensajes de
chat con su canal. **Para qué:** resolver reclamaciones (objetos perdidos, estafas) y moderar el
chat. Antes eran ficheros sin fecha de caducidad; ahora duran 14 días.

### Seguridad (IP)

La IP del jugador solo aparece en `security-*`: conexiones por IP (`AccountIpConnect`), límite de
cuentas por IP, comandos de administración, baneos y aperturas y cierres de WebSocket en la
pasarela. **Para qué:** bloquear abusos (flood, multicuenta por encima del límite, ataques). Los
informes del cliente no guardan IP: la pasarela la usa solo en memoria para limitar 30 informes por
minuto y por IP.

### Informes del cliente web (`POST /report`)

El navegador manda, en lotes y como mucho 100 por pestaña (5 por tipo de problema), estos eventos:

| `kind` | Cuándo |
|---|---|
| `js.error`, `js.unhandledRejection` | Excepción sin capturar en la página |
| `ui.renderError` | Error de React, con la pila de componentes |
| `console.warn`, `console.error` | Avisos del renderer y de las bibliotecas (texturas que faltan, etc.) |
| `asset.loadError`, `render.contextLost` | Un recurso que no carga; se pierde el contexto WebGL |
| `protocol.unknown`, `protocol.malformed` | Paquete del servidor que el cliente no entiende (prefijo y 80 caracteres) |
| `game.serverError` | El servidor contesta con un paquete de error (`*.error`, `*Error`, `refused`) |
| `ui.intentRefused` | El propio cliente rechaza una acción que la interfaz dejó pedir |
| `session.closed` | La conexión se cierra sin que el jugador lo pida (con el código) |
| `job.craftNoAnswer` | Fabricar sin respuesta del servidor en 5 s |
| `job.craftRejected` | El cliente veía una receta válida y el servidor dice que no |
| `job.recipeUnknownToClient` | Al revés: el cliente no conocía la receta y el servidor fabrica |
| `job.useRefused`, `job.useNoAnswer` | La interfaz ofreció una skill de oficio y el servidor la rechaza o no contesta en 12 s |
| `job.harvestStuck` | Una recolección que no termina 5 s después de su duración |

Cada evento lleva: `sid` (id aleatorio de la pestaña, no se guarda en el navegador), `at`, versión
del cliente, navegador y versión mayor, sistema operativo, ruta de la página sin consulta, y lo que
el cliente sabe de la partida en ese momento: cuenta, personaje, héroe, fase, mapa, celda y si está
en combate. Además, `breadcrumbs`: las últimas 20 acciones como «`h1 do craft`» o
«`h1 <- job.craftResult`» (tipos de acción y de paquete, nunca su contenido). Nunca se mandan
líneas salientes, contraseñas ni texto del chat.

**Para qué:** encontrar bugs de interfaz y desacuerdos entre cliente y servidor que el jugador no
suele reportar («hago clic y no pasa nada»).

Se apaga al construir con `PIPPOP_TELEMETRY=0`, y en las pruebas (`?replaySrc=`, `?test=1`) salvo
con `?telemetry=1`.

### Métricas

Contadores y medidores sin datos personales, en `/metrics` de cada servicio (solo en `127.0.0.1`):

| Servicio | Puerto | Series principales |
|---|---|---|
| game | 9101 | `pippop_players_online`, `pippop_game_sessions`, `pippop_fights_started_total{type}`, `pippop_fights_active`, `pippop_job_crafts_total{result}`, `pippop_job_harvests_total{result}`, `pippop_job_rejected_total{reason}`, `pippop_game_packets_total`, `pippop_game_packet_errors_total` |
| login | 9102 | `pippop_logins_total{result}`, `pippop_login_sessions` |
| pasarela | 9103 | `pippop_gateway_open{route}`, `pippop_gateway_connect_seconds`, `pippop_gateway_relay_seconds`, `pippop_gateway_rejected_total{reason}`, `pippop_client_reports_total{kind}` |
| todos | | `pippop_log_events_total{level}`, `pippop_jvm_memory_*`, `pippop_jvm_threads`, `pippop_jvm_gc_seconds`, `pippop_process_uptime_seconds` |

`DEMONIS_METRICS_ADDR=host:puerto` cambia la dirección; `off` la apaga.

### Sesiones de juego

`pippop_play_sessions`: id de cuenta, id de personaje, inicio, último latido (cada 5 minutos) y fin
de cada entrada al mundo. Ni IP ni nombres. **Para qué:** cuentas nuevas por día, jugadores por
día, tiempo de juego y retención a 1, 7 y 30 días. Grafana la lee con el usuario `pippop_grafana`,
que solo puede leer esta tabla y las columnas `guid` y `dateRegister` de `accounts`.

### Donaciones (sprint 42)

`pippop_donations`: ids de transacción y de mensaje de Ko-fi, tipo, importe, moneda, nombre público
del donante, cuenta, puntos, estado y fechas. El correo y el mensaje de Ko-fi solo se leen para
encontrar la cuenta y no se guardan. **Para qué:** sumar los puntos una sola vez, reclamar las
pendientes y poder deshacer una devolución. Detalle en `docs/donaciones.md`.

## Uso

```bash
cd server
docker compose up -d                                   # logs JSON y /metrics ya activos
docker compose --profile telemetria up -d prometheus grafana
# Grafana en http://127.0.0.1:3000 (admin / DEMONIS_GRAFANA_PASSWORD), carpeta Pippop:
# «Pippop: salud» y «Pippop: juego». Alertas a Discord con DISCORD_WEBHOOK_URL en server/.env:
# el game sin responder 2 minutos y más de 20 errores por minuto durante 5 minutos.
node tools/telemetria/resumen.mjs                      # resumen de las últimas 24 h
node tools/telemetria/resumen.mjs --tipo job.          # solo oficios
node tools/telemetria/resumen.mjs --detalle job.craftRejected
```

Con una BD importada antes del sprint 41 hay que aplicar las migraciones una vez (son idempotentes):
`docker compose exec -T mariadb mariadb -uroot -pdemonis < docker/db-init/20-migrations.sql`.

Grafana y Prometheus solo escuchan en `127.0.0.1`. Al publicar (sprint 43) se entra por un túnel SSH
(`ssh -L 3000:127.0.0.1:3000 servidor`), nunca por el dominio público.
