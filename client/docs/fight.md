# Contrato de pelea (sprint 17)

Contrato de la pelea en `@dc/game-core` y `@dc/protocol`: estado, fases, invariantes, integración con
`actors`, cambio de control, acuses, `Gt` diferido, fin de pelea y las firmas exactas que implementa
cada tarea del sprint 17 (T2 a T7). Lo escribe T1 (OPUS); lo leen T2 a T7 y los sprints 18, 19 y 20.

Fuentes: `sprints/sprint-17-combate-nucleo.md` (formatos, decisiones de comportamiento 1 a 9, tablas
de casos), `docs/CONTRACTS.md` C3, C4 y C5, y el Java de Demonis (`02-game/src/`), que manda.
«Decisión N» remite a «Decisiones de comportamiento» del sprint.

## 1. Dónde vive cada pieza

| Pieza | Fichero | Quién | Estado |
|---|---|---|---|
| Tipos de paquete S→C de pelea y `map.cellOverride` | `packages/protocol/src/packets/fight.ts` | T1 tipos, T2 parsers en `FIGHT_ENTRIES` | tipos hechos |
| Tipos de control (`AI`, `Aa`, `AB`, `SC`, `SLA`, `SLo`, `XC`) | `packages/protocol/src/packets/control.ts` | T1 tipos, T2 parsers en `CONTROL_ENTRIES` | tipos hechos |
| `FightAction` y `parseFightAction` | `packages/protocol/src/packets/fightActions.ts` | T1 tipos, T2 función | tipos hechos |
| Emisores `out.fight` | `packages/protocol/src/emit/fight.ts` (carpeta `emit/`, no `out/`: ver cabecera de `emit/index.ts`) | T2 | pendiente |
| `FightState`, `FighterState`, `PendingFightState`, `DuelState`, constantes | `packages/game-core/src/state/fight.ts` | T1 | hecho |
| `SessionState.fight`, `lastFightResult`, `duel`; `PendingState.fight`; `PendingAck.kind "fightMove"`; `StatsState.range` | `packages/game-core/src/state/types.ts` | T1 | hecho |
| `createFightState(fightKey)` | `packages/game-core/src/state/initial.ts` | T1 | hecho |
| Tipos de intención de pelea (`FightIntent`), `SpellCastFailure`, motivos nuevos de `IntentFailure`, `IntentResult.queued` | `packages/game-core/src/intents/types.ts` | T1 | hecho (fuera de `Intent` hasta T6) |
| `selectFight`, `selectPlayedId`, `selectPlayedFighter` | `packages/game-core/src/selectors/fight.ts` | T1 | hecho |
| Resto de selectores de pelea | `packages/game-core/src/selectors/fight.ts` | T6 | pendiente |
| HUD en pelea (`selectDisplayedHp`, `selectApMp`) | `packages/game-core/src/selectors/hud.ts` | T1 (adaptado a `selectPlayedFighter`) | hecho |
| LdV y zonas | `packages/game-core/src/rules/{lineOfSight,zones}.ts` | T3 | pendiente |
| Alcance, enfriamiento, alcanzables, placaje | `packages/game-core/src/rules/{spellCast,reach,tackle}.ts` | T4 | pendiente |
| Máquina de pelea | `packages/game-core/src/fight/{reducer,actions,control,result}.ts` y casos en `reduce.ts` | T5 | pendiente |
| Intenciones | `packages/game-core/src/intents/fight.ts`, registro en `intents/index.ts` | T6 | pendiente |
| Programador (`GKK` ya existe; `Gt` diferido, cierre de lanzamiento, `GC1`) | `packages/game-core/src/movement/scheduler.ts` y eventos en `movement/local.ts` | T6 | pendiente |
| Ayudas de test `makeFight`, `makeFighter` | `packages/game-core/test/helpers.ts` | T1 | hecho |

Ficheros compartidos entre tareas (conflictos triviales al fusionar, se resuelven conservando las dos
partes): `packages/game-core/src/index.ts` (exportaciones, T3 a T6), `packages/game-core/src/rules/index.ts`
(T3 y T4 añaden `export * from "./<fichero>"` en orden alfabético) y `packages/protocol/src/index.ts` (T2).
`reduce.ts` es solo de T5; `intents/index.ts`, `intents/types.ts` (unión `Intent`), `movement/local.ts` y
`movement/scheduler.ts` son solo de T6.

## 2. Fases

```
                 GJK2                GS                  GE                 GDM (map.data)
   fight = null ───────► placement ──────► active ──────────► ended ───────────────────► fight = null
        │                    │                ▲  │                                       (lastFightResult = result)
        │        GJK3        │                │  │
        └────────────────────┼────────────────┘  │
                             │        GV         │ GV
                             └───────────────────┴─────────────────────────────────────► fight = null
                                                                                         (sin resultado)
```

| Paso | Paquete | Efecto | Envío que provoca |
|---|---|---|---|
| `null` → `placement` | `GJK2\|...` (`fight.join`, `state 2`) | `actors` vacío, `FightState` nuevo (`fightKey`, `type`, `duel`, `spectator`, `canCancel`, `placementEndsAt`), `pending.fight` reiniciado, acuses fuera de pelea descartados | nada |
| `null` → `active` | `GJK3\|...` (reincorporación) | igual, con `phase = "active"` | nada |
| `placement` → `active` | `GS` (`fight.start`) | `phase = "active"`; PA y PM se fijan con el siguiente `GTM` | nada |
| `active` → `ended` | `GE...` (`fight.end`) | `phase = "ended"`, `result`, `pending.fight.gameCreateDue = true`, `passQueued = false` | `GC1` en cuanto no quedan acuses propios (decisión 7) |
| `ended` → `null` | `GDM` corto (`map.data`) | `fight = null`, `lastFightResult = fight.result` (el `GDM` también vacía `actors`, regla del sprint 13) | el `GD`/`GI` de siempre (sprint 11) |
| `placement`/`active` → `null` | `GV` (`fight.leave`) | `fight = null` sin resultado, `pending.fight.gameCreateDue = true` | `GC1` en cuanto no quedan acuses propios (normalmente enseguida) |
| cualquiera → `placement`/`active` | `GJK` con `fight !== null` | se trata como una pelea nueva (contador +1); no debería pasar | nada |

En `ended` no llega `GV` (R §4.2): sin el `GC1` el personaje se queda sin mapa. `fight` no pasa a `null`
en `GE` (trampa: el `GM` de pelea y los `GM` del mapa dependen de `ParseContext.fighting`).

## 3. Invariantes

**(F1) `state.fight !== null` ⇔ `ParseContext.fighting`.** `createSession` ya parsea con
`fighting: state.fight !== null` (`session/createSession.ts`); nadie más calcula `fighting`. `fight`
solo pasa a `null` con el `GDM` que sigue a `GE` o con `GV` (sección 2), así que el `GM` que llega tras
`GJK` va en formato pelea y los `GM` del mapa tras volver, en formato normal.
Tests: `fight: GJK clears actors and sets fighting context`, `fight: GE ends and next GDM clears fight`.

