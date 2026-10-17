PARCIAL

# Informe sprint 04: login, selección de personaje y entrada al mundo (T1 a T4)

Ejecutor: `s04_impl` (rama `carril-a`). Estado PARCIAL por lo que necesita Demonis real o las
capturas del sprint 01 (`fixtures/golden/` vacío, cuentas `dctest1`..`dctest8` sin crear en la BD):
el e2e de 5 tests, `pnpm bot setup`/`enter`/`reset` en vivo, el escenario grabado y los tests que
leen goldens. Todo lo demás está terminado y en verde, con la misma lógica cubierta por tests
normales (datos sintéticos, un Demonis falso sin red y otro por TCP real en 127.0.0.1). No se
cambió ninguna firma ni tipo congelado de los sprints 02 y 03.

## Qué se hizo

| Tarea | Resultado |
|---|---|
| T1 estado y reducers | `state/{types,initial}.ts` (tipos de la ampliación de C4, `createInitialState`, `createAccountState`), `reduce.ts` y `reducers/{account,character,map}.ts` (reducer de cuenta, de personaje y de mapa), `session/link.ts` (`reduceLink`), `lang/types.ts` (`LangData`, `EMPTY_LANG`) |
| T2 respuestas, intenciones y runtime | `out.login.nickname` en `@dc/protocol`; `session/autoReplies.ts` (`Effect`, `autoReplies`); `intents/{types,index,login,account,basic}.ts`; `session/createSession.ts` (`createSession`, `Session`, `dispose`) |
| T3 bot | `session.ts` (`createBotSession`, `BotSession`), `flows/{enterWorld,admin,resetCharacter,setup,docker}.ts`, `cliCommon.ts` y `cliWorld.ts` (comandos `enter`, `admin`, `reset`, `setup`), `README.md`, `BotHarness.clock` |
| T4 e2e y escenario | `e2e/global-setup.ts` (registrado como `globalSetup` del proyecto `e2e`), `e2e/sprint04-enter.e2e.ts` (5 tests), `test/scenarios/{enterRecords,bot-enter.test,bot-enter.golden.test}.ts` |

Ficheros para el sprint 11: reducer de mapa en `packages/game-core/src/reducers/map.ts` (conserva
`keyHex` y `loaded`), respuesta `GDM -> GI` en `packages/game-core/src/session/autoReplies.ts`
(caso `map.data`, donde el sprint 11 antepone `GD`).

## Test primero: salida en rojo antes de implementar

El sprint marca «Test primero: no» en las cuatro tareas; por indicación de la tarea se hizo igual
con la máquina de fases y las reglas locales de las intenciones. Los tests de `reduce`,
`reduceLink`, `autoReplies` y las intenciones se escribieron contra stubs que devolvían el mismo
estado, `[]` y `{ ok: false, reason: "phase" }`:

```
$ pnpm vitest run --project game-core test/reduce test/intents test/session
 Test Files  6 failed (6)
      Tests  52 failed | 9 passed (61)
   (fallos agrupados)
   7x AssertionError: expected { ok: false, reason: 'phase' } to deeply equal { ok: true }
   5x AssertionError: expected 'login' to be 'serverPick'
   3x AssertionError: expected 'login' to be 'world'
   3x AssertionError: expected 'login' to be 'entering'
   1x AssertionError: expected [] to deeply equal [ { type: 'send', line: 'Ax' } ]     (autoReplies: AlK sends Ax)
   1x AssertionError: expected 'idle' to be 'closed'                                     (reduceLink)
   ...
```

Los 9 que pasaban con los stubs son los de «devuelve el mismo objeto» y «rechazado por fase».
Tras implementar: `Tests 61 passed (61)` (con los dos ajustes de fixture de test que se citan
en «Desviaciones», punto 9).

## Comandos y salidas

```
$ pnpm check                                   # exit 0
Checked 274 files in 156ms. No fixes applied.
✔ no dependency violations found (268 modules, 768 dependencies cruised)
 Test Files  74 passed (74)
      Tests  430 passed (430)

$ pnpm vitest run --project game-core          # 13 ficheros, 106 tests
$ pnpm vitest run --project bot                # 15 ficheros, 90 tests
$ pnpm vitest run --project protocol           # 17 ficheros, 123 tests (incluye `emits nickname raw`)

$ pnpm test:golden                             # falla por falta de capturas (PENDIENTE-USUARIO / SERVIDOR)
 Test Files  5 failed (5)
      Tests  10 failed (10)

$ pnpm test:e2e -- sprint04                    # sin Demonis
Error: Demonis no responde: cd ../Demonis && docker compose -p demonis up -d (sin respuesta: login 127.0.0.1:1135, game 127.0.0.1:15555)
```

