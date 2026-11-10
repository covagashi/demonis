# Informe del sprint 51: HUD y chat

**Estado:** HECHO (10-nov-2026). Ejecutor: Opus 5.5 (orquestador e implementación de las ocho tareas, sin
subagentes: casi todas tocan `ActiveHud.tsx`, el chat, `WorldView` y el i18n a la vez).

## Qué se hizo

Prueba real con el bot contra el Docker (`tools/bot/scripts/record-sprint51.ts`): Dcuno y Dcdos en el mismo mapa;
Dcuno habla, piensa, manda la carita 5 y se sienta. Graba `fixtures/golden/chat/overheads.jsonl`.

- **T1. Barra rápida con iconos y botón de montura (H32).** Los hechizos ya traían icono desde el sprint 28; los
  objetos de la barra usan ahora el atlas de `@dc/assets-runtime` (`useItemIconResolver`) en lugar de las iniciales.
  Botón «Montura» (herradura nueva en `tools/art/hud-icons.vx.js`) en la fila de menús tras «Gremio», como `_btnMount`
  (`Banner.as:2586-2604`; el sprint decía «junto al chat», decisión 51-4). Abre y cierra la misma ventana que la `D`.
- **T2. Barra móvil (H31).** `MovableBar` (`MovableContainerBar`): los huecos 15 y siguientes de la pestaña del banner
  (`linkMovableContainer`, `Banner.as:2353-2368`; `selectMovableBar`), entre dos asas para arrastrarla, con imán de
  20 px a los bordes, en columna pegada a izquierda o derecha (en fila con 15 huecos o más) y doble clic para plegarla.
  Opciones `display.movableBar` y `display.movableBarSize` (0 a 16, por defecto 5), atajos `toggleMovableBar`
  (`MOVABLEBAR`, `Mayús+4`) y `movableSlot1..16` (`MOVABLEBAR_SH0..15`, sin tecla, decisión 51-2). Posición,
  orientación y plegado por servidor y personaje en la clave nueva `ui.movableBar` del almacén (decisión 51-3). La
  pestaña de la barra pasa a un almacén por sesión que comparten las dos barras.
- **T3. Chat (H33).** Tres tamaños: plegado, normal (390 por 320) y grande (390 por 560), con `chatMinimize`,
  `chatMaximize` y un botón «Agrandar el chat» junto al engranaje. Historial de privados (`/w <nombre> ` de los
  enviados, tope de 50 y puntero como `ChatConsoleParser.as:556-589`) con `whisperHistoryUp/Down`. Autocompletado de
  nombres (`autoCompleteName`, de `ConsoleUtils.autoCompletion`) con Ctrl+→ y Tab sobre grupo, amigos conectados,
  gremio y personajes del mapa (`selectChatNames`); con varios posibles, aviso con la lista (decisión 51-6).
- **T4. Caritas (H34).** Selector de las 15 caritas (`Smileys.as`, `icons/smileys/<n>.svg`) junto al campo del chat;
  intención `useSmiley` (`BS<id>`, emisor y golden), `cS<id>|<carita>` (parser y golden) y la carita de 20 px sobre la
  cabeza durante 3 s (`SmileyOverHead`, `SMILEY_DELAY`), también en pelea; la de un ignorado no sale fuera de pelea.
- **T5. Bocadillos (H57).** Cada `cMK` del canal del mapa con emisor en el mapa y sin pelea en curso deja un bocadillo
  en `ChatState.overheads` (cola de 20 con `seq`); el de pensar (`!THINK!`) y el de emote (`*Sonríe*`) como
  `Chat.as:348-384`. La vista los pinta con la forma de `ank.battlefield.mc.Bubble` (fondo `#FFFFCE`, borde
  `#4B4B4B`, punta abajo, 4 s más 50 ms por carácter) y `BubbleThink` (nube), uno por actor
  (`WorldView.showOverheads`, `useOverheads`). Opción `chat.bubbles` en Opciones > Chat, encendida (maqueta v13).
