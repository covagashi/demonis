# Sprint 28: Demonis: clases modernas, doble clase, Prestigio y equipamientos rápidos

| Campo | Valor |
|---|---|
| Ejecutor principal | SONNET + OPUS (SONNET: protocolo `YD*`, `YPR`/`ZPR`, `x*`, `Or*` con conjuntos, reducers, e2e y los tres paneles React con maqueta cerrada; OPUS: catálogo de hechizos modernos y sprites de las 7 clases) |
| Revisión | OPUS por tarea en T4 y T5 (assets que heredan el combate y Héroes); SONNET por tarea en T6, T7 y T8; OPUS final |
| Depende de | 27 (`HECHO`); usa el pipeline de sprites del 08, el de hechizos del 09, el sistema de diseño del 15, la barra del 16, el inventario, la ficha y el grimorio del 21 y el gestor de Héroes del 19 |
| Carril | Serie |
| Acerca al modo Héroes | Indirecto: `demonis.prestige` alimenta el evento `prestige` del sprint 19 («Pn» en la tarjeta) y los QuickSets por sesión son la base del plan `quickset` de Héroes |

## Objetivo

Al terminar, las 7 clases modernas (21 a 27) se ven con sus sprites, sus entidades especiales y sus
22 hechizos con nombre, icono y descripción, aunque esos hechizos no estén en `lang.spells`. Cada
sesión mantiene en `game-core` su doble clase (`YDC`), su Prestigio (`ZPR|S`, `ZPR|C`) y sus
equipamientos rápidos (`xC`, `Os` heredado y accesos `OrA<pos>;<-n>;QS`), y puede elegir o quitar
la clase secundaria, consultar el Prestigio, crear, guardar, equipar, borrar y arrastrar conjuntos
a la barra de objetos. La app muestra la ventana «Clase secundaria», la ventana «Prestigio» abierta
desde una corona en Características, y la tira de conjuntos del inventario. Se comprueba con
goldens, tests unitarios y de componente en `pnpm check`, el e2e `sprint28` contra Demonis y
capturas Playwright aprobadas.

## Contexto mínimo

Regla general: antes de crear un parser, busca su prefijo en `PACKET_TABLE`. El sprint 16 ya
parsea `OrA`/`OrR` (incluido `OrA<pos>;<-n>;QS` como `{ kind:"quickSet", index }`) y el 21 ya
tiene `SL`, `As`, `SB`/`SD`: aquí solo se amplían si falta algo.

### Ampliaciones de contratos

- **Ampliación de C3**: kinds `demonis.dualClass` (`YDC`), `demonis.prestigeState` (`ZPR|S`),
  `demonis.prestigeCatalog` (`ZPR|C`), `item.quickSet` (`xC`), `item.quickSetsLegacy` (`Os` del
  servidor). Emisores `out.demonis.dualClassQuery()`, `dualClassChoose(id)`, `dualClassRemove()`,
  `prestige(open: boolean)`, `out.item.quickSetEdit(n, icon, name)`, `quickSetSave(n)`,
  `quickSetLoad(n)`, `quickSetDelete(n)`.
- **Ampliación de C4**: `DemonisState` gana `dualClass: DualClassState | null`,
  `prestige: PrestigeState | null` (el nombre `demonis.prestige` lo fija el sprint 19) e
  `InventoryState` gana `quickSets: ReadonlyMap<number, QuickSet>`. Intenciones nuevas en
  `intents/dualClass.ts`, `intents/prestige.ts` e `intents/quickSets.ts`.
- **Ampliación de C6**: `assets-out/demonis/modern/spells.json`, `assets-out/demonis/modern/icons/<classKey>/<slug>.webp`,
  `assets-out/demonis/classes/<id>.webp` (si el 15 no lo dejó hecho) y `assets-out/demonis/ui/*.svg`.
- **Ampliación de C8**: `DualClassWindow`, `PrestigeWindow`, `QuickSetStrip`, `QuickSetDialog`.

### Doble clase (VERIFICADO `game/GameClient.java:468-522`, `feature/dualclass/DualClassManager.java:33-102, 233-248`)

| Dir | Paquete | Formato | Respuesta |
|---|---|---|---|
| C→S | `YDQ` | literal | `YDC|…` |
| C→S | `YDS|<classId>` | `classId` entero | si se acepta: `SL…`, `cs` «Double classe active : <p> / <s>.»; siempre después `YDC|…` (`:477-488`) |
| C→S | `YDR` | literal | si se acepta: `SL…`, `As…`, `cs` «Double classe supprimee : <n> point(s) de sorts rembourse(s).»; siempre después `YDC|…` (`:490-492`) |
| S→C | `YDC` | `YDC|<clasePrincipal>|<claseSecundaria, 0 = ninguna>|<ids permitidos separados por coma o vacío>` | `:498-522` |

Ejemplo: `YDC|9|0|1,2,3,4,5,6,7,8,10,11,12,21,22,23,24,25,26,27`.

- Los `Y…` se ignoran si aún no hay personaje (`GameClient.java:381-384`): se mandan tras `ASK`.
- Lista permitida vacía si `dualclass.enabled=false` (por defecto `true`, `kernel/Config.java:209`).
  Excluye la clase principal y los pares de `dualclass.forbiddenPairs` (`a-b`, en los dos sentidos).
