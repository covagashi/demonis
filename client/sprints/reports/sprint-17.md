HECHO

# Sprint 17: combate en el núcleo

Estado: **HECHO** (22-oct-2026). Hechas T1 a T7, la tarea extra T3b (de la revisión de T3), las revisiones
OPUS de T3, T5 y T6 con su ronda de corrección y la revisión final (`s17_final`, Opus 5.5) con su ronda. Los cinco criterios de aceptación pasan.

**Dependencias.** 14 y 16 en `HECHO`; 11 y 13 en `PARCIAL` solo por la comparación con el cliente
Flash. El usuario autorizó el 21-oct-2026 empezar los sprints en esas condiciones.

| Tarea | Ejecutor | Rama y commit | Estado |
|---|---|---|---|
| T1 contrato de pelea | `s17_t1` (Opus 5.5) | `main`, `942673b` | HECHO |
| T2 parsers y emisores de pelea | `s17_t2` (Sonnet 5.5) | worktree, `ce5e0ac` (merge `ddc2db5`) | HECHO |
| T3 línea de visión y zonas | `s17_t3` (Sonnet 5.5); revisión `s17_t3-review` (Opus 5.5) | worktree, `9b95c03` | HECHO |
| T3b redondeo de Java y terreno moderno | `s17_t3b` (Opus 5.5) | worktree, `25fa161` (merge `0c41108`) | HECHO |
| T4 alcance, celdas alcanzables y placaje | `s17_t4` (Sonnet 5.5) | worktree, `f319a33` | HECHO |
| T5 máquina de pelea y cambio de control | `s17_t5` (Sonnet 5.5); revisión `s17_t5-review` (Opus 5.5) | `main`, `40f986c`, `ddc2db5`; arreglos `e5773d1` | HECHO |
| T6 intenciones de pelea y programador | `s17_t6` (Sonnet 5.5); revisión `s17_t6-review` (Opus 5.5) | `main`, `b9b28a3`; arreglos `e5773d1` | HECHO |
| T7 escenarios y e2e | `s17_t7` (Sonnet 5.5); duelo grabado por el orquestador | `main`, `c67fa8b` y cierre | HECHO |

## T1: contrato de pelea

`packages/game-core/src/state/fight.ts`, tipos de paquete y `FightAction` en `@dc/protocol`
(`packets/{fight,fightActions,control}.ts`) y `docs/fight.md`: fases, invariantes F1 a F8, integración con
`actors` (I1 a I7), cambio de control, enfriamientos, acuses, `Gt` diferido y `GC1`, firmas por tarea para
trabajar en paralelo y desviaciones del texto del sprint (§11). `FightState.self` del sprint 16 desaparece:
`selectDisplayedHp` y `selectApMp` leen `selectPlayedFighter`. En pelea el servidor no responde `BN` al `GKK`:
el acuse de pelea es `PendingAck.kind "fightMove"`.

## T2: parsers y emisores de pelea

22 parsers de pelea, 7 de control (incluidos `SLA` y `SLo`, pendientes del sprint 16), `parseFightAction` y
`out.fight.*` (en `emit/fight.ts`). Tests en `packages/protocol/test/packets/fight.test.ts` con los 15 nombres
del sprint. El ejemplo `GE` del sprint llevaba un campo de más: se parsea por los índices del Java (14 campos).
Líneas Java corregidas a la 1.8.102 en los `source`.

## T3 y T3b: línea de visión y zonas del servidor

Test primero: 11 de 11 en rojo y después en verde. La revisión OPUS (`s17_t3-review`) compiló el Java real con
Java 21 y comparó 2,7 millones de casos. Encontró dos fallos que la referencia no veía porque era un port del mismo
autor:

1. `Math.round` de Java mal portado (`Math.floor(v + 0.5)` da 1 con `0.49999999999999994`; Java 0): 70
   recorridos distintos en el mapa 10000.
2. Las alturas y la caminabilidad de pelea de los mapas «modernos» de la 1.8.102 (1.685 mapas de Frigost y
   nuevos, `GameCase.java:91-96`, `ModernTerrainData.java`) no estaban en el cliente.

T3b (`25fa161`) los arregla con test primero:

- `Math.round` de JS.
- Módulo generado y versionado `rules/modernTerrainData.ts` (203 KB codificados a partir de 12 MB de Java),
  aplicado al decodificar el `GDM` con la misma condición que `admits`.
- `modernHeight` y `serverHeight` para la LdV, y `fightMovement` para `findPath` en pelea, `reachableCells` y
  `checkSpellCast`. La altura del Flash (`CellData.height`) no cambia, porque con ella se dibuja.
- Las tablas de referencia las genera ahora el Java real (`tools/rules-ref/`, Java 21, unos 8 s):
  1.634.814 casos de LdV y 16.152 de zonas en los mapas 10000, 6731 (relieve) y 31408 (Frigost), sin ninguna
  discrepancia, y los 1.685 mapas modernos por resumen.
- `ZoneInfo.targets` expone la lista del servidor con repeticiones, porque el servidor aplica el efecto una vez
  por aparición; `cells` sigue sin repetidos para dibujar.
