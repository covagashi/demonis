# Sprint 29, T4: diario de misiones y botón `.fouiller`

Fecha: 25-oct-2026. Ejecutor: `s29_t4` (Sonnet). Estado: HECHO.

## Qué se hizo

- `QuestJournalWindow` (`packages/ui/src/panels/quests/*`): ventana «Misiones» de 820×580 (tamaño y posición de la maqueta, `initialPosition {200, 30}`, atajo `Q`).
  Pestañas «En curso» y «Terminadas» con contador; lista (7 filas por página) con nombre, etapa actual y barra de progreso; detalle con barra «N de M objetivos», pastillas de etapa
  (anterior en verde, actual resaltada, siguiente), «Etapa actual» con la descripción sin los marcadores `{tipo::texto}`, objetivos con casilla (hecho tachado, primero pendiente en negrita),
  botón de coordenadas y «Recompensa de la etapa» (XP, kamas y objetos con icono de 32; sin nada, «Objetos o acceso»).
  Estados: cargando (esqueleto sin `QL`), vacío (un mensaje por pestaña), error (5 s sin `QL`, con «Reintentar»), normal y desactualizado (`stale`: icono de refresco girando en la cabecera hasta el siguiente `QL`).
- Host `apps/desktop/src/renderer/panels/QuestsHost.tsx`: abre y cierra con el botón «Misiones» (ahora habilitado) y con `Q`; llama `questsOpen` al abrir y `questsClose` al cerrar o cambiar de sesión,
  siempre sobre la sesión que abrió (`useActiveSessionHandle`). Montado en `main.tsx`.
- `FrigostSearchButton` (`packages/ui/src/hud/FrigostSearchButton/*`): botón redondo de 40 con lupa, justo encima del menú «+» (`right 16`, `top -77`). Llama `searchSpot`; con `aria-disabled` y sin efecto en combate.
  `Banner` gana la prop opcional `frigostSearch`; `ActiveHud` la rellena.
- Visibilidad (`packages/game-core/src/quests/frigostSearch.ts`, `selectFrigostSearchVisible`): mapa de Frigost o misión de Frigost (ids 530 a 778) en curso en `QL`.
- Textos en `es.json` (`hud.frigost.*`, `panels.quests.*`, insertados tras `hud.plus.claimable`).
- Tests nombrados: `QuestJournalWindow splits running and done`, `QuestJournalWindow position link sets flag`, `QuestJournalWindow refreshes when stale` (`packages/ui/test/panels/QuestJournalWindow.test.tsx`)
  y `FrigostSearchButton disabled in fight` (`packages/ui/test/hud/FrigostSearchButton.test.tsx`), más los de error a 5 s, vacío, selección automática y visibilidad (`packages/game-core/test/quests/frigostSearch.test.ts`).
- Capturas `sprint29-quests.png` y `sprint29-quests-empty.png` (`apps/desktop/e2e/visual/sprint29-quests.spec.ts`, réplica de `fixtures/scenarios/sprint29-frigost.jsonl`; la vacía con una copia con `QL+` y sin `QS`).
  Un tercer test comprueba que el enlace de posición abre el mapa del mundo.

## Id de Frigost en `lang.maps`

El lang es **no tiene superárea de Frigost**: `MA.sua` solo trae `0` (Continente Amakneano) y `3` (Zona de salida). Las 75 subáreas de la isla (800 a 837 y 1100 a 1136) cuelgan del **área 48**
(`MA.sa[sub].a === 48`, nombre `"null"`), y los mapas se enlazan con `MA.m[mapa].sa`. El botón se decide por el área 48 (`FRIGOST_AREA_ID`).

## Desviaciones y diferencias aceptadas frente a la maqueta y al texto de T4

