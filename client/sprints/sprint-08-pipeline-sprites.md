# Sprint 08: pipeline de sprites (piezas, zonas de color, accesorios, jinetes y eventos)

| Campo | Valor |
|---|---|
| Ejecutor principal | OPUS (contrato `SpriteMeta` y validación visual) + DEVIN (etapas mecánicas con reglas cerradas) |
| Revisión | OPUS final (T8) |
| Depende de | Sprints 05 y 07 con informe `HECHO` (parser, `calls`, censo, arakne, `fixHairlines`, rasterizado y atlas) |
| Carril | B (pipeline de assets) |
| Acerca al modo Héroes | Sí, indirecto: cada héroe se dibuja con su clase, sus colores y su equipo |

## Objetivo

Al terminar, `pnpm pipeline sprites` exporta:
- los 1.220 sprites del censo: los de actor de `clips/sprites`, las 9 criaturas y las 5 auras de
  `clips/auras` (`OUT/auras/<id>/`, ver ajustes de T1);
- las 9 criaturas de `clips/sprites/demonis-creatures` (modo Criaturas del combate, sprint 18);
- los 86 jinetes de `clips/sprites/chevauchor`;
- los accesorios de `clips/sprites/accessories`.

Los personajes, monturas y todo lo que se tiñe o lleva equipo salen en **modo piezas**: una
textura por pieza única más una pista de matrices por frame, máscaras blancas para las zonas de
color, huecos de accesorio y eventos. Los monstruos sin color ni accesorios salen en **modo
horneado**: un frame entero por textura. **Ajuste de la revisión T8** (decisión provisional del
orquestador): el horneado de esos 801 ficheros ocupaba 2,3 GB de atlas; salen también en modo
piezas y solo se hornean los que en piezas perderían algo (filtros de colocación o del envoltorio,
más de 1.000 texturas, piezas de más de 4.096 px o que arakne no exporta: 32 sprites y 2 auras,
aviso `bakedFallback`). Las piezas ampliadas llevan `res` (rasterizadas a escala `2 * res`). El meta se publica empaquetado y comprimido (`meta.json.gz`, schema 2). El formato queda fijado por un JSON Schema, que es el
contrato con el sprint 13 (actores). Se comprueba con:
- los frames muertos (test 9.5 de A);
- la igualdad de eventos con el censo (9.6);
- la comparación automática "piezas recompuestas = frame completo de arakne".

## Contexto mínimo

Convenciones del sprint 05 y herramientas del 07. `<ART>` = `docs/research/artifacts`.
`LOADER_AS` = descompilado del sprint 05 (`.pipeline-cache/loader_as/scripts/__Packages/`).

### Cómo está hecho un sprite (A §1.2, VERIFICADO con `10.swf`)

```
#215 export "staticR"       sprite de 1 frame (envoltorio)
  #214 d1                   sprite de 21 frames, FrameLabel {6:'static'}   <- línea de tiempo real
    #3   d1                 sprite de 1 frame -> forma (sombra)
    #69  d3                 sprite vacío; AS f0: GAC.applyAccessory(this, 2, 'R')      <- hueco de capa
    #81  d5                 sprite; AS f0: GAC.applyColor(cFeca_R_Pied00, 2)
       #79 d1 name=cFeca_R_Pied00 -> forma (relleno de zona: SE TIÑE)
       #80 d3                       -> forma (sombreado encima: NO se tiñe)
    #103 d85                AS: applyAccessory(this, 1, 'R', _parent.R_Tete)   <- sombrero
    #213 d101 name=mcFix    AS: applyAccessory(this, 3, 'R', undefined, true)  <- mascota
```

Es animación **por recortes**: cada frame de la línea de tiempo (`#214`) solo recoloca, con
`PlaceObject2` + matriz, unas 20-30 piezas de 1 frame.

**Pieza** = carácter hoja después de aplanar los sprites de 1 frame sin acciones relevantes:
- una forma;
- un sprite de 1 frame cuyo contenido no se tiñe por separado ni lleva hueco.

Si un sprite de 1 frame contiene una instancia que se tiñe (`applyColor` sobre un hijo con
nombre), se baja un nivel. Así la parte que se tiñe y la que no quedan como piezas distintas
(`#79` y `#80` arriba).