- Fuera de pelea no cambia nada. La caminabilidad moderna fuera de pelea coincide con la del `mapData` en la BD
  1.8.102.

## T4: alcance, celdas alcanzables y placaje

`rules/{spellCast,reach,tackle}.ts`, con test primero (15 de 15 en rojo y después en verde). El caso de placaje
`(10,5,20,10)` del sprint daba 35. La fórmula del Java (`Formulas.java:503-509`) da 26, comprobado a mano por el
orquestador: el sprint está corregido. Entrada nueva en `docs/server-issues.md`, «PM al cortar por placaje»,
confirmada en vivo en T7.

## T5: máquina de pelea y cambio de control

`fight/{reducer,actions,control,result,util}.ts` y su enganche en `reduce.ts`. Test primero (24 de 24 en rojo y
después en verde). `parseFightAction` de T2 se conectó al fusionar (`ddc2db5`), con un test de líneas reales. La
revisión OPUS (`s17_t5-review`) encontró tres fallos, arreglados en `e5773d1` (10 tests en rojo y después en
verde):

1. `GV` dejaba a los luchadores en `actors`, y se veían monstruos fantasma tras volver al mapa.
2. El `GM|+` que Demonis reenvía al cambiar de control borraba estados, invocador y vida máxima (I1).
3. El llevado no seguía al porteador, y quien se movía siendo llevado no se soltaba.

Además se cubrieron con líneas reales F1 en una sesión, la invocación y la resurrección, `GA` 4, 5, 11, 50, 51,
52 y 200, `GA;0`, `GIE`, `Gd`, `GdOK`, `GdKO` y `GDC`.

## T6: intenciones de pelea y programador

Las 13 intenciones con reglas locales (F5), los selectores de pelea y la ampliación de `movement/scheduler.ts`:

- acuses de pelea sin `BN`;
- cierre del lanzamiento a 1500 ms;
- `Gt` en cola detrás de los acuses y del `GA;102 -0`;
- `GC1` tras `GE` o `GV`.

Todo con el reloj de la sesión. Test primero (22 de 23 en rojo y después en verde). La revisión OPUS
(`s17_t6-review`) encontró un fallo: el `Gt` y el `GA303` se perdían si salían con el movimiento propio en
`transmitting`, porque el servidor los ignora mientras `curAction` está abierta. Arreglado en `e5773d1`: espera a
`idle`, y el `GA;104` del placaje fallido libera el movimiento.

## T7: escenarios, goldens y e2e

- Escenarios grabados con el bot: `fixtures/scenarios/fight-pvm.jsonl` (mapa 10000, celda 400, `SPAWN 31,2,2`:
  Larva Azul de nivel 2) y `fight-duel.jsonl` (`dctest1` contra `dctest2`). Se reproducen en el reducer
  (`packages/game-core/test/scenarios/fight.test.ts`), y las líneas `out` que genera la sesión coinciden en orden
  con las grabadas.
- Goldens `fixtures/golden/fight/{pvm,duel,rejoin}.jsonl` (`packages/protocol/test/golden/fight.test.ts`): `pvm` y
  `duel` sin `malformed`; `rejoin` con una excepción firmada (`KNOWN_MALFORMED`, exactamente 1: el `GM` de pelea
  que llega antes del `GJK3`). Desviación de T2, que pedía `rejoin.jsonl` sin `malformed`.
- E2E `tools/bot/e2e/sprint17-fight.e2e.ts`, ejecutado con `pnpm exec vitest run --project e2e sprint17`:

```
 ✓ sprint17: duel placement turns spell and leave  4217ms
 ✓ sprint17: pvm against spawned group ends with GE  10720ms
 ✓ sprint17: GC1 returns to world after GE  4863ms
 Tests  3 passed (3)
```

Confirmado en vivo:

- Los `GKK` de pelea salen del programador y el `Gt` siempre recibe `GTF`, así que `curAction` nunca queda
  abierta.
- `GC1` vuelve al mapa tras `GE`.
- El placaje fallido (`GA0;104`, `129`, `102`, sin `GA;1`) no se acusa (pregunta abierta 1 resuelta).
- Sin el `GKK<n>` tras `GAF` no se bloquea ningún turno (pregunta abierta 2: no se activa).
- Los PM al cortar el camino: el servidor resta de más (5 en lugar de 1). Confirmado y precisado en
  `docs/server-issues.md`; lo provoca el `stop:` de `ValidSinglePath`.

**Bloqueo del duelo y arreglo del servidor.** Aceptar un duelo lanzaba una `NullPointerException` en
`Fight.getMobGroup` (`mobGroup!!` en `Fight.kt:1228`) y expulsaba a los dos jugadores. Había un segundo NPE con la
misma causa al cerrarlo (`getGE`, `FightRewards.kt:221`). Era un fallo de la conversión a Kotlin: el Java devuelve
el nulo (`Fight.java:1184-1186`). Con permiso del usuario (22-oct-2026) se arregló en el servidor (commit
`8e2189f`, `server:`): `getMobGroup()` es nulable y las llamadas de PvM llevan `!!`. Comprobado con build y
detekt, los smokes `demonis_fight`, `demonis_fight_end`, `demonis_fight_lose` y `demonis_fight_team` (PASS) y el
e2e del duelo. Después se grabaron el escenario y el golden del duelo, y se quitó el `skipIf` que lo saltaba.

