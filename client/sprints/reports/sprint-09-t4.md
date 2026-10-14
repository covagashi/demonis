HECHO

# Informe sprint 09, T4: máquina de efectos (`packages/effects-vm`)

Estado `HECHO` tras la revisión de OPUS (`s09_vmreview`, sección final). Ejecutor: SONNET
(`s09_vm`), rama `main` de `demonis-cliente`. Solo T4; T2 va en paralelo en `demonis-cliente-a` y no se ha
tocado, ni se ha hecho T3 salvo lo mínimo para tener el IR de entrada (ver "Desviaciones").

## Qué se hizo

Paquete nuevo `@dc/effects-vm` (TS puro, sin dependencias de runtime, sin `node:*` en `src/`). Es el
puerto de `tools/pipeline/src/spells/spike/vm.ts` con la semántica del ADR 0001 sin cambios, repartido
en los ficheros que pide el sprint:

| Fichero | Contenido |
|---|---|
| `src/vm.ts` | Clase `Effect` y `createEffect`: paso, ganchos `setOnInit`/`setOnEnterFrame`, líneas de tiempo (`place`/`modify`/`remove`/`do`), intérprete de los 59 opcodes del IR, funciones, `attachMovie`/`duplicateMovieClip`/`removeMovieClip`/`gotoAnd*`, `SOMA`, `GAC`, corte de 1.200 pasos |
| `src/clip-tree.ts` | `AsObj`, `AsFunc`, `Clip`, `Leaf`, `renderLeaves` (hojas en orden de pintado con matriz, color y máscaras), `nodeBounds` |
| `src/props.ts` | Propiedades de display (`_x`, `_alpha` en 8.8, `_rotation`...) y acceso a miembros |
| `src/convert.ts` | Conversiones por versión de SWF (`Add2`, NaN, mayúsculas con `caseInsensitive`) |
| `src/math.ts` | Matrices, `Math.*` de AS, `numToStr` |
| `src/rng.ts` | `mulberry32` |
| `src/types.ts`, `src/ir.ts`, `src/index.ts` | API pública (`EffectInputs`, `VisibleClip`, `EffectEvent`, `HostApi`, `MAX_STEPS`), tipos del IR copiados de `spike/ir.ts`, exportaciones |

API (ADR 0001, "Salida y API"): `createEffect(program, {level, angle, displayType, seed, params?, cellFrom?,
cellTo?, x?, y?}) -> Effect`; `effect.setOnInit(hook)`, `effect.setOnEnterFrame(hook)` con
`api.setProp/getProp/call`; `effect.step() -> {clips: VisibleClip[], events: EffectEvent[], done}`;
`VisibleClip = {piece, m, cx?, mask?, masks?}`; eventos `end`, `remove`, `sound`, `timeout`. `effect.diag`
expone instrucciones, métodos sin resolver y avisos (los tests lo usan).

Tests:

| Fichero | Tests |
|---|---|
| `packages/effects-vm/test/unit.test.ts` | `Add2 concatenates when one side is a string`, `GotoFrame2 with play flag`, `SWF 6 identifiers are case insensitive`, `random is deterministic for a seed` |
| `packages/effects-vm/test/behavior.test.ts` (extra) | eventos `sound`/`end`/`remove` en orden, `timeout` a los 1.200 pasos con `x`/`y` de entrada, ganchos del anfitrión |
| `packages/effects-vm/test/rc/traces.rc.test.ts` (proyecto `effects-vm-rc`) | `5 spike effects match the approved golden traces`, `every procedural effect finishes or ends before 1200 steps` |
| `packages/effects-vm/test/support/{programs,scenarios}.ts` | Constructor de programas mínimos; copia de `spike/scenarios.ts` (entradas, lógica por displayType 20/21, 30/31, 40/41, formato de traza) adaptada a `createEffect` |

## Test primero (rojo antes de implementar)

Con solo `src/ir.ts` y un `src/index.ts` provisional que lanza `pendiente` en `createEffect` y `mulberry32`:

