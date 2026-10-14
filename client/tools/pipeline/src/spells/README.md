# Etapa `spells`: efectos horneados y programas de los procedurales

Sprint 09 T2 (horneado) y T3 (programas; sección 8). Fuente de verdad del formato: `tools/pipeline/schemas/spell-meta.schema.json`; tipos
en `types.ts`; validador en `schema.ts` (`validateSpellMeta`: esquema + invariantes). Este
documento explica cómo se calcula cada campo y cómo lo interpreta el runtime (sprint 18).
Convenciones: px = px de Flash; matrices y atlas como en `sprites/README.md` (atlas a escala 2,
`anchor` de cada textura = origen (0,0) del símbolo).

## 1. Qué se publica

`OUT/spells/<nombre>/` por cada SWF de `clips/spells` cuya clase del censo no es `procedural`
(los 489: 309 `timeline`, 33 `parametric`, 2 `noAs` y 145 `procedural`; estos últimos solo llevan programa, sección 8):

- `meta.json` (`SpellMeta`), `atlas-<n>.webp` y `atlas-<n>.json` (spritesheet de PixiJS).
- `OUT/spells/index.json`: `{ "<nombre>": { cls, symbols: [...], hasProgram } }`. `hasProgram`
  es `true` en los 145 procedurales y en los 85 no procedurales con `needsProgram` (9 paramétricos
  desviados y 76 horneados aproximados, sección 6).
- El nombre de la carpeta es el del SWF sin extensión (`transition.swf` -> `transition`); `gfx` es
  el entero cuando el nombre son solo dígitos y el nombre si no.

## 2. Símbolos

El cliente carga el efecto con `loadMovie` y, según el `displayType` de la acción `GA` 300, usa la
línea de tiempo raíz o un export (`shoot`, `move`, `duplicate`, `effect`, `effet`). Cada uno es un
símbolo de `symbols`:

| Símbolo | Origen |
|---|---|
| `root` | la línea de tiempo raíz del SWF |
| `shoot`, `move`, `duplicate`, `effect`, `effet` | el export del mismo nombre, si es un sprite |

Los demás exports (partes de un procedural, animaciones de personaje de `1481.swf`...) no los pide
el cliente: aviso `ignoredExport`. Un símbolo con el mismo contenido que otro se publica como
`{ "alias": "<otro>" }` (nunca encadenado): en los 207 efectos con los cuatro exports, `root`,
`shoot`, `move`, `duplicate` y `effect` suelen ser la misma animación.

## 3. Horneado: reproducción grabada del escenario por defecto

Igual que el modo horneado de los sprites (`sprites/README.md` §8), con `playback.simulate` en
perfil de hechizo y `php/spell-tick.php` (arakne con una cabeza lectora por instancia). Escenario:
tiradas `random` a 0, condiciones opacas falsas, sin `lastAnimation`. Un tick = un paso de 60 fps.

- `frames` ticks, `bakedFrames[t] = { tex: "f<k>", origin }` con texturas deduplicadas por hash.
- `loopFrom`: tick al que se vuelve tras el último; `null` si la grabación termina con el borrado
  del efecto (`remove`). Si el estado completo repite, el tick repetido se descarta y `loopFrom`
  apunta a su primera aparición; un efecto que se queda quieto acaba con `loopFrom = frames - 1`.
- Tope de `SPELL_MAX_TICKS = 1200` (el `VISUAL_EFFECT_MAX_TIMER` de 20 s del cliente), con aviso
  `bakeCap`.
- `leadIn`: ticks iniciales descartados en los que la línea de tiempo del símbolo aún no coloca
  nada y que no avisan de nada. La raíz de un SWF suele ser un frame vacío más otro que coloca el
  clip del efecto y se para; descartarlo hace que los `f` de los eventos coincidan con los frames del
  clip que se coloca (`1009.swf`: sonidos en 84 y 120, `end` en 207, `remove` en 309). Un frame
  que dibuja vacío por dentro (el clip ya colocado, sin contenido aún) no se descarta.
- `boundsPx`: unión de las cajas de las texturas, respecto del (0,0) del símbolo.

## 4. Eventos

| `type` | Origen | Notas |
|---|---|---|
| `sound` | `SOMA.playSound(id)` | `id` tal cual (el runtime lo pasa a mayúsculas para `AUEC`) |
| `end` | `this.end()` y `GAC.applyEnd` | impacto: el combate sigue |
| `remove` | `x.removeMovieClip()` | sin `scope`: borra el efecto entero; `scope: "clip"`: borra un clip anidado |

