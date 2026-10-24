# Sprint 27, T4: bestiario y enciclopedia en el pipeline

Estado: HECHO (ejecutor SONNET).

## Qué se hizo

- Etapa `demonis-bestiary` en `tools/pipeline/src/data/demonis-bestiary.ts`, registrada en
  `cli.ts` (`pnpm pipeline demonis-bestiary`) y encadenada al final de la etapa agregada `data`
  (necesita `lang/es/items.json`, que produce `data-lang`).
- Reutiliza el parser y el esquema censado de `data/demonis-xml-convert.ts` (`fast-xml-parser`
  5.11.1, ya fijado): sin dependencias nuevas, `docs/versions.md` sin cambios.
- Tipos `BestiaryIndexEntry` y `BestiaryMonster` exportados desde
  `tools/pipeline/src/data/demonis-bestiary.ts` y reexportados desde `tools/pipeline/src/index.ts`.
- Conversión: entidades XML decodificadas, `\` antes de `'` eliminada en todos los textos,
  `type` a `boss|archi|other`, `kind` a `region|zone`, `source` a `classic|smartloot`, `fold`
  (NFD sin marcas y en minúsculas de nombre+familia+áreas+zonas), `portrait` =
  `portraits/<gfx>.webp` solo si existe el PNG.
- Imágenes: retratos y 21 iconos de estadística a WebP calidad 90, `alphaQuality 100`, effort 4, sin
  reescalar. Effort 4 y no 6 porque con 6 los 673 retratos tardaban unos 30 min; con 4 toda la
  etapa tarda unos 27 s.
- `encyclopedia/items.json` desde `drops.xml` más `lang/es/items.json` (`I.t[I.u[id].t].t`);
  `sources.json` como índice inverso (un drop por monstruo y fuente, `rate` del grado 1).
- Registro en `manifest.json`: la etapa escribe `.pipeline-cache/demonis-bestiary/sources.json`
  (sha1 de cada XML y PNG de origen) y `publish` incluye los ficheros de `assets-out` con su sha1,
  como el resto de etapas.

## Salidas reales (`client/assets-out/demonis/`)

- `bestiary/index.json`, `bestiary/monsters/<id>.json` (1440), `bestiary/portraits/<gfx>.webp`
  (673), `bestiary/stats/<icon>.webp` (21), `encyclopedia/items.json`, `encyclopedia/sources.json`.
- `items.json`: `{"items":[{"id":39,"tab":"equipment"},...],"schema":1}` (claves ordenadas por
  `stableStringify`). Reparto: equipment 1750, resource 1445, consumable 541, cosmetic 44 (3780),
  coincide con la tabla de supertipos del sprint. Ningún objeto sin supertipo (0 avisos).
- `sources.json`: `{"39":[[252,"smartloot",0.4138],[712,"smartloot",0.5]],...}`; 3780 claves
  (cada objeto de `drops.xml` tiene al menos un monstruo que lo suelta).
- `index.json`: `{"count":1440,"generated":"2026-09-04T11:28:14.209Z","monsters":[...],"schema":1}`.

## Comandos y salida

```
pnpm pipeline demonis-bestiary --rc <RC> --out <client/assets-out> --cache <client/.pipeline-cache>
demonis-bestiary: 1440 monstruos, 673 retratos, 3780 objetos, 0 errores     (27 s)
```

Determinismo: sha1 del conjunto de salidas (índice, fichas, retratos, iconos, items, sources) en dos
ejecuciones seguidas: `3448a32bd9c12c91b9eaec62889c35644e38fb8f` las dos veces.

`pnpm check`: verde (340 ficheros de test, 2800 tests), incluidos los tres checks nombrados de
`tools/pipeline/test/unit/demonis-bestiary.test.ts`:
`demonis-bestiary: converts Glourseleste grades and drops`,
`demonis-bestiary: strips backslash before apostrophe`, `demonis-bestiary: output is deterministic`.
Fixtures en `tools/pipeline/test/fixtures/demonis/` (`index.xml` con 5 monstruos y
`monsters/4159.xml`, `355.xml`, `839.xml`, sin recortar: pesan 7 a 12 KB).

## Desviaciones y notas

1. **Vacíos en el XML**: hay 524 estadísticas con `value` vacío, 62 grados con `level` vacío y 619
   drops con `rate` vacío. Los tipos del sprint dicen `number`; se conservan como `null` en las
   fichas (`level: number | null`, `stats[].value: number | null`, `drops[].rate: number | null`)
   en lugar de inventar un 0. En `sources.json` un `rate` vacío cuenta 0. T5 y T7 deben tratar `null`.
2. **Colisión con `data-demonis`**: la etapa existente escribía `demonis/bestiary/index.json` (lista
   en bruto) y `monsters/<id>.json` (forma antigua con textos en francés) en las mismas rutas.
   `data-demonis` escribe ahora esas conversiones intermedias en `_build/demonis-xml/bestiary/` y
   conserva `encyclopedia/drops.json` y el censo. Ajustados `test/rc/data-demonis.rc.test.ts` y
   `verify/data.ts` (el recuento del índice lee `.monsters.length`).
3. En `assets-out` real se sobrescribieron el `index.json` y las 1440 fichas antiguas; los iconos
   `stats/*.webp` que generaba `shapes-demonis` (effort 6) se regeneran con effort 4. Si se vuelve a
   ejecutar `shapes-demonis` cambiarán sus bytes; el contenido de píxeles es equivalente.
4. Los retratos en atlas (`bestiary/portraits-N.*`) de `shapes-demonis` siguen ahí; no se tocan.
5. Los `pnpm check` en un worktree necesitan un enlace `client/assets-out` al árbol principal
   (`worldMap.test.ts` lee `lang/es/maps.json`); el enlace no se versiona.