**Ajuste de T1:** la regla exacta es estructural y está en `tools/pipeline/src/sprites/README.md`
§4: un sprite de 1 frame es pieza ("inerte") si en todo su subárbol no hay ninguna acción de
frame ni de clip ni sprites animados; si no, es un **nodo** y se desciende (así `#81` baja a 79 y
80 sin necesitar las anotaciones). Los sprites **animados** anidados (949 ficheros los tienen) no se
aplanan: son `subs`, líneas de tiempo con su propia cabeza lectora, como los MovieClip de Flash.

### API `GAC` que llaman los SWF (A §1.4) y qué produce cada llamada

| Llamada (dónde) | Recuento en los 1.231 de la raíz | Produce |
|---|---|---|
| `GAC.applyColor(mc, zona[, isMount])` (frame 0 de un sprite pieza; `mc` = nombre de instancia hija) | 13.334 / 406 | La pieza hija nombrada lleva `zone` (1, 2 o 3) y `zoneSource: "mount"` si `isMount` es `true` (143 llamadas), si no `"self"`. Se exporta además su máscara blanca |
| `GAC.applyAccessory(mc, slot, side[, mcToHide[, bFix]])` (frame 0 de un sprite vacío) | 3.455 / 193 | Hueco: `{accessorySlot: 0..4, side, hide?: nombre, fix?: true}` sin textura |
| `GAC.registerChevauchor(this)` | 51 / 9 | La pieza lleva `chevauchor: true` (anclaje del jinete) |
| `GAC.registerCarried(this)` | 21 / 10 | La pieza lleva `carried: true` (anclaje del personaje llevado) |
| `SOMA.playSound(id)` (frame de la línea de tiempo) | 14.499 / 815 | Evento `{f, type:"sound", id}` |
| `GAC.applyEnd(this)` | 5.928 / 855 | Evento `{f, type:"end"}` (momento del impacto en combate) |
| `GAC.applyAnim(this, nombre)` | 12.748 / 966 | Evento `{f, type:"anim", name}` y `next = nombre en minúsculas` si está en el último frame alcanzable |
| `GoToLabel(l)`, `gotoAndStop/Play`, `stop()`, `play()` | 1.358 / 310 (labels) | Eventos `goto`/`stop` y entrada en `loops` |
| `GAC.applyHeadColor/BodyColor/BottomColor` | 2-3 / 1-2 (`9274.swf`, `9280.swf`) | Se ignoran (aviso) |
| `Math.random`, `attachMovie`, `onEnterFrame` | 18 ficheros | `special: true` (lista blanca; el sprint 09 decide si se ejecutan) |

Semántica de `applyColor` (A §1.4): color plano conservando el alfa (multiplicador 0 y suma = color).
Por eso la máscara se obtiene rasterizando la pieza y poniendo RGB = 255 sin tocar el alfa. En
runtime, `tint = color` sobre la máscara da exactamente el color de Flash. Si el color es `-1` o no
existe, se usa la textura original.

Huecos: la mascota con `fix` no se espeja con el cuerpo en las direcciones 3, 4 y 7 (se invierte
su `tx`). En la práctica, `mcToHide` (`_parent.R_Tete`) solo existe en `80.swf` (`L_Tete` de 2
frames) y en `100.swf`. **Ajuste de T1:** `L_Tete` de `80.swf` lleva zonas distintas en cada
frame, así que no puede ser una pieza con dos texturas: es una `sub` de 2 frames cuya colocación
publica `name`, y el hueco publica `hide` solo cuando ese destino existe (README §5). No hay
`texHidden`.

### Direcciones (A §1.3)

8 direcciones salen de 5 símbolos: `0:S`, `1:R`, `2:F`, `3:R espejo`, `4:S espejo`, `5:L`,
`6:B`, `7:L espejo`. Casi todo lo que no es `walk/static/run` existe solo en `R` y `L`; en combate
solo hay diagonales. El espejo y la caída a `static<dir>` son del runtime (sprint 13). El pipeline
publica en `dirs[base]` qué sufijos existen. Monturas: símbolos `<anim><Dir>_Front` (profundidad 30) y
`_Back` (10). Llevar a alguien: `_C` antes de la dirección (`carring_CR`; el sprint decía `carringR_C`, que no existe). Los exports "antiguos" (`Anim*`,
`AnimStatique_1`...) se ignoran.

### Frames muertos (A §9.5)

