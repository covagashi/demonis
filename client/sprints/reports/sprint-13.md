PARCIAL

# Sprint 13: actores (T1 a T6 y T9 hechas)

Estado: **PARCIAL**. Hechas T1 a T6 (contrato, parsers, estado, lógica pura, biblioteca de sprites y render de actores). Hecha también T9 (objetos de mapa compuestos por piezas). Hecha T7 el 17-oct-2026 (e2e contra el Docker). Pendientes T8 (comparación con el Flash) y las medidas de T10 (código y tests hechos). Los informes sueltos de T2 a T5 están fundidos aquí (secciones T2 a T5). El sprint 12 está `PARCIAL`
solo por su T8 (capturas del Flash); su pregunta 26 deja empezar el 13 (pregunta 9 de este sprint).

| Tarea | Ejecutor | Rama y commit | Estado |
|---|---|---|---|
| T1 contrato de actores | `s13_t1` (Opus 5.5) | `main`, `sprint-13: T1 contrato de actores` (WIP `996cbd2`) | HECHO |
| T2 parsers `GM` y `eD` | `s13_t2` (Sonnet 5.5) | `s13-t2`, `fcfe52f` (fusionada en `carril-a`) | HECHO |
| T3 estado, apariencia y etiquetas | `s13_t3` (Sonnet 5.5) | `s13-t3`, `77890cb` (fusionada) | HECHO |
| T4 lógica pura del mundo | `s13_t4` (Sonnet 5.5) | `s13-t4`, `7bf5bf7` (fusionada) | HECHO |
| T5 biblioteca de sprites | `s13_t5` (Sonnet 5.5) | `s13-t5`, `6ee2dbf` (fusionada) | HECHO |
| T6 render de actores | `s13_t6` (Opus 5.5) | `carril-a`, `sprint-13: T6 render de actores` | HECHO |
| T7 e2e y goldens | orquestador (Opus 5.5) | `main`, `client: sprint-13: T7 e2e de actores` | HECHO (salvo el añadido de T6 con `test:ui`, ver T7) |
| T8 comparación visual | OPUS | | pendiente |
| T9 objetos compuestos (pipeline) | `s13_t9` (Opus 5.5) | `main`, `sprint-13: T9 objetos animados por piezas` (WIP `57437ef`, `35f5231`) | HECHO |
| T10 objetos compuestos (renderer) | OPUS (orquestador) | `claude/inspiring-cerf-yu6rll`, `sprint-13: T10 objetos compuestos en el renderer del mapa` | PARCIAL: código y tests hechos; faltan `world-perf` y `world-review compare` (assets y GPU) |

## T1: qué fija el contrato

Fuente de verdad: los tipos en código y `packages/world/README.md` §15 «Actores» (nueva, 14
subsecciones). Resumen en `docs/CONTRACTS.md` («Ampliaciones (sprint 13)» en C3, C4, C6 y C7, y 4 filas
en el registro).

1. **Protocolo (C3).** `packages/protocol/src/packets/actor.ts`: `ActorWire`, unión de 13 tipos
   (`player`, `npc`, `monsterGroup`, `monster`, `creature`, `merchant`, `collector`, `parkMount`,
   `prism`, `mutant`, `fighterPlayer`, `fighterMonster`, `fighterCollector`) con todos sus campos ya
   tipados (`Hex`, `GfxField`, `AccessoriesWire` de 5 huecos, `AlignmentWire`, `GuildWire`,
   `MountWire`), `GmEntry`, kinds `actor.list` y `actor.direction`. `ACTOR_ENTRIES` (prefijos `GM` y
   `eD`, fuentes Java) ya está en `PACKET_TABLE` con parsers que lanzan `pendiente de T2`.
2. **Núcleo (C4).** `packages/game-core/src/actors/types.ts`: `Actor`, `ActorLook`,
   `ResolvedAccessory`, `MountLook`, `FollowerLook` (con `role`), `ActorLabel`, `ActorLang` (adaptador
   del lang), colores de etiqueta del Flash. Firmas de T3 en `actors/{reducer,look,label,lang}.ts` y
   `selectors/world.ts`; `reduce.ts` ya enruta `actor.list`, `actor.direction` y el `map.data` que
   cambia de mapa (`clearActorsOnNewMap`, hecho).
3. **Assets (C6).** `packages/assets-runtime/src/spriteTypes.ts`: vista de runtime de `SpriteMeta`
   schema 2 sin expandir (`mats` en `Float32Array`, `places`/`poses` tal cual, `animKeys`), eventos con
   `cond`, `PlayableTimeline`, `AccessoryMeta`, `SpriteLoader`, `SpriteLibrary` con dueños y páginas
   por animación; firmas de T5 en `sprites.ts` y `adapters/sprint08.ts` (`spriteFolder` hecho);
   `TileInfo.composed`.
4. **Mundo (C7).** `WorldActorModel` y `WorldModel.actors` (en `game-core/src/world/types.ts`),
   diferencias `actor.added/removed/changed`, `WorldViewOptions.sprites`/`showAllNames`/
   `viewAllMonstersInGroup`, `WorldView.setActorOptions` y `onActorAnimEvent`, `ActorAnimEvent`. Firmas
   de T4 en `packages/world/src/actors/{direction,animPlayer,followers,depth}.ts` con sus constantes.
5. **Render (README §15).** Árbol de un actor (exterior con espejo, `gfx` con la escala del servidor;
   cuerpo, o `_Back` 10, jinete 20 y `_Front` 30 montado), cadena de símbolos, reproducción a 60 fps
   (eventos, `goto`, `anim` con `switchTo`, bucle forzado, condiciones con semilla), piezas con `res`,
   `cx` concatenadas y alfa plegada, zonas, huecos (`fix`, `hide`, `side + frame`), máscaras, jinete,
   biblioteca y memoria, seguidores y grupos, profundidad, etiquetas, interacción, marcador, eventos,
   destrucción y objetos compuestos.

Confrontación con el sprint 08 (paso 2): el schema 2 publica todo lo de la lista mínima (máscaras de
zona, `zoneSource`, huecos con `accessorySlot`/`side`/`hide`/`fix`, anclaje `c<id>`, `k<id>`, eventos con
`cond`, `riders/`, `creatures/`, `auras/`). T6 no queda bloqueada (pregunta 1, confirmada).

## Qué se hizo

| Fichero | Contenido |
|---|---|
| `packages/protocol/src/packets/actor.ts` | Tipos, reglas de parseo en la cabecera, firmas de T2, `ACTOR_ENTRIES` (nuevo) |
| `packages/protocol/src/registry.ts`, `index.ts` | `ActorPacket` en `ServerPacket`, `ACTOR_ENTRIES` en `PACKET_TABLE`, exportación de los tipos |
| `packages/protocol/test/golden/{coverage,harness}.test.ts` | Usaban `GM` como prefijo sin registrar: ahora `zZ` |
| `packages/game-core/src/actors/{types,reducer,look,label,lang}.ts` | Tipos (T1), `clearActorsOnNewMap` (T1) y firmas de T3 (nuevos) |
| `packages/game-core/src/{reduce,index}.ts`, `state/types.ts` | Enrutado de los kinds nuevos; `Actor` provisional sustituido; exportaciones |
| `packages/game-core/src/world/types.ts`, `selectors/world.ts` | `WorldActorModel`, `WorldModel.actors`, diferencias `actor.*`; `selectWorldModel(state, lang?)` con `actors` vacío y firma de `selectWorldActors` |
| `packages/assets-runtime/src/{spriteTypes,sprites}.ts`, `adapters/sprint08.ts`, `index.ts`, `tileTypes.ts` | Tipos y firmas de T5, constantes, `spriteFolder`, `TileInfo.composed` |
| `packages/world/src/actors/{direction,animPlayer,followers,depth}.ts` | Firmas de T4 y constantes; `zIndexFor` hecho (= `spriteZIndex`) (nuevos) |
| `packages/world/src/{types,WorldView,index}.ts` | Opciones y métodos nuevos; `apply` ignora `actor.*` hasta T6; almacén de opciones y oyentes |
| `packages/world/test/WorldViewMemory.test.ts`, `apps/desktop/src/renderer/world/WorldHost.tsx`, `tools/world-review/src/main.ts` | Literales de `WorldModel` con `actors: new Map()` |
| `packages/world/README.md` | Sección 15 «Actores» |
| `docs/CONTRACTS.md`, `docs/ARCHITECTURE.md`, `docs/backlog.md`, `docs/decisions.md` | Ampliaciones, filas de paquetes, sección «Sprint 13: T1» y anotaciones en las del 08, 09, 10 y 12; decisiones regeneradas |
| `sprints/sprint-13-actores.md` | Ampliaciones cerradas, correcciones del contexto, tareas T2 a T8 concretadas, T9 y T10 nuevas, tests, criterios, trampas y preguntas 5, 6 y 8 a 25 |

## Mediciones que sostienen las decisiones

Sobre `assets-out/` (salida actual del pipeline) con scripts desechables en el directorio temporal:

- **Memoria de los sprites** (bytes RGBA de las páginas): 1.206 sprites, mediana 1,3 MiB (Feca `10`
  3,3; Bouftou `1108` 1,3), percentil 90 14,8, percentil 99 215,7; 59 pasan de 64 MiB y 11 de 256 MiB
  (`33286` 704 MiB en 12 páginas, `33285` 701, `2684` 511). Jinetes 2,2 MiB de mediana; accesorios
  0,04. Por animación: el `static` de `33286` toca 3 de 12 páginas (192 MiB) con 0,4 MiB de texturas;
  `2684` 2 de 9 (124); `33180` 1 de 7 (64); `31407` 6 de 7 (sus piezas de `static` miden hasta 1.910 px).
  De ahí la granularidad por animación de `loadAnims` y el reempaquetado al backlog (sprint 19).
