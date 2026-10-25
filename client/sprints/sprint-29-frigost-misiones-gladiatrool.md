# Sprint 29: Demonis: Frigost, misiones, compañeros, navegación, SmartLoot y Gladiatrool

| Campo | Valor |
|---|---|
| Ejecutor principal | SONNET (misiones `QL`/`QS`, `.fouiller`, navegación `YEQ`/`YEM`/`YED`, Autopilot `YAP`/`YAC`, archimonstruos `YAM`, protocolo Gladiatrool y e2e; diario de misiones y rareza en todas las superficies; OPUS: superposiciones del mundo, compañeros en combate y la UI de Gladiatrool) |
| Revisión | OPUS por tarea en T6 (puerta de salida de la sesión), T8, T10 y T11; SONNET por tarea en T4 y T9; OPUS final |
| Depende de | 28 (`HECHO`); usa el renderer del 12, los actores del 13, el movimiento y `GKK` del 14, el minimapa, la barra y el menú contextual del 16, el combate del 17 y 18, Héroes del 19 y 20, el inventario y `useItem` del 21, el diálogo del 22 y la cola de comandos del 27 |
| Carril | Serie |
| Acerca al modo Héroes | Indirecto: misiones, navegación y archimonstruos son por sesión y los usa cualquier héroe; Gladiatrool no admite equipos de Héroes (D §3.11) |

## Objetivo

Al terminar, la isla de Frigost se ve y se recorre como en el cliente Flash (mapas verificados por
captura) y el jugador puede usar `.fouiller` con un botón. Cada sesión mantiene su diario de
misiones nativo (`QL`, `QS`, refrescado con `Im054/055/056`), con textos de `lang.quests`
(incluidas las 207 de Frigost). El mundo muestra las barras de borde de Demonis (`YEQ`/`YEM`,
clic → `YED`), el logo de archimonstruo sobre los grupos marcados por `YAM|…`, y el Autopilot
(`YAP` por doble clic en el minimapa, `YAC` para cancelar) anima los movimientos que genera el
servidor. El compañero de Frigost activo se deduce del inventario y aparece en el HUD. La rareza se
pinta igual en todas las superficies de objeto. Gladiatrool funciona de punta a punta: estado
`YGS`, acciones `YGA` con id de petición y revisión, y bloqueo de salida mientras el servidor espera
confirmación. Se comprueba con goldens, tests unitarios y de componente en `pnpm check`, el e2e
`sprint29` contra Demonis y capturas Playwright aprobadas.

## Contexto mínimo

### Maqueta aprobada (manda sobre las maquetas de texto de este sprint)

Aprobada por el usuario en octubre de 2026 (índice y decisiones globales en `docs/maquetas/README.md`). Si el texto de una tarea y la maqueta no coinciden en lo visual, manda la maqueta; los datos y las reglas de protocolo siguen saliendo del Java de Demonis.

Misiones v13 (20-oct-2026). Captura `docs/maquetas/capturas/29-misiones.webp`; comportamiento en `docs/maquetas/fuente/menu/menus.js`.

- **Misiones (Q):** pestañas «En curso» y «Terminadas»; lista con nombre, etapa actual y barra de progreso; detalle con el nombre, la barra «N de M objetivos», las etapas en pastillas (hechas en verde, la actual resaltada), «Etapa actual» con su descripción (los marcadores `{tipo::texto}` del lang se muestran como texto), los objetivos con casilla (hechos tachados, el actual en negrita) y, si el objetivo tiene coordenadas, un botón con ellas que abre el mapa del mundo (sprint 24) con la marca puesta; «Recompensa de la etapa» con XP y kamas.
- Los textos salen de lang `quests` (**todos** los `DoAction_N`, viene partido en 12) y los huecos `#1`, `#2`, `#3` de los objetivos se rellenan con el PNJ, el objeto o el monstruo y la cantidad de `quest_etapes`.

Regla general: antes de crear un parser o una intención, busca su prefijo o nombre en
`PACKET_TABLE` y en `game-core/src/intents/`. Los sprints 11, 12 y 16 asignaban las barras de borde
y el Autopilot al sprint 24: si el 24 ya los implementó, las tareas T2 y T8 se limitan a completar
lo que falte de este contrato. El sprint 16 ya creó `attackGroup` (`YAM|<idGrupo>` C→S).

### Ampliaciones de contratos

- **Ampliación de C3**: kinds `quest.list` (`QL`), `quest.detail` (`QS`), `demonis.edgeExits`
  (`YEM`), `demonis.archimonsters` (`YAM` S→C), `demonis.gladiaState` (`YGS`). Emisores
  `out.quest.list()`, `out.quest.detail(id)`, `out.demonis.edgeQuery()`, `edgeGo(dir)`,
  `autopilotTo(x, y)`, `autopilotCancel()`, `gladiaView()`, `gladiaExit()`,
  `gladiaAction(action, requestId, revision, arg, slot)`.
- **Ampliación de C4**: `SessionState.quests: QuestsState`; `DemonisState` gana `edges`,
  `archimonsters: ReadonlySet<number>`, `autopilot`, `gladiatrool`. Intenciones nuevas en
  `intents/quests.ts`, `intents/navigation.ts`, `intents/gladiatrool.ts` y `searchSpot` en
  `intents/frigost.ts`. La sesión gana una **puerta de salida** (`OutboundGate`, T6): mientras
  está cerrada, `Session.do` retiene los envíos salvo los permitidos.
- **Ampliación de C6**: `assets-out/demonis/archimonstre.webp`,
  `assets-out/demonis/gladiatrool/{enemies,spells,rewards,tonics,weapons}.json`.
- **Ampliación de C7**: `WorldModel` gana `edges: { dir, cell }[]` y `markers: { actorId, kind:"archimonster" }[]`;
  evento `edgeClick { dir }`.
- **Ampliación de C8**: `QuestJournalWindow`, `CompanionBadge`, `GladiatroolWindow`, `FrigostSearchButton`.

### Misiones nativas (VERIFICADO `game/GameClient.java:9897-9909`, `common/SocketManager.java:2900-2918`, `client/Player.java:7309-7321`, `quest/Quest.java:139-178`)

| Dir | Paquete | Formato |
|---|---|---|
| C→S | `QL` | literal |
| S→C | `QL` | `QL+<idMision>;<terminada 0/1>|<idMision>;<terminada>…` (lista vacía: `QL+`) |
| C→S | `QS<idMision>` | id decimal de una misión de la lista |
| S→C | `QS` | `QS<idMision>|<etapaActual o vacío>|<objetivo>,<0/1>;<objetivo>,<0/1>…|<etapaAnterior o vacío>|<etapaSiguiente o vacío>|<idDiálogo o vacío>;` |

Ejemplos: `QL+613;0|530;1`, `QS613|1201|3994,0|||;` (comentario del Java: `QS181|343|745,0|342|344|3646|`).

- En el Java, «objetivo» (`QuestObjectif`) es la **etapa** del lang (`Q.s`) y «step» (`QuestStep`)
  es el **objetivo** del lang (`Q.o`). Comprobado con Frigost: `QS` de la misión 613 trae la etapa
  1201 (`Q.s[1201].n = "La alcaldesa me ayuda"`) y el objetivo 3994 (`Q.o[3994] = {t:0, p:["Hablar con Maire Cantile"], x:-77, y:-42}`).
- Una misión terminada trae como etapa actual la última del catálogo (`Quest.java:142-146`).
- El servidor **no** reenvía `QL` solo. Avisa con `Im054;<id>` (misión empezada,
  `Quest.java:242`, también `FrigostQuestRuntime.java:136`), `Im055;<id>` (objetivo validado,
  `:328`) e `Im056;<id>` (misión terminada, `:330`). El diario pide `QL` (y `QS` de la misión
  abierta) al recibir cualquiera de los tres.
