# Sprint 19: Héroes I (multisesión, roster, equipos guardados, cambio de héroe y panel Héroes)

| Campo | Valor |
|---|---|
| Ejecutor principal | OPUS (arquitectura de Héroes y panel) + SONNET (gestor de sesiones, persistencia, lanzador y atajos con reglas cerradas) |
| Revisión | OPUS final; T2 a T6 (spec cerrada) pasan directas con sus checks en verde; T7 a T9 llevan revisión con capturas |
| Depende de | 03 (`SessionHost` multisesión, `window.dc`), 04 (login y entrada al mundo; e2e con 2 cuentas), 12 (`WorldView.showSession`), 15 (sistema de diseño y pantallas previas), 16 (HUD por `sessionId`) |
| Carril | Serie |
| Acerca al modo Héroes | **Objetivo**: hasta 8 cuentas conectadas en una sola ventana, con cambio de héroe por atajo o por panel y el mundo reconstruido desde el estado local |

## Objetivo

Al terminar, con el modo Héroes activado, el jugador añade hasta 7 cuentas secundarias a la principal, guarda sus contraseñas cifradas con `safeStorage`, conecta el equipo con un clic (login escalonado que respeta el antiflood) y cambia de héroe con `Alt+1…8`, `Alt+←/→`, `Alt+↑`, `Alt+↓` o desde el panel Héroes. Al cambiar, el mundo se reconstruye desde el estado de esa sesión sin pedir nada al servidor, el HUD pasa a ese héroe, la música sigue saliendo de la principal y los efectos de la vista activa. El panel muestra una tarjeta por héroe con los estados de D §2.8. Se comprueba con las tablas de reglas de `HeroesManager`, `pnpm test:e2e -- sprint19` (3 cuentas a la vez, todas en el mundo y con `YHQE1` aceptado) y `pnpm test:ui -- sprint19` (cambio de héroe por atajo sin tráfico de red).

## Contexto mínimo

### Identidad de sesiones y perfiles

- `SessionId` estable `"h1"` a `"h8"` (C1). El perfil asociado es fijo: `h1` ↔ `"primary-1"`, `hN` ↔ `"secondary-N"` (N de 2 a 8), igual que las 8 claves de `profile-slots.json` del Héroes actual (D §2.1). Regex de `profileKey`: `^[a-z0-9][a-z0-9-]{0,63}$`.
- `h1` es la sesión principal: existe siempre, también con el modo Héroes apagado, y es la que usan las pantallas del sprint 15.
- Límite: 8 sesiones contando la principal (`app-main.cjs`: `new HeroesSessions({limit:8})`; grupo y `grant` también admiten 8 como máximo, R §8.5).

### Reglas exactas de `HeroesManager` (D §2.3)

Fuente: `Demonis/03-retro/heroes/session-manager.cjs` (clase `HeroesSessions`). Se reescriben en TypeScript propio con estas reglas; el «adaptador» Flash desaparece y lo sustituyen un `opener` y un `closer` inyectados.

**Fila por sesión** `HeroRow`: `{ id, profileKey, label (≤ 80), primary, attached: boolean, epoch, sequence, status: "disconnected"|"connecting"|"connected", character: HeroCharacter | null, fight: boolean, turn: { actorId: string; sequence: number } | null }`.
`HeroCharacter`: `{ id: string (≤ 40), name (≤ 80), classId: number|null, level: number|null, prestige: number|null (0..100), portraitId: number|null, map: string (≤ 60) }`.

**Estado global**: `enabled` (false al crear), `autoSwitch` (true), `locked` (false), `activeId`, `lastConsultedId`, `servingId`, `queue: SessionId[]`, `returnPrimaryPending`, `closing`, `closed`.

