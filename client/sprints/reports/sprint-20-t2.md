# Sprint 20, T2: capturas de Héroes, intercambio e inventario

Estado: HECHO (todo capturado salvo lo anotado en «No capturado»). Ejecutor: Sonnet 5.5.

## Cómo se grabó

- Script versionado: `tools/bot/scripts/record-sprint20.ts` (pasos `read rate grant prepare refused world-follow
  sets-consumables quests commands quest-sync transfer inventory fight controlinvo`) con utilidades en
  `tools/bot/scripts/sprint20-lib.ts`. Se lanza desde `client/` con
  `pnpm exec tsx tools/bot/scripts/record-sprint20.ts [paso ...]` (sin argumentos, todos).
- Tres sesiones `h1` = `dctest1`/Dcuno (id 38), `h2` = `dctest2`/Dcdos (39), `h3` = `dctest3`/Dctres (40), cada una
  con `YHQE1` justo después de entrar. Líneas crudas en C9 (anonimizado con `anonymizeRecord`, `ch: "game"`), sin
  la consola de admin (`BA`/`BAT`). No hay parsers nuevos.
- Cuenta GM: `dctest1` (Dcuno, `groupe = 1`). Es la única; las otras dos no pueden usar comandos `BA`.
- Cada paso abre su propio equipo y al terminar manda `PV`, `.resetmaitre` y `resetCharacter()` de los tres.
  `openTeam` repite hasta 3 veces el login si se cierra justo tras otro uso de la cuenta (problema conocido).
- Sintaxis admin comprobada en `server/game/src/command/CommandAdmin.kt` (el Kotlin conserva los mismos
  comandos que el Java; solo los textos de respuesta están en español): `ITEM <plantilla> <cantidad> [nombre]`
  (`:2123`), `SPAWN <idMonstruo>,<nivelMin>,<nivelMax>` (`:2504`, con `spawnGroupOnCommand`), `ENDFIGHT 0|1`
  (`:1815`), `TP <mapa> <celda|-1> [nombre]` (`:500`; con `-1` elige una celda libre al azar y con el maestro
  arrastra a sus seguidores: `teleportWithFollowers`), `ADDQUEST/DELQUEST <misión> <nombre>` (`:3612-3680`),
  `LSPELL <hechizo> [nombre]` (`:2298`). Chat: `.groupe` (`CommandPlayer.kt:938`; solo agrupa a los de la misma IP),
  `.tp` (`:996`), `.maitre` (`:1234`), `.resetmaitre` (`:845`), `.controlinvo` (`:1310`).

## Ficheros grabados