`staticR` de `10.swf` tiene 21 frames, pero un `stop()` en el frame 6 (etiqueta `static`) hace que
solo se vean 0-6. Antes de exportar se simula el control de la línea de tiempo desde el frame 0:
`stop` corta; `goto`/`GoToLabel` salta; `play` sigue. Solo se exportan los frames alcanzables; los
demás se cuentan en `deadFrames`. Resultado esperado: `staticR` de `10.swf` → `frames: 7`.

**Ajuste de T1** (README §6): `frames` = último frame alcanzable + 1 (los interiores no alcanzados
se publican para no renumerar los `goto`). El script del frame 0 de `#214` es condicional
(`if (_parent.lastAnimation !== "anim18") gotoAndStop("static"); else GAC.applyAnim(this,
"anim18End")`, descompilado con FFDec): la simulación explora las dos ramas, `GoToLabel` sin
`Play` detrás es `gotoAndStop`, y un `anim` termina el camino. Los eventos llevan `cond` cuando
dependen de una rama.

### Contrato `SpriteMeta` (lo consume el sprint 13; ampliación de C6)

Rutas: `OUT/sprites/<gfxId>/meta.json.gz` (revisión T8; antes `meta.json`) + `atlas-<n>.{webp,json}`, `OUT/riders/<gfxId>/...` y
`OUT/creatures/<gfxId>/...` (**nuevas, ampliación de C6**; las criaturas van aparte porque
`demonis-creatures/1537.swf` y `1538.swf` comparten nombre con sprites distintos de `clips/sprites`) y `OUT/accessories/<tipo>_<gfx>/meta.json` + atlas. El esquema se versiona en
`tools/pipeline/schemas/{sprite-meta,accessory-meta}.schema.json` y es la fuente de verdad.

```jsonc
{
  "schema": 1,
  "gfxId": 10, "kind": "sprite",               // "sprite" | "rider" | "creature" | "aura"
  "sourceSha1": "...", "authorFps": 60, "playFps": 60,
  "mode": "parts",                             // "parts" | "baked"
  "special": false,                            // si true, "specialReasons": [...]
  "atlases": ["atlas-0.json"],
  "parts": {
    "3":    {"tex": "p3"},
    "79z2": {"tex": "p79", "mask": "p79m", "zone": 2, "zoneSource": "self"},
    "80":   {"tex": "p80"},
    "h69":  {"accessorySlot": 2, "side": "R"},
    "h103": {"accessorySlot": 1, "side": "R", "hide": "R_Tete"},
    "h213": {"accessorySlot": 3, "side": "R", "fix": true},
    "c51":  {"chevauchor": true}
  },
  "subs": {"148": {"frames": 2, "deadFrames": 0, "loops": {}, "boundsPx": [...], "events": [], "track": [...]}},
  "anims": {
    "staticR": {
      "frames": 7, "deadFrames": 14,
      "loops": {"static": 6},
      "next": null,
      "boundsPx": [-15.2, 14.8, -60.1, 6.3],
      "events": [
        {"f": 0, "type": "anim", "name": "anim18end", "cond": [{"k": "lastAnim", "eq": "anim18"}]},
        {"f": 0, "type": "goto", "frame": 6, "label": "static", "play": false, "cond": [{"k": "lastAnim", "eq": "anim18", "not": true}]},
        {"f": 6, "type": "stop"}
      ],
      "track": [[{"d": "1", "part": "3", "m": [1,0,0,1,0.35,-1.05]}, {"d": "5.1", "part": "79z2", "m": [...]},
                 {"d": "40", "sub": "148", "i": 0, "m": [...], "name": "R_Tete"},
                 {"d": "101", "part": "h213", "m": [...], "mf": [...]}, ...], ...]
    },
    "anim0R": {"frames": 49, "deadFrames": 2, "next": "static",
      "events": [{"f":9,"type":"sound","id":"attak_m"},{"f":15,"type":"sound","id":"punch"},{"f":15,"type":"end"},{"f":48,"type":"anim","name":"static"}],
      "track": [...]}
  },
  "dirs": {"walk": "SRFLB", "static": "SRFLB", "run": "SRFLB", "hit": "RL", "anim0": "RL"}
}
```

- **Formato publicado (revisión T8, schema 2):** el ejemplo de arriba es la vista expandida. En el
  fichero, `track[f]` es un índice en la tabla `poses` (frames únicos), cada pose es una lista de
  índices en `places` (colocaciones únicas) y `m`, `mf`, `ml`, `cx` son índices en `mats` (6
  números por matriz: a-d con 4 decimales, tx y ty con 2) y `cxs`. Detalle en README §12.
