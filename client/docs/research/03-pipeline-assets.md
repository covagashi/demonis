# 03 - Pipeline de assets: SWF -> (SVG maestro + JSON) -> PNG/WebP, y SWF de datos -> JSON

Fecha de la investigacion: 9-oct-2026. Fuente inspeccionada: `Demonis/03-retro/resources/app/retroclient` (en adelante `RC/`).

Convenciones de este informe:

- **VERIFICADO (leido en X:linea)**: dato leido directamente en un fichero o salida de herramienta propia sobre los SWF reales.
- **INFERIDO**: deduccion razonable no comprobada byte a byte. Antes de implementarla en un sprint hay que confirmarla con el test indicado.
- `LOADER_AS/` = descompilado AS2 de `RC/loader.swf` hecho con JPEXS FFDec 26.2.1 (`scratchpad/out/loader_as/scripts/__Packages/...`). Las referencias `Fichero.as:linea` apuntan a ese descompilado (no es codigo del servidor, es la especificacion de comportamiento del cliente Flash).
- `TOOLS/` = `C:/Users/usuario/AppData/Local/Temp/claude/sesion/475ab62a-159f-4a55-9a47-9a6e34d74a25/scratchpad/tools`. Scripts Python propios sin dependencias (`swflib.py` = parser SWF + desensamblador AVM1). Se ejecutan con `uv run python -I TOOLS/<script>.py ...`. OJO en Git Bash: dentro de `-c "..."` usar rutas `C:/...`, no `/c/...`.
- Codigo de Hetwan (`ext/dofuspixiclient`) SIN LICENCIA: solo se describen ideas, no se copia nada.

### Resumen ejecutivo

1. **Todo se reproduce a 60 fps**: la raiz real es `preloader.swf` (60 fps) con `_global.TRIPLEFRAMERATE=true`; el fps de cabecera de cada SWF no cuenta.
2. **Sprites = animacion cut-out**: envoltorio de 1 frame -> linea de tiempo -> ~20-30 piezas de 1 frame recolocadas por matriz. Las zonas de color son subclips `c<Clase>_<Pieza>` tintados con `GAC.applyColor(mc, zona)` = color plano (multiplicador 0 + desplazamiento RGB). Los accesorios se enganchan en huecos con `GAC.applyAccessory(mc, slot 0-4, lado)`; simbolo `<tipoObjeto>_<gfxId>` de `accessories/a1..a8.swf`.
3. **Direcciones**: 8 direcciones -> 5 simbolos (S,R,F,L,B) con espejo en 3, 4 y 7; casi todo salvo walk/static/run solo existe en R/L.
4. **Suelos/objetos**: ids numericos exportados en `g1/g2` (suelos y fondos) y `o1..o12` (objetos), cargados via RSL `ground.swf`/`objects.swf`. 15 frames = 15 pendientes; muchos simbolos multi-frame son **variantes aleatorias**, no animaciones.
5. **Mapas**: `X` en el nombre = el servidor mando clave; el servidor Demonis **ya devuelve el mapa completo y descifrado** con el paquete cliente `GD`.
6. **Lang**: 38 familias por idioma, DoAction con solo literales; convertidas a JSON con un evaluador AVM1 de 120 lineas (10,2 MB para `es`). `versions_<idioma>.txt` manda.
7. **Hechizos**: 489 efectos: 309 timeline, 33 parametricos, 145 procedurales con 125 patrones distintos (no portables a mano) que usan un subconjunto de 37 opcodes AVM1 -> mini interprete AVM1 en TS recomendado.
8. **Herramientas**: arakne/swf 0.5.3 funciona (SVG, por id o export) pero **pierde los contornos finos** (1 twip) al rasterizar; corregible con post-proceso. FFDec sirve de oraculo. resvg-js rasteriza en milisegundos. El Feca exportado frame a frame = 378 MB de SVG: hay que exportar por piezas.

### Scripts escritos para esta investigacion (en `TOOLS/`, reutilizables en el pipeline)

| Script | Que hace |
|---|---|
| `swflib.py` | parser SWF (zlib/LZMA), arbol de sprites, desensamblador AVM1, mini evaluador simbolico de llamadas (previo) |
| `sprtree.py <swf> <export> [prof]` | arbol de un simbolo: piezas, nombres de instancia, frames, etiquetas, llamadas AS |
| `spritecensus.py <dir>` | censo de nombres de export/direcciones/fps de sprites |
| `spritecalls.py <dir>` | censo de llamadas AS con argumentos literales (previo) |
| `acccensus.py <dir>` | censo de simbolos de accesorio y etiquetas (previo) |
| `gfxcensus.py`, `gfxclassify.py <dir>` | censo y clasificacion de simbolos de suelo/objeto |
| `bounds.py <swf> <ids..>|--stats` | bounds en px componiendo matrices |
| `mapcensus.py <dir>` | variables de los SWF de mapa (previo) |
| `avm1eval.py <swf> [--json f] [--summary]` | evaluador AVM1 de datos (lang, mapas) -> JSON |
| `langall.py <data/lang> <idioma> [outdir]` | convierte todas las familias de un idioma segun `versions_<idioma>.txt` |
| `spellclassify.py`, `spellgroups2.py`, `opcensus.py` | clasificacion de hechizos, agrupacion por patron, censo de opcodes |
| `render.cjs` | SVG -> PNG con resvg-js a escala dada |

---

## 0. Inventario real de `RC/` (VERIFICADO con `find`/`du` y cabeceras SWF)

| Carpeta / fichero | Ficheros | Tamano | Contenido | Ruta usada por el cliente (LOADER_AS `dofus/Constants.as`) |
|---|---|---|---|---|
| `clips/gfx/` | 1989 (17 SWF + 1972 PNG) | 1,9 GB | `g1.swf` (12 MB), `g2.swf` (2,3 MB), `g2_frigost1y2.swf` (37 MB), `g3_frigost3.swf` (131 MB) = suelos; `o1..o12.swf` (0,6-8,5 MB) = objetos; `cell.swf`; `frigost_backgrounds/*.png` (1972 PNG) | `GFX_ROOT_PATH = clips/gfx/` (`Constants.as:46`) |
| `clips/sprites/` | 1231 SWF raiz + `accessories/` (12) + `chevauchor/` (86) + `demonis-creatures/` (9) + `sprites.xml` | 224 MB | personajes, monstruos, PNJ, monturas (`<gfxId>.swf`) | `CLIPS_PERSOS_PATH = clips/sprites/` (`Constants.as:49`), `ACCESSORIES_PATH` (`:50`), `CHEVAUCHOR_PATH` (`:51`), `XML_SPRITE_LIST = sprites.xml` (`:88`) |
| `clips/spells/` | 1167 | 11 MB | efectos de hechizo (`<gfx>.swf`) | `SPELLS_PATH` (`:52`) |
| `clips/items/<tipo>/<gfx>.swf` | 6899 en 125 subcarpetas (tipo de objeto) | 36 MB | iconos de inventario | `ITEMS_PATH` (`:56`) |
| `clips/artworks/{big,breeds,faces,illu,mini,servers,symbols}` | 1350 (908 big, 115 faces, 121 mini, 99 servers...) | 15 MB | ilustraciones, caras, emblemas de gremio | `ARTWORKS_PATH`... (`:58-75`) |
| `clips/cinematics/` | 40 | 12 MB | cinematicas | `CINEMATICS_PATH` (`:76`) |
| `clips/maps/` | 5 (`0.swf 2.swf 3.swf dungeon.swf hints.swf`) | 7,2 MB | mapa del mundo / pistas | `LOCAL_MAPS_PATH` (`:84`) |
| `clips/{alignments,challenges,emblems,emotes,evenementials,extra,gifts,jobs,points,smileys,auras}` | 29+48+178+21+52+11+18+38+10+25+5 | <3 MB | iconos UI sueltos | `:62-87` |
| `clips/*.swf` sueltos | `cells, circle, crafter, defaultcc, demonangel, effectsicons, fallenDemonAngel, flag, forbidden, gift, ground, highlight, objects, ready, smileys, statesicons` | <200 KB | piezas de battlefield/UI | `GROUND_FILE`, `OBJECTS_FILE`... (`:97-113`) |
| `data/maps/` | 12744 SWF | 70 MB | un SWF por mapa (solo DoAction) | ver seccion 4 |
| `data/lang/` | `swf/` (299 SWF) + `versions.swf` + `versions_{de,en,es,fr,it,nl,pt}.txt` | 22 MB | textos/datos del juego | `LANG_LOCAL_FILE_LIST = lang/versions.swf` (`:131`) |
| `data/docs/`, `data/tutorials/` | 829 / 114 | 3,1 MB / 0,4 MB | documentos y tutoriales | - |
| `demonis/` | 2828 (238 SWF, 1123 PNG, 19 JPG, 6 SVG, 1442 XML) | 133 MB | contenido propio Demonis (achievements, bestiary, classes, commands, encyclopedia, images, ui) | - |
| `audio/` | `effects.swf`, `musics.swf` | 114 MB | sonidos y musicas empaquetados en SWF | `SOUND_EFFECTS_PACKAGE`, `SOUND_MUSICS_PACKAGE` (`:89-90`) |
| `modules/` | `core.swf`, `soma.swf` | 1,6 MB | `soma.swf` = motor de sonido (`MODULE_SOUNDS_FILE`, `:94`) | - |
| `fonts/` | `bitMini6.woff2` | 16 KB | unica fuente fuera de SWF | - |
| `loader.swf` | 1 | 3,26 MB | toda la UI AS2 + logica del cliente | - |
| `preloader.swf` | 1 | 538 B | raiz real: pone `_global.TRIPLEFRAMERATE=true` y carga `loader.swf` | - |

Cabeceras (VERIFICADO con `swflib.load`):

| SWF | version SWF | fps cabecera | escenario px |
|---|---|---|---|
| `preloader.swf` (raiz embebida por `D1ElectronLauncher.html` como `preloader.swf?electron=yes`) | 8 | **60** | 742 x 556 |
| `loader.swf` | 8 | 20 | 742 x 556 |
| `clips/gfx/g1.swf` | 8 | 12 | 1 x 1 |
| `clips/gfx/o1.swf` | 8 | 60 | 1 x 1 |
| `audio/effects.swf` / `musics.swf` | 8 / 9 | 12 / 20 | 1 x 1 |

**Hallazgo clave de temporizacion (VERIFICADO)**: el reproductor Flash usa el fps del SWF raiz. La raiz es `preloader.swf` a 60 fps, y su init (`init20480`, desensamblado en `scratchpad/out/preloader.txt`) hace `_global.TRIPLEFRAMERATE = true` antes de `loadClip('loader.swf')`. LOADER_AS consulta `dofus.Constants.TRIPLEFRAMERATE` en 25 sitios para dividir velocidades por 3 (ej. `ank/battlefield/VisualEffectHandler.as:118` `speed /= 3`, `:177` `_loc24_ /= 3`, `ank/utils/CyclicExecutor.as:62` `FRAMES_TO_SKIP = TRIPLEFRAMERATE ? 5 : 1`). Conclusion: **todas las lineas de tiempo de sprites, hechizos y objetos se reproducen a 60 fps** en el cliente Demonis, ignorando el fps de cabecera de cada SWF (que varia: ver 1.1). El nuevo cliente debe reproducir las animaciones a 60 fotogramas de linea de tiempo por segundo (16,67 ms por frame).

---

## 1. Sprites (`clips/sprites/<gfxId>.swf`)

### 1.1 Censo (VERIFICADO, `TOOLS/spritecensus.py`, salida en `scratchpad/out/spritecensus.txt`)

