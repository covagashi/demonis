# Informe sprint S00: entorno Docker completo del servidor Kotlin

Estado: **HECHO** (14-oct-2026). Ejecutor: Claude Fable 5.1 (sesión única, sin Devin).

## Qué existe ahora

`cd server && docker compose up -d --build` levanta tres contenedores en red de host:

| Contenedor        | Imagen                      | Puerto            | Qué hace                                                        |
| ----------------- | --------------------------- | ----------------- | --------------------------------------------------------------- |
| `demonis-mariadb` | `mariadb:10.11`             | `127.0.0.1:3307`  | Importa los tres dumps la primera vez y aplica `docker/db-init/` |
| `demonis-login`   | `demonis/login:local`       | `:1135`, `:6667`  | Login Kotlin, `installDist` + JRE 21                             |
| `demonis-game`    | `demonis/game:local`        | `:15555`          | Game Kotlin, mismo esquema; monta `game/` en `/app`              |

Entregables, todos en `server/`:

- `docker-compose.yml` (reescrito), `docker/Dockerfile` (multi-stage, targets `login` y `game`),
  `docker/entrypoint.sh`, `docker/login.config.properties`, `docker/game.config.properties`,
  `.env.example`, `.dockerignore`.
- `docker/db-init/10-import-dumps.sh`, `20-migrations.sql` (Prestige, `inventory_shortcuts`,
  contraseñas en claro; todo idempotente), `30-test-accounts.sql` (`sl*` recolocados,
  `dctest1..8`, Forge sin grupo de staff).
- `build.gradle`, `game/build.gradle`, `login/build.gradle`: plugin `application`
  (`installDist`; `distZip`/`distTar` desactivados). `./gradlew :game:runGame` sigue igual.
- `tools/smoke/run_all_demonis.sh`: recoloca por `docker exec`, reinicia `demonis-game`,
  espera el puerto y corre los 20 smokes; `--no-reset` para solo correr.
- `game/src/kernel/Main.kt:59`: el mensaje de arranque vuelve a ser el original
  `Server is ready ! Waiting for connection..` (estaba traducido; el cliente lo espera literal
  en `tools/bot/src/flows/docker.ts:16`).
- `README.md` (sección Docker), `../README.md` raíz, y en `client/`: `AGENTS.md` (regla 3 y
  servidor de pruebas), `docs/TESTING.md`, `docs/backlog.md`, `tools/bot/README.md`, los mensajes
  de `tools/bot/e2e/global-setup.ts`, `tools/bot/test/globalSetup.test.ts`,
  `tools/pipeline/src/verify/map-parity.ts`, las cabeceras de los cuatro e2e y los sprints 03 y 04.
  Ya no queda ningún `cd ../Demonis && docker compose`.

## Comandos ejecutados y resultado

```
docker compose up -d mariadb        # importación de los 3 dumps: 13 s (disco rápido)
docker compose build                # ~6 min la primera vez (Gradle + Kotlin dentro de la imagen)
docker compose up -d                # login healthy en 20 s; game "Server is ready" en 55-75 s
tools/smoke/run_all_demonis.sh      # primera pasada: pass=18 skip=1 fail=1 (amigos)
python3 demonis_friend_smoke.py     # tras el fixture de Forge: PASS
cd ../client && pnpm bot setup      # OK setup: 8 personajes creados, Dcuno MJ en el game
pnpm check (cliente)                # 800 tests en verde tras los cambios de documentación
pnpm exec vitest run --project e2e tools/bot/e2e/sprint03-login.e2e.ts tools/bot/e2e/sprint04-enter.e2e.ts
                                    # 3 pasan, 6 fallan (ver "Lo que falla y de quién es")
```

La pasada final completa de smokes está al final de este informe.

## Desviaciones respecto a la spec

1. **Red de host para los tres servicios, no solo login y game.** El daemon de Docker de esta
   máquina tiene `iptables: false` e `ip-forward: false` (`/etc/docker/daemon.json`, a propósito,
   lo usan otros servicios): un puerto publicado en bridge acepta la conexión y no la entrega, y
   el builder clásico no tiene salida a Internet. MariaDB escucha en `127.0.0.1:3307` con
   `--port=3307` y las builds llevan `network: host`. No se ha tocado el daemon.
