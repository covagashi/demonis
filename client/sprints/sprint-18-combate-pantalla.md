# Sprint 18: combate en pantalla (colocación, línea de turnos, previsualización, barra de hechizos, efectos y resultado)

| Campo | Valor |
|---|---|
| Ejecutor principal | OPUS (UI de combate, renderer de zonas y efectos de hechizo; un error de criterio aquí se ve en cada pelea y en la pelea compartida de Héroes) + SONNET (selectores de presentación, cobertura de assets y e2e, sin nada visual) + SONNET (ventanas de resultado y diálogo de duelo con el sistema de diseño) |
| Revisión | OPUS final; T6 (SONNET) con revisión SONNET contra las capturas; T2, T3 y T7 (spec cerrada) pasan directas con sus checks en verde |
| Depende de | 09, 12, 13, 14, 15, 16 y 17 con informe `HECHO` |
| Carril | Serie |
| Acerca al modo Héroes | Sí: toda la pantalla de pelea se construye desde el `FightState` de la sesión activa (sprint 17), así que al saltar de héroe en mitad de un turno la escena, la línea de turnos y la barra de hechizos muestran al héroe que juega sin pedir nada al servidor; la barra sigue a la entidad controlada (`AI`/`Aa`) |

## Objetivo

Al terminar, en la app una pelea se juega entera con ratón y teclado: las celdas de colocación de los
dos equipos se ven con sus colores y se cambia de sitio con un clic o arrastrando (también a un
compañero propio), con el botón «Listo», la cuenta atrás y los retos; al empezar, cada luchador lleva
su círculo de equipo, la línea de turnos muestra el orden con vida y reloj, al pasar el ratón se ven las
celdas alcanzables y el camino, la barra de hechizos es la de la entidad jugada con su disponibilidad,
al elegir un hechizo se dibujan su alcance, las celdas válidas y la zona de efecto, y al lanzar se ven el
efecto del hechizo (assets del sprint 09), la animación del lanzador y los números de daño, cura, PA y
PM. Al final aparece el resultado completo o el compacto de Demonis. El modo Criaturas de Demonis
cambia los luchadores por criaturas. Se comprueba con tests de los selectores, tests de componente,
capturas Playwright en modo réplica comparadas con capturas del cliente Flash y un e2e de la app
contra Demonis con un rival del bot.

## Contexto mínimo

### Maqueta aprobada (manda sobre las maquetas de texto de este sprint)

Aprobada por el usuario en octubre de 2026 (índice y decisiones globales en `docs/maquetas/README.md`). Si el texto de una tarea y la maqueta no coinciden en lo visual, manda la maqueta; los datos y las reglas de protocolo siguen saliendo del Java de Demonis.

Combate v10 (18-oct-2026) más los bonus y malus que pidió el usuario. Capturas `docs/maquetas/capturas/18-combate-{colocacion,turno,victoria,derrota}.webp` y `16-hud-combate.webp`; comportamiento en `docs/maquetas/fuente/fight/combate.js`.

- **Colocación:** casillas de salida en azul (propias) y rojo (rivales) sobre la rejilla, aviso «Colócate en una casilla azul», cuenta atrás redonda y botón «Listo» abajo a la derecha del mundo.
- **Línea de turnos** arriba a la derecha con el retrato de cada luchador; sobre cada uno, contadores verde (bonus) y rojo (malus).
- **Buffs y debuffs:** franja de iconos con los turnos que quedan sobre los botones de opciones de combate; chips de cada efecto en la ficha flotante del luchador al pasar el ratón.
- **Opciones de combate:** botones cuadrados encima del banner, a la derecha: «Cerrar el combate» (candado), «Pedir ayuda», «Mostrar nombres y vida» y «Abandonar» (bandera), cada uno con su tooltip.
- **Resultado:** ventana «Victoria» o «Derrota» con la tabla Personaje / Experiencia (barra con lo ganado) / Kamas / Botín y los botones «Repetir combate» y «Cerrar»; en la derrota, la energía perdida y el aviso de vuelta al punto de guardado.
- El HUD en pelea es el del sprint 16 con las insignias de PA y PM resaltadas.

### Lo que ya existe (sprints 12 a 17)

- `FightState` (sprint 17, `packages/game-core/src/state/fight.ts`): `phase`, `myTeam`,
  `placementCells`, `fighters` (`hp`, `hpMax`, `ap`, `mp`, `dead`, `hidden`, `ready`, `states`, `team`),
  `turnOrder`, `turn`, `turnSerial`, `controlledId`, `controlledInfo`, `challenges`, `zones`, `events`
  (`FightEvent` con `seq` y `FightAction`), `result`; `lastFightResult` en `SessionState`.
- Reglas (sprint 17): `checkSpellCast`, `spellGrade`, `zoneInfo`, `lineOfSight`, `reachableCells`,
  `enemiesAround`, `truncateAtTackle`; selectores `selectPlayedId`, `selectPlayedFighter`,
  `selectIsMyTurn`, `selectOccupiedCells`, `selectSpellCast`, `selectReachable`, `selectFightPath`.
- Intenciones (sprint 17): `fightPlace`, `fightSwap`, `fightMoveControlled`, `fightReady`, `fightMove`,
  `castSpell`, `weaponAttack`, `passTurn`, `leaveFight`, `kickFromFight`, `challengePlayer`,
  `acceptChallenge`, `refuseChallenge`.
- Mundo (sprints 12 a 14): capas `zone` (500), `select` (600), `pointer` (700), `object2` (800, actores),
  `overlay` (900); `pickCell`; `CELL_COORD` (rombo por pendiente); `ActorView` con animaciones, eventos
  `end` y `sound` (`actorAnimEvent`); `ActorMotion` con `movementTimeline`; `flashCells`.
- UI (sprints 15 y 16): tokens, `Window`, `Dialog`, `Tooltip` (120 ms abrir, 180 ms cerrar), `Gauge`,
  `ItemSlot`, `ContextMenu.openAt`; `Banner` con insignias de PA y PM; `QuickBar` con
  `onSpellActivate(spellId)`; `ChatPanel`; `buildActorMenu` (la entrada «Desafiar» espera a este sprint).
- Assets: `@dc/assets-runtime` con `SpriteLibrary` (sprint 13). Los efectos de hechizo los publica el
  sprint 09 en `assets-out/spells/<gfx>/` (C6: `meta.json` + atlas, y `program.json` si es procedural
  o tiene `needsProgram`).

### Efectos del sprint 09: horneado, programa y `effects-vm` (C6, ADR 0001, `tools/pipeline/src/spells/README.md`)

- **Qué camino usa cada efecto.** 489 efectos: 259 solo horneados (`symbols` con `bakedFrames` y
  eventos), 145 procedurales (solo `ProgramSymbol` `{program: true, frames}` y `program.json`) y 85
  con `needsProgram` (9 paramétricos desviados y 76 horneados aproximados con `special` o
  `randomized`), que llevan las dos cosas. **Si hay `program`, se reproduce el programa**; el
  horneado de un `needsProgram` es solo el escenario por defecto (no ejecuta `onClipEvent` ni
  fundidos por código, no ve `removeMovieClip` de `_parent` y fija las tiradas: `511` queda en bucle
  sin `remove`). `spells/index.json` dice `hasProgram` por gfx.
