# Sprint 13: actores (sprites teñidos, accesorios, animación, nombres, monturas y grupos)

| Campo | Valor |
|---|---|
| Ejecutor principal | OPUS (render de actores: tinte por zonas, accesorios por hueco, monturas y profundidad; un error aquí se ve en todos los sprints de mundo, pelea y Héroes) |
| Revisión | OPUS final; las tareas DEVIN con checks en verde pasan directas |
| Depende de | 08 y 12 con informe `HECHO` (y por cadena 02, 06, 11). El 12 está `PARCIAL` solo por T8 (capturas del Flash); su pregunta 26 deja empezar el 13 (pregunta 9 de este sprint) |
| Carril | Serie |
| Acerca al modo Héroes | Base: cada sesión guarda sus actores en su estado y `showSession` los reconstruye sin pedir nada al servidor; los demás héroes del equipo son actores normales del mapa de la sesión activa |

## Objetivo

Al terminar, `GM` y `eD` se parsean para todos los tipos de actor de Demonis (jugador, PNJ,
grupo de monstruos, mercante, recaudador, montura de cercado, prisma y los formatos de pelea),
la sesión mantiene `actors` con su apariencia resuelta contra el lang, y `@dc/world` dibuja cada
actor sobre su celda con su sprite en modo piezas o horneado, colores por zona, accesorios por
hueco (con ocultación de cabeza y mascota fija), las 8 direcciones con espejo, la línea de
tiempo a 60 fps con eventos de fin y sonido, monturas con jinete, seguidores (mascotas y
escoltas), el líder del grupo de monstruos y el nombre al pasar el ratón. La biblioteca de sprites
retiene sus páginas por dueño y por animación (memoria de vídeo acotada, como la de tiles del sprint
12), y los objetos animados de mapa más pesados (el 242: 969 frames) se dibujan compuestos por piezas
con el mismo reproductor que los actores (T9 y T10). Se comprueba con tests unitarios de parsers,
reducer y lógica pura, tests de escena sin GPU, un e2e del bot contra Demonis y capturas comparadas
con capturas del cliente Flash.

## Contexto mínimo

### Envoltura de `GM` (VERIFICADO `SocketManager.java:386-395, 430`; VERIFICADO-CLIENTE `dofus/aks/extend/GameIn.as:11-175`)

| Paquete | Significado |
|---|---|
| `GM\|+<datos>` | Añadir actor |
| `GM\|~<datos>` | Re-crear actor: el cliente lo borra y lo vuelve a crear (el Flash pone un efecto de transición; aquí no) |
| `GM\|-<id>` | Quitar actor |
| `GM\|+a\|+b\|-c` | Varias entradas; **el cliente las procesa de la última a la primera** (`GameIn.as:95`). Entradas vacías se ignoran; una entrada que no empieza por `+`, `~` o `-` se ignora |

- `<datos>` son campos separados por `;`. Campos comunes: `0` celda (`-1` = celda del personaje
  local), `1` dirección 0..7, `2` bonus (estrellas del grupo; 0 en el resto), `3` id, `4` nombre
  (o id de plantilla en PNJ y monstruos), `5` tipo, `6` gfx.
- **Campo 5 (tipo)**: primer subcampo antes de `,`. `-1` criatura, `-2` monstruo, `-3` grupo de
  monstruos, `-4` PNJ, `-5` mercante, `-6` recaudador, `-7`/`-8` mutante, `-9` montura de
  cercado, `-10` prisma; cualquier otro valor es **jugador** y el número es la clase. Tras `,`
  puede venir un título `<id>[*<param>]` (`GameIn.as:139-147`).
- **Campo 6 (gfx)**, en este orden (`GameIn.as:132-167, 1346-1387`): si termina en `*`, se quita y
  `noFlip = true`; si empieza por `*`, se quita y `allowGhost = false`. Después, si contiene `,`
  es una lista con forma `circle`; si contiene `:`, forma `line`; si no, forma `none`. Cada
  elemento es `<gfxId>[^<escala>]` con escala `N` (X = Y = N %) o `NxM`; sin `^`, 100. El primer
  elemento es el actor; los demás, seguidores (mascota PNJ, escoltas de Frigost).
- Colores: hex sin `#` (`Integer.toHexString`) o `-1`; `-1`, vacío o no hex = `null` (conservar
  el color del clip). Los colores de monstruo vienen de la BD en el mismo formato (ejemplo real
  `ffebcd,-1,ffebcd`, plantilla 171).

`eD<id>|<dir>`: cambio de orientación de un actor del mapa (`SocketManager.java:1418-1423`).

### Jugador fuera de pelea (VERIFICADO `Player.java:2618-2688`; lectura `GameIn.as:471-606`)

| Idx | Valor | Notas |
|---|---|---|
| 5 | `<clase>[,<titulo>]` | título Frigost (`QuestEquipment.displayedTitle`) |
| 6 | `<gfx>^<size>[,<gfxEscolta>^100...][,<gfxMascotaPnj>^100]` | forma `circle` si hay seguidores |
| 7 | sexo `0/1` | |
| 8 | `<alin>,0,<grado o 0>,<nivel+id>[,1]` | `,1` solo si alas visibles y deshonor; nivel = campo3 - id |
| 9, 10, 11 | colores 1..3 | |
| 12 | accesorios (ver abajo) | |
| 13 | aura `0`, `1` (nivel 100-199), `2` (≥ 200), `3` (objetos 10054-10056, 10058, 10061, 10102) | |
| 14, 15 | emote y temporizador | vacíos |
| 16, 17 | nombre y emblema del gremio | solo si el gremio tiene ≥ 10 miembros; emblema `fondo,colorFondo,motivo,colorMotivo` en base 36 |
| 18 | `[-1]<speed>` | si está muerto y no es fantasma, el servidor antepone `-1` (rareza: `-10` = muerto con speed 0) |
| 19 | montura | vacío, `<modelo>` o `<modelo>,<c1hex>,<c2hex>,<c3hex>` (camaleón: colores del jinete; un color vacío = usar el del propio jugador). `Mount.java:472-479`, `Player.java:6983-6994` |
| 20 | `isDead()` `0/1` | extra de Demonis; el AS2 lee `[21]` como colección TTG |

Ejemplo (SINTÉTICO, construido con el formato verificado): `GM|+250;1;0;12345;Dcuno;8;80^100;0;0,0,0,12346;ff8800;-1;3a2b1c;1f4,8a1,,,;0;;;;;0;;0;`
(campos 13..21 = `0`, ``, ``, ``, ``, `0`, ``, `0`, ``).

Accesorios (`Player.java:2716-2797`, cliente `CharactersManager.as:526-568`): **siempre 5
posiciones separadas por coma**, `arma,sombrero,capa,mascota,escudo` (índice = hueco 0..4),
cada una el id de plantilla en **hex** o vacía. Obvijevan en sombrero o capa:
`<idHex>~<16|17>~<look>` → `type = 16|17`, `frame = max(0, look - 1)`. Mimibiote: el servidor ya
manda el id de la apariencia. Los PNJ usan el mismo formato (ejemplo real de BD, plantilla 192:
`5fa,2bf,309,0,0`); los monstruos, `0,0,0,0` o `0,1C3C,1C40,0`. **Un id `0` es hueco vacío.**
Resolución (`dofus/datacenter/Accessory.as`): `type = typeDelObvijevan ?? I.u[id].t`,
`gfx = I.u[id].g`, símbolo `"<type>_<gfx>"` (ejemplo real: plantilla 500 → `5_17`).

### Otros tipos (formato servidor y lectura cliente, VERIFICADO)

| Tipo | Campos desde el 7 | Java | AS2 |
|---|---|---|---|
| PNJ `-4` | `7` sexo; `8-10` colores; `11` accesorios; `12` icono (`4` = misión disponible, `-1` nada); `13` artwork | `Npc.java:43-79` | `GameIn.as:278-294` |
| Grupo `-3` | `2` estrellas (bonus %); `3` id del grupo; `4` ids de plantilla `a,b,..`; `6` `gfx^size,gfx^size,..`; `7` niveles `n1,n2,..`; `8+2i` colores del mob i `c1,c2,c3`; `9+2i` accesorios del mob i | `Monster.java:1183-1233` | `GameIn.as:217-277` |
| Mercante `-5` (llega con `~` o `+`) | `7-9` colores; `10` accesorios; `11` gremio; `12` emblema; `13` offlineType `0` | `Player.java:2690-2714` | `GameIn.as:295-312` |
| Recaudador `-6` fuera de pelea | `4` = `N1,N2` en base 36 (nombre por el lang `names`); `6` = `6000^100`; `7` nivel del gremio; `8` nombre del gremio; `9` emblema | `Collector.java:73-107` | `GameIn.as:313-338` |
| Montura de cercado `-9` | `6` = `7009`, `7005` o `7002` `^<size>`; `7` dueño (o `Sans Maitre`); `8` nivel; `9` modelo | `Mount.java:1140-1153` | `GameIn.as:380-392` |
| Prisma `-10` | `7` nivel; `8` grado; `9` alineación | `Prism.java:258-267` | `GameIn.as:393-404` |
| Criatura `-1`, monstruo `-2` fuera de pelea | `7` grado; `8-10` colores; `11` accesorios | (no los envía el mapa de Demonis) | `GameIn.as:175-216` |
| Mutante `-7`/`-8` | se guarda `raw` | | `GameIn.as:339-379` |

### Formatos de pelea (`ParseContext.fighting = true`; VERIFICADO `Fighter.java:1705-1830`, lectura `GameIn.as:175-216, 413-470`)

Prefijo común `<+|~><cell>;1;0;<id>;<nombre>;` (dirección siempre 1).

| Tipo | Campos desde el 5 |
|---|---|
| Jugador (y doble, type 10) | `5` clase; `6` `gfx^size`; `7` sexo; `8` nivel; `9` alineación (`<alin>,0,<grado>,<nivel+id>[,1]`); `10-12` colores; `13` accesorios; `14` PV; `15` PA; `16` PM; `17-21` %res neutra, tierra, fuego, agua, aire; `22` esquiva PA; `23` esquiva PM; `24` equipo; `25` montura (mismo formato que el campo 19 de fuera de pelea); `26` vacío. El AS2 espera `LPmax` en `[28]`, que Demonis no envía: `lpMax = null` |
| Monstruo `-2` | `4` = id de plantilla; `6` `gfx^size`; `7` grado; `8-10` colores (los del template con `,` → `;`); `11` accesorios (`0,0,0,0`); `12` PV máx.; `13` PA; `14` PM; `15-21` 5 resistencias y 2 esquivas; `22` equipo |
| Prisma en pelea `-2` | como monstruo; `6` = `8100^100` u `8101^100`; `8-10` = `-1;-1;-1` |
| Recaudador `-6` | `6` = `6000^100`; `7` nivel del gremio; `8` = `1` (PV); `9` = `2` (PA); `10` = `4` (PM); `11-17` = `floor(nivelGremio/2)` ×7; `18` equipo |