- 1231 SWF en la raiz de `clips/sprites/`, 0 errores de parseo.
- fps de cabecera: 40 (813), 60 (158), 50 (78), 25 (70), 20 (56), 12 (55), 30 (1). Irrelevante en ejecucion (ver seccion 0) pero **indica el "ritmo de autor"**: un sprite de 40 fps se ve 1,5x mas rapido de lo que su autor lo previsualizo. Es el comportamiento real del cliente actual, asi que se replica tal cual.
- Version SWF: 7 (868), 8 (222), 9 (95), 15 (46).
- Estilo de exportacion:

| Estilo | Ficheros | Ejemplo | Nota |
|---|---|---|---|
| `<anim><Dir>` (`staticR`, `walkL`...) | 1126 | `10.swf` (Feca macho) | estandar Retro |
| igual + exports extra "Ankama antiguo" (`AnimStatique_1`, `AnimMarche_5`, `Tete_1`... con `Object.registerClass`) | 80 | `11005.swf` | tambien exportan `staticR/walkR...`; los `_1`/`_5` son R/L. Se ignoran los extra |
| sin exports | 16 | `103.swf` | sprites vacios o rotos: el cliente cae a nada. Listar en el test de cobertura |
| otros | 9 | `0.swf` (solo `circle`, escenario 1x1) | `0..8.swf` = clips de reto (`CHALLENGE_CLIP_FILE_*`, `Constants.as:123-131`) |

- 138 sprites importan `4_1` de `clips/sprites/accessories/accessories.swf` (export `[liaison]`, Runtime Shared Library). 25 importan `DefaultURL`.

### 1.2 Estructura de un sprite tipico (VERIFICADO con `TOOLS/sprtree.py`)

Ejemplo personaje de clase: `10.swf` (Feca macho; `sprites.xml` identifica ids). Escenario 550x400, 132 exports:

```
walkS walkR walkL walkF walkB | staticS staticR staticL staticF staticB | runS runR runL runF runB
hitR hitL | dieR dieL | bonusR bonusL | emote1R..emote21L | emoteStatic1R..emoteStatic21L
anim0R/L .. anim18R/L, anim18EndR/L, anim111R/L .. anim117R/L | [liaison] (import de accessories.swf)
```

Ejemplo monstruo: `1001.swf` (Arbracknyde), fps cabecera 40, 57 exports: los mismos `walk/static/run` en 5 direcciones + `hit, die, bonus, appear, emote1..16, anim0..2` en R/L.

Anidamiento (VERIFICADO `sprtree.py RC/clips/sprites/10.swf staticR`):

```
#215 export "staticR"       sprite 1 frame (envoltorio)
  #214 d1                   sprite 21 frames, FrameLabel {6:'static'}  <- linea de tiempo real
    #3   d1                 sprite 1 frame -> DefineShape #2 (sombra, bounds -10.6..10.4 x -6.3..4.2 px)
    #69  d3                 sprite vacio; AS f0: GAC.applyAccessory(this, 2, 'R')      <- hueco de capa
    #81  d5                 sprite; AS f0: GAC.applyColor(cFeca_R_Pied00, 2)
       #79 d1 name=cFeca_R_Pied00 -> DefineShape (relleno de zona)
       #80 d3                       -> DefineShape3 (sombreado/contorno encima, NO se tinta)
    #24  d14                AS: applyColor(cFeca_Jambe00,2); applyColor(cFeca_JambeOurlet00,1)
    ...
    #45  d51                AS: applyColor(cFeca_R_Meche,3)          (pelo = zona 3)
    #97  d63                AS: applyColor(cFeca_R_Corps,1); applyColor(cFeca_R_Capecorps,2)
    #103 d85                AS: applyAccessory(this, 1, 'R', _parent.R_Tete)   <- sombrero, oculta la cabeza
    #56  d99                AS: applyAccessory(this, 4, 'R')                   <- escudo
    #213 d101 name=mcFix    AS: applyAccessory(this, 3, 'R', undefined, true)  <- mascota
```

Es animacion **recortable (cut-out)**: cada frame de `#214` solo recoloca (PlaceObject2 con `move` + matriz) unas 20-30 piezas de 1 frame. Ataque `anim0R` (`#700`, 51 frames): `f9 SOMA.playSound('attak_m'); f15 SOMA.playSound('punch'); f15 GAC.applyEnd(this); f48 GAC.applyAnim(this,'Static')`. Golpe recibido `hitR` (`#261`, 36 frames): `f0 playSound('hit_defaut'), playSound('aie_normal_m'); f33 applyAnim(this,'Static')`. Monstruo `1001 walkR` (`#21`, 39 frames, 11 piezas, sin `applyColor`).

### 1.3 Direcciones (VERIFICADO en `LOADER_AS/ank/battlefield/mc/Sprite.as:486-544` y `GlobalSpriteHandler.as:441-466`)

`setAnim(anim)` pone `anim` en minusculas, anade `"_C"` si lleva a alguien en brazos (`Sprite.as:478-481`) y elige simbolo + espejo:

| direction (0-7) | sufijo simbolo | `_xscale` | significado en pantalla (INFERIDO de la geometria isometrica) |
|---|---|---|---|
| 0 | `S` | +100 | lado, mirando a la derecha (este) |
| 1 | `R` | +100 | diagonal abajo-derecha |
| 2 | `F` | +100 | de frente (abajo) |
| 3 | `R` | **-100** (espejo) | diagonal abajo-izquierda |
| 4 | `S` | **-100** | lado, mirando a la izquierda |
| 5 | `L` | +100 | diagonal arriba-izquierda |
| 6 | `B` | +100 | de espaldas (arriba) |
| 7 | `L` | **-100** | diagonal arriba-derecha |

- Si `attachMovie(anim+dir)` falla, cae a `"static"+dir` (`Sprite.as:576-579`). Solo `walk/static/run` existen en 5 direcciones (S,R,F,L,B); casi todo lo demas (`hit, die, bonus, emoteN, animN, appear`) solo en R/L (censo: `animN (L,R)` 5245 veces; `static (B,F,L,R,S)` 250 ficheros, `static (L,R)` 833). En combate el servidor solo usa diagonales (1,3,5,7), asi que R/L bastan.
- `noFlip` (`Sprite.as:474`) desactiva el espejo; `forcedXScale` lo fuerza (`:545`).
- Montado (`isMounting`): jinete = `clips/sprites/chevauchor/<id>.swf` cargado en `_mcChevauchor` (`Sprite.as:733`); la montura usa simbolos `<anim><Dir>_Front` (profundidad 30) y `<anim><Dir>_Back` (profundidad 10) (`Sprite.as:607-623`). La pieza registrada con `GAC.registerChevauchor(mc)` (51 llamadas en 9 ficheros) da posicion/rotacion/escala del jinete en cada frame (`Sprite.as:671-689`).
- Llevar a otro (Pandawa): sufijo `_C` (`carringR C`...), punto de anclaje = pieza registrada con `GAC.registerCarried(mc)` (21 llamadas, 10 ficheros), `Sprite.as:655-670`.

### 1.4 API `GAC` que llaman los SWF (VERIFICADO en `LOADER_AS/ank/battlefield/GlobalSpriteHandler.as` + censo `scratchpad/out/spritecalls.txt`)

`_global.GAC` es la instancia de `GlobalSpriteHandler`. Censo de llamadas en los 1231 sprites (`TOOLS/spritecalls.py`; los argumentos van en orden de declaracion):

| Llamada | Llamadas / ficheros | Firmas reales mas frecuentes | Semantica (archivo:linea) |
|---|---|---|---|
| `SOMA.playSound(id)` | 14499 / 815 | `'hit_defaut'` 1239, `'death'` 742, `'flotteur'` 576, `'rapid_swish'`, `'step_little'`... | evento de sonido en ese frame; `id` = nombre de sonido de `audio/effects.swf` (seccion 8) |
| `GAC.applyColor(mc, zona[, isMount])` | 13334 / 406 | zona 1: 5013, zona 3: 4312, zona 2: 3863; con `true` (montura): 143 | `GlobalSpriteHandler.as:51-74` |
| `GAC.applyAnim(mc, nombre)` | 12748 / 966 | `'Static'` 11914, `'static'` 471, `'anim18End'` 351, `'StaticR'`, `'jump_End'`, `'Appear'` | al acabar la animacion encadena otra; si `bAnimLoop` guarda la ultima (`:415-429`) |
| `GAC.applyEnd(mc)` | 5928 / 855 | siempre `(this)` | frame de "impacto": si no es bucle llama `sequencer.onActionEnd()` (`:430-440`). Es el punto en que el secuenciador de combate continua (aplicar dano, lanzar siguiente accion) |
| `GAC.applyAccessory(mc, slot, side[, mcToHide[, bFix]])` | 3455 / 193 | `(this,0,'R')` 538, `(this,1,'R',_parent.X)` 241, `(this,2,'R')` 229, `(this,3,'R',undefined,true)` 165, `(this,4,'R')` 156, `(this,3,'WR',undefined,true)` 141 | `:352-414` |
| `GoToLabel` | 1358 / 310 | `'static'` 711, `'cycle'` 595, `'fin'`, `'count'`, `'start'` | bucles internos: la animacion vuelve a la etiqueta |
| `GAC.registerChevauchor(mc)` | 51 / 9 | `(this)` | anclaje del jinete |
| `GAC.registerCarried(mc)` | 21 / 10 | `(this)` | anclaje del personaje llevado |
| `GAC.applyHeadColor/BodyColor/BottomColor(mc)` | 2-3 / 1-2 (`9274.swf`, `9280.swf`) | `(this)` | unicos usos de `getColorIndex()` (tabla de permutacion por clase, `:75-309`); ignorable salvo esos 2 sprites |
| `Math.random/sin/cos/atan2`, `attachMovie`, `onEnterFrame` | 219 / 18 ficheros con `Math.random` | ej. `10002.swf`, `7002.swf` (`attachMovie('semence')`) | sprites con logica procedural: tratar como "especiales" (lista blanca) |

**applyColor exacto** (`GlobalSpriteHandler.as:62-71`): toma `data["color"+zona]` (o `data.mount["color"+zona]` si `isMount` y hay montura), y si no es `undefined`/`-1` aplica `Color.setTransform({ra:0, rb:R, ga:0, gb:G, ba:0, bb:B, aa:100, ab:0})`: multiplicador 0 y desplazamiento = color. Es decir **la pieza de zona se pinta de color plano conservando su alfa**; el sombreado viene de la forma que esta encima (`#80` en el ejemplo) y que no se tinta. Si el color es `-1`/ausente la pieza conserva su color original.

Implicacion para el pipeline: cada pieza de zona se exporta como **mascara blanca** (relleno blanco, mismo alfa) y en PixiJS se le pone `tint = color`; si el color es -1 se usa la textura original. Asi el tintado es gratis (sin filtros) y fiel.

**applyAccessory exacto** (`GlobalSpriteHandler.as:352-414`):

1. `gfx = data.accessories[slot].gfx` = `"<tipoObjeto>_<gfxId>"` (`dofus/datacenter/Accessory.as`: `get gfx(){ return type+"_"+gfxID }`, tipo y gfx salen de `lang items` por id de plantilla).
2. Borra `mc.clip`. Si `bFix` y `direction` es 3, 4 o 7, invierte `mc._x` (la mascota no se espeja con el cuerpo).
3. Si `mcToHide` existe: `mcToHide.gotoAndStop(gfx vacio o "_" ? 1 : 2)` (frame 2 = cabeza "sin pelo" para que el sombrero no atraviese).
4. Modo normal ("compact"): `mc.attachMovie(gfx, "clip", 10)` y `clip.gotoAndStop(side + frame)` si el accesorio trae `frame` (objetos vivos/obvijevan), si no `gotoAndStop(side)`.
5. Modo streaming "explod" (no usado por Demonis: `config.xml` no lo activa, INFERIDO): carga `clips/sprites/accessories/<tipo>/<gfxId>.swf`.