- **Objetos animados de mapa** (texturas de sus frames en `tiles.json`): 94 animados, 2.701 MiB; los
  18 de más de 16 MiB suman 2.316 (242: 969 frames, 1.350 MiB; 244: 205; 85: 164; 591: 109; 1542: 102;
  325: 77; 2319: 59; 245: 48; 1943: 27; 4810: 22; 1937 a 1942, 1944 y 1963: 19 cada uno). Todos de capa
  objeto. Hornear a escala 1 dejaba el 242 en 338 MiB: se componen por piezas (T9 y T10).
- **Sprites `special`** (288): `clipAction` 245, `script` 77, `opaqueCondition` 44, `computedGoto` 5,
  `zoneVariable` 1. Las clases especiales (`12` a `112`, `60`, `61`, `9234`, `9235`, `9258`, `9259`) solo
  llevan condiciones opacas en `emote18*` y `spGo0*`.
- **Lang `es`** (valores para los casos de T3): `I.u[500] = {t:5, g:17}`, 703 `16_9`, 777 `17_10`, 7228
  `16_145`, 7232 `17_111`; 1530 y 2209 no existen; `RI[12]` colores `0xff8c00, 0x1a0000, 0x1b1204`, gfx
  7002; `RI[1]` `0xffebcd, -1, 0xffebcd`; `MOUNT_PARK_OVERHEAD = "Monture de %3\n%1\nNiveau %2"`,
  `LEVEL = "Niveau"`; `NF.f[1] = "Ael"`, `NF.n[1] = "Do'Anister"`.
- **Mapa 10000** (casos de T4): las 8 vecinas de la 400 y las celdas 385 y 370 con `movement 4`; las
  celdas 0, 14 y 15 con `movement 0`; ninguna inactiva.
- **Java y AS2 releídos**: `Player.parseToGM` (campo 18 = `getSpeed()`, `-40` en fantasma, `-1` delante si
  muerto), `Fighter.getGmPacket` y `getPacketsName`, `Mount.getStringColor` y `parseToGM`, `Npc.parse`,
  `Monster.parseGM`, `Collector.parseGM`, `Prism.getGMPrisme`; `GameIn.onMovement` (monstruo en pelea con
  `length > 18`, seguidores), `Sprite.setAnim` (sin `staticR`/`staticL` de reserva), `GlobalSpriteHandler`
  (`applyAnim` con bucle forzado, `applyEnd`, `applyAccessory`), `SpriteDepthFinder` (devuelve 100 si
  la celda está llena), `MonsterGroup` (alineación y orden de nombres), `Constants.as:184-195`
  (`0xFF6666`, no `0xFF9966`), `DofusTranslator.getText` (`%1`), `Game.onMapData` (mismo mapa no limpia).

## Decisiones provisionales del orquestador (el usuario delegó las decisiones)

Anotadas en las preguntas abiertas del sprint 13 y regeneradas en `docs/decisions.md`:

- 5. Halos de las variantes 9224-9263: fuera del sprint; backlog con el sprint 28.
- 6. Programas de los sprites `special`: no se publican; pista con `cond` y semilla; backlog con el 32.
- 8. Índices resueltos al dibujar (confirmada), `mats` en `Float32Array`.
- 9. Se empieza con el 12 en `PARCIAL`.
- 10. **Memoria de vídeo de sprites** (resuelta, impacto alto): `SpriteLibrary` con dueños por
  `ActorView`, LRU de 128 MiB, metas en LRU de 64, páginas por animación; reempaquetado al sprint 19.
- 11. **Animaciones horneadas como producto de bucles** (resuelta, impacto alto): T9 y T10 en este
  sprint para los 18 objetos de más de 16 MiB.
- 12. Mipmaps para piezas reducidas: los mide T6 con `1058` y fija `DEFAULT_SPRITE_MIPMAPS`.
- 13 a 25. Campo 18 = `speed`; sin tercer paso en la cadena de símbolos; `addedSeq` sin contador;
  `%1` en los textos; golden en T7; registro de `GM` en T1; seguidores vacíos descartados; PNJ en
  `0xFFFF99`; `onActorAnimEvent`; `WorldModel.actors` obligatorio; lang en la app (T6); títulos de
  Frigost al sprint 23; `0xFF6666`.

## Comandos

```
$ npx tsc --noEmit -p packages/<paquete>          (protocol, game-core, assets-runtime y world, tras cada bloque)
(sin salida, código 0)

$ npx biome check --write .                       (formato de los literales nuevos)
Checked 537 files in 459ms. Fixed 3 files.
$ npx biome check .
Checked 537 files in 415ms. No fixes applied.

$ pnpm check
Checked 537 files in 342ms. No fixes applied.
✔ no dependency violations found (519 modules, 1822 dependencies cruised)
 Test Files  115 passed (115)
      Tests  717 passed (717)

$ grep -rln '@dc/protocol' packages/world/src | wc -l
0                                                 (regla world-sin-protocol sin violaciones)

$ node sprints/_decisiones.cjs . && node sprints/_decisiones.cjs . --check
1 13 213
docs/decisions.md al día
```

Sin `TODO` nuevos: las firmas pendientes lanzan un error con la tarea que las implementa. Ningún test
saltado ni `@ts-ignore`.

## Encargo para T2, T3, T4 y T5 (y T9)

Las cinco pueden ir en paralelo, cada una en su worktree, después de este commit. **Ninguna toca un
`index.ts`, un `package.json` ni el lockfile** (los `index.ts` ya exportan todo) ni los tipos de T1;
si un tipo no basta, se para y se anota en el informe en lugar de cambiarlo. Cada una lee la cabecera
del sprint, su tarea y su lista de lectura.

| Tarea | Ficheros (solo estos) | Implementa | Checks nombrados | Test primero |
|---|---|---|---|---|
| **T2** (DEVIN) | `packages/protocol/src/packets/actor.ts` (cuerpos de `parseActorWire`, `parseActorList`, `parseActorDirection`), `packages/protocol/test/packets/actor.test.ts` | Parsers con las reglas de la cabecera de `actor.ts` y de la tarea; 18 casos numéricos en el sprint (jugador, muerto, fantasma, título, seguidores en círculo y en línea, `*` de gfx, monturas, obvijevan, gremio, PNJ, escala `NxM`, grupo, mercante, recaudador, cercado, prisma, tres de pelea, envoltura, `eD`) | 16 `parses GM ...`/`parses eD` | sí |
| **T3** (DEVIN) | `packages/game-core/src/actors/{reducer,look,label,lang}.ts`, `packages/game-core/src/selectors/world.ts`, `packages/game-core/test/actors/*`, casos nuevos en `test/selectors/world.test.ts` | Reducer (de la última a la primera, celda `-1`, `addedSeq = 1 + max`), `createActorLang` (`%1`), `selectActorLook`/`Followers` (accesorios, montura camaleón, cercado con colores de `RI`, grupo), `selectActorLabel` (tabla por tipo), `selectWorldActors`, `selectWorldModel(state, lang)`, `diffWorld` de actores. `ActorWire` de prueba escritos a mano y lang literal con los valores del informe (no depende de T2) | 20 `actors:`, `lang:`, `look:`, `label:`, `diffWorld:`, `selectWorldModel:` | sí |
| **T4** (DEVIN) | `packages/world/src/actors/{direction,animPlayer,followers,depth}.ts`, `packages/world/test/actors/*.test.ts` | `symbolFor`, `resolveSymbol` (sin tercer paso), `aroundCell`, `followerCells`, `groupMemberDir`, `DepthSlots` (100 si está llena), `AnimPlayer` (README §15.4: eventos al entrar, `goto` encadenado, `switchTo` con `atMs`, bucle forzado sin `end`, `loopFrom`, clip de 1 frame, condiciones con mulberry32) | 12 `direction:`, `followers:`, `depth:`, `animPlayer:` | sí |
| **T5** (DEVIN) | `packages/assets-runtime/src/{sprites,defaultSpriteLoader}.ts`, `adapters/sprint08.ts`, `packages/assets-runtime/test/sprites.test.ts`, `test/fixtures/sprites/` | Adaptador (schema 2 sin expandir, `Float32Array`, `animKeys`, horneados), `createSpriteLibrary` (404 recordado, promesas compartidas, `loadAnims` por páginas de animación con dueños, caché LRU de 128 MiB, metas en LRU de 64, accesorios), `findAnim`, `animTextureNames`, `matrixAt`, cargador de producción con `DecompressionStream` | 9 `sprites:` | no |
| **T9** (OPUS) | Solo `tools/pipeline/` (etapa `tiles-composed`, `SpriteKind` `"object"` en el tipo y el esquema, test rc, firmas) | Los 18 objetos animados de más de 16 MiB como `SpriteMeta` `_root` en `tiles/composed/<id>/` con paridad contra el horneado e índice `tiles/composed/index.json` | 3 `tiles-composed:` | no |

Después: T6 (OPUS, con T2 a T5 fusionadas), T7 (con T2 y T3; graba los goldens), T10 (con T6 y T9) y
T8 al final. Al fusionar T2 antes que T3, un `GM` real llegaría a `reduceActorList`, que aún lanza: no
pasa en `pnpm check` (no hay `GM` en los tests de `game-core`), pero no se arranca la app con una
réplica con actores hasta tener las dos.

## T9: objetos animados de mapa compuestos por piezas (HECHO)

Ejecutor `s13_t9` (Opus 5.5), `main`. Etapa nueva `pnpm pipeline tiles-composed`
(`tools/pipeline/src/shapes/tiles-composed.ts`, también en `pnpm pipeline all` tras `tiles-programs`):
publica cada candidato como `SpriteMeta` schema 2 de `kind "object"` con una animación `_root` en
`assets-out/tiles/composed/<id>/` y el índice `tiles/composed/index.json`. Formato y reglas para T10 en
`packages/world/README.md` §15.14 y en C6 («Ampliaciones (sprint 13, T9)»).

### Qué son de verdad estos objetos