- Las 207 misiones de Frigost (ids 530 a 778) se reflejan en el diario nativo
  (`feature/frigost/quests/QuestNativeBridge.java:120-131`) y están todas en `lang.quests` (comprobado).

`lang.quests` (A §5.2, comprobado en el JSON es): `Q.q[id] = nombre`; `Q.s[etapa] = { n, d, r }`
con `r = [xp, kamas, objetos [[id, cantidad]], …]` (índices 3 a 5 sin uso conocido); `Q.o[objetivo]
= { t, p:[…], x?, y? }`; `Q.t[tipo] = plantilla`:

| `t` | Plantilla (`Q.t`) | Parámetros `p` (resolución) |
|---|---|---|
| 0 | `#1` | texto |
| 1 | `Aller voir #1` | PNJ (`lang.npc.N.d[id].n`) |
| 2 | `Montrer a #1 : #3 #2` | PNJ, objeto (`I.u[id].n`), cantidad |
| 3 | `Ramener a #1 : x#3 #2` | PNJ, objeto, cantidad |
| 4 | `Decouvrir la carte #1` | texto |
| 5 | `Decouvrir la zone #1` | subárea (`MA.sa[id].n`) si es número; si no, texto |
| 6 | `Vaincre x#2 #1 en un seul combat` | monstruo (`lang.monsters.M[id].n`), cantidad |
| 7 | `Monstre a vaincre : #1` | monstruo |
| 8 | `Utiliser : #1` | objeto |
| 9 | `Retourner voir #1` | PNJ |
| 10 | `Escorter #1 #2` | PNJ, texto |
| 11 | `Vaincre un joueur en defi #1` | texto |
| 12 | `Rapporter #3 ame de #2 a #1.` | PNJ, monstruo, cantidad |
| 13 | `Eliminer #1.` | monstruo |

La columna de resolución es **INFERIDA** para los tipos 5, 10, 11 y 13 (sin muestra): un
parámetro que no resuelva se muestra tal cual. Sustitución de `#n` con `formatEffect` del sprint 21.

### `.fouiller` (VERIFICADO `command/CommandPlayer.java:54`, `feature/frigost/quests/FrigostQuestRuntime.java:256-302`)

- Se detecta con `".fouiller".equalsIgnoreCase(msg.trim())`, donde `msg` es todo lo que sigue al
  primer `|` de `BM*|…` (`GameClient.java:2269`). Con el formato de `say` (`BM*|.fouiller|`), `msg`
  vale `.fouiller|` y **no casa**. Hay que comprobar con el bot qué línea funciona (T1): candidata
  `BM*|.fouiller` sin `|` final.
- Siempre responde por `cs` si el sistema está activo: «Termine ton action avant de fouiller les
  lieux.» (combate, ausente, intercambio, artesanía), «Aucun prélèvement de quête n'est recherché
  actuellement.», «Échantillons à rechercher avec .fouiller : …», «Recherche terminée : n
  action(s)…», «Aucune nouvelle action validée…», o los de citas horarias y grupos. Puede arrancar
  un combate de emboscada (`QuestCombats.start`).
- Pasa por el antiflood de `*` (500 ms) igual que `.succes`: se envía con la cola de comandos del
  sprint 27.

### Compañeros de Frigost (VERIFICADO `02-game/frigost-quests/catalog.json`, `feature/frigost/quests/QuestCompanionSelection.java`, `FrigostQuestRuntime.java:216-233`)

| Compañero | Id | Signo sellado (plantilla) | Signo activo (plantilla) |
|---|---|---|---|
| Inferno | 84 | 172944 | 172945 |
| Styx | 85 | 172946 | 172947 |
| Mandrin | 86 | 172948 | 172949 |
| Will Killson | 87 | 172950 | 172951 |

- El compañero activo es el que tiene su **signo activo** en la mochila (posición -1, cantidad 1).
  Como mucho uno. Se activa o desactiva usando el signo (`OU<guid>|||1`, intención `useItem` del
  sprint 21): el servidor cambia el signo sellado por el activo (o al revés) en una transacción y
  manda `cs` «Compagnon sélectionné : <nombre>…» o «Compagnon désactivé…». Requisitos: nivel 30 a
  200, fuera de combate, intercambio y artesanía, cantidad 1, sin objetivo.
- Las plantillas están en `lang.items` (tipo 24). Iconos de hechizos del compañero:
  `RC/demonis/images/sorts/compagnons/27242..27265.png`.
- En combate, el compañero es un luchador que controla su dueño con el protocolo de cambio de
  control (`SC`, `AB`, `AI`, `Aa`, `SL`, `SLA`, `XC`, D §3.17, `fight/Fight.java:2025-2055`). Pasar
  turno con `Gt` se aplica al compañero si es su turno (`GameClient.java:6389-6398`).

### Navegación (VERIFICADO `game/GameClient.java:396-466, 528-549`, `feature/navigation/*`)

| Dir | Paquete | Formato | Notas |
|---|---|---|---|
| C→S | `YEQ` | literal | sin respuesta en combate o sin celda |
| S→C | `YEM` | `YEM|<mapId>|<dir>:<celda>,<dir>:<celda>…` (lista vacía posible) | `dir ∈ gauche, droite, haut, bas`; ejemplo `YEM|7438|gauche:15,haut:3` |
| C→S | `YED|<dir>` | acepta `gauche/droite/haut/bas`, `left/right/top/bottom`, `ouest/est/nord/sud`, `west/east/north/south` (`WorldNavigation.java:636-663`) | arranca una ruta de un salto; `cs` «sortie <dir> selectionnee» o «aucune sortie accessible sur ce bord…» |
| C→S | `YAP|<x>|<y>` | coordenadas del mapa (enteros, admite negativos) | `cs` «Autopilot actif : n changement(s)…» o un error en `cs` |
| C→S | `YAC` | literal | cancela; sin respuesta; el movimiento en curso sigue hasta su `GKK` |
| S→C | `GA<idAcción>;1;<idPersonaje>;a<celda2><camino>` | movimiento generado por el servidor (`GameClient.java:6601-6630`) | el cliente lo anima y **responde `GKK<idAcción>`** al terminar, aunque no lo haya pedido |
| S→C | `YAM|<idGrupo>,<idGrupo>…` | ids **negativos** de grupo de monstruos, ordenados; `YAM|` = ninguno | llega tras cada `GM` de grupos (`SocketManager.java:356-361, 565-590`, `ArchimonsterMarkerManager.java:34-48`) |
| C→S | `YAM|<idGrupo>` | atacar ese grupo al llegar a una celda adyacente (15 s de memoria) | ya es `attackGroup` (sprint 16) |

- Un `GA001` del jugador cancela el Autopilot (`GameClient.java:6638-6641`). El Autopilot pasa
  al mapa siguiente cuando el cliente manda `GI` tras el `GDM` (`GameClient.java:6343-6369`,
  `onClientMapReady`): el flujo normal de cambio de mapa del sprint 14 ya lo hace.
- `YAP` y `YED` fuera de combate. Desde un mazmorra, `YAP` responde «indisponible depuis un
  donjon» (`AutopilotManager.java:113`).
- El `YEM` se pide al cargar cada mapa fuera de combate. Uno cuyo `mapId` no sea el actual se
  descarta (respuesta tardía, changelog 1.8.26).

### Rareza (VERIFICADO; parser y colores ya en el sprint 21)

