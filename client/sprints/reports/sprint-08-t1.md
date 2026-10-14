HECHO

# Informe sprint 08, T1: contrato `SpriteMeta` y algoritmo de aplanado

Ejecutor: OPUS (`s08_contrato`), worktree `demonis-cliente-a`, rama `carril-a`. Solo T1; T2-T8
quedan para DEVIN/OPUS. El sprint 07 no está en esta rama: lo que se asume de él va en su sección.

## Qué fija el contrato

1. **Esquemas** (`tools/pipeline/schemas/`, JSON Schema 2020-12, fuente de verdad):
   `sprite-meta.schema.json` (sprites, jinetes, criaturas y auras) y `accessory-meta.schema.json`.
2. **Tipos** (`src/sprites/types.ts`): `SpriteMeta = PartsSpriteMeta | BakedSpriteMeta`, `PartDef`,
   `TrackPlacement`, eventos, átomos de condición, `AccessoryMeta`; listas de claves por definición
   (`TYPE_KEYS`) que `tsc` comprueba contra los tipos (falla si falta o sobra una clave obligatoria u
   opcional) y el test compara con el esquema. Tipos internos de la etapa para T2-T8 (`Placement`,
   `FlatTimeline`, `FlatAnim`, `AnimExport`, `Annotations`, `TimelineAnalysis`, `SpriteWarning`).
3. **Validador** (`src/sprites/schema.ts`): `validateSpriteMeta` y `validateAccessoryMeta` = ajv +
   invariantes que el esquema no expresa (longitud de `track` y `bakedFrames`, eventos y `goto`
   dentro de `frames`, referencias a `parts`/`subs`, coherencia clave-zona-máscara, `mf` solo en
   huecos con `fix`, `ml` solo en anclajes, `dirs` frente a `anims`, piezas y subs sin usar). T7 lo
   usa para cada salida.
4. **Algoritmo** (`src/sprites/README.md`): qué export es animación, colapso de envoltorios, pieza
   inerte / nodo / sub, ruta `d`, composición y redondeo de matrices y `cx`, `clipDepth`, morph
   (`ratio`), botones, anotaciones AS, claves de `parts`, scripts de frame por caminos con
   condiciones, alcanzabilidad, `special`, texturas, horneado, accesorios, semántica completa de
   runtime para el sprint 13 y modelo de comparación con arakne para T8.
5. **Ejemplos** (`src/sprites/examples.ts`): uno en modo piezas (basado en `10.swf`, con todos los
   campos), uno horneado (`1001.swf walkR`) y un accesorio (`16_249`), tipados y validados.
6. **Stubs** que lanzan `"<fn> no implementado (sprint 08 T<n>)"`: `flatten.ts`
   (`listAnimExports`, `flattenAnim`, `flattenTimeline`), `annotate.ts` (`annotateTimeline`),
   `reach.ts` (`analyzeTimeline`, `orphanEventSites`), `pieces.ts` (`exportPieceTextures`,
   `whiteMask`), `baked.ts` (`bakeAnim`), `accessories.ts`, `riders.ts`, `compose-svg.ts`,
   `stage.ts` (`stageSprites`; `formatSpritesSummary` ya implementado con la línea del criterio).

Resumen del formato (`docs/CONTRACTS.md` C6, "Ampliaciones (sprint 08)"):

- `parts`: `<id>[r<ratio>]` pieza, `<id>[r<ratio>]z<1-3>[m]` pieza con zona (`tex`, `mask`, `zone`,
  `zoneSource`), `h<id>` hueco (`accessorySlot`, `side`, `hide?`, `fix?`), `c<id>`/`k<id>` anclajes.
- Modo piezas: animaciones y `subs` son líneas de tiempo `{frames, deadFrames, loops, boundsPx,
  events, track}` (+ `next`); `track[f]` con piezas `{d, part, m, cx?, clip?, blend?, mf?, ml?}` y
  subs `{d, sub, i, m, cx?, clip?, blend?, name?, zone?, zoneSource?}`.