Regla del cliente para el monstruo: si hay más de 18 campos (`length > 18`, `GameIn.as:192`),
`team = [22]`; si no, `team = [15]`.
Regla práctica: el equipo es el último campo no vacío salvo en jugador (índice 24 fijo).

### Lo que el cliente Flash hace con cada actor (VERIFICADO-CLIENTE, se reproduce)

- **Dirección y símbolo** (`ank/battlefield/mc/Sprite.as:450-560`): el nombre de la animación va
  en minúsculas; símbolo = `<anim><sufijo>` con sufijo y espejo por dirección:
  `0 S +1`, `1 R +1`, `2 F +1`, `3 R -1`, `4 S -1`, `5 L +1`, `6 B +1`, `7 L -1`. Con `noFlip` la
  escala X es siempre +1. Si `<anim><sufijo>` no existe se usa `static<sufijo>`; si tampoco existe, no
  se dibuja nada (el código calcula `staticR`/`staticL` pero no los usa, `Sprite.as:575-580`).
  `lastAnimation` del clip nuevo = animación anterior (nombre base en minúsculas).
- **Posición** (`Sprite.as:176-193`): el (0,0) del sprite va en `cellToScreen(cell)` más
  `spriteYOffset(cell)` (sprint 11: `-10` si `groundSlope != 1`). `scaleX/scaleY` del campo 6 se
  aplican al contenedor gráfico (`setScale`, en %); el espejo, al contenedor exterior.
- **Color** (`GlobalSpriteHandler.as:51-74`): `applyColor(pieza, zona, isMount)` pinta la pieza de
  color plano (multiplicador 0, desplazamiento = color). Con `isMount` y montura, el color sale de
  la montura. En este proyecto la pieza de zona tiene textura máscara blanca y se pinta con
  `tint = color` (C6); con color `null` se usa la textura original.
- **Accesorios** (`GlobalSpriteHandler.as:352-414`): en cada hueco `applyAccessory(hueco, slot,
  side, mcToHide, bFix)`. Si `bFix` y dirección ∈ {3, 4, 7}: `hueco.x = -hueco.x` (la mascota no
  cambia de lado). Si `mcToHide` existe: frame 2 si hay accesorio en ese slot, 1 si no (cabeza sin
  pelo bajo el sombrero). El accesorio se dibuja como hijo del hueco (profundidad 10) en el frame
  de la etiqueta `side + frame` si hay `frame` (obvijevan) o `side` si no; solo se ve el primer
  frame de cada etiqueta.
- **Montura** (`Sprite.as:607-689, 720-740`; `dofus/datacenter/Mount.as:28-112`): el gfx que se
  carga es el de la montura (`RI[modelo].g`, lang `rides`); se dibujan `<anim><sufijo>_Back`
  (profundidad 10), el jinete `clips/sprites/chevauchor/<gfxDelJugador>.swf` con su símbolo
  `<anim><sufijo>` (profundidad 20) y `<anim><sufijo>_Front` (profundidad 30). El jinete copia en
  cada frame posición, rotación y escala de la pieza registrada con `GAC.registerChevauchor`.
  Colores de montura: `RI[modelo].c1..c3` (decimal, `-1` = ninguno) salvo colores camaleón del
  campo 19. Velocidad de montura solo en carrera (sprint 14).
- **Seguidores** (`GameIn.as:574-600`, `SpriteHandler.as:91-128`, `Pathfinding.as:387-427`): cada
  seguidor `i ≥ 1` es un sprite enlazado con `childIndex`: forma `circle` → `i - 1`, todos
  enlazados al actor; forma `line` → `2`, cada uno enlazado al anterior. Su celda:
  `around(cell, dirDelPadre, childIndex)` = `cell + delta[(base[childIndex % 8] + dir) % 8]` con
  `base = [2, 6, 4, 0, 3, 5, 1, 7]` y `delta = [1, w, 2w-1, w-1, -1, -w, -2w+1, -(w-1)]`; si la
  celda resultante no existe, no es activa, salta de borde (`|Δx pantalla| > 53`) o tiene
  `movement == 0`, se usa la celda del padre. Los seguidores usan 4 direcciones.
- **Grupo de monstruos** (`GameIn.as:217-277`): se dibuja el **primer** monstruo (líder) con sus
  colores (campo 8) y accesorios (campo 9). Con la opción «ver todos los monstruos del grupo» el
  Flash añade los demás como enlazados con dirección y posición aleatorias; aquí se hace
  determinista (ver T4).
- **Nombre al pasar el ratón** (`dofus/graphics/battlefield/DofusBattlefield.as:1953-2180`,
  `dofus/datacenter/MonsterGroup.as`, `dofus/Constants.as:184-195`): el Flash no muestra nombres
  fijos; los muestra al pasar el ratón. Color por defecto `0xFFFF99`; jugadores `0xFFFFFF`; monstruos,
  grupos y prismas con el color de alineación `[0x66FF99, 0x00FFFF, 0xFF6666]` (índice 0..2; otro
  índice, `0xFFFF99`). El PNJ usa la alineación de la subárea, que llega por conquista (sprint 24):
  hasta entonces, `0xFFFF99`. Grupo de monstruos: una línea por monstruo `"<nombre> (<nivel>)"`
  ordenadas por nivel descendente, título `"<LEVEL> <suma de niveles>"` (clave de lang `LEVEL`) y el
  bonus de estrellas; alineación = la del último miembro con `M[t].a != -1`. Jugador con gremio: dos
  líneas, nombre y gremio. Montura de cercado: texto de lang `MOUNT_PARK_OVERHEAD` con
  `[RI[modelo].n, nivel, dueño]` (lleva `\n`: una línea por trozo), en `0xFFFFFF`; sus colores son los
  del modelo (`RI[modelo].c1..c3`, `ParkMount.as`).
- **Profundidad** (sprint 12 y `SpriteDepthFinder.as:6-39`): actor en la celda N con
  `zIndex = N*100 + 30 + k`, `k` = primer hueco libre 0..99 en esa celda (el que llega antes
  queda detrás).

### Línea de tiempo (A §0, §1.5-1.6; C6)

Todo se reproduce a **60 fps** (`TRIPLEFRAMERATE`): `frame = floor(ms * 60 / 1000)` desde el
inicio de la animación. Eventos de la línea de tiempo que publica el sprint 08 por frame:
`sound` (`SOMA.playSound(id)`), `end` (`GAC.applyEnd`: punto de impacto, lo usa el sprint 18),
`anim` (`GAC.applyAnim(nombre)`: cambia de animación en ese frame), `goto` (salto a etiqueta o
frame) y `stop`. Sin `goto`, `anim` ni `stop` en el último frame, la línea vuelve al frame 0
(comportamiento por defecto de un MovieClip). Con la animación en bucle forzado (`bAnimLoop`,
sprint 14), `anim` no cambia de animación: solo guarda `lastAnimation` y la línea sigue (al acabar
vuelve al frame 0), y `end` no avisa (`GlobalSpriteHandler.as:415-441`; corregido en T1: decía que
reiniciaba la actual).

### Ampliaciones de contrato de este sprint

Cerradas por T1 (12-oct-2026). **La fuente de verdad son los tipos en código** y
`packages/world/README.md` §15; `docs/CONTRACTS.md` lleva el resumen («Ampliaciones (sprint 13)» en
C3, C4, C6 y C7, y 4 filas en el registro).

| Contrato | Fichero | Qué fija |
|---|---|---|
| C3 | `packages/protocol/src/packets/actor.ts` | `ActorWire` (13 tipos), `GfxField`, `AccessoriesWire` (5 huecos), `AlignmentWire`, `GuildWire`, `MountWire`, `Hex`, `GmEntry`, kinds `actor.list` y `actor.direction`; `ACTOR_ENTRIES` ya registrado en `PACKET_TABLE` |
| C4 | `packages/game-core/src/actors/types.ts` | `Actor`, `ActorLook`, `ResolvedAccessory`, `MountLook`, `FollowerLook` (con `role`), `ActorLabel`, `ActorLang`, colores de etiqueta |
| C4 | `packages/game-core/src/actors/{reducer,look,label,lang}.ts`, `selectors/world.ts` | Firmas de T3; `clearActorsOnNewMap` hecho; `reduce.ts` ya enruta los kinds nuevos |
| C6 | `packages/assets-runtime/src/spriteTypes.ts`, `sprites.ts`, `adapters/sprint08.ts` | Vista de runtime de `SpriteMeta` (sin expandir), `SpriteLibrary` con dueños, `SpriteLoader`; `spriteFolder` hecho; `TileInfo.composed` |
| C7 | `packages/game-core/src/world/types.ts`, `packages/world/src/types.ts` | `WorldActorModel`, `WorldModel.actors`, diferencias `actor.*`, `WorldViewOptions.sprites`/`showAllNames`/`viewAllMonstersInGroup`, `setActorOptions`, `onActorAnimEvent`, `ActorAnimEvent` |
| (interno) | `packages/world/src/actors/{direction,animPlayer,followers,depth}.ts` | Firmas de T4 y constantes (`DIR_SUFFIX`, `MIRRORED_DIRS`, `AROUND_BASE`, `LINKED_SPRITE_DIR`, `ANIM_FPS`, `MAX_GOTO_CHAIN`) |

Cambios respecto al borrador de este sprint (todos de T1, en las preguntas abiertas 9 a 25):

- El campo 18 del jugador es `speed` (no `restrictions`): Demonis manda `Player.getSpeed()`.
- `addedSeq = 1 +` el mayor de los actores presentes: no hay contador en `SessionState`.
- `WorldActorModel` vive en `game-core` (como `WorldModel`, sprint 12) y `WorldModel.actors` es
  obligatorio; `selectWorldModel(state, lang?)` en lugar de un selector aparte en el `WorldHost`.
- `FollowerLook` gana `role` (`follower` o `groupMember`); `ActorLang.monster` da los niveles por grado.
- `SpriteLibrary`: `load`, `meta`, `loadAnims(kind, gfx, anims, owner)`, `texture(kind, gfx, tex)`,
  `accessory(symbol, owner)`, `accessoryTexture`, `release`, `memory` (en lugar de
  `texture(ref: TextureRef)`), por la memoria de vídeo (pregunta 10).
- Los eventos de animación van por `WorldView.onActorAnimEvent(cb)`, no por `on("actorAnimEvent")`.
- `resolveSymbol`: `<anim><suf>` y después `static<suf>`; sin tercer paso (el Flash no lo hace).
- `ActorLang.text` sustituye `%1`, `%2`... (no `#1`).
- Objetos de mapa compuestos por piezas: tareas T9 y T10 nuevas (pregunta 11).

## Entregables