- **`packages/effects-vm`** (sprint 09 T4; `world` puede importarlo). Superficie que se usa, y solo
  esa (la clase `Effect` expone además internos como `root`, `stage`, `holder`, `global` o `host`, que
  no son contrato; mejor envolverla en una interfaz propia de `world`):
  - `createEffect(program, {level, angle, displayType, seed, params?, cellFrom?, cellTo?, x?, y?})`;
  - ganchos del anfitrión `setOnInit(hook)` y `setOnEnterFrame(hook)` con `api.setProp/getProp/call`
    (lo que hace `VisualEffectHandler` por `displayType`: posición, proyectil, copias en línea).
    **Se fijan antes del primer `step()`**: uno fijado después no se ejecuta nunca, y un evento emitido
    con el anfitrión fuera de un gancho entre dos pasos se pierde (cada `step()` vacía la lista);
  - `step() -> {clips: VisibleClip[], events, done}`, un paso = un frame a 60 fps;
    `VisibleClip = {piece, m, cx?, mask?, masks?}` (matriz de mundo en el espacio del contenedor del
    efecto, en orden de pintado); la textura es `p<piece>` del atlas del efecto (escala 2, sin `res`);
  - eventos `end`, `remove`, `sound` y `timeout` (corte de seguridad a 1.200 pasos, `done: true`);
  - `diag` (instrucciones, avisos y nombres sin resolver) para el registro.
- **Pintado de `cx`:** la suma de alfa se pliega en el multiplicador, `a' = a * (am + aa / 255)`;
  sumada a toda la textura de la pieza pinta su rectángulo (`604`, rectángulos rojos). Misma regla que
  las piezas de sprites del sprint 13.
- **Tiempos:** el horneado descarta el primer tick vacío (`leadIn`) y el programa no, así que el mismo
  `end` llega un paso después con el programa (`2068`: 33 en el horneado, 34 en la máquina). No se
  mezclan tiempos de los dos caminos para un mismo efecto.
- **`displayType`:** el que manda el servidor en `GA;300`, no el que eligen las pruebas del sprint 09
  por los exports (`1013` es 11 en la base de datos y el spike lo prueba con 51; `2021`, `2060` y `2068`
  son 51 y tienen `shoot`).
- Aceptado en el sprint 09 (`tools/pipeline/spells/known-issues.json`): `2116` sin filtros, `911` sin
  `cercle`, `601` nunca se borra (lo corta el temporizador de seguridad), `213` con `math` indefinido.
- Piezas muy reducidas (escala 0,07 en `511`) se ven punteadas si se reduce la textura sin
  mipmapping: activarlo en las texturas de efectos o aceptarlo en la revisión visual.

### Constantes de pintado del cliente Flash (VERIFICADO-CLIENTE `dofus/Constants.as:117-192`, `ank/battlefield/mc/Zone.as:6`, `ank/battlefield/SelectionHandler.as:60-100`)

| Uso | Color | Alfa | Capa |
|---|---|---|---|
| Celdas de colocación equipo 0 / 1 (`TEAMS_COLOR`) | `0xFF0000` / `0x0000FF` | 100 % | `select` |
| Celdas alcanzables con los PM (`CELL_MOVE_RANGE_COLOR`) | `0x009900` | 30 % (`Zone.ALPHA`) | `zone` |
| Camino previsto (`CELL_PATH_COLOR`) | `0xFF6600` | 100 % | `select` |
| Alcance de hechizo (`CELL_SPELL_RANGE_COLOR`) | `0x246696` | 30 % | `zone` |
| Celdas donde se puede lanzar (opción «AdvancedLineOfSight») | `0x0066CC` | 50 % | `select` |
| Zona de efecto bajo el puntero (`CELL_SPELL_EFFECT_COLOR`) | `0xFF6600` | 60 % | `pointer` |
| Círculo de equipo bajo el luchador (`circle.swf` teñido con `TEAMS_COLOR`) | rojo / azul | 100 % | `object2`, por debajo del actor |
| Barras de vida de la línea de turnos (`TEAMS_COLOR_LIFE_BAR`) | `0xE82C0C` / `0x0C46E8` | | UI |

- Las celdas se pintan con el rombo de su pendiente (`CELL_COORD[groundSlope]`) en
  `cellToScreen(celda)`; si la celda tiene objeto de capa 2 y `movement > 1`, la selección se pone en
  `object2` con `zIndex = celda*100 + 2` (el Flash la mete en `Object2`, `SelectionHandler.as:66-84`)
  para que no la tape el objeto.
- Duración del aviso de crítico sobre el lanzador: `CRITICAL_HIT_DURATION = 5000` ms; secuenciador:
  `SEQUENCER_TIMEOUT = 10000` ms; efecto visual: `VISUAL_EFFECT_MAX_TIMER = 20000` ms.

### Interacción del cliente Flash en pelea (VERIFICADO-CLIENTE `dofus/aks/Game.as:137-560`, `managers/GameManager.as:360-474`, `aks/extend/GameActionsEx.as:417-619`)

- **Colocación** (`onPositionStart`): se pintan las celdas de los dos equipos; solo las del propio
  equipo son clicables (`Gp`). Al recibir `GR1<id>`, marca de «listo» sobre ese luchador (`ready.swf`);
  `GR0<id>` la quita. Con `GJK` de duelo, ventana «Listo / Cancelar» (`ChallengeMenu`); en PvM, cuenta
  atrás con los ms de `GJK`.
- **Arranque** (`onStartToPlay`, `GS`): se quitan las celdas de colocación, aparece la línea de turnos,
  el botón «Pasar turno» y los PA y PM; texto central «GAME_LAUNCH» 2 s; círculo de equipo bajo cada
  luchador; con el primer `GTS` se quitan las marcas de listo.
- **Turno** (`onTurnStart`): el actor del turno recibe el efecto `highlight.swf` en su celda (solo
  personajes); si es el jugado, sonido de turno, reloj del banner con los ms de `GTS` y notificación
  «PLAYER_TURN». Con `GTF`, se quita la interacción.
- **Hechizo elegido** (`GameManager.as:360-430`): se borran las zonas `spell` y `move`; si
  `poMax != 63`, alcance con `drawZone(celda, poMin, poMax', "spell", 0x246696, 'C' o 'X' si solo en
  línea)`, y con «AdvancedLineOfSight» se marcan las celdas válidas; con `poMax == 63` se pinta todo el
  mapa. Para cada zona de efecto del grado, salvo `tamaño >= 63` con forma distinta de `L`, se añade una
  forma de puntero en la celda bajo el ratón **solo si** el hechizo se puede lanzar ahí; si no, cursor
  de prohibido. Arma: lo mismo sin sumar la PO.
- **Lanzar sobre uno mismo** (Demonis, `DoAction_35.as`: «Tecla + clic en un hechizo compatible»): con la
  tecla configurable pulsada, el clic en el hueco del hechizo lanza en la celda propia.
- **Números** (`managers/FightPointAnimManager.as`): texto `"+n"` si positivo y `" -n"` si negativo;
  tipos: daño (PV negativos), cura (PV positivos), PA, PM; una cola por luchador (el siguiente sale cuando
  acaba el anterior); posición `y = y_sprite - 50` como mínimo 50 px desde arriba (`Battlefield.as:748-782`).
- **Muerte** (`GameActions.as:425-495`): animación `die` 1500 ms y el luchador desaparece de la línea de turnos.
- **Placaje** (104): mensaje «CANT_MOVEOUT» y animación `hit` del que se mueve.
- **Crítico** (301): sonido y clip extra sobre el lanzador 5000 ms. **Fallo crítico** (302, 305): burbuja
  «CRITICAL_MISS» sobre el lanzador.
