# Sprint 14: movimiento, interacción con el mapa y cambio de mapa

| Campo | Valor |
|---|---|
| Ejecutor principal | SONNET para protocolo, aritmética del movimiento, máquina de movimiento y reglas de objetos (spec cerrada y verificable por comando), y para el pegamento visual y el menú de objetos |
| Revisión | OPUS revisa T3 al cerrar (la máquina de movimiento y el `GKK` en segundo plano son la base de Héroes); SONNET revisa T5 contra las capturas |
| Depende de | 11, 12 y 13 con informe `HECHO` |
| Carril | Serie |
| Acerca al modo Héroes | Sí: el `GKK` lo programa `game-core` con el reloj de la sesión, no el renderer, así que los héroes en segundo plano (que no se dibujan) terminan sus movimientos y no se quedan bloqueados con `GA;0` |

## Objetivo

Al terminar, en la app un clic en una celda mueve al personaje con el camino del cliente Flash
(`GA001`), todos los actores del mapa se animan andando o corriendo a las velocidades del Flash
con su cambio de profundidad por paso, el personaje confirma cada movimiento con `GKK` (o lo
interrumpe con `GKE` si se vuelve a pulsar), pisar una celda de salida cambia de mapa, un clic en
un objeto interactivo abre el menú de habilidades del lang y envía `GA500`, y un clic en un grupo
de monstruos envía el ataque de Demonis (`YAM`). Se comprueba con tests unitarios de la
aritmética y de la máquina de movimiento, con cinco e2e del bot contra Demonis (uno con dos
héroes a la vez) y con capturas Playwright del menú y del movimiento en modo réplica.

## Contexto mínimo

### Paquetes (formato exacto)

| Dir. | Paquete | Formato | Ejemplo | Java |
|---|---|---|---|---|
| C→S | movimiento | `GA001<bloques>` (bloques del sprint 11, sin celda de origen) | `GA001dgSchj` | `GameClient.java:6423-6446, 6636-6780` |
| S→C | difusión de acción | `GA<gaId>;<tipo>;<actorId>[;<params>]` | `GA3;1;12345;agqdgSchj` | `SocketManager.java:1841-1850`; `GameClient.java:6765-6774` |
| S→C | rechazo | `GA;0` | `GA;0` | `SocketManager.java:1053-1075` |
| S→C | inicio de cambio de mapa | `GA;2;<idPropio>;` | `GA;2;12345;` | `SocketManager.java:1407-1410`; `Player.java:4176-4290` |
| C→S | fin de acción | `GKK<gaId>` | `GKK3` | `GameClient.java:7305-7417` |
| C→S | acción interrumpida | `GKE<gaId>\|<celda>` | `GKE3\|156` | `GameClient.java:7383-7404` |
| S→C | acuse | `BN` (kind `basic.noop`, sprint 02) | `BN` | `SocketManager.java:1116-1126` |
| C→S | usar objeto del mapa | `GA500<celda>;<skill>` | `GA500297;44` | `GameClient.java:6479-6482, 6879-6905` |
| S→C | recolección en curso | `GA<gaId>;501;<actorId>;<celda>,<duraciónMs>[,<n>]` | `GA7;501;12345;230,3000,9` | `GameCase.java:950-962` |
| C→S | Demonis: cancelar Autopilot | `YAC` | `YAC` | `GameClient.java:396-411` |
| C→S | Demonis: atacar grupo | `YAM\|<idGrupo>` | `YAM\|-3` | `GameClient.java:413-435` |

Reglas del servidor que importan al cliente (VERIFICADO en las líneas citadas):

- `sendActions` responde `GA;0` si el personaje tiene una acción en curso (`getDoAction`); un
  `GA001` cancela antes el Autopilot (`GameClient.java:6433-6443`).
- Fuera de pelea, `GA001` se rechaza con `GA;0` si: bloqueo de movimiento, acción en curso,
  sobrecarga (además `Im112`), celda final inexistente o `!isWalkable`. Muerto → responde **`BN`**,
  no `GA;0` (`:6643-6693`). Si el camino es inválido (`-1000`) no rechaza: difunde un movimiento
  nulo `a<origen><dirActual><origen>` (`:6727-6733`). Si el camino validado tiene 0 pasos y la
  celda final tiene objeto interactivo, ejecuta su acción y responde `GA;0` (`:6706-6724`).
- La difusión `GA<gaId>;1;<id>;a<origen><bloques>` va a **todo el mapa**, también al emisor. El
  servidor puede **recortar** el camino (trigger, aggro de monstruos, celda no caminable): el
  cliente anima siempre lo difundido, no lo que pidió.
- Con `GKK<gaId>` el servidor fija celda y orientación finales, responde `BN` y ejecuta
  `onPlayerArriveOnCell` (celdas de salida, aggro, objeto en la celda destino). Sin `GKK` el
  movimiento queda abierto y el siguiente `GA500` se encola indefinidamente.
- Con `GKE<gaId>|<celda>` el servidor pone al personaje en `<celda>` (se fía del cliente) y
  responde `BN` (`:7383-7404`).
- `GA500` mientras hay un movimiento abierto se encola (`actions.put(-1)`) y se ejecuta al cerrar el
  movimiento **solo si** el personaje acabó en una de las 8 celdas vecinas del objeto
  (`GameClient.java:6891-6894, 10169-10195`).
- `GA;0` de un esclavo de Héroes también se envía al **maestro** (`SocketManager.java:1067-1070`):
  un `GA;0` en la sesión del maestro puede no ser suyo.
- Un teletransporte por acción de celda u objeto arrastra también a los esclavos del mismo mapa
  (R §8.3): un héroe puede recibir `GA;2` sin haberse movido.
