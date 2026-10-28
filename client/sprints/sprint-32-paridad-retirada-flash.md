# Sprint 32: paridad final con el cliente Flash, rendimiento y retirada del Flash

| Campo | Valor |
|---|---|
| Ejecutor principal | OPUS (revisión de paridad por panel, decisión de huecos y plan de retirada: criterio que cierra el producto) + SONNET (inventarios automáticos de protocolo y de pantallas, banco de rendimiento, prueba de resistencia de 8 héroes, importador de los datos del Héroes Flash) |
| Revisión | OPUS final; T1, T2, T4, T5 y T6 (spec cerrada) pasan directas con sus checks en verde; T3 y T7 son de OPUS y las firma el usuario |
| Depende de | Todos los sprints 00 a 31 con informe `HECHO` (o `PARCIAL` con sus huecos en `docs/backlog.md`) |
| Carril | Serie (cierre) |
| Acerca al modo Héroes | Cierre: la prueba de resistencia con 8 héroes y el importador del equipo guardado en el Héroes Flash son las dos piezas que permiten dejar el Flash |

## Objetivo

Al terminar hay pruebas, no afirmaciones, de que el cliente nuevo puede sustituir al Flash: una tabla de paridad del protocolo generada por script (cada prefijo que manda o acepta Demonis, con su parser o emisor, su golden y su estado), una tabla de paridad de pantallas frente a la interfaz AS2 del Flash revisada con capturas, un banco de rendimiento con presupuestos y línea base, una prueba de resistencia de 8 héroes durante 30 minutos sin paquetes desconocidos ni desconexiones, un importador de los equipos, preferencias y atajos guardados por el Héroes Flash y un plan de retirada firmado por el usuario. Se comprueba con `pnpm parity`, `pnpm perf -- --compare`, `pnpm soak -- --heroes 8 --minutes 30`, `pnpm test:e2e`, `pnpm test:ui` y los documentos de `docs/parity/`.

## Contexto mínimo

### Fuentes de la paridad

- **Protocolo**: catálogos P §4 (cliente → servidor, despachador `game/GameClient.java:165-329`) y P §5 (servidor → cliente, sobre todo `common/SocketManager.java`), tabla maestra de D §1 (paquetes propios `Y*`, `Z*`, `x*`, `Or*`, `Gm`, `HS`…) y diferencias de dialecto de P §6. Familias de `kind` de C3: `login`, `account`, `char`, `map`, `actor`, `move`, `fight`, `chat`, `item`, `stats`, `spell`, `exchange`, `dialog`, `party`, `friends`, `guild`, `quest`, `job`, `mount`, `house`, `zaap`, `conquest`, `info`, `basic`, `demonis`, `heroes`.
- **Reglas de despacho** (P §5, VERIFICADO `dofus/aks/DataProcessor.as`): el Flash mira `charAt(0)`, `charAt(1)` y `charAt(2) == 'E'` como error (`AlE`, `ASE`, `PIE`, `EBE`). Nuestro `parseServer` busca el prefijo más largo de `PACKET_TABLE` (C3). Un paquete que acaba en `unknown` es un hueco de paridad salvo exclusión firmada.
- **No-op del servidor** (P §6, `GameClient.java:300-322, 2186-2193`): `k…`, `z…`, `I…` (`Ir`), `BK` (responde `BN`), `BR`, `Ai`, `Ap`, `HT`. No se implementan; van a exclusiones con ese motivo.
- **Pantallas del Flash**: clases `dofus.graphics.gapi.ui.*` del AS2 descompilado (`.pipeline-cache/loader_as`, sprint 05 T1 paso 5, con FFDec) y exports `UI*` de `loader.swf` (326, A §8.4). Capturas de referencia: `Demonis/docs/screenshots/*.png` (administración, clases modernas y secundarias, enciclopedia, forjamagia moderna, Frigost, HDV moderno, modo Héroes, logros) y `fixtures/visual/flash/` (guion `docs/visual-capture.md`, sprint 12).
- **Presupuesto de rendimiento** (A §9.10): mapa con 20 sprites animados y 3 hechizos a la vez a 1920×1080 a 60 fps estables en la máquina de referencia.

