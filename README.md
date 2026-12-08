# kotlin-demonis

Servidor y cliente web para **Dofus Retro 1.43.7**, basados en
[Demonis](#origen) y reescritos con una pila moderna: el servidor Java pasa a
Kotlin y el cliente Flash pasa a TypeScript con PixiJS, jugable desde el
navegador sin plugins.

> **Aviso.** Proyecto de aficionados, sin relación con Ankama. Dofus y Dofus
> Retro son marcas de Ankama Games. Este repositorio no incluye el cliente del
> juego ni sus gráficos, sonidos o SWF, ni la distribución de Demonis: para
> jugar o desarrollar hace falta una copia propia (ver
> [Qué no está en el repositorio](#qué-no-está-en-el-repositorio)).

## Qué hay

- **Servidor** (`server/`): login y game de Demonis portados de Java a Kotlin
  (JVM 21, Gradle), con el contenido de Demonis 1.14.8: modo Héroes, clases
  modernas, doble clase, Frigost, dimensiones, mercadillo y forjamagia
  ampliados, compañeros, logros y Gladiatrool.
- **Pasarela WebSocket** (`server/gateway/`): permite que el navegador hable el
  protocolo de Dofus Retro.
- **Cliente web** (`client/`): reproducción del cliente Flash en TypeScript y
  PixiJS, con interfaz en español, versión para móvil y modo de bajo consumo
  para equipos modestos.
- **Extras**: registro web con bcrypt y protección contra fuerza bruta, sin
  agresiones, Kolizeum contra fantasmas y liga mensual, telemetría con
  Prometheus y Grafana, copias de seguridad de MariaDB.
- **Panel de administración**: el panel PHP de Demonis, servido desde Docker y
  traducido al español (`server/panel/`).

## Qué no está en el repositorio

Lo que no es código propio se queda fuera de git y hay que copiarlo a mano en
la raíz del clon, en `Demonis/`. Sale de la distribución
`Demonis-Client-Serveur-Studio-1.14.8-2026-10-23.zip`:

| Ruta local | Para qué |
| --- | --- |
| `Demonis/00-kit/db-1.43.7/` | Dumps de MariaDB que importa el Docker del servidor la primera vez |
| `Demonis/03-retro/` | Cliente Flash con los SWF: el pipeline extrae de ahí gráficos, sonidos y textos |
| `Demonis/01-login/src`, `Demonis/02-game/src` | Java original, citado por `archivo:línea` en la documentación y usado por las auditorías del port |
| `Demonis/04-Management/` | Panel PHP que monta el Docker del servidor |

El editor de mapas (Demonis Studio) y las herramientas de Windows de la
distribución no hacen falta.

Tampoco se versionan las imágenes (capturas, snapshots de los tests visuales,
fixtures del Flash), porque reproducen arte de Ankama. Los tests visuales se
regeneran en local con `--update-snapshots` una vez generados los assets.

## Puesta en marcha

Requisitos: Docker con Compose v2, Java 21, Node 24 y pnpm 10.

```bash
# 1. Servidor: MariaDB, login (:1135), game (:15555), pasarela, panel y telemetría
cd server
printf 'DEMONIS_UID=%s\nDEMONIS_GID=%s\n' "$(id -u)" "$(id -g)" > .env
docker compose up -d --build
tools/smoke/run_all_demonis.sh          # smoke tests contra el servidor

# 2. Assets del cliente, a partir de los SWF de Demonis/03-retro
cd ../client
pnpm install
pnpm pipeline all                        # genera client/assets-out/

# 3. Cliente web
pnpm dev                                 # http://127.0.0.1:5174
```

Más detalles en [`server/README.md`](server/README.md) y
[`client/docs/`](client/docs/).

## Estructura

```
server/
  game/, login/   Servidor Demonis en Kotlin
  gateway/        Pasarela WebSocket para el navegador
  telemetry/      Métricas Prometheus y logs JSON
  panel/          Docker y traducción del panel PHP de administración
  management-web/ Port del panel a TypeScript (congelado)
  starloco/       StarLoco 1.39 en Kotlin, solo como referencia (fuera del build)
  tools/          Smoke tests, auditorías del port y copias de seguridad
client/
  apps/web/       Aplicación web
  packages/       Protocolo, lógica del juego, mundo, interfaz y efectos
  tools/          Pipeline de assets, bot de pruebas y herramientas de captura
docs/             Hoja de ruta, telemetría, liga y notas de Demonis 1.14.8
```

## Comprobaciones

```bash
cd server && ./gradlew build detekt     # build, tests y análisis estático del servidor
cd client && pnpm check                 # lint, tipos y tests del cliente
```

Las dos pasan en un clon limpio, sin `Demonis/` ni assets: los tests que
necesitan esos ficheros se saltan solos.

## Origen

Demonis es un servidor privado de Dofus Retro 1.43.7 escrito en Java, con su
cliente Flash adaptado y un panel web en PHP. Este proyecto parte de su versión
1.8.60 y se ha ido sincronizando hasta la 1.14.8. La `v1.0.0` (1-nov-2026)
cerró la reproducción completa; desde entonces el trabajo se centra en jugar
desde el navegador. El plan está en [`docs/hoja-de-ruta.md`](docs/hoja-de-ruta.md).

## Licencia

El código propio de este repositorio se publica con la
[GNU Affero General Public License v3.0](LICENSE): quien monte un servidor
público con una versión modificada debe ofrecer su código.

Salvedades:

- `server/` es un port del servidor Java de Demonis y `server/starloco/` es una
  reescritura en Kotlin de
  [StarLoco-Game](https://github.com/StarLoco/StarLoco-Game). Los derechos de
  esas partes de origen siguen siendo de sus autores y la AGPL solo cubre lo
  añadido aquí.
- Los datos del juego que aparecen en fixtures, tablas de traducción y
  catálogos (textos, mapas, hechizos) son de Ankama y no quedan cubiertos por
  la licencia.
