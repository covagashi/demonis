# Donaciones de Pippop

Sprint 42 (5-nov-2026). Pippop se sostiene con donaciones en Ko-fi. Cada donación da puntos de cuenta
que se gastan en la tienda en cosméticos sin ventaja en el juego. No se vende nada directamente: el
arte es de Ankama.

## Decisiones (5-nov-2026)

| Pregunta | Decisión | Quién |
|---|---|---|
| Proveedor | Ko-fi (el usuario ya tiene cuenta) | Usuario |
| Puntos por euro | 100 puntos por euro, lineal, sin escalones ni bonificaciones (`donations.points_per_euro`) | Heurística: un cosmético de 400 puntos cuesta 4 euros y no premia gastar más |
| Qué hay en la tienda | Solo apariencia: coiffes, capas y escudos Polykrome sin efectos, el Mimibiote y la poción de cambio de sexo. Fuera mascotas, Dofus, runas, Ogrines, fichas de Gladiatrool, Obvijevan y monturas | Heurística: el sprint dice «sin ventaja»; las comodidades (más huecos de personaje) quedan para otro sprint |
| Devoluciones | Ko-fi no avisa de las devoluciones por webhook: se registran a mano con `.donacion devolver` | Limitación del proveedor |

## Cómo llega una donación

1. El jugador abre «Apoyar» (pantalla de servidores o menú del juego). En el juego ve su **código de
   apoyo** (`PIP-XXXXX`) y un enlace a la página de Ko-fi.
2. Dona en Ko-fi y escribe el código en el mensaje (vale aunque el mensaje sea privado).
3. Ko-fi manda un `POST` a `https://<dominio>/kofi` con `application/x-www-form-urlencoded` y un campo
   `data` que es un JSON (`verification_token`, `message_id`, `kofi_transaction_id`, `type`, `amount`,
   `currency`, `from_name`, `message`, `email`, `is_public`, `timestamp`...).
4. El game recibe el aviso en un HTTP propio solo en `127.0.0.1` (`donations.http.port`, 9104 por
   defecto), al que llega por el Caddy con TLS (`server/docker/caddy/Caddyfile`, ruta `/kofi`). Comprueba `verification_token` (Ko-fi no
   firma: el token es el secreto compartido) con una comparación de tiempo constante.
5. Guarda la donación en `demonis_login.pippop_donations`, idempotente por `kofi_transaction_id`
   (clave única). Un aviso repetido no suma dos veces.
6. Busca la cuenta: el código de apoyo en el mensaje; si no hay, el correo de Ko-fi si coincide con el
   de una sola cuenta. Si no encuentra ninguna, la donación queda **pendiente**.
7. Suma los puntos (`accounts.points`) y, si el jugador está conectado, se lo dice al momento
   (`EYD`). Si no, al entrar al juego.

Suman por su importe en euros los tipos `Tip` (el `Donation` de antes), `Subscription` y
`Shop Order`: la página de Pippop es la tienda de Ko-fi (`https://ko-fi.com/covaga/shop`). Los
`Commission` y las otras monedas se guardan como `ignorada` para revisarlos a mano. Si una compra de
la tienda llega sin mensaje, la cuenta sale del correo o la donación queda pendiente.

## Comandos

- `.apoyo`: enseña el código de apoyo y el saldo.
- `.apoyo <id de transacción de Ko-fi>`: reclama una donación pendiente (la que llegó sin código). El
  id está en el recibo de Ko-fi.
- `.donacion lista [pendientes|acreditadas|devueltas|ignoradas|cuenta <nombre>|<nombre en Ko-fi>]`
  (admin): las 10 más recientes con su id. Así se encuentra el id de una devolución (por el nombre
  del donante, que es el mismo que enseña Ko-fi) o de una pendiente.
- `.donacion asignar <id> <cuenta>` (admin): asigna una pendiente a una cuenta.
- `.donacion devolver <id>` (admin): marca una donación como devuelta y resta sus puntos. El saldo
  puede quedar negativo; con saldo negativo no se puede comprar.
- `.donacion ver <id>` (admin).

## Configuración (`server/game/config.properties`)

```properties
donations.enabled = true
donations.kofi.token = <Verification Token de Ko-fi, en Settings > API>
donations.kofi.url = https://ko-fi.com/<usuario>
donations.points_per_euro = 100
donations.http.port = 9104
```

En Ko-fi, Settings > API > Webhook URL: `https://<dominio>/kofi`. También vale
`https://pippop.shop/kofi.php`, la URL del servidor antiguo que ya tiene puesta la cuenta: Caddy la
manda al mismo sitio, así que al pasar el dominio al servidor nuevo no hay que tocar Ko-fi. Con `donations.kofi.token` vacío
el endpoint contesta 503 y no registra nada. Con `donations.kofi.url` vacía el cliente enseña el
código pero no el botón «Abrir Ko-fi». En el cliente web, `PIPPOP_KOFI_URL` (al construir) pone el
botón «Apoyar a Pippop» en la pantalla de servidores.

Prueba de punta a punta contra el Docker: `uv run server/tools/smoke/demonis_donations_smoke.py`
(con `donations.kofi.token=prueba-local`).

## Protocolo (servidor a cliente)

Paquetes nuevos de Pippop; el Flash no los conocía. El servidor los manda solo si las donaciones
están activas.

| Paquete | Cuándo | Contenido |
|---|---|---|
| `EYC<código>\|<url>` | Al entrar al juego con un personaje | Código de apoyo de la cuenta y URL de Ko-fi |
| `ECK20\|1` | Al abrir la tienda (`.boutique` o `.shop`) | Ya existía (`Boutique.kt`) |
| `EY<id>;<efectos>;<puntos>\|...` | Justo después de `ECK20` | Ya existía: plantilla, efectos en formato de objeto y precio en puntos |
| `EYP<saldo>` | Tras `EY`, tras cada compra y tras cada donación | Saldo de puntos de la cuenta; puede ser negativo |
| `EYD<puntos>\|<saldo>` | Cuando llega una donación (o al entrar, si llegó estando fuera) | Puntos sumados y saldo nuevo |

El cliente compra con el `EB<id>|<cantidad>` de siempre (respuesta `EBK` o `EBE`) y cierra con `EV`.
Abre la tienda mandando el comando de chat `.boutique`.

## Datos que se guardan

Tabla `demonis_login.pippop_donations`: id de transacción y de mensaje de Ko-fi, tipo, importe,
moneda, nombre público del donante, cuenta asignada, puntos, estado (`acreditada`, `pendiente`,
`ignorada`, `devuelta`), fechas y si el jugador ya fue avisado. **No** se guardan el correo ni el
mensaje: solo se leen para encontrar la cuenta. Cada donación deja además una línea en el log
`audit` (`donations`), sin correo ni mensaje.
