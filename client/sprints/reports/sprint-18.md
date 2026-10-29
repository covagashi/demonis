PARCIAL

# Sprint 18: combate en pantalla

Estado: **PARCIAL** (22-oct-2026). Hechas T1 a T7, la revisión SONNET de T6 con su ronda de corrección y la
revisión final (`s18_final`, Opus 5.5) con una ronda. Solo falta la comparación con capturas del cliente Flash
(T4 paso 8), que queda `BLOQUEADO` porque no existe `fixtures/visual/flash/fight/`; es la única razón del
`PARCIAL`, igual que en los sprints 11 a 13.

**Dependencias.** 14, 15, 16 y 17 en `HECHO`; 09, 11, 12 y 13 en `PARCIAL` solo por la comparación con el
cliente Flash. El usuario autorizó el 21-oct-2026 empezar los sprints en esas condiciones.

| Tarea | Ejecutor | Commits | Estado |
|---|---|---|---|
| T1 contrato de presentación | `s18_t1` (Opus 5.5) | `dd36474` | HECHO |
| T2 selectores de presentación | `s18_t2` (Sonnet 5.5) | `dee283e` (merge `444709a`); orquestador `d71cdc9`, `ffb1378` | HECHO |
| T3 efectos y criaturas | `s18_t3` (Sonnet 5.5) | `ceb39a1` (merge `df5d9d5`) | HECHO |
| T4 render de la pelea en el mundo | `s18_t4` (Opus 5.5) | `9223ac1` (merge `9257562`) | HECHO salvo paso 8 (BLOQUEADO) |
| T5 UI de combate y modos | `s18_t5` (Opus 5.5); integración `s18_merge` (Opus 5.5) | `d7db2be`, merge `4ca43dd` | HECHO |
| T6 resultado, duelo y criaturas | `s18_t6` (Sonnet 5.5); revisión `s18_t6-review` (Sonnet 5.5); `s18_t6-fix1` (Sonnet 5.5) | `1b577db` (merge `5974798`), `944d147` | HECHO |
| T7 e2e y réplica | `s18_t7` (Sonnet 5.5) | `24ab1ae` | HECHO |
| Revisión final | `s18_final` (Opus 5.5); `s18_final-fix1` (Opus 5.5) | `a54f7cb`, `9a4847b`, `7676b93`, `d16c7f5` | HECHO |

## T1: contrato de presentación

`docs/fight-ui.md`: modos de interacción (`placement`, `move`, `spell:<id>`, `weapon`, `idle`), keys y capas de
`CellHighlight`, secuenciador, estado inmediato frente a presentado, invariantes V1 a V5, firmas por tarea y
desviaciones (§11). Ampliaciones de C4, C6, C7 y C8 en `docs/CONTRACTS.md`.

Desviación principal: `FxCommand`, `WorldFightModel` y los diffs de pelea viven en
`packages/game-core/src/world/types.ts` (reexportados por `@dc/world`), porque los produce un selector de
game-core y game-core no puede importar world. `creatureFor(source: CreatureSource)` sustituye a
`creatureFor(actorWire, lang)`; el bit `0x40` no se aplica porque Demonis manda la velocidad en ese campo.

## T2: selectores de presentación

Test primero: 13 de 13 en rojo y después en verde (`packages/game-core/test/selectors/fightView.test.ts`), con
el mapa 10000 real, las reglas del sprint 17 y el duelo grabado. El orquestador quitó el HTML de los textos del
lang (`<b>%1</b> pierde <b>%2</b> PDV.`) en las líneas de pelea, con test en rojo antes.

## T3: efectos y criaturas

Las 9 criaturas ya las exportaba el sprint 08 (`tools/pipeline/src/sprites/stage.ts:49` y `:195`), con
`meta.json.gz`; no hizo falta etapa nueva. `createSpellFxLibrary` con caché por gfx, programa con prioridad y
`stop` sintetizado. Efectos de prueba: 108 (solo horneado), 30924 (`move`/`shoot`/`duplicate`), 511
(`needsProgram`) y 101 (procedural). `creatureFor` con test primero (3 de 4 en rojo, después 4 de 4).