Slots (VERIFICADO en servidor `Demonis/02-game/src/client/Player.java:2717-2791`, `getGMStuffString()`): cadena `arma,coiffe,cape,familier,bouclier` con ids de plantilla en **hexadecimal**; coiffe/cape obvijevan = `<hexId>~16~<look>` / `<hexId>~17~<look>`; mimobiote (efecto 915) sustituye el id. Parseo cliente en `LOADER_AS/dofus/managers/CharactersManager.as:540-566` (`parseInt(x,16)`, `frame = look-1`, minimo 0).

| slot | objeto (servidor) | tipo de objeto en el simbolo |
|---|---|---|
| 0 | `ITEM_POS_ARME` | 2-8, 19-22 (armas, herramientas) |
| 1 | `ITEM_POS_COIFFE` | 16 |
| 2 | `ITEM_POS_CAPE` | 17 (81 = mochila, INFERIDO por los nombres) |
| 3 | `ITEM_POS_FAMILIER` | 18 |
| 4 | `ITEM_POS_BOUCLIER` | 82 |

`side` observado: `R`, `L`, `WR`, `WL` (mascota andando), y en los simbolos de accesorio tambien `S,F,B,RR,RL,WS,WF,WB` (seccion 2).

### 1.5 Etiquetas de frame en sprites (VERIFICADO)

- En sprites de personaje/monstruo los FrameLabel son pocos y funcionales: `static` (bucle de reposo tras intro, ej. `#214` label `{6:'static'}`), `cycle`, `fin`, `count`, `start`. Se exportan como `loops` en el JSON (ver 1.6).
- Las direcciones NO son etiquetas: son simbolos exportados distintos.

### 1.6 JSON de metadatos propuesto por animacion

Un fichero por sprite: `sprites/<gfxId>/meta.json` + atlas `sprites/<gfxId>/atlas-<n>.webp`. Dos modos de render posibles; se propone el **modo A (piezas)** como canonico para personajes de clase y monturas (necesitan tinte y accesorios) y el **modo B (frame horneado)** como optimizacion para monstruos sin `applyColor` ni `applyAccessory` (la mayoria: 406 de 1231 usan color, 193 accesorios).

```jsonc
{
  "gfxId": 10,
  "sourceSha1": "...",                 // hash del SWF de origen (reproducibilidad)
  "authorFps": 60,                      // cabecera, solo informativo
  "playFps": 60,                        // SIEMPRE 60 (TRIPLEFRAMERATE)
  "mode": "parts",                      // "parts" | "baked"
  "parts": {                            // solo modo parts: texturas unicas (piezas de 1 frame)
    "79":  {"tex": "p79", "zone": 2, "anchor": [0.49, 0.5], "boundsPx": [-2.0, 2.05, -2.15, 2.15]},
    "80":  {"tex": "p80"},
    "AC1": {"accessorySlot": 1, "hide": "R_Tete"}   // hueco de accesorio
  },
  "anims": {
    "staticR": {
      "frames": 21,
      "loops": {"static": 6},          // FrameLabel -> indice (0-based)
      "next": "static",                 // de GAC.applyAnim al final (null = se queda en el ultimo)
      "boundsPx": [-15.2, 14.8, -60.1, 6.3],   // union de todos los frames, en px de Flash
      "events": [                       // AS de la linea de tiempo, ordenados por frame
        {"f": 0, "type": "goto", "label": "static", "cond": "lastAnimation"}
      ],
      "track": [                        // modo parts: por frame, lista ordenada por depth
        [ {"d":1,"part":"3","m":[1,0,0,1,0,0]},
          {"d":5,"part":"81","m":[a,b,c,d,tx,ty],"cx":null}, ... ]
      ],
      "accessoryAnchors": [             // por frame: transform del hueco de cada slot
        {"slot":2,"d":3,"side":"R","m":[...]}, {"slot":1,"d":85,"side":"R","m":[...],"hide":"R_Tete"}
      ]
    },
    "anim0R": {"frames":51,"next":"static",
      "events":[{"f":9,"type":"sound","id":"attak_m"},{"f":15,"type":"sound","id":"punch"},
                {"f":15,"type":"end"},{"f":48,"type":"anim","name":"static"}]}
  },
  "dirs": {"walk":"SRFLB","static":"SRFLB","run":"SRFLB","hit":"RL","anim0":"RL"},
  "special": false                      // true si tiene onEnterFrame/Math.random/attachMovie (lista blanca)
}
```

Reglas:

- **Origen/pivote**: el (0,0) del simbolo exportado se coloca exactamente en el punto de la celda: `_x = cell.x`, `_y = cell.y - frac(alturaCelda) * LEVEL_HEIGHT` (VERIFICADO `Sprite.as:176-193`). Que ese (0,0) sea "los pies" es INFERIDO de los bounds (la sombra `#2` de 10.swf esta centrada en y=-6.3..4.2). Se guarda `anchor` en coordenadas normalizadas del recorte de la textura para que `sprite.anchor` de PixiJS caiga en (0,0) de Flash. Verificar con el test 9.4.
- **Unidades**: matrices en px de Flash (twips/20), tal cual del PlaceObject (escala/rotacion en coma fija 16.16 ya convertida).
- `events.type`: `sound` (playSound), `end` (applyEnd), `anim` (applyAnim al final), `goto` (GoToLabel/GotoFrame), `color` no hace falta como evento (es estatico por pieza).
- Las ColorTransform de la linea de tiempo (fundidos, destellos) se guardan en `cx` por colocacion (mul/add RGBA de 8.8) y se aplican con `alpha` + `ColorMatrixFilter` solo cuando difieren de identidad (raro).

---

## 2. Accesorios (sombrero, arma, capa, escudo, mascota)

### 2.1 Donde estan (VERIFICADO)

`RC/clips/sprites/accessories/`:

| Fichero | Tamano | Fecha | Importado por `accessories.swf` |
|---|---|---|---|
| `accessories.swf` | 766 B | jun-2024 | es la RSL: exporta `4_1` y **importa `[Link a1]`..`[Link a8]`** de `a1.swf`..`a8.swf` |
| `a1.swf`..`a8.swf` | 97 KB - 1,17 MB | 2023-oct 2026 (`a6.swf` 3-oct-2026) | si |
| `a_capes_frigost.swf`, `a_chapeaux_frigost.swf`, `accessories_autres.swf` | 174 KB, 420 KB, 790 KB | ago-2026 / 2023 | **NO** (no estan en la cadena de imports; ningun fichero de 03-retro salvo `manifest.json` los menciona). INFERIDO: huerfanos o reservados; el pipeline los exporta igualmente pero marca `inChain:false` |

Mecanismo: cada sprite de personaje importa `4_1` de `accessories.swf` (138 sprites) -> Flash carga la RSL -> la RSL importa a1..a8 -> todos los simbolos `<tipo>_<gfx>` quedan disponibles para `attachMovie` dentro del sprite.

### 2.2 Nombres y etiquetas (VERIFICADO, `TOOLS/acccensus.py`)

1738 nombres de export unicos en los 12 ficheros; 666 nombres repetidos en varios ficheros (p. ej. piezas internas `Chapeau_0`, `Cape_5`, y simbolos `<tipo>_<gfx>` reexportados). Prefijos de tipo: 16 (380 simbolos, sombreros), 17 (258, capas), 82 (235, escudos), 6 (190, espadas), 4 (169, bastones), 7 (144, martillos), 5 (140, dagas), 2 (133, arcos), 3 (132, varitas), 19 (112, hachas), 8 (110, palas), 18 (99, mascotas), 20 (44, herramientas), 81 (30), 22 (6), 1 (2), 21 (2).

**Regla de resolucion de duplicados**: INFERIDO "gana el primer fichero importado (a1 antes que a8)". Verificar en el sprint de pipeline cargando el cliente actual con un sombrero duplicado; mientras tanto el exportador debe emitir un aviso por cada `<tipo>_<gfx>` duplicado con contenido distinto (hash de bytes del DefineSprite).

Etiquetas de frame = lado (`side`) del accesorio (conteo de simbolos por conjunto de etiquetas):

| Conjunto de etiquetas | Simbolos | Ejemplo | Uso |
|---|---|---|---|
| `R, L` (2 frames) | 1417 | `a2.swf 17_200` `{0:'R',1:'L'}` | armas, escudos, la mayoria |
| `R, L, F, B, S` | 375 | `a1.swf 16_249` `{0:R,3:L,6:F,9:B,12:S}` | sombreros (5 direcciones) |
| `L, R, RR, RL` | 264 | `a2.swf 17_164` | capas: `RR/RL` = variante corriendo (INFERIDO) |
| `L,R,S,F,B, WL,WR,WS,WF,WB` | 99 | `a3.swf 18_61` | mascotas: `W*` = andando |
| `R0..R19, L0..L19, F0.., B0.., S0..` | 3 (+variantes de 6-12 looks) | `a1.swf 16_211` | objetos vivos (obvijevan): `side + frame` con `frame = look-1` |
| `B,L,R,RL,RR` / `B,F,L,R,RL,RR,S` | 16 / 1 | `a_capes_frigost.swf 17_17268` | capas Frigost |

Frames por simbolo: 2 (1417), 14 (247), 15 (146), 17 (134), 20 (85), 55 (72), ... hasta 400. Un mismo `side` puede ocupar varios frames (subanimacion, ej. sombrero con 3 frames por lado): el cliente hace `gotoAndStop(side)` y por tanto **solo se ve el primer frame de cada etiqueta** salvo que el simbolo hijo tenga su propia linea de tiempo.

### 2.3 Anclaje (VERIFICADO + INFERIDO)

- El accesorio se coloca como hijo `clip` (profundidad 10) del **hueco** (pieza vacia con el `applyAccessory` en su frame 0). El hueco es una pieza mas del rig y por tanto hereda la matriz de cada frame de la animacion: el anclaje por frame = matriz acumulada del hueco (VERIFICADO: estructura en 1.2; `#69 d3` capa, `#103 d85` sombrero, `#56 d99` escudo, `#213 d101 mcFix` mascota).
- Exportar accesorios en el pipeline: un atlas por tipo (`accessories/<tipo>.webp`) con una textura por `<tipo>_<gfx>/<side>[<n>]` (primer frame de cada etiqueta), anchor en el (0,0) del simbolo. En runtime: `accessorySprite.setFromMatrix(anchorMatrixDelFrame)` dentro del contenedor del sprite, con el mismo z-order (depth) que el hueco.
- Mascota con `bFix`: si direction es 3, 4 o 7 invertir la `tx` del hueco (`GlobalSpriteHandler.as:366-375`).
- Sombrero con `mcToHide`: el AS pasa `_parent.R_Tete`/`_parent.L_Tete`, pero en la practica casi nunca existe esa instancia (VERIFICADO buscando instancias `*Tete*` en los sprites de clase 10..121: solo `80.swf` tiene `L_Tete` con 2 frames y `100.swf` tiene `L_Tete`/`R_Tete` de 1 frame; en el resto `mcToHide` es `undefined` y la llamada no hace nada). Regla: si la instancia existe y tiene 2 frames, frame 2 (indice 1) cuando hay sombrero (`gfx` no vacio y distinto de `"_"`), frame 1 si no. El JSON de la pieza guarda ambas texturas solo en esos casos.

---

## 3. Suelos y objetos de mapa (`clips/gfx`)

### 3.1 Como se cargan (VERIFICADO)

