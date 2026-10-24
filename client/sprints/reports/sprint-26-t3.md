# Sprint 26, T3: tabla de runas, filas e historial

Estado: HECHO. Ejecutor: SONNET (s26_t3).

## Entregables

| Ruta | Contenido |
|---|---|
| `tools/bot/scripts/gen-fm-runes.ts` | Generador. Lee el volcado por líneas (streaming), solo `runes` e `item_template`. Argumentos `--sql` y `--out`; por defecto `../Demonis/00-kit/db-1.43.7/demonis_game.sql` desde `client/` |
| `packages/game-core/src/fm/runeTable.ts` | Generado: `FM_RUNES` (53), `runeTier`, `runesForEffect`, `FM_SIGNATURE_TEMPLATE = 7508` |
| `packages/game-core/src/fm/rows.ts` | `buildFmRows`, `FmRow`, `FmRuneCell`, `FmStockLike`, `isFmWeaponEffect` |
| `packages/game-core/src/fm/history.ts` | `diffEffects`, `historyEntryFromResult`, `historyEntryFromRefusal`, `FmHistoryEntry`, `FmResultLike` |
| `packages/game-core/test/fm/{runeTable,rows,history}.test.ts` | 12 + 23 + 11 tests |

Todo exportado desde `packages/game-core/src/index.ts`. Sin DOM.

## Test primero: salida en rojo

Los tres ficheros de test se escribieron antes que el código; `pnpm exec vitest run packages/game-core/test/fm`:

```
 FAIL  |game-core| test/fm/runeTable.test.ts
Error: Cannot find module '../../src/fm/runeTable' imported from .../test/fm/runeTable.test.ts
 FAIL  |game-core| test/fm/rows.test.ts  (Cannot find module '../../src/fm/rows')
 FAIL  |game-core| test/fm/history.test.ts  (Cannot find module '../../src/fm/history')
 Test Files  3 failed (3)
      Tests  no tests
```

Es rojo por módulo inexistente (los módulos eran nuevos); las aserciones se escribieron desde las reglas del sprint, no desde la implementación, y pasaron a la primera.

## Salida en verde

```
 ✓ |game-core| test/fm/history.test.ts (11 tests)
 ✓ |game-core| test/fm/rows.test.ts (23 tests)
 ✓ |game-core| test/fm/runeTable.test.ts (12 tests)
   ✓ gen-fm-runes > gen-fm-runes: 53 runes and same output twice  1063ms
 Test Files  3 passed (3)   Tests  46 passed (46)
```

Los 14 checks nombrados de T3 existen con su nombre exacto (`buildFmRows: ...`, `diffEffects: ...`, `runeTier: ...`, `runesForEffect: ...`, `gen-fm-runes: ...`). 23 casos de `buildFmRows` (mínimo 20) y 9 de `diffEffects` (mínimo 8).

## Salida de `gen-fm-runes` y determinismo

```
$ pnpm exec tsx tools/bot/scripts/gen-fm-runes.ts --sql Demonis/00-kit/db-1.43.7/demonis_game.sql --out /tmp/fm-a.ts
gen-fm-runes: 53 runas, 31 efectos, /tmp/fm-a.ts (desde .../demonis_game.sql)
$ (idem con --out /tmp/fm-b.ts)
$ cmp /tmp/fm-a.ts /tmp/fm-b.ts   -> IGUALES
$ cmp /tmp/fm-a.ts packages/game-core/src/fm/runeTable.ts -> IGUAL_AL_COMMIT
sha256 (ambas)  0b84e9bd99a49a6cb98f805a6ca63dc7ea0a5f30c1c989b333d71da61945ed1c
```

Tarda unos 0,8 s. El check `gen-fm-runes: 53 runes and same output twice` comprueba siempre el fichero generado (53 runas, ids únicos y ordenados, sin la 7508) y, si el volcado existe (`FM_SQL` o `../Demonis/...` desde `client/`), ejecuta el generador dos veces y exige que ambas salidas sean idénticas entre sí y al fichero versionado. Sin volcado, se omite esa parte. El generador falla si no hay exactamente 53 filas, si una runa no es de tipo 78 o si un efecto tiene más de tres runas.

## `pnpm check`

Verde (exit 0; 331 ficheros de test, 2673 tests).

## Desviaciones y decisiones

1. **Tipos locales en lugar de los de T2**: `FmStockLike` (`{ template, inventory, bank }`, en `rows.ts`), `FmObjectLike` (`{ guid, effects, puit }`) y `FmResultLike` (`{ object, before, rune, effect, outcome, source }`, en `history.ts`) son estructurales y compatibles con `FmRuneStock`, `FmObject` y `FmResult` de T2; al integrar, T4 puede pasar los tipos del paquete tal cual. No se importa `packages/protocol/src/packets/fm.ts`.
2. `runeTier` devuelve `0|1|2|null` (`null` si la plantilla no es una runa de la tabla). `runeTable.ts` es generado completo, incluidas las funciones auxiliares. El nombre es el de `item_template` («Rune Fo»), no el de la columna `name` de `runes` («Fo»).
3. `buildFmRows` acepta `reference` como cadena de efectos o ya parseada, ignora `f186`, y si la referencia repite un id usa solo la primera aparición.
4. Filas exóticas: `min` y `max` son `null` (la regla solo fija `modif = +valor`); los efectos de arma (91 a 100, `Constant.java:497`) son `kind:"weapon"` también cuando son exóticos (sin Modif ni runas, con `value`).
5. Las celdas de runa se calculan por la tabla estática; una runa sin entrada en `stocks` da `inventory:0, bank:0, available:false`. Las filas exóticas también llevan celdas de runa si su efecto tiene runas.
6. `diffEffects` ordena por los ids de `before` y después los nuevos de `after`; un efecto ausente vale 0.
7. En el worktree, `assets-out` se enlazó al del checkout principal solo para ejecutar `pnpm check`; el enlace no se versiona.
