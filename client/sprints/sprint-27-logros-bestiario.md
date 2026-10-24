# Sprint 27: Demonis: logros, bestiario y enciclopedia

| Campo | Valor |
|---|---|
| Ejecutor principal | SONNET (parsers `ZHA`, cola de comandos de chat, conversión de XML a JSON y selectores; ventanas Logros y Enciclopedia con maqueta cerrada) |
| Revisión | SONNET por tarea en T6, T7 y T8 (criterio visual); las tareas de spec cerrada pasan directas con sus checks en verde; OPUS final del sprint |
| Depende de | 26 (`HECHO`); usa el sistema de diseño del 15, el chat y `say` del 16, los objetos y `describeItemEffects` del 21, la conversión de datos del 06 y la exportación de formas del 07 |
| Carril | Serie |
| Acerca al modo Héroes | No. Los logros son por sesión (`sessionId` explícito) y el panel Héroes no los usa; el bestiario es un dato estático compartido |

## Objetivo

Al terminar, cada sesión guarda en `game-core` el estado de logros que manda el servidor
(`ZHA|N`, `ZHA|L2`, `ZHA|D`, `ZHA|R`, `ZHA|P`) y puede pedir listas, detalle, recompensas y
seguidos con el comando de chat `.succes`, a través de una cola de comandos que respeta el
antiflood del canal general. La app muestra la ventana Logros (categorías, búsqueda, filtro de
estado, lista paginada, detalle, cofre de recompensas y hasta 3 seguidos guardados en local) y la
ventana Enciclopedia (bestiario de 1 440 monstruos con filtros, grados, estadísticas,
resistencias, drops nativos y SmartLoot, localización; y cuatro pestañas de objetos). Ambas se
abren desde un menú «+» nuevo en el banner. El bestiario sale de los XML de Demonis convertidos a
JSON en el pipeline y se carga por ficha bajo demanda. Se comprueba con goldens, tests unitarios
y de componente en `pnpm check`, el e2e `sprint27` contra Demonis y capturas Playwright aprobadas.

## Contexto mínimo

Regla general: antes de crear un parser, busca su prefijo en `PACKET_TABLE`; antes de crear una
etapa del pipeline, mira `pnpm pipeline --help`. Si el 06 o el 07 ya convierten algo de
`demonis/`, esta tarea se limita a comprobar el formato de este sprint y a completar lo que falte.

### Ampliaciones de contratos

- **Ampliación de C3**: familia `demonis`, kinds `demonis.achievementCount` (`ZHA|N`),
  `demonis.achievementList` (`ZHA|L2`), `demonis.achievementDetail` (`ZHA|D`),
  `demonis.achievementRewards` (`ZHA|R`), `demonis.achievementPinned` (`ZHA|P`). Emisor
  `out.demonis.achievementCommand(args: AchievementArgs): string` que devuelve el **texto del
  comando** (`.succes …`), no la línea de red: la línea la arma la cola de comandos (T2).
- **Ampliación de C4**: `DemonisState.achievements: AchievementsState` (T3). Intenciones nuevas
  en `intents/achievements.ts` y la intención genérica `runCommand { text }` en
  `intents/commands.ts` (T2).
- **Ampliación de C2**: `StoreKey` gana `"demonis.achievements"` (seguidos por servidor y
  personaje). Solo se añade a la lista blanca; nada cambia en las claves existentes.
- **Ampliación de C6**: rutas nuevas bajo `assets-out/demonis/` (ver «Salida del pipeline»).
- **Ampliación de C8**: componentes `AchievementsWindow`, `EncyclopediaWindow`, `PlusMenu`,
  `PinnedAchievements`, todos con `sessionId` explícito salvo `EncyclopediaWindow` (dato
  estático; recibe `sessionId` solo para el nivel del personaje en los filtros).

### Comando `.succes` (VERIFICADO `feature/achievements/AchievementRuntime.java:184-202`)

- Se envía como chat general: `BM*|.succes <args>|` (formato de `say` del sprint 16,
  `GameClient.java:2236-2273`). El servidor corta el mensaje en el primer `|`
  (`AchievementRuntime.java:185`), compara con `(?is)^\.succ(?:es|ès)(?:\s.*)?$` y trocea con
  `split("\\s+", 5)`. Si es comando, responde `BN` (`GameClient.java:2270-2273`).
- **Antiflood doble**: el canal `*` descarta todo mensaje (también los comandos) que llegue a
  menos de 500 ms del anterior y responde `M10` (`GameClient.java:2262-2266`); además
  `AchievementRuntime` ignora **en silencio** un `.succes` a menos de 150 ms del anterior
  (`:190`). Dos peticiones seguidas sin espera pierden la segunda sin respuesta útil.

| Args | Respuesta | Fuente |
|---|---|---|
| ninguno | `ZHA|N`, después `ZHA|L2` de página 0, categoría 0, filtro 0 | `:196-199`, `:205-218` |
| `<page> <category> <filter>` | `ZHA|N` y `ZHA|L2` | `:198-199` |
| `<page> <category> <filter> <queryUrlEncoded>` | ídem con búsqueda; el servidor hace `URLDecoder.decode` (UTF-8, `+` = espacio) | `:199` |
| `voir <id>` | `ZHA|D` | `:197`, `:219-224` |
| `recuperer <id>` | mensaje `cs` y después `ZHA|N` + `ZHA|L2` de página 0, categoría 0, filtro 0 | `:195` |
| `recompenses` | `ZHA|N` y `ZHA|R` con resumen vacío | `:192`, `:163-167` |
| `lot <id,id,…>` | `ZHA|N` y `ZHA|R` con resumen `"<a> récupérée(s) · <b> déjà récupérée(s) · <c> indisponible(s) · <d> erreur(s)"` | `:193`, `:168-176` |
| `suivis <id,id,id>` | `ZHA|P` | `:194`, `:177-181` |