| Método | Regla exacta |
|---|---|
| `attachPrimary()` | Solo si no hay filas y no está cerrado (si no, lanza). Crea `h1` con `primary=true`, `epoch=1`, `status="connecting"`, `attached=true`, y la hace `activeId`. |
| `enable()` | Lanza si está cerrado. `enabled=true`. |
| `add(label)` | Lanza si `!enabled`, si está cerrado o si `size >= limit`. Crea la siguiente `hN` libre con `status="disconnected"`, `epoch=0`. **Nunca conecta.** Devuelve el id. |
| `connect(id, { resume?, background?, expectedCharacter? })` | Lanza si `!enabled && !primary` o si `status !== "disconnected"`. Pone `status="connecting"`, `sequence=0`, `epoch+=1` (guarda `epoch` local), `attached=false`, emite cambio. Llama a `closer(id)` si la fila estaba enlazada y después a `opener({ id, epoch, profileKey, resume, expectedCharacter })`. Si al volver la fila ya no existe, el gestor está cerrado o el `epoch` cambió, cierra lo abierto y sale. Si va bien: `attached=true` y, si `!background`, `select(id)`. Si falla: si el `epoch` sigue siendo el mismo, `status="disconnected"`, `attached=false`, `epoch+=1` y aviso `connection-error`. **No reintenta.** `expectedCharacter` solo se acepta si cumple `^\d{1,10}$`. |
| `select(id)` | Lanza si `!attached` o `status==="disconnected"`. Si `activeId !== id`, `lastConsultedId = activeId`. `activeId = id`. Si la fila tiene `turn`, `servingId = id`. Emite cambio (la app reacciona: mundo, HUD, audio y foco; ver T7). |
| `setAutoSwitch(v)`, `setLocked(v)` | Guardan el booleano, llaman a `dispatch()` y emiten cambio. |
| `receive(id, epoch, event)` | Devuelve `false` y no hace nada si: está cerrado, no existe la fila o `epoch` no coincide; o si `status==="disconnected"` y (`!attached` o el evento no es `character`); o si `event.sequence` no es entero seguro o `<= row.sequence`; o si el tipo no está en la lista `character, prestige, world, fight-start, fight-end, turn-start, turn-end, disconnect`. Si lo acepta, `row.sequence = event.sequence` y aplica la tabla siguiente; después `dispatch()` y cambio, y devuelve `true`. |
| `character` | `row.character` = campos saneados (cadenas recortadas a su máximo; números solo si son enteros; `prestige` solo si 0..100). `status="connected"`. |
| `prestige` | Solo si `row.character` existe, `event.characterId === row.character.id` y `prestige` es entero 0..100; si cambia, lo guarda y emite `prestige`. Devuelve sin `dispatch`. |
| `world` | `status="connected"`; si hay personaje, `character.map = event.map`. |
| `fight-start` | `fight=true`; aviso `fight-start`. |
| `fight-end` | `fight=false`; `clearTurn(id)`; `returnPrimaryPending=true`; aviso `fight-end`. |
| `turn-start` | Primero `clearTurn(id)`; `fight=true`. Si `controllable===true` y `actorId` es cadena de ≤ 40: `turn={actorId, sequence}`, `queue.push(id)`, aviso `turn-active`. |
| `turn-end` | Si `row.turn` y `row.turn.actorId === event.actorId`, `clearTurn(id)`. |
| `disconnect` | Si `lastConsultedId === id`, lo anula. `status="disconnected"`, `character=null`, `fight=false`, `clearTurn(id)`, aviso `disconnected`. |
| `clearTurn(id)` | `turn=null`; quita `id` de `queue`; si `servingId === id`, `servingId=null`. |
| `dispatch()` | (1) Si `returnPrimaryPending && !locked` y **ninguna** fila con `fight && status!=="disconnected"`: `returnPrimaryPending=false` y, si la principal está enlazada y `connected`, `select(principal)`. (2) Si `!enabled || !autoSwitch || locked || servingId`, termina. (3) Selecciona la primera de `queue` cuya fila exista, esté enlazada y no esté `disconnected`. |
| `disconnect(id)` (acción) | `epoch+=1`, `attached=false`, `status="disconnected"`, `character=null`, `fight=false`; anula `lastConsultedId` si era ella; `clearTurn(id)`; si era `activeId`, `activeId=null`; `dispatch()`; si queda sin `activeId` y no está `closing`, selecciona la primera fila enlazada y no desconectada; cambio; después `closer(id)`. |
| `remove(id)` | Lanza si es la principal. `disconnect(id)` y borra la fila. |
| `disable()` | `enabled=false`, `locked=false`, desconecta todas las secundarias (conserva las filas). |
| `close()` | `enabled=false`, `closing=true`, desconecta todas; `closed=true`; vacía filas, cola y selección. |
| `snapshot()` | `{ enabled, autoSwitch, locked, activeId, lastConsultedId, servingId, limit, queue, notices, sessions: [...filas, state] }` con `state`: `"disconnected"` si desconectada; si tiene `turn`: `"turnActive"` cuando `servingId === id`, si no `"turnWaiting"`; si no, `"fight"` si `fight`; `"waiting"` si `connecting`; si no, `"world"`. Textos: Desconectado, Turno activo, Turno en espera, Combate, En espera, Mundo. |

**Avisos** (`app-main.cjs`, `manager.on('notice')`): `turn-active` «Te toca: <nombre>», `fight-start` «Combate empezado», `fight-end` «Combate terminado», `disconnected` «Desconexión», `connection-error` «Error de conexión», con el nombre del personaje o la etiqueta. Se guardan los 5 últimos. El título de ventana y `flashFrame` con `turn-active` son del sprint 20.

### Eventos que deriva este sprint (el resto, en el sprint 20)

`deriveHeroEvents(prev: SessionState, next: SessionState, seq: () => number): HeroEvent[]`, pura, por sesión (D §2.4):

| Evento | Cuándo (comparando `prev` y `next`) | Datos |
|---|---|---|
| `character` | `next.character` pasa de `null` a un personaje con id (tras `ASK`), o cambia su `id` | `characterId` (id como cadena), `name`, `classId` (`-1` del morph se manda como `null`), `level`, `portraitId: null`, `map` (id del mapa como cadena o `""`) |
| `world` | `next.phase === "world"` y cambia `next.map.id` (o es el primero) | `map` |
| `disconnect` | `next.phase === "closed"` y `prev.phase !== "closed"` | |
| `prestige` | Solo si existe `demonis.prestige` en el estado (lo añade el sprint 28) y cambia | `characterId`, `prestige` |

`fight-start`, `fight-end`, `turn-start` y `turn-end` los deriva el sprint 20 a partir del estado de pelea. Aquí el gestor ya los acepta y sus reglas se prueban con eventos sintéticos.

### Lanzador escalonado y `YHQE1`

- **Antiflood** (C1, R §8.1): más de 16 conexiones desde una IP en 1 s (game) o en 8 s (login) banean la IP (`02-game/src/game/filter/PacketFilter.java:13-31`, `01-login/.../PacketFilter.java:17-47`). La cola FIFO de `Transport.open` del sprint 03 ya espacia 750 ms (`CONNECT_SPACING_MS`). El lanzador **no** abre conexiones fuera de esa cola y conecta las sesiones en orden (principal primero), sin esperar a que una entre al mundo para empezar la siguiente.
- **Secuencia por héroe**: `opener` abre el login con las credenciales del perfil (si existen); en `serverPick` elige el `serverId` guardado si está en línea, o el único servidor con personajes (`AxK`); en `charPick` elige `expectedCharacter` si está en `ALK`, o el único personaje. Si no puede decidir, se queda en esa fase esperando al usuario (la tarjeta muestra «Elige servidor» o «Elige personaje» y el botón «Ver»). Errores de login (`AlEf`, `AlEb`, `AlEk…`, `AlEd`, `AlEv`) → rechazo de `opener` → `connection-error`. **Nunca reintenta**.
- **`YHQE1`**: cada sesión manda `YHQE1` una vez por conexión, **después de recibir `ASK`** (el servidor ignora los `Y…` si aún no hay personaje: `GameClient.java:381-384`; lo marca en `:392`). Sin él, el servidor ignora `YHT|` y `YHQ|` (`:393-394`) y además sigue replicando los diálogos de PNJ del maestro a sus esclavos (`GameClient.java:2805`). Se manda solo con el modo Héroes activado; si se activa estando ya en el mundo, se manda en ese momento a todas las sesiones conectadas.

