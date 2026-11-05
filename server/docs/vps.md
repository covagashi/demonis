# Pippop en una VPS (sprint 43)

Guía para publicar el servidor en `https://pippop.shop` desde una VPS, con Cloudflare por delante y
sin abrir más puerto que el de SSH. Está pensada para una máquina de 2 núcleos y 4 GB (un Netcup
VPS Lite o similar) con Debian 12 o Ubuntu 24.04. Todo lo que sigue se ha probado en local salvo lo
que depende de la VPS real y de la cuenta de Cloudflare (ver «Qué falta por probar» al final).

```
navegador -> Cloudflare (TLS, WAF, Turnstile) -> túnel cloudflared -> Caddy 127.0.0.1:8081
                                                                       |- /login /game /report -> pasarela 127.0.0.1:8090 -> login 127.0.0.1:1135, game 127.0.0.1:15555
                                                                       |- /register            -> login 127.0.0.1:9105
                                                                       |- /kofi /kofi.php      -> game 127.0.0.1:9104
                                                                       '- el resto             -> cliente web y recursos (ficheros)
```

Los jugadores solo entran por la web: los puertos TCP del protocolo Dofus (1135 y 15555) no se
publican. Cloudflare solo reenvía HTTP, HTTPS y WebSocket, así que aunque se abriera el puerto del
juego, el DNS no lo anuncia.

## 1. Sistema base

Con el usuario `root` que da el proveedor, la primera vez:

```bash
apt update && apt full-upgrade -y
adduser pippop                      # contraseña larga; no hace falta que sea la de SSH
usermod -aG sudo pippop
install -d -m 700 -o pippop -g pippop /home/pippop/.ssh
# desde tu equipo: ssh-copy-id -i ~/.ssh/id_ed25519.pub pippop@IP_DE_LA_VPS
```

### SSH solo con clave

Con la clave ya copiada y probada en otra terminal (no cierres la sesión de `root` hasta
comprobarlo), crea `/etc/ssh/sshd_config.d/10-pippop.conf`:

```
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
AllowUsers pippop
MaxAuthTries 3
```

```bash
sshd -t && systemctl restart ssh        # en Ubuntu 24.04 también vale systemctl restart ssh.socket
```

Comprueba desde otra terminal que `ssh pippop@IP` entra con la clave y que
`ssh -o PubkeyAuthentication=no pippop@IP` se rechaza. Opcional: `apt install fail2ban`.

### Actualizaciones automáticas

```bash
apt install -y unattended-upgrades
dpkg-reconfigure -plow unattended-upgrades          # responde que sí
systemctl status unattended-upgrades --no-pager
```

Solo cubre los paquetes del sistema. Las imágenes de Docker (Caddy, MariaDB, Grafana...) se
actualizan a mano: `docker compose pull` y `docker compose up -d --build` una vez al mes.
Si el kernel se actualiza, la VPS pide reinicio: `needrestart` lo avisa al entrar por SSH.

### Cortafuegos

Con el túnel no hace falta abrir ninguna entrada que no sea SSH:

```bash
apt install -y ufw
ufw default deny incoming
ufw default allow outgoing
ufw limit OpenSSH                    # limita los reintentos desde una misma IP
ufw enable
ufw status verbose
```

Los servicios de Pippop usan `network_mode: host` y no publican puertos de Docker, de modo que
`ufw` los filtra como cualquier otro proceso (Docker no se salta el cortafuegos con red de host,
que sí lo hace con `ports:`). No añadas `ports:` al compose.

Si algún día pasas de túnel a Caddy directo (sección 5, variante B), abre 443 solo a las redes de
Cloudflare (`https://www.cloudflare.com/ips-v4` y `/ips-v6`): `for r in $(curl -s https://www.cloudflare.com/ips-v4); do ufw allow from $r to any port 443 proto tcp; done` y lo mismo con la
lista v6. Cualquier otra IP no debería llegar al origen.

## 2. Docker

```bash
. /etc/os-release                    # define ID (debian o ubuntu) y VERSION_CODENAME
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/$ID/gpg -o /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/$ID $VERSION_CODENAME stable" > /etc/apt/sources.list.d/docker.list
apt update
apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
usermod -aG docker pippop            # estar en el grupo docker equivale a ser root: solo este usuario
```

Después, como `pippop` (vuelve a entrar para que cuente el grupo):

```bash
git clone <repo del monorepo> ~/pippop && cd ~/pippop/server
```