**(F2) Solo se acusa lo que tiene `gaId` numérico y actor `selectPlayedId`, una vez por `gaId`.** En
pelea, el reducer (T5) añade un `PendingAck { gaId, dueAt, kind: "fightMove" }` solo para
`move.action` de tipo 1 con `gaId !== null` y `actorId === selectPlayedId(state)`; si `pending.acks` ya
tiene ese `gaId` no añade otro. `dueAt = now + ceil(timeline.totalMs)` (`movementTimeline` en modo pelea,
decisión 3). El `GKK` lo envía el programador del sprint 14 con el reloj de la sesión, se dibuje o no
la sesión. `GAF` no se acusa (decisión 4) ni `GTR` se contesta (decisión 5).
Tests: `fight: own move in fight schedules GKK once per gaId`, `fight: other fighter move is not acked`,
`fight: AI to slave sets controlledId and own move ack uses it`.

**(F3) `Gt` y `GC1` nunca salen con acuses propios pendientes.** «Acuses propios pendientes» =
`pending.acks.length > 0`. Además `Gt` espera a que no haya lanzamiento abierto
(`pending.fight.castOpenSince === null`), a que el movimiento propio esté en `idle` (`transmitting` también
cuenta: solo el movimiento abre `curAction`, `Fight.java:3696, 3805`, y `playerPass` ignora el `Gt` sin
responder, `:2542-2546`) y solo sale si sigue siendo el turno del jugado. La intención
`passTurn` no envía nada en esos casos: deja `passQueued = true` y el programador envía cuando se cumple
(sección 7).
Tests: `passTurn: queued until own GKK then sends Gt`, `passTurn: queued until GA102 -0 after cast`,
`GC1: sent after GE once acks drain`.

**(F4) `GTM` manda sobre los deltas.** `fight.turnStats` fija `hp`, `hpMax`, `ap`, `mp`, `dead`, `hidden`
y `cell` de cada luchador de la lista y **elimina** de `fighters` y de `actors` a los luchadores que no
aparecen (decisión 8; `Game.as:427-511`). Entre dos `GTM`, `hp`, `ap` y `mp` se ajustan con los deltas
de `GA` (100/108/110, 101/102/111/120/168, 127/128/129/78/169); `hp` se acota a `[0, hpMax]` (sin
`hpMax`, solo a `>= 0`). Un delta sobre un valor `null` lo deja `null`.
Tests: `fight: GTM is authoritative and removes missing fighters`, `fight: lp ap mp deltas`.

**(F5) Ninguna regla local envía si dice que no, y ninguna bloquea lo que el servidor permitiría,
salvo `freeCell` y `walkable` (reglas del Flash).** Toda intención de pelea devuelve `ok: false` sin
efectos de envío cuando su regla falla. Las reglas son las del servidor (orden de `checkSpellCast`, LdV
del servidor, alcance con la regla del servidor para PO negativa), más `freeCell` y `walkable` del
Flash (firmado por el usuario el 10-oct-2026, pregunta abierta 1) y la guarda de 500 ms tras `GR`
(`tooSoonAfterReady`, protege de la expulsión del servidor a 400 ms). Cuando el cliente no sabe algo
que el servidor sí (bonus de PA de objetos de clase), se usa el dato del lang, como el Flash.
Tests: `castSpell: local reasons block sending`, `checkSpellCast: table`.

**(F6) La LdV es la del servidor.** `lineOfSight` implementa `PathFinding.java:2562-2665` con alturas
(pseudocódigo y tablas del sprint); `occupied` = celdas de luchadores vivos y no ocultos
(`selectOccupiedCells`, decisión 9). El algoritmo del Flash (`Pathfinding.as:502-588`) no se implementa.
La altura es `serverHeight(celda)` (`GameCase.height`): la del Flash en los mapas clásicos y
`floor * 27f / 860f` en los mapas con terreno moderno de la 1.8.102 (T3b). `Math.round` de Java es
`Math.round` de JS, no `floor(v + 0.5)`.
Tests: `lineOfSight: map 10000 table`, `lineOfSight: height table`, `lineOfSight: matches reference json`,
`lineOfSight: invisible fighter does not block`, `lineOfSight: Java Math.round at 0.49999999999999994`,
`lineOfSight: modern terrain of map 31408 (GDM)`.

**(F6b) Caminabilidad de pelea del servidor (T3b).** En los mapas que admite
`ModernTerrainCells.admits` (15x21, fecha del `GDM` igual a la revisión del catálogo), `buildMapState`
rellena `modernHeight`, `modernFightWalkable` y `modernRoleplayWalkable` de cada celda
(`applyModernTerrain`). Todo lo que razona en pelea sobre si se pisa una celda usa
`fightMovement(celda)`: `findPath` con `fight: true` (y por tanto `fightMove`), `reachableCells`,
`freeCell` y `walkable` de `checkSpellCast`. `truncateAtTackle`/`enemiesAround` no miran la
caminabilidad (el servidor tampoco, `PathFinding.java:452-472`). Fuera de pelea no cambia nada:
`height`, `movement` y el A* sin `fight` son los del Flash.
Tests: `modernTerrain: catalog matches ModernTerrainData.java`, `modernTerrain: heights and fight
walkability of map 31408`, `modernTerrain: admits needs 15x21 and the catalog revision`,
`modernTerrain: fight rules use terrain.fight`.

**(F7) `A`, `R` y `T` sin alinear no se predicen.** `zoneInfo` devuelve `exact: false` con `reason`
(`"A"`, `"R"`, `"T-unaligned"`, `"unknown"`) y `zoneCells` solo el centro; la UI (sprint 18) muestra el
centro sin prometer más. `X`, `O` y las vecinas del placaje se calculan con sumas de id, sin filtro de
borde, como el servidor.
Tests: `zoneInfo: A R and unaligned T are not exact`, `zoneCells: X and O wrap like the server`.

**(F8) El estado de stats y hechizos es el de la entidad jugada.** Durante el control, `As` y `SL`
llegan con los datos de la entidad controlada y los reducers de siempre (`stats.full`, `spell.list`) los
aplican sin distinguir: `stats`, `spells` y la barra pasan a ser los de la entidad jugada, como en el
Flash. Tras el turno controlado (y antes de `GE`) llega la serie con el id propio y todo vuelve. Lo
que depende de «quién soy» usa `selectPlayedId`: acuses, `selectIsMyTurn`, `spellCasts` y el HUD.
Tests: `fight: SLA sets cooldown of played fighter`, `fight: AI to self clears controlledId`.

## 4. Integración con `actors` (sprint 13)

`actors` tiene lo que se dibuja; `fight.fighters` los datos de pelea. Reglas (las aplica T5, siempre en
el mismo paso de `reduce`, de modo que ningún estado intermedio queda visible):

