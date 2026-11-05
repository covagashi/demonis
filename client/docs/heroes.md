# Contrato del modo Héroes (sprints 19 y 20)

Arquitectura del modo Héroes: quién llama a quién, invariantes I1 a I13, firmas que implementa cada
tarea de los sprints 19 (T2 a T9) y 20 (T3 a T12) y desviaciones respecto al texto de cada sprint.
Las secciones 1 a 9 son del sprint 19; las 10 a 16, del sprint 20 (Héroes II). Lo escriben las T1
(OPUS) de cada sprint; lo leen sus tareas y los sprints 21 a 23.

Fuentes: `sprints/sprint-19-heroes-i.md` («Contexto mínimo»), `docs/CONTRACTS.md` C1, C2, C4, C7 y
C8, y D §2.1 a §2.8 (`docs/research/02-funciones-demonis.md`). Las reglas de `HeroesManager` son las
de `Demonis/03-retro/heroes/session-manager.cjs` (`HeroesSessions`), reescritas en TypeScript propio:
el adaptador Flash desaparece y lo sustituyen un `opener` y un `closer` inyectados.

**Límite de Pippop (4-nov-2026):** el servidor admite como mucho 3 cuentas conectadas a la vez por
IP, así que el gestor abre 3 sesiones por defecto contando la principal
(`HEROES_LIMITS.defaultSessions`; `docs/decisions.md`, sprint 35). Lo que este documento dice de 8
sesiones es el máximo técnico (`HEROES_LIMITS.sessions`), que solo se usa si sube el límite del
servidor (`options.maxAccountsPerIp`).

## 1. Dónde vive cada pieza

| Pieza | Fichero | Tarea |
|---|---|---|
| Tipos y constantes del módulo | `packages/game-core/src/heroes/types.ts` | T1 |
| `createHeroesManager` | `packages/game-core/src/heroes/manager.ts` | T1 firma, T2 cuerpo |
| `deriveHeroEvents` | `packages/game-core/src/heroes/events.ts` | T1 firma, T3 cuerpo |
| `selectHeroCard` | `packages/game-core/src/heroes/card.ts` | T1 firma, T3 cuerpo |
| `parseRoster`, `putComposition`, `deleteComposition`, `rosterWithSessions`, `parsePreferences`, `parseControls`, `heroesStore`, `EMPTY_HEROES_ROSTER`, `DEFAULT_HEROES_PREFERENCES` | `packages/game-core/src/heroes/persistence.ts` | T1 firmas y valores por defecto, T4 cuerpos |
| `cleanControls`, `matchShortcut`, `cycle`, `selectSlot`, `selectLast`, `selectLeader`, `DEFAULT_HEROES_CONTROLS` | `packages/game-core/src/heroes/controls.ts` | T1 firmas y valores por defecto, T4 cuerpos |
| `routeAudio` | `packages/game-core/src/heroes/audio.ts` | T1 firma, T6 cuerpo |
| `createHeroLauncher` | `packages/game-core/src/heroes/launcher.ts` | T1 firma, T5 cuerpo |
| Intención `heroesEnable` (`YHQE1`) y emisor `out.demonis.heroesEnable()` | `packages/game-core/src/intents/heroes.ts`, `packages/protocol/src/emit/demonis.ts` | T1 (hecho, con test) |
| Exportación pública | `packages/game-core/src/heroes/index.ts` y `@dc/game-core` | T1 |
| `safeStorage` de Electron (`dc:secrets:*`, retirado en el sprint 43) | historia (sprint 03); el navegador no guarda contraseñas (`apps/web/src/bridge.ts`) | T5 solo comprueba |
| `useHeroShortcuts`, `focusWorld`, `audioGate` | `apps/web/src/renderer/heroes/` | T6 |
| `HeroesHost` | `apps/web/src/renderer/heroes/HeroesHost.tsx` | T7 |
| Panel, tarjetas y formularios | `packages/ui/src/heroes/` | T8, T9 |

Hasta que cada tarea entregue su cuerpo, la función lanza `new Error("not implemented")`.

## 2. Quién llama a quién

```
                     Transport (C1, cola antiflood de 750 ms)
                                   ▲  open / send / close
                                   │
 SessionHost (renderer) ── Session h1 … h8 (C4, una por héroe; todas procesan paquetes) ──┐
        ▲                          │ subscribe(prev → next)                               │
        │ create / release         ▼                                                      │
        │                deriveHeroEvents(prev, next, seq)   (puro, T3)                   │
        │                          │ HeroEvent[] con sequence creciente                   │
        │                          ▼                                                      │
 HeroLauncher (T5) ◄── opener / closer ── HeroesManager (T2) ◄── receive(id, epoch, ev)   │
   login, servidor, personaje,     │ change / notice / prestige                           │
   heroesEnable tras ASK           ▼                                                      │
                            HeroesHost (T7) ◄──────────────── estado de la sesión activa ─┘
               ┌───────────────┬──┴────────────┬───────────────┬─────────────────┐
               ▼               ▼               ▼               ▼                 ▼
   WorldView.showSession    HUD y shell     audioGate       focusWorld()     panel Héroes
   (una vez por select;     (key =          (routeAudio,    (canvas, sin     (useHeroes,
   después solo diffWorld   sessionId)      T6)             clics, T6)       useHeroCard, T8)
   de la sesión activa)
```

- `HeroesHost` crea la `Session` de `h1` al arrancar (`attachPrimary`) y la de cada `hN` a través de
  `HeroSessionPort.create(id, epoch)` cuando el lanzador la abre. Cada suscripción guarda el `epoch`
  con el que se creó y su propio contador `seq` (empieza en 1 en cada conexión).
- En cada cambio de estado de una sesión, el host llama a `deriveHeroEvents(prev, next, seq)` y pasa
  cada evento a `manager.receive(id, epochDeLaSuscripción, ev)`.
- `manager.on("change")` le dice al host que mire `activeId`. Si cambió: `world.showSession(
  selectWorldModel(estadoDeLaNueva, lang, options))`, el shell y el HUD pasan a ese `sessionId`,
  `focusWorld()` y `audioGate` se reevalúa. Si la nueva sesión no está en `world`, el shell muestra su
  pantalla previa (login, servidor o personaje del sprint 15).
- Los atajos (`useHeroShortcuts`, T6) y el panel (T8) solo llaman a métodos del gestor (`select`,
  `connect`, `disconnect`, `remove`, `setAutoSwitch`, `setLocked`, `enable`, `disable`) o del
  lanzador (`connectTeam`). Nunca tocan el mundo ni las sesiones directamente.
- Cableado del ciclo gestor y lanzador: el gestor se crea primero y sus `opener` y `closer` delegan
  en el lanzador, que se crea después con el gestor:

```ts
let launcher: HeroLauncher | null = null;
const manager = createHeroesManager({
  opener: (args) => launcher!.opener(args),  // o un guard que rechace con "closed"
  closer: (id, epoch) => launcher!.closer(id, epoch),
  clock,
});
launcher = createHeroLauncher({ manager, sessions, secrets: dc.secrets, roster: () => roster, clock });
```

## 3. Invariantes

- **(I1)** El gestor nunca envía paquetes ni ve credenciales. Solo conoce `profileKey`; el secreto lo
  lee el lanzador de `window.dc.secrets` y lo pasa a la intención `login` de la sesión.
- **(I2)** Cada evento lleva el `epoch` con el que se suscribió su sesión y una secuencia
  estrictamente creciente. `receive` descarta lo que no cumple (eventos tardíos de una conexión
  anterior).
- **(I3)** Un `select` produce exactamente un `showSession`. Un `select` a la sesión que ya es activa
  no lo repite (el host compara `activeId` con el anterior).