`f` es el tick (después de `leadIn`) en el que se ejecuta el script. En un tick con `remove` del
efecto, la grabación termina: el runtime no dibuja ese tick (Flash borra antes de pintar).

El destino de `removeMovieClip` se resuelve con la profundidad de anidamiento del clip que lo
ejecuta (`this` = 0 saltos, `_parent` = 1...): al nivel de la propia grabación o por encima es el
efecto entero; por debajo, el antepasado en ese nivel, que **desaparece** desde ese tick (el
horneado lo oculta, `spell-tick.php` recibe las rutas en `h`). `up = null` (el objetivo no es una
cadena de `_parent`) se publica como `scope: "clip"` sin ocultar nada.

`GAC.applyAnim` no cambia de símbolo en un hechizo: se ignora con aviso `ignoredCall`. Los
`GAC.applyColor`/`applyAccessory` de unos pocos SWF tampoco hacen nada (el horneado sale sin tinte).

## 5. Parámetros: anclas y desvíos

`params` son las cadenas de `PARAM_STR` que lee el efecto (censo, sprint 05). Un efecto
paramétrico es **anclado** si el único uso de los parámetros es `_x = _parent.cellFrom.x;
_y = _parent.cellFrom.y` (o `cellTo`, o la forma `this._x = ...`) en un script de frame de un único
sprite. Entonces:

- `anchor: "cellFrom" | "cellTo"`.
- Cada símbolo que contiene ese clip lleva `anchorOffset: [x, y]`: dónde queda el origen del clip
  ancla, en las coordenadas de `bakedFrames`. Es la traslación con la que el autor lo colocó (la
  matriz del clip dentro del símbolo, incluidos los envoltorios colapsados); el AS la sustituye por
  la celda. El runtime dibuja cada textura de forma que el punto `anchorOffset` caiga en el centro
  de la celda `cellFrom`/`cellTo`. La escala y la rotación del clip se mantienen.
- Los símbolos que no contienen el clip ancla no llevan `anchorOffset`.

Cualquier otro uso (rotación por `angle`, escala por `level`, `cellFrom` y `cellTo` a la vez,
desplazamientos como `cellFrom.y - 20`, asignaciones en acciones de clip, más de un clip ancla,
ancla anidada o que cambia de posición) no se puede hornear: `needsProgram: true`, sin `anchor`,
aviso `divertedToProcedural` con el motivo. El horneado queda como escenario por defecto (sin
mover nada a las celdas) y el sprint 09 T3 exportará su programa.

## 6. `special` y `randomized`

- `special` / `specialReasons`: lo que el horneado **no** reproduce (los mismos motivos que los
  sprites: `script` = `SetProperty`/`SetVariable`/`Math` fuera de las anclas, `clipAction` =
  `onClipEvent` con efectos, `computedGoto`, `opaqueCondition`...). Quien revise un efecto con
  `special` sabe que su imagen es aproximada.
- `randomized`: la reproducción usa `random(n)` (`gotoAndPlay(random(30) + 1)`...) y el horneado
  fijó todas las tiradas a 0.
- **Desde T5, un horneado aproximado lleva también programa**: todo efecto no procedural con
  `special` o `randomized` sale con `needsProgram: true`, `program.json` y las piezas (aviso
  `approximateBake` con los motivos), y el horneado queda como escenario por defecto. Son 76 (72
  `special` y 38 `randomized`, sin los 9 desviados ni los sprites huérfanos `1056` y `1481`,
  `ORPHAN_SPRITES` de `file.ts`). Con `anchor`, el ancla describe solo el horneado. Motivo: la
  revisión T5 encontró que el horneado no funde lo que funde un `onClipEvent` (`511`, `1001`), no ve
  un `RemoveSprite` de `_parent` (`511`, en bucle sin `remove`) y repite las variantes de `random`;
  la máquina los reproduce. Coste: 8,0 MB de JSON entre los 230 programas y unos 6 MB de atlas.
- Un clip de un solo frame no repite su código en cada tick (T5): antes, el `playSound` de una raíz
  de un frame salía en todos los ticks (`1001`, `1100`, `505` y 23 más con 70 a 220 sonidos).

## 7. Caché

`.pipeline-cache/spells-baked/<etiqueta>/<sha1 del SWF>/` guarda los PNG por hash y un JSON por
(SWF, trabajos de render). La etiqueta (`cache.ts`) incluye el código del aplanado, el análisis, la
simulación, el rasterizado y los scripts PHP.

## 8. Programas (T3)

