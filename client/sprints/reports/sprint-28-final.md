# Sprint 28, revisión final (ronda 1)

Revisor: OPUS (`s28_final`, Opus 5.5). Fecha: 24-oct-2026. Base revisada: `87138e5b..14611645` (T1 a T9). Cubre
también la revisión por tarea de OPUS que el sprint pedía para T4 y T5 y que no se hizo aparte.

## Resumen

Un hallazgo de corrección, arreglado en esta ronda: con doble clase, el grimorio decidía por la clase principal
qué hechizos suben solos, cuando el servidor lo decide por hechizo. Lo demás que se pidió comprobar no da
hallazgos, y el sprint no rompió ninguna captura que pasara en `87138e5b`. No hace falta ronda 2.

## Hallazgos de corrección y requisitos

| # | Hallazgo | Gravedad | Estado |
|---|---|---|---|
| 1 | **Subida de hechizos con doble clase.** `selectSpellBook` marcaba como automáticos (sin puntos) todos los hechizos si la clase principal era moderna, y ninguno si era histórica. El servidor decide por hechizo: `boostSpell` rechaza si `!ModernSpellProgressionPolicy.canSpendSpellPoints(spellID)` (`client/Player.java:2006`), y eso es cierto para los 154 ids del puente (`ModernSpellProgressionPolicy.java:25-31`). Un Yopuka con Zobal de secundaria veía «Subir» y devolución de puntos en los hechizos del Zobal (el servidor los rechaza), y un Zobal con secundaria histórica no podía subir los hechizos históricos que sí gastan puntos. | Corrección | Arreglado |

### 1. Hechizos automáticos por hechizo

Arreglo en `packages/game-core/src/selectors/character.ts` (`selectSpellBook`): un hechizo es automático si está en
el catálogo moderno (`spells.json`, colgado del lang); solo sin catálogo se sigue usando la clase principal, como
antes. Afecta a `upgrade` (`reason: "automatic"`) y a `downgradeRefund`.

Test nuevo `decides automatic upgrades per spell with a dual class` (`packages/game-core/test/selectors/character.test.ts`).
En rojo antes del arreglo:

```
 × selectSpellBook > decides automatic upgrades per spell with a dual class
AssertionError: expected { ok: false, reason: 'unknown' } to match object { ok: false, reason: 'automatic' }
      Tests  1 failed | 7 passed (8)
```

En verde después (el test de siempre, `blocks the upgrade by points, level and automatic classes`, sigue pasando
porque no carga catálogo). `sprint21-character-panels` y las capturas `sprint28` siguen en verde.

## Comprobado sin hallazgos

- **T4, ids del catálogo.** El servidor traduce al cargar `players.spells` y aprende el `legacySpellId` del puente
  (`Player.java:1550-1570`); `parseSpellList` emite `SpellGrade.getSpellID()` (`:2258-2266`). El golden
  `demonis/dualclass-choose-remove.jsonl` trae tras `YDS|22` los 22 ids impares `22001..22043`, que son exactamente
  `classes.22.spells` de `spells.json` (los 154 de la fixture, `legacySpellId` 21001 a 27043). En el
  `assets-out` real: 154 hechizos, 0 iconos que falten, `22017` «Ponteira» con sus 3 rangos.
- **T4, intérprete AVM1 acotado** (`tools/pipeline/src/avm1/interp.ts`). Revisados los códigos de operación:
  orden de pila de `Greater`, `StackSwap`, `InitObject`, `InitArray`, `CallMethod`, `DefineLocal`, `SetMember`;
  `StoreRegister` sin sacar de la pila; precarga de registros de `DefineFunction2` (`this`, `arguments`, y error
  para `super`, `_root`, `_parent`, `_global`); tamaño de cuerpo de `DefineFunction` y `DefineFunction2`. Lo no
  modelado lanza error. El test de paridad (154 nombres iguales a la BD) y las dos pasadas con el mismo md5 de T4
  lo respaldan.