- **Tamaño y posición**: manda la maqueta (820×580, columna de 270, ventana arriba para no tapar los botones del banner) sobre el 760×560 y la columna de 300 del texto.
- **Sin campo de búsqueda ni paginador salvo con más de 7 misiones**: la maqueta no los dibuja; aparecen (búsqueda plegada sin tildes, 7 filas por página) cuando la pestaña supera 7. El texto de T4 pedía 11 filas de 36; la maqueta trae filas de tres líneas.
- **Pastillas de etapa sin numerar** («1. Almae…» en la maqueta): el `QS` solo da la etapa anterior, la actual y la siguiente por nombre, no su posición. Se pintan las que hay (anterior en verde, actual, siguiente) y no aparecen si la misión no tiene etapas vecinas.
- **Etapa actual en la lista**: solo de las misiones con `QS` ya cargado (solo se pide el de la misión abierta); el resto sale sin etapa y con la barra vacía. Es la regla «si está cargada» de T4. `QuestListItem` gana `stepName` y `progress` (aditivo, `game-core/quests/questView.ts`).
- **Botones «Etapa anterior/siguiente»** del texto de T4: sustituidos por las pastillas de la maqueta (informativas).
- **Recompensas de objetos**: icono de 32 del atlas (`JobItemIcon`, del host) en una caja propia, no `ItemSlot` (que pide URL de icono y no admite un nodo). Cantidad y nombre al lado.
- **Textos del lang sin traducir** (por ejemplo «Rapporter 40 Graine de Pois…», «null (La Bourgade)»): el lang es de Frigost trae francés y nombres `"null"`; no es de T4. Una etapa con nombre `"null"` cae al nombre de la misión.
- **Enlace de posición**: pone la bandera del minimapa (`setMapFlag`, la misma función que los enlaces `[x,y]` del chat) y, como dice la maqueta, abre el mapa del mundo con esa casilla marcada y centrada.
  Para ello `WorldMapWindow` gana la prop opcional `initialPin` y `WorldMapHost` lee un estado nuevo (`panels/worldMapPin.ts`, por sesión, con `nonce`); se suelta al cerrar el mapa. El resto del mapa no se ha tocado.
  La capa de «misiones en curso» del mapa del mundo sigue vacía (`NO_QUESTS` en `selectWorldMapView`): no es de T4.
- **Botón `.fouiller`**: se apila sobre el «+» (no a su izquierda) porque a la izquierda ya están los botones de menú. Visible y deshabilitable según lo pedido.
- **Atajo `Q`**: hook propio en `QuestsHost` (en `CharacterPanels` ya estaban C, S, J, F y G; no se ha tocado ese fichero para no chocar con otras tareas).

## Capturas

- Nuevas, aprobadas por mí contra la maqueta: `apps/desktop/e2e/visual/sprint29-quests.spec.ts-snapshots/sprint29-quests-ui-linux.png` y `sprint29-quests-empty-ui-linux.png` (pasan sin `--update-snapshots`).
- Capturas ajenas: **ninguna regenerada**. Habilitar «Misiones» cambia sus botones (ya no a opacidad 0,5) y el botón `.fouiller` solo sale en Frigost.
  Repasadas todas las de `sprint21` a `sprint29` y `fight`, `heroes-ii`: pasan sin cambios. Fallan `hud` (3 de 4), `fightHud` (3) y `heroes: compositions section`, que **ya fallaban antes**: sus capturas son anteriores
  al menú «+» (sprint 27) y a las pestañas del chat (sprint 23), como se ve en el diff de `hud-world`. Regenerarlas es otra tarea. `hud: right click on the other player…` falla además por una aserción
  `aria-disabled` de «Intercambiar» que el sprint 22 dejó obsoleta. No se han ejecutado `move` ni `preGame`.

## Comandos

```
cd client && pnpm install   # con assets-out enlazado
pnpm exec vitest run packages/ui/test/panels/QuestJournalWindow.test.tsx packages/ui/test/hud/FrigostSearchButton.test.tsx packages/game-core/test/quests   # 17 tests en verde
cd apps/desktop && pnpm exec electron-vite build && xvfb-run -a pnpm exec playwright test --project=ui sprint29-quests --update-snapshots   # 3 en verde; repetido sin -u, en verde
pnpm check   # biome, tokens, tsc, depcruise y knip en verde; vitest: 3130 en verde y 6 timeouts de UI ajenos (hdv, ChatTabs, QuickBar, GuildPanel) que pasan solos (51 tests)
```

## Pendiente

- Ninguna dependencia de Flash. La comparación con el Flash no aplica (maqueta propia).
- Regenerar las capturas antiguas de `hud`, `fightHud` y `heroes` (fuera de T4).
