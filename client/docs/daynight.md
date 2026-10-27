# Ciclo día/noche (sprint 30, T8)

Regla extraída del cliente Flash 1.43.7 de Demonis (`Demonis/03-retro/resources/app/retroclient/loader.swf`),
descompilado con FFDec (`tools/pipeline/vendor/ffdec`, sprint 05) el 27-oct-2026. Las rutas AS2 son
relativas a `scripts/__Packages/` de la exportación. El código del cliente nuevo está en
`packages/world/src/daylight/` y `packages/game-core/src/state/serverTime.ts`.

## 1. Quién hace qué en el Flash

| Pieza | AS2 | Qué hace |
|---|---|---|
| Hora de referencia | `dofus/aks/Basics.as:465-469` `onReferenceTime` | Guarda `Number(<BT>)` en `nReferenceTime` (`DataProcessor.as:139-140`, prefijo `BT`) |
| Fecha | `dofus/aks/Basics.as:470-475` `onDate` | Guarda `lastDateUpdate = getTimer()` y la fecha `BD<año>\|<mes>\|<día>` (solo para el texto del reloj) |
| Petición `BD` | `dofus/aks/Account.as:1146-1149` (`onStats`) y `dofus/managers/NightManager.as:75-78` | Manda `BD` al recibir `As` (o al pedir el texto de la fecha) si han pasado más de 60 000 ms desde el último `BD` recibido |
| Tabla | `dofus/Kernel.as:508-509` `onInitAndLoginFinished` | `NightManager.initialize(lang.getTimeZoneText().tz, .m, .z, api.gfx)`: la secuencia sale del lang `timezones`, clave `T` |
| Al construir un mapa | `dofus/managers/MapsServersManager.as:162-165` | Si ya llegó algún `BT`: `NightManager.setReferenceTime(lastReceivedReferenceTime, getOption("NightMode"), mapa)` |
| Decisión | `dofus/managers/NightManager.as:40-52` `setReferenceTime` | `NightMode && mapa.bOutdoor` → `clear(); setState()`; si no, `noEffects()` (transformación neutra) |
| Opción | `dofus/managers/OptionsManager.as:133-148` (`"NightMode"`) | Al cambiarla: activa y mapa exterior → `setState()`; si no, `noEffects()`. Defecto `NightMode: true` (`OptionsManager.as:6`) |
| Tramo | `dofus/managers/NightManager.as:90-108` `setState` | `ms = CustomDate.getCurrentMillisInDay()`; recorre la secuencia y aplica el color del primer tramo con `ms < fin` |
| Aplicar | `dofus/managers/NightManager.as:109-114` `applyState` | `Battlefield.setColor(color)` y `setInterval(setState, fin - ms)` |
| Milisegundos del día | `ank/utils/CustomDate.as:40-46` `getCurrentMillisInDay` | `Date.UTC(1970,0,1, h, m, s, ms)` con las horas UTC de la **hora de referencia** (`_nRefTime`, el `BT`) |
| Color | `ank/battlefield/Battlefield.as:171-178` `setColor` → `ank/battlefield/mc/Container.as:104-118` | `new Color(_mcMainContainer).setTransform(t)`; `undefined` = `{ra:100,rb:0,ga:100,gb:0,ba:100,bb:0}` |

`_mcMainContainer` (`ank/battlefield/mc/Container.as:34-66`) contiene `ExternalContainer` (suelo, capas 1
y 2, actores, rejilla, zonas, selección y puntero), `SpriteInfos`, `Points`, `Text` y `OverHead`: en el Flash
la transformación tiñe también los nombres y textos sobre el mapa. La interfaz (`gapi`) queda fuera.

`dofus.Constants.NIGHT_COLOR = {ra:38,rb:0,ga:38,gb:0,ba:60,bb:0}` (`Constants.as:198`) y
`NightManager.STATE_COLORS` (`NightManager.as:13`) existen pero **nadie los usa**. La única excepción a la
tabla es el modo invasión de Temporis (`Battlefield.as:179-190`, `INVADE_COLOR`), que no existe en Demonis.

## 2. La regla

```
ms = serverMs mod 86 400 000            // horas UTC del valor de BT (que ya lleva +3 600 000)
color = primer tramo de T.tz con ms < tramo[1]  → tramo[2]
aplicar si NightMode y mapa.bOutdoor; si no, transformación neutra
```

- `serverMs` es el número que llega en `BT`. Demonis manda `BT<Date.getTime() + 3600000>`
  (`02-game/src/game/GameClient.java:2241-2247`, `getDate`), así que la hora del juego es la UTC+1 del
  servidor, sin horario de verano.
- La transformación es la `Color.setTransform` de Flash: por canal, `c' = c * a / 100 + b` con `c` en
  0..255 (`ra`/`ga`/`ba` en %, `rb`/`gb`/`bb` sumandos), recortado a 0..255. El alfa no cambia.
- Sin ningún `BT` recibido no se aplica nada (`MapsServersManager.as:162`).

## 3. Tabla (lang `timezones` v1141, clave `T`, copiada tal cual)

`assets-out/lang/es/timezones.json` (de `timezones_es_1141.swf`):