## T4: render de la pelea

`packages/world/src/fight/{Highlights,TeamMarks,Points,FxSequencer,SpellFxPlayer,Creatures,Bubbles,Retained}.ts`.
Parábola de 30/31 como `VisualEffectHandler`, efecto genérico blanco de 300 ms con desbloqueo a 600 ms, `cx`
plegado en el multiplicador, ganchos de `effects-vm` en el constructor. 8 capturas en
`apps/desktop/e2e/visual/fight.spec.ts-snapshots/` (sufijo `-ui-linux`).

## T5: UI de combate

Componentes `PlacementBar`, `TurnTimeline`, `TurnControls`, `FighterTooltip` y `FightHud` siguiendo la maqueta
v10 (manda sobre las medidas del texto del sprint); `WorldInput` con los cinco modos, atajos y rechazos en
español; registro de líneas de pelea en la app. Integración con T4 y T6 (`s18_merge`): un único
`window.__dcTest` (§10 de `fight-ui.md`) con la cámara real (`WorldViewDebug.camera`), botón de opciones de T6
en el hueco `options` del `FightHud`.

## T6: resultado y duelo

`FightResultCompact` con las medidas del Flash, `FightResultWindow`, `DuelDialog`, «Desafiar» con
`challengePlayer` y casillas «Modo criaturas» y «Resultado compacto». La revisión SONNET encontró rareza mal
leída (el GE manda 101 a 103, `ItemRarity.java`), claves React duplicadas en el botín y tests de apertura
ausentes; arreglados en `944d147` con tests en rojo antes. La derrota usa la cabecera roja de `Window`.

## T7: e2e

`apps/desktop/e2e/sprint18-fight.spec.ts`: duelo de la app (`dctest1`, Dcuno) contra un `BotSession`
(`dctest2`, Dcdos) en el mapa 10000, con desafío, `DuelDialog`, colocación por `__dcTest.cellToScreen`,
hechizo con marcas `spell.range` y `spell.zone`, números en `fxLog`, pasar turno, abandonar y ventana de
resultado; y `replay fight-pvm shows timeline and result`. Desviaciones: el bot desafía (equipos invertidos),
Dcuno no tiene Presión y se usa Intimidación (alcance 1) en 168 y 182, y en duelo el servidor arranca cuando
está listo el equipo 1 (`Fight.java:4520-4529`).

## Revisión final

`s18_final` (Opus 5.5) confirmó V1 a V5, la aritmética de las previsualizaciones, la tabla de `fightFxCommands`,
el secuenciador y los 47 checks nombrados con su nombre exacto. Hallazgos arreglados en la ronda 1, con test en
rojo antes en cada uno:

1. (Alta) Los muertos se quedaban de pie: Demonis solo manda `GA;103`, nunca `GM|-id`
   (`Fight.java:3862-3900`). `selectWorldActors` excluye ahora en pelea a los luchadores `dead`.
2. (Media) Colores por relación, como en la maqueta aprobada: propio azul, rival rojo; espectador por índice.
3. (Media) «¡Que empiece el combate!» se perdía con mi primer turno (`GS` y `GTS` en el mismo ms): textos en cola.
4. (Baja) Bajas retenidas que no se soltaban sin `remove`.
5. (Baja) Duración del turno acotada a 60000 ms (`selectTurnDurationMs`).
6. Energía perdida en la derrota (`Im034`, `Fight.java:5148`, antes del `GE`): «Pierdes N puntos de energía».
7. `GICe`: línea «No puedes colocarte ahí» en el chat.
8. NPE intermitente del servidor al aceptar un duelo anotado en `docs/server-issues.md` (sin tocar el servidor).

La ronda encontró además un fallo propio (`queueMicrotask` llamado como método: «Illegal invocation» en
Electron), arreglado en `7676b93` con test.

## Comandos y salida

