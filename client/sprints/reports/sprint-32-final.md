# Sprint 32, revisión final (ronda 1)

Revisor: OPUS (`s32_final`, Opus 5.5). Fecha: 28-oct-2026. Base revisada: `18061718..5551b30e` (T1 a T8). Árbol de trabajo:
el principal, rama `main`. Foco: parsers y reducers nuevos (T1, T4.1 a T4.3), seguridad del importador del Héroes Flash (T5) y
de los ganchos de prueba (T6), traducciones de T8, criterios C6, C8 y C9 de `docs/flash-retirement.md` y los goldens que
faltaban. El usuario está ausente: lo que se decidió por heurística va marcado como «decisión».

## Resumen

Siete hallazgos de corrección o de requisitos, los siete arreglados en esta ronda con test o con comando: el importador leía una
FIFO o un dispositivo sin límite (la lectura se colgaba y dejaba el canal ocupado); `GDO+` de un cercado con un objeto sin
durabilidad salía `malformed`; `fixtures/golden` tenía dos líneas construidas a mano (T4.3), contra la regla 9; los goldens de
login, cuenta y entrada no existían desde el sprint 01 (`pnpm test:golden` en rojo); T8 dejó nombres de objeto incoherentes entre
el objeto y los textos que lo citan; T5 amplió C2 sin actualizar `sprint03` ni `docs/CONTRACTS.md`; y el lang traducido cambió el
orden del diario de misiones, lo que rompía dos capturas y un e2e del sprint 29. `pnpm check`, `pnpm test:e2e` completo y el
proyecto `ui` completo en verde; `pnpm test:golden` queda con un solo rojo, `path-parity`, que necesita una captura del Flash. Los
ganchos de prueba de T6 solo existen con `NODE_ENV=test`. Nada pide segunda ronda. El sprint sigue `PARCIAL` por la firma de T7.

## Hallazgos de corrección y requisitos

| # | Hallazgo | Gravedad | Estado |
|---|---|---|---|
| 1 | El importador del Héroes Flash leía con `stat` + `readFile`: una FIFO o un dispositivo con tamaño 0 pasaba el límite de 1 MB y la lectura no acababa | Seguridad (límites del importador, T5 paso 3) | Arreglado |
| 2 | `GDO+<celda>;<plantilla>;1;` (objeto del cercado sin registro de durabilidad) salía `malformed` | Corrección (parser de T4.2) | Arreglado |
| 3 | `fixtures/golden/fight/cellmark.jsonl` y la primera línea de `item/update.jsonl` estaban construidas a mano | Requisito (regla 9: ejemplo real; «no inventes paquetes») | Arreglado (captura real) |
| 4 | `pnpm test:golden` fallaba: `login/ok`, `login/bad-password`, `account/ticket-and-list` y `char/select-and-enter` no existían | Requisito (tests del sprint 03 y 04 pendientes desde el sprint 01) | Arreglado (grabados con el bot) |
| 5 | Traducciones de T8: un objeto traducido aparecía con su nombre francés o con otro nombre en diálogos y misiones (`Perce-neige` frente a «Campanilla de invierno» y «Campanilla de Nieve», `Friswein`, `Pyrute`...) | Requisito (T8 regla 8, coherencia) | Arreglado en la muestra y en los 27 textos detectados |
| 6 | `sprint03` (superficie de C2) fallaba en el proyecto `ui` por `window.dc.importer`; `docs/CONTRACTS.md` no tenía la ampliación | Corrección (regresión de T5) y requisito (C2 ampliado) | Arreglado |
| 7 | `sprint29: quests journal` y `quests position link` fallaban y `sprint27-encyclopedia-items` cambiaba: con el lang traducido la misión de Frigost ya no es la primera de la lista | Corrección (e2e roto por T8) | Arreglado (test y capturas) |

### 1. Lectura acotada en el importador