```text
$ npx vitest run --project effects-vm
 ❯  effects-vm  test/unit.test.ts (4 tests | 4 failed) 9ms
   × AVM1 semantics > Add2 concatenates when one side is a string 6ms        → pendiente
   × AVM1 semantics > GotoFrame2 with play flag 1ms                           → pendiente
   × AVM1 semantics > SWF 6 identifiers are case insensitive 0ms              → pendiente
   × AVM1 semantics > random is deterministic for a seed 0ms                  → pendiente
 Test Files  1 failed (1)   Tests  4 failed (4)
```

(Antes de ese paso, sin `src/index.ts`, el fichero ni cargaba: `Cannot find module '../src/index'`.) Tras
implementar:

```text
$ npx vitest run --project effects-vm
 ✓  effects-vm  test/unit.test.ts (4 tests) 6ms
 ✓  effects-vm  test/behavior.test.ts (3 tests) 22ms
 Test Files  2 passed (2)   Tests  7 passed (7)
```

## Comandos y salidas

```text
$ npx tsx src/spells/spike/run.ts programs        # en tools/pipeline: IR de los 145 en assets-out/_build/review/spells/programs/
programs: 145 en ...\assets-out\_build\review\spells\programs

$ npx vitest run --project effects-vm-rc
 ✓  effects-vm-rc  test/rc/traces.rc.test.ts (2 tests) 19344ms
   ✓ effects-vm traces > every procedural effect finishes or ends before 1200 steps  19217ms
 Test Files  1 passed (1)   Tests  2 passed (2)
```

- `5 spike effects match the approved golden traces`: los resúmenes sha1 por paso de `2906`, `1203`, `2900`, `101` y
  `1013` son idénticos a `tools/pipeline/test/rc/fixtures/spells-spike-golden.json` (mismos `doneAt` y `endAt`,
  mismo número de pasos). El puerto no cambia el comportamiento de la máquina del spike.
- `every procedural effect finishes or ends before 1200 steps`: 145 efectos por 3 semillas (7, 8, 9) por 4 ángulos
  (0, 90, 180, 270) con el displayType por exports = **1.740 de 1.740** acaban o llaman a `end`; 1.692 se borran con
  `remove` y 1.188 llaman a `end` (las mismas cifras que midió el spike). Además comprueba que no hay avisos
  `getProperty<n>`/`setProperty<n>` ni `queueOverflow` (propiedades o colas sin implementar).
- `pnpm check`: ver sección siguiente.

## `pnpm check`

```text
$ pnpm check
Checked 403 files in 238ms. No fixes applied.            (biome)
(tsc --noEmit por paquete, sin errores)
no dependency violations found (397 modules, 1348 dependencies cruised)
Test Files  94 passed (94)   Tests  598 passed (598)    (exit 0; los 2 proyectos *-rc quedan fuera)
```

## Entregables fuera del paquete

| Ruta | Cambio |
|---|---|
| `vitest.workspace.ts` | Proyectos `effects-vm` (unitario) y `effects-vm-rc` (RC, `test/rc/**/*.rc.test.ts`); `unit()` excluye `test/**/*.rc.test.ts` |
| `package.json` | `pnpm check` filtra `--project '!*-rc'` (con dos filtros negativos Vitest 3.2.7 hace la unión y ejecutaba también los RC; comprobado con `vitest list`) |
| `.dependency-cruiser.cjs` | Reglas `effects-vm-sin-internas`, `effects-vm-sin-frameworks`, `effects-vm-sin-node` (solo `src/`, los tests RC leen ficheros) y `effects-vm` en `paquetes-sin-net-node` |
| `pnpm-lock.yaml` | Importador `packages/effects-vm` (`@types/node` 24.19.0 ya fijado) |
| `tools/pipeline/src/spells/spike/run.ts` | Comando `programs`: escribe los 145 `program.json` en `BUILD/review/spells/programs/` e `index.json` (lo mínimo de T3 para tener la entrada; T3 lo sustituye por `OUT/spells/<gfx>/program.json`, con `DC_PROGRAMS_DIR`) |