- Límites: `page` 0..999, `filter` 0..7, `category` 0..(número de categorías - 1); fuera de rango,
  el servidor responde con el mensaje de error genérico de `:200`. Listas de ids: `[1-9][0-9]{0,8}`
  separados por coma, como mucho 256 en `lot` y 3 en `suivis` (`AchievementPresentation.java:21-26`).
- **Mensaje de chat de 200 caracteres** como máximo (regla de `say`, sprint 16). Un `lot` largo
  se parte en varios comandos de ≤ 200 caracteres (T2).
- Filtros (`AchievementPresentation.java:13-19`): 0 todos; 1 no empezados; 2 en curso;
  3 terminados sin reclamar; 4 reclamados; 5 terminados o reclamados; 6 próximos (no terminados y
  ≥ 75 %); 7 de misión.
- Reclamar falla con «Récupération indisponible…» si el personaje está en combate, en
  intercambio o en el mapa 13000 (`:146`).
- Sin `achievements/enabled` en el servidor, cualquier `.succes` responde por chat
  `Le système de succès n'est pas activé.` (`:189`). En el docker local está activado
  (comprobado: `/app/achievements/enabled` existe).
- Al entrar al mundo el servidor manda `ZHA|N` (`client/Player.java:2549` →
  `AchievementRuntime.join` → `available`). Al desbloquear un logro manda por `cs`
  `<b>Succès débloqué :</b> <nombre>`, seguido de la raya U+2014 y `<n> points. Ouvrez .succes pour la récompense.`, y un
  `ZHA|N` nuevo (`:72-73`).

### Paquetes `ZHA` (VERIFICADO `AchievementRuntime.java:159-224`)

Todos los textos van con `enc(s) = URLEncoder.encode(s, UTF-8).replace("+", "%20")` (`:182`):
un `+` literal del texto llega como `%2B` y los espacios como `%20`. Decodificar con
`decodeURIComponent` tras cambiar `+` por espacio (`decodeJavaUrl`, válido también para los
paquetes que no reemplazan `+`).

| Paquete | Formato | Ejemplo |
|---|---|---|
| `ZHA|N` | `ZHA|N|<charId>|<nº reclamables>` | `ZHA|N|7|4` |
| `ZHA|L2` | `ZHA|L2|<charId>|<page>|<pages>|<category>|<filter>|<enc categorías>|<enc resumen>|<puntos>|<enc query>` seguido de 0 a 7 entradas `|<id>;<enc nombre>;<estado>;<hechos>/<total>;<nivel>;<puntos>;<sourceId>;<enc desc>;<porcentaje>` | `ZHA|L2|7|0|26|1|0|Synth%C3%A8se~15~179~52%0AProgression~7~11~9|15%20%2F%20179%20termin%C3%A9s|52||3;D%C3%A9butant;3;1/1;10;1;3;Atteindre%20le%20niveau%2010.;100` |
| `ZHA|D` | `ZHA|D|<charId>|<id>|<enc nombre>|<estado>|<enc desc>|<enc objetivos>|<enc recompensa>|<enc alcance>|<enc condiciones>` | `ZHA|D|7|3|D%C3%A9butant|3|Atteindre%20le%20niveau%2010.|Atteindre%20le%20niveau%2010.%20%3A%2012%20%2F%2010|500%20XP%20%C2%B7%2030%20kamas%20%C2%B7%201%20points%20de%20succ%C3%A8s|Li%C3%A9%20au%20personnage|Valid%C3%A9%20%3A%20Atteindre%20le%20niveau%2010.` |
| `ZHA|R` | `ZHA|R|<charId>|<enc resumen>` seguido de `|<id>;<enc nombre>;<enc recompensa>` por cada logro terminado sin reclamar | `ZHA|R|7||12;Explorateur;300%20XP%20%C2%B7%2010%20kamas%20%C2%B7%202%20points%20de%20succ%C3%A8s` |
| `ZHA|P` | `ZHA|P|<charId>` seguido de `|<id>;<enc nombre>;<estado>;<enc líneas>` | `ZHA|P|7|12;Explorateur;1;Visiter%20Astrub%20%3A%201%20%2F%203` |

- Estado (`AchievementEngine.java:9`): 0 no empezado, 1 en curso, 2 terminado (reclamable),
  3 reclamado.
- Bloque de categorías: líneas separadas por `\n` (tras decodificar), cada una
  `<nombre>~<terminados>~<total>~<puntos>`. La primera es siempre `Synthèse` (todas); el índice
  de línea es el número de categoría que se manda en el comando (`categories()`, `:203`).
  Categorías del catálogo local (184 entradas activas): Progression 11, Donjons / Boss 14,
  Monstres 39, Méta-succès 1, Métiers 99, Exploration 12, Demonis 8.
- Objetivos y líneas de seguidos: `<label> : <valor> / <cuenta>` separados por `\n`.
- El porcentaje de cada entrada es `floor(100 * media(min(1, valor/cuenta)))` (`AchievementPresentation.java:9`).
- Las ids de entrada (`<id>`) y de personaje se tratan como enteros; `charId` debe coincidir con
  el personaje de la sesión (si no, el paquete se ignora y se anota en el registro de depuración).

### Iconos de logro y categoría (VERIFICADO en disco, regla de elección INFERIDA)

- `RC/demonis/achievements/<n>.swf` (76, iconos), `achievements/monsters/<n>.swf` (138),
  `achievements/artworks/<1..9>.{png,swf}` (ilustraciones de tarjeta de categoría),
  `achievements/categories/<-1..9>.{png,swf}` y `commands/success/succes_<slug>.png`
  (iconos de categoría: `tous`, `progression`, `donjonsboss`, `montres`, `meta-succes`,
  `metiers`, `exploration`, `demonis`) y `commands/success/coffre_recompenses.png`.