1. **(I1) Altas.** Un `actor.list` en pelea pasa primero por `reduceActorList` (sprint 13, sin cambios) y
   después cada entrada `add`/`alter` con `wire.type` `fighterPlayer`, `fighterMonster` o
   `fighterCollector` crea o sustituye su `FighterState`: `team = wire.team` (0 o 1; otro valor, la
   entrada se ignora en `fighters`), `cell`, `dir`, `hp = wire.lp`, `hpMax = wire.lpMax ?? null`
   (`fighterCollector` no tiene: `null`), `ap = wire.ap`, `mp = wire.mp`, `kind` según `FighterKind`
   (`state/fight.ts`), `dead/hidden/ready = false`, `states` vacío, `summonedBy` y `carriedBy` `null`
   (una re-creación `~` conserva `ready`, `states`, `summonedBy` y `carriedBy` del anterior). Una entrada
   `remove` quita el luchador de `fighters` y de `turnOrder`.
2. **(I2) Invocaciones y resurrecciones** (`GA` 180, 181, 780, 147, 185, 2144): `entry` se aplica como
   un `actor.list` de una entrada (I1) y además `summonedBy = actorId` del `GA`.
3. **(I3) Posición.** Todo cambio de celda va a los dos sitios: `GIC` (`fight.positions`), `GA;1`
   (actor con `movement` del sprint 14 en modo pelea; luchador con la celda final), `GA;4` (sin
   animación: `actor.movement = null`), `GA;5` (`movement` de una celda en modo `slide`), `GA;51`/`52`
   (el llevado pasa a la celda; `carriedBy = null`), `GTM` (celda no `null`). `GA;11` cambia `dir` en los
   dos. `GA;50` pone `carriedBy` y deja la celda del llevado igual a la del porteador.
4. **(I4) Muerte.** `GA;103` pone `dead = true` y el actor sigue en `actors` con
   `anim = { name: "die", loop: false, until: now + FIGHT_DIE_ANIM_MS }` (`GameActions.as:443`); quitarlo
   de la vista cuando termina es del sprint 18. Si llevaba a alguien, el llevado queda con
   `carriedBy = null` en su celda. Un `GTM` con `<id>;1` también pone `dead = true` (sin animación).
5. **(I5) Ocultos.** `GA;150` con `turns > 0` o `GTM` con celda `-1` → `hidden = true`, `cell` sin
   cambiar; `GA;150` con `turns = 0` o `GTM` con celda → `hidden = false`. El actor no se toca (el sprint
   18 decide cómo se dibuja).
6. **(I6) Bajas.** `GTM` quita de `fighters` y de `actors` lo que no viene en su lista; `GJK` vacía
   `actors` (`cleanMap(1)`, `Game.as:137-191`) antes de crear `FightState`.
7. **(I7) Fuera de pelea** no hay `fighters`; los reducers del sprint 13 y 14 siguen igual (el de
   `move.action` ya no hace nada en pelea y T5 enruta `move.action` a `fight/actions.ts`).

## 5. Cambio de control

- `selectPlayedId(state) = fight?.controlledId ?? character?.id ?? null` (hecho en T1).
- `account.playedId` (`AI` o `Aa`) en pelea: `id !== character.id` → `controlledId = id`; igual →
  `controlledId = null` y `controlledInfo = null`. Fuera de pelea no cambia el estado.
- `account.leaderInfo` (`AB`) en pelea → `controlledInfo = { id, name, level, classId, gfx }` (fuera,
  nada).
- `demonis.controllableSummons` (`XC`) en pelea → `summons = { count, max, controllable: ids }`.
- `spell.launchedCooldown` (`SLA`) con `fighterId === selectPlayedId` (con el estado de antes de aplicar
  el paquete) → `spellCasts[fighterId].cooldowns[spellId] = cooldown` (0 lo borra) y se borra
  `lastCast[spellId]`. Con otro id, nada (`Spells.as:41-52`).
- `spell.cooldown` (`SC`): vacío → nada (corrige D §3.17); `SC<h>;<t>` → como `SLA` para el luchador
  jugado.
- `spell.option` (`SLo+`/`SLo-`): se parsea para que deje de salir `malformed`; el reducer no lo guarda.
- Orden real (`Fight.java:1956-2060, 4697-4723`): `SC`, `AB`, `GM`, `AI`, `Ow`, `As`, `SB`, `Aa`, `SL`,
  `SLA`..., `XC`; antes de `GE` llega la serie con el id propio, así que el resultado llega con
  `controlledId = null`.

## 6. Enfriamientos y límites de lanzamiento

El reducer no tiene el lang (precedente del chat del sprint 16), así que **no** copia el intervalo del
lang al estado, a diferencia de lo que decía el paso 4 de T5. `SpellCastState` (`state/fight.ts`) guarda
contadores y el turno del último lanzamiento; el enfriamiento efectivo lo calcula
`spellCooldown(casts, spellId, interval)` (T4), que sí recibe el intervalo del lang:

```
spellCooldown(casts, spellId, interval):
  si casts == null → 0
  si casts.cooldowns tiene spellId → casts.cooldowns[spellId]
  si interval > 0 y casts.lastCast tiene spellId → max(0, interval - (casts.ownTurns - casts.lastCast[spellId]))
  si no → 0
```

Reducer (T5):

- `GA;300` con `actorId === selectPlayedId`: en `spellCasts[actorId]` (se crea vacío si falta),
  `perTurn[spellId] += 1`; si hay un luchador vivo en `cell`, `perTarget["<spellId>:<idLuchador>"] += 1`;
  `lastCast[spellId] = ownTurns`; borra `cooldowns[spellId]`. Abre `pending.fight.castOpenSince = now`.
- `GA;102` con `actorId === targetId === selectPlayedId` y `delta === 0` (el `-0` de
  `Fight.java:3355-3360`): `castOpenSince = null`. Se aplica también como delta de PA (no cambia nada).
- `fight.turnStart` de un luchador con entrada en `spellCasts` y `passive === false`: `ownTurns += 1`,
  `perTurn` y `perTarget` vacíos, cada `cooldowns` baja 1 y se borra al llegar a 0.

Ejemplo: hechizo con intervalo 2 lanzado con `ownTurns = 3` → en ese turno `3 - 3 = 0` → enfriamiento
2; en el siguiente turno propio (`ownTurns = 4`) → 1; en el otro (`5`) → 0.

## 7. Acuses, `Gt` diferido y `GC1`

Todo lo programa `game-core` con el `Clock` de la sesión (trampa: un héroe en segundo plano también
acusa y pasa turno). Línea de tiempo de un turno propio:

```
fightMove  → GA001<camino>, move.requested (transmitting)
GA<n>;1;<jugado>;a...  → actor.movement, PendingAck{n, fin de la línea de tiempo, "fightMove"}, move "moving"
  (fin de la animación) programador → GKK<n>, ack.sent (move "idle"; "fightMove" no suma awaitingBn:
  en pelea el servidor no manda BN, GameClient.java:7415-7466)
castSpell  → GA300<h>;<c>
GA;300;<jugado>;...    → spellCasts, castOpenSince = now
GA;102;<jugado>;<jugado>,-0 (unos 800 ms después) → castOpenSince = null
passTurn   → sin acuses, movimiento en idle ni lanzamiento abierto: Gt ya; si no: passQueued = true, { ok: true, queued: true }
  programador → Gt cuando acks = [] y castOpenSince = null y selectIsMyTurn; fight.passSent (passQueued = false)
  programador → a los 1500 ms de castOpenSince sin GA;102 -0: fight.castTimeout (castOpenSince = null)
GTF / GTS  → turn cambia; el reducer pone passQueued = false (un Gt en cola nunca sale en otro turno)
GE         → gameCreateDue = true; programador → GC1 cuando acks = []; fight.gameCreateSent
GV         → fight = null, gameCreateDue = true; programador → GC1 (enseguida si no hay acuses)
```

`fight.join` descarta `pending.acks` y deja `pending.move` en `idle` con `gaId = null` (el `cleanMap` del
Flash borra los sprites y con ellos sus acuses pendientes; resuelve «acks pendientes al empezar una
pelea» del informe del sprint 14).

## 8. Pendientes de otros sprints que se resuelven aquí

| Origen | Pendiente | Dónde se resuelve |
|---|---|---|
| `docs/backlog.md`, sprint 16 T3 | `GTM` y `FightState.self`: el HUD leía `fight.self` | T1: `self` desaparece; `selectDisplayedHp`/`selectApMp` leen `selectPlayedFighter` (hecho). T5 rellena `fighters` desde `GM` y `GTM` |
| `docs/backlog.md`, sprint 16 T3 | `SLA` y `SLo-` caen en `malformed` por el prefijo `SL` | T2 registra `SLA` (`spell.launchedCooldown`) y `SLo` (`spell.option`); T5 aplica `SLA` (sección 5) |
| `docs/backlog.md`, sprint 16 T1 | `FightState.spectator?` (canal `*` del espectador) | T1: `spectator: boolean` obligatorio en `FightState`; `intents/chat.ts` lo sigue leyendo igual. T5 lo rellena desde `GJK` |
| informe del sprint 14 | acuses pendientes al empezar una pelea | T5, en `fight.join` (sección 7) |
| sprint 14, reducer de `move.action` | en pelea no hace nada | T5: `reduce.ts` enruta `move.action` con `fight !== null` a `reduceFightAction` |
| sprint 14, `scheduler.ts` | solo acusa y vigila `transmitting` | T6: `Gt` diferido, cierre de lanzamiento a 1500 ms y `GC1` |
| sprint 14, `GAS`/`GAF` | prefijos más largos que `GA` | T2 (`fight.actionsStart`, `fight.actionsEnd`) |
| sprint 12, fuera de alcance | `GDZ` y `GDC` | T2 parsea; T5 guarda en `zones` y `cellOverrides`; el sprint 18 dibuja |
| sprint 13, fuera de alcance | estados de pelea | T5 (`GA;950` → `FighterState.states`) |
| informe del sprint 11 | `path-parity` ignora movimientos en pelea | sigue fuera: con `fighters` ya se puede reconstruir PM y ocupación; se anota en el backlog para cuando se quiera medir |
| sprint 16 T6 (backlog) | captura de pelea en `hud.spec.ts` | sprint 18 (necesita los escenarios de T7) |
| `decisions.md`, fila 29 | cambio de control en el núcleo | T2 y T5 (secciones 5 y 9) |

## 9. Firmas por tarea

Todas las firmas son exactas; lo que no se diga aquí lo fija el sprint. Las tareas no cambian tipos de
`state/fight.ts`, `packets/fight.ts`, `packets/control.ts` ni `packets/fightActions.ts`: si hace falta,
se para y se pregunta al orquestador.

### T2: parsers y emisores (`@dc/protocol`)

Parsers en `FIGHT_ENTRIES` (`packets/fight.ts`) y `CONTROL_ENTRIES` (`packets/control.ts`), cada uno con
`source` y comentario Java; el tipo de cada kind ya está en esos ficheros:

| Prefijo | Kind | Notas |
|---|---|---|
| `GJK` | `fight.join` | 6 campos; banderas `0`/`1` con `flag` |
| `GP` | `fight.places` | celdas con `codeToCell` (de 2 en 2; longitud impar → error); `myTeam` entero |
| `GIC` | `fight.positions` | ignora entradas vacías (el `\|` final) |
| `GICe` | `fight.positionError` | |
| `GR` | `fight.ready` | `GR<0\|1><id>` |
| `GS` | `fight.start` | |
| `GTL` | `fight.turnList` | ignora entradas vacías |
| `GTS` | `fight.turnStart` | 2, 3 o 4 campos; `total` `null` si falta; `passive` = cuarto campo `1` |
| `GTF`, `GTR` | `fight.turnEnd`, `fight.turnReady` | |
| `GTM` | `fight.turnStats` | `<id>;1` → `dead: true`; celda `-1` → `cell: null`; ignora entradas vacías |
| `GAS`, `GAF` | `fight.actionsStart`, `fight.actionsEnd` | `GAF<n>\|<id>` |
| `GIE` | `fight.effect` | v1 a v4 como texto; lanzador opcional |
| `Gd` | `fight.challenge` | `targetId` `null` si vacío; ignora campos de más |
| `GdOK`, `GdKO` | `fight.challengeResult` | prefijos propios; `culprit` decodificado con `decodeURIComponent` (si falla, el texto tal cual) |
| `GDZ` | `fight.zone` | varias entradas separadas por `\|` (glifos de zona) |
| `GDC` | `map.cellOverride` | varias entradas separadas por `\|`; `data` `null` sin `;datos;` |
| `GE` | `fight.end` | `type` 0 o 1 (otro → error); líneas por `result` y `type` con los índices de «Fin de pelea»; `\|` final sin línea; campos numéricos vacíos = 0 |
| `GV` | `fight.leave` | |
| `FC` | `fight.closedNotice` | |
| `AI`, `Aa` | `account.playedId` | `source` según el prefijo |
| `AB` | `account.leaderInfo` | colores con `color` de `fields.ts` (`-1` → `null`) |
| `SC` | `spell.cooldown` | vacío → `{ spellId: null, turns: null }` |
| `SLA` | `spell.launchedCooldown` | exactamente 4 campos, `cooldown >= 0` (si no, error) |
| `SLo` | `spell.option` | `+` → `canSeeAll: true`, `-` → `false`, otro → error |
| `XC` | `demonis.controllableSummons` | ids vacíos ignorados |

`parseFightAction(type: number, params: string): FightAction` en `packets/fightActions.ts`, exportada
desde `@dc/protocol`; reglas en la cabecera del fichero y en la tabla del sprint. Las entradas de
invocación se leen con el parser de entrada `GM` del sprint 13 con `fighting: true` (si no empieza por
`+`, `unknown` con `error`). No se registra como entrada: la llama T5 sobre `move.action.params`.