### Datos del Héroes Flash que se importan (D §2.5, §2.7; VERIFICADO en `Demonis/03-retro/heroes/*.cjs`, funciones citadas en D)

| Fichero del Héroes Flash | Contenido | Destino en este cliente (C2) | Validador |
|---|---|---|---|
| `saved-team.json` | `{version:1, schemaRevision:2, slots:[{profileKey,label}], compositions:[…]}` | `heroes.roster` | sprint 19, `persistence.ts` |
| `team-preferences.json` | `{version:1, selected, master, groups, loot, follow:{enabled,resume,formation,graphics,members}}` | `heroes.preferences` | sprint 19 |
| `heroes-controls.json` | atajos de Héroes (D §2.5) | `heroes.controls` | sprint 19, `cleanControls` |
| `shared-preferences.json` | opciones de la lista blanca `OPTION_KEYS` (incluye `DemonisHideFightResult`, `DemonisHideLevelPopup`, `DemonisFightCreatures`, `FightAnimations`) y atajos nativos `<ACCIÓN>_(MAIN\|ALT)` con forma `{s,a,k,c,i}` | `settings` (`combat.*` y `shortcuts`) | sprint 30, `parseSettings` y `validateBindings` |

- Los `profileKey` del Héroes Flash son los mismos que usa este cliente (`primary-1`, `secondary-2` … `secondary-8`, sprint 19; `PROFILE_KEY_RE` del sprint 03).
- **El Héroes Flash no guarda contraseñas** (D §2.7): el importador no importa credenciales; el usuario las introduce una vez en el panel Héroes.
- La carpeta de datos del Héroes Flash no está documentada: T5 la localiza leyendo `Demonis/03-retro/heroes/*.cjs` (dónde llama a `app.getPath(...)`) y la anota con el nombre de la función.

### Estados de una fila de paridad

| Estado | Significado | ¿Bloquea la retirada? |
|---|---|---|
| `ok` | Parser o emisor con test y al menos un golden | No |
| `sinGolden` | Implementado y con test unitario, sin captura real | No, si es `S→C` raro; sí si aparece en los escenarios grabados |
| `falta` | Demonis lo usa y no hay parser o emisor | Sí, salvo exclusión firmada |
| `excluido` | No se implementa por un motivo de `docs/parity/exclusions.json` | No |
| `desconocido` | Visto en una captura o en la prueba de resistencia como `unknown` | Sí |

## Entregables

| Ruta | Qué es |
|---|---|
| `packages/protocol/src/registry/outRegistry.ts` | `OUT_REGISTRY`: emisor → prefijo (ampliación de C3) |
| `tools/bot/scripts/parity/{protocol,catalog}.ts` | Inventario de protocolo |
| `docs/parity/{server-packets.json,client-packets.json,exclusions.json}` | Catálogos de referencia y exclusiones |
| `docs/parity/protocol.md` | Tabla generada (no se edita a mano) |
| `tools/pipeline/src/stages/ui-inventory.ts`, `docs/parity/panels-map.json`, `docs/parity/panels.md` | Inventario de pantallas del Flash y su correspondencia |
| `docs/parity/review.md` | Revisión de paridad por pantalla (OPUS) |
| `apps/desktop/e2e/perf/*.spec.ts`, `docs/parity/performance.md`, `docs/parity/perf-baseline.json` | Banco y línea base |
| `tools/bot/e2e/soak.e2e.ts` | Resistencia de 8 héroes |
| `apps/desktop/src/main/import/heroesFlash.ts`, `packages/game-core/src/import/heroesFlash.ts` | Importador del Héroes Flash |
| `docs/flash-retirement.md` | Plan de retirada con criterios de salida |
| `sprints/reports/sprint-32.md` | Informe |

## Tareas