| Fichero | Líneas | `in` | Contenido |
|---|---|---|---|
| `fixtures/golden/heroes/read.jsonl` | 102 | 86 | `read` de las tres fuera de pelea; de la principal en colocación, en el turno de un monstruo, en su turno (`pa`/`pm` no nulos) y tras la pelea |
| `fixtures/golden/heroes/read-rate.jsonl` | 8 | 3 | `read` respondido, segundo `read` a < 400 ms sin respuesta, tercero con hueco respondido, dos seguidos con uuid propio (solo contesta el primero) |
| `fixtures/golden/heroes/grant-group.jsonl` | 34 | 28 | `grant group` a 2 y los `group` de cada una con `PCK`, `PL`, `PM+` y `PR`; `read` final con `group:[38,39,40]` |
| `fixtures/golden/heroes/prepare.jsonl` | 102 | 73 | plan completo: `group`, `travel` (h3 empieza en otro mapa), `unfollow`, `follow`, `loot-on`, y repetidos `follow` (`already`) y `loot-off`; `read` previo y final |
| `fixtures/golden/heroes/refused.jsonl` | 79 | 52 | seq repetido y menor, uuid repetido (igual y distinta petición), sin grant, acción desconocida, grant con 0 ids y con acción mala, grant caducado (31 s), `follow` sin grupo, `follow` en otro mapa, grant consumido, grant de otra acción, maestro destinatario |
| `fixtures/golden/heroes/world-follow.jsonl` | 18 | 9 | `world-follow` `0`, `1`, `legacy` y uno inválido, con `read` tras cada uno |
| `fixtures/golden/heroes/sets-consumables.jsonl` | 8 | 4 | `sets` y `consumables` de Dcuno (pan de Amakna, plantilla 468) y de Dcdos (vacío) |
| `fixtures/golden/heroes/quests.jsonl` | 10 | 5 | diario de Dctres con 13 misiones: página 0 (10), página 1 (3), página 2 ausente (error), token malo (error) y diario vacío |
| `fixtures/golden/heroes/commands.jsonl` | 100 | 88 | `.tp` y `.maitre` sin grupo, `.groupe` (y repetido), `.tp`, `.maitre` (y repetido), `.resetmaitre`, con sus `BN`, `cs`, `PIE` |
| `fixtures/golden/heroes/quest-sync.jsonl` | 67 | 52 | diálogo de la principal con el PNJ, `YHQ`, reenvío desde las otras dos y respuestas (ver abajo) |
| `fixtures/golden/heroes/controlinvo.jsonl` | 69 | 62 | extra: pelea con `.controlinvo` e invocación de Tofu de Dcdos; llegan `AI-2` y `Aa-2` (ver «Pregunta abierta 1») |
| `fixtures/golden/exchange/hero-transfer.jsonl` | 46 | 40 | `ITEM` de dos pilas a Dcdos, y `ER1`, `ERK`, `EA`, `ECK1`, `EMO+` x2, `EMKO`, `EmKO`, `EK0`, `EK`, `EK1`, `EV`/`EVa`, `OAKO`/`OR` posteriores |
| `fixtures/golden/item/inventory-basic.jsonl` | 127 | 108 | entrada con `ASK` con objetos, `OQ`, `OAKO`, intentos `OM`, `OQ` por borrado parcial y `OR` por borrado total, `Ow` |
| `fixtures/scenarios/sprint20-fight-3.jsonl` | 737 | 659 | tres sesiones desde el login: `YHQE1`, plan de cinco etapas, pelea PvM, tres turnos (uno de cada sesión), `ENDFIGHT 1`, `GE` y `GC1` de vuelta al mapa |

`oracle-proxy lint fixtures`: `OK 50 ficheros, 3274 registros`. `pnpm check`: en verde (1648 tests). El snapshot de
`packages/protocol/test/golden/__snapshots__/golden.test.ts.snap` se escribe solo al ejecutar `pnpm check` con los
ficheros nuevos y reordena todo el fichero (unas 20 000 líneas); **no se ha commiteado** para no chocar con T3 y T4,
que lo regenerarán cuando existan sus parsers. `fixtures/golden/INDEX.md` lleva las filas nuevas añadidas a mano
(regenerarlo entero reescribe filas ajenas).

## Hallazgos que cambian la spec

1. **Los textos del servidor Kotlin son una mezcla de español y francés**, no solo francés. `messages.ts` (T3) tiene
   que cubrir los dos idiomas. Mensajes vistos en las capturas (estado | texto):
   - `confirmed`: «Plan autorizado durante 30 segundos», «Grupo unido», «Preferencia de seguimiento recibida»,
     «Carte du maître rejointe (sans coût)», «Seguimiento y entrada en combate activados hacia <nombre>»,
     «Botín intercambiable hacia el maestro», «Botín conservado por este personaje».
   - `already`: «Déjà sur la carte du maître», «Suivi actuel compatible», «Seguimiento ya activo», «Maestro del plano»
     (sic, con «plano»), «Ya en este grupo» (por código; no apareció en las capturas).
   - `refused`: «Secuencia caducada ; ninguna repetición», «Autorización ausente, caducada o ya consumida»,
     «Acción o parámetros no autorizados», «Destinataires invalides», «Plan inválido», «Mismo grupo requerido»,
     «Mismo mapa requerido para el seguimiento», «Personnage indisponible» (muerto o sin celda), «Ya en otro grupo ;
     ninguna salida automática», «Grupo completo» (por código).
   - `uncertain`: «Recibo incompatible o acción aún en curso ; ninguna repetición».
   - `error` JSON: «Respuesta no disponible ; no repetir automáticamente» (también para `quests` con página ausente,
     token malo o caducado; no distingue la causa). En `unavailable` del propio personaje: «Personaje desconectado»,
     «Personnage en combat», «Personaje ocupado», «Personnage indisponible».
   - `sets`: «Ensembles natifs relus»; `consumables`: «Consommables autorisés relus»; `quests`: «Journal natif en lecture
     seule».
   - `cs` de `YHQ` (en español): «Misión Héroe sincronizada con tus propios prerrequisitos y recompensas.», «Misión Héroe
     sin cambios : misión ya tomada, terminada o aún no comenzada.», «Misión Héroe sin cambios : prerrequisitos no
     cumplidos o acción ya efectuada.» y «Misión Héroe no sincronizada : personaje no disponible o lejos del PNJ.».
