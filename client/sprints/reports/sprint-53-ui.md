# Sprint 53: parte de interfaz (H74, H76, H77, H78 y H79)

**Ejecutor:** SONNET (`s53_ui`), 11-nov-2026. Rama `worktree-agent-a20395a86b70fa4d7`. Cinco huecos nuevos de la
auditoría T1a (`H73` y `H75` los lleva otro agente). Todos RESUELTOS; el texto para el backlog está en
`sprint-53-ui-backlog.md`.

## Qué se hizo

### H78: «Expulsar» a un visitante de la casa propia (test primero)

- `ActorMenuContext.ownHouse` (nuevo) y entrada `kickFromHouse` en `playerMenu`
  (`game-core/src/selectors/actorMenu.ts`): «Expulsar» (lang `KICKOFF`) con la intención `leaveHouse { id }`
  existente, solo sobre otro jugador, fuera de pelea y con `ownHouse`. Sin la intención registrada sale
  deshabilitada con «Disponible en breve». Va justo antes de «Intercambiar», como el Flash
  (`GameManager.as:1408-1413`).
- `useActorMenu.ts` calcula `ownHouse` con `selectIndoorHouse(state, lang)?.own` (el Flash usa `Map.isMyHome`,
  que sale de `hL+`/`hP`; aquí es el mismo dato, `world.ownedHouses`).
- Test primero (`test/selectors/actorMenu.test.ts`, «sprint 53 (H78)»). Salida en rojo antes de implementar:

```
FAIL  test/selectors/actorMenu.test.ts > buildActorMenu > sprint 53 (H78): offers Expulsar ... inside the own house
AssertionError: expected undefined to match object { label: 'Expulsar', intent: { …(2) } }
 Tests  1 failed | 11 passed (12)
```

  En verde tras implementar: `Tests 12 passed (12)`.

### H74: «Bloquear espectadores» en el turno

- `selectIsFightInitiator(state)` (`selectors/fight.ts`): el servidor solo hace caso de `fS` a quien lanzó la
  pelea (`fight/Fight.java:2910-2913`, `init0`/`init1`) y ningún paquete dice quién es. Se toma como iniciador
  al primer jugador de su equipo en el orden de los `GM` de colocación (el iniciador va siempre el primero).
  Falso como espectador y fuera de pelea. Test `test/selectors/fightInitiator.test.ts`.
- `FightOptionsButton.tsx`: casilla «Bloquear espectadores» (marcada = `!options.spectators`) solo para el
  iniciador. Marcarla abre un `Dialog` de confirmación (`FIGHT_OPTION_SPECTATOR`, el servidor echa a quien ya
  mira); desmarcarla manda `fS` sin preguntar. La intención `fightOption` (`spectators`) ya existía.
- Desviación: el Flash solo pregunta en los mapas de torneo (`FightOptionButtons.as:138-150`); aquí se
  pregunta siempre, como pedía la tarea, porque bloquear expulsa a los espectadores ya presentes.
- Tests de componente en `apps/web/test/renderer/fight/panels.test.tsx` (iniciador, compañero tardío,
  confirmación, desmarcar sin preguntar). Los dos tests antiguos del botón pasaron a usar un `fight` con
  `fighters` y `options` (el selector los lee).

### H76: barra de objetos de bonificación

- `selectBuffItems` (`selectors/inventory.ts`): posiciones 20 a 27 y 66 a 74, ordenadas por posición.
  Test `test/selectors/buffItems.test.ts`.
- `hud/BuffBar` (`packages/ui`): un `ItemSlot` por objeto con globo (`HudTip`) y clic que abre la ficha. Sin
  objetos no se pinta. Test `packages/ui/test/hud/BuffBar.test.tsx`.
- `ActiveBuffBar` (`apps/web/src/renderer/hud/ActiveHud.tsx`) montada en el hueco `hudRight` de
  `main.tsx`: arriba a la derecha del mundo. La ficha es `showItemSheet` con los efectos del ejemplar
  (el `BuffInfos` del Flash). No se pinta en pelea (el borde derecho es de la línea de turnos); desviación
  menor respecto al Flash, que la deja.
- Opción `display.buffBar` (por defecto `true`, como `Buff:true` del Flash) en Opciones > Gráficos, y el
  atajo ya existente `toggleBuffs` (`Mayús+6`, `BUFF` del lang), que nadie atendía. **Desviación:** la tarea
  hablaba de un atajo `toggleBuffBar`; `toggleBuffs` ya estaba en el registro con la misma tecla y el mismo
  `flashId`, así que se reutiliza (su texto en Atajos pasa a «Mostrar u ocultar la barra de objetos de
  bonificación») en lugar de duplicarlo. La opción `Buff` de Héroes Flash se importa ahora a `display.buffBar`.

### H77: hechizos de la clase en la creación

- `SpellSheetBody` (extraído de `SpellSheetWindow`, exportado desde `@dc/ui`) con modo `compact`: icono,
  nombre, coste, alcance y descripción del nivel 1 (lo que enseña `SpellViewerOnCreate.as:295-315`), sin
  selector de nivel ni efectos. La ventana del recaudador sigue igual.