- **T6. Gestos (H27).** `eUK` se dibuja: `emote<n>` en el modelo del mundo (el clip pasa solo a `emoteStatic<n>`), el
  gesto del `GM` arranca en `emoteStatic<n>`, `eUK|0` lo termina y andar también (el servidor no manda `0` al moverse).
- **T7. Resto de H50.** El nombre al pasar el ratón ya existía desde el sprint 13 (`ActorLayer.setHover`); el
  `StringCourse` del Flash es la ilustración de quien empieza turno (`Game.as:383-390`). `TurnIllustration`: artwork
  grande, nombre y nivel durante 2,4 s en los turnos no pasivos, con la opción `combat.turnIllustration` y el atajo
  `toggleTurnIllustration` (`Mayús+1`) (decisión 51-5).
- **T8. Opciones ocultas (H46).** En `HIDDEN_SETTINGS` solo queda la censura, con su motivo. Transparencia de jugadores: actores al
  60 % (`setSpriteGhostView`) y atajo `toggleTransparency`. Animaciones de pelea: sin efectos de hechizo, crítico ni
  animaciones de golpe y muerte (`withoutFightAnimations`). Ventana de nivel: ya resuelta en el sprint 47 (H41).
  Censura: filtro de `applyInputCensorship` en las líneas de los jugadores y en los bocadillos, solo si el lang lo
  activa, como el Flash. El francés lo activa; el español no (su lista tapa «con» o «pico»), así que la fila sale del
  panel con ese motivo (decisión 51-1; se vio en la captura `hud-actor-menu` regenerada). Además `eU`, `BS`, `cS` y `FJ` salen de `docs/parity/exclusions.json`.

## Comprobaciones

```
pnpm exec tsx tools/bot/scripts/record-sprint51.ts
  Dcdos pinta sobre Dcuno: say «Hola, sprint 51», think «Tengo hambre», carita 5
  gesto de Dcuno en el mundo de Dcdos: emote1
  golden/chat/overheads.jsonl: 14 líneas (9 in)
pnpm check            exit 0; Test Files 478 passed, Tests 4018 passed
pnpm test:golden      Tests 11 passed (golden.test.ts: instantánea nueva de chat/overheads)
pnpm parity           432 filas; 290 ok, 45 sinGolden, 0 falta, 97 excluido, 0 desconocido
pnpm test:ui -- sprint51   3 passed (segunda pasada, capturas estables)
```

Tests nuevos: `packages/game-core/test/state/sprint51.test.ts` (11), `packages/protocol/test/packets/sprint51.test.ts`
(2), `packages/world/test/fight/sprint51.test.ts` (2) y `packages/ui/test/hud/Sprint51.test.tsx` (7).

## Capturas (`apps/web/e2e/visual/sprint51-hud.spec.ts-snapshots/`)

`sprint51-banner` (iconos de objeto y botón de montura), `sprint51-movable-bar`, `sprint51-chat` (grande, con las
caritas), `sprint51-chat-min`, `sprint51-bubble`, `sprint51-think` y `sprint51-turn`. Revisadas una a una: el
bocadillo tapaba la punta con la carita (se subió 22 px), la barra móvil centrada tapaba el chat (se movió bajo el nombre
de la zona) y llevaba marco doble, el botón nuevo del chat cortaba la papelera de la fila de filtros (se movió a la fila
de pestañas) y la ilustración del turno chocaba con «¡Te toca!» (se bajó).

## Desviaciones

- Botón de montura en la fila de menús y no junto al chat (decisión 51-4).
- T7 reinterpretada: `StringCourse` es la ilustración del turno (decisión 51-5).
- Las caritas y los bocadillos no se tiñen ni se recolocan en el borde del mapa como el Flash; siguen al actor.

## Pendiente

Nada del sprint. Sigue el 52 (mundo y contenido).