`ItemInstance.rarity.tier` 0..3 (Común `#FFFFFF`, Rara `#0070DD`, Épica `#A335EE`, Legendaria
`#FF8000`). Llega en `ASK`, `OAKO`, `OCO` (21), `EmK`/`EMK` (22, campo de rareza) y como `f186`
en enlaces de chat (16). Aquí solo se unifica cómo se pinta.

### SmartLoot (VERIFICADO D §3.10)

Sin paquetes propios: los objetos llegan en el `GE` nativo y el bestiario (sprint 27) ya separa
los drops `SmartLoot`. Este sprint no tiene trabajo de cliente para SmartLoot salvo comprobar en
el e2e de combate del 18 que un drop de un monstruo con SmartLoot aparece en el resultado (T12).

### Gladiatrool (VERIFICADO `feature/gladiatrool/GladiaProtocol.java:18-39`, `GladiaRuntime.java:136, 400-420, 528-545`, `game/GameClient.java:190-194`)

| Dir | Paquete | Formato |
|---|---|---|
| C→S | `YGA|view` | pide el estado; más de una cada 250 ms se ignora en silencio |
| C→S | `YGA|exit` | abandona la partida (fuera de combate) |
| C→S | `YGA|<acción>|<idPetición>|<revisión>|<arg>|<hueco>` | exactamente 6 campos; `idPetición` `[A-Za-z0-9_-]{8,80}`; `revisión` ≥ 0 (la última `revision` recibida); `arg` ≤ 120 caracteres; `hueco` -2..3; línea ≤ 600 caracteres |
| S→C | `YGS|<JSON codificado>` | `URLEncoder.encode(json).replace("+","%20")`; JSON ≤ 40 000 caracteres |

Acciones (`GladiaRuntime.java:528-545`): `start` (arg vacío, hueco 0; entra al mapa 15000),
`wallet` (arg = `key` de `legacyRewards`), `reward` (arg = `key` de `rewards`), `buy` (arg = `id`
de una oferta de `run.shop`, hueco destino), `replace` (arg = id de oferta, hueco a sustituir),
`sell` (hueco), `merge` (hueco, arg = otro hueco en decimal), `reroll` (arg vacío), `next` (arg
vacío; pasa a la sala siguiente, mapa `15000 + 8 * sala`). Huecos: 0..3 tónicos, -1 pasivo
(`GladiaEngine.java:22`); -2 sin uso conocido. Errores: `cs` «Gladiatrool : <motivo>».

JSON de `YGS` (`GladiaProtocol.java:28-38`): `{ schema:1, revision, owner, gladiatons, medals,
valiant, karnage, entries, incarnation, run?: { id, incarnation, room, phase, coins,
unconfirmedGains, shop:[{ id, tonic, price, bought, available, unavailableReason }], slots:[tónico|null ×4],
passive: tónico|null, spells:{ "<idHechizo>": { tier, bestElement } } }, server, actions:{ reroll:
number|null, resale:[number|null ×5] }, canStart, quests:[{ id, cycle, active, incarnation,
objectives, completed, counts, quotas, expiresAt }], rewards:[{ key, template, name, enabled,
price, reason }], legacyRewards:[{ key, name, template, price, currency, reason, enabled }],
rewardShop, bouftea }`. `tónico = { family, kind:"STAT"|"SPELL"|"PASSIVE", grade:"SIMPLE"|"MAGNUS"|
"PERFECTUM"|"DIVINUS", tier, spell, resale, stats, triggers }` (`GladiaState.java:24-26, 57-67`).
`phase ∈ READY, FIGHT, SHOP, COMPLETE, LOST, ABANDONED, EXITED`. `resale[0]` es el pasivo y
`resale[1..4]` los huecos 0..3.

- **Confirmación pendiente**: si una transacción queda sin confirmar, el servidor responde `BN` a
  **cualquier** paquete que no sea `YGA|view` y no lo procesa (`GameClient.java:190-194`), y solo
  `YGA|view` la resuelve (`GladiaRuntime.java:403-416`).
- Entradas por diálogo (`GladiaDialogs.java:11-24`): respuestas añadidas por el servidor
  `53000` (ver), `53001`/`53002` (aceptar/reclamar Maratón), `53003`/`53004` (aceptar/reclamar Los
  Doce), `53005` (reclamar Karnage), `53006`/`53007` (aceptar/reclamar Sacheur), con los PNJ 1455
  y 405 en el mapa 12277 (y 405 en las salas) y 1453 (Gladiatroc) en el mapa 3451. **No están en
  `lang.dialog`** (comprobado): el diálogo del 22 las mostraría como «Respuesta <id>».
- Catálogos del servidor para el cliente: `02-game/gladiatrool/client-enemies.json` (formato
  `lang.monsters`), `client-spells.json` (formato `lang.spells`, ids 30000+), `client-rewards.json`
  (`{ items, rides }`), `tonics.json` y `weapons.json`. El loader lleva copias
  (`DemonisGladiaCatalog1854`, `DemonisGladiaTonics1854`…).
- Requisitos: nivel ≥ 50; las clases modernas no pueden entrar (`GladiaPolicy.modernRefused`).

### Mapas de Frigost para la verificación

20605 (zaap de La Bourgade, [-78,-41], captura `frigost.png`), 20620 y 21605 (inicio de misiones),
21826 (`.fouiller` del Bastión), 21900 y 20694 (fondos especiales del sprint 12). Todos están en la
BD local con `mapData`.

## Entregables

| Ruta | Qué es |
|---|---|
| `fixtures/golden/quest/*.jsonl`, `fixtures/golden/demonis/{nav,archimonster,gladia,fouiller}-*.jsonl` | Capturas (T1) |
| `fixtures/scenarios/sprint29-frigost.jsonl`, `sprint29-gladiatrool.jsonl` | Escenarios de réplica |
| `packages/protocol/src/packets/quest.ts`, `packages/protocol/src/packets/demonis/{navigation,gladiatrool}.ts` | Parsers y emisores |
| `packages/game-core/src/state/{quests,navigation,gladiatrool}.ts` | Reducers y selectores |
| `packages/game-core/src/quests/objectiveText.ts` | Texto de objetivos |
| `packages/game-core/src/intents/{quests,navigation,gladiatrool,frigost}.ts` | Intenciones |
| `packages/game-core/src/session/outboundGate.ts` | Puerta de salida de la sesión |
| `packages/game-core/src/frigost/companions.ts` | Tabla de signos y `selectActiveCompanion` |
| `packages/game-core/src/items/rarity.ts` | `rarityStyle`, `compareByRarity` (si el 21 no los dejó) |
| `tools/pipeline/src/stages/demonis-gladiatrool.ts` | Copia y valida catálogos de Gladiatrool |
| `packages/world/src/overlays/{edges,archimonster}.ts` | Superposiciones del mundo |
| `packages/ui/src/panels/quests/*`, `gladiatrool/*`, `packages/ui/src/hud/{CompanionBadge,FrigostSearchButton,AutopilotChip}/*` | UI |
| `apps/desktop/e2e/visual/sprint29-*.spec.ts`, `fixtures/visual/flash/frigost/*.png` | Capturas |
| `tools/bot/e2e/sprint29-*.e2e.ts` | E2E |
| `tools/pipeline/src/shapes/{dmp,modern-loader,demonis-modern-terrain,demonis-modern-terrain-worker}.ts`, `assets-out/demonis/modern-terrain/` | Decorados de los mapas modernos (T13) |
| `packages/game-core/src/rules/modernDecor.ts`, `packages/assets-runtime/src/modernDecor.ts`, `packages/world/src/map/modern.ts` | Admisión, lectura y dibujo de los mapas modernos (T13) |
| `sprints/reports/sprint-29.md` | Informe |