| Ruta | Qué es |
|---|---|
| `packages/protocol/src/packets/actor.ts` | Tipos `ActorWire` y registro (T1), parsers `actor.list` y `actor.direction` (T2) |
| `packages/game-core/src/actors/types.ts` | `Actor`, `ActorLook`, `ResolvedAccessory`, `MountLook`, `FollowerLook`, `ActorLabel`, `ActorLang` |
| `packages/game-core/src/actors/reducer.ts` | Altas, bajas, re-creación, orientación, limpieza al cambiar de mapa |
| `packages/game-core/src/actors/look.ts` | `selectActorLook`, `selectActorFollowers` |
| `packages/game-core/src/actors/label.ts` | `selectActorLabel` |
| `packages/game-core/src/actors/lang.ts` | `createActorLang`: adaptador sobre `LangData` (familias `items`, `npc`, `monsters`, `rides`, `names`, `lang`) |
| `packages/game-core/src/selectors/world.ts` | `selectWorldActors` y la parte de actores de `selectWorldModel`/`diffWorld` |
| `packages/assets-runtime/src/{spriteTypes,sprites,defaultSpriteLoader}.ts`, `adapters/sprint08.ts` | `createSpriteLibrary` y su cargador |
| `packages/world/src/actors/{direction,animPlayer,followers,depth}.ts` | Lógica pura (sin Pixi) |
| `packages/world/src/sprite/PartsClip.ts` | Una línea de tiempo de un `SpriteMeta` en Pixi (actores y objetos compuestos) |
| `packages/world/src/actors/ActorView.ts`, `ActorLayer.ts`, `labels.ts` | Render Pixi de actores, capa y nombres |
| `packages/world/README.md` | Sección 15 «Actores» (T1) |
| `tools/pipeline/src/shapes/tiles-composed.ts` y `assets-out/tiles/composed/` | Objetos animados compuestos por piezas (T9) |
| `fixtures/golden/actor/*.jsonl` | `GM` reales grabados por el bot (T7) |
| `fixtures/scenarios/actors-showcase.jsonl` | Réplica con un mapa y un actor de cada tipo |
| `fixtures/visual/flash/actors/*.png` | Capturas de referencia del Flash |
| `apps/desktop/e2e/visual/actors.spec.ts` | Comparación visual |
| `tools/bot/e2e/sprint13-actors.e2e.ts` | E2E contra Demonis |
| `sprints/reports/sprint-13.md` | Informe |

## Tareas

Orden: T1; después T2, T3, T4, T5 y T9 en paralelo (worktrees separados, ficheros disjuntos); T6;
T7 (necesita T2 y T3) y T10 (necesita T6 y T9); T8 al final. Ninguna toca un `index.ts`, un
`package.json` ni el lockfile.

### T1: contrato de actores (OPUS, tipos que consumen los sprints 14, 15, 16, 17, 18 y 19)

**Estado: HECHA** (12-oct-2026, informe `sprints/reports/sprint-13.md`).

- **Lectura:** `docs/CONTRACTS.md` C3, C4, C6 y C7; este sprint, "Ampliaciones"; `packages/world/README.md`
  (sprint 12); informe `sprints/reports/sprint-08.md` (formato real de `meta.json.gz`, sección
  «Pendientes»); `tools/pipeline/src/sprites/README.md` §9 (semántica en runtime) y §12 (schema 2).
- **Pasos:**
  1. Escribir `packages/protocol/src/packets/actor.ts` (solo tipos), `packages/game-core/src/actors/types.ts`
     y las ampliaciones de `packages/world/src/types.ts` exactamente como en "Ampliaciones".
  2. Confrontar `SpriteMeta` schema 2 con el informe del sprint 08. Si falta algo de la lista mínima
     (máscaras de zona, `zoneSource`, huecos con `slot`/`side`/`hide`/`fix`, anclaje del jinete `c<id>`,
     eventos, `riders/`), escribirlo en el informe como `BLOQUEADO` para la parte afectada de T6 (no
     inventar campos) y abrir la pregunta 1 con el detalle.
  3. Decidir las preguntas 5 y 6 (halos de las variantes de clase y programas de los sprites
     `special`) con medidas, antes de T6; lo que no se haga en este sprint va a `docs/backlog.md`.
  4. Sección "Actores" del README de `world`: unidades, origen del sprite, orden de hijos de un
     actor (`back` 10, jinete 20, cuerpo, `front` 30), `zIndex`, regla de etiquetas y política de
     destrucción (las texturas son de `SpriteLibrary`; un `ActorView` solo destruye sus contenedores).
- **Checks nombrados:** `pnpm check` en verde con los tipos nuevos; `dependency-cruiser` confirma que
  `world` no importa `@dc/protocol` (los tipos `ActorWire` llegan a `world` solo dentro de
  `ActorLook` ya resueltos).
- **Test primero:** no.

### T2: parsers `GM` y `eD` (DEVIN, formatos posicionales cerrados con ejemplos)

- **Lectura:** este sprint, "Envoltura", "Jugador fuera de pelea", "Otros tipos", "Formatos de pelea";
  `packages/protocol/src/packets/actor.ts` (tipos y reglas de su cabecera); `packages/protocol/src/fields.ts`;
  `packages/protocol/src/entry.ts`; `docs/CONTRACTS.md` C3.
- **Ficheros (solo estos):** cuerpos de `parseActorWire`, `parseActorList` y `parseActorDirection` en
  `packages/protocol/src/packets/actor.ts` (los tipos y `ACTOR_ENTRIES` no cambian) y
  `packages/protocol/test/packets/actor.test.ts` (nuevo).
- **Reglas de parseo** (además de la cabecera de `actor.ts`):
  - Obligatorios (si faltan o no son enteros: error de formato): campos 0, 1, 3 y 5 de toda entrada; el
    gfx principal (campo 6); `classId` del jugador; `templateId` de PNJ, monstruo y miembros de grupo;
    los ids de plantilla, gfx y niveles de cada miembro del grupo (el campo 4 manda cuántos hay); `lp`,
    `ap`, `mp` y `team` de los luchadores. Cualquier otro número vacío o ausente vale 0.
  - Tipo (campo 5, antes de `,`): `-1`..`-10` según la tabla; cualquier otro entero es jugador. Con
    `ctx.fighting`: jugador → `fighterPlayer`, `-2` → `fighterMonster`, `-6` → `fighterCollector`; el
    resto de tipos no cambia. Título tras `,`: `<id>[*<param>]` → `titleId`, `titleParam` (o `null`).
  - Campo 18 del jugador: si el campo 20 es `"1"` y el 18 empieza por `-1`, se quita ese prefijo (resto
    vacío = 0); si no, el entero tal cual (`-40` es un fantasma).
  - Accesorios: `split(",")`; posición vacía o `0` → `null`; con `~`: `parseInt(a, 16)`, `parseInt(b)`,
    `max(0, parseInt(c) - 1)`; sin `~`: `templateId` hexadecimal y `type`/`frame` `null`. Un id no
    hexadecimal es error de formato. **No** se reproduce el arrastre de tipo y frame del AS2.
  - Emblema: cuatro enteros en base 36 separados por `,` o `null`. Gremio `null` si el nombre viene vacío.
  - Montura: vacío → `null`; `<modelo>` → `customColors: null`; con `,` → tres `Hex`.
- **Pasos:**
  1. Tests primero (salida en rojo contra los stubs en el informe). Las líneas SINTÉTICO se construyen
     con los formatos de este sprint y se marcan así en el test:
     - jugador: el ejemplo del contexto → `type "player"`, `cell 250`, `dir 1`, `id 12345`,
       `name "Dcuno"`, `classId 8`, `titleId null`, `gfx {main {80,100,100}, followers [], shape "none",
       noFlip false, allowGhost true}`, `sex 0`, `alignment {index 0, value 0, grade 0, levelPlusId 12346,
       fallen false}`, colores `[0xff8800, null, 0x3a2b1c]`, accesorios
       `[{500,null,null}, {2209,null,null}, null, null, null]`, `aura 0`, `guild null`, `speed 0`,
       `mount null`, `dead false`, `raw` = la entrada sin `+`.
     - jugador muerto: mismo con campo 18 `-10` y campo 20 `1` → `speed 0`, `dead true`; fantasma: campo
       18 `-40` y campo 20 `0` → `speed -40`, `dead false`.
     - jugador con título y mascota: campo 5 `8,12`, campo 6 `80^100,7029^100` → `titleId 12`,
       `shape "circle"`, un seguidor `{7029,100,100}`; campo 6 `*80^100:7029^100:7030^90*` → `shape
       "line"`, dos seguidores, `noFlip true`, `allowGhost false`.
     - montura camaleón: campo 19 `12,ff0000,,00ff00` → `mount {modelId 12, customColors [0xff0000,
       null, 0x00ff00]}`; campo 19 `12` → `{modelId 12, customColors null}`.
     - obvijevan: accesorios `,2ad~16~3,,,` → hueco 1 `{templateId 685, type 16, frame 2}`.
     - gremio: campos 16 y 17 `Los Tofus` y `1,a,2,b` → `guild {name "Los Tofus", emblem {1, 10, 2, 11}}`;
       emblema `x` → `emblem null`.
     - PNJ: `GM|+230;3;0;-1;192;-4;61^100;1;-1;-1;-1;5fa,2bf,309,0,0;-1;0` → `templateId 192`,
       accesorios huecos 0..2 = 1530, 703, 777 y 3..4 `null`, `extraClip -1`, `customArtwork 0`.
     - PNJ con escala distinta: campo 6 `9013^90x110` → `scaleX 90`, `scaleY 110`.
     - grupo: `GM|+254;3;0;-3;171,200;-3;1108^100,1108^120;5,8;ffebcd,-1,ffebcd;0,0,0,0;ff8c00,-1,ff8c00;0,0,0,0`
       → 2 miembros, el segundo con `scaleX 120`, nivel 8 y color 1 `0xff8c00`; `bonus 0`.
     - SINTÉTICO: mercante `GM|~300;3;0;77;Vendedor;-5;80^100;ff0000;-1;-1;,,,,;;;0` (`op "alter"`,
       `guild null`, `offlineType 0`); recaudador `GM|+310;1;0;-5;1,1;-6;6000^100;12;Los Tofus;1,a,2,b`
       (`nameIds [1,1]`, `guildLevel 12`); montura de cercado `GM|+320;1;0;-7;;-9;7002^100;Sans Maitre;5;1`
       (`name ""`, `ownerName "Sans Maitre"`, `level 5`, `modelId 1`); prisma
       `GM|+330;1;0;-8;1111;-10;8101^100;3;2;1` (`level 3`, `grade 2`, `alignment 1`).
     - pelea (`ctx.fighting = true`), SINTÉTICO: jugador con 27 campos
       `GM|+200;1;0;12345;Dcuno;8;80^100;0;12;0,0,0,12357;ff8800;-1;3a2b1c;1f4,,,,;150;6;3;0;5;-5;10;0;2;3;0;;`
       → `level 12`, `lp 150`, `ap 6`, `mp 3`, `resistances [0,5,-5,10,0,2,3]`, `team 0`, `mount null`,
       `lpMax null`; monstruo con 23 campos `GM|+150;1;0;-1;31;-2;1563^100;2;-1;-1;-1;0,0,0,0;30;4;3;5;5;5;5;5;3;3;1`
       → `templateId 31`, `grade 2`, `lp 30`, `resistances [5,5,5,5,5,3,3]`, `team 1`; recaudador
       `GM|+160;1;0;-5;1,1;-6;6000^100;12;1;2;4;6;6;6;6;6;6;6;1` → `level 12`, `team 1`.
     - envoltura: `GM|+<PNJ>|~<el mismo PNJ con id -2>|-12` → 3 entradas en orden (`add`, `alter`,
       `remove 12`); `GM|-12` → `[{op:"remove", id:12}]`; `GM|` y `GM` → `entries []`; `GM||` y `GM|*x`
       → `entries []`; `GM|+1;2;3` → `malformed`; `GM|-x` → `malformed`.
     - `eD123|5` → `{id 123, dir 5}`; `eD-2|3` → `{id -2, dir 3}`; `eD123` → `malformed`.
  2. Implementar con los comentarios `// SocketManager.java:430`, `// Player.java:2618`, `// Npc.java:43`,
     `// Monster.java:1183`, `// Fighter.java:1705`, `// SocketManager.java:1419` (ya están los de las
     funciones; añadir los de los tipos).