```json
{"hpd":24,"mspd":86400000,"z":-1370,
 "tz":[[0,3600000,{"ba":100,"bb":0,"ga":100,"gb":0,"ra":100,"rb":0}],
       [3600000,5400000,{"ba":98,"bb":-12,"ga":99,"gb":-28,"ra":98,"rb":-4}],
       [5400000,7200000,{"ba":99,"bb":-18,"ga":100,"gb":-44,"ra":99,"rb":-16}],
       [7200000,9000000,{"ba":100,"bb":-24,"ga":100,"gb":-61,"ra":100,"rb":-28}],
       [9000000,10800000,{"ba":100,"bb":-14,"ga":85,"gb":-35,"ra":85,"rb":-33}],
       [10800000,18000000,{"ba":100,"bb":-5,"ga":70,"gb":-10,"ra":70,"rb":-38}],
       [18000000,19800000,{"ba":96,"bb":6,"ga":76,"gb":-8,"ra":76,"rb":-32}],
       [19800000,21600000,{"ba":91,"bb":16,"ga":81,"gb":-7,"ra":81,"rb":-25}],
       [21600000,23400000,{"ba":87,"bb":27,"ga":87,"gb":-5,"ra":87,"rb":-19}],
       [23400000,25200000,{"ba":94,"bb":14,"ga":94,"gb":-2,"ra":94,"rb":-9}],
       [25200000,86400000,{"ba":100,"bb":0,"ga":100,"gb":0,"ra":100,"rb":0}]]}
```

(`m`, los meses del calendario, y `z`, el desfase de años, solo sirven para el texto de la fecha.)

| Tramo (hora del juego) | ra | rb | ga | gb | ba | bb | Lectura |
|---|---|---|---|---|---|---|---|
| 00:00 a 01:00 | 100 | 0 | 100 | 0 | 100 | 0 | Día (neutro) |
| 01:00 a 01:30 | 98 | -4 | 99 | -28 | 98 | -12 | Atardecer: baja el verde |
| 01:30 a 02:00 | 99 | -16 | 100 | -44 | 99 | -18 | |
| 02:00 a 02:30 | 100 | -28 | 100 | -61 | 100 | -24 | Crepúsculo, el más magenta |
| 02:30 a 03:00 | 85 | -33 | 85 | -35 | 100 | -14 | Anochece, azul |
| 03:00 a 05:00 | 70 | -38 | 70 | -10 | 100 | -5 | Noche cerrada |
| 05:00 a 05:30 | 76 | -32 | 76 | -8 | 96 | 6 | Amanece |
| 05:30 a 06:00 | 81 | -25 | 81 | -7 | 91 | 16 | |
| 06:00 a 06:30 | 87 | -19 | 87 | -5 | 87 | 27 | |
| 06:30 a 07:00 | 94 | -9 | 94 | -2 | 94 | 14 | |
| 07:00 a 24:00 | 100 | 0 | 100 | 0 | 100 | 0 | Día (neutro) |

No hay interpolación: cada tramo es un escalón y el cambio es instantáneo.

## 4. Peculiaridades del Flash y qué hace el cliente nuevo

| Flash | Cliente nuevo | Motivo |
|---|---|---|
| `getCurrentMillisInDay` usa el `BT` tal cual, sin sumar el tiempo transcurrido: el `setInterval` de `applyState` vuelve a calcular el mismo tramo. El color solo cambia al construir un mapa o al llegar un `BT` nuevo (`BD` cada minuto como mucho, con un `As`) | `serverNow = BT + (Clock.now() - recibido)`; se recalcula una vez por minuto y al cambiar de mapa | El sprint pide la hora real del servidor; el tramo es el mismo que daría el Flash recién llegado el `BT` |
| Tiñe todo `_mcMainContainer`, nombres y textos incluidos | Tiñe el contenedor `masked` (suelo, capas 1 y 2, actores, rejilla, zonas, selección y puntero); `overlay` (nombres, burbujas, números, barras de borde) no | Regla del sprint: «nunca a la UI ni a los nombres» |
| `BD` al recibir `As` si el último `BD` recibido tiene más de 60 s | La app manda la intención `requestServerTime` (`BD`) con el ciclo activo en cuanto la sesión visible está en el mundo y no hay `BT`, en cualquier mapa (revisión final: así la principal la tiene antes de que un héroe llegue a un mapa exterior), como mucho una vez por minuto; con el desfase guardado no se repite, y una sesión sin `BT` usa el desfase de otra ya mostrada (cambiar de héroe no manda nada, sprint 19) | El servidor solo manda `BT` como respuesta a `BD` (`GameClient.java:2241-2247`; `SocketManager.GAME_SEND_SERVER_HOUR` no se llama nunca). Mandarlo con cada `As` desde la sesión cambiaría lo que envían el bot y las réplicas |
| Opción `NightMode` (`OPTION_NIGHT_MODE`, «Activar el ciclo día/noche en las cartas») | `display.dayNight` (T6); con `false`, transformación neutra | |

## 5. Implementación

- `@dc/protocol`: kinds `basic.serverTime` (`BT<ms>`) y `basic.date` (`BD<año>|<mes0-11>|<día>`), emisor
  `out.basic.date()` (`BD`).
- `@dc/game-core`: `SessionState.world.serverTime` (`offsetMs`, `requestedAt`), `serverNow(state, clockNow)`
  e intención `requestServerTime`.
- `@dc/world`: `NIGHT_SEQUENCE` (la tabla), `daylightAt(serverMs)`, `daylightFor({ serverMs, outdoor, enabled })`,
  `daylightMatrix(tint)` y `WorldView.setDaylight(tint)`.
- App: `WorldHost` con la prop `dayNight` (por defecto `true`; T6 la conecta a `display.dayNight`).