### Credenciales (`safeStorage`)

- C2 ya define `window.dc.secrets.{get,set,delete}(profileKey)`. Valor guardado: la cadena JSON `{"v":1,"account":"<cuenta>","password":"<contraseña>"}` cifrada con `safeStorage.encryptString` y escrita en `userData/secrets.json` como `{ "<profileKey>": "<base64>" }`, escritura atómica (fichero temporal + `rename`) con permisos `0o600`.
- Si `safeStorage.isEncryptionAvailable()` es `false`, `secrets.set` rechaza con `"unavailable"`; la UI lo dice («Este equipo no permite recordar contraseñas») y pide la contraseña en cada conexión.
- Las contraseñas **nunca** van a `window.dc.store`, a logs, a informes ni a fixtures (C9 ya redacta `#1…`). El gestor y el lanzador reciben solo el `profileKey`.

### Persistencia (D §2.7, `roster-store.cjs`, `team-preferences.cjs`, `comfort-settings.cjs`)

| `StoreKey` (C2) | Forma | Reglas |
|---|---|---|
| `heroes.roster` | `{ version:1, schemaRevision:2, slots:[{ profileKey, label, serverId?, characterId? }], compositions: Composition[] }` | `slots` sin `profileKey` repetidos; al cargar se ignoran los que no son claves válidas. Al guardar, si la fila tiene personaje, `label` = nombre del personaje. Deshabilitar o cerrar **no** borra filas; solo `remove` olvida un hueco. |
| `Composition` | `{ name (1..60, recortado), members:[{ profileKey, character (^\d{1,10}$), label (≤ 80) }] (1..8), master: member\|null, quickSets:[{ label (1..60), sets:[{ ...member, name (1..80) }] (≤ 8) }] (≤ 16), groups:[{ name (≤ 40), members }] (≤ 16), loot: boolean (true por defecto), autoSwitch: boolean (true por defecto) }` | Como máximo 20 composiciones; guardar con el mismo nombre la sustituye. Sin `profileKey` repetidos; el maestro tiene que ser miembro; cada `quickSets.sets[]` tiene que ser miembro; en `groups` se filtran los que no son miembros. **La principal tiene que estar incluida** (`team-compositions.cjs::save`). |
| `heroes.preferences` | `{ version:1, selected:[{ profile, character }] (≤ 8), master:{ profile, character }\|null, groups:[...] (≤ 16), loot:boolean, follow:{ enabled, resume, formation, graphics, members:[{ profile, character, enabled }] (≤ 64) } }` | `follow` por defecto `{ enabled:true, resume:true, formation:"compact", graphics:"complete", members:[] }`; `formation ∈ compact\|circle\|spread\|line\|cross`; `graphics ∈ complete\|light\|performance\|legacy`. El sprint 20 lo usa; aquí solo se valida y se guarda. |
| `heroes.controls` | `{ next, previous, last, leader, portraitModifier, slots: string[8] }` | Ver «Atajos». |

Fichero inválido: no se sobrescribe; se carga el valor por defecto en memoria y se muestra el error en el panel («Ajustes de equipo no válidos; el fichero se conserva»).

### Atajos (D §2.5, `comfort-settings.cjs`)

- Por defecto: `next` = `Alt+Right`, `previous` = `Alt+Left`, `last` = `Alt+Up`, `leader` = `Alt+Down`, `slots` = `Alt+1` … `Alt+8`, `portraitModifier` = `Ctrl`. `Alt+H` reservado (abre o cierra el panel; no editable).
- Validación de cada atajo: cadena vacía (desactivado) o `^(?:(?:Ctrl|Alt|Shift)\+)+(?:[A-Z0-9]|F(?:[1-9]|1[0-2])|Left|Right|Up|Down|PageUp|PageDown|Home|End)$`; sin modificadores repetidos; sin duplicados por forma canónica (modificadores ordenados + tecla, sin mayúsculas), contando `alt+h` como ocupado. `slots` debe tener 8 entradas. `portraitModifier ∈ Ctrl|Alt|Shift|disabled`. Si `last` o `leader` no vienen y su valor por defecto ya está ocupado, quedan vacíos.
- Coincidencia: tecla por `KeyboardEvent.code`/`keyCode` (flechas, `PageUp`, `PageDown`, `Home`, `End`, `F1..F12`, `0-9`, `A-Z`) y los tres modificadores tienen que coincidir exactamente. Orden de prueba: `last`, `leader`, `next`, `previous`, `slots`.
- Acciones: `next`/`previous` recorren solo las sesiones enlazadas y no desconectadas, en orden de hueco y de forma circular; `slotN` selecciona el hueco N si está enlazado y no desconectado (si no, nada); `last` selecciona `lastConsultedId` si sigue disponible; `leader` = maestro confirmado (sprint 20), si no el maestro previsto de `heroes.preferences`, si no la principal.
- Funcionan con la ventana enfocada, **también con el foco en el chat**. Si una tecla no es de Héroes, sigue al juego. Al cambiar de sesión, el foco va al canvas del mundo **sin simular clics** (`view-lifecycle.cjs::focusGameView`).

### Audio en dos buses (D §2.6)

La música sale **solo de la principal** y sigue sonando al cambiar de vista; efectos y ambiente salen **solo de la sesión activa**. `routeAudio({ sessionId, bus: "music"|"sfx"|"ambient" }, snapshot): boolean`. Si el sprint 30 aún no ha creado el `AudioManager`, este sprint deja la función pura y el punto de enganche (`audioGate`) con un test.

### Opciones compartidas