- **Mensajes de pelea**: cada acción añade una línea al chat en el canal de información de pelea
  (`addFightEventMessage`, claves de lang `LOST_LP`, `WIN_LP`, `LOST_AP`, `WIN_AP`, `LOST_MP`, `WIN_MP`,
  `DIE`, `HAS_LAUNCH_SPELL`, `CRITICAL_HIT`, `CRITICAL_MISS`, `CANT_MOVEOUT`, `ENTER_STATE`, `EXIT_STATE`,
  `REDUCE_DAMAGES`, `RETURN_SPELL_OK`, `RETURN_SPELL_NO`, `RETURN_DAMAGES`, `INVISIBILITY`, `VISIBILITY`,
  `HAS_START_TRAP`, `HAS_START_GLIPH`, `HAS_DODGE_AP`, `HAS_DODGE_MP`, `HAS_ATTACK_CC_NAME`).

### Efectos de hechizo por `displayType` (VERIFICADO A §6.2, `ank/battlefield/VisualEffectHandler.as:26-232`)

`GA;300` trae `<hechizo>,<celda>,<gfx>,<nivel>,<tipoVisual>,<anim>,<delante>`; `GA;208`/`228` traen
`<celda>,<gfx>,<tipoVisual>,<anim>,<nivel>`; el arma (`GA;303`) solo trae la celda en Demonis
(`Fight.java:3160`), así que no tiene efecto propio, solo la animación del lanzador.

| `displayType` | Dónde | Qué se reproduce | Movimiento |
|---|---|---|---|
| `< 10` | no se muestra | | |
| 10, 12 | en el lanzador | línea de tiempo raíz | ninguno |
| 11 | en la celda objetivo | línea de tiempo raíz | ninguno |
| 20, 21 | en el lanzador, `rotate = ángulo` | `shoot` en el destino | instantáneo |
| 30, 31 | en el lanzador, `y - 10` | `move` (proyectil) y `shoot` (impacto) | parábola: g = 9,81, factor 0,5 (30) / 0,9 (31), velocidad 0,675 / 0,5 dividida por 3; espejo si `dx <= 0` |
| 40, 41 | en el lanzador | `duplicate` cada `20/3` px en línea recta (una copia cada 3 frames); 41 añade `shoot` al final | |
| 50, 51 | en el lanzador | línea de tiempo raíz con `cellFrom`/`cellTo` | la del propio efecto (programa del sprint 09) |

- `ángulo = atan2(destino.y - origen.y, destino.x - origen.x)` en grados; `level` = nivel del hechizo.
- El efecto avisa del impacto con el evento `end`; tras él siguen las acciones encoladas (números, muerte).
- La animación del lanzador: `anim<n>` del campo `anim` (o la lista `a~b`); `-1` = ninguna; `-2` = ninguna
  pero con efecto.
- Línea de tiempo a 60 fps (C6).

### Modo Criaturas de Demonis (VERIFICADO-CLIENTE `scripts/frame_1/DoAction_34.as:600-790`, `DoAction_35.as:20-190`)

- Opción `DemonisFightCreatures` (por defecto `false`), que se activa con el botón de ocultar
  luchadores de las opciones de pelea y se recuerda entre peleas. Solo actúa **en pelea**.
- Sprite de criatura:
  - Personaje de clase 1 a 12 (y que no tenga la restricción `0x40`, `canSwitchInCreaturesMode`,
    `dofus/datacenter/Character.as:175-178`): `clips/sprites/<clase>2.swf` (12, 22, ..., 122).
  - Clases modernas 21 a 27: `clips/sprites/demonis-creatures/<gfx>.swf` con
    `{21: 1537, 22: 1538, 23: 1886, 24: 3087, 25: 3372, 26: 3941, 27: 7251}`.
  - Monstruo: `demonis-creatures/1748.swf` si su plantilla está en la lista de jefes; si no, `1747.swf`.
    Jefes (78 plantillas): 58, 85, 86, 107, 113, 121, 147, 151, 173, 180, 226, 230, 232, 251, 257, 289,
    295, 373, 382, 404, 423, 430, 457, 478, 568, 605, 612, 614, 669, 670, 780, 792, 797, 799, 800, 827,
    854, 865, 866, 926, 929, 939, 940, 943, 1015, 1027, 1045, 1051, 1071, 1072, 1085, 1086, 1087, 1159,
    1170, 1184, 1185, 1186, 1187, 1188, 1194, 1195, 4104, 4110, 4123, 4129, 4135, 4136, 4143, 4150, 4151,
    4159, 4166, 4172, 4178, 4185, 4191, 4197.
  - Invocaciones y mutantes: sin cambio.
- Con criatura: sin montura, escala 100 % (ignora la del `GM`), y toda animación que empiece por
  `anim` se reproduce como `anim8`. Al desactivar, vuelven sprite, montura y escala.
- **Choque de nombres**: `demonis-creatures/1537.swf` y `1538.swf` existen también en `clips/sprites/`
  con otro contenido; las criaturas de Demonis van en un espacio propio (`assets-out/creatures/<gfx>/`).

### Resultado de pelea (VERIFICADO-CLIENTE `managers/GameManager.as:terminateFight, showEndPanel`, `DoAction_35.as:43-140`)

- Opción `UseLightEndFightUI` (Demonis: «Resultado de combate por defecto: Complet / Compact»). Con
  compacto y datos del propio, ventana `GameResultLight`; si no, `GameResult`. La ventana compacta tiene
  un botón `+` que abre la completa, y la completa uno `-` que vuelve a la compacta.
- **Compacto** (medidas del Flash en px, se pasan a unidades lógicas 1:1): ventana de 392 × 82, centrada en
  horizontal y con `y = max(12, min(alto - 94, 280))`; título «Victoire · <nombre>» si el propio está
  entre los ganadores, si no «Fin del combate · <nombre>» (aquí: «Victoria · <nombre>» / «Fin del combate · <nombre>»);
  botón cerrar en `(372, 7)` y botón `+` en `(352, 7)`; contenido en `(10, 30)`: caja de XP de 120 × 40 en
  `(0, 0)`, caja de kamas de 110 × 40 en `(128, 0)`, ambas con fondo `0xB5B093` y texto `0x514C3B` de 12 px
  (9 px si el número tiene más de 10 / 9 caracteres), con su icono de 18 px a la derecha; 4 huecos de
  botín de 29 × 29 en `x = 246 + i*32, y = 5`, con tooltip «<cantidad> x <nombre>»; los números con
  separador de miles.
- Además, en el chat: «GAME_END» con enlace para reabrir el panel y líneas con la XP, las kamas, la XP de
  gremio y la de montura ganadas (`printFightResultInfo`).
- Opciones de Demonis que existen pero son del sprint 30: `DemonisHideFightResult` (no abrir el panel) y
  `DemonisHideLevelPopup`.

### Ampliaciones de contrato de este sprint