- `screens/ClassSpells.tsx` (`useClassSpells`, `ClassSpellsGrid`, `ClassSpellSheet`): rejilla de iconos con
  `spellIcons.tsx` (atlas `spellicons/up-64` o icono suelto de los modernos) y ficha del elegido. La elección
  se olvida al cambiar de clase. `ShellAssets.baseUrl` (opcional) da la base de los iconos.
- Ajuste de diseño: la rejilla va en el hueco libre de la columna izquierda (diez por fila, los 21 hechizos
  de una clase caben en tres) y la ficha compacta sustituye al `<details>` de la tarjeta de la clase, porque la
  tarjeta no tiene sitio para rejilla y ficha juntas.
- Las capturas `pregame-create` y `pregame-create-error` (`preGame.spec.ts`) se regeneraron por este cambio
  (solo `-ui-linux`).
- Test `apps/web/test/renderer/screens/ClassSpells.test.tsx`.

### H79: «Bonus de retos» en el resultado (test primero)

- `FightState.resultChallenges` (congelado en el `GE`, como `GameIn.as:960`, `challenges.deepClone()`) y
  `SessionState.lastFightChallenges` (copia al llegar el `GDM`, junto a `lastFightResult`). Las instantáneas
  de `test/scenarios` se regeneraron: el diff son solo líneas añadidas (`resultChallenges`,
  `lastFightChallenges`; en `fight.test.ts.snap` el reto 18 cumplido de `fight-pvm`).
- `selectFightResultView(...).challenges` (`FightResultChallenge[]`: tipo, estado, bonus de XP y de botín).
- `ResultChallenges` (`fight/shared/resultParts.tsx`): «Bonus de retos:» con el icono de cada reto
  (`icons/challenges/<g>.svg` por `challengeInfo`), verde si `ok`, rojo y apagado si `ko`, y globo con nombre,
  estado y bonus. En la ventana completa va bajo el resumen; en la compacta, una fila de 28 bajo las cajas
  (el panel pasa de 82 a 110 solo si hay retos).
- Historias del catálogo `fight--result-challenges` y `fight--result-compact-challenges`.
- Test primero (`test/fight/resultChallenges.test.ts`). Salida en rojo antes de implementar:

```
FAIL  test/fight/resultChallenges.test.ts > ... > freezes the challenges of the fight when GE arrives
FAIL  test/fight/resultChallenges.test.ts > ... > keeps them after GDM clears the fight, and is empty without challenges
AssertionError: expected undefined to deeply equal [ { type: 2, status: 'ok', …(2) } ]
```

  En verde tras implementar: `Tests 2 passed (2)`. También `packages/ui/test/fight/result.test.tsx` (ventana y
  compacta, con y sin retos).

## Comandos y resultados

- `pnpm check`: exit 0 (biome, check-tokens, check-i18n, `pnpm -r exec tsc --noEmit`, dependency-cruiser, knip
  y vitest: 489 archivos, 4085 tests en verde).
- `pnpm --filter @dc/ui test:visual` (catálogo): 95 pasan, con las dos capturas nuevas de las historias.
- `test:ui` en modo réplica, con un `vite preview` propio en otro puerto (el 5176 lo tenía vivo el árbol
  principal y habría servido su build): `sprint53-ui.spec.ts` (3 tests), `preGame.spec.ts` (3),
  `hud.spec.ts` (4), `fightHud.spec.ts` (3), `sprint21-inventory`, `fight.spec.ts` (6),
  `sprint34-tactic-fight`, `sprint29-companion`, `sprint18-fight` (solo la réplica) y `sprint30`: todo en
  verde salvo `sprint30: music follows the primary...`, que entra en un servidor real (necesita el Docker).
- No se levantó Docker.

## Capturas (`apps/web/e2e/visual/sprint53-ui.spec.ts-snapshots/`, sufijo `-ui-linux`, todas revisadas)

- `sprint53-buff-bar`: la barra con tres objetos (maldición, caramelo del sabio, tónico) y el globo del primero.
- `sprint53-buff-sheet`: la ficha del caramelo del sabio abierta desde la barra.
- `sprint53-create-spells`: creación con la rejilla de 21 hechizos del Yopuka y la ficha compacta de Presión.
- `sprint53-result-full` y `sprint53-result-compact`: resultado con el reto 18 cumplido.
- `packages/ui/visual/__screenshots__/fight--result-challenges-linux.png` y
  `fight--result-compact-challenges-linux.png`: catálogo con tres retos (cumplido, fallido, cumplido).

## Dudas abiertas

- H74: el iniciador se deduce del orden de los `GM`. Si el iniciador abandona la pelea, el siguiente jugador de
  su equipo pasaría a verse como iniciador y la casilla le saldría; el servidor lo ignoraría. Un `Go` con el id
  del iniciador (`leaderId`) lo resolvería si algún día hace falta.
- H76: la barra se oculta en pelea. Si se quiere como el Flash, habría que moverla para no pisar la línea de
  turnos.
- Capturas de Windows y macOS pendientes (T5 del sprint 53): solo se generó `-linux`.
