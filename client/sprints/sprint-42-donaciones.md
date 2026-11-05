# Sprint 42: donaciones

**Estado:** PARCIAL (5-nov-2026, informe en `reports/sprint-42.md`; falta el pago de prueba real con el token de Ko-fi). Fase W8. **Depende de:** sprint 36.
**Ejecutor:** OPUS para los pagos (verificación y puntos); SONNET para la UI.

## Objetivo

Que el juego se pueda sostener con donaciones (decisión del usuario, 4-nov-2026). Cada donación da
puntos de cuenta que se gastan en la tienda en cosméticos, sin ventaja en el juego. No se vende nada
directamente: el arte es de Ankama.

## Preguntas para el usuario al empezar

1. Proveedor: Ko-fi, Stripe o PayPal (propuesta: Ko-fi o Stripe, que avisan por webhook firmado).
2. Puntos por euro y si hay escalones (por ejemplo, 5, 10 y 20 euros).
3. Qué hay en la tienda: solo apariencia (capas, sombreros de apariencia, mascotas de adorno,
   colores, títulos) o también comodidades sin ventaja (más huecos de personaje).

## Lectura

- `../../server/game/src/kernel/Boutique.kt` (tienda actual, paquete `ECK20`).
- `../../server/game/src/client/AccountWeb.kt` (puntos de cuenta).
- El panel PHP de `../../Demonis/04-Management` si ya gestiona puntos.

## Tareas

- **T1. Webhook**: servicio pequeño (en la pasarela o aparte) que recibe el aviso del proveedor,
  verifica la firma, identifica la cuenta y suma los puntos. Idempotente por id de pago y con un
  registro de cada donación.
- **T2. Botón "Apoyar"** en el cliente (pantalla de servidores y menú del juego) que abre la página
  del proveedor con la cuenta identificada. Mensaje en el juego cuando llegan los puntos.
- **T3. Tienda de cosméticos**: revisar `Boutique`, dejar solo objetos sin ventaja y una UI clara
  con el saldo de puntos.
- **T4. Devoluciones**: si el proveedor avisa de una devolución, se restan los puntos (el saldo
  puede quedar negativo y bloquea compras).
- **T5. Tests**: firma válida e inválida, pago repetido, devolución y compra sin saldo.

## Comprobaciones

- `./gradlew build detekt` y `pnpm check` en verde.
- Pago de prueba en el entorno de pruebas del proveedor: llegan los puntos, se compra un
  cosmético y se ve en el personaje.
