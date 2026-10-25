# Sprint 29, T5: catálogos de Gladiatrool y textos de diálogo

Estado: HECHO. Ejecutor: SONNET.

## Qué se hizo

- Etapa `demonis-gladiatrool` en `tools/pipeline/src/data/demonis-gladiatrool.ts`, registrada en
  `cli.ts`. Copia los cinco catálogos de `Demonis/02-game/gladiatrool/` a
  `assets-out/demonis/gladiatrool/{enemies,spells,rewards,tonics,weapons}.json` con
  `stableStringify`, tras validar su forma. `publish` los incluye en `manifest.json` (recorre todo
  `assets-out`; la etapa del 28 tampoco lo escribe a mano). Si algún catálogo falla no se escribe
  ninguno.
- `spellInfo` y `spellLevelRow` resuelven también los ids de `gladiatrool/spells.json`, con orden
  lang, catálogo moderno, Gladiatrool. `source` gana el valor `"gladiatrool"`; el icono es
  `{ kind: "atlas", iconId: i.up }` (los hechizos de Gladiatrool usan el mismo atlas `spellicons/up`).
  Mismo patrón de carga que el moderno: `withGladiatroolSpells(lang, catalog)` los cuelga del lang
  y `gladiatroolSpellsOf(lang)` los recupera, así que ningún llamador de `spellInfo` cambia.
- `selectDialogView(state, lang, localAnswers?)` usa `localAnswers[id]` cuando el id no está en
  `lang.dialog`. `@dc/ui` exporta `dialogLocalAnswers()` (lee `dialog.answer.53000..53007` de
  `es.json`) y `DialogHost` lo pasa al selector.
- Renderer (`apps/desktop/src/renderer/session/lang.ts`): `loadLang` carga y cuelga los hechizos
  de Gladiatrool cuando se piden las familias con `spells`, y se añaden `loadGladiatroolSpells` y
  `loadGladiatroolCatalogs` para T10.

## Desviaciones

- La etapa está en `tools/pipeline/src/data/` y no en `stages/` (no existe esa carpeta; las demás
  etapas de datos de Demonis viven en `data/`).
- Origen: no hay opción de línea de comandos para `02-game` (`--rc` apunta al retrocliente). Se
  resuelve `DC_GLADIA_SRC` o, por defecto, `../Demonis/02-game/gladiatrool` desde la raíz del
  cliente; la función de la etapa acepta además `src` (lo usa el test). En el worktree de esta tarea
  `../Demonis` no existe, por eso se ejecutó con `DC_GLADIA_SRC`.
- Los catálogos reales coinciden con el sprint: claves numéricas en enemigos y hechizos, `schema:1`
  en tónicos y armas. Detalle no recogido en el sprint: `client-rewards.json` es
  `{ items, rides }` (4 objetos y 1 montura) y los tónicos están en `definitions`, las armas en
  `weapons`.

## Comprobaciones

```
$ DC_GLADIA_SRC=.../Demonis/02-game/gladiatrool pnpm pipeline demonis-gladiatrool
demonis-gladiatrool: 5 catálogos, 0 errores
```

Tests nombrados en verde: `spellInfo resolves gladiatrool spell 30000`
(`packages/game-core/test/spells/spellInfo.test.ts`), `dialog shows local text for answer 53000`
(`packages/game-core/test/dialog/dialog.test.ts`), `dialogLocalAnswers reads es.json for 53000 to
53007` (`packages/ui/test/panels/dialogLocalAnswers.test.ts`) y los de validación y etapa en
`tools/pipeline/test/unit/demonis-gladiatrool.test.ts`. `pnpm check`: 363 ficheros, 3043 tests, verde.
