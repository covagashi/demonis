# Sprint 25, T3 y T4: índice de modelos y motor de filtros

Estado: HECHO (T3 y T4). `pnpm check` en verde (322 ficheros de test, 2512 tests, sin `.skip`, `.only` ni `@ts-ignore`).

## T3: cobertura de referencias

Comando (desde `client/`; en un worktree sin `Demonis/` ni `assets-out/` se pasan las rutas):

```bash
pnpm exec tsx tools/bot/scripts/check-itemstats.ts [--sql <volcado>] [--lang <assets-out/lang/es>]
```

Salida resumida (24-oct-2026, volcado `Demonis/00-kit/db-1.43.7/demonis_game.sql`, lang `es`):

```
item_template: 12216 filas, 8593 con statsTemplate
ISTA (lang es): 9159 modelos
iguales (cadena idéntica): 1842
equivalentes (mismos id, mínimo y máximo; cambian p3, dados u orden): 1901
con referencia en el volcado y sin ISTA: 416
diferencias de contenido (id, mínimo o máximo): 5193, de ellas con el mismo máximo natural por efecto: 3513
  reparto de las diferencias: ISTA añade efectos 355, el volcado añade efectos 9, mismos efectos con otro rango 3757, mezcla 313, volcado vacío 759
ISTA sin fila en el volcado: 223
I.u frente a la tabla (11721 modelos comunes): nivel 266, tipo 9, panoplia 10, condiciones 148 diferencias
```

Faltan en `ISTA` 416 modelos con referencia en el volcado. Por tipo (con referencia en el volcado / con `ISTA`) los huecos grandes son 97 (73/0, almas), 84 (14/0), 117 (13/0), 130 (12/0), 131 (50/0), 24 (54/18), 18 (131/85), 82 (193/167) y 113 (19/8). El script termina con código 1 mientras haya diferencias de contenido.

### Diferencias de contenido: no es un error del script, es deriva real

El sprint daba por hecho que `ISTA` coincide con `statsTemplate`. Solo coincide, como cadena o como (id, mínimo, máximo), en 3743 de los 8936 modelos con ambos. Las otras 5193 diferencias son datos distintos:

- 3513 conservan el máximo natural de cada efecto (cambia el mínimo o el rango interno, por ejemplo la `7e#7#d` del volcado frente a la `7e#9#d` del lang en el modelo 54). Para el filtro son equivalentes.
- 1680 cambian el máximo natural de algún efecto o sus efectos. Entre ellas, 759 tienen el `statsTemplate` vacío en el volcado y referencia en el lang (por ejemplo el modelo 4), y 355 tienen efectos extra en el lang (por ejemplo el modelo 40, volcado `64#1#7#0#1d7+0`, lang con `76#1` añadido).
- Además hay 223 modelos con `ISTA` y sin fila en el volcado.

Causa probable: el lang es del retrocliente (1.8.102 de Demonis) y el volcado es el `db-1.43.7` que importa Docker; ninguno de los dos manda en el otro. **El sprint manda usar `ISTA` y solo completar los que faltan; es lo que se ha hecho.** Queda abierta una decisión para el usuario (impacto medio, no bloqueante): si el filtro debería usar el `statsTemplate` del servidor cuando difiere del lang (el servidor genera y valora las ofertas con el volcado). Hoy el filtro puede dar o quitar un modelo por una diferencia de 1680 modelos (el 19 % de los que tienen ambos). No se ha cambiado nada por la regla «solo con los que faltan» del contexto.

### `itemstats-extra`: SÍ se creó

Faltan 416 modelos, así que se crea la etapa (pregunta abierta 1, opción provisional aceptada: solo `statsTemplate`, generado offline).