### T1: inventario de protocolo y tabla de paridad (SONNET, script con salida determinista)

- **Lectura:** este sprint, «Fuentes de la paridad» y «Estados»; P §4, §5 y §6 (solo las tablas); D §1; C3.
- **Pasos:**
  1. `OUT_REGISTRY` en `@dc/protocol`: lista `{ path: "game.ticket", prefix: "AT", dir: "out" }` de todos los emisores de `out` (ampliación de C3). Test: cada emisor de `out` está en el registro y su salida empieza por el prefijo declarado.
  2. `catalog.ts`: extrae de las tablas Markdown de P §4 (columna «Prefijo»), P §5 (columna «Paquete») y D §1 (columna «Prefijo») los prefijos entre comillas invertidas, separando los que vienen con `/` (`ZS / ZC / al` → tres filas), con su fichero Java y línea. Escribe `docs/parity/server-packets.json` y `client-packets.json` ordenados por prefijo (`{ prefix, dir, family, java, note }`). Revisión a mano de los casos dudosos (prefijos con texto como `GA (rol)`), anotada en el informe.
  3. Comprobación cruzada con el Java: busca en `../Demonis/02-game/src` las cadenas literales de envío (`send(`, `GAME_SEND_*`, `SocketManager.send`) y lista los prefijos de 2 o 3 letras que no están en el catálogo como «candidatos» en el informe (no entran solos en la tabla).
  4. `protocol.ts` (`pnpm parity`): cruza catálogos, `PACKET_TABLE`, `OUT_REGISTRY`, `fixtures/golden/**` (líneas por prefijo y dirección) y `fixtures/scenarios/**` (prefijos que acaban en `unknown`); escribe `docs/parity/protocol.md`: por familia, filas `prefijo, dir, Java, parser o emisor, goldens (n), estado`, y un resumen `familia: ok/sinGolden/falta/excluido/desconocido`. Termina con código 1 si hay `falta` o `desconocido` no excluidos, o si una exclusión no tiene motivo.
  5. `exclusions.json` inicial con los no-op de P §6 y los que el informe proponga (`{ prefix, dir, reason, signedBy: null }`); `signedBy` lo rellena el usuario en T7.
- **Checks nombrados:** `outRegistry covers every out emitter`, `catalog splits slash separated prefixes`, `parity table is deterministic` (dos ejecuciones, mismo fichero), `parity exits 1 on unexcluded falta` (catálogo de prueba), `pnpm parity` con la salida resumida en el informe.
- **Test primero:** no.

### T2: inventario de pantallas del Flash (SONNET, extracción sin criterio visual)

- **Lectura:** este sprint, «Fuentes de la paridad»; sprint 05, T1 paso 5 (descompilado del loader); lista de ventanas del cliente (`grep -r "<Window id=" packages apps`).
- **Pasos:**
  1. Etapa `ui-inventory` en `tools/pipeline`: lista las clases de `.pipeline-cache/loader_as/scripts/dofus/graphics/gapi/ui/**` y los exports `UI*` de `loader.swf`; escribe `assets-out/_build/ui-inventory.json` (`{ class, file, exports: [] }` ordenado).
  2. `docs/parity/panels-map.json`: por clase, `{ class, ours: "<id de Window o pantalla>" | null, sprint, screenshot: "<ruta>" | null, status: "hecho" | "parcial" | "falta" | "noAplica", note }`. Primera pasada automática por coincidencia de nombre (por ejemplo `Inventory` → `inventory`, `Options` → `options`); lo que no coincida queda `ours: null` y `status: "falta"` para T3.
  3. `docs/parity/panels.md` generado desde el mapa con totales por estado.
- **Checks nombrados:** `ui-inventory: same output twice`, `panels-map has one row per Flash ui class`, `panels.md totals match map`.
- **Test primero:** no.

### T3: revisión de paridad por pantalla y decisión de huecos (OPUS, criterio de producto)