- Autopilot de Demonis (sprint 24): el servidor mueve al personaje con su propio
  `GA<gaId>;1;<idPropio>;...` (`GameClient.java:6601-6634`); el cliente lo confirma con `GKK` igual
  que un movimiento propio.
- Secuencia de cambio de mapa (`Player.java:4176-4290`): `GA;2;<id>;` (solo al propio),
  `GM|-<id>` al mapa viejo (incluido el propio), `GDM|...` corto; después el flujo del sprint 11
  (`GD`, `GI`) y la ráfaga `GM` del mapa nuevo. Teletransporte dentro del mismo mapa: solo
  `GM|-<id>` y `GM|+...`. Celdas de salida de prueba (BD `scripted_cells`): mapa 10000 celda 457
  → mapa 9921 celda 37; 24 → 9999; 202 → 9928; 421 → 10001.

### Lo que hace el cliente Flash (VERIFICADO-CLIENTE; se reproduce)

**Clic en celda fuera de pelea** (`dofus/graphics/battlefield/DofusBattlefield.as:1270-1352`,
`dofus/managers/InteractionsManager.as:29-110`, `GameActionsManager.as`), en este orden:

1. Si hay un movimiento propio en curso con `gaId` conocido: envía `GKE<gaId>|<celdaLógica>` y para
   al personaje al final del paso actual. Si el movimiento está "transmitiendo" (enviado, sin
   difusión todavía), no se puede cancelar.
2. Envía `YAC`.
3. Destino con `movement == 0` → nada más. Calcula el camino (sprint 11, `findPath`) desde la
   celda lógica actual: 8 direcciones solo si `selectCanMoveAllDirections`; bloqueadores = celdas
   de otros **jugadores** (no PNJ ni monstruos) salvo el destino. Si no hay camino o no llega al
   destino, reintenta sin bloqueadores.
4. Si pasaron menos de `CLICK_MIN_DELAY = 800` ms desde el último `GA001`, no envía (el personaje
   ya se paró en el paso 1).
5. Camino vacío (ya está en el destino) → no envía `GA001`, pero el clic cuenta como hecho (sirve
   para `GA500`).
6. Envía `GA001` + `encodePath([origen, ...camino])`.

**Animación de un `GA` de tipo 1** (`dofus/aks/extend/GameActionsEx.as:134-178`,
`ank/battlefield/SpriteHandler.as:496-604`, `ank/battlefield/mc/Sprite.as:25-27, 244-374`):

- Camino completo = `expandPath(decodePath(params))` (sprint 11), **incluida** la celda de origen.
- Modo: `run` si `camino.length > runLimit`, si no `walk`. `runLimit = 3` para jugadores (y
  mutantes) fuera de pelea y para todos en pelea; `6` para el resto fuera de pelea (PNJ, grupos,
  monturas de cercado). **Corrige R §3.3**, que daba 6 para todos.
- Velocidad en px de Flash por ms, por dirección del paso calculada con
  `directionFromPixels(x1, rootY1, x2, rootY2, true)` (siempre 8 direcciones, sobre `rootY`):

| Modo | Dir 0 y 4 | Resto |
|---|---|---|
| `walk` | 0.07 | 0.06 |
| `run` | 0.17 | 0.15 |
| `run` montado | 0.23 | 0.20 |
| `slide` | 0.25 | 0.25 |

- Ajuste por paso: `+0.01` si la celda destino tiene `groundLevel` menor; `-0.01` si mayor; con el
  mismo nivel y distinta pendiente, `+0.01` si el destino es plano (`groundSlope 1`) y `-0.01` si el
  origen es plano.
- Punto de destino de cada paso: `cellToScreen(celda)` con `y - 10` si `groundSlope != 1`
  (`HALF_LEVEL_H`). Duración del paso = distancia euclídea en px / velocidad. El salto (`jump`) está
  desactivado en el Flash (`Battlefield.as:34`): no se implementa.
- Orientación del sprite en cada paso = esa misma dirección de 8; animación `walk` o `run` (o la
  forzada); al terminar el último paso, `static` con la última orientación.
- Profundidad: si la celda del paso tiene id mayor que la actual, el `zIndex` cambia al **empezar**
  el paso; si es menor, al **terminar** (`Sprite.as:336-353`).
- Celda lógica (`data.cellNum`): pasa a la celda de cada paso al **empezar** ese paso. Es la que se
  manda en `GKE` y el origen del siguiente camino.
- **Confirmación** (`dofus/aks/GameActions.as:780-795`): todo `GA` con `gaId` numérico cuyo actor
  es el personaje propio se confirma con `GKK<gaId>` cuando termina lo que anima (para el tipo 1, al
  acabar el último paso; con 0 pasos, enseguida).
- Seguidores (sprint 13): cada uno calcula su camino (4 direcciones, sin bloqueadores) hasta
  `aroundCell(destino, direcciónDelÚltimoPaso, childIndex)` y empieza a moverse 200 ms después
  (400 ms si estaba en la misma celda que el padre), con el mismo modo y `runLimit`
  (`SpriteHandler.as:546-566`).

**Clic en objeto interactivo** (`DofusBattlefield.as:2368-2611`, `dofus/datacenter/Skill.as:107-190`,
`GameManager.as:153-172`):

- `gfx = layerObject2Num` de la celda; `io = IO.d[IO.g[gfx]]` (lang `interactiveobjects`); si no
  existe, se trata como clic en celda. Requisito: `(restrictions & 0x100) == 0`
  (`LocalPlayer.as:727-730`) y no estar en pelea.