## Tareas

### T1: capturas de misiones, navegación, `.fouiller` y Gladiatrool (SONNET, captura con el bot y el oráculo)

- **Lectura:** `tools/oracle-proxy/README.md`; `docs/TESTING.md`; C9; este sprint, todo «Contexto
  mínimo».
- **Pasos:**
  1. Misiones, con `dctest1`: `QL`, `QS<id>` de la primera; después habla con la Maire Cantile
     (PNJ 98634) en el mapa 21605 con `BATP 21605 <celda libre>` y graba el `Im054` y el `QL`/`QS`
     posteriores (anota el nivel: la misión 613 pide nivel > 49).
  2. `.fouiller` en el mapa 21826: envía en crudo `BM*|.fouiller|` y, 600 ms después,
     `BM*|.fouiller`; anota cuál produce un `cs` de `FrigostQuestRuntime` y cuál otra cosa. La
     ganadora fija el emisor de T2.
  3. Navegación en un mapa normal (por ejemplo 7411): `YEQ` → `YEM`; `YED|<primera dir>` y graba
     `cs`, `GA`, el `GKK` que manda el bot, `GDM` y el siguiente `YEM`; `YAP|<x>|<y>` a dos mapas de
     distancia y graba toda la ruta (cada `GA` del servidor y cada `GKK`); un `YAP` seguido de `YAC`.
  4. Archimonstruos: busca con `SELECT` en la BD local un mapa con grupo que contenga un monstruo
     de tipo archimonstruo (`Constant.MONSTRES_LES_ARCHIMONSTRES`) o fuerza uno con el comando admin
     de grupos de monstruos si existe; graba `GM` + `YAM|…`. Si no se consigue, golden sintético
     marcado `"synthetic":true` con el formato del contexto y nota en el informe.
  5. Gladiatrool con `dctest3` (nivel ≥ 50, clase 1..12): `YGA|view`, el diálogo con el PNJ 1455
     en el mapa 12277 hasta la respuesta 53000, `YGA|start|<id>|<rev>||0` y los `YGS` que siguen,
     `YGA|exit`. Graba también un `YGA` con revisión antigua (error «Vue obsolète…»).
  6. Con el oráculo y el cliente Flash: abrir el diario de misiones, doble clic en el minimapa, y
     abrir Gladiatrool desde el PNJ; graba lo que manda el loader.
  7. Guarda anonimizado: `quest/list-detail.jsonl`, `quest/start-im054.jsonl`,
     `demonis/fouiller.jsonl`, `demonis/nav-edges.jsonl`, `demonis/nav-autopilot.jsonl`,
     `demonis/nav-autopilot-cancel.jsonl`, `demonis/archimonster.jsonl`, `demonis/gladia-view.jsonl`,
     `demonis/gladia-start-exit.jsonl`, `demonis/gladia-stale.jsonl`, y los escenarios
     `sprint29-frigost.jsonl` y `sprint29-gladiatrool.jsonl`.
- **Checks nombrados:** `node -e` que cuente líneas `"dir":"in"` por fichero (todas > 0); el
  informe dice qué variante de `.fouiller` funciona; `pnpm test -- golden` sigue en verde.
- **Test primero:** no.

### T2: diario de misiones y `.fouiller` en el núcleo (SONNET, parsers y reglas con spec cerrada)

- **Lectura:** este sprint, «Misiones nativas» y «`.fouiller`»; `formatEffect` del sprint 21;
  `intents/commands.ts` del sprint 27; goldens de T1.
- **Pasos:**
  1. Tests primero de `objectiveText` con la tabla de tipos (rojo en el informe).
  2. Parsers: `quest.list` `{ quests:[{ id, done }] }` (quita el `+` inicial; `QL+` = lista vacía);
     `quest.detail` `{ id, currentStep:number|null, objectives:[{ id, done }], previousStep, nextStep,
     dialogId:number|null, dialogParams:string }`.
  3. `QuestsState = { list: { id, done }[] | null, details: ReadonlyMap<number, QuestDetail>,
     openId:number|null, stale:boolean }`. Un `info.message` con id 54, 55 o 56 marca `stale`.
  4. `objectiveText(objective, lang)` con la tabla del contexto; `questView(detail, lang)` →
     `{ name, step:{ name, description, rewards:{ xp, kamas, items } }, objectives:[{ text, done,
     position?:{x,y} }] }`.
  5. Intenciones: `questsOpen {}` (`QL`), `questDetail { id }` (`QS<id>`, solo ids de `list`),
     `questsRefresh {}` (manda `QL` y, si hay `openId`, `QS<openId>`; como mucho una vez por
     segundo) y un efecto que lanza `questsRefresh` cuando `stale` pasa a `true` con el diario
     abierto. `searchSpot {}` en `intents/frigost.ts`: usa `runCommand` del 27 con la línea que
     fijó T1 (si la ganadora es sin `|` final, `CommandQueue` gana la opción `raw: true` que no
     añade el `|`).
- **Checks nombrados:** `parses QL empty list with plus`, `parses QS with empty previous and dialog`,
  `objectiveText resolves npc item and quantity for type 3`, `objectiveText falls back to raw param`,
  `Im055 marks journal stale`, `searchSpot goes through command queue`; golden `quest/*` y
  `demonis/fouiller` en verde.
- **Test primero:** sí (interpreta reglas de texto del juego).

### T3: navegación, Autopilot y archimonstruos en el núcleo (SONNET, reducer y reglas con spec cerrada)

- **Lectura:** este sprint, «Navegación»; el reducer de movimiento y `GKK` del sprint 14
  (`packages/game-core/src/reducers/move*.ts` o equivalente, informe del 14); `selectMinimap` del
  16; goldens de T1.
- **Pasos:**
  1. Parsers: `demonis.edgeExits` `{ mapId, exits:[{ dir:"left"|"right"|"top"|"bottom", cell }] }`
     (normaliza los nombres franceses); `demonis.archimonsters` `{ groupIds:number[] }` (vacío si
     `YAM|`). El prefijo `YAM|` S→C no choca con el emisor C→S.
  2. Estado: `edges = { mapId, exits } | null` (se descarta si `mapId` no es el mapa actual; se
     vacía al entrar en combate o al cambiar de mapa); `archimonsters` = conjunto de ids (se
     vacía al cambiar de mapa); `autopilot = { active:boolean, target:{x,y}|null, since:number }`.
  3. Autopilot: `active` pasa a `true` al enviar `YAP` o `YED`; vuelve a `false` al enviar `YAC` o
     un `GA001` propio, al entrar en combate, al recibir un `cs` cuyo texto (sin etiquetas) empiece
     por `Autopilot :` o `Navigation :` y contenga `annule`, `aucune`, `impossible`, `indisponible`
     o `deja`, o tras 15 s sin ningún `GA` del servidor sobre el propio personaje desde el último
     cambio de mapa. Lo comprueba un test con reloj falso.
  4. **Movimiento no pedido**: un `GA<id>;1;<idPropio>;…` que llega sin acción propia en curso se
     anima como cualquier movimiento y, al terminar, se manda `GKK<id>` (si el reducer del 14 ya lo
     hace para cualquier `GA` propio, solo se añade el test).
  5. Intenciones: `edgeQuery {}` (`YEQ`; se lanza sola al terminar la carga de un mapa fuera de
     combate), `edgeGo { dir }` (`YED|<gauche|droite|haut|bas>`; solo si `dir` está en `edges`),
     `autopilotTo { x, y }` (`YAP|x|y`; fuera de combate; rechaza si ya está en esas coordenadas),
     `autopilotCancel {}` (`YAC`; solo si `active`).
  6. Selectores para el mundo: `selectEdgeOverlay(state)` → `{ dir, cell }[]` (vacío en combate o
     espectador); `selectArchimonsterMarkers(state)` → ids de actor de grupos presentes en
     `actors` y en `archimonsters` (vacío en combate). El `Minimap` del 16 gana la prop
     `onCellDoubleClick(x, y)` cableada a `autopilotTo`. En el mapa del mundo del sprint 24 (T12), añadir el bloque «Ir a» (coordenadas y botón) que llama a `autopilotTo`, y que el doble clic, además de la marca, lo ofrezca; hoy el panel solo tiene «Buscar coordenadas», que mueve la vista (decisión del usuario, 23-oct-2026).