El backlog del sprint 12 los describía como el producto de los bucles de sus hijos (969 = 3 x 17 x 19).
Mirado el SWF, no: el 242 es un decorado fijo (14 formas y 2 sprites de un frame) con **un** hijo animado
de 969 frames (la rueda); el horneado repite el decorado entero en cada una de sus 969 texturas de 551x663
px. Lo mismo en 16 de los 17: raíz de un frame y una sub (646 frames en el 591, 120 en el 244; seis subs
de 26 y 58 frames en el 2319). Los 1943 y 4810 son `anim_loop` sin hijo (raíz de 20 y 250 frames). En
piezas, el decorado son piezas fijas y la sub tiene su cabeza lectora: el modelo del sprint 08 tal cual.

### Resultado por objeto

Bytes RGBA. «Páginas horneadas» = las páginas de 2.048 que contienen algún frame del objeto (lo que sube
`TileLibrary`); «disco horneado» = su parte, por área, de esos WebP. Paridad = % de píxeles distintos sobre
los que tienen contenido (pixelmatch 0,2) en los ticks primero, central y último.

| Id | Librería | Clase | Frames | Piezas | Texturas horneadas (MiB) | Páginas horneadas (MiB) | Páginas en piezas (MiB) | Disco horneado (MiB) | Disco en piezas | Paridad (%) | Índice |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 85 | o1.swf | `anim_child` | 50 | 151 | 163,6 | 174,1 | 240,4 | 4,1 | 619 KiB | 0,19 / 0,19 / 0,18 | no (pesa más) |
| 242 | o1.swf | `anim_child` | 969 | 17 | 1350,4 | 1377,9 | 6,1 | 59,7 | 131 KiB | 0,09 / 0,09 / 0,10 | sí |
| 244 | o1.swf | `anim_child` | 120 | 27 | 205,4 | 216,7 | 7,7 | 7,9 | 142 KiB | 0,20 / 0,20 / 0,20 | sí |
| 245 | o1.swf | `anim_child` | 24 | 62 | 48,0 | 48,5 | 9,1 | 1,8 | 202 KiB | 0,53 / 0,54 / 0,54 | sí |
| 325 | o1.swf | `anim_child` | 129 | 132 | 76,9 | 108,5 | 4,3 | 1,2 | 103 KiB | 0,05 / 0,04 / 0,04 | sí |
| 591 | o2.swf | `anim_child` | 646 | 4 | 109,3 | 131,8 | 0,3 | 2,2 | 12 KiB | 0,00 / 0,01 / 0,00 | sí |
| 1542 | o5.swf | `anim_child` | 52 | 27 | 102,3 | 108,2 | 14,1 | 3,6 | 229 KiB | 0,35 / 0,35 / 0,35 | sí |
| 1937 | o2.swf | `anim_child` | 14 | 37 | 19,2 | 24,0 | 16,0 | 0,6 | 331 KiB | 0,00 / 0,00 / 0,00 | sí |
| 1938 | o2.swf | `anim_child` | 14 | 36 | 19,0 | 37,2 | 11,3 | 0,4 | 250 KiB | 0,00 / 0,00 / 0,00 | sí |
| 1939 | o2.swf | `anim_child` | 14 | 36 | 19,0 | 24,7 | 11,3 | 0,4 | 250 KiB | 0,00 / 0,00 / 0,00 | sí |
| 1940 | o2.swf | `anim_child` | 14 | 36 | 19,0 | 24,7 | 11,3 | 0,4 | 250 KiB | 0,00 / 0,00 / 0,00 | sí |
| 1941 | o2.swf | `anim_child` | 14 | 36 | 19,0 | 37,1 | 11,3 | 0,4 | 250 KiB | 0,00 / 0,00 / 0,00 | sí |
| 1942 | o2.swf | `anim_child` | 14 | 36 | 19,0 | 24,7 | 11,3 | 0,4 | 250 KiB | 0,00 / 0,00 / 0,00 | sí |
| 1943 | o2.swf | `anim_loop` | 20 | 36 | 27,1 | 37,1 | 11,3 | 0,6 | 250 KiB | 0,00 / 0,00 / 0,00 | sí |
| 1944 | o2.swf | `anim_child` | 14 | 36 | 19,0 | 38,7 | 11,3 | 0,5 | 250 KiB | 0,00 / 0,00 / 0,00 | sí |
| 1963 | o2.swf | `anim_child` | 14 | 37 | 19,0 | 25,0 | 10,8 | 0,5 | 245 KiB | 0,00 / 0,00 / 0,00 | sí |
| 2319 | o1.swf | `anim_child` | 115 | 120 | 58,7 | 64,6 | 41,0 | 3,1 | 478 KiB | 0,69 / 0,72 / 0,71 | sí |
| 4810 | o11.swf | `anim_loop` | 250 | 6 | 22,1 | 42,7 | 0,2 | 1,1 | 21 KiB | 0,09 / 0,01 / 0,07 | sí |

Totales de los 17 del índice: texturas horneadas 2.152,2 MiB (páginas 2.372,2 MiB) frente a **188,4 MiB de
páginas en piezas (8,7 %)**; el 242 baja de 1.350,4 a 6,1 MiB (0,45 %). En disco, 3,6 MiB de piezas
frente a 84,9 MiB de su parte de las páginas horneadas. La categoría «Suelos y objetos» de 9.9 mide ahora 299,4 MiB, dentro de su objetivo
(300 MiB + 10 %); los horneados siguen publicados porque el mundo sin `sprites` los usa (quitarlos va al
backlog con el sprint 31).

**Memoria de vídeo prevista para T10.** El caso de 15 animados del sprint 12 subía 1.661 MiB de biblioteca
(1,4 GB del 242). Con el 242 compuesto, esa parte pasa de unas 1.378 MiB de páginas a 6,1 MiB: el caso
queda en torno a 290 MiB de biblioteca (por debajo de los 600 MB que pide T10), a confirmar con
`world-perf` en T10, que es quien sabe qué 15 objetos pone.

El 85 queda fuera del índice (pregunta 26): sus 6 formas morph se exportan con un ratio por frame (151
piezas) y en piezas suben 240,4 MiB frente a 163,6 horneado. Los 1937 a 1963 ahorran menos (19 a 11,3
MiB) porque su hijo cubre casi todo el objeto, pero ahorran.

### Paridad

El frame `n` del horneado es el tick `n` de la reproducción compuesta: `playbackTicks` simula la meta
publicada con `simulate` de `sprites/playback.ts` (la semántica del runtime, §15.4) y `compose-svg`
dibuja cada sub en el frame de su instancia (modelo nuevo `nested: "tick"`). Se compara contra los frames
horneados recortados de los atlas publicados (`tiles/atlas/object-<n>`), en su lienzo y con su ancla.
Todos por debajo del 1 %; ninguna firma en `known-issues.json`. Pares en
`assets-out/_build/review/tiles-composed/<id>-t<tick>-{baked,composed,diff}.png`; mirados el 242 (la rueda
gira igual) y el 1542 (abajo).

Tres cosas que hubo que arreglar por el camino:

1. **Modo de mezcla basura** (pregunta 27): el 242 se rechazaba por el esquema (`blend` 191 y 134).
   `swf/parse.ts` no salta la `FILTERLIST` de un `PlaceObject3` y lee como modo de mezcla el primer byte
   del tag siguiente; decodificado a mano, el SWF dice desenfoque de 3 px y *hardlight* (14). `flatten.ts`
   descarta ahora los valores reservados (15..255); el parser queda al backlog porque cambia
   `shapesCacheTag` y con él todas las cachés de formas.
2. **Máscaras como las de Flash** (pregunta 28): el 1542 dibuja el edificio dos veces (oscuro y claro) y
   enmascara el claro con una forma de relleno al 4 % y trazos grises. Flash enmascara con la forma
   entera (lo confirma FFDec: gárgolas y escudo claros, ventana oscura); con el alfa de la textura la
   máscara casi no dejaba pasar nada. La etapa publica las piezas que solo son máscara con sus
   rellenos opacos y sin trazos (`flashMaskSvg` y `SpriteTask.flashMasks` en `sprites/file.ts`).
3. **`compose-svg` perdía contenido** (pregunta 29): con regiones de filtros y máscaras de 3.000 px
   (6.000 px rasterizados), resvg dejaba sin pintar el contenido con filtro dentro de una máscara; el
   1542 daba 3,5 % aunque la máscara estuviera bien. La región de los filtros de `cx` (en un `<g>`, espacio de la raíz) y de las máscaras es ahora el lienzo con un margen; la de los filtros de tinte y blanco (en el `<use>`, espacio local de la textura) sigue en 3.000 px. Con las
   dos correcciones, el 1542 baja de 3,51 % a 0,35 %.

### Qué se hizo

| Fichero | Cambio |
|---|---|
| `tools/pipeline/src/shapes/tiles-composed.ts` (nuevo) | Candidatos (`COMPOSE_MIN_BYTES` = 16 MiB), exportación por `processParts`, paridad, índice, informe `assets-out/_build/tiles-composed.json` y resumen |
| `tools/pipeline/src/cli.ts` | Etapa `tiles-composed` (con `--only <ids>`) y en `all` tras `tiles-programs` |
| `tools/pipeline/src/sprites/file.ts` | `SpriteTask.rootExport` (un export como `_root`, sin `dirs`, motivos `clipAction` solo de lo alcanzado) y `flashMasks` |
| `tools/pipeline/src/sprites/{types.ts, stage.ts}`, `schemas/sprite-meta.schema.json` | `SpriteKind` `"object"` |
| `tools/pipeline/src/sprites/reach.ts` | `clipActionReasons(swf, only?)` |
| `tools/pipeline/src/sprites/flatten.ts` | `blend` solo en 2..14 |
| `tools/pipeline/src/sprites/compose-svg.ts` | Modelo `nested: "tick"` con la clave de instancia de `simulate`; región de filtros y máscaras = lienzo con margen |
| `tools/pipeline/src/verify/sanity.ts` | `tiles/composed/` cuenta como atlas de piezas (categoría `sprites`) en 9.4 |
| `tools/pipeline/test/rc/tiles-composed.rc.test.ts` (nuevo) | Los 3 checks nombrados y la lista de candidatos |
| `tools/pipeline/src/sprites/README.md` | Fila de `object` en §1 |
| `packages/world/README.md` §15.14, `docs/CONTRACTS.md` (C6 y registro), `docs/backlog.md`, `sprints/sprint-13-actores.md` (T9, T10 y preguntas 26 a 29), `docs/decisions.md` | Documentación |

