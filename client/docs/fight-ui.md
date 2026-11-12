# Contrato de presentación de la pelea (sprint 18)

> **Sprint 54 (T7).** La disposición y el aspecto de la capa de combate son ahora los de la maqueta v16b
> (`docs/hud-v16.md` §4); están en la sección 13. Lo de las secciones 1 a 12 sobre modos, marcas,
> efectos, invariantes y lógica sigue valiendo: la T7 no cambió la lógica de `apps/web/src/renderer/fight/`
> ni de `game-core`. Lo que en ellas se dice de posiciones (línea de turnos arriba a la derecha, controles
> abajo a la derecha con el botón «Arma», ficha junto al ratón) queda sustituido por la sección 13.

Cómo se ve y se maneja una pelea: modos de interacción del mundo, marcas de celdas, escena de pelea
del mundo, secuenciador de efectos, estado inmediato frente a presentado, mensajes de pelea, modo
Criaturas, invariantes V1 a V5 y las firmas exactas que implementa cada tarea del sprint 18 (T2 a T7).
Lo escribe T1 (OPUS); lo leen T2 a T7 y los sprints 19 (Héroes) y 20.

Fuentes: `sprints/sprint-18-combate-pantalla.md` («Contexto mínimo»), `docs/fight.md` (núcleo de pelea,
sprint 17), `docs/CONTRACTS.md` C4, C6, C7 y C8, y `packages/world/README.md`. El estado de pelea
(`FightState`), las reglas y las intenciones son del sprint 17 y aquí no cambian.

## 1. Dónde vive cada pieza

| Pieza | Fichero | Quién | Estado |
|---|---|---|---|
| `FxCommand`, `WorldFightModel`, `WorldFxBatch`, `CreatureSource`, `CreatureSprite`, `CreatureResolver`, `WorldModel.fight`, `WorldDiff` `fight.model` y `fight.fx` | `packages/game-core/src/world/types.ts` (reexportados por `@dc/world`) | T1 | hecho |
| `selectWorldFight`, `newFxCommands`, `WorldModelOptions`; `selectWorldModel(state, lang?, options?)` y `diffWorld` con pelea | `packages/game-core/src/selectors/{worldFight,world}.ts` | T1 | hecho |
| `HighlightLayer`, `CellHighlight`, `WorldCursor`, `WorldFx`; `WorldView.setHighlights`, `setCursor`, `fx`; `WorldViewOptions.creatures` y `spellFx`; evento `dragDrop` con `WorldEvent.from` | `packages/world/src/types.ts`, `input.ts` | T1, T4 | hecho (`dragDrop` de T1; `setHighlights`, `setCursor` y `fx` de T4) |
| Claves, colores y tiempos (`HIGHLIGHT_KEYS`, `HIGHLIGHT_STYLES`, `TEAM_COLORS`, `FX_TIMINGS`; `OWN_TEAM_COLOR`, `RIVAL_TEAM_COLOR`, `teamColor` y `placementStyle` de la revisión final) | `packages/world/src/fight/constants.ts` | T1 | hecho |
| Selectores de presentación (más `selectTurnDurationMs` y `selectPlayedTeam` de la revisión final) | `packages/game-core/src/selectors/{fightView,fightFx,fightLog,fightResult,fight}.ts` | T1 firmas, T2 cuerpos | hecho |
| `FightSettings`, `DEFAULT_FIGHT_SETTINGS`, `readFightSettings` | `packages/game-core/src/fight/settings.ts` | T1 | hecho |
| Almacén `settings.fight` de la app (`useFightSettings`, `setFightSettings`) | `apps/web/src/renderer/hud/fightSettings.ts` | T1 | hecho; `WorldHost` ya pasa `creatures` y el lang a `selectWorldModel` |
| `ChatLineKind "fight"`, `ChatPart { t: "fightResult" }` | `packages/game-core/src/chat/types.ts` | T1, T6 | hecho (`fight` va al grupo `info`; el enlace es el botón `onFightResult` de T6) |
| `SpellFxMeta` y tipos de efectos, `SpellFxLibrary`, `TextureRef` | `packages/assets-runtime/src/spellFxTypes.ts` | T1 | hecho |
| `createSpellFxLibrary`, `adaptSpellFxMeta`, `creatureFor` | `packages/assets-runtime/src/{spellFx,creatures}.ts`, `adapters/sprint09.ts` | T1 firmas, T3 cuerpos | hecho |
| Render de pelea | `packages/world/src/fight/{Highlights,TeamMarks,Points,FxSequencer,SpellFxPlayer,Creatures}.ts` y el cableado en `WorldView.ts` | T4 | hecho (más `Bubbles.ts` y `Retained.ts`, el estado diferido de §5; `WorldView.debug` y `window.__dcTest`, §10 T4) |
| Componentes de UI de pelea | `packages/ui/src/fight/<Componente>/` | T1 stubs con props, T5 y T6 | hecho |
| `QuickBar.mode` y `QuickBar.availability` | `packages/ui/src/hud/QuickBar/QuickBar.tsx` | T1 props, T5 comportamiento | hecho |
| Modos de interacción y montaje | `apps/web/src/renderer/world/WorldInput.ts`, `apps/web/src/renderer/fight/` (texto central en `centerText.ts`) | T5 | hecho |
| Capa de combate del HUD flotante (sprint 54) | `packages/ui/src/fight/{FightHud,TurnTimeline,TurnControls,TurnButton,PlacementBar,FightActions,FightStatus,FighterTooltip}/`, `apps/web/src/renderer/fight/{ActiveFightHud,FightOptionsButton,FightStatusHost,FightHintLayer,roundCounter}.ts(x)` | Sprint 54, T7 | hecho (§13) |

## 2. Modos de interacción del mundo en pelea

El modo vive en la app (T5, `apps/web/src/renderer/world/WorldInput.ts`), por `WorldHost` y para la
sesión activa. No es estado del juego: al cambiar de héroe se recalcula desde el estado (V2).

```ts
type FightInputMode =
  | { kind: "placement" }
  | { kind: "move" }
  | { kind: "spell"; spellId: number }
  | { kind: "weapon" }
  | { kind: "idle" };
```

