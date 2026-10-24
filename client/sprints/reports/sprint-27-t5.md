# Sprint 27, T5: iconos de logros en el pipeline y núcleo del bestiario

Estado: HECHO (ejecutor SONNET).

## Qué se hizo

### Etapa `demonis-achievements`

- `tools/pipeline/src/shapes/demonis-achievements.ts`, registrada en `cli.ts`
  (`pnpm pipeline demonis-achievements`). Va en `shapes/` y no en `data/` para no invalidar la
  caché de las etapas `data-*` (su etiqueta hashea los `.ts` de `data/`).
- `shapes-demonis` (sprint 07) ya convertía todo lo de `RC/demonis/achievements/**` y
  `commands/success/*.png`: SWF a 128 px (frame 1, arakne), PNG a WebP, y un SWF con PNG homónimo
  como `<n>-icon.webp`. Para no duplicar, la etapa nueva aplica la misma regla de nombres
  (`planAchievements`), comprueba cada entrada de `RC` contra `assets-out/demonis/`, convierte solo
  lo que falta o sale vacío (todos sus píxeles transparentes) e imprime el resumen pedido. Un SWF que
  falla se lista y no para la etapa (código de salida 0).
- Añade lo que faltaba: iconos de categoría de 128 px en
  `achievements/category-icons/<slug>.webp` desde `commands/success/succes_<slug>.png` (los
  originales miden 1254 px; son el último recurso de `achievementIconPath`).

### Núcleo del bestiario en game-core

- `packages/game-core/src/bestiary/types.ts`: tipos propios (game-core no puede importar del
  pipeline). Reflejan los `null` de T4: `grades[].level`, `stats[].value` y `drops[].rate` son
  `number | null`. El test `demonis-bestiary: game-core types match pipeline types`
  (`tools/pipeline/test/unit/demonis-achievements.test.ts`, `expectTypeOf(...).toEqualTypeOf`)
  falla en `tsc` si los tipos divergen.
- `filter.ts`: `filterBestiary`, `paginate`, `foldBestiaryText`.
- `loader.ts`: `createBestiaryLoader` (índice cargado una vez, LRU de 64 fichas, una petición
  fallida no se queda en caché), `achievementIconFiles` (lista de iconos desde `manifest.json`) y
  `achievementIconPath`.
- Todo exportado desde `packages/game-core/src/index.ts`.

## API

```ts
// types.ts
type BestiaryType = "boss" | "archi" | "other";
type BestiaryIndexEntry = { id; name; min; max; type: BestiaryType; family; areas; zones; fold };
type BestiaryMonster = { ...; grades: { index: number; level: number | null;
  stats: { icon: string; value: number | null }[]; resistances: { icon: string; value: number }[];
  drops: { id; name; source: "classic" | "smartloot"; rate: number | null; pp; quantity }[] }[] };
type BestiaryIndexFile = { schema: 1; generated: string; count: number; monsters: BestiaryIndexEntry[] };
type BestiaryFilter = { text?: string; place?: string; min?: number | null; max?: number | null;
  type?: "all" | BestiaryType };

// filter.ts
function foldBestiaryText(s: string): string;
function filterBestiary(index: readonly BestiaryIndexEntry[], filter: BestiaryFilter): BestiaryIndexEntry[];
function paginate<T>(list: readonly T[], page: number, perPage = 9): T[];   // page desde 0

// loader.ts
type BestiaryJsonLoader = (path: string) => Promise<unknown>;   // ruta relativa a assets-out/demonis/
const BESTIARY_CACHE_SIZE = 64;
type BestiaryLoader = { loadBestiaryIndex(): Promise<BestiaryIndexEntry[]>; loadMonster(id: number): Promise<BestiaryMonster> };
function createBestiaryLoader(loadJson: BestiaryJsonLoader, cacheSize = BESTIARY_CACHE_SIZE): BestiaryLoader;
const ACHIEVEMENT_CATEGORY_SLUGS: readonly ["tous", "progression", "donjonsboss", "montres",
  "meta-succes", "metiers", "exploration", "demonis"];
function achievementIconFiles(manifest: { files: Readonly<Record<string, string>> }): Set<string>;
function achievementIconPath(entry: { sourceId: number }, categoryIndex: number | null,
  files: ReadonlySet<string>): string | null;
```

### Decisiones de diseño

1. **Carga inyectada**: el sprint dice «vía `@dc/assets-runtime`», pero las capas prohíben que
   game-core importe assets-runtime (`game-core-solo-protocol` en `.dependency-cruiser.cjs`). El
   loader es una fábrica que recibe `loadJson`; el renderer (T7) le pasa un `fetch` sobre la base
   de `assets-out/demonis/`. Por eso `loadBestiaryIndex` y `loadMonster` son métodos de
   `createBestiaryLoader(...)` y no funciones sueltas.
2. **Categoría en `achievementIconPath`**: `ZHA|L2` no trae categoría por entrada, solo la de la
   petición (`<category>`, índice de línea del bloque de categorías: 0 Synthèse, 1 Progression ...
   7 Demonis). La firma recibe `categoryIndex` aparte: la ventana pasa la categoría de la lista que
   muestra. En Síntesis (0) las entradas se mezclan; quien no sepa la categoría pasa `null` y
   recibe `null` si tampoco hay icono propio (la UI pone su marcador genérico). Pasar 0 devuelve el
   icono `tous`.
