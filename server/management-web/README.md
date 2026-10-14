# Demonis Admin — `management-web/`

Port a TypeScript (Node 24+, Express 5) del panel de administración PHP que vivía
en `Demonis/04-Management/Web/public/` y de la lógica de los scripts PowerShell
que ese panel invocaba. Es la pieza que faltaba para que todo Demonis menos el
cliente esté en este repo. Conversión **mecánica y fiel**: mismas rutas lógicas,
mismos JSON, mismos mensajes (en francés, como el original). La traducción al
español queda para una pasada posterior, igual que se hizo con el servidor.

## Qué hace

- **Dashboard** (`/`): estado de MariaDB/Login/Exchange/Game, arranque,
  guardado del mundo, backup SQL, parada y reinicio limpios, contador y limpieza
  de ofertas HDV del bot, consulta y vaciado de logs.
- **Cuentas** (`/accounts`): CRUD de `demonis_login.accounts` sin mostrar contraseñas.
- **Parámetros** (`/settings`): edición validada de `login/config.properties` y
  `game/config.properties` con backup previo, reglas y exclusiones Smart Loot
  (publica `game/smart-loot-runtime.tsv`).
- **Doble clase** (`/dualclass`): asignación controlada de `players.secondary_class`.
- **Bestiario** (`/bestiary`): codex de monstruos, drops nativos + Smart Loot,
  grados, geografía; iconos de objetos extraídos de los SWF del cliente si
  `DEMONIS_CLIENT_DIR` apunta a un cliente Retro.
- Documentación, changelog y portal estáticos (`/docs/`, `/changelog/`, `/portal/`).

## Correspondencia PHP → TS

| PHP original                                                                                                        | Ahora                                          |
| ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `bootstrap.php`                                                                                                     | `src/http.ts`, `src/server.ts`                 |
| `demonis-data.php`                                                                                                  | `src/db.ts`                                    |
| `api.php`                                                                                                           | `GET/POST /api/server`                         |
| `api-accounts.php`                                                                                                  | `/api/accounts`                                |
| `api-settings.php`                                                                                                  | `/api/settings`                                |
| `api-loot.php`                                                                                                      | `/api/loot`                                    |
| `api-bestiary.php`                                                                                                  | `/api/bestiary`                                |
| `api-dualclass.php`                                                                                                 | `/api/dualclass`                               |
| `api-item-icon.php`                                                                                                 | `/api/item-icon`                               |
| `bestiary-smartloot.php`                                                                                            | `src/bestiary-smartloot.ts`                    |
| `bestiary-geography.php`                                                                                            | `src/bestiary-geography.ts`                    |
| `index/accounts/settings/dualclass/bestiary.php`                                                                    | `views/*.html` (CSRF inyectado)                |
| `Demonis-Common.ps1`, `Status/Start/Stop/Restart/Save/Backup-Demonis.ps1`, `Get-HdvBotStatus`, `Clear-HdvBotOffers` | `src/ops.ts`, `src/control.ts`, `src/ports.ts` |

Las acciones siguen pasando por `?action=` exactamente como en PHP, por lo que
los JS de `public/assets/` son los originales con las URLs reescritas.

## Canal de control

El panel no abre puertos nuevos: habla con el Game y el Login a través de los
ficheros `game/management-control/*.request|done|error` y
`login/management-control/stop.request`, el mismo contrato que implementan
`kernel/ManagementControl.kt` y `org.starloco.locos.kernel.ManagementControl`.
Nunca se fuerza un `kill`: si el Game no confirma, la acción falla y lo dice.

## Uso

```bash
cd management-web
npm install
npm run dev        # node --watch src/server.ts (type stripping nativo)
# o
npm run build && npm start
```

Por defecto escucha en `http://127.0.0.1:8080/` y solo acepta `localhost` y
`192.168.1.0/24` (equivalente a `.htaccess` + `demonis_client_allowed`).

Calidad: `npm run check` (= typecheck + eslint + prettier).

## Variables de entorno

| Variable                                                                                   | Por defecto                             | Uso                                                                                 |
| ------------------------------------------------------------------------------------------ | --------------------------------------- | ----------------------------------------------------------------------------------- |
| `DEMONIS_ROOT`                                                                             | raíz del repo                           | Carpeta con `game/` y `login/`                                                      |
| `DEMONIS_CLIENT_DIR`                                                                       | _(vacío)_                               | Cliente Retro para iconos de objetos                                                |
| `DEMONIS_ADMIN_HOST` / `_PORT`                                                             | `127.0.0.1` / `8080`                    | Escucha HTTP                                                                        |
| `DEMONIS_ADMIN_ALLOW`                                                                      | `192.168.1.0/24`                        | CIDR permitidos (coma) además de localhost                                          |
| `DEMONIS_MARIADB_PORT`, `DEMONIS_LOGIN_PORT`, `DEMONIS_EXCHANGE_PORT`, `DEMONIS_GAME_PORT` | `3307`, `1135`, `6667`, `5555`          | Puertos vigilados                                                                   |
| `DEMONIS_LOGIN_START_CMD`                                                                  | `./gradlew :login:runLogin -q`          | Arranque Login (sh -c, cwd raíz)                                                    |
| `DEMONIS_GAME_START_CMD`                                                                   | `./gradlew :game:runGame -q`            | Arranque Game                                                                       |
| `DEMONIS_MARIADB_START_CMD`                                                                | `docker compose up -d mariadb`          | Solo fuera de modo Web                                                              |
| `DEMONIS_DUMP_EXE`                                                                         | autodetección                           | `mariadb-dump`/`mysqldump`; si no hay, `docker exec` en `DEMONIS_MARIADB_CONTAINER` |
| `DEMONIS_DOCKER_CMD`                                                                       | autodetección                           | `docker` si el socket es accesible, si no `sudo -n docker`                          |
| `DEMONIS_MARIADB_CONTAINER`                                                                | `demonis-mariadb`                       | Contenedor del compose                                                              |
| `DEMONIS_PUBLIC_IP`, `DEMONIS_LAN_IP`, `DEMONIS_GATEWAY`                                   | `127.0.0.1`, `127.0.0.1`, `192.168.1.1` | Informativo en el dashboard                                                         |
| `DEMONIS_BACKUP_RETENTION_DAYS`                                                            | `30`                                    | Retención de ZIPs                                                                   |

Las credenciales SQL se leen de `game/config.properties`
(`database.login.*`, `database.game.*`, `database.site.*`), igual que en PHP.

## Directorios de trabajo (ignorados por git)

`Logs/` (consola de Login/Game lanzados desde el panel), `Runtime/` (pids,
caché de iconos), `Backups/` (ZIP `Demonis-Backup-YYYYMMDD-HHMMSS.zip`),
`ConfigBackups/` (copia previa a cada edición de `config.properties`).

## Diferencias respecto al original (Windows/WAMP)

- No hay Apache ni PowerShell: todo se ejecuta dentro del proceso Node.
- Estado de servicios: por puerto en escucha (`ss`), no por servicio Windows.
- Arranque: comandos configurables (Gradle por defecto) en lugar de `java -cp build\classes`.
- Dumps: `mariadb-dump` local o dentro del contenedor Docker, contraseña por `MYSQL_PWD` en lugar de `--defaults-extra-file`.
- Una sola operación larga a la vez (409 si otra está en curso).
- Los logs del Login ya no se reconvierten desde CP850: en Linux son UTF-8.
- El panel sigue en francés; los mensajes de `ManagementControl.kt` que reenvía ya están en español.