- **Ampliación de C7** (`packages/world/src/types.ts`):
  ```ts
  export type HighlightLayer = "zone" | "select" | "pointer";
  export interface CellHighlight { key: string; layer: HighlightLayer; cells: readonly number[]; color: number; alpha: number }
  export type FxCommand =
    | { kind: "spell"; casterId: number; casterCell: number; cell: number; gfx: string; level: number; displayType: number; casterAnim: string | readonly string[] | null; inFront: boolean }
    | { kind: "visual"; casterId: number; cell: number; gfx: string; level: number; displayType: number }
    | { kind: "casterAnim"; actorId: number; anim: string; blockMs: number }          // arma, golpe, muerte
    | { kind: "points"; actorId: number; text: string; style: "damage" | "heal" | "ap" | "mp" }
    | { kind: "bubble"; actorId: number; text: string; durationMs: number }
    | { kind: "extraClip"; actorId: number; clip: "critical" | "turn"; durationMs: number }
    | { kind: "slide"; actorId: number; cell: number } | { kind: "teleport"; actorId: number; cell: number }
    | { kind: "remove"; actorId: number };
  // WorldModel gana: fight: WorldFightModel | null
  export interface WorldFightModel { teams: ReadonlyMap<number, 0 | 1>; ready: ReadonlySet<number>; hidden: ReadonlySet<number>; showTeamCircles: boolean; creatures: boolean }
  // WorldDiff gana: { kind: "fight.model"; fight: WorldFightModel | null } | { kind: "fight.fx"; fromSeq: number; commands: readonly FxCommand[] }
  // WorldView gana:
  //   setHighlights(list: readonly CellHighlight[]): void;   // reemplaza todas las de la misma key
  //   setCursor(kind: "default" | "spell" | "forbidden"): void;
  //   fx: { idle(): boolean; onDrained(cb: () => void): () => void };
  // WorldViewOptions gana: creatures: CreatureResolver (ver T3)
  ```
  `diffWorld` (sprint 13) emite `fight.fx` con los comandos de los `FightEvent` de `seq > prevSeq`, y
  `showSession` **no** reproduce comandos viejos (al cambiar de héroe se ve el estado, no la película).
- **Ampliación de C6**: `assets-out/creatures/<gfx>/` (criaturas de `clips/sprites/demonis-creatures/`,
  mismo formato que `sprites/`); lectura `SpriteLibrary.load("creature", gfx)`. Lectura de efectos:
  ```ts
  export interface SpellFxLibrary {
    load(gfx: string): Promise<SpellFxMeta | null>;    // null = no existe: se usa el efecto genérico
    texture(ref: TextureRef): Texture | undefined;
  }
  export function createSpellFxLibrary(baseUrl: string): SpellFxLibrary;
  ```
  `SpellFxMeta` son los tipos del sprint 09, adaptados en un único `adapters/sprint09.ts`. El runtime lee
  como mínimo: animaciones con nombre (raíz, `move`, `shoot`, `duplicate`), frames, eventos (`end`,
  `sound`, `remove`, `stop`) por frame y, si existe (procedurales y `needsProgram`), el programa del
  efecto, con prioridad sobre el horneado.
- **Ampliación de C4**: selectores de presentación en `packages/game-core/src/selectors/fightView.ts`
  (T2) y `ChatLine` gana el tipo `"fight"` (color `--c-chat-info`). Clave nueva en `settings`:
  `fight: { resultMode: "full" | "compact"; creatures: boolean; advancedLos: boolean; selfCastKey: "Alt" | "Control" | "Shift" }`
  (por defecto `full`, `false`, `true`, `Alt`).
- **Ampliación de C8**: componentes `FightHud`, `PlacementBar`, `TurnTimeline`, `TurnControls`,
  `FighterTooltip`, `FightResultWindow`, `FightResultCompact`, `DuelDialog` en `packages/ui/src/fight/`,
  todos con `sessionId`; `QuickBar` gana `mode: "world" | "fight"` y `availability`.

## Entregables

| Ruta | Qué es |
|---|---|
| `docs/fight-ui.md` | Contrato de presentación: modos de interacción, capas, secuenciador de efectos (T1) |
| `packages/game-core/src/selectors/fightView.ts`, `fightFx.ts`, `fightLog.ts`, `fightResult.ts` | Selectores puros (T2) |
| (sin etapa propia) | El sprint 08 ya exporta `demonis-creatures` a `assets-out/creatures/<gfx>/` con `kind: "creature"`; T3 solo lo comprueba |
| `packages/assets-runtime/src/{spellFx,creatures}.ts`, `adapters/sprint09.ts` | Carga de efectos y criaturas |
| `packages/world/src/fight/{Highlights,TeamMarks,Points,FxSequencer,SpellFxPlayer,Creatures}.ts` | Render de pelea (T4) |
| `packages/ui/src/fight/*` | UI de pelea (T5, T6) |
| `apps/desktop/src/renderer/world/WorldInput.ts` | Ampliado con los modos de pelea (T5) |
| `fixtures/visual/flash/fight/*.png` | Capturas de referencia del Flash |
| `apps/desktop/e2e/visual/fight.spec.ts`, `apps/desktop/e2e/sprint18-fight.spec.ts` | Capturas y e2e |
| `sprints/reports/sprint-18.md` | Informe |

## Tareas

### T1: contrato de presentación de la pelea (OPUS, invariantes entre núcleo, mundo y UI)

- **Lectura:** `docs/CONTRACTS.md` C7 y C8; `docs/fight.md` (sprint 17); este sprint, «Ampliaciones»,
  «Interacción del cliente Flash en pelea» y «Efectos de hechizo»; `packages/world/README.md` (sprints 12 a 14).
- **Pasos:**
  1. Escribir los tipos de «Ampliación de C7» y de C6 y los stubs de los componentes de C8.
  2. `docs/fight-ui.md`:
     - **Modos de interacción** del mundo en pelea y sus transiciones: `placement` (clic en celda propia =
       `fightPlace`; arrastrar el propio = igual; arrastrar un aliado controlable a una celda libre =
       `fightMoveControlled`; soltarlo sobre un aliado = `fightSwap`), `move` (por defecto en mi turno:
       hover = alcance y camino; clic = `fightMove`), `spell:<id>` y `weapon` (hover = alcance, válidas y
       zona; clic = `castSpell`/`weaponAttack`; clic derecho o `Esc` = volver a `move`), `idle` (turno
       ajeno o espectador: solo tooltips).
     - **Capas y keys** de `CellHighlight`: `placement.team0`, `placement.team1`, `move.reach`, `move.path`,
       `spell.range`, `spell.allowed`, `spell.zone`; qué limpia cada transición.
     - **Secuenciador** (`FxSequencer`, uno por `WorldView`): cola FIFO de `FxCommand`; bloquean `spell`
       (hasta `end` del efecto o 20000 ms; con asset ausente, 600 ms), `casterAnim` (`blockMs`), `slide`
       (duración de su línea de tiempo) y `teleport` (0); `points`, `bubble` y `extraClip` no bloquean
       (los `points` tienen su cola por actor, 800 ms cada uno). Si la cola tiene más de 40 comandos o el
       mundo no está montado, se vacía aplicando solo el estado final. **El secuenciador nunca envía nada
       al servidor** (los acuses son del núcleo, sprint 17).
     - **Estado inmediato frente a presentado**: la línea de turnos, el banner y los tooltips leen el
       estado (inmediato); los números flotan cuando su comando llega al frente de la cola.
     - Invariantes: (V1) la UI nunca construye paquetes; (V2) cambiar de héroe reconstruye la escena de
       pelea desde el estado sin reproducir efectos antiguos; (V3) la barra de hechizos es la de
       `selectPlayedId`; (V4) en modo `spell` el clic solo envía si `selectSpellCast` da `ok`; (V5) el modo
       Criaturas no cambia el estado del juego, solo el sprite.
- **Checks nombrados:** `pnpm check` con los tipos; `docs/fight-ui.md` enumera V1 a V5 y la tabla de modos.
- **Test primero:** no (contrato).

### T2: selectores de presentación (SONNET, datos puros con casos cerrados; nada visual)