- **(I4)** Nada se reintenta solo: ni el gestor ni el lanzador vuelven a abrir una conexión fallida.
- **(I5)** Solo la sesión activa pinta el mundo; todas procesan paquetes. Los `diffWorld` de las
  sesiones en segundo plano no se aplican al `WorldView`; el canvas y la caché de texturas son uno.
- **(I6)** Las opciones de juego son globales: un solo almacén `settings` (C2). Por sesión solo hay
  cuenta, servidor y personaje (`heroes.roster` y secretos).
- **(I7)** `YHQE1` sale una vez por conexión y solo tras `ASK`. Lo garantiza la intención
  `heroesEnable` (marca `demonis.heroesEnabled` en el estado, que `login` reinicia) y el lanzador solo
  la pide con el modo Héroes activado.

## 4. Reglas que fija este contrato además de la tabla del sprint

1. **Orden de hueco.** `HERO_SESSION_IDS` (`h1` a `h8`) es el orden de `snapshot().sessions`, de
   `cycle` y de `selectSlot`. `add` toma la primera `hN` libre de esa lista.
2. **Perfil.** `HERO_PROFILE_KEYS[id]` da el perfil fijo de cada hueco. `add(label)` no recibe el
   perfil: lo deduce del hueco.
3. **Errores síncronos.** Los métodos del gestor que «lanzan» lo hacen con un `Error` síncrono. Las
   precondiciones de `connect` se comprueban antes de devolver la promesa; la promesa nunca rechaza
   (un fallo del `opener` es `connection-error`). `receive` nunca lanza.
4. **Snapshot estable.** `snapshot()` devuelve el mismo objeto mientras no haya cambio, para
   `useSyncExternalStore` (C8). `change` recibe el snapshot nuevo.
5. **Avisos.** `HeroNotice.text` ya está formateado (`HERO_NOTICE_TEXTS` más el nombre del personaje
   o la etiqueta; `turn-active` como «Te toca: <nombre>»). `notices` guarda los 5 últimos, del más
   antiguo al más reciente; el panel los invierte.
6. **Fin del `opener`.** Resuelve cuando la sesión entra en `world` o se para a esperar al usuario
   (sin secreto, servidor o personaje ambiguos), para que la tarjeta pueda hacer «Ver» (`select`
   exige `attached`). Rechaza con el código de error (`AlE…`, `AXE…`, `ASE`, o un
   `TransportOpenErrorCode`) mientras no haya resuelto. Un error posterior cierra la sesión y llega
   como evento `disconnect`.
7. **`heroesEnable` sin modo Héroes.** La intención acepta en cualquier sesión tras `ASK`; quien
   decide mandarla solo con el modo activo es el lanzador (pregunta 2 del sprint, opción provisional
   ya anotada en `docs/decisions.md`). Una segunda llamada en la misma conexión responde `ok` sin
   enviar.
8. **Atajos sin DOM.** `matchShortcut` recibe `ShortcutKey` (`code`, `keyCode?`, `ctrlKey`,
   `altKey`, `shiftKey`); un `KeyboardEvent` encaja tal cual. El hueco que devuelve va de 1 a 8.

## 5. Firmas por tarea

### T2: `HeroesManager` (`manager.ts`)

```ts
createHeroesManager(options: HeroesManagerOptions): HeroesManager
// HeroesManagerOptions = { limit?: number /* ≤ 8 */; opener: HeroOpener; closer: HeroCloser; clock: Clock }
// HeroOpener = (args: OpenerArgs) => Promise<void>; OpenerArgs = { id, epoch, profileKey, resume, expectedCharacter: string | null }
// HeroCloser = (id: SessionId) => Promise<void>
interface HeroesManager {
  readonly enabled: boolean; readonly limit: number;
  attachPrimary(label?: string): SessionId;          // "h1"
  enable(): void; add(label: string): SessionId;
  connect(id, options?: { resume?; background?; expectedCharacter? }): Promise<void>;
  select(id): void; setAutoSwitch(v): void; setLocked(v): void;
  receive(id, epoch, event: HeroEvent): boolean;
  disconnect(id): void; remove(id): void; disable(): void; close(): void;
  snapshot(): HeroesSnapshot;
  on("change" | "notice" | "prestige", cb): () => void;  // HeroesManagerEvents
}
```

Reglas: tabla «Reglas exactas de `HeroesManager`» del sprint, más §4 de este documento. `HeroRow`
gana `lastError` (§7, D1).

### T3: eventos y tarjeta (`events.ts`, `card.ts`)

```ts
deriveHeroEvents(prev: SessionState, next: SessionState, seq: () => number): HeroEvent[]
selectHeroCard(state: SessionState, ctx: HeroCardContext): HeroCard
// HeroCardContext = { lang: LangData; now: number }
// HeroCard = { phase, name, className, level, serverName, mapId, coords: {x,y} | null,
//              hp, energy, pods: { value, max } | null, kamas, inFight }
```

`ctx` sigue el patrón de `selectBannerSheet(state, lang)` y `selectDisplayedHp(state, now)`
(`selectors/hud.ts`): el lang es el de la app (`apps/web/src/renderer/session/lang.ts`) y `now`
el del reloj inyectado.

### T4: persistencia y atajos (`persistence.ts`, `controls.ts`)

```ts
parseRoster(raw: unknown): ParseResult<HeroesRoster>
putComposition(roster: HeroesRoster, input: unknown): ParseResult<HeroesRoster>
deleteComposition(roster: HeroesRoster, name: string): HeroesRoster
rosterWithSessions(roster: HeroesRoster, snapshot: HeroesSnapshot): HeroesRoster
parsePreferences(raw: unknown): ParseResult<HeroesPreferences>
parseControls(raw: unknown): ParseResult<HeroesControls>     // undefined → DEFAULT_HEROES_CONTROLS
heroesStore(store: HeroesStoreBackend): HeroesStore           // load(), saveRoster/Preferences/Controls
cleanControls(input: unknown): ParseResult<HeroesControls>
matchShortcut(controls: HeroesControls, key: ShortcutKey): ShortcutAction | null  // "last" | "leader" | "next" | "previous" | 1..8
cycle(snapshot, offset: 1 | -1): SessionId | null
selectSlot(snapshot, slot: number /* 1..8 */): SessionId | null
selectLast(snapshot): SessionId | null
selectLeader(snapshot, prefs: HeroesPreferences, confirmedMasterId?: SessionId | null): SessionId | null
// ParseResult<T> = { ok: true; value: T } | { ok: false; error: string }  (error en español)
```

### T5: lanzador (`launcher.ts`) e intención

```ts
createHeroLauncher(deps: HeroLauncherDeps): HeroLauncher
// HeroLauncherDeps = { manager; sessions: HeroSessionPort; secrets: HeroSecretsSource; roster: () => HeroesRoster; clock }
// HeroSessionPort = { create(id, epoch): Session; get(id): Session | undefined; release(id): void }
// HeroSecretsSource = { get(profileKey): Promise<string | undefined> }   // JSON de HeroSecret {v:1, account, password}
interface HeroLauncher { opener; closer; connectTeam(profileKeys: readonly string[], expectedCharacters?: ReadonlyMap<string, string>): Promise<void>; enableAll(): void; dispose(): void }
// Intención (hecha en T1): { type: "heroesEnable" } → "YHQE1"
```

`connectTeam` busca la fila del gestor de cada `profileKey` (las que no tienen fila o no están
desconectadas se saltan) y llama a `connect` en orden, la primera sin `background` y el resto con
`background: true`, sin esperar a que una entre al mundo; si `expectedCharacters` trae el perfil, lo
pasa como `expectedCharacter` (manda sobre el `characterId` del hueco). Antes de abrir, el lanzador comprueba que
la cuenta del secreto no está ya conectada en otra sesión del gestor (trampa `AlEd`).

