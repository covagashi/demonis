# Sprint 43: publicación y retirada de Electron

**Estado:** PENDIENTE. Fase W9. **Depende de:** sprints 37 a 42.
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
- **T2. Registro de cuentas** desde la web si no existe ya un camino (el panel PHP de `Demonis/`
  lo tiene: enlazarlo o portarlo).
- **T3. Retirar Electron**: borrar `apps/desktop/src/main`, el preload, el actualizador, el
  importador de Héroes del Flash, `electron-builder` y sus dependencias. Lo que use el renderer pasa
  a `apps/web`.
- **T4. Documentación**: `../AGENTS.md`, `../docs/ARCHITECTURE.md`, `../docs/ipc.md`,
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

## Comprobaciones

- `pnpm check`, `pnpm test:ui` y `./gradlew build detekt` en verde.
- Partida completa en la URL pública desde un equipo sin nada instalado.
- La lista de QA a mano de `../docs/qa-release.md` recorrida y marcada en el informe.
- Una donación de prueba en el entorno de pruebas del proveedor llega como puntos a la cuenta.
- `grep -ri electron` en `client/` solo devuelve historia (informes y decisiones).