Emisores en `emit/fight.ts`, `out.fight` (añadir `FightOut` a `Out` y a `index.ts`; un caso por emisor en
`test/golden/emit-cases.ts` si el test de cobertura de emisores lo exige):

```ts
export interface FightOut {
  place(cell: number): string;                      // Gp<celda>        GameClient.java:7452-7461
  swap(fighterId: number): string;                  // Gm<id>           GameClient.java:6420-6438
  moveControlled(fighterId: number, cell: number): string; // Gm<id>;<celda>  Fight.java:4235-4266
  ready(ready: boolean): string;                    // GR1 / GR0        GameClient.java:7526-7566
  castSpell(spellId: number, cell: number): string; // GA300<h>;<c>     GameClient.java:6826-6874
  weaponAttack(cell: number): string;               // GA303<c>         GameClient.java:6876-6894
  pass(): string;                                   // Gt               GameClient.java:6407-6415
  leave(): string;                                  // GQ               GameClient.java:7463-7524
  kick(playerId: number): string;                   // GQ<id>
  challenge(playerId: number): string;              // GA900<id>        GameClient.java:6942-7020
  acceptChallenge(playerId: number): string;        // GA901<id>
  refuseChallenge(playerId: number): string;        // GA902<id>
}
```

El movimiento en pelea usa `out.move.request(path)` (`GA001<camino>`) y el acuse `out.move.ack`; `GC1` es
`out.game.gameCreate()`. No hay emisores nuevos para ellos.

Goldens: no hay `fixtures/golden/fight/` (el sprint 01 no capturó peleas). T2 añade los ejemplos del
sprint marcados como sintéticos según `packages/protocol/test/golden/README.md`; T7 los sustituye por
líneas grabadas. Checks: los de T2 en el sprint.

### T3: línea de visión y zonas (`rules/lineOfSight.ts`, `rules/zones.ts`)

```ts
export interface LosTrace { visible: boolean; visited: number[]; blockedAt: number | null }
export function lineOfSightTrace(map: PathMap, from: number, to: number, occupied: ReadonlySet<number>): LosTrace;
export function lineOfSight(map: PathMap, from: number, to: number, occupied: ReadonlySet<number>): boolean; // = trace.visible

export type ZoneReason = "A" | "R" | "T-unaligned" | "unknown";
export interface ZoneInfo { cells: number[]; targets: number[]; exact: boolean; reason?: ZoneReason }
export function zoneInfo(zone: string, center: number, origin: number, mapWidth: number, mapHeight: number, cellCount?: number): ZoneInfo;
export function zoneCells(zone: string, center: number, origin: number, mapWidth: number, mapHeight: number, cellCount?: number): number[];
export function isValidCoordinate(x: number, y: number, mapWidth: number, mapHeight: number): boolean;
```

- `visited` = celdas consultadas por `cellView`, en orden, con repeticiones (columna «Recorrido» de las
  tablas); `blockedAt` = la celda que devuelve `false`, `null` si `visible`.
- `PathMap` es el del sprint 11 (`width`, `cellCount`, `cells` con `lineOfSight`, `active`, `height`).
  Celda inexistente → `false` (en Java sería una excepción).
- `zone` = 2 caracteres (forma + tamaño en `HASH` de `@dc/protocol`); `mapHeight` obligatorio (T3b:
  los mapas modernos son 15x21 y `isValidCoordinate`/`drawCircleBorder` dependen del alto) y
  `cellCount` por defecto `cellCountFor(mapWidth, mapHeight)`. Forma desconocida → `exact: false`,
  `reason: "unknown"`. `zoneInfo(...).cells` sin repetidos, en el orden de primera aparición; con
  `exact: false`, `cells = targets = [center]`.
- `targets` (T3b) es la lista del servidor tal cual, sin las celdas `null` y **con repeticiones**: el
  servidor no deduplica (`getCasesImpactedInArea` y `GameCase.getTargets`, `Effect.java:301-302,
  2962-3004`) y aplica el efecto una vez por aparición (`Effect.java:335-356`). Se repite celda en `C`,
  `D` y `X` grandes (en 10000, `Xq` en la celda 0 da dos veces la 210: `15·14 = 14·15`); `O` y `T`
  comprueban `contains` y no repiten. **Decisión:** `cells`/`zoneCells` sirven para dibujar la zona;
  para objetivos y previsión de daño (sprint 18) se usa `targets`.
- Referencia: `tools/rules-ref` (T3b) compila los métodos puros de la 1.8.102 copiados en
  `tools/rules-ref/java/area/map/RulesRef.java` junto con el `ModernTerrainData.java` original y escribe
  `fixtures/rules/los-{10000,6731,31408}.json`, `zones-*.json`, `terrain-31408.json` y
  `terrain-digest.json` (`pnpm exec tsx tools/rules-ref/src/generate.ts`, Java 21). El port en
  TypeScript `tools/bot/scripts/los-reference.ts` se borra: arrastraba el mismo error de
  `Math.round` que la implementación y no servía de contraste.

### T3b: terreno moderno de la 1.8.102 (`rules/modernTerrain.ts`, `rules/modernTerrainData.ts`)

```ts
// CellData (rules/mapdata.ts) gana tres campos, null salvo en mapas con terreno moderno:
modernHeight: number | null; modernFightWalkable: boolean | null; modernRoleplayWalkable: boolean | null;
export function serverHeight(cell: Pick<CellData, "height" | "modernHeight">): number;            // LdV
export function fightMovement(cell: Pick<CellData, "movement" | "modernFightWalkable">): number;  // pelea
export function admitModernTerrain(h: { mapId: number; date: string; width: number; height: number }): ModernTerrainMap | null;
export function applyModernTerrain(cells: CellData[], h: ModernTerrainHeader): CellData[];
export function modernFloorHeight(floor: number): number; // Math.fround(Math.fround(floor * 27) / 860)
```

- Servidor: `GameCase.java:91-96` (altura `floor * 27f / 860f` y caminabilidad), `:117-119`
  (`isWalkable` en pelea), `ModernTerrainCells.java:13-27` (`admits`, `cell`), `GameMap.java:889-910`
  (la copia de pelea toma `terrain.fight`; fuera de pelea, `terrain.roleplay`).
- **Vía de los datos: módulo generado y versionado**, no etapa del pipeline. Motivos: (1) el origen es
  código del servidor que está en git (`Demonis/02-game/.../ModernTerrainData.java`), no los SWF del
  retrocliente que lee el pipeline; (2) el runtime no carga datos de mapa de `assets-out` en
  `game-core`: decodifica el `mapData` del `GDM` en el reducer, de forma síncrona y sin E/S, y el bot
  y los tests deben ver lo mismo; (3) es pequeño: 1.685 mapas x 595 celdas (12 MB de fuente Java)
  quedan en 203 KB con tramos (`flags` en un carácter por tramo de hasta 16; suelos solo en los 283
  mapas que los tienen, 3 caracteres por tramo). Se aplica en `buildMapState` con la condición
  exacta de `admits`: 15x21, `REVISION[id] == fecha del GDM` y datos para el id.