### T6: atajos, foco y audio

```ts
routeAudio(route: AudioRoute, snapshot: HeroesSnapshot): boolean   // AudioRoute = { sessionId; bus: "music" | "sfx" | "ambient" }
// apps/web/src/renderer/heroes/: useHeroShortcuts(...), focusWorld(), audioGate(sessionId, bus): boolean
```

`useHeroShortcuts` pasa el `KeyboardEvent` a `matchShortcut` (encaja como `ShortcutKey`) y traduce la
acción con `cycle`, `selectSlot`, `selectLast` o `selectLeader` a `manager.select`. `Alt+H`
(`HEROES_PANEL_SHORTCUT`) lo trata el hook, no `matchShortcut`.

### T7: `HeroesHost`

Usa `createHeroesManager`, `createHeroLauncher`, `deriveHeroEvents`, `selectWorldModel`, `diffWorld`
y `WorldView.showSession`/`apply` (C7). Cumple I3 e I5. Implementa `HeroSessionPort` sobre el
registro de sesiones de `apps/web/src/renderer/session/registry.ts` (que pasa a ser por héroe).

### T8 y T9: panel

Leen `HeroesSnapshot` con `useHeroes()` y cada tarjeta con `useHeroCard(sessionId)` (C8). Estados de
`HeroState` con `HERO_STATE_LABELS`; «Elige servidor», «Elige personaje» e «Introduce la contraseña»
salen de `HeroCard.phase` de una sesión `connecting` enlazada; el error, de `HeroRow.lastError`.
Formularios contra `cleanControls`, `putComposition` y `heroesStore`.

## 6. Constantes públicas

`PRIMARY_SESSION_ID`, `PRIMARY_PROFILE_KEY`, `HERO_SESSION_IDS`, `HERO_PROFILE_KEYS`,
`PROFILE_KEY_RE`, `CHARACTER_ID_RE`, `HEROES_LIMITS` (límites exactos de D §2.3 y §2.7),
`HERO_EVENT_TYPES`, `HERO_NOTICE_TEXTS`, `HERO_STATE_LABELS`, `HEROES_PANEL_SHORTCUT`,
`EMPTY_HEROES_ROSTER`, `DEFAULT_HEROES_PREFERENCES` y `DEFAULT_HEROES_CONTROLS`.

## 7. Desviaciones respecto al texto del sprint

| # | Texto del sprint | Contrato | Motivo |
|---|---|---|---|
| D1 | `HeroRow` sin campo de error | `HeroRow.lastError: string \| null` (código del último `connection-error`, se anula al conectar) | La tarjeta de T8 muestra «Error de conexión: <motivo>» hasta el siguiente intento |
| D2 | `selectHeroCard` sin fase | `HeroCard.phase` | T8 pinta «Elige servidor» y «Elige personaje» desde la fase de la sesión |
| D3 | `GameClient.java:397` para `YHQE1` | `GameClient.java:411` (y `:407-408` para `YHT|`/`YHQ|`, `:2841` para la réplica de diálogos) | El Java ya es 1.8.102 y las líneas se movieron; la referencia de `docs/research` es de la versión anterior |
| D4 | Lista de funciones de `persistence.ts` | Añade `rosterWithSessions` | Regla «al guardar, si la fila tiene personaje, `label` = nombre del personaje» necesita una función con firma |
| D5 | «Adaptador que carga y guarda las cuatro claves» | `heroesStore` maneja tres claves (`heroes.roster`, `heroes.preferences`, `heroes.controls`); las composiciones van dentro de `heroes.roster` | C2 solo tiene esas tres claves de Héroes |
| D6 | `HeroLauncher` con `connectTeam` | Expone también `opener`, `closer`, `enableAll` y `dispose` | Ciclo gestor y lanzador (§2) y el paso 4 de T5 (activar con sesiones ya en el mundo) |
| D7 | `opener(args)` con `{ id, epoch, profileKey, resume, expectedCharacter }` | `expectedCharacter: string \| null` (ya validado contra `CHARACTER_ID_RE`) | El gestor valida; el lanzador no repite la regla |
| D9 | `HeroCloser = (id) => Promise<void>` | `HeroCloser = (id, epoch) => Promise<void>`; el gestor pasa el `epoch` de la conexión que se cierra | Si el `opener` resuelve con un `epoch` caducado, el gestor cierra esa conexión; sin `epoch` el cierre podría alcanzar una conexión más nueva de la misma fila. El lanzador no cierra si ya tiene una conexión más nueva de esa fila |
| D8 | No hay ejemplo real de `YHQE1` en `fixtures/golden/` | Emisor con caso en `emit-cases.ts` y test de intención, sin golden | El oráculo grabó el cliente Flash sin modo Héroes; el e2e de T5 prueba que el servidor lo acepta (`YHT|<uuid>|read`) |

## 8. Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | Cuándo resuelve el `opener` (§4.6): ¿en `world` o también al pararse a esperar al usuario? | Alto para T5, T7 y T8 (decide si «Ver» funciona en una sesión que espera servidor o personaje) | Resuelve en `world` o al esperar al usuario; un error posterior llega como `disconnect` |

## 9. `HeroesHost` (T7): cómo está montado

Ficheros (todos en `apps/web/src/renderer/`): `heroes/controller.ts` (núcleo sin React:
`createHeroesController`), `heroes/HeroesHost.tsx` (contexto, atajos, audio, almacén, hueco del panel
y los hooks de C8), `heroes/testHooks.ts` (`window.__dcHeroes`, solo en modo de pruebas),
`net/countingTransport.ts` (contador de `send` por sesión) y `world/showStats.ts` (medida de
`showSession`). `main.tsx` crea el controlador y envuelve `AppShell` con `HeroesHost`.

### 9.1 La sesión `h1` del shell y `attachPrimary`

- `main.tsx` sigue creando `h1` en `idle` como en el sprint 15 y la registra en el registro de
  sesiones. El controlador **adopta esa misma sesión**: `attachPrimary()` (fila `h1` con `epoch` 1,
  `connecting`, enlazada y activa) y la suscribe con `epoch` 1. No abre nada: el usuario hace el
  login a mano en las pantallas del sprint 15, y los eventos derivados (`character` tras `ASK`,
  `world` con el mapa) ponen la fila en `connected`. Si se cae, `disconnect` la deja en
  `disconnected` (sigue enlazada); un nuevo login a mano en la misma sesión crea un estado nuevo
  (`login` reinicia el estado), así que llega otro `character` y vuelve a `connected`.
- La principal no la conecta el lanzador salvo que alguien llame a `connect("h1")` (panel, T8). Si
  el lanzador o el gestor la liberan (`closer`, `disconnect("h1")` o un `opener` fallido), el
  controlador la sustituye por una `h1` nueva en `idle` **sin enlazar**, para que el shell siga
  teniendo su pantalla de login; volver a enlazarla es `connect("h1")`.
- **Con el modo Héroes apagado** `h1` es la única sesión; no se manda `YHQE1`; los atajos de héroe
  no hacen nada (solo `Alt+H` abre y cierra el panel, desde el que se activa el modo); el registro
  nunca cambia de activa. El DOM gana `data-active-session="h1"` en el shell, `tabindex="-1"` en
  `.world-canvas` (sin contorno al enfocar) y el botón «Héroes» del banner (§9.4), que cambia las
  capturas de `hud.spec` y `fightHud.spec` solo en ese botón.
- **Modo réplica**: no se monta `HeroesHost` (su sesión no es `h1`).
- `YHQE1` (I7) para las sesiones que no abre el lanzador (la principal): el controlador pide
  `heroesEnable` a cada sesión suscrita con personaje si el modo está activo, al activarlo y en cada
  cambio de estado; la intención es idempotente por conexión, así que no se duplica con la del
  lanzador.

