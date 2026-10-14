# Sprint S00: entorno Docker completo del servidor Kotlin

| Campo              | Valor                                                                                                     |
| ------------------ | --------------------------------------------------------------------------------------------------------- |
| Ejecutor principal | SONNET: hay que probarlo en esta máquina Linux con Docker real, iterar sobre errores de arranque y validar contra el cliente; no es una spec cerrada |
| Revisión           | OPUS al cerrar: comprueba que el cliente entra al mundo (T5) y que no se ha tocado nada de protocolo      |
| Depende de         | Nada. Es el primer sprint del servidor                                                                    |
| Carril             | S                                                                                                         |
| Desbloquea         | Cliente sprints 01 a 04 y 11 a 13 (todos `PARCIAL` por falta de servidor en Docker)                       |

## Objetivo

Al terminar, `cd server && docker compose up -d` levanta MariaDB con los tres
dumps importados y las migraciones aplicadas, el login y el game del servidor
Kotlin, con las cuentas de test de los smokes y del cliente creadas. Se
comprueba con `tools/smoke/run_all_demonis.sh` (`fail=0`) y con
`cd client && pnpm bot setup && pnpm test:e2e` (los e2e de los sprints 03 y 04
del cliente pasan). Las instrucciones `cd ../Demonis && docker compose ...` del
cliente apuntan ya a `server/`.

## Contexto mínimo

### Cómo arranca el servidor hoy

- Game: `./gradlew :game:runGame`, clase `kernel.Main` (`game/build.gradle`),
  `workingDir = projectDir`, heap 3 GB. Lee `config.properties` del directorio
  de trabajo (`game/src/kernel/Config.kt:283`). `GameplayOptions.kt:30-34` lee
  el mismo fichero y, si no existe, cae en una ruta de Windows incrustada; en
  Docker el fichero debe existir siempre.
- Login: `./gradlew :login:runLogin`, clase `org.starloco.locos.kernel.Main`.
  Mismo esquema de `config.properties` (formato `clave valor`, sin `=`; ver
  `login/config.properties.example`). Ojo: ese ejemplo tiene BOM y un guion
  mal codificado en la primera línea; el fichero que se genere para Docker va
  en UTF-8 sin BOM.
- Puertos: login `1135` (cliente) y `6667` (exchange login↔game), game `5555`,
  MariaDB `3307` en el host. `README.demonis.md` habla de `5557` en dev para
  no chocar con otro proceso; en Docker no hace falta.
- `mode.linux` existe en `game/config.properties.example`; `Config.kt:164` lo
  lee. Comprobar en el Java original (`Demonis/02-game/src/kernel/Config.java`)
  qué cambia y ponerlo a `true` en el contenedor.
- Dependencias de runtime: JDK 21 (toolchain Gradle), MariaDB. Las imágenes
  `amazoncorretto:21-alpine` y `mariadb:10.11` (la del compose actual) valen.

### Datos

- Dumps en `../../Demonis/00-kit/db-1.43.7/`: `demonis_login.sql` (31 MB),
  `demonis_game.sql` (249 MB), `demonis_web.sql` (124 KB). Fuera de git; el
  script de importación falla con un mensaje claro si no están.
- Migraciones, versionadas en `../../Demonis/02-game/sql/`:
  `Prestige-1.8.58.sql` añade tres columnas a `demonis_login.players`; solo se
  aplica si la columna `prestige` no existe (comprobar en
  `information_schema.columns`, no rejugar el `ALTER`). `add_inventory_shortcuts.sql`:
  misma regla, leer el fichero para saber qué columna comprobar.
- `../../Demonis/01-login/sql/migration_clear_passwords.sql`: el login ya no
  hashea; las contraseñas van en claro. Pone `admin1`/`admin`. Aplicar.
- Cuentas de los smokes: `sl1`/`sl1` está en el dump, personajes `Mully`
  (id 30) y `Ougi` (id 36). `run_all_demonis.sh` espera a Mully en mapa 4
  celda 281 y a Ougi en mapa 4 celda 282 antes de arrancar el game (los
  jugadores se cachean en memoria; un `UPDATE` solo cuenta tras reinicio).