Los volcados de la base (`Demonis/00-kit/db-1.43.7/*.sql`, unos 250 MB) no están en git: cópialos
con `scp` a `~/dumps` y apunta `DEMONIS_DUMPS_DIR` a esa carpeta (sección 4). Hacen falta solo la
primera vez que se crea el volumen de MariaDB.

## 3. Qué escucha en qué dirección

Comprobado en `docker-compose.yml` y en el código. Tras arrancar, `ss -ltnp` tiene que coincidir:

| Servicio | Puerto | Escucha en | Cómo se limita |
| --- | --- | --- | --- |
| MariaDB | 3307 | 127.0.0.1 | `--bind-address=${MARIADB_BIND:-127.0.0.1}` en el compose (antes escuchaba en todas) |
| Login (juego) | 1135 | todas por defecto | `system.server.login.ip 127.0.0.1` en `login/config.properties` |
| Login (exchange con el game) | 6667 | 127.0.0.1 | `system.server.exchange.ip` |
| Login (registro) | 9105 | 127.0.0.1 | fijo en el código |
| Login (métricas) | 9102 | 127.0.0.1 | fijo en el código |
| Game | 15555 | todas por defecto | `server.listen = 127.0.0.1` en `game/config.properties` (opción nueva) |
| Game (webhook Ko-fi) | 9104 | 127.0.0.1 | fijo en el código |
| Game (métricas) | 9101 | 127.0.0.1 | fijo en el código |
| Pasarela | 8090 | 127.0.0.1 | `GATEWAY_LISTEN_HOST` (127.0.0.1 por defecto); métricas en 9103 |
| Caddy | 8081 (túnel) o 80 y 443 | todas | cortafuegos; con túnel nadie de fuera llega |
| Panel PHP | 8088 | todas por defecto | `DEMONIS_PANEL_BIND=127.0.0.1` en el `.env` (opción nueva) |
| Prometheus | 9090 | 127.0.0.1 | `--web.listen-address` |
| Grafana | 3000 | 127.0.0.1 | `GF_SERVER_HTTP_ADDR` |

En local no cambia nada: MariaDB sigue en `127.0.0.1:3307`, y el login, el game y el panel
siguen abiertos a la LAN mientras no pongas las opciones de arriba. Con el cortafuegos de la sección
1 los dos puertos del juego no se alcanzan desde fuera aunque escuchen en todas las direcciones, pero
es mejor que no escuchen.

## 4. Configuración de producción

`~/pippop/server/.env`:

```bash
DEMONIS_UID=1001                         # id -u pippop
DEMONIS_GID=1001                         # id -g pippop
DEMONIS_DUMPS_DIR=/home/pippop/dumps
DEMONIS_SERVER_HOST=127.0.0.1
PIPPOP_DOMAIN=http://:8081               # HTTP local detrás del túnel (sección 5)
GATEWAY_ALLOWED_ORIGINS=https://pippop.shop
PIPPOP_WEB_DIR=/home/pippop/web          # el cliente web construido (sprint 37 y T1)
PIPPOP_ASSETS_DIR=/home/pippop/assets    # client/assets-web
REGISTER_TURNSTILE_SECRET=               # clave secreta de Cloudflare Turnstile (sección 6)
DEMONIS_GRAFANA_PASSWORD=                # larga y única; Grafana solo escucha en 127.0.0.1
DISCORD_WEBHOOK_URL=                     # alertas; es lo único que sale de la VPS hacia fuera
DEMONIS_PANEL_BIND=127.0.0.1
```

El `.env` no se sube a git (comprueba `git status`) y conviene `chmod 600 .env`.

Tras el primer `docker compose up -d` se crean `login/config.properties` y `game/config.properties`
a partir de `docker/*.config.properties`. Edítalos y reinicia:

- `login/config.properties`: `system.server.login.ip 127.0.0.1`. Las claves `login.bruteforce.*`
  (5 fallos en 15 minutos, bloqueo de 15) y `register.*` (puerto 9105, 3 cuentas por IP y día,
  60 por hora en total) ya traen valores por defecto.
- `game/config.properties`: `server.listen = 127.0.0.1`, `donations.kofi.token` y
  `donations.kofi.url=https://ko-fi.com/covaga/shop` (T7 del sprint 43). No pongas
  `DONATIONS_KOFI_TOKEN` en el `.env` del compose: el compose no lo pasa y, si lo pasaras vacío, una
  variable vacía manda sobre el fichero.