### 9.2 Cambio de héroe (I3 e I5)

- Hay un solo `WorldView`: el de `WorldHost` (sprint 12). El host **no llama a `showSession`
  directamente**: cuando cambia `activeId` del gestor, pone esa sesión como activa en el registro
  (`registry.setActive`, una sola vez por cambio; elegir la que ya es activa no hace nada).
  `WorldHost` ve un `sessionId` nuevo en el modelo y llama a `showSession(selectWorldModel(...))`
  exactamente una vez; después solo aplica `diffWorld` de esa sesión. El registro solo notifica los
  cambios de la sesión activa, así que los de las sesiones en segundo plano nunca llegan al mundo
  (las sesiones siguen procesando paquetes y alimentando al gestor).
- Shell y HUD leen la sesión activa del registro (`SessionProvider`), así que pasan solos al nuevo
  `sessionId`. `PhaseRouter` lleva `data-active-session` y monta de nuevo las pantallas previas
  con `key` por sesión (cada héroe tiene su login, servidor o personaje). `GameLayout` no lleva
  `key`: entre dos sesiones en el mundo el canvas no se destruye.
- Si la nueva sesión no está en el mundo, el shell muestra su pantalla previa y `GameLayout` se
  desmonta como hoy al salir del juego; al volver se crea la vista otra vez (la caché de texturas
  de `@dc/assets-runtime` se conserva). Es la única excepción a «el canvas no se destruye».
- Tras el cambio, `focusWorld()` (lo llaman el controlador y `useHeroShortcuts`); `WorldHost`
  registra `.world-canvas` con `registerWorldContainer`. El audio usa `setAudioGateSource(manager)`
  mientras `HeroesHost` está montado; `audioGate` lee el snapshot vigente en cada consulta.
- Medida (e2e `sprint19 switch hero`, mapas en los que estén `Dcuno` y `Dcdos`; dos ejecuciones
  el 22-oct-2026): `showSession` síncrono de 0,6 a 7,6 ms
  y escena lista (`sceneReady`) de 4 a 35 ms; ninguna sesión manda nada durante el cambio
  (contador de `Transport.send` por sesión igual antes y después).

### 9.3 Panel y hooks de C8

- Punto de montaje del panel: `HeroesPanelSlot` va en `hudWindows` de `GameLayout` (junto a
  `FightPanels`), no en `hud-right`: ese hueco está dentro del mundo (1280×650, recortado) y el panel
  es de 440×800 sobre el mundo y el banner, como en la maqueta. Pinta `renderPanel(api)` de
  `HeroesHost` mientras `panelOpen`; sin `HeroesHost` (modo réplica) no pinta nada. `hud-right`
  queda libre.
- `HeroesPanelApi` da `controller` (gestor y lanzador), `controls`, `preferences`, `roster`,
  `storeError`, `secrets` y las acciones `close`, `saveRoster` (valor o función del roster vigente),
  `savePreferences`, `saveControls`, `setEnabled` y `setRecording`. Las tres de guardar validan con
  los `parse*` de T4, aplican al momento (los atajos nuevos valen desde la siguiente pulsación) y
  escriben con `heroesStore`; si el almacén falla, el valor sigue en memoria. Una clave que no se pudo
  cargar (fichero inválido) no se vuelve a escribir en toda la sesión: el fichero se conserva y los
  cambios viven solo en memoria.
- `useHeroesPanel()` da `{ open, setOpen }`, o `null` sin `HeroesHost`. Lo usa el botón «Héroes».
- `useHeroes()` y `useHeroCard(sessionId)` (C8) están en `HeroesHost.tsx`, más `useHeroCards(ids)`
  (la misma derivación para todas las filas: el panel no puede llamar a `useHeroCard` en un bucle).
  Los componentes de `packages/ui/src/heroes/` siguen siendo presentacionales.
- `HeroesHost` carga `heroes.roster`, `heroes.preferences` y `heroes.controls` con `heroesStore`
  (T4) y `settings.heroes.enabled`: el roster va al lanzador (`controller.setRoster`), los atajos y
  preferencias a `useHeroShortcuts`, y el primer error de carga a `storeError`.
- `window.__dcHeroes` (solo `NODE_ENV=test`): `snapshot`, `enable`, `addAccount(cuenta,
  contraseña)` (secreto fijo en memoria, `heroSecrets.setFixed`), `connect(id, background)`,
  `sendCounts` y `showSession`. El e2e lo usa para añadir `dctest2` sin pasar por `safeStorage`.

### 9.4 Panel montado en la app

Ficheros en `apps/web/src/renderer/heroes/`: `HeroesPanelView.tsx` (el panel con sus datos y
callbacks), `heroSecrets.ts` (credenciales), `heroesSettings.ts` (`settings.heroes.enabled`) y
`restoreRows.ts` (filas guardadas). `main.tsx` pasa `renderPanel={(api) => <HeroesPanelView …/>}`,
`store` y `settings` (`window.dc.store`) y `secrets` (`createHeroSecrets(window.dc.secrets)`, cuyo
`source` es también el de `createHeroesController`).

- **Callbacks.** «Activar modo héroes» → `api.setEnabled` (`controller.enable()`, que manda `YHQE1`
  a las sesiones ya en el mundo con `launcher.enableAll`, o `manager.disable()`). `select`,
  `connect`, `disconnect`, `setAutoSwitch` y `setLocked` van tal cual al gestor (un `Error` síncrono
  de precondición se ignora). «Quitar» saca el hueco del roster, olvida su secreto y llama a
  `remove`. Selección y maestro → `api.savePreferences`. Pestaña «Atajos» → `ShortcutsTab` con
  `api.saveControls`. «Equipos guardados» → `CompositionsSection` con `api.saveRoster`.
- **Conectar.** «Conectar el equipo» toma los perfiles guardados del roster cuya fila no existe o
  está desconectada, **sin la principal** (su contraseña va en la pantalla de login), crea las filas
  que falten y llama a `launcher.connectTeam` (escalonado por la cola de C1, la primera en primer
  plano). «Conectar este equipo» de una composición hace lo mismo con sus miembros, cada uno con el
  personaje de la composición como `expectedCharacter` (y activa el modo si estaba apagado).
- **Filas guardadas.** `restoreRows(manager, slots, profileKeys?)` crea sin conectar las filas que
  faltan, cada una en su hueco (`secondary-4` vuelve a `h4` aunque `h3` no esté guardada: rellena
  los huecos anteriores con filas temporales y las quita). Se llama al activar el modo y al
  arrancar si `settings.heroes.enabled` era `true` (el modo se recuerda entre arranques; ni
  `heroes.roster` ni `heroes.preferences` tienen sitio para el booleano, así que va en `settings`
  como `settings.chat` y `settings.fight`; `docs/decisions.md`, 19.5). Nada se conecta solo.
- **Roster al día.** Con el modo activo, cada cambio del gestor pasa por `rosterWithSessions`
  (`label` = nombre del personaje si lo hay) y, tras la primera conexión, guarda en el hueco el
  `characterId` y el `serverId` (`account.selectedServerId`) si no los tenía. Solo escribe si los
  huecos cambian.
- **Cuenta.** `AccountDialog` para añadir (`manager.add`) y para «Editar cuenta» (cuenta leída del
  secreto, nunca la contraseña). Guarda el hueco en `heroes.roster` y el secreto con
  `heroSecrets.save`: con «Recordar», `window.dc.secrets.set`; si responde `unavailable`, la
  contraseña se usa solo en memoria y el diálogo deshabilita «Recordar» desde entonces. Sin
  «Recordar», la contraseña va solo a memoria y para **una conexión** (el lanzador la consume al
  leerla) y se borra la guardada. Contraseña vacía al editar conserva la guardada (y la reescribe
  si cambia la cuenta). El gestor no renombra filas: al editar una fila desconectada se recrea en
  su hueco con la etiqueta nueva. Ninguna contraseña va a `window.dc.store` ni a registros (I1).