- Cuentas del cliente: `dctest1`..`dctest8`, contraseña `dctest`, personajes
  `Dcuno`..`Dcocho` (`../../client/docs/TESTING.md:37-41`). El SQL idempotente
  de cuentas está en `../../client/tools/bot/sql/test-accounts.sql`, pero los
  personajes se crearon en el Docker de Windows y casi seguro **no están en el
  dump**: comprobar con `SELECT name FROM demonis_login.players WHERE name LIKE 'Dc%'`
  y, si faltan, crearlos (por SQL copiando la fila de Mully con otro nombre y
  cuenta, o con el bot del cliente si tiene creación de personaje).

### La trampa del puerto anunciado

El login responde al cliente con `AYK<host>:<puerto>` tomado de
`server.host`/`server.port` del game (confirmar en
`Demonis/02-game/src/kernel/Config.java` y en el handler `AX` del login). El
cliente se conecta a lo que diga ese paquete, no al puerto que publique
Docker. Por tanto el puerto del game **tiene que ser el mismo dentro y fuera
del contenedor** y `server.host` tiene que ser `127.0.0.1` para el cliente del
host. El cliente espera el game en `15555` (`../../client/AGENTS.md:76` y diez
ficheros más en `client/tools/`); los smokes leen el puerto del `AYK` y les da
igual. Decisión provisional: game en `15555` dentro y fuera, login en `1135`.

### Referencia que ya funciona

`starloco/docker/` tiene `Dockerfile`, `init-game.sh`, `init_db.sh` y configs
embebidas para el servidor StarLoco en Docker, y `starloco/compose-test.yml`
el compose con healthcheck de MariaDB y `depends_on: condition: service_healthy`.
Es el mismo esquema que hay que reproducir para Demonis (sin Redis). StarLoco
empaqueta un jar; aquí no hay tarea `jar` con manifest: o se añade al
`build.gradle` (plugin `application` o `shadow`) o la imagen ejecuta
`./gradlew :game:runGame` dentro (más lenta en arranque, cero cambios en el
build). Elegir la primera si el jar se construye en menos de una tarea.

## Entregables

| Ruta                                           | Qué es                                                                 |
| ---------------------------------------------- | ---------------------------------------------------------------------- |
| `server/docker-compose.yml`                    | mariadb + login + game, healthchecks, `depends_on`, red propia `demonis` |
| `server/docker/Dockerfile`                     | Multi-stage: build Gradle con JDK 21, runtime `amazoncorretto:21-alpine`; un target por servicio |
| `server/docker/login.config.properties`        | Config del login para Docker (hosts por nombre de servicio)            |
| `server/docker/game.config.properties`         | Config del game para Docker, `mode.linux=true`, `server.port=15555`    |
| `server/docker/db-init/10-import-dumps.sh`     | Importa los tres dumps desde `DEMONIS_DUMPS_DIR` (por defecto `../Demonis/00-kit/db-1.43.7`); falla claro si faltan |
| `server/docker/db-init/20-migrations.sql`      | Prestige, shortcuts y contraseñas en claro, cada una condicionada       |
| `server/docker/db-init/30-test-accounts.sql`   | `sl1` posicionado, `dctest1..8` con sus personajes                     |
| `server/tools/smoke/run_all_demonis.sh`        | Acepta `DLOGIN_HOST`/`DLOGIN_PORT`, reposiciona por `docker exec` y reinicia solo el game |
| `server/README.md`                             | Sección "Docker" con los tres comandos y cómo reimportar               |
| `client/AGENTS.md`, `client/docs/TESTING.md`, `client/tools/bot/README.md`, `client/tools/bot/e2e/global-setup.ts`, `client/tools/bot/test/globalSetup.test.ts`, `client/tools/pipeline/src/verify/map-parity.ts` | `cd ../Demonis && docker compose` pasa a `cd ../server && docker compose` |
| `server/sprints/reports/sprint-S00.md`         | Informe                                                                |

## Tareas

### T1: imagen y arranque del login y del game (SONNET)