## Desviaciones y decisiones provisionales del orquestador

1. **Los tests RC viven en `packages/effects-vm/test/rc/`** (proyecto `effects-vm-rc`), no en `tools/pipeline/test/rc/`.
   Motivo: `pipeline-sin-internas` prohíbe que `tools/pipeline` importe `packages/*`, y `nadie-importa-pipeline`
   prohíbe lo contrario. El test lee solo JSON (`program.json` generados y el golden de
   `tools/pipeline/test/rc/fixtures/`, por ruta de fichero, sin `import`). Si faltan los programas, el propio test
   ejecuta `run.ts programs` con `node --import tsx`.
2. **`scenarios.ts` se copia en `test/support/`** (lógica por displayType 20/21, 30/31, 40/41 y formato de traza). El formato
   de traza no se toca porque fija los sha1 aprobados. La lógica real por displayType es del sprint 18.
3. **La clase se llama `Effect`** (la del spike era `Vm`); `createEffect` devuelve `Effect`. La API de natives pasa de
   `(vm, self, args)` a `(self, args)` con cierres sobre la instancia; sin cambios de comportamiento.
4. **`pnpm check` excluye `*-rc`** con un solo filtro `'!*-rc'` (cualquier proyecto RC futuro queda fuera sin tocar el script).
5. El resto de decisiones (salida por hojas, `GAC.*` sin efecto, `MAth` como en Flash, `timeout`) ya estaban en el ADR 0001.
6. Un `Stop-Process` de limpieza al encontrar el `pnpm check` colgado (por el filtro del punto 4) mató todos los procesos
   `node` de la máquina. Se comprobó antes que eran todos de este árbol; si el agente de `demonis-cliente-a` perdió algún
   proceso, es por esto.

## Riesgos y dudas abiertas

- La fidelidad frente a Flash Player sigue sin oráculo (riesgo 1 del ADR): las trazas fijan el comportamiento, no prueban que
  sea el de Flash. La revisión visual de 30 efectos es T5.
- El código de `vm.ts` queda en 1.220 líneas y el paquete en unas 1.960 (`src/`, con `ir.ts`); el sprint estimaba 800-1.200. El
  intérprete de opcodes es un `switch` largo; no se ha partido más para no tocar el orden de evaluación.
- No se midió de nuevo el rendimiento: el bucle de paso es el del spike (p50 0,031 ms, p95 0,185 ms con 3 efectos). El RC de 1.740
  ejecuciones tarda 19 s en total.
- `done`/`timeout`: los 4 efectos que nunca se borran (`2070`, `601`, `611`, `902`) dependen del corte; el sprint 18 debe
  continuar el combate con `end` o con el temporizador.

## Texto propuesto para documentos protegidos

**`docs/ARCHITECTURE.md`, tabla de paquetes** (fila nueva tras `packages/assets-runtime`):

```text
| `packages/effects-vm` | Máquina de efectos de los hechizos procedurales (sprint 09, ADR 0001): ejecuta `program.json` y devuelve hojas con matriz, color y máscaras por paso | nada del proyecto | DOM, React, Pixi, Electron, `node:*` en `src/` |
```

**`docs/TESTING.md`** (tras el párrafo de `pipeline-rc`): "Los tests de `packages/effects-vm/test/rc/` forman el proyecto
`effects-vm-rc`: leen los `program.json` que escribe el pipeline (`tools/pipeline/src/spells/spike/run.ts programs`, o
`OUT/spells/` con `DC_PROGRAMS_DIR`) y el golden de `tools/pipeline/test/rc/fixtures/spells-spike-golden.json`. Van en
`pnpm test` y fuera de `pnpm check`, que excluye todo proyecto `*-rc`."

**`docs/CONTRACTS.md`**, registro de cambios: `| 11-oct-2026 | Paquetes | `packages/effects-vm` implementado (`createEffect` -> `Effect`, `step`, ganchos, `VisibleClip`, eventos `end/remove/sound/timeout`); proyecto de tests `effects-vm-rc` | 09 T4 |`