`config.xml` no tiene nodo `<streaming>`, asi que `CONFIG.isStreaming` queda falso y `STREAMING_METHOD = ""` (`LOADER_AS/dofus/DofusLoader.as:897-906`, `ank/battlefield/Constants.as:3-6`). En ese modo:

| Capa | Libreria cargada | Cadena RSL (VERIFICADO con `swflib.parse`) | Como se instancia (`ank/battlefield/MapHandler.as`) |
|---|---|---|---|
| Fondo (`backgroundNum`) | `clips/ground.swf` (`GROUND_FILE`) | `ground.swf` exporta `[export]` e importa `[Link_g1-ground]` de `g1.swf` y `[Link_g2-ground]` de `g2.swf`; define `attach(symbol,name,depth)` = `clips.attachMovie(...)` | `Ground.attach(backgroundNum, "background", -1)` (`:150-153`). **El fondo comparte espacio de ids con los suelos** (ej. `g1:1` mide 1000x631 px) |
| Suelo (`layerGroundNum`) | idem | idem | `Ground.attach(layerGroundNum, "cell"+i, i)`; si `groundSlope != 1` -> `gotoAndStop(groundSlope)`; si no y `layerGroundRot != 0` -> `_rotation = rot*90` y si es 90/270 `_xscale=51.85, _yscale=192.86`; si `layerGroundFlip` -> `_xscale *= -1` (`:253-298`) |
| Objeto 1 (`layerObject1Num`) | `clips/objects.swf` (`OBJECTS_FILE`) | importa `[Link_oN-objects]` en este orden: **o9, o8, o7, o6, o5, o4, o3, o2, o1, o12, o11, o10**, mas `6559` (o6), `632`/`631` (o2) y `[Link_cell-objects]` (`cell.swf`) | `Object1.attachMovie(id, "cell"+i, i)`; rotacion solo si `groundSlope==1 && layerObject1Rot!=0` (mismo 51.85/192.86); flip `_xscale *= -1` (`:305-350`) |
| Objeto 2 (`layerObject2Num`) | idem | idem | `Object2.attachMovie(id, "cell"+i, i*100)`; si `layerObject2Interactive` se convierte en `InteractiveObject`; flip -> `_xscale=-100` (`:448-470`) |
| Objeto externo (`layerObjectExternal`) | fichero por URL | - | `InteractiveObject.loadExternalClip(...)`, profundidad `i*100+1` (`:352-368`) |
| Celda de interaccion | `clips/cells.swf` -> `cell.swf` (`i1..i15`) | `[Link_cell-objects]` | `InteractionCell.attachMovie("i"+groundSlope, "cell"+i, i)` (`:208-216`) |

Geometria (VERIFICADO `ank/battlefield/Constants.as:7-18` y `MapHandler.as:178-205`):

- `CELL_WIDTH=53`, `CELL_HEIGHT=27`, `CELL_HALF_WIDTH=26.5`, `CELL_HALF_HEIGHT=13.5`, `LEVEL_HEIGHT=20`, `DISPLAY_WIDTH=742`, `DISPLAY_HEIGHT=432`, mapa por defecto 15x17.
- Posicion de la celda i (recorrido en zigzag): `x = col*53 + (filaImpar ? 26.5 : 0)`, `y = fila*13.5 - 20*(groundLevel-7)`. Cada fila alterna ancho `width-1` / `width`.
- `CELL_COORD[slope]` (16 entradas, indices 1-15) = 4 vertices del rombo para cada pendiente; con slope 1 = `[[-26.5,0],[0,-13.5],[26.5,0],[0,13.5]]`: **el (0,0) del simbolo es el centro del rombo de la celda**.

Casos especiales Demonis (VERIFICADO `MapHandler.as:54-66,118-160,370-405`):

- Mapas `21000-21895`, `21900-21920`, `20694-20697` con `backgroundNum != 0`: fondo = `clips/gfx/frigost_backgrounds/<backgroundNum>.swf` (un bitmap por mapa).
- Mapas `31368-31432`: fondo "solo visual" = simbolo `backgroundNum` de `g3_frigost3.swf`; mapas `14000-14008`, `20600-20670`, `20673-20677`, `20694-20698`: de `g2_frigost1y2.swf` (`getFrigostGroundFile`).
- `layerObject2Num == 7536` o `7558..7562`: no se dibuja simbolo; se crea un hitbox invisible 54x49 (`-27,-42` a `27,7`) y se carga `clips/gfx/frigost_resources/<mapId>_<celda>.png` como cubierta oculta. **Esa carpeta no existe en `RC/`** (VERIFICADO con `ls`): huella de un recurso incompleto.
- Mapa `20605`, celda `239`, objeto `7000`: hitbox poligonal a mano.

### 3.2 Contenido de cada libreria (VERIFICADO, `TOOLS/gfxcensus.py` y `TOOLS/gfxclassify.py`; salida en `scratchpad/out/gfxcensus.txt`, `gfxclassify.txt`)

| SWF | exports numericos | rango ids | bitmaps incrustados | notas |
|---|---|---|---|---|
| `g1.swf` | 498 | 1..579 | 323 JPEG3 (con alfa), 43 DefineBits, 18 JPEG2, 17 Lossless | suelos + fondos |
| `g2.swf` | 126 | 489..635 | 89 JPEG3, 8 DefineBits | suelos + fondos |
| `g2_frigost1y2.swf` | 144 | 14001..40071 | 105 JPEG2, 18 JPEG3, 20 Lossless2 | todos de 1 frame; mediana 742x432 px = **fondos completos de mapa** |
| `g3_frigost3.swf` (131 MB) | 67 | 50000..51001 | 65 Lossless2, 2 JPEG2 | fondos Frigost 3 |
| `o1..o12.swf` | 130-1313 por fichero, **6310 ids unicos** | 1..201000 | sobre todo JPEG3 | objetos; `o12` tiene 1313 |
| `cell.swf` | `i1..i15` (no numericos) | - | - | rombos de interaccion por pendiente |
| `frigost_backgrounds/` | 921 SWF + 1051 PNG (900 nombres en comun) | 17409..51001 | cada SWF = 1 DefineShape con 1 `DefineBitsLossless2` de **1247x881 px** en escenario 743x434 | Los PNG (743x434 RGB, ej. `17409.png` 482 KB) no los carga el cliente Flash (pide `.swf`); INFERIDO: renders previos de Demonis. Son 1,7 GB de los 1,9 GB de `gfx/` |

Ids de suelo unicos: 835 (g*), sin duplicados entre ficheros g. Ids de objeto: 6310 unicos con 27 ids repetidos entre ficheros o* (ej. 7 entre `o2`/`o6`, 3 entre `o1`/`o2`). Con el orden de importacion de `objects.swf` el que gana es INFERIDO (probablemente el primero importado, o9 antes que o1); el pipeline debe emitir aviso y aplicar la misma regla, validada visualmente en el sprint.

Clasificacion de simbolos (frames del simbolo exportado + AS de su subarbol):

| Clase | g* | o* | Que es | Tratamiento en el pipeline |
|---|---|---|---|---|
| `static` (1 frame, sin AS relevante) | 695 | 5378 | la inmensa mayoria | 1 textura |
| `random_variant` (N frames + `random(N)+k` y `gotoAndStop`) | 93 | 328 | variantes visuales elegidas al azar al colocar (ej. `g1:510` 3 frames; script `Push 3; RandomNumber; Push 1; Add2; GotoFrame2 play=0` = `gotoAndStop(random(3)+1)`, `scratchpad/out/g1.code.txt`) | N texturas + `variants:N`; el cliente elige variante con hash determinista `(mapId, cellId)` para que no "parpadee" al recargar (el original usa `random`) |
| `random_child` (1 frame, el azar esta en un hijo, a veces en `onClipEvent(load)` con `this._totalframes`) | 43 | 429 | idem anidado | igual: exportar las variantes del hijo |
| `stop_multi` (N frames, `stop()` en f0, sin azar) | 4 (todos de 15 frames: `g1:3, 6, 69, 501`) | 102 (4-5 frames: 89; 12-50 frames: 6) | suelos: **15 frames = 15 pendientes** (`groundSlope` 1..15, `gotoAndStop(slope)`); objetos: estados de objeto interactivo (cosechable, puerta...) que el servidor cambia con `GDF` | N texturas indexadas por frame (1-based como en Flash) |
| `anim_loop` (N frames sin stop) | 0 | 15 (ej. `o1:26` 246 f, `o1:210` 144 f) | animacion ambiental en bucle | atlas de frames, 60 fps |
| `anim_child` (1 frame con hijo animado en bucle) | 0 | 80 | agua, fuego, molinos... | atlas de frames del hijo + transform del hijo |
| `procedural` (`onEnterFrame`/`attachMovie`/`setInterval`/`getTimer`) | 0 | 7 (ej. `o1:389`, `o1:390` 654 f, `o4:2000` 57 f, `o4:6554`, `o4:7546-7547`) | efectos programados | lista blanca: horneado a frames (render de N frames con el AS ejecutado en Ruffle) o reimplementacion manual |

Ademas hay AS en objetos que llama `applyColor` (o1: 29, o4: 12, o12: 6, o9: 3), `applyAccessory` (o9: 5) y `playSound` (o5: 8): son copias de piezas de sprite metidas en la libreria de objetos (ej. `o9` exporta `CapRunR-127`, `16_166`; `o4` exporta `staticR`, `anim1R`). En un objeto de mapa `GAC.getSpriteData` no encuentra sprite y la llamada no hace nada (VERIFICADO por lectura de `GlobalSpriteHandler.as:478-494`): se ignoran.

### 3.3 Tamano y registro (VERIFICADO, `TOOLS/bounds.py --stats`, bounds del frame 0 componiendo matrices, en px Flash)

| Libreria | n | ancho p10/p50/p90 | alto p10/p50/p90 | xmin p50 | max |
|---|---|---|---|---|---|
| `g1.swf` | 494 | 53 / 69,2 / 344 | 27 / 54 / 433,5 | -29,7 | 1267 x 1128 (`g1:337`, fondo) |
| `g2.swf` | 125 | 74 / 109,5 / 708 | 40 / 62,5 / 600 | -54,1 | 1175 x 835 |
| `g2_frigost1y2.swf` | 144 | 742 / 742 / 800 | 432 / 432 / 620 | 0 | 800 x 620 (fondos, origen arriba-izquierda) |
| `o1.swf` | 498 | 28,9 / 72,8 / 272 | 24,5 / 98,3 / 295,5 | -31,2 | 800 x 610 |
| `o5.swf` | 501 | 35 / 90 / 337 | 49 / 129 / 339 | -44,1 | 791 x 806 |

Sprites (mismo script): Feca `10.swf staticR` = `-7.6..7.5 x -38.5..3.0` (15x41 px), `walkR` = 18x41; monstruo `1001.swf walkR` = 51x48.

- Suelo tipico = rombo de 53x27 con (0,0) en el centro (ej. `g1:3` frame 0 bounds `-26.8..28.2 x -13.9..15.1`). Los suelos grandes son fondos pintados que se colocan en (0,0) del contenedor (origen = centro de la celda 0).
- Objetos: (0,0) = centro de la celda donde se colocan; crecen hacia arriba (y negativa) y lateralmente. Los de 800x600 con origen (0,0) son superposiciones a pantalla completa (ej. `o1:631/632`).
- Recomendacion de resolucion: el escenario Flash es 742x432 y Electron lo escala a la ventana (1920x1080 => ~2,5x). Rasterizar suelos/objetos/sprites a **escala 2 (base) y 3 (opcional, pantallas 4K)** desde el SVG maestro. Fondos bitmap (`g2_frigost*`, `g3_frigost3`, `frigost_backgrounds`) ya son bitmaps: no hay SVG, se recodifican a WebP manteniendo su resolucion nativa (1247x881 para Frigost).