- `height` y `movement` no se tocan: `height` es la del Flash (dibujo, `spriteYOffset`) y `movement`
  la del A* fuera de pelea. La altura moderna (de -21,7 a 25,1, no múltiplo de 0,5) rompería
  `spriteYOffset`.
- Generar: `pnpm exec tsx tools/rules-ref/src/gen-terrain.ts` (`--check` compara sin escribir).
  El test `modernTerrain: catalog matches ModernTerrainData.java` compara los 1.685 mapas con un
  `Arrays.hashCode` calculado por el Java compilado (`fixtures/rules/terrain-digest.json`).
- Cifras con la BD 1.8.102 (`demonis_game.sql`): los 1.685 mapas del catálogo están en la BD con la
  revisión correcta; la caminabilidad de pelea difiere del `mapData` en 11.400 celdas de 1.291 mapas
  (11.167 caminables que dejan de serlo y 233 al revés); la altura de LdV difiere en 3.699 celdas con
  LdV de 270 mapas. Fuera de pelea, `terrain.roleplay` coincide con `serverWalkable` en todas las
  celdas: con esta BD no hay impacto fuera de pelea.

### T4: alcance, alcanzables y placaje (`rules/spellCast.ts`, `rules/reach.ts`, `rules/tackle.ts`)

```ts
export interface SpellZone { shape: string; size: number }
export interface SpellGradeData {
  ap: number; poMin: number; poMax: number; lineOnly: boolean; needLos: boolean; freeCell: boolean;
  poModifiable: boolean; perTurn: number; perTarget: number; interval: number;
  zones: SpellZone[];                 // normales y después críticos, de 2 en 2 con HASH
  requiredStates: number[]; forbiddenStates: number[]; minLevel: number;
}
export function spellGrade(lang: LangData, spellId: number, level: number): SpellGradeData | null; // lang.spells.S[id]["l"+level]
export function effectivePoMax(poMin: number, poMax: number, poModifiable: boolean, poBonus: number): number;
export function spellCooldown(casts: SpellCastState | null, spellId: number, interval: number): number; // sección 6

export interface SpellCastInput {
  map: PathMap;
  spellId: number;
  grade: SpellGradeData | null;      // null → "unknownSpell"
  isMyTurn: boolean;
  casterCell: number;
  cell: number;
  ap: number;                        // PA actuales del luchador jugado
  poBonus: number;                   // StatsState.range (efecto 117)
  occupied: ReadonlySet<number>;     // selectOccupiedCells
  targetFighterId: number | null;    // luchador vivo y visible en `cell`
  states: ReadonlySet<number>;       // FighterState.states del lanzador
  casts: SpellCastState | null;      // spellCasts del luchador jugado
}
export type SpellCastResult = { ok: true } | { ok: false; reason: SpellCastFailure }; // SpellCastFailure de intents/types.ts
export function checkSpellCast(input: SpellCastInput): SpellCastResult;

export function reachableCells(map: PathMap, from: number, mp: number, occupied: ReadonlySet<number>): ReadonlyMap<number, number>;
export function tackleEscapeChance(agiM: number, escapeM: number, agiP: number, tackleP: number, tacklerHasState95?: boolean): number;
export function enemiesAround(cell: number, mapWidth: number, cellCount: number, enemyCells: ReadonlySet<number>): number;
export function truncateAtTackle(cells: readonly number[], map: { width: number; cellCount: number }, enemyCells: ReadonlySet<number>): number[];
```

- Orden de `checkSpellCast`: el del sprint (pasos 1 a 9). `cooldown` usa `spellCooldown(casts, spellId,
  grade.interval) > 0`; `perTurn` y `perTarget` cuentan en `casts` (clave `"<spellId>:<targetFighterId>"`,
  solo si `targetFighterId !== null`). El nivel mínimo (`minLevel`) no se comprueba (el servidor no lo
  hace en el lanzamiento).
- `truncateAtTackle`: `cells[0]` es la celda de origen y nunca corta; devuelve el prefijo hasta la
  primera celda (índice >= 1) con 1 a 3 enemigos en `enemiesAround`.
- `reachableCells` excluye la celda de origen y las de `occupied`; el estado 95 del placador → `100`.

### T5: máquina de pelea (`fight/*.ts`, `reduce.ts`)

```ts
// fight/reducer.ts
export function reduceFightPacket(state: SessionState, packet: FightPacket, now: number): SessionState;
export function syncFightersFromActorList(state: SessionState, packet: PacketOf<"actor.list">): SessionState; // I1, tras reduceActorList
export function fighterKindOf(wire: ActorWire): FighterKind | null;   // null si no es un wire de pelea
// fight/actions.ts
export type NestedReduce = (state: SessionState, packet: ServerPacket, now: number) => SessionState;
export function reduceFightAction(state: SessionState, packet: PacketOf<"move.action">, now: number, nested: NestedReduce): SessionState;
// fight/control.ts
export function reduceControl(state: SessionState, packet: ControlPacket, now: number): SessionState;
// fight/result.ts
export function reduceFightEnd(state: SessionState, packet: PacketOf<"fight.end">, now: number): SessionState;
export function clearEndedFight(state: SessionState): SessionState;  // en map.data: phase "ended" → fight null, lastFightResult
```

- `reduce.ts`: todos los kinds de `FightPacket` (salvo `fight.end`, que va a `reduceFightEnd`) a
  `reduceFightPacket`; los de `ControlPacket` a `reduceControl`; `move.action` con `fight !== null` a
  `reduceFightAction(state, p, now, reduce)` (sin importar `reduce.ts` desde `fight/`: no hay ciclo);
  `actor.list` con `fight !== null` a `syncFightersFromActorList(reduceActorList(...), p)`; `map.data`
  aplica `clearEndedFight` antes que lo de siempre. Los kinds que solo se registran (`fight.actionsStart`,
  `fight.actionsEnd`, `fight.turnReady`, `fight.closedNotice`, `fight.positionError`, `spell.option`)
  devuelven el mismo estado.
- `fightKey = "<sessionId>:<mapId o 0>:<n>"` con `n = pending.fight.fightCount + 1`, que se guarda de
  vuelta en `pending.fight.fightCount` (empieza en 0 en `createInitialState`).
- `fight.join` (decisión 1): `createFightState(fightKey)` con `phase` (`state 2` → `placement`, `3` →
  `active`), `type = fightType`, `duel`, `spectator`, `canCancel`, `placementEndsAt = placementMs > 0 ?
  now + placementMs : null`; `actors = NO_ACTORS`; `pending.acks = []`, `pending.move` en `idle` con
  `gaId = null`; `pending.fight = { passQueued: false, castOpenSince: null, gameCreateDue: false,
  lastReadyAt: null, fightCount: n }`.