### Cuentas de prueba que traen los volcados

El primer arranque aplica `docker/db-init/30-test-accounts.sql` y los volcados traen `sl1` a `sl8`,
con la contraseña igual al nombre. La migración a hash del login solo convierte una cuenta cuando
alguien entra con ella, así que estas cuentas seguirían siendo `usuario/usuario` hasta entonces.
Antes de abrir, inutilízalas:

```bash
docker exec -it demonis-mariadb mariadb -uroot -p -h127.0.0.1 -P3307 demonis_login
```

```sql
SELECT guid, account, LEFT(pass, 4) AS pass FROM accounts;        -- revisa qué hay
UPDATE accounts
   SET pass = CONCAT('x', UUID(), UUID()), banned = 1
 WHERE account REGEXP '^(sl|dctest)[0-9]+$' OR account = 'admin1';
```

Ese `pass` mide más de 32 caracteres, que es lo más que el cliente puede enviar, así que nadie puede
escribirlo. Si quieres conservar una cuenta de administración, no la bloquees y dale tú una
contraseña propia desde el panel o con `UPDATE ... SET pass = '<texto>'` (se convierte a hash en el
primer login).

### Contraseñas de MariaDB

El compose crea `root` y `demonis` con la contraseña `demonis`, y los `config.properties` y
`backup.sh` la usan. Con MariaDB en `127.0.0.1` y el cortafuegos cerrado no se alcanza desde fuera,
pero cámbiala antes de dar acceso a la VPS a otra persona: `ALTER USER 'root'@'localhost'
IDENTIFIED BY '...'` (y `'root'@'%'`, `'demonis'@'%'`), y actualiza `MARIADB_ROOT_PASSWORD` y
`MARIADB_PASSWORD` del compose (un `docker-compose.override.yml` basta), `database.*.pass` de los dos
`config.properties` y la contraseña de `pippop_grafana`, si usas Grafana.

## 5. Túnel de Cloudflare

> Deuda técnica del sprint 43 (5-nov-2026): sin probar hasta tener la VPS.

Cloudflare tiene que ser el DNS de `pippop.shop` (cambia los servidores de nombres en el registrador
y espera a que el panel diga «Activo»).

### Variante A (recomendada): túnel `cloudflared`, sin abrir 80 ni 443

Caddy no puede pedir un certificado a Let's Encrypt sin tener 80 o 443 abiertos, y con el túnel no
los hay. No hace falta: el TLS lo termina Cloudflare y entre el túnel y Caddy el tráfico no sale de
la máquina. Por eso `PIPPOP_DOMAIN=http://:8081` (Caddy sirve HTTP en claro en el puerto 8081 y
no pide certificados).

```bash
sudo mkdir -p --mode=0755 /usr/share/keyrings
curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg | sudo tee /usr/share/keyrings/cloudflare-main.gpg >/dev/null
echo 'deb [signed-by=/usr/share/keyrings/cloudflare-main.gpg] https://pkg.cloudflare.com/cloudflared any main' | sudo tee /etc/apt/sources.list.d/cloudflared.list
sudo apt update && sudo apt install -y cloudflared
```

En el panel de Cloudflare (Zero Trust, Networks, Tunnels) crea un túnel de tipo `cloudflared`,
copia el comando con su token e instálalo como servicio: `sudo cloudflared service install <TOKEN>`.
En «Public Hostname» añade `pippop.shop` con servicio HTTP y URL `127.0.0.1:8081`. Los
nombres de los menús cambian de vez en cuando; lo que importa es: hostname `pippop.shop`, origen
`http://127.0.0.1:8081`. El DNS de `pippop.shop` queda como un CNAME proxied al túnel, sin ninguna IP
de la VPS. Ajustes recomendados en el dominio: SSL/TLS en «Full», «Always Use HTTPS» activo y
WebSockets activos (lo están por defecto).

Con el túnel, Caddy recibe las peticiones desde `127.0.0.1` y se fía de `CF-Connecting-IP` porque
`docker/caddy/Caddyfile` incluye el loopback entre los `trusted_proxies`. Esa IP viaja a la pasarela
y al login en `X-Forwarded-For` (un solo valor), y de ahí a la cabecera PROXY que ven el login y el
game: el antiflood, los baneos por IP, el máximo de cuentas por IP y los frenos de fuerza bruta
y de registro usan la IP real del jugador.