- **Checks nombrados:** `parses GM player out of fight`, `parses GM dead player speed prefix`,
  `parses GM title and circle followers`, `parses GM line followers and gfx flags`,
  `parses GM chameleon mount`, `parses GM obvijevan accessory`, `parses GM guild and emblem`,
  `parses GM npc with accessories`, `parses GM npc xy scale`, `parses GM monster group members`,
  `parses GM merchant collector parkMount prism`, `parses GM fighter player team at 24`,
  `parses GM fighter monster team at 22`, `parses GM fighter collector`, `parses GM envelope entries`,
  `parses eD`. El golden `actor/enter.jsonl` lo graba T7 (no hay goldens: sprint 01 `PARCIAL`).
- **Test primero:** sí (interpreta reglas del cliente: orden, `-1`, prefijo `-1` del campo 18).

### T3: estado de actores, apariencia y etiquetas (DEVIN, reducer y selectores con reglas cerradas)

- **Lectura:** este sprint, "Envoltura", "Lo que el cliente Flash hace" (Color, Accesorios, Montura,
  Seguidores, Grupo, Nombre); `packages/game-core/src/actors/*.ts` (tipos y firmas);
  `packages/world/README.md` §15.2; `docs/CONTRACTS.md` C4 y C7; `packages/game-core/src/selectors/world.ts`.
- **Ficheros (solo estos):** `packages/game-core/src/actors/{reducer,look,label,lang}.ts`,
  `packages/game-core/src/selectors/world.ts`, tests nuevos en `packages/game-core/test/actors/`
  (`reducer`, `look`, `label`, `lang`, más un `wires.ts` con `ActorWire` de prueba escritos a mano: no se
  usa `parseServer`, que es de T2) y casos nuevos en `packages/game-core/test/selectors/world.test.ts`.
  `reduce.ts` ya enruta y `clearActorsOnNewMap` ya está hecho.
- **Lang de prueba:** un `LangData` literal en el test con los valores reales del lang `es` (medidos
  en T1): `items.I.u` 500 `{t:5,g:17}`, 703 `{t:16,g:9}`, 777 `{t:17,g:10}`, 7228 `{t:16,g:145}`,
  7232 `{t:17,g:111}` (sin 1530 ni 2209); `npc.N.d` 192 `{n:"Hersa Griffe Sombre "}`; `monsters.M` 171
  `{n:"Dragodinde Amande Sauvage", a:-1, g1:{l:25}, g2:{l:26}}`, 200 `{n:"Dragodinde Rousse Sauvage",
  a:-1, g1:{l:35}}`; `rides.RI` 1 `{g:"7002", c1:"16772045", c2:"-1", c3:"16772045",
  n:"Dragodinde Amande Sauvage"}`, 12 `{g:"7002", c1:"16747520", c2:"1703936", c3:"1774084",
  n:"Dragodinde Ebano et Rousse"}`; `names.NF` `{f:{1:"Ael"}, n:{1:"Do'Anister"}}`; `lang`
  `{LEVEL:"Niveau", MOUNT_PARK_OVERHEAD:"Monture de %3\n%1\nNiveau %2"}`.
- **Pasos:**
  1. `createActorLang` (reglas en `ActorLang`, `types.ts`): números del lang que vengan como texto se
     convierten (`RI.g`, `RI.c*`); `text` sustituye `%1`, `%2`... en orden; todo devuelve `null` si
     falta la entrada. Con `EMPTY_LANG`, todo `null`.
  2. Reducer, recorriendo `entries` **de la última a la primera**:
     - `add`: `cell = -1` → celda del actor con `id == character.id` si existe (si no, se guarda `-1`);
       inserta o sustituye (una alta sobre un id existente es como una re-creación) con
       `addedSeq = 1 + max(addedSeq presentes, 0)`; `dir` y `kind` del `wire`. Si el actor añadido es el
       del personaje local, los actores con celda `-1` pasan a su celda.
     - `alter`: quita y vuelve a insertar con `addedSeq` nuevo.
     - `remove`: borra (incluido el propio personaje); un id desconocido no cambia nada.
     - `actor.direction`: nuevo `Actor` con `dir` si existe y cambia; si no, mismo `state`.
     - Sin cambios, mismo `state` (también con `entries []`). El `Map` no se muta nunca.
  3. `selectActorLook(actor, lang, warn?)`:
     - jugador y `fighterPlayer`: `gfx.main` (id y escala), colores, accesorios resueltos
       (`type = wire.type ?? itemLook.type`, `symbol = "<type>_<itemLook.gfx>"`, `frame = wire.frame`;
       `itemLook` `null` → hueco `null` y `warn` una vez por id), `noFlip`. Con montura y modelo en el lang:
       `mount = { modelId, gfxId: RI.g, colors, riderGfxId: gfx.main.gfxId }` con `colors` = camaleón
       (cada `null` sustituido por el color del propio jugador) o los de `RI`; modelo desconocido →
       `mount null` y aviso único.
     - PNJ, mercante, monstruo, criatura, `fighterMonster`: colores y accesorios del paquete.
     - grupo: `gfx`, colores y accesorios del **primer** miembro; `noFlip` del grupo.
     - montura de cercado: colores `RI[modelId].c1..c3` (o `null`); recaudador, prisma y mutante: sin
       colores; los tres sin accesorios. Accesorios ausentes = 5 `null`.
     - Casos: PNJ 192 → accesorios `[null, {703,"16_9",null}, {777,"17_10",null}, null, null]` y un
       aviso por 1530; jugador con montura `12` → `mount {12, 7002, [0xff8c00, 0x1a0000, 0x1b1204], 80}`;
       camaleón `12,ff0000,,00ff00` con colores del jugador `[0xff8800, 0x123456, 0x3a2b1c]` →
       `mount.colors [0xff0000, 0x123456, 0x00ff00]`; montura de cercado modelo 1 → colores
       `[0xffebcd, null, 0xffebcd]`; monstruo con accesorios `0,1C3C,1C40,0` → `[null, {7228,"16_145",null},
       {7232,"17_111",null}, null, null]`.
     - Memoizado por identidad de `Actor` y de `ActorLang`.
  4. `selectActorFollowers(actor, lang)`: `gfx.followers` → `role "follower"`, `circle`:
     `childIndex = i - 1`, `linkedTo "actor"`; `line`: `childIndex 2`, `linkedTo "previous"`; `look` con su
     gfx y escala, colores `null`, sin accesorios ni montura, `noFlip false`. Grupo: miembros `i >= 1` →
     `role "groupMember"`, `childIndex (i - 1) % 8`, `linkedTo "actor"`, `look` del miembro. Memoizado igual.
  5. `selectActorLabel(actor, state, lang)` (`fighting = state.fight !== null`; nivel del jugador fuera
     de pelea = `levelPlusId - id`; nivel de monstruo = `levels[grade - 1]`; si no se sabe el nivel, sin
     ` (...)`; nombres del lang, o el id en texto si faltan):

     | Tipo | `lines` | `color` |
     |---|---|---|
     | jugador | `[name]`, más `guild.name` si hay gremio; en pelea `["<name> (<nivel>)"]` | `LABEL_COLOR_CHARACTER` |
     | `fighterPlayer` | `["<name> (<level>)"]` | `LABEL_COLOR_CHARACTER` |
     | PNJ | `[N.d[t].n]` | `LABEL_COLOR_OTHER` (sin alineación de subárea hasta el sprint 24) |
     | monstruo, criatura, `fighterMonster` | `["<M[t].n> (<nivel>)"]` | alineación `M[t].a` |
     | grupo | `"<M[t].n> (<nivel>)"` por miembro, nivel descendente (empates en orden del paquete); `title = "<LEVEL> <suma>"` (`"Nivel"` sin lang); `stars = bonus` si es mayor que 0 | alineación del último miembro con `a != -1` |
     | mercante | `[name]` | `LABEL_COLOR_CHARACTER` |
     | recaudador | `[nombre de NF, guild.name]` | `LABEL_COLOR_OTHER` |
     | `fighterCollector` | `["<nombre de NF> (<level>)"]` | `LABEL_COLOR_OTHER` |
     | montura de cercado | `text("MOUNT_PARK_OVERHEAD", [RI.n, level, ownerName])` partido por `\n` (sin texto: `[RI.n]`) | `LABEL_COLOR_CHARACTER` |
     | prisma | `[name]` | alineación `alignment` |
     | mutante | etiqueta `null` | |

     «Alineación `a`» = `NPC_ALIGNMENT_COLORS[a]` si `a` está en 0..2; si no, `LABEL_COLOR_OTHER`.
     Casos: grupo del ejemplo → `lines ["Dragodinde Rousse Sauvage (8)", "Dragodinde Amande Sauvage (5)"]`,
     `title "Niveau 13"`, sin `stars`, `color 0xffff99`; montura de cercado del ejemplo →
     `["Monture de Sans Maitre", "Dragodinde Amande Sauvage", "Niveau 5"]`; recaudador `[1,1]` con gremio
     `Los Tofus` → `["Ael Do'Anister", "Los Tofus"]`.
  6. `selectWorldActors` y `selectWorldModel(state, lang)` / `diffWorld` según `packages/world/README.md`
     §15.2: un `WorldActorModel` por actor con `cell >= 0`, `anim "static"`, memoizado por identidad del
     `Actor` (con el mismo `lang` y el mismo booleano de pelea, mismo objeto); mismo `state.actors`, mismo
     `Map`. Sin `lang`, `actors` vacío. Orden de las diferencias de §15.2.
- **Checks nombrados:** `actors: GM entries applied last to first`, `actors: cell -1 resolves to own cell`,
  `actors: alter replaces and bumps addedSeq`, `actors: remove own actor`, `actors: cleared on new map`,
  `actors: kept on same map`, `actors: eD updates dir`, `lang: text replaces %n in order`,
  `look: accessory symbol from items lang`, `look: unknown accessory is null and warns once`,
  `look: mount from rides with chameleon fallback`, `look: park mount colors from rides`,
  `look: monster group leader and followers`, `look: memoized by actor identity`,
  `label: monster group sorted by level with total`, `label: player with guild two lines`,
  `label: park mount and collector from lang`, `diffWorld: actor added removed changed`,
  `diffWorld: map replaced re-adds actors`, `selectWorldModel: stable with same actors`.