```
pnpm check                                         # exit 0; 219 ficheros, 1462 tests, 0 saltados
pnpm vitest run packages/game-core/test/selectors/fightView.test.ts packages/world/test/fight packages/ui/test/fight
                                                   # 44 tests (antes de la ronda final) en verde
pnpm pipeline creatures                            # no aplica: el sprint 08 ya exporta las 9 criaturas
cd apps/desktop && pnpm exec playwright test --project=ui visual/fight visual/fightHud
                                                   # 9 de 9, dos veces seguidas sin actualizar
cd packages/ui && pnpm test:visual                 # 81 de 81, dos veces seguidas
cd apps/desktop && pnpm exec playwright test --project=ui sprint18-fight
                                                   # T7: 2 passed, dos veces seguidas (24,7 s y 22,8 s)
```

`pnpm test:ui -- sprint18-fight` tal cual ejecuta antes el catálogo de Ladle; con la máquina en swap fallaron 8
capturas del chat por tiempo, que repetidas en reposo pasan 8 de 8.

E2E tras la ronda final (22-oct, con 64 GB de swap en disco añadidos a petición del usuario tras los OOM de la tarde): `cd apps/desktop && pnpm exec playwright test --project=ui sprint18-fight`, cuatro ejecuciones: 2 passed (25,7 s), 1 failed + 1 passed, 2 passed (24,3 s) y 2 passed (23,4 s). El fallo fue en la preparación, antes del desafío: el bot esperó 10 s a ver a los dos personajes en su celda del mapa 10000 justo después del reset de la ejecución anterior (anotado en el backlog).

## Capturas

- Mundo: `apps/desktop/e2e/visual/fight.spec.ts-snapshots/fight-{placement,move-reach,spell-preview,fx-30-f0,fx-30-f10,fx-30-f30,points,creatures}-ui-linux.png`.
- HUD: `apps/desktop/e2e/visual/fightHud.spec.ts-snapshots/fight-hud-{placement,turn-mine,turn-other}-ui-linux.png`.
- Catálogo: `packages/ui/visual/__screenshots__/fight--*-linux.png` (resultado compacto y completo, derrota,
  agresión, solo perdedores, más botín, duelo en los dos papeles, HUD y `fight--hud--controlled`, que sustituye a
  `fight-hud-controlled.png` porque ningún escenario grabado tiene entidad controlada).

## Desviaciones (detalle en `docs/fight-ui.md` §11)

- Maqueta sobre texto en `PlacementBar`, `TurnTimeline` y `TurnControls` (posiciones y tamaños).
- «Repetir combate» siempre deshabilitado (el servidor no lo permite); retratos ausentes en el resultado; XP de
  gremio y montura como línea bajo la barra; nombre del punto de guardado no disponible.
- Iconos de botín como «?» hasta que el sprint 21 resuelva iconos de objeto (backlog).
- El clic en la línea de turnos no centra la cámara: falta `centerOn(cell)` en C7 (backlog).
- Parpadeo rojo de `GICe` no hecho; solo la línea de chat (backlog).
- Efecto genérico siempre blanco (el `FxCommand` no trae el elemento); máscaras de efectos procedurales sin
  recortar; `extraClip` y burbujas con gráficos sustitutos (backlog).

## Preguntas abiertas

Las 9 del sprint siguen con su opción provisional (impacto bajo). Nueva: el tratamiento de los mutantes en el
modo Criaturas (por su clase), anotado en `fight-ui.md` §12.

## Nota del sprint 33 (T5, 29-oct-2026)

El paso 8 de T4 (comparación de la pelea con el Flash) queda cubierto por T3 del sprint 33 (`fight-placement`,
`fight-turn` y `fight-result`, revisión funcional en `docs/parity/review.md`), no por `pixelmatch`: `docs/visual-capture.md`
§6 ya no pide ese criterio. El sprint pasa a `HECHO` si T3 no encuentra P0 en la pelea; el estado se cierra tras T3 y aquí
sigue `PARCIAL` hasta entonces.

## Pendiente

- Comparación con capturas del Flash de pelea (`fixtures/visual/flash/fight/`, guion en
  `docs/visual-capture.md`): `BLOQUEADO` hasta que el usuario las aporte.