| Modo | Cuándo | Hover | Clic izquierdo | Arrastre (`dragDrop`) | Clic derecho / `Esc` |
|---|---|---|---|---|---|
| `placement` | `phase = "placement"` y no espectador | tooltip del luchador | celda libre de mi equipo: `fightPlace(cell)` | soltar el propio en una celda de mi equipo: `fightPlace(cell)`; un aliado controlable (`summons.controllable`) en celda libre de mi equipo: `fightMoveControlled(id, cell)`; soltar (el propio o un controlable) sobre un aliado: `fightSwap(idDelAliado)` | menú de actor (sprint 16) |
| `move` | `active` y `selectIsMyTurn` | celda: `move.reach` y `move.path` (`selectMovePreview`); coste en PM en las insignias; actor: tooltip | celda alcanzable: `fightMove(cell)`; actor: tooltip fijo (nada se envía) | nada | menú de actor |
| `spell` | clic en un hueco `ok` de la barra en `move` | `spell.zone` (vacía si no se puede lanzar ahí); cursor `spell` o `forbidden` | solo si `selectSpellCast(...).ok` (V4): `castSpell(spellId, cell)` y vuelta a `move`; si no, línea de chat con el motivo | nada | vuelta a `move` |
| `weapon` | botón «Arma» de `TurnControls` en `move` | `spell.zone` del arma (zona `Pa`, pregunta abierta 3 del sprint) | `weaponAttack(cell)` si la celda está a distancia 1 y no hay lanzamiento abierto; vuelta a `move` | nada | vuelta a `move` |
| `idle` | turno ajeno, espectador o fase `ended` | tooltips | nada en celdas; actor: tooltip | nada | menú de actor |

Transiciones (siempre desde el estado inmediato, §6):

| De | A | Disparador | Qué se limpia (`setHighlights` con `cells: []`) |
|---|---|---|---|
| (sin pelea) | `placement` / `idle` | `fight` pasa a no nulo (`GJK`) | nada (escena nueva); se pintan `placement.team0` y `placement.team1` |
| `placement` | `move` o `idle` | `phase` pasa a `active` (`GS`) | `placement.team0`, `placement.team1` |
| `idle` | `move` | empieza mi turno (`GTS` del jugado) | nada |
| `move` | `spell` / `weapon` | clic en hueco `ok`, atajo `1`..`0` o botón «Arma» | `move.reach`, `move.path`; se pintan `spell.range` y, con `advancedLos`, `spell.allowed` |
| `spell` / `weapon` | `move` | clic que envía, clic derecho, `Esc`, hueco no `ok` | `spell.range`, `spell.allowed`, `spell.zone`; cursor `default` |
| `spell` | `spell` (otro) | clic en otro hueco `ok` | `spell.*` y se pintan las del nuevo |
| `move` / `spell` / `weapon` | `idle` | acaba mi turno (`GTF`, `GTS` de otro) o `passTurn` aceptado | `move.*`, `spell.*`; cursor `default` |
| cualquiera | (sin pelea) | `fight` pasa a `null` (`GV`) | todas (la vista lo hace sola con `fight.model` `null`) |
| cualquiera | recalculado | cambio de héroe (`showSession`) | todas (la vista lo hace sola); `spell` y `weapon` no se conservan |

- Con la tecla `selfCastKey` pulsada, el clic en un hueco `ok` lanza en la celda del jugado sin entrar en
  `spell` (`castSpell(spellId, celdaPropia)`, también sujeto a V4).
- Atajos (T5): `Espacio` o `F1` = «Pasar turno»; `1`..`0` = huecos 1 a 10; `Esc` = vuelta a `move`. El
  `Espacio` del paneo del sprint 12 sigue funcionando: «Pasar turno» solo se dispara al soltarlo sin
  haber arrastrado.
- `dragDrop` (sprint 18 T1, `packages/world/src/input.ts`): soltar el botón izquierdo tras moverse 4 px o
  más, sin paneo, sobre una celda distinta de la inicial. `from = { cellId, actorId? }` es lo que había
  bajo el puntero al pulsar; `cellId`/`actorId` del evento, lo que hay al soltar. El clic derecho y el
  central no arrastran.

## 3. Marcas de celdas (`CellHighlight`)

`setHighlights(list)` sustituye, por cada elemento, la marca de su `key`; las demás claves siguen como
estaban; `cells: []` borra esa clave. Las celdas inactivas no se pintan. En una celda con objeto de capa 2
y `movement > 1` la vista pinta en `object2` con `zIndex = celda*100 + 2` (lo decide la vista, T4).

| Clave | Capa | Color | Alfa | Celdas |
|---|---|---|---|---|
| `placement.team0` | `select` | propio `0x0000FF`, rival `0xFF0000` (espectador: `0xFF0000`) | 1 | `placementCells[0]` |
| `placement.team1` | `select` | propio `0x0000FF`, rival `0xFF0000` (espectador: `0x0000FF`) | 1 | `placementCells[1]` |
| `move.reach` | `zone` | `0x009900` | 0,3 | claves de `selectMovePreview(...).reach` |
| `move.path` | `select` | `0xFF6600` | 1 | `path` (sin la celda de salida) |
| `spell.range` | `zone` | `0x246696` | 0,3 | `rangeCells` |
| `spell.allowed` | `select` | `0x0066CC` | 0,5 | `allowedCells` (solo con `settings.fight.advancedLos`) |
| `spell.zone` | `pointer` | `0xFF6600` | 0,6 | `zoneCells` |

Las constantes están en `HIGHLIGHT_KEYS` y `HIGHLIGHT_STYLES` (`@dc/world`); quien construye las marcas
(T5) no escribe colores a mano. Las casillas de colocación toman el color de `placementStyle(equipo,
selectPlayedTeam(state))` (§11, punto 17). `showSession`, `map.replaced` y `fight.model` con `null` borran todas
las marcas y dejan el cursor en `default`. `setCursor` (`default`, `spell`, `forbidden`) es el cursor de
pelea; el de la entrada del sprint 12 (`pointer`, `grab`, `grabbing`) gana mientras se panea o se pasa
por un actor u objeto (T4 combina los dos).

## 4. Escena de pelea en el mundo (`WorldFightModel`, `fight.model`, `fight.fx`)

`selectWorldModel(state, lang?, options?)` añade `fight = selectWorldFight(state, options)`:

- `null` fuera de pelea. Si no, `teams` (todos los luchadores), `ready` (con `ready` y fase `placement`),
  `hidden`, `showTeamCircles = phase === "active"`, `creatures = options.creatures ?? false`,
  `fightKey`, `phase`, `playedId` (`selectPlayedId`), `playedTeam`, `sources` (§8), `lastSeq =
  eventSeq` y `fx`.
- `fx`: un `WorldFxBatch { seq, commands }` por evento retenido con algún comando, calculado con
  `fightFxCommands([evento], state, options.lang)` **una vez por evento** (memoizado por identidad del
  `FightEvent`: se calcula con el estado de cuando se vio por primera vez). Sin `options.lang`, `fx` va
  vacío.
- Referencialmente estable: misma pelea, actores, jugado y opciones, mismo objeto; los `Map`/`Set` con
  el mismo contenido conservan su identidad.

`diffWorld(prev, next)`, después de los de mapa y actores:

1. `fight.model` si cambia cualquier campo salvo `lastSeq` y `fx` (o la pelea aparece o desaparece:
   `fight: null` al terminar).
2. `fight.fx { fromSeq, commands }` con los comandos de los lotes de `seq > prev.lastSeq` (misma
   `fightKey`; con otra pelea o sin pelea previa, todos los de `next`), concatenados en orden. Solo si hay
   algún comando.
3. Tras un `map.replaced` (otra sesión u otro mapa), solo `fight.model` de la pelea nueva y **ningún**
   `fight.fx` (V2).

`showSession(model)` construye la escena de pelea desde `model.fight` y toma `lastSeq` como punto de
partida: no reproduce ningún comando de `fx` (V2). La vista guarda el modelo y lo aplica con
`TeamMarks` (círculos desde `GS`, marca de listo en la colocación, invisibles al 40 % si son el jugado o
de su equipo y ocultos si no) y `Creatures` (T4).

## 5. Secuenciador de efectos (`FxSequencer`, T4)

Uno por `WorldView`, alimentado por `fight.fx`. Cola FIFO de `FxCommand`:

| Comando | Bloquea la cola | Hasta |
|---|---|---|
| `spell`, `visual` | sí | evento `end` del efecto (el del camino que se reproduce: programa o horneado), o `FX_TIMINGS.spellMaxMs` (20000 ms); con asset ausente, efecto genérico y `missingAssetMs` (600 ms) |
| `casterAnim` | sí | `blockMs` (la animación sigue después si dura más; vuelve a `static` al terminar) |
| `slide` | sí | duración de su línea de tiempo (`movementTimeline`) |
| `teleport`, `remove` | no (0 ms) | se aplican al llegar al frente |
| `points` | no | cola propia por actor: uno cada `pointsMs` (800 ms) |
| `bubble`, `extraClip` | no | se pintan `durationMs` en paralelo |

- **Estado diferido en la escena.** Los diffs de actores llegan antes que su `fight.fx` (mismo lote). Para
  que la película cuadre, la vista retiene, mientras haya en cola un comando de ese actor, el cambio de
  celda de un `actor.changed` que tenga detrás un `slide`/`teleport` y el `actor.removed` de un actor con
  `casterAnim`/`remove` pendientes; los suelta al ejecutar el comando y, además, al terminar cualquier comando que
  bloquea (`FxSequencerHost.commandEnded`) suelta los que ya no tienen nada suyo en la cola. Un muerto sale del
  modelo de actores (`selectWorldActors` omite en pelea los luchadores `dead`), así que su `actor.removed` va en el
  mismo lote que el `casterAnim die` y el `remove` del `fight.fx` (§11, punto 17).
- **Desbordamiento.** Si la cola pasa de `FX_TIMINGS.overflow` (40) comandos, o el mundo no está montado o
  sin escena, se vacía aplicando solo el estado final: se sueltan todos los cambios retenidos (posiciones
  y bajas del estado) y no se reproduce nada.
- `idle()` es `true` con la cola vacía y nada bloqueando; `onDrained(cb)` avisa cada vez que se vacía.
- **El secuenciador nunca envía nada al servidor.** Los acuses (`GKK`, `Gt` diferido, `GC1`) los programa el
  núcleo (sprint 17) y no esperan a la animación. Un héroe en segundo plano no tiene secuenciador.

## 6. Estado inmediato frente a estado presentado

- **Inmediato** (lee el estado de la sesión en cada render): línea de turnos, banner (vida, PA, PM),
  `TurnControls`, `FighterTooltip`, barra de hechizos, previsualizaciones y validación de clics (V4),
  marcas de celdas, mensajes de pelea en el chat.
- **Presentado** (a ritmo del secuenciador): efectos de hechizo, animaciones del lanzador, números
  flotantes (cuando su comando llega al frente de la cola), burbujas, clips extra, deslizamientos y
  bajas de actores en la escena.
- Por eso la vida de la línea de turnos baja antes de que flote el número: es lo esperado.

## 7. Mensajes de pelea en el chat

- `fightLogLines(events, state, lang)` (T2) da líneas `kind: "fight"` sin `id` (`FightLogLine`), canal
  `"i"`, color `--c-chat-info` (grupo de filtro `info`). El hito `end` da «Combate terminado» con una
  parte `{ t: "fightResult", v }` y las líneas de XP, kamas, XP de gremio y XP de montura del propio
  (`printFightResultInfo`).
- Registro de la app (T5, `apps/web/src/renderer/hud/fightLog.ts`): por sesión, guarda las líneas de
  los eventos con `seq` mayor que el último visto (por `fightKey`), les da un `id` propio (positivo,
  en un rango que no choca con el del reducer) y `ChatPanel` recibe la mezcla con `selectChatLines` por
  `at` (como mucho `MAX_CHAT_LINES`). Sobrevive al fin de la pelea. Los rechazos de intenciones
  (`ok: false`) se añaden aquí también, con el texto en español de T5.
- `ChatLog` pinta `fightResult` como texto hasta que T6 lo haga botón (`onFightResult`) que reabre
  `lastFightResult`.

## 8. Modo Criaturas

- `settings.fight.creatures` (por defecto `false`, `useFightSettings`) entra en el modelo como
  `WorldFightModel.creatures` (`WorldHost` ya lo pasa). Solo actúa en pelea y nunca cambia el estado del
  juego (V5).
