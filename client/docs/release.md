# Despliegue del cliente web (sprint 43)

El cliente es un sitio estático: el build de `apps/web` (HTML, JS y CSS) más los recursos de
`assets-out` publicados para la web (`assets-web/`). Caddy los sirve en la VPS junto a la pasarela
WebSocket (`server/docker/caddy/Caddyfile`): el sitio desde `/srv/web` y los recursos desde
`/srv/assets`, bajo `/assets/`. Cómo está montada la VPS (cortafuegos, túnel de Cloudflare, copias de
seguridad, comprobaciones tras publicar) está en `server/docs/vps.md`.

Script: pendiente de la T1 del sprint 43.

## Pasos

1. Generar los recursos: `pnpm pipeline all` (produce `assets-out/` con `manifest.json`). Solo hace
   falta si cambiaron los SWF o el pipeline.
2. Publicar los recursos para la web: `pnpm pipeline web-publish` lee `assets-out/` y escribe
   `client/assets-web/` (objetos por contenido, trozos del índice y `_index.json`; ver
   `docs/assets-web.md`).
3. Construir el sitio: `pnpm build:web` con `PIPPOP_GATEWAY` (la pasarela pública, `wss://…`) y
   `PIPPOP_ASSETS` (la base de los recursos, `/assets/` por defecto). La salida es `apps/web/dist/`.
4. Antes de subirlo: `pnpm check` y `pnpm test:ui` en verde, y la lista de `docs/qa-release.md`
   recorrida en el navegador.
5. Subir `apps/web/dist/` a `/srv/web` y `client/assets-web/` a `/srv/assets` en la VPS. Los objetos
   de `_o/` no cambian nunca y se quedan, así que subir es barato y volver atrás es posible.
6. Recargar Caddy (`server/docs/vps.md`) solo si cambió el `Caddyfile`. El contenido estático se sirve
   tal cual está en disco.

## Versión visible

El sprint 43 (T1) pide que la pantalla de login muestre la versión publicada y que el cliente avise
«hay una versión nueva, recarga» cuando cambia el índice. Pendiente de esa tarea.

## Variables

| Variable | Para qué |
|---|---|
| `PIPPOP_GATEWAY` | URL de la pasarela WebSocket que compila el build (`wss://` en producción) |
| `PIPPOP_ASSETS` | Base de los recursos del build (`/assets/` por defecto) |
| `PIPPOP_KOFI_URL` | Enlace de donaciones (sprint 42) |
| `PIPPOP_SW` | `0` quita el service worker (solo para pruebas) |

## Volver a una versión anterior

Volver a subir el `dist/` de la versión anterior. Como los objetos de `assets-web/` son por contenido,
los antiguos siguen en el servidor y el sitio anterior funciona sin más pasos.