2. **Sin BuildKit.** Docker 20.10 sin `buildx`: el `Dockerfile` no usa `--mount=type=cache`. La
   capa de dependencias se cachea mientras no cambien los `build.gradle`.
3. **Compose v2 instalado como plugin de usuario** (`~/.docker/cli-plugins/docker-compose`,
   v5.6.0, checksum verificado). El `docker-compose` 1.29 del sistema no entiende el fichero.
4. **`claudio` añadido al grupo `docker`.** Hace falta abrir sesión nueva (o `sg docker -c`)
   para que el cliente pueda hacer `docker exec` y `docker restart` sin sudo.
5. **Forge (id 37) pasa a `groupe = -1`** en el fixture: en el dump es staff y el smoke de
   amigos necesita un personaje no staff. En la BD anterior Devin lo había cambiado a mano.
6. **`docker compose restart game` tras cambiar la imagen recrea el contenedor y lo reinicia dos
   veces**; para cambios de imagen usar `docker compose up -d --build game`.

## Lo que falla y de quién es

### Cliente (no bloquea S00; entra en el cierre de los sprints 03, 04 y 11 del cliente)

- **Entrada al mundo (`dctest1 enters the world` y tres tests más):** el cliente envía `GD` y
  `GI` seguidos. El servidor responde en 4 ms con el `GDM` completo (4.834 bytes), `GM`, `YAM|`,
  `GM`, `GDF`, `GDK`, `fC0`, `EW`, `GDD` (traza TRACE del game y reproducido con socket crudo en
  Python: llegan todos). El cliente solo registra el `GDM` corto y `fC0` y espera `GDK` 30 s. La
  ráfaga se pierde en el transporte o el framing del cliente (`packages/net-node`,
  `packages/protocol/src/framing.ts`) al recibir un paquete largo. Los smokes no envían `GD` y por
  eso no lo ven. Estos e2e nunca se habían ejecutado contra un servidor real (sprint 04:
  `PENDIENTE-SERVIDOR`).
- Anotado en `client/docs/backlog.md`.

### Servidor (primer punto de la auditoría S02)

- **`AlEf` no llega con contraseña incorrecta** (`wrong password ends with AlEf`, en los sprints
  03 y 04). `login/.../packet/Password.kt:14-15` hace `send("AlEf")` y `kick()`, y `kick()` es
  `ioSession.close(true)` (`LoginClient.kt:36`), que descarta las escrituras pendientes. El Java
  original hace lo mismo (`LoginClient.java:51-55`, `PacketHandler.java:137-145`) pero con MINA
  2.0.7; el Kotlin usa MINA 2.2.8. El cliente ve la conexión cerrada sin `AlEf`. Además el bot
  manda `Af` detrás de la contraseña sin esperar, y el login lo procesa en `WAIT_PASSWORD`
  (`PacketHandler.kt:71-75`) con un segundo `AlEf`+`kick`. Candidato a `closeOnFlush()`.
- `Player.getGroupe()` en Kotlin devuelve `Group` no nulo vía `World.uncheckedCast(this.groupe)`
  (`Player.kt:1043`) donde el Java devolvía `Group` anulable (`Player.java:990`). El `!= null`
  de `Account.kt:341` sigue ahí, pero la firma miente.
- `GameplayOptions.kt:34`: ruta de Windows incrustada como fallback de `config.properties`.
- El game arranca con nivel TRACE y vuelca cada paquete de cada jugador y el housekeeping de
  Hikari: cientos de líneas por segundo. Tema de S04 (logging), pero conviene saberlo al leer
  `docker compose logs`.