- **Lectura:** `starloco/docker/Dockerfile`, `starloco/docker/init-game.sh`,
  `game/build.gradle`, `login/build.gradle`, `game/src/kernel/Config.kt:270-300`.
- **Pasos:**
  1. Añadir al `build.gradle` de `game` y `login` una tarea que produzca un jar
     ejecutable con dependencias (`application` + `installDist`, o `shadowJar`).
     No tocar `sourceSets` ni versiones de dependencias.
  2. `docker/Dockerfile` multi-stage con targets `login` y `game`. El stage de
     build cachea `~/.gradle`. El runtime copia solo la distribución.
  3. Entrypoint que copia la config embebida a `/app/config.properties` si no
     hay volumen montado, y arranca.
  4. `docker compose build` termina sin error y `docker compose run --rm game
     java -version` imprime 21.
- **Checks nombrados:** `docker compose build` exit 0.
- **Test primero:** no.

### T2: MariaDB con dumps, migraciones y cuentas (SONNET)

- **Lectura:** `docker-compose.yml` actual (cabecera con los comandos de
  importación manual), `../../Demonis/02-game/sql/*.sql`,
  `../../Demonis/01-login/sql/migration_clear_passwords.sql`,
  `../../client/tools/bot/sql/test-accounts.sql`, `tools/smoke/run_all_demonis.sh:1-15`.
- **Pasos:**
  1. Montar `docker/db-init/` en `/docker-entrypoint-initdb.d/` y los dumps
     como volumen de solo lectura desde `DEMONIS_DUMPS_DIR`.
  2. `10-import-dumps.sh`: crea las tres bases con `utf8mb4`, importa los
     dumps, `max_allowed_packet=256M` (ya está en el compose).
  3. `20-migrations.sql`: cada `ALTER` dentro de un bloque que consulta
     `information_schema.columns` primero. Nunca re-ejecutar sobre columnas
     existentes.
  4. `30-test-accounts.sql`: cuentas y personajes de test, `sl1` en mapa 4
     celdas 281/282.
  5. Healthcheck de MariaDB como en `starloco/compose-test.yml`.
- **Checks nombrados:** `docker compose up -d mariadb` y después
  `docker exec demonis-mariadb mariadb -udemonis -pdemonis -e "SELECT COUNT(*) FROM demonis_login.accounts; SELECT prestige FROM demonis_login.players LIMIT 1; SELECT name FROM demonis_login.players WHERE name LIKE 'Dc%'"`
  devuelve cuentas, la columna existe y hay ocho personajes `Dc*`.
- **Test primero:** no.

### T3: compose completo y smokes verdes (SONNET)

- **Lectura:** `tools/smoke/README.md`, `tools/smoke/run_all_demonis.sh`,
  `tools/smoke/demonis_smoke.py:1-30`.
- **Pasos:**
  1. `docker-compose.yml` con los tres servicios, `depends_on` con
     `service_healthy` para MariaDB y un healthcheck de login (socket abierto
     en 1135) para el game.
  2. `run_all_demonis.sh`: reposicionar Mully y Ougi vía `docker exec` en
     MariaDB, `docker compose restart game`, esperar al puerto, correr los
     smokes desde el host con `python3` (sin dependencias) contra `127.0.0.1:1135`.
  3. Iterar hasta `fail=0`. Los `SKIP` posicionales se documentan uno a uno
     en el informe con el motivo.
- **Checks nombrados:** `./tools/smoke/run_all_demonis.sh` termina con
  `===> pass=N skip=M fail=0` y `N >= 15`.
- **Test primero:** no.

### T4: documentación y rutas del cliente (HAIKU, edición mecánica)

- **Lectura:** lista de ficheros de la tabla de entregables.
- **Pasos:** sustituir `cd ../Demonis && docker compose` por
  `cd ../server && docker compose` en los ficheros listados (y en los sprints
  `client/sprints/sprint-0[1-4]*.md`, `sprint-11*.md`, solo en las líneas de
  comandos). Añadir la sección "Docker" a `server/README.md`. Añadir en
  `../../README.md` (raíz) el arranque con Docker y quitar el cabo suelto
  del docker compose inexistente.