- **T4, `spellInfo` en todos los sitios.** Búsqueda de `lang.spells`/`spells.S` en `packages` y `apps`: solo quedan
  `spellInfo.ts` y `spellEntry` de `selectors/character.ts`, que solo lee `i.bc` (colores de fondo del icono, que los
  modernos no tienen). Grimorio (`selectSpellBook`, `selectSpellDetail`), reglas de lanzamiento (`spellGrade` con
  `spellLevelRow`), barra de pelea (`selectSpellBar` con `spellName`), registro de pelea (`fightLog`), efectos de
  luchador (`fighterData`), barra de accesos (`ActiveHud.spellBarInfo`) y ventana de doble clase pasan por
  `spellInfo`.
- **T5, `resolvePlayerGfx`.** Igual que `resolvePlayerGfxId` (`ModernClassVisualRegistry.java:54-72`): ids 21 a 27
  de `ModernClassRegistry.java:20-26`, mujer solo con `sex == 1`, respaldo para el resto; los 14 gfx coinciden.
- **T5, marca `DM<n>=…` del `GM`.** El servidor la añade en dos sitios (`RoublardBombManager.java:126-127`,
  `ForgelanceSpearManager.java:51`), los dos `DM1857=PASSIVE_*`. `monsterLpMax` solo acepta `/^DM\d+=/` como
  `null`; cualquier otro texto sigue pasando por `nullableInt` y da `malformed`.
- **T2, espaciado de Prestigio.** El servidor ignora una petición a menos de 300 ms de la anterior y la ignorada
  reinicia la cuenta (`PrestigeRuntime.java:46-47`). `SpacedSender` deja 350 ms desde el último envío real; un
  `YPR|STATE` (`weak`) no pisa un `YPR|OPEN` pendiente y un `YPR|OPEN` sí sustituye a un `STATE` pendiente. Por
  sesión (`createSession`), con el `Clock` de la sesión y `dispose`.
- **T2, `selectXpBar`.** Modo Prestigio solo con nivel `>= 200`, `enabled` y `rank < max`; progreso `percent /
  10000` acotado a [0, 1]. Rango máximo vuelve a la barra de nivel, como pide el sprint.
- **T2, evento `prestige` de Héroes.** Sale de `demonis.prestige?.rank`; el reducer ignora `ZPR` de otro `charId`,
  conserva `tiers` con cada `ZPR|S` y reinicia con `ASK`.
- **T2, `ZPR|S` no abre la ventana.** Solo `PrestigeHost` abre, con `useWindowOpen("prestige")` (corona de
  Características); el reducer no toca `windowStore`.
- **T3, `Os` y `xC`.** El parser descarta toda entrada con guid 0 (la piedra de alma `0,17`) y el bloque vacío
  final. `xE` sobre hueco nuevo y `xS` guardan `SoulStoneSlot.snapshot(player)` (`GameClient.java:1396-1399`) y
  `xE` sobre existente conserva los objetos: el reducer rellena `items` con lo equipado (posiciones 0 a 16) solo
  si el `xC` confirma un `create` o `save` pendiente.
- **T3/T8, índices.** Cable `-(n+1)`: `OrA5;-1;QS` da `{ kind:"quickSet", index:1 }`; `resolveQuickSetShortcut`
  usa `index - 1`; `setQuickSetShortcut` manda `-(index+1)` con hueco 0 a 9; la tira arrastra el hueco 0 a 9 y la
  barra lo valida (0 a 9) antes de emitir; el clic de la barra emite `quickSetEquip { index: index - 1 }`. Sin
  errores de uno (la captura `sprint28-quicksets` enseña `OrA1;-2;QS` como el conjunto 2 «Otro»).
- **T8, pendiente de la barra.** La barra usa su temporizador de 3 s de siempre en vez de `quickSetPending`. Cumple
  el requisito: el estado «pendiente (hasta el `xC`, 3 s de margen)» es de la tira, que sí usa el núcleo; `xL`
  no tiene `xC` de respuesta (solo `cs`), así que en la barra los 3 s son el único cierre posible. Que el acceso
  no se libere antes al llegar el `cs` va como mejora opcional.