- **Botón «Héroes».** Primer botón de `MenuButtons` del banner (prop `heroes: { open, available,
  onToggle }`, `aria-pressed`, tooltip «Tecla Alt+H»); sin `HeroesHost` (modo réplica) sale
  deshabilitado. Con el panel abierto, el panel lo tapa: se cierra con su botón, `Alt+H` o `Esc`.
- **Grabación de atajos.** `ShortcutsTab` avisa con `onRecordingChange` y el host pasa
  `suspended: true` a `useHeroShortcuts`: mientras se graba, el listener de Héroes (que está en
  captura sobre `window` y se instala antes que el de la pestaña) no hace nada, ni `Alt+H`, ni
  `Esc`, ni `Alt+1…8`; la pulsación es solo para la grabación (test `useHeroShortcuts: ignores keys
  while shortcuts tab records`).
- **`Ctrl+clic` en el retrato.** La tarjeta para `pointerdown` y `click` (T8) y además el panel está
  en `hudWindows`, fuera del contenedor del mundo: el clic no llega al canvas. El e2e lo comprueba
  (cambia a `h2` y ninguna sesión manda nada).
- **e2e** (`sprint19 switch hero`): tras los atajos, abre el panel con el botón, ve las dos tarjetas
  (`Dcuno` principal y `Dcdos`), «Ver» pasa a `h1` y `Ctrl+clic` en el retrato a `h2`, ambos sin
  tráfico; `Alt+H` cierra y abre, `Esc` cierra.

### 9.5 Panel Equipo del sprint 20 (T11)

Componentes presentacionales nuevos en `packages/ui/src/heroes/`: `ReadySection` («Listo para
salir», con `PlanDialog` y `usePlanDialog`), `FollowSection` («Navegación y seguimiento», con
`formationPreview`) y `TurnQueueStrip`. `HeroesPanel` gana props opcionales (sin ellas pinta lo
mismo que en el sprint 19): `readySection` y `followSection` (huecos bajo «Conexiones y ajustes»),
`follow` (`WorldFollowSnapshot | null`; con `null` la tarjeta saca la casilla «Sigue» y «Sin
seguimiento») y `onResumeFollow`. `HeroCard` gana `follow` (`HeroCardFollow`: estado de T8,
«Reanudar» con un estado «Suspendido» y casilla «Sigue» sobre `follow.members`).

Montaje en la app:

- `HeroesPanelView` pinta las dos secciones con datos reales de lo que ya existe: maestro
  previsto, botín y preferencias de `follow` (formación, gráficos, reanudar, miembros) se guardan
  con `api.savePreferences`; tras guardar un `follow` distinto llama a `team.follow.invalidate()`.
- `HeroesPanelApi.team: HeroTeamOrchestrators | null` (`{ planner, follow, preparation,
  questSync }`) y `HeroesPanelApi.transfer`. Con el modo apagado valen `null`: «Preparar la
  selección» y «Agrupar en este mapa» salen deshabilitados («El planificador del equipo aún no
  está disponible»), «Reunir a pie» deshabilitado, sin enlace de comandos clásicos ni línea de
  maestro efectivo, las tarjetas con «Sin seguimiento» y «Enviar lo marcado» deshabilitado. Con
  `team`, el panel usa `planner.plan/run/cancel` (con `shouldStop` para «Detener»),
  `follow.gather` (seleccionados conectados menos el maestro efectivo), `follow.resume`,
  `preparation.run(includeDrop)` y `transfer.run`, y lee sus instantáneas con
  `useSyncExternalStore` (`useOptionalSnapshot`, exportado por `HeroesHost.tsx`). Las props `team`
  y `transfer` de `HeroesHost` sustituyen a las del controlador; solo las usan demos y pruebas.

Cableado (orquestador del sprint 20, `controller.ts` y `HeroesHost.tsx`):

- **Ciclo de vida.** El controlador crea `HeroTeamRuntime` (`clients`, `dashboard`, `planner`,
  `follow`, `preparation`, `transfer`, `questSync`) cuando el gestor pasa a `enabled` y lo cierra
  entero (cada `close()` y el de cada `TeamClient`) con `manager.disable()` o `dispose()`. Con el
  modo apagado no existe ningún orquestador ni `TeamClient`, así que no sale ningún `YHT` (test
  `team: mode off creates nothing and sends no YHT`). `controller.team()` y
  `controller.subscribeTeam(cb)` lo exponen; `HeroesHost` lo lee con `useSyncExternalStore`.
- **`TeamClient` por conexión.** Va en la entrada de `track(session, epoch)`: uno nuevo cada vez
  que el lanzador crea la sesión de una fila con otro `epoch` (y al abrir los orquestadores, uno
  por cada conexión seguida); `untrack` lo cierra. `clients.get(id)` devuelve el vigente, así que
  `seq` vuelve a 1 al reconectar (test `team: a new TeamClient per connection epoch`). La
  principal que vuelve a entrar a mano en la misma sesión conserva su `epoch` y su cliente: el
  `seq` sigue subiendo, lo que el servidor acepta (solo exige que crezca por `GameClient`,
  `HeroTeamActions.java:63`).
- **`YHQE1` antes de `YHT`.** En la suscripción de cada sesión, `ensureHeroesEnabled` va ahora
  antes de `manager.receive`, y `enable()` manda `YHQE1` a todas las conexiones antes de crear
  los orquestadores: `createWorldFollow` sincroniza `world-follow` en cuanto ve una fila en el
  mundo y el servidor ignora un `YHT` sin `YHQE1` (`GameClient.java:412`).
- **Foto del equipo.** Tras cada `manager.receive` aceptado, `dashboard.notify(id, ev)` (refresca en
  `world` y `fight-end`); `HeroesHost` llama a `dashboard.setPanelOpen(panelOpen)` en cada cambio
  del panel (refresco cada 10 s mientras está abierto). El planificador invalida al terminar.
- **Preferencias.** `HeroesHost` pasa `heroes.preferences` al controlador
  (`controller.setPreferences`); el planificador y el seguimiento las leen con `prefs()`.
- **Uuid.** `deps.uuid` (por defecto `crypto.randomUUID()`) para los `TeamClient` y los planes.
- **`useHeroTeam()`** (C8, en `HeroesHost.tsx`) devuelve `{ dashboard, plan, follow, transfer }`
  con las instantáneas de los orquestadores vivos, el mismo objeto mientras ninguna cambie, o
  `null` con el modo apagado o sin `HeroesHost`.
- **Mundo.** `useHeroWorldTeam()` da `{ graphics, characterIds }` (`heroes.preferences.follow.
  graphics` y los ids de personaje de las filas conectadas; el conjunto conserva su identidad
  mientras no cambien los ids); `ActiveWorld` lo pasa a `WorldHost` (`heroTeam`) y este a
  `selectWorldModel`, que añade `ownId` (§13.9). Sin modo Héroes, `undefined`.
- **Atajo `leader`.** `useHeroShortcuts` recibe `confirmedMasterId` como getter
  (`follow.leader()?.id ?? null`), leído en cada pulsación (§13.10).
- **Avisos de misión.** `HeroesPanel` gana `teamNotices` (`questSync.snapshot().notices`):
  «Misión sincronizada en N héroes» se mezcla por hora con los avisos del gestor
  (`data-kind="quest-sync"`, color `--c-ok`).
- `HeroesTurnQueueSlot` (en `HeroesHost.tsx`) monta `TurnQueueStrip` en `hudFight` de `GameLayout`,
  centrada arriba del mundo, con datos reales del gestor (`queue`, `servingId`, `locked`); clic en
  un retrato = `manager.select`. Orden: la `queue` y detrás los demás héroes en pelea.