- `fight.places` → `myTeam` (0 o 1; otro → `null`) y `placementCells`. `fight.positions` → celdas
  (I3). `fight.ready` → `ready`, evento `{ t: "ready", id, ready }`. `fight.start` → `active`, evento
  `{ t: "start" }`. `fight.turnList` → `turnOrder`. `fight.turnStart` → `turn` (`startedAt = now`),
  `turnSerial + 1`, enfriamientos (sección 6), `pending.fight.passQueued = false`, evento
  `{ t: "turnStart", id, serial }`. `fight.turnEnd` → `turn = null`, `passQueued = false`, evento
  `{ t: "turnEnd", id }`. `fight.turnStats` → F4. `fight.effect` → se añade a `effects` (sin
  caducidad en este sprint). `fight.challenge` → se añade o sustituye por `type` con `status: "running"`;
  `fight.challengeResult` → `status` `ok`/`ko`. `fight.zone` → `zones` (`add` pone, `!add` quita).
  `map.cellOverride` en pelea → `cellOverrides` (`data null` quita); fuera de pelea, nada. `fight.leave`
  → `fight = null`, `gameCreateDue = true`.
- `move.action` en pelea, por `parseFightAction(type, params)`: tabla del sprint con I1 a I5 y F4;
  tipo 1 reutiliza el cálculo de `movement/reducer.ts` (extraer una función común está permitido) y
  añade el acuse de F2; tipo 300 y 102 según la sección 6; tipo 999 → `nested(state, parseServer(line,
  { fighting: true }), now)`; tipo 0 → igual que el sprint 14 (solo en `transmitting`); 900 con el
  personaje como retador o retado → `duel = { from: actorId, to: otherId }`; 901 o 902 que lo incluyan →
  `duel = null` (también fuera de pelea: el reducer de duelo no depende de `fight`). Cada acción añade un
  `FightEvent` (`seq = eventSeq + 1`, `at = now`, `actorId`), guardando los últimos `FIGHT_EVENTS_MAX`.
- `fight.end` → decisión 7: `phase = "ended"`, `result`, `turn = null`, `gameCreateDue = true`,
  `passQueued = false`, evento `{ t: "end" }`.
- HUD: ya adaptado en T1; el test `selectDisplayedHp: uses GTM in fight` debe seguir en verde.

### T6: intenciones, selectores y programador

Selectores (`selectors/fight.ts`, además de los tres de T1):

```ts
export function selectIsMyTurn(state: SessionState): boolean;          // phase "active", turn.actorId === selectPlayedId
export function selectOccupiedCells(state: SessionState): ReadonlySet<number>;  // vivos y no hidden
export function selectEnemyCells(state: SessionState): ReadonlySet<number>;     // vivos, no hidden, team !== jugado
export function selectSpellCooldown(state: SessionState, lang: LangData, spellId: number): number;
export function selectSpellCast(state: SessionState, lang: LangData, spellId: number, cell: number): SpellCastResult;
export function selectReachable(state: SessionState): ReadonlyMap<number, number>;  // vacío si no es mi turno o sin rejilla
export function selectFightPath(state: SessionState, cell: number): number[] | null; // findPath fight, maxSteps = PM, blockers = ocupadas sin la propia
```

`selectSpellCast` construye `SpellCastInput` con: `grade = spellGrade(lang, spellId, spells.byId[spellId].level)`
(`null` si el hechizo no está en `spells.byId`), `ap`/`casterCell`/`states` del luchador jugado,
`poBonus = state.stats?.range ?? 0`, `targetFighterId` = luchador vivo y no oculto en `cell`.

Intenciones (`intents/fight.ts`), cada una `(state, intent, now, lang) => IntentOutcome`. `handleIntent`
gana el cuarto parámetro opcional `lang: LangData = EMPTY_LANG` y `createSession` le pasa `opts.lang`.
`FightIntent` entra en `Intent`, en `INTENT_REGISTRY` y en el `switch`. Comprobaciones comunes primero:
`phase !== "world"` o sin personaje → `"phase"`; enteros no seguros → `"invalid"`; `fight === null` →
`"phase"` (salvo duelo y `leaveFight`).

| Intención | Rechazos, en orden | Envía |
|---|---|---|
| `fightPlace { cell }` | `"phase"` (no `placement`), `"notMyPlace"` (fuera de `placementCells[myTeam]`), `"occupied"`, `"ready"` (jugado listo) | `Gp<cell>` |
| `fightSwap { fighterId }` | `"phase"`, `"ready"` (alguno de los dos), `"notAlly"` (otro equipo o no existe) | `Gm<id>` |
| `fightMoveControlled { fighterId, cell }` | `"phase"`, `"ready"`, `"notAlly"`, `"notMyPlace"` | `Gm<id>;<cell>` |
| `fightReady { ready }` | `"phase"` | `GR1`/`GR0`; `lastReadyAt = now` |
| `fightMove { cell }` | `"phase"` (no `active`), `"notMyTurn"`, `"busy"` (`move.status !== "idle"`), `"noMp"`, `"noPath"` (`selectFightPath` `null` o vacío) | `GA001` + `encodePath`, `move.requested` |
| `castSpell { spellId, cell }` | `"phase"`, `"tooSoonAfterReady"` (`now - lastReadyAt < 500`), motivo de `selectSpellCast` | `GA300<h>;<c>` |
| `weaponAttack { cell }` | `"phase"`, `"notMyTurn"`, `"busy"` (lanzamiento abierto, acuses pendientes o `move.status !== "idle"`) | `GA303<c>` |
| `passTurn {}` | `"phase"`, `"notMyTurn"` | `Gt`, o `{ ok: true, queued: true }` con `passQueued = true` si hay acuses, `move.status !== "idle"` o `castOpenSince` con menos de `FIGHT_CAST_CLOSE_MS` |
| `leaveFight {}` | `"phase"` solo si `fight === null` | `GQ` |
| `kickFromFight { playerId }` | `"phase"` (no `placement`) | `GQ<id>` |
| `challengePlayer { playerId }` | `"fight"` (en pelea), `"sameMap"` (no está en `actors`) | `GA900<id>` |
| `acceptChallenge { playerId }` / `refuseChallenge { playerId }` | `"noDuel"` (`duel` no lo incluye) | `GA901<id>` / `GA902<id>` |

Programador (`movement/scheduler.ts`, mismo `createMoveScheduler` y misma `sync(state)`; nada de
temporizadores en las intenciones). `LocalEvent` gana (en `movement/local.ts`):

```ts
| { type: "fight.passSent" }                    // passQueued = false
| { type: "fight.castTimeout"; openedAt: number } // castOpenSince = null si sigue siendo openedAt
| { type: "fight.gameCreateSent" }              // gameCreateDue = false
```