- Elegir falla con `cs` si ya hay secundaria («une classe secondaire est deja definie») o el par
  no vale. **Elegir no comprueba el combate** en el servidor; quitar sí («la suppression est
  impossible pendant un combat»). Regla local: las dos acciones solo fuera de combate.
- Quitar devuelve los puntos de hechizo invertidos en los hechizos de la secundaria que no sean
  también de la principal (`:87-93`).
- Hechizos por clase histórica: 21 ids fijos por clase (`DualClassManager.java:150-224`, por
  ejemplo clase 9: `161,169,164,163,165,172,167,168,162,170,171,166,173,174,176,175,178,177,179,180,1909`).
  Coinciden con `lang.classes.G[id].s` salvo el último (`190x`), que se resuelve con el lang de
  hechizos. Clases modernas: 22 hechizos cada una (catálogo de T4).
- También existe el comando de chat `.dualclass [id]` (`command/CommandPlayer.java:125-140`); el
  cliente usa los paquetes `YD*`.

### Prestigio (VERIFICADO `feature/prestige/PrestigeRuntime.java:36-48`, `PrestigePolicy.java:12-16`)

| Dir | Paquete | Formato |
|---|---|---|
| C→S | `YPR|OPEN` | estado y catálogo |
| C→S | `YPR|STATE` | solo estado |
| S→C | `ZPR|S` | `ZPR|S|<charId>|<enc nombre>|<nivel>|<rango>|<máximo>|<xp>|<necesaria>|<restante>|<porcentaje 0..10000>|<activo 0/1>|<bonus>|<siguiente>` |
| S→C | `ZPR|C` | `ZPR|C|<charId>` seguido de `|<rango>;<xpNecesaria>;<bonus>;<enc claveCosmética>` por rango |

- `bonus` y `siguiente`: `vitalidad,atributos,daños,%daños,%resistencias,alcance` (`Tier.wire`).
  `bonus` es todo ceros si el nivel no es 200, si el Prestigio está desactivado o si el
  personaje está en Gladiatrool (`isPrestigeStatContext`, `client/Player.java:98`).
- `enc` = `URLEncoder.encode` **sin** cambiar `+`: los espacios llegan como `+` (`:49`).
- Antirrebote del servidor: una segunda petición a menos de 300 ms se ignora en silencio (`:47`).
- **`ZPR|S` llega también tras cada `As`** (`common/SocketManager.java:196-202`,
  `GAME_SEND_STATS_PACKET`) y al entrar al mundo (`Player.java:2556`). El reducer lo acepta en
  cualquier momento.
- Configuración del docker local (`02-game/prestige/config.json`): 10 rangos; requisito del rango
  `r+1` = `3703616000 * multiplierQuarters / 4` con `multiplierQuarters` 4, 5, 6, 8, 10, 12, 16, 20,
  28, 40.
- Ejemplo calculado con esa configuración: `ZPR|S|7|Dcuno|200|3|10|1851808000|7407232000|5555424000|2500|1|200,30,5,0,0,0|250,40,5,0,0,0`
  y `ZPR|C|7|1;3703616000;100,10,0,0,0,0;|2;4629520000;150,20,0,0,0,0;|…`.
- Con rango máximo, `necesaria = 0`, `restante = 0` y `porcentaje = 10000`.

### Equipamientos rápidos (VERIFICADO `game/GameClient.java:1362-1394`, `:8512-8577`, `common/SocketManager.java:205-214`, `client/Player.java:6130-6145`)

| Dir | Paquete | Formato | Notas |
|---|---|---|---|
| C→S | `xE<n>|<icono>|<nombre>` | `n` 0..9, icono 1..30, nombre 3..20 sin `\r \n \0 * < >` | crea; sobre uno existente **solo renombra** y conserva los objetos |
| C→S | `xS<n>` | | guarda el equipo actual (posiciones 0..16) en un conjunto **existente**; si no existe: `cs` «Nommez d'abord cet ensemble.» |
| C→S | `xL<n>` | | equipa; si está vacío: `cs` «Cet ensemble est vide.»; bloqueado en el mapa 12277 y en Gladiatrool (`:1311-1314`) |
| C→S | `xD<n>` | | borra; quita los accesos `OrA` que apuntaban a él con `OrR<pos>` y responde `xC<n>|0|` |
| S→C | `xC<n>|<icono>|<nombre>` | | tras crear o guardar; `xC<n>|0|` tras borrar; uno por conjunto al entrar (`SocketManager.java:205-208`) |
| S→C | `Os<n>|<nombre>|<icono>|<guid>,<pos>;<guid>,<pos>…*` repetido | guid **decimal** | formato heredado, solo al entrar y solo si hay algún conjunto (`Player.java:6130-6145`, `SocketManager.java:209-212`). Ojo: orden nombre/icono distinto de `xC` |
| C→S | `OrA<pos>;<-(n+1)>` | pos 1..30 | acceso rápido a un conjunto; eco `OrA<pos>;<-(n+1)>;QS`; si el conjunto no existe, sin respuesta |
| C→S | `OrM<a>;<b>` | | eco `OrR<a>` + `OrA<b>;…`; **sobrescribe** `b` sin mandar `OrR<b>` |

