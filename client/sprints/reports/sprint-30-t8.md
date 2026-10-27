# Sprint 30, T8: ciclo día/noche en el mundo

Fecha: 27-oct-2026. Ejecutor: `s30_t8` (Opus). Estado: HECHO.

## Qué se hizo

- **Regla extraída** (`docs/daynight.md`): `loader.swf` descompilado entero con FFDec en
  `/tmp/claude-1000/s30-t8/ffdec` (fuera del repo). `dofus.managers.NightManager` está en `loader.swf`.
  - Tabla: lang `timezones` v1141, clave `T.tz`, que `Kernel.onInitAndLoginFinished` pasa a
    `NightManager.initialize` (`dofus/Kernel.as:508-509`). Once tramos `[inicio, fin, ColorTransform]` en ms
    del día; noche de 01:00 a 07:00 de la hora del juego, la más oscura de 03:00 a 05:00
    (`{ra:70,rb:-38,ga:70,gb:-10,ba:100,bb:-5}`), sin interpolación. Copiada tal cual en el documento y en
    `packages/world/src/daylight/table.ts`.
  - Regla: `NightManager.setState` (`NightManager.as:90-108`) toma `CustomDate.getCurrentMillisInDay`
    (horas UTC del valor de `BT`, `CustomDate.as:40-46`) y aplica el primer tramo con `ms < fin` con
    `Battlefield.setColor` → `Container.setColor` (`new Color(_mcMainContainer).setTransform`).
    `setReferenceTime` (`NightManager.as:40-52`) solo la aplica con `NightMode` y `bOutdoor`; si no,
    `noEffects()` (neutra). Se llama al construir cada mapa (`MapsServersManager.as:162-165`) y al
    cambiar la opción (`OptionsManager.as:133-148`, defecto `NightMode: true`).
  - `Constants.NIGHT_COLOR` y `NightManager.STATE_COLORS` existen pero no se usan.
- **Protocolo** (`packages/protocol`): kinds `basic.serverTime` (`BT<ms>`) y `basic.date`
  (`BD<año>|<mes>|<día>`), con cita a `game/GameClient.java:2241-2247`; emisor `out.basic.date()` (`BD`) y su caso
  en `emit-cases.ts`. No hay ningún `BT` ni `BD` en `fixtures/golden/` (buscado en todos los `.jsonl`): formato
  tomado del Java.
- **Núcleo** (`packages/game-core`): `state/serverTime.ts` con `WorldSystemsState.serverTime`
  (`offsetMs`, `requestedAt`), `reduceServerTime` (al final de `reduceBase`), `serverNow(state, clockNow)`
  (exportada) e intención `requestServerTime` (`intents/basic.ts`).
- **Mundo** (`packages/world`): `src/daylight/` (`NIGHT_SEQUENCE`, `daylightAt`, `daylightFor`, `daylightMatrix`,
  `sameDaylight`, `DAYLIGHT_DAY`); `WorldView.setDaylight(tint)` pone un `ColorMatrixFilter` en el contenedor
  `masked` (`MapRenderer.setDaylightFilter`) y lo reaplica tras cada reconstrucción; `WorldViewDebug.daylight()`.
  README §19.
- **App**: `apps/desktop/src/renderer/world/useDaylight.ts`, enganchado en `WorldHost` con la prop
  `dayNight` (por defecto `true`, para T6). Recalcula al cambiar de sesión, mapa, `BT` o ajuste, y con un
  `setInterval` de 60 s; sin `BT` y en exterior pide la hora con `requestServerTime`. `window.__dcTest.daylight()`.
- **Contratos**: `docs/CONTRACTS.md`, «Ampliaciones (sprint 30)» en C3, C4 y C7, y una fila en el registro.
- Dobles de `WorldView` de `HeroesHost.test.tsx` y `GameLayout.test.tsx`: `setDaylight: () => {}`.

## Test primero (salida en rojo)

Primera ejecución, con los tests escritos y sin nada implementado:

```
 FAIL  |world| test/daylight/daylight.test.ts
Error: Cannot find module '../../src/daylight'
 FAIL  |game-core| test/state/serverTime.test.ts
Error: Cannot find module '../../src/state/serverTime'
 FAIL  |protocol| test/packets/basic.test.ts > basic packets > parses BT
AssertionError: expected { kind: 'unknown', …(1) } to deeply equal { kind: 'basic.serverTime', …(1) }
 FAIL  |protocol| test/packets/basic.test.ts > basic packets > parses BD
AssertionError: expected { kind: 'unknown', raw: 'BD2026|9|27' } to deeply equal { Object (kind, year, ...) }
 FAIL  |protocol| test/packets/basic.test.ts > basic packets > emits BD
TypeError: out.basic.date is not a function
 Test Files  3 failed (3)
      Tests  3 failed | 9 passed (12)
```

Segunda, con un `daylight/index.ts` de esqueleto (tabla vacía y funciones que lanzan) para ver cada check
nombrado en rojo:

```
 FAIL  |world| test/daylight/daylight.test.ts > daylight > daylightAt matches NightManager table
AssertionError: expected [] to deeply equal [ …(11) ]
 FAIL  |world| test/daylight/daylight.test.ts > daylight > daylightMatrix is the Flash color transform
Error: pendiente de T8
 FAIL  |world| test/daylight/daylight.test.ts > daylight > daylight ignored indoors
Error: pendiente de T8
 FAIL  |world| test/daylight/daylight.test.ts > daylight > daylight disabled by setting
Error: pendiente de T8
 Test Files  1 failed (1)
      Tests  4 failed (4)
```

Tras implementar: `daylight.test.ts` 4/4, `serverTime.test.ts` 2/2, `basic.test.ts` 12/12 y `harness.test.ts` 5/5.