- `track[f]` = colocaciones del frame `f` **en orden de pintado**. `d` = ruta de profundidades
  (`"5.1"` = profundidad 1 dentro de la pieza en profundidad 5); `m` = matriz compuesta hasta la
  raíz de la animación, en px de Flash; `cx` (opcional) = transformación de color compuesta
  `{mul:[r,g,b,a], add:[r,g,b,a]}` solo cuando no es la identidad (`mul` como factor, `add` en
  unidades de canal). Además (T1): `clip` (máscara `clipDepth`), `blend`, `mf` (huecos con `fix`),
  `ml` (anclajes), y colocaciones `{d, sub, i, m, ...}` hacia `subs`.
- `mode: "baked"`: en lugar de `track`, `bakedFrames: [{"tex": "f12", "origin": [x, y]}]` por tick
  de la reproducción grabada (T1, README §8: con subs animadas un frame de la raíz no basta) y
  `loopFrom`; frames idénticos comparten textura (hash del PNG).
- `AccessoryMeta`: `{schema, symbol: "16_249", type: 16, gfx: 249, inChain: true, source, sourceSha1, atlases, default, sides: {"R": {"tex": "R", "origin": [x,y]}, "L": {...}, "R3": {...}}}`
  (`default` = frame 0, para `gotoAndStop` a una etiqueta que no existe).
  Una textura por etiqueta de frame (primer frame de cada etiqueta). En objetos vivos (obvijevan):
  `R0..R19`, `L0..L19`...
- Accesorios duplicados (666 nombres en varios ficheros): gana el primero en el orden de
  importación de `accessories.swf` (`a1` antes que `a8`); fuera de la cadena (`a_capes_frigost`,
  `a_chapeaux_frigost`, `accessories_autres`) se exportan con `inChain: false` y solo si el símbolo
  no existe en la cadena. Aviso por cada duplicado con contenido distinto.

### Etiquetas de los accesorios (A §2.2)

| Conjunto de etiquetas | Símbolos | Uso |
|---|---|---|
| `R, L` | 1.417 | armas, escudos, la mayoría |
| `R, L, F, B, S` | 375 | sombreros |
| `L, R, RR, RL` | 264 | capas (`RR`/`RL` = variante corriendo) |
| `L, R, S, F, B, WL, WR, WS, WF, WB` | 99 | mascotas (`W*` = andando) |
| `R0..R19, L0..L19, F0.., B0.., S0..` | 3 (+ variantes) | objetos vivos |

Slots (servidor `Player.java:2716-2790`): 0 arma, 1 sombrero (tipo 16), 2 capa (17; 81 = mochila),
3 mascota (18), 4 escudo (82).

## Entregables

| Ruta | Qué es |
|---|---|
| `tools/pipeline/schemas/{sprite-meta,accessory-meta}.schema.json` | Contrato con el sprint 13 |
| `tools/pipeline/src/sprites/types.ts` | Tipos TS generados a mano desde el esquema (y test de que coinciden) |
| `tools/pipeline/src/sprites/{README.md,schema.ts,examples.ts,pending.ts}` | Algoritmo y semántica de runtime; validador (esquema + invariantes); ejemplos documentados; stubs (T1) |
| `tools/pipeline/src/sprites/{flatten,annotate,reach,pieces,baked,accessories,riders,stage}.ts` | Etapa `sprites` |
| `tools/pipeline/src/sprites/compose-svg.ts` | Recompone un frame desde piezas (para la verificación) |
| `tools/pipeline/test/unit/sprites-*.test.ts`, `test/rc/sprites-*.rc.test.ts` | Tests |
| `OUT/sprites/**`, `OUT/riders/**`, `OUT/creatures/**`, `OUT/auras/**`, `OUT/accessories/**` | Salidas |
| `BUILD/sprites-summary.txt`, `BUILD/sprites-warnings.json`, `BUILD/review/sprites/` | Informes y mosaicos |
| `sprints/reports/sprint-08.md` | Informe (incluye el formato real final, que lee el sprint 13) |

## Tareas

### T1: contrato `SpriteMeta` y algoritmo de aplanado (OPUS, contrato)