- Todas las `x*` se rechazan con `cs` «Équipement rapide : <motivo>» si el personaje no está
  disponible: desconectado, en combate, en intercambio, ausente o con una acción en curso, muerto
  o sin mapa (`feature/heroes/HeroTeamActions.java:29-35`). Datos inválidos: `cs` «Ensemble
  invalide : emplacement, icône ou nom incorrect.»
- Tras `xS` o `xE` sobre conjunto nuevo, el servidor no reenvía `Os`: el cliente fija los objetos
  del conjunto con lo equipado en ese momento (posiciones 0..16 del inventario local).
- `xL` equipa con movimientos nativos (`OM`, `OQ`, `As`…, `GameClient.java:1300-1345`) y manda
  `cs` «Votre équipement rapide '<nombre>' a été équipé».

### Clases modernas (VERIFICADO)

| Id | Clase | Gfx hombre / mujer | Entidades (gfx) | Fuente |
|---|---|---|---|---|
| 21 | Roublard | 31405 / 31407 | Roublabot 31519; bombas 31561 agua, 31562 fuego, 31563 aire, 32865 tierra; muro: celda `GDC` con piel `Haaaaaaaaa3005;` | `feature/modernclass/ModernClassVisualRegistry.java:11-20` |
| 22 | Zobal | 31437 / 31438 | máscara 34754 | `:22-24` |
| 23 | Steamer | 31663 / 31664 | torretas 31926, 31928, 31930 | `:26-30` |
| 24 | Eliotrope | 33179 / 33180 | portal 33092 | `:32-34` |
| 25 | Huppermage | 33285 / 33286 | runas 33405 agua, 33406 fuego, 33407 aire, 33408 tierra | `:36-42` |
| 26 | Ouginak | 33498 / 33499 | Roquet 33907 | `:43-45` |
| 27 | Forgelance | 33221 / 33633 | lanza 37139 | `:46-49` |

- Sexo 1 = mujer (`resolvePlayerGfxId`, `:54-72`). Tabla `demonis_login.demonis_modern_class_registry`
  (consultada): `asset_key` `roublard`, `zobal`, `steamer`, `eliotrope`, `huppermage`, `ouginak`,
  `forgelance`; clase de respaldo visual 4, 11, 3, 5, 1, 6, 8.
- Hechizos modernos: 154 (`demonis_login.demonis_modern_spell_definition`, ids de 13386 a 24219).
  **Ninguno está en `lang.spells`** (comprobado sobre el JSON es 1149). Sus nombres, descripciones,
  textos de efecto por rango e iconos están **dentro de `loader.swf`** (comprobado: cadenas
  `Brincadeira`, `Catalepsie`… en español, 1 271 exportaciones `demonisModernSpell<clase><nnn>R64`
  y 308 rutas `sorts/<clase>/<slug>.png`). Iconos PNG en `RC/demonis/images/sorts/<clase>/*.png`
  (44 en `zobal/`, 360 en total con `compagnons/` y `technical/`).
- Retratos de clase: `RC/demonis/classes/*.jpg` (19).

## Entregables

| Ruta | Qué es |
|---|---|
| `fixtures/golden/demonis/{dualclass,prestige}-*.jsonl`, `fixtures/golden/item/quickset-*.jsonl` | Capturas (T1) |
| `fixtures/scenarios/sprint28-classes.jsonl` | Escenario para réplica y capturas |
| `packages/protocol/src/packets/demonis/{dualClass,prestige}.ts`, `packages/protocol/src/packets/item.ts` | Parsers y emisores |
| `packages/game-core/src/state/{dualClass,prestige,quickSets}.ts` | Reducers y selectores |
| `packages/game-core/src/intents/{dualClass,prestige,quickSets}.ts` | Intenciones |
| `packages/game-core/src/rules/quickSets.ts` | Validación local de conjuntos |
| `packages/game-core/src/data/modernClasses.ts` | Ampliado con gfx, entidades y `assetKey` |
| `packages/game-core/src/spells/spellInfo.ts` | Resolución de hechizos lang + catálogo moderno |
| `tools/pipeline/src/stages/demonis-modern-spells.ts` | Etapa `demonis-modern-spells` (T4) |
| `tools/pipeline/test/rc/demonis-modern-spells.rc.test.ts`, `tools/pipeline/test/fixtures/modern-spell-ids.json` | Paridad con la BD |
| `tools/bot/scripts/export-modern-spell-ids.ts` | Exporta ids y nombres de la BD local a la fixture |
| `apps/desktop/e2e/visual/sprint28-modern-*.spec.ts`, `fixtures/visual/flash/modern/*.png` | Comparación visual de sprites modernos (T5) |
| `packages/ui/src/panels/dual-class/*`, `prestige/*`, `quick-sets/*` | Paneles |
| `packages/ui/test/*.test.tsx`, `apps/desktop/e2e/visual/sprint28-*.spec.ts` | Componentes y capturas |
| `tools/bot/e2e/sprint28-demonis-character.e2e.ts` | E2E |
| `sprints/reports/sprint-28.md` | Informe |

## Tareas

### T1: capturas de doble clase, Prestigio y conjuntos (SONNET, captura con el bot y el oráculo)

- **Lectura:** `tools/oracle-proxy/README.md`; `docs/TESTING.md`; C9; este sprint, las tres
  secciones de protocolo.