- `selectWorldModel` calcula `sources` por luchador: `character { classId }` para `player` (id >= 0) que
  no es invocación (`ActorWire` `fighterPlayer`); `monster { templateId }` para `monster` que no es
  invocación (`fighterMonster`); `none` para invocaciones (`summonedBy !== null`), dobles, recaudadores,
  prismas y luchadores sin actor.
- `creatureFor(source)` (T3) aplica la tabla del sprint y `WorldViewOptions.creatures` lo inyecta en la
  vista; `Creatures` (T4) redibuja con ese sprite (sin montura, escala 100, `anim*` → `anim8`) y lo
  devuelve al quitarlo.

## 9. Invariantes

- **V1.** La UI nunca construye paquetes: toda salida es una intención de C4 (`Session.do`), y el
  secuenciador y la vista no envían nada.
- **V2.** Cambiar de héroe reconstruye la escena de pelea desde el estado (`showSession`) sin reproducir
  efectos antiguos: `fight.fx` solo lleva eventos con `seq` posterior al último modelo mostrado de esa
  sesión, y tras `map.replaced` no hay `fight.fx`. La UI de pelea se remonta con `key = sessionId`.
- **V3.** La barra de hechizos es la de `selectPlayedId` (personaje o entidad controlada por `AI`/`Aa`),
  con `controlledInfo` en la cabecera.
- **V4.** En modo `spell` el clic solo envía si `selectSpellCast(state, lang, spellId, cell).ok`; si no,
  el motivo va al chat y no se envía nada.
- **V5.** El modo Criaturas no cambia el estado del juego, solo el sprite que dibuja la vista.

## 10. Firmas por tarea

Todas las firmas son exactas; lo que no se diga aquí lo fija el sprint. Ninguna tarea cambia los tipos de
§1 hechos por T1; si hace falta, se para y se pregunta al orquestador. Cada tarea toca solo sus ficheros;
los índices (`packages/*/src/index.ts`, `packages/ui/src/fight/index.ts`) ya exportan todo lo de T1 y solo
se tocan para añadir una exportación nueva (conflicto trivial: se conservan las dos partes).

### T2: selectores (`packages/game-core/src/selectors/{fightView,fightFx,fightLog,fightResult}.ts`)

```ts
selectPlacementView(state): PlacementView
selectTimeline(state, lang): TimelineRow[]
selectTurnRemainingMs(state, now): number | null
selectSpellBar(state, lang, now): SpellBarEntry[]
selectSpellPreview(state, lang, spell: number | "weapon", hoverCell: number | null): SpellPreview
selectMovePreview(state, hoverCell: number | null): MovePreview
fightFxCommands(events, state, lang): FxCommand[]
fightLogLines(events, state, lang): FightLogLine[]
selectFightResultView(result, state, lang): FightResultView
```

- Tipos en esos ficheros (`PlacementView`, `TimelineRow`, `SpellAvailability`, `SpellBarEntry`,
  `SpellPreview`, `MovePreview`, `FightLogLine`, `FightResultView`, `FightResultRow`, `FightResultBar`,
  `FightResultDrop`).
- `fightFxCommands` recibe un evento cada vez desde `selectWorldModel`: el resultado de un evento no
  depende de sus vecinos. Además de la tabla del sprint, el hito `turnStart` de un luchador `player` da
  `extraClip` `turn` de 1000 ms (provisional: `highlight.swf` del Flash, duración por confirmar con las
  capturas de T4). `gfx` va en texto (`String(gfx)`).
- Tests en `packages/game-core/test/selectors/fight{View,Fx,Log,Result}.test.ts`.

### T3: assets (`packages/assets-runtime/src/{spellFx,creatures}.ts`, `adapters/sprint09.ts`)

```ts
createSpellFxLibrary(baseUrl: string): SpellFxLibrary        // load(gfx) => Promise<SpellFxMeta | null>; texture(ref: TextureRef)
adaptSpellFxMeta(meta: unknown, program: unknown): SpellFxMeta
creatureFor(source: CreatureSource): CreatureSprite | null
```

- `SpellFxMeta` (`spellFxTypes.ts`): `symbols` con `root`, `move`, `shoot`, `duplicate` resueltos (alias
  seguidos), `SpellFxBakedSymbol` o `SpellFxProgramSymbol`; `program` = `program.json` opaco
  (`SpellFxProgram`) o `null`. El evento `stop` lo añade el adaptador en el último frame de un símbolo sin
  bucle.
- El check `creatureFor: summon gives null` se cumple con `{ kind: "none" }`: la detección de
  invocaciones está en `selectWorldFight` (game-core, ya probada en `worldFight.test.ts`).

### T4: render (`packages/world/src/fight/*.ts`, `WorldView.ts`)

- Sustituye los stubs de `WorldView.ts` (`setHighlights`, `setCursor`, `fx`, ramas `fight.model` y
  `fight.fx` de `apply`, `resetFight`) por `Highlights`, `TeamMarks`, `Points`, `FxSequencer`,
  `SpellFxPlayer` y `Creatures`, que leen `WorldViewOptions.creatures` y `WorldViewOptions.spellFx` (los dos
  opcionales, fijados por T1). `WorldHost` ya los pasa (`creatureFor` y `createSpellFxLibrary`).
- El programa opaco se convierte a `EffectProgram` de `effects-vm` en un único sitio
  (`SpellFxPlayer.ts`).
- Lee las constantes de `fight/constants.ts`; no las cambia.

**Hecho por T4** (decisiones de implementación):

- **Estado diferido (§5).** En pelea, un `actor.changed` con otra celda y un `actor.removed` se retienen y se
  deciden en una microtarea, ya con el `fight.fx` del mismo lote encolado: se sueltan si no hay
  `slide`/`teleport` (o `casterAnim`/`remove`) del actor en la cola. Un `actor.moved` (camino normal) suelta
  el cambio de celda al momento. `slide` desliza en línea recta en modo `slide` (`movementTimeline`) y bloquea
  su duración. El fin de pelea (`fight.model` `null`) vacía la cola aplicando el estado final.
