# Sprint 48: comercio y oficios

**Estado:** HECHO (10-nov-2026; informe en `reports/sprint-48.md`). Redactado el 10-nov-2026. Fase W11. **Depende de:** nada (sale del sprint 47,
tarea T5 y parte de T7).
**Ejecutor:** OPUS para el taller con cliente (T1) y la fabricación con el banco (T4), que son
ventanas nuevas con estado compartido entre dos jugadores; SONNET para el resto.

## Objetivo

Que todo lo que el Flash ofrece alrededor de los oficios funcione en el navegador: trabajar para
otro jugador en un taller, buscar artesanos, verlos en el mapa, fabricar con el banco, romper
objetos con su ventana propia y abrir la ficha de cualquier objeto con el clic derecho.

Es parte de la puerta de lanzamiento (`../../docs/hoja-de-ruta.md`, fase W11): el juego se publica
cuando la interfaz esté completa.

## Reglas

Las del sprint 47 (`sprint-47-paridad-completa.md`, «Reglas»): cada hueco con su paquete (parser,
emisor, golden y test), su intención, su pantalla y un test de interfaz; `RESUELTO (fecha)` en
`../docs/backlog.md` y fuera de `../docs/parity/exclusions.json`. Ningún botón deshabilitado con
«Disponible en el sprint N». Prueba real contra el Docker con un script del bot siempre que el
servidor lo permita; si no, se anota «sin prueba real» con el motivo.

`AS2/` abrevia `client/.pipeline-cache/loader_as/scripts/__Packages/dofus/`.

## Lectura

- `../docs/backlog.md`, apartado «Sprint 32: huecos de paridad», filas H23, H28, H39, H48 y H58.
- `../docs/parity/review.md`, filas de `panels/craft`, `panels/jobs` y `panels/encyclopedia`.
- Servidor: `../../server/game/src/job/JobAction.kt`, `../../server/game/src/exchange/ExchangePacketHandler.kt`,
  `../../server/game/src/common/SocketManager.kt` (paquetes `E*`).
- Java de referencia: `../../Demonis/02-game/src/game/GameClient.java` (`parseExchangePacket`) y
  `feature/craft/BankCraftRuntime.java:50-93`.
- Cliente: `packages/ui/src/panels/craft/CraftWindow.tsx`, `packages/ui/src/panels/jobs/`.

## Tareas

- **T1. Taller con cliente (H23, P1).** El artesano invita a otro jugador a su taller y fabrica con
  los ingredientes del cliente, que paga y recibe el objeto. AS2: `graphics/gapi/ui/SecureCraft.as`
  y `aks/Exchange.as`. Hay que reproducir las dos vistas (artesano y cliente), la casilla del pago,
  la del pago solo si sale bien y la confirmación de los dos lados. Prueba real con dos cuentas del
  bot (`dctest1` artesano, `dctest2` cliente).
- **T2. Libro de artesanos y modo público (H39).** `EJ`, `Ej` y `EW` C→S. Ventana `CrafterList`
  con filtro por oficio y nivel, y ficha `CrafterCard` con «Mensaje privado» e «Ir a su lado» si el
  servidor lo da. Botón «Modo público» en la ficha del oficio (`StatsJob`). AS2:
  `graphics/gapi/ui/CrafterList.as`, `CrafterCard.as`.
- **T3. Icono de artesano sobre el actor (H28).** Con el modo público activo, el actor lleva el
  icono del oficio encima, como en el Flash. Necesita que el mundo sepa qué actores son artesanos
  públicos (`EW` S→C o el campo del `GM`, según el Java). Captura del mundo con el icono.
- **T4. Fabricación con el banco (H58).** `YCF|S`, `YCF|C|<sesión>|<seq>|<plantilla>|<n>|<firma>`,
  `YCF|X|<sesión>` y la respuesta JSON. Fila nueva en `../docs/parity/protocol.md`, parser JSON con su
  golden, intención `bankCraft` y modo «Bolsa y banco» en `CraftWindow.tsx`. Solo se ofrece cuando
  el servidor tiene `craft-bank/enabled`; si está apagado en el Docker de pruebas, se enciende para
  la prueba real y se apaga al acabar.
- **T5. Rotura y ficha de objeto (H48).** Ventana propia de rotura para la skill 181 (AS2:
  `graphics/gapi/ui/Decraft.as`), con la lista de runas posibles. Clic derecho sobre cualquier
  objeto (inventario, banco, intercambio, HDV, chat) abre la ficha completa (AS2: `ItemViewer.as`,
  `ItemUtility.as`): efectos, condiciones, panoplia y receta.

## Comprobaciones

- `pnpm check` en verde; goldens nuevos de `EJ`, `Ej`, `EW`, el taller con cliente y `YCF`.
- Bot: taller con dos cuentas de principio a fin (invitar, poner ingredientes, pagar, fabricar).
- Bot: `YCF` con el banco del personaje de prueba; el objeto aparece en la bolsa.
- `pnpm test:ui` con capturas de las ventanas nuevas revisadas.
- H23, H28, H39, H48 y H58 marcados `RESUELTO` en el backlog.

## Preguntas abiertas

Ninguna al redactarlo. Si el servidor no manda algún dato que el Flash enseña, se aplica la regla
del sprint 47: se quita con la cita del Java y se anota en `../docs/decisions.md`.