### 3.4 Formato de salida propuesto (tiles)

```
assets/tiles/ground/<id>.svg          (maestro; si N>1 frames: <id>_f<k>.svg, k 1-based)
assets/tiles/object/<id>.svg
assets/tiles/atlas/ground-<n>.webp + ground-<n>.json   (spritesheet PixiJS, escala @2x)
assets/tiles/atlas/object-<n>.webp + object-<n>.json
assets/backgrounds/<id>.webp            (fondos >= 742x432, sueltos, fuera del atlas)
assets/tiles/tiles.json                 indice global:
{
  "ground": { "3":   {"kind":"stop_multi","frames":15,"origin":[26.8,13.9],"sizePx":[55,29],"tex":["g3_f1","g3_f2"]},
              "510": {"kind":"random_variant","frames":3},
              "1":   {"kind":"static","isBackground":true} },
  "object": { "26":  {"kind":"anim_loop","frames":246,"fps":60},
              "389": {"kind":"procedural","whitelist":true} },
  "duplicates": [{"id":"632","files":["o1.swf","o2.swf"],"chosen":"o2.swf","sameContent":false}],
  "source": {"g1.swf":"<sha1>"}
}
```

- `origin` en px Flash dentro de la textura (para `sprite.anchor`). La rotacion 90/270 de suelos y objetos 1 se aplica en runtime con la misma escala 0,5185/1,9286 del original (no se pre-genera).
- Formas rellenas SOLO con bitmap (fondos, muchos suelos JPEG3 como `g1:510`) no se rasterizan a 3x: se rasterizan a la densidad nativa del bitmap (sacada de la matriz del relleno). Ejemplo medido: `g1:1` (fondo 1000x631 relleno con patron bitmap) a 3x da un PNG de 3000x1893 y 7,3 MB, sin ganar detalle.
- Limite del formato de celda (VERIFICADO `ank/battlefield/utils/Compressor.as:39-83`): `layerGroundNum` cabe en 11 bits (max 2047) y `layerObject1Num/2Num` en 14 bits (max 16383). Los ids de `g2_frigost1y2` (14001..40071), `g3_frigost3` (50000..51001) y los de `o12` por encima de 16383 (hasta 201000) **solo son alcanzables como `backgroundNum`** (variable libre del SWF de mapa) o por codigo especial; el pipeline los exporta como fondos.

---

## 4. Mapas (`data/maps/*.swf`)

### 4.1 Nombre de fichero (VERIFICADO)

- 12744 SWF. Patron `<id>_<fecha>[X].swf`: 11611 con `X`, 1133 sin `X`; 1253 ids tienen mas de un fichero (varias fechas). Ejemplos: `10000_0706131721X.swf`, `7411_0711291819X.swf`. Ademas hay nombres no numericos en la parte "fecha": `13000_Kanigxp.swf`, `14000_Serre du Royalmouth - Salle finale.swf` ... `14008_Mine de Sakai - Salle finale.swf` (mapas Demonis).
- Regla del cliente (VERIFICADO `LOADER_AS/dofus/managers/MapsServersManager.as:33-47`): el nombre se construye como `id + "_" + date + (hayClave ? "X" : "") + ".swf"`, donde `id`, `date` y `key` vienen del paquete `GDM|<id>|<date>|<key>` (servidor `Demonis/02-game/src/common/SocketManager.java:332-336`). **`X` significa "el servidor envio una clave no vacia"**, no "el contenido esta cifrado": 1792 ficheros `X` llevan `mapData` en claro (ej. `21000_2609061800X.swf`). La `fecha` es una cadena opaca (puede ser texto) que solo sirve para versionar el fichero.

### 4.2 Variables que define (VERIFICADO `TOOLS/mapcensus.py` sobre los 12744; desensamblado ejemplo `scratchpad/out/map10298.txt`)

Cada SWF tiene un unico DoAction en el frame 0 que hace `System.security.allowDomain(_parent._url)` y luego `SetVariable` en este orden:

| Variable | Tipo | Presente en | Ejemplo (`10000_0706131721X.swf`) | Uso en el cliente (`MapsServersManager.as:111-150`) |
|---|---|---|---|---|
| `id` | numero | 12744 | 10000 | id de mapa |
| `width` | numero | 12744 | 15 | columnas |
| `height` | numero | 12744 | 17 | filas |
| `backgroundNum` | numero | 12744 | 341 | simbolo de fondo (0 = sin fondo) |
| `ambianceId` | numero | 12744 | 0 | ambiente sonoro (`AUA` de `lang audio`) |
| `musicId` | numero | 12744 | 128 | musica (`AUM`) |
| `bOutdoor` | bool | 12744 | true | exterior (ciclo dia/noche) |
| `capabilities` | numero | 12744 | 98 | bits: `&1==0` puede desafiar, `>>1&1==0` puede agredir, `>>2&1==0` puede guardar zaap, `>>3&1==0` puede teletransportar |
| `mapData` | string | 12744 | `'771f2665...'` (9580 chars) | celdas; 10 chars por celda en claro |
| `canAggro`, `canUseObject`, `canUseInventory`, `canChangeCharac` | bool | 12407-12408 | true | `bCanAttackHunt`, `bCanUseItem`, `bCanEquipItem`, `bCanBoostStats` |

No hay variable `key` en el SWF: la clave solo llega por red.

Contenido de `mapData`:

| Caso | Ficheros | Formato | Ejemplo |
|---|---|---|---|
| cifrado | 9819 (todos con `X`) | hex, longitud = 2 x (10 x celdas); 15x17 => 9580 | `771f266559044934...` |
| en claro con `X` | 1792 | 10 chars por celda del alfabeto `a-zA-Z0-9-_` | `HhaaeaaaaaHhGaeaaaaa...` |
| en claro sin `X` | 1133 | idem | `13000_Kanigxp.swf` |

Descifrado (VERIFICADO identico en cliente `LOADER_AS/dofus/aks/Aks.as:367-380` y servidor `CryptManager.java:120-152`): `k = prepareKey(key)`; `c = parseInt(checksum(k),16)*2` donde `checksum` = suma de `charCode % 16` de cada caracter de `k`, modulo 16, en hex; para cada par hex `i`: `chr(byte ^ k.charCodeAt((i + c) % k.length))`; al final `unescape()`.

Decodificacion de celda (VERIFICADO `ank/battlefield/utils/Compressor.as:39-83`; `v[n]` = indice 0-63 del caracter n en `a..z A..Z 0..9 - _`):

| Campo | Formula |
|---|---|
| `active` | `(v0 & 0x20) >> 5` |
| `lineOfSight` | `v0 & 1` |
| `layerGroundRot` | `(v1 & 0x30) >> 4` |
| `groundLevel` | `v1 & 0x0F` |
| `movement` | `(v2 & 0x38) >> 3` |
| `layerGroundNum` | `((v0 & 0x18) << 6) + ((v2 & 7) << 6) + v3` |
| `groundSlope` | `(v4 & 0x3C) >> 2` |
| `layerGroundFlip` | `(v4 & 2) >> 1` |
| `layerObject1Num` | `((v0 & 4) << 11) + ((v4 & 1) << 12) + (v5 << 6) + v6` |
| `layerObject1Rot` | `(v7 & 0x30) >> 4` |
| `layerObject1Flip` | `(v7 & 8) >> 3` |
| `layerObject2Flip` | `(v7 & 4) >> 2` |
| `layerObject2Interactive` | `(v7 & 2) >> 1` |
| `layerObject2Num` | `((v0 & 2) << 12) + ((v7 & 1) << 12) + (v8 << 6) + v9` |

### 4.3 Hallazgo importante: el servidor Demonis ya sirve el mapa completo por red (VERIFICADO)

- `GameClient.java:6343-6345`: el paquete cliente `GD` responde con `SocketManager.GAME_SEND_MAPDATA_COMPLETE(player)`.
- `SocketManager.java:338-349` construye: `GDM|<id>|<date>||<w>|<h>|<backgroundId>|<musicId>|<ambianceId>|<outDoor>|<capabilities>|<mapData>|1` (la clave va vacia y `mapData` ya descifrado: `GameMap.java:153-165` descifra al cargar si hay clave).
- El cliente Flash solo usa los 3 primeros campos (`LOADER_AS/dofus/aks/Game.as:543-556`) y solo envia `GD` si `ENABLE_CLIENT_MAP_REQUEST` (`Game.as:40-46`).
- Faltan en ese paquete `canAggro/canUseObject/canUseInventory/canChangeCharac` (sustituibles por `capabilities` + reglas del servidor) e INFERIDO: el campo `outDoor` viene como lo devuelva `map.getOutDoor()` (verificar si es `true/false` o `1/0`).

Conclusion para el pipeline: **`data/maps` puede quedar fuera del pipeline de assets** si el nuevo cliente pide `GD` tras cada `GDM` y parsea la forma larga. Aun asi se propone convertir los 12744 SWF a JSON una vez (100% offline, `avm1eval.py` ya lo hace) para: (a) poder previsualizar mapas sin servidor, (b) test de paridad "mapa de disco == mapa de red". Formato propuesto `maps/<id>.json`:

```json
{"id":10000,"date":"0706131721","encrypted":true,"width":15,"height":17,"backgroundNum":341,
 "ambianceId":0,"musicId":128,"outdoor":true,"capabilities":98,
 "canAggro":true,"canUseObject":true,"canUseInventory":true,"canChangeCharac":true,
 "mapData":"771f2665..."}
```

(`mapData` se guarda tal cual; el descifrado se hace en runtime con la clave del `GDM`. Se indexa por `<id>_<date>` porque un mismo id tiene varias fechas.)

---

## 5. Datos de idioma (`data/lang`)

### 5.1 Ficheros y versionado (VERIFICADO)

- `data/lang/swf/<familia>_<idioma>_<version>.swf`: 299 ficheros; idiomas `fr` 57, `es` 51, `de/en/it/nl/pt` 38 cada uno. Hay versiones antiguas conviviendo (ej. `items_fr_1153..1156`).
- `data/lang/versions_<idioma>.txt` (una linea): `&f=<familia>,<idioma>,<version>|...` con 38 familias. Ejemplo es: `&f=items,es,1156|ttg,es,32|classes,es,1151|itemstats,es,1154|...|audio,es,1141|`.
- `data/lang/versions.swf` (1145 B, `LANG_LOCAL_FILE_LIST`, `Constants.as:131`) define `VERSIONS[idioma][familia] = version`. Para `fr` y `en` coincide con el `.txt`; para `es` el `.txt` es mas nuevo en 13 familias (ej. `items` 1156 vs 1154, `spells` 1149 vs 1147, `maps` 1145 vs 1144). Todos los ficheros que pide cada `.txt` existen en disco. **Regla del pipeline: el `.txt` manda** (INFERIDO: el cliente compara la lista local con la del servidor de datos y descarga la mas nueva; los `.txt` son la lista "remota").

### 5.2 Estructura por familia (VERIFICADO ejecutando el DoAction con `TOOLS/avm1eval.py` + `TOOLS/langall.py`; JSON resultante en `scratchpad/out/langjson_es/*.json`, salida en `scratchpad/out/langall_es.txt`)

Todas definen `FILE_BEGIN=true`, `VERSION=<n>` y al final `FILE_END=true` (marcadores de integridad). Los SWF de idioma solo usan: `ConstantPool, Push, GetVariable, SetVariable, GetMember, SetMember, NewObject(Object|Array), InitObject, InitArray, Pop` y una llamada `System.security.allowDomain` (0 saltos, 0 funciones).