- **Test primero:** sí (reglas del cliente: orden inverso, celda `-1`, camaleón).

### T4: lógica pura del mundo para actores (DEVIN, aritmética y máquinas pequeñas sin Pixi)

- **Lectura:** este sprint, "Lo que el cliente Flash hace" y "Línea de tiempo"; `packages/world/README.md`
  §15.4, §15.7 y §15.8; `packages/world/src/actors/*.ts` (firmas); `packages/assets-runtime/src/spriteTypes.ts`
  (`PlayableTimeline`, `TimelineEvent`, `Cond`); `tools/pipeline/src/sprites/README.md` §9.
- **Ficheros (solo estos):** `packages/world/src/actors/{direction,animPlayer,followers,depth}.ts` y
  `packages/world/test/actors/{direction,animPlayer,followers,depth}.test.ts`. Mapas con
  `loadWorldMap` de `packages/world/test/fixtures.ts`.
- **Pasos:**
  1. `direction.ts`: `symbolFor(anim, dir, noFlip, capa)` (minúsculas, `DIR_SUFFIX`, espejo en
     `MIRRORED_DIRS` salvo `noFlip`); `resolveSymbol(meta, anim, dir, noFlip, capa)` con la cadena
     `<anim><suf><capa>` → `static<suf><capa>` → `null` sobre `meta.animKeys`.
  2. `followers.ts`: `aroundCell`, `followerCells` y `groupMemberDir` como en el README §15.7.
  3. `depth.ts`: `DepthSlots.acquire` (primer libre 0..99; 100 sin marcar si están todos) y `release`.
  4. `animPlayer.ts`: `AnimPlayer` del README §15.4 (frames transcurridos, eventos al entrar, `goto`
     encadenado, `stop`/`play`, `anim` con `switchTo` y `atMs`, bucle forzado, `loopFrom`, clip de 1
     frame, condiciones con mulberry32 de semilla `seed`; el mismo mulberry32 que
     `packages/protocol/test/never-throws.test.ts`, tirada `floor(rng() * n)`).
- **Casos (tests primero):**
  - `symbolFor("walk", 3, false) = {walkR, flip}`, `symbolFor("Walk", 3, true) = {walkR, sin flip}`,
    `symbolFor("hit", 6, false) = {hitB}`, `symbolFor("static", 4, false, "_Back") = {staticS_Back, flip}`.
    `resolveSymbol` de una meta con `animKeys` de `hitR`, `hitL` y `staticB`: `("hit", 6)` → `staticB`;
    sin `staticB` → `null`; con la clave `DieL_Back`, `("die", 5, false, "_Back")` → `DieL_Back`.
  - mapa 10000 (`w = 15`; las 8 vecinas de la 400 tienen `movement 4`, comprobado en T1):
    `aroundCell(400, 1, 0) = 414`; `aroundCell(400, 1, 1) = 386`; `aroundCell(400, 3, 2) = 386`;
    `aroundCell(14, 0, 3) = 14` (delta 1 da 15, salto de borde con `|Δx| = 715.5`); `aroundCell(30, 1, 2) = 30`
    (destino 15, `movement 0`); con la celda 414 marcada inactiva en una copia, `aroundCell(400, 1, 0) = 400`.
    `followerCells(mapa, 400, 1, [{2, previous}, {2, previous}]) = [385, 370]`.
  - `groupMemberDir(1..4) = 3, 5, 7, 1`.
  - `DepthSlots`: tres actores en la celda 400 → `k = 0, 1, 2`; liberar el 1 y volver a pedir → 1; con
    0..99 ocupados → 100, y `release(400, 100)` no hace nada.
  - Línea de tiempo: `k` = frames transcurridos (`floor(ms*60/1000)`); al **entrar** en un frame se
    ejecutan sus eventos; un `goto` cambia el frame mostrado al destino y ejecuta los eventos del
    destino. Meta sintética de 21 frames, etiqueta `static` en 6 y `goto 6` (`label "static"`) en el
    frame 20: los frames mostrados son 0..19 y después el ciclo 6..19 (el 20 nunca se ve); a 350 ms
    (`k = 21`) el frame es 7 y a 1000 ms (`k = 60`) es `6 + ((60 - 20) % 14) = 18`. Con 51 frames y
    `events: [{f:9,sound:"attak_m"}, {f:15,end}, {f:48,anim:"static"}]`: `advance(800)` (`k = 48`)
    devuelve `sound` en 9, `end` en 15 y `switchTo {anim "static", atMs 49 * 1000 / 60}` (inicio del frame 49, unos 816,67 ms);
    con `loop: true` no hay `switchTo` ni `end` y a `k = 51` vuelve al frame 0. `loopFrom: null` se queda
    en el último. Un clip de 1 frame no repite sus eventos. `goto` a 30 en una línea de 21 frames → se
    para y avisa una vez. Condiciones: `lastAnim "hit"` elige la rama según el `lastAnim` de `start`;
    dos reproductores con la misma semilla dan los mismos sonidos `random` en 600 frames.
- **Checks nombrados:** `direction: symbol and flip table`, `direction: fallback chain`,
  `followers: aroundCell cases map 10000`, `followers: line chains to previous`,
  `followers: group members deterministic`, `depth: slots per cell`, `animPlayer: loop to label`,
  `animPlayer: emits sound and end in order`, `animPlayer: anim event switches`,
  `animPlayer: forced loop keeps playing`, `animPlayer: processes skipped frames`,
  `animPlayer: cond lastAnim and random deterministic`.
- **Test primero:** sí.

### T5: biblioteca de sprites en `@dc/assets-runtime` (DEVIN, carga de datos con formato fijado por el sprint 08)

- **Lectura:** `packages/assets-runtime/src/spriteTypes.ts` y `sprites.ts` (firmas y constantes);
  `packages/world/README.md` §15.6; `docs/CONTRACTS.md` C6 («Ampliaciones (sprint 08)» y «(sprint 13)»);
  `tools/pipeline/src/sprites/README.md` §12; `packages/assets-runtime/src/tiles.ts` (patrón de dueños
  y caché del sprint 12).
- **Ficheros (solo estos):** `packages/assets-runtime/src/sprites.ts`, `adapters/sprint08.ts`,
  `defaultSpriteLoader.ts` (nuevo), `packages/assets-runtime/test/sprites.test.ts` y
  `packages/assets-runtime/test/fixtures/sprites/` (nuevo).
- **Pasos:**
  1. `adaptSpriteMeta`: `schema` 2 obligatorio; `mats` a `Float32Array`; `parts`, `subs`, `places` y
     `poses` tal cual; `animKeys` (clave en minúsculas → clave real; la primera gana); horneados a
     `BakedAnim` (`deadFrames 0`, sin eventos `remove`). `adaptAccessoryMeta`: `schema` 1.
  2. `createSpriteLibrary(baseUrl, options)`: `load` pide `<spriteFolder>meta.json.gz` (`gzipJson`) y cada
     `atlases[i]` (`json`, relativo a la carpeta); 404 (`null` del cargador) o meta que no se adapta →
     `null` recordado; otro fallo → aviso único y `null` sin recordar. Concurrentes comparten promesa.
     Índice textura → página con los `frames` de cada página.
  3. `loadAnims`: `animTextureNames` de cada nombre (vía `findAnim`) → páginas → retenidas por `owner`
     al llamar → `loader.atlas(carpeta + meta.image, datos, {mipmaps})` una vez por página mientras esté
     subida. `release(owner)` y caché LRU de `cacheBudgetBytes` como `TileLibrary` (bytes `w*h*4`, por
     `4/3` con mipmaps); metas sin páginas retenidas en LRU de `SPRITE_META_CACHE_COUNT` (al salir, sus
     páginas no retenidas se descargan). `accessory(symbol, owner)`: `accessories/<symbol>/meta.json` y su
     página, retenida.
  4. `defaultSpriteLoader.ts`: `fetch`; 404 → `null`; `gzipJson` con `DecompressionStream("gzip")`;
     `atlas` con `Assets.load` y `Spritesheet` (como `defaultTileLoader.ts`), mipmaps con
     `source.autoGenerateMipmaps`; `release` con `Assets.unload`.
  5. Muestras en `test/fixtures/sprites/` en JSON plano (el test comprime con `zlib.gzipSync` para probar
     `gzipJson` con `fetch` simulado): un sprite `parts` de 2 animaciones en 2 páginas (una con una sub y
     una pieza con `res`), uno `baked`, un jinete y un accesorio; cargador de Pixi simulado.
- **Checks nombrados:** `sprites: load parts meta`, `sprites: baked meta adapted`,
  `sprites: missing gfx resolves null once`, `sprites: concurrent loads share promise`,
  `sprites: rider path`, `sprites: accessory side frames`,
  `sprites: loadAnims uploads only the pages of those anims`,
  `sprites: released pages stay cached until the budget`, `sprites: gzip meta through default loader`.
- **Test primero:** no.

### T6: render de actores en Pixi (OPUS, composición por piezas, tinte, accesorios y monturas)

**Estado: HECHA** (12-oct-2026, informe `sprints/reports/sprint-13.md`, sección T6). Correcciones del
contrato en las preguntas 30 a 36 y en `packages/world/README.md` §15.

- **Lectura:** este sprint completo; `packages/world/README.md` (§3, §5, §10, §12 y §15 entera);
  `docs/research/03-pipeline-assets.md` §1.2-1.6 y §2.3; `tools/pipeline/src/sprites/README.md` §9;
  `packages/world/src/map/MapRenderer.ts` (capa `object2`).
- **Pasos:**
  1. `PartsClip` (`packages/world/src/sprite/PartsClip.ts`): dibuja una animación de un `SpriteMeta`
     (`parts` o `baked`) con su `AnimPlayer`, subs con cabeza propia, `cx` concatenadas, zonas, huecos (el
     contenido lo pone quien lo usa por una función de huecos), máscaras `clip` y `blend`, según
     §15.4-15.5. Reutiliza sprites y contenedores (pool); sin objetos nuevos por tick con la misma pose.
     Lo usan `ActorView` y T10.
  2. `ActorView`: árbol de §15.3 (exterior con posición y espejo, `gfx` con la escala del servidor;
     cuerpo, o `_Back`/jinete/`_Front`), accesorios en los huecos (`fix`, `hide`, etiqueta
     `side + frame`), colores por fuente; dueño propio en la `SpriteLibrary` (§15.6).
  3. `ActorLayer`: vistas en `object2` con `DepthSlots`; seguidores y miembros extra como vistas
     propias (§15.7); `apply` de `actor.added/removed/changed`; `showSession` y `map.replaced`
     reconstruyen (vistas nuevas antes de destruir las viejas). `setActorOptions` y
     `onActorAnimEvent` en `WorldView` (T1 dejó el almacén de opciones y oyentes).
  4. Interacción y etiquetas (`labels.ts`) según §15.9-15.10; marcador §15.11.
  5. Integración en la app: `WorldHost` crea una `SpriteLibrary` por ventana y pasa `sprites`; carga
     en el renderer las familias `items`, `npc`, `monsters`, `rides`, `names` y `lang` del idioma (`es`
     por defecto) desde `lang/<idioma>/<familia>.json` y las da a `createSession` y a `createActorLang`
     (hoy la app usa `EMPTY_LANG`); llama a `selectWorldModel(state, actorLang)`.
  6. Piezas reducidas (pregunta 12): comparar `1058` (y otro de los 10 firmados del 9.2) con
     `DEFAULT_SPRITE_MIPMAPS` en `false` y en `true` con el arnés `tools/world-review`; fijar la constante
     con la medida (o dejarla en `false` y el caso en `docs/backlog.md`).
  7. Rendimiento y memoria: 40 actores animados en el mapa 10000 a 60 fps en la app (criterio relativo
     del sprint 12: al menos el 95 % de la app vacía) y `memory()` de las dos bibliotecas en el informe.