- Tipos de `io.t` con menú de habilidades: `1, 2, 3, 4, 7, 10, 12, 14, 15`. Tipos 5 (puerta de casa),
  6 (cofre) y 13 (cercado) van en el sprint 24. Cualquier otro → clic en celda.
- Menú: título `io.n`; una entrada por skill de `io.sk` con texto `SK[skill].d` y estado
  `skillState(SK[skill].c, flags)`: `"X"` oculta, `"V"` habilitada, cualquier otro valor
  (normalmente `"-"`) visible y deshabilitada.
- `skillState(c, f)`: sin criterio → `"V"`. Si no, `c = "<condiciones>?<sí>:<no>"`, condiciones
  separadas por `&`, cada una una letra con `!` opcional delante: `J` oficio (la skill está entre las
  del oficio de la herramienta equipada), `O` dueño, `S` en venta, `L` cerrado, `I` interior,
  `N` novato (`nivel <= 5`, `NOVICE_LEVEL`). La primera condición falsa devuelve `<no>`; si pasan
  todas, `<sí>`. Letras desconocidas se ignoran. Criterios reales del lang `es`: `J?V:-` (115
  skills), `N?V:-`, `O&!L?V:X`, `!O&S?V:-`, `O&!S?V:X`, `O&L?V:X`, `O&S?V:X`, `L?V:-`, `!N&!O&S?V:X`,
  `!N&O&!S?V:X`, `!N&O&S?V:X`; 25 sin criterio.
- Atajo: con `Mayús` o clic derecho, la primera skill `"V"` que no sea la 44 se usa directamente sin
  menú, salvo en recursos (`t == 1`), que siempre abren menú.
- Elegir una skill (`useRessource`): si el movimiento propio está "transmitiendo", nada. Si no, hace
  el clic en la celda del objeto (los objetos usables tienen `movement 1`, válido como destino) y,
  si ese clic cuenta como hecho, envía `GA500<celda>;<skill>`.
- Datos de prueba (VERIFICADO con la BD y el lang `es`): mapa 7411 celda 297 = zaap
  (`layerObject2Num 7000`, `movement 1`, interactivo), `IO.g[7000] = 16`,
  `IO.d[16] = { n: "Zaap", t: 3, sk: [114, 44] }`, `SK[114].d = "Utiliser"`, `SK[44].d = "Sauvegarder"`,
  ambas sin criterio. La celda 311 es vecina caminable. Skill 44 responde `Im06`
  (`GameCase.java:978-985`); 114 abre la lista de zaaps (`WC`, sprint 24).

**Clic en grupo de monstruos** (Demonis, `DofusBattlefield.as:1527-1535, 1803-1830`): clic en la
celda del grupo (pasos de arriba) y **después** `YAM|<idGrupo>`. El orden importa: el servidor solo
guarda el objetivo si ya hay un movimiento abierto o si el personaje ya está al lado
(`GameClient.java:413-435`); si `YAM` llega antes que `GA001`, se descarta. El objetivo caduca a
los 15 s (`MANUAL_MONSTER_TARGET_TTL_MS`).

**Mostrar salidas** (`dofus/managers/KeyManager.as:581-595`, `MapHandler.as:1095-1109`): la tecla
`SHOWTRIGGERS` (por defecto `A`) marca cada celda con `isTrigger` con el clip de bandera, como
mucho una vez cada 800 ms y nunca en pelea.

### Casos numéricos (CALCULADOS con las fórmulas anteriores; mapa 10000, todo nivel 7 y plano)

| Camino completo | Actor | Modo | Pasos (ms) | Total |
|---|---|---|---|---|
| `[28, 57, 86, 100]` | jugador | run (4 > 3) | 180, 180, 198.27 | 558.27 |
| `[400, 414, 428, 457]` | jugador | run | 198.27, 198.27, 180 | 576.54 |
| `[400, 414, 428]` | jugador | walk (3) | 495.67, 495.67 | 991.34 |
| `[400, 414, 428, 457]` | grupo de monstruos | walk (4 ≤ 6) | 495.67, 495.67, 450 | 1441.34 |
| `[400, 401]` | jugador | walk | 757.14 | 757.14 |
| `[400, 414, 428, 457]` | jugador montado | run montado | 148.70, 148.70, 135 | 432.41 |
| `[400]` (0 pasos) | jugador | walk | | 0 |

- Distancias: diagonal `sqrt(26.5² + 13.5²) = 29.7405`; horizontal 53; vertical 27.
- `400 → 457` con 8 direcciones (sprint 11): camino `[414, 428, 457]`, `GA001dgSchj`
  (`dgS` = dir 3 hasta 428, `chj` = dir 2 hasta 457); difusión `agqdgSchj`.
- Celda lógica en el camino `100 → 400` de 8 direcciones (sprint 11, 15 pasos en diagonal o
  vertical, `run`): los pasos empiezan en 0, 198.27, 396.54, 594.81... con las celdas 114, 128, 142,
  156...; a 600 ms la celda lógica es **156**.
- Mapa sintético (`makeTestMap` del sprint 11): paso diagonal de nivel 7 a nivel 8 andando:
  destino `(26.5, 13.5 - 20)`, distancia `27.2856`, velocidad `0.06 - 0.01 = 0.05` → 545.71 ms.
  Paso diagonal de plano a `groundSlope 2` del mismo nivel: destino `(26.5, 3.5)`, distancia
  `26.7302`, velocidad `0.05` → 534.60 ms.

### Ampliaciones de contrato de este sprint