3. **Regla de icono** (provisional, pregunta abierta 2): `achievements/<sourceId>.webp` →
   `achievements/monsters/<sourceId>.webp` → `achievements/category-icons/<slug>.webp` → `null`.
   Solo se consulta la lista de `achievementIconFiles(manifest)`; nunca se pide una ruta para ver si
   existe. Rutas relativas a `assets-out/demonis/`.
4. **Filtros**: `text` contra el nombre plegado y `place` contra familia + áreas + zonas plegadas
   (se pliegan al vuelo porque el `fold` del índice mezcla nombre y lugar). Nivel: pasa si
   `entry.max >= min` y `entry.min <= max` (extremos compartidos cuentan; cota ausente o `null` no
   limita). Orden por nombre plegado y, a igualdad, por id.

## Test primero (intersección de rangos)

Con un `filterBestiary` que devolvía el índice sin filtrar:

```
pnpm exec vitest run --project game-core test/bestiary
 ❯ |game-core| test/bestiary/filter.test.ts (6 tests | 5 failed)
   × filterBestiary > filterBestiary: level range intersects
     → expected [ 'Zorro', 'Abeja', …(3) ] to deeply equal [ 'Abeja', 'Ágil', 'Zorro' ]
   × filterBestiary > filterBestiary: folds accents
   × filterBestiary > filterBestiary: type boss gives 78 on full index
     → expected [ { …(9) }, { …(9) }, …(1438) ] to have a length of 78 but got 1440
   ...
```

Tras implementar:

```
 ✓ |game-core| test/bestiary/loader.test.ts (3 tests)
 ✓ |game-core| test/bestiary/filter.test.ts (6 tests)
      Tests  9 passed (9)
```

Checks nombrados (`packages/game-core/test/bestiary/filter.test.ts`):
`filterBestiary: level range intersects`, `filterBestiary: folds accents` (`gloursel` encuentra
`Glourséleste`), `filterBestiary: type boss gives 78 on full index`,
`achievementIconPath falls back to category`. El de 78 es un test `rc`: lee
`assets-out/demonis/bestiary/index.json` y usa `it.skipIf(!existsSync(...))`, la misma convención
que `selectWorldMap with the real es lang` (sin `.skip` literal). Con el índice real pasa.

## Ejecución real de la etapa

```
pnpm pipeline demonis-achievements --rc <RC> --out <client/assets-out> --cache <client/.pipeline-cache>
demonis-achievements: 267 iconos, 0 fallos        (18 s la primera vez, escribe los 8 category-icons)
demonis-achievements: 267 iconos, 0 fallos        (segunda ejecución: no escribe nada)
pnpm pipeline publish ...
publish: 35970 ficheros, version 3533a5148004     (manifest.json ya lista los 8 category-icons)
```

Fallos: ninguno (k = 0). Los 76 SWF de `achievements/`, los 138 de `achievements/monsters/` y los
10 de `achievements/categories/` tienen salida no vacía.

Rutas generadas o comprobadas en `assets-out/demonis/`:

- `achievements/<n>.webp` (76, 128 px)
- `achievements/monsters/<n>.webp` (138, 128 px)
- `achievements/categories/<-1..9>.webp` (PNG de 16 px) y `<1..9>-icon.webp` (SWF, 128 px)
- `achievements/artworks/<1..9>.webp` (PNG) y `<1..9>-icon.webp` (SWF)
- `achievements/category-icons/<slug>.webp` (8, nuevos, 128 px)
- `commands/success/succes_<slug>.webp` (8, tamaño original 1254 px)

## Comandos

- `pnpm check`: verde, 344 ficheros de test, 2858 tests, salida 0.
- Tests nuevos del pipeline: `demonis-achievements: plans outputs like shapes-demonis`,
  `demonis-bestiary: game-core types match pipeline types`.
- Tests nuevos de game-core además de los nombrados: `filterBestiary: sorts by folded name and
  filters by type`, `paginate: pages of nine and clamps`, `createBestiaryLoader: loads the index
  once and evicts least recently used monsters`, `createBestiaryLoader: a failed request is not
  cached`, `achievementIconFiles: keeps achievements paths relative to demonis`.

## Desviaciones

1. Rutas de salida: el contrato decía `achievements/icons/<n>.webp`; se mantienen las de
   `shapes-demonis` (`achievements/<n>.webp`), que ya estaban en `manifest.json`, para no duplicar.
2. Tamaño: el contrato decía 64 px; `shapes-demonis` exporta a 128 px (sprint 07, como los iconos de
   objeto). La UI reduce al pintar.
3. La etapa vive en `tools/pipeline/src/shapes/` y no en `src/stages/` (esa carpeta no existe; T4
   hizo lo mismo con `data/`).
4. `coffre_recompenses.png` no está en el `RC` de este equipo (`commands/success/` solo trae los 8
   `succes_*.png`).
5. `pnpm check` en este worktree reescribió `packages/protocol/test/golden/__snapshots__/golden.test.ts.snap`
   (8 instantáneas nuevas, ajenas a T5); se descartó el cambio y no va en el commit.