- Medido: de las 184 entradas del catálogo, 19 tienen `achievements/<sourceId>.swf`, 2 tienen
  `achievements/monsters/<sourceId>.swf` y 163 no tienen icono propio. Regla provisional de
  icono: `achievements/<sourceId>` → `achievements/monsters/<sourceId>` → icono de su categoría.
  La tarjeta de categoría usa `artworks/<i>` con `i` = índice de categoría (1 Progression …
  7 Demonis, el orden de `succes.png`).

### Bestiario (VERIFICADO leyendo los XML en disco)

`RC/demonis/bestiary/index.xml` (atributo `count="1440"`):

```xml
<bestiary schema="1" generated="2026-09-04T11:28:14.209Z" count="1440">
  <monster id="839" name="Abominable Yiti des neiges" min="60" max="80" type="Autre monstre"
           family="de nowel" areas="Zone arctique" zones="le donjon de Nowel"></monster>
```

`RC/demonis/bestiary/monsters/<id>.xml` (1 440 ficheros):

```xml
<monster id="4159" name="Glourséleste" gfx="2630" type="Boss" family="Non classé" portrait="portraits/2630.png">
  <locations><location kind="Région" name="Ile de Frigost"></location><location kind="Zone" name="…"></location></locations>
  <context enabled="true" multiplier="2" prospecting="true" pity="10"></context>
  <grade index="1" level="212">
    <stat name="Vie" value="56000" icon="pv"></stat> …
    <resistance name="Neutre" value="25" icon="rnp"></resistance> …
    <drop id="29290" name="Queue de Glourséleste" source="Classique" rate="10" pp="0" quantity="Non exposée"></drop>
    <drop id="29122" name="Amulette de Glourséleste" source="SmartLoot" rate="0.0617" pp="100" quantity="1–1"></drop>
  </grade> …
</monster>
```

- `type`: `Boss` 78, `Archimonstre` 286, `Autre monstre` 1 076. `location kind`: `Région` o
  `Zone`. 871 fichas tienen drops `SmartLoot`. `quantity` es texto libre (`Non exposée` o
  `a–b` con raya corta U+2013). `rate` es decimal con punto.
- Hay nombres con una barra invertida escapada antes del apóstrofo: `name="Aboub L\&apos;Antisocial"`
  (se decodifica a `L\'Antisocial`): el conversor quita la `\` que precede a `'`.
- Iconos de estadística en `bestiary/stats/<icon>.png` (21): `pv` Vida, `pa` PA, `pm` PM,
  `ii` Iniciativa, `lvl` XP base, `fo` Fuerza, `sa` Sabiduría, `in` Inteligencia, `ch` Suerte,
  `ag` Agilidad, `dmg` Daños, `pu` % daños, `so` Curas, `ic` Invocaciones, `rnp` Neutral,
  `rtp` Tierra, `rfp` Fuego, `rep` Agua, `rap` Aire, `epa` Esquiva PA, `epm` Esquiva PM. Las
  etiquetas de la UI salen de esta tabla (en español), no del atributo `name` (en francés).
- Retratos: 673 `bestiary/portraits/<gfx>.png`; el resto de monstruos no tiene retrato (estado
  «sin retrato»).
- `RC/demonis/encyclopedia/drops.xml`: `<drops><item id="39" />…</drops>`, 3 780 ids. Todos
  existen en `lang.items` (`I.u`). Reparto medido por supertipo `I.t[I.u[id].t].t`:
  1:175, 2:663, 3:184, 4:161, 5:160, 6:541, 7:45, 8:3, 9:1354, 10:185, 11:166, 12:24, 13:11,
  14:91, 18:2, 20:15.
- Pestañas de objetos (correspondencia **INFERIDA**, ver Preguntas abiertas): Equipos =
  supertipos 1, 2, 3, 4, 5, 7, 10, 11, 13; Consumibles = 6; Recursos = 9, 14; Cosméticos = 8,
  12, 18, 20.

### Salida del pipeline (ampliación de C6)

```
assets-out/demonis/bestiary/index.json            { schema:1, generated, count, monsters:[BestiaryIndexEntry] }
assets-out/demonis/bestiary/monsters/<id>.json    BestiaryMonster
assets-out/demonis/bestiary/portraits/<gfx>.webp  (sin cambios de tamaño; WebP calidad 90)
assets-out/demonis/bestiary/stats/<icon>.webp
assets-out/demonis/encyclopedia/items.json        { schema:1, items:[{ id, tab:"equipment"|"consumable"|"resource"|"cosmetic" }] }
assets-out/demonis/encyclopedia/sources.json      { "<itemId>": [[monsterId, "classic"|"smartloot", rate], …] }
assets-out/demonis/achievements/icons/<n>.webp, monsters/<n>.webp, artworks/<n>.webp, categories/<n>.webp
assets-out/demonis/commands/success/<slug>.webp
```

```ts
type BestiaryIndexEntry = { id:number; name:string; min:number; max:number;
  type:"boss"|"archi"|"other"; family:string; areas:string; zones:string; fold:string };   // fold = nombre+familia+áreas+zonas sin tildes y en minúsculas
type BestiaryMonster = { id:number; name:string; gfx:number; type:"boss"|"archi"|"other"; family:string;
  portrait:string|null;                       // "portraits/2630.webp" o null si el PNG no existe
  locations:{ kind:"region"|"zone"; name:string }[];
  context:{ enabled:boolean; multiplier:number; prospecting:boolean; pity:number } | null;
  grades:{ index:number; level:number; stats:{icon:string; value:number}[]; resistances:{icon:string; value:number}[];
           drops:{ id:number; name:string; source:"classic"|"smartloot"; rate:number; pp:number; quantity:string }[] }[] };
```

## Entregables

