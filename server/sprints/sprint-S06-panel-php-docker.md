# Sprint S06: panel PHP de upstream en el Docker de Linux

| Campo              | Valor                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------- |
| Ejecutor principal | Claude. Criterio en el contrato de control (T1); scripts de operación (T2)                  |
| Depende de         | S05c `HECHO`                                                                                |
| Carril             | S                                                                                           |
| Desbloquea         | Operar el servidor desde el navegador como en upstream                                      |

## Objetivo

El panel PHP de `Demonis/04-Management/Web/public` (1.8.102, unas 12.900 líneas) funciona en un
contenedor `panel` del `docker-compose.yml` de `server/`, contra el MariaDB, el login y el game del
mismo Docker: estado, arrancar, parar, reiniciar, guardar, backup, logs, HDV, cuentas, ajustes,
bestiario y doble clase. `Demonis/` no se toca: el panel se copia al contenedor y se le aplican unos
parches pequeños y legibles.

## Contrato

Todo el acoplamiento con Windows está en cuatro puntos del PHP (informe de exploración en el informe
del sprint):

1. `bootstrap.php`, `demonis_run_powershell($script, $args)`: el único sitio que lanza procesos de
   control (13 scripts `.ps1`). En Linux despacha por nombre a `server/panel/ops/<Script>.sh`, con la
   misma salida (`exitCode`, `stdout`, `stderr`) y los mismos argumentos (`-Json`, `-WebMode`).
2. `demonis-paths.php`: `demonis_wamp_root()` y `demonis_java11()` lanzan excepción sin WAMP ni
   `java.exe`. En Linux devuelven rutas del contenedor.
3. Rutas con `\\` en `api.php` (scripts y `glob` de logs).
4. `'NUL'` como stdin de `proc_open`: `/dev/null`.

Los scripts de `ops/` hacen lo mismo que los `.ps1`, con Docker en vez de procesos Windows:

| Script | En Linux |
| --- | --- |
| `Status-Demonis` | Puertos (MariaDB 3307, Login 1135, Exchange 6667, Game 15555, panel), contenedores y último backup; mismo JSON que el `.ps1` |
| `Start-Demonis`, `Start-Game-Demonis` | `docker start` de los contenedores y espera a los puertos |
| `Stop-Game-Demonis`, `Stop-Demonis` | `docker stop -t 600`: SIGTERM, el game guarda y cierra (`closeServer`) y Docker no lo relanza |
| `Restart-*` | Parar y arrancar |
| `Save-Demonis` | `save.request` en `game/management-control` y espera a `save.done` (protocolo de upstream) |
| `Get-HdvBotStatus-Demonis`, `Clear-HdvBotOffers-Demonis` | `hdv-*.request` y espera a `.done` |
| `Backup-Demonis` | `mariadb-dump` de las tres bases por `docker exec`, zip en `Backups/` con `backup-metadata.json` y retención de 30 días |
| `Get-AccountDeletionState` | `STOPPED` si login y game están parados |
| `Check-Cold`, `Check-Settled` (Studio) | Responden "no frío": Studio no publica (fuera de alcance) |

La parada usa `docker stop` en vez del protocolo `stop.request`. Ese protocolo lleva el PID del java
tal como lo ve quien pide la parada, y entre contenedores no coincide. Además, con
`restart: unless-stopped`, un JVM que termina solo vuelve a arrancar. `docker stop` da el mismo
guardado ordenado (gancho de apagado del game) y deja el contenedor parado.

## Entregables

| Ruta | Qué es |
| --- | --- |
| `server/panel/Dockerfile` | PHP 8.3 + Apache con `pdo_mysql`, `mbstring`, `zip`, `gd`, cliente de Docker |
| `server/panel/patches/*.patch` | Parches sobre el PHP de upstream |
| `server/panel/entrypoint.sh` | Copia el panel de upstream, aplica los parches y monta la estructura `/demonis` |
| `server/panel/ops/*.sh` | Sustitutos de los `.ps1` |
| `server/docker-compose.yml` | Servicio `panel` (perfil `panel`) |
| `server/tools/smoke/panel_smoke.py` | Estado, guardado, HDV y un ciclo parar/arrancar del game por la API del panel |
| `sprints/reports/sprint-S06.md` | Informe |

## Fuera de alcance

- Studio (depende de Flash, Electron, `node.exe` y JPEXS en Windows).
- Las pantallas que necesitan el delta 1.8.60 a 1.8.102 en el game (bouclier runique): el panel las
  muestra, pero el game Kotlin todavía no tiene esas tablas ni esos paquetes.

## Criterios de aceptación

```bash
cd server
docker compose --profile panel up -d --build panel
python3 tools/smoke/panel_smoke.py       # PASS
```