- Etapa: `pnpm pipeline itemstats-extra` (`tools/pipeline/src/data/itemstats-extra.ts`), registrada en `cli.ts`. Escribe `assets-out/demonis/itemstats-extra.json` con `{ "<idModelo>": "<statsTemplate>" }`, claves en orden numérico, solo los modelos sin entrada en `ISTA` del lang `es` y con `statsTemplate` no vacío. Debe correr después de `data-lang`. Resultado: `itemstats-extra: 416 modelos sin ISTA (12216 filas), 14874 bytes`, sha1 `a180da8a36115f50732e330577f5e2f51975ceb5` idéntico en dos ejecuciones (determinista). El manifiesto ya hashea todo `assets-out/`, así que el JSON entra en `manifest.json` sin cambios. La salida se probó en `/tmp/ao`, no en `assets-out/` del repo principal: hay que ejecutar la etapa allí antes de usarlo en local.
- Lector del volcado compartido: se extrajo `ItemTemplateReader` (`tools/pipeline/src/data/item-template-reader.ts`) del lector de `item-prices`, que ahora lo usa. `item-prices.json` regenerado es byte a byte idéntico al existente (`cmp`).
- Fusión: `mergeItemStatsExtra(lang, extra)` en `@dc/assets-runtime` (`packages/assets-runtime/src/itemStatsExtra.ts`). Añade a `itemstats.ISTA` solo lo que falta (nunca pisa una entrada del lang) y no modifica sus entradas. `loadLang` (`apps/desktop/src/renderer/session/lang.ts`) la llama cuando entre las familias va `itemstats`, leyendo `<assetsBaseUrl>demonis/itemstats-extra.json` con `loadItemStatsExtra`; si el fichero falta, avisa y sigue con el lang tal cual. Tests: `packages/assets-runtime/test/itemStatsExtra.test.ts` y `tools/pipeline/test/unit/itemstats-extra.test.ts`.
- Nota: muchos de los 416 son referencias triviales (`2bc#0#0#0#0d0+0`, tipo 26); las almas de tipo 97 sí tienen rangos útiles.

### Campo de condiciones

`lang.items.I.u[id].c` (cadena como `CS>150&CV>400&CI>50&CA>50`, ausente si no hay), la columna `item_template.conditions`. Confirmado con el volcado: modelo 40 `CS>4` en ambos. El script informa de 148 modelos donde difiere del volcado de 11721 comunes. Resto de campos de `I.u` usados: `n` nombre, `l` nivel, `t` tipo, `s` panoplia (166 para el Dofus Púrpura, etc.). `HdvModel.conditions` guarda esa cadena sin interpretar (`""` si no hay).

## T4: salida en rojo (tests primero)

Con un esqueleto de `filterModels` que devuelve `[]` y `validateCriteria` que siempre da `ok`, contra `packages/game-core/test/hdv/filters.test.ts`:

```
 Test Files  1 failed (1)
      Tests  50 failed | 10 passed (60)
   × filterModels table (synthetic) > 'no criteria lists every template sort…'
   × filterModels table (synthetic) > 'only the templates for sale'
   × filterModels table (synthetic) > 'unknown template ids are skipped'
   × filterModels table (synthetic) > 'text without accents matches accented…'
   ... (el resto de la tabla: 36 casos sintéticos y 10 reales, 49 fallan en total con la tabla y los nombrados)
   × filterModels table (real lang) > 'real: Jalato set'
   × filterModels table (real lang) > 'real: buho amulets by level'
   × filterModels table (real lang) > 'real: intelligence 5 or more'
   × filterModels: effects are AND
   × filterModels: max natural must reach min
   × filterModels: optional max caps natural max
   × filterModels: name without accents
   × filterModels: level range inclusive
   × filterModels: set filter uses model set
   × filterModels: sorted by level then name
   × validateCriteria > validateCriteria: rejects max below min
   × validateCriteria > rejects negative and non integer values / rejects a repeated effect / allows twelve effects and rejects thirteen / checks the level range
   ✓ filterModels: exotic offer does not qualify model   (el esqueleto devuelve [] y la regla pide [])
```

Los 10 verdes son los casos cuya salida esperada es vacía. Tras implementar: `Tests 73 passed (73)` en `packages/game-core/test/hdv` (models 7, filters 60 con 36 casos sintéticos y 10 reales de tabla más los 14 nombrados, groups 6).

Honestidad sobre el orden: en la primera redacción de la tabla puse mal el orden esperado de varias filas (nivel, nombre sin tildes, id); lo corregí a mano calculando cada fila antes de implementar y no después de ver fallar el motor.

Los casos reales usan `packages/game-core/test/hdv/fixtures/lang-real.json` (12 modelos de `lang/es` copiados, con `items.I.u`, `itemstats.ISTA` e `itemsets.IS`): no leen `assets-out`, así que `pnpm check` no depende de él para este trabajo.

## API pública (para T5 y T6)

Todo exportado desde `@dc/game-core` (`packages/game-core/src/hdv/{models,filters,groups}.ts`).