**`sprints/sprint-09-pipeline-hechizos.md`**, T4: sustituir el paso 1 por "`packages/effects-vm/src/{vm,clip-tree,props,math,rng}.ts` más `convert.ts`, `types.ts`, `ir.ts` e `index.ts`" y los checks de trazas por
"`packages/effects-vm/test/rc/traces.rc.test.ts` (proyecto `effects-vm-rc`)"; en "Tests obligatorios", `packages/effects-vm/test/*.test.ts` y `test/rc/*.rc.test.ts`.

**`docs/decisions.md`**, sprint 09, fila nueva: "Dónde van los tests de trazas de la máquina | Bajo | Decidido en T4 (provisional del orquestador):
`packages/effects-vm/test/rc/` como proyecto `effects-vm-rc`, porque las reglas de capas impiden importar entre `tools/pipeline` y `packages/*`;
entrada = `program.json` generados por `spike/run.ts programs` hasta que T3 escriba `OUT/spells/`".

## Revisión de Opus

HECHO

Revisor: OPUS (`s09_vmreview`), una ronda de corrección. Revisado el commit `287a1d6` contra el ADR 0001, la
especificación SWF v19 (capítulo 5) y el modelo de Ruffle que el ADR toma como referencia.

### Qué se comprobó

- **Opcodes**: los 59 del IR tienen su `case` en `runBlock` (`ir.ts` es idéntico a `spike/ir.ts`). Orden de
  operandos correcto en `Subtract`, `Divide`, `Modulo`, `Less2`, `Greater` (`arg2 > arg1`), `StackSwap`,
  `CallMethod` (nombre, objeto, número de argumentos, argumentos) y `CallFunction` (`this` = clip destino);
  registros precargados de `DefineFunction2` en el orden de la especificación (this, arguments, super, _root,
  _parent, _global).
- **Conversiones de SWF 7**: `undefined`/`null` a NaN y a `"undefined"`, `Add2` concatena si un lado es texto o
  clip, `Less2`/`Greater` devuelven `undefined` con NaN, `If` lo toma como falso, `toBool` de texto por longitud.
- **Mayúsculas**: claves en minúsculas solo con `caseInsensitive` (SWF 6 o anterior); propiedades de display
  sin distinguir nunca, como en Flash.
- **`GotoFrame2`**: número 1-based más `bias`, texto numérico como número, etiqueta, `ruta:frame`; `play`
  decide si sigue. `GotoFrame` y `GoToLabel` paran, como en Ruffle.
- **Orden dentro del frame y ganchos**: el del ADR (lista de ejecución con los nuevos delante, `enterFrame` y
  `onEnterFrame` encolados antes de avanzar la cabeza, cola FIFO; primer paso con frame 0, `onLoadInit`,
  gancho `onInit` y segundo vaciado).
- **Determinismo**: el único azar es `mulberry32`; nada lee la hora. El programa no se muta: los 145 corren dos
  veces seguidas con el mismo objeto y dan las mismas trazas, y el JSON queda igual (script de un solo uso),
  así que el sprint 18 puede compartir un programa entre efectos simultáneos.
- **Corte de seguridad**: 1.200 pasos con `timeout` y `done`; 200.000 instrucciones por bloque, 64 llamadas
  anidadas y 100.000 elementos de cola, con aviso. Test de comportamiento sobre el paso 1.200.
- **Tests de unidad**: los 4 nombrados prueban algo real (valores concretos, los dos lados de cada caso, y el
  orden exacto de `mulberry32`); el rojo previo está en el informe.
- **Filtro de `pnpm check`**: con `vitest list --project '!*-rc'` quedan `protocol`, `game-core`, `net-node`,
  `assets-runtime`, `effects-vm`, `world`, `ui`, `oracle-proxy`, `bot`, `pipeline` y `desktop` (94 ficheros);
  fuera, `pipeline-rc` y `effects-vm-rc` (y los `golden` y `e2e` por sus `--exclude`). No se pierde ningún
  proyecto normal.