- **Lectura:** `docs/fight-ui.md` (T1); este sprint, «Constantes de pintado», «Interacción del cliente
  Flash» y «Resultado de pelea»; `packages/game-core/src/selectors/fight.ts` y `rules/spellCast.ts`
  (sprint 17); `fixtures/scenarios/fight-duel.jsonl` (sprint 17).
- **Pasos (tests primero):**
  1. `selectPlacementView(state)` → `{ myTeam, cells: [team0[], team1[]], free: number[], ready: Set, endsAt, canReady, challenges }`
     (`free` = celdas de mi equipo sin luchador).
  2. `selectTimeline(state, lang)` → filas en orden de `turnOrder` sin muertos:
     `{ id, name, level, team, hp, hpMax, current, hidden, isPlayed, controllable }`; `name` de monstruos
     por el lang `monsters` (`M[plantilla].n`); `current` del `turn`; `remainingMs(now)`.
  3. `selectSpellBar(state, lang, now)` → los hechizos de `spells` (los de la entidad jugada) con
     `{ spellId, level, position, name, iconRef, availability: "ok" | "ap" | "cooldown" | "perTurn" | "state" | "notMyTurn", cooldownTurns }`
     (comprobaciones independientes de la celda de `checkSpellCast`).
  4. `selectSpellPreview(state, lang, spellId | "weapon", hoverCell)` →
     `{ rangeCells, allowedCells, zoneCells, canCast, reason }`: `rangeCells` = celdas con
     `poMin <= distance <= poMax'` (forma `X` si solo en línea, todo el mapa si `poMax == 63`);
     `allowedCells` = de esas, las que pasan `checkSpellCast`; `zoneCells` = unión de `zoneInfo` de cada
     zona del grado con `tamaño < 63` o forma `L` en `hoverCell` (vacía si no se puede lanzar).
     Arma: alcance del arma 1 a 1 (Demonis no manda datos de arma; ver Pregunta abierta 3).
  5. `selectMovePreview(state, hoverCell)` → `{ reach: Map<celda, pasos>, path: number[] | null, tackleRisk: boolean, stopsAt: number | null }`
     con `reachableCells`, `selectFightPath` y `truncateAtTackle` (`stopsAt` = celda donde cortaría el servidor).
  6. `fightFxCommands(events, state, lang)` → `FxCommand[]` (tabla en «Correspondencia de acciones»).
  7. `fightLogLines(events, lang)` → líneas de chat tipo `"fight"` con las claves de lang del contexto y
     sus parámetros (nombres resueltos).
  8. `selectFightResultView(result, state, lang)` → `{ won, title, me: { xp, kamas, guildXp, mountXp, drops: { templateId, name, quantity, rarity }[] } | null, winners[], losers[], xpBar: { min, value, max, gained } }`;
     `title` = «Victoria · <nombre>» o «Fin del combate · <nombre>».
- **Correspondencia de acciones a `FxCommand`** (`fightFxCommands`):

| `FightAction.t` | Comandos |
|---|---|
| `spell` | `spell` (con `casterAnim`: `anim<n>`, lista o `null`) |
| `visual` | `visual` |
| `weapon` | `casterAnim` con la animación de arma del actor (`anim` del lang de clase si existe; si no `anim1`), `blockMs 600` |
| `lp` | `points` `damage` (delta < 0, texto `" -12"`) o `heal` (`"+8"`); delta 0 no genera nada |
| `ap` / `mp` | `points` `ap` / `mp` salvo si `used` (102 y 129 no muestran número, igual que el Flash) |
| `die` | `casterAnim` `die` con `blockMs 1500` y después `remove` |
| `tackle` | `casterAnim` `hit` (`blockMs 0`) |
| `critical` / `criticalFail` / `weaponFail` | `extraClip` `critical` 5000 ms / `bubble` «¡Fallo crítico!» 2000 ms |
| `slide` / `teleport` | `slide` / `teleport` |
| `state`, `buff`, mensajes, `trap`, `glyph`, `dodgeAp`, `dodgeMp` | ninguno (solo log) |

- **Checks nombrados:** `selectPlacementView: free cells of my team`, `selectTimeline: order hp and current`,
  `selectTimeline: hides dead keeps hidden as unknown`, `selectSpellBar: availability reasons`,
  `selectSpellBar: follows controlled entity spells`, `selectSpellPreview: range circle and line shape`,
  `selectSpellPreview: zone only where castable`, `selectSpellPreview: poMax 63 covers map`,
  `selectMovePreview: reach path and tackle stop`, `fightFxCommands: table`, `fightFxCommands: used ap mp make no points`,
  `fightLogLines: spanish lang keys`, `selectFightResultView: winner title drops and xp bar`.
- **Test primero:** sí (interpreta reglas del juego y la correspondencia de acciones).

### T3: assets de criaturas y efectos (SONNET, etapa de pipeline y cargadores con salida verificable)

- **Lectura:** este sprint, «Modo Criaturas» y «Ampliación de C6»; informe `sprints/reports/sprint-08.md`
  (formato de `sprites/<gfx>/meta.json` y si exportó `demonis-creatures`); informe
  `sprints/reports/sprint-09.md` (formato de `spells/<gfx>/`); `packages/assets-runtime/src/sprites.ts` (sprint 13).
- **Pasos:**
  1. Si el sprint 08 no exportó `clips/sprites/demonis-creatures/*.swf`, etapa `creatures` en
     `tools/pipeline` que reutiliza la etapa de sprites del sprint 08 sobre esa carpeta y escribe en
     `assets-out/creatures/<gfx>/` (las 9: 1537, 1538, 1747, 1748, 1886, 3087, 3372, 3941, 7251). Comprobar
     que `assets-out/sprites/{12,22,...,122}/` existen (los exporta el sprint 08 con el resto de sprites).
  2. `createSpellFxLibrary(baseUrl)` sobre `spells/<gfx>/` con `adapters/sprint09.ts`; caché por gfx;
     `null` si no existe. Test sobre 3 efectos reales del informe del sprint 09: uno `timeline`, uno con
     `move`/`shoot` y uno con programa (procedural o con `needsProgram`; el adaptador expone `program`
     en los dos casos y el `ProgramSymbol` sin frames horneados).
  3. `SpriteLibrary.load("creature", gfx)` lee `creatures/<gfx>/` (el sprint 13 ya admite el tipo;
     aquí se comprueba con las 9 criaturas).
  4. `creatureFor(actorWire, lang)` en `packages/assets-runtime/src/creatures.ts` (puro) con las reglas del
     contexto: `{ kind: "sprite" | "creature"; gfx } | null`.
- **Checks nombrados:** `pnpm pipeline creatures` escribe 9 carpetas con `meta.json` (o el informe dice que
  el sprint 08 ya lo hizo); `creatureFor: class 8 gives sprite 82`, `creatureFor: class 23 gives creature 1886`,
  `creatureFor: boss template gives 1748`, `creatureFor: summon gives null`, `spellFx: loads three real effects`,
  `spellFx: missing gfx returns null`.
- **Test primero:** sí en `creatureFor` (regla del cliente); no en la etapa.

### T4: render de la pelea en el mundo (OPUS, zonas, marcas, números, criaturas y efectos de hechizo)

- **Lectura:** `docs/fight-ui.md` (T1); este sprint, «Constantes de pintado», «Efectos de hechizo» y «Modo
  Criaturas»; `packages/world/README.md`; `packages/world/src/actors/ActorView.ts` (sprint 13);
  `packages/assets-runtime/src/spellFx.ts` (T3); «Efectos del sprint 09» de este sprint;
  `docs/adr/0001-maquina-de-efectos.md` («Salida y API»); `packages/effects-vm/src/types.ts`.