En este cliente hay **un solo** almacén `settings` (C2) para toda la app: lo que se cambia viendo un héroe vale para todos. Nunca se guardan por sesión opciones de juego; por sesión solo hay cuenta, servidor y personaje (en `heroes.roster` y en los secretos). Un test lo vigila.

### Ampliaciones de contrato de este sprint

- **Ampliación de C4:** `packages/game-core/src/heroes/` con `HeroesManager`, `HeroRow`, `HeroCharacter`, `HeroEvent`, `HeroNotice`, `HeroesSnapshot`, `deriveHeroEvents`, `selectHeroCard`; intención `heroesEnable {}` → `YHQE1` en `intents/heroes.ts`.
- **Ampliación de C8:** `useHeroes()` devuelve `HeroesSnapshot`; `useHeroCard(sessionId)`.
- C1, C2 y C7 se usan tal cual (`open/close` con la cola de antiflood, `secrets`, `store`, `showSession`).

## Entregables

| Ruta | Qué es |
|---|---|
| `packages/game-core/src/heroes/types.ts` | Tipos del módulo (T1) |
| `packages/game-core/src/heroes/manager.ts` | `HeroesManager` |
| `packages/game-core/src/heroes/events.ts` | `deriveHeroEvents` (eventos fuera de pelea) |
| `packages/game-core/src/heroes/card.ts` | `selectHeroCard` |
| `packages/game-core/src/heroes/persistence.ts` | Validadores de roster, composiciones, preferencias y atajos |
| `packages/game-core/src/heroes/controls.ts` | `cleanControls`, `matchShortcut`, `cycle`, `selectSlot`, `selectLast`, `selectLeader` |
| `packages/game-core/src/heroes/audio.ts` | `routeAudio` |
| `packages/game-core/src/heroes/launcher.ts` | `HeroLauncher` (opener, autoselección, `YHQE1`) |
| `packages/game-core/src/intents/heroes.ts` | `heroesEnable` |
| `apps/desktop/src/main/secrets.ts` | `safeStorage` (si el sprint 03 no lo dejó) |
| `apps/desktop/src/renderer/heroes/HeroesHost.tsx` | Une sesiones, gestor, mundo, HUD, audio y foco |
| `packages/ui/src/heroes/{HeroesPanel,HeroCard,ConnectionsSection,ShortcutsTab,CompositionsSection,AccountDialog}/` | Panel Héroes |
| `docs/heroes.md` | Arquitectura e invariantes del modo Héroes |
| `tools/bot/e2e/sprint19.e2e.ts` | Tres cuentas a la vez con `YHQE1` |
| `apps/desktop/e2e/sprint19.spec.ts` | Cambio de héroe por atajo sin tráfico |
| `apps/desktop/e2e/visual/heroes.spec.ts` | Capturas del panel |
| `sprints/reports/sprint-19.md` | Informe |

## Tareas

### T1: contrato del módulo Héroes (OPUS, arquitectura de la que dependen los sprints 20 a 22)

- **Lectura:** `docs/ARCHITECTURE.md` §«Modo Héroes»; `docs/CONTRACTS.md` §C1, §C2, §C4, §C7 y §C8; este sprint, «Reglas exactas de `HeroesManager`» y «Eventos que deriva este sprint».
- **Pasos:**
  1. Escribir `heroes/types.ts` con los tipos del contexto y las firmas: `createHeroesManager({ limit, opener, closer, clock }): HeroesManager`; `opener(args): Promise<void>`; `closer(id): Promise<void>`; `on("change"|"notice"|"prestige", cb): () => void`.
  2. `docs/heroes.md`: diagrama de quién llama a quién (`SessionHost` → `Session` × 8 → `deriveHeroEvents` → `HeroesManager` → `HeroesHost` → `WorldView.showSession` / HUD / audio / foco), e invariantes numerados: (I1) el gestor nunca envía paquetes ni ve credenciales; (I2) cada evento lleva el `epoch` con el que se suscribió su sesión y una secuencia estrictamente creciente; (I3) un `select` produce exactamente un `showSession`; (I4) nada se reintenta solo; (I5) solo la sesión activa pinta el mundo, todas procesan paquetes; (I6) las opciones de juego son globales; (I7) `YHQE1` sale una vez por conexión y solo tras `ASK`.
  3. Exportar los tipos desde `@dc/game-core` sin implementación (las funciones lanzan `not implemented`), para que T2 a T6 trabajen contra firmas congeladas.
- **Checks nombrados:** `pnpm check` en verde con los tipos; `docs/heroes.md` enumera I1 a I7.
- **Test primero:** no.

### T2: `HeroesManager` con tablas de reglas (SONNET, lógica pura con spec cerrada)

- **Lectura:** este sprint, «Identidad de sesiones y perfiles» y «Reglas exactas de `HeroesManager`»; `packages/game-core/src/heroes/types.ts` (T1).
- **Pasos:**
  1. Escribir primero los tests de tabla (uno por fila de la tabla de reglas y uno por condición de descarte de `receive`), con `opener`/`closer` falsos que resuelven o rechazan a demanda, y enseñar la salida en rojo en el informe.
  2. Implementar `manager.ts` con las reglas exactas. Sin `Date.now()`: el reloj llega inyectado (C4).
  3. Avisos: buffer de los 5 últimos textos en `snapshot().notices`.
- **Checks nombrados (mínimo):** `attachPrimary: makes h1 active and connecting`, `add: requires enabled and limit`, `add: never connects`, `connect: increments epoch and selects unless background`, `connect: failure marks disconnected and emits connection-error without retry`, `connect: stale epoch result is closed`, `receive: drops wrong epoch`, `receive: drops non-increasing sequence`, `receive: disconnected row only revives with character`, `turn-start: controllable enqueues and notifies`, `turn-start: not controllable only sets fight`, `turn-end: clears only matching actor`, `dispatch: autoSwitch selects first live queued session`, `dispatch: locked or serving blocks switch`, `fight-end: returns to primary when no live fight`, `fight-end: waits while another session fights`, `fight-end: locked defers return`, `select: records lastConsultedId and servingId`, `disconnect: picks another live session when active drops`, `remove: refuses primary`, `disable: disconnects secondaries keeps rows`, `snapshot: state labels for each case`.
- **Test primero:** sí (interpreta las reglas de D §2.3).