Comprobaciones adicionales:

- Con dos listeners de 127.0.0.1 que cortan al conectar en los puertos 1135 y 15555, el
  `globalSetup` deja pasar y los 5 e2e arrancan y fallan con `sesión cerrada (... login:remote)`,
  como se espera sin servidor; `pnpm check` no ejecuta el `globalSetup` (excluye `**/e2e/**`).
- `pnpm bot enter --account dctest1` sin servidor: `error: enterWorld: sesión cerrada (lastError=null, enlace=login:error, ECONNREFUSED)`, código 2.
  `pnpm bot setup --restart-game never` sin Docker: `error: db-apply falló (código 1)`, código 2.
- No se arrancó Docker ni ningún servidor. Ningún test abre conexiones fuera de 127.0.0.1 ni
  deja sockets abiertos (los de TCP real usan puertos efímeros y `afterEach` los cierra).

### Tests por checks nombrados

| Check del sprint | Estado |
|---|---|
| 14 de reducer (T1) | los 14 con datos sintéticos en `test/reduce/{reduce,link}.test.ts` (12 de `reduce` y 2 de `reduceLink`; los cuatro «golden» con la misma lógica sobre `LOGIN_OK`, `TICKET_AND_LIST`, `SELECT_AND_ENTER`) más 12 extra; los 4 sobre las capturas reales en `reduce.golden.test.ts` (PENDIENTE-USUARIO) |
| `emits nickname raw` | `packages/protocol/test/packets/login.test.ts`, verde |
| 11 de `autoReplies` | `test/session/autoReplies.test.ts`, verdes (con los nombres del sprint) más 1 extra |
| 9 de intenciones | `test/intents/{login,account,basic}.test.ts`, verdes (con los nombres del sprint) más 14 extra |
| 6 de runtime | `test/session/createSession.test.ts`, verdes (con los nombres del sprint) más 6 extra (cierre inesperado, `open` rechazado, `ATK1`, intenciones de selección, réplica sintética hasta el mundo) |
| 6 unitarios del bot | `enterWorld.test.ts` (`enterWorld retries once after AlEd`, `enterWorld fails with characterNotFound`), `admin.test.ts` (`admin resolves on the expected text`, `admin rejects with collected texts on timeout`), `resetCharacter.test.ts` (los dos de `resetCharacter`), verdes; el proyecto `bot` pasa de 28 a 90 tests (sesión del bot, `setup`, Docker, CLI, `globalSetup` y el Demonis falso) |
| 5 e2e | escritos en `tools/bot/e2e/sprint04-enter.e2e.ts` (PENDIENTE-SERVIDOR); la lógica la cubren 4 tests por TCP real en `fakeDemonis.test.ts` (entrada con las 13 líneas en orden y un `GI` por `GDM`, dos cuentas con cola antiflood y ticket propio, `AlEf` y cierre inesperado del game) y los tests de `resetCharacter`/`enterWorld` con el Demonis falso |
| 2 de escenario | `scenario bot-enter-dctest1 ...` en `bot-enter.golden.test.ts` (PENDIENTE-SERVIDOR); versión con datos sintéticos en `bot-enter.test.ts` (verde, con snapshot) |

## Desviaciones y decisiones

1. **`docs/CONTRACTS.md` sin modificar.** El sprint pide añadir los bloques «Ampliaciones (sprint 04)»
   en C3 y C4, pero la tarea marca el documento como protegido. Texto exacto en
   «Propuestas de texto».
2. **Tests con capturas, en ficheros `*.golden.test.ts`.** Los tests del sprint que leen
   `fixtures/golden/` o `fixtures/scenarios/bot-enter-dctest1.jsonl` van en
   `reduce.golden.test.ts` y `bot-enter.golden.test.ts` (proyecto `transport-golden`, `pnpm test:golden`,
   excluidos de `pnpm check`, como en los sprints 02 y 03) y fallan con un mensaje claro mientras
   no existan los ficheros. Sin `.skip`. Los mismos comportamientos van en tests normales con datos sintéticos.
3. **Contraseña del escenario: `xxx`, no `x`.** El sprint pide `password: "x"` en el test del
   escenario, pero la intención `login` exige de 3 a 32 caracteres (otro check del sprint,
   `login: rejects a two-char password locally`): con `x` la intención se rechazaría.
4. **`Intent` y sus tipos en `intents/types.ts`** (reexportados desde `intents/index.ts`) para
   evitar un ciclo de importación entre `index.ts` y las intenciones que usan `refuse`.