- **T6, reglas locales.** `dualClassChoose`: fuera de pelea, `secondary === 0`, `classId` en `allowed`, sin
  pendiente; `dualClassRemove`: fuera de pelea y con secundaria. La ventana aplica lo mismo (`canChoose`,
  `canRemove`) y el candado sale para lo que no está en `allowed`. La fila «Doble clase» del menú «+» lleva
  `window: "dual-class"` y `DualClassHost` abre con `useWindowOpen("dual-class")`.
- **T7.** Corona solo con `onOpenPrestige` y nivel `>= 200` o `rank > 0`; porcentaje con `Intl.NumberFormat`
  `es-ES` de dos decimales sobre `percent / 100`; romanos iguales a `PrestigeRuntime.roman` («0» para el rango 0).
- Ningún `TODO`, `.skip`, `.only` ni `@ts-ignore` nuevo en el diff del sprint.

## Capturas Playwright frente a la base

`git archive 87138e5b client` a `/tmp/s28base`, `pnpm install`, `electron-vite build` y el proyecto `ui` entero en
los dos árboles:

| Árbol | Resultado | Fallan |
|---|---|---|
| `87138e5b` | 15 failed, 76 passed | `sprint15`, `sprint18-fight`, `sprint19`, `sprint20` (necesitan el servidor), `fightHud` 3, `hud` 3, `heroes` compositions, `world-host` 4 |
| `HEAD` | 17 failed, 83 passed | las 15 anteriores más `world-perf` 2 |

Los dos `world-perf` (fps frente a la app vacía: 17,5 frente a más de 35,7) fallaron por carga de la máquina en esa
pasada; repetidos solos pasan los 3 (`3 passed (1.7m)`, fps 59 y 59,8). Las imágenes que generan `hud`, `fightHud` y
`heroes` en `HEAD` son iguales a las de la base (`magick compare -metric AE`: 0 píxeles en `hud-world` y
`heroes-compositions`, menos de 1 en el resto), así que la barra de XP del banner, la tira de conjuntos y el menú
«+» no las cambian. Las 9 pruebas `sprint28-*` pasan. **No se regeneró ninguna captura.**

## Estilo y mejoras opcionales (no abren ronda; en `docs/backlog.md`)

- Barra de accesos: un acceso de conjunto queda pendiente 3 s aunque el `cs` «ha sido equipado» llegue antes; podría
  liberarse con `quickSetPending` del núcleo.
- `DualClassHost` pasa `fighting` también durante un intercambio, y el aviso dice «No disponible en combate».
- `upgradeSpellIntent` no rechaza en local un hechizo moderno (el grimorio ya no ofrece el botón; el servidor lo
  rechaza igual).
- `world-perf` es sensible a la carga de la máquina (umbral relativo al fps de la app vacía medido en otro momento).

## Comandos finales

```
pnpm check                                                     -> verde; Test Files 361 passed, Tests 3037 passed
pnpm exec vitest run packages/game-core/test/selectors/character.test.ts   -> 8 passed (1 rojo antes del arreglo)
cd apps/desktop && pnpm exec electron-vite build
xvfb-run -a pnpm exec playwright test --project=ui              -> base 15 failed / 76 passed; HEAD 17 failed / 83 passed
xvfb-run -a pnpm exec playwright test --project=ui world-perf   -> 3 passed
xvfb-run -a pnpm exec playwright test --project=ui sprint21-character-panels sprint28   -> 11 passed (tras el arreglo)
```

No se levantó Docker ni se repitió el e2e: el arreglo solo toca un selector de la UI que el e2e no usa.

## Pendiente

- Aprobación por el usuario de las capturas `sprint28-*-ui-linux.png` (T5 a T8).
- Comparación con el cliente Flash (T1 paso 5, T5 pasos 3 y 4): sin Flash en esta máquina.
- `sprints/reports/sprint-28.md` (informe del sprint): lo escribe el orquestador al cerrar.