### T3: eventos fuera de pelea y datos de tarjeta (SONNET, derivación pura desde el estado)

- **Lectura:** este sprint, «Eventos que deriva este sprint»; `docs/research/01-protocolo.md` §3.4 (`ASK`) y §3.7 (`As`); A §5.2 (lang `maps`, `classes`); `packages/game-core/src/selectors/hud.ts` (sprint 16).
- **Pasos:**
  1. `deriveHeroEvents(prev, next, seq)` con la tabla del contexto; `seq()` da la secuencia creciente de esa sesión.
  2. `selectHeroCard(state, ctx)` → `{ name, className, level, serverName, mapId, coords: {x,y}|null, hp:{value,max}, energy:{value,max}, pods:{value,max}, kamas, inFight }` con: vida de `selectDisplayedHp` (sprint 16); energía del bloque 6 de `As` (`<energía>,10000`); kamas del bloque 1; pods de `Ow<pods>|<podsMax>` (`SocketManager.java:305-309`); coordenadas de `MA.m[mapId]`; clase de lang `G[id].n` o de `modernClasses.ts`; servidor de `SR[id].n`. Campos que falten → `null`, nunca excepción.
  3. Escenario de prueba: reproducir `fixtures/scenarios/ui-pregame.jsonl` (sprint 15) y comprobar la secuencia de eventos.
- **Checks nombrados:** `deriveHeroEvents: emits character after ASK`, `deriveHeroEvents: emits world on map change only`, `deriveHeroEvents: emits disconnect on closed`, `deriveHeroEvents: morph class -1 becomes null`, `deriveHeroEvents: sequence strictly increases`, `selectHeroCard: reads energy kamas and pods`, `selectHeroCard: missing data yields nulls`, escenario `ui-pregame emits character then world`.
- **Test primero:** sí (interpreta qué paquete dispara cada evento).

### T4: persistencia y atajos (SONNET, validadores con límites exactos)

- **Lectura:** este sprint, «Persistencia» y «Atajos»; `docs/CONTRACTS.md` §C2 (`store`, `StoreKey`).
- **Pasos:**
  1. `persistence.ts`: `parseRoster`, `putComposition`, `deleteComposition`, `parsePreferences`, `parseControls` (cada uno devuelve `{ ok:true, value } | { ok:false, error }` con los mensajes en español del contexto). Guardar siempre pasa por el validador; un valor inválido no se escribe.
  2. Adaptador `heroesStore(dc.store)` que carga y guarda las cuatro claves; si la lectura falla, devuelve los valores por defecto y un `error` para el panel.
  3. `controls.ts`: `cleanControls(input)` con las reglas exactas; `matchShortcut(controls, ev)` → `"last"|"leader"|"next"|"previous"|number|null`; `cycle(snapshot, offset)`, `selectSlot(snapshot, index)`, `selectLast(snapshot)`, `selectLeader(snapshot, prefs, confirmedMasterId?)` que devuelven el `SessionId` a seleccionar o `null`.
- **Checks nombrados:** `putComposition: requires primary member`, `putComposition: refuses 21st`, `putComposition: replaces same name`, `putComposition: master must be member`, `putComposition: filters non-member groups`, `parsePreferences: rejects unknown formation`, `cleanControls: rejects Alt+H`, `cleanControls: rejects duplicate canonical shortcut`, `cleanControls: empties last when default taken`, `matchShortcut: requires exact modifiers`, `cycle: skips disconnected sessions`, `selectLeader: falls back to planned then primary`, `settings are not keyed by session`.
- **Test primero:** sí (reglas de validación con límites).

### T5: secretos, lanzador escalonado y e2e con tres cuentas (SONNET, integración por comandos sin UI)

- **Lectura:** este sprint, «Lanzador escalonado y `YHQE1`» y «Credenciales»; `docs/CONTRACTS.md` §C1 y §C2; `tools/bot/README.md` e intenciones de login del sprint 04 (`packages/game-core/src/intents/`); documentación de Electron `safeStorage`.
- **Pasos:**
  1. Si `dc:secrets:*` no existe (`grep -rn "dc:secrets" apps/desktop/src`), implementarlo en `main/secrets.ts` según el contexto, con validación de `profileKey` por regex y de longitud del secreto (≤ 4096). Tests con `safeStorage` simulado.
  2. Intención `heroesEnable` → `YHQE1` (comentario `GameClient.java:392`).
  3. `launcher.ts`: `createHeroLauncher({ manager, sessions, secrets, roster, clock })` que aporta el `opener` del gestor: abre la sesión, hace login con el secreto (o deja la sesión en la pantalla de login si no hay), autoselecciona servidor y personaje según el contexto, manda `heroesEnable` al recibir `ASK` si `manager.enabled`, y rechaza la promesa con el código de error en cualquier `AlE*`/`AXE*`/`ASE`. `connectTeam(profileKeys)` conecta en orden con `background:true` salvo la primera.
  4. Al activar el modo Héroes con sesiones ya en el mundo, `heroesEnable` a cada una (una vez por conexión: se marca en el estado de la sesión).
  5. `tools/bot/e2e/sprint19.e2e.ts`: con `dctest1`, `dctest2` y `dctest3` (cuentas del sprint 01) y secretos en memoria: `enable()`, `add()` ×2, `connectTeam`; esperar las tres en `world`; comprobar que cada sesión envió `YHQE1` exactamente una vez y después de `ASK` (registro de líneas del bot); mandar en crudo `YHT|<uuid>|read` por cada sesión y esperar `YHT|<uuid>|{` en menos de 2 s (prueba de que el servidor aceptó `YHQE1`); comprobar que las tres `open()` al login se espaciaron ≥ 750 ms; `disconnect` de las tres y `resetCharacter()`.
  6. Caso negativo en el mismo e2e: un perfil con contraseña errónea termina en `connection-error`, no reintenta (una sola conexión al login en el registro) y las otras dos sesiones siguen en el mundo.