- **Ampliación de C3:** kind `move.action` = `{ gaId: number | null; type: number; actorId: number | null; params: string }`
  para todo `GA` (los prefijos más largos `GAS`/`GAF` los registra el sprint 17). `params` es todo lo que
  sigue al tercer `;` (puede contener `;`). Emisores: `out.move.request(path)` → `GA001<path>`;
  `out.move.ack(gaId)` → `GKK<gaId>`; `out.move.cancel(gaId, cell)` → `GKE<gaId>|<cell>`;
  `out.move.useObject(cell, skill)` → `GA500<cell>;<skill>`; `out.demonis.cancelAutopilot()` → `YAC`;
  `out.demonis.attackGroup(groupId)` → `YAM|<groupId>`.
- **Ampliación de C4:**
  ```ts
  export interface ActorMovement { gaId: number | null; cells: readonly number[]; startedAt: number; mode: MoveMode; mounted: boolean; timeline: MoveTimeline }
  // Actor gana: movement: ActorMovement | null; anim: { name: string; loop: boolean; until: number | null } | null
  export interface OwnMoveState {
    status: "idle" | "transmitting" | "moving";
    gaId: number | null; transmittedAt: number | null; lastRequestAt: number | null;
    lastResult: "ok" | "rejected" | "refused" | "timeout" | null;
  }
  // PendingState gana: move: OwnMoveState; acks: ReadonlyArray<{ gaId: number; dueAt: number; kind: "move" | "action" }>; awaitingBn: number
  export type LocalEvent =
    | { type: "move.requested"; at: number } | { type: "move.cancelled"; gaId: number; cell: number }
    | { type: "ack.sent"; gaId: number } | { type: "move.timeout" };
  export function reduceLocal(state: SessionState, ev: LocalEvent, now: number): SessionState;   // puro
  ```
  Si el sprint 04 ya dejó un mecanismo de eventos locales o de respuestas automáticas (lo dice su
  informe), `LocalEvent` se monta sobre él con estos nombres de evento. Intenciones nuevas en
  `game-core/src/intents/move.ts`: `moveTo { cell }`, `useObject { cell, skillId }`,
  `attackGroup { groupId }`, `showTriggers {}`. Selectores: `selectObjectMenu(state, lang, cell, mods)`,
  `selectOwnLogicalCell(state, now)`, `selectTriggerCells(state)`.
- **Ampliación de C5** (`game-core/src/rules/movement.ts`): `MoveMode = "walk" | "run" | "slide"`;
  `selectMoveMode(pathLength, actorKind, fighting, forced?)`;
  `movementTimeline(map, cells, { mode, mounted, from?: { x: number; y: number } }): MoveTimeline` con
  `MoveTimeline = { steps: { cell: number; dir: number; from: {x,y}; to: {x,y}; startMs: number; endMs: number; depthAt: "start" | "end" }[]; totalMs: number }`;
  `positionAt(tl, t)`, `dirAt(tl, t)`, `logicalCellAt(cells, tl, t)`; `CLICK_MIN_DELAY = 800`;
  `RUN_LIMIT_CHARACTER = 3`, `RUN_LIMIT_OTHER = 6`.
- **Ampliación de C7:** `WorldActorModel` gana `movement: ActorMovement | null` y
  `anim: { name, loop } | null`; `WorldDiff` gana `{ kind: "actor.moved"; id; movement }` y
  `{ kind: "actor.anim"; id; anim }`; `WorldViewOptions` gana `now: () => number` (el `Clock` de las
  sesiones, para que una escena reconstruida a mitad de movimiento dibuje al actor donde va);
  `WorldView` gana `flashCells(cells: number[], kind: "trigger")`.

## Entregables

| Ruta | Qué es |
|---|---|
| `packages/protocol/src/packets/move.ts`, `out/move.ts`, `out/demonis.ts` | Parser `move.action` y emisores |
| `packages/game-core/src/rules/movement.ts` | Modo, línea de tiempo, posición y celda lógica |
| `packages/game-core/src/movement/{reducer,local,scheduler}.ts` | Estado del movimiento, eventos locales y programador de `GKK` |
| `packages/game-core/src/intents/move.ts` | `moveTo`, `useObject`, `attackGroup`, `showTriggers` |
| `packages/game-core/src/interactive/{skillState,objectMenu}.ts` | Reglas de objetos interactivos |
| `packages/world/src/actors/ActorMotion.ts` | Animación de movimiento y seguidores en Pixi |
| `apps/desktop/src/renderer/world/{WorldInput.ts,WorldPopupMenu.tsx,WorldPopupMenu.module.css}` | Enrutado de clics y menú mínimo |
| `fixtures/golden/move/*.jsonl` | `walk.jsonl` del sprint 01 y cortes nuevos |
| `fixtures/scenarios/move-showcase.jsonl` | Réplica: movimientos propios y ajenos, salida de mapa |
| `tools/bot/e2e/sprint14-move.e2e.ts` | E2E contra Demonis |
| `apps/desktop/e2e/visual/move.spec.ts` | Capturas del menú y del movimiento |
| `sprints/reports/sprint-14.md` | Informe |

## Tareas

### T1: protocolo de acciones de juego (SONNET, parser y emisores con formato cerrado)

- **Lectura:** este sprint, "Paquetes" y "Ampliación de C3"; `docs/CONTRACTS.md` C3;
  `fixtures/golden/move/walk.jsonl` (sprint 01, captura C04).
