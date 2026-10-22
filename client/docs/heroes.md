# Contrato del modo Héroes (sprint 19)

Arquitectura del modo Héroes: quién llama a quién, invariantes I1 a I7, firmas que implementa cada
tarea del sprint 19 (T2 a T9) y desviaciones respecto al texto del sprint. Lo escribe T1 (OPUS); lo
leen T2 a T9 y los sprints 20 a 22.

Fuentes: `sprints/sprint-19-heroes-i.md` («Contexto mínimo»), `docs/CONTRACTS.md` C1, C2, C4, C7 y
C8, y D §2.1 a §2.8 (`docs/research/02-funciones-demonis.md`). Las reglas de `HeroesManager` son las
de `Demonis/03-retro/heroes/session-manager.cjs` (`HeroesSessions`), reescritas en TypeScript propio:
el adaptador Flash desaparece y lo sustituyen un `opener` y un `closer` inyectados.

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
| `safeStorage` (`dc:secrets:*`) | `apps/desktop/src/main/secrets.ts` | ya existe (sprint 03); T5 solo comprueba |
| `useHeroShortcuts`, `focusWorld`, `audioGate` | `apps/desktop/src/renderer/heroes/` | T6 |
| `HeroesHost` | `apps/desktop/src/renderer/heroes/HeroesHost.tsx` | T7 |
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
(`selectors/hud.ts`): el lang es el de la app (`apps/desktop/src/renderer/session/lang.ts`) y `now`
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
// apps/desktop/src/renderer/heroes/: useHeroShortcuts(...), focusWorld(), audioGate(sessionId, bus): boolean
```

`useHeroShortcuts` pasa el `KeyboardEvent` a `matchShortcut` (encaja como `ShortcutKey`) y traduce la
acción con `cycle`, `selectSlot`, `selectLast` o `selectLeader` a `manager.select`. `Alt+H`
(`HEROES_PANEL_SHORTCUT`) lo trata el hook, no `matchShortcut`.

### T7: `HeroesHost`

Usa `createHeroesManager`, `createHeroLauncher`, `deriveHeroEvents`, `selectWorldModel`, `diffWorld`
y `WorldView.showSession`/`apply` (C7). Cumple I3 e I5. Implementa `HeroSessionPort` sobre el
registro de sesiones de `apps/desktop/src/renderer/session/registry.ts` (que pasa a ser por héroe).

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
| D3 | `GameClient.java:392` para `YHQE1` | `GameClient.java:406` (y `:407-408` para `YHT|`/`YHQ|`, `:2841` para la réplica de diálogos) | El Java ya es 1.8.102 y las líneas se movieron; la referencia de `docs/research` es de la versión anterior |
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

Ficheros (todos en `apps/desktop/src/renderer/`): `heroes/controller.ts` (núcleo sin React:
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

Ficheros en `apps/desktop/src/renderer/heroes/`: `HeroesPanelView.tsx` (el panel con sus datos y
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
