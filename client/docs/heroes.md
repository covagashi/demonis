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
interface HeroLauncher { opener; closer; connectTeam(profileKeys: readonly string[]): Promise<void>; enableAll(): void; dispose(): void }
// Intención (hecha en T1): { type: "heroesEnable" } → "YHQE1"
```

`connectTeam` busca la fila del gestor de cada `profileKey` (las que no tienen fila o no están
desconectadas se saltan) y llama a `connect` en orden, la primera sin `background` y el resto con
`background: true`, sin esperar a que una entre al mundo. Antes de abrir, el lanzador comprueba que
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