- **Pasos:**
  1. Parser `move.action` con comentario `// SocketManager.java:1841` (difusión) y `:1053` (rechazo):
     tras `GA`, partir por `;` en `[gaId, tipo, actor, ...resto]`; `gaId` vacío → `null`; `actor` vacío o
     ausente → `null`; `params = resto.join(";")`. Tipo no numérico → `malformed`.
  2. Casos: `GA;0` → `{gaId:null, type:0, actorId:null, params:""}`; `GA3;1;12345;agqdgSchj` →
     `{3, 1, 12345, "agqdgSchj"}`; `GA;2;12345;` → `{null, 2, 12345, ""}`;
     `GA7;501;12345;230,3000,9` → `params "230,3000,9"`; `GA0;1;-1;aabcde` (pelea) → `gaId 0`;
     `GA;129;12345;12345,-3` → `params "12345,-3"`; `GAx;1;1;` → `malformed`.
  3. Emisores de "Ampliación de C3", con comentario Java y un caso por emisor; `out.move.cancel`
     exige `cell` entero ≥ 0.
  4. Golden: `walk.jsonl` se parsea sin `malformed` y cada línea `out` se reemite igual.
- **Checks nombrados:** `parses GA move broadcast`, `parses GA reject`, `parses GA map change`,
  `parses GA 501 params`, `parses GA fight with id 0`, `emits GA001 GKK GKE GA500 YAC YAM`, golden `move/walk.jsonl`.
- **Test primero:** no.

### T2: aritmética del movimiento (SONNET, fórmulas cerradas con tabla de casos)

- **Lectura:** este sprint, "Animación de un GA de tipo 1" y "Casos numéricos";
  `packages/game-core/src/rules/{grid,directions}.ts` (sprint 11); `docs/research/04-reglas-cliente.md` §3.3.
- **Pasos:**
  1. Tests primero con todas las filas de "Casos numéricos" (tolerancia ±0.01 ms) y los dos pasos
     sintéticos.
  2. `selectMoveMode(pathLength, actorKind, fighting, forced?)`: `forced` gana; si no, `run` si
     `pathLength > (fighting || actorKind ∈ {player, mutant, fighterPlayer} ? 3 : 6)`.
  3. `movementTimeline`: un paso por par de celdas consecutivas; `from` del primer paso = `opts.from`
     si viene (posición interpolada actual) o el punto de la primera celda; `depthAt = "start"` si la
     celda del paso es mayor que la anterior, si no `"end"`. Pasos entre la misma celda (camino nulo)
     duran 0.
  4. `positionAt(tl, t)`: interpolación lineal dentro del paso activo; antes de 0, el `from` del
     primero; después de `totalMs`, el `to` del último. `dirAt`: la del paso activo (o la del último).
     `logicalCellAt(cells, tl, t)`: celda del último paso con `startMs <= t`; sin pasos, `cells[0]`.
  5. Velocidad montado solo en `run`; `slide` ignora montura.
- **Checks nombrados:** `movement: timeline table map 10000`, `movement: level change adjusts speed`,
  `movement: slope adds half level and adjusts speed`, `movement: run limit 3 for players 6 for others`,
  `movement: mounted speed only when running`, `movement: zero step path has zero duration`,
  `movement: logical cell switches at step start` (156 a 600 ms), `movement: depth switch start or end`,
  `movement: positionAt clamps`.
- **Test primero:** sí.

### T3: máquina de movimiento y `GKK` en segundo plano (SONNET, reglas cerradas; OPUS revisa al cerrar)

- **Lectura:** este sprint, "Paquetes", reglas del servidor, "Clic en celda" y "Animación"
  (confirmación); `docs/CONTRACTS.md` C1 y C4; informe del sprint 04 (mecanismo de respuestas
  automáticas y `Clock`); `packages/game-core/src/actors/reducer.ts` (sprint 13).
- **Pasos (tests primero con reloj simulado y transporte falso que registra las líneas):**
  1. Reducer de `move.action` fuera de pelea (en pelea no hace nada: sprint 17):
     - tipo 1, actor existente: `actor.cell = última celda`, `actor.dir = dir del último paso`,
       `movement = { gaId, cells, startedAt: now, mode, mounted: actor tiene montura, timeline }` con
       `from` = posición interpolada del movimiento anterior si lo había. Si el actor es el propio y
       `gaId != null`: `move.status = "moving"`, `move.gaId = gaId`, y se añade
       `acks += { gaId, dueAt: now + totalMs, kind: "move" }`. Vale igual para un movimiento que no
       pidió el cliente (Autopilot).
     - tipo 501, actor propio: `acks += { gaId, dueAt: now + duración, kind: "action" }`; en todo actor,
       `anim = { name: n ? "anim" + n : "static", loop: true, until: now + duración }` y orientación hacia
       la celda (`directionBetween`).
     - tipo 2, actor propio: `map = null`, `actors` vacío, `move` a `idle`, `acks` vacío (el mapa nuevo
       llega con `GDM`; WorldHost del sprint 12 muestra "cargando").
     - tipo 0 (`GA;0`): solo si `move.status == "transmitting"` → `idle`, `lastResult "rejected"`. En
       cualquier otro estado se ignora (puede ser de un esclavo de Héroes).
  2. `basic.noop` (`BN`): si `awaitingBn > 0`, se decrementa; si no y `move.status == "transmitting"`
     → `idle`, `lastResult "refused"` (muerto o `walkFast`).
  3. `reduceLocal`: `move.requested` → `transmitting`, `transmittedAt = lastRequestAt = now`;
     `move.cancelled` → el movimiento propio se recorta en `cell` (`cells` hasta esa celda, `actor.cell = cell`),
     se quita su ack y `awaitingBn++`; `ack.sent` → quita el ack, `awaitingBn++` y, si era el movimiento
     propio en curso, `idle` con `lastResult "ok"`; `move.timeout` → `idle`, `lastResult "timeout"`.
  4. `scheduler.ts`: tras cada cambio de estado de la sesión, programa con el `Clock` un temporizador por
     ack nuevo; al vencer, `transport.send(out.move.ack(gaId))` y `reduceLocal(ack.sent)`. Cancela los
     temporizadores de acks que desaparecen. Un temporizador de 5 s por `transmitting` dispara
     `move.timeout`. **No depende de `@dc/world` ni de que la sesión sea la activa.**
  5. Intención `moveTo { cell }` con los pasos 1-6 de "Clic en celda" (en ese orden): `GKE` +
     `move.cancelled` si `moving`; `ok:false "busy"` si `transmitting`; `YAC`; `ok:false "unwalkable"`,
     `"noPath"` o `"tooFast"`; `ok:true, moved:false` con camino vacío; si no, `GA001` + `move.requested`.
     Rechaza con `"fight"` en pelea, `"noMap"` sin mapa y `"busyMapChange"` con `map == null`.
  6. Seguridad de Héroes: dos sesiones con el mismo `Clock` falso, cada una con su transporte; avanzar
     el reloj confirma los dos movimientos en sus transportes aunque ninguna esté montada en el mundo.