- **Lectura:** este sprint completo; A §1.2-1.6 y §2; sprint 13 (sección de `SpriteMeta`, pregunta abierta 1).
- **Pasos:**
  1. Escribir los dos JSON Schema con todos los campos de "Contrato `SpriteMeta`" y `types.ts`.
  2. Escribir en `tools/pipeline/src/sprites/README.md` el algoritmo exacto de aplanado (qué es
     pieza, cuándo se baja de nivel, cómo se compone la ruta `d`, cómo se tratan `clipDepth`
     (máscaras de Flash) y `ratio` (formas morph)) y de alcanzabilidad. Las decisiones que no salen
     de A se anotan como provisionales.
  3. Confirmar con el sprint 13 que cubre su lista mínima (`mode`, `parts` con `tex/mask/zone/zoneSource/accessorySlot/side/hide/fix/chevauchor`,
     `anims` con `frames/loops/next/events/boundsPx/track|bakedFrames`, `dirs`, y `riders/`).
     Con eso se cierra su pregunta abierta 1.
- **Checks nombrados:** `test/unit/sprites-schema.test.ts` → `schema accepts the documented example`, `types match schema`.
- **Test primero:** no.

### T2: aplanado de la línea de tiempo (DEVIN, algoritmo cerrado por T1)

- **Lectura:** `tools/pipeline/src/sprites/README.md` (T1); sprint 05 T2 (`SpriteDef`, `frames`, `clipActions`); A §1.2.
- **Pasos:**
  1. `flatten.ts`: `flattenAnim(swf, exportName) → {timelineId, frames: Placement[][], labels}` siguiendo el README
     (más `listAnimExports` y `flattenTimeline` para las subs y la raíz de las auras; firmas en `flatten.ts`).
  2. `Placement = {kind: "leaf"|"node"|"sub", d, charId, inst, m, local, cx?, clip?, ratio?, name?, blend?, filters?}`
     (tipo en `types.ts`; T1 añadió `kind`, `inst`, `local`, `blend` y `filters` al borrador).
- **Checks nombrados (`test/rc/sprites-flatten.rc.test.ts`):**
  - `10.swf staticR flattens timeline 214 with 21 frames and label static at 6`
  - `10.swf staticR frame 0 contains pieces 3, 79 and 80 with composed matrices`
  - `1001.swf walkR has 39 frames and 11 pieces`
- **Test primero:** sí (los 3 en rojo antes de implementar).

### T3: anotaciones AS, eventos y alcanzabilidad (DEVIN, reglas cerradas)

- **Lectura:** este sprint ("API `GAC`", "Frames muertos"); sprint 05 T3 (`calls`); `LOADER_AS/ank/battlefield/GlobalSpriteHandler.as:51-74, 352-440`.
- **Pasos:**
  1. `annotate.ts`: para cada sprite alcanzable desde el envoltorio, evaluar las acciones del
     frame 0 con `calls` y producir las anotaciones de pieza (zona, `zoneSource`, hueco, `chevauchor`, `carried`).
     `applyColor(nombre, zona)` busca la instancia hija con ese `name` en ese sprite.
  2. `reach.ts`: simulación de control desde el frame 0 de la línea de tiempo real. Devuelve
     frames alcanzables, `loops` (etiqueta → índice) y los eventos ordenados por frame.
     `applyAnim` en el último frame alcanzable fija `next` (en minúsculas). Caminos por `If`,
     átomos `lastAnim`/`random`/`opaque`, `GoToLabel` = `gotoAndStop`, y sitios de llamada para el
     test 9.6: README §6 (`analyzeTimeline`, `orphanEventSites`).
- **Checks nombrados (`test/rc/sprites-annotate.rc.test.ts`):**
  - `10.swf staticR has 7 reachable frames and 14 dead` (test 9.5)
  - `10.swf anim0R events are sound attak_m f9, sound punch f15, end f15, anim static f48`
  - `10.swf piece 79 is zone 2 and piece 80 has no zone`
  - `10.swf hat slot hides R_Tete only where the instance exists`
  - `event totals match census calls` (test 9.6): por fichero, eventos `sound` + `end` + `anim`
    en frames alcanzables + los mismos en frames muertos (`deadEventSites`) + los sitios huérfanos
    (`orphanEventSites`), contando sitios de llamada distintos (README §6.2) = recuentos de `calls` del censo.
    Cuenta los sitios de `playSound`, `applyEnd` y `applyAnim` (también `_global.GAC.*`) en eventos
    publicados, frames muertos y huérfanos; `goto` y `stop` no cuentan (implementación)