- Eventos `sound`, `end`, `anim`, `goto`, `stop`, `play` con `cond?` (`lastAnim`, `random`, `opaque`).
- Modo horneado: reproducción grabada `{frames, loopFrom, loops: {}, next, boundsPx, events,
  bakedFrames}`.

Cubre la lista mínima del sprint 13 (`mode`; `parts` con `tex/mask/zone/zoneSource/accessorySlot/
side/hide/fix/chevauchor`; `anims` con `frames/loops/next/events/boundsPx/track|bakedFrames`; `dirs`;
`riders/`) y añade `carried`, `creatures/`, `auras/`, `subs`, `cond`, `clip`, `mf`, `ml`. Su pregunta
abierta 1 queda cerrada con esto.

## Datos medidos que sostienen las decisiones

Scripts de un solo uso en el scratchpad de la sesión (no versionados), con `uv run python -I` sobre
`tools/pipeline/reference/py/swflib.py` y los SWF de `RC` (lectura); FFDec 26.2.1 de la
investigación como oráculo de descompilación (`-Xmx1536m`).

| Hecho | Medida |
|---|---|
| Frame 0 de `10.swf #214` (`staticR`) | `if (_parent.lastAnimation !== "anim18") gotoAndStop("static"); else GAC.applyAnim(this,"anim18End")` (FFDec). `GoToLabel` sin `Play` = `gotoAndStop` |
| Scripts de frame con `If` en `clips/sprites` | 1.332 frames en 304 ficheros: 1.011 comparan `_parent.lastAnimation`, 172 eligen sonido con `random(n)`, el resto banderas, contadores y código procedural |
| Sprites animados anidados en líneas de tiempo | 949 de 1.231 ficheros; 240 animaciones con raíz de 1 frame y anidados animados; 886 con `stop` en la raíz y anidados animados |
| Exports multiframe o con varios hijos | 1.858 exports multiframe; envoltorios que escalan su hijo (0,9 en `10.swf walkS`) |
| `clipDepth` en sprites animados | 42 ficheros en modo piezas, 64 en horneado (dentro de sprites de 1 frame: 6 y 7) |
| Morph en sprites animados | 180 ficheros en modo piezas, 249 en horneado |
| Botones en sprites | 612 colocaciones en 317 ficheros de piezas; 721 de 721 (muestra de 400 ficheros) con estado *up* visible |
| Filtros fuera de sprites de 1 frame | 53 ficheros en modo piezas |
| `mcToHide` | `80.swf L_Tete`: 2 frames con `applyColor` distinto en cada uno (no cabe en `tex`/`texHidden`); `100.swf R_Tete/L_Tete`: 1 frame |
| `_C` | exports `carring_CR`, `hit_CL`... (`_C` antes de la dirección) |
| Censo `special` | marca `10.swf` y 82 de 86 jinetes solo por `RandomNumber` (sonidos aleatorios) |
| arakne 0.5.3 | dibuja una sub en el frame `min(f, n-1)` del frame `f` de la raíz y alarga la animación (`Timeline::draw`, `Frame::draw`); admite máscaras, filtros, mezcla y morph por API (`RatioDrawableInterface`), no botones |
| `setAnim` | aplaza el cambio de símbolo al siguiente `onEnterFrame` (`Sprite.as:568-588`): el frame del `applyAnim` sí se ve |

## Decisiones (provisionales, impacto bajo, en "Preguntas abiertas" 3-9 del sprint)

1. **Modelo jerárquico**: los sprites animados anidados son `subs` con reproductor propio, como los
   MovieClip de Flash. Aplanarlos por frame de la raíz congela el humo de las muertes y las 240
   animaciones de raíz fija; grabar ticks explota con longitudes coprimas.
2. **`frames` = último frame alcanzable + 1**, publicando los interiores no alcanzados (los `goto`
   conservan índices). Con la exploración por caminos da `staticR -> 7/14` y `anim0R -> 49`, los dos
   valores del sprint.