## 10. Héroes II (sprint 20): dónde vive cada pieza

Fuentes: `sprints/sprint-20-heroes-ii.md` («Contexto mínimo»), `docs/CONTRACTS.md` C3, C4 y C8
(«Ampliaciones (sprint 20)») y el Java de `Demonis/02-game/src/feature/heroes/` (1.8.102). Las
reglas de los orquestadores son las de `Demonis/03-retro/heroes/` (`team-actions.cjs`,
`team-preparation.cjs`, `world-follow.cjs`, `inventory-transfer.cjs`, `quest-sync.cjs`),
reescritas en TypeScript propio.

| Pieza | Fichero | Tarea |
|---|---|---|
| Datos de `YHT`/`YHQ` (`HeroTeamReply`, `HeroTeamSnapshot`, `HeroTeamState`, `HERO_TEAM_LIMITS`...) | `packages/game-core/src/state/heroTeam.ts` (reexportado por `heroes/types.ts`) | T1 |
| Tipos de orquestadores, vistas y constantes de texto | `packages/game-core/src/heroes/types.ts` | T1 |
| `selectHeroFightView` | `packages/game-core/src/selectors/heroFight.ts` | T1 (hecho, con test) |
| `ItemInstance`, `ItemEffect`, `ItemRarity` | `packages/protocol/src/items/itemString.ts` (tipos); `parseItemString` y `parseItemList` | T1 tipos, T4 cuerpos |
| `PartyState`, `PartyMember`, `ExchangeState`, `DemonisState.heroTeam` | `packages/game-core/src/state/types.ts` | T1 tipos, T3 y T4 reducers |
| Intenciones `heroTeam*`, `heroQuestReplay`, `teamCommand`, `requestTrade`... | `packages/game-core/src/intents/types.ts` (fuera de `Intent`) | T1 tipos; T3, T4 y T10 cuerpos y alta en `Intent` |
| `createTeamClient`, `createTeamDashboard`, `translateServerMessage` | `heroes/team-client.ts`, `heroes/dashboard.ts`, `heroes/messages.ts` | T1 firma, T3 cuerpo |
| `deriveHeroFightEvents`, `turnAttention` | `heroes/fight-events.ts` | T1 firma, T5 cuerpo |
| `createTeamPlanner` (`planStages` ya hecho) | `heroes/plans.ts` | T1 firma, T6 cuerpo |
| `formationTarget` | `heroes/formation.ts` | T1 firma, T7 cuerpo |
| `createWorldFollow` | `heroes/follow.ts` | T1 firma, T8 cuerpo |
| `createInventoryTransfer` | `heroes/transfer.ts` | T1 firma, T9 cuerpo |
| `createQuestSync`, `createTeamPreparation` | `heroes/quest-sync.ts`, `heroes/preparation.ts` | T1 firma, T10 cuerpo |
| `useHeroTeam()` y cableado de los orquestadores | `apps/web/src/renderer/heroes/` (`controller.ts`, `HeroesHost.tsx`) | T11 |
| `ReadySection`, `FollowSection`, `InventoriesTab`, `TurnQueueStrip` | `packages/ui/src/heroes/` | T11, T12 |

Todo se exporta desde `@dc/game-core`. Hasta que cada tarea entregue su cuerpo, la función lanza
`new Error("not implemented")`.

## 11. Quién llama a quién (sprint 20)

```
             HeroesManager (T2 del 19) ── snapshot: filas, epoch, activeId, cola de turnos
                    ▲ receive(id, epoch, ev)                       │ change
                    │                                              ▼
 Session h1 … hN ──┬── deriveHeroEvents + deriveHeroFightEvents (T5, mismo seq) ──► HeroesHost
  (una por héroe,  │                                                                 │ crea por conexión
   C4; cada una    │                                                                 ▼
   con su socket)  │        ┌──────────────── TeamClientSource ─── TeamClient(hN) (T3: uuid, seq, 400 ms)
                   │        │                                         │ heroTeamRead / heroTeamAction
                   │        ▼                                         ▼ (intenciones de SU sesión, I8)
                   │   TeamDashboard (T3) ◄─ notify(world, fight-end)  Session hN ─► YHT|… ─► servidor
                   │     │ read() por sesión, foto por identidad
                   │     ▼
                   │   TeamPlanner (T6) ── grant por el TeamClient del maestro,
                   │     │                  acción por el TeamClient de cada objetivo
                   │   WorldFollow (T8) ── world-follow por el TeamClient de cada héroe;
                   │     │                  moveTo (GA001) por la Session de cada seguidor
                   │   InventoryTransfer (T9) ── requestTrade/offerItem/toggleReady por la
                   │     │                        Session del que hace cada paso
                   │   QuestSync (T10) ── heroQuestReplay por la Session de cada secundaria
                   │   TeamPreparation (T10) ── teamCommand por la Session activa (el maestro)
                   │     ▼
                   └─► snapshot() de cada uno ──► useHeroTeam() (C8) ──► ReadySection,
                                                  FollowSection, InventoriesTab, TurnQueueStrip
```

- Cada orquestador recibe el gestor (filas, `epoch`, personaje), un `HeroSessionLookup`
  (`get(id)` de las sesiones del host) y, si habla `YHT`, el `TeamClientSource`. Ninguno tiene
  socket propio: todo lo que sale es una intención de la `Session` del héroe al que afecta.
- `HeroesHost` (T11) crea un `TeamClient` por conexión (al crear la `Session` de esa fila y
  `epoch`) y lo cierra con ella; así el `seq` vuelve a 1 al reconectar, como el contador del
  servidor (`HeroTeamActions.java:21`, por `GameClient`).
- Tras `manager.receive`, el host llama a `dashboard.notify(id, ev)`. El planificador llama a
  `dashboard.invalidate()` al terminar un plan.
- `deriveHeroFightEvents(prev, next, seq)` se encadena tras `deriveHeroEvents` en la misma
  suscripción y con el mismo `seq` (I2 sigue valiendo: secuencia estrictamente creciente).

## 12. Invariantes (sprint 20)

- **(I8)** Cada petición sale por el socket del héroe al que afecta, nunca por otro. El `grant`
  sale por el maestro; la acción de cada destinatario, por el suyo; el `GA001` de cada seguidor,
  por el suyo; en la transferencia, cada paso por la sesión que lo hace (invita quien elige el
  usuario, acepta el otro, añade y confirma el donante, confirma el receptor); el `YHQ` de cada
  secundaria, por la suya.
- **(I9)** Nada se repite tras `refused` o `uncertain`. Un `uncertain` (también el de los 10 s
  sin respuesta del `TeamClient`) bloquea a ese héroe para las etapas siguientes; un seguidor
  rechazado queda suspendido hasta «Reanudar»; una transferencia fallida no se reintenta ni se
  invierte la invitación.
- **(I10)** Cada orquestador captura `{sessionId, epoch, characterId}` (`HeroIdentity`) al
  empezar y aborta si cambia en cualquiera de las sesiones implicadas (reconexión, otro
  personaje). La foto del panel guarda su identidad `epoch:characterId` y se descarta si no
  coincide.
- **(I11)** Un único plan y una única transferencia a la vez. Preparar un plan sustituye al
  guardado si no está en marcha; `run` con otro en marcha se rechaza; `InventoryTransfer.run` con
  otra en marcha resuelve `ok: false` sin enviar nada.
- **(I12)** El maestro confirmado sale de `read` (`master` de la foto,
  `HeroTeamProtocol.java:55-58`); el previsto (`heroes.preferences.master`) nunca es autoridad:
  solo decide a quién se pide el `grant` y es el respaldo de `leader()` cuando nadie lo confirma.
