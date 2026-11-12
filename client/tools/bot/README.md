# Bot headless (`@dc/bot`)

Cliente sin interfaz para los tests y para preparar el servidor de pruebas. Usa el mismo núcleo
que la app (`@dc/game-core`: `createSession`, el reducer y las respuestas automáticas) sobre un
`NodeTcpTransport` con cola antiflood compartida. Los sprints 03 (`login`, `replay`, `rawLogin`) y
04 (`enter`, `admin`, `reset`, `setup`, sesiones del bot) lo construyen.

## Requisitos

1. Demonis en docker (servidor Kotlin, ver `../../server/README.md`): `cd ../server && docker compose up -d`. Login en
   `127.0.0.1:1135`, game en `127.0.0.1:15555`, MariaDB en `127.0.0.1:3307`.
2. Una vez, `pnpm bot setup`: aplica `tools/bot/sql/test-accounts.sql` (cuentas `dctest1`..`dctest9`),
   crea los personajes que falten y comprueba que `Dcuno` es MJ en el game (si no, reinicia
   `demonis-game`, unos 95 s).
3. No lanzar el bot a la vez que el Flash, el oráculo u otro `pnpm bot`: comparten IP y la cola
   antiflood es por proceso (el servidor banea con 16 conexiones en 1 s en el game y en 8 s en el
   login).

## Variables

| Variable | Qué hace |
|---|---|
| `DC_TEST_PASSWORD` | Contraseña de las cuentas (sustituye a `dctest`). `--password` manda sobre ella. |
| `DC_LOGIN` | Destino del login (`host:puerto`); por defecto `127.0.0.1:1135`. `--login` manda sobre ella. |

Las cuentas `dctest1`..`dctest9` usan `dctest` si no se indica otra contraseña. La contraseña
nunca se imprime ni se guarda en lo grabado (`<REDACTED>`).

## Comandos

```bash
pnpm bot login --account dctest1
# OK login dctest1 gm=1 server=2 characters=1

pnpm bot enter --account dctest2 [--character <nombre|id>] [--server <id>] [--record <ruta.jsonl>] [--stay <ms>]
# OK enter dctest2 character=Dcdos(<id>) map=10298 phase=world

pnpm bot admin "WHO" [--account dctest1]
# <u>Liste des joueurs en ligne :</u>
# dcuno

pnpm bot reset --name Dcdos [--map 7423 --cell 233]
# OK reset Dcdos

pnpm bot setup [--restart-game auto|never|always]
# cuenta | personaje | id | AlK | MJ en game
# dctest1 | Dcuno | 38 | 1 | sí
# ...
# OK setup

pnpm bot replay fixtures/scenarios/bot-enter-dctest1.jsonl
# OK <n> lines unknown=<u> malformed=0
```

- `enter` entra al mundo con la sesión de `game-core` (login, servidor, personaje, `GC1`, `GI`) y
  desconecta al terminar; con `--stay` mantiene la sesión ese tiempo antes. Con `--record`
  sobrescribe el fichero con la sesión anonimizada (C9).
- `admin` entra con la cuenta MJ y escribe una línea por cada `BAT` recibido. Sin respuesta, sale
  con código 1: el MJ no está activo en el game (`pnpm bot setup`).
- `reset` deja al personaje sin pelea, vivo, con energía y vida completas y en casa
  (mapa 10298, celda 314) con los comandos `KICKFIGHT`, `RES`, `ENERGIE`, `LIFE` y `TP`. Usa una
  sesión MJ temporal (`h8`, `dctest1`).
- `setup`: `auto` reinicia `demonis-game` solo si el MJ no responde; `never` imprime
  `MJ PENDIENTE: reinicia demonis-game` y sale con 1; `always` reinicia siempre.
- Códigos de salida: 0 bien; 1 fallo del servidor o pendiente (`ERROR <código>`, MJ pendiente);
  2 uso o red (`error: ...`).

## API para tests

```ts
import {
  admin, createBotHarness, createBotSession, enterWorld, resetCharacter, runSetup,
} from "@dc/bot";

const h = createBotHarness();                    // NodeTcpTransport + log grabador
const bs = createBotSession(h, "h1");            // Session de game-core + esperas
await enterWorld(bs, { account: "dctest1" });    // hasta la fase "world"
const texts = await admin(bs, "WHO", { expect: /Liste des joueurs/ });
await resetCharacter(bs);                        // vuelve a casa
await h.close();                                 // cierra los enlaces y espera sus `closed`
```