- **Test primero:** sí (`10.swf staticR has 7 reachable frames and 14 dead` en rojo primero).

### T4: texturas de piezas y máscaras (DEVIN, mecánico)

- **Lectura:** sprint 07 T1-T3 (arakne por lotes, `fixHairlines`, rasterizado, atlas); este sprint ("Contrato").
- **Pasos:**
  1. Ids de pieza únicos por fichero → `exportSymbols(swf, ids)` (arakne `-c`) → `fixHairlines(escala 2)` →
     `rasterize`. Origen de la textura = (0,0) del carácter.
  2. Máscara de las piezas con zona: misma imagen con RGB = 255 y alfa intacto (`p<id>m`).
  3. Un atlas por sprite (`atlas-<n>`), con el empaquetador del sprint 07.
- **Checks nombrados (`test/rc/sprites-pieces.rc.test.ts`):** `10.swf exports one texture per unique piece`,
  `zone masks are white with original alpha`, `piece textures are byte-identical across two runs`.
- **Test primero:** no.

### T5: modo horneado (DEVIN, mecánico)

- **Lectura:** sprint 05 (`sprite.mode` del censo); este sprint ("Contrato", `bakedFrames`).
- **Pasos:** para los sprites con `mode: "baked"`, `exportSymbols(swf, [export], {fullAnimation: true, frames: alcanzables})`,
  rasterizar cada frame alcanzable, deduplicar por hash del PNG y escribir `bakedFrames`.
  **Ajuste de T1:** lo que se hornea es cada tick de la reproducción grabada (README §8); arakne
  sirve directamente cuando el tick coincide con su modelo de subs, si no se compone con las piezas.
  **Implementación:** el horneado usa `php/tick.php` (API de arakne con cabezas lectoras por
  instancia), no `--full-animation` ni composición de piezas; deduplica por (hash del PNG, origen).
  Desde la revisión T8 solo se hornean los ficheros con filtros de colocación.
- **Checks nombrados:** `test/rc/sprites-baked.rc.test.ts` → `1001.swf walkR bakes 39 frames with dedupe`,
  `baked sprites have no parts and no zones`.
- **Test primero:** no.

### T6: accesorios y jinetes (DEVIN, reglas cerradas)

- **Lectura:** este sprint ("Etiquetas de los accesorios", reglas de duplicados); A §2.1-2.3; sprint 05 (`sub: chain|outOfChain`).
- **Pasos:**
  1. `accessories.ts`: símbolos `<tipo>_<gfx>` de la cadena en orden `a1..a8`, luego los de fuera
     de la cadena que no estén ya; una textura por etiqueta (primer frame de cada etiqueta).
  2. `riders.ts`: `clips/sprites/chevauchor/*.swf` con el mismo flujo que los sprites (modo piezas)
     → `OUT/riders/<gfx>/`.
- **Checks nombrados (`test/rc/sprites-accessories.rc.test.ts`):**
  - `accessory 16_249 has sides R L F B S`
  - `accessory 18_61 has walking sides WL WR WS WF WB`
  - `duplicates resolve to first in a1..a8 and warn when content differs`
  - `86 riders exported in parts mode`
- **Test primero:** no.

### T7: etapa completa y cobertura (DEVIN, mecánico)

- **Lectura:** sprint 05 (censo, exclusiones); este sprint ("Entregables").
- **Pasos:** `pnpm pipeline sprites` recorre los sprites no excluidos del censo (1.236 menos los 16
  sin exports; los 9 de `sub: creature` se escriben en `OUT/creatures/<gfx>/` con `kind: "creature"` y las 5 auras en
  `OUT/auras/<id>/` con `kind: "aura"`), los jinetes y los accesorios; valida cada `meta.json` contra el esquema; escribe
  `sprites-summary.txt` (parts/baked, piezas, texturas, bytes) y `sprites-warnings.json`.