5. **`BotHarness.clock`.** Campo nuevo (aditivo) para que `enterWorld` espere los 2000 ms del
   reintento y los plazos usen el reloj del arnés, como pide el sprint. `createBotSession`
   admite además un tercer argumento opcional `{ loginEndpoint }` (para `--login`/`DC_LOGIN`).
6. **Atribución de estados del transporte a un rol (runtime).** El enlace del `login` y el del
   `game` comparten `sessionId`; el `closed` síncrono del login (por `closeLink` tras `AYK`) se
   procesa después de ejecutar `openGame`. Para que no se le atribuya al rol `game` (lo que
   cerraría la sesión) el runtime atribuye cada estado al recibirlo (cola de `open` pendientes
   más el rol del enlace en curso), no al procesarlo. Test: `session: processes the synchronous closed of its own close in order`.
7. **`open` rechazado sin estados.** Los rechazos `invalid`, `busy`, `limit` y `forbidden` no
   emiten estados (S2); el runtime simula `error` y `closed(error)` para que la sesión no se
   quede en `connecting`. Los rechazos `refused`, `timeout` y `closed` ya traen sus estados.
8. **`waitForPhase`/`waitForState` rechazan antes del plazo** si la sesión pasa a `closed` sin
   cumplir la condición (el sprint solo dice «al vencer»); evita esperar 15 s tras un `AlEf`.
9. **Ajustes de los propios tests tras verlos en rojo.** Dos tests construían mal su estado de
   partida (el enlace de `disconnect` y el estado `serverPick` antes de `AYK`); se corrigió el
   fixture del test, no la expectativa de la regla.
10. **`docs/versions.md` sin cambios**: ninguna dependencia nueva.
11. **`ENERGIE` sin respuesta** tarda 1500 ms en aceptarse (plazo propio); el resto de pasos usa 3000 ms.
12. **`bot setup` imprime `MJ PENDIENTE: reinicia demonis-game` por stdout.** El sprint dice «imprime»; sale con código 1.
13. **`bot enter --record` sobrescribe** el fichero (parte de uno vacío), a diferencia de
    `bot login --record`, que añade; un escenario se graba entero.
14. **`RecordingTransport` no se da de baja del transporte interior al cerrar el arnés**: dos
    arnés sobre el mismo transporte graban ambos. No afecta al uso real (un `NodeTcpTransport`
    por arnés); solo importa si un test comparte transporte (ocurrió en un test, ya corregido).

## Pendientes por tipo

**PENDIENTE-SERVIDOR** (Demonis en docker, cuentas `dctest1`..`dctest8`, MJ activo en el game):

```bash
cd ../Demonis && docker compose -p demonis ps           # login, game y mariadb Up
pnpm bot setup                                          # tabla de 8 cuentas y OK setup (dos veces seguidas; la segunda no crea nada)
pnpm test:e2e -- sprint04                               # 5 passed (sprint04-enter.e2e.ts)
pnpm bot enter --account dctest1                        # OK enter dctest1 character=Dcuno(<id>) map=<mapa> phase=world
pnpm bot enter --account dctest2                        # OK enter dctest2 character=Dcdos(<id>) map=<mapa> phase=world
pnpm bot reset --name Dcdos                             # OK reset Dcdos
pnpm bot enter --account dctest1 --record fixtures/scenarios/bot-enter-dctest1.jsonl
pnpm --filter @dc/oracle-proxy start lint fixtures/scenarios   # OK <n> ficheros, <m> registros
pnpm vitest run --project transport-golden bot-enter    # bot-enter.golden.test.ts: 2 passed (crea el snapshot en la primera ejecución)
```

Puntos a vigilar en la primera ejecución real: el `AlEd` del test 5 (si el servidor se comporta
distinto, el test no se ajusta: se anota en `docs/server-issues.md` y la tarea queda `BLOQUEADO`);
la tolerancia de 745 ms entre `connecting`; que `ENERGIE`, `LIFE` y `RES` contesten con los
textos de `CommandAdmin.java` (las expresiones están en `resetCharacter.ts`); que `WHO` responda
para `Dcuno` (si no, `setup` reinicia el game).

**PENDIENTE-USUARIO** (capturas del sprint 01):

```bash
pnpm test:golden                                        # reduce.golden.test.ts (4) con login/ok, login/bad-password,
                                                        # account/ticket-and-list y char/select-and-enter
```