- **Checks nombrados:** `secrets: refuses when encryption unavailable`, `secrets: atomic write keeps old file on failure`, `launcher: picks only server with characters`, `launcher: waits on charPick when ambiguous`, `launcher: sends YHQE1 once after ASK`, `launcher: login error rejects without retry`; `pnpm test:e2e -- sprint19` con 2 passed (tres cuentas; contraseña errónea).
- **Test primero:** no.

### T6: atajos de teclado, foco y audio: lógica y enganche (SONNET, solo lógica y tests; sin parte visual)

- **Lectura:** este sprint, «Atajos» y «Audio en dos buses»; `packages/game-core/src/heroes/controls.ts` (T4).
- **Pasos:**
  1. `audio.ts`: `routeAudio(event, snapshot)` con la regla del contexto; si el modo Héroes está apagado, todo pasa.
  2. `apps/desktop/src/renderer/heroes/useHeroShortcuts.ts`: un `keydown` en fase de captura sobre `window` que usa `matchShortcut`; si coincide, `preventDefault` y `stopPropagation` y llama a la acción del gestor; si no coincide, no toca el evento. `Alt+H` alterna el panel; `Esc` lo cierra si está abierto. Funciona aunque el foco esté en el campo del chat.
  3. `focusWorld()`: pone el foco en el contenedor del canvas (`tabIndex=-1`) con `focus({ preventScroll:true })`; nunca dispara eventos de ratón.
  4. `audioGate(sessionId, bus)` que consulta `routeAudio` con el snapshot actual; si existe el `AudioManager` del sprint 30, se registra como filtro; si no, se exporta y se prueba solo.
- **Checks nombrados:** `routeAudio: music only from primary`, `routeAudio: sfx only from active`, `routeAudio: all pass when heroes disabled`, `useHeroShortcuts: Alt+2 selects h2 from chat input`, `useHeroShortcuts: unmatched key reaches game`, `useHeroShortcuts: Alt+H toggles panel`, `focusWorld: dispatches no mouse events`.
- **Test primero:** no.

### T7: `HeroesHost`: cambio de sesión activa reconstruyendo el mundo (OPUS, invariantes I3 e I5 entre mundo, HUD, audio y foco)

- **Lectura:** `docs/heroes.md` (T1); `docs/CONTRACTS.md` §C7 (`showSession`, `apply`) y §C8; `apps/desktop/src/renderer/shell/` (sprints 15 y 16).
- **Pasos:**
  1. `HeroesHost` crea `Session` para `h1` al arrancar (`attachPrimary`) y para cada `hN` al conectar; se suscribe a cada sesión y pasa `deriveHeroEvents` a `manager.receive(id, epochDeLaSuscripción, ev)`.
  2. Cuando cambia `activeId`: `world.showSession(selectWorldModel(estadoDeLaNuevaSesión))` exactamente una vez; desde ahí solo se aplican al mundo los `diffWorld` de la sesión activa; el shell y el HUD pasan a usar ese `sessionId`; `focusWorld()`; `audioGate` se reevalúa. Si la nueva sesión no está en `world`, el shell muestra su pantalla previa (login, servidor o personaje del sprint 15).
  3. Medir: el cambio no envía ningún paquete (contador de `Transport.send` por sesión antes y después) y tarda menos de 100 ms en un mapa normal (`performance.now()` alrededor de `showSession`, se anota la cifra en el informe).
  4. Notas: el canvas no se destruye entre cambios; las texturas compartidas se reutilizan (la caché es de `@dc/assets-runtime`).
  5. `apps/desktop/e2e/sprint19.spec.ts` (Playwright `_electron` contra Demonis): conectar `dctest1` (principal) y `dctest2`; `Alt+Right` cambia a `h2` (atributo `data-active-session="h2"` en el shell y nombre de `dctest2` en el HUD); el contador de envíos no cambia durante el cambio; `Alt+Up` vuelve a `h1`; `Alt+2` desde el chat con foco también cambia.
- **Checks nombrados:** `HeroesHost: one showSession per select`, `HeroesHost: diffs from background sessions are not applied to world`, `HeroesHost: switching sends no packet`; `pnpm test:ui -- sprint19` con 1 passed.
- **Test primero:** no.

### T8: panel Héroes, pestaña Equipo y tarjetas (OPUS, UI con muchos estados y referencia `mode-heros.png`)