- **Checks nombrados (`test/rc/sprites-stage.rc.test.ts`):** `every non excluded sprite has a valid meta`,
  `every sprite is in parts mode unless placement filters force baked` (revisión T8; antes
  `parts mode count equals census mode parts`), `special sprites are flagged`,
  `sprites output stays within the provisional size budget` (revisión T8, menos de 800 MiB),
  `9 demonis creatures go to creatures/ and do not overwrite sprites 1537 and 1538`.
  Comando: `pnpm pipeline sprites` termina con `sprites: <n> sprites (<p> parts, <b> baked), 86 riders, <a> accessories, 0 errores`.
- **Test primero:** no.

### T8: verificación por recomposición y revisión visual (DEVIN la herramienta, OPUS el criterio)

- **Lectura:** este sprint; sprint 07 T8.
- **Pasos:**
  1. (DEVIN) `compose-svg.ts`: construye un SVG con las piezas de un frame (como `<image>` de
     cada textura con su matriz) y lo rasteriza. Compara con el frame completo que exporta arakne
     (`--full-animation`) a la misma escala: diferencia de píxeles con `pixelmatch`. Muestra fija:
     las 7 clases de personaje 10..121 (macho, `staticR`, `walkR`, `anim0R`), 20 monstruos y 5 monturas.
  2. (DEVIN) Mosaico de tintes: la misma muestra con los colores de prueba `zona1=#ff0000`,
     `zona2=#00ff00`, `zona3=#0000ff`, y el Feca (10) con sombrero `16_249`, capa `17_164`, escudo
     y mascota `18_61`, componiendo los accesorios en sus huecos.
  3. (OPUS) Revisar los mosaicos y las diferencias que superen el umbral; ajustar el algoritmo o
     anotar en `known-issues.json` con motivo. Umbral inicial: menos del 1 % de píxeles distintos.
     Sensibilidad de pixelmatch 0,2 (con 0,1 sale un 4-10 % de borde remuestreado). La revisión T8
     añade a la muestra 10 monstruos que el censo hornea y salen en piezas (grupo `converted`).
- **Checks nombrados:** `test/rc/sprites-compose.rc.test.ts` → `recomposed frames match arakne full frames on the fixed sample`
  (con `known-issues.json`); mosaicos en el informe.
- **Test primero:** no.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| `schema accepts the documented example`, `types match schema` | `tools/pipeline/test/unit/sprites-schema.test.ts` | Contrato |
| 3 tests de aplanado | `tools/pipeline/test/rc/sprites-flatten.rc.test.ts` | Línea de tiempo |
| 5 tests de anotaciones (incluye 9.5 y 9.6) | `tools/pipeline/test/rc/sprites-annotate.rc.test.ts` | Zonas, huecos, eventos, frames muertos |
| 3 tests de piezas | `tools/pipeline/test/rc/sprites-pieces.rc.test.ts` | Texturas y máscaras |
| 2 tests de horneado | `tools/pipeline/test/rc/sprites-baked.rc.test.ts` | Modo horneado |
| 4 tests de accesorios y jinetes | `tools/pipeline/test/rc/sprites-accessories.rc.test.ts` | Accesorios |
| 3 tests de etapa | `tools/pipeline/test/rc/sprites-stage.rc.test.ts` | Cobertura |
| `recomposed frames match arakne full frames on the fixed sample` | `tools/pipeline/test/rc/sprites-compose.rc.test.ts` | Fidelidad |

## Criterios de aceptación

```bash
pnpm check                          # verde
pnpm pipeline sprites               # "sprites: ... 0 errores"
pnpm test:pipeline -- sprites       # todos en verde
```

Y en el informe: el `meta.json` real de `10.swf` (recortado) y los mosaicos de T8.

## Fuera de alcance

- Dibujar actores en Pixi, espejo por dirección, caída a `static`, reproductor de animación: sprint 13.
- Ejecutar el AS de los sprites `special`: sprint 09 (decisión sobre el intérprete).
- Comparación con FFDec y presupuesto global: sprint 10. Medida de la revisión T8 para el
  presupuesto: ver el informe (`sprints/reports/sprint-08.md`, "Revisión T8 (Opus)").

## Trampas conocidas

- **Exportar frame a frame todo el personaje** da 11.366 SVG y 378 MB para el Feca (A §7.1). Por eso
  el modo piezas: miles de texturas por clase, no decenas de miles.
- **El tinte no es `tint` sobre la textura original**: la zona es color plano. Sin la máscara blanca,
  el color sale multiplicado por el relleno original y no coincide con Flash.