### Variante B: Caddy directo con el DNS en modo proxy

Si prefieres no usar túnel: `PIPPOP_DOMAIN=pippop.shop`, el registro DNS de Cloudflare con la nube
naranja, 443 abierto solo a las redes de Cloudflare (sección 1) y, para el certificado de origen:

- el más sencillo es el de Cloudflare: en SSL/TLS, Origin Server, crea un certificado de origen,
  guarda `origin.pem` y `origin.key` en `~/pippop/server/docker/caddy/certs/` (fuera de git), móntalos
  en el servicio `caddy` y añade `tls /certs/origin.pem /certs/origin.key` al bloque del sitio. Pon
  SSL/TLS en «Full (strict)».
- Let's Encrypt por HTTP-01 también funciona, pero exige 80 abierto a Internet y el cortafuegos
  restrictivo de arriba lo impide.

En esta variante el peer de Caddy es una IP de Cloudflare, que también está en `trusted_proxies`.

### Arranque

```bash
cd ~/pippop/server
docker compose up -d --build
docker compose --profile tls up -d caddy
docker compose --profile telemetria up -d prometheus grafana     # opcional
docker compose ps
ss -ltnp | grep -E ':(1135|6667|15555|3307|8090|8081|9101|9102|9103|9104|9105|9090|3000) '
```

## 6. Registro de cuentas y Turnstile

El login atiende `POST /register` en `127.0.0.1:9105` (código en `login/.../register/`). Caddy lo
publica en `/register` con un máximo de 4 KB por petición. JSON de entrada
`{"account","password","pseudo","email"?,"turnstileToken"?}` y respuesta `{"ok":true}` o
`{"ok":false,"error":"<código>"}` con estos códigos: `account_taken`, `pseudo_taken`,
`invalid_account`, `invalid_password`, `invalid_pseudo`, `invalid_email`, `captcha`, `rate_limited` y
`server`. Reglas: cuenta de 3 a 20 caracteres de `[a-zA-Z0-9_-]` (se guarda en minúsculas), apodo de
3 a 20 caracteres alfanuméricos que empieza por letra y sin `admin` ni `modo`, contraseña de 8 a 32
caracteres ASCII visibles (32 es el tope del cliente Dofus, que la cifra con una clave de 32 letras).

En el panel de Cloudflare, Turnstile, crea un widget para `pippop.shop`. La clave secreta va en
`REGISTER_TURNSTILE_SECRET` del `.env` (y `docker compose up -d login`); la clave pública va en el
cliente web. Sin clave secreta el registro no pide captcha y el login lo avisa en el log al
arrancar: en producción tiene que haberla.

Límites: 3 cuentas por IP y día, 60 por hora en total (`register.perIpPerDay`, `register.maxPerHour`
en `login/config.properties`) y 20 peticiones por IP y hora. Las IP v6 cuentan por /64. Como regla
adicional de Cloudflare (el plan gratuito incluye alguna), limita `POST /register` por IP.

## 7. Panel PHP, Grafana y Prometheus: solo por túnel SSH

Nada de esto se publica. El panel PHP de upstream monta `/var/run/docker.sock` y puede arrancar y
parar contenedores: comprometerlo equivale a ser `root` en la VPS. Arráncalo solo cuando lo uses
y páralo después:

```bash
# en la VPS
cd ~/pippop/server && docker compose --profile panel up -d --build panel
# en tu equipo
ssh -L 8088:127.0.0.1:8088 pippop@IP_DE_LA_VPS        # y abre http://127.0.0.1:8088
# al terminar
docker compose stop panel
```

El panel solo acepta IP locales (su `.htaccess` y `bootstrap.php`), y por el túnel SSH llegan como
`127.0.0.1`. Con `DEMONIS_PANEL_BIND=127.0.0.1` el contenedor no escucha en ninguna otra dirección.
Grafana: `ssh -L 3000:127.0.0.1:3000 ...` y `http://127.0.0.1:3000`; Prometheus, igual con el 9090.

## 8. No filtrar la IP de la VPS

Cloudflare solo protege si el origen no se conoce:

- DNS: todos los registros de `pippop.shop` apuntan al túnel o van con la nube naranja. Nunca
  un registro A o AAAA a la IP de la VPS, ni siquiera de un subdominio que «solo uses tú» (`ssh.`,
  `panel.`, `grafana.`). Si la IP estuvo alguna vez en el DNS, historiales como SecurityTrails la
  conservan: pide al proveedor otra IP.