- **Pasos:**
  1. Con `dctest1` (GM): `YDQ`, `YDS|22`, `YDQ`, `YDR` (graba `SL`, `As`, `cs` y `YDC` de cada
     paso). Si `YDQ` inicial trae secundaria distinta de 0, empieza con `YDR` y anótalo.
  2. Con `dctest7`: `BALEVEL 200` (sintaxis de `command/CommandAdmin.java`), `YPR|OPEN`,
     espera ≥ 400 ms, `YPR|STATE`; graba también un `As` cualquiera (por ejemplo tras
     `BACAPITAL 1`) para ver el `ZPR|S` que lo sigue. Anota en el informe el nivel original y
     restáuralo al final con `BALEVEL <original>`.
  3. Con `dctest1`: `xE0|1|Prueba`, `xS0`, `xL0`, `OrA5;-1`, `OrM5;6`, `xE0|2|Renombrado`,
     `xD0`; graba `xC`, `OrA`, `OrR`, `OM`, `cs`. Reconecta con un conjunto creado (`xE1|3|Otro`
     + `xS1`) y graba la ráfaga de entrada (`xC1|3|Otro` y `Os1|Otro|3|…*`); después `xD1`.
  4. Prueba los errores: `xS9` sin crear (mensaje «Nommez d'abord…»), `xE0|1|ab` (nombre corto),
     `xL0` dentro de una pelea (si el bot del sprint 17 ya entra en pelea; si no, se omite y se
     anota).
  5. Con el oráculo y el cliente Flash: abre la ventana «Classe secondaire» y la de Prestigio y
     graba lo que manda el loader (para confirmar que usa `YDQ` y `YPR|OPEN`).
  6. Guarda anonimizado: `demonis/dualclass-choose-remove.jsonl`, `demonis/prestige-open.jsonl`,
     `demonis/prestige-after-stats.jsonl`, `item/quickset-cycle.jsonl`, `item/quickset-login.jsonl`,
     `item/quickset-errors.jsonl` y el escenario `sprint28-classes.jsonl`.
- **Checks nombrados:** `node -e` que cuente líneas `"dir":"in"` por fichero (todas > 0); `pnpm
  test -- golden` sigue en verde.
- **Test primero:** no.

### T2: doble clase y Prestigio en el núcleo (SONNET, parsers y reducer con formato cerrado)

- **Lectura:** este sprint, «Doble clase» y «Prestigio»; C3 y C4; goldens de T1;
  `packages/game-core/src/heroes/events.ts` (sprint 19).
- **Pasos:**
  1. Parsers con comentario `archivo:línea`: `demonis.dualClass` `{ primary, secondary, allowed:
     number[] }`; `demonis.prestigeState` `{ charId, name, level, rank, max, xp, needed,
     remaining, percent /*0..10000*/, enabled, bonus: PrestigeBonus, next: PrestigeBonus }` con
     `PrestigeBonus = { vitality, attributes, damage, percentDamage, resistancePercent, range }`;
     `demonis.prestigeCatalog` `{ charId, tiers:[{ rank, required, bonus, cosmeticKey }] }`. Los
     números de XP caben en `Number` (el servidor limita a 2^53, `PrestigePolicy.java:30`):
     parsear con `Number` y rechazar como `malformed` si no es entero seguro.
  2. `DualClassState = { primary, secondary, allowed, pending: "choose"|"remove"|null }`. `pending`
     se pone al enviar y se limpia con el siguiente `YDC`.
  3. `PrestigeState = { rank, max, xp, needed, remaining, percent, enabled, bonus, next, tiers:
     PrestigeTier[] | null }`; un `ZPR|S` no borra `tiers`. Se ignora si `charId` no es el de la
     sesión.
  4. Intenciones: `dualClassQuery {}` (`YDQ`); `dualClassChoose { classId }` (`YDS|<id>`; local:
     fuera de combate, `secondary === 0`, `classId` en `allowed`); `dualClassRemove {}` (`YDR`;
     local: fuera de combate y `secondary !== 0`); `prestigeOpen {}` (`YPR|OPEN`) y `prestigeRefresh
     {}` (`YPR|STATE`), las dos con espaciado mínimo de 350 ms por sesión (si llega antes, se
     programa con el `Clock`).
  5. Selectores: `selectXpBar(state)` que devuelve `{ mode:"level", progress } | { mode:"prestige",
     rank, progress: percent/10000 }` (modo Prestigio solo si nivel 200, `enabled` y `rank < max`);
     el banner (16) y Características (21) pasan a usarlo.
  6. En `heroes/events.ts`, el evento `prestige` del sprint 19 se emite cuando cambia
     `next.demonis.prestige?.rank` (dato `prestige = rank`).
- **Checks nombrados:** `parses YDC with empty allowed list`, `parses ZPR S with bonus and next`,
  `parses ZPR C tiers with plus encoded key`, `ZPR S keeps catalog tiers`,
  `dualClassChoose refuses class not allowed`, `dualClassRemove refuses in fight`,
  `selectXpBar switches to prestige at level 200`, `derives prestige hero event on rank change`;
  golden `demonis/dualclass-*` y `demonis/prestige-*` en verde.
- **Test primero:** sí (`selectXpBar` y la regla de espaciado tocan aritmética).

### T3: equipamientos rápidos en el núcleo (SONNET, reducer y reglas con spec cerrada)

- **Lectura:** este sprint, «Equipamientos rápidos»; sprint 16, «Barra de objetos» y su
  `intents/shortcuts.ts`; sprint 21, `InventoryState`; goldens de T1.
- **Pasos:**
  1. Tests primero de `rules/quickSets.ts` (rojo en el informe).
  2. Parsers: `item.quickSet` (`xC<n>|<icono>|<nombre>`; `icono 0` y nombre vacío = borrado) e
     `item.quickSetsLegacy` (`Os…`, bloques separados por `*`, cada uno
     `<n>|<nombre>|<icono>|<guid>,<pos>;…`; guid decimal; bloque vacío al final ignorado). Ojo: el
     prefijo `Os` del servidor no es el `Os` que envía el cliente para el obvijevan.
  3. `QuickSet = { index: 0..9, icon: 1..30, name, items: Array<{ guid:number, position:number }> | null }`
     (`null` = objetos desconocidos). `xC` crea o actualiza nombre e icono y conserva `items`;
     `Os` rellena `items`; borrado elimina la entrada. Tras un `xC` que confirma un `xS`
     pendiente, `items` = equipo actual (posiciones 0..16). El acceso rápido del 16
     (`{ kind:"quickSet", index }`) se resuelve contra este mapa con `index - 1`.
  4. `rules/quickSets.ts`: `validateQuickSetName(name)` (recortado, 3..20, sin `\r \n \0 * < >`
     ni `|`), `validateIcon(1..30)`, `quickSetBlocked(state)` → `"fight"|"exchange"|"dead"|
     "gladiatrool"|"map12277"|null` (Gladiatrool: mapas 15000, 15008, 15016, 15024, 15032,
     15040, 15048, 15056, 15064 y 15072, `kernel/Constant.java:4595-4610`).
  5. Intenciones: `quickSetCreate { index, icon, name }` (`xE`), `quickSetRename { index, icon,
     name }` (`xE` sobre existente), `quickSetSave { index }` (`xS`; local: el conjunto existe),
     `quickSetEquip { index }` (`xL`; local: existe y `quickSetBlocked` es `null`),
     `quickSetDelete { index }` (`xD`), `setQuickSetShortcut { position 1..30, index }`
     (`OrA<pos>;-<index+1>`). Si una regla local falla, `{ ok:false, reason }` y no se envía.
  6. Selector `selectQuickSets(state)` → 10 huecos `{ index, set | null, inUse:boolean }`
     (`inUse` si todos sus objetos conocidos están equipados en su posición).
- **Checks nombrados:** `parses xC delete as removal`, `parses legacy Os blocks with decimal guids`,
  `quick set keeps items on rename`, `save fills items from equipped`, `validateQuickSetName rejects star and angle brackets`,
  `quickSetEquip refused on map 12277`, `setQuickSetShortcut emits negative index plus one`;
  golden `item/quickset-*` en verde.
- **Test primero:** sí (reglas locales del servidor).

### T4: catálogo de hechizos modernos desde `loader.swf` (OPUS, extracción de datos con estructura sin documentar)

- **Lectura:** `tools/pipeline/src/avm1/*` y su README (sprint 05); informe del sprint 06
  (evaluador AVM1); este sprint, «Clases modernas»; `docs/research/03-pipeline-assets.md` §5.2
  (fila `spells`, campos `l1..l6`).
- **Pasos:**
  1. Localiza en `loader.swf` la estructura que guarda los hechizos modernos (cadenas
     `demonisModernSpell<clase><nnn>R64`, nombres como `Brincadeira`, rutas
     `sorts/<clase>/<slug>.png`). Documenta en `tools/pipeline/README.md` el símbolo, la función
     y la forma de los datos encontrados.
  2. Etapa `demonis-modern-spells`: con el evaluador del 06 (o, si no basta, con el
     desensamblador del 05 y un recorrido acotado), produce
     `assets-out/demonis/modern/spells.json`: `{ schema:1, classes:{ "<classId>": { assetKey,
     spells:[spellId] } }, spells:{ "<spellId>": { classId, order, name, description, icon,
     ranks:[{ rank, minLevel, ap, rangeMin, rangeMax, effects:string[] }] } } }`. Si un campo no
     existe en el loader, se omite y se anota en el informe; no se inventa.
  3. Copia los PNG de `RC/demonis/images/sorts/<clase>/` a `modern/icons/<clase>/<slug>.webp`.
  4. `tools/bot/scripts/export-modern-spell-ids.ts`: lee de la BD local
     (`demonis_login.demonis_modern_spell_definition`: `demonis_spell_id`, `demonis_class_id`,
     `spell_name`) y escribe `tools/pipeline/test/fixtures/modern-spell-ids.json` (se versiona;
     el runtime nunca lee la BD).
  5. `game-core/src/spells/spellInfo.ts`: `spellInfo(id, lang, modern)` devuelve `{ name, icon,
     description, levels }` desde `lang.spells` o, si no está, desde el catálogo moderno; un id
     que no esté en ninguno devuelve `{ name: "Hechizo <id>", … }`. El grimorio del 21 y la barra
     del 16 pasan a usarlo.
- **Checks nombrados:** `demonis-modern-spells.rc.test.ts`: `covers the 154 spell ids of the database`,
  `every modern class has 22 spells`, `names match the database`; `spellInfo falls back to modern catalog`;
  `pnpm pipeline demonis-modern-spells` imprime `demonis-modern-spells: 7 clases, 154 hechizos, <k> iconos`.
- **Test primero:** no.

### T5: sprites de clases modernas y entidades (OPUS, assets con zonas de color que hereda el combate)

- **Lectura:** informe y `README` del sprint 08 (sprites con zonas de color y accesorios); informe
  del sprint 13 (actores); este sprint, tabla «Clases modernas»; captura
  `Demonis/docs/screenshots/classes-modernes.png`.
- **Pasos:**
  1. Comprueba que los 25 SWF modernos (`clips/sprites/{31405..37139}.swf`) y
     `clips/sprites/demonis-creatures/*.swf` salen del pipeline del 08 sin excluir; si alguno
     falla, corrígelo en la etapa del 08 con un test nuevo y anótalo.
  2. Amplía `game-core/src/data/modernClasses.ts`: `{ id, name, assetKey, gfx:{ male, female },
     visualFallbackClass, entities:{ <nombre>: gfx } }` con la tabla del contexto, y
     `resolvePlayerGfx(classId, sex, fallback)` igual que `resolvePlayerGfxId`.
  3. Graba con el oráculo, en el cliente Flash, la vista previa de creación de las 7 clases en
     los dos sexos y un combate de prueba con un Roublard que lance una bomba (si `dctest8` puede
     crearse como Roublard con `AA`; bórralo después con `AD`). Guarda las capturas en
     `fixtures/visual/flash/modern/`.
  4. `apps/desktop/e2e/visual/sprint28-modern-*.spec.ts`: vista previa de las 14 combinaciones
     clase y sexo con `mountActorPreview` (sprint 15) y la bomba como luchador en réplica;
     compara con las capturas del Flash con el umbral SSIM del sprint 10.
- **Checks nombrados:** `resolvePlayerGfx matches server table` (14 casos), `sprint28-modern-preview`
  (14 capturas aprobadas), `sprint28-modern-bomb` aprobada.
- **Test primero:** no.

### T6: ventana Clase secundaria (SONNET, UI con el sistema de diseño)

- **Lectura:** `docs/design-system.md` y `<Window>`; captura
  `Demonis/docs/screenshots/classes-secondaires.png`; intenciones y selectores de T2; `spellInfo`
  (T4); `modernClasses.ts`.
- **Maqueta:** `<Window id="dual-class" title="Clase secundaria">` de 880×640.
  - Banda superior 80 en `--c-wood-800`, texto inverso: «Principal: <clase>» a la izquierda y
    «Secundaria: <clase o Ninguna>» a la derecha (`--fs-l`); debajo, «Consulta las clases y
    confirma tu elección. Las clases disponibles las fija el servidor.» (`--fs-s`).
  - Columna izquierda 300: pestañas «Históricas» y «Modernas» (150×40); lista de filas de 36 con
    el nombre de la clase y, a la derecha, el estado: un guion «-» si está disponible, candado si no está en
    `allowed`, «Principal» o «Actual». Fila seleccionada con barra izquierda de 4 en `--c-accent`.
  - Panel derecho 532: cabecera 56 con el nombre de la clase en `--fs-xxl`; retrato 260×220
    (`demonis/classes/<id>`); a su derecha «Especialidad» y su texto (`lang.classes.G[id].sd` o
    `modernClasses.ts`), botones «Presentación» y «Hechizos» (140×36, activo en `--c-accent`);
    lista de hechizos de 3 filas de 64 (icono 40, nombre, «Rango r · Nv. n»; descripción en
    tooltip) con paginador `< 1-3 / 22 >`; bajo el retrato, «Clase histórica» o «Clase moderna».
  - Pie 56 en `--c-wood-800`: «Secundaria actual: <clase>» y botón «Quitar la clase secundaria»
    (300×40). En el panel derecho, botón `primary` «Elegir como secundaria» si la clase está en
    `allowed` y no hay secundaria.
- **Estados:** cargando (sin `YDC`: esqueleto), normal, deshabilitado (en combate: botones
  inactivos con tooltip «No disponible en combate»; lista vacía de `allowed`: aviso «La doble
  clase está desactivada en este servidor»), pendiente (`pending` distinto de `null`: botón en
  `loading`), error (`cs` de rechazo: banda `--c-danger` con el texto del servidor).
- **Interacciones:** al abrir, `dualClassQuery`; «Elegir» abre `Dialog` «¿Elegir <clase> como
  clase secundaria?» y llama `dualClassChoose`; «Quitar» abre `Dialog` «Se quitarán sus hechizos y
  se devolverán los puntos invertidos» y llama `dualClassRemove`. La entrada «Doble clase» del
  menú «+» (sprint 27) pasa a abrir esta ventana.
- **Checks nombrados:** `DualClassWindow shows lock for not allowed class`,
  `DualClassWindow confirms before remove`, `DualClassWindow paginates spells by three`;
  captura `sprint28-dual-class.png` aprobada (réplica, umbral 1 %).
- **Test primero:** no.

### T7: ventana Prestigio y corona en Características (SONNET, UI)

- **Lectura:** `docs/design-system.md`; panel Características del sprint 21
  (`packages/ui/src/panels/characteristics/*`); selectores de T2; D §3.12 (descripción de la
  ventana).
- **Maqueta:** botón corona de 24 junto a «Nivel 200» en la cabecera de Características (solo
  si nivel 200 o `rank > 0`). Abre `<Window id="prestige" title="Prestigio">` de 420×520 anclada a
  la izquierda de Características.
  - Cabecera 64: «Prestigio <romano>» (`--fs-xl`) y «Rango r / máx».
  - Barra redondeada de 380×16 (`--c-accent-gold` sobre `--c-track`) con `xp / necesaria` y
    porcentaje con dos decimales (`percent / 100`); «Faltan <restante> XP».
  - Fila de 10 medallas de 32 (separación 6): conseguidas en `--c-accent-gold`, la siguiente con
    borde `--c-accent`, el resto en `--c-track`; clic en una medalla la selecciona.
  - Dos tarjetas de 186×200: «Bonus actual» (de `bonus`) y «Bonus del rango <r>» (de `tiers` del
    rango elegido), con 6 filas: Vitalidad, Atributos, Daños, % daños, % resistencias, Alcance.
  - Si `enabled` es 0: banda «El Prestigio está desactivado en este servidor».
- **Barras de XP:** el banner (16) y Características (21) pintan la barra con `selectXpBar`: en
  modo Prestigio, color `--c-accent-gold` y tooltip «Prestigio <romano>: <xp> / <necesaria>».
- **Estados:** cargando, normal, nivel < 200 («Disponible a partir del nivel 200», tarjetas de
  catálogo visibles), máximo («Prestigio máximo alcanzado», barra llena), desactivado.
- **Interacciones:** al abrir, `prestigeOpen`; cada `ZPR|S` posterior actualiza sin pedir nada.
- **Checks nombrados:** `PrestigeWindow shows roman rank and percent`, `PrestigeWindow selected medal shows tier bonus`,
  `XpBar uses prestige mode at level 200`; capturas `sprint28-prestige.png` y
  `sprint28-banner-prestige-xp.png` aprobadas.
- **Test primero:** no.

### T8: tira de conjuntos en el inventario (SONNET, UI con arrastrar y soltar)

- **Lectura:** panel Inventario del sprint 21 (`packages/ui/src/panels/inventory/*`); `QuickBar`
  del sprint 16; selectores e intenciones de T3; D §3.13.
- **Maqueta:** bajo la silueta del Inventario, fila de 10 botones de 36×36 (separación 4) con el
  icono del conjunto (número del icono 1..30 sobre `--c-parch-300` si el pipeline no tiene
  iconos; ver Preguntas abiertas) y el índice en la esquina; hueco vacío con borde punteado y `+`.
  Conjunto en uso con borde `--c-accent`.
- **`QuickSetDialog`** (`Dialog` 420×360): campo «Nombre» (3..20, contador), rejilla 6×5 de
  iconos de 40 para elegir 1..30, botones «Guardar equipo actual» (`quickSetSave`), «Equipar»,
  «Borrar» (con confirmación) y «Aceptar» (crea o renombra con `quickSetCreate`/`quickSetRename`).
- **Interacciones:** clic en un conjunto = `quickSetEquip`; clic en un hueco vacío o clic derecho
  en un conjunto abre el diálogo; arrastrar un conjunto a la barra de objetos (dato
  `application/x-dc-quickset` con el índice) llama `setQuickSetShortcut`; en la barra, un acceso
  de conjunto muestra su icono con «QS» y clic en él llama `quickSetEquip`.
- **Estados:** vacío (10 huecos con `+`), normal, deshabilitado (`quickSetBlocked` distinto de
  `null`: opacidad 0,6 y tooltip con el motivo en español), pendiente (hasta el `xC`, 3 s de
  margen), error (`cs` de rechazo en la franja de error del Inventario).
- **Checks nombrados:** `QuickSetStrip equips on click`, `QuickSetDialog validates name length`,
  `QuickSetStrip drag to quick bar calls setQuickSetShortcut`, `QuickBar quick set slot equips`;
  capturas `sprint28-quicksets.png` y `sprint28-quickset-dialog.png` aprobadas.
- **Test primero:** no.

### T9: e2e de doble clase, Prestigio y conjuntos (SONNET, test contra Demonis)

- **Lectura:** `docs/TESTING.md`; helpers del bot; este sprint, T2 y T3.
- **Pasos:** `tools/bot/e2e/sprint28-demonis-character.e2e.ts`:
  1. `dctest1`: `dualClassQuery` → `YDC`; si `secondary !== 0`, `dualClassRemove` primero;
     `dualClassChoose` con el primer id permitido → `YDC` con esa secundaria y `SL` con más
     hechizos; `dualClassRemove` → `YDC` con 0 y `As`.
  2. `dctest7` en nivel 200 (T1 paso 2): `prestigeOpen` → `PrestigeState` con `tiers.length ===
     max`; después restaura el nivel.
  3. `dctest1`: `quickSetCreate { index:0, icon:1, name:"Prueba" }` → `xC0|1|Prueba`;
     `quickSetSave`; `setQuickSetShortcut { position:5, index:0 }` → `OrA5;-1;QS`;
     `quickSetEquip`; `quickSetDelete` → `OrR5` y `xC0|0|`.
  4. `resetCharacter()` en las dos cuentas.
- **Checks nombrados:** `pnpm test:e2e -- sprint28` con `1 passed`.
- **Test primero:** no.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| Parsers y reglas de T2 | `packages/protocol/test/packets/demonis/{dualClass,prestige}.test.ts`, `packages/game-core/test/state/{dualClass,prestige}.test.ts` | Formatos, estado y barra de XP |
| `derives prestige hero event on rank change` | `packages/game-core/test/heroes/events.test.ts` | Enlace con Héroes |
| Parsers y reglas de T3 | `packages/protocol/test/packets/item.test.ts`, `packages/game-core/test/rules/quickSets.test.ts` | Conjuntos |
| Golden `demonis/dualclass-*`, `demonis/prestige-*`, `item/quickset-*` | `packages/protocol/test/golden` | Paquetes reales |
| `demonis-modern-spells.rc.test.ts`, `spellInfo falls back to modern catalog` | `tools/pipeline/test/rc/`, `packages/game-core/test/spells/` | Catálogo moderno |
| `resolvePlayerGfx matches server table` | `packages/game-core/test/data/modernClasses.test.ts` | Gfx de clases |
| Componentes T6-T8 | `packages/ui/test/*.test.tsx` | Comportamiento |
| Capturas `sprint28-*.png` | `apps/desktop/e2e/visual/sprint28-*.spec.ts` | Aspecto aprobado |
| `sprint28 demonis character` | `tools/bot/e2e/sprint28-demonis-character.e2e.ts` | Flujo real |

## Criterios de aceptación

```bash
pnpm check                                  # verde, sin .skip ni .only
pnpm pipeline demonis-modern-spells         # "demonis-modern-spells: 7 clases, 154 hechizos, <k> iconos"
pnpm test:pipeline -- demonis-modern-spells # 3 passed (necesita RC)
pnpm test:ui -- sprint28                    # capturas aprobadas
pnpm test:e2e -- sprint28                   # 1 passed contra Demonis en docker
```

## Fuera de alcance

- Pintar en combate las mecánicas modernas (bombas que se combinan, muros `GDC`, red de
  portales, runas en celdas) más allá de que el sprite exista y se coloque: sprints 13 y 18.
- Cambio de control en combate (`SC`, `AB`, `AI`, `Aa`, `SLA`, `XC`) del Roublabot y el Roquet:
  sprints 18 y 20.
- Formato antiguo de conjuntos `XSC`/`XSU`/`XSB` (D §3.13: el loader actual no lo usa): backlog.
- Plan `quickset` del equipo de Héroes (`YHT|…|sets`): sprint 20.
- Zonas de hechizo extra del grimorio (`C`, `L`, `O`, `P`, `T`, `X`): sprint 17.

## Trampas conocidas

- `Os` del servidor (lista heredada de conjuntos) y `Os` del cliente (piel de obvijevan) comparten
  prefijo con sentido opuesto: el parser de servidor solo ve el primero.
- `Os` trae `nombre|icono` y `xC` trae `icono|nombre`.
- El acceso rápido de un conjunto usa `-(índice + 1)`: el conjunto 0 es `-1`.
- `OrM` sobre una posición ocupada la sobrescribe sin `OrR` de la destino.
- `ZPR|S` llega tras **cada** `As`: no abrir la ventana de Prestigio por recibirlo.
- `ZPR` codifica espacios con `+`; `ZHA` (sprint 27) con `%20`.
- `YDS` en combate se acepta en el servidor; la regla local lo impide para no dejar el grimorio a
  medias durante la pelea.
- Los hechizos modernos no están en `lang.spells`: cualquier código que busque solo ahí pinta
  «undefined». Toda búsqueda de hechizo pasa por `spellInfo`.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | Iconos 1..30 de los conjuntos rápidos: no se han localizado sus exportaciones en `loader.swf` (solo `RapidStuff*`) | Resuelta (T4, 24-oct-2026) | Encontrados por T4: no son exportaciones sino ficheros, `dofus.Constants.CUSTOM_SET_ICONS` = `CLIPS_PATH + "emblems/customset/"` y `CUSTOM_SET_ICONS_COUNT` = 30 (`RapidStuff.iconFile` = `<n>.swf`). Están en `RC/clips/emblems/customset/0..30.swf` y `shapes-icons` ya los deja en `assets-out/icons/emblems/customset/<n>.svg`: se usan esos en vez del número sobre fondo |
| 2 | Estructura exacta del catálogo moderno dentro de `loader.swf` (INFERIDA por cadenas) | Resuelta (T4, 24-oct-2026) | Documentada por T4 en `tools/pipeline/README.md` («Catálogo moderno en loader.swf»): métodos AS2 de `dofus.utils.DofusTranslator`. Los ids del catálogo son los del cliente (`legacy_spell_id` del puente, 21001...), no `demonis_spell_id` (13386...), porque son los que llegan en `SL` (`Player.java:1481-1503`, `:2258-2266`) |
| 3 | Texto «Especialidad» de las clases modernas (la captura dice «Masques - boucliers» para Zobal) | Resuelta (T4, 24-oct-2026) | Encontrado por T4: `dofus.graphics.gapi.ui.Banner.demonisRole1543(clase)`; sale en `spells.json` como `classes.<id>.role` (francés sin tildes, como en el loader: «Bombes - placement», «Masques - boucliers», ...) |
