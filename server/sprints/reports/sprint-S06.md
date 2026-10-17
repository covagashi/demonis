# Informe sprint S06: panel PHP de upstream en el Docker de Linux

Estado: **HECHO** (17-oct-2026). Ejecutor: Claude (sesión única).

El panel de administración de upstream (`Demonis/04-Management/Web/public`, 1.8.102) funciona en un
contenedor `panel` del `docker-compose.yml` de `server/`:

```bash
cd server
docker compose --profile panel up -d --build panel     # http://<host>:8088/
python3 tools/smoke/panel_smoke.py --cycle             # PASS
```

`Demonis/` no se toca. La imagen copia el panel, normaliza a LF tres ficheros y les aplica tres
parches (102 líneas en `server/panel/patches/`). Los 646 MB de vídeos de la documentación no
entran en la imagen: se montan en solo lectura.

## Contrato

Todo el acoplamiento con Windows del PHP está en cuatro puntos, y los parches tocan solo esos:

| Fichero | Cambio |
| --- | --- |
| `bootstrap.php` | `demonis_run_powershell($script, $args)` despacha en Linux a `php /opt/demonis-ops/<Script>.php`, con la misma salida y el mismo código de retorno; stdin `/dev/null` en vez de `NUL`; `DEMONIS_ADMIN_ALLOW` añade una red a la lista de IP permitidas |
| `demonis-paths.php` | `demonis_wamp_root()` devuelve una carpeta del contenedor en vez de lanzar excepción sin WAMP |
| `api.php` | Rutas de logs con `/`; antes de leer un log, lo exporta del contenedor; la conversión CP850 del log del login solo en Windows |

Los 13 scripts PowerShell que llama el panel tienen su equivalente en PHP de línea de comandos
(`server/panel/ops/`). Hablan con la API de Docker por el socket (arrancar, parar, inspeccionar) y
con el game por el canal de ficheros `management-control` de upstream:

| Script | En Linux |
| --- | --- |
| `Status-Demonis` | Puertos (MariaDB 3307, Login 1135, Exchange 6667, Game 15555, panel 8088), contenedores y último backup, con el JSON del `.ps1` |
| `Start-Demonis`, `Start-Game-Demonis` | `docker start` y espera a los puertos |
| `Stop-Game-Demonis`, `Stop-Demonis` | `docker stop -t 600`: SIGTERM, el game guarda y cierra, y el contenedor queda parado |
| `Restart-*` | Parar y arrancar |
| `Save-Demonis` | `save.request` y espera a `save.done` (120 s) |
| `Get-HdvBotStatus-Demonis`, `Clear-HdvBotOffers-Demonis` | `hdv-status.request`, `hdv-clean.request` |
| `Backup-Demonis` | Guardado previo, `mariadb-dump` de las bases login, game y web, carpeta `achievements`, `backup-metadata.json`, zip en `panel/data/Backups`, retención de 30 días |
| `Get-AccountDeletionState` | `STOPPED` solo con login y game parados |
| `Check-Cold`, `Check-Settled` (Studio) | Nunca "frío": Studio no publica |
| `Export-Logs-Demonis` (nuevo) | Vuelca el log de los contenedores a `Logs/{Login,Game}-{Console,Error}-docker.log` |

**Parada con `docker stop` y no con `stop.request`.** El token del protocolo de upstream lleva el PID
del java tal como lo ve quien pide la parada, y entre contenedores no coincide. Además, con
`restart: unless-stopped`, un JVM que termina solo vuelve a arrancar. `docker stop` da el mismo
guardado ordenado (gancho de apagado del game, unos 5 s desde el arreglo de `GameObject`) y deja el
contenedor parado.

**Contenedor.** PHP 8.3 + Apache con `pdo_mysql`, `mbstring`, `zip`, `gd` y `mariadb-client`, red
`host` (como los otros servicios: el panel ve las IP reales y llega a MariaDB por 127.0.0.1:3307) y
perfil `panel` (`docker compose up` sin perfil no lo arranca, así la suite de smokes no cambia).
Apache corre con el UID de los servidores (`DEMONIS_UID`), que es lo que necesita para escribir en
`management-control`. El entrypoint arma `/demonis` con `01-login` y `02-game` (los de `server/`),
`03-retro` y `04-Management` de upstream en solo lectura, y `Logs`, `Runtime` y `Backups` en
`server/panel/data/` (fuera de git).

**Seguridad.** El panel monta el socket de Docker: quien lo controle controla Docker. Queda limitado
como en upstream (localhost y 192.168.1.0/24 en `.htaccess` y en `bootstrap.php`). No debe
publicarse fuera de la red local.

## Fallo encontrado y arreglado: recuento HDV (delta 1.8.102)

El botón de recuento HDV agotaba su espera de 15 s. `AutoHdvManager.getManagedSystemOfferCount` de
la 1.8.60 lanza una consulta por cada oferta del sistema contra `demonis_system_hdv_entries`, que no
tiene índice en `item_id`. Con el dump (61.976 entradas y 194.393 ofertas de HDV) tardaba minutos.
Upstream lo arregló en la 1.8.102: carga las entradas una vez en un conjunto. Portada esa función
(citada en el código). `hasMetadata` se queda, sin uso, como en upstream (línea base de detekt).

## Comprobación

`panel_smoke.py --cycle`, contra imágenes de login y game reconstruidas con el código actual:

```text
status: MariaDB:3307, Login:1135, Exchange:6667, Game:15555, Apache HTTP:8088
save: 2026-10-17 04:19:18 - Sauvegarde terminée.
hdvBotStatus: 62163 ofertas
log del game: /demonis/04-Management/Logs/Game-Console-docker.log
backup: /demonis/04-Management/Backups/Demonis-Backup-20261017-041920.zip (65.8 MB)
stopGame: Game arrêté proprement (sauvegarde du monde à l'arrêt).
startGame: Game prêt sur le port 15555.
PASS: panel (status, save, hdv, log, backup, stop/start game)
```

Pantallas cargadas sin errores PHP: administración, cuentas (`api-accounts list`), ajustes
(`api-settings list`, 1 MB), bestiario (`meta`, `monster`) y doble clase. Studio muestra su página de
mantenimiento, como estaba previsto.

`./gradlew build detekt` en verde (por el cambio de `AutoHdvManager`).

## Fuera de alcance y pendiente

| # | Qué | Por qué |
| - | --- | --- |
| 1 | Studio | Depende de Flash, Electron, `node.exe` y JPEXS en Windows |
| 2 | Pantallas del bouclier runique y borrado de cuentas 1.8.102 | Cargan, pero el game Kotlin no tiene el delta 1.8.60 a 1.8.102 (tablas `demonis_rune_shield_*`, paquetes): es el sprint de sincronización |
| 3 | `Backup-Achievements.ps1` también maneja una bandeja de salida de logros | El backup copia solo la carpeta `achievements` |