- **Checks nombrados:** `move: own broadcast schedules GKK at total duration`, `move: zero step broadcast acks immediately`,
  `move: autopilot broadcast is acked`, `move: other actor broadcast only animates`,
  `move: second click sends GKE with logical cell then YAC then GA001`, `move: transmitting refuses new click`,
  `move: GA;0 ignored unless transmitting`, `move: BN after GKK is not a refusal`, `move: BN while transmitting is refusal`,
  `move: too fast click stops but does not send GA001`, `move: blockers are other players only with fallback`,
  `move: 501 acks after duration`, `move: map change clears actors and acks`, `move: transmitting times out after 5s`,
  `move: two background sessions ack independently`.
- **Test primero:** sí.

### T4: objetos interactivos, ataque a grupos y salidas (SONNET, reglas del lang con criterios cerrados)

- **Lectura:** este sprint, "Clic en objeto interactivo", "Clic en grupo de monstruos" y "Mostrar
  salidas"; `docs/research/03-pipeline-assets.md` §5.2 (claves `IO`, `SK`); `packages/game-core/src/intents/move.ts` (T3).
- **Pasos:**
  1. Tests primero de `skillState(criterion, flags)` con cada criterio real del contexto y todas las
     combinaciones de sus letras (tabla generada en el test); `undefined` y `""` → `"V"`.
  2. `selectObjectMenu(state, lang, cell, { shift, rightClick })` devuelve
     `{ kind: "menu"; title; entries: { skillId; label; enabled; reasonKey? }[] }`,
     `{ kind: "direct"; skillId }` (atajo), `{ kind: "cell" }` (tratar como celda) o
     `{ kind: "later"; sprint: 24 }` (tipos 5, 6 y 13). Flags: `job` = la skill está en
     `selectCurrentJobSkills(state)` (devuelve un conjunto vacío hasta el sprint 24), `novice = nivel <= 5`,
     el resto `false`. Entradas deshabilitadas llevan `reasonKey "skill.disabled.job"` si el criterio
     empieza por `J`, si no `"skill.disabled"`. Restricción `0x100` o pelea → `{ kind: "cell" }`.
  3. Intención `useObject { cell, skillId }`: `ok:false "busy"` si `transmitting`; ejecuta `moveTo(cell)`
     y, si devuelve `ok`, envía `GA500<cell>;<skillId>`. Orden en el transporte: `[GKE], YAC, [GA001], GA500`.
  4. Intención `attackGroup { groupId }`: el actor del grupo debe existir y ser `monsterGroup`; ejecuta
     `moveTo(celdaDelGrupo)` y, si devuelve `ok`, envía `YAM|<groupId>`. Orden: `[GKE], YAC, [GA001], YAM`.
  5. `selectTriggerCells(state)`: celdas con `isTrigger` (sprint 11); intención `showTriggers {}` que
     devuelve las celdas (no envía nada) y `ok:false "tooFast"` antes de 800 ms o `"fight"` en pelea.
- **Checks nombrados:** `skillState: real criteria table`, `objectMenu: zaap 7411 shows Utiliser and Sauvegarder`,
  `objectMenu: job skill disabled without tool`, `objectMenu: shift uses first enabled except 44`,
  `objectMenu: resource always opens menu`, `objectMenu: unknown gfx falls back to cell`,
  `objectMenu: house chest park deferred to sprint 24`, `useObject: GA500 after GA001`,
  `useObject: adjacent object sends only YAC and GA500`, `attackGroup: YAM after GA001`,
  `showTriggers: map 10000 returns 24 202 421 457`.
- **Test primero:** sí.

### T5: movimiento en pantalla, enrutado de clics y menú mínimo (SONNET, pegamento visual sobre el render del sprint 13)

- **Lectura:** `packages/world/README.md` (secciones de capas y actores); este sprint, "Animación" y
  "Ampliación de C7"; `apps/desktop/src/renderer/world/WorldHost.tsx` (sprint 12);
  `packages/game-core/src/rules/movement.ts` (T2).