- **Checks nombrados:** `parses YEM french directions`, `drops YEM of another map`,
  `parses YAM negative ids and empty`, `autopilot stops on own GA001`, `autopilot stops after 15s idle`,
  `sends GKK for server initiated own move`, `edgeGo refuses missing dir`; golden `demonis/nav-*` y
  `demonis/archimonster` en verde.
- **Test primero:** sí (reglas de tiempo y de movimiento).

### T4: diario de misiones y botón `.fouiller` (SONNET, UI con el sistema de diseño)

- **Lectura:** `docs/design-system.md` y `<Window>`; `questView` y las intenciones de T2;
  `MenuButtons` del sprint 16 (el botón «Misiones» estaba deshabilitado hasta este sprint).
- **Maqueta:** `<Window id="quests" title="Mis misiones">` de 760×560.
  - Columna izquierda 300: pestañas «En curso» y «Terminadas» (150×36) con contador; campo de
    búsqueda de 268 (filtra por nombre plegado sin tildes); lista de 11 filas de 36 con el nombre y,
    en «En curso», el nombre de la etapa actual en `--c-text-muted` si está cargada; paginador
    abajo.
  - Detalle 428: nombre en `--fs-xl`; etapa actual con nombre y descripción; lista de objetivos
    con casilla (hecho en `--c-ok` y tachado suave) y, si tienen `x,y`, un enlace de posición que
    pone la bandera del minimapa (misma función que los enlaces `[x,y]` del chat, sprint 16);
    bloque «Recompensas» (XP, kamas, objetos con `ItemSlot` de 32); botones «Etapa anterior» y
    «Etapa siguiente» solo informativos (muestran nombre de `previousStep`/`nextStep`).
- **Botón `.fouiller`** (`FrigostSearchButton`): botón redondo de 40 con lupa en el banner, junto
  al menú «+», visible solo en mapas de Frigost (superárea de Frigost en `lang.maps`; el id de
  superárea se apunta en el informe) o si el diario tiene una misión de Frigost en curso. Llama
  `searchSpot`. Deshabilitado en combate.
- **Estados:** cargando (sin `QL`: esqueleto), vacío («No tienes misiones en curso» / «Aún no has
  terminado ninguna misión»), error (5 s sin respuesta: «El servidor no respondió»), normal,
  desactualizado (`stale`: icono de refresco girando mientras llega el nuevo `QL`).
- **Checks nombrados:** `QuestJournalWindow splits running and done`, `QuestJournalWindow position link sets flag`,
  `QuestJournalWindow refreshes when stale`, `FrigostSearchButton disabled in fight`; capturas
  `sprint29-quests.png` y `sprint29-quests-empty.png` aprobadas (réplica, umbral 1 %).
- **Test primero:** no.

### T5: catálogos de Gladiatrool en el pipeline y textos de diálogo (SONNET, datos con validación)

- **Lectura:** este sprint, «Gladiatrool»; `tools/pipeline/src/cli.ts`; `spellInfo` del sprint 28;
  el reducer de diálogo del 22 (`packages/game-core/src/state/dialog.ts`).
- **Pasos:**
  1. Etapa `demonis-gladiatrool`: copia `client-enemies.json`, `client-spells.json`,
     `client-rewards.json`, `tonics.json` y `weapons.json` desde `../Demonis/02-game/gladiatrool/` a
     `assets-out/demonis/gladiatrool/` con `stableStringify`, valida su forma (claves numéricas en
     enemigos y hechizos; `schema:1` en tónicos y armas) y los registra en `manifest.json`.
  2. `spellInfo` (28) consulta también `gladiatrool/spells.json` para ids que no estén en
     `lang.spells` ni en el catálogo moderno.
  3. Textos locales de las respuestas 53000..53007 en `packages/ui/src/i18n/es.json`
     (`dialog.answer.53000` «Ver Gladiatrool», `53001` «Aceptar el Maratón», `53002` «Reclamar el
     Maratón», `53003` «Aceptar Los Doce», `53004` «Reclamar Los Doce», `53005` «Reclamar
     Karnage», `53006` «Aceptar el Sacheur», `53007` «Reclamar el Sacheur»; nombres tomados de las
     constantes de `GladiaDialogs.java:11`). El diálogo del 22 usa estos textos cuando el id no
     está en `lang.dialog`.
- **Checks nombrados:** `pnpm pipeline demonis-gladiatrool` imprime
  `demonis-gladiatrool: 5 catálogos, 0 errores`; `spellInfo resolves gladiatrool spell 30000`;
  `dialog shows local text for answer 53000`.
- **Test primero:** no.

### T6: protocolo de Gladiatrool y puerta de salida (SONNET, regla cerrada sobre la sesión; revisión OPUS)

- **Lectura:** este sprint, «Gladiatrool»; `docs/CONTRACTS.md` C4 (`Session.do`); el código de
  `createSession` (sprint 04); `decodeJavaUrl` del sprint 27.
- **Pasos:**
  1. Tests primero de la puerta y de la máquina (rojo en el informe).
  2. Parser `demonis.gladiaState` `{ state: GladiaView }`: `decodeJavaUrl` y `JSON.parse`; valida con
     un validador escrito a mano (sin dependencias nuevas) los campos del contexto; un campo
     desconocido se conserva, uno obligatorio ausente da `malformed`.
  3. `OutboundGate` en `session/outboundGate.ts`: `close(reason, allow:(line)=>boolean)`, `open()`.
     Mientras está cerrada, `Session.do` no envía nada salvo las líneas que cumplen `allow`; lo
     retenido se descarta (no se reenvía al abrir) y la intención devuelve
     `{ ok:false, reason:"gladiatroolPending" }`.
  4. `GladiatroolState = { view: GladiaView|null, awaiting: { requestId, action, sentAt }|null,
     lastError:string|null }`. Intención `gladiaAction { action, arg?, slot? }`: genera
     `requestId` con un generador inyectado (`"g" + 16 caracteres [a-z0-9]`), usa
     `view.revision`, valida longitudes y huecos del contexto, envía y **cierra la puerta** con
     `allow = line === "YGA|view"`. La puerta se abre al recibir el siguiente `YGS` (y `awaiting`
     pasa a `null`) o al recibir un `cs` que empiece por «Gladiatrool : » (error sin transacción).
     Si pasan 3 s sin `YGS`, manda `YGA|view` (respetando 250 ms) y repite cada 3 s hasta 5 veces;
     después deja `lastError = "timeout"` y la puerta cerrada hasta un `YGS`.
  5. Un `BN` recibido mientras `view.run` existe y la puerta está abierta indica que el servidor
     tiene una transacción pendiente que el cliente no conoce: cierra la puerta igual y manda
     `YGA|view`.
  6. Intenciones `gladiaView {}` (`YGA|view`, como mucho una cada 300 ms) y `gladiaExit {}`
     (`YGA|exit`, rechazada en combate).