Los 4 tests asumen que `login/ok.jsonl` es un login correcto completo (hasta `AxK`) y que
`account/ticket-and-list.jsonl` y `char/select-and-enter.jsonl` continúan de ahí; ajustar al
ver las capturas reales.

**PENDIENTE-UI:** ninguno (nada visual en este sprint).

## Propuestas de texto para documentos protegidos (no modificados)

### `docs/CONTRACTS.md`, C3, al final de «Ampliaciones (sprint 02)»

```markdown
### Ampliaciones (sprint 04)

Añaden, no cambian:

- `out.login.nickname(nickname: string): string` devuelve el apodo en bruto, sin prefijo
  (`01-login/.../login/packet/ChooseNickName.java:10-45`; AS2 `Account.as:71-74`). Lanza
  `RangeError` si está vacío o contiene `|`, `\n`, `\r` o `\0`.
```

### `docs/CONTRACTS.md`, C4, al final de «Ampliaciones (sprint 03)»

````markdown
### Ampliaciones (sprint 04)

Añaden, no cambian. Código en `packages/game-core/src/{state,reducers,session,intents,lang}`.

```ts
// state/types.ts
export interface ServerEntry { id: number; state: number; completion: number; canLog: boolean }
export type CharacterSummary = PacketOf<"char.list">["characters"][number];
export interface LoginErrorInfo { code: string; version?: string; ban?: { days: number; hours: number; minutes: number } }
export interface AccountState {
  name: string; language: "es" | "fr" | "en"; nickname: string | null; community: number | null;
  isGm: boolean; secretQuestion: string | null; queuePosition: number | null; needsNickname: boolean;
  servers: readonly ServerEntry[]; serverCharacters: readonly { id: number; characters: number }[];
  subscriptionMs: number | null; selectedServerId: number | null;
  gameEndpoint: { host: string; port: number } | null; ticket: string | null;
  characters: readonly CharacterSummary[] | null;
  autoSelect: { serverId: number | null; characterId: number | null };
  lastError: LoginErrorInfo | null; serverError: { code: string; servers: readonly number[] } | null;
  lastCreateError: string | null; lastDeleteError: boolean; lastSelectError: boolean;
}
export interface CharacterState { id: number; name: string; level: number; classId: number; sex: number; gfx: number; colors: readonly [number, number, number]; itemsWire: readonly ItemWire[] }
export interface MapState { id: number; date: string; keyHex: string; loaded: boolean }  // el sprint 11 lo amplía y conserva keyHex y loaded
export interface LinkState { role: "login" | "game" | null; status: LinkStatus | "idle"; detail: string | null }
export interface LinkEvent { role: "login" | "game"; status: LinkStatus; detail?: string; expected: boolean }
export function reduceLink(state: SessionState, ev: LinkEvent, now: number): SessionState;   // pura
// SessionState gana `link: LinkState`; Session gana `dispose(): void`;
// createSession({ id, transport, lang, clock, loginEndpoint? }), loginEndpoint por defecto 127.0.0.1:1135.
export type IntentFailure = "phase" | "invalid" | "notFound" | "dead" | "limit" | "notGm" | "unavailable";
// IntentResult = { ok: true } | { ok: false; reason: IntentFailure }
```

Máquina de fases (`idle` -> `login` -> `queue` -> `serverPick` -> `charPick` -> `entering` -> `world`, y
`closed`), respuestas automáticas (`autoReplies(prev, next, packet): Effect[]`) e intenciones del
sprint: ver `sprints/sprint-04-login-entrada.md`. Los campos de `SessionState` que aún no rellena nadie
llevan un tipo provisional con el comentario `// lo detalla el sprint N` (`actors`, `fight`, `stats`,
`inventory`, `spells`, `party`, `chat`, `exchange`, `dialog`, `demonis`, `pending`).
````

### `docs/TESTING.md`

En «Servidor de pruebas», tras la línea de las cuentas: «Personajes: `dctest1` `Dcuno` (MJ),
`dctest2` `Dcdos`, `dctest3` `Dctres`, `dctest4` `Dccuatro`, `dctest5` `Dccinco`, `dctest6` `Dcseis`,
`dctest7` `Dcsiete`, `dctest8` `Dcocho` (`pnpm bot setup` los crea; pregunta abierta 4 del sprint 04).»
En la tabla de niveles, la fila «Escenario»: «Los que leen un fichero real van en `*.golden.test.ts`
(`pnpm test:golden`) y `pnpm check` los excluye mientras falte la captura.»

### `docs/decisions.md`