`main/index.ts` pasaba al importador `size: stat(path).size` y `readText: readFile(path)`. Una FIFO da `size 0` y
`readFile` espera a un escritor para siempre; como el manejador marca `busy`, el canal `dc:import:heroesFlashPreview` quedaba
ocupado hasta reiniciar. Un fichero que crece entre el `stat` y la lectura tampoco tenía tope. Comprobado con el código de `HEAD`:

```
$ mkfifo fifo.json; timeout 5 node -e '...stat("fifo.json")...readFile("fifo.json")'
size 0 isFile false
exit 124
```

Ahora `ImportFs` es `read(path, maxBytes)` y `nodeImportFs` (en `main/import/heroesFlash.ts`, ya no en `index.ts`) solo lee
ficheros regulares (`stat().isFile()` antes y `fstat` del descriptor después), abre con `O_NONBLOCK` donde existe y lee como
mucho `maxBytes + 1` bytes; lo demás se salta con «no es un fichero» o «el fichero supera 1 MB». Tests nuevos en
`apps/desktop/test/main/import/heroesFlash.test.ts`, que ahora usan el lector real: «reads only regular files, never a fifo or a
directory» (el rojo es el del script de arriba: el test usa la interfaz nueva) y «reads at most the limit and reports
missing files». El resto del importador está bien: el `main` solo escribe en `store` en `apply`, tras la confirmación del
`Dialog`; nunca toca `secrets`; los cuatro nombres de fichero son fijos (`HEROES_FLASH_FILES`, sin rutas del usuario salvo la
carpeta del selector); y los validadores de los sprints 19 y 30 filtran todo lo importado.

### 2. `GDO` de un objeto de cercado sin durabilidad

`GameMap.getObjects` escribe `<celda>;<plantilla>;1;` + `getObjDurable(celda)`, y `getObjDurable` devuelve `""` si la celda no
está en `objDurab`, que se carga de la base de datos por separado (`MountPark.java:49-89`, `GameMap.java:2236-2253`). El parser
pedía 3 o 5 campos. Test «parses a park object without durability record» en `packages/protocol/test/packets/mapExtras.test.ts`,
en rojo antes del arreglo:

```
   × map extras packets > parses a park object without durability record 9ms
 Test Files  1 failed (1)
```

Ahora un cuarto campo vacío se ignora; un cuarto campo con valor sigue siendo `malformed`.

### 3. Goldens construidos a mano

T4.3 lo anotó como desviación: no había captura de `Gf` y escribió `Gf-4|268` y `Gf12|300` con el formato del Java, más una
línea `OC|` construida. Decisión conservadora: en `fixtures/golden` solo entran líneas reales. Se graba un `Gf` real con
`tools/bot/scripts/record-cellmark.ts` (nuevo): `dctest1` ataca un grupo de `SPAWN`, manda `Gf<celda>` en la colocación
(`GameClient.java:7285-7299`) y el servidor contesta `Gf38|358` (`Fight.java:2945-2960`); el script acaba la pelea con
`ENDFIGHT` y deja al personaje en casa. De `item/update.jsonl` se quita la línea construida y queda la real de la resistencia.
`updateAndMark.test.ts`, el snapshot de goldens y `INDEX.md` se actualizan; `pnpm parity` sigue con `Gf` S→C `ok` (1 golden) y
`OC` `ok` (2).

### 4. Goldens de login, cuenta y entrada

No era una referencia rota: los cuatro ficheros no estuvieron nunca en git (`git log --all` vacío) y el sprint 01 los dejó
`PENDIENTE-USUARIO` porque iban a salir del Flash con el oráculo. Las líneas que miran esos tests son del servidor, así que se
graban con el bot contra el Docker (decisión, anotada en `vitest.workspace.ts`): `pnpm bot login --account dctest1 --record`,
`pnpm bot login --account dctest1 --password <mala> --record` y `pnpm bot enter --account dctest1 --record`, cortados con
`oracle-proxy cut` por canal (anonimiza `#1`, contraseña e IP) y revisados con `oracle-proxy lint` (`OK 5 ficheros, 117 registros`).
`login/ok.jsonl` (15 registros, `AlK1`, `AH2;1;110;1`), `login/bad-password.jsonl` (6, `AlEf`), `account/ticket-and-list.jsonl` (8,
`ATK0` y `ALK`) y `char/select-and-enter.jsonl` (77, desde `AS38`). Con ellos pasan `reduce over golden captures` (4),
`replay ... delivers HC first`, `bot over golden captures` (2) y `golden coverage lists every prefix` (faltaba `AlE`). El snapshot
`bot-enter.golden`, desfasado desde el sprint 16 y con la nota «regenerar con -u cuando se capturen los goldens de login» en el
backlog, se regenera.