- **Checks nombrados:** `parses YGS with run and shop`, `gate blocks moves while awaiting gladia`,
  `gate lets YGA view through`, `gate opens on next YGS`, `retries view every 3s up to five`,
  `unexpected BN closes gate and asks view`, `gladiaAction rejects slot out of range`; golden
  `demonis/gladia-*` en verde.
- **Test primero:** sí (corrige el caso de bloqueo del servidor y toca una regla de la sesión).

### T7: compañeros fuera y dentro de combate (OPUS, depende del cambio de control en combate)

- **Lectura:** este sprint, «Compañeros de Frigost»; D §3.17 (`docs/research/02-funciones-demonis.md`);
  informes de los sprints 18 y 20 (qué implementan de `SC`/`AB`/`AI`/`Aa`/`SLA`/`XC`);
  `useItem` del 21.
- **Pasos:**
  1. `frigost/companions.ts`: tabla de signos del contexto, `selectActiveCompanion(inventory)` →
     `{ id, name } | null` y `companionSigns(inventory)` → signos que tiene el personaje (sellados o
     activo). Intención `toggleCompanion { guid }` que valida nivel 30..200, fuera de combate y
     signo en mochila, y llama `useItem { guid, quantity:1 }`.
  2. `CompanionBadge` en el banner (32×32 con el icono del compañero, tooltip con su nombre y
     «Activo»; clic abre un menú con los signos para cambiar o desactivar). Oculto si no tiene
     signos.
  3. En combate: comprueba con un escenario grabado (T1 no lo cubre: graba aquí uno con
     `dctest1` y un compañero activo contra un grupo débil) que, cuando le toca al compañero, la
     sesión pasa a pilotarlo (barra de hechizos con sus 6 hechizos, `Gt` pasa su turno) usando lo
     que dejaron el 18 o el 20. Si ninguno implementó el cambio de control, esta parte queda
     `BLOQUEADO` (ver Preguntas abiertas) y el informe lo dice.
- **Checks nombrados:** `selectActiveCompanion finds active sign`, `toggleCompanion refuses in fight`,
  `CompanionBadge hidden without signs`; escenario `fixtures/scenarios/sprint29-companion-fight.jsonl`
  reproducido en `packages/game-core/test/scenarios/companion.test.ts` con el turno del compañero
  controlado.
- **Test primero:** no.

### T8: superposiciones del mundo: barras de borde y logo de archimonstruo (OPUS, renderer)

- **Lectura:** `packages/world/README.md` (contrato de capas del 12); `docs/CONTRACTS.md` C7;
  selectores de T3; captura `Demonis/docs/screenshots/frigost.png` (soles en los bordes).
- **Pasos:**
  1. Capa `overlay` por encima de los actores y por debajo de la UI de combate. Por cada salida de
     `selectEdgeOverlay`: una franja translúcida de 24 unidades a lo largo del borde del mapa en esa
     dirección (color `--c-accent-soft` al 25 %, 45 % al pasar el ratón) y un marcador con forma de
     sol de 28 unidades centrado en la celda indicada (asset SVG de `demonis/ui` o dibujado con
     Graphics si no existe; anótalo).
  2. Clic en la franja o en el sol emite `edgeClick { dir }`; `WorldHost` (12) lo convierte en
     `edgeGo`. El clic en franja no debe disparar `cellClick`.
  3. Logo de archimonstruo: `assets-out/demonis/archimonstre.webp` (convertido de
     `RC/demonis/archimonstre.png`, 1 MB, a 96 px de alto) sobre la cabeza del actor del grupo,
     siguiéndolo al moverse; se oculta en combate y cuando `markers` ya no lo incluye.
  4. Nada se recrea si llega un `YEM` tardío (lo filtra el reducer) y todo se borra al cambiar de
     mapa o al entrar en combate.
- **Checks nombrados:** `edge overlay click emits edgeClick not cellClick` (test de `world` sin
  GPU con el árbol de escena), capturas `sprint29-edges.png` (mapa 7411 en réplica) y
  `sprint29-archimonster.png` aprobadas.
- **Test primero:** no.

### T9: rareza en todas las superficies (SONNET, UI pequeña con regla única)

- **Lectura:** `packages/ui/src/components/ItemSlot/*` (sprint 15); paneles de los sprints 21, 22 y
  23 y el `ItemLink` del 16; este sprint, «Rareza».
- **Pasos:**
  1. `items/rarity.ts`: `rarityStyle(tier)` → token (`--c-rarity-common|rare|epic|legendary`, se
     añaden a `tokens.css` con los colores del contexto) y `compareByRarity(a, b)` (desc).
  2. `ItemSlot` recibe `rarity` y pinta el marco de 2 unidades (Común sin marco) y el nombre del
     tooltip con ese color. Inventario (21), banco, tienda e intercambio (22), enlaces de chat (16) y
     las pestañas de inventario del panel Héroes (19/20) pasan `rarity`; el orden «por rareza» de
     esos paneles usa `compareByRarity`.
  3. `grep` de comprobación: ningún componente de `packages/ui` usa los cuatro colores literales
     fuera de `tokens.css` (lo vigila ya `check-tokens`).
- **Checks nombrados:** `ItemSlot rarity frame per tier`, `ItemLink colored by f186 tier`,
  `compareByRarity orders legendary first`; captura `sprint29-rarity-slots.png` (rejilla con los
  cuatro tiers) aprobada.
- **Test primero:** no.

### T10: ventana Gladiatrool (OPUS, UI grande con muchos estados)

- **Lectura:** `docs/design-system.md`; este sprint, «Gladiatrool»; selectores e intenciones de T6;
  catálogos de T5; D §3.11.
- **Maqueta:** `<Window id="gladiatrool" title="Gladiatrool">` de 900×640.
  - Cabecera de cartera 56: Gladiatones, Medallas antiguas, Medallas valerosas y, en partida,
    Monedas de la partida (`run.coins`, con `+unconfirmedGains` en gris si es > 0); a la derecha,
    encarnación elegida (nombre de la clase) y entradas gratis.
  - Pestañas (140×36): «Mi partida», «Tienda» (solo con `run.phase === "SHOP"`), «Misiones»,
    «Recompensas» (solo junto a Gladiatroc: `rewardShop`).
  - «Mi partida»: sin partida, tarjeta con «Lanzar una partida» (`primary`, habilitado si
    `canStart`) y motivo si no; con partida, sala `room` / 10, fase en español (Preparada,
    Combate, Tienda, Completada, Perdida, Abandonada, Salida), los 4 huecos de tónico y el pasivo
    (tarjetas de 120×140 con nombre de familia, grado, nivel y precio de reventa de `actions.resale`),
    los 15 hechizos de la encarnación con su rango (`tier`, `bestElement`) y los botones «Sala
    siguiente» (`next`, solo en Tienda) y «Abandonar» (`exit`, con confirmación).
  - «Tienda»: subpestañas Características / Hechizos / Pasivo (por `tonic.kind`), rejilla de 2×3
    ofertas de 268×120 con paginación; cada oferta con nombre, grado, efectos, precio y botón
    «Comprar» (elige hueco libre; si no hay, abre «Sustituir» con los 4 huecos); «Relanzar»
    (`reroll`, con su precio de `actions.reroll`); en cada hueco, «Vender» y «Fusionar con…».
  - «Misiones»: tarjetas de Maratón, Los Doce y Sacheur con objetivos, recuentos, cuotas y
    caducidad (`expiresAt` en fecha local).
  - «Recompensas»: dos listas, `rewards` (Medallas valerosas) y `legacyRewards` (Gladiatones o
    medallas antiguas), con icono del objeto, precio, motivo si no está disponible y botón
    «Canjear» (`reward`/`wallet`).