`packages/` no se tocó (salvo el README de `world`): `TileInfo.composed` y la carpeta `tiles/composed` de
`spriteFolder` ya los había dejado T1. Nada de los ficheros de T2 a T5.

`types.ts` y `reach.ts` entran en `spritesCacheTag()`: la próxima pasada de `sprites` rehace sus atlas (en
este árbol la caché de atlas de sprites ya estaba casi vacía). La caché de piezas (`piecesCacheTag`) y la
de formas no cambian.

### Decisiones provisionales del orquestador (T9; el usuario delegó las decisiones)

Anotadas en las preguntas abiertas del sprint 13 y regeneradas en `docs/decisions.md`:

- 26. Solo entran en el índice los objetos que pasan la paridad **y** pesan menos en piezas; el 85 se
  queda horneado.
- 27. Modos de mezcla reservados (15..255) descartados en `flatten.ts`; el arreglo del parser, al backlog
  (sprint 31).
- 28. Piezas que solo son máscara de un objeto compuesto: rellenos opacos y sin trazos, como Flash; en
  sprites, al backlog con la próxima pasada de `sprites`.
- 29. Paridad con `simulate` (semántica del runtime) y modelo `tick` en `compose-svg`; regiones de filtros
  de `cx` y máscaras ajustadas al lienzo; firmas de objetos como `object/<id>` (ninguna hace falta).

### Encargo para T10 (OPUS, después de T6)

Lectura: `packages/world/README.md` §15.14 (formato de T9), §5, §7 y §8; `MapRenderer.ts`;
`packages/assets-runtime/src/tiles.ts`; el `PartsClip` de T6.

1. `TileLibrary.ready()` lee `tiles/composed/index.json` (404 = ninguno) y marca `TileInfo.composed = true`
   en esos ids de la capa objeto; `load` no pide las páginas de sus frames horneados.
2. `MapRenderer` y `preloadMap`: con `options.sprites`, un objeto `composed` es un `PartsClip` de
   `SpriteLibrary` (`load("object", id)`, `loadAnims("object", id, ["_root"], escena)`) en la posición del
   sprite que sustituye, con sus mismas transformaciones (§5: rotación y escala de capa 1, espejo). El (0,0)
   de `_root` es el ancla del horneado; el tick `n` = frame horneado `n + 1`; `animate: false` = tick 0.
   Sin `sprites`, como hasta ahora.
3. `GDF` en capa 2: un `anim_loop` sin hijo (1943, 4810) para la raíz en `min(frame, frames) - 1` y deja
   seguir sus subs; un `anim_child` (los otros 15) no cambia. Área de clic, `zIndex` y hover sin cambios.
4. Máscaras: 242, 591, 1542 y 2319 llevan `clip` (83 en el 2319); la textura ya es la forma opaca, así que
   basta la máscara de alfa del `PartsClip`.
5. `world-perf`: el 242 debe quedar en unos 6 MiB de páginas; el caso de 15 animados, hacia 290 MiB de
   biblioteca según la cuenta de arriba (criterio: menos de 600 MB).
6. Checks: `tiles: composed index marks TileInfo`, `MapRenderer: composed object uses PartsClip and skips
   baked pages`, `world-perf` y `tools/world-review compare` de los 5 mapas del sprint 12 sin cambios.
## T2: parsers `GM` y `eD` (informe de `s13_t2`)

Ejecutor: `s13_t2` (Sonnet 5.5), rama `s13-t2` sobre `main` 1f240ac. Ficheros tocados, solo estos:
`packages/protocol/src/packets/actor.ts` (cuerpos de `parseActorWire`, `parseActorList`,
`parseActorDirection`, más ayudas privadas y la línea de importación de `../fields`) y
`packages/protocol/test/packets/actor.test.ts` (nuevo). Tipos, firmas, `ACTOR_ENTRIES`, `index.ts`,
`package.json` y lockfile sin cambios.

### Test primero (en rojo)

```
$ npx vitest run packages/protocol/test/packets/actor.test.ts      (contra las firmas de T1)
 × actor packets > parses GM player out of fight ... (los 16 checks nombrados + 1 extra)
AssertionError: expected { kind: 'malformed', …(3) } to deeply equal { kind: 'actor.list', …(1) }
 Test Files  1 failed (1)
      Tests  17 failed (17)
```

Cada `parseServer` devolvía `malformed` con `pendiente de T2 (sprint 13)`.

### En verde

```
$ npx vitest run packages/protocol/test/packets/actor.test.ts
 ✓ protocol test/packets/actor.test.ts (17 tests)
$ pnpm check
 Test Files  116 passed (116)
      Tests  734 passed (734)
```

biome, `tsc --noEmit` por paquete y dependency-cruiser en verde (sin violaciones). 17 tests = los 16
checks nombrados del sprint más `parses GM mandatory fields and bad numbers as malformed` (campos
obligatorios, vacíos = 0, campos finales ausentes, luchadores sin PV/PA/PM/equipo).

### Fuentes Java citadas en el código

`common/SocketManager.java:386-395, 430` (envoltura), `:1419` (`eD`); `client/Player.java:2618`
(jugador), `:2690` (mercante), `:2716` (accesorios); `entity/npc/Npc.java:43`;
`entity/monster/Monster.java:1183`; `entity/Collector.java:73`; `entity/mount/Mount.java:472, 1140`;
`entity/Prism.java:259`; `fight/Fighter.java:1705` (jugador, doble, monstruo, recaudador, prisma).
Comprobadas contra el Java antes de escribirlas (los números de línea de la cabecera de T1 son
correctos; el prisma está en `entity/Prism.java`, no en una subcarpeta).

### Decisiones de implementación (dentro del contrato, sin cambiar tipos)

- `parseActorWire(raw, ctx)` recibe la entrada **sin partir** (el comentario de T1 decía «ya partida
  por `;`», pero la firma es `string`): parte por `;` ella misma.
- Seguidores del gfx con elemento vacío o sin `gfxId` entero se **descartan** en silencio (no hacen
  `malformed` todo el `GM`: una entrada rara no debe tirar los actores del mapa entero). El actor
  principal sí es obligatorio.
- `nameIds` del recaudador (campo 4) ilegible o ausente vale `[0, 0]` (no está en la lista de
  obligatorios del sprint).
- Baja de id negativo: `GM|--5` da `remove -5` (el servidor borra recaudadores con `"GM|-" + guid`).
- `GM` con algo distinto de `|` justo tras el prefijo (p. ej. `GMx|..`) es `malformed`.
- Monstruo en pelea con 18 campos o menos: `lpMax` sale del campo 16 si no está vacío; con más, del 23.
- No se valida el rango de `dir` (0..7) ni de `cell`: el sprint solo exige enteros.

### Dudas y propuestas de texto para documentos protegidos

1. `sprints/sprint-13-actores.md` T2 dice «16 `parses GM ...`/`parses eD`» pero el encargo del informe
   del sprint habla de 18 casos numéricos; los checks nombrados son 16 y están todos.
2. Comentario de `parseActorWire` en `actor.ts` («ya partida por `;`»): proponer «sin partir».
3. Sin goldens: el `GM` real sigue sin contrastarse (T7 graba `actor/enter.jsonl`).

Sin `TODO`, sin tests saltados, sin `@ts-ignore`, sin procesos en segundo plano.

## T3: estado de actores, apariencia y etiquetas (informe de `s13_t3`)

Rama `s13-t3` (parte de `main` 1f240ac). Ejecutor: `s13_t3` (Sonnet 5.5). No toca tipos ni firmas de T1, ningún
`index.ts`, `package.json` ni el lockfile.

### Qué se hizo

| Fichero | Contenido |
|---|---|
| `packages/game-core/src/actors/reducer.ts` | `reduceActorList` (de la última a la primera, celda `-1`, `addedSeq = 1 + max`, baja del propio personaje) y `reduceActorDirection` |
| `packages/game-core/src/actors/lang.ts` | `createActorLang` sobre `LangData` (familias `items`, `npc`, `monsters`, `rides`, `names`, `lang`); números en texto convertidos, `%n` sustituido en orden, `null` si falta |
| `packages/game-core/src/actors/look.ts` | `selectActorLook` y `selectActorFollowers`, memoizados por `Actor` y `ActorLang` |
| `packages/game-core/src/actors/label.ts` | `selectActorLabel`, tabla por tipo, memoizada por `Actor`, `ActorLang` y booleano de pelea |
| `packages/game-core/src/selectors/world.ts` | `selectWorldActors`, `selectWorldModel(state, lang?)` con actores y `diffWorld` con `actor.added/removed/changed` |
| `packages/game-core/test/actors/{wires,reducer,lang,look,label}` | `ActorWire` de prueba a mano, lang literal con los valores medidos en T1 y los tests |
| `packages/game-core/test/selectors/world.test.ts` | 4 casos nuevos de actores |

### Test primero: salida en rojo

Con las firmas de T1 (que lanzan `pendiente de T3`) y los tests escritos:

```
$ cd packages/game-core && npx vitest run test/actors test/selectors
 × lang: text replaces %n in order
 × lang: numbers given as text are converted
 × lang: empty lang answers null everywhere
 × actors: GM entries applied last to first
 × actors: cell -1 resolves to own cell
 × actors: alter replaces and bumps addedSeq
 × actors: remove own actor
 × actors: cleared on new map
 × actors: kept on same map
 × actors: eD updates dir
 FAIL  test/actors/label.test.ts   (Error: createActorLang: pendiente de T3, al construir el lang del módulo)
 FAIL  test/actors/look.test.ts    (ídem)
 FAIL  test/selectors/world.test.ts (ídem)
 Test Files  5 failed (5)
      Tests  10 failed (10)
```