En «Impacto bajo», fila del sprint 04, añadir tras la 4: «5 | `login` exige contraseña de 3 a 32
caracteres: el escenario reproducido usa `xxx` (el sprint decía `x`) | Se aplica» y «6 | `Intent`
vive en `intents/types.ts` y se reexporta desde `intents/index.ts` | Se aplica».

### `sprints/sprint-04-login-entrada.md`

- T4 paso 4 y checks: el test de escenario real vive en
  `packages/game-core/test/scenarios/bot-enter.golden.test.ts` (proyecto `transport-golden`) y
  `bot-enter.test.ts` lleva la versión sintética; los 4 tests «golden» de T1 con capturas viven en
  `reduce.golden.test.ts`. Cambiar `password: "x"` por `password: "xxx"`.
- T3 paso 3 (`admin`): documentar que sin `expect` y con respuesta sigue resolviendo `quietMs`
  después del último `BAT`; con `expect` y sin respuesta rechaza con `AdminTimeoutError` (`texts: []`).

## Dudas abiertas

1. `setup` vuelve a comprobar el MJ una sola vez tras el reinicio; si `Dcuno` se acaba de crear
   y el UPDATE de `groupe` no se ha aplicado antes del reinicio, el segundo `SQL` del paso 3 lo
   cubre, pero está sin verificar contra el contenedor real.
2. `enterWorld` no intenta entrar por `ASK` directo de una pelea pendiente más allá de lo que
   hace el reducer (`serverPick -> entering`); no hay test contra un servidor real.
3. El detalle del código del sistema (`ECONNREFUSED`) se pierde en `LinkState` (`closed(error)`
   sustituye a `error(código)`); el bot lo recupera del log. Si la UI del sprint 15 lo quiere,
   hay que conservarlo en `LinkState` (ampliación aditiva).

## Revisión final (OPUS)

Revisor: `s04_final` (Opus 5.5), rama `carril-a`, sobre `816913d`. Alcance: T1 (estado, reducers,
máquina de fases, `reduceLink`) y T2 (respuestas automáticas, intenciones, runtime), contrastados
con `01-login` y `02-game` de Demonis. Una ronda de corrección.

**Veredicto: T1 y T2 aceptadas tras corregir 3 hallazgos obligatorios, todos en el runtime
(`session/createSession.ts`).** La máquina de fases y `autoReplies` siguen la tabla del sprint y
el Java; los reducers son puros y los tests prueban de verdad (estados congelados, rojo
documentado, réplica sintética). El estado del sprint sigue PARCIAL por lo que necesita Demonis
real y las capturas (sin cambios respecto a lo de arriba).

### Contraste con el Java (sin hallazgos)

- Login: `HC` -> versión, credenciales y `Af` en un solo paso es correcto: `PacketHandler.java:36-118`
  consume versión, cuenta, contraseña y después `Af` en `SERVER` (`AccountQueue.verify`). La ráfaga
  `Af0|...`, `Ad`, `Ac`, `AH`, `AlK`, `AQ` sale de `AccountQueue.java:130-137`; `AlEr` deja el
  login en `WAIT_NICKNAME` (`:120-124`) y `ChooseNickName.java:41-44` repite la ráfaga, que el
  reducer cubre (`AlK` limpia `needsNickname`).
- Errores que cierran (`AlEf`, `AlEb`, `AlEk`, `AlEd`, `AlEv`, `AXEr` con id ilegible) van seguidos
  de `kick()` (`AccountQueue.java:46-49,72-73,93-99`; `Version.java:16-17`;
  `ServerSelected.java:32-33,61-67`): fase `closed` por cierre remoto con `lastError`, bien.
  `AXEr` (servidor inexistente), `AXEd` y `AXEf` no cierran (`ServerSelected.java:39-53`):
  `serverPick` con `serverError`, bien; la autoselección no se repite (`autoSelect.serverId` ya es
  `null`), sin bucle.
- `AYK` no cierra el login (`ServerSelected.java:77-82`); el game contesta `AT` con `ATK0` o
  `ATE` + `kick()` (`GameClient.java:2132-2168`); `AL` en pelea entra directo por `OnJoinGame`
  (`GameClient.java:2090-2102`); `GC1` lleva a `Player.sendGameCreate` (`Player.java:2581-2612`);
  un `GI` por `GDM` por el filtro de 800 ms (`GameClient.java:6340-6366`); `rpong` lo ignora el
  servidor (`GameClient.java:186-188`). Sin respuestas duplicadas ni bucles en `autoReplies`; la
  única conexión nueva (`openGame`) pasa por `transport.open`, es decir, por la cola antiflood.
- Varias sesiones: nada de estado de módulo mutable; cada sesión filtra por `sessionId`
  (`session: ignores lines of other sessions`). Ningún test depende del orden entre sesiones.