Hallazgos de la reincorporación (`rejoin.jsonl`, en el backlog): llega un `GM` en formato de pelea antes del
`GJK3`, que se parsea como `malformed` (el `GM` repetido después deja el estado bien), y `GTS` trae una duración
enorme (1662832157) que el sprint 18 debe acotar.

## Salidas en rojo antes de implementar (T3 a T6)

Comando por tarea, con los tests escritos y sin la implementación (o con stubs que devuelven el estado sin
cambios):

| Tarea | Comando | Rojo |
|---|---|---|
| T3 | `pnpm exec vitest run packages/game-core/test/rules/lineOfSight.test.ts packages/game-core/test/rules/zones.test.ts` | 11 de 11: `TypeError: (0 , zoneInfo) is not a function` (y `lineOfSightTrace`) |
| T3b | `pnpm exec vitest run packages/game-core/test/rules/lineOfSight.test.ts` | `lineOfSight: Java Math.round at 0.49999999999999994`: recorrido `[15, 30, 59, 74, 74]` frente a `[15, 30, 45, 59, 74, 74]`; `lineOfSight: modern terrain of map 31408 (GDM)`: «expected true to be false» |
| T4 | `pnpm exec vitest run packages/game-core/test/rules/{spellCast,reach,tackle}.test.ts` | 3 ficheros, 15 de 15: los módulos `rules/{spellCast,reach,tackle}` no existían |
| T5 | `pnpm exec vitest run --project game-core packages/game-core/test/fight` | 24 de 24 con stubs: aserciones como `expected false to be true` o `expected null to deeply equal { from: 99, to: 38 }` |
| T6 | `pnpm exec vitest run packages/game-core/test/fight/intents.test.ts` | 22 de 23: `selectIsMyTurn is not a function` y las intenciones de pelea caían en `invalid`; el que ya pasaba es uno de rechazo, que con la intención desconocida también devolvía `ok: false` (el agente no anotó su nombre) |
| Rondas | (T5 y T6) `pnpm exec vitest run packages/game-core/test/fight` con `src` en el estado anterior | 10 fallos, uno por hallazgo (lista en «T5») |

## Verificación final

- `pnpm check`: 1.372 tests, ninguno saltado.
- `pnpm exec vitest run packages/game-core/test/rules packages/game-core/test/fight packages/game-core/test/scenarios/fight.test.ts`: verde.
- `pnpm exec vitest run packages/protocol/test/packets/fight.test.ts`: verde. El sprint citaba
  `packages/protocol/test/fight.test.ts`, que no existe (convención `test/packets/`): corregido en el sprint.
- `pnpm exec tsx tools/rules-ref/src/generate.ts`: regenera las tablas sin cambios (sustituye a
  `los-reference.ts`; el criterio de aceptación del sprint está corregido).
- E2E `sprint17`: 3 de 3.
- Contenedores parados.

## Revisión final

`s17_final` (Opus 5.5) confirmó que el escenario no es tautológico (el conductor lanza cada intención solo
cuando la sesión ha enviado las líneas anteriores, y un `GKK`, `Gt` o `GC1` de menos o de más desfasa la
comparación), que los goldens no tienen datos ajenos, que `fightMovement` y `serverHeight` llegan a todo lo de
pelea y a nada fuera de ella, y que cada `!!` del arreglo del servidor está donde el Java también desreferencia.
Cinco hallazgos, arreglados por el orquestador:

1. `docs/CONTRACTS.md` (C5) no recogía T3b (`mapHeight` obligatorio, `ZoneInfo.targets`, campos y funciones
   del terreno moderno).
2. El criterio de aceptación y «Tests obligatorios» citaban `packages/protocol/test/fight.test.ts`; corregido a
   `test/packets/` (y `test:e2e -- sprint17`, que no filtra).
3. Faltaban las salidas en rojo de T3 a T6 (sección de arriba).
4. `rejoin.jsonl` tiene un `malformed` firmado; el informe decía «sin `malformed`».
5. El e2e fallaba al azar (1 % por lanzamiento) con un fallo crítico: esperaba solo `GA;300`; ahora admite
   `302` (hechizo) y `305` (arma).

De paso, `fight/duel.jsonl` es ya obligatorio en el golden y se quitaron los comentarios que daban el duelo por
pendiente.

## Pendiente

- Repetir la captura de reincorporación (`GJK` estado 3) con un duelo sano, y decidir si la sesión reintenta el
  `GM` previo con `fighting: true` (backlog).
- Las preguntas abiertas de impacto bajo de `docs/fight.md` §12 que siguen abiertas (caducidad de `GIE` en el
  sprint 18, nombre de la animación de muerte).