`label`, `look` y `world` ni llegan a registrar sus casos porque el lang se crea a nivel de módulo; es el mismo
rojo.

### Verde

```
$ npx vitest run test/actors test/selectors      (en packages/game-core)
 ✓ test/actors/lang.test.ts (3 tests)
 ✓ test/actors/look.test.ts (8 tests)
 ✓ test/actors/reducer.test.ts (7 tests)
 ✓ test/actors/label.test.ts (5 tests)
 ✓ test/selectors/world.test.ts (8 tests)

$ pnpm check
Checked 542 files in 336ms. No fixes applied.
✔ no dependency violations found (524 modules, 1846 dependencies cruised)
 Test Files  119 passed (119)
      Tests  744 passed (744)
```

`tsc --noEmit -p packages/game-core` sin salida. Sin `.skip`, `.only`, `@ts-ignore` ni `TODO`.

Los 20 checks nombrados del sprint existen con su nombre exacto (7 `actors:`, 1 `lang:`, 6 `look:`, 3 `label:`,
2 `diffWorld:`, 1 `selectWorldModel:`). Hay además 8 casos extra: 2 de `lang:` (números en texto y lang
vacío), `look: followers circle and line`, `look: kinds without colors or accessories`,
`label: npc monster prism and mutant`, `label: memoized by actor lang and fight flag` y 2 de
`selectWorldModel:` (modelo de actor resuelto y estabilidad).

### Decisiones donde el sprint era ambiguo (todas de impacto bajo)

1. **`addedSeq` en una re-creación o alta sobre id existente**: el máximo se calcula con el actor viejo
   todavía presente, así una re-creación siempre sube el número (si se calculara tras quitarlo, el único actor
   del mapa recibiría otra vez 1 y no "subiría").
2. **Aviso de accesorio desconocido**: una vez por `Actor` y `ActorLang` (lo da la memoización), no una vez por
   id de plantilla global. Dos PNJ con el 1530 avisan los dos.
3. **Nivel de monstruo en grupo**: el del paquete (`member.level`), no el del lang; el lang solo da nombre y
   alineación. El nivel de `monster`, `creature` y `fighterMonster` sale de `levels[grade - 1]`.
4. **Nombre que falta en el lang**: id de plantilla en texto; recaudador sin `names`: `"<n1>,<n2>"`. Sin
   `LEVEL` en el lang, el título del grupo usa `"Nivel"`.
5. **Orden del `selectWorldModel`**: la caché guarda `state.actors`, el `lang` y el booleano de pelea; si el
   nuevo `Map` de modelos tiene las mismas entradas (mismos objetos `WorldActorModel`) se devuelve el anterior,
   y un actor con celda `-1` no cambia el modelo. `selectWorldActors` devuelve un `Map` vacío compartido si no
   hay ninguno con `cell >= 0`. Alternar llamadas con y sin `lang` para la misma sesión no conserva la
   identidad del `WorldModel` (la caché es de una entrada por sesión), aunque sí la de `actors`.
6. **Miembros de grupo**: heredan el `noFlip` del grupo; sus accesorios se resuelven sin `warn`.
7. **`diffWorld` con los dos mapas `null`**: ya no devuelve `[]` siempre; emite las diferencias de actores
   (los `GM` pueden llegar antes de la rejilla, README §15.2).

### Desviaciones y dudas

Ninguna del contrato: no hizo falta cambiar ningún tipo de T1. Propuesta de texto para `packages/world/README.md`
§15.2 (documento protegido, no editado): añadir una línea "La caché de `selectWorldModel` guarda una entrada por
sesión; alternar `lang` definido y no definido reconstruye el modelo, y `actors` sigue siendo el mismo `Map` si
el estado no cambió".

### Pendiente para otras tareas

- T2 debe entregar los parsers; hasta fusionarla, `reduceActorList` solo se ejercita con `ActorWire` a mano.
- T7 puede reutilizar `test/actors/wires.ts` como referencia de los 12 tipos, pero no se exporta.

## T4: lógica pura del mundo para actores (informe de `s13_t4`)

Estado: HECHO. Ejecutor: `s13_t4` (Sonnet 5.5). Rama `s13-t4`, parte de `main` 1f240ac.

### Qué se hizo

Cuatro módulos de `packages/world/src/actors/` implementados sin Pixi ni `Math.random`, y sus cuatro ficheros de test en `packages/world/test/actors/`. No se tocaron tipos ni firmas de T1, `index.ts`, `package.json` ni el lockfile.

- `direction.ts`: `symbolFor` (anim en minúsculas, `DIR_SUFFIX`, espejo en `MIRRORED_DIRS` salvo `noFlip`) y `resolveSymbol` (`<anim><suf><capa>` y luego `static<suf><capa>` sobre `meta.animKeys`; sin tercer paso, `null` si no hay).
- `followers.ts`: `aroundCell` (usa `neighbor` de `@dc/game-core/rules` con `cells.length`, que ya descarta ids fuera del mapa y salto de borde; además exige `active` y `movement != 0`), `followerCells` (el primer `previous` usa la celda y dirección del padre; el resto, la celda del anterior y `LINKED_SPRITE_DIR`) y `groupMemberDir`.
- `depth.ts`: `DepthSlots` con un conjunto de huecos por celda; `acquire` devuelve el primero libre de 0 a 99 y 100 sin marcar si está llena; `release` de un `k` no ocupado no hace nada.
- `animPlayer.ts`: `AnimPlayer` según README §15.4 y sprites §9. Frames transcurridos `floor((t - inicio) * 60 / 1000)` (con epsilon de 1e-6 para que `49 * 1000 / 60` caiga en el frame 49); `advance` procesa todos los frames intermedios; eventos al entrar en el frame; `goto` encadenado (máximo `MAX_GOTO_CHAIN`) con `span`/`draw`; `stop`/`play`; `anim` con `switchTo` (`atMs` = inicio del frame siguiente) tras el cual el reproductor deja de avanzar; bucle forzado (`anim` no cambia, `end` no se emite); `loopFrom` (`null` se queda en el último sin repetir eventos); clip de 1 frame sin repetir eventos; condiciones `lastAnim`, `random` (mulberry32 de la semilla, una tirada por `draw` y por ejecución de frame) y `opaque` (falso); `goto` fuera de `[0, frames)` se trata como `stop` y avisa una vez.

### Test primero: salida en rojo

Tests escritos antes que el código, con las firmas de T1 que lanzan «pendiente de T4»:

```
pnpm exec vitest run --project world packages/world/test/actors
 x direction: symbol and flip table        -> symbolFor: pendiente de T4 (sprint 13)
 x direction: fallback chain               -> resolveSymbol: pendiente de T4 (sprint 13)
 x animPlayer: loop to label               -> AnimPlayer.start: pendiente de T4 (sprint 13)
 x animPlayer: emits sound and end in order
 x animPlayer: anim event switches
 x animPlayer: forced loop keeps playing
 x animPlayer: processes skipped frames
 x animPlayer: cond lastAnim and random deterministic
 x animPlayer: loopFrom and one-frame clip
 x animPlayer: stop, play and goto limits
 x depth: slots per cell                   -> DepthSlots.acquire: pendiente de T4 (sprint 13)
 x followers: aroundCell cases map 10000   -> aroundCell: pendiente de T4 (sprint 13)
 x followers: line chains to previous
 x followers: group members deterministic
Failed Tests 14
```

### Verde

```
pnpm exec vitest run --project world   ->  Test Files 11 passed, Tests 39 passed
pnpm check                             ->  exit 0
  biome limpio, tsc --noEmit limpio, "no dependency violations found (523 modules)",
  vitest: Test Files 119 passed, Tests 731 passed
```

Los 12 checks nombrados existen y pasan: `direction: symbol and flip table`, `direction: fallback chain`, `followers: aroundCell cases map 10000`, `followers: line chains to previous`, `followers: group members deterministic`, `depth: slots per cell`, `animPlayer: loop to label`, `animPlayer: emits sound and end in order`, `animPlayer: anim event switches`, `animPlayer: forced loop keeps playing`, `animPlayer: processes skipped frames`, `animPlayer: cond lastAnim and random deterministic`. Dos tests extra de `animPlayer` cubren `loopFrom` y clip de 1 frame, y `stop`/`play`, `goto` fuera de rango (aviso único), `span` y cadena de `goto` acotada.

Casos del mapa 10000 comprobados: `414`, `386`, `386`, `14`, `30`, celda 414 inactiva en una copia da `400`, y `[385, 370]` en línea. Línea de tiempo: frame 7 a 350 ms, 18 a 1000 ms, `switchTo.atMs = 49 * 1000 / 60`.

### Desviaciones y decisiones propias (impacto bajo)

1. **`lastAnim` en bucle forzado.** El texto del sprint dice que `anim` «solo guarda `lastAnimation`» sin decir qué valor. Se guarda el `name` actual del reproductor (la animación que sigue sonando). Si el Flash guarda el nombre del evento, es un cambio de una línea en `AnimPlayer.onAnim`. Propuesta de texto para `packages/world/README.md` §15.4, tras «`anim` solo guarda `lastAnim`»: «(el nombre de la animación en curso)».
2. **`switchTo` es persistente.** Tras un `anim` sin bucle forzado, cada `advance` posterior devuelve el mismo `switchTo` (sin avanzar el frame ni emitir eventos) hasta que se llama a `start`. Así no se pierde si quien lo usa lo ignora en un tick.
3. **`goto` sin `draw` con `span`** usa una tirada propia del evento; con `draw` comparte la tirada con los átomos `random` del mismo frame.
4. **Nombres de parámetros:** las firmas pasaron de `_x` a `x` al implementarlas; los tipos son idénticos.

### Dudas abiertas

Ninguna que bloquee. Pendiente para T6: el contrato de quién llama a `start` tras un `switchTo` (se usa `atMs` como `tMs` de la nueva línea, tal como describe el README).

## T5: biblioteca de sprites (informe de `s13_t5`)

Estado: HECHO (T5). Ejecutor: SONNET (`s13_t5`), rama `s13-t5`, parte de `main` 1f240ac.