| Ruta | Qué es |
|---|---|
| `tools/pipeline/src/stages/demonis-bestiary.ts` | Etapa `demonis-bestiary` (XML a JSON, retratos e iconos a WebP, `items.json`, `sources.json`) |
| `tools/pipeline/src/stages/demonis-achievements.ts` | Etapa `demonis-achievements` (SWF y PNG de logros a WebP) |
| `tools/pipeline/test/unit/demonis-bestiary.test.ts`, `tools/pipeline/test/fixtures/demonis/**` | Tests con muestras pequeñas copiadas de `RC` |
| `fixtures/golden/demonis/achievements-*.jsonl` | Capturas reales (T1) |
| `fixtures/scenarios/sprint27-achievements.jsonl` | Escenario para réplica y capturas |
| `packages/protocol/src/util/javaUrl.ts` | `decodeJavaUrl`, `encodeJavaUrlQuery` (reutilizar si el 25 ya lo creó) |
| `packages/protocol/src/packets/demonis/achievements.ts` | Parsers `ZHA` y emisor del texto `.succes` |
| `packages/game-core/src/intents/commands.ts` | `runCommand` y `CommandQueue` |
| `packages/game-core/src/state/achievements.ts` | Reducer y selectores |
| `packages/game-core/src/intents/achievements.ts` | Intenciones de logros |
| `packages/game-core/src/bestiary/{types.ts,filter.ts,loader.ts}` | Tipos, filtros puros y carga bajo demanda vía `@dc/assets-runtime` |
| `packages/ui/src/panels/achievements/*`, `packages/ui/src/panels/encyclopedia/*`, `packages/ui/src/hud/PlusMenu/*` | Ventanas y menú «+» |
| `packages/ui/src/i18n/es.json` | Textos nuevos |
| `packages/ui/test/*.test.tsx`, `apps/desktop/e2e/visual/sprint27-*.spec.ts` | Componentes y capturas |
| `tools/bot/e2e/sprint27-achievements.e2e.ts` | E2E contra Demonis |
| `sprints/reports/sprint-27.md` | Informe |

## Tareas

### T1: capturas de logros (SONNET, captura con el bot y el oráculo)

- **Lectura:** `tools/oracle-proxy/README.md` (sprint 01); `docs/TESTING.md`; C9 de
  `docs/CONTRACTS.md`; este sprint, «Comando `.succes`» y «Paquetes `ZHA`».
- **Pasos:**
  1. Con el bot y `dctest1` (personaje GM de nivel ≥ 10 tras el sprint 21), envía en crudo, con
     al menos 600 ms entre cada línea: `BM*|.succes|`, `BM*|.succes 0 1 0|`,
     `BM*|.succes 0 0 7|`, `BM*|.succes 0 0 0 niveau|`, `BM*|.succes voir 3|`,
     `BM*|.succes recompenses|`, `BM*|.succes suivis 3,12|`.
  2. Si `ZHA|R` trae al menos una entrada, envía `BM*|.succes recuperer <id>|` con la primera y
     graba la respuesta (el logro queda reclamado para siempre en ese personaje: anótalo en el
     informe con su id).
  3. Graba también dos `.succes` a 100 ms de distancia y anota qué responde el servidor (se
     espera `M10` y ninguna `ZHA` para el segundo).
  4. Con el oráculo y el cliente Flash, abre la ventana de logros y pulsa una categoría y un
     detalle; graba las líneas `BM*|.succes …` que manda el loader. Si difieren del formato de
     este sprint (por ejemplo, sin `|` final), manda la grabación y lo anotas.
  5. Guarda, anonimizado según C9: `fixtures/golden/demonis/achievements-open.jsonl`,
     `-category.jsonl`, `-search.jsonl`, `-detail.jsonl`, `-rewards.jsonl`, `-pinned.jsonl`,
     `-claim.jsonl`, `-antiflood.jsonl`, y el escenario `fixtures/scenarios/sprint27-achievements.jsonl`
     (entrada al mundo + abrir + categoría 1 + detalle + recompensas).
- **Checks nombrados:** `node -e` que cuente líneas `"dir":"in"` con prefijo `ZHA|` por fichero
  (todas > 0 salvo `-antiflood`, que debe tener exactamente un `ZHA|L2`);
  `pnpm test -- golden` sigue en verde.
- **Test primero:** no.

### T2: cola de comandos de chat (SONNET, regla de antiflood con spec cerrada)

- **Lectura:** este sprint, «Comando `.succes`»; sprint 16, «Chat: formatos exactos» (envío,
  antiflood) y su `packages/game-core/src/intents/chat.ts`; `docs/CONTRACTS.md` C4.
- **Pasos:**
  1. Tests primero (rojo) con reloj falso, salida en el informe.
  2. `CommandQueue` por sesión en `intents/commands.ts`: `enqueue(text, opts?: { key?: string })`.
     Envía con la misma ruta que `say` (`BM*|<text>|`, sin datos de objetos) y comparte
     `ChatState.lastSendAt["*"]`: nunca envía si han pasado menos de `COMMAND_SPACING_MS = 550`
     desde el último envío a `*` (sea comando o mensaje). Si toca esperar, programa el envío con
     el `Clock` inyectado. FIFO.
  3. `key` deduplica: si ya hay un comando en cola con la misma `key` que aún no salió, se
     sustituye por el nuevo (así pedir varias páginas seguidas solo manda la última).
  4. Intención `runCommand { text, key? }`: el texto tiene que empezar por `.`; `|`, `ù`, `<` y
     `>` se rechazan (`{ ok:false, reason:"charset" }`); más de 200 caracteres →
     `{ ok:false, reason:"length" }`; si no, encola y devuelve `{ ok:true }`. `say` del sprint 16
     no cambia; solo lee el mismo `lastSendAt`.
  5. Ayuda pura `splitIdList(prefix, ids, max=200): string[]`: parte `"<prefix> " + ids.join(",")`
     en comandos de ≤ `max` caracteres sin cortar ningún id.
