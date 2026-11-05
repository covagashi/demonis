# Informe del sprint 43: publicación y retirada de Electron

**Estado:** PARCIAL (5-nov-2026). Hecho y probado en local todo lo que no necesita la VPS, que el
usuario aún no ha contratado (será un Netcup VPS Lite). Lo pendiente está en «Pendiente con la
VPS». Ejecutor: Opus 5.5 (orquestador); `s43_server` y `s43_t3` y `s43_web` (Sonnet 5.5) y
`s43_t4` (Haiku) en worktrees propios.

## Decisiones

| Pregunta | Decisión | Origen |
|---|---|---|
| 1. Hosting | VPS barata de unos 5 euros con la IP oculta: Netcup VPS Lite (Hetzner descartado por precio, OVH VPS-1 sin existencias), detrás de un túnel de Cloudflare | Usuario (5-nov-2026) |
| 2. Web abierta o por invitación | Abierta, con la seguridad necesaria: nace la T8 | Usuario (5-nov-2026) |
| Panel de administración | No se publica: solo por túnel SSH. Traducción al español en el sprint S09 | Usuario (5-nov-2026, opción 2) |
| Textos del juego en francés | Sprint 46 nuevo (clases modernas, bestiario, lang y servidor) | Usuario (5-nov-2026) |
| Contacto de las páginas legales | Discord https://discord.gg/3XDhuAxR9V | Usuario (5-nov-2026) |
| Túnel de Cloudflare | Deuda técnica hasta tener la VPS | Usuario (5-nov-2026) |
| Contraseña | bcrypt coste 10; de 8 a 32 caracteres (el cliente Dofus la cifra con una clave de 32) | Heurística y límite del protocolo |
| Fuerza bruta | 5 fallos en 15 minutos bloquean 15 minutos la cuenta o la IP; mismo `AlEf` que una contraseña mala | Heurística: el Java no tiene un código propio |

## Qué se hizo

- **T1.** Versión y commit en el login; `version.json` en cada build y aviso «Hay una versión
  nueva» (al arrancar, cada 10 minutos y al volver a la pestaña; nunca recarga solo). Script
  `client/scripts/deploy-web.mjs` (build, `web-publish`, `rsync` con `index.html` y `version.json`
  al final, recarga de Caddy; `--dry-run` y destino `local:`).
- **T2.** `POST /register` en el login (`127.0.0.1:9105`, publicado por Caddy) con validación,
  bcrypt, Turnstile opcional y límites (3 cuentas por IP y día, 60 por hora). Formulario «Crear
  cuenta» en el login. Probado de punta a punta contra el Docker (`sprint43-register-live.spec.ts`).
- **T3.** `apps/desktop` y Electron borrados; el renderer vive en `apps/web`. Fuera también
  `tools/release` y su workflow.
- **T4.** Documentación del cliente web; `docs/ipc.md` pasa a `docs/bridge.md`.
- **T5.** `server/tools/backup/backup.sh` y `restore.sh`. Restauración probada contra el Docker:
  `accounts` 16 = 16, `players` 24 = 24, `world.entity.objects` 386032 = 386032.
- **T6.** `/privacidad` y `/donaciones`, estáticas, enlazadas desde el login, el registro y la
  ventana «Apoyar».
- **T8.** Contraseñas con bcrypt y migración perezosa de las filas en claro; freno a la fuerza
  bruta; Caddy toma `CF-Connecting-IP` solo de Cloudflare o del túnel local; MariaDB en
  `127.0.0.1`; guía `server/docs/vps.md` (SSH con clave, cortafuegos, actualizaciones, túnel,
  cuentas de prueba que hay que inutilizar antes de abrir).
- `test:ui` en verde: las 19 capturas del catálogo de `@dc/ui` estaban sin regenerar desde el
  29-oct (banner e iconos del HUD) y el menú «+» tiene 6 entradas desde los sprints 28 y 42.

## Comprobaciones

- `pnpm check`: 455 ficheros, 3751 tests en verde.
- `pnpm test:ui`: 93 capturas del catálogo y `126 passed, 1 skipped` (el SSIM informativo de
  Frigost), con el Docker para los en vivo.
- `./gradlew build detekt`: `BUILD SUCCESSFUL`; 42 tests del login nuevos.
- `caddy validate` con `localhost`, `http://:8081` y `pippop.shop`.
- `grep -ri electron` en el código de `client/`: solo historia (comentarios que citan el
  transporte retirado y `electron-to-chromium`, dependencia de browserslist).

## Pendiente con la VPS

- Despliegue real con `deploy-web.mjs` por SSH y partida completa en `https://pippop.shop` desde un
  equipo sin nada instalado.
- Túnel de Cloudflare (deuda técnica) y Turnstile con una clave real.
- Cortafuegos, SSH con clave y actualizaciones automáticas en el sistema real.
- Copia de seguridad programada en la VPS y copia fuera de ella.
- T7 (Ko-fi en la VPS: token, URL, prueba de donación, pago real y compra).
- La lista de QA a mano de `../docs/qa-release.md`.