2. **`world-follow` y `read`**: por defecto `worldManaged:false, worldFollowing:true`. Tras `0`: `true,false`; tras `1`:
   `true,true`; tras `legacy`: `false,true` (igual que el defecto). Un valor distinto de `0`, `1`, `legacy` devuelve `refused`.
3. **`grant` de `group` y `follow` de otro mapa**: el rechazo del `follow` en otro mapa solo sale si ya están en el mismo
   grupo («Mismo mapa requerido para el seguimiento»); sin grupo sale antes «Mismo grupo requerido».
4. **Un `read` seguido de otro a < 400 ms**: el segundo no recibe respuesta (confirmado). Los `uuid` repetidos devuelven
   el recibo guardado (misma petición) o `uncertain` (otra).
5. **El diario (`quests`) solo carga las misiones que el personaje tiene**; paginación de 10 (13 misiones = 2 páginas).
   `quests||0` (token vacío) crea la foto; página 1 con ese token devuelve el resto; página inexistente, token malo o
   caducado dan el JSON de error genérico.
6. **El intercambio mantiene los guid**: las pilas pasan con el mismo guid decimal (`OAKO834ce~…` al receptor, `OR` al
   donante); no hay `OQ` si se pasa la pila entera. Orden observado tras `EK` del receptor: al donante `OR`, `OR`, `Ow`, `As`,
   `ZPR`, `EVa`; al receptor `EK140`, `OAKO` x2, `Ow`, `As`, `ZPR`, `EVa`.
7. **`ER1` desde Dcdos hacia Dctres (no staff, mismo mapa)** funcionó; no se capturó `ERE`.
8. **`OM` de equipar no tiene efecto ni respuesta** con un personaje de nivel 1 o 2: probado con amuleto 39 (pos 0), anillo
   118 (pos 2), botas 297 (pos 5) y capa 677 (pos 7); el servidor solo manda `Ow`, `As`, `ZPR` (y `Oa`, `OT` al desequipar)
   y el objeto sigue en la mochila (un `Od` posterior lo borra, lo que no se puede con un objeto equipado). Por eso
   `inventory-basic.jsonl` no lleva ningún `OM` de entrada. Ver `docs/server-issues.md`.

## PNJ de misión (paso 2)

| Dato | Valor |
|---|---|
| Mapa | 10305 (Incarnam, `-3,3`) |
| Celda del PNJ | 277 (`orientation` 1; en el mapa su id de actor es `-2`) |
| Plantilla | 876 (`gfx` 9059, `extraClip` 4 = misión disponible) |
| Pregunta inicial | 3772 («Essaie donc, tu ne peux pas perdre !»), condición `QE!188` |
| Respuesta | 3400 («Je vais lui voler dans les plumes.»), acción 40 con argumento 188 |
| Misión | 188 «Battre le blé.» |
| Paquetes | `DC-2` → `DCK…`/`DQ3772\|…`; `DR3772\|3400` → `YHQ\|38\|<ticket>`; luego `DV` |