| Familia (es) | Variable(s) global(es) | Estructura (claves reales) | Registros | SWF -> JSON |
|---|---|---|---|---|
| `items` v1156 | `I` | `I.u[id] = {n, d, t(tipo), l(nivel), g(gfx), w(pods), p(precio), ep, u, fm, wd, ...}`; `I.t[tipo] = {n, t}`; `I.st`, `I.ss`, `I.us` | 11932 objetos, 123 tipos | 585 KB -> 2,8 MB |
| `itemstats` v1154 | `ISTA` | `ISTA[id] = "3b1#0#0#9,3d7#258#1#64"` (efectos hex) | 8926 | 129 KB -> 558 KB |
| `itemsets` | `IS` | `{n, i:[ids]}` | 220 | |
| `crafts` | `CR` | `CR[idResultado] = [[idIngrediente, cantidad], ...]` | 2411 | |
| `spells` v1149 | `S` | `S[id] = {n, d, b, c, o, t, g, p, i:{bc,fc,b,pc,up}, l1..l6:[efectos, efectosCrit, costePA, alcMin, alcMax, ...20 campos]}` | 2388 | 247 KB -> 2,5 MB |
| `effects` | `E`, `EDMG`, `EHEL` | `E[id] = {d (plantilla de texto), c, o}` | 594 | |
| `monsters` v1143 | `M`, `MR`, `MSR` | `M[id] = {n, g(gfx), b, a, k, d, s, g1..g5:{l(nivel), r:[7 resistencias]}}` | 1563 | 95 KB -> 444 KB |
| `npc` | `N` | `N.d[id] = {n, a:[acciones]}`, `N.a[accion] = texto` | 1216 PNJ, 10 acciones | |
| `dialog` v1152 | `D` | `D.q[id] = pregunta`, `D.a[id] = respuesta` | 5568 + 6306 | 537 KB -> 1,4 MB |
| `maps` v1145 | `MA` | `MA.m[id] = {x, y, sa(subarea), p1, p2 (celdas de colocacion codificadas), ep}`; `MA.sa[id] = {n, a(area), m:[musicas], v:[vecinas]}`; `MA.a[id] = {n, sua}`; `MA.sua` | 10563 mapas, 411 subareas, 48 areas | 240 KB -> 904 KB |
| `interactiveobjects` | `IO` | `IO.g[gfxObjeto] = idIO`; `IO.d[idIO] = {n, t, sk:[skills]}` | 196 gfx, 111 IO | |
| `skills` | `SK` | `{d, j(oficio), io, c}` | 152 | |
| `jobs` | `J` | `{n, g, s}` | 39 | |
| `houses` | `H` | `H.h[id] = {n,d}`, `H.m[mapa]=casa`, `H.d[...]` | 1056 | |
| `quests` | `Q` | `Q.q[id]`, `Q.s[etapa] = {n,d,r}`, `Q.o[objetivo] = {t,p}` | 604 / 1035 / 4742 | |
| `classes` | `G` | `G[clase] = {n, d, sd, pd, pt, s:[21 hechizos], cc:[colores], b10..b15 (coste de caracteristicas), ep, di}` | 12 | |
| `alignment` | `A` | `a, o, jo, at, f, fe, b, g, s` | | |
| `audio` | `AUM, AUMC, AUE, AUEC, AUA, AUAC` | `AUEC[NOMBRE] = id`, `AUE[id] = {f:'fx_466.mp3', v, l, s, o}`, `AUM[id] = {f:'cls_cra.mp3', ...}`, `AUA[id] = {n:[ruidos], bg:[fondo], mind, maxd}` | 766 efectos, 42 musicas, 21 ambientes | |
| `lang` | ~2785 variables globales sueltas | `NOMBRE_CLAVE = "texto"` (UI) | 2785 | 85 KB -> 221 KB |
| resto (`ttg, guilds, rides, dungeons, emotes, fightChallenge, names, scripts, speakingitems, states, subtitles, hints, servers, ranks, pvp, shortcuts, kb, titles, timezones`) | `TTG, GU, RI/RIA, DU, EM, FC, NF, SCR, SIM/SIT, ST, SUB, HI/HIC, SR/SRP/SRPW/SRC/SRVT/SRVC, R, PP, SST/SSK/SSC/SH, KBC/KBA/KBT/KBD, PT, T` | ver `langall_es.txt` | | |

Total de las 38 familias `es` convertidas a JSON compacto: **10,2 MB** (antes de gzip/brotli).

Notas para el implementador:

- Arrays de AS2 creados con `new Array()` se usan como diccionarios dispersos (claves de texto: `VERSIONS['es']`; ids con huecos: `ISTA`): en JSON se emiten como **objetos**, no listas. `InitArray` (literal `[...]`) si es lista.
- Los textos vienen en UTF-8 (SWF >= 6). Hay textos sin traducir (ej. `items` es: `"d": "Cette amulette augmente..."` en frances): es el contenido real, no un error del conversor.
- `MA.sa[...]`, `KBA` etc. mantienen el orden de insercion del SWF; el JSON no debe depender del orden.

### 5.3 JSON destino y versionado propuesto

```
data/lang/<idioma>/<familia>.json          (contenido = globals del SWF sin FILE_BEGIN/FILE_END)
data/lang/<idioma>/manifest.json
{
  "lang": "es",
  "generatedFrom": "versions_es.txt",
  "families": {
    "items":  {"version": 1156, "sourceSwf": "items_es_1156.swf", "sourceSha1": "...", "jsonSha1": "...", "bytes": 2859967},
    "spells": {"version": 1149, ...}
  }
}
```

- El cliente carga `manifest.json` y luego cada familia bajo demanda; la clave de cache es `jsonSha1` (cambia solo si cambia el contenido).
- Fusion de idioma de reserva: si una familia no existe en `es` se usa `fr` (es el idioma con mas ficheros); INFERIDO como politica razonable, no comprobado en el cliente.
- Convertidor = port a TypeScript de `avm1eval.py` (unas 120 lineas) o el propio script en Python dentro del pipeline. Test de aceptacion: para cada familia, `VERSION` del JSON == version del `.txt` y `FILE_END == true` estaba presente.

---

## 6. Hechizos (`clips/spells`)

### 6.1 Que hay (VERIFICADO)

`clips/spells/` = 489 SWF de efecto + `icons/up/` (675) + `icons/back/` (3) = 1167. Los iconos son simbolos estaticos (se tratan como iconos de UI, seccion 8). El efecto se carga como `SPELLS_PATH + <gfx> + ".swf"` desde el paquete `GA` 300: `spellId,cellId,gfxFile,level,displayType,casterAnim,inFront` (VERIFICADO `LOADER_AS/dofus/aks/extend/GameActionsEx.as:417-440`; `casterAnim` numero -> `"anim"+n`, `-1/-2` especiales, o lista con `~`). Tambien `GA` 208/228 (efectos lanzados por sprite, `GameActions.as:740-770`).

### 6.2 Lo que el cliente le da al clip (VERIFICADO `LOADER_AS/ank/battlefield/VisualEffectHandler.as:26-232`)

El clip se carga dentro de `eff<n>.mc`; en `onLoadInit` el cliente fija en el clip:

| Variable | Valor |
|---|---|
| `level` | nivel del hechizo (1-6) |
| `angle` | `atan2(destino.y - origen.y, destino.x - origen.x)` en grados |
| `params` | `Spell(spellId, level).elements` |
| `_ACTION` | sprite lanzador (displayType 10/11/12/30/31/40/41/50/51) |
| `cellFrom`, `cellTo` | `{x,y}` en px de origen y destino (solo displayType 50/51) |
| `_x`, `_y` | segun displayType |
| `startangle` | solo 30/31 |

Comportamiento por `displayType` (la logica la ejecuta el cliente, no el SWF):

| displayType | Posicion | Simbolos del SWF que usa | Movimiento |
|---|---|---|---|
| <10 | no se muestra | - | - |
| 10, 12 | en el lanzador | timeline raiz | ninguno |
| 11 | en el objetivo | timeline raiz | ninguno |
| 20, 21 | en el lanzador; `rotate._rotation = angle` | `shoot` en (dx,dy) del destino | instantaneo |
| 30, 31 | en el lanzador, y-10 | `move` (proyectil) y `shoot` (impacto) | parabola: g=9.81, factor 0.5 (30) / 0.9 (31), velocidad 0.675/0.5 **dividida por 3** con TRIPLEFRAMERATE; voltea `_xscale` si dx<=0 |
| 40, 41 | en el lanzador | `duplicate` cada `20/3` px en linea recta; 41 anade `shoot` al final | 1 copia cada 3 frames |
| 50, 51 | en el lanzador | timeline raiz con `cellFrom/cellTo` | lo calcula el AS del propio SWF |

El SWF avisa del impacto llamando `this.end()` (138 llamadas en 116 ficheros) y se borra con `_parent.removeMovieClip()` (406 en 274). Temporizador de seguridad: `VISUAL_EFFECT_MAX_TIMER = 20000` ms (`Constants.as:41`).

### 6.3 Clasificacion de los 489 efectos (VERIFICADO `TOOLS/spellclassify.py`, `spellgroups2.py`; salida `scratchpad/out/spellclassify.txt`, `spellgroups2.txt`, detalle por fichero en `spellclassify.json`)

Criterio: `procedural` = su AS usa `onEnterFrame`, `attachMovie`, `duplicateMovieClip`, `createEmptyMovieClip`, `setInterval`, `random` o `Math.*`; `parametrico` = sin lo anterior pero lee `cellFrom/cellTo/angle/level/params/_ACTION`; `timeline` = solo `stop/play/goto/end/removeMovieClip/playSound`.

| Clase | Ficheros | Ejemplos |
|---|---|---|
| `timeline` | 309 (63%) | `1001.swf`..`1008.swf`; 207 de ellos exportan exactamente `shoot, move, duplicate, effect` (plantilla para displayType 20/30/40) |
| `procedural` | 145 (30%) | `101.swf`, `1013.swf`, `2906.swf` |
| `parametrico` | 33 (7%) | `1009.swf` (solo `_x = _parent.cellFrom.x; _y = _parent.cellFrom.y`, sonido `poupee_vodoo2` en f84/f120, `this.end()` en f207, `_parent.removeMovieClip()` en f309) |
| sin AS | 2 | `2052.swf`, `2911.swf` |

(Si se cuenta el total de 1167 incluyendo iconos, procedurales = 12,4%; el "~17%" del censo previo usaba otro criterio.)

Patrones procedurales: **125 distintos** con literales numericos normalizados (124 si solo se comparan opcodes; 128 con hash exacto). Solo 10 patrones se repiten: `2906-2909, 2916` (5), `1203-1206` (4), `2900-2903` (4), `2040/2106/901`, `2051/2109/2111`, `806/815/816` (3), y 4 parejas. **No es viable portar a mano 125 patrones.**

Variables y miembros leidos (total / ficheros): `_parent` 1718/263, `Math` 1112/131, `random` 794/111, `_y` 309/58, `_x` 236/53, `angle` 198/37, `_alpha` 183/42, `cellTo` 152/62, `attachMovie` 152/67, `end` 138/116, `cos` 132/58, `sin` 125/60, `onEnterFrame` 98/72, `cellFrom` 96/40, `level` 80/31, `_rotation` 36/28, `params` 32/3, `atan2` 18/15, `sqrt` 10/10. Tambien llaman `GAC.applyColor/applyAnim/applyEnd` y `SOMA.playSound`.