### Qué se hizo

- `src/adapters/sprint08.ts`: `adaptSpriteMeta` (schema 2 obligatorio; `mats` a `Float32Array`; `parts`,
  `subs`, `places`, `poses` y `cxs` tal cual; `animKeys` con la primera clave ganando; horneados a
  `BakedAnim` con `deadFrames 0`, `loopFrom` conservado (`null` incluido) y sin eventos `remove`) y
  `adaptAccessoryMeta` (schema 1). Lanzan `Error` con el campo que falta.
- `src/sprites.ts`: `createSpriteLibrary`, `findAnim`, `animTextureNames` (con caché por meta y animación),
  `matrixAt` (una tupla por índice, sin crear arrays por tick; `RangeError` si no existe).
- `src/defaultSpriteLoader.ts` (nuevo, no exportado): `fetch` con 404 a `null`, `gzipJson` con
  `DecompressionStream("gzip")`, `atlas` con `Assets.load` y `Spritesheet`, `autoGenerateMipmaps` según la
  opción, `release` con `Assets.unload`.
- `test/sprites.test.ts` y `test/fixtures/sprites/` (9 JSON pequeños): sprite `parts` de 2 animaciones en
  2 páginas (con sub, pieza `res 3`, máscara de zona, hueco y una animación `DieR` para las mayúsculas),
  sprite `baked`, jinete con anclaje `chevauchor` y el accesorio real `16_1`.

### Comportamiento fijado

- `load`: 404 o meta que no se adapta, `null` recordado (la segunda no vuelve a pedir nada). Otro fallo
  (red, página de atlas ausente), aviso único y `null` sin recordar. Peticiones concurrentes comparten la
  promesa de carga; cada página se sube una sola vez aunque la pidan dos dueños a la vez.
- `loadAnims`: retiene las páginas a nombre del dueño en cuanto la meta está cargada. Un fallo de imagen
  avisa una vez y se reintenta en la siguiente petición (la página no queda marcada como fallida).
- Presupuesto: bytes `w*h*4` de `meta.size` (por 4/3 con mipmaps); se descarga primero lo más antiguo sin
  dueño. Metas sin páginas retenidas, LRU de `SPRITE_META_CACHE_COUNT`; al salir se descargan también sus
  páginas. Las metas de accesorios comparten esa LRU. `memory().metas` cuenta las dos.
- Una página descargada vuelve a pedir su `.json` al subirse de nuevo (los datos se sueltan al parsear la
  imagen).

### Decisión propia (aplicada, a confirmar)

`release(owner)` cancela las cargas de ese dueño que aún estén esperando la meta: un `loadAnims` o
`accessory` lanzado antes de `release` no retiene nada al terminar. Sin esto, una vista destruida mientras
cargaba se quedaría con páginas retenidas para siempre. Un dueño sigue siendo válido para peticiones
posteriores. Propuesta de texto para `packages/world/README.md` §15.6, tras «los retiene a nombre de
`owner` desde la llamada»: «Si `release(owner)` llega antes de que la meta esté cargada, esa petición no
retiene nada.»

### Checks (todos en verde)

```
sprites: load parts meta
sprites: baked meta adapted
sprites: missing gfx resolves null once
sprites: concurrent loads share promise
sprites: rider path
sprites: accessory side frames
sprites: loadAnims uploads only the pages of those anims
sprites: released pages stay cached until the budget
sprites: gzip meta through default loader
```

Más dos extra: `sprites: release during load retains nothing` y `sprites: metas LRU keeps the retained ones`
(70 metas alias sobre un cargador falso, comprueba el límite de 64 y que lo retenido sobrevive).

- `pnpm exec vitest run packages/assets-runtime`: 22 tests en verde (11 de sprites, 10 de tiles, 1 smoke).
- `pnpm check`: salida 0, 116 ficheros y 728 tests.

### Comprobación con datos reales (solo lectura de `../demonis-cliente/assets-out/`)

Prueba temporal, borrada: 189 sprites de `sprites/`, `riders/`, `creatures/` y `auras/` (uno de cada 7), 5.509
animaciones. Todas se adaptan y toda textura que cita `animTextureNames` existe en alguna página de su
carpeta (0 ausentes). No había ningún horneado en esa muestra; el modo `baked` solo se prueba con la muestra.
Páginas que usa `static` en una sola dirección (`staticR`): `33286` 2 de 12 (`0` y `2`), `2684` 1 de 9,
`33180` 1 de 7, `10` 1 de 1. Coincide con el orden de magnitud del README §15.6 (que cuenta todas las
direcciones: 3, 2 y 1).

### Desviaciones y dudas

- Ninguna en tipos, firmas, `index.ts`, `package.json` ni lockfile (no se tocaron).
- `kind: "object"` (T9) se acepta en el adaptador aunque el esquema JSON del sprint 08 aún lista cuatro
  clases; T9 amplía el esquema.
- `DEFAULT_SPRITE_MIPMAPS` sigue en `false` (lo mide T6).
- El test de la LRU de metas tarda unos 2,5 s por el `setTimeout(1)` del cargador falso en Windows; se
  puede bajar si molesta, pero las cargas son secuenciales a propósito (orden de antigüedad determinista).

## T6: render de actores en Pixi

Ejecutor: `s13_t6` (Opus 5.5), rama `carril-a` (sobre `1698267`, T1 a T5 fusionadas). Estado de la
tarea: **HECHA**; el sprint sigue `PARCIAL` (faltan T7, T8 y T10; T9 en curso en `main`).

### Qué se hizo

| Fichero | Contenido |
|---|---|
| `packages/world/src/sprite/PartsClip.ts` (nuevo) | Una línea de tiempo de un `SpriteMeta` (`parts` o `baked`): pista `track -> poses -> places` resuelta al dibujar, `AnimPlayer` por raíz y por instancia de sub (misma `(d, sub, i)` sigue su cabeza), `res`, `cx` concatenadas con la alfa plegada, zonas con máscara y `tint`, huecos por callback (`fix` con `mf`, sub `hide` fija en 0 o 1), máscaras `clip`, `blend`, anclajes (`anchor`, `anchorAt`); pool de sprites y contenedores (nada nuevo por tick con la misma pose). API genérica para T10 (abajo) |
| `packages/world/src/sprite/cxBatcher.ts` (nuevo) | `CxBatcher` (lote de Pixi con la suma RGB por vértice) y `CxSprite` (pregunta 30) |
| `packages/world/src/actors/ActorView.ts` (nuevo) | Árbol §15.3 (exterior con espejo y `zIndex`, `gfx` con la escala del servidor; cuerpo, o `_Back`/jinete/`_Front`), carga con dueño propio (`static` en las 8 direcciones y la animación pedida; accesorios), colores por fuente, accesorios en los huecos (`side + frame`, `default`), jinete en el anclaje (con reserva, pregunta 31), silueta de reserva (gfx 10 gris al 50 %), `switchTo` de los eventos `anim`, eventos `end`/`sound`, área de clic, base de la etiqueta (pregunta 32) |
| `packages/world/src/actors/ActorLayer.ts` (nuevo) | Vistas en `object2` con `DepthSlots`, seguidores y miembros de grupo (`followerCells`, `groupMemberDir`, `viewAllMonstersInGroup`), altas, bajas y cambios (apariencia nueva: vista nueva antes de soltar la vieja), etiquetas en `overlay` (hover o `showAllNames`), `actorAt` |
| `packages/world/src/actors/labels.ts` (nuevo) | Etiqueta en líneas (`title` y `+n %` en blanco, `lines` en su color), 12 px, contorno negro de 2 px |
| `packages/world/src/WorldView.ts`, `input.ts` | Modelo de actores con o sin escena, `ActorLayer` por escena (dueños viejos soltados cuando la capa nueva termina su carga), `apply` de `actor.*`, `setActorOptions`, `onActorAnimEvent`, `sceneReady` espera a los actores; picking actor > objeto > celda, `actorClick`, `actorHover`, cursor; `SceneStats` con actores y memoria de sprites |
| `packages/world/test/ActorView.test.ts`, `actorFixtures.ts` (nuevos) | Los 11 checks nombrados con sprites sintéticos pasados por `adaptSpriteMeta` y una `SpriteLibrary` falsa |
| `packages/assets-runtime/src/sprites.ts` | `DEFAULT_SPRITE_MIPMAPS = false` con la medida en el comentario |
| `apps/desktop/src/renderer/session/lang.ts` (nuevo), `main.tsx`, `session/boot.ts`, `App.tsx`, `world/WorldHost.tsx`, `world/PerfBadge.tsx` | La app carga el lang (`items`, `npc`, `monsters`, `rides`, `names`, `lang` de `lang/es/`) antes de abrir la réplica y lo da a `createSession` y a `createActorLang`; `WorldHost` crea una `SpriteLibrary` por ventana y llama a `selectWorldModel(state, actorLang)`; el panel de rendimiento muestra actores y memoria de sprites |
| `apps/desktop/e2e/world-host.spec.ts`, `world-perf.spec.ts`, `worldHarness.ts` | `world-host: replay of the actors showcase draws actors and names on hover`, `world-perf: map 10000 with 40 animated actors` |
| `fixtures/scenarios/actors-showcase.jsonl` (nuevo) | `map-7411.jsonl` más un `GM` SINTÉTICO con un actor de cada tipo (pregunta 35) |
| `tools/world-review/src/{actors,synthetic,single}.ts` (nuevos), `main.ts`, `capture.ts` | Arnés con actores (`actors=showcase` o `actors=<n>`, `names`, `group`, `mip`, sondas por actor) y un sprite suelto sobre fondo transparente; trabajos `capture s13-` en `assets-out/_build/review/sprint-13/` |
| `packages/world/README.md` §15, `docs/backlog.md`, `sprints/sprint-13-actores.md`, `docs/decisions.md` | Contrato corregido (abajo), 5 entradas de backlog, preguntas 30 a 36 y la 12 resuelta |

### Correcciones al contrato de T1