### Hallazgos

| # | Tipo | Dónde (en `816913d`) | Evidencia | Corrección |
|---|---|---|---|---|
| 1 | OBLIGATORIO | `createSession.ts:103-108,173-176` | Los cierres que pide la propia sesión y no son el traspaso (`ATK1` cifrado, `HC` sin credenciales, fallo al cifrar, ticket no numérico) se marcaban `expected` y la fase no cambiaba: la sesión quedaba en `serverPick` o `login` **sin enlace**, aceptando intenciones (`selectServer` devolvía `ok` y el `AX` se perdía). El propio test lo fijaba (`phase` `serverPick` tras `ATK1`). El lanzador de Héroes y la UI no tendrían señal de fallo hasta un plazo. | `expected` solo para el `closed` del login con `gameEndpoint !== null`; cualquier otro cierre deja `closed` con `lastError`. Se quita `expectedClose`. Tests `session: an encrypted ticket closes the game link and ends the session` (también comprueba que `selectServer` se rechaza con `phase`) y `session: credentials are wiped after HC` (fase `closed`). |
| 2 | OBLIGATORIO | `createSession.ts:265-266,279-303` (punto 6 de «Desviaciones», atribución al recibir) | La atribución por rol es correcta solo si `close` emite `closed` de forma síncrona (S8 de `NodeTcpTransport`). En `ElectronTransport`, `close` va por IPC (`apps/desktop/src/renderer/net/electronTransport.ts:87-90`) y el `closed` llega después. Entonces: (a) con `disconnect` + `login` antes de que llegue el `closed` viejo, la intención `login` vaciaba `pendingOpens` y `linkRole`, el `closed` viejo consumía la entrada del enlace nuevo y cerraba la sesión nueva (fase `closed` con su enlace vivo); (b) las líneas que el login ya había mandado antes del `closed` se procesaban: un segundo `AYK` (doble `AX`) volvía a cerrar y a abrir el game. Los tests solo usaban un transporte falso síncrono. | Cada enlace es un `LinkRef { role, epoch, closing }` atribuido al recibir. `epoch` sube con cada intención `login` y todo lo de un intento anterior se descarta (también en el `catch` de los rechazos silenciosos); `closeLink` marca el enlace como `closing` y sus líneas se descartan. Transporte falso con `deferStatuses` (estados por lotes, como el IPC). Tests `session: with an IPC close, a quick relogin is not closed by the old link` y `session: with an IPC close, lines of the login link after AYK are ignored`. |
| 3 | OBLIGATORIO | `createSession.ts:328-339` | `dispose()` solo cerraba si `state.link` no estaba `closed`. Durante el traspaso, con el game aún en la cola antiflood (con 8 héroes, hasta 5,25 s), `state.link` es `login:closed` y no se llamaba a `close`: el game se abría después sin nadie escuchando y el servidor veía la cuenta conectada (el siguiente login recibe `AlEd`). | `dispose()` y `closeLink` cierran si hay un enlace vivo o en cola (`current` o `pendingOpens`); `close` sin enlace no hace nada (S8). Transporte falso con `holdOpens`. Test `session: dispose during the handoff closes the game link still in the antiflood queue`. |
| 4 | OPCIONAL | `autoReplies.ts:46-63,95-101` | `login.ok`, `login.gameServer`, `char.selected` y `map.data` contestan sin mirar si el reducer aceptó el paquete (un `ASK` en fase `login` mandaría `GC1`; un `AYK` fuera de `serverPick` cerraría el login sin `gameEndpoint` y acabaría en `closed`). Con el orden real del servidor no ocurre, y el hallazgo 2 ya descarta las líneas de enlaces cerrados. | Sin cambio. |
| 5 | OPCIONAL | `intents/login.ts` (`selectServer`, `submitNickname`) | Un doble clic manda dos `AX` (ahora inocuo por el hallazgo 2) o dos apodos: el segundo llega al login en estado `SERVER` y `PacketHandler.java:114-116` expulsa. | Para el sprint 15: rechazar `selectServer` con `selectedServerId !== null` y `submitNickname` hasta la respuesta. |
| 6 | OPCIONAL | Java, sin cambio en el cliente | `ChooseNickName.java:29-34` manda `AlEs` por carácter prohibido pero no sale del método y acepta el apodo; `OnJoinGame` puede salir sin enviar nada (`Player.java:2374,2383`) y una acción de fin de pelea sin entrada no manda ni `GDM` ni `GDK` (`GameMap.java:793-795`): la sesión se quedaría en `entering`. Sin captura que lo pruebe, no se anota en `docs/server-issues.md`. | El lanzador del sprint 19 necesita un plazo por fase. |
| 7 | OPCIONAL | `createSession.ts` (código nuevo) | `pendingOpens` es FIFO: si un transporte emitiera `connecting` dentro de `open` y en el mismo tick se hiciera `disconnect` + `login` tras un rechazo silencioso (`busy`) cuyo `catch` aún no corrió, el `connecting` nuevo consumiría la entrada vieja. Ningún transporte real lo produce. | Sin cambio. |
| 8 | OPCIONAL (estilo) | `createSession.ts`, `runEffects` | Tras un `closeLink` terminal (sin credenciales) se sigue ejecutando `send("Af")`; el transporte lo descarta (S6). | Sin cambio. |