Subconjunto AVM1 que usan los 489 (VERIFICADO `TOOLS/opcensus.py`, `scratchpad/out/spellops.txt`): 37 opcodes, todos de SWF 4-7: `Push, GetVariable, SetVariable, CallMethod, Add2, SetProperty, GetMember, Multiply, Pop, ConstantPool, RandomNumber, GetProperty, Subtract, Stop, SetMember, Not, If, Divide, Less2, StoreRegister, Increment, GotoFrame2, Equals2, Jump, Greater, DefineFunction (82), Play, GotoFrame, DefineLocal, BitAnd, Modulo, Decrement, GoToLabel, DefineFunction2 (16), RemoveSprite, CallFunction (1)`. Eventos de clip: `onClipEvent(load)` (flag 1, 523) y `onClipEvent(enterFrame)` (flag 2, 394).

### 6.4 Propuesta

1. **Timeline (309) y parametrico (33)**: exportar como animacion de frames (SVG maestro por frame -> atlas WebP) + JSON de eventos (`sound`, `end`, `remove`, `stop`) igual que los sprites. Los parametricos solo necesitan `cellFrom/cellTo/angle/level` que el runtime ya conoce.
2. **Procedural (145)**: dos opciones, a decidir en un spike de 2 dias:
   - (A, recomendada) **mini interprete AVM1 en TypeScript** limitado a los 37 opcodes + `onClipEvent(load/enterFrame)` + propiedades `_x,_y,_alpha,_rotation,_xscale,_yscale,_visible,_currentframe,_totalframes` + `attachMovie/duplicateMovieClip/removeMovieClip/gotoAndPlay/gotoAndStop/play/stop` + `Math.*` + `random`. Ejecuta el bytecode original sobre el reproductor de timelines del cliente (que ya existe para sprites). Fidelidad total, coste acotado (estimado 800-1200 lineas), y sirve tambien para los 7 objetos procedurales de mapa y los sprites especiales (`Math.random` en 18 sprites).
   - (B) **hornear** cada efecto a frames con un reproductor real (Ruffle) con `random` sembrado y 8 angulos/distancias representativos. Barato de implementar pero aproximado (el resultado depende de origen/destino reales) y multiplica el peso.
3. La plantilla `shoot/move/duplicate/effect` se exporta como 4 animaciones con nombre dentro del mismo `meta.json` del hechizo.

---

## 7. Herramientas

Entorno comprobado (VERIFICADO): PHP 8.5.9 (scoop, con avisos inofensivos de modulos cargados dos veces), Composer en PATH, Java 21 (Temurin), Node + npm, ImageMagick 7.1.1, `uv` para Python.

### 7.1 arakne/swf (PHP, LGPL-3.0)

- Instalado con `composer require arakne/swf:^0.5.3` en `scratchpad/arakne` -> **v0.5.3** (`composer.lock`), licencia `COPYING.LESSER` = LGPL v3. Uso como herramienta de build (proceso externo) = sin obligaciones sobre nuestro codigo; si se modifica la libreria hay que publicar el parche.
- CLI `vendor/bin/swf-extract`: `-e <export>`, `-c <id>` (cualquier caracter por id, sirve para piezas), `--all-exported`, `--full-animation` (sin esto un export envoltorio de 1 frame da 1 solo SVG), `--frames`, `--variables` (AS -> JSON), `--frame-format svg|png|webp@WxH`, `--output-filename` con `{basename} {name} {_frame} {ext}`.
- Pruebas reales (salidas en `scratchpad/out/arakne*`, render en `scratchpad/out/png`):

| Prueba | Resultado |
|---|---|
| `--full-animation -e walkR -e hitR -e anim0R 10.swf` | 146 SVG, 4,9 MB, 1,2 s |
| `--full-animation --all-exported 10.swf` (Feca entero) | **11366 SVG, 378 MB, 41 s** (cada SVG ~33 KB porque repite todos los `defs`; `emote13L` sale con 524 frames) |
| `--all-exported g2.swf` | 192 SVG, 12 MB, 4,1 s; variantes como `510_1/2/3.svg` |
| `-e IconFire -e UI_BannerSpellIcon -e HouseIcon loader.swf` | correcto, 0,8 s |
| `--variables 7411_0711291819X.swf` | `variables.json` con `id, width, height, backgroundNum, ambianceId, musicId, bOutdoor, capabilities, mapData` correcto |
| `staticR` de 10.swf, 21 SVG | frames 1-8 iguales (31688 B), **frames 9-21 vacios (376 B)**: el exportador no ejecuta AS; la animacion real para en el frame 7 (`stop()` en la etiqueta `static`, indice 6) y los frames 8-20 son "muertos" (0 objetos en la lista de visualizacion, VERIFICADO con `swflib`) |

- **Defecto encontrado (VERIFICADO visualmente, `scratchpad/out/png/montage1.png`, `montage2.png`)**: los contornos negros de los personajes son trazos de 1 twip (`stroke-width="0.05"` en el SVG de arakne) y al rasterizar a 3x con resvg salen de 0,15 px: **el personaje pierde todos los contornos y los ojos**. FFDec los convierte a 1 px de escenario (`stroke-width="1.111..."` = 1/0,9 compensando la escala del envoltorio) y salen gruesos (3 px a 3x). La semantica Flash es "un trazo fino se pinta con al menos 1 pixel de pantalla". Correccion validada: reescribir `stroke-width` < 1/escala a `(1/escala)/escalaAcumulada` antes de rasterizar (prueba con 0,37 a 3x: resultado mas parecido al cliente). Hetwan resuelve lo mismo con un parche a `SvgBuilder.php` que conserva el ancho original y marca `vector-effect="non-scaling-stroke"` para que su renderizador aplique `max(ancho, 1/resolucion)` (idea descrita, codigo no copiado).
- Como lo usa Hetwan (solo ideas, repo sin licencia): comandos Symfony Console por categoria (`extract-sprites`, `extract-sprite-metadata`, `extract-tiles`, `extract-items`, `extract-accessories`, `extract-langs`), ejecucion en paralelo con varios workers PHP, calculo propio de bounds y de la transformacion del envoltorio, `manifest` JSON, y un extractor de metadatos que **lee el bytecode AS2 de cada frame para sacar puntos de anclaje de accesorios por frame y zonas de color** (lo mismo que se propone en 1.6). Despues un pipeline TypeScript `extract -> compile -> publish` que deduplica piezas y frames entre animaciones. Comentario relevante en su codigo: la permutacion `getColorIndex` no se aplica porque los sprites llaman `applyColor(this, N)` directamente (coincide con el censo de 1.4).

### 7.2 JPEXS FFDec (Java; VERIFICADO: `license.txt` = GPL v3 para la app, `lib/ffdec_lib.license.txt` = LGPL v3)

- Version 26.2.1 en `scratchpad/ext/ffdec`. Prueba: `java -jar ffdec.jar -format sprite:svg -selectid 215 -export sprite <out> 10.swf` -> 1 SVG en 1,2 s (arranque de JVM incluido).
- Ventajas: SVG con atributo `ffdec:characterId` en cada `<use>` (permite reconstruir el rig de piezas directamente desde el SVG), descompilador AS2 completo (se uso para `LOADER_AS`), exporta sonidos (`-export sound`), fuentes (`-export font`), imagenes y texto. Es la **referencia de comparacion** natural (test 9.2).
- Inconvenientes: JVM por invocacion (lento por fichero; usar `-selectid` multiples o lotes), trazo fino a 1 px de escenario (mas grueso que Flash al ampliar), CLI menos flexible para nombres de salida.

### 7.3 resvg-js (Rust/NAPI, MPL-2.0)

- Instalado `@resvg/resvg-js@2.6.2` en `scratchpad/resvg`; script `TOOLS/render.cjs <dirResvg> <escala> <out.png> <in.svg>`.
- Renders a 3x: `staticR_1.svg` 53x125 en 4 ms; suelo `g1:510` 166x86 en 3 ms; `g1:579` 833x434 en 49 ms; fondo `g1:1` 3000x1893 en 500 ms (7,3 MB PNG). Soporta los `<pattern>` con `<image>` embebida (rellenos bitmap) y los `<filter>` de color que emite arakne. Sin fuentes del sistema (`loadSystemFonts:false`) para reproducibilidad.

### 7.4 Recomendacion

| Paso | Herramienta | Motivo |
|---|---|---|
| Parseo SWF, censo, AS2 -> eventos, datos (lang, mapas) | **propia en TypeScript** (port de `swflib.py` + `avm1eval.py`, ~1000 lineas) | control total, sin JVM/PHP en CI, mismo lenguaje que el cliente |
| Formas -> SVG maestro | **arakne/swf 0.5.3 + post-proceso de trazos finos** (o fork con el ajuste de ancho); FFDec como oraculo | arakne es scriptable por id (`-c`) y por export, rapido, LGPL |
| SVG -> PNG | **resvg-js** | determinista, rapido, sin navegador |
| PNG -> atlas WebP | `sharp` (libvips) o `free-tex-packer-core` + `cwebp` | empaquetado MaxRects, WebP con alfa |
| Comportamiento AS dificil (hechizos procedurales, cinematicas) | Ruffle (INFERIDO: tiene modo exportador de frames; no probado en esta sesion) | oraculo visual y horneado de lo no portable |

---

## 8. Fuentes, sonidos, cinematicas e iconos de UI

### 8.1 Fuentes (VERIFICADO `swflib` sobre `loader.swf`)

`loader.swf` incrusta 11 `DefineFont3`: `Pirata One`, `Verdana` (x4 variantes), `bitMini6`, `Times New Roman` (x2), `Impact`, `Eras Bold ITC`, `Arial`. Fuera de SWF solo existe `RC/fonts/bitMini6.woff2`. Propuesta: **no extraer glifos** de fuentes comerciales (Verdana, Times, Impact, Arial, Eras: licencias Microsoft/ITC). Usar `bitMini6.woff2` (ya disponible), `Pirata One` (Google Fonts, OFL) y pilas CSS con fuentes del sistema para el resto (`Verdana, Tahoma, "DejaVu Sans", sans-serif`). Los `DefineEditText` (27) y `DefineText` (5) de la UI se reconstruyen en React, no se exportan.

### 8.2 Sonidos (VERIFICADO)

| Fichero | Sonidos | Formato | Peso | Duracion total | Nombres de export |
|---|---|---|---|---|---|
| `audio/effects.swf` | 905 `DefineSound` | todos MP3: 11025 Hz mono 561, 22050 mono 161, 44100 mono 147, estereo 36 | 10,7 MB | 1472 s | `fx_<n>.mp3` (754) + nombres propios (`Tynril_Hit`, `Tonneau_Die`...) |
| `audio/musics.swf` | 48 | MP3 44100 Hz estereo | 110,3 MB | 5514 s | `cls_cra.mp3`, `loc_brakmar.mp3`, `job_smith.mp3`... |
| `modules/soma.swf` | 0 | - | - | - | motor (`Dofus::Sound::Manager`, `ParamsManager`) |

Cadena de resolucion (VERIFICADO con datos): `SOMA.playSound('hit_defaut')` -> `lang audio AUEC['HIT_DEFAUT'] = 466` -> `AUE[466] = {f:'fx_466.mp3', v:70, l:false, s:false, o:0}` -> export `fx_466.mp3` de `effects.swf`. El paso a mayusculas del nombre es INFERIDO (las claves de `AUEC` estan en mayusculas y los SWF llaman en minusculas). Solo 3 entradas de `AUE` no existen como export (`speakingItems_1..3`). Musicas: `AUM[id].f` -> export de `musics.swf` (`l:true` = bucle). Ambientes: `AUA[id] = {n:[ids de ruidos], bg:[id de fondo], mind, maxd}` (segundos entre ruidos).