- **Efectos.** Con `program` se reproduce el programa (`effects-vm`, un `step()` por frame, ganchos antes del
  primer paso, `cx` con `pieceColor`); sin programa, los horneados de `root`, `move`, `shoot` y `duplicate` con
  el mismo movimiento por `displayType` (parábola y copias calculadas en `ProjectilePath` y `DuplicateLine`, que
  usan los dos caminos). Un horneado sin evento `end` (ni del anfitrión en 30, 31, 40 y 41) desbloquea al
  terminar la primera pasada de su raíz. Las hojas de máscara no se pintan (`docs/backlog.md`). Sin asset:
  destello blanco de 300 ms en la celda objetivo y desbloqueo a los 600 ms (paso de índice 36), aviso una vez
  por gfx. Semilla de `random` estable por comando. Mipmaps: los activa `createSpellFxLibrary` (T3).
- **`casterAnim`.** De un `spell`, la primera de la lista `a~b` (determinista); se reproduce como animación
  pasajera de la capa de actores y vuelve al reposo a `max(blockMs, 1000)` ms. En modo Criaturas, `anim*` se
  reproduce como `anim8`.
- **Criaturas.** `ActorView` acepta `bodyKind` (`sprite` o `creature`) y `animAlias`; `ActorLayer` consulta
  `creatureOf(id)` al crear la vista y `refreshCreature(id)` la sustituye (la nueva antes de soltar la vieja).
- **Cursor.** `spell` = `crosshair`, `forbidden` = `not-allowed`; el de la entrada (`pointer`, `grab`,
  `grabbing`) gana si no es `default`.
- **`WorldView.debug` y `window.__dcTest`.** `WorldView.debug` (opcional en C7; `createWorldView` siempre lo
  da): `highlights()`, `cursor()`, `fxLog()`, `enqueueFx(commands)`, `freezeFx(on)`, `stepFx(frames)`,
  `fxFrames()`, `cellToCanvas(cell)`, `actorToCanvas(id)`, `creatureOf(id)` y `camera()` (añadido en el merge
  de T5: escala y origen del ajuste, zoom, paneo y encuadre del mapa, `WorldCameraState`).

**Gancho de pruebas unificado (merge de T5).** Un único `window.__dcTest`
(`apps/web/src/renderer/world/testHooks.ts`, `DcTestApi`), instalado por `WorldHost` una vez por vista y
solo si la página se abre con `?test=1`. La bandera sigue una sola vía: `parseBootQuery` da `boot.test` y `main.tsx` pasa
`testHooks` a `ActiveWorld` y de ahí a `WorldHost`. Ofrece:

| Miembro | Qué da | Origen |
|---|---|---|
| `camera()` | cámara real de la vista (`WorldView.debug.camera`) | T5, sobre la vista de T4 |
| `highlights()` | marcas pintadas en la vista (`DrawnCellHighlight[]`: clave, capa, color y celdas), tanto las de la entrada de pelea como las fijadas a mano | T4 |
| `setHighlights(list)`, `cursor()`, `setCursor(kind)` | marcas y cursor sin pasar por la entrada | T4 |
| `mode()` | modo de la entrada de pelea (§2); `idle` fuera de pelea | T5 |
| `fxLog()`, `fxIdle()`, `enqueueFx(commands)`, `freezeFx(on)`, `stepFx(frames)`, `fxFrames()` | secuenciador de efectos | T4 (`fxIdle` también T5) |
| `cellToPage(cell)` y su alias `cellToScreen(cell)`, `actorToPage(id)` | px CSS de la página, con la cámara real y la posición del lienzo | T4 y T5 |
| `creatureOf(id)`, `setCreatures(on)` | modo Criaturas | T4 |

T5 daba `highlights()` como `Record<clave, celdas>` de su propio registro y calculaba la cámara de zoom 1 sin
paneo; los dos se sustituyen por la vista (las marcas de la entrada pasan por `setHighlights`, así que la vista
las tiene todas). T7 amplía este mismo fichero.

### T5: UI de combate y entrada (`packages/ui/src/fight/{FightHud,PlacementBar,TurnTimeline,TurnControls,FighterTooltip}/`, `packages/ui/src/hud/QuickBar/`, `apps/web/src/renderer/world/WorldInput.ts`, `apps/web/src/renderer/fight/`, `apps/web/src/renderer/hud/fightLog.ts`)

- Props ya fijadas en los stubs (`*Props`); T5 puede añadir props opcionales, no cambiar las que hay.
- `QuickBar` con `mode="fight"` y `availability(spellId)`; añade `selfCastKey` y `onSpellSelfCast` si los
  necesita (opcionales).
- `WorldInput.ts`: modos de §2 con `setHighlights`, `setCursor`, `dragDrop` e intenciones.

### T6: resultado, duelo y opción de criaturas (`packages/ui/src/fight/{FightResultWindow,FightResultCompact,DuelDialog}/`, `packages/ui/src/hud/Chat/ChatLog.tsx` (solo el enlace `fightResult`), `packages/game-core/src/selectors/actorMenu.ts` («Desafiar»), `apps/web/src/renderer/fight/result*.tsx`, `duel*.tsx`)

- Usa `useFightSettings`/`setFightSettings` (`resultMode`, `creatures`) sin cambiar el fichero.
- El botón de opciones de pelea va en su propio fichero de `apps/web/src/renderer/fight/` y lo monta
  T5 en `FightHud` (prop opcional `options`), o T6 lo monta junto a la línea de turnos si T5 ya terminó.
  Merge de T5: `FightOptionsButton` va en el hueco `options` de `FightHud` (`main.tsx` lo pasa a
  `ActiveFightHud`), cuadrado de 34 como la bandera «Abandonar», con el menú hacia arriba; sale de
  `FightPanels`.

### T7: e2e (`apps/web/e2e/sprint18-fight.spec.ts`)

- `window.__dcTest` (solo `NODE_ENV=test`) expone la cámara, `cellToScreen`, las marcas vigentes de la
  vista (claves y celdas), el modo de entrada y el registro del `FxSequencer` (tabla de T4, «Gancho de
  pruebas unificado»).

### Orden y paralelismo

```
T1 ──┬── T2 (selectores) ──┬── T5 (UI e interacción) ──┬── T7
     ├── T3 (assets) ── T4 (render) ───────────────────┤
     └─────────────────── T6 (resultado, duelo) ───────┘
```

T2, T3 y T6 pueden empezar ya (T6 con datos de prueba del tipo `FightResultView`). T4 empieza con T3 o con
los stubs (efecto genérico). T5 necesita T2 para el comportamiento; sus componentes pueden empezar ya con
los tipos.

