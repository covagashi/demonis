# server/ — servidor Demonis en Kotlin

Parte servidor del monorepo (ver `../README.md`). Es la unificación de los dos
repos que Devin dejó separados (`demonis-kotlin` + `dofus-kotlin`):

- **`game/` y `login/`** — servidor Demonis 1.8.60 (Dofus Retro 1.43.7) portado
  de Java a Kotlin. Ver `README.demonis.md` y `MIGRATION.md`. La conversión por
  lotes ha terminado: quedan 0 `.java` y 587 `.kt`. La fase de idiomatización
  (Kotlin "bonito") está pendiente. El Java original sigue en `../Demonis/01-login`
  y `../Demonis/02-game` como referencia.
- **`management-web/`** — panel de administración Demonis (antes PHP en
  `../Demonis/04-Management/Web`) portado a TypeScript + Node, con la lógica de
  los scripts PowerShell de operación integrada. Ver `management-web/README.md`.
  Los textos siguen en francés; la traducción al español está pendiente.
- **`starloco/`** — copia de referencia del servidor StarLoco 1.39 (todo Kotlin,
  historia completa en el repo `dofus-kotlin`, congelado en GitHub). Sirve como
  base canónica de código Kotlin ya probado: cuando una feature de Demonis
  necesite reescribirse en Kotlin idiomático, se mira primero cómo lo resuelve
  StarLoco aquí. No forma parte del build de Gradle.

## Layout

```
game/            — game server Demonis (:5555, protocolo 1.43.7)
login/           — login server Demonis (:1135, :6667)
gateway/         — pasarela WebSocket para el navegador (:8090, sprint 35)
telemetry/       — biblioteca de métricas Prometheus y logs JSON (sprint 41)
logs/            — logs JSON de login, game y pasarela en Docker (no versionado)
tools/telemetria/— resumen de los logs para depurar (node tools/telemetria/resumen.mjs)
management-web/  — panel de administración (TypeScript, :8080)
tools/smoke/     — smoke tests headless (Python, sin dependencias)
tools/backup/    — copia de seguridad y restauración de MariaDB (sprint 43)
docs/vps.md      — publicar en una VPS detrás de Cloudflare (sprint 43)
starloco/        — referencia StarLoco 1.39 Kotlin (excluida del build)
docker-compose.yml — MariaDB (:3307); los dumps viven fuera del repo
```

## Docker (recomendado)

Todo desde esta carpeta (`cd server`). Necesita Docker con Compose v2 y los dumps en
`../Demonis/00-kit/db-1.43.7/` (fuera de git).

```bash
printf 'DEMONIS_UID=%s\nDEMONIS_GID=%s\n' "$(id -u)" "$(id -g)" > .env   # una vez
docker compose up -d --build       # mariadb (importa los dumps la primera vez) + login + game
docker compose ps                  # los tres "healthy"
docker compose logs -f game        # "Server is ready ! Waiting for connection.."
tools/smoke/run_all_demonis.sh     # smokes: ===> pass=N skip=M fail=0
```

Qué hace:

- `mariadb` (`demonis-mariadb`, `127.0.0.1:3307`, usuario `demonis`/`demonis`, root `demonis`).
  Con el volumen vacío importa los tres dumps y aplica `docker/db-init/` (columnas Prestige,
  `inventory_shortcuts`, contraseñas en claro, cuentas `sl1..sl8` y `dctest1..8`, Mully y Ougi
  en el mapa 4). Para reimportar: `docker compose down -v && docker compose up -d`.
  Una base importada de los dumps 1.8.102 se pone al día con `docker/migrate-1.14.8.sh` (con
  el game parado): reemplaza los 850 mapas que corrige la 1.14.8, sin tocar personajes ni cuentas.
- `login` (`demonis-login`) y `game` (`demonis-game`) van en red de host: `127.0.0.1:1135`
  y `:6667` el login, `:15555` el game. Es el puerto que el login anuncia al cliente, así que
  tiene que ser el mismo dentro y fuera. Montan `login/` y `game/` en `/app`: ahí se crea
  `config.properties` desde `docker/*.config.properties` la primera vez (editable, se conserva),
  y ahí escriben `Logs/` y `management-control/`, igual que con `./gradlew :game:runGame`.
- Para un cliente en otra máquina de la LAN, pon `DEMONIS_SERVER_HOST=<IP de este PC>` en
  `.env` antes del primer arranque (o edita `server.host` en `game/config.properties`).
- Las imágenes se construyen con `docker/Dockerfile` (Gradle `installDist`, JDK 21). Tras
  cambiar código: `docker compose up -d --build game`.

El cliente (`../client`) usa estos mismos contenedores: `pnpm bot setup` aplica sus cuentas
por `docker exec demonis-mariadb` y reinicia `demonis-game` cuando hace falta.

## Pasarela WebSocket (navegador)