- **Pasos:**
  1. `ActorMotion` en `@dc/world`: con `actor.moved`, el `ActorView` sigue `positionAt/dirAt` con
     `options.now()`; animación `walk`/`run` según el modo y la dirección de cada paso; `static` al
     terminar; cambio de `zIndex` según `depthAt`. En `showSession`, un actor con `movement` en curso
     aparece en su posición actual (no en el origen ni en el destino).
  2. Seguidores: al moverse el padre, cada seguidor calcula su camino con `findPath` (4 direcciones,
     sin bloqueadores) a `aroundCell(...)` (sprint 13) y arranca con el retardo de 200 o 400 ms.
  3. `actor.anim` (501): bucle de la animación hasta `until` y vuelta a `static`.
  4. `WorldInput.ts` (en `apps/desktop`): `cellClick` botón 0 → `session.do({type:"moveTo"})`;
     `objectClick` → `selectObjectMenu` y, según el resultado, menú, `useObject` directo o `moveTo`;
     `actorClick` botón 0 sobre un grupo → `attackGroup`; otros actores no hacen nada aquí (sprints 16
     y 22). Tecla `A` con el mundo enfocado → `showTriggers` y `world.flashCells(celdas, "trigger")`.
  5. `flashCells`: en la capa `select`, rombo de la celda relleno blanco al 50 % con borde blanco de
     2 px, que se desvanece en 1500 ms.
  6. `WorldPopupMenu.tsx` (provisional hasta el `ContextMenu` del sprint 15; anotar en
     `docs/backlog.md` "migrar a ContextMenu.openAt en el sprint 16"):
     - Maqueta: caja con fondo `#2b2118` al 95 %, borde 1 px `#8a6d3b`, radio 4, sombra
       `0 2px 8px #0008`; ancho mínimo 160 px y máximo 280 px; título en negrita 13 px color `#f0d9a8`
       con separador; entradas de 24 px de alto, padding horizontal 10 px, 13 px, color `#f5ecd9`;
       hover `#5a4630`; deshabilitada al 45 % de opacidad, sin hover, con su motivo en `title`.
     - Posición: esquina superior izquierda en el cursor, desplazada para no salir del área del juego.
     - Estados: **normal**; **todas deshabilitadas** (se muestra igual, nada clicable); **vacío** (sin
       entradas: no se abre); **cargando** (lang `interactiveobjects` sin cargar: se trata como celda);
       **error** (excepción en el selector: no se abre y se registra).
     - Interacción: clic en entrada habilitada → `useObject` y cierra; `Esc`, clic fuera o cambio de
       mapa → cierra; flechas arriba y abajo recorren las habilitadas; `Intro` elige.
  7. Test de componente y capturas Playwright en modo réplica: menú del zaap del mapa 7411 (2 entradas
     habilitadas), menú con todas deshabilitadas (recurso sin herramienta), y tres fotogramas fijos del
     movimiento `400 → 457` a 0, 288 y 576 ms (con `options.now` controlado).
- **Checks nombrados:** `ActorMotion: position follows timeline`, `ActorMotion: rebuild mid move keeps position`,
  `ActorMotion: zIndex switches at step start when going down`, `WorldPopupMenu: disabled entry shows reason and does not fire`,
  `WorldPopupMenu: keyboard selection`, `WorldPopupMenu: clamps inside game area`;
  `pnpm test:ui -- visual/move` con capturas `move-menu-zaap.png`, `move-menu-disabled.png`,
  `move-walk-0.png`, `move-walk-288.png`, `move-walk-576.png` aprobadas (umbral 1 %).
- **Test primero:** no.

### T6: e2e de movimiento contra Demonis (SONNET, flujos reales con checks por paquete)

- **Lectura:** `tools/bot/README.md`; este sprint, "Paquetes" y "Casos numéricos";
  `tools/bot/e2e/sprint11-map.e2e.ts`; `docs/TESTING.md`.
- **Pasos:** en `tools/bot/e2e/sprint14-move.e2e.ts`, el bot usa la `Session` de `game-core` (así el
  `GKK` sale del programador de T3) y `waitForPacket`, sin `sleep`:
  1. `dctest1`: `BATP 10000 400`; `moveTo 100`; esperar la difusión propia; comprobar que el `GKK<gaId>`
     sale como pronto al `totalMs` de su línea de tiempo menos 50 ms; esperar `BN`; un segundo `moveTo 400`
     recibe difusión (no `GA;0`), prueba de que el servidor cerró el primero.
  2. `dctest1`: `moveTo 100` desde 400 y, a los 900 ms (corregido en T6: por debajo de `CLICK_MIN_DELAY` no sale `GA001`), `moveTo 428`: en el registro de envíos aparecen en
     orden `GKE<gaId>|<celda>`, `YAC`, `GA001...`, con `<celda>` dentro del camino difundido; después llega
     `BN` y una difusión que empieza por `a` + código de esa celda.
  3. `dctest1`: `BATP 10000 400`; `moveTo 457`; tras el `GKK`, esperar `GA;2;<id>;`, `GDM|9921|`, el mapa
     completo y el propio actor en la celda 37.
  4. `dctest1`: `BATP 7411 311`; `useObject { cell: 297, skillId: 44 }`; esperar `Im06` en menos de 3 s.
  5. Héroes: `dctest1` y `dctest2` (cuarto argumento de `BATP` para la segunda, desde la sesión admin)
     en el mapa 10000, celdas 400 y 414; las dos `moveTo` a la vez; cada sesión envía su propio `GKK`
     por su transporte y cada una recibe la difusión de la otra con el id del otro actor.
  6. `resetCharacter()` de las dos cuentas.
- **Checks nombrados:** e2e `sprint14: walk is acked after timeline`, `sprint14: second click sends GKE then GA001`,
  `sprint14: exit cell 457 changes map to 9921`, `sprint14: zaap save replies Im06`,
  `sprint14: two heroes walk and ack independently`.