## 11. Desviaciones respecto al texto del sprint

1. `FxCommand`, `WorldFightModel`, `CreatureResolver` y los `WorldDiff` nuevos viven en
   `packages/game-core/src/world/types.ts` (no en `packages/world/src/types.ts`): los produce un selector
   de `game-core`, que no puede importar `@dc/world`. `@dc/world` los reexporta, como `WorldModel`.
2. `WorldFightModel` gana `fightKey`, `phase`, `playedId`, `playedTeam`, `sources`, `lastSeq` y `fx`: la
   vista no ve `SessionState` y los necesita para invisibles, criaturas y `fight.fx`. `teams` usa
   `FightTeam` (`0 | 1`).
3. `selectWorldModel(state, lang?, options?)` gana `WorldModelOptions { creatures?, lang? }`: el modo
   Criaturas es un ajuste, no estado, y `fightFxCommands` necesita el lang completo (`ActorLang` no basta).
4. `CreatureResolver = (source: CreatureSource) => CreatureSprite | null` y `creatureFor(source)` sin
   `actorWire` ni `lang`: la vista no tiene el `ActorWire`, y la regla de invocaciones necesita
   `FighterState.summonedBy`, que solo tiene `game-core`. La restricción `0x40`
   (`canSwitchInCreaturesMode`) no se aplica: Demonis manda la velocidad en ese campo. Los mutantes
   deberían quedar sin cambio, pero `FighterKind` no los distingue en pelea: hoy se tratan por su clase
   (pregunta abierta 3).
5. `WorldViewOptions.creatures` es opcional (el sprint la daba obligatoria), como `sprites`: sin ella el
   modo no cambia nada. La app la pasa en T4/T5.
6. `selectTimeline` devuelve las filas y el tiempo restante va en `selectTurnRemainingMs(state, now)` (el
   sprint lo ponía como `remainingMs(now)` dentro del resultado: una función en un resultado memoizado).
   `TimelineRow` gana `kind` y `gfxId` para el retrato.
7. `fightLogLines(events, state, lang)` gana `state` (los nombres de los luchadores están en `actors`) y
   devuelve líneas sin `id` (`FightLogLine`). Las líneas viven en un registro de la app (§7), no en
   `ChatState`.
8. `SpellBarEntry.iconRef` es el id del hechizo (la app lo traduce a URL, como `QuickBarSpellInfo.icon`);
   `position` es `null` si el hechizo no está en la barra.
9. `QuickBar.availability` es una función `(spellId) => QuickBarAvailability | undefined`, como
   `spellInfo`, y las dos props son opcionales (sin ellas, comportamiento del sprint 16).
10. `SpellFxMeta.program` es opaco (`SpellFxProgram`): `assets-runtime` no puede importar `effects-vm`.
    `TextureRef = { gfx, tex }`. El evento `stop` no existe en `spell-meta.schema.json`: lo sintetiza el
    adaptador.
11. Nuevo en C7: evento `dragDrop` y `WorldEvent.from` (la colocación por arrastre no tenía evento), y
    `WorldCursor`/`WorldFx` como nombres de los tipos de `setCursor` y `fx`.
12. Nuevo en C4: `ChatPart { t: "fightResult"; v }` para el enlace «Combate terminado».
13. `packages/assets-runtime/tsconfig.json` deja de ser `composite` con referencia a `game-core` (igual que
    `world` y `ui`): con la referencia, el primer import de tipos de `@dc/game-core` exigía compilar sus
    `.d.ts`. `knip.jsonc` ya no ignora `@dc/game-core` en `assets-runtime` porque ahora se usa.
14. `FightAction`, `FightDrop`, `FightResult` y `FightResultLine` se exportan desde `@dc/game-core` (ya
    estaban reexportados en `state/fight.ts`) para que `ui` no tenga que conocer `@dc/protocol`.
15. Notas de T2 (firmas sin cambios; helper interno nuevo `selectors/fightNames.ts`, no exportado del paquete):
    - `fightLogLines`: las claves de lang (`LOST_LP`, `WIN_LP`, `DIE`...) se leen de la familia `lang`; como
      `assets-out/` no está versionado y no se pudo comprobar el texto real, cada clave lleva una plantilla
      en español de respaldo en `fightLog.ts` (`TEMPLATES`). Los parámetros son `%1` = nombre y `%2` =
      cantidad o nombre del hechizo o estado. Las líneas de XP, kamas, XP de gremio y de montura del hito
      `end` son plantillas propias («Experiencia ganada: 1.250»), no claves de lang. De los `message`
      solo se comentan 105, 106 y 107 (`REDUCE_DAMAGES`, `RETURN_SPELL_OK/NO`, `RETURN_DAMAGES`); el
      orden de parámetros de esos tres sale de la memoria del Flash y está por confirmar.
    - `fightFxCommands`: el `weapon` usa `anim1` siempre (el lang de clase no trae animación de arma). El
      texto de fallo crítico es fijo («¡Fallo crítico!»). `lang` no interviene hoy.
    - `selectSpellPreview`: el arma tiene alcance 1 a 1 y zona de una celda, y se puede lanzar si es mi
      turno y la celda está a distancia 1 (sin PA ni LdV, que no manda Demonis). Con `poMax >= 63` el
      alcance es todo el mapa (como el Flash) aunque el hechizo sea solo en línea. `allowedCells` y `reason`
      de un hechizo son los de `selectSpellCast`, es decir la LdV del servidor (sprint 17).
    - `selectMovePreview`: `path` es el camino completo previsto y `stopsAt` la celda donde cortaría el
      servidor (`truncateAtTackle`); `tackleRisk` es verdadero con 1 a 3 enemigos junto a la celda de
      salida (con 4 el servidor no placa).
    - `selectTimeline`: un invisible conserva nombre y nivel pero `hp` y `hpMax` van a `null`. `hpMax`
      cae a `hp` hasta el primer `GTM`.
    - `selectFightResultView`: los ganadores son las líneas con `result` distinto de 0 (2 y 5; el 5,
      recaudador, queda por confirmar con una captura); el nombre del título es el del propio (o el
      del personaje si no aparece en el resultado); `xpBar` sale de la línea propia (`xpMin`, `xp`,
      `xpMax`, `xpWon`).