- **Checks nombrados:** `CommandQueue: spaces sends by 550ms`, `CommandQueue: waits after a general chat message`,
  `CommandQueue: same key replaces pending command`, `runCommand: refuses pipe and u-grave`,
  `runCommand: refuses over 200 chars`, `splitIdList: never splits an id`.
- **Test primero:** sí (aritmética de tiempos y regla de antiflood del servidor).

### T3: logros en el núcleo (SONNET, parsers y reducer con formato cerrado)

- **Lectura:** este sprint, «Paquetes `ZHA`» y «Comando `.succes`»; `docs/CONTRACTS.md` C3 y C4;
  goldens de T1; `packages/game-core/src/intents/commands.ts` (T2).
- **Pasos:**
  1. `decodeJavaUrl(s)` (`+` a espacio, después `decodeURIComponent`; una secuencia `%` inválida
     deja el texto tal cual) y `encodeJavaUrlQuery(s)` (`encodeURIComponent`) en
     `protocol/src/util/javaUrl.ts`.
  2. Parsers con comentario `AchievementRuntime.java:<línea>`: `demonis.achievementCount`
     `{ charId, claimable }`; `demonis.achievementList` `{ charId, page, pages, category, filter,
     categories:[{ name, done, total, points }], summary, points, query, entries:[{ id, name,
     state:0|1|2|3, done, total, level, points, sourceId, description, percent }] }`;
     `demonis.achievementDetail` `{ charId, id, name, state, description, objectives:[{ label,
     value, count }], reward, scope, conditions:string[] }`; `demonis.achievementRewards`
     `{ charId, summary, entries:[{ id, name, reward }] }`; `demonis.achievementPinned`
     `{ charId, entries:[{ id, name, state, lines:[{ label, value, count }] }] }`. Una línea de
     objetivo que no case con `^(.*) : (\d+) \/ (\d+)$` se guarda como `{ label: línea, value:0,
     count:0 }`. El prefijo `ZHA|L2|` debe ganar a `ZHA|L` en el despacho por prefijo más largo.
  3. `AchievementsState = { claimable:number|null, list: AchievementList|null, detail:
     AchievementDetail|null, rewards: AchievementRewards|null, pinned: AchievementPinned|null,
     lastSummary:string|null, requested:{ page, category, filter, query }|null }`. Un paquete con
     `charId` distinto del personaje de la sesión no cambia el estado.
  4. Intenciones (todas pasan por `runCommand`, con `key` indicada): `achievementsOpen {}`
     (`.succes`, key `ach.list`); `achievementsList { page, category, filter, query }`
     (`.succes <p> <c> <f>` y, si `query` no está vacío, ` <encodeJavaUrlQuery(query)>`; key
     `ach.list`; valida rangos: page 0..999, filter 0..7, category 0..categorías-1 si hay lista);
     `achievementDetail { id }` (`.succes voir <id>`, key `ach.detail`); `achievementRewards {}`
     (`.succes recompenses`, key `ach.rewards`); `achievementClaim { id }` (`.succes recuperer
     <id>`, sin key, rechazado en combate o en intercambio con `{ ok:false, reason:"busy" }`) y,
     tras él, reencola el `achievementsList` de `requested` (el servidor responde con la página 0
     de Synthèse); `achievementClaimAll { ids }` (`splitIdList(".succes lot", ids)`; máximo 256
     ids; sin key); `achievementPinnedRefresh { ids }` (`.succes suivis <ids>`, 1 a 3 ids, key
     `ach.pinned`).
  5. Seguidos: `pinnedStore` en `state/achievements.ts` con `load/save` sobre `window.dc.store`
     inyectado (clave `demonis.achievements`, valor `{ [serverId]: { [charId]: number[] } }`,
     como mucho 3 por personaje, sin repetidos). Funciones puras `togglePinned(list, id)`.
  6. Selectores: `selectAchievementCategories(state)` (con porcentaje `floor(100*done/total)`, 0
     si total 0), `selectAchievementPage(state)`, `selectClaimableBadge(state)`.
- **Checks nombrados:** `parses ZHA L2 with categories and seven entries`, `parses ZHA D objectives`,
  `parses ZHA R summary and empty list`, `decodeJavaUrl keeps encoded plus`,
  `ignores ZHA for another character`, `claim requeues current list`,
  `claim all splits into 200 char commands`, `togglePinned caps at three`, golden
  `demonis/achievements-*` en verde.
- **Test primero:** no (formato cerrado); los goldens van antes que el código por la regla 9.

### T4: bestiario y enciclopedia en el pipeline (SONNET, conversión de datos determinista)

- **Lectura:** este sprint, «Bestiario» y «Salida del pipeline»; `tools/pipeline/src/cli.ts`
  (sprint 05); `docs/research/03-pipeline-assets.md` §5.2 (fila `items`) y §8.4 (último punto).
- **Pasos:**
  1. Copia a `tools/pipeline/test/fixtures/demonis/` una muestra: `index.xml` recortado a 5
     monstruos (incluido `355` con `L\&apos;`), y `monsters/4159.xml`, `355.xml`, `839.xml`.
  2. Etapa `demonis-bestiary`: parser XML sin dependencias nuevas si es posible (si hace falta,
     `fast-xml-parser` a versión fija, anotada en `docs/versions.md`). Decodifica entidades XML,
     quita la `\` antes de `'`, convierte números, `type` a `boss|archi|other`, `kind` a
     `region|zone`, `source` a `classic|smartloot`, calcula `fold` (NFD sin marcas diacríticas y
     en minúsculas). Escribe con `stableStringify` (sprint 05).
  3. Retratos e iconos de estadística: PNG a WebP calidad 90 sin reescalar (sharp a versión fija
     si el 07 no dejó otra herramienta). `portrait` del JSON = `portraits/<gfx>.webp` solo si el
     PNG existe.
  4. `encyclopedia/items.json` desde `drops.xml` + `lang.items` (JSON del sprint 06) con la tabla
     de supertipos del contexto; un id sin supertipo conocido va a `"resource"` y se avisa.
     `sources.json`: índice inverso desde todas las fichas (cada drop una vez por monstruo y
     fuente, con el `rate` del grado 1).
  5. Registra las salidas en `manifest.json` (`files` con sha1) como el resto de etapas.