- **Estados:** sin vista (antes del primer `YGS`: esqueleto), normal, esperando confirmación
  (`awaiting`: velo sobre la ventana con «Confirmando con el servidor…» y todos los botones
  inactivos; a los 15 s, «Sin confirmación. Puedes consultar de nuevo» con botón que llama
  `gladiaView`), error (`lastError` o `cs` «Gladiatrool : …» en banda `--c-danger`), deshabilitado
  (en combate: todo inactivo salvo cerrar), no disponible (nivel < 50 o clase 21..27: texto con el
  motivo).
- **Apertura:** un `YGS` abre la ventana si en los 5 s anteriores la sesión envió `DR…|53000` o un
  `YGA`, o si llega con `run` activo y la ventana no se cerró a mano en esa partida.
- **Checks nombrados:** `GladiatroolWindow disables everything while awaiting`,
  `GladiatroolWindow buy picks free slot`, `GladiatroolWindow resale from actions`,
  `GladiatroolWindow hides shop outside SHOP phase`; capturas `sprint29-gladia-run.png`,
  `sprint29-gladia-shop.png`, `sprint29-gladia-awaiting.png` aprobadas (réplica
  `sprint29-gladiatrool.jsonl`; la tienda con un `YGS` de fase SHOP grabado en T1 o sintético
  marcado).
- **Test primero:** no.

### T11: verificación visual de Frigost (SONNET, capturas y comparación numérica; criterio visual de OPUS)

- **Lectura:** `docs/visual-capture.md` (sprint 12); informe del sprint 10 (SSIM y umbrales);
  este sprint, «Mapas de Frigost para la verificación».
- **Pasos:**
  1. Captura en el cliente Flash los 6 mapas de la lista siguiendo `docs/visual-capture.md` y
     guárdalos en `fixtures/visual/flash/frigost/<id>.png`.
  2. Exporta los 6 mapas con `tools/bot/scripts/export-map-fixtures.ts` (sprint 11) a
     `fixtures/maps/` y añade un caso por mapa a `apps/desktop/e2e/visual/sprint29-frigost.spec.ts`
     con el umbral SSIM del sprint 10.
  3. Los mapas que no pasen se listan en el informe con la diferencia medida y quedan
     `PENDIENTE-UI` para OPUS (no se ajusta el renderer en esta tarea).
- **Checks nombrados:** `pnpm test:ui -- sprint29-frigost` con el resultado por mapa en el informe.
- **Test primero:** no.

### T12: e2e de misiones, navegación y Gladiatrool (SONNET, tests contra Demonis)

- **Lectura:** `docs/TESTING.md`; helpers del bot; este sprint, T2, T3 y T6.
- **Pasos:**
  1. `tools/bot/e2e/sprint29-quests-nav.e2e.ts` con `dctest1`: `questsOpen` → `quest.list`;
     `questDetail` de la primera → `quest.detail`; `BATP 7411 <celda>`, espera `demonis.edgeExits`
     tras la carga; `edgeGo` de la primera salida → cambio de mapa con `GKK` enviado por el bot;
     `autopilotTo` a un mapa vecino → llega al destino; `autopilotTo` + `autopilotCancel` →
     `autopilot.active === false`; en 21826, `searchSpot` → un `cs` de Frigost.
  2. `tools/bot/e2e/sprint29-gladiatrool.e2e.ts` con `dctest3`: `gladiaView` → `GladiaState`;
     si `canStart`, `gladiaAction { action:"start" }` → `YGS` con `run`, comprobando que durante la
     espera la puerta retuvo un `moveTo` lanzado a propósito; `gladiaExit` → `YGS` sin partida
     activa.
  3. Si el combate del 18 tiene e2e con botín, añade la comprobación de SmartLoot del contexto
     (un drop de un monstruo con SmartLoot aparece en el resultado); si no, anótalo en
     `docs/backlog.md`.
  4. `resetCharacter()` en todas las cuentas usadas.
- **Checks nombrados:** `pnpm test:e2e -- sprint29` con `2 passed`.
- **Test primero:** no.

### T13: decorados de los mapas modernos (OPUS, renderer y etapa del pipeline)

Añadida tras T11-fix (`sprints/reports/sprint-29-t11-fix.md`): en los mapas que admite
`DemonisModernTerrain` el Flash dibuja suelos, objetos y primer plano propios de cada mapa,
servidos desde `clips/gfx/modern-packs/<id>.dmp`.

- **Lectura:** `sprints/reports/sprint-29-t11-fix.md`, `packages/world/README.md` (§5, §8, §17),
  `tools/pipeline/README.md`, `Demonis/03-retro/resources/app/modern-resource-store.cjs` (solo
  lectura) y el desensamblado de `loader.swf` (`tools/pipeline/src/avm1/disasm.ts`).
- **Pasos:**
  1. Lector de los bancos `DMR1` y del catálogo del loader; etapa `demonis-modern-terrain` que
     publica una biblioteca por mapa en `assets-out/demonis/modern-terrain/<id>/`.
  2. `packages/world` usa esa biblioteca cuando el loader admite el mapa, con primer plano, soles,
     máscara y encuadre del loader, sin cambiar los mapas no modernos ni duplicar los soles de T8.
  3. Regenera `frigost-20605` y `frigost-20620` y mide el SSIM informativo del 20605.
- **Checks nombrados:** `tools/pipeline/test/unit/demonis-modern-terrain.test.ts`,
  `packages/game-core/test/rules/modernDecor.test.ts`, `packages/assets-runtime/test/modernDecor.test.ts`,
  `packages/world/test/modernDecor.test.ts` («modern map draws grounds and objects from its own
  library, with no background») y `pnpm test:ui -- sprint29-frigost`.
- **Test primero:** no (regla nueva sin implementación previa; las capturas fijan el antes).

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| Parsers y reglas de T2 | `packages/protocol/test/packets/quest.test.ts`, `packages/game-core/test/quests/objectiveText.test.ts` | Diario y textos |
| Parsers y reglas de T3 | `packages/protocol/test/packets/demonis/navigation.test.ts`, `packages/game-core/test/state/navigation.test.ts` | Bordes, Autopilot y archimonstruos |
| Puerta y Gladiatrool de T6 | `packages/game-core/test/session/outboundGate.test.ts`, `packages/game-core/test/state/gladiatrool.test.ts` | Bloqueo y reintentos |
| Golden `quest/*`, `demonis/nav-*`, `demonis/archimonster`, `demonis/fouiller`, `demonis/gladia-*` | `packages/protocol/test/golden` | Paquetes reales |
| Compañeros de T7 | `packages/game-core/test/frigost/companions.test.ts`, `packages/game-core/test/scenarios/companion.test.ts` | Signo activo y turno controlado |
| `edge overlay click emits edgeClick not cellClick` | `packages/world/test/overlays.test.ts` | Superposición |
| Componentes T4, T7, T9, T10 | `packages/ui/test/*.test.tsx` | Comportamiento |
| Capturas `sprint29-*.png` | `apps/desktop/e2e/visual/sprint29-*.spec.ts` | Aspecto aprobado |
| `sprint29 quests and navigation`, `sprint29 gladiatrool` | `tools/bot/e2e/sprint29-*.e2e.ts` | Flujos reales |

## Criterios de aceptación

```bash
pnpm check                               # verde, sin .skip ni .only
pnpm pipeline demonis-gladiatrool        # "demonis-gladiatrool: 5 catálogos, 0 errores"
pnpm test:ui -- sprint29                 # capturas aprobadas; Frigost con el resultado por mapa en el informe
pnpm test:e2e -- sprint29                # 2 passed contra Demonis en docker
```