### Salida en rojo antes de corregir (hallazgos 1 a 3)

```
$ pnpm vitest run --project game-core test/session/createSession.test.ts
 × session: credentials are wiped after HC                                   expected 'login' to be 'closed'
 × session: an encrypted ticket closes the game link and ends the session    expected 'serverPick' to be 'closed'
 × session: with an IPC close, a quick relogin is not closed by the old link expected 'closed' to be 'login'
 × session: with an IPC close, lines of the login link after AYK are ignored expected [ 'h1', 'h1' ] to deeply equal [ 'h1' ]
 × session: dispose during the handoff closes the game link still in the antiflood queue
                                                                             expected [ 'h1' ] to deeply equal [ 'h1', 'h1' ]
      Tests  5 failed | 10 passed (15)
```

Tras corregir:

```
$ pnpm vitest run --project game-core      # Tests 109 passed (109)
$ pnpm vitest run --project bot            # Tests 90 passed (90)
$ pnpm check                               # exit 0
Checked 274 files in 143ms. No fixes applied.
✔ no dependency violations found (268 modules, 768 dependencies cruised)
 Test Files  74 passed (74)
      Tests  433 passed (433)
```

### Respuesta a las preguntas de la revisión

1. Máquina de fases: completa contra el Java; los únicos estados colgados del cliente eran los del
   hallazgo 1 (corregido). Quedan los que dependen del servidor (hallazgo 6), que necesitan un
   plazo en el lanzador, no una fase nueva.
2. Respuestas automáticas e intenciones: cada una cita su `archivo:línea` y coincide con el Java;
   sin bucles ni duplicados; respetan la cola antiflood (la única apertura pasa por el transporte).
3. Atribución de estados al recibirlos (punto 6 de «Desviaciones»): la idea es correcta y
   necesaria, pero solo estaba probada con cierre síncrono y fallaba con `ElectronTransport`
   (hallazgo 2). Ahora está probada con cierre síncrono, con estados diferidos por lotes y con la
   apertura retenida en la cola.
4. Tests: no triviales; ninguno depende del orden entre sesiones.

### Cambios de documentación aplicados

- `docs/CONTRACTS.md`: bloques «Ampliaciones (sprint 04)» de C3 y C4 con el texto propuesto (la
  cita `ChooseNickName.java:10-45` es correcta: es el método `verify`), más las tres reglas del
  runtime de esta revisión (`expected` solo en el traspaso, cierre no síncrono, `dispose` con
  enlace en cola).
- `docs/ipc.md`, S8: corrección de hecho; en `ElectronTransport` el `closed` llega por IPC
  después de que `close` devuelva.
- `docs/TESTING.md`: nombres de los personajes de test (la pregunta abierta 4 ya está aplicada en
  `docs/decisions.md`, que dice que se anoten aquí).
- `sprints/sprint-04-login-entrada.md`: «Runtime» con la regla de `expected`, `closeLink` y
  `dispose` corregidas (hallazgos 1 a 3), y `password: "xxx"` en T4 paso 4 (con `"x"` la propia
  intención lo rechaza).

### Decisiones que quedan para el usuario

1. `docs/TESTING.md`, fila «Escenario»: documentar que los tests que leen un fichero real van en
   `*.golden.test.ts` (`pnpm test:golden`) y que `pnpm check` los excluye (desviación 2).
2. `docs/decisions.md`: filas 5 (`xxx` en el escenario) y 6 (`Intent` en `intents/types.ts`).
3. Sprint 04: ubicación de los tests con capturas en `reduce.golden.test.ts` y
   `bot-enter.golden.test.ts`, y el comportamiento de `admin` sin `expect` (T3 paso 3).
4. Hallazgo 5 (rechazar el doble `selectServer` y `submitNickname`): decidir si entra en el
   sprint 15.