- **Pasos:**
  1. `Highlights`: `setHighlights` pinta rombos `CELL_COORD[slope]` rellenos con color y alfa en su capa;
     celdas con objeto de capa 2 y `movement > 1` en `object2` con `zIndex = celda*100 + 2`; celdas
     inactivas no se pintan; una `key` nueva reemplaza la anterior sin parpadeo (reutiliza gráficos).
  2. `TeamMarks`: círculo de equipo (elipse de 30 × 15 px de Flash, borde de 2 px del color de equipo y
     relleno al 25 %) bajo cada luchador desde `GS` (`showTeamCircles`), con `zIndex` del actor menos 1;
     marca de listo (círculo verde `--c-ok` de 14 px con una marca de verificación blanca dibujada con trazos, no con fuente) sobre
     la cabeza durante la colocación; luchador `hidden`: alfa 40 % si es el jugado o de su equipo, si no
     invisible.
  3. `Points`: texto flotante en la capa `overlay`, fuente `--font-ui` negrita 14 px de Flash con borde
     negro de 3 px; colores daño `0xFF3300`, cura `0x33CC33`, PA `0x3399FF`, PM `0x66CC00`; sube 30 px en
     800 ms con alfa de 1 a 0 en los últimos 300 ms; cola por actor.
  4. `FxSequencer` con las reglas de bloqueo de T1, alimentado por `fight.fx`; `idle()` y `onDrained`.
  5. `SpellFxPlayer`: reproduce cada `displayType` de la tabla con los assets de T3 a 60 fps (con
     programa, `effects-vm` con un `step()` por frame, ganchos fijados antes del primer paso y cada
     `VisibleClip` pintado con la regla de `cx` de «Efectos del sprint 09»; sin programa, los frames
     horneados); eventos
     `end` (desbloquea), `sound` (emite `actorAnimEvent` tipo `sound`), `remove`/`stop`; efecto genérico si
     no hay asset (destello radial de 300 ms en la celda objetivo con el color del elemento si se conoce,
     si no blanco) y lo anota una vez por gfx en el registro. `casterAnim` usa el `ActorView` del lanzador
     y vuelve a `static` al terminar.
  6. `Creatures`: con `WorldFightModel.creatures` y en pelea, cada actor cuyo `creatureFor` no sea `null`
     se redibuja con ese sprite (sin montura, escala 100, `anim*` → `anim8`); al quitarlo, vuelve el normal.
  7. Tests de escena sin GPU (los del sprint 12/13) y capturas Playwright en modo réplica con
     `fixtures/scenarios/fight-duel.jsonl` y `fight-pvm.jsonl` (sprint 17) en momentos fijos: colocación,
     alcance de movimiento, previsualización de un hechizo con zona `Cb`, fotogramas 0, 10 y 30 de un
     efecto `displayType 30`, números de daño a 200 ms, modo Criaturas.
  8. Comparar con las capturas del Flash de `fixtures/visual/flash/fight/` (guion: sección «Pelea» nueva de
     `docs/visual-capture.md`: duelo `Dcuno`/`Dcdos` en el mapa 10000, colocación en 312 y 311, capturar
     colocación, alcance de movimiento, Pression seleccionado con el ratón sobre el rival y el modo Criaturas).
     Sin capturas del Flash, esta comparación queda `BLOQUEADO` y el sprint puede cerrar `PARCIAL`.
- **Checks nombrados:** `Highlights: replaces by key`, `Highlights: object cells go to object2`,
  `TeamMarks: circles after GS only`, `Points: queue per actor`, `FxSequencer: spell blocks until end`,
  `FxSequencer: missing asset uses generic and 600 ms`, `FxSequencer: overflow applies final state`,
  `SpellFxPlayer: projectile parabola for 30 and 31`, `Creatures: swap and restore`;
  `pnpm test:ui -- visual/fight` con `fight-placement.png`, `fight-move-reach.png`, `fight-spell-preview.png`,
  `fight-fx-30-f0.png`, `fight-fx-30-f10.png`, `fight-fx-30-f30.png`, `fight-points.png`,
  `fight-creatures.png` aprobadas (umbral 1 %) y, si hay capturas del Flash, comparación con `pixelmatch`
  (`threshold 0.15`, como mucho 6 % o listadas en `fixtures/visual/known-diffs.json` con motivo).
- **Test primero:** no.

### T5: UI de combate y modos de interacción (OPUS, UI de combate con muchos estados)

- **Lectura:** `docs/fight-ui.md` (T1); `docs/design-system.md` (sprint 15); este sprint, «Interacción del
  cliente Flash en pelea»; `packages/ui/src/hud/QuickBar/` (sprint 16); `apps/desktop/src/renderer/world/WorldInput.ts` (sprint 14).
- **Maqueta (lienzo 1280×800, unidades lógicas; el mundo ocupa `x 320..1280, y 0..650` y el banner `y 650..800`, sprint 16):**
  - **`PlacementBar`** (colocación): barra centrada sobre el mundo en `y = 12`, 420 × 56, fondo
    `--c-wood-800` al 92 %, radio `--radius-m`. Izquierda: cuenta atrás «0:45» (`--fs-l` negrita
    `--c-text-inverse`; oculta en duelo); centro: botón `primary` «Listo» (o «No listo» `secondary` si ya
    está listo); derecha: botón `secondary` «Abandonar» (abre `Dialog` «¿Abandonar el combate?»). Debajo,
    fila de retos: tarjetas de 40 × 40 con el icono del reto, tooltip con nombre, objetivo y bonus de XP y
    botín. Estados: **normal**; **listo**; **esperando a otros** (texto «Esperando a los demás…» bajo la
    barra); **error** (`GICe`: la celda parpadea en rojo 300 ms); **deshabilitado** (espectador: solo el
    reloj).
  - **`TurnTimeline`** (pelea activa): franja anclada abajo a la derecha del mundo, en `y = 650 - 64`,
    alineada a la derecha con margen 12; elementos de 44 × 56: retrato circular de 36 (artwork de clase o
    de monstruo; si falta, iniciales sobre el color de equipo), borde de 2 del color de equipo, barra de
    vida de 36 × 4 con `TEAMS_COLOR_LIFE_BAR` debajo; el actual mide 52 × 64 con borde de 3 `--c-accent` y
    un anillo de reloj alrededor (`Gauge` `ring`) con los ms restantes; el jugado lleva un punto `--c-accent`.
    Más de 16 luchadores: desplazamiento horizontal con flechas. Clic en un elemento = centra la cámara en
    ese luchador. Estados: **vacía** (antes de `GTL`: oculta); **normal**; **invisible** (retrato «?»
    al 60 %); **muerto** (sale de la franja); **turno ajeno** y **turno propio**.
  - **`TurnControls`**: botón «Pasar turno» de 120 × 40 a la izquierda de la barra de accesos del banner
    (`primary` en mi turno, deshabilitado fuera con tooltip «No es tu turno»), con el reloj del turno en
    segundos; con `passTurn` en cola muestra «Pasando…» y se deshabilita. Botón redondo de 40 «Arma» (icono
    de puño o del arma equipada) que entra en modo `weapon`. Insignias de PA y PM del banner (sprint 16):
    en pelea leen `selectPlayedFighter` y, al pasar el ratón por un camino, muestran el coste en PM en
    naranja.
  - **Barra de hechizos en pelea**: `QuickBar` con `mode="fight"`: pestaña «Hechizos» fija, cada hueco con su
    `availability` (`ok` normal; `ap` y `state` al 45 % con tooltip del motivo; `cooldown` al 45 % con el
    número de turnos en grande; `notMyTurn` al 70 %); con `controlledId`, cabecera «Juegas: <nombre>»
    (`controlledInfo.name`) en `--c-accent-soft`. Clic en un hueco `ok` = modo `spell:<id>`; con la tecla
    `selfCastKey` pulsada, lanza en la celda propia sin entrar en el modo.
  - **`FighterTooltip`**: al pasar el ratón por un luchador, `Tooltip` con nombre y nivel, `Gauge` de vida,
    PA y PM, resistencias (las 5 del `GM` de pelea) con las positivas en rojo y las negativas en verde (D
    §3.18, como Demonis) y estados activos por nombre del lang `states`.
  - **Texto central** «¡Que empiece el combate!» 2 s al `GS` y «Te toca» 1,2 s al empezar mi turno
    (`--fs-xxl`, `--c-text-inverse` con sombra), sin bloquear clics.