- **Checks nombrados:** `demonis-bestiary: converts Glourseleste grades and drops`,
  `demonis-bestiary: strips backslash before apostrophe`, `demonis-bestiary: output is deterministic`
  (dos ejecuciones, mismo sha1); comando `pnpm pipeline demonis-bestiary` imprime
  `demonis-bestiary: 1440 monstruos, 673 retratos, 3780 objetos, 0 errores`.
- **Test primero:** no.

### T5: iconos de logros en el pipeline y núcleo del bestiario (SONNET, datos y filtros puros)

- **Lectura:** este sprint, «Iconos de logro y categoría» y «Salida del pipeline»; informe del
  sprint 07 (exportación de formas estáticas a PNG/WebP); `packages/assets-runtime/src/index.ts`.
- **Pasos:**
  1. Etapa `demonis-achievements`: exporta el frame 1 de cada SWF de `achievements/`,
     `achievements/monsters/` y `achievements/categories/` con la herramienta del sprint 07 a
     WebP de 64 px (iconos) y copia `artworks/*.png` y `commands/success/*.png` a WebP. Un SWF
     que falle se lista en el informe y no para la etapa.
  2. `game-core/src/bestiary/filter.ts`: `filterBestiary(index, { text, place, min, max, type:
     "all"|"boss"|"archi"|"other" })` (texto contra `name` plegado, `place` contra familia, áreas
     y zonas plegadas; un monstruo pasa el filtro de nivel si su rango `[min,max]` corta
     `[filtroMin, filtroMax]`); orden por nombre plegado; `paginate(list, page, perPage=9)`.
  3. `loader.ts`: `loadBestiaryIndex()` y `loadMonster(id)` vía `@dc/assets-runtime` con caché
     LRU de 64 fichas; `achievementIconPath(entry)` con la regla provisional del contexto (la
     lista de iconos existentes sale del `manifest.json`, nunca de una petición fallida).
- **Checks nombrados:** `filterBestiary: level range intersects`, `filterBestiary: folds accents`
  (`gloursel` encuentra `Glourséleste`), `filterBestiary: type boss gives 78 on full index` (test
  `rc`), `achievementIconPath falls back to category`; `pnpm pipeline demonis-achievements` imprime
  `demonis-achievements: <n> iconos, <k> fallos`.
- **Test primero:** sí (regla de intersección de rangos).

### T6: ventana Logros (SONNET, UI con el sistema de diseño)

- **Lectura:** `docs/design-system.md` y `<Window>` (sprint 15); captura
  `Demonis/docs/screenshots/succes.png`; selectores e intenciones de T3; este sprint, «Iconos de
  logro y categoría».
- **Maqueta** (unidades lógicas sobre 1280×800): `<Window id="achievements" title="Logros · <personaje>">`
  de 880×660 centrada sobre el mundo.
  - Cabecera 40: a la derecha del título, botón «Seguidos (n/3)» de 160×28 (`--c-parch-100`),
    botón cofre 56×28 con icono `coffre_recompenses` y el número `claimable` (oculto si 0), y el
    cierre.
  - Columna izquierda 300 (margen 16): insignia de puntos 300×72 (`--c-accent-gold`, medalla de
    48, número en `--fs-xxl`); fila «Categorías» de 36 en `--c-wood-800` con texto inverso;
    filas de categoría de 44 (icono 24, nombre `--fs-l`, porcentaje alineado a la derecha). La
    fila activa en `--c-wood-800` con texto inverso; el resto en `--c-parch-100` con borde
    `--c-line`.
  - Columna derecha 532: barra de búsqueda 48 (lupa, `TextField` de 300, botón «OK» `primary` de
    64, botón borrar de 36, botón «Estado» de 80 que abre un menú con los 8 filtros del contexto
    en español).
  - Vista Síntesis (categoría 0): tarjeta ancha 532×96 con `artworks/1`, título de la categoría
    con más progreso y el resumen `summary` del servidor; rejilla de 2 columnas de tarjetas
    258×112 (separación 16) con ilustración de fondo, nombre (`--fs-l`, blanco con sombra),
    barra de progreso de alto 10 y porcentaje en una pastilla.
  - Vista de categoría: 7 filas de 64 (icono 48, nombre en negrita, descripción de una línea en
    `--c-text-muted` con elipsis, barra 120×8 con porcentaje, puntos, y a la derecha la pastilla
    de estado: «No empezado», «En curso», «Terminado» en `--c-ok` con botón «Reclamar»,
    «Reclamado» en gris). Paginador `< n / N >` abajo. Estrella para fijar o quitar de seguidos.
  - Detalle: `Dialog` 520×480 con nombre, estado, descripción, objetivos con barra cada uno,
    recompensa, alcance y condiciones.
  - Cofre: `Dialog` 480×440 con la lista de `ZHA|R` (casilla por fila, «Recuperar» por fila y
    «Recuperar todo» abajo) y el resumen del último lote.
  - `PinnedAchievements`: panel flotante de 260 de ancho sobre el mundo (arriba a la derecha,
    bajo `MapInfo`), un bloque por seguido con nombre y líneas `label: v / n`; se oculta en
    combate.
