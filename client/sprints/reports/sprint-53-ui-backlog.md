# Sprint 53: huecos de la parte de interfaz, para pegar en `docs/backlog.md`

Los cinco están RESUELTOS el 11-nov-2026 en el sprint 53 (informe: `sprint-53-ui.md`). Texto de cada entrada:

- **H74 (P2), FightOptionButtons, `fS` en el turno: no se pueden bloquear los espectadores con la pelea
  empezada. RESUELTO (11-nov-2026, sprint 53).** `FightOptionsButton.tsx` tiene la casilla «Bloquear
  espectadores» durante la pelea, solo para quien la inició (`selectIsFightInitiator`: primer jugador de su
  equipo en los `GM`, porque el servidor solo atiende `fS` al iniciador, `fight/Fight.java:2910-2913`) y no
  para el espectador. Activarla pide confirmación (`FIGHT_OPTION_SPECTATOR`, porque echa a quien ya mira);
  desactivarla no. Usa la intención `fightOption` (`spectators`). Tests de componente en
  `apps/web/test/renderer/fight/panels.test.tsx` y del selector en `test/selectors/fightInitiator.test.ts`.

- **H76 (P2), Buff y BuffInfos: los objetos de bonificación no se ven. RESUELTO (11-nov-2026, sprint 53).**
  `selectBuffItems` (`selectors/inventory.ts`: posiciones 20 a 27 y 66 a 74), `hud/BuffBar` con `ItemSlot`,
  globo con el nombre y clic que abre `ItemSheetWindow` con los efectos del ejemplar, montada por
  `ActiveBuffBar` en `hudRight`. Opción `display.buffBar` (por defecto visible, importada de la `Buff` de
  Héroes Flash) en Opciones y atajo `toggleBuffs` (`Mayús+6`, ya registrado y sin consumidor; se reutiliza en
  lugar de crear `toggleBuffBar`). No se pinta en pelea. Capturas `sprint53-buff-bar` y `sprint53-buff-sheet`.
  La entrada de `panels-map.json` de «Buff» (emparejada con los estados de pelea) y la nota de `panels.md`
  («sin conmutador `toggleBuffs`») quedan obsoletas; las rehace la auditoría del sprint 53. La línea del
  backlog sobre `toggleBuffs` (sprint 18) queda resuelta.

- **H77 (P2), CreateCharacter y SpellViewerOnCreate: la vista de hechizos de la creación era solo una lista de
  nombres. RESUELTO (11-nov-2026, sprint 53).** Rejilla de iconos de los hechizos de la clase
  (`screens/ClassSpells.tsx` con `spellIcons.tsx`) en la columna de las clases y, al elegir uno, la ficha
  compacta del nivel 1 (`SpellSheetBody` en modo `compact`: icono, nombre, coste, alcance y descripción) en la
  tarjeta de la clase. Cierra lo que H44 dejó («sin la ficha de cada hechizo»). Captura
  `sprint53-create-spells`; se regeneraron `pregame-create` y `pregame-create-error`.

- **H78 (P2), menú del actor, `hQ<id>`: no se podía expulsar a un visitante de la casa propia. RESUELTO
  (11-nov-2026, sprint 53).** Entrada «Expulsar» (`kickFromHouse`) en `playerMenu` cuando
  `selectIndoorHouse(...).own` (`ActorMenuContext.ownHouse`), con la intención `leaveHouse { id }` existente.
  Test primero en `test/selectors/actorMenu.test.ts`.

- **H79 (P2), GameResult y GameResultLight: el resultado no decía qué retos se cumplieron. RESUELTO
  (11-nov-2026, sprint 53).** `FightState.resultChallenges` (congelado en el `GE`, como `GameIn.as:960`) y
  `SessionState.lastFightChallenges` (tras el `GDM`) alimentan `selectFightResultView(...).challenges`;
  `ResultChallenges` (`fight/shared/resultParts.tsx`) pinta «Bonus de retos:» con el icono y el estado de cada
  reto en la ventana completa y en la compacta (que crece 28 solo si hay retos). Test primero en
  `test/fight/resultChallenges.test.ts`; historias `fight--result-challenges` y
  `fight--result-compact-challenges`; capturas `sprint53-result-full` y `sprint53-result-compact`. Lo que
  H70 dejó anotado queda cerrado.