- **Test primero:** no.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| `parses GA move broadcast`, `parses GA reject`, golden `move/walk.jsonl` | `packages/protocol/test/move.test.ts` | Formato `GA` |
| `movement: timeline table map 10000`, `movement: logical cell switches at step start` | `packages/game-core/test/rules/movement.test.ts` | Velocidades y tiempos del Flash |
| `move: second click sends GKE with logical cell then YAC then GA001`, `move: two background sessions ack independently` | `packages/game-core/test/movement/*.test.ts` | Máquina y Héroes |
| `skillState: real criteria table`, `attackGroup: YAM after GA001` | `packages/game-core/test/interactive/*.test.ts` | Reglas de objetos y ataque |
| `ActorMotion: rebuild mid move keeps position` | `packages/world/test/ActorMotion.test.ts` | Cambio de héroe a mitad de movimiento |
| `WorldPopupMenu: disabled entry shows reason and does not fire` | `apps/desktop/test/WorldPopupMenu.test.tsx` | Menú |
| `sprint14: *` (5) | `tools/bot/e2e/sprint14-move.e2e.ts` | Servidor real |
| `visual/move` | `apps/desktop/e2e/visual/move.spec.ts` | Capturas |

## Criterios de aceptación

```bash
pnpm check                                                       # verde
pnpm vitest run packages/protocol/test/move.test.ts packages/game-core/test/rules/movement.test.ts packages/game-core/test/movement packages/game-core/test/interactive
pnpm exec vitest run --project e2e sprint14                      # 5 passed (`test:e2e -- x` no filtra)
pnpm test:ui -- visual/move                                      # 5 capturas aprobadas
pnpm dev -- --replay fixtures/scenarios/move-showcase.jsonl      # actores andan y corren; el menú del zaap se abre
```

## Fuera de alcance

- Movimiento, `GKK` y secuenciador en pelea, `GA` de tipos 4, 5, 11 y 100+ (sprint 17); vista previa
  del camino en pelea (sprint 18).
- Lista de zaaps (`WC`), casas, cofres, cercados, herramientas de oficio y la animación de la
  herramienta durante la recolección (sprint 24).
- Seguir al maestro, formaciones y teletransporte del equipo (sprint 20).
- Menú contextual de actores (sprint 16), diálogo con PNJ (sprint 22), Autopilot y barras de borde
  `YEM` (sprint 24), cinemáticas de `GA;2` con parámetro (backlog).
- Límite de doble clic en recursos (`SRV_MSG_0`) y animación estática con la ventana sin foco
  (backlog).

## Trampas conocidas

- **`GKK` atado al renderer:** si el ack sale al terminar la animación en Pixi, los héroes en segundo
  plano nunca lo envían y su siguiente movimiento recibe `GA;0`. El ack lo programa `game-core`.
- **Movimientos de 0 pasos también se confirman** (`a<origen><dir><origen>` del camino inválido o del
  Autopilot): sin `GKK` el servidor deja el movimiento abierto.
- **`BN` tiene dos significados:** acuse normal de `GKK`/`GKE` y rechazo por muerte. Solo es rechazo
  si llega sin acuse pendiente mientras se transmite.
- **`GA;0` ajeno en Héroes:** el maestro recibe los rechazos de sus esclavos; ignorarlo salvo en
  `transmitting`.
- **Multiclic que teletransporta:** el siguiente movimiento parte de la **posición interpolada**
  actual, no del origen ni de la celda final; `actor.cell` del propio avanza por pasos para el
  cálculo del camino (`logicalCellAt`).
- **`YAM` antes de `GA001`** se pierde en silencio en el servidor; el orden lo fija la intención.
- **`runLimit` 3 frente a 6:** R §3.3 dice 6 para todos; el Flash usa 3 para jugadores fuera de pelea
  (`GameActionsEx.as:160`). Un jugador con 3 pasos corre.
- **Camino recortado por el servidor:** animar lo difundido; si se anima lo pedido, el personaje
  aparece en otra celda al llegar el siguiente `GM`.
- **Celda del objeto como destino:** los objetos usables tienen `movement 1`; el `findPath` del sprint 11
  solo los acepta como destino final, nunca como paso intermedio.
- **Cola de `GA500`:** si el personaje no acaba en una de las 8 vecinas, el servidor descarta la
  acción sin avisar; el informe lo anota si aparece en el e2e 4.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | Orden de `attackGroup` (`YAM` antes o después del paso) | Resuelta (orquestador, 10-oct-2026) | Se adopta el de este sprint: `moveTo` a la celda del grupo y después `YAM|<idGrupo>`. El sprint 16 solo llama a la intención `attackGroup` desde el menú |
| 2 | `LocalEvent`/`reduceLocal` para registrar envíos y acuses | Resuelta (orquestador, 10-oct-2026) | Se acepta como ampliación de C4 (anotada en `docs/CONTRACTS.md`). Si el módulo de respuestas automáticas del sprint 04 ya registra envíos, `reduceLocal` se apoya en él con estos nombres de evento |
| 3 | ¿Se envía `YAC` en cada clic aunque el Autopilot (sprint 24) no exista todavía? | Bajo | Sí, como el Flash; el servidor lo ignora si no hay Autopilot activo |
| 4 | Clic demasiado rápido (menos de 800 ms): el Flash para al personaje y no envía el nuevo camino. ¿Se mantiene? | Bajo | Sí, igual que el Flash; se revisa en el sprint 30 con los ajustes |
| 5 | Tecla de "mostrar salidas": el lang da `A` (teclado AZERTY) | Bajo | `A` física por `KeyboardEvent.code = "KeyQ"` no; se usa la letra `a` (`event.key`); reasignable en el sprint 30 |