- **Estados:** vacío (filtro sin resultados: «Ningún logro coincide»), cargando (comando en cola o
  sin respuesta: esqueletos en la lista y botones deshabilitados; a los 5 s sin respuesta, error),
  error («El servidor no respondió. Reintentar» con botón), desactivado (llegó el `cs` de sistema
  no activado: texto «Los logros no están activados en este servidor»), normal, deshabilitado
  (en combate: «Reclamar» deshabilitado con tooltip «No disponible en combate»).
- **Interacciones:** clic en categoría llama `achievementsList` con página 0; `Enter` u «OK» en
  la búsqueda; el paginador; «Reclamar» llama `achievementClaim`; «Recuperar todo» llama
  `achievementClaimAll` con las ids marcadas; la estrella usa `togglePinned` y, si hay seguidos,
  `achievementPinnedRefresh` al abrir la ventana y al recibir un `ZHA|N` nuevo. Los textos que
  vienen del servidor (nombres, descripciones, resúmenes) se muestran tal cual.
- **Checks nombrados:** `AchievementsWindow renders categories with percent`,
  `AchievementsWindow claim button only for completed`, `AchievementsWindow search sends query`,
  `PinnedAchievements hides in fight`; capturas `sprint27-achievements-synthesis.png`,
  `sprint27-achievements-category.png`, `sprint27-achievements-rewards.png` aprobadas (réplica
  `sprint27-achievements.jsonl`, umbral 1 %).
- **Test primero:** no.

### T7: ventana Enciclopedia (SONNET, UI con el sistema de diseño)

- **Lectura:** `docs/design-system.md` y `<Window>`; captura
  `Demonis/docs/screenshots/encyclopedie.png`; `game-core/src/bestiary/*` (T5); tooltip de objeto
  del sprint 21 (`describeItemEffects`).
- **Maqueta:** `<Window id="encyclopedia" title="Enciclopedia">` de 880×660.
  - Fila de pestañas de 44: Bestiario, Equipos, Consumibles, Recursos, Cosméticos (160×36 cada
    una, separación 12; activa en `--c-wood-800`).
  - Bestiario, fila de filtros (etiqueta 18 + campo 36): «Buscar un monstruo» 300, «Región, zona o
    familia» 280, «Nv. mín.» 70, «Nv. máx.» 70 (`NumberInput` 1..300), botón «Borrar» 90. Fila de
    tipo de 36: Todos, Jefe, Archimonstruo, Otro monstruo (180 cada uno).
  - Columna izquierda 296: contador «<n> / 1440 monstruos»; 9 filas de 40 con nombre y rango
    `min–max` a la derecha; paginador abajo con flechas `--c-accent` de 44.
  - Ficha a la derecha (540): retrato 100×110 en marco `--c-line` (o inicial del nombre si no hay),
    nombre en `--fs-xl`, línea «Jefe · #4159 · GFX 2630», «Grado g / G · Nivel n» con flechas de
    grado; pestañas Estadísticas / Resistencias / Drops / Localización (120×36); rejilla de 3
    columnas de celdas 172×44 con icono 24, etiqueta de la tabla del contexto y valor.
  - Drops: dos secciones, «Botín clásico» y «SmartLoot» (cabecera con `multiplier`,
    `prospecting` y `pity` del contexto si existe), filas de 40 con icono del objeto (sprint 07),
    nombre, `rate` en %, PP y cantidad. Clic en un objeto abre la pestaña de su categoría con él
    seleccionado.
  - Localización: lista de regiones y zonas.
  - Pestañas de objetos: filtros «Buscar un objeto» 300, nivel mín. y máx.; lista de 9 filas de
    40 (icono 32, nombre, nivel); ficha con icono 64, nombre, tipo, nivel, efectos de plantilla
    con `describeItemEffects` y la sección «Lo sueltan» desde `sources.json` (clic en un
    monstruo abre su ficha en Bestiario).
- **Estados:** cargando (índice o ficha sin cargar: esqueleto), vacío («Ningún monstruo
  coincide»), error («No se pudo cargar el bestiario» si falta `index.json`), sin retrato,
  normal. Sin estado deshabilitado (no depende del combate).
- **Checks nombrados:** `EncyclopediaWindow filters by type and level`,
  `EncyclopediaWindow grade arrows change stats`, `EncyclopediaWindow splits classic and smartloot drops`,
  `EncyclopediaWindow item source opens monster`; capturas `sprint27-bestiary-boss.png`
  (Glourséleste, como `encyclopedie.png`), `sprint27-bestiary-drops.png` y
  `sprint27-encyclopedia-items.png` aprobadas (umbral 1 %).
- **Test primero:** no.

### T8: menú «+» del banner (SONNET, pieza pequeña de UI)

- **Lectura:** `packages/ui/src/hud/MenuButtons/*` (sprint 16); `RC/demonis/commands/buttons/`
  (`plus.svg`, `achievement.png`, `bestiaire.png`, `dualclass.png`, `general.png`, `multi.png`).
- **Maqueta:** botón redondo de 44 con `plus.svg` a la derecha de los 8 botones de menú del
  sprint 16. Al pulsarlo se despliega hacia arriba una tarjeta de 220 de ancho con filas de 44
  (icono 32 + texto): Logros, Enciclopedia, Doble clase, Comandos. Logros lleva la insignia con
  `claimable`. «Doble clase» queda deshabilitada con tooltip «Disponible en el sprint 28»;
  «Comandos» deshabilitada con «Pendiente (backlog)» y una línea en `docs/backlog.md`.
- **Estados:** normal, abierto, deshabilitado en combate (el menú «+» de Demonis se oculta en
  combate: aquí se oculta igual).
- **Checks nombrados:** `PlusMenu shows claimable badge`, `PlusMenu hidden in fight`; captura
  `sprint27-plus-menu.png` aprobada.
- **Test primero:** no.

### T9: e2e de logros (SONNET, test contra Demonis)