- **Suma RGB de las `cx`** (pregunta 30, README §15.5): no `ColorMatrixFilter` por pieza sino un lote
  propio. Medido sobre `assets-out/`: 2,25 millones de 21,7 colocaciones y 1.066 de 1.260 sprites en
  piezas llevan suma RGB (brillo de Flash, `c * mul + add`); un filtro por pieza era una pasada a
  textura por pieza. `CxSprite` mete la suma en un atributo del vértice y el fragmento hace
  `rgb' = clamp(rgb + add * a, 0, a)` (exacto con el recorte de Flash en premultiplicado).
- **Anclaje del jinete** (pregunta 31, §15.5): `7002` a `7009` publican `staticR_Front` vacío y sin
  `c4`; el `staticR` sin capa sí lo lleva. Reserva en runtime con `anchorAt`; arreglo de fondo al
  sprint 08 (backlog).
- **Base de la etiqueta montado** (pregunta 32, §15.9): unión de `_Back`, `_Front` y la cabeza del
  jinete, sin capas vacías.
- **Eventos de las subs** (pregunta 33, §15.4): se entregan con los de la raíz y su `anim` cambia la
  capa.
- Textos aplicados de los informes de T2 a T5: comentario de `parseActorWire` («sin partir», ya estaba
  bien en el código fusionado), README §15.2 (caché por sesión de `selectWorldModel`), §15.4
  (`switchTo` persistente y `lastAnim` = animación en curso con bucle forzado) y §15.6 (`release`
  antes de la meta no retiene nada).

### API de `PartsClip` para T10

```ts
new PartsClip({ meta, texture(nombre), zoneColor?(zona, fuente), holes?: { filled(def), fill(def, slot) }, seed?, warn? })
clip.root                                   // Container que se añade a la escena
clip.play(clave, tMs, { animate?, loop?, lastAnim? }): ClipTick   // clave real de meta.anims
clip.tick(tMs): ClipTick                    // { events, switchTo }
clip.anim; clip.frame; clip.bounds()
clip.setMirrored(on); clip.refresh(); clip.anchor("rider" | "carried"); clip.destroy()
anchorAt(meta, clave, frame, tipo?)
```

Para un objeto compuesto: `texture = (n) => sprites.texture("object", id, n)` tras
`sprites.loadAnims("object", id, ["_root"], dueñoDeLaEscena)`; sin `zoneColor` ni `holes`;
`play("_root", 0, { animate })` al construir y `tick(t)` en el ticker de `MapRenderer` con el mismo
`t` que los `anim_*`. El clip no carga ni retiene nada y nunca destruye texturas. Detalle en README
§15.5 («API de `PartsClip`»).

### Comprobación visual (WebGL real)

Arnés `tools/world-review` (Chromium de Playwright) y app en réplica. Capturas en
`sprints/reports/sprint-13/`:

| Captura | Qué se ve |
|---|---|
| `t6-7411-showcase.webp`, `t6-7411-names.webp` | Mapa 7411 con los 8 actores de la réplica; con `showAllNames` |
| `t6-7411-zoom-montado.webp` | Zoom 2,5: jinete (Feca, colores propios) sobre la Dragopavo `7002` con los colores de `RI[12]`, PNJ 192 con sombrero y capa, Dcuno con sombrero, capa, arma, mascota y escudo |
| `t6-7411-grupo-todos.webp` | Grupo con `viewAllMonstersInGroup`: líder `ffebcd` y segundo miembro `ff8c00` al 120 %, etiqueta `Niveau 13 +15 %` |
| `t6-7411-hover-grupo.webp` | Etiqueta del grupo al pasar el ratón |
| `t6-10000-40-actores.webp` | 40 actores sintéticos animados en el mapa 10000 |
| `t6-app-showcase.webp`, `t6-app-showcase-hover.webp` | La app en réplica con `actors-showcase.jsonl`; nombre y gremio de Dcuno al pasar el ratón |
| `t6-1058-ffdec-mip0-mip1.png` | `1058 staticR`: FFDec, `PartsClip` sin mipmaps y con mipmaps (escala 2) |

Eventos del hover en el arnés (`s13-7411-hover`):
`[["actorHover",285,-3,0],["actorClick",271,-3,0],["actorClick",271,-3,2],["actorHover",301,null,0]]`.

### Medidas

- **Mipmaps** (pregunta 12, SSIM contra FFDec del `staticR`, ventana de `tools/pipeline/src/verify/ssim.ts`):

  | Sprite | 9.2 (compose-svg, escala 2) | Escala 2 sin / con mipmaps | Escala 1 sin / con mipmaps |
  |---|---|---|---|
  | `1058` | 0,776 | 0,777 / 0,746 | 0,813 / 0,819 |
  | `1003` | 0,918 | 0,909 / 0,874 | 0,911 / 0,919 |

  La app dibuja a escala 1,7 (1.280x800) o más: `DEFAULT_SPRITE_MIPMAPS = false`.
- **Memoria de vídeo de sprites** (`SpriteLibrary.memory()`): réplica de 8 actores 20,5 MiB en 14
  páginas (todo retenido); 40 actores sintéticos 30,8 MiB en 17 páginas (41,0 MiB con mipmaps). Tiles
  del mapa 10000: 888 MB (sin cambios respecto al sprint 12).
- **Fotogramas** (GPU real, GTX 1050 Ti, monitor de 75 Hz): arnés con `DC_REVIEW_GPU=1`, mapa 10000
  vacío 75,0 fps, con 40 actores animados 75,0 fps (también con mipmaps), 7411 con la réplica 75,0.
  App (`world-perf: map 10000 with 40 animated actors`, dos pasadas): 75,0 y 71,6 fps con 40 actores
  frente a 75 de la app vacía (criterio: más de 70,25, el 95 % menos 1); la segunda pasada tuvo una
  muestra de 58 entre cuatro de 75 (un tirón, como los del caso de 15 objetos animados del sprint 12,
  que dio 72,6). Memoria dedicada de la GPU 1.279 MB frente a 1.236 MB del mismo mapa sin actores.
- Construcción de la escena del 7411 con los 8 actores: 3,5 a 6,4 ms en frío y 1,3 a 2,4 ms en
  caliente (la carga de los sprites va antes, en `ready()`).

### Comandos

```
$ pnpm pipeline tiles-composed                    (dos pasadas seguidas: salida idéntica, sha1 de los 52 ficheros)
[composed] o242 (clips/gfx/o1.swf): 969 frames, 17 piezas, horneado 1350.4 MiB (páginas 1377.9 MiB, disco 59.7 MiB) -> piezas 6.1 MiB (texturas 4.6 MiB, disco 0.1 MiB); paridad t0 0.09 %, t484 0.09 %, t968 0.10 %
[composed] o1542 (clips/gfx/o5.swf): 52 frames, 27 piezas, ... -> piezas 14.1 MiB ...; paridad t0 0.35 %, t25 0.35 %, t51 0.35 %
  o85: las piezas pesan más que el horneado; se queda horneado
tiles-composed: 17/18 objetos en el índice; los del índice: horneado 2152.2 MiB de texturas (2372.2 MiB de páginas, 84.9 MiB en disco) -> piezas 188.4 MiB de páginas (3.6 MiB en disco); 0 errores, 123 s
(primera pasada en frío: 725 s; arakne en PHP, sin Java; un solo proceso)

$ npx vitest run --project pipeline-rc test/rc/tiles-composed
 ✓ pipeline-rc test/rc/tiles-composed.rc.test.ts (4 tests) 72602ms
   (candidates are the 18 animated objects over 16 MiB; 242 atlas under 5 % of its baked frames;
    recomposition matches baked frames; index lists only passing objects)

$ pnpm check
Checked 539 files in 353ms. No fixes applied.
✔ no dependency violations found (521 modules, 1848 dependencies cruised)
 Test Files  115 passed (115)
      Tests  717 passed (717)

$ pnpm pipeline verify --jobs 2
verify 9.1: OK  31443 salidas comprobadas, 0 ausentes
verify 9.2: OK  695/848 casos sobre el umbral de su categoría (82.0 %), 153 firmados, 0 fuera de umbral sin listar
verify 9.4: OK  234820 texturas, 0 fallos sin listar, 974 en excepciones, 4686 explicadas
verify 9.6: OK  censo 43112 = publicados 42850 + muertos 218 + huérfanos 44; 0 ficheros no cuadran
verify 9.7: OK  42/42 recuentos iguales
verify 9.9: OK  todas las categorías dentro del objetivo +10 %          (Suelos y objetos: 299.4 MiB)
verify: OK (0 pruebas con fallo, 916 s)

$ npx vitest run --project pipeline-rc test/rc/sprites-compose      (por el cambio en compose-svg)
 × "2662 staticR f0: 72.95 %", "2622 staticR f0: 77.27 %"
```

`sprites-compose` falla en dos casos que fallan igual con el `compose-svg.ts` de `1f240ac` (comprobado
cambiando el fichero por esa versión y repitiendo esos dos sprites): no lo causa T9. Va al backlog.
Ojo con `pnpm test:pipeline -- tiles-composed` (el criterio del sprint): pnpm pasa el `--` a vitest y se
ejecuta todo `pipeline-rc`; lo lancé así una vez, lo paré y reescribió `assets-out/_build/census.json` con
el mismo contenido (26.416 ficheros). Al backlog.

Sin `TODO` nuevos, sin tests saltados ni `@ts-ignore`.

## Pendiente

- T2 a T8 y T10 (encargo arriba, en la sección T9 para T10 y en el sprint).
$ npx vitest run --project world
 Test Files  12 passed (12)
      Tests  50 passed (50)

$ pnpm check
Checked 569 files in 387ms. No fixes applied.
✔ no dependency violations found (542 modules, 1910 dependencies cruised)
 Test Files  126 passed (126)
      Tests  797 passed (797)

$ pnpm test:ui
  ok 14 [ui] › world-host: replay of the actors showcase draws actors and names on hover (2.7s)
  ok 17 [ui] › world-perf: map 10000 with 40 animated actors (30.0s)
  17 passed (2.2m)