- **`mcToHide` casi nunca existe.** No inventes una cabeza sin pelo para todas las clases.
- **Mayúsculas y minúsculas en `applyAnim`** (`'Static'`, `'static'`): `next` siempre en minúsculas.
- **`clipDepth`**: algunas piezas son máscaras de Flash. Si el algoritmo de T1 no las soporta, el
  sprite se marca en `known-issues.json` en vez de exportarse mal en silencio.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | Prioridad de accesorios duplicados (666) | Bajo | Primero en `a1..a8`; fuera de la cadena solo si no existe; validación visual en T8 |
| 2 | ¿Se usan los accesorios de fuera de la cadena (`a_capes_frigost`, `a_chapeaux_frigost`, `accessories_autres`)? | Bajo | Se exportan con `inChain: false` |
| 3 | Máscaras `clipDepth` dentro de piezas: ¿horneado parcial o soporte de máscara en runtime? | Bajo | Decidido en T1 (provisional): dentro de una pieza inerte se hornean en su textura; en las pistas, colocación con `clip` y máscara en runtime (avisado al sprint 13) |
| 4 | ¿Cómo se representan los sprites animados anidados (949 ficheros)? | Bajo | Decidido en T1 (provisional): `subs` con cabeza lectora propia, como los MovieClip de Flash (README §9) |
| 5 | ¿Qué es `frames` cuando hay frames interiores no alcanzados? | Bajo | Decidido en T1 (provisional): último frame alcanzable + 1; los interiores se publican para no renumerar los `goto` |
| 6 | Scripts de frame condicionales (1.332 frames con `If`) | Bajo | Decidido en T1 (provisional): eventos con `cond` (`lastAnim`, `random`, `opaque`); `opaque` vale falso y marca `special` |
| 7 | ¿Qué hornea el modo `baked` con subs animadas? | Bajo | Decidido en T1 (provisional): la reproducción grabada por ticks del escenario por defecto, con `loopFrom`; render con `php/tick.php` (API de arakne con cabezas lectoras por instancia), deduplicado por (hash del PNG, origen); tope de 600 ticks con aviso `bakeCap` |
| 8 | ¿Dónde van las 5 auras de `clips/auras`? | Bajo | Decidido en T1 (provisional): `OUT/auras/<id>/`, `kind: "aura"`, animación `_root` |
| 9 | Filtros de colocación fuera de piezas inertes | Bajo | Decidido en T1 (provisional): no se representan en modo piezas (aviso `filterIgnored`); desde la revisión T8, un fichero que no necesita piezas y los tendría se hornea (`bakedFallback`) |
| 10 | Tamaño de `meta.json` en modo piezas (4,1 GB sin comprimir) | Medio | Schema 2 en `meta.json.gz`: tablas `mats` (a-d con 4 decimales, tx y ty con 2), `cxs`, `places`, `poses` y `track` por índice, gzip determinista. Decisión provisional del orquestador (revisión T8) |
| 11 | Modo de los 801 ficheros que el censo hornea (2,3 GB de atlas) | Medio | Modo piezas salvo que el fichero no exija piezas y en piezas perdería filtros (de colocación o del envoltorio del export), necesitaría más de 1.000 texturas (formas morph de `2519.swf`, `2520.swf`, `1067.swf`, `2533.swf`), piezas de más de 4.096 px o piezas que arakne no exporta: quedan horneados 32 sprites y 2 auras (aviso `bakedFallback`). Las piezas que una colocación amplía más de 1,25 veces se rasterizan a escala `2 * res` (`res` en `parts`). Decisión provisional del orquestador (revisión T8) |
| 12 | Detalles de implementación de T2-T8 | Bajo | Test 9.6 cuenta `playSound`, `applyEnd` y `applyAnim` (también `_global.GAC.*`); `hide` hacia subs hermanas de 2+ frames con cualquier nombre (`S_tete`, `F_Tete`...); máscara `<tex>m` también bajo subs con zona heredada; `parseSwf` hereda matriz, color, nombre y máscara en un `PlaceObject2` con `move` y carácter (como arakne y Flash); WebP `effort 4` en sprites y accesorios; pixelmatch 7.2.0 con sensibilidad 0,2; `sprites/2720a/` con `gfxId` 2720; texturas de más de 4.096 px como hueco transparente (`oversizedTexture`); frames rotos en el SWF vacíos con aviso (`arakneEmpty`). Decisión provisional del orquestador (revisión T8) |