`gateway` (`demonis-gateway`) sale con `docker compose up -d` y escucha en `ws://127.0.0.1:8090`:
`/login` va al login y `/game` al game, un mensaje de texto por paquete. Conecta al servidor desde
`127.0.0.2` y su primer envío es una cabecera PROXY v1 con la IP del navegador, que el login y el
game solo aceptan desde las IP de `DEMONIS_PROXY_TRUSTED` (por defecto `127.0.0.2`). Así el antiflood, los baneos por IP y la multicuenta ven la IP real. Los clientes
TCP directos (escritorio, bot, smokes) siguen entrando por `127.0.0.1` sin cambios.

```bash
./gradlew :gateway:runGateway         # sin Docker (variables GATEWAY_*: ver gateway/src/gateway/GatewayConfig.kt)
./gradlew :gateway:integrationTest    # login y entrada al game por WebSocket contra el Docker
docker compose --profile tls up -d caddy   # TLS para pippop.shop (wss://) y estáticos; otro dominio con PIPPOP_DOMAIN
# El Caddy sirve el cliente web (client/apps/web/dist, PIPPOP_WEB_DIR) y sus recursos
# (client/assets-web de `pnpm pipeline web-publish`, PIPPOP_ASSETS_DIR); ver client/docs/assets-web.md.
```

Diseño, límites y códigos de cierre: `../client/docs/adr/0002-pasarela-websocket.md`.

Multicuenta: el game admite como mucho 3 cuentas conectadas a la vez por IP real, contando las de
Héroes (`options.maxAccountsPerIp` en `game/config.properties`, 0 sin límite; las IP de loopback no
cuentan). La cuarta recibe `ATEi` al presentar el ticket.

Sin agresiones (sprint 40): los grupos de monstruos no lanzan combate por distancia
(`options.monsterAggro`) y el game rechaza `GA906` con un mensaje `cs` («Las agresiones entre
jugadores están desactivadas. El PvP se juega en el Kolizeum.», `options.playerAggression`). Las dos
vienen apagadas; prismas y percepteurs se siguen atacando. Con la agresión entre jugadores apagada,
bajar las alas no cuesta honor. Sustituye a la antigua `monster.aggression.enabled`.

## Cuentas, contraseñas y copias (sprint 43)

- `demonis_login.accounts.pass` guarda un hash bcrypt (`$2...`, 60 caracteres). Una fila en claro
  (cuentas antiguas, `docker/db-init/30-test-accounts.sql` o el panel PHP de upstream) se acepta una
  vez y se reescribe como hash al entrar bien. Tras 5 contraseñas malas en 15 minutos, la cuenta o la
  IP real quedan bloqueadas 15 minutos (`login.bruteforce.*` en `login/config.properties`). Las IP de
  loopback no se bloquean (smokes, bot), las cuentas sí.
- `POST http://127.0.0.1:9105/register` (login, `register.*`) da de alta cuentas desde la web:
  ```bash
  curl -s -X POST http://127.0.0.1:9105/register -d '{"account":"ana","password":"Secreta123","pseudo":"Anita"}'
  ```
  Caddy lo publica en `/register`. Códigos y límites en `docs/vps.md`.
- `tools/backup/backup.sh` y `restore.sh`: volcado comprimido con rotación y restauración en bases con
  prefijo (`./tools/backup/restore.sh COPIA.sql.gz --prefix tmp_ --verify`).

## Telemetría y logs (sprint 41)

Login, game y pasarela escriben una línea JSON por evento en `logs/` (14 días) y exponen `/metrics`
en `127.0.0.1:9102`, `:9101` y `:9103`. La pasarela recibe en `POST /report` los errores y problemas
de juego del cliente web (`logs/client-*.jsonl`). Prometheus y Grafana, con los tableros «salud» y
«juego» y alertas a Discord (`DISCORD_WEBHOOK_URL`):

```bash
docker compose --profile telemetria up -d prometheus grafana   # http://127.0.0.1:3000
node tools/telemetria/resumen.mjs --horas 2                      # errores agrupados, oficios, cliente
```

Qué se recoge y para qué: `../docs/telemetria.md`.

## Sin Docker

```bash
./gradlew build                 # java+kotlin joint, Java 21 toolchain
docker compose up -d mariadb
cp docker/login.config.properties login/config.properties   # o el .example
cp docker/game.config.properties game/config.properties     # y sustituye __SERVER_HOST__
./gradlew :login:runLogin
./gradlew :game:runGame
```

## Calidad

```bash
./gradlew build            # compila game y login y ejecuta los tests unitarios (game/test, login/test)
./gradlew detekt           # análisis estático; falla con cualquier incidencia nueva respecto a la línea base
./gradlew detektBaseline   # regenera <módulo>/detekt-baseline.xml (solo al cerrar un sprint que reduce incidencias)
tools/unsafe-calls-ratchet.sh            # cuenta los `!!` por módulo y falla si superan config/unsafe-calls.budget
tools/unsafe-calls-ratchet.sh --update   # baja el presupuesto tras quitar `!!` (S03)
./gradlew ktlintCheck      # estilo; solo informa hasta S05
```

Los tests usan como oráculo los mapas del cliente (`../client/fixtures/maps/*.json`) y los
vectores del oráculo Python de `tools/smoke/dofus_proto.py`. Sin el cliente al lado, el test de
mapas se salta con un aviso. CI: `.github/workflows/server-check.yml` (sin smokes: no hay dumps).