- **Checks nombrados:** `ActorView: mirror on dirs 3 4 7 unless noFlip`, `ActorView: zone part uses mask and tint`,
  `ActorView: null color keeps original texture`, `ActorView: hat hides head frame`,
  `ActorView: pet slot fixed on mirrored dirs`, `ActorView: mount back rider front order`,
  `ActorView: releases its owner on destroy`, `ActorLayer: zIndex from depth slots`,
  `ActorLayer: follower click targets parent`, `ActorLayer: missing gfx draws placeholder`,
  `PartsClip: sub keeps playhead across parent frames` (tests sobre el árbol de contenedores, sin
  renderizar si el entorno no tiene WebGL).
- **Test primero:** no.

### T7: e2e de actores contra Demonis (DEVIN, cableado comprobable por comando)

- **Lectura:** `tools/bot/README.md` (sprint 04); este sprint, "Envoltura"; `docs/TESTING.md`;
  `tools/bot/e2e/sprint11-map.e2e.ts` (patrón); `docs/CONTRACTS.md` C9.
- **Pasos:**
  1. `tools/bot/e2e/sprint13-actors.e2e.ts` con `dctest1` (admin): `BATP 7411 311`; esperar `map.loaded`
     (`GDK`); comprobar que `actors` contiene al propio personaje en la celda 311 con su `classId` y
     que ningún `actor.list` dio `malformed`.
  2. Con `dctest2` conectada en paralelo, `dctest1` lanza `BATP 7411 296 <personaje de dctest2>` (el
     tercer argumento teletransporta a otro personaje, `CommandAdmin.java:440-500`); `dctest1` recibe
     `actor.list` con su alta y, tras `BATP 10000 400 <personaje de dctest2>`, su `remove`.
  3. Recorrer `BATP` a los mapas 10000, 6, 4 y 8954 con `dctest1` y contar actores por `kind`; el
     informe lista el recuento (prueba de que PNJ y grupos reales parsean).
  4. Guardar las líneas `in` de `dctest1` (formato C9, anonimizadas) en `fixtures/golden/actor/enter.jsonl`
     (entrada en 7411 hasta el primer `GM` completo) y `actor/change.jsonl` (un cambio de mapa con `GM`),
     y comprobar con el test golden de `protocol` que no dan `malformed` (check que antes era de T2).
  5. `resetCharacter()` de las dos cuentas.
- **Checks nombrados:** e2e `sprint13: own actor present after GDK`, `sprint13: other hero added and removed`,
  `sprint13: no malformed GM on 5 maps`; golden `actor/enter.jsonl` sin `malformed`.
- **Test primero:** no.

### T8: réplica y comparación visual con el Flash (OPUS, criterio de aceptación visual de actores)

- **Lectura:** `docs/visual-capture.md` (sprint 12); este sprint, "Lo que el cliente Flash hace";
  `tools/world-review/compare.ts` (patrón del sprint 12, pregunta 12-27).
- **Pasos:**
  1. Ampliar `docs/visual-capture.md` con la sección "Actores": en el mapa 10000, celda 400 (caminable), capturar
     (cliente sin escalar, `animate` equivalente: personaje quieto tras 3 s) a `Dcuno` en las 8
     direcciones (comando de emote o clic en celdas vecinas), con sombrero y arma equipados, montado
     (si la cuenta de test tiene montura; si no, anotarlo), un PNJ de Astrub (mapa 7411) y un grupo de
     monstruos, y un nombre al pasar el ratón sobre un actor de la fila superior (capa `overlay` con o
     sin máscara, pregunta 12-12). Recorte de 200×200 centrado en la celda, normalizado a 400×400 con
     ImageMagick.
  2. `fixtures/scenarios/actors-showcase.jsonl`: `GDM` completo del 10000 y `GM` con los mismos actores
     (líneas de los goldens de T7).
  3. `apps/desktop/e2e/visual/actors.spec.ts` (o `tools/world-review compare` con capturas de actores,
     como el sprint 12): modo réplica, `animate: false`, recorte igual y `pixelmatch` con
     `threshold 0.15`; criterio inicial: como mucho 6 % de píxeles distintos por captura; diferencias
     mayores revisadas a mano y listadas en `fixtures/visual/known-diffs.json`.
  4. Captura de estados del render: actor sin assets (marcador), etiqueta de grupo con título y
     estrellas, `showAllNames` activo.
- **Checks nombrados:** `pnpm test:ui -- visual/actors` (o `compare`) con las capturas bajo umbral o
  listadas; capturas `actors-placeholder.png`, `actors-group-label.png`, `actors-all-names.png` aprobadas.
- **Test primero:** no.

### T9: objetos animados de mapa compuestos por piezas en el pipeline (OPUS, sublíneas del sprint 08 sobre objetos)

**Estado: HECHA** (12-oct-2026, informe `sprints/reports/sprint-13.md`, sección T9). 17 de los 18 en
`tiles/composed/index.json` (el 85 se queda horneado: pregunta 26); formato en `packages/world/README.md`
§15.14. Además de los ficheros listados tocó `src/sprites/{file,compose-svg,flatten,reach,stage}.ts`,
`src/verify/sanity.ts` y el README de sprites (preguntas 27 a 29).

- **Por qué en este sprint:** pregunta 11. El objeto 242 (`anim_child`, 969 frames = 3 x 17 x 19) sube
  1.350 MiB de texturas a la GPU él solo; los 18 objetos animados de más de 16 MiB suman 2.316 MiB de
  los 2.701 de todos los animados (medido en T1 sobre `assets-out/tiles`). Componerlos por piezas usa
  el mismo modelo de sublíneas que los sprites (`PartsClip`), con cabeza lectora por hijo.
- **Lectura:** `packages/world/README.md` §15.14; `tools/pipeline/src/sprites/README.md` §1-4 y §12;
  `tools/pipeline/src/spells/object-programs.ts` (patrón: un export de `o<n>.swf` a su carpeta);
  `tools/pipeline/src/shapes/tiles.ts` (clases y `TILE_PACK`); informe del sprint 12, «Revisión final».
- **Ficheros:** solo `tools/pipeline/` (`src/shapes/tiles-composed.ts` nuevo, registro en `src/cli.ts`,
  `SpriteKind` `"object"` en `src/sprites/types.ts` y en `schemas/sprite-meta.schema.json`, tests en
  `test/rc/tiles-composed.rc.test.ts`, firmas en `sprites/known-issues.json`). Nada de `packages/`.
- **Pasos:**
  1. Candidatos (`COMPOSE_MIN_BYTES = 16 MiB`): entradas de capa objeto de `tiles.json` con `kind`
     `anim_loop` (con o sin `child`) cuyas texturas suman más de 16 MiB (`w * h * 4` de sus frames).
     Hoy: 242, 244, 85, 591, 1542, 325, 2319, 245, 1943, 4810, 1937 a 1942, 1944 y 1963.
  2. Para cada uno, el export del objeto en su `o<n>.swf` como animación `_root` del sprint 08 (aplanado,
     anotaciones, piezas, `res`, subs): `SpriteMeta` schema 2 con `kind "object"`, `gfxId = id`,
     `dirs {}`; atlas de piezas con el empaquetado por defecto. Salida
     `tiles/composed/<id>/{meta.json.gz, atlas-<n>.{webp,json}}`.
  3. Paridad: recomponer (`compose-svg`) los frames 0, el central y el último del horneado del sprint 07
     (`frames` de `tiles.json`; el frame `n` del horneado es el tick `n` de la reproducción compuesta) y
     comparar con `pixelmatch` 0,2: como mucho 1 % o firmado con motivo en `known-issues.json`. Solo los
     que pasan entran en `tiles/composed/index.json` = `{ "objects": [<id>, ...] }` (orden creciente).
  4. Etapa `pnpm pipeline tiles-composed`, determinista, con resumen (bytes de atlas compuesto frente a
     horneado por objeto) y entrada en el presupuesto del sprint 10 si cambia una categoría.
- **Checks nombrados:** `tiles-composed: 242 atlas under 5 % of its baked frames`,
  `tiles-composed: recomposition matches baked frames`, `tiles-composed: index lists only passing objects`.
- **Test primero:** no.

### T10: objetos compuestos en el renderer del mapa (OPUS, después de T6 y T9)

- **Lectura:** `packages/world/README.md` §5, §7, §8 («Memoria de vídeo»), §12 y §15.14;
  `packages/world/src/map/MapRenderer.ts`; `packages/assets-runtime/src/tiles.ts`; `PartsClip` (T6).
- **Pasos:**
  1. `TileLibrary.ready()` lee `tiles/composed/index.json` si existe (404 = ninguno) y marca
     `TileInfo.composed = true`; `load` no sube las páginas de los frames de un id compuesto.
  2. `MapRenderer` y `preloadMap`: con `options.sprites`, un objeto `composed` se dibuja con un `PartsClip`
     de `_root` (`kind "object"`, dueño = el de la escena, `t` desde `mount`, `animate: false` en el
     frame 0); sin `sprites`, como antes. Área de clic, `zIndex`, espejo, hover y `GDF` sin cambios.
  3. Repetir `world-perf: map 10000 with 15 animated objects` (sprint 12) y anotar la memoria de vídeo.
- **Formato que recibe (T9):** 17 ids en el índice; `_root` con la raíz de 1 frame salvo 1943 (20) y 4810
  (250); máscaras `clip` en 242, 591, 1542 y 2319 (83 en el 2319); sin eventos, zonas ni huecos; `special` en
  1937 a 1963 (se reproduce la pista, pregunta 6). Con `GDF` en capa 2, un `anim_loop` sin hijo (1943, 4810)
  para la raíz en `min(frame, frames) - 1` y deja seguir sus subs; un `anim_child` no cambia. Memoria prevista
  (páginas RGBA del atlas compuesto): 242 6,1 MiB, 244 7,7, 591 0,3, 1542 14,1, 2319 41,0; los 17, 188 MiB
  frente a 2.372 MiB de páginas horneadas.
- **Checks nombrados:** `tiles: composed index marks TileInfo`,
  `MapRenderer: composed object uses PartsClip and skips baked pages`; `world-perf` con el 242 por debajo
  de 64 MiB de vídeo y el total del caso de 15 animados por debajo de 600 MB (antes 1.977 a 2.242 MB);
  `tools/world-review compare` de los 5 mapas del sprint 12 sin cambios (no usan objetos compuestos).