- **Lectura:** `docs/TESTING.md`; helpers del bot (`waitForPacket`, `resetCharacter`); este
  sprint, T2 y T3.
- **Pasos:** `tools/bot/e2e/sprint27-achievements.e2e.ts` con `dctest1`: `achievementsOpen` y
  espera `demonis.achievementList` con `categories[0].name === "Synthèse"`; `achievementsList`
  categoría 1 y espera `category === 1`; `achievementDetail { id: 3 }` y espera
  `demonis.achievementDetail` con `id === 3`; `achievementRewards` y espera
  `demonis.achievementRewards`; si trae entradas, `achievementClaim` de la primera y espera un
  `cs` con «récupérée» y después una lista; si no trae, comprueba que `achievementClaim {id:3}`
  responde con «déjà récupérée» (el test es idempotente: un logro reclamado no se puede
  restaurar). Comprueba en el registro de líneas del bot que dos `BM*|` consecutivos nunca
  salieron a menos de 550 ms. Al final, `resetCharacter()`.
- **Checks nombrados:** `pnpm test:e2e -- sprint27` con `1 passed`.
- **Test primero:** no.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| `CommandQueue: *`, `runCommand: *`, `splitIdList: *` | `packages/game-core/test/intents/commands.test.ts` | Antiflood y troceo |
| `parses ZHA L2 with categories and seven entries` y resto de T3 | `packages/protocol/test/packets/demonis/achievements.test.ts`, `packages/game-core/test/state/achievements.test.ts` | Formatos y reducer |
| Golden `demonis/achievements-*` | `packages/protocol/test/golden` | Paquetes reales |
| `demonis-bestiary: *` | `tools/pipeline/test/unit/demonis-bestiary.test.ts` | Conversión XML |
| `filterBestiary: *`, `achievementIconPath falls back to category` | `packages/game-core/test/bestiary/filter.test.ts` | Filtros e iconos |
| Componentes T6-T8 | `packages/ui/test/*.test.tsx` | Comportamiento |
| Capturas `sprint27-*.png` | `apps/desktop/e2e/visual/sprint27-*.spec.ts` | Aspecto aprobado |
| `sprint27 achievements flow` | `tools/bot/e2e/sprint27-achievements.e2e.ts` | Flujo real |

## Criterios de aceptación

```bash
pnpm check                                  # verde, sin .skip ni .only
pnpm pipeline demonis-bestiary              # "demonis-bestiary: 1440 monstruos, 673 retratos, 3780 objetos, 0 errores"
pnpm pipeline demonis-achievements          # "demonis-achievements: <n> iconos, <k> fallos" (k listados en el informe)
pnpm test:ui -- sprint27                    # 7 capturas aprobadas
pnpm test:e2e -- sprint27                   # 1 passed contra Demonis en docker
```

## Fuera de alcance

- Bestiario antiguo por paquetes `XE`/`Xe`/`XN`/`XV`/`Xv` (D §3.7: el loader actual no lo usa):
  backlog salvo que una captura diga otra cosa.
- Retos de combate en ventana compacta (sprint 18).
- Paneles de comandos General y Multi del menú «+»: backlog.
- Doble clase (sprint 28) aunque su entrada ya aparezca en el menú «+».
- Panel de Ajustes de SmartLoot (solo admin): backlog.
- Traducción de los textos del servidor (están en francés): se muestran tal cual.

## Trampas conocidas

- **Antiflood del canal general**: un `.succes` a menos de 500 ms de otro mensaje en `*` se pierde
  con `M10`; a menos de 150 ms de otro `.succes`, se pierde sin nada. Toda petición pasa por la
  cola de T2.
- `recuperer` responde con la lista de la página 0 de Síntesis aunque el usuario mire otra
  categoría: por eso la intención reencola la vista actual.
- `ZHA|L2` y `ZHA|L`: el registro debe tener `ZHA|L2|` como prefijo propio.
- Los textos de `ZHA` usan `%20` y `%2B`; los de otros paquetes de Demonis usan `+`. `decodeJavaUrl`
  cubre los dos casos porque un `+` literal siempre llega codificado.
- `name="Aboub L\&apos;Antisocial"` en el XML: sin limpiar sale `L\'Antisocial`.
- `quantity` del XML lleva la raya corta U+2013 (`1–1`): no es un guion; se muestra tal cual.
- El bestiario son 71 MB de XML: el runtime nunca carga todas las fichas; solo el índice y la
  ficha abierta.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | Correspondencia exacta entre supertipos de objeto y las pestañas Equipos / Consumibles / Recursos / Cosméticos del Flash (INFERIDA) | Resuelta (revisión final, 24-oct-2026), provisional hasta capturar el Flash | Se aplica la tabla del contexto: los 3 780 ids caen en una pestaña sin ninguno sin supertipo (equipment 1 750, resource 1 445, consumable 541, cosmetic 44) |
| 2 | Regla del loader para elegir el icono de un logro (163 de 184 sin SWF propio) | Resuelta (revisión final, 24-oct-2026), provisional hasta capturar el Flash | `achievements/<sourceId>` → `achievements/monsters/<sourceId>` → `category-icons/<slug>` de la categoría pedida; en Síntesis sin icono propio, marcador genérico. Solo consulta `manifest.json` |
| 3 | ¿El loader manda `BM*\|.succes …\|` con `\|` final o sin él? | Resuelta (T1, 24-oct-2026), provisional hasta capturar el Flash | Con `\|` final: el servidor responde bien a todas las variantes grabadas (goldens `demonis/achievements-*`) |
| 4 | Significado de `context` (`multiplier`, `prospecting`, `pity`) en la ficha del bestiario | Resuelta (T7, 24-oct-2026) | Se muestran como datos con etiqueta literal en la cabecera de SmartLoot, sin interpretar |