## Fuera de alcance

- Mapa del mundo (mapa M) con las marcas de Frigost y el doble clic de Autopilot sobre él: sprint
  24 (este sprint solo cablea el minimapa del 16).
- Teletransporte de MJ con Ctrl y doble clic (`Basics.autorisedMoveCommand`, paquete INFERIDO):
  backlog.
- Mecánicas de los jefes de Frigost en combate (`feature/frigost/*Mechanic.java`): llegan como
  `GA` nativos y las pinta el combate (18).
- Sincronización de misiones entre héroes `YHQ` (sprint 20).
- Comandos `.autopilot <mapId>`, `.edge` y `.navinfo`: se pueden escribir en el chat; sin UI propia.
- Panel de Ajustes de SmartLoot (solo admin): backlog.
- Koliseo, Almanax y zonas (`k…`, `z…`): no existen en Demonis.

## Trampas conocidas

- `.fouiller` con el `|` final de `say` no se reconoce en el servidor (`msg.trim()` incluye el
  `|`); por eso T1 decide la línea con el bot antes de escribir el emisor.
- `YAM|` tiene dos sentidos: C→S ataca un grupo, S→C lista archimonstruos. El parser de servidor
  solo ve el segundo.
- Los ids de grupo de `YAM` son negativos (`GameMap.nextObjectId` empieza en -1 y baja).
- El Autopilot mueve al personaje sin que el cliente lo pida: sin `GKK<id>` la ruta se queda
  colgada en el servidor.
- Mientras Gladiatrool espera confirmación, **todo** paquete salvo `YGA|view` recibe `BN`, también
  los `GKK` y los movimientos: la puerta de salida existe para eso.
- `YGA|view` más de una vez cada 250 ms se ignora sin respuesta: los reintentos respetan 300 ms.
- En el Java, «objectif» de misión es la etapa del lang y «step» es el objetivo: no cruzar `Q.s` y
  `Q.o`.
- Los textos de servidor de Frigost, Autopilot y Gladiatrool llegan en francés por `cs`; las
  reglas de T3 que los leen comparan subcadenas francesas sin tildes en minúsculas, y se listan en
  un único sitio (`navigation.ts`) para poder cambiarlas.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | ¿Qué sprint implementa el cambio de control en combate? | Resuelta (orquestador, 10-oct-2026) | El sprint 17 (núcleo: `SC/AB/AI/Aa/SL/SLA/XC`, `controlledId`) y el 18 (barra y cabecera de la entidad controlada). T7 lo usa tal cual |
| 2 | Estado `gladiatroolPending` que bloquea `Session.do` | Resuelta (orquestador, 10-oct-2026) | Se acepta como ampliación de C4 (anotada en `docs/CONTRACTS.md`) |
| 3 | Los sprints 11, 12 y 16 asignaban barras de borde y Autopilot al 24; aquí se especifican en el 29 | Bajo | Si el 24 ya los hizo, T3 y T8 solo completan; si no, se hacen aquí |
| 4 | Regla del loader para abrir la ventana de Gladiatrool al recibir `YGS` (INFERIDA) | Bajo | La de T10, aplicada (T10, 25-oct-2026): el núcleo anota el último `DR…\|53000` o `YGA\|…` enviado y cada `YGS` decide `requested` con el reloj (`state/gladiatroolOpen.ts`); el host guarda por sesión el `run.id` en que se cerró a mano. Partida activa = fase READY, FIGHT o SHOP |
| 5 | Resolución de parámetros de objetivos de misión de tipos 5, 10, 11 y 13 (INFERIDA) | Bajo | La tabla del contexto con texto tal cual si no resuelve |
| 6 | Significado del hueco -2 de `YGA` | Bajo | No se usa. Visto en T10: `GladiaEngine.buy` lo trata como «primer hueco libre» (`GladiaEngine.java:133`); el cliente manda el hueco explícito |
| 7 | ¿Un sol por cada celda del `YEM`? Las celdas trigger (gfx 1029/1030/4088) ya pintan su sol en el mapa y el `YEM` de 20605 trae 17 celdas en `bas` | Bajo | Las celdas trigger no se repintan (solo reciben el clic); si ninguna celda del borde es trigger, un único sol dibujado con `Graphics` en su celda central (T8). No hay imagen del sol en `retroclient/demonis/` ni en `assets-out/demonis/ui` |
| 8 | Tamaño del logo de archimonstruo en pantalla (la imagen es de 73x96 px) | Bajo | 32 unidades de alto, con el pie 2 unidades sobre la base de la etiqueta del actor (T8) |
| 9 | Prioridad del clic sobre una barra de borde | Bajo | La barra y sus soles ganan a actores, objetos y celdas, con los dos botones (el derecho no hace nada en la app); en pelea no existen (T8) |
| 10 | ¿Qué mapas se dibujan con decorado propio: los 1.685 del servidor (`rules/modernTerrain.ts`) o los del loader? | Bajo | Los del loader (T13): `DemonisModernTerrain.admit` solo admite los 152 mapas de `DemonisModernTerrain.maps` con sus `graphics`; los otros 1.533 bancos de `modern-packs` no los usa el Flash y no se publican. La regla vive en `rules/modernDecor.ts`, aparte de la del servidor |
| 11 | `frigost.png` de Demonis no coincide con el decorado que publica el loader para 20605 (otro encuadre, objetos en otro sitio) | Bajo | Se sigue el loader (T13): el render que el propio Demonis guarda de 20605 como vecino (`clips/gfx/modern-context/54172969.swf`) coincide con nuestro dibujo pieza a pieza. El SSIM contra `frigost.png` sigue siendo informativo; se anota también contra ese render |
| 12 | Barras de borde (T8) en los mapas modernos | Bajo | Se mantienen las franjas; los soles del mapa son los de `suns` (reciben el clic de su borde) y la vista no dibuja soles propios, porque el loader quita esa capa en estos mapas (`DemonisModernRecette.markersWrapper`, T13) |
| 13 | Márgenes de los mapas modernos: el loader rellena lo que queda fuera de la máscara con los mapas vecinos (`modern-context`) | Bajo | Fuera de T13 (`docs/backlog.md`): la máscara y el encuadre sí son los del loader (`bounds`, zoom 0,682 en un 15x21 llano) y los márgenes quedan en negro |
| 14 | Reconexión con una confirmación de Gladiatrool pendiente: el servidor guarda la espera en memoria (`GladiaRuntime.kt:243`) y contesta `BN` a `YSS1` y `GC1` | Bajo | Revisión final: un `BN` con el personaje ya elegido y antes de `GDK` abre una espera del servidor (`enteringBn`), pide `YGA\|view` con los reintentos de T6 y, con el `YGS`, repite `YSS1` y `GC1`. En la entrada normal no llega ningún `BN` (29 entradas de los goldens). Sin golden: no se puede provocar sin tocar el servidor |
| 15 | Entregable `AutopilotChip` sin tarea ni maqueta | Bajo | Revisión final: pastilla arriba en el centro del mundo, «Autopilot hacia x, y» (o «hacia el borde del mapa» tras `YED`) con «Cancelar» (`autopilotCancel`, `YAC`), visible mientras `demonis.autopilot.active` |
| 16 | Nombres `"null"` del lang `maps` (el área 48, Frigost) | Bajo | Revisión final: se omiten al componer el título de la zona (`mapZoneTitle`): «La Bourgade» en el HUD y en el mapa del mundo, no «null (La Bourgade)» |