3. **Eventos con condiciones** (`lastAnim`, `random`, `opaque`) en vez de marcar `special` todo
   fichero con `if`. `special` lo recalcula T3 con causas (`specialReasons`).
4. **`anim` termina el camino** en la alcanzabilidad; con bucle forzado el runtime sigue y vuelve al 0.
5. **Horneado = reproducción grabada por ticks** del escenario por defecto, con `loopFrom`.
6. **Zona en la clave** de la pieza (es de la instancia, no del carácter); la del antepasado gana.
7. **`hide` hacia una sub con `name`**; desaparece `texHidden`.
8. **Auras en `OUT/auras/<id>/`** (`kind: "aura"`, animación `_root`), no en `sprites/`.
9. **Filtros de colocación** fuera de piezas inertes: no se representan (aviso `filterIgnored`).
10. **Búsqueda de animaciones sin distinguir mayúsculas** en runtime (`DieL_Back` frente a `die`).
11. **`ajv` 8.20.0** como validador (dependencia de `tools/pipeline`, fila en `docs/versions.md`).

`docs/decisions.md` no se tocó: lo regenera `sprints/_decisiones.cjs` desde la tabla de preguntas
abiertas del sprint, donde quedan anotadas.

## Qué deben respetar T2-T8

- **T2**: clasificación estructural de README §4 (inerte / nodo / sub, sin anotaciones), colapso de
  §3, `d` y orden numérico, `inst` por profundidad de primer nivel, `m` y `cx` compuestos con el
  redondeo fijado, botones expandidos a su estado *up*. Firmas de `flatten.ts`; tipo `Placement`.
- **T3**: ámbito de las llamadas (frame `k` del sprite, `this` o hija con nombre), propagación de
  zona con el antepasado ganando, claves de `parts`, `hide` solo hacia subs de 2+ frames, `mf` y `ml`;
  caminos por `If` (máximo 64), vocabulario y átomos de §6.1, alcanzabilidad de §6.2, sitios de
  llamada para 9.6 (`deadEventSites`, `orphanEventSites`). Firmas de `annotate.ts` y `reach.ts`.
- **T4**: nombres `p<id>[r<ratio>]` y `p...m`, origen = (0,0) del carácter, morph por API de arakne
  o `known-issues.json`.
- **T5**: semántica de §8 (escenario por defecto, parada por `anim`, repetición de estado o 600 ticks).
- **T6**: `AccessoryMeta` con `source`, `sourceSha1`, `atlases` y `default` (frame 0); jinetes con el
  mismo flujo que los sprites.
- **T7**: `validateSpriteMeta`/`validateAccessoryMeta` para cada salida; auras a `auras/`;
  `formatSpritesSummary` para la línea final.
- **T8**: `compose-svg` con `nested: "arakne"` para comparar con arakne y `"age"` para el runtime.

## Lo que el sprint 13 tiene que saber

El contrato pide más al runtime que su lista mínima: reproductor por instancia de `sub` (cabeza
lectora que persiste por `(d, sub, i)`), evaluación de `cond` con tiradas por `draw`, máscaras
`clip`, `mf` en direcciones 3, 4 y 7, `ml` para el jinete, `name`/`hide` sobre subs y búsqueda de
animaciones sin mayúsculas (README §9). Además: `load(kind)` del sprint 13 solo admite
`"sprite" | "rider"`; faltan `"creature"` y `"aura"`. `@dc/assets-runtime` no puede importar
`tools/pipeline` (dependency-cruiser), así que copia los tipos o los adapta en `adapters/sprint08.ts`.

## Supuestos sobre el sprint 07 (comprobar al fusionarlo)

Sacados de `sprints/sprint-07-pipeline-formas.md` y `docs/CONTRACTS.md`, sin leer su código:

1. `exportSymbols(swfPath, ids: string[], opts: {fullAnimation?, frames?}) -> Map<id, string[]>`
   en `src/vector/arakne.ts`, con `-c <id>` para cualquier carácter y caché en `CACHE/arakne/<sha1>/`.