El test de `game-core` cambió una vez antes de pasar a verde: la primera versión comprobaba que un `As` mandaba
`BD` (como el Flash); al implementarlo así fallaron los escenarios de réplica (`fight.test.ts`,
`companion.test.ts`: el `BD` de más desplaza la puerta de la réplica). Ver «Desviaciones»; el test pasó a
`requestServerTime sends BD once a minute until BT arrives`.

## Comandos

```
java -jar ../../pippop-kotlin-demonis/client/tools/pipeline/vendor/ffdec/ffdec.jar -export script /tmp/claude-1000/s30-t8/ffdec .../retroclient/loader.swf
pnpm exec vitest run --project world --project game-core --project protocol <ficheros nuevos>   # rojo, luego 23/23
pnpm exec vitest run --project game-core test/scenarios/bot-enter.test.ts -u   # +world.serverTime en el snapshot (4 líneas)
pnpm --filter @dc/desktop exec electron-vite build
cd apps/desktop && xvfb-run -a pnpm exec playwright test --project=ui sprint30-daylight --update-snapshots   # 2 passed
cd apps/desktop && xvfb-run -a pnpm exec playwright test --project=ui sprint30-daylight   # 2 passed (12.3s)
cd apps/desktop && xvfb-run -a pnpm exec playwright test --project=ui move sprint29-world-overlays   # 7 passed, sin regresiones
pnpm check   # Test Files 391 passed (391), Tests 3305 passed (3305)
```

La primera pasada de `pnpm check` tuvo 5 timeouts en tests de UI ajenos (`GladiatroolWindow`, `GuildPanel`,
carga media de 20 en 16 núcleos por otros ejecutores); la segunda, entera en verde.

## Capturas

`apps/desktop/e2e/visual/sprint30-daylight.spec.ts-snapshots/`, revisadas por mí:

- `sprint30-night-outdoor-ui-linux.png`: mapa 7411 de `actors-showcase.jsonl` marcado como exterior, con `BT`
  de las 03:30. Suelo, casas, árboles, zaap y los ocho actores en tono azul noche (rojos y verdes apagados,
  piedras azuladas); el nombre del mapa, las coordenadas, el chat y todo el HUD inferior con sus colores
  normales.
- `sprint30-night-indoor-ui-linux.png`: mismo escenario y misma hora con el mapa como interior: colores de día,
  idénticos a la captura del sprint 13.

## Desviaciones y decisiones

- **`setDaylight(tint)` en vez de `setDaylight(level: number)`** (cambio de la ampliación de C7 prevista): la
  tabla son transformaciones por canal con sumandos (el crepúsculo baja el verde, el amanecer sube el azul) y
  un escalar no las reproduce. «Nivel 1» es `DAYLIGHT_DAY`. Anotado en C7.
- **Hora real del servidor**: el Flash calcula el tramo con el `BT` tal cual, sin sumar el tiempo transcurrido
  (`getCurrentMillisInDay` usa `_nRefTime`), así que su `setInterval` repite el mismo tramo y el color solo
  cambia al construir un mapa tras un `BT` nuevo. Aquí `serverNow = BT + (Clock.now() - recibido)` y se
  recalcula cada minuto, como pide el sprint.
- **Capas**: el Flash tiñe todo `_mcMainContainer`, nombres y textos incluidos. Aquí se tiñe `masked` (mapa,
  actores, rejilla y marcas) y nunca `overlay`, por la regla del sprint («nunca a la UI ni a los nombres»).
- **Petición de `BD`**: Demonis solo manda `BT` como respuesta a `BD` (`GAME_SEND_SERVER_HOUR` no se llama). El
  Flash pide `BD` con cada `As` si el último tiene más de 60 s. Hacerlo en `autoReplies` cambiaba lo que envían
  el bot y las réplicas (rompía `scenario out lines match recording` y `companion turn is controlled by the
  session`), así que lo pide la app con la intención `requestServerTime`, solo en mapas exteriores con el ciclo
  activo y solo hasta tener `BT` (con el desfase guardado no hace falta repetirlo). No se reintenta antes de 60 s.
- **Snapshot** `bot-enter.test.ts.snap`: solo añade `world.serverTime: { offsetMs: null, requestedAt: null }`.
- Capturas a página completa (con HUD) para que se vea que la interfaz no se tiñe; escenario temporal derivado de
  `actors-showcase.jsonl` en el propio spec (sin fixtures nuevos).

## Pregunta abierta 1 (música de combate), vista de paso y sin implementar

- Al empezar la pelea (`GS`, `Game.onStartToPlay`, `dofus/aks/Game.as:279-283`) suena
  `AudioEvents.onGameStart(Map.musics)` (`dofus/sounds/AudioEvents.as:21-29`): una al azar
  (`Math.floor(Math.random() * n)`) de `DofusMap.musics` = `lang.getMapSubAreaText(subarea).m`
  (`dofus/datacenter/DofusMap.as:37-41`), es decir, la lista `m` de la subárea del mapa en el lang `maps`;
  `playMusic(id, false, true)`. Sin lista, no cambia.
- Al terminar (`GameManager.terminateFight`, `dofus/managers/GameManager.as:223-230`) vuelve
  `playMusic(Map.musicID)`. Mientras hay pelea, construir un mapa no cambia la música
  (`dofus/graphics/battlefield/DofusBattlefield.as:170-180`, `if (!Game.isRunning)`).

## Dudas

- Ninguna bloqueante. T6 debe pasar `dayNight={settings.display.dayNight}` a `WorldHost` (o a `ActiveWorld`, que
  hoy no reenvía la prop: habrá que añadirla allí).
