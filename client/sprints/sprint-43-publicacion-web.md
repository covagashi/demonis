# Sprint 43: publicación y retirada de Electron

**Estado:** PARCIAL (5-nov-2026): falta lo que necesita la VPS; ver `reports/sprint-43.md`. Fase W9. **Depende de:** sprints 37 a 42.
**Ejecutor:** SONNET; HAIKU para la limpieza de documentación.

## Objetivo

Pippop publicado en una web, con el exe retirado del repositorio.

## Preguntas para el usuario al empezar

1. Hosting de la web y de la pasarela (el servidor ya va a un hosting nuevo). El dominio ya está
   decidido (4-nov-2026): `pippop.shop`. La web en `https://pippop.shop`, la pasarela en
   `wss://pippop.shop/login` y `/game` (Caddy del sprint 35, `PIPPOP_DOMAIN`), con
   `GATEWAY_ALLOWED_ORIGINS=https://pippop.shop`.
2. Si la web es abierta o por invitación al principio (una web abierta expone más el arte de
   Ankama: ver "Qué es de Ankama y qué no" en la hoja de ruta).

## Respuestas del usuario (5-nov-2026)

1. Hosting: aún no hay. VPS barata (unos 5 euros al mes) y con la IP del servidor oculta para que
   no lo tumben. Propuesta: VPS de 4 GB de RAM (Hetzner u OVH) detrás de Cloudflare con un túnel
   (`cloudflared`), sin puertos abiertos al exterior salvo SSH con clave; Caddy y la pasarela
   leen la IP real de `CF-Connecting-IP`.
2. Web abierta, con la seguridad necesaria contra ataques: límites por IP en la pasarela (ya
   existen), límite y captcha (Turnstile) en el registro, freno a la fuerza bruta en el login,
   reglas de Cloudflare y base de datos sin exponer.

## Lectura

- `../../server/docker-compose.yml` (pasarela y proxy del sprint 35, métricas del 41).
- `../docs/release.md` y `../apps/desktop/electron-builder.yml`.

## Tareas

- **T1. Despliegue**: script que construye la web y los assets (sprint 37), los sube y recarga
  el proxy. Versión visible en la pantalla de login y aviso de "hay una versión nueva, recarga"
  cuando cambia el índice.
- **T2. Registro de cuentas** desde la web. El panel PHP de `Demonis/` no sirve (es de
  administración y no se publica, ver T8), así que se hace propio: `POST /register` en un
  `HttpServer` del JDK dentro del login, solo en `127.0.0.1` (como el webhook de Ko-fi del 42),
  y Caddy lo publica en `/register`. Valida cuenta, apodo y contraseña con las reglas del login,
  guarda la contraseña con hash (T8), comprueba el captcha de Cloudflare Turnstile si hay clave
  (`REGISTER_TURNSTILE_SECRET`; sin ella, en local, no se pide) y limita las cuentas por IP y
  día. En el cliente, enlace «Crear cuenta» en la pantalla de login con su formulario.
- **T3. Retirar Electron**: borrar `apps/desktop/src/main`, el preload, el actualizador, el
  importador de Héroes del Flash, `electron-builder` y sus dependencias. Lo que use el renderer pasa
  a `apps/web`.
- **T4. Documentación**: `../AGENTS.md`, `../docs/ARCHITECTURE.md`, `../docs/bridge.md`,
  `../docs/release.md` y `../../README.md` describen el cliente web. Las reglas de plataforma
  pasan a ser de navegador.
- **T5. Copia de seguridad** de la base de datos del hosting con restauración probada.
- **T6. Páginas legales**: privacidad (qué recoge la telemetría del sprint 41) y condiciones de las
  donaciones del sprint 42.
- **T7. Deuda del sprint 42 (donaciones)**, cuando el juego ya funcione en la VPS (decisión del
  usuario, 5-nov-2026): en el `server/game/config.properties` de la VPS, `donations.kofi.token` (el
  Verification Token de Ko-fi; en local ya está) y `donations.kofi.url=https://ko-fi.com/covaga/shop`,
  o `DONATIONS_KOFI_TOKEN` en el entorno; `PIPPOP_KOFI_URL` en el build web. Con `pippop.shop`
  apuntando a la VPS, la Webhook URL de Ko-fi (`https://pippop.shop/kofi.php`, la del servidor
  antiguo) llega al game por Caddy sin tocar Ko-fi. Probar con «Send Single Donation Test» (llega
  pendiente: `.donacion lista pendientes` y `.donacion asignar`), un pago real con el código de
  apoyo en el mensaje y una compra en la tienda. Decidir con el usuario si el botón abre la tienda
  (`/covaga/shop`, puede que sin campo de mensaje) o la página principal (`/covaga`, con mensaje).

- **T8. Seguridad antes de abrir** (añadida el 5-nov-2026, web abierta):
  - Contraseñas con hash (bcrypt) en `demonis_login.accounts.pass`. El login ya descifra la
    contraseña del cliente, así que compara con el hash; una fila en claro (cuentas antiguas o
    creadas desde el panel) se acepta y se convierte a hash al entrar bien.
  - Freno a la fuerza bruta en el login: tras 5 fallos en 15 minutos, la cuenta y la IP esperan.
  - IP real detrás de Cloudflare: Caddy toma `CF-Connecting-IP` solo de las redes de Cloudflare
    y la pasa en `X-Forwarded-For`.
  - Publicado solo lo público: web, pasarela, `/register` y `/kofi.php`. El panel PHP, Grafana,
    Prometheus, MariaDB, el login y el game escuchan en `127.0.0.1` o quedan tras el
    cortafuegos; el panel se usa por túnel SSH. Guía en `../../server/docs/vps.md` (túnel de
    Cloudflare, cortafuegos, SSH con clave, actualizaciones automáticas).

## Deuda técnica

- **Túnel de Cloudflare** (decisión del usuario, 5-nov-2026): queda como deuda para cuando exista
  la VPS. Falta crear el túnel `cloudflared`, apuntar `pippop.shop` a él, arrancar Caddy con
  `PIPPOP_DOMAIN=http://:8081` y comprobar de punta a punta que la pasarela recibe la IP real
  (`CF-Connecting-IP`) y que la IP de la VPS no se ve. Pasos en `../../server/docs/vps.md`, §5. No
  bloquea el cierre del resto del sprint.
- **Última versión de Demonis** (decisión del usuario, 11-nov-2026): antes de contratar la VPS,
  mirar si hay una versión de Demonis posterior a la 1.14.8 (el 11-nov upstream anunció una en
  Discord). Si la hay, el usuario pasa el zip y se trae lo útil del servidor como en el S08
  (`../../server/sprints/S08-upstream-1-14-8.md`): arreglos, conexiones a MariaDB, guardados
  simultáneos y datos de Frigost; nada de dimensiones, Torre ni interfaz. Sin versión nueva, no
  hay nada que hacer.

## Comprobaciones

- `pnpm check`, `pnpm test:ui` y `./gradlew build detekt` en verde.
- Partida completa en la URL pública desde un equipo sin nada instalado.
- La lista de QA a mano de `../docs/qa-release.md` recorrida y marcada en el informe.
- Una donación de prueba en el entorno de pruebas del proveedor llega como puntos a la cuenta.
- Una contraseña en claro de la base pasa a hash al entrar, y la sexta contraseña mala seguida
  se rechaza sin consultar la base.
- `grep -ri electron` en `client/` solo devuelve historia (informes y decisiones).