5. Duda abierta 3 del informe: conservar el código del sistema (`ECONNREFUSED`) en `LinkState`
   para la UI del sprint 15.

## Decisiones provisionales del orquestador (impacto bajo, pendientes de firma del usuario)

1. Tests con capturas reales en `*.golden.test.ts` y e2e en `**/e2e/**`, excluidos de `pnpm check`: aplicado en `docs/TESTING.md`.
2. Filas 5 (`xxx` en el escenario) y 6 (`Intent` en `intents/types.ts`): aceptadas; quedan aquí como registro hasta la próxima regeneración de `docs/decisions.md`.
3. Ubicación de los tests con capturas y `admin` sin `expect`: se sigue la práctica de este informe; el texto del sprint se ajusta si el usuario lo pide.
4. Sprint 15: la UI rechaza un segundo `selectServer` y un segundo `submitNickname` mientras el primero está en curso (un segundo apodo hace que el login expulse al cliente).
5. Se conserva el código del sistema (por ejemplo `ECONNREFUSED`) en el estado del enlace, para que la UI del sprint 15 pueda mostrar un mensaje claro.

## Cierre de PENDIENTE-SERVIDOR (17-oct-2026)

Contra el Docker de `../server` (game Kotlin = Java 1.8.102, `docker compose up -d --build`).
Antes hubo que arreglar cuatro cosas en el cliente, todas con test:

- `YSS1` antes de `GC1` (`out.game.soulStoneSlot`, `autoReplies`): sin él el game 1.8.102 ignora
  el `GC` (`02-game/src/game/GameClient.java:396-404,6378-6382`). Los servidores falsos de los
  tests (`fakeServer.ts`, `fakeDemonis.test.ts`) se comportan igual; `map-7411.jsonl` regenerado.
- `GDM` corto con clave vacía (mapas sin cifrar; `Dcuno` estaba en el 21000): el parser la
  rechazaba y la sesión se quedaba en `entering` (`docs/server-issues.md`).
- `resetCharacter` reconoce los textos MJ del game Kotlin, que están en español
  (`docs/server-issues.md`), y sigue adelante si `RES` contesta "no conectado".
- `lintRecord` (C9) solo busca la contraseña `#1` en líneas `out`, como `anonymizeRecord`: el
  `ASK` de `Dcuno` trae efectos de objeto con `#1` y daba falso positivo.
- `export-map-fixtures`: la consulta iba entre comillas dobles en el `sh -c` del contenedor y
  `` `key` `` se ejecutaba como comando; ahora va entre simples.

```text
$ pnpm db:test-accounts            # dos veces: 8 filas dctest1..dctest8, logged=0, sin errores
$ pnpm bot setup                   # dos veces: OK setup (la segunda no crea nada)
$ pnpm bot login --account dctest1
OK login dctest1 gm=1 server=2 characters=1
$ pnpm bot enter --account dctest1
OK enter dctest1 character=Dcuno(38) map=10298 phase=world
$ pnpm bot enter --account dctest2
OK enter dctest2 character=Dcdos(39) map=10298 phase=world
$ pnpm bot reset --name Dcdos
OK reset Dcdos
$ pnpm --filter @dc/oracle-proxy start probe-gd --db <filas de maps>
GD 10298: cellsEqual=true (lengthGd=4790 lengthExpected=4790)
$ pnpm --filter @dc/oracle-proxy start lint ../../fixtures/raw
OK 2 ficheros, 196 registros
$ pnpm bot enter --account dctest1 --record fixtures/scenarios/bot-enter-dctest1.jsonl
$ pnpm --filter @dc/oracle-proxy start lint ../../fixtures/scenarios
OK 3 ficheros, 171 registros
$ pnpm vitest run --project transport-golden bot-enter
Snapshots 1 written; Tests 2 passed
$ pnpm exec tsx tools/bot/scripts/export-map-fixtures.ts 10000 6 4 7411 8954 7787 1
OK x7; mismo contenido que fixtures/maps (solo cambia el orden de claves JSON; no se reescriben)
$ pnpm test:e2e
sprint03-login 4 passed; sprint04-enter 5 passed; sprint11-map 2 passed
map-parity 1 failed: falta assets-out/maps (salida del pipeline, no existe en esta máquina)
$ pnpm check
Tests 803 passed
```

Lo que queda del sprint es solo PENDIENTE-USUARIO (capturas con el cliente Flash), así que el
estado sigue en `PARCIAL`. `map-parity` (sprint 10) queda pendiente de una pasada del pipeline.