- **Lectura:** `docs/parity/panels.md` y `protocol.md` (T1 y T2); `Demonis/docs/screenshots/*.png`; `docs/visual-capture.md`; informes de los sprints 15 a 31 (secciones de desviaciones).
- **Pasos:**
  1. Completa `panels-map.json`: cada clase sin pareja recibe pantalla, `noAplica` con motivo (por ejemplo, tutoriales retirados, Kolizeo y Almanax que Demonis no tiene, D §3.20) o `falta`.
  2. Para cada pantalla `hecho` o `parcial`: captura propia en modo réplica y referencia del Flash (si falta, la lista va al usuario con el guion de `docs/visual-capture.md`); lista de comprobación de comportamiento: estados (vacío, cargando, error, normal, deshabilitado), teclado, tooltips, textos en español y cambio de héroe. Resultado en `docs/parity/review.md` con un hueco por fila y gravedad: **P0** (impide jugar o pierde datos), **P1** (molesto, hay alternativa), **P2** (cosmético).
  3. Revisa `protocol.md`: cada `falta` recibe gravedad o propuesta de exclusión con motivo.
  4. Si hay más de 10 huecos P0 o alguno necesita más de un día, para y escala al usuario con la lista (el sprint queda `PARCIAL`).
- **Checks nombrados:** `docs/parity/review.md` sin pantallas sin revisar; cada P0 con una tarea en T4 o una decisión del usuario; capturas emparejadas en `fixtures/visual/parity/`.
- **Test primero:** no.

### T4: corrección de huecos P0 (ejecutor según el tipo de hueco: SONNET protocolo, reducers y paneles; OPUS renderer y combate)

- **Lectura:** la fila de `review.md` del hueco; el sprint dueño de esa parte (su contexto y la tarea correspondiente); `AGENTS.md` (un bug se convierte en test antes de corregirlo).
- **Pasos:** por cada P0, una subtarea `T4.<n>` con su ejecutor y una línea de motivo, anotada en el informe: test que falla (golden, escenario o componente) con su salida en rojo, corrección, test en verde. Los P1 y P2 van a `docs/backlog.md` con su gravedad.
- **Checks nombrados:** por subtarea, el test nuevo en verde; `pnpm parity` sin `falta` ni `desconocido` no excluidos.
- **Test primero:** sí (cada hueco corregido es un bug).

### T5: importador del Héroes Flash (SONNET, conversión con validadores existentes)

- **Lectura:** este sprint, «Datos del Héroes Flash que se importan»; sprint 19, `persistence.ts` y `controls.ts`; sprint 30, `parseSettings`, `validateBindings` y registro de atajos (columna Flash); `Demonis/03-retro/heroes/*.cjs` (solo para localizar la carpeta y los nombres de fichero).
- **Pasos:**
  1. Localiza la carpeta de datos del Héroes Flash (función y ruta en el informe).
  2. `game-core/src/import/heroesFlash.ts` (puro): `importHeroesFlash(files: Record<string, unknown>) → { roster, preferences, controls, settingsPatch, report: [{ file, imported, skipped: [{ path, reason }] }] }`. Pasa cada parte por el validador de su sprint; los atajos nativos `<ACCIÓN>_(MAIN|ALT)` se traducen a las acciones del registro del sprint 30 por su `flashId` y el `keyCode` Flash a `canonicalKey` con la tabla de keyCodes de la distribución 3 de `SSK`; lo que no se puede traducir se salta con motivo.
  3. `main/import/heroesFlash.ts`: lee los cuatro ficheros (solo lectura, tamaño máximo 1 MB cada uno), llama al importador y escribe en `store` solo con confirmación del renderer. Si ya hay datos en este cliente, el usuario elige «Reemplazar» o «Combinar» (combinar: composiciones por nombre, sin pasar de los límites del sprint 19).
  4. Entrada de UI mínima: botón «Importar desde el Héroes anterior» en la pestaña de composiciones del panel Héroes (sprint 19) que abre un `Dialog` con el informe (`PENDIENTE-UI` si necesita maquetación; la recoge SONNET).