- Correo: la VPS no envía correo (no instales `postfix`, `exim` ni `msmtp`). Las cabeceras de un
  correo llevan su IP. Las alertas salen por el webhook de Discord (`DISCORD_WEBHOOK_URL`), que
  va por HTTPS a Discord. `unattended-upgrades` queda sin correo (no pongas `Mail`).
- Solicitudes salientes: el servidor solo contacta con Discord, con Cloudflare Turnstile
  (`challenges.cloudflare.com`) y con los repositorios de paquetes. Ko-fi nos llama a nosotros
  por `https://pippop.shop/kofi.php`, no al revés. No pongas imágenes ni enlaces del cliente que carguen
  recursos desde la IP.
- SSH: la IP solo la sabes tú. Si quieres cerrar también el 22, usa un acceso por túnel
  (por ejemplo Tailscale, que ya usas, y `ufw allow in on tailscale0 to any port 22`) y quita la regla
  `OpenSSH`.
- Certificados: con la variante A no hay certificados de origen. Con la B, los de Let's Encrypt
  quedan en los registros de transparencia con el dominio, no con la IP.
- Los logs del game y del login guardan la IP real del jugador, no la del origen. La IP de la VPS
  no debe aparecer en el repositorio ni en los informes.

## 9. Copia de seguridad

Dos scripts en `server/tools/backup/` (bash, sin dependencias aparte de Docker y `gzip`):

- `backup.sh` hace `mariadb-dump` de las bases `demonis_*` desde el contenedor `demonis-mariadb`
  (contraseña leída dentro del contenedor, nunca en la línea de órdenes), lo comprime en
  `pippop-AAAAMMDD-HHMMSS.sql.gz`, comprueba que el volcado está completo, escribe su `.sha256` y borra
  las copias de más de `BACKUP_KEEP_DAYS` días. Variables: `BACKUP_DIR` (por defecto `~/pippop-backups`),
  `BACKUP_KEEP_DAYS` (14), `BACKUP_DATABASES`, `BACKUP_LOCK=1` (volcado con las tablas bloqueadas,
  consistente también en las MyISAM como `accounts` y `players`; el juego no puede escribir esos
  segundos), `DB_CONTAINER` y `DOCKER` (para `podman`).
- `restore.sh` restaura en bases nuevas con un prefijo, sin tocar las originales
  (`--prefix tmp_ --verify` compara el número de filas de `accounts`, `players` y
  `world.entity.objects`), borra las de prueba (`--drop-prefix tmp_`) o reemplaza las reales
  (`--in-place --yes`, con login y game parados).

Cron de ejemplo, del usuario `pippop` (`crontab -e`), a las 04:17 cada día:

```
17 4 * * * BACKUP_DIR=/home/pippop/backups BACKUP_KEEP_DAYS=14 /home/pippop/pippop/server/tools/backup/backup.sh >> /home/pippop/backups/backup.log 2>&1
```

Una copia que solo vive en la VPS se pierde con la VPS. Sácala fuera sin dejar credenciales de otro
sitio en ella:

- Con `rsync` tirando desde otro equipo (el de casa, por ejemplo), que es lo mejor: la VPS no guarda
  ninguna clave de tu red. En el otro equipo, en su cron:
  `rsync -a --partial -e 'ssh -i ~/.ssh/pippop_backup_ed25519' pippop@IP_DE_LA_VPS:backups/ /ruta/pippop-backups/`
  y en la VPS, en `~pippop/.ssh/authorized_keys`, esa clave pública restringida a lectura:
  `command="rrsync -ro /home/pippop/backups",restrict ssh-ed25519 AAAA... backup-casa`
  (`rrsync` viene con el paquete `rsync`).
- Con `rclone` empujando a un almacenamiento externo: `rclone config` crea el remoto en
  `~/.config/rclone/rclone.conf` (fuera del repo, `chmod 600`) y, mejor, un remoto `crypt` encima, porque
  el volcado lleva hashes de contraseñas y correos. Cron: `37 4 * * * rclone copy /home/pippop/backups
  remoto-crypt:pippop --max-age 48h`.

Prueba la restauración de verdad una vez al mes (y tras cualquier cambio de esquema):

```bash
cd ~/pippop/server/tools/backup
./restore.sh ~/backups/pippop-AAAAMMDD-HHMMSS.sql.gz --prefix tmp_ --verify
./restore.sh --drop-prefix tmp_
```