```ts
// models.ts
interface ModelRef { readonly min: number; readonly max: number; readonly natMax: number } // natMax = max > 0 ? max : min
interface HdvModel {
  readonly id: number; readonly name: string; readonly nameKey: string;
  readonly type: number; readonly level: number;
  readonly setId: number | null; readonly conditions: string;
  readonly refs: ReadonlyMap<number, ModelRef>;
}
interface ModelIndex {
  readonly types: readonly number[];
  forType(type: number): readonly HdvModel[]; // perezoso, en caché, por id creciente
  get(templateId: number): HdvModel | undefined; // cualquier id del lang
}
function buildModelIndex(lang: LangData, types: readonly number[]): ModelIndex;
// normalizeName(text) ya existía en exchange/batch.ts y se reutiliza (NFD, quita diacríticos, minúsculas).

// filters.ts
interface EffectCriterion { effectId: number; min?: number | null; max?: number | null } // min vacío = 1
interface FilterCriteria {
  text: string; levelMin?: number; levelMax?: number;  // 1 y 200 por defecto
  effects: readonly EffectCriterion[]; setId?: number | null;
}
function filterModels(index: ModelIndex, templates: readonly number[], criteria: FilterCriteria): HdvModel[];
type CriteriaCheck = { ok: true } | { ok: false; field: string; reason: string };
function validateCriteria(criteria: FilterCriteria): CriteriaCheck;
const LEVEL_MIN = 1, LEVEL_MAX = 200, MAX_EFFECT_CRITERIA = 12, DEFAULT_EFFECT_MIN = 1;

// groups.ts
type HdvGroupId = "main" | "secondary" | "damage" | "resistance" | "sets";
interface HdvGroup { id: HdvGroupId; label: string; effectIds: readonly number[] }
const HDV_GROUPS: readonly HdvGroup[];           // 5 entradas; "sets" tiene effectIds vacío
function groupOfEffect(effectId: number): HdvGroupId | null;
interface HdvSetOption { id: number; name: string }
function setsForTemplates(lang: LangData, models: readonly HdvModel[]): HdvSetOption[]; // panoplias con modelos, por nombre
```

Detalles de contrato:

- `filterModels` solo devuelve modelos presentes en `templates` y que el lang conoce (los ids desconocidos se omiten); quita ids repetidos; recorta el texto; orden por nivel, luego `nameKey`, luego id. No valida: llama antes a `validateCriteria`.
- `field` de `validateCriteria`: `levelMin`, `levelMax`, `effects` (más de 12) o `effects.<i>.effectId|min|max` (`<i>` es la posición en la lista); `reason` en español para mostrar bajo la fila. Comprueba también (ampliación del contexto) nivel entero entre 1 y 200 y `levelMax >= levelMin`. `max < min` solo se comprueba si ambos están rellenos: con mínimo vacío y máximo 0 no falla (el filtro lo deja sin resultados).
- Un modelo sin el efecto en su referencia nunca cumple el criterio, aunque `min` sea 0. La oferta (exóticos) no entra en el motor.
- Los textos de efecto para los `Select` de «Añadir un efecto» salen de `lang.effects.E[id].d` (patrón con `#1`); T6 tiene que quitar el valor del patrón para mostrar solo el nombre.
- Grupos: resistencias en el orden `210..214`, `240` fuego, `241` neutra, `242` tierra, `243` agua, `244` aire, `250..254`, `260..264`. Daños: `112, 138, 142, 165, 91..100`.

## Ficheros

Nuevos: `packages/game-core/src/hdv/{models,filters,groups}.ts`, `packages/game-core/src/lang/slot.ts` (el lector `langSlot` que estaba duplicado como privado en `effectText.ts`, que ahora lo importa), `packages/game-core/test/hdv/{models,filters,groups}.test.ts`, `helpers.ts`, `fixtures/lang-real.json`, `tools/bot/scripts/check-itemstats.ts`, `tools/pipeline/src/data/{itemstats-extra,item-template-reader}.ts`, `tools/pipeline/test/unit/itemstats-extra.test.ts`, `packages/assets-runtime/src/itemStatsExtra.ts` y su test.
Modificados: `packages/game-core/src/index.ts`, `packages/game-core/src/items/effectText.ts`, `packages/assets-runtime/src/index.ts`, `apps/desktop/src/renderer/session/lang.ts`, `tools/pipeline/src/cli.ts`, `tools/pipeline/src/data/item-prices.ts`.

## Desviaciones

- `check-itemstats` no queda sin diferencias de contenido: devuelve 5193 (explicadas arriba). Es la lista explicada que admite el check.
- `buildModelIndex(lang, types)` devuelve un objeto `ModelIndex` con `forType`/`get` en lugar de un `Map` de modelos, para poder construir perezosamente por tipo y servir `filterModels` por id.
- `validateCriteria` comprueba además el rango de nivel (no pedido).
- Si en `ISTA` un efecto está repetido, `refs` conserva la entrada completa (`min`, `max`, `natMax`) de la de mayor máximo natural, no una mezcla.