- **Checks nombrados:** `import keeps compositions within limits`, `import refuses composition without primary`, `import maps native shortcut by flashId`, `import skips unknown option with reason`, `import never touches secrets`, `import merge keeps existing names`.
- **Test primero:** no.

### T6: banco de rendimiento y prueba de resistencia (SONNET, medidas por comando)

- **Lectura:** este sprint, «Presupuesto de rendimiento»; `docs/TESTING.md` (modo réplica); `ReplayTransport` (sprint 03); Playwright `_electron`.
- **Pasos:**
  1. Escenarios de réplica (de `fixtures/scenarios`, o grabados con el bot si faltan): `perf-map-busy` (mapa con 20 actores animados y 3 hechizos en bucle), `perf-fight-16` (pelea con 16 luchadores), `perf-heroes-8` (8 sesiones; el mundo dibuja la activa; cambio de héroe cada 10 s).
  2. `apps/desktop/e2e/perf/*.spec.ts` a 1920×1080: tiempos de fotograma por `requestAnimationFrame` durante 60 s (p50, p95, p99), `app.getAppMetrics()` (CPU y memoria por proceso), arranque en frío hasta la pantalla de login (assets instalados) y cambio de mapa (del `GDM` al primer fotograma pintado, p95 de 20 cambios).
  3. Presupuestos (ver pregunta 2): `perf-map-busy` p95 ≤ 16,7 ms; `perf-fight-16` p95 ≤ 20 ms; `perf-heroes-8` p95 ≤ 20 ms y cambio de héroe ≤ 150 ms; arranque ≤ 3 s; cambio de mapa ≤ 250 ms; memoria total ≤ 1,5 GB con 8 sesiones. `pnpm perf -- --compare` falla si una medida empeora más de un 10 % frente a `perf-baseline.json` o supera su presupuesto. Datos de la máquina (CPU, GPU, RAM, Windows) en `performance.md`.
  4. Referencia del Flash (opcional, la lanza el usuario): `tools/bot/scripts/measure-processes.ts` muestrea cada segundo CPU y memoria de los procesos del Héroes Flash durante 5 minutos con 8 cuentas; la tabla comparativa va a `performance.md`.
  5. `tools/bot/e2e/soak.e2e.ts` (`pnpm soak -- --heroes 8 --minutes 30`): 8 cuentas `dctest1`…`dctest8` contra Demonis local, grupo y maestro (sprint 20), seguimiento por 10 mapas, una pelea compartida contra un grupo de monstruos, cambio de héroe cada 30 s. Falla si hay un `unknown` no excluido, un `malformed`, una desconexión no pedida, un error en el log del `main` o si la memoria del renderer crece más de un 10 % entre el minuto 10 y el 30. Deja el mundo como estaba (`resetCharacter()` por cuenta).
- **Checks nombrados:** `pnpm perf -- --compare` en verde (tabla en el informe); `pnpm soak -- --heroes 8 --minutes 30` → `0 unknown, 0 malformed, 0 disconnects`.
- **Test primero:** no.

### T8: traducir al español las claves del lang que vienen en francés (HAIKU, traducción por lotes con revisión de muestra)

Deuda abierta el 21-oct-2026 por decisión del usuario. El contenido propio de Demonis (hechizos,
efectos, misiones, mapas, objetos, diálogos y textos nuevos) solo viene en el lang francés del pack
1.8.102; `data-lang` lo copia en francés en el español (`fillMissing`, `tools/pipeline/src/data/lang.ts`),
y el manifiesto de `assets-out/lang/es/` dice cuántas claves de cada familia se copiaron
(`filledFromFr`; en la pasada del 21-oct-2026, 14.187 claves en 15 familias).

- **Lectura:** `assets-out/lang/es/manifest.json` (`filledFromFr`); `tools/pipeline/src/data/lang.ts`
  (`fillMissing`); `docs/research/03-pipeline-assets.md` §5 (estructura del lang).