## 10. Comprobaciones tras publicar

```bash
ss -ltnp                                         # nada de Pippop en 0.0.0.0 salvo Caddy (si lo elegiste)
curl -sI https://pippop.shop/ | head -3          # 200 por Cloudflare
curl -s -X POST https://pippop.shop/register -d '{}'   # {"ok":false,"error":"server"} (400: cuerpo sin cuenta)
nmap -Pn -p 22,80,443,1135,3307,15555 IP_DE_LA_VPS     # desde fuera: solo 22 abierto
```

Una contraseña en claro de la base pasa a hash al entrar (`SELECT LEFT(pass,4) FROM accounts WHERE
account='...'` pasa de la contraseña a `$2a$`), y la sexta contraseña mala seguida de una cuenta
se rechaza sin mirar la base (`pippop_logins_total{result="throttled"}` en las métricas del login).
Un jugador bloqueado por error espera 15 minutos o se reinicia el login; el bloqueo vive en memoria.

## 11. Despliegue de la web

Desde un equipo de desarrollo (no desde la VPS), `client/scripts/deploy-web.mjs` construye la web, publica
los assets, los sube con `rsync` sobre SSH y recarga Caddy. Es Node y no bash porque el resto de
herramientas del cliente lo son y reutiliza `pnpm build:web` y `pnpm pipeline web-publish`; necesita
`rsync` y `ssh` en ese equipo (en Windows, desde WSL).

```bash
cd client
export PIPPOP_DEPLOY_HOST=pippop@IP_DE_LA_VPS
export PIPPOP_KOFI_URL=https://ko-fi.com/covaga/shop          # botón «Apoyar» de la pantalla de servidores
export PIPPOP_TURNSTILE_SITEKEY=0x...                          # clave pública de Turnstile (sección 6)
node scripts/deploy-web.mjs --dry-run                          # enseña lo que haría, sin construir ni subir
node scripts/deploy-web.mjs                                    # el despliegue de verdad
```

Las carpetas de destino son las que monta el compose: `PIPPOP_DEPLOY_WEB_DIR` (por defecto
`/home/pippop/web`, el `PIPPOP_WEB_DIR` del `.env`) y `PIPPOP_DEPLOY_ASSETS_DIR` (`/home/pippop/assets`, el
`PIPPOP_ASSETS_DIR`); `PIPPOP_DEPLOY_SERVER_DIR` es la carpeta `server/` de la VPS donde se recarga Caddy
(`/home/pippop/pippop/server`) y `PIPPOP_DEPLOY_SSH` la orden de SSH (`ssh -p 2222 -i ~/.ssh/pippop`).
`PIPPOP_DEPLOY_HOST=local:` despliega en carpetas locales sin SSH ni recarga, para probar el script.
Opciones: `--skip-build`, `--skip-publish` (no repite `web-publish`), `--skip-assets`, `--skip-web` y
`--prune` (borra de la web los `app/*.js` que ya no existen; los assets viejos se conservan siempre, porque
una pestaña abierta puede seguir usando el índice anterior).

Orden de subida: objetos por hash y árbol de rutas de los assets, después `_index.json`; después `app/`,
las páginas legales y `sw.js`, luego `index.html` y, el último, `version.json`. El cliente consulta
`version.json` al arrancar, cada 10 minutos y al volver la pestaña a primer plano; solo cuando cambia
enseña «Hay una versión nueva de Pippop» con el botón «Recargar», es decir, cuando ya está todo lo demás.
Una pestaña abierta nunca se recarga sola. `/privacidad/` y `/donaciones/` son páginas estáticas de `dist/`
que Caddy sirve con el `file_server` de siempre (`/privacidad` redirige a `/privacidad/`).

## Qué falta por probar con la VPS real

- `deploy-web.mjs` contra la VPS real (`rsync` y `ssh` solo se probaron con `local:` y `--dry-run`).
- `cloudflared`, el nombre público del túnel y los ajustes de SSL/TLS de Cloudflare.
- Turnstile con una clave real (en las pruebas, el verificador se probó contra un `siteverify`
  simulado y con la validación de campos).
- `unattended-upgrades`, `ufw` y SSH con clave en el sistema operativo elegido.
- Que `CF-Connecting-IP` llega entero hasta el login con Cloudflare de verdad. En local se probó
  con Caddy y cabeceras escritas a mano, incluido el caso de un peer que no es de confianza.