- **(I13)** En pelea, cada héroe juega desde su socket (sin `.onewindows`). La vista salta a la
  sesión a la que le toca (`turn-start` con `controllable`) y las intenciones de pelea salen por
  esa sesión; ninguna sesión manda `Gt` ni acciones fuera de su turno.

## 13. Reglas que fija este contrato (sprint 20)

1. **Vista de pelea.** `selectHeroFightView(state)` es `null` fuera de pelea o sin personaje. Es el
   mismo objeto mientras `state.fight` no cambie. `actorId` es `fight.turn?.actorId ?? null`: un
   `GTF` lo deja en `null` sin tocar `turnSerial`, así que T5 detecta `turn-end` cuando `actorId`
   pasa de un id a `null` con el mismo `turnSerial`, o cuando `turnSerial` cambia con un turno
   anterior abierto. `phase: "ended"` llega con `GE`; `null`, con `GV` o el `GDM` siguiente.
2. **`controllable`** (tabla del sprint) usa `ownFighterId` y `controlledId` de la vista; con
   `spectator` siempre es `false`.
3. **Respuesta `YHT` única.** `HeroTeamReply` es la respuesta ya interpretada: la guarda el reducer
   de `heroes.team` en `demonis.heroTeam.replies` (FIFO de 32 por uuid) y la devuelve
   `TeamClient.request`, que la busca por su uuid en el estado de su sesión. Los resultados que el
   cliente resuelve sin servidor llevan `local` (`busy`, `timeout`, `fight`, `invalid`,
   `identity`, `phase`, `closed`), `raw: null` y el mensaje ya en español.
4. **Mensajes.** `message` del servidor va en francés hasta la UI o el planificador, que lo pasan
   por `translateServerMessage`. `PlanResult.message` ya está en español. Los textos locales nunca
   pasan por la tabla.
5. **Intercambio observado por cambio.** `exchange` puede pasar por estados de un solo paquete
   (`result`, `ERE` sin intercambio, que se borran con el paquete siguiente). T9 observa cada
   cambio con `session.subscribe` y usa el sondeo de 200 ms solo para contar los 40 intentos de
   cada etapa. Un intercambio que ya tenía `result` al empezar (de una transferencia o un `ERE`
   anterior, sin paquete después) no es de esta transferencia: T9 lo trata como ausente.
6. **Grupo con solo invitación.** `PIK` donde el personaje es el invitado crea `PartyState` con
   `leaderId: null`, `leaderName: null`, `members` vacío e `invite`.
7. **Transferencia, guids.** `TransferStack.guid` es el número del inventario (hex en `ASK` y
   `OAKO`, ya convertido); `offerItem` lo manda en decimal.
8. **Formación.** `FormationInput.lastStepDir` es la dirección 0 a 7 de `directionBetween` del
   último paso del maestro; T7 saca de ella el vector lógico de `line`. El mapa es el `PathMap` de
   C5 (`selectMapGrid` encaja).
9. **Gráficos del seguimiento** (T8): `WorldModelOptions` gana `heroTeam?: { graphics:
   FollowGraphics; characterIds: ReadonlySet<number> }`; el modelo lo copia y `diffWorld(prev,
   next)` lo lee de `next` sin cambiar de firma. T8: el modelo guarda `WorldModel.heroTeam = { graphics,
   characterIds, ownId }` (`ownId` = personaje de la sesión, para que `performance` no coloque al
   propio) y solo actúa fuera de pelea sobre `actor.moved`: `light` pasa `walk` a `run` con la línea de
   tiempo recalculada; `performance` manda `movement: null` (colocación en la celda final).
10. **Atajo `leader`.** `selectLeader(snapshot, prefs, follow.leader()?.id ?? null)`.

## 14. Firmas por tarea (sprint 20)

### T3: `TeamClient`, `TeamDashboard`, mensajes

```ts
createTeamClient({ session, clock, uuid }): TeamClient
// TeamClient = { sessionId; request(kind: HeroTeamRequestKind, action?: HeroTeamAction, args?: readonly string[]): Promise<HeroTeamReply>; pending(): number; close(): void }
createTeamDashboard({ manager, clients: TeamClientSource, clock }): TeamDashboard
// TeamDashboard = { read(id, force?): Promise<HeroTeamSnapshot | null>; get(id): TeamDashboardEntry | null; relation(id): string;
//                   notify(id, ev: HeroEvent): void; invalidate(): void; setPanelOpen(open): void;
//                   snapshot(): TeamDashboardSnapshot; on("change", cb): () => void; close(): void }
translateServerMessage(fr: string): string        // sin traducción: fr + SERVER_MESSAGE_SUFFIX
// Intenciones (intents/heroes.ts): heroTeamRead{uuid}, heroTeamQuery{uuid, what}, heroTeamQuests{uuid, token, page},
// heroTeamAction{uuid, action, seq, args}; emisores out.heroes.{teamRead, teamQuests, teamSets, teamConsumables, teamAction, questReplay}
```

`request("action", ...)` asigna `seq` (desde 1, por cliente) en el momento del envío, en el orden
de llamada. `request` nunca rechaza.

### T4: grupo, intercambio e inventario

```ts
// protocol: parseItemString(s): ItemInstance; parseItemList(s): ItemInstance[]  (items/itemString.ts)
// state/types.ts: PartyState { leaderId; leaderName; members: ReadonlyMap<number, PartyMember>; invite }
//                 ExchangeState { type; peerId?; phase; requestedBy?; local; distant; ready; result?; lastError }
//                 InventoryState.items: ReadonlyMap<number, ItemInstance>
// intents/exchange.ts: requestTrade{playerId}, acceptTrade, offerItem{guid, quantity}, toggleReady, leaveExchange
```

### T5: eventos de pelea y aviso

```ts
selectHeroFightView(state: SessionState): HeroFightView | null      // hecho en T1
deriveHeroFightEvents(prev: SessionState, next: SessionState, seq: () => number): HeroEvent[]
turnAttention({ notice: "turn-active" | "turn-end" | null, focused, name }): { title: string | null; flash: boolean }
// title: «Te toca: <nombre> · Demonis» o WINDOW_TITLE; null = no tocarlo
```

### T6: planificador

```ts
createTeamPlanner({ manager, clients, dashboard, prefs: () => HeroesPreferences, clock, uuid }): TeamPlanner
// TeamPlanner = { plan(kind, options?): PlanPrepareResult; cancel(token); run(token, { shouldStop? }): Promise<PlanRunResult>;
//                 snapshot(): PlannerSnapshot; on("change", cb); close() }
// PlannerSnapshot = { running; stage: { index, total, action } | null; plan: PlanView | null; last: PlanResult[] }
// PlanView = { token, kind, master: HeroIdentity, expiresAt, stages, entries: PlanEntry[] }
planStages(kind: PlanKind, loot: boolean): readonly PlanAction[]   // hecho en T1
PLAN_STAGE_LABELS: Record<PlanAction, string>
```

La selección (`HeroRef`) se resuelve contra las filas del gestor por `profileKey` y
`character.id`. Los ids del `grant` son los `characterId` de todos los objetivos, separados por coma.

### T7: formaciones

```ts
formationTarget(input: FormationInput): number | null
// FormationInput = { map: PathMap; anchor; formation: FollowFormation; lastStepDir: number | null; start;
//                    reserved: ReadonlySet<number>; occupied: ReadonlySet<number>; exit: boolean; canMoveAllDirections: boolean }
```

### T8: seguimiento a pie