- **Pasos:**
  1. Etapa `lang-translate` en el pipeline: lista las claves que `fillMissing` copió del francés, las
     traduce por lotes con Haiku (glosario fijo de nombres propios de Dofus que no se traducen:
     clases, zonas, monstruos con nombre oficial en español del lang) y guarda el resultado en
     `tools/pipeline/lang-es-overrides.json` (versionado, revisable a mano).
  2. `data-lang` aplica `lang-es-overrides.json` después de `fillMissing`; una clave traducida a mano
     manda sobre la de Haiku.
  3. Revisión: una muestra de 200 claves al azar la lee el usuario (o OPUS) antes de dar la etapa
     por buena; los nombres propios se comprueban contra el glosario.
- **Checks nombrados:** `lang-translate: all filled keys have a Spanish override` (ninguna clave de
  `filledFromFr` sin traducción); `lang-translate: glossary names untouched`.
- **Test primero:** no.

### T7: plan de retirada del Flash y cierre (OPUS, decisión que firma el usuario)

- **Lectura:** `docs/parity/*` (T1 a T6); `AGENTS.md` (regla 1 y regla 3); `docs/release.md` (sprint 31); D §2.7.
- **Pasos:**
  1. `docs/flash-retirement.md` con: (a) **criterios de salida** comprobables (`pnpm parity` sin bloqueos, `review.md` sin P0, `perf --compare` y `soak` en verde, `release scan-package` en verde, importador probado con los ficheros reales del usuario); (b) lo que cambia **fuera de este repo**, como lista de pasos para el equipo de Demonis que el usuario aprueba uno a uno (enlace de descarga de la web, textos de ayuda, canal de Discord; nada en `../Demonis` se toca sin permiso, regla 3); (c) convivencia: periodo en el que las dos descargas existen y cómo se ocultará la del Flash; (d) vuelta atrás: qué hacer si aparece un P0 tras la retirada (republicar el canal anterior, sprint 31, y volver a enseñar la descarga del Flash); (e) anuncio a los jugadores en español y en francés, sin tecnicismos.
  2. Dentro de este repo: `tools/oracle-proxy` y el cliente Flash quedan **solo como herramienta de desarrollo** para grabar goldens nuevos (se documenta en `tools/oracle-proxy/README.md`); `fixtures/golden` queda como referencia congelada; ningún runtime ni instalador depende del Flash (lo prueba `scan-package`).
  3. Firma del usuario: exclusiones de `exclusions.json` (`signedBy`), criterios de salida y fecha. Sin firma, el sprint queda `PARCIAL` con todo lo demás hecho.
  4. Commit `sprint-32: paridad final` y etiqueta `v1.0.0` solo con la firma.
- **Checks nombrados:** `docs/flash-retirement.md` con los cinco apartados; `exclusions.json` sin `signedBy: null`; los comandos de los criterios de salida en verde, con su salida en el informe.
- **Test primero:** no.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| `outRegistry covers every out emitter` | `packages/protocol/test/registry/outRegistry.test.ts` | Emisores declarados |
| `catalog *`, `parity *` | `tools/bot/test/parity/*.test.ts` | Inventario de protocolo |
| `ui-inventory *`, `panels-map *` | `tools/pipeline/test/ui-inventory.test.ts` | Inventario de pantallas |
| Tests de cada subtarea de T4 | Junto al código corregido | Huecos P0 |
| `import *` | `packages/game-core/test/import/heroesFlash.test.ts` | Importador |
| Banco `perf/*` | `apps/desktop/e2e/perf` | Presupuestos y regresiones |
| `soak` | `tools/bot/e2e/soak.e2e.ts` | 8 héroes, 30 minutos |

## Criterios de aceptación