### 5. Traducciones de T8

Muestra de 40 claves con semilla fija sobre `lang-es-overrides.json` (7.198 claves), comparadas con el francés de los lotes:
ortografía, tildes, signos de apertura, marcadores (`[x,y]`, `%1`, `.fouiller`) y espacios correctos en las 40; nombres del
glosario intactos (`check --strict`: `glossary names untouched: 0 fallos`). Dos fallos de coherencia en la muestra: «Entregar
10 Hocico de Blérauve» está bien, pero «Entregar 10 Perce-Neige fresca a Éric Azaraille» deja en francés un objeto que T8 tradujo
como «Campanilla de invierno» (objeto 29401), y la misión gemela dice «Campanilla de Nieve». Un barrido de los 774 nombres de
objeto que tradujo T8 contra el resto de familias encontró 21 textos con el nombre francés (`Perce-neige`, `Friswein`, `Ortyde`,
`Mysterbe`, `Tamarin Gard`, `Zobie la mousse`) y otro contra los nombres oficiales del lang español, 3 más (`Pyrute`,
`Bar Rikain`). Se corrigen los 27 en `tools/pipeline/lang-es-manual.json` (nuevo; manda sobre los lotes), con retoques a mano de
concordancia («dos Campanillas de invierno», «la Lubina Mericana», «mi frisvino artesanal»). Lo que no cubre el barrido
(monstruos y PNJ citados en textos, genéricos como `Chacha`) queda en el backlog.

```
pnpm pipeline lang-translate merge          -> 7198/7198 claves con traducción, 0 problemas
pnpm pipeline lang-translate check --strict -> 7198/7198 (100.0 %); glossary names untouched: 0 fallos; código 0
```

`assets-out` no se regenera aquí (solo se lee); el lang español con estos 27 cambios sale en la próxima pasada de `data-lang`.

### 6. C2 ampliado por T5

`window.dc` gana `importer` (T5, documentado en `docs/ipc.md`), pero `sprint03.spec.ts` comprobaba las claves exactas y
`docs/CONTRACTS.md` no lo recogía. Se añaden `importer` a la lista esperada, el bloque de C2, los canales `dc:import:*` y una fila
en el registro de cambios de contratos.

### 7. Diario de misiones con el lang traducido

La lista del diario va por nombre: «En semant se ment» iba primero; traducida, «Sembrar mentiras» va detrás de «Primeras
armas.», que no tiene objetivos con posición. `quests position link opens the world map` no encontraba `quest-pin` y la captura
mostraba otra misión. El spec elige ahora la misión de Frigost por su nombre (`selectFrigostQuest`) antes de la captura y del
clic. `sprint29-quests` y `sprint27-encyclopedia-items` se regeneran y se revisan con Read: solo cambian textos ahora traducidos
(«Semilla de Guisante», «Lana de Boufmouth», «Kama de hielo», «Cola de Glourséleste», «La Aldea») y el orden alfabético que de
ellos depende.

## Comprobado sin hallazgos

- **Parsers nuevos** (`eL`, `ZS`, `al`, `YRC`, `GDD`, `EW`, `Gc+`, `Gc-`, `Gt`, `GDO`, `Oa`, `eUK`, `OC|`, `Gf`) contra el Java:
  formatos, signos, campos y citas `archivo:línea` correctos. `eL` reproduce el `2 << (id - 2)` de `getCompiledEmote` (el gesto 1
  no deja bit, igual que en el servidor). El despacho por prefijo más largo separa `OC|`, `OCO` y `OCK`.