2. `fixHairlines(svg, scale)` (`src/vector/hairlines.ts`) y `rasterize(svg, scale) -> {png, width,
   height}` (`src/raster/resvg.ts`); el origen de la textura sale de los bounds del SVG
   (`src/vector/svg-bounds.ts`).
3. Atlas: entrada `{name, png, width, height, anchor}`, páginas de 4.096, salida spritesheet de Pixi
   con `meta.scale: "2"` y `anchor = origin / sizePx` (`src/atlas/{pack,pixi-sheet,webp}.ts`).
4. arakne instalado en `tools/pipeline/php/vendor` (en este worktree no lo está: `composer install`
   lo hace la etapa `vendor`).
5. Fusión: el 07 añade dependencias (`@resvg/resvg-js`, `sharp`, `maxrects-packer`, `svgo`) y este
   T1 añade `ajv`, así que `pnpm-lock.yaml` y `tools/pipeline/package.json` chocarán (resolver y
   `pnpm install`); el bloque nuevo de C6 en `docs/CONTRACTS.md` va justo antes de C7 y la fila nueva
   del registro tras la de `riders/`, cerca de la fila de `backgrounds/index.json` del 07.

Si alguna firma del 07 difiere, se cambian los stubs de T4/T5/T8 (`pieces.ts`, `baked.ts`,
`compose-svg.ts`), que solo dependen de esas firmas por nombre en los comentarios.

## Ficheros

Nuevos: `tools/pipeline/schemas/{sprite-meta,accessory-meta}.schema.json`,
`tools/pipeline/src/sprites/{README.md,types.ts,schema.ts,examples.ts,pending.ts,flatten.ts,
annotate.ts,reach.ts,pieces.ts,baked.ts,accessories.ts,riders.ts,compose-svg.ts,stage.ts}`,
`tools/pipeline/test/unit/sprites-schema.test.ts`, este informe.

Modificados: `tools/pipeline/package.json` y `pnpm-lock.yaml` (`ajv` 8.20.0), `docs/versions.md`,
`docs/CONTRACTS.md` (C6 y registro), `docs/ARCHITECTURE.md` (Assets),
`sprints/sprint-08-pipeline-sprites.md` (ajustes de T1 marcados: auras, regla de pieza y subs,
`carring_CR`, `hide` sin `texHidden`, frames muertos y `GoToLabel`, ejemplo del contrato, `Placement`
de T2, T3 con caminos y 9.6 por sitios, T5 por ticks, T7 con auras, entregables, preguntas 3-9).

## Comprobaciones

```
$ pnpm vitest run --project pipeline sprites-schema
 ✓ pipeline test/unit/sprites-schema.test.ts (3 tests)
   schema accepts the documented example
   types match schema
   schema rejects metas that break the contract

$ pnpm check
Checked 313 files. No fixes applied.
✔ no dependency violations found (308 modules, 865 dependencies cruised)
 Test Files  83 passed (83)
      Tests  554 passed (554)
```

Comprobación negativa de `keysOf` (hecha a mano y revertida): quitar `"fix"` de las opcionales de
`hole` da `TS2345 ... Property 'faltanOpcionales' is missing ... { faltanOpcionales: "fix" }`.

## Riesgos

1. El runtime del sprint 13 crece (subs, condiciones, máscaras). Es el modelo de Flash; la
   alternativa plana pierde animaciones visibles en 949 ficheros.
2. Huecos con `fix`: en AS2 un clip cuya `_x` toca un script deja de seguir a la línea de tiempo;
   aquí se aplica `mf` en cada frame. Lo comprueba el sprint 13 T8 con el Flash.
3. Morph con ratio y filtros de colocación dependen de T4/T8 (API de arakne, `known-issues.json`).
4. La semántica de `GoToLabel` se comprobó con FFDec, no ejecutando el Flash.