Secuencia grabada: ronda 1 con Dcdos en el mapa del PNJ y Dctres en el 10000. Dcdos recibe `Im054;188`, `DV`, `DV` y `cs`
«sincronizada»; Dctres, `cs` «no sincronizada». El mismo ticket reenviado y un ticket inventado no reciben respuesta
alguna. Ronda 2 (tras `DELQUEST 188` de la principal y con Dctres ya en el mapa, con un `read` suyo antes): Dcdos recibe
«sin cambios» (ya tiene la misión) y Dctres, `Im054;188`, `DV`, `DV` y «sincronizada».

## Monstruo de la pelea (paso 4)

- Larve Bleue (monstruo 31, grado de nivel 2, 10 PdV, `SPAWN 31,2,2`). El `SPAWN` lo deja en la celda de quien lo
  lanza (la 314 del mapa de casa 10298) y se ataca con `attackGroup`.
- Tiempos medidos (ms desde la salida de `YAC`, primer envío de la principal tras el `SPAWN`; ejecuciones distintas): las
  secundarias reciben `GJK` entre 3 y 12 ms después, **antes** que la propia principal (que lo recibe entre 8 y 17 ms
  después). Orden típico: h2, h3, h1. Cada secundaria recibe además `Gt<id>|+<id>;<nombre>;<nivel>` de las demás.
- Las secundarias **no hacen nada** para entrar: el servidor las coloca solo (`GIC` ya con sus celdas) y la pelea
  empieza para todas en cuanto la principal manda `GR1` (a los ~1,5 s de colocarse). El turno de cada una llega por su
  propio socket (`GTS<id>`); en la captura el orden fue monstruo, h1, h3, h2 y cada sesión mandó su `Gt` (pasar turno).
  Mover a la principal en la colocación choca con la celda de una esclava: no se coloca.
- `ENDFIGHT 1` desde la principal cierra la pelea para las tres (`GE`, `GC1`).

## Pregunta abierta 1: `AI`/`Aa` con `.controlinvo`

Sí llegan al dueño. Con `.controlinvo` activo y Dcdos (que aprende `LSPELL 34`, Invocación de Tofu) invocando en una
pelea: al lanzar llega `GA;300;39;34,313,…` y `GA;181;39;+313;1;0;-2;Tofu;…` (actor `-2`), y al empezar el turno de la
invocación (`GTS-2|60000|1`) llegan `AI-2` y `Aa-2` al dueño, tras su propio `GTF39`. Está en `controlinvo.jsonl`.

## No capturado

- `ERE` (error de petición de intercambio) y `OM` con respuesta (ver hallazgo 8).
- `sets` con conjuntos rápidos (los personajes de test no tienen ninguno; `sets:[]`), `quickset` y `consume`.
- Una pelea de las secundarias con acción propia (hechizos o movimiento); solo pasan turno.
- `YHT` en pelea de las secundarias (el `read` de pelea se grabó con la principal).

## Trampas encontradas

- `ADDQUEST 190` («Un décès temporaire») deja al personaje con `deadInformation = 1,…` sin ser fantasma: `RES` no lo
  revive (`setAlive` exige `isGhost`) y `read` dice `worldBusy:"Personnage indisponible"` hasta reiniciar el game con
  la fila corregida. No usar la 190 en el script (ya está fuera de la lista de misiones del diario).
- Las peleas dan XP, kamas y botín: Dcdos y Dctres subieron al nivel 2. Al terminar se restauró por SQL (parando antes
  `demonis-game` para que no lo sobrescriba): nivel 1, xp 0, kamas 0, `capital` 0, `spellboost` 0 y hechizos
  `141;1;c,142;1;d,143;1;b` en Dcdos y Dctres, y kamas 2254 en Dcuno. **No se restauró** el XP de Dcuno (nivel 9, xp 16116)
  ni los objetos de botín (unos pocos en cada uno, de ids altos).
- `LSPELL 34` dejó el hechizo en Dcdos; se quitó por SQL.
- Dcdos y Dctres no pueden usar la consola `BA`; todo lo admin sale por `h1`.