En cada `sync`, en este orden: acuses (como hoy); si `castOpenSince !== null`, un temporizador a
`castOpenSince + FIGHT_CAST_CLOSE_MS` que aplica `fight.castTimeout`; si `passQueued`, `acks` vacío,
`castOpenSince === null` y `selectIsMyTurn` → `send(out.fight.pass())` y `fight.passSent`; si
`gameCreateDue` y `acks` vacío → `send(out.game.gameCreate())` y `fight.gameCreateSent`. Los envíos
inmediatos se hacen dentro de `sync` (no con `setTimeout(0)`), una vez por cambio de estado.

Tests de T6 con estados construidos (`makeFight`, `makeFighter`) y `createMoveScheduler` directo; el de
Héroes (`heroes: two sessions in a duel ack and pass independently`) y `GC1: sent after GE once acks
drain` por `createSession` necesitan T2 y T5 fusionadas.

### T7: escenarios y e2e

Sin interfaces nuevas: usa `Session`, `waitForPacket`/`waitForState`, las intenciones de T6 y
`selectSpellCast`/`selectReachable`. Snapshots del `FightState` sin `events`, con `Map`/`Set`
convertidos por el `toPlain` de `test/scenarios`.

## 10. Orden y paralelismo

```
T1 ──┬── T2 (protocolo) ───────────────────────────┐
     ├── T3 (LdV, zonas) ── T4 (alcance, placaje) ──┼── T6 (intenciones, selectores, programador) ── T7
     └── T5 (máquina de pelea) ─────────────────────┘
```

- **En paralelo desde ya:** T2, T3 y T5. T5 escribe sus tests con paquetes construidos como objetos
  (los tipos ya existen) y `parseFightAction` de T2 solo hace falta para ejecutarlos: si T5 termina
  antes, usa acciones construidas a mano en los tests de reducer y el escenario completo espera a T2.
- **T4** necesita `lineOfSight` (T3). **T6** necesita T3 y T4 para sus tests de `castSpell` y
  `fightMove`, y T2 y T5 para los dos tests de sesión citados; puede empezar los selectores e
  intenciones de colocación en cuanto T4 esté.
- **T7** necesita todo lo anterior fusionado.

## 11. Desviaciones respecto al texto del sprint

1. `FightState` no tiene `id` ni `self` (estado provisional del sprint 16): el HUD lee
   `selectPlayedFighter`. `spectator` pasa a obligatorio.
2. `turn.total` es `number | null` (el `GTS` de una reincorporación puede no traerlo, T2).
3. `spellCasts` usa `SpellCastState` con `lastCast` y `ownTurns` en lugar de copiar el intervalo del
   lang (sección 6): el reducer no recibe el lang.
4. `FightState.cellOverrides` (nuevo) guarda `GDC`; `GDZ` y `GDC` admiten varias entradas por línea
   (`Glyph.java:90-135`), que la tabla del sprint no recogía.
5. `FightEvent.action` usa `FightMarker` con campos propios por hito (`serial` en `turnStart`, `ready`
   en `ready`) en lugar de `{ t; id? }`.
6. El acuse del movimiento en pelea es `kind: "fightMove"` (no `"move"`): en pelea no hay `BN`.
7. `StatsState.range` (efecto 117) para `poBonus`.
8. `PendingFightState` gana `fightCount` (contador de `fightKey`, sin otro contador en el estado).
9. El glifo 307 trae `gfx` y `level` (`Glyph.java:72-75`), con espacios que se recortan.
10. Emisores en `emit/fight.ts`, no `out/fight.ts`.
11. I1 con luchador ya conocido: Demonis reenvía `GM|+<luchador>` en plena pelea al cambiar de control
    (`GameMap.java:1478-1482`, `Fight.java:1981, 2003, 2036`), así que `add` y `alter` sobre un id que ya
    está en `fighters` conservan `ready`, `states`, `summonedBy`, `carriedBy` y `hidden`; un `lpMax`
    `null` del cable conserva el `hpMax` anterior. La resurrección `GA;181;<objetivo>;+...`
    (`Effect.java:2509-2513`) trae al resucitado como actor y no toca `summonedBy`.
12. `GV` vacía `actors` (el Flash hace `cleanMap` en `GCK`): si no, el `GDM` del mismo mapa no los quita.
    No rearma `gameCreateDue` si la fase ya era `ended` (el `GC1` ya se envió tras `GE`).
13. `GA;1` mueve también a los llevados por el actor a su celda final y suelta al que se mueve estando
    llevado (`Fight.java:3816-3821`, `:3762-3774`). `GTM` con muerto suelta a sus llevados y lo quita de
    `turnOrder`. `GA;104` del jugado cierra un `transmitting` (el placaje fallido no manda `GA;1` ni
    `GA;0`, `Fight.java:3702-3717`).
14. `weaponAttack` rechaza con `busy` durante un lanzamiento abierto aunque el servidor lo permitiría (lo
    dice la tabla del sprint).
15. (T3b) `ZoneInfo.targets` nuevo y `mapHeight` obligatorio en `zoneInfo`/`zoneCells`.
16. (T3b) La altura moderna no va en `CellData.height` (es la del Flash, se dibuja con ella) sino en
    `modernHeight`, leída con `serverHeight`; la caminabilidad de pelea, en `modernFightWalkable`,
    leída con `fightMovement`.
17. (T3b) `fixtures/rules/los-10000.json` y `zones-10000.json` cambian de formato (matriz, trazas y
    `targets`) y los genera el Java real (`tools/rules-ref`), no el port borrado
    `tools/bot/scripts/los-reference.ts`.

## 12. Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | ¿Hay que acusar los `GA<n>` del placaje fallido (104, 129, 102 sin tipo 1)? El servidor deja `curAction = ""` y no espera `GKK` (`Fight.java:3693-3709`) | Bajo | No se acusan (decisión 3: solo tipo 1); si el e2e de T7 muestra turnos bloqueados tras un placaje, se revisa |
| 2 | Caducidad de `effects` (`GIE`) | Bajo | Sin caducidad en el sprint 17; el sprint 18, que los muestra, decide la regla con el Flash |
| 3 | Nombre de la animación de muerte (`"die"`) en los sprites exportados | Bajo | `"die"`; el sprint 18 lo mapea al nombre real del sprite |
| 1 (resultado) | Placaje fallido sin acuse, resuelta por el e2e de T7 (22-oct-2026) | Bajo | Placaje fallido (`GA;104`, `GA;129`, `GA;102 -0`, `GAF`) sin `GA;1`: el servidor deja `curAction` libre y el `Gt` siguiente funciona (`GTF`). No se acusa; se queda así |
| Sprint 17, pregunta 2 (resultado) | `GKK<n>` tras `GAF`, resuelta por el e2e de T7 | Bajo | Con `GAF<n>\|<id>` tras movimientos, hechizos y arma no hubo turnos bloqueados en ninguna ejecución: el `GKK<n>` tras `GAF` no se envía y no hace falta la bandera |
| 4 | `FighterKind` `double` (id negativo de `fighterPlayer`) y `prism` (gfx 8100/8101) | Bajo | Esas reglas; solo afectan a etiquetas del sprint 18 |
