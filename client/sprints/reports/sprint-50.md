# Informe del sprint 50: combate

**Estado:** HECHO (10-nov-2026). Ejecutor: Opus 5.5 (orquestador e implementación de las cinco tareas, sin
subagentes: todas tocan el HUD de pelea, `fightUi` y la entrada del mundo).

## Qué se hizo

Prueba real con el bot contra el Docker (`tools/bot/scripts/record-sprint50.ts`): Dcuno ataca un grupo creado con
`SPAWN`, Dcdos se une a su bando (`joinFight`), Dcuno enseña la celda de Dcdos y, al empezar la pelea, pide el objetivo
del reto. Graba `fixtures/golden/fight/challenge-target.jsonl`.

- **T1. Línea de turnos y ficha del luchador (H42).** Clic en un luchador (`TimelineItem.onRelease`): con un hechizo o
  el arma elegidos apunta a su celda; si no, centra la cámara en él (`Camera.centerOn`, `WorldView.centerOnActor`) y
  abre `FighterInfoWindow` (`PlayerInfos`): título «Efectos de <nombre> (Niv. <n>)», ilustración (el retrato de la
  línea), PV, PA y PM, el conmutador «Resistencias / Estados» (botón «Etats» de `BannerSpriteInfos`) con las cinco
  resistencias, las esquivas y los estados con icono, y los efectos con su icono, texto del lang, hechizo y turnos
  (`selectFighterInfo`, `effectTurns` como `Effect.getTurnCountStr`). El ratón sobre la línea enseña la ficha flotante
  junto al luchador.
- **T2. Retos y casilla enseñada (H43).** Pulsar un reto abre su ficha (`FightChallengeViewer`): objetivo con nivel
  («Larva Azul (Niv. 2)»), icono del lang (`icons/challenges/<g>.svg`), bonus de XP y botín con el desglose base y
  grupo, estado y «Ver el objetivo» (`Gdi<reto>`, con la pausa de 1 s del Flash). Botón «Enseñar una celda» junto a
  las opciones de combate y atajo `showCell` (`Gf<celda>`). Cada `Gf<id>|<celda>` en pelea es un hito `flag`: el mundo
  pinta la bandera de `clips/flag.swf` con un anillo en la celda (`FxCommand` `cellMark`, 3675 ms) y el chat escribe
  `PLAYER_SET_FLAG`. Prueba real: Dcdos recibe `Gf38|299`; con el reto 10 (objetivo -1) `Gdi10` devuelve `Gf-1|343`
  solo a Dcuno, además del `Gf` que el servidor manda a todo el equipo al empezar el reto (`Challenge.java:125-160`).
- **T3. Atacar un recaudador (H51, `GA909`).** «Atacar» en el menú del recaudador, gris en los del gremio propio, sin
  confirmación, como el Flash (decisión 50-3). Golden: el `GA909-10000` de `guild/collector-defense.jsonl` (sprint 49).
- **T4. Modo JcJ (H51, `GP`).** Sin botón (pregunta 1, propuesta aplicada; decisión 50-1). `GA906` sale de H51 con la
  cita del sprint 40 (decisión 50-2). Las dos exclusiones de `docs/parity/exclusions.json` llevan esa cita.
- **T5. Espadas de las peleas (deuda de H19).** `shapes-icons` saca la raíz de `clips/sprites/0.swf` a `8.swf` a
  `icons/fights/<n>.svg` y `clips/flag.swf` a `icons/fights/flag.svg` (los clips de reto dejan de estar excluidos del
  censo). El mundo elige el clip por tipo de bando y alineación (`getTeamFileFromType`) y tiñe el anillo con el color de
  la pelea, `(cos(id) + 1) * 8388607`; sin la URL (tests) siguen las espadas dibujadas.

## Comprobaciones

```
pnpm exec tsx tools/bot/scripts/record-sprint50.ts
  Dcdos ve la marca: Gf38|299 (cuatro intentos hasta un reto con objetivo)
  reto 4, objetivo -3; objetivo del reto: Gf-3|284; Gf del objetivo: Dcuno 2, Dcdos 1
  golden/fight/challenge-target.jsonl: 31 líneas (26 in)
pnpm pipeline census && pnpm pipeline shapes-icons --only "clips/**"
  shapes-icons: 542 SVG, 0 errores, 12 avisos (0 sin explicar)
pnpm check
  Test Files 474 passed (474), Tests 3995 passed (3995)
pnpm test:golden
  11 passed
pnpm parity
  432 filas; 287 ok, 44 sinGolden, 0 falta, 101 excluido, 0 desconocido (antes 283 ok)
pnpm --filter @dc/web exec playwright test --project=ui sprint50
  4 passed (capturas nuevas revisadas una a una)
pnpm test:ui
  catálogo: 93 passed; Playwright: 137 passed, 6 failed (las specs en vivo sprint15, sprint18-fight, sprint19,
  sprint20, sprint30 y sprint43-register-live, con el Docker apagado: «Received: "closed"»)
pnpm --filter @dc/web exec playwright test --project=ui sprint15.spec sprint18-fight.spec sprint19.spec \
  sprint20.spec sprint30.spec sprint43-register-live   (con el Docker levantado)
  11 passed
```

Tests nuevos: `packages/protocol/test/packets/sprint50.test.ts`, `packages/game-core/test/state/sprint50.test.ts`,
`packages/ui/test/fight/Sprint50.test.tsx`, el caso `centerOn` de `packages/world/test/camera.test.ts`, los clips de
`packages/world/test/overlays.test.ts` y `packages/game-core/test/selectors/worldOverlays.test.ts`, y la spec
`apps/web/e2e/visual/sprint50-fight.spec.ts`. Fuera de `exclusions.json`: `Gd`, `Gf` y `GA909` C→S.

## Capturas

`apps/web/e2e/visual/sprint50-fight.spec.ts` (réplica sin servidor): ficha del reto con su objetivo, ficha del luchador
desde la línea de turnos (resistencias y estados), la casilla enseñada con la bandera, las espadas del Flash en sus
celdas y «Peleas del mapa» al pulsarlas.

## Arreglado de paso

- La instantánea de `guild/collector-defense.jsonl` no se regeneró al regrabarla tras el sprint 49 (`89798297`); se
  regenera tras mirar el diff (solo cambian los datos de la nueva grabación).

## Desviaciones

- Centrar la cámara solo se nota con zoom: a zoom 1 el mapa cabe entero y manda el límite del paneo (decisión 50-4).
- Sin la marca «No desencantable» de `PlayerInfosEffectsItem`: Demonis no manda el décimo campo del `GIE` y el Flash la
  pintaría en todos los efectos (decisión 50-5). Tampoco salen el caramelo, el dojo ni el daño medio de
  `BannerSpriteInfos`, que Demonis no manda en el `GM` de pelea.
- La bandera es el primer fotograma de `flag.swf` (la flecha arriba), con un anillo dibujado en la celda porque el rombo
  del clip es casi transparente (decisión 50-7).
- `GP` no tiene golden: no se implementa (decisión 50-1).

## Pendiente

Nada.