- **Checks nombrados:** `grep -rn 'cd ../Demonis && docker' client server` sin
  resultados.
- **Test primero:** no.

### T5: el cliente entra al mundo (SONNET, revisa OPUS)

- **Lectura:** `../../client/docs/TESTING.md`, `../../client/tools/bot/README.md`,
  `../../client/sprints/reports/sprint-04.md` (sección "Pendiente").
- **Pasos:**
  1. `cd client && pnpm bot setup` contra el Docker nuevo.
  2. `pnpm test:e2e -- sprint03` y `pnpm test:e2e -- sprint04`.
  3. Lo que falle por el servidor Kotlin (y no por el cliente) va al informe
     con el paquete exacto y la línea del Java original que hace lo contrario:
     eso es la primera entrada de la auditoría S02. No se arregla en este
     sprint salvo que sea un error de configuración.
- **Checks nombrados:** los dos e2e en verde, o cada fallo documentado con
  paquete y `archivo:línea`.
- **Test primero:** no.

## Tests obligatorios

| Test                              | Fichero                               | Qué comprueba                                  |
| --------------------------------- | ------------------------------------- | ---------------------------------------------- |
| Smoke suite Demonis               | `tools/smoke/run_all_demonis.sh`      | Login, mapa, chat, movimiento, NPC, combate, HDV, héroes contra el Docker |
| e2e sprint 03 y 04 del cliente    | `client/tools/bot/e2e/sprint03-login.e2e.ts`, `sprint04-enter.e2e.ts` | El cliente nuevo entra al mundo con dos cuentas |

## Criterios de aceptación

```bash
cd server
docker compose up -d --build
docker compose ps                      # mariadb, login, game: healthy / running
./tools/smoke/run_all_demonis.sh       # ===> pass=N skip=M fail=0
cd ../client
pnpm bot setup
pnpm test:e2e -- sprint03              # verde
pnpm test:e2e -- sprint04              # verde
grep -rn 'cd ../Demonis && docker' . ../server   # sin resultados
```

## Fuera de alcance

- `management-web` en Docker (S06). Sigue arrancando con `npm run dev` en el
  host, apuntando a `127.0.0.1:3307`.
- Corregir bugs del servidor que aparezcan en los smokes o en los e2e: se
  documentan para S02. Excepción: errores de configuración o de entorno.
- CI en GitHub Actions para el servidor (S01): el runner no tiene los dumps.
- Imágenes publicadas en un registry.

## Trampas conocidas

- El puerto anunciado en `AYK` (ver contexto): si el cliente se queda sin `HG`
  tras el login, es esto.
- `run_all_demonis.sh` hoy hace `cd "$(dirname "$0")"` y llama a `python3`
  directo: en esta máquina hay `python3` pero el cliente manda `uv run` para
  sus scripts; los smokes del servidor no tienen dependencias, `python3` vale.
- El dump de game pesa 249 MB: la primera importación tarda minutos. El
  healthcheck de MariaDB debe tener `start_period` largo (120 s o más) o el
  login arranca antes de tiempo.
- Los jugadores se cachean en memoria en el game: cualquier `UPDATE` de
  posición o grupo requiere reiniciar el contenedor `game`, no solo MariaDB.
- `login/config.properties.example` usa `clave valor` con espacio, no `=`.
  Copiar el formato tal cual.

## Preguntas abiertas

| #   | Pregunta                                                                 | Impacto | Opción provisional                              |
| --- | ------------------------------------------------------------------------ | ------- | ----------------------------------------------- |
| 1   | Puerto del game: `5555` (config original) o `15555` (lo que espera el cliente) | alto | `15555` dentro y fuera; el cliente no se toca   |
| 2   | ¿Los personajes `Dcuno..Dcocho` existen en el dump?                      | medio   | Comprobar en T2; si no, crearlos por SQL        |
| 3   | ¿Jar con `installDist` o Gradle dentro de la imagen?                     | bajo    | `installDist`; si el build dentro de Docker tarda más de 10 min, Gradle en el host y `COPY build/install` |
| 4   | ¿Qué hace `mode.linux` exactamente?                                      | bajo    | Leer `Config.java` original; `true` en Docker   |