- **Pasos:**
  1. Componentes de la maqueta con test de componente y stories.
  2. `WorldInput` en pelea: según la fase y el modo, mapea `cellHover`/`cellClick`/`actorClick`/arrastres
     a `setHighlights`, `setCursor` e intenciones, usando los selectores de T2. `Esc` y clic derecho
     vuelven a `move`. Un resultado `ok:false` de una intención muestra el motivo en el chat como línea
     `"fight"` en español (`"notMyTurn"` → «No es tu turno», `"los"` → «No hay línea de visión», `"range"` →
     «Fuera de alcance», `"ap"` → «No tienes PA suficientes», `"line"` → «Solo en línea recta»,
     `"freeCell"` → «La celda debe estar libre», `"cooldown"` → «Hechizo en enfriamiento»,
     `"tooSoonAfterReady"` → «Espera un momento», `"busy"` → «Acción en curso»).
  3. Atajos: `Espacio` o `F1` = «Pasar turno»; `1`..`0` = huecos 1 a 10 de la barra; `Esc` = cancelar modo.
  4. Montaje en `GameLayout` con la sesión activa; al cambiar de héroe, todo se reconstruye con
     `sessionId` (V2).
- **Checks nombrados:** `PlacementBar: ready toggles and leave asks confirmation`,
  `PlacementBar: duel hides countdown`, `TurnTimeline: current has ring and accent border`,
  `TurnTimeline: dead fighter disappears`, `TurnControls: disabled when not my turn`,
  `TurnControls: shows passing while queued`, `QuickBar fight: availability styles and cooldown number`,
  `QuickBar fight: self cast key casts on own cell`, `FighterTooltip: resist colors`,
  `WorldInput fight: spell mode click casts only when castable`, `WorldInput fight: escape returns to move`,
  `WorldInput fight: drag ally to free cell sends Gm id cell`; capturas `fight-hud-placement.png`,
  `fight-hud-turn-mine.png`, `fight-hud-turn-other.png`, `fight-hud-controlled.png` aprobadas (umbral 1 %).
- **Test primero:** no.

### T6: resultado de pelea, diálogo de duelo y opción de criaturas (SONNET, paneles con maqueta cerrada)

- **Lectura:** `docs/design-system.md`; este sprint, «Resultado de pelea» y «Modo Criaturas»;
  `packages/game-core/src/selectors/fightResult.ts` (T2); `packages/ui/src/components/Window/` (sprint 15).
- **Pasos:**
  1. **`FightResultCompact`** con las medidas del contexto (392 × 82, cajas, iconos de XP y kamas como SVG
     del sprint 07, 4 huecos `ItemSlot` tamaño `s` con tooltip «<cantidad> x <nombre>», números con
     separador de miles) y botón `+` que abre la completa.
  2. **`FightResultWindow`** (`Window` de 640 × 420): cabecera con «Victoria» o «Derrota», duración
     «mm:ss» y bonus de estrellas si lo hay; dos tablas (Ganadores, Perdedores) con columnas Nombre, Nivel,
     XP (barra `Gauge` `xp` de `xpMin` a `xpMax` con lo ganado resaltado y el número «+132»), XP de gremio,
     XP de montura, Kamas y Botín (hasta 8 `ItemSlot` tamaño `s`, el resto con «+N»); fila del propio con
     fondo `--c-parch-100`; botón `-` que vuelve a la compacta y «Cerrar». Estados: **normal**; **sin
     botín**; **solo perdedores** (abandono); **agresión** (columnas de honor y deshonor en lugar de XP).
  3. Al llegar `GE`: según `settings.fight.resultMode` se abre una u otra; en el chat, «Combate terminado»
     con enlace que reabre el último resultado y las líneas de XP y kamas ganadas.
  4. **`DuelDialog`**: con `duel` donde el propio es el retado, `Dialog` «<nombre> te desafía» con
     «Aceptar» (`acceptChallenge`) y «Rechazar» (`refuseChallenge`); si el propio es el retador, aviso
     «Has desafiado a <nombre>» con «Cancelar» (`refuseChallenge`). La entrada «Desafiar» del menú de
     jugador del sprint 16 pasa a llamar a `challengePlayer`.
  5. Botón de opciones de pelea (redondo de 32 a la derecha de la `TurnTimeline`) con una casilla «Modo
     criaturas» que cambia `settings.fight.creatures` y `WorldFightModel.creatures`.
- **Checks nombrados:** `FightResultCompact: layout and loot tooltips`, `FightResultCompact: plus opens full`,
  `FightResultWindow: winners losers and own row`, `FightResultWindow: aggression shows honour`,
  `DuelDialog: accept and refuse call intents`, `ActorMenu: challenge enabled`; capturas
  `fight-result-compact.png`, `fight-result-full.png`, `fight-duel-dialog.png` aprobadas (umbral 1 %).
- **Test primero:** no.

### T7: e2e de la app contra Demonis y réplica (SONNET, flujo real comprobado por estado y paquetes)

- **Lectura:** `apps/desktop/e2e/` (sprints 14 y 16); `tools/bot/e2e/sprint17-fight.e2e.ts`;
  `docs/fight-ui.md` (T1); `docs/TESTING.md`.
- **Pasos:**
  1. `apps/desktop/e2e/sprint18-fight.spec.ts` (Playwright `_electron`): la app entra con `dctest1`; en
     el mismo proceso del test, un `BotSession` con `dctest2` (sprint 04). Los dos en el mapa 10000 (celdas
     400 y 414, `BATP` desde la app vía consola admin o desde el bot si es MJ). El bot desafía; la app
     muestra `DuelDialog` (`getByRole("dialog")`) y se pulsa «Aceptar». Se hace clic en la celda 312 en
     el canvas (coordenadas con `cellToScreen` y la cámara expuesta en `window.__dcTest`, solo en
     pruebas), «Listo»; el bot se coloca en 311 y se pone listo. En el turno de la app: clic en el hueco
     de Pression, hover sobre la celda del bot (comprobar en `window.__dcTest` que hay highlights
     `spell.range` y `spell.zone`), clic; esperar `GA;300` del propio y un `points` en el registro de
     `FxSequencer`; «Pasar turno». El bot pasa sus turnos; al tercer turno de la app, «Abandonar» →
     confirmar; esperar la ventana de resultado (completa por defecto) y que el mundo vuelva al mapa 10000.
  2. Réplica: `pnpm dev -- --replay fixtures/scenarios/fight-pvm.jsonl` arranca, muestra la línea de turnos
     y termina con la ventana de resultado (test `replay fight-pvm shows timeline and result`).
  3. `resetCharacter` de las dos cuentas al terminar.