Extraccion: el cuerpo de un `DefineSound` MP3 es `SeekSamples (int16)` + frames MP3 -> quitar 2 bytes y se obtiene un `.mp3` valido sin recodificar. Propuesta: guardar MP3 tal cual (Electron/Chromium lo reproduce) en `audio/fx/<id>.mp3` y `audio/music/<nombre>.mp3`, y un `audio/index.json` con `{id, file, volume, loop}` generado desde `AUE/AUM/AUA`. Recodificar a Opus solo si el presupuesto de tamano lo exige (las musicas son el 91% del audio).

### 8.3 Cinematicas (VERIFICADO censo de `clips/cinematics`, 40 SWF, 12 MB)

Escenario 742x432 o 742x560, 60 fps (salvo `2.swf` 40, `9.swf` 20, `23.swf` 24), de 1 a 3309 frames (`8.swf`, 55 s, 2,2 MB, unico con sonido en streaming: 16 `SoundStreamHead`). Muchas son diminutas (4-8 KB con 1400-1900 frames: animan simbolos importados o por AS). Se lanzan con `GA` 857 `file,background,banner,npc,frameToStart,canCancel,monster` (`GameActions.as:772-783`). Propuesta: **grabar a video** (WebM VP9 con alfa o AV1) con Ruffle a 60 fps en el pipeline; reproducirlas con `<video>` en React. Prioridad baja.

### 8.4 Iconos y piezas de UI

- `loader.swf`: 1471 exports, 2118 sprites, 961 formas, 43 botones, 27 bitmaps. Prefijos: `UI*` 326 (pantallas), `Icon*`, `FilterIcon*`, `Flag*`, `Button*`, `News*`... Prueba arakne `-e IconFire -e UI_BannerSpellIcon -e HouseIcon` -> SVG correctos (`scratchpad/out/png/ui_montage.png`). Propuesta: lista blanca de exports de iconos (`*Icon*`, `Flag*`, `Icon_*`) -> SVG optimizado con `svgo` para usar directamente en React (sin rasterizar; escalan perfecto). Las pantallas `UI_*` NO se exportan: se rehacen en React.
- `clips/effectsicons.swf` (42 `Icon_<n>`), `clips/statesicons.swf` (72 `State_<n>`), `clips/smileys/` (25), `clips/emotes/` (21), `clips/alignments/`, `clips/emblems/` (178), `clips/jobs/` (38): SVG directo.
- `clips/items/<tipo>/<gfx>.swf` (6899): muestra de 300 -> 98% con 1 frame en la linea de tiempo raiz, 0 exports, escenario nominal 550x400 (no sirve como caja) o 50x50/44x44; 6/300 con AS en raiz. Exportar el frame 1 de la raiz (`--timeline --frames 1`) con caja = bounds reales; atlas por tipo `items/<tipo>.webp` a 64 y 128 px.
- `clips/artworks/big` (908): 1 frame, sin bitmaps (vectorial), escenario 550x400 o 200x200 -> SVG + WebP a 2 tamanos.
- `clips/spells/icons/up` (675) y `back` (3): iconos de hechizo -> SVG/atlas.
- `RC/demonis/` (2828: 1123 PNG, 19 JPG, 6 SVG, 1442 XML, 238 SWF): contenido propio de Demonis (encyclopedia, bestiary, achievements, ui). Los PNG/JPG/SVG se copian tal cual (WebP opcional); sus 238 SWF siguen el mismo flujo que `clips/`. Pendiente de inventario fino (fuera del alcance de esta sesion).

---

## 9. Plan de verificacion del pipeline

Todos los tests corren en CI sobre una copia de `RC/` (solo lectura) y producen un informe JSON. Umbrales iniciales entre parentesis.

| # | Test | Como | Criterio de aceptacion |
|---|---|---|---|
| 9.1 | **Cobertura 100%** | recorrer los 26.416 SWF y asignar a cada uno una categoria (`sprite, accessory, ground, object, background, spell, spellIcon, item, artwork, ui, map, lang, sound, cinematic, other`) y a cada export/simbolo una clase (seccion 3.2, 6.3) | 0 ficheros sin categoria; 0 errores de parseo; lista explicita de excluidos con motivo (ej. 16 sprites sin exports, 2 hechizos sin AS, 3 accesorios fuera de la cadena RSL) |
| 9.2 | **Comparacion con oraculo** | para una muestra fija y versionada (50 sprites x 3 animaciones x 3 frames, 200 suelos, 200 objetos, 50 iconos): rasterizar nuestro SVG y el SVG de FFDec a la misma escala y comparar con `magick compare -metric AE` (o SSIM/pixelmatch) tras normalizar trazos finos | SSIM >= 0,97 en el 95% de la muestra; los casos fuera quedan en `known-diffs.json` revisados a mano |
| 9.3 | **Oraculo de comportamiento** (fase 2) | capturar con Ruffle frames concretos (ej. `staticR` frame estable, `anim0R` frame del `applyEnd`) y comparar | mismo frame de reposo; evento `end` en el mismo indice |
| 9.4 | **Sanidad de bounds/origen** | para cada textura: ancho/alto > 0 y < 2048 px a escala 2 (salvo fondos); el origen (0,0) cae dentro del rectangulo ampliado 50%; suelos de 1 frame con bounds 53x27 +-3 px tienen el origen a +-1 px del centro | 0 fallos no listados. Tipo de fallo que debe cazar: una textura horneada enorme y negra/transparente donde el simbolo real mide unas decenas de px (comparar siempre bounds horneados con bounds calculados por `bounds.py`) |
| 9.5 | **Frames muertos** | por animacion, calcular el rango alcanzable simulando `stop/goto/GoToLabel` y comprobar que ningun frame alcanzable esta vacio y que no se exportan frames inalcanzables | `staticR` de 10.swf exporta 7 frames (0-6) y no 21 |
| 9.6 | **Eventos AS** | para los 1231 sprites: numero de eventos `sound/end/anim/goto` en el JSON == numero de llamadas del censo (`spritecalls.txt`: 14499 playSound, 5928 applyEnd, 12748 applyAnim...) | igualdad exacta |
| 9.7 | **Datos** | lang: por familia `VERSION` == `.txt`, `FILE_END` presente, recuento de registros estable (ej. `items` 11932, `spells` 2388, `monsters` 1563, `maps` 10563); mapas: 12744 JSON, y para una muestra con servidor local `GD` -> `mapData` de red == `mapData` de disco descifrado | igualdad |
| 9.8 | **Reproducibilidad** | ejecutar el pipeline dos veces en limpio (y en dos maquinas) y comparar `sha1` de cada salida; fijar versiones de herramientas (`composer.lock`, `package-lock.json`), `SOURCE_DATE_EPOCH`, sin fuentes del sistema en resvg, orden de empaquetado del atlas estable (ordenar por id) | 100% hashes iguales |
| 9.9 | **Presupuesto de tamano** | sumar por categoria y comparar con un presupuesto en `budget.json` | ver tabla siguiente; falla si una categoria supera +10% |
| 9.10 | **Rendimiento en runtime** | escena de prueba: mapa con 20 sprites animados y 3 hechizos a la vez en PixiJS a 1920x1080 | 60 fps estables en la maquina de referencia |

Presupuesto inicial propuesto (INFERIDO, a ajustar tras el primer build):

| Categoria | Origen | Objetivo |
|---|---|---|
| Sprites (modo piezas + horneado monstruos, WebP @2x) | 224 MB SWF | <= 400 MB |
| Suelos + objetos (atlas @2x) | ~67 MB SWF (`g1`+`g2`+`o1..o12`) | <= 250 MB |
| Fondos (WebP q90 nativos) | 1,7 GB (`frigost_backgrounds`) + 168 MB (`g2_frigost`, `g3_frigost`) | <= 400 MB |
| Hechizos | 11 MB | <= 150 MB |
| Items + artworks + iconos | 51 MB | <= 150 MB |
| Audio (MP3 tal cual) | 121 MB | 121 MB |
| Lang (JSON, 7 idiomas, gzip) | 22 MB | <= 25 MB |
| Mapas (JSON) | 70 MB | <= 60 MB |

---

## 10. Arquitectura propuesta del pipeline (resumen)

```
retroclient/ (solo lectura)
   |
   +-- [census]     clasifica 26.416 SWF -> census.json (categoria, sha1, clases de simbolos, eventos AS)
   +-- [data]       lang SWF -> lang/<idioma>/<familia>.json + manifest ; maps SWF -> maps/<id>_<date>.json
   +-- [vector]     por simbolo/pieza unica: SVG maestro (arakne -c/-e, post-proceso de trazos finos)
   |                 + rig/timeline JSON (matrices por frame, depth, cx, eventos, anclajes de accesorio, zonas de color)
   +-- [raster]     resvg @2x (y @3x opcional); zonas de color -> variante mascara blanca
   +-- [atlas]      empaquetado por categoria -> *.webp + *.json (formato spritesheet PixiJS)
   +-- [audio]      DefineSound MP3 -> .mp3 + audio/index.json
   +-- [verify]     tests de la seccion 9 -> report.json
   +-- [publish]    assets/ + manifest global con sha1 (cache del cliente)
```

Decisiones clave:

1. **Personajes de clase y monturas en modo piezas** (rig): una textura por pieza unica (miles en vez de 11366 frames por clase) + matrices por frame; tinte por zona con `tint` sobre mascara blanca; accesorios como hijos de los huecos. Justificacion medida: el Feca completo como frames SVG ocupa 378 MB y 11366 ficheros.
2. **Monstruos/PNJ sin color ni accesorios en modo horneado** con deduplicacion de frames identicos (hash del PNG).
3. **60 fps de linea de tiempo** para todo (TRIPLEFRAMERATE).
4. **Mini interprete AVM1** en TS para hechizos procedurales, objetos procedurales y sprites especiales (spike previo).
5. **Datos por red cuando el servidor los da**: mapa completo con `GD`.

## 11. Dudas abiertas

| # | Duda | Como resolverla |
|---|---|---|
| 1 | Regla de prioridad entre simbolos duplicados (27 ids de objeto en varios `oN.swf`, 666 nombres de accesorio repetidos) | cargar en el cliente actual un mapa/personaje con un id duplicado de contenido distinto y comparar con ambos candidatos |
| 2 | `a_capes_frigost.swf`, `a_chapeaux_frigost.swf`, `accessories_autres.swf` no estan en la cadena RSL: ¿se usan? | preguntar al equipo Demonis / buscar en `heroes/*.cjs` |
| 3 | Los 1051 PNG de `frigost_backgrounds/` (743x434) frente a los 921 SWF (bitmap 1247x881): ¿cual es la fuente buena? | comparar visualmente pares con el mismo id; el cliente Flash solo usa los SWF |
| 4 | `clips/gfx/frigost_resources/<mapa>_<celda>.png` referenciado por el loader no existe | confirmar con Demonis si falta o si es codigo muerto |
| 5 | Paso a mayusculas de `SOMA.playSound(nombre)` -> `AUEC` | leer `modules/soma.swf` (DoInitAction) con FFDec |
| 6 | Mapeo direccion -> significado en pantalla (tabla 1.3) | probar en el cliente actual con `GA001` de 1 paso en cada direccion |
| 7 | Valor de `outDoor` en el `GDM` largo (`true/false` o `1/0`) y ausencia de `canAggro...` | capturar el paquete contra el servidor local |
| 8 | Fidelidad de Ruffle para hechizos procedurales y cinematicas | spike de 1 dia: instalar Ruffle, exportar 5 hechizos y 2 cinematicas |
| 9 | Escala de raster definitiva (2 o 3) y tamano del atlas maximo soportado por la GPU objetivo | medir en el portatil de referencia del usuario |