- **`parseItemEffects` sin segmentos vacíos**: el Java escribe `,,` cuando un texto de stat no tiene clave conocida y también
  puede dejar una coma final; ignorarlos no cambia ningún efecto real. `OAKO`, `OCO`, `OC|` y `ASK` comparten el parser; el
  snapshot de goldens solo ganó entradas y la resistencia de T4.3 pasó con 0 `malformed`.
- **Reducers** (`mapScene`, `worldEntry`): devuelven el mismo `state` sin cambios, se vacían con cada `GDM` y con `ASK`, y `Gc-`
  quita también los equipos de sus dos bandos.
- **Ganchos de prueba de T6**: `window.__dcProtocol` y el contador de `observePacket` solo se crean con `boot.test`
  (`NODE_ENV=test`, `isTestEnv`), igual que los ganchos de Héroes; no guardan líneas `out` (credenciales) y limitan los ejemplos a
  200. `prepareDetailed` vive en el mismo objeto de pruebas. No hay canal IPC nuevo para el banco; las métricas salen de
  `electronApp.evaluate`. Los proyectos `perf` y `soak` de Playwright quedan fuera de `ui`.
- **Importador puro** (`game-core/src/import/heroesFlash.ts`): solo claves de lista blanca, `profileKey` por `parseRoster`,
  límites de `HEROES_LIMITS` al importar y al combinar, ningún acceso a credenciales.
- **Preguntas abiertas**: al día; la 5 recoge que los `falta` son 67 tras T4.3. `docs/decisions.md` regenerado.
- **Definición de HECHO**: ningún `.skip`, `.only`, `@ts-ignore` ni `TODO` nuevo en `18061718..` (más esta ronda).

## Criterios de `docs/flash-retirement.md` repetidos

| Criterio | Antes (T7) | Revisión final |
|---|---|---|
| C1 `pnpm parity` | 68 `falta`, código 1 | `428 filas; 257 ok, 33 sinGolden, 67 falta, 71 excluido, 0 desconocido`, código 1 (falta la firma del grupo B) |
| C5 resistencia | `11 unknown` (T6) | T4.3, ejecución 6: `0 unknown, 0 malformed, 0 disconnects` (se pasa al documento) |
| C6 `scan-package` | construcción de las 01:51, anterior a T4 a T6 | `pnpm release:build` nuevo (12:58) y `scan-package --all`: `OK 290 ficheros, 303827155 bytes`, código 0 |
| C8 `pnpm check` | 3.675 tests (T6) | código 0; 459 ficheros, 3.710 tests |
| C9 e2e | sin medir | `pnpm test:e2e`: 23 ficheros, 56 tests en verde; proyecto `ui` completo: ver abajo |

## Capturas Playwright del proyecto `ui` completo

| Ejecución | Resultado | Fallan |
|---|---|---|
| UI1, `5551b30e` con los arreglos 1 a 5 (la máquina grababa goldens con el bot a la vez) | 6 failed, 6 skipped, 3 did not run, 133 passed (17,9 min) | `sprint03` (hallazgo 6), `sprint29: quests journal`, `quests position link` y `sprint27-encyclopedia` (hallazgo 7), `second instance focuses existing window` y `a killed download resumes` (carga de la máquina; los 3 sin ejecutar son el resto de ese `describe` en serie) |
| Tras los arreglos 6 y 7, sueltos | `sprint27-encyclopedia` y `sprint29-quests` con `--update-snapshots`: 4 passed; `sprint03`, `sprint31-t1` y `sprint31`: 16 passed (2,6 min) | ninguno |
| UI2, completo de nuevo (`5551b30e` con los 7 arreglos) | 142 passed, 6 skipped (18,7 min) | ninguno |

Capturas regeneradas: `sprint27-encyclopedia-items-ui-linux.png` y `sprint29-quests-ui-linux.png`, revisadas con Read (solo
textos traducidos). Los 6 saltados son los SSIM contra el Flash (sin capturas del Flash).

## Estilo y mejoras opcionales (no abren ronda)