- Mensajes de arranque y de juego mezclan francés y español ("Bienvenue sur le serveur de la
  nostalgie", "¡Servidor listo!"): la conversión no fue literal en los literales. S02 decide
  qué textos son contrato (el cliente los compara) y cuáles no.

## Preguntas abiertas de la spec, resueltas

| # | Pregunta                               | Resolución                                                                 |
| - | -------------------------------------- | -------------------------------------------------------------------------- |
| 1 | Puerto del game                        | `15555` dentro y fuera. El login anuncia `AYK127.0.0.1:15555;<ticket>`.    |
| 2 | Personajes `Dcuno..Dcocho` en el dump  | No estaban. Los crea `pnpm bot setup` por protocolo (ids 38 a 45).         |
| 3 | Jar o Gradle dentro de la imagen       | `installDist` dentro de la imagen; 6 min la primera vez, segundos después.  |
| 4 | Qué hace `mode.linux`                  | Nada: `Config.kt:164` lo lee y ningún otro fichero lo usa (ni en el Java). |

## Pendiente

- Cerrar los sprints 03, 04 y 11 del cliente ahora que hay servidor: primero el fallo de la
  ráfaga `GD`+`GI`, después repetir `pnpm test:e2e`.
- `management-web` sigue fuera de Docker (S06). Arranca con `npm run dev` y `DEMONIS_ROOT=..`.

## Pasada final de smokes

```
$ tools/smoke/run_all_demonis.sh          (15-oct-2026, con el fixture de Forge y la imagen final)
=== reset: Mully (30) y Ougi (36) al mapa 4, reinicio de demonis-game
demonis_smoke            PASS   login+enter+chat
demonis_move_smoke       PASS   walked 281 -> 282
demonis_npc_smoke        SKIP   no npc on current map   (posicional: el mapa 4 no tiene PNJ; pasa en la 2ª pasada)
demonis_heroes_smoke     PASS   heroes api
demonis_quest_smoke      PASS   quest list + detail
demonis_friend_smoke     PASS   friend + enemy add/list/toggle/remove
demonis_misc_smoke       PASS   emote + stat boost + channel + mount toggle
demonis_exchange_smoke   PASS   p2p exchange
demonis_party_smoke      PASS   party invite/accept/locate/leave
demonis_items_smoke      PASS   item equip/unequip/shortcut/use/link
demonis_guild_smoke      PASS   guild info packets
demonis_fight_smoke      PASS   fight active (cast, move, pass)
demonis_npc_smoke        PASS   npc dialog opened + answered
demonis_zaap_smoke       PASS   zaap 7411 -> 951
demonis_basics_smoke     PASS   basics dispatch
demonis_panels_smoke     PASS   conquest + document panels
demonis_tutorial_smoke   PASS   tutorial T guards
demonis_exchange_edge    PASS   exchange edge guards
demonis_switch_smoke     PASS   character switch (HS + #S ticket -> AYK)
demonis_hdv_smoke        PASS   hdv
===> pass=19 skip=1 fail=0
```

La suite tarda unos 25 minutos (esperas internas de los smokes). Nota operativa: en esta
máquina las sesiones de Claude Code se cierran a veces y matan sus procesos hijos, incluso con
`nohup`/`setsid`; para tareas largas usar `systemd-run --user` (así se ejecutó esta pasada).

## Comprobación del 15-oct-2026

Repetido tras sustituir `Demonis/` por la 1.8.102. Sigue **HECHO**.

```
docker compose up -d --build        # los tres contenedores healthy; game "Server is ready"
tools/smoke/run_all_demonis.sh      # pass=19 skip=1 fail=0 (igual que la pasada final)
```

Esta mañana los contenedores habían dejado la máquina con carga 219 por dos bucles de CPU que
este sprint no detectó. Arreglados:

- `login/.../kernel/Console.kt`: sin stdin, `nextLine()` lanzaba NoSuchElementException en
  bucle. Ahora el hilo de consola termina al llegar al fin de fichero. Es el mismo arreglo que
  trae upstream en `Console.java` de la 1.8.102.
- `game/src/exchange/ExchangeClient.kt`: `restart()` se ejecutaba desde `sessionClosed`, dentro
  del hilo de E/S del conector que destruía, y el hilo `NioSocketConnector` se quedaba girando.
  Ahora la reconexión va en un hilo propio y nunca hay dos a la vez.

Verificación: cuatro reinicios de `demonis-login` seguidos. El game se reconecta (el smoke de
entrada pasa después) y no queda ningún hilo `NioSocketConnector`. Con los contenedores
tranquilos, game y login están por debajo del 1 % de CPU. Hay picos de un segundo cada 50 s
más o menos en dos hilos `TimerWaiter` (tareas programadas del juego, unos 30 s de CPU en
23 minutos): es carga normal, no un bucle.