- **Lectura:** `Demonis/docs/screenshots/mode-heros.png` (columna derecha); `docs/design-system.md`; este sprint, «Reglas exactas» (estados y avisos); `packages/game-core/src/heroes/card.ts` (T3).
- **Pasos:**
  1. **Panel**: superpuesto al mundo, anclado a la derecha, 440×800 unidades, `--z-window`; se abre y cierra con `Alt+H`, con el botón «Héroes» de la barra de menús del banner (sprint 16) y con su botón cerrar. Cabecera de 44 unidades en `--c-wood-750` con «Héroes» (`--fs-xl` negrita, `--c-text-inverse`) y botón cerrar `--c-accent`. Debajo, `Tabs` de 36 unidades: «Equipo», «Inventarios», «Características», «Hechizos», «Atajos»; «Inventarios» deshabilitada con «Disponible en el sprint 20», «Características» y «Hechizos» con «Disponible en el sprint 21». Cuerpo con scroll, fondo `--c-parch-250`, relleno 16.
  2. **Sección «Conexiones y ajustes»** (`Collapsible`, abierta si el modo está apagado): `Checkbox` «Activar modo héroes» (al desmarcar, `Dialog` «Se desconectarán las cuentas secundarias. El equipo se conserva.»); botón «Añadir una cuenta» (abre `AccountDialog`, T9; deshabilitado con 8 sesiones o con el modo apagado, con el motivo en tooltip); `Checkbox` «Cambiar solo al empezar mi turno» (`autoSwitch`); `Checkbox` «Bloquear un rato el personaje que se ve» (`locked`); botón «Conectar el equipo» (conecta todos los perfiles guardados desconectados).
  3. **Avisos**: los 5 últimos en `--fs-xs`, el más reciente arriba.
  4. **Tarjeta** (`HeroCard`, ancho 408, relleno 12, radio `--radius-m`, fondo `--c-parch-250`, borde de 1 `--c-line`; la consultada con fondo `--c-parch-100` y borde de 2 `--c-accent-soft`, como la de «Mully» en la captura):
     - Cabecera: retrato redondo de 44 (icono de clase; si no hay, inicial), nombre en `--fs-l` negrita, subtítulo `--fs-xs` `--c-text-muted`: «<nombre> · <servidor> · <clase> · Niv. <n> · Mapa <id>».
     - Botones pequeños (`secondary`, tamaño `s`): «Ver» (selecciona), «Desconectar», «Quitar» (no en la principal; pide confirmación). Desconectada: «Conectar» (`primary` `s`) y «Quitar».
     - Separador de 1 `--c-line`; `Checkbox` «Seleccionar para las acciones» (guarda en `heroes.preferences.selected`).
     - Etiquetas en `--fs-xs` unidas por « · », solo las que apliquen: «Cuenta principal», «Personaje consultado» (`activeId`), «Maestro previsto» (`heroes.preferences.master`).
     - Tres `Gauge` (barra de 6 de alto con icono y texto encima): PV («PV 1 176 / 1 176», `hp`), Energía («Energía 7 466 / 10 000», `energy`), Pods («Pods 10 235 / 11 191», `energy`).
     - Fila: icono de kamas + «3 042 378 K»; icono de chincheta + «[6, -24]».
     - Dos líneas de estado: «Sin seguimiento» (el sprint 20 pone el estado real) y el estado del gestor (Mundo, Combate, Turno activo en `--c-accent` negrita, Turno en espera, En espera, Desconectado).
     - Botones: «Maestro» (marca o desmarca el maestro previsto; pulsado si lo es) y «Abrir…» (`ContextMenu` con «Ver», «Editar cuenta», y las entradas de inventario, características y hechizos deshabilitadas con su sprint).
  5. **Estados de tarjeta** y su aspecto: desconectada (barras ocultas, «Desconectado»); conectando («Conectando…» con indicador y botón «Cancelar» = `disconnect`); esperando al usuario («Elige servidor», «Elige personaje» o «Introduce la contraseña», con «Ver» resaltado); mundo; combate; turno activo (borde de 3 `--c-accent`); turno en espera; error de conexión (texto `--c-danger` «Error de conexión: <motivo>» hasta el siguiente intento).
  6. **Clic en retrato con modificador** (`portraitModifier`, por defecto `Ctrl`): selecciona ese héroe; clic normal no hace nada aquí (en el sprint 23 abrirá el menú del grupo).
  7. Tests de componente y capturas con un `HeroesSnapshot` de prueba de 8 filas en todos los estados: `heroes-panel-team.png`, `heroes-card-states.png`, `heroes-panel-disabled.png`. Comparar con `mode-heros.png` y anotar en el informe las diferencias aceptadas (por ejemplo, una columna en lugar de dos).
- **Checks nombrados:** `HeroCard: primary has no remove button`, `HeroCard: disconnected shows connect`, `HeroCard: turn active uses accent border`, `HeroCard: master button toggles planned master`, `HeroesPanel: disabling asks confirmation`, `HeroesPanel: add account disabled at 8 sessions`, capturas aprobadas.
- **Test primero:** no.

### T9: pestaña Atajos, diálogo de cuenta y composiciones (SONNET, formularios sobre el sistema de diseño con maqueta cerrada)

- **Lectura:** `docs/design-system.md`; este sprint, «Persistencia», «Atajos» y «Credenciales»; `packages/game-core/src/heroes/persistence.ts` y `controls.ts` (T4).
- **Pasos:**
  1. **Pestaña «Atajos»**: tabla de dos columnas (acción, atajo) con filas «Personaje siguiente», «Personaje anterior», «Último consultado», «Volver al maestro», «Hueco 1» … «Hueco 8»; cada atajo es un botón que, al pulsarlo, pasa a «Pulsa la combinación…» y graba la siguiente pulsación con modificadores (`Esc` cancela, `Retroceso` deja vacío); el error de `cleanControls` sale bajo la fila en `--c-danger`. `Select` «Consultar con clic en el retrato» (`Ctrl`, `Alt`, `Mayús`, Desactivado). Nota fija: «Alt+H abre el panel y no se puede cambiar. La música sale de la cuenta principal; los efectos, del personaje que se ve.» Botón «Restablecer».
  2. **`AccountDialog`** (`Dialog` de 420 de ancho): «Nombre visible» (≤ 80), «Cuenta», «Contraseña», `Checkbox` «Recordar la contraseña en este equipo» (deshabilitado con explicación si `secrets` responde `unavailable`), «Servidor (opcional)» (`Select` con los servidores conocidos de la principal) y «Personaje (opcional)» (se rellena tras la primera conexión). Botones «Cancelar» y «Añadir» (o «Guardar» al editar). La contraseña nunca se muestra al editar: el campo vacío conserva la guardada.
  3. **Sección «Herramientas → Equipos guardados»** (`Collapsible` en la pestaña Equipo, bajo las tarjetas): `List` de composiciones con nombre, número de miembros y botones «Conectar este equipo» (conecta sus perfiles con el lanzador) y «Borrar» (con `Dialog`); campo «Nombre del equipo» (1 a 60) y botón «Guardar el equipo actual» (miembros = sesiones conectadas con personaje; maestro = maestro previsto; `loot` y `autoSwitch` actuales). Errores de `putComposition` en `--c-danger`. Estado vacío: «Aún no hay equipos guardados».
  4. Tests de componente y capturas: `heroes-shortcuts.png`, `heroes-account-dialog.png`, `heroes-compositions.png`.