```bash
pnpm check
pnpm parity                                   # resumen por familia; código 0
pnpm test:e2e                                 # todos los e2e del bot en verde
pnpm test:ui                                  # todos los e2e y capturas de la app en verde
pnpm perf -- --compare                        # dentro de presupuesto y sin regresiones > 10 %
pnpm soak -- --heroes 8 --minutes 30          # 0 unknown, 0 malformed, 0 disconnects
pnpm --filter @dc/release start scan-package --dir apps/desktop/dist/linux-unpacked   # OK (o la carpeta *-unpacked de la plataforma)
```

Además: `docs/parity/review.md` sin P0 abiertos y `docs/flash-retirement.md` firmado.

## Fuera de alcance

- Funciones que el Flash tiene y Demonis no usa (Kolizeo, Almanax, tienda dentro del juego; D §3.20): exclusiones, no paridad.
- Mejoras P1 y P2 de la revisión: `docs/backlog.md`.
- Cambios en el servidor Demonis o en su web: solo como pasos propuestos en `docs/flash-retirement.md`, con permiso del usuario.
- Paquetes de Windows y macOS construidos en su máquina: los cubre el sprint 31 (T9, pendiente de plataforma).

## Trampas conocidas

- **El catálogo no es la verdad**: P y D pueden olvidar prefijos; por eso T1 cruza con las cadenas del Java y con los `unknown` de las capturas y de la prueba de resistencia.
- **`GA` y `GM` son muchos paquetes**: la paridad de `GA` va por tipo de acción (P §4.7.1) y la de `GM` por tipo de entrada (P §5.1.1), no solo por prefijo.
- **Paquetes partidos por `\0` interno** (`GM|+…\0GM|+…`, `GTL…\0`; P §5): las líneas vacías no son `unknown`.
- **`BN` es un ack** genérico, no un hueco.
- **Rendimiento en réplica frente a real**: la réplica no tiene latencia de red; el banco mide render y reducers, y la prueba de resistencia mide el sistema completo.
- **Perfiles de Héroes**: el importador nunca escribe `secrets`; si un `profileKey` no cumple `PROFILE_KEY_RE`, se salta con motivo.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | ¿Fecha y forma de retirar el cliente Flash de la descarga pública de Demonis (convivencia, aviso a los jugadores, vuelta atrás)? | Alto, diferida por el usuario al sprint 32 (10-oct-2026) | Bloquea T7 pasos 3 y 4: sin firma, el sprint cierra `PARCIAL` con los criterios de salida medidos. T7 deja la propuesta en `docs/flash-retirement.md` (fases 0 a 3 de 2, 4 y 4 semanas, pasos E1 a E10, vuelta atrás y anuncio en español y francés) y la lista exacta en su sección «Para firmar». Firmado (28-oct-2026, por delegación del usuario, heurística): sin jugadores no hay convivencia; fase 3 al repetir C4 y C6 en Windows, sin fecha fija (`docs/flash-retirement.md`, «Firmas») |
| 2 | Presupuestos de rendimiento (p95 ≤ 16,7 ms en mapa, ≤ 20 ms en pelea y con 8 héroes, 1,5 GB) y máquina de referencia | Bajo | Esos valores en el PC del usuario; se ajustan con la primera medida y se anotan en `performance.md` |
| 3 | ¿Qué exclusiones de protocolo se aceptan (prismas y conquista, panel `w*` heredado, bestiario antiguo `X*`, títulos `Xt/XT`)? | Bajo | Las propone T3 con motivo; las firma el usuario en T7 junto al resto. Decisión por heurística (T7, 28-oct-2026, usuario ausente): se recomienda firmar las 72 entradas de `exclusions.json` (grupos A1 a A5 de «Para firmar»); siguen con `signedBy: null` hasta la firma. Firmado (28-oct-2026, por delegación del usuario, heurística): las 72 firmadas |
| 4 | ¿Se importan también las composiciones de QuickSets (`quickSets` en `saved-team.json`) aunque el plan `quickset` del sprint 20 no las use todas? | Bajo | Sí, se importan tal cual dentro de los límites del sprint 19 |
| 5 | ¿Las 68 filas `falta` de gravedad P1 y P2 de `docs/parity/review.md` se aceptan como exclusiones diferidas para que `pnpm parity` salga en 0 sin implementarlas? (T3) | Bajo | No: siguen `falta` y van al backlog; el usuario decide en T7 cuáles se difieren con firma. Decisión por heurística (T7, 28-oct-2026, usuario ausente): siguen `falta` (sin exclusiones sin firma) y los 42 huecos P1 y P2 están en `docs/backlog.md`; se propone diferir los 68 (67 tras T4.3, que implementó `Gf` S→C; revisión final) con motivo `Diferido`, con H15, H04 y H17 como condición para ocultar el Flash (fase 2) y H16 y H21 para retirarlo (fase 3); grupo B de «Para firmar». Firmado (28-oct-2026, por delegación del usuario, heurística): los 67 diferidos con firma en `exclusions.json`; `pnpm parity` en código 0 |
| 6 | (T6) ¿Vale que `perf-map-busy` sea una pelea de 20 luchadores (los hechizos solo se dibujan en pelea), que `perf-heroes-8` y la resistencia usen la app con Demonis real (la réplica solo reproduce una sesión) y que la resistencia viva en `apps/desktop/e2e/perf/soak.long.ts` (necesita Playwright; el CLI es `tools/bot/scripts/soak.ts`) en lugar de `tools/bot/e2e/soak.e2e.ts`? | Bajo | Sí a las tres; anotado en el informe de T6 y en `docs/TESTING.md` |
| 7 | (T6) El cambio de mapa (p95 de 20) mide 244 a 259 ms frente a los 250 ms del presupuesto en la Ally: ¿se perfila (de 100 a 120 ms son de la escena, el resto está antes) o se sube el tope? | Bajo | Presupuesto sin cambiar y firma en `waivers` de `docs/parity/perf-baseline.json`; decide T3 o T7. Decisión por heurística (T7, 28-oct-2026, usuario ausente): presupuesto sin cambiar y exención provisional hasta medir en el PC de referencia del usuario; si allí pasa de 250 ms, se perfila antes de la fase 1 (backlog, «Sprint 32, T6»); grupo C de «Para firmar». Firmado (28-oct-2026, por delegación del usuario, heurística): exención hasta medir en el PC de referencia |
| 8 | (T6) Tras T4.1 y T4.2 la resistencia deja 11 `unknown` en 2 familias: `OC\|` (`GAME_SEND_UPDATE_ITEM`; el registro solo tiene `OCO`) y `Gf` (`falta` en `protocol.md`): ¿se implementan o se excluyen con motivo? | Bajo (lo decide T3 con el inventario de T1) | `tools/bot/e2e/soak-excluded.json` vacío: la prueba falla hasta que se implementen o T7 firme la exclusión. Decisión por heurística (T7, 28-oct-2026, usuario ausente): se implementan (T4.3: `OC\|` y `Gf` S→C) y se relanza la resistencia; no se propone excluirlos porque llegan en juego normal |
| 9 | (T5) Forma exacta del campo `c` de los atajos nativos (bit 4 = Alt es INFERIDO) y de las composiciones del Héroes Flash real: ¿vale la forma deducida de `roster-store.cjs`, `team-preferences.cjs` y `shared-preferences.cjs`? | Bajo | Sí, provisional; se confirma con la primera importación de los ficheros reales del usuario (criterio C7 de `docs/flash-retirement.md`) y, si difiere, el importador salta lo que no entienda con motivo |
| 10 | (T3) Gravedad de los paquetes S→C que acaban en `unknown` | Bajo | P0 aunque no impidan jugar: bloquean «0 unknown» de la prueba de resistencia y `pnpm parity`. Su parte visible (espadas, objetos en el suelo, gestos) es P1 o P2. T3 la anotó a mano en «Firmadas» de `docs/decisions.md` sin firma; T7 la pasa aquí para que la regeneración no la pierda (la de los huecos P1 y P2 es la pregunta 5) |
