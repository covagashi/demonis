# Sprint 21, T1: capturas golden del personaje

Estado: HECHO. Ejecutor: Sonnet 5.5.

## Cómo se grabó

- Script versionado: `tools/bot/scripts/record-sprint21.ts` (pasos `world`, `rarity`, `probe-om`), con las utilidades de
  `sprint20-lib.ts` y `worldSnapshot`. Se lanza desde `client/` con `pnpm exec tsx tools/bot/scripts/record-sprint21.ts [paso]`.
  `world` (por defecto) hace todo salvo la rareza en **una sola sesión** de `dctest1`/Dcuno (la única cuenta GM) y de ahí
  salen el escenario y los 11 goldens. `rarity` necesita el game con `-Ddemonis.rarity.debug=true` (ver más abajo).
- Preparación por consola admin, sintaxis comprobada en `Demonis/02-game/src/command/CommandAdmin.java` (1.8.102):
  `LEVEL` :2052, `KAMAS` :2085, `ITEM` :2159, `SPELLPOINT` :2270, `CAPITAL` :2368, `LJOB` :2507 (las líneas del sprint son
  de la 1.8.60). `XPJOB` :2466. El Kotlin (`server/game/src/command/CommandAdmin.kt`) tiene los mismos comandos.
- Paquetes de cliente: `OM<guid>|<pos>`, `Od<guid>|<cant>`, `OD<guid>|<cant>`, `AB10|5` (fuerza), `SB<hechizo>`,
  `SM<hechizo>|<casilla>`, `SR<casilla>`, `JO<índice>|<opciones>|<casillas>`. Los guid van en decimal en los envíos.
- Restauración: foto con `snapshotWorld(["Dcuno"])` antes de empezar y `restoreWorld` en el `finally` (para el game, aplica
  el SQL, lo arranca). Comprobado después: nivel 9, XP 16116, kamas 2254, capital 40, `spellboost` 8, hechizos
  `144;1;_,145;1;_,146;1;_,141;1;_,142;1;d,143;1;b`, oficios y `objets` iguales, y la pila de pan en 22.
  Ampliación: `worldSnapshot.ts` ahora también guarda y compara las columnas `jobs` e `inventory_shortcuts`.

## Ficheros grabados

| Fichero | Líneas | `in` | Contenido |
|---|---|---|---|
| `fixtures/golden/item/add-and-weight.jsonl` | 3 | 3 | `ITEM 610 1`: `OAKO`, `cs` y `Ow` |
| `fixtures/golden/item/equip-ring.jsonl` | 12 | 10 | `OM<anillo>|2` y `OM<anillo>|-1`: sin `OM` de vuelta (ver «`OM`») |
| `fixtures/golden/item/destroy-partial.jsonl` | 6 | 5 | `Od<guid>|2` sobre 7 de trigo: `OQ`, `Ow`, `As`, `ZPR` |
| `fixtures/golden/item/drop.jsonl` | 7 | 6 | `OD<guid>|1`: `OQ`, `Ow`, `GDO+<celda>;289;0`, `As`, `ZPR` |
| `fixtures/golden/item/rarity.jsonl` | 1 | 1 | `OAKO84c1a~fc~1~~7d#2#0#0#0d0+2,f186#66#0#0#0d0+0~102;` (real) |
| `fixtures/golden/stats/full-after-boost.jsonl` | 4 | 3 | `AB10|5`, `Ow`, `As`, `ZPR` |
| `fixtures/golden/spell/upgrade-ok.jsonl` | 5 | 4 | `SB160`, `SUK160~2`, `Ow`, `As`, `ZPR` |
| `fixtures/golden/spell/upgrade-error.jsonl` | 2 | 1 | `SB99999` y `SUE` |
| `fixtures/golden/spell/bar-move.jsonl` | 3 | 2 | `SM160|20`, `SM160|20` de vuelta y el `SL` completo |
| `fixtures/golden/spell/bar-remove.jsonl` | 3 | 2 | `SR20`, `SR20` de vuelta y el `SL` completo |
| `fixtures/golden/job/learn-miner.jsonl` | 43 | 43 | `JS`/`JX`/`JO` de la entrada (todos los oficios), `LJOB 24` (`JS` del minero, `JO1|0|0`) y `XPJOB 24 200` (`JX|24;3;140;200;271;`, `JN24|3`) |
| `fixtures/golden/job/options.jsonl` | 2 | 1 | `JO1|5|3` y su eco `JO1|5|3` |
| `fixtures/scenarios/sprint21-character.jsonl` | 172 | 147 | una sola sesión: login, entrada al mundo y todos los casos anteriores (sin la rareza) |