- **Checks nombrados:** `ShortcutsTab: records combination and validates`, `ShortcutsTab: backspace clears binding`, `AccountDialog: remember disabled when secrets unavailable`, `AccountDialog: empty password keeps stored secret on edit`, `CompositionsSection: save refuses team without primary`, capturas aprobadas.
- **Test primero:** no.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| Tablas de `HeroesManager` (T2) | `packages/game-core/test/heroes/manager.test.ts` | Reglas exactas de D §2.3 |
| `deriveHeroEvents: *`, `selectHeroCard: *` | `packages/game-core/test/heroes/events.test.ts` | Eventos y datos de tarjeta |
| Persistencia y atajos (T4) | `packages/game-core/test/heroes/persistence.test.ts`, `controls.test.ts` | Límites y validación |
| `launcher: *`, `secrets: *` | `packages/game-core/test/heroes/launcher.test.ts`, `apps/desktop/test/secrets.test.ts` | Lanzador y cifrado |
| `routeAudio: *`, `useHeroShortcuts: *` | `packages/game-core/test/heroes/audio.test.ts`, `apps/desktop/test/heroes/shortcuts.test.tsx` | Audio y teclado |
| `sprint19 three accounts` | `tools/bot/e2e/sprint19.e2e.ts` | Tres sesiones, `YHQE1` aceptado, antiflood, error sin reintento |
| `sprint19 switch hero` | `apps/desktop/e2e/sprint19.spec.ts` | Cambio de héroe por atajo sin tráfico |
| Capturas del panel | `apps/desktop/e2e/visual/heroes.spec.ts` | Tarjetas, atajos, cuenta y composiciones |

## Criterios de aceptación

```bash
pnpm check                      # verde
pnpm test:e2e -- sprint19       # 2 passed contra Demonis local
pnpm test:ui -- sprint19        # 1 passed
pnpm test:ui -- heroes          # capturas aprobadas
```

El informe muestra la salida en rojo de las tablas de T2 antes de implementar, el registro de tiempos de apertura de T5 (≥ 750 ms entre `open`) y la cifra del cambio de héroe de T7.

## Fuera de alcance

- Eventos de pelea, cola de turnos en combate real, título y parpadeo de ventana con `turn-active` (sprint 20).
- `YHT` (lectura del equipo y acciones con `grant`), «Preparar la selección», seguimiento a pie, transferencias e `YHQ` (sprint 20).
- Pestañas Inventarios (sprint 20), Características y Hechizos (sprint 21).
- `AudioManager` completo y ajustes de volumen (sprint 30).
- Cambiar de personaje dentro de una cuenta con `HS` sin contraseña (backlog; P §2.6).
- OneWindows (`.onewindows`): no se usa con Héroes (D §2.12).

## Trampas conocidas

- **`YHQE1` antes de `ASK` se pierde** en silencio: `parseDemonisClientPacket` sale si aún no hay personaje (`GameClient.java:382-384`). Mandarlo tras `ASK`.
- **Sin `YHQE1`, el servidor replica diálogos de PNJ** del maestro a sus esclavos (`GameClient.java:2802-2832`): con Héroes activo siempre se manda.
- **Antiflood**: un bucle que conecte 8 cuentas sin pasar por la cola de `Transport.open` puede banear la IP del PC entero (16 conexiones en 1 s o en 8 s). Nunca abrir sockets fuera del `Transport`.
- **Mismo personaje en dos sesiones**: si un perfil entra con una cuenta que ya está en otra sesión, el login responde `AlEd` y desconecta la anterior (`AccountQueue.java`). El lanzador comprueba antes que la cuenta no está ya conectada en otra sesión del gestor.
- **Eventos tardíos**: un paquete de una conexión anterior puede llegar tras reconectar; por eso cada suscripción guarda su `epoch` y el gestor lo compara.
- **El canvas es uno**: `showSession` reconstruye la escena; no crear un `WorldView` por sesión.
- **`Ctrl+clic` en el retrato** no debe disparar el clic del mundo que haya debajo del panel.

## Preguntas abiertas

| # | Pregunta | Impacto (alto/bajo) | Opción provisional |
|---|---|---|---|
| 1 | Credenciales de los héroes: ¿`safeStorage` por perfil o pedirlas siempre? (D §6.1) | Bajo (C2 ya incluye `secrets`) | `safeStorage` por `profileKey`, con la opción de no recordar |
| 2 | ¿Mandar `YHQE1` también con el modo Héroes apagado? | Bajo | Solo con el modo activo |
| 3 | Panel en una columna (440) frente a dos columnas como la captura (820 px a 2560) | Bajo | Una columna; dos columnas si en el futuro hay modo panel ancho |
| 4 | Retrato de la tarjeta: icono de clase o retrato real del personaje (`portraitId`, que hoy saca Flash) | Bajo | Icono de clase |
| 5 | ¿Se recuerda entre arranques si el modo Héroes estaba activo? (`heroes.roster` y `heroes.preferences` tienen forma cerrada y no tienen sitio) | Bajo | Sí, en `settings.heroes.enabled` (mismo patrón que `settings.chat` y `settings.fight`); al arrancar con el modo activo, las filas guardadas vuelven desconectadas y no se conecta nada solo |
| 6 | Contraseña escrita sin «Recordar la contraseña»: ¿cuánto vive? | Bajo | Solo en memoria y para una conexión (el lanzador la consume al leerla); después hay que volver a escribirla en «Editar cuenta» |
| 7 | «Conectar el equipo» y la principal | Bajo | La principal no entra: su contraseña se escribe en la pantalla de login; «Conectar» de su tarjeta sigue disponible |
| 8 | ¿Cuándo resuelve el `opener` del gestor? (`docs/heroes.md` §8) | Bajo | Al entrar en `world` o al pararse esperando al usuario (servidor, personaje o contraseña); los errores de login lo rechazan y uno posterior llega como `disconnect` |