Los 145 procedurales y los efectos con `needsProgram` (los paramétricos 2022, 604, 612, 709, 805,
807, 814, 912 y 2045, y los 76 horneados aproximados de la sección 6) llevan `program.json` (`EffectProgram`, contrato `schemas/effect-program.schema.json`,
semántica en `docs/adr/0001-maquina-de-efectos.md`) y las **hojas** que el programa puede pintar
como piezas del atlas:

| Pieza | Qué es |
|---|---|
| `p<id>` | forma o texto (carácter `<id>`) |
| `p<id>r<ratio>` | forma morph en un `ratio` (0..65535) que aparece en un `place` o `modify` |

La máquina devuelve `VisibleClip.piece` = `<id>` o `<id>r<ratio>`; el atlas las llama `p<piece>`.
Se rasterizan como las piezas de sprites (`textureFromSvg`, escala 2, `anchor` = origen del
carácter). Se hornean todas las hojas que alcanzan la raíz y los exports (sin podar el programa: el
IR describe el SWF entero) y, de los morph, solo los ratios vistos en un recorrido lineal de cada
línea de tiempo (cubre cualquier `goto`). Un morph vacío al principio, a la mitad y al final se da
por vacío en todos sus ratios (textura de 1x1 transparente) sin pedirlo a arakne ratio a ratio.

`meta.json` de un **procedural**: `cls: "procedural"`, `pattern` (hash del censo), `params` (cadenas
de `PARAM_STR` que lee), `special: false`, `atlases`, `program: "program.json"` y `symbols` con un
`ProgramSymbol` `{program: true, frames}` por la raíz y por cada export de `shoot`, `move`,
`duplicate`, `effect` y `effet` que exista (informativo: qué puede pedir el cliente; el programa
trae las líneas de tiempo). Sin frames horneados ni eventos: `end`, `remove` y `sound` los emite la
máquina. Un paramétrico con `needsProgram` conserva su horneado por defecto (`symbols` horneados) y
añade `program` y las piezas en el mismo atlas (`f<k>` y `p...` no chocan).

Avisos nuevos: `emptyPiece` (hojas que arakne dibuja vacías: morph a ratios sin contenido),
`unresolvedAttach` (`attachMovie` de un nombre sin export: `cercle` en `911`), `programFilters`
(`2116`, SWF 8). Un botón (`DefineButton2`) se exporta como un sprite de un frame con los registros
de su estado *up* (T5): los tres de `1214` (138, 149, 156) son gráficos con la misma forma en los
cuatro estados, y como hoja salían vacíos porque arakne no exporta botones.

### Objetos de mapa procedurales

`pnpm pipeline tiles-programs` escribe `OUT/tiles/programs/<id>/{meta.json, program.json, atlas-*}`
para los 7 objetos procedurales (389 y 390 de `o1`; 2000, 6554, 7546 y 7547 de `o4`; 6566 de `o6`).
El programa se recorta con `trimProgram` al subárbol de símbolos que alcanza el export del objeto (y a
los exports que su código nombra, por literal o prefijo) y se renumeran bloques y funciones; la
librería entera no se publica. Las piezas se hornean desde la librería (`attachMovie` de símbolos de
otras librerías enlazadas, si lo hubiera, saldría como aviso `unresolvedAttach`).

### Qué NO se hace (T3)

Los sprites `special` (288 con `special: true` en `meta.json.gz`) no llevan programa todavía:
medido, recortar a las animaciones con código no ahorra nada (todas lo tienen, por `onClipEvent`)
y quedan 181 MB de JSON (39 MB con gzip). Ver backlog y el informe del sprint 09 T3.

## 9. Revisión visual (T5)

`pnpm pipeline spells-review` dibuja tiras de 16 pasos de los 30 efectos de `T5_SELECTION`
(`review.ts`: 10 de línea de tiempo, 10 paramétricos y 10 procedurales, con el `displayType` real de
`spells.spriteinfo` de Demonis cuando el hechizo existe) en `BUILD/review/spells/t5/`:
`<gfx>-bake.png` (frames del atlas), `<gfx>-vm.png` (programa ejecutado con `packages/effects-vm` y
recompuesto con las piezas del atlas publicado), `t5-<clase>.png` e `index.json`; y WebP a media
escala en `sprints/reports/sprint-09/`. La máquina corre en un proceso aparte
(`packages/effects-vm/test/support/review-traces.ts`), porque el pipeline no puede importar
`packages/*`. Lo aceptado está en `tools/pipeline/spells/known-issues.json` (`match` = gfx).

La recomposición pliega la suma de alfa de `cx` en el multiplicador (`a' = a * (am + aa / 255)`):
en Flash la suma solo afecta a lo que cubre la forma, y sumada a toda la textura pinta su rectángulo
(`604`). El sprint 18 debe hacer lo mismo (backlog).