| Pieza | Qué hace |
|---|---|
| `createBotHarness({ transport?, clock?, recordPath?, password? })` | Transporte grabador (`log`), reloj y `close()`. |
| `createBotSession(h, id, { loginEndpoint? })` | `BotSession`: `session`, `state`, `do(intent)`, `waitForPhase`, `waitForState`, `waitForPacket`, `mark`, `dispose`. |
| `enterWorld(bs, { account, password?, serverId?, character?, retryOnAlreadyConnected? })` | Login, servidor único en línea, personaje por nombre, id o el único; reintenta una vez tras `AlEd`. |
| `admin(bs, comando, { expect?, timeoutMs?, quietMs? })` | `BA<comando>` y los textos de `BAT`. |
| `resetCharacter(sesión \| nombre, { admin?, home?, harness? })` | Los cinco comandos de reset y la verificación del mapa. |
| `waitForPacket`, `waitForLine`, `waitForStatus` | Esperas sobre el log, sin `sleep` fijos. |
| `rawLogin(h, id, opts)` | Flujo de referencia del sprint 03 sin `game-core`. |

`waitForPhase` y `waitForState` rechazan al vencer el plazo, o antes si la sesión pasa a
`closed`, con la fase, `lastError` y las 20 últimas líneas anonimizadas.

## Reglas

- Los e2e (`tools/bot/e2e`, `pnpm test:e2e`) van en serie: el servidor es un recurso compartido.
- Sin `sleep` fijos: todo con `waitForPacket`, `waitForPhase` o `waitForState`.
- Cada e2e deja el mundo como lo encontró (`resetCharacter` de lo que movió) y cierra el arnés.
- Los tests unitarios no abren conexiones fuera de `127.0.0.1` ni dejan sockets abiertos; el
  Demonis falso (`test/fakeServer.ts` sin red y `test/fakeDemonis.test.ts` por TCP) cubre la
  lógica sin Docker.
- `globalSetup` (`e2e/global-setup.ts`) falla con
  `Demonis no responde: cd ../server && docker compose up -d` si el login o el game
  no aceptan conexión.

## Grabar un escenario

```bash
pnpm bot enter --account dctest1 --record fixtures/scenarios/bot-enter-dctest1.jsonl
pnpm --filter @dc/oracle-proxy start lint fixtures/scenarios   # sin #1 en claro ni IPs ajenas
pnpm test:golden                                                # bot-enter.golden.test.ts
```

El fichero tiene una línea C9 por paquete (`{"t","dir","s","ch","line"}`) y alimenta tanto
`pnpm bot replay` como `ReplayTransport` en los tests de `game-core`
(`packages/game-core/test/scenarios`).

## Fixtures de mapas y paridad de caminos (sprint 11)

```bash
# Exporta mapas a fixtures/maps/<id>.json (BD viva por docker, o el volcado sin arrancar nada)
pnpm exec tsx tools/bot/scripts/export-map-fixtures.ts 10000 6 4 7411 8954 7787 1
pnpm exec tsx tools/bot/scripts/export-map-fixtures.ts 10000 --dump ../Demonis/00-kit/db-1.43.7/demonis_game.sql

# Compara los GA001 del cliente Flash grabados con findPath + encodePath
pnpm exec tsx tools/bot/scripts/path-parity.ts fixtures/golden/move
# exact=<n> sameLength=<m> mismatches=<k>   (salida 0 ok, 1 discrepancias, 3 faltan muestras)
```

## Capturas de Héroes II (sprint 20)

```bash
pnpm exec tsx tools/bot/scripts/record-sprint20.ts [paso ...]
# pasos: read rate grant prepare refused world-follow sets-consumables quests commands
#        quest-sync transfer inventory fight controlinvo   (sin argumentos, todos)
```

Tres sesiones (`dctest1` MJ, `dctest2`, `dctest3`) con `YHQE1`; graba las líneas crudas en
`fixtures/golden/{heroes,exchange,item}/` y `fixtures/scenarios/sprint20-fight-3.jsonl`. Utilidades en
`tools/bot/scripts/sprint20-lib.ts`. Las peleas dan XP, kamas y botín a los personajes: ver
`sprints/reports/sprint-20-t2.md` para restaurarlos.
