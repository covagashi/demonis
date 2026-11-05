# Informe del sprint 42: donaciones

**Estado:** PARCIAL (5-nov-2026). Todo hecho y probado contra el Docker con avisos simulados de
Ko-fi. Falta el pago de prueba real, que espera el token y la URL de Ko-fi del usuario (sección
«Pendiente»). Ejecutor: Opus 5.5 (orquestador, servidor); `s42_cliente` (Sonnet 5.5) hizo el
protocolo, el estado y la UI del cliente con la especificación cerrada de `../../docs/donaciones.md`.

## Decisiones

| Pregunta del sprint | Decisión | Origen |
|---|---|---|
| 1. Proveedor | Ko-fi | Usuario (5-nov-2026: «yo tengo ko-fi. avanza») |
| 2. Puntos por euro | 100 por euro, lineal, sin escalones (`donations.points_per_euro`) | Heurística: un cosmético de 400 puntos cuesta 4 euros y no se premia gastar más |
| 3. Qué hay en la tienda | Solo apariencia: 23 coiffes, 5 capas y 1 escudo Polykrome sin efectos de combate, el Mimibiote y la poción de cambio de sexo. Fuera mascotas, Dofus, runas, Ogrines, ficha de Gladiatrool, Obvijevan y montura | Heurística: el sprint dice «sin ventaja»; los huecos de personaje quedan para otro sprint |
| T4 (devoluciones) | Ko-fi no avisa de devoluciones por webhook: comando de admin `.donacion devolver <id>` | Limitación del proveedor |
| Cómo se identifica la cuenta | Código de apoyo `PIP-XXXXX` (id de cuenta en base 32 con control) en el mensaje de Ko-fi; si no hay, el correo si coincide con una sola cuenta; si no, pendiente y `.apoyo <id de transacción>` | Ko-fi no deja pasar datos propios en el enlace |

## Qué se hizo

- **T1. Webhook** (`server/game/src/feature/donations/`): el game escucha `POST /kofi` en
  `127.0.0.1:9104` (HTTP del JDK, como las métricas) y Caddy lo publica (`docker/caddy/Caddyfile`).
  `Kofi.kt` lee el `data` del form, comprueba el `verification_token` en tiempo constante y calcula
  los puntos (`Tip`, `Donation`, `Subscription` y `Shop Order` en euros, redondeo hacia abajo; la documentación de Ko-fi llama `Tip` a las donaciones). `DonationService`
  registra cada aviso una vez (`INSERT IGNORE` por `kofi_transaction_id` en
  `demonis_login.pippop_donations`), busca la cuenta, suma y avisa; al arrancar suma las que una
  caída dejó registradas sin sumar. Cada paso deja una línea en `audit.donations`, sin correo ni
  mensaje. `GamePoints` suma por el `Account` en memoria (bajo su cerrojo) cuando está cargado y por
  SQL si no, para que la caché de puntos del game no pise la donación.
- **T2. Botón «Apoyar»**: en el menú «+» del HUD (filas «Tienda» y «Apoyar») y en la pantalla de
  servidores (solo si el build tiene `PIPPOP_KOFI_URL`). La ventana de apoyo explica las donaciones,
  enseña el código grande con «Copiar» y abre Ko-fi en una pestaña nueva. Paquetes nuevos `EYC`
  (código y URL al entrar), `EYP` (saldo) y `EYD` (donación recibida, con tostada «Gracias por tu
  apoyo»). Si llega estando fuera, se avisa al entrar.
- **T3. Tienda de cosméticos**: `Boutique.isCosmetic` filtra la lista al cargarla y la compra
  comprueba `Boutique.sells`, así que no hace falta tocar `item_template`. La compra va bajo el
  cerrojo de la cuenta y manda el saldo nuevo. Panel «Tienda de Pippop» con saldo, precios en
  puntos, nota de que todo es apariencia y aviso de saldo negativo.
- **T4. Devoluciones**: `.donacion devolver <id>` resta los puntos aunque el saldo quede negativo
  (`Boutique.canAfford` no deja comprar con saldo negativo). También `.donacion ver` y `.donacion
  asignar <id> <cuenta>`, para quien tiene el comando `POINTS`.
- **T5. Tests**: `server/game/test/feature/donations/DonationsTest.kt` (10): código de apoyo, token
  válido e inválido, sin token configurado, cuerpo roto, pago repetido, correo y pendiente
  reclamada, tipos y monedas ignorados, devolución con saldo negativo y compra sin saldo,
  recuperación tras una caída, redondeo y filtro de la tienda. En el cliente, parsers (`EY`, `EYP`,
  `EYD`, `EYC`), reducers, `PointsShop`, `DonationNotice` y el golden
  `fixtures/golden/demonis/donations-shop.jsonl`, capturado del servidor real.
- Documentación: `../../docs/donaciones.md` (flujo, comandos, configuración, protocolo y datos),
  `../../docs/telemetria.md` (la tabla nueva, base de la página de privacidad del sprint 43),
  `docs/CONTRACTS.md` (C3 y C4) y `server/tools/smoke/README.md`.

## Comandos y resultados

- `cd server && ./gradlew build detekt`: verde; `DonationsTest` 10 de 10.
- `cd client && pnpm check`: verde, 480 ficheros y 3886 tests.
- Docker (`docker compose up -d --build login game`, `20-migrations.sql` aplicado):
  - `curl` a `127.0.0.1:9104/kofi`: token malo 401; aviso con `PIP-33` 200 y la cuenta 3 pasa a
    500 puntos; el mismo aviso otra vez 200 y no suma (`Ko-fi repetido` en el audit); sin código ni
    correo conocido, `pendiente`.
  - `uv run server/tools/smoke/demonis_donations_smoke.py`, dos veces seguidas: `OK donaciones:
    webhook, repetido, token, aviso al entrar, pendiente reclamada, tienda solo apariencia, compra,
    devolución, compra sin saldo`, y el saldo queda como estaba.
  - `docker run caddy:2.10.0-alpine caddy validate`: `Valid configuration`.
- Capturas (Chromium, réplica de `hud-world.jsonl` con los paquetes reales de la tienda), revisadas
  por mí: `sprint-42/tienda-linux.png` (tienda con la tostada de la donación) y
  `sprint-42/apoyo-linux.png` (ventana de apoyo con el código).

## Desviaciones

- No hay «menú del juego» con opciones y salir: «Tienda» y «Apoyar» van en el menú «+», con iconos
  provisionales de `demonis/commands/buttons/`.
- El texto de la ventana de apoyo dice «100 puntos» por euro; si cambia `points_per_euro` hay que
  cambiar la clave `panels.support.*` de `es.json`.
- Las traducciones al francés de las claves nuevas son de `s42_cliente`, sin revisar.
- `demonis_donations_smoke.py` no está en `run_all_demonis.sh` porque necesita el token de prueba
  en `game/config.properties`.

## Pendiente

Deuda para cuando el juego funcione en la VPS (usuario, 5-nov-2026): es la T7 del sprint 43.

- Pago de prueba real: el usuario pasa el **Verification Token** (Ko-fi, Settings > API) y la URL de
  su página. Se ponen en `donations.kofi.token` y `donations.kofi.url` (o `DONATIONS_KOFI_TOKEN`), y
  `PIPPOP_KOFI_URL` en el build web. En Ko-fi, Webhook URL `https://<dominio>/kofi` y «Send Single
  Donation Test»: el aviso de prueba de Ko-fi trae un `kofi_transaction_id` real, llega como
  pendiente (no lleva código) y se puede asignar con `.donacion asignar`. Después, comprar un
  cosmético y verlo en el personaje.