- **Checks nombrados:** `pnpm test:ui -- sprint18-fight` (1 passed); `replay fight-pvm shows timeline and result`.
- **Test primero:** no.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| `selectPlacementView: *` a `selectFightResultView: *` | `packages/game-core/test/selectors/fightView.test.ts` | Presentación pura |
| `creatureFor: *`, `spellFx: *` | `packages/assets-runtime/test/{creatures,spellFx}.test.ts` | Criaturas y efectos |
| `Highlights: *`, `FxSequencer: *`, `SpellFxPlayer: *`, `Creatures: *` | `packages/world/test/fight/*.test.ts` | Render sin GPU |
| `PlacementBar: *`, `TurnTimeline: *`, `TurnControls: *`, `QuickBar fight: *`, `FighterTooltip: *` | `packages/ui/test/fight/*.test.tsx` | Componentes |
| `WorldInput fight: *` | `apps/desktop/test/WorldInput.fight.test.ts` | Modos de interacción |
| `FightResultCompact: *`, `FightResultWindow: *`, `DuelDialog: *` | `packages/ui/test/fight/result.test.tsx` | Paneles |
| `visual/fight` | `apps/desktop/e2e/visual/fight.spec.ts` | Capturas en réplica |
| `sprint18-fight` | `apps/desktop/e2e/sprint18-fight.spec.ts` | Pelea real en la app |

## Criterios de aceptación

```bash
pnpm check                                                      # verde
pnpm pipeline creatures                                         # 9 criaturas (o informe del 08 que ya las tiene)
pnpm vitest run packages/game-core/test/selectors/fightView.test.ts packages/world/test/fight packages/ui/test/fight
pnpm test:ui -- visual/fight                                    # capturas aprobadas; comparación con Flash bajo umbral o listada
pnpm test:ui -- sprint18-fight                                  # 1 passed
pnpm dev -- --replay fixtures/scenarios/fight-pvm.jsonl         # pelea completa con efectos y resultado
```

## Fuera de alcance

- Cola de turnos del equipo de Héroes, cambio automático de vista y aviso en la ventana (sprint 20).
- Opciones de pelea del servidor (bloquear, pedir ayuda, solo grupo, espectadores: `fN`, `fH`, `fP`,
  `fS`, `Go`), unirse a una pelea o mirarla (`GA903`), marca de celda (`Gf`): `docs/backlog.md`.
- Ventana emergente de subida de nivel, ocultar el resultado (`DemonisHideFightResult`,
  `DemonisHideLevelPopup`), reasignar teclas y sonidos de pelea (sprint 30; aquí solo se emiten los
  eventos `sound`).
- Retos con ventana nativa completa (aquí solo tarjeta y tooltip) y modo táctico.
- Daño previsto al pasar el ratón: no se predice.

## Trampas conocidas

- **No atar acuses a la animación**: `FxSequencer` es solo de pantalla; los `GKK`, `Gt` y `GC1` los
  programa el núcleo (sprint 17). Un héroe en segundo plano no tiene secuenciador.
- **Reconstruir sin película**: `showSession` en mitad de una pelea pinta el estado actual; reproducir los
  `events` viejos haría que un cambio de héroe enseñe daños ya pasados.
- **La LdV de la previsualización es la del servidor**: con la del Flash se marcan celdas válidas que el
  servidor rechaza (`Im1174`).
- **Selección tapada por objetos**: en celdas con objeto de capa 2 y `movement > 1` la selección va en
  `object2` (`zIndex celda*100 + 2`), como en el Flash; si se pinta en `select`, el objeto la tapa.
- **Criaturas 1537 y 1538** existen con otro contenido en `clips/sprites/`: nunca cargar `sprites/1537`
  como criatura.
- **El arma en Demonis** manda `GA;303;<id>;<celda>` sin gfx: no hay efecto de arma; solo animación.
- **`poMax == 63`** significa alcance ilimitado en el Flash; con zonas de tamaño 63 solo la forma `L` se
  dibuja.
- **Horneado y programa no se mezclan**: un `end` del programa llega un paso después que el del
  horneado (`2068`); un efecto con `program` se reproduce entero con la máquina.
- **Ganchos tardíos de `effects-vm`**: `setOnInit`/`setOnEnterFrame` después del primer `step()` no se
  ejecutan nunca, y no hay error que lo avise.
- **Suma de alfa de `cx`** sumada a la textura entera pinta el rectángulo de la pieza (`604`).
- **Coordenadas del canvas en los e2e**: no adivinar píxeles; usar `cellToScreen` y la cámara expuesta
  en `window.__dcTest` (solo con `NODE_ENV=test`).

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | Formato de `spells/<gfx>/` | Resuelta | El sprint 09 publica `spell-meta.schema.json`: `symbols.{root, shoot, move, duplicate, effect}` con `bakedFrames` y eventos `end`, `remove` y `sound`, y `program.json` para los procedurales y los efectos con `needsProgram` (opción A firmada; `ProgramSymbol` sin frames horneados en los procedurales). `adapters/sprint09.ts` lo traduce a `SpellFxMeta` |
| 2 | ¿Barras de vida sobre la cabeza de los luchadores? El Flash no las tiene (la vida se ve en la línea de turnos y al pasar el ratón); el sprint 13 las daba como de este sprint | Bajo | No; la vida va en `TurnTimeline` y `FighterTooltip`. Se anota en `docs/backlog.md` como opción |
| 3 | Alcance del arma en la previsualización: Demonis no manda los datos del arma equipada al cliente en pelea | Bajo | Alcance 1 a 1 sin LdV y zona `Pa`; el sprint 21 lo mejora con los datos del objeto |
| 4 | Tecla de «lanzar sobre uno mismo» por defecto | Bajo | `Alt`; reasignable en el sprint 30 |
| 5 | Colores y medidas de los números flotantes y del círculo de equipo no salen de un SWF desensamblado (`clips/points/*.swf`, `circle.swf`) sino de capturas | Bajo | Los de T4; se ajustan con las capturas del Flash de T4 paso 8 |
| 6 | Efecto con horneado y programa (`needsProgram`, 85): ¿cuál se reproduce? | Bajo | El programa con `effects-vm`; el horneado es solo el escenario por defecto del sprint 09 (no ejecuta `onClipEvent` ni fundidos por código y fija las tiradas). Opción provisional del orquestador (sprint 09 T5, pregunta 23) |
| 7 | ¿Qué superficie de `effects-vm` usa `world`? | Bajo | Una interfaz propia con `step`, `setOnInit`, `setOnEnterFrame` y `diag` sobre `createEffect`, sin tocar los internos de `Effect`; los ganchos se fijan antes del primer `step()`. Si hace falta que el paquete rechace ganchos tardíos con un error, se pide como cambio de `effects-vm` (backlog de la revisión de T4 del sprint 09). Opción provisional del orquestador (docs-sync-2) |
| 8 | ¿Cómo se pinta la suma de alfa de `cx` de un `VisibleClip`? | Bajo | Plegada en el multiplicador, `a' = a * (am + aa / 255)`, igual que las piezas de sprites del sprint 13. Exacta con rellenos opacos, aproximada con semitransparentes. Opción provisional del orquestador (sprint 09 pregunta 25) |
| 9 | Diferencia de un paso entre el `end` horneado y el del programa (`2068`: 33 frente a 34) | Bajo | Se acepta: cada efecto usa un solo camino y sus propios tiempos; el `FxSequencer` desbloquea con el `end` que emita ese camino. Opción provisional del orquestador (sprint 09 T5) |