- **Test primero:** no.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| `parses GM player out of fight`, `parses GM monster group members`, `parses GM fighter player team at 24` | `packages/protocol/test/packets/actor.test.ts` | Formatos `GM` |
| golden `actor/enter.jsonl` | `packages/protocol/test/golden` | Ráfaga real sin `malformed` (T7) |
| `actors: GM entries applied last to first`, `look: mount from rides with chameleon fallback` | `packages/game-core/test/actors/*.test.ts` | Estado y apariencia |
| `followers: aroundCell cases map 10000`, `animPlayer: emits sound and end in order` | `packages/world/test/actors/*.test.ts` | Lógica pura |
| `sprites: missing gfx resolves null once`, `sprites: loadAnims uploads only the pages of those anims` | `packages/assets-runtime/test/sprites.test.ts` | Carga y memoria |
| `ActorView: zone part uses mask and tint`, `ActorView: mount back rider front order` | `packages/world/test/ActorView.test.ts` | Escena |
| `tiles-composed: recomposition matches baked frames` | `tools/pipeline/test/rc/tiles-composed.rc.test.ts` | Objetos compuestos |
| `MapRenderer: composed object uses PartsClip and skips baked pages` | `packages/world/test/MapRenderer.test.ts` | Objetos compuestos en el mapa |
| `sprint13: own actor present after GDK` | `tools/bot/e2e/sprint13-actors.e2e.ts` | Servidor real |
| `visual/actors` | `apps/desktop/e2e/visual/actors.spec.ts` (o `tools/world-review`) | Paridad visual |

## Criterios de aceptación

```bash
pnpm check                                                     # verde
pnpm vitest run packages/protocol/test/packets/actor.test.ts packages/game-core/test/actors packages/world/test packages/assets-runtime
pnpm pipeline tiles-composed && pnpm test:pipeline -- tiles-composed
pnpm test:e2e -- sprint13                                      # 3 passed
pnpm test:ui -- visual/actors                                  # bajo umbral o en known-diffs.json con motivo
pnpm test:ui -- world-perf                                     # memoria de vídeo del caso de 15 animados (T10)
pnpm dev -- --replay fixtures/scenarios/actors-showcase.jsonl  # actores teñidos, con accesorios y nombre al pasar el ratón
```

## Fuera de alcance

- Animar el movimiento, `GA`, `GKK`, velocidades y seguidores en marcha (sprint 14).
- Menú contextual sobre actores (sprint 16); diálogo con PNJ (sprint 22).
- Círculos de equipo, barras de vida y números sobre luchadores (sprint 18); estados de pelea (sprint 17).
- Auras de nivel 100/200, emotes, burbujas de chat y modo fantasma (sprint 23; anotado en `docs/backlog.md`).
- Títulos de Frigost en la etiqueta del jugador (sprint 23, `docs/backlog.md`).
- Personaje llevado por un Pandawa (`_C`, `registerCarried`): sprint 18.
- Modo Criaturas de Demonis (sprint 18) y sonido de los eventos `sound` (sprint 30: aquí solo se emiten).
- Alineación de la subárea para el color del nombre de los PNJ (sprint 24, conquista).
- Clips con lógica procedural (`special: true` del sprint 08, 288 ficheros): se reproduce su pista
  publicada (eventos con `cond`) sin ejecutar su código (pregunta 6: al backlog, sprint 32).
- Halos de las variantes de clase 9224-9263 (pregunta 5: al backlog, sprint 28).
- Reempaquetar los atlas de sprites por animación (pregunta 10: al backlog, sprint 19).

## Trampas conocidas

- **Orden inverso de `GM`:** el Flash procesa del último al primero; procesar hacia delante cambia el
  resultado de `GM|-5|+5;...` (desaparece el actor recién creado).
- **Campo 18 con `-1` delante:** `-10` no es "speed -10", es muerto con speed 0. Mirar el campo 20. Y no
  son bits de restricción aunque el AS2 lo llame `restrictions`.
- **Tinte con `tint` sobre la textura original** oscurece en lugar de pintar plano: el tinte solo va
  sobre la máscara blanca; con color `null`, textura original sin tinte.
- **Color del jinete camaleón:** el Flash usa los colores del *personaje local* cuando falta uno
  (bug, `GameIn.as:487-498`); aquí se usan los del propio actor.
- **Escala del campo 6 frente a espejo:** la escala del servidor va en el contenedor gráfico y el
  espejo en el exterior; multiplicarlos en el mismo contenedor rompe los huecos con `fix`.
- **Accesorio inexistente en el lang o en los atlas:** hueco vacío, nunca excepción; muchos PNJ
  traen ids antiguos (el 1530 del PNJ 192 no está en el lang `es`).
- **Monstruos con accesorios `0,1C3C,1C40,0`:** solo 4 posiciones; el hueco 4 queda `null`.
- **Nada de `Math.random`:** posiciones y direcciones de miembros del grupo deterministas, o
  parpadean al cambiar de héroe; las condiciones `random` de las líneas de tiempo, con semilla.
- **El propio personaje también llega por `GM`:** no se crea un actor aparte para el jugador local.
- **`meta.json.gz`, no `meta.json`:** desde la revisión T8 del sprint 08 los sprites se publican
  comprimidos y con la pista por índices; leer `track[f]` como lista de colocaciones da basura.
- **Suma de alfa sobre la textura:** sumar `addA` a toda la textura pinta el rectángulo transparente
  de la pieza (`1157.swf` en sprites, `604` en hechizos). Se pliega en el multiplicador.
- **`cx` con suma sobre piezas con capas semitransparentes** (`1302.swf`, la cola sale beige en vez
  de gris): la suma se aplica a la textura compuesta y no forma a forma. Limitación conocida del
  sprint 08 (backlog), no un fallo del runtime.
- **Piezas con `res`** vienen rasterizadas a `2 * res`: sin escalar por `1 / res` salen grandes.
- **Sin `staticR`/`staticL` de reserva:** si no existe `<anim><suf>` ni `static<suf>`, la capa no dibuja
  nada (el Flash tampoco).
- **Textos del lang con `%1`, no `#1`:** `MOUNT_PARK_OVERHEAD` = `"Monture de %3\n%1\nNiveau %2"`.
- **Páginas de sprites de 4.096 con texturas de muchas animaciones:** subir el atlas entero de un jefe
  (`33286`: 704 MiB) por su `static` (0,4 MiB) llena la GPU; `loadAnims` sube solo las páginas de las
  animaciones pedidas.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | ¿El sprint 08 publica máscaras de zona, huecos, la pieza `chevauchor` y los jinetes? | Resuelta | Sí: `tools/pipeline/schemas/sprite-meta.schema.json` del sprint 08 incluye `mask`, `zone`, `zoneSource`, huecos con `accessorySlot/side/hide/fix`, `chevauchor`, `carried`, `riders/<gfx>/` y `creatures/<gfx>/`. Confirmado en T1 contra `tools/pipeline/src/sprites/types.ts` y el informe del sprint 08: no falta nada de la lista mínima (T6 no queda bloqueada) |