Checks: todos los ficheros tienen líneas `in` (> 0). `oracle-proxy lint fixtures`: `OK 63 ficheros, 3537 registros`.
`pnpm check`: en verde (257 ficheros, 1832 tests); reescribió el snapshot `golden.test.ts.snap` (12 snapshots nuevos) y se
descartó con `git checkout`, lo regenera quien tenga los parsers. `fixtures/golden/INDEX.md` lleva las 12 filas nuevas añadidas
a mano (regenerarlo entero reescribe filas ajenas).

## Notas

1. **Amuleto**: plantilla 610 «Amulette en Crabe» (tipo 1, nivel 24, sin condiciones ni panoplia). Estadística en la captura:
   `75#1#0#0#0d0+1` (efecto 0x75 = 117, +1 alcance) y `f186#64#0#0#0d0+0` (rareza 100 en hex = 0x64, es decir 100, véase 3).
2. **`JS`**: 33 entradas al entrar, con Dcuno y con cualquier personaje: Demonis aprende todos los oficios al cargar
   (`server/game/src/client/Player.kt:715`, `DemonisJobs.ensureAll`). Los datos de `jobs` de Dcuno, Dcdos, Dctres y Dccuatro
   en BD traen los 33. Por eso `LJOB 24` no puede ser un «aprender» real con estos personajes: contesta «Le metier 24 a ete
   appris» y el servidor reenvía `JS|24;24~1~2~0~5850,32~2~0~0~50,48~2~0~0~50`, `JX` y `JO1|0|0` del minero. El `JN24|3` sale
   de `XPJOB 24 200` (nivel 3). El índice de cliente del minero es 1 (`JO1`; el eco lo confirma).
3. **Rareza real**: el game se levantó con `JAVA_TOOL_OPTIONS=-Ddemonis.rarity.debug=true` mediante un compose de apoyo fuera
   del repo (`docker compose -f docker-compose.yml -f docker-compose.override.yml -f /tmp/rarity.yml up -d game`, cabecera del
   script). `ITEM 252 RARITYTEST 102` (cinturón Vitalesco pequeño, tipo 10) contesta «Ejemplar de receta creado, tier Épico.»
   y manda `OAKO84c1a~fc~1~~7d#2#0#0#0d0+2,f186#66#0#0#0d0+0~102;`. El campo 6 vale 102 y el efecto `f186` lleva 0x66 = 102,
   así que ambas rutas de T2 (campo 6 y `f186`) coinciden. Las plantillas normales (amuleto 610) traen `~100` y `f186#64`,
   rareza 100 = común. No hay golden sintético. El contenedor se recreó después sin la bandera.
4. **Causa de `OM` sin efecto** (investigada con `LEVEL 100`, descarta el nivel): el bloque que mueve el objeto en
   `GameClient.kt:1505-1561` es un bloque suelto de Java convertido a lambda de Kotlin que no se invoca. Está en
   `docs/server-issues.md` con el Java 1.8.102 (`GameClient.java:9059-9121`). Para T3 y el e2e: equipar y desequipar no se
   pueden probar contra el servidor actual; el golden `equip-ring.jsonl` recoge el comportamiento real y la respuesta del
   Java (`OM<guid>|2`, `As`, `OS+`) tendría que ser sintética en los tests.
5. **Pilas**: `ITEM` sobre una plantilla que el personaje ya tiene suma a su pila (`OQ`, no `OAKO`) y `snapshotWorld` no
   guarda cantidades de objetos existentes. Se eligió el trigo (289) porque Dcuno no lo tiene. En una ejecución fallida
   anterior (pan 468, pila con 22) hubo que devolver el pan a 22 a mano por SQL.
6. **Hechizos**: tras `LEVEL 100` el `SL` trae 19 hechizos (nivel 1 salvo el subido); `SB160` cuesta 1 punto (nivel
   actual 1) y deja `SUK160~2`. El error de subida se grabó con un hechizo inexistente (`SB99999`), que contesta `SUE` sin más.
   No se capturó un error por nivel mínimo del personaje ni por puntos insuficientes con un hechizo real.
7. `ITEM` manda `OAKO`, `cs` y `Ow`; no manda `As`. `AB10|5` consume 5 de capital (515 a 510) y sube el bonus de fuerza.
   `Od` parcial y `OD` (tirar) responden `OQ` más `Ow`; el tirado añade `GDO+<celda>;289;0` y `As`/`ZPR`.

## Dudas

- El golden de equipar no contiene `OM` entrante. Si se quiere un caso sintético con la respuesta del Java, hay que
  decidir si el formato C9 admite una clave `synthetic` (hoy `parseRecord` rechaza claves desconocidas).
- `ZPR` (prestigio) aparece tras cada `As`; ya lo traía `inventory-basic.jsonl`.