### Hallazgos obligatorios (corregidos)

1. **Destino de las funciones en SWF 6 o superior.** `callFunction` usaba `this` como clip destino cuando la
   función se llama como método. Desde SWF 6 las funciones son cierres y corren sobre el clip donde se
   definieron (Ruffle `avm1/function.rs`; el clásico `boton.onRelease = function () { gotoAndStop(2); }`
   mueve la línea de tiempo que define la función). Afecta a `stop()`, `play()`, `goto*`, `_parent`,
   `getProperty("")`, `RemoveSprite` relativo y al registro `_parent` de `DefineFunction2`. Corregido en
   `packages/effects-vm/src/vm.ts` (si el clip de definición ya no está, o en SWF 5, se usa `this`). Test
   nuevo `functions run on the clip that defined them from SWF 6 on`, en rojo antes de corregir:

   ```text
   $ npx vitest run --project effects-vm
   -   "who": "mc",
   +   "who": "k",
    ❯ test/unit.test.ts:141:66
    Tests  1 failed | 7 passed (8)
   ```

   Con la corrección, las trazas de los 145 procedurales (semilla 7, 4 ángulos) son idénticas a las de antes:
   0 de 145 cambian (comparación de resúmenes con un script de un solo uso), y el golden sigue igual.
2. **Reglas de capas incompletas.** Las reglas `*-solo-*` y `protocol-sin-internas` enumeran los paquetes
   prohibidos y no incluían `effects-vm`: `game-core`, `protocol`, `net-node`, `assets-runtime`, `ui`, `bot`
   y `oracle-proxy` podían importarlo. Añadido a esas siete reglas de `.dependency-cruiser.cjs`; comprobado con
   un import de prueba desde `game-core` y `ui` (2 violaciones, `game-core-solo-protocol` y
   `ui-solo-game-core`; el fichero de prueba se borró). `world` sí puede importarlo (sprint 18), y así consta
   en `docs/ARCHITECTURE.md`.

### Correcciones de documentación

- `docs/adr/0001-maquina-de-efectos.md`: decía que `_alpha = 50` lee 49,609375, pero la máquina (y la del
  spike) lee 50; el texto describe ahora lo implementado y deja la duda en el backlog. Añadido el destino de
  las funciones desde SWF 6.
- Texto propuesto aplicado, con retoques: `docs/ARCHITECTURE.md` (fila de `effects-vm` con quién no puede
  importarlo, y `effects-vm` en lo que puede importar `world`), `docs/TESTING.md` (párrafo de
  `effects-vm-rc`), `docs/CONTRACTS.md` (fila del registro), `sprints/sprint-09-pipeline-hechizos.md` (paso
  1, checks y tests obligatorios de T4, resultado, preguntas 9 y 10) y `docs/decisions.md` (sprint 09, filas
  9 y 10, a mano).

### Hallazgos opcionales (a `docs/backlog.md`)

`_alpha` en 8.8 sin verificar frente a Flash; conversiones de SWF 6 (`toBool` de texto no numérico);
`Add2`/`Equals2` con objetos sin pasar a primitivo; `DefineFunction` con nombre dentro de una función;
superficie pública de `Effect` (internos expuestos, ganchos tardíos ignorados, eventos fuera de un paso
perdidos); `lib` sin fijar (DOM visible por tipos); dos copias de la máquina (spike y paquete);
`effects-vm-rc` fuera de `pnpm test:pipeline` y programas viejos no regenerados; tests de unidad de la línea
de tiempo. Ninguno cambia una traza de los 145.

### Comandos

```text
$ pnpm check
Checked 403 files in 340ms. No fixes applied.
✔ no dependency violations found (397 modules, 1348 dependencies cruised)
 Test Files  94 passed (94)
      Tests  599 passed (599)

$ npx vitest run --project effects-vm-rc
 ✓  effects-vm-rc  test/rc/traces.rc.test.ts (2 tests) 30646ms
 Test Files  1 passed (1)   Tests  2 passed (2)
```