$ pnpm --filter @dc/world-review capture s13-
s13-7411-showcase: ok ... 8 actores, sprites 20.5 MiB (14 páginas), avisos 0, consola 0
s13-10000-actors40: ok ... 75.0 fps (... GTX 1050 Ti ...), 40 actores, sprites 30.8 MiB (17 páginas)

$ node sprints/_decisiones.cjs . && node sprints/_decisiones.cjs . --check
docs/decisions.md al día
```

Los 11 checks nombrados de T6 están en `packages/world/test/ActorView.test.ts` con su nombre exacto.
Sin `.skip`, `.only`, `@ts-ignore` ni `TODO` nuevos.

### Pendiente y dudas

- T8 compara con el Flash: posición de las etiquetas (la base usa `boundsPx` de toda la animación y
  algunas quedan altas: recaudador, prisma), cara del jinete en las direcciones espejadas, ocho
  direcciones de `Dcuno`.
- `actors-showcase.jsonl` es SINTÉTICO (formatos del sprint); T8 lo sustituye por líneas de los
  goldens de T7.
- Seguidores con forma `line` y escoltas de Frigost: lógica probada en T4 y en la capa, sin captura
  (no hay un gfx de escolta claro en la réplica).

### Encargo para T7 (e2e contra Demonis, pendiente de servidor)

Sin cambios respecto al sprint: `tools/bot/e2e/sprint13-actors.e2e.ts` con `dctest1` (admin) y
`dctest2`; `BATP 7411 311` y actor propio en la 311 con su `classId`; alta y baja del personaje de
`dctest2` (`BATP 7411 296 <pj>` y `BATP 10000 400 <pj>`); recorrido 10000, 6, 4 y 8954 contando actores
por `kind` sin ningún `malformed`; goldens `fixtures/golden/actor/enter.jsonl` y `change.jsonl`
(formato C9, anonimizados) y su check en `protocol`; `resetCharacter()` de las dos cuentas. Añadido de
T6: con los goldens, sustituir el `GM` SINTÉTICO de `fixtures/scenarios/actors-showcase.jsonl` por
líneas reales del 7411 (o dejar el sintético y añadir un `actors-golden.jsonl`) y pasar `pnpm test:ui
-- world-host` con él; si algún `GM` real trae un tipo o un gfx sin assets, la silueta de reserva y su
aviso lo dirán en la consola.

## T10: objetos compuestos en el renderer del mapa

Ejecutor: orquestador (Opus 5.5), en la sesión en la nube del 13-oct-2026, sobre los WIP `0166791`
(índice en `TileLibrary`) y `64f557b` (`rootFrame` de `PartsClip`), que quedaron sin verificar el 12-oct.

### Qué se hizo

| Fichero | Cambio |
|---|---|
| `packages/assets-runtime/src/tiles.ts` | Paso 1 (WIP `0166791`): `ready()` lee `tiles/composed/index.json` (404 = ninguno) y marca `TileInfo.composed`. Solo formato (biome) |
| `packages/world/src/map/MapRenderer.ts` | Paso 2: `MapRendererOptions.sprites`; `preloadMap(map, tiles, owner, sprites)` quita los compuestos de `tiles.load` y pide `loadAnims("object", id, ["_root"], owner)`, con los horneados de reserva si falta la meta; un objeto compuesto (capa 1 o 2) es un contenedor con las transformaciones de §5 y el `PartsClip` dentro, arrancado en `t = 0` y avanzado en `tick`. Paso 3: `GDF` con `rootFrame = index - 1` en un `anim_loop`; un `anim_child` no cambia |
| `packages/world/src/sprite/PartsClip.ts` | `PlayOptions.rootFrame` (WIP `64f557b`): raíz parada y subs animadas |
| `packages/world/src/actors/animPlayer.ts` | `skipFrames` y salto O(1) de `advance` en pistas sin eventos (un clip arrancado en `t = 0` se pone al día de una hora de sesión sin recorrer 216.000 frames por sub) |
| `packages/world/src/WorldView.ts` | `preloadMap` y `MapRenderer` reciben `sprites`; el dueño de la escena se suelta en las dos bibliotecas |
| `apps/desktop/e2e/world-perf.spec.ts` | Criterios de T10 en el caso de 15 animados: `sprites` por debajo de 64 MiB y `vídeo + sprites` por debajo de 600 MB |
| `packages/world/README.md` | §12 (dueños con `sprites`) y §15.14 («Implementación (T10)») |
| Tests | `MapRenderer: composed object uses PartsClip and skips baked pages` (nuevo); `animPlayer: timeline without events jumps like the frame loop` (nuevo); `fakeTiles` registra los ids de `load`; `fakeSprites` admite metas extra y `composedJson` |

Paso 4 (máscaras `clip`): sin código nuevo, la máscara de alfa del `PartsClip` de T6 basta.

### Checks

```
$ pnpm vitest run packages/world/test/MapRenderer.test.ts packages/world/test/actors/animPlayer.test.ts
 ✓ MapRenderer: objetos compuestos (sprint 13, T10) > MapRenderer: composed object uses PartsClip and skips baked pages
 ✓ animPlayer (sprint 13, T4) > animPlayer: timeline without events jumps like the frame loop
$ pnpm vitest run packages/assets-runtime/test/tiles.test.ts
 ✓ tiles: composed index marks TileInfo
$ pnpm check
 biome, tsc --noEmit y dependency-cruiser en verde
 Test Files  1 failed | 125 passed (126)
      Tests  1 failed | 799 passed (800)
 FAIL |oracle-proxy| test/proxy.test.ts > proxy forwards server messages byte-exact and records them
```

El fallo de `oracle-proxy` no era de T10 (fallaba igual sin los cambios, 5 de 5 en la nube): el test
cerraba el cliente en cuanto el registro tenía 3 líneas de entrada, pero el proxy registra cada línea
antes de reenviarla, así que `msg uno\0msg dos\0` podía no haber llegado al cliente. Arreglo: esperar
también a que el cliente tenga todos los bytes esperados antes de cerrarlo; la expectativa no cambia.

```
$ pnpm vitest run --project oracle-proxy        (antes, 5 ejecuciones)
      Tests  1 failed | 18 passed (19)
$ pnpm vitest run --project oracle-proxy        (después, 5 ejecuciones)
      Tests  19 passed (19)
$ pnpm check
 Test Files  126 passed (126)
      Tests  800 passed (800)
```

### Pendiente de T10 (necesita el PC del usuario)

La sesión en la nube no tiene `assets-out/` (no versionado), los SWF, Electron con GPU ni Demonis:

- `pnpm test:ui -- world-perf`: anotar `vídeo` y `sprites` del caso de 15 animados (previsto: unos 290
  MiB de biblioteca; el 242 y el 591, 6,4 MiB de páginas de piezas) y los fotogramas.
- `tools/world-review compare` de los 5 mapas del sprint 12 sin cambios (no usan objetos compuestos).
- Una mirada a un mapa real con el 242 (o el `world-review` con `--animated`) para ver que la pieza
  queda en el ancla del horneado y que sus subs se mueven.

## Pendiente

Todo lo que queda es **en local** (la sesión en la nube del 13-oct-2026 no tiene Demonis, SWF ni GPU;
`AGENTS.md`, «Sesiones en la nube»). Orden propuesto al retomar en el PC:

1. `pnpm install` y `pnpm check` en la rama `claude/inspiring-cerf-yu6rll` (verde en la nube, 800 de 800).
2. Medidas de T10 (sección T10, «Pendiente de T10»): `pnpm test:ui -- world-perf` y `tools/world-review
   compare` de los 5 mapas del sprint 12.
3. T7 contra Demonis (encargo en la sección T6).
4. T8 con las capturas del Flash del usuario.

- T7 (encargo en la sección T6), T8 y las medidas de T10 (sección T10).
- El sprint pasa a `HECHO` con T8 aprobada (capturas del Flash del usuario, como en el sprint 12).

## T7: e2e de actores contra Demonis (17-oct-2026)

Ejecutor: orquestador (Opus 5.5) en la máquina Linux, contra el Docker de `../server` (game Kotlin =
Java 1.8.102). `tools/bot/e2e/sprint13-actors.e2e.ts` con los tres checks nombrados; con
`DC_RECORD_GOLDEN=1` graba los goldens.

```text
$ DC_RECORD_GOLDEN=1 pnpm vitest run --project e2e sprint13
actores por mapa y tipo: {"4":{"player":1,"monsterGroup":1},"6":{"player":1,"monsterGroup":3},
  "7411":{"player":1,"npc":3},"8954":{"player":1,"monsterGroup":1},"10000":{"player":1,"monsterGroup":3}}
 ✓ sprint13: own actor present after GDK
 ✓ sprint13: other hero added and removed
 ✓ sprint13: no malformed GM on 5 maps
$ pnpm --filter @dc/oracle-proxy start lint ../../fixtures/golden
OK 2 ficheros, 29 registros
$ pnpm vitest run --project protocol test/golden/golden.test.ts
Snapshots 2 written; Tests 8 passed      # actor/enter.jsonl y actor/change.jsonl sin malformed
$ pnpm check
Tests 810 passed
```

Desviaciones:

- Los goldens `fixtures/golden/actor/*.jsonl` salen del bot contra el servidor Kotlin, no del oráculo
  con el cliente Flash (el encabezado de `INDEX.md` dice T5 del sprint 01 porque lo escribe
  `oracle-proxy index`). Son líneas `in` reales del servidor; el lado del cliente no aparece.
- Los recuentos dependen de la BD viva (grupos de monstruos que reaparecen): el test no los fija,
  solo los imprime y exige cero `malformed`.
- Añadido de T6 sin hacer: sustituir el `GM` sintético de `actors-showcase.jsonl` por líneas reales
  y pasar `pnpm test:ui -- world-host` necesita Electron con ventana y los assets (`assets-out/`), que
  esta máquina no tiene. Queda para la sesión en el PC con GPU, junto con T8 y las medidas de T10.