16. Decisiones abiertas de T6 (resultado de pelea):
    - «Repetir combate» sale deshabilitado con su motivo: el protocolo no tiene esa acción.
    - Energía perdida en la derrota: el servidor la manda solo como `Im034;<energía>`
      (`Fight.java:1700`, `:1815`), que hoy acaba como línea de chat. La ventana usa el texto genérico
      («Tu equipo ha caído y vuelves a tu punto de guardado») sin la cifra ni el nombre del punto de
      guardado que muestra la maqueta v10. Mostrarla exige guardar el `Im034` en el estado de la sesión
      (tarea de `game-core`, pendiente).
    - Retratos de personaje en las filas: ausentes (la maqueta los pinta; el resultado del `GE` no trae
      `gfxId` y el actor ya no está en el mapa).
    - Columnas de XP de gremio y de montura: van como línea bajo la barra de experiencia, no como
      columnas propias.
    - Iconos de botín: salen como «?» hasta que haya resolución de iconos de objeto
      (`assets-out/items/<n>-64.webp` son atlas por gfx, ver `docs/backlog.md`).
    - La derrota usa `Window` con `tone="danger"` (cabecera roja) en lugar de la pestaña roja central de la
      maqueta; la victoria conserva la cabecera de madera.
    - Capturas de Ladle: `fight--result-{full,compact,defeat,aggression,only-losers,more-loot}` y
      `fight--duel-dialog{,-challenger}` (nombres de historia en `Result.stories.tsx`), solo `-linux`.
    - Rareza: el `GE` manda el valor crudo de `ItemRarity.java` (100 común, 101 raro, 102 épico, 103
      legendario); los 0 a 5 antiguos son comunes.

17. Revisión final (22-oct-2026):
    - **Muertos.** Demonis solo manda `GA;103` al morir, nunca `GM|-id` (`Fight.java:3871-3909`).
      `selectWorldActors` omite en pelea los luchadores `dead` (su caché depende de `fight.fighters`, porque el
      `dead` de `GTM` no toca `actors`) y la vista retiene la baja hasta el `remove` (§5). `showSession` no pinta
      muertos (sale del mismo modelo) y `TurnTimeline` ya los quitaba (`selectTimeline`).
    - **Colores de equipo.** Manda la maqueta v10: casillas de colocación, círculos, borde y barra de vida de la
      línea de turnos y de la ficha del luchador por relación con el equipo de quien juega
      (`selectPlayedTeam`, `WorldFightModel.playedTeam`): propio azul (`0x0000FF`; `--c-team-own` `#0C46E8` en la
      UI) y rival rojo (`0xFF0000`; `--c-team-rival` `#E82C0C`); el aviso es siempre «Colócate en una casilla
      azul». El espectador, sin equipo, sigue por índice como el Flash (`TEAM_COLORS`, `--c-team-0/1`).
    - **Textos centrales en cola.** `GS` y `GTS` del jugado llegan en el mismo ms: «¡Que empiece el combate!»
      (2 s) y después «¡Te toca!» (1,2 s), en `apps/web/src/renderer/fight/centerText.ts`.
    - **Duración del turno.** `selectTurnDurationMs` la acota a 60000 ms (único sitio; `GTS<id>|1662832157`).
    - **Energía perdida.** `Im034;<energía>` llega antes del `GE` (`onPlayerLoose`, `Fight.java:5172`, llamado
      antes del envío del `GE` de `:4917`; no aparece en `fight-duel.jsonl` ni en `fight-pvm.jsonl`, que no tienen
      derrota). Se guarda en `FightState.energyLost` (y `SessionState.lastFightEnergyLost` tras el `GDM`) y
      `FightResultView.energyLost` lo da para el resultado de esa pelea; la derrota dice «Pierdes N puntos de
      energía y vuelves a tu punto de guardado». El nombre del sitio sigue sin mostrarse (`docs/backlog.md`).
      Esto sustituye la nota de energía del punto 16.
    - **`GICe`.** La colocación rechazada deja la línea de pelea «No puedes colocarte ahí» en el chat
      (`pushFightChatLine`, canal `i`); el parpadeo rojo de 300 ms del Flash queda en `docs/backlog.md`.
    - **Captura del HUD con entidad controlada.** La captura Playwright `fight-hud-controlled` se sustituyó por la
      historia de Ladle `fight--hud--controlled` (captura `-linux` de `pnpm test:visual` en `packages/ui`).

## 12. Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | Duración del clip de turno (`highlight.swf`) | Bajo | `extraClip` `turn` de 1000 ms; se ajusta con las capturas del Flash de T4 |
| 2 | ¿El reducer quita el actor de un muerto antes de que acabe la animación? | Bajo | La vista retiene el `actor.removed` mientras haya `casterAnim`/`remove` del actor en cola (§5), así que da igual el orden del reducer |
| 3 | Mutantes en modo Criaturas: el sprint dice «sin cambio», pero `FighterKind` no los distingue en pelea | Bajo | Se tratan por su clase; si T3 o T7 ven un mutante en pelea, `selectWorldFight` les da `none` con la marca que tenga su `GM` |

## 13. Disposición del sprint 54 (maqueta v16b)

Coordenadas lógicas del lienzo de 1280 × 800 (`calc(N * var(--u))`). La capa (`FightHud`, hueco
`hud-fight`) no recibe el ratón; solo sus piezas. Atributos de prueba: los `data-fight` de siempre
(`hud`, `turn-timeline`, `turn-controls`, `placement-bar`, `fighter-tooltip`, `challenges`,
`challenge-viewer`, `options`) y los nuevos `actions` (fila de abajo a la izquierda), `status` (retos y
efectos), `tactic`, `grid`, `fighter-info-toggle` y `show-cell`.