- «Combinar» en el importador resuelve los choques de atajos contra los atajos por defecto, no contra los que el usuario ya tenía
  cambiados; no rompe la carga (`parseSettings` solo corrige las acciones fijas), pero puede dejar dos acciones con la misma tecla.
  En el backlog.
- `reduceCellMark` guarda la última marca por luchador hasta el siguiente `GDM`; el Flash la borra a los pocos segundos. Sin
  consumidor todavía (H43, P2).
- `tools/release/test/scan.test.ts` (sprint 31) deja carpetas `dc-release-scan-bad-*` en el directorio temporal (35 en esta
  máquina).
- Los e2e del bot que reparten objetos esperan una pila nueva: si una ejecución anterior se interrumpe y deja la pila, la
  siguiente falla en `give` (`sprint21` y `sprint24` en la primera ejecución de hoy). Se arregló el mundo quitando del inventario de
  Dcuno las pilas 285, 289 y 311 con `destroyItem` del bot; hacer que `resetCharacter` o los propios tests las limpien evitaría
  repetirlo.
- Las traducciones de T8 conservan en francés algunos nombres de objetos propios de Demonis sin traducción oficial (`Semilla de
  Engrain`); coherente con la regla 7 del README de `lang-translate`.

## Comandos finales

```
mkfifo fifo.json; node (stat + readFile, código de HEAD)          -> size 0, colgado; exit 124 (hallazgo 1)
pnpm exec vitest run --project desktop apps/desktop/test/main/import   -> 6 passed
pnpm exec vitest run --project protocol packages/protocol/test/packets/mapExtras.test.ts
                                                  -> antes 1 failed (hallazgo 2); después 8 passed
cd server && docker compose up -d
pnpm bot login|enter --record ...; oracle-proxy cut y lint      -> OK 5 ficheros, 117 registros
pnpm exec tsx tools/bot/scripts/record-cellmark.ts              -> Gf: Gf38|358; exit 0
pnpm test:golden                                  -> antes 6 ficheros con 10 tests en rojo; después 1 failed | 10 passed
                                                     (solo `path-parity`, PENDIENTE-USUARIO)
pnpm parity                                       -> 428 filas; 257 ok, 33 sinGolden, 67 falta, 71 excluido, 0 desconocido; código 1
pnpm pipeline lang-translate merge                -> 7198/7198, 0 problemas
pnpm pipeline lang-translate check --strict       -> 7198/7198 (100.0 %), 0 fallos de glosario; código 0
pnpm release:build                                -> exit 0 (AppImage, deb, linux-unpacked)
pnpm exec tsx tools/release/src/cli.ts scan-package --all   -> OK 290 ficheros, 303827155 bytes; exit 0
pnpm --filter @dc/desktop exec electron-vite build
cd apps/desktop && xvfb-run -a pnpm exec playwright test --project=ui   -> UI1 (arriba); UI2: 142 passed, 6 skipped
pnpm test:e2e                                     -> 1.ª: 4 failed | 19 passed (sprint13 y sprint17 pasan sueltos;
                                                     sprint21 y sprint24 por pilas que dejó una ejecución interrumpida)
                                                     2.ª, tras limpiar el inventario: 23 passed, 56 tests (18,3 min)
pnpm check                                        -> exit 0; Test Files 459 passed, Tests 3710 passed
node sprints/_decisiones.cjs . && node sprints/_decisiones.cjs . --check   -> docs/decisions.md al día
docker compose stop
```

El servidor queda parado.

## Pendiente

- T7: la firma del usuario (exclusiones, diferidos, exención del cambio de mapa, criterios, fechas y pasos E1 a E10); sin ella el
  sprint queda `PARCIAL` y no hay etiqueta `v1.0.0`.
- C7: importar la carpeta real del Héroes Flash del usuario.
- `path-parity golden`: captura del oráculo con el cliente Flash (`fixtures/golden/move`).
- Windows y macOS (sprint 31, T9) y la medida de rendimiento en el PC de referencia.
- `sprints/reports/sprint-32.md` (informe del sprint): lo escribe el orquestador al cerrar.