| 2 | ¿Nombres siempre visibles como opción del usuario? | Bajo | Solo al pasar el ratón (como el Flash); `showAllNames` desactivado por defecto |
| 3 | ¿Se muestran todos los monstruos del grupo por defecto? | Bajo | No; opción `viewAllMonstersInGroup` desactivada, igual que el Flash |
| 4 | Duplicados de símbolo de accesorio en `a1..a8` con contenido distinto (A §2.2) | Bajo | Lo que decida el sprint 08; aquí se usa lo que publique |
| 5 | Halos perdidos: 96 ficheros, casi todas las variantes de clase 9224-9263, llevan un filtro (resplandor) en la colocación del sprite dentro del envoltorio del export y el modo piezas no lo representa (aviso `filterIgnored`; `9259.swf`, 19 % de diferencia en la revisión T8 del sprint 08) | Bajo | No en este sprint: se dibujan sin halo. Representarlo exige que `parseSwf` lea la `FILTERLIST`, una ampliación de C6 (`anims[n].rootFilters`) y un filtro de resplandor en Pixi (`pixi-filters`, dependencia nueva); las variantes 9224-9263 son de las clases modernas de Demonis, así que va a `docs/backlog.md` con el sprint 28. Decisión provisional del orquestador (T1, 12-oct-2026) |
| 6 | Sprites `special` (288): ¿se publican y ejecutan sus programas? | Bajo | No en este sprint: se reproduce su pista con los eventos `cond` (semilla fija) sin ejecutar código. Medido en T1: motivos `clipAction` 245, `script` 77, `opaqueCondition` 44, `computedGoto` 5, `zoneVariable` 1; las clases (`12` a `112`, `60`, `61`, `9234`, `9235`, `9258`, `9259`) solo tienen condiciones opacas en `emote18*` y `spGo0*`, fuera de las animaciones de este sprint. Recorte por `onClipEvent` y comprobación de piezas, al backlog con el sprint 32 (paridad), o antes si T8 o un sprint de UI encuentra una diferencia visible. Decisión provisional del orquestador (T1, 12-oct-2026) |
| 7 | ¿Cómo se pinta la suma de alfa de `cx` sobre una pieza? | Bajo | Plegada en el multiplicador, `a' = a * (mulA + addA / 255)`, tras concatenar las `cx` anidadas; misma regla que el sprint 18 (sprint 08 revisión T8 y sprint 09 pregunta 25). Exacta con rellenos opacos, aproximada con semitransparentes |
| 8 | ¿Se expande `meta.json.gz` al cargar o se resuelven índices al dibujar? | Bajo | Resolver al dibujar (las poses ya son las listas de pintado; menos memoria), como recomienda el README de sprites §12; T6 puede cachear la pose del frame anterior. `mats` pasa a `Float32Array` en el adaptador. Opción provisional del orquestador (docs-sync-2), confirmada en T1 |
| 9 | El sprint pide 08 y 12 en `HECHO` y el 12 está `PARCIAL` | Bajo | Se empieza: al 12 solo le falta T8 (capturas del Flash del usuario) y su pregunta 26 ya dice que los sprints 13 y 14 pueden empezar porque no dependen de la paridad visual de los mapas. Decisión provisional del orquestador (T1, 12-oct-2026) |
| 10 | Memoria de vídeo de los sprites (biblioteca, presupuesto y retención) | Resuelta (orquestador, T1, 12-oct-2026; el usuario delegó las decisiones). Impacto alto: sprints 14, 18 y 19 | `SpriteLibrary` como `TileLibrary`: dueños (cada `ActorView`), caché LRU de 128 MiB para lo no retenido, metas en LRU de 64, y granularidad de página **por animación** (`loadAnims` solo sube las páginas con texturas de las animaciones pedidas). Medido: un sprite normal ocupa de 1 a 4 MiB (una página; mediana 1,3, percentil 90 14,8), pero 59 pasan de 64 MiB y el `static` de `33286` sube 3 páginas (192 MiB) para 0,4 MiB de texturas. Reempaquetar los atlas de sprites por animación (2.048, una abierta) va al backlog con el sprint 19, que mide 8 héroes. Decisión provisional del orquestador (T1) |
| 11 | Animaciones de objetos horneadas como producto de los bucles de sus hijos (objeto 242: 969 frames, 1.350 MiB) | Resuelta (orquestador, T1, 12-oct-2026; el usuario delegó las decisiones). Impacto alto: sprints 19 y 31 | Se componen por partes en este sprint: T9 publica en `tiles/composed/<id>/` los 18 objetos animados de más de 16 MiB (2.316 de los 2.701 MiB de todos los animados) como `SpriteMeta` de `kind "object"` con su animación `_root`, con prueba de paridad contra el horneado; T10 los dibuja con el `PartsClip` de T6. Hornear a escala 1 (la alternativa provisional del backlog) dejaba el 242 en 338 MiB y perdía nitidez. Decisión provisional del orquestador (T1) |
| 12 | Remuestreo de piezas muy reducidas (`1058` 0,758 de SSIM en el 9.2 del sprint 10; subir `res` empeora) | Resuelta (T6, 12-oct-2026: sin mipmaps, medido) | T6 compara `1058` con mipmaps en las páginas de sprites (`DEFAULT_SPRITE_MIPMAPS`, +1/3 de memoria) y fija la constante con la medida; si no mejora o sangran los bordes de las piezas vecinas del atlas, se queda en `false` y va al backlog (rasterizar a la escala de uso). Decisión provisional del orquestador (T1). **Medido en T6** (SSIM contra FFDec del `staticR`, `PartsClip` en WebGL): `1058` a escala 2 0,777 sin mipmaps y 0,746 con ellos, a escala 1 0,813 y 0,819; `1003` 0,909 y 0,874 a escala 2, 0,911 y 0,919 a escala 1. La app dibuja a escala 1,7 o más: `DEFAULT_SPRITE_MIPMAPS = false`. El runtime iguala la recomposición del pipeline (0,776): lo pendiente es rasterizar las piezas a la escala de uso (`docs/backlog.md`) |
| 13 | El campo 18 del jugador: el AS2 lo lee como `restrictions` y Demonis manda `Player.getSpeed()` | Bajo | Se llama `speed` en `PlayerActorWire` (0, o -40 en fantasma, con `-1` delante si está muerto); ningún sprint lo interpreta como bits de restricción. El borrador de T2 decía `restrictions 0`. Decisión provisional del orquestador (T1) |
| 14 | Cadena de reserva del símbolo de animación | Bajo | `<anim><suf>` y después `static<suf>`; si no existe, la capa no dibuja nada. El código del Flash calcula `staticR`/`staticL` pero no los usa (`Sprite.as:575-580`); el borrador de T4 añadía ese tercer paso. Decisión provisional del orquestador (T1) |
| 15 | Contador de `addedSeq` por sesión | Bajo | Sin campo nuevo en `SessionState`: `addedSeq = 1 +` el mayor de los actores presentes (0 si no hay); solo importa el orden relativo dentro de una celda. Decisión provisional del orquestador (T1) |
| 16 | Marcadores de los textos del lang | Bajo | `%1`, `%2`... (`DofusTranslator.getText`; `MOUNT_PARK_OVERHEAD` real), no `#1` como decía el borrador de T3. Corrección de T1 |
| 17 | No hay goldens en `fixtures/golden/` (sprint 01 `PARCIAL`) para el check de T2 | Bajo | T2 prueba con las líneas del sprint (reales de la BD y del Java, y SINTÉTICO marcado); el golden `actor/enter.jsonl` y su check pasan a T7, que los graba con el bot contra Demonis. Decisión provisional del orquestador (T1) |
| 18 | Registro de `GM` y `eD` antes de tener parsers | Bajo | T1 registra `ACTOR_ENTRIES` con parsers que lanzan `pendiente de T2`: hasta T2, `GM` sale `malformed` en lugar de `unknown`. Los tests de `protocol` que usaban `GM` como prefijo sin registrar pasan a `zZ`. Así T2 no toca `registry.ts` ni `index.ts`. Decisión provisional del orquestador (T1) |
| 19 | Elementos vacíos del campo gfx (`a,,b`) | Bajo | Se descartan al parsear y `childIndex` se cuenta sobre la lista compacta; el Flash los salta pero no avanza su índice (`GameIn.as:574-600`). Demonis no los envía. Decisión provisional del orquestador (T1) |
| 20 | Color del nombre de los PNJ (alineación de la subárea) | Bajo | `0xFFFF99` hasta que el sprint 24 guarde la alineación de las subáreas (llega por conquista, no está en el lang). Decisión provisional del orquestador (T1) |
| 21 | Cómo se publican los eventos de animación | Bajo | `WorldView.onActorAnimEvent(cb)` con `ActorAnimEvent`, en lugar de `on("actorAnimEvent")`: `on` reparte `WorldEvent` y meter otro tipo de evento obligaba a sobrecargas. Decisión provisional del orquestador (T1) |
| 22 | `WorldModel.actors` obligatorio | Bajo | Sí: cambia los literales de `WorldModel` en `WorldHost`, `tools/world-review` y `WorldViewMemory.test.ts` (hecho en T1); `selectWorldModel(state, lang?)` da `actors` vacío sin lang. Decisión provisional del orquestador (T1) |
| 23 | La app no carga el lang (`EMPTY_LANG`) | Bajo | T6 carga en el renderer las familias `items`, `npc`, `monsters`, `rides`, `names` y `lang` del idioma de la cuenta y las pasa a `createSession` y a `createActorLang`. Decisión provisional del orquestador (T1) |
| 24 | Título de Frigost del jugador en su etiqueta | Bajo | No en este sprint (el campo se parsea: `titleId`, `titleParam`); va al backlog con el sprint 23. Decisión provisional del orquestador (T1) |
| 25 | Color de alineación de Brakmar en los nombres | Bajo | `0xFF6666` (`NPC_ALIGNMENT_COLOR[2] = 16737894`, `Constants.as:195`), no `0xFF9966`. Corrección de T1 |
| 26 | Objetos compuestos que pesan más en piezas que horneados (el 85: formas morph con un ratio por frame, 240 MiB de páginas frente a 164 de texturas) | Bajo | Solo entran en el índice los que, además de pasar la paridad, pesan menos en piezas que sus texturas horneadas; el 85 se queda horneado y su carpeta no se publica (backlog: cuantizar ratios). Decisión provisional del orquestador (T9, 12-oct-2026) |
| 27 | Modo de mezcla basura en `PlaceObject3` con filtros (`swf/parse.ts` no salta la `FILTERLIST`; 191 y 134 en el 242, que el esquema rechaza) | Bajo | `flatten.ts` descarta los valores fuera de 2..14 (reservados en el formato); arreglar el parser invalida todas las cachés de formas y va al backlog con el sprint 31. Los resplandores del 242 se pintan sin desenfoque ni *hardlight* (paridad 0,09 %). Decisión provisional del orquestador (T9, 12-oct-2026) |
| 28 | Máscaras con relleno semitransparente y trazos (1542: relleno al 4 %) | Bajo | Las piezas que solo son máscara de un objeto compuesto se publican con sus rellenos opacos y sin trazos, como enmascara Flash (comprobado con FFDec); el runtime las usa como máscara de alfa. En sprites queda al backlog con la próxima pasada de `sprites`. Decisión provisional del orquestador (T9, 12-oct-2026) |
| 29 | Modelo de reproducción de la paridad | Bajo | El tick `n` se simula con `simulate` de `sprites/playback.ts` (la semántica del runtime) sobre la meta publicada, y `compose-svg` gana el modelo `tick` (frame de cada sub por su clave); su región de filtros y máscaras pasa a ser el lienzo con margen (con 3.000 px resvg dejaba sin pintar contenido filtrado dentro de una máscara). Firmas de objetos en `sprites/known-issues.json` como `object/<id>` (ninguna hace falta hoy). Decisión provisional del orquestador (T9, 12-oct-2026) |
| 30 | Suma RGB de las `cx` de las piezas: el README pedía un `ColorMatrixFilter` por pieza con suma | Bajo | Lote propio de Pixi (`CxBatcher`): un atributo por vértice con la suma, sumada en el fragmento sobre el color premultiplicado con el recorte de Flash; todas las piezas y accesorios de actores son `CxSprite` (un actor = un lote). Medido en T6: 2,25 millones de 21,7 colocaciones (1.066 de 1.260 sprites) llevan suma RGB; un filtro por pieza es una pasada a textura cada una. Depende de `_gpuData` de Pixi 8.21 (fijada; anotado en `docs/backlog.md`). Decisión provisional del orquestador (T6, 12-oct-2026) |
| 31 | Monturas cuyo `static*_Front` sale vacío y sin el anclaje del jinete (`7002` a `7009`; el `staticR` sin capa sí lo lleva) | Bajo | Reserva en runtime: si ni `_Front` ni `_Back` tienen anclaje en el tick, se usa el del símbolo sin capa en el frame de `_Back` (`anchorAt`). Arreglo de fondo en el pipeline del sprint 08 (`docs/backlog.md`). Decisión provisional del orquestador (T6, 12-oct-2026) |
| 32 | Base de la etiqueta de un actor montado (el README usaba `_Front`, vacío en `static`) | Bajo | `yMin` menor de `_Back`, `_Front` (sin capas vacías) y la cabeza del jinete en su anclaje; README §15.9 corregido. Las alturas finas las revisa T8 con el Flash. Decisión provisional del orquestador (T6, 12-oct-2026) |
| 33 | Eventos de las subs (`sound`, `end`, `anim`) | Bajo | `PartsClip` entrega los de la raíz y los de sus subs; un `anim` de una sub cambia la animación de la capa (como `GAC.applyAnim` desde un clip anidado). Revisar el `end` de los golpes con el sprint 18 (`docs/backlog.md`). Decisión provisional del orquestador (T6, 12-oct-2026) |
| 34 | Lang en la app: cuándo y qué familias | Bajo | El renderer carga `items`, `npc`, `monsters`, `rides`, `names` y `lang` de `lang/es/` antes de abrir la sesión de réplica (unos 3,6 MB); una familia que falla se omite con aviso. El idioma de la cuenta llega con el login del sprint 15. Decisión provisional del orquestador (T6, 12-oct-2026; aplica la 23) |
| 35 | Réplica con un actor de cada tipo para la app y el arnés | Bajo | T6 crea `fixtures/scenarios/actors-showcase.jsonl` (el `map-7411.jsonl` más un `GM` SINTÉTICO con jugador con gremio y accesorios, jinete, PNJ 192, grupo con estrellas, mercante, montura de cercado, recaudador y prisma, formatos del sprint). T8 lo sustituye por líneas de los goldens de T7. Decisión provisional del orquestador (T6, 12-oct-2026) |
| 36 | Hover de un actor sobre un objeto interactivo | Bajo | El actor gana también en el hover: cursor `pointer`, sin resaltado del objeto de debajo, `actorHover` al cambiar (README §15.10). Decisión provisional del orquestador (T6, 12-oct-2026) |
