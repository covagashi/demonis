# Sprint 32, T2: inventario de pantallas del Flash

Fecha: 28-oct-2026. Ejecutor: `s32_t2` (Sonnet). Estado: HECHO.

## Qué se hizo

- `tools/pipeline/src/ui/inventory.ts`: etapa `ui-inventory`. Lista los `.as` de `dofus/graphics/gapi/ui/**` del descompilado del loader
  (185 clases, incluidas las de subcarpeta como `inventory.ContainerBackground`) y los 326 exports `UI_*` de `loader.swf` (leídos con el
  `parseSwf` del pipeline). Cada export se atribuye a una clase: nombre exacto (con o sin `_TripleFramerate`) y, si no, la clase de primer nivel
  con el prefijo más largo. Salida `assets-out/_build/ui-inventory.json` con `{ classes: [{ class, file, exports }], unmatchedExports }`:
  288 exports atribuidos y 38 sin clase (por ejemplo `UI_Misc`, `UI_Dragger`, `UI_FightOption*Up/Down`).
- `tools/pipeline/src/ui/panels-map.ts`: etapa `panels-map`. Escribe `docs/parity/panels-map.json` (una fila por clase) y `docs/parity/panels.md`
  (totales por estado y tabla). Primera pasada por coincidencia de nombre contra las carpetas de `packages/ui/src/{panels,hud,fight,heroes}` y las
  pantallas `*Screen/*Dialog` del renderer, con una tabla corta de sinónimos (`BigStoreBuy` a `hdv`, `ChooseServer` a `ServerSelectScreen`, etc.).
- `cli.ts`: etapas `ui-inventory` y `panels-map` registradas (fuera de `all`, como `ui-art` es parte de `shapes`: estas dos dependen del
  descompilado del loader, que solo existe tras `vendor`).
- Test: `tools/pipeline/test/unit/ui-inventory.test.ts` (7 tests).

## Comandos ejecutados

```
DC_RC=<Demonis/03-retro/.../retroclient> DC_CACHE=<client principal>/.pipeline-cache pnpm pipeline ui-inventory
ui-inventory: 185 clases, 326 exports UI_* (288 atribuidos, 38 sin clase)      (dos veces; cmp: ficheros idénticos)
pnpm pipeline panels-map
panels-map: 185 filas (hecho 0, parcial 57, falta 128, noAplica 0)             (dos veces; cmp: idénticos)
npx vitest run --project pipeline ui-inventory   ->  7 passed
pnpm check                                       ->  verde (442 ficheros, 3598 tests)
```

Checks nombrados: `ui-inventory: same output twice`, `panels-map has one row per Flash ui class`, `panels.md totals match map`.

## Desviaciones y decisiones

- El worktree no trae `.pipeline-cache` ni el `Demonis/` completo (el que hay en el worktree es el de git, sin retrocliente). Se usó el descompilado
  del loader ya existente en el cliente principal (`DC_CACHE`) y el retrocliente real (`DC_RC`); no hizo falta regenerar con FFDec.
- El test está en `test/unit/` (no en `test/` como dice la tabla del sprint) porque el proyecto vitest `pipeline` solo incluye `test/unit/**`.
  Usa un árbol sintético en `/tmp`, sin depender del loader real.
- Toda coincidencia automática sale como `parcial`, no `hecho`: solo T3 puede confirmar la paridad con capturas. Los subcomponentes de
  una carpeta (`inventory.*`) heredan `ours` y estado de la pantalla padre; sin padre, se emparejan por su propio nombre.
- `panels-map` conserva las filas ya existentes al regenerar (las ediciones de T3 no se pisan); una fila `falta` sin editar puede mejorar.
- No se clasificó nada como `noAplica` (Debug, PayZone, Survey, Tutorial, etc.): queda como `falta` para que T3 decida.
- Capturas de referencia asignadas solo a cuatro clases (`hdv-moderne`, `classes-modernes`, `forgemagie-moderne`, `encyclopedie`); el resto `null`.
- La salida es un objeto `{ classes, unmatchedExports }` y no un array plano, para no perder los 38 exports sin clase.

## Dudas

Ninguna abierta.

## Para las tareas siguientes

- `assets-out/_build/ui-inventory.json`: `{ classes: [{ class, file, exports }], unmatchedExports }`, `class` relativo a `dofus.graphics.gapi.ui`.
- `docs/parity/panels-map.json`: array de `{ class, ours, sprint, screenshot, status, note }`, ordenado por `class`. T3 lo edita a mano;
  `pnpm pipeline panels-map` lo regenera sin pisar filas existentes y reescribe `panels.md`.
- `ours` usa ids con carpeta: `panels/hdv`, `hud/Banner`, `fight/FightResultWindow`, `screens/LoginScreen`.