| Pieza | Componente | Sitio y aspecto |
|---|---|---|
| Línea de turnos | `TurnTimeline` (`label`, `portrait` con varias URL) | Centrada, `top 16`. «Ronda N» (o «Colocación», o «Combate» si no se sabe la ronda) y un retrato redondo de 54 por luchador vivo (70 el del turno, con brillo `--c-accent` y el reloj del turno como arco `--c-accent-glow`), anillo de vida en `--c-team-own` / `--c-team-rival` (por índice al espectador), nombre debajo y bonus («+N», `--c-ok`) y malus («−N», `--c-hp-ring`) en pastillas. Punto naranja en el jugado; `data-controllable` en las invocaciones controlables; «?» en los invisibles; los muertos salen (`selectTimeline`). 12 a la vista; con más, flechas. En la colocación la línea sale con los luchadores por equipos (`timelineRows`: el selector de siempre con el orden de `fighters`, porque aún no hay `GTL`) |
| Retratos | `timelinePortraits` (`fighterData.ts`) | Por orden: `artworks/faces/<gfx>.webp` (recortada en la cabeza si es un personaje), la ruta de `selectTimeline` (cabeza de clase, retrato de Demonis o del bestiario) y `artworks/big/<gfx>.webp`; si fallan todas, las iniciales |
| Ronda | `roundCounter.ts` | El protocolo no la manda: se cuenta en la app cada vez que el turno vuelve a un luchador anterior en `turnOrder` (los turnos saltados de un héroe inactivo suman sus vueltas). Si la sesión no vio el primer turno, `null` y la línea dice «Combate» |
| «¡Te toca!» y «¡Que empiece el combate!» | `FightHud` (`centerText.ts` sin cambios) | Pastilla bajo la línea, `top 110`: naranja la propia, madera la neutra; mismas duraciones (1,2 s y 2 s). El aviso fijo «Colócate en una casilla azul» se quita: lo da el aviso de la casilla |
| Ilustración del turno | `TurnIllustration` | `top 196`, bajo «¡Te toca!» y la cola de Héroes; misma duración y el mismo ajuste (`combat.turnIllustration`, `toggleTurnIllustration`) |
| Cola de turnos de Héroes | `TurnQueueStrip` | `top 150`, bajo la línea de turnos (antes arriba del todo, donde ahora va la línea) |
| Botón de turno | `TurnButton` en `TurnControls` y `PlacementBar` | `right 16, bottom 8`, redondo de 92 con el tiempo como anillo (`FightClock` en variante `ring`, `role="timer"` con `data-seconds`) y una pastilla encima. Mi turno: naranja «Pasar turno» («Pasando…» en cola), pastilla «Tu turno · 23 s», anillo blanco. Turno ajeno: gris «Esperando», deshabilitado (su nombre accesible sigue siendo «Pasar turno»), pastilla «<nombre> · 18 s» y anillo del color del lado de quien juega. Colocación: verde «Listo» o gris «No listo» (alterna como antes), pastilla «Colocación · 28 s» («Colocación» en duelo, sin anillo; «Esperando a los demás…» si ya estás listo). Espectador: gris y sin efecto |
| Fila de acciones | `FightActionRow`, `LeaveButton`, `FightSquareButton` | `left 12, bottom 86`, sobre la barra: pastilla roja «Abandonar» (mismo diálogo de confirmación) y botones cuadrados de 36 en `--c-hud-glass` con su nombre en tarjeta clara al pasar el ratón y `--c-accent` si están activos. En la colocación, primero Bloquear, Solo grupo (inerte sin grupo), Pedir ayuda y Espectadores (`PlacementBar`). Luego los de la app (`FightOptionsButton`): Modo táctico, Rejilla (`display.showGrid`), Información de los luchadores (abre o cierra la ficha del sprint 50 del jugado, o del que juega al espectador; solo en el turno), Enseñar una celda (salvo al espectador) y «Opciones del combate», un desplegable con lo menos usado: Modo criaturas, Jugadores en transparencia (`display.transparentPlayers`), Bloquear espectadores (solo el iniciador) y Resultado compacto. El espectador no tiene «Abandonar» |
| Retos y efectos del jugado | `FightStatus` en `StatusColumn` (`FloatingHud.fightStatus`, `FightStatusHost`) | Bajo el retrato (`left 18, top 150`), primero de la columna: cada reto como chip «Reto: <nombre>» con el bonus en una pastilla naranja (borde verde si se cumple, apagado si falla; un clic abre su ficha con «Ver el objetivo»), y debajo los efectos del jugado en casillas de 30 con sus turnos. En la colocación y en el turno. Las líneas del chat al cumplirse o fallar un reto siguen en `ActiveFightHud` |
| Ficha del luchador | `FighterTooltip` | Fija a la izquierda de la columna de botones (`right 76, top 76`), en `--c-hud-pop`: nombre, nivel y lado, barra de vida con los PV, PA y PM en pastillas (`--c-ap`, `--c-ok`), esquivas, las 5 resistencias con su elemento debajo (positivas en rojo, negativas en verde), estados y efectos. Sale al pasar el ratón por un retrato de la línea o por el luchador en el mundo, como antes |
| Avisos | `FightHintLayer` (en `WorldHost`, con `display.contextHints`) y `ContextHint` (acepta un aviso ya armado, `ContextHintContent`) | Colocación: sobre una casilla azul libre (de tu equipo, sin nadie, si aún no estás listo), «Colocación · Casilla azul libre» con «Clic: Colocarte aquí» y la tecla de `passTurn` para «Listo» (F1 por defecto: Intro es del chat desde la T5). Hechizo preparado sobre un luchador: «<nombre> · PV / PV máx.», «<hechizo> · N PA · alcance N» y hasta dos efectos del grado tal como los da el lang (el cliente no calcula el daño final, así que no se inventa), con «Clic: Lanzar <hechizo>» y «Clic der.: Cancelar». No cambian la entrada del mundo |
| Barra de hechizos | `QuickBar` (T3) | El arma es su primera casilla; `TurnControls` ya no tiene botón «Arma». En la colocación (sin arma) también recorta las casillas vacías del final para dejar sitio al botón de turno |
| Nombre del mapa | `MapTitle` (T6) | En pelea no se pinta nada: la línea de turnos ya dice que estás en pelea, así que se quita la pastilla «En combate» (decisión de la T7) |
| Resultado, duelo y espectador | `FightResultCompact` / `FightResultWindow`, `DuelDialog` | Sin cambios: el compacto va centrado a `top 280` y la ventana y el duelo son ventanas centradas; no chocan con la capa nueva |

Historias de Ladle: `Fight/HUD` (`Placement`, `TurnMine`, `TurnOther`, `ManyFighters`, `Spectator`,
`Controlled`, `PlacementWaiting`, `PlacementDuel`, `Passing`).