```ts
createWorldFollow({ manager, sessions: HeroSessionLookup, clients, dashboard, prefs, clock }): WorldFollow
// WorldFollow = { leader(): FollowLeader | null; status(id): FollowRowStatus; gather(ids); resume(id); invalidate();
//                 snapshot(): WorldFollowSnapshot; on("change", cb); close() }
// FollowRowStatus = { kind: FollowStatusKind; text; reason: FollowSuspendReason | null }   (FOLLOW_STATUS_TEXTS, FOLLOW_SUSPEND_TEXTS)
// FollowRoute = { map, cell, exit, lastStepDir, at, only: SessionId[] | null }
// FollowLeader = { id, characterId, name, origin: "confirmed" | "planned" | "primary" }
```

### T9: transferencia

```ts
createInventoryTransfer({ manager, sessions, clock }): InventoryTransfer
// InventoryTransfer = { run(req: TransferRequest): Promise<TransferResult>; snapshot(): TransferProgress; on("change", cb); close() }
// TransferRequest = { from, to, items: { guid, quantity }[], inviter: "source" | "target" }
// TransferProgress = { busy, stage: TransferStage | null, done, total, error, diagnostic: TransferDiagnostic | null }
```

### T10: misiones y respaldo

```ts
createQuestSync({ manager, sessions }): QuestSync          // { snapshot(): { notices: QuestSyncNotice[] }; on("change", cb); close() }
createTeamPreparation({ manager, sessions, clock }): TeamPreparation
// TeamPreparation = { run(includeDrop): Promise<PreparationResult>; snapshot(): PreparationSnapshot; on("change", cb); close() }
// Intenciones: heroQuestReplay{characterId, ticket} → YHQ|…; teamCommand{command} (TEAM_COMMANDS) → BM*|<comando>|
```

### T11 y T12: UI

```ts
useHeroTeam(): HeroTeamView     // { dashboard: TeamDashboardSnapshot; plan: PlannerSnapshot; follow: WorldFollowSnapshot; transfer: TransferProgress }
```

Los componentes de `packages/ui/src/heroes/` son presentacionales (C8): reciben las instantáneas y
devuelven acciones por callbacks; el pegamento vive en `apps/web/src/renderer/heroes/`.

## 15. Desviaciones respecto al texto del sprint 20

| # | Texto del sprint | Contrato | Motivo |
|---|---|---|---|
| D10 | «Si el `Clock` no tiene temporizadores, `setTimeout(cb, ms): () => void`» | Se usa el del sprint 03: `setTimeout(fn, ms): TimerHandle` y `clearTimeout(h)`, con `createFakeClock` | Ya tiene temporizadores; cambiar la firma rompería C1, la sesión y los tests |
| D11 | Intenciones `heroTeamRead`, `heroTeamQuery{what: "sets" \| "consumables"}`, `heroTeamAction` | Añade `heroTeamQuests{uuid, token, page}` | El emisor `teamQuests` existe y `request("quests")` necesita una intención para salir por la sesión |
| D12 | Kind `item.weight` (`Ow`) | No se crea: `Ow` ya es `inventory.pods` (sprint 16, `SocketManager.java:305-308`) con su reducer de `pods` | Regla del sprint: no duplicar un `kind` de `PACKET_TABLE` |
| D13 | Añadir `turnSerial` y `controlledId` si faltan | Ya existían (sprint 17) con test (`fight: GTS repeated actor still increments serial`); el reducer no cambia | Nada que ampliar |
| D14 | `HeroTeamReply` en el estado y `Promise<HeroTeamReply>` en `request` | Un solo tipo interpretado (§13.3) con `local` para los resultados sin servidor | Un nombre, dos usos; el planificador no reinterpreta JSON |
| D15 | `snapshot()` del planificador = `{ running, plan, last }` | Añade `stage`; `plan.master` es `HeroIdentity` y `plan` lleva `stages`; `PlanResult.message` ya en español | T11 pinta «Etapa 2 de 5: …» y los resultados traducidos |
| D16 | `TeamDashboard` con `read`, `relation` y `setPanelOpen` | Añade `get`, `notify(id, ev)`, `invalidate`, `snapshot`, `on("change")` y `close`; `relation` recibe el `SessionId` | El host le pasa los eventos `world`/`fight-end`, el planificador lo invalida y `useHeroTeam` necesita la instantánea |
| D17 | Líneas de la 1.8.60 | 1.8.102: secuencia `HeroTeamActions.java:63` (no `:43`), uuid repetido `:61`, `grant` `:84-90`, reglas por acción `:92-133`, `unavailable` `:29-35`, `travel` `:39-54`; enganche de diálogos `GameClient.java:2889, 2877` (no `2837, 2841`); `YHQE1` `:406` | `Demonis/` es 1.8.102; comprobado con grep |
| D18 | `travel`: `refused` en mazmorra; tabla de mensajes | En la 1.8.102 `travel` exige el mismo grupo («Même groupe requis», `:44`), rechaza prisión y eventos (`:46`) y Gladiatrool (`:48`), y la mazmorra ya no es restricción (`:36-38`). Mensajes fuera de la tabla: «Regroupement interdit en prison ou pendant un événement», «Gladiatrool : utilisez le parcours de la partie», «Carte du maître rejointe (sans coût)» (la tabla dice «(règle native .tp, sans coût)»), «Téléportation non confirmée ; vérifier avant toute nouvelle action», «Ensembles natifs relus», «Consommables autorisés relus» y los dos «Quête Héros inchangée : …» (`HeroQuestSync.java:82, 86`) | T3 los traduce (los de misión por prefijo); `prepare` hace `group` antes de `travel`, así que el orden de etapas sigue valiendo |
| D19 | `ERE<c>` → `lastError` | `ExchangeState.lastError`; sin intercambio, `ERE` crea uno en `closing` con `result: "cancelled"` (§13.5) | `ERE` llega también cuando la invitación falla y no hay intercambio |
| D20 | `PartyState` con `leaderId` y `leaderName` | Ambos `number \| null` y `string \| null` | Una invitación sin grupo (§13.6) |
| D21 | `local.items: Map<guid, {qty, rarity}>` sin tipo de rareza | `rarity: number \| null` (decimal tal cual) en los dos lados | El paquete trae la rareza en decimal; la interpretación en tiers es de `ItemInstance` |
| D22 | `demonis.heroTeam` | `DemonisState` pasa de `Record<string, unknown>` a interfaz con `heroTeam` obligatorio (vacío en `createInitialState`) y marcas sueltas | Tipado del campo sin perder `heroesEnabled` ni `prestige` |
| D23 | `turnAttention({ notice, focused, name })` | `notice: "turn-active" \| "turn-end" \| null`; `title: null` = no tocar el título | `turn-end` no es un `HeroNoticeKind` |
| D24 | `createQuestSync({ manager, sessions })` | Sin reloj: la hora del aviso es el `at` del ticket | El reducer ya la guarda |
| D25 | `planStages` dentro de `plan()` | `planStages(kind, loot)` exportada y hecha en T1 | Tabla pura que también lee la UI (barra de etapa) |
| D26 | `ItemInstance` en `game-core` | Tipos en `packages/protocol/src/items/itemString.ts`; `game-core` los reexporta. `InventoryState.tool` sigue `ItemInstance \| null` (el sprint 21 dice `number \| null`) | `parseItemString` está en `protocol`, que no importa `game-core`; `tool` es del sprint 21 |
| D27 | Reducers mínimos en `packages/game-core/src/state/{party,exchange,inventory}.ts` | Están en `packages/game-core/src/reducers/{party,exchange,inventory}.ts`; los tipos, en `state/types.ts` | Es la carpeta de los reducers de la sesión (`account`, `map`, `hud`...); `state/` solo tiene tipos, estado inicial y selectores |

## 16. Preguntas abiertas (sprint 20)

Ninguna nueva de impacto alto. Las del sprint siguen con su opción provisional; la 1 (turno de una
invocación controlada) queda resuelta en el tipo: `controllable` cuenta `controlledId`.
