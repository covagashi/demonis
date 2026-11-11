# Revisión de paridad por pantalla y decisión de huecos (sprints 32 y 53)

> Estado vigente: el del sprint 53, T1 (11-nov-2026, `s53_t1c`, Opus). Las tablas «Resumen», «Revisión por pantalla» y
> «Huecos» y la sección «Comparación con el Flash (sprint 53)» son las del cierre de la paridad; el resto (sección del
> sprint 33, «Protocolo» y «Plan de T4») se conserva como histórico. Hallazgos para el implementador en
> `sprints/reports/sprint-53-t1.md`.

> Nota (sprint 43): la revisión del sprint 32 habla del cliente de escritorio (Electron), retirado en el sprint 43; el cliente actual es el web (`apps/web`).

Primera versión: 28-oct-2026, `s32_t3` (Opus), firmada por el usuario en la T7 del sprint 32 junto con
`exclusions.json`. Documento escrito a mano (no lo genera ningún script).

Fuentes del sprint 32: `panels-map.json` y `panels.md` (T2), `protocol.md` (T1, regenerado tras esta revisión), el AS2 del loader
(`.pipeline-cache/loader_as`, quién carga cada clase con `loadUIComponent` y qué paquetes manda con `send(`), el Java de
`Demonis/02-game/src`, las capturas de `Demonis/docs/screenshots/*.png`, las capturas aprobadas del modo réplica
(`apps/desktop/e2e/visual/*-snapshots`, `packages/ui/visual/__screenshots__`), las desviaciones de los informes de los
sprints 15 a 31 y `docs/backlog.md`.

Fuentes del sprint 53: la auditoría estática `s53_t1a` (las 57 clases `falta`/`parcial` y un muestreo de 30 `hecho`), los
informes `sprints/reports/sprint-47.md` a `sprint-53.md`, el apartado «Sprint 53: huecos de la auditoría» de
`docs/backlog.md` y los 43 pares nuevos del Flash por Proton frente al navegador de `sprints/reports/sprint-53-capturas.md`
(`fixtures/visual/parity/<id>.jpg`, `sprint53: true` en `pairs.json`), leídos a tamaño completo.

## Criterios

**Estado de una clase** (`panels-map.json`):

| Estado | Significado en esta revisión |
|---|---|
| `hecho` | Hay pantalla nuestra que cubre la función de la clase, con captura propia aprobada en modo réplica. La comparación visual con el Flash solo existe para las 8 pantallas con referencia (abajo); el resto queda en la lista para el usuario y no cambia el estado |
| `parcial` | Hay pantalla, con huecos de la tabla «Huecos» |
| `falta` | Demonis llega a abrirla y no hay pantalla. Cada una tiene su hueco con gravedad |
| `noAplica` | Demonis no la abre nunca (Temporis, pagos y encuestas de Ankama, moderación que el servidor ignora, clases que el loader no carga, ventanas que solo abre un paquete que el Java no manda) |

**Gravedad**: **P0** impide jugar, pierde datos o impide cerrar el sprint con sus criterios medidos; **P1** molesto, con
alternativa; **P2** cosmético o de uso raro.

En el sprint 32, los 11 P0 eran los 11 paquetes S→C que entonces acababan en `unknown` (hoy, 0). Ninguno impide jugar por sí solo, pero seis llegan en
cada entrada al juego o al mapa (`eL`, `ZS`, `al`, `YRC`, `GDD`, `EW`) y el resto en situaciones corrientes con 8 héroes
(peleas en el mapa, equipar, objetos en el suelo, sentarse): con ellos `pnpm soak -- --heroes 8 --minutes 30` no puede
dar «0 unknown» ni `pnpm parity` salir en 0. Por eso cuentan como P0. La parte visible de esas funciones (espadas en el
mapa, objetos en el suelo, gestos) es P1 y va aparte.

Desde el sprint 33, `hecho` exige además la comparación con el Flash cuando hay captura suya (pares de
`fixtures/visual/parity/`); los `error` se cuentan aparte y no cambian el estado de la clase.

## Resumen

| Qué | Sprint 32 (T3) | Sprint 53 (T1, vigente) |
|---|---|---|
| Clases del Flash (185) | 84 hecho, 19 parcial, 38 falta, 44 noAplica | **133 hecho, 7 parcial, 0 falta, 45 noAplica** |
| Protocolo (`protocol.md`) | 68 falta, 11 desconocido, 71 excluido | 309 ok, 48 sinGolden, **0 falta**, 76 excluido, **0 desconocido** (433 filas; regenerado en la T5 del sprint 53) |
| Huecos | 13 P0, 17 P1, 42 P2 (H01 a H72) | H01 a H85 cerrados (H45 no aplica); **0 abiertos** (H80 a H85: 2 P1 y 4 P2, cerrados en el sprint 53) |
| Errores (lo que mostramos mal) | E1 a E5 (sprint 33), arreglados | **0 abiertos**; E6 a E14 (2 P1 y 7 P2) arreglados en el sprint 53 |
| Comparación con el Flash | 39 pantallas, 148 diferencias (sprint 33) | 43 pares nuevos, 75 diferencias: 47 diseño, 7 hueco, 10 error, 9 extra, 2 noAplica |

Las 7 `parcial` de la auditoría se debían a H81 (Inventory), H82 (FightsInfos y su `FightsInfosFightItem`), H83
(SecureCraft), H84 (Guild) y H85 (PlayerShop y PlayerShopModifier); los cierra el sprint 53, así que quedan 140 hecho,
0 parcial, 0 falta y 45 noAplica. Los errores no cambian el estado de la clase; cada uno está anotado en la nota de su
fila de `panels-map.json`. Ningún P0 y ningún hueco ni error abierto.

Cambios de estado del sprint 53 respecto de la auditoría estática (`s53_t1a`, que proponía 131/6/3/45): AskGameBegin,
Buff, BuffInfos, CreateCharacter, SpellViewerOnCreate, DocumentParchment, FightOptionButtons, GameResult y
GameResultLight pasan a `hecho` (H73 a H79 resueltos en el mismo sprint); Inventory, FightsInfos,
`fightsinfos.FightsInfosFightItem`, SecureCraft, PlayerShop y PlayerShopModifier pasan a `parcial` por los pares nuevos
(H81 a H85); Guild sigue `parcial` (H84). Buff y BuffInfos apuntan ahora a `hud/BuffBar` (H76: en el 32 estaban mal
emparejadas con los estados de pelea).

## Revisión por pantalla

Estado vigente (sprint 53). La columna «Par del Flash» dice de qué sprint es la comparación (33: pares de
`fixtures/visual/parity/<id>.jpg` sin la marca `sprint53`; 53: con ella; 32: referencias de `Demonis/docs/screenshots`).
«Captura propia» es la captura aprobada en modo réplica (`apps/web/e2e/visual`, `packages/ui/visual`); las pantallas
sin ella son deuda del criterio `hecho`, como lo fue H52. Las comprobaciones de teclado, tooltips, español y héroe de la
tabla del sprint 32 siguen valiendo para sus filas; las pantallas nuevas usan `Window` o `Dialog` del sistema de diseño
(Esc cierra, Enter confirma salvo en peligro), textos por `t()` con `check-i18n` y la sesión activa (`useActiveSession`).
En «Huecos y errores» todo está resuelto (el sprint que lo cerró figura en la tabla «Huecos» y en la de errores).

| Pantalla nuestra | Clases del Flash | Estado | Par del Flash | Captura propia | Huecos y errores |
|---|---|---|---|---|---|
| `screens/LoginScreen` | Login, LoginNewsItem | hecho | 33 `login` | sí | H35 |
| `screens/NicknameScreen` | ChooseNickName | hecho | 33 `nickname` | `sprint53-nickname`, `-nickname-error` | H52 |
| `screens/ServerSelectScreen` | ChooseServer, ServerList, ServerInformations, ChooseServerListItem | hecho | 33 `servers` | sí | H35, H56 |
| `screens/QueueScreen`, `LoadingScreen` | WaitingQueue, Waiting, WaitingMessage | hecho | sin par (la cola solo sale con jugadores esperando) | `sprint53-queue`, `sprint53-loading` | H52 |
| `screens/CharacterSelectScreen`, `DeleteDialog` | ChooseCharacter, AskSecretAnswer, Gifts, gifts.* | hecho | 33 `characters`, 53 `gifts` | sí; los regalos no | H12, H56; E8 RESUELTO (sprint 53) |
| `screens/CharacterCreateScreen`, `ClassSpells` | CreateCharacter, SpellViewerOnCreate, HistoryViewerOnCreate | hecho | 32 `classes-modernes.png`, 53 `create-spells` | `pregame-create`, `sprint53-create-spells` | H44, H77 |
| `hud/Banner`, `hud/MapInfo` | Banner, BannerGauge, BannerCircleXtra, MapInfos | hecho | 33 `hud` | `sprint51-banner` | H31, H32, H41 |
| `hud/MovableBar` | MovableContainerBar | hecho | 53 `movable-bar` | `sprint51-movable-bar` | H31 |
| `hud/BuffBar` | Buff, BuffInfos | hecho | 53 `buff-bar`, `buff-infos` | `sprint53-buff-bar`, `sprint53-buff-sheet` | H76 |
| `hud/Chat` | ChatReplacementPanelsManager, AskPrivateChat, Smileys | hecho | 33 `chat`, 53 `chat-bubbles` | `sprint51-chat`, `-chat-min`, `-bubble`, `-think` | H33, H34, H57 |
| `components/Dialog`, `NumberInput` | AskYesNo, AskOk, AskOkWait, AskCancel, AskYesNoIgnore, PopupQuantity* | hecho | 33 `dialogs` | sí; la casilla «Ignorar» no | H36 |
| Ventana de nivel (`hud/LevelUpHost`) | (ventana de nivel) | hecho | 53 `level-up` | no | H41 |
| `panels/characteristics` | StatsJob | hecho | 33 `characteristics` | sí | H47, H72 |
| `panels/jobs` | StatsJob | hecho | 33 `jobs` | sí | H39 |
| `panels/spells`, `ForgetSpellDialog` | Spells, SpellInfos, SpellsItem, SpellForget, spellforget.* | hecho | 33 `spells`, 53 `spell-forget` | sí; olvidar no | H04 |
| `panels/inventory`, `panels/quick-sets` | Inventory, InventorySearch, Container*, CustomSet, CustomSetEdit, ChooseFeed, ChooseItemSkin | hecho | 33 `inventory`, `quick-sets`; 53 `living-feed`, `living-skin` | sí; objetos vivos no | H38; H81 RESUELTO (sprint 53); E10, E11 RESUELTO (sprint 53) |
| `panels/item-sheet` | ItemViewer, ItemUtility | hecho | 53 `item-sheet` | `sprint48-item-sheet` | H48; E10 (efectos «null») |
| `panels/document` | DocumentBook, DocumentParchment, DocumentRoadSign | hecho | 53 `document-book`, `-parchment`, `-sign` | `sprint53-parchment-quest`; libro y cartel no | H16, H73 |
| `panels/gameBegin`, `hud/CinematicOverlay` | AskGameBegin, Cinematic | hecho | 53 `game-begin`, `game-begin-cinematic` (teleférico sin par) | `sprint53-game-begin`, `sprint52-cinematic` | H29, H75; E13 RESUELTO (sprint 53) |
| `hud/TutorialOverlay` | Tutorial, CenterText (minijuegos) | hecho | sin par (PNJ de pago con BD) | `sprint52-tutorial` | H17 |
| `panels/dialog` | NpcDialog | hecho | 33 `dialog` | `sprint22-dialog` | H45 (no aplica) |
| `panels/shop` | NpcShop | hecho | 33 `shop` | sí | H59 |
| `panels/trade` | Exchange | hecho | 33 `trade` | sí | H36, H60 |
| `panels/storage` | Storage, TaxCollectorStorage | hecho | 33 `storage`, 53 `collector-loot` | `sprint22-bank`; botín no | H22, H64; E6 RESUELTO (sprint 53) |
| `panels/merchant` | PlayerShop, PlayerShopModifier | hecho | 53 `merchant-buy`, `merchant-own` | no | H21; H85 RESUELTO (sprint 53); E14 RESUELTO (sprint 53) |
| `panels/friends` | Friends, FriendsConnectedItem, FriendsDisconnectedItem | hecho | 33 `friends` | sí | H50 |
| `panels/guild` | Guild, GuildMemberInfos, CreateGuild, PopupHexa | hecho | 33 `guild`, `guild-invite`, `guild-rights`; 53 `guild-houses`, `-farms`, `-collectors`, `-boosts`, `-member`, `guild-create` | `sprint49-farms`, `-houses`, `-collectors`, `-member`; crear gremio no | H11, H37, H61; H84 RESUELTO (sprint 53) |
| `panels/party` | Party, PartyItem | hecho | 33 `party` | sí | H62 |
| `panels/craft` | Craft, Decraft, (Demonis `YCF`) | hecho | 33 `craft`; 53 `bank-craft`, `decraft` | `sprint48-crusher` | H48, H58; E7 RESUELTO (sprint 53) |
| `panels/secure-craft` | SecureCraft | hecho | 53 `secure-craft` | `sprint48-secure-craft`, `-secure-pay` | H23; H83 RESUELTO (sprint 53) |
| `panels/crafters` | CrafterList, CrafterCard, crafterlist.* | hecho | 53 `crafter-book`, `crafter-card` | `sprint48-crafter-book` | H39 |
| `panels/house` | HouseIndoor, HouseSale, KeyCode, GuildHouseRights | hecho | 33 `house`; derechos de gremio sin par | sí; derechos de gremio no | H49 |
| `panels/mount`, `panels/park` | Mount, MountViewer, MountStorage, MountParkSale, MountAncestorsViewer | hecho | 33 `mount`, `park`, `park-mount`, `mount-certificate`; 53 `mount-ancestors` | `sprint49-ancestors` | H40, H64 a H68 |
| `panels/zaap` | Waypoints, Subway | hecho | 33 `zaap` | sí | - |
| `panels/worldMap` | MapExplorer | hecho | 33 `world-map`, 53 `world-map-places` | sí | H51, H63 |
| `panels/fights` | FightsInfos, fightsinfos.* | hecho | 53 `fights` | `sprint50-fights` | H18, H19; H82 RESUELTO (sprint 53) |
| `panels/hdv` | BigStoreBuy, BigStoreSearch, BigStoreSell, bigstore.* | hecho | 32 `hdv-moderne.png` | sí | H53 |
| `panels/fm` | ForgemagusCraft | hecho | 32 `forgemagie-moderne.png` | sí | - |
| `panels/encyclopedia` | KnownledgeBase | hecho | 32 `encyclopedie.png` | sí | - |
| `panels/quests` | Quests, quests.* | hecho | 33 `quests` | sí | - |
| `panels/options` | Options, Shortcuts, AskCustomShortcut, MainMenu, AskMainMenu | hecho | 33 `options`; 53 `main-menu`, `options-comfort` | `sprint30-options-*` | H15, H46 |
| `panels/gmTools` | Debug, ItemSummoner, ItemSelector, MonsterAndLookSelector | hecho | 53 `gm-tools` (`gm-menu` sin par) | `sprint52-gm-console` | H30 |
| Menú del actor, `world/DirectionLayer` | menú de `GameManager`, DirectionChooser | hecho | 53 `actor-menu-own`, `direction` | `sprint52-direction` | H24, H51, H78; H80 RESUELTO (sprint 53); E9 RESUELTO (sprint 53) |
| `fight/PlacementBar`, `FightOptionsButton` | ChallengeMenu, FightChallenge, FightOptionButtons | hecho | 33 `fight-placement`; 53 `challenge`, `fight-options-turn` | `sprint50-challenge`, `sprint50-flag`, `fight-hud-placement` | H20, H43, H74 |
| `fight/FightHud`, `TurnTimeline`, `FighterInfoWindow`, `TurnIllustration` | Timeline, CenterText, PlayerInfos, playerinfos.*, StringCourse | hecho | 33 `fight-turn`; 53 `fighter-info`, `turn-illustration` | `sprint50-fighter-info`, `-states`, `sprint51-turn` | H42, H50, H70, H71; E12 RESUELTO (sprint 53) |
| `fight/FightResultWindow`, `FightResultCompact` | GameResult, GameResultLight, gameresult.* | hecho | 33 `fight-result`, 53 `fight-result-challenges` | `sprint53-result-full`, `-compact` | H70, H79 |
| Logros, Doble clase, Prestigio, Gladiatrool, Héroes | (Demonis, sin clase AS2) | hecho | 32 `succes.png`, `classes-secondaires.png`, `mode-heros.png`; 33 `dual-class`, `prestige`, `gladiatrool` | sí | H53, H69 |

Clases `noAplica` (45): las 44 del sprint 32 (motivo de cada una en `panels-map.json`; grupos: Temporis y su juego de
cartas, pagos y encuestas de Ankama, moderación, ventanas que el loader no carga, ventanas que solo abre `AE*` S→C,
ayudas del `TipsManager`, migración de Ankama, alerta del XML, aviso de enlace externo, lupa, `GameOver` y `Conquest`)
y PopupText, que solo abre renombrar un rango (`GuildMemberInfos.as:356`, `gER`) y el Java no lo atiende
(`game/GameClient.java:8024-8034`: solo `N` e `I`).

Capturas propias: la deuda del criterio `hecho` que anotó la T1 (olvidar hechizo, crear gremio, regalos, libro y
cartel, tienda de mercante, botín del recaudador, objetos vivos, «Ignorar a este jugador», derechos de casa de gremio y
ventana de nivel) se pagó en el mismo sprint: specs `sprint53-w1` y `sprint53-w2` de `apps/web/e2e/visual`.

### Histórico del sprint 32

Resumen de la T3 del sprint 32 (antes de los sprints 33 a 53):

| Qué | Antes (T1, T2) | Tras T3 |
|---|---|---|
| Clases del Flash | 57 parcial, 128 falta | 84 hecho, 19 parcial, 38 falta, 44 noAplica (185, ninguna sin revisar) |
| Protocolo | 131 falta, 10 desconocido, 6 excluido, 1 prefijo sin fila (`YRC`) | 68 falta, 11 desconocido, 71 excluido (64 propuestas nuevas, `signedBy: null`); filas nuevas `YRC`, `dCK` y `TC` |
| Huecos | - | 13 P0, 15 P1 y 27 P2 (tabla «Huecos») |

Hay 11 P0, uno más del límite del paso 4 de T3: el sprint queda `PARCIAL` por esta tarea y la sección «Plan de T4» los
reparte en dos subtareas de un agente cada una (ninguno necesita más de un día).

Comparación con las 8 referencias del Flash (pares en `fixtures/visual/parity/*.jpg`, Flash a la izquierda): misma
estructura, mismos bloques y mismo orden en HDV, forjamagia, enciclopedia, logros, clase secundaria, panel Héroes,
creación y Frigost. Diferencias vistas, todas P2: el HDV no tiene el botón «Cerrar» del pie (solo el aspa) y los
iconos de categoría de los logros son otros (backlog del sprint 27). La barra rápida enseña letras en vez de iconos
(H32), visible en todos los pares.

## Huecos

Una fila por hueco, H01 a H85. «Estado»: RESUELTO con el sprint que lo cerró (detalle y prueba en
`docs/backlog.md`), NO APLICA o abierto. Los P0 del sprint 32 los cerraron las subtareas de su T4 (sección «Plan de T4»,
histórico). H73 a H79 salen de la auditoría estática del sprint 53 y se cerraron en el mismo sprint; H80 a H85, de la
comparación con el Flash del sprint 53 (sección siguiente), se cerraron también en el sprint 53.

| # | Pantalla o paquete | Hueco | Gravedad | Estado |
|---|---|---|---|---|
| H01 | `eL` S→C (entrada al juego) | Lista de gestos conocidos sin parser: `unknown` en cada conexión | P0 | RESUELTO (sprint 32, T4.1) |
| H02 | `ZS` S→C (entrada al juego) | Alineación sin parser (`GAME_SEND_ALIGNEMENT`, Player.java:2445) | P0 | RESUELTO (sprint 32, T4.1) |
| H03 | `al` S→C (entrada al juego) | Estado de alineación de las subáreas sin parser (Player.java:2449); se guarda o se ignora con kind propio | P0 | RESUELTO (sprint 32, T4.1) |
| H04 | SpellForget, `SF` | Olvidar un hechizo en el Dopeul (`Dopeul.java:97`): sin ventana; el personaje queda en `FORGETTING_SPELL` hasta reconectar | P1 | RESUELTO (sprint 47; prueba real en el 53) |
| H05 | `YRC` S→C (entrada al juego) | Escudo rúnico `YRC1\|<modo>\|<activo>` sin parser (Player.java:2419; backlog:267) | P0 | RESUELTO (sprint 32, T4.1) |
| H06 | `GDD` S→C (cada mapa) | Capacidades del mapa sin parser (GameClient.java:7354 en la 1.8.102; la 1.14.8 ya no lo envía) | P0 | RESUELTO (sprint 32, T4.1) |
| H07 | `EW` S→C (cada mapa) | Artesanos públicos del mapa `EW+<id>\|` / `EW-<id>` sin parser (`refreshCraftSecure`, GameClient.java:5939-5951) | P0 | RESUELTO (sprint 32, T4.1) |
| H08 | `Gc` S→C | Espadas de pelea en el mapa (`Gc+` / `Gc-`, Fight.java:203) sin parser | P0 | RESUELTO (sprint 32, T4.2) |
| H09 | `Gt` S→C | Miembros de los equipos de esas espadas (`Gt<equipo>\|+<id>;<nombre>;<nivel>`) sin parser | P0 | RESUELTO (sprint 32, T4.2) |
| H10 | `Oa` S→C | Accesorios de un actor tras equipar (`Oa<id>\|<accesorios>`) sin parser: el aspecto de los demás no cambia | P0 | RESUELTO (sprint 32, T4.2) |
| H11 | CreateGuild, PopupHexa | Crear gremio y su emblema: el estado ya reduce `guild.createOpen`, pero no hay ventana | P1 | RESUELTO (sprint 47) |
| H12 | Gifts, `Ag`, `AG` | Regalos de cuenta en la elección de personaje (`GameClient.java:2049`) | P1 | RESUELTO (sprint 47) |
| H13 | `GDO` S→C | Objetos en el suelo y del cercado (`GDO+<celda>;<objeto>;<n>`) sin parser | P0 | RESUELTO (sprint 32, T4.2) |
| H14 | `eUK` S→C | Gesto de un actor (sentarse, saludar; `eUK<id>\|<gesto>`) sin parser | P0 | RESUELTO (sprint 32, T4.2) |
| H15 | MainMenu, AskMainMenu, `HS` | Sin menú de juego para desconectar, cambiar de personaje (`HS`, D §3.20 «Necesario») o salir; solo cerrando la ventana | P1 | RESUELTO (sprint 47) |
| H16 | DocumentBook, DocumentParchment, DocumentRoadSign, `dCK`, `dV` | Carteles, libros y pistas de caza (`InteractiveObject.java:240-305`) no se abren | P1 | RESUELTO (sprint 47) |
| H17 | Tutorial, AskGameBegin, `TC`, `TV` | El minijuego del PNJ de pago (respuesta 1273, acción 36) deja al personaje en `IN_TUTORIAL` y ausente hasta reconectar, porque nadie contesta `TV` | P1 | RESUELTO (sprint 52) |
| H18 | FightsInfos, `fL`, `fD` | Lista de peleas del mapa y espectar | P1 | RESUELTO (sprint 47) |
| H19 | `GA903`, espadas en el mapa | Unirse a la pelea de otro jugador pulsando sus espadas (dibujar `Gc`/`Gt` y mandar `GA903`) | P1 | RESUELTO (sprints 47 y 50) |
| H20 | FightOptionButtons, `fN`, `fP`, `fH`, `fS`, `Go` | Bloquear la pelea, solo grupo, pedir ayuda y espectadores | P1 | RESUELTO (sprint 47) |
| H21 | PlayerShop, PlayerShopModifier, `EP`, `EQ`, `Eq` | Comprar a un mercante, preparar la tienda y el modo mercante (`EL` de tipo 4 y 6 sin interpretar) | P1 | RESUELTO (sprint 47) |
| H22 | TaxCollectorStorage | Recoger el botín de un recaudador (`ECK8`, `EL` sin interpretar) | P1 | RESUELTO (sprint 47; prueba real en el 53) |
| H23 | SecureCraft | Taller del artesano público con un cliente | P1 | RESUELTO (sprint 48) |
| H24 | Gestos, `eU`, sentarse | Usar gestos (sentarse duplica la regeneración); el menú de actor los tiene deshabilitados desde el sprint 16 | P1 | RESUELTO (sprint 47) |
| H25 | `GDO` en el mundo | Dibujar los objetos del suelo y los del cercado (tras H13) | P1 | RESUELTO (sprint 47; captura en el 53) |
| H26 | `Oa` en el mundo | Repintar el actor con los accesorios nuevos (tras H10) | P1 | RESUELTO (sprint 47) |
| H27 | `eUK` en el mundo | Animación del gesto del actor (tras H14) | P2 | RESUELTO (sprint 51) |
| H28 | `EW` en el mundo | Icono de artesano público sobre el actor (tras H07) | P2 | RESUELTO (sprint 48) |
| H29 | Cinematic, `GA;2` | Cinemáticas (molino del pueblo brigandino) | P2 | RESUELTO (sprint 52) |
| H30 | Debug, ItemSummoner, ItemSelector, MonsterAndLookSelector, `BaM`, `BW`, `BWK`, `BYA`, `BYI` | Consola y herramientas de MJ, `whois`, ausente e invisible (el canal `@` del chat cubre parte) | P2 | RESUELTO (sprint 52) |
| H31 | MovableContainerBar | Barras de accesos móviles (`MOVABLEBAR*` sin registrar, sprint 30) | P2 | RESUELTO (sprint 51) |
| H32 | `hud/Banner` | Barra rápida con iniciales en vez de iconos de hechizo y objeto (backlog del sprint 21); sin botón de montura (solo tecla D) | P2 | RESUELTO (sprint 51) |
| H33 | `hud/Chat` | Minimizar y maximizar, historial de privados, autocompletar nombres (acciones sin consumidor del sprint 30) | P2 | RESUELTO (sprint 51) |
| H34 | Smileys, `BS`, `cS` | Caritas del chat sobre la cabeza del personaje | P2 | RESUELTO (sprint 51) |
| H35 | Login y servidores | Enlaces «Crear una cuenta» y «¿Has olvidado la contraseña?» sin web; doble clic en «Jugar» manda dos `AX` (backlog del sprint 15) | P2 | RESUELTO (sprint 47) |
| H36 | AskYesNoIgnore | Peticiones de intercambio, grupo, gremio y duelo sin «Ignorar a este jugador» | P2 | RESUELTO (sprint 47) |
| H37 | `panels/guild`, `gA`, `gU`, `gF`, `gT`, `gf`, `gh`, `hG`, GuildHouseRights | Casas y cercados del gremio, teletransporte a ellos, defensa y retirada de recaudadores, aviso de ataque, rango y % de XP del miembro | P2 | RESUELTO (sprint 49) |
| H38 | ChooseFeed, ChooseItemSkin, `Of`, `Os`, `Ox`, `Ol`, `OCK` | Objetos vivos: alimentar, apariencia, disociar, bloquear | P2 | RESUELTO (sprint 47; `Ol` y prueba real en el 53) |
| H39 | CrafterList, CrafterCard, `EJ`, `Ej`, `EW` C→S | Libro de artesanos y activar el modo público desde el oficio | P2 | RESUELTO (sprint 48) |
| H40 | MountAncestorsViewer, `Ew`, `Ro` | Árbol genealógico, pods de la montura en el intercambio, quitar objetos del cercado | P2 | RESUELTO (sprint 49) |
| H41 | Ventana de subida de nivel | No existe (`combat.hideLevelPopup` sin consumidor, sprint 30); el chat avisa | P2 | RESUELTO (sprint 47) |
| H42 | `fight/*` | Línea de turnos sin centrar la cámara, sin conmutadores de estados, ilustración e información de sprites; detalle de efectos del luchador (PlayerInfos) | P2 | RESUELTO (sprint 50) |
| H43 | FightChallenge, `Gd`, `Gf` | Mostrar el objetivo de un reto y marcar una casilla al equipo | P2 | RESUELTO (sprint 50) |
| H44 | SpellViewerOnCreate | Hechizos de la clase en la creación de personaje | P2 | RESUELTO (sprint 47; ficha de hechizos con H77 en el 53) |
| H45 | `panels/dialog` | Respuestas sin etiqueta (Fin, Oficio, Boda): el servidor no las manda | P2 | NO APLICA (sprint 47) |
| H46 | `panels/options` | Cuatro opciones ocultas sin consumidor (transparencia, animaciones de pelea, ventana de nivel, censura) | P2 | RESUELTO (sprint 51) |
| H47 | StatsJob, `Apc`, `Apk` | Reiniciar características desde la ficha | P2 | RESUELTO (sprint 47) |
| H48 | Decraft, ItemViewer, ItemUtility | Vista propia de rotura (skill 181) y ficha de objeto desde el clic derecho | P2 | RESUELTO (sprint 48) |
| H49 | `panels/house` | Etiqueta de dueño sobre la puerta sin montar (backlog del sprint 24) | P2 | RESUELTO (sprint 49) |
| H50 | `FJ`, StringCourse | Ir junto a la pareja; nombre del actor al pasar el ratón | P2 | RESUELTO (sprints 47 y 51) |
| H51 | Acciones menores del mundo | `GA507` (skill sin objeto), `GA618`/`GA619` (boda), `GA906` (agresión), `GA909` (atacar recaudador), `GP` (modo JcJ), `GF`, `GDE`, `AC` (cambio de clase), `AR`, `OrM` S→C, `eD`, `eUE`; capa de misiones del mapa del mundo vacía | P2 | RESUELTO (sprints 50 y 52) |
| H52 | Capturas propias | Sin captura en modo réplica de apodo, cola y carga | P2 | RESUELTO (sprint 53) |
| H53 | Comparación con el Flash | HDV sin botón «Cerrar» en el pie; iconos de categoría de logros distintos | P2 | RESUELTO (sprint 47; los iconos de logros quedan como diseño) |
| H54 | `OC\|` S→C | Actualización de un objeto del inventario (`OC\|<objeto>`, `SocketManager.java:113-118`) sin parser; lo halló la prueba de resistencia de T6 (8 `unknown`) | P0 | RESUELTO (sprint 32, T4.3) |
| H55 | `Gf` S→C | Casilla marcada en la pelea (`Gf<id>\|<celda>`, `SocketManager.java:1904-1921`) sin parser; lo halló la prueba de resistencia de T6 (3 `unknown`) | P0 | RESUELTO (sprint 32, T4.3) |
| H56 | servers, characters | El Flash enseña el apodo de la cuenta (`Ad<apodo>`, `01-login/.../login/packet/AccountQueue.java:131`; `Basics.dofusPseudo` en `ChooseServer.as:76` y en la pestaña de `ChooseCharacter`). Nosotros lo parseamos (`packages/protocol/src/packets/account.ts:80`) y lo guardamos (`packages/game-core/src/reducers/account.ts:163-166`, `AccountState.nickname`), pero `ServerSelectScreen.tsx:168` enseña el nombre de cuenta tecleado y `CharacterSelectScreen.tsx` ninguno | P2 | RESUELTO (sprint 47) |
| H57 | chat, hud | Bocadillo con el texto sobre el personaje que habla en el canal del mapa (`dofus/aks/Chat.as:354-384`, `api.gfx.addSpriteBubble`, también el de «pensar»). `cMK` trae el id del emisor (`packages/protocol/src/packets/chat.ts:11,81`), y el mundo ya sabe dibujar bocadillos (`packages/world/src/WorldView.ts:299`, `fight/Bubbles.ts`), pero solo se generan para fallos críticos (`packages/game-core/src/selectors/fightFx.ts:149`). La maqueta v13 tiene la opción «Bocadillos sobre los personajes» activada | P2 | RESUELTO (sprint 51) |
| H58 | craft | El Flash de Demonis abre por defecto la fabricación por recetas con ingredientes de bolsa y banco, cantidad y firma (`YCF\|S` pide el estado, `YCF\|C\|<sesión>\|<seq>\|<plantilla>\|<n>\|<firma>` fabrica, `YCF\|X\|<sesión>` cierra; S→C `YCF\|<json>`). Falta en `protocol.md` y en el cliente. Java: `Demonis/02-game/src/feature/craft/BankCraftRuntime.java:50-93`, `game/GameClient.java:393`. Solo activo con `craft-bank/enabled`; el craft clásico sigue funcionando | P2 | RESUELTO (sprint 48) |
| H59 | shop | El Flash enseña la ficha del artículo de la tienda (peso, categoría, descripción, Efectos, Condiciones). El servidor manda los efectos en `EL` (`NpcTemplate.java:273-279`; parser `packages/protocol/src/packets/exchange.ts:329-345`), pero `packages/ui/src/panels/shop/NpcShop.tsx` no los enseña | P2 | RESUELTO (sprint 47) |
| H60 | trade | Trueque con PNJ (`ER2\|<id>`): acción 2 del lang `npc` deshabilitada. `npcTrade` está en `packages/game-core/src/selectors/npcActions.ts:21-28, 48` sin intención en `AVAILABLE_INTENTS` (`intents/index.ts:589`). Servidor: `GameClient.java:5815` (`PlayerExchange.NpcExchange`) | P1 | RESUELTO (sprint 47; prueba real en el 53) |
| H61 | guild | Mejoras del gremio («Personnalisation»): puntos, características del recaudador (`gB` con `w`, `p`, `x`, `c`) y hechizos (`gb`), lista por `gIB`. Parser y reducer existen (`packages/protocol/src/packets/guild.ts:141`, `packages/game-core/src/reducers/guild.ts:204`), pero no hay intención ni pestaña. AS2: `GuildBoostsViewer.as:104-150`; Java `GameClient.java:7627` | P2 | RESUELTO (sprints 47 y 49) |
| H62 | party | «Que el grupo me siga» y «Que el grupo le siga» (`PG+<id>`/`PG-<id>`, `PartyItem.as:191-220`, `GameClient.java:9623-9665`): la intención `allFollow` existe (`packages/game-core/src/intents/party.ts:153`) y nadie la usa | P2 | RESUELTO (sprint 47) |
| H63 | world-map | Iconos del mapa del mundo del lang `hints` (zaaps, talleres, bancos, etc.) con filtros por categoría y plano de mazmorra (`MapExplorer.as:576`). Sin paquete: sale del lang y es útil para orientarse. `packages/ui/src/panels/worldMap/WorldMapWindow.tsx` y `draw.ts` no lo dibujan | P2 | RESUELTO (sprint 52) |
| H64 | mount | El Flash abre el inventario de la montura con `ER15` (`Mount.as:118-119`; el Java responde `ECK15`, `EL` de la montura y `Ew` de pods, `GameClient.java:5668-5678`). El cliente no tiene intención que mande `ER15` (`intents/exchange.ts`) y guarda `EL` de tipo 15 sin interpretar (`reducers/exchange.ts:121`). H40 solo cubría los pods (`Ew`) | P1 | RESUELTO (sprint 47) |
| H65 | mount | Castrar solo aparece con la montura fecundable (`MountPanel.tsx:325`); el Flash lo ofrece siempre (`Mount.as:125`) y el Java castra cualquier montura (`GameClient.java:9946-9953`) | P2 | RESUELTO (sprint 47) |
| H66 | mount | «Salvaje», reproducciones (x/20) y horas desde la fecundación llegan en `Rd`/`Re` (`packets/mount.ts:38-52`) y están en `selectMountView` (`selectors/mount.ts:71,197-199`), pero la ventana no los pinta | P2 | RESUELTO (sprint 47) |
| H67 | mount-certificate | El Flash enseña la montura de un certificado con `Rd<id>\|<tiempo>` (`GameClient.java:9773-9775,9861-9868`). `describeMountIntent` rechaza ids que no sean la equipada, el establo o el cercado (`intents/mount.ts:139-145`) y no hay vista desde el inventario; en el cercado el certificado sale sin nivel ni sexo (backlog del sprint 24) | P2 | RESUELTO (sprints 47 y 49; prueba real en el 53) |
| H68 | park-mount | Las capacidades de la montura elegida en el cercado no se ven: el Flash las tiene en su pestaña y la maqueta v15 `24-establo-cercado` en el detalle; `ParkWindow.tsx:314-333` solo pone nombre, raza, sexo, nivel y fecundable (la montura entera ya está en el estado) | P2 | RESUELTO (sprint 47) |
| H69 | gladiatrool | El Flash dice si Karnage está desbloqueado y si el recorrido Valeroso está cerrado; `karnage` y `bouftea` llegan en `YGS` (`GladiaProtocol.java:29,37`; `packets/demonis/gladiatrool.ts:346,362`) y no se enseñan | P2 | RESUELTO (sprint 47) |
| H70 | fight-turn, fight-result | Los retos solo se ven en la colocación (`ActiveFightHud.tsx:115`, `PlacementBar.tsx:112-152`): en el turno no hay icono ni bonus, y ni el resultado ni el chat dicen si se cumplieron (`GdOK`/`GdKO` se guardan en `fight/reducer.ts:357-375`). El Flash los tiene arriba a la izquierda y en «Bonus de challenges» | P2 | RESUELTO (sprint 47; resultado con H79 en el 53) |
| H71 | fight-turn | La esquiva de PA y PM del luchador llega en `GM` (campos 22 y 23, `packets/actor.ts:305`), pero `fighterTooltipData` corta a 5 resistencias (`apps/desktop/src/renderer/fight/fighterData.ts:117-120`); el Flash las enseña en la ficha del luchador | P2 | RESUELTO (sprint 47) |
| H72 | conquest | Grado de alineación, puntos de honor y de deshonor llegan en `As` (`packets/stats.ts:29,81-86`) y solo se ve el nombre de la alineación (`CharacteristicsPanel.tsx:383-388`); el Flash los enseña en «Conquête et Traque» | P2 | RESUELTO (sprint 47) |
| H73 | DocumentParchment, `GA034` | Los enlaces «Ponerse en busca de…» de 12 pergaminos se pintaban como texto (`DocumentParchment.as:83-93`) | P1 | RESUELTO (sprint 53) |
| H74 | FightOptionButtons, `fS` | «Bloquear espectadores» con la pelea empezada (`FightOptionButtons.as:100-107`) | P2 | RESUELTO (sprint 53) |
| H75 | AskGameBegin, Cinematic, `TB` | Bienvenida tras crear personaje: `TB` acababa en `unknown` (P0 la línea, P2 la ventana; `client/Player.java:756`) | P0 | RESUELTO (sprint 53) |
| H76 | Buff, BuffInfos | Barra de objetos de bonificación (posiciones 20 a 27 y 66 a 74) y su ficha (`Buff.as:45-127`) | P2 | RESUELTO (sprint 53) |
| H77 | CreateCharacter, SpellViewerOnCreate | Hechizos de la clase con icono y ficha en la creación (`SpellViewerOnCreate.as:295-315`) | P2 | RESUELTO (sprint 53) |
| H78 | menú del actor, `hQ` | Expulsar a un visitante de la casa propia (`GameManager.as:1408-1413`) | P2 | RESUELTO (sprint 53) |
| H79 | GameResult, GameResultLight | «Bonus de retos» con el estado de cada reto en el resultado (`GameResult.as:52-55, 118-133`) | P2 | RESUELTO (sprint 53) |
| H80 | menú del actor propio | «Dar bofetada» (`HIT_HIMSELF`), que manda `SLAP_SENTENCE` al canal general (`GameManager.as:1330-1332`) | P2 | RESUELTO (sprint 53) |
| H81 | Inventory (objetos vivos) | Estado (delgado, satisfecho, gordo), nivel `x / y` y barra de XP del objeto vivo (`LivingItemsViewer.as:47-70`; efectos 971, 974 y 975) | P2 | RESUELTO (sprint 53) |
| H82 | FightsInfos, `fL` | Duración de la pelea en curso: `fL` trae el inicio (`fight/Fight.java:7041-7042`) y el Flash pinta el tiempo (`FightsInfosFightItem.as:26`) | P2 | RESUELTO (sprint 53) |
| H83 | SecureCraft | Botón «Recetas» del taller con cliente: libro de recetas del oficio (`SecureCraft.as:284-289`) | P2 | RESUELTO (sprint 53) |
| H84 | Guild, `gH` | «Poner un recaudador» con su coste y confirmación (`TaxCollectorsViewer.as:41-78`, `game/GameClient.java:7666-7667, 7926`) | P1 | RESUELTO (sprint 53); probado contra el Docker, captura `guild/collector-place` |
| H85 | PlayerShop, PlayerShopModifier | Tienda de mercante sin iconos ni ficha del objeto elegido, aunque `EL` trae sus efectos (`PlayerShop.as:289-300`, `client/Player.java:6364-6377`) | P1 | RESUELTO (sprint 53) |

Recuento: 85 huecos. P0 14 (H01 a H03, H05 a H10, H13, H14, H54, H55 y la línea `TB` de H75), P1 20 (H04, H11, H12, H15 a
H26, H60, H64, H73, H84 y H85) y P2 51 (H27 a H53, H56 a H59, H61 a H63, H65 a H72, H74 y H76 a H83). Cerrados 85 (84
RESUELTO y H45 NO APLICA); abiertos 0. Errores: E6 a E14 arreglados en el sprint 53 (sección
siguiente); abiertos 0.

## Comparación con el Flash (sprint 53)

Revisión funcional (no de píxeles) de los 43 pares nuevos de la T1 (fase 2, `s53_t1b`): Flash 1.43.7 por Proton contra el
Docker (`fixtures/visual/flash/panels/<id>.png`, en francés o inglés según el lang de Demonis) frente al navegador con
la misma cuenta y los mismos paquetes inyectados (`fixtures/visual/parity/live/<id>.png`); pares en
`fixtures/visual/parity/<id>.jpg` con `sprint53: true` en `pairs.json`. Revisor: `s53_t1c` (Opus), 11-nov-2026, con las
imágenes a tamaño completo y recortes de la captura en vivo donde hacía falta. La captura número 44 del informe de
capturas, `gm-menu`, es solo del Flash y no tiene par.

Clasificación del sprint 33 (`sprints/sprint-33-comparacion-flash.md`), con criterio estricto: `hueco` solo si el Flash
enseña o hace algo funcional con datos que este servidor manda (o con el lang, como H63) y nosotros no, con cita del AS2
y del Java; lo que es presentación distinta de la maqueta aprobada es `diseño`; `error` es algo que mostramos mal;
`extra`, lo que tenemos de más; `noAplica`, lo que el servidor no da. Los valores solo se comparan cuando los dos lados
tienen el mismo estado: en `merchant-buy`, `crafter-*`, `bank-craft`, `buff-infos`, `fight-result-challenges`,
`challenge`, `turn-illustration` y `options-comfort` el estado no coincide (se dice en cada pantalla).

**Resumen:** 43 pantallas, 75 diferencias: 47 `diseño`, 7 `hueco` (6 nuevos, H80 a H85: 2 P1 y 4 P2), 10 `error`
(9 distintos, E6 a E14: 2 P1 y 7 P2), 9 `extra` y 2 `noAplica`. **Ningún P0.** `chat-bubbles` no tiene diferencias.
Candidatos del informe de capturas que no son hueco: regalos sin caducidad (`noAplica`: `Ag` no lleva fecha) y sin
casillas de contenido (`diseño`: el Flash las deja vacías con este servidor); mercante, alimentar y apariencia como
listas (`diseño`, aunque la tienda de mercante sí tiene hueco por la ficha, H85, y la lista de alimentar es un error,
E11); ficha del artesano sin retrato ni casillas (`diseño`: las casillas del Flash son de solo lectura); taller con banco
sin la tabla Requis/Sac/Banque/Total (no es diferencia: sale al elegir receta, y en el Flash había una elegida);
nivel de bando en la lista de peleas (`diseño`: lo suma el cliente, `FightsInfos.as:111-112`); documentos y bienvenida
sin ilustraciones (`diseño`); la confirmación al saltar la cinemática (no es diferencia: el Flash también pregunta,
`LEAVE_CINEMATIC` en `Cinematic.as:118-123`). Sí son hueco el libro «Recetas» del taller con cliente (H83) y la
duración de las peleas (H82).

### Huecos nuevos

| # | Pantalla | Hueco | Gravedad | Estado |
|---|---|---|---|---|
| H80 | actor-menu-own | «Dar bofetada» del menú propio, que manda `¡Ay!` (`SLAP_SENTENCE`) al canal general (`AS2/managers/GameManager.as:1330-1332`; canal `*` en `game/GameClient.java:2292`); `selfMenu` no lo tiene (`game-core/src/selectors/actorMenu.ts:92-141`) | P2 | RESUELTO (sprint 53) |
| H81 | living-feed | Ficha del objeto vivo: estado (delgado, satisfecho, gordo), nivel `x / y`, barra de XP y fecha de la última comida (`AS2/graphics/gapi/controls/LivingItemsViewer.as:47-70`, efectos 971, 974 y 975 leídos en `AS2/datacenter/Item.as:900-935`; el Java los escribe en `object/GameObject.java:1389-1419`) | P2 | RESUELTO (sprint 53) |
| H82 | fights | Duración de la pelea en curso en la lista: `fL` trae el inicio (`fight/Fight.java:7038-7042`), el Flash la pinta (`AS2/aks/Fights.as:83-86`, `FightsInfosFightItem.as:26`); nosotros parseamos `startedAt` (`protocol/src/packets/fight.ts:788-801`) y solo decimos «Empezada» (`ui/src/panels/fights/FightsWindow.tsx:59-61`) | P2 | RESUELTO (sprint 53) |
| H83 | secure-craft | «Recetas» del taller con cliente: libro de recetas del oficio de la skill (`AS2/graphics/gapi/ui/SecureCraft.as:284-289`, sale del lang); el taller normal ya lo tiene (`CraftWindow.tsx:126, 467`) y `SecureCraftWindow` no | P2 | RESUELTO (sprint 53) |
| H84 | guild-collectors | «Poner un recaudador» con su coste y confirmación (`AS2/graphics/gapi/controls/TaxCollectorsViewer.as:41-78`, `AS2/aks/Guild.as:86-89`; `game/GameClient.java:7666-7667, 7926`). Existe el emisor `out.guild.placeCollector` (`protocol/src/emit/guild.ts:48, 87`) sin intención ni botón | P1 | RESUELTO (sprint 53); probado contra el Docker, captura `guild/collector-place` |
| H85 | merchant-buy, merchant-own | Tienda de mercante sin iconos ni ficha del objeto elegido: el Flash enseña sus efectos al elegirlo (`AS2/graphics/gapi/ui/PlayerShop.as:289-300`), y el `EL` del mercante los trae (`client/Player.java:6364-6377`; `MerchantEntry.effects` en `protocol/src/packets/exchange.ts:180-188`). Se compra un ejemplar concreto sin ver sus características | P1 | RESUELTO (sprint 53) |

### Errores (lo que mostramos mal)

| # | Pantalla | Error | Gravedad | Estado |
|---|---|---|---|---|
| E6 | collector-loot (y cofre y montura) | `StorageWindow` pone textos del banco fuera del banco: «Kamas en el banco» en el recaudador y la montura (`StorageWindow.tsx:391-397`), la nota «Abrir el banco cuesta…» en todos los tipos (`:473`) y «Transferir todo →» activo en el recaudador, donde `transferAll` no hace nada (`:164-166`, `:482-489`) | P2 | Arreglado (sprint 53; `ui/test/panels/Sprint53W1.test.tsx`, captura `sprint53-w1-collector`) |
| E7 | bank-craft | La lista de recetas enseña las que no caben en las casillas del taller (24 en vez de 3 a nivel 3); el Flash las filtra (`.pipeline-cache/loader_as/scripts/frame_1/DoAction_63.as:305-316`, `cases <= _nMaxItem`) y nosotros solo deshabilitamos «Fabricar» (`BankCraftWindow.tsx:71-87`) | P2 | Arreglado (sprint 53; `game-core/test/state/sprint48.test.ts`, «E7») |
| E8 | gifts | El bloque de regalos queda detrás de las fichas de personaje: `.row` es absoluta y `.gifts` va en el flujo normal (`CharacterSelectScreen.module.css:64-72, 310-318`); los nombres de los regalos no se ven, solo los botones «Dar a …» | P1 | Arreglado (sprint 53; `CharacterScreens.test.tsx`, captura `sprint53-w2-gifts`) |
| E9 | actor-menu-own | El menú contextual no cabe en la pantalla y no se desplaza: con todos los gestos se corta por abajo (`ContextMenu.module.css:10-18`, sin `max-height` ni `overflow`) | P1 | Arreglado (sprint 53; `ContextMenu.test.tsx`, captura `sprint53-w2-own-menu`) |
| E10 | living-feed (ficha de objeto) | Cinco líneas «null» en los efectos del objeto vivo: el lang tiene `d: "null"` en 34 efectos (970 a 974 entre ellos) y `describeItemEffects` solo salta los que no tienen plantilla (`game-core/src/items/effectText.ts:117`); el Flash los oculta (`AS2/datacenter/Effect.as:83-90`, `isNothing`) | P2 | Arreglado (sprint 53; `game-core/test/items/effectText.test.ts`, «efectos null») |
| E11 | living-feed, living-skin | Alimentar ofrece toda la bolsa (`InventoryPanel.tsx:773-790`); el Flash solo objetos del mismo tipo, no vivos, en la bolsa e intercambiables (`ChooseFeed.as:62-80`), y el Java rechaza los demás (`object/GameObject.java:1396`). Apariencia ofrece 1 a 20 (`InventoryPanel.tsx:764-771`); el Flash, hasta el nivel del objeto (`Item.as:652-664`, `maxSkin`) | P2 | Arreglado (sprint 53; `game-core/test/items/living.test.ts`, `ui/test/panels/Sprint53W1.test.tsx`) |
| E12 | turn-illustration | Imagen rota cuando fallan el artwork y el retrato: `onError` solo cambia al retrato y no a las iniciales (`ui/src/fight/TurnIllustration/TurnIllustration.tsx:32-50`) | P2 | Arreglado (sprint 53; `Sprint51.test.tsx`) |
| E13 | game-begin-cinematic | Subtítulos de la cinemática 8 en francés, en una línea y cortados por los dos lados («Jans ce Monde…talismansporteurs…»): van quemados en el vídeo desde el SWF (`tools/pipeline/src/data/cinematics.ts`). El Flash cambia el texto por el del lang (`Cinematic.as:166-179`, `getSubtitle`), y `assets-out/lang/es/subtitles.json` trae `SUB.8` en español | P2 | Arreglado (sprint 53; `cinematics-subtitles.test.ts`, `cinematics.rc.test.ts`, `Sprint52.test.tsx`, captura `sprint53-w2-cinematic`) |
| E14 | merchant-buy, merchant-own | «1 disponibles»: `merchant.stock` no tiene forma singular (`ui/src/i18n/es.json:2216`; usos en `MerchantWindow.tsx:55, 102, 204`) | P2 | Arreglado (sprint 53; `ui/test/panels/Sprint53W1.test.tsx`, «E14») |

### Notas para el usuario (`diseño` que conviene enseñar)

- `document-*` y `game-begin`: sin las ilustraciones del Flash (pergamino con el retrato del buscado, cartel de madera,
  libro abierto, isla, templo y Bouftou en la bienvenida). Son imágenes de los SWF de documentos y de `AskGameBegin`.
- `level-up`: «Cerrar» y «Genial» hacen lo mismo; el Flash tiene un solo «Ok».
- `create-spells`: la ilustración de la clase tapa parte de la descripción y asoma por fuera de la tarjeta a la
  derecha, y la ficha del hechizo queda encima de la ilustración.
- `game-begin-cinematic`: la cinemática deja ver el HUD debajo; el Flash la pone a pantalla completa y oculta el banner
  (`Cinematic.as:160-163`).
- `options-comfort`: el Flash de Demonis deja elegir entre mapa del mundo e Incarnam clásicos o modernos; nosotros solo
  tenemos el esquemático.
- `spell-forget`: un solo diálogo de peligro; el Flash pide una segunda confirmación (`SpellForget.as:67-70`).

### Por pantalla

#### document-parchment
Resumen: 1 diferencia (1 diseño). Mismo texto, mismo enlace «Ir en busca de Noai» (H73: manda `GA034` y cierra).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Pergamino dibujado con la ilustración del buscado; nosotros, ventana de texto con desplazamiento y sin la imagen `##swf##` | diseño | | |

#### document-sign
Resumen: 1 diferencia (1 diseño). Mismo título y subtítulo.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Cartel de madera grande sobre el mapa; nosotros, diálogo con el título y el texto | diseño | | |

#### document-book
Resumen: 2 diferencias (1 diseño, 1 extra). Mismo título, subtítulo y autor; páginas vacías en los dos (`<br/>`).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Libro abierto con número de página; nosotros, ventana con título, subtítulo y autor | diseño | | |
| Paginador «Página 1 de 14» con Anterior y Siguiente | extra | | |

#### game-begin
Resumen: 1 diferencia (1 diseño). Mismo título, los mismos tres párrafos (traducidos) y «Ok».
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Ilustraciones de Incarnam, del templo y del Bouftou junto a cada párrafo | diseño | | |

#### game-begin-cinematic
Resumen: 2 diferencias (1 error, 1 diseño). Misma imagen; «Pasar la animación» pide confirmación igual que el Flash.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Subtítulo quemado del SWF, en francés, en una sola línea y cortado por los dos lados; el Flash lo sustituye por el del lang | error | P2 | E13 |
| El vídeo deja el HUD a la vista; el Flash cubre la pantalla y oculta el banner | diseño | | |

#### buff-bar
Resumen: 1 diferencia (1 diseño). Los dos, arriba a la derecha y con los mismos dos objetos.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Iconos sueltos sobre el mapa; nosotros, casillas `ItemSlot` con globo | diseño | | |

#### buff-infos
Resumen: 1 diferencia (1 extra). Estado distinto: el objeto no es el mismo en los dos lados (nombre y texto distintos); los dos con la lista de efectos vacía.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Ficha completa de objeto con pestañas Efectos, Condiciones y Recetas asociadas, en vez de categoría, descripción y «Close» | extra | | |

#### level-up
Resumen: 1 diferencia (1 diseño). Mismos datos (nivel 201, 5 puntos de características y 1 de hechizo).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| «Cerrar» y «Genial» (los dos cierran) en vez de «Ok». Nota para el usuario | diseño | | |

#### spell-forget
Resumen: 2 diferencias (2 diseño). Mismo hechizo (Presión, nivel 2), mismo `SF`.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Tabla Hechizo y Nivel con «Validate»; nosotros, casilla por hechizo, texto que explica el efecto y «Olvidar» | diseño | | |
| El Flash pide una segunda confirmación (`SpellForget.as:67-70`); nosotros un diálogo con tono de peligro | diseño | | |

#### collector-loot
Resumen: 3 diferencias (1 error, 1 diseño, 1 extra). Mismo botín (7 de agua, 12 de trigo) y mismas 7 500 kamas.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| «Kamas en el banco», la nota del coste de abrir el banco y «Transferir todo →» (sin efecto) en la ventana del recaudador | error | P2 | E6 |
| Ventana única con el recaudador y la bolsa en vez de dos ventanas con «Recover» | diseño | | |
| Buscador, filtros por categoría y tipo y «Ordenar» | extra | | |

#### secure-craft
Resumen: 3 diferencias (1 hueco, 1 diseño, 1 extra). Mismos datos: habilidad «Cocer pan», casillas 0 de 2, pago, mensaje privado y combinar.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| «Recipes»: libro de recetas del oficio dentro del taller | hueco | P2 | H83 |
| Ventana de tres columnas (tus ingredientes, los del otro, tu bolsa) en vez de dos mesas con «Item gained» entre ellas | diseño | | |
| Aviso en la ventana de que el objeto irá al inventario del cliente (el Flash lo dice en el chat) | extra | | |

#### crafter-book
Resumen: 1 diferencia (1 diseño). Mismas columnas y mismas dos filas (Dcuno y Dcdos); el oficio del filtro es distinto (estado).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Icono de clase en cada fila y filas rayadas | diseño | | |

#### crafter-card
Resumen: 1 diferencia (1 diseño). Mismos datos (localización, coordenadas, taller, servicio de pago, gratis si fracasa, recursos, mínimo de ingredientes) y mismas acciones (Localizar, Mensaje privado).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Retrato del artesano y casillas de solo lectura; nosotros, texto «Sí»/«No» | diseño | | |

#### decraft
Resumen: 2 diferencias (2 diseño). Mismo contador «0 / 8».
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| «Item gained» con flecha a la izquierda; nosotros «Objeto creado» dentro de la ventana con texto de ayuda | diseño | | |
| Inventario completo con filtros a un lado; nosotros solo el equipamiento de la bolsa | diseño | | |

#### bank-craft
Resumen: 3 diferencias (1 error, 2 diseño). Estado distinto: el Flash con «Solid Bread» elegido; la tabla Requis, Sac, Banque y Total sale también en la nuestra al elegir receta (`BankCraftWindow.tsx:208-241`).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Recetas que no caben en las casillas del taller en la lista | error | P2 | E7 |
| Inventario y banco en ventanas aparte; nosotros «Banco (solo lectura)» dentro de la ventana | diseño | | |
| Paginación de 9 recetas; nosotros lista con desplazamiento y buscador | diseño | | |

#### merchant-buy
Resumen: 3 diferencias (1 hueco, 1 diseño, 1 error). Estado distinto: el Flash dejó vacía la lista del `EL` inyectado.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Sin iconos ni ficha del objeto elegido (efectos del ejemplar) | hueco | P1 | H85 |
| Lista con nombre, precio por unidad, cantidad y «Comprar» en vez de cuadrícula con Anterior y Siguiente | diseño | | |
| «1 disponibles» | error | P2 | E14 |

#### merchant-own
Resumen: 2 diferencias (1 hueco, 1 diseño). Mismas acciones: poner a la venta con precio, retirar; sin «Modificar» porque el Java no lo acepta.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Ficha del objeto elegido (efectos, condiciones) junto a cantidad y precio | hueco | P1 | H85 |
| Dos columnas (bolsa y a la venta) con precio en cada fila, en vez de ficha con «Put up for sale» | diseño | | |

#### guild-create
Resumen: 2 diferencias (1 diseño, 1 extra). Mismas piezas: nombre, fondo, símbolo, sus colores y vista previa.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Rejilla de fondos y símbolos con espectro de color; nosotros, selector ± y color nativo | diseño | | |
| Contador de caracteres del nombre (0 / 20) | extra | | |

#### gifts
Resumen: 3 diferencias (1 error, 1 diseño, 1 noAplica).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| El bloque de regalos queda detrás de las fichas: no se ven los nombres, solo los botones | error | P1 | E8 |
| Ventana propia con el contenido en casillas (vacías en el Flash con este servidor) y elección entre los personajes; nosotros un bloque con un «Dar a <personaje elegido>» por regalo | diseño | | |
| Caducidad («Expires on NaN/NaN/NaN»): `Ag` no lleva fecha (`common/SocketManager.java:2567-2575`) | noAplica | | |

#### main-menu
Resumen: 2 diferencias (1 diseño, 1 noAplica). Mismas acciones útiles: opciones, cambiar de personaje y desconectar.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Menú propio; nosotros, el pie de Opciones | diseño | | |
| «Quit DOFUS» | noAplica | | |

#### options-comfort
Resumen: 1 diferencia (1 diseño). La captura nuestra es de la pestaña General, no de la equivalente: las cuatro opciones de «Confort de jeu» de Demonis (`frame_1/DoAction_8.as:157-180`, `DoAction_13.as:79-96`) están en nuestra sección Combate (ocultar la ventana de fin de combate, ocultar la de nivel, resultado compacto, tecla para lanzarse un hechizo). Conviene repetir la captura nuestra en Combate.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| «Carte du monde» y «Carte d'Incarnam» (clásico o moderno); nosotros un solo mapa esquemático. Nota para el usuario | diseño | | |

#### movable-bar
Resumen: 1 diferencia (1 diseño). Mismos huecos vacíos y barra con asas.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Posición por defecto (a la izquierda a media altura en el Flash, arriba a la izquierda la nuestra); las dos se mueven | diseño | | |

#### chat-bubbles
Resumen: sin diferencias. El mismo bocadillo «Hola a todos :)» sobre el personaje y las mismas líneas en el chat.

#### gm-tools
Resumen: 2 diferencias (1 diseño, 1 extra). Misma respuesta del servidor (`INFOS`) en la consola.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Consola de texto superpuesta al mapa; nosotros ventana «Herramientas de MJ» | diseño | | |
| Pestañas Objetos, Monstruos y Apariencia con selectores | extra | | |

#### direction
Resumen: 1 diferencia (1 diseño). Las ocho direcciones y el mismo `eD`.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Marcas en las casillas del suelo; nosotros flechas en círculo alrededor del personaje | diseño | | |

#### actor-menu-own
Resumen: 3 diferencias (1 hueco, 1 error, 1 diseño). Mismas entradas: mi tienda, modo mercante y orientación.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| «Slap» («Dar bofetada»), primera entrada del menú propio | hueco | P2 | H80 |
| El menú no cabe en 800 px de alto: se corta por abajo tras «Hoja» y los gestos siguientes no se alcanzan | error | P1 | E9 |
| Gestos en el menú del personaje (decisión del sprint 51); el Flash los tiene en su panel junto al chat | diseño | | |

#### item-sheet
Resumen: 2 diferencias (2 diseño). Mismos datos: receta que lo crea, recetas que lo usan y panoplia.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Pestañas Efectos, Condiciones, Panoplia y Recetas asociadas en vez de la ventana de receta | diseño | | |
| Sin el desplegable de categoría de «Recipes containing this item» | diseño | | |

#### living-feed
Resumen: 4 diferencias (1 hueco, 2 error, 1 diseño).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| «Manage item»: estado, nivel `1 / 20` y barra de XP del objeto vivo | hueco | P2 | H81 |
| La lista ofrece toda la bolsa (sombreros, pociones, hadas…); el Flash solo amuletos (el tipo del objeto vivo) | error | P2 | E11 |
| La ficha del objeto enseña cinco líneas «null» | error | P2 | E10 |
| Botones con el nombre en vez de cuadrícula de iconos | diseño | | |

#### living-skin
Resumen: 2 diferencias (1 error, 1 diseño).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Apariencia de 1 a 20 sin mirar el nivel; el Flash solo enseña la 1 (nivel 1) | error | P2 | E11 |
| Número con ± en vez de cuadrícula de apariencias | diseño | | |

#### guild-houses
Resumen: 1 diferencia (1 diseño). Los dos sin casas.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Texto «Tu gremio no tiene casas» en vez de tabla vacía con «Select a house» | diseño | | |

#### guild-farms
Resumen: 1 diferencia (1 diseño). Los dos con «0 sobre 0 cercados».
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Texto en vez de tabla vacía | diseño | | |

#### guild-collectors
Resumen: 3 diferencias (1 hueco, 1 diseño, 1 extra). Mismo contador (0 de 0).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| «Place a perceptor» | hueco | P1 | H84 |
| Texto en vez de tabla vacía con «Defend the tax collector» | diseño | | |
| Coste del recaudador en la cabecera (1010 kamas) | extra | | |

#### guild-boosts
Resumen: 1 diferencia (1 diseño). Mismos valores (vida 100, daño 1, prospección 100, sabiduría 100, pods 1000, 0 recaudadores, 0 puntos) y mismos hechizos.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Dos columnas con «+» por fila y «Nivel 0 de 5»; el Flash, tabla con «-» | diseño | | |

#### guild-member
Resumen: 1 diferencia (1 diseño). Mismos datos: rango Líder, 0 % de XP y los derechos marcados.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Ficha en la pestaña «Rangos y derechos» en vez de ventana propia del miembro con «Save» (ya visto en el 33, `guild-rights`) | diseño | | |

#### fights
Resumen: 4 diferencias (1 hueco, 2 diseño, 1 extra). Mismos luchadores: Dcdos nivel 30 contra dos Larvas Azules nivel 2.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Columna «Duration» (tiempo desde el inicio) | hueco | P2 | H82 |
| Nivel total de cada bando: lo suma el cliente; nosotros el nivel de cada luchador | diseño | | |
| Tarjeta por pelea con «Ver luchadores» y «Espectar» en vez de tabla con «Join» | diseño | | |
| «Actualizar» | extra | | |

#### fight-options-turn
Resumen: 2 diferencias (1 diseño, 1 extra). «Bloquear espectadores» en el turno en los dos (H74).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Menú con casillas detrás de un botón en vez de botones sueltos sobre la barra | diseño | | |
| Modo criaturas, modo táctico y resultado compacto en el mismo menú | extra | | |

#### challenge
Resumen: 1 diferencia (1 diseño). Estado distinto (otro reto y otro bonus); mismos bloques: nombre, objetivo, XP, botín y estado en curso.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Ventana del reto abierta desde el icono; nosotros, tarjeta fija arriba a la izquierda | diseño | | |

#### fighter-info
Resumen: 1 diferencia (1 diseño). Mismos datos: nivel, PV, PA, PM, resistencias, esquivas y estados.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Ventana de efectos vacía más ficha fija abajo; nosotros una ventana con pestañas «Resistencias» y «Estados» | diseño | | |

#### turn-illustration
Resumen: 2 diferencias (1 error, 1 diseño). Estado distinto (otro luchador empieza el turno).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Icono de imagen rota en el marco de la ilustración | error | P2 | E12 |
| Pastilla con nombre y nivel bajo el texto de inicio; el Flash, marco con la ilustración arriba a la izquierda | diseño | | |

#### fight-result-challenges
Resumen: 1 diferencia (1 diseño). Estado distinto (otra pelea); los dos con el reto cumplido en «Bonus de retos» (H79).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| «Bonus de retos» en una fila propia en vez de junto a «Bonus for this fight» | diseño | | |

#### mount-ancestors
Resumen: 1 diferencia (1 diseño). Mismos datos: «SansNom» sin antepasados conocidos.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Árbol dibujado; nosotros filas por generación con «Desconocido» | diseño | | |

#### world-map-places
Resumen: 1 diferencia (1 diseño). Mismos iconos de lugares y mismas categorías.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Filtros por color en la barra superior; nosotros casillas por categoría en el panel lateral (el mapa esquemático ya es diseño del 33) | diseño | | |

#### create-spells
Resumen: 2 diferencias (2 diseño). Misma ficha del hechizo elegido (alcance, PA, descripción).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Los 21 hechizos de la clase a la vista; el Flash enseña tres y «View all spells» | diseño | | |
| La ilustración de la clase tapa parte de la descripción y la ficha del hechizo; nota para el usuario | diseño | | |

### Pantallas sin captura en el sprint 53

| Pantalla | Clase | Motivo |
|---|---|---|
| `cinematic` (teleférico, `GA;2`) | Cinematic | El Flash se queda en negro con «Loading map...» tras `GA;2;38;3` y `;4` en este entorno; la 8 sí se capturó (`game-begin-cinematic`) |
| `marriage` (`GA;617`) | (boda) | Necesita dos personajes ante el sacerdote y el flujo de los dos clientes; pasaba de 20 minutos |
| `tutorial` | Tutorial | PNJ de pago con minijuego: necesita BD, kamas y el motor de guiones |
| `fight-placement` con H74 | FightOptionButtons | Ya está el par `fight-placement` del 33; se capturó el turno |
| `hdv`, trueque con PNJ (H60), certificado de montura (H67) | BigStore*, Exchange, MountViewer | Fuera de la tabla de la fase 1 o con par del 33; no se repitieron |
| `guild-house-rights` | GuildHouseRights | Casa compartida en BD (`hG641`) con el game parado; no se hizo por tiempo |
| Resultado compacto | GameResultLight | Misma captura que `fight-result-challenges`; sin variante compacta |
| `gm-menu` | (menú de MJ) | Solo del Flash, sin par: queda como referencia en `fixtures/visual/flash/panels/` |

Diseño 4 (la cinemática oculta el HUD) y diseño 6 (segunda confirmación al olvidar un hechizo) se cambiaron en el mismo sprint para seguir al Flash.

## Comparación con el Flash (sprint 33)

Revisión funcional (no de píxeles) de cada pantalla con captura del Flash 1.43.7 en francés
(`fixtures/visual/flash/panels/`) frente a la captura en vivo contra el Docker con la misma cuenta
(`fixtures/visual/parity/live/`) y, para otros estados, la de réplica. Pares en `fixtures/visual/parity/<id>.jpg`.
Criterios: «Qué manda» y «Clasificación» de `sprints/sprint-33-comparacion-flash.md`. Revisores: `s33_t3-a`, `s33_t3-b`
y `s33_t3-c` (Opus), 29-oct-2026. Fuera de esta revisión: `queue` (sin captura del Flash) y las pantallas modernas ya
revisadas en el sprint 32 (`hdv`, `fm`, `encyclopedia`, `achievements`, `heroes`, `create-character`, `frigost`).

**Resumen:** 39 pantallas, 148 diferencias: 67 `diseño`, 38 `hueco` (17 nuevos, H56 a H72: 2 P1 y 15 P2; el resto cita
huecos existentes), 6 `error` (5 distintos, E1 a E5, todos P2), 28 `extra` y 9 `noAplica`. **Ningún P0.** Los valores
solo se comparan donde la captura en vivo tiene el mismo estado que la del Flash (`sprints/reports/sprint-33-t2.md`).

### Errores (T4)

| # | Pantalla | Error | Gravedad | Estado |
|---|---|---|---|---|
| E1 | inventory, storage | La pestaña de objetos de misión se llama «Búsqueda» (`es.json`, claves `inventory.tab.quest` y `panels.storage.category.quest`); el lang dice «Objetos de misión» y se confunde con el buscador | P2 | Arreglado (test `quest tab is labelled as quest items, not search`, inventario y banco) |
| E2 | house | El diálogo de compra desde la puerta pone «Casa» en vez del nombre de `H.h` (`game-core/src/selectors/house.ts:62-64`) | P2 | Arreglado (test `selectHouseView > dialog uses the house name from H.h outside the house`) |
| E3 | dialogs, fight-result, chat | Los `Im` del lang salen con etiquetas HTML a la vista («Has perdido `<b>1000</b>`...», 60 de 579 mensajes; `game-core/src/chat/inline.ts:117-139`) | P2 | Arreglado (test `Im034 renders bold instead of raw tags`) |
| E4 | park | El nombre de la montura no se ve en la fila con dos insignias (`ParkWindow.tsx`, `MountRowButton`) | P2 | Arreglado (test `ParkWindow shows the mount name with equipped and fecund badges`) |
| E5 | fight-placement | Al entrar en pelea el chat escribe «-1 sale del estado ...» para luchadores aún sin nombre; el Flash no enseña esas líneas (`selectors/fightLog.ts:148-152`) | P2 | Arreglado (test `fightLog skips state lines for fighters not yet on the map`) |

### Notas para el usuario (pregunta 3: `diseño` que quitó la maqueta y es útil para jugar)

- `spells`: sin filtro por tipo de hechizo, útil con la doble clase.
- `options`: cinco opciones de combate y de interfaz del Flash sin fila nuestra.
- `park-mount`: la maqueta v15 quitó las estadísticas de la montura elegida en el cercado, útiles para criar (además
  de H68, capacidades).

### Por pantalla

#### login
Resumen: 6 diferencias (1 diseño, 2 extra, 2 noAplica, 1 hueco ya existente).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Banderas de idioma en el inicio de sesión; nosotros elegimos idioma (es, fr) en Opciones > General (`OptionsWindow.tsx:80-91`) | diseño (maqueta v4 sin selector) | | |
| Panel «News» del Flash: lo llena un RSS de Ankama (`Login.as:308-323`, `ENABLE_RSS_NEWS`), el servidor no manda noticias | noAplica | | |
| «Options avancées»: puerto y acceso al servidor de pruebas (`Login.as:1050-1100`); «Recordar la cuenta», lo único que aplica, lo tenemos siempre a la vista | noAplica | | |
| «Mot de passe oublié» y crear cuenta sin web detrás (los dos enlaces existen, `LoginScreen.tsx:252-261`) | hueco | P2 | H35 |
| Carrusel de ilustraciones y banda de estado del servidor de login | extra | | |
| Botón para ver la contraseña | extra | | |

#### nickname
Resumen: 2 diferencias (1 diseño, 1 extra). Mismo dato, misma acción (`AlEr`/`AlEs`) y mismo flujo: «Annuler» y «Volver» desconectan (`NicknameScreen.tsx:66-70`).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| El Flash abre una ventana sobre el inicio de sesión; nosotros, una pantalla propia del marco previo al juego | diseño (sprint 15 T6, paso 6) | | |
| El texto avisa además de que el apodo no puede ser el nombre de la cuenta, y «Aceptar» queda deshabilitado con menos de 3 caracteres | extra | | |

#### servers
Resumen: 5 diferencias (2 diseño, 1 hueco, 1 noAplica, 1 extra).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| El Flash enseña el apodo de la cuenta («Dctest1», `Basics.dofusPseudo` de `Ad`, `ChooseServer.as:76`); nosotros el nombre de cuenta tecleado (`ServerSelectScreen.tsx:168`). El `Ad` se guarda (`reducers/account.ts:163-166`) y no se enseña en ningún sitio | hueco | P2 | H56 |
| Nombre del servidor «Demonis» frente a «Pippop» | diseño (marca, `docs/maquetas/README.md`, decisiones globales) | | |
| «Créer un personnage» en la elección de servidor; nosotros creamos desde la casilla «+» de la lista de personajes | diseño (maquetas v5 y v6) | | |
| «Mode découverte» y «Abonne-toi»: abono y pago de Ankama | noAplica | | |
| Filtros «Todos» y «Con personajes», descripción del servidor, personajes por servidor y botón «Desconectar» | extra | | |

#### characters
Resumen: 5 diferencias (1 hueco, 1 noAplica, 2 diseño, 1 extra).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Apodo de la cuenta en la pestaña superior («Dctest1»); nosotros no lo enseñamos | hueco | P2 | H56 |
| «Temps d'abonnement restant : 1 jour» y «Abonne-toi»: el game manda en `ALK` 86 400 000 fijo cuando el abono está apagado (`SocketManager.java:150-157`) | noAplica | | |
| Borrar con la cruz de cada ficha frente al botón «Borrar» del personaje elegido; los dos piden confirmación | diseño (maqueta v6) | | |
| «Serveur : Demonis» frente a la insignia «Pippop» | diseño (marca) | | |
| Clase bajo el nombre y contador «2 / 5 personajes» | extra | | |

#### hud
Resumen: 7 diferencias (2 diseño, 3 hueco ya existentes, 1 noAplica, 1 extra).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Alineación de la subárea en el nombre del mapa («Amakna (Le village) - Neutre»): sale de `al`, que va con la conquista excluida | noAplica | | H03 |
| Retrato del personaje en el círculo, con menú para elegir el indicador (XP, pods, energía); nosotros enseñamos fijos corazón, PA, PM, pods, energía y kamas, y la XP en la barra fina del banner (`Banner.tsx:31-36`) | diseño (maqueta v8) | | |
| Barra rápida con iniciales en vez de iconos | resuelto (sprint 51) | P2 | H32 |
| Botones de caritas y de gestos a la izquierda del chat | resuelto (sprint 51) | P2 | H34, H24 |
| Botones de la ventana (opciones, ayuda, salir): sin menú de juego para desconectar o cambiar de personaje | hueco | P1 | H15 |
| Orden y número de botones del menú (9 y «+» en el Flash, 11 y «+» nuestros) | diseño (maqueta v8) | | |
| Minimapa y bloque de pods, energía y kamas | extra | | |

#### chat
Resumen: 4 diferencias (1 hueco, 1 diseño, 1 extra, 1 hueco ya existente).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Bocadillo con el mensaje sobre la cabeza del que habla («holaaa»): el Flash lo pinta con cada `cMK` del mapa (`dofus/aks/Chat.as:354-384`, `addSpriteBubble`); nosotros solo pintamos bocadillos de fallo crítico en pelea (`selectors/fightFx.ts:149`, `WorldView.ts:299`) y la maqueta v13 tiene la opción «Bocadillos sobre los personajes» activada | resuelto (sprint 51) | P2 | H57 |
| Hora «[20:14]» en cada línea: la tenemos como opción `chat.timestamps`, apagada por defecto (`ActiveHud.tsx:167`) | diseño (maqueta v13, opción «Mostrar la hora» apagada) | | |
| Pestañas por canal, búsqueda, borrar y botón de prefijo «/s» | extra | | |
| Minimizar, historial de privados y autocompletar nombres | resuelto (sprint 51) | P2 | H33 |

Nota: «hola» sale una vez por el antiflood del servidor (informe de T2), no es diferencia.

#### characteristics
Resumen: 5 diferencias (4 diseño, 1 hueco ya existente), más extras. Estado distinto (nivel 11 en el Flash, 200 en vivo): no se comparan valores.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Barra de energía en la ficha; nosotros la tenemos en el banner | diseño (maqueta v9) | | |
| «Points de vie 100 / 100»: nosotros enseñamos la vida máxima y la actual en el tooltip (`CharacteristicsPanel.tsx:445-452`) y en el corazón del banner | diseño (maqueta v9) | | |
| Emblema de la alineación junto al nombre; nosotros la alineación en texto bajo el nombre | diseño (maqueta v9) | | |
| Sección «Mes métiers» con botón «Métiers» dentro de la ficha; nosotros los oficios tienen botón y tecla J propios | diseño (maquetas v9 y v12) | | |
| Reiniciar características (icono junto al capital) | hueco | P2 | H47 |
| Pestaña «Resistencias», alcance, base y bonus por característica, reparto múltiple y corona de prestigio | extra | | |

#### spells
Resumen: 3 diferencias (2 diseño, 1 extra). Estado distinto (nivel 11 frente a 200).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Filtro «Type de sort»: sin filtro, mejorables, gremio, clase principal, clase secundaria y por elemento (`Spells.as:1898-1910`); nuestra lista no tiene filtro (`SpellsPanel.tsx`). Nota para el usuario (pregunta 3): con la doble clase, filtrar principal y secundaria sería útil | diseño (maqueta v9, `21-hechizos`, sin filtro) | | |
| Alcance y coste del siguiente nivel en cada fila; nosotros los damos en el detalle del hechizo | diseño (maqueta v9) | | |
| Detalle con efectos, críticos y niveles, y «A la barra» | extra | | |

#### jobs
Resumen: 2 diferencias (1 diseño, 1 extra). Mismos 33 oficios (22 y 11 especializaciones), mismo nivel y XP por oficio.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| XP en números en cada tarjeta y ventana abierta desde la ficha; nosotros la barra en la tarjeta, los números en el detalle y ventana propia | diseño (maqueta v12) | | |
| Recetas, habilidades y búsqueda de recetas en la misma ventana | extra | | |

#### inventory
Resumen: 4 diferencias (1 error, 2 diseño, 1 extra).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| La pestaña de objetos de misión (supertipo 14, «Quête» en el Flash) se llama «Búsqueda» (`es.json:684`, `inventory.tab.quest`; igual en el banco, `es.json:1134`). En español se lee como «buscar», justo encima del buscador; el lang `es` dice «Objetos de misión» (`QUEST_OBJECTS`). La maqueta v9 copia «Búsqueda», pero los textos los manda el lang | error | P2 | E1 |
| Filtros de runas, almas y cartas y desplegable de subtipo; nosotros cinco pestañas y un buscador de texto | diseño (maqueta v9) | | |
| Vista previa del personaje en una ventana aparte («Aperçu de Dcuno») y casilla para tirar; nosotros el muñeco en el centro y tirar o destruir desde el menú del objeto | diseño (maqueta v9) | | |
| Buscador de texto, bonus del conjunto y tira de equipamientos rápidos | extra | | |

#### quick-sets
Resumen: 1 diferencia (1 diseño). Mismas acciones: diez casillas, guardar, equipar, nombre e icono (`xS`, `xL`, `xE`, `xD`), más borrar.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| El Flash es un modo propio del inventario con resumen de PDV, PA, PM y características; nosotros una tira dentro del inventario y un diálogo por casilla, y las características en la ficha | diseño (sprint 28) | | |

#### dual-class
Resumen: 4 diferencias (3 diseño, 1 extra). Mismos datos: principal y secundaria, clases históricas y modernas, especialidad, ilustración y hechizos con rango y nivel paginados.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Nombres del Flash («Le bouclier Féca», «Le coeur d'Iop») frente a los nombres de clase | diseño (sprint 28) | | |
| Especialidad corta («Protection - glyphes») y hechizos en la misma vista; nosotros especialidad con descripción y hechizos en la pestaña «Hechizos» | diseño (sprint 28) | | |
| «Valider cette classe» abajo; nosotros «Elegir como secundaria» arriba, con confirmación (`DualClassWindow.tsx:412-416`) | diseño (sprint 28) | | |
| «Quitar la clase secundaria» con confirmación | extra | | |

#### prestige
Resumen: 1 diferencia (1 diseño). Mismos datos: rango, XP del rango, diez rangos, bonus actual y bonus del rango elegido (del servidor, `PrestigeWindow.tsx:106-112`). Estado distinto (XP de prestigio distinta): no se comparan valores.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Bonus por elemento (Fuerza, Inteligencia, Suerte, Agilidad) frente a una fila «Atributos» | diseño (sprint 28) | | |

#### options
Resumen: 5 diferencias (2 diseño, 1 noAplica, 1 hueco ya existente, 1 extra).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Opciones del Flash sin fila nuestra: cierre automático del panel de gestos, información al pasar sobre un jugador en combate, hechizos activos fuera de combate, aviso de inactividad en combate y vida en forma de barra. Nota para el usuario (pregunta 3) | diseño (maqueta v13 y sprint 30) | | |
| Transparencia de jugadores sin efecto (opción oculta sin consumidor) | resuelto (sprint 51) | P2 | H46 |
| «Vider le cache» | noAplica | | |
| Cuatro pestañas del Flash frente a seis secciones; «Défaut» frente a «Restablecer esta sección» | diseño (maqueta v13) | | |
| Idioma, escala de la interfaz, fotogramas, día y noche, sonido por canal y silencio en segundo plano | extra | | |

Grupo `b`, revisor `s33_t3-b` (Opus). Pantallas: dialog, dialogs, shop, trade, storage, friends, guild, guild-invite,
guild-rights, party, craft, house, quests, zaap, world-map. Capturas leídas a tamaño completo:
`fixtures/visual/flash/panels/<id>.png` y `fixtures/visual/parity/live/<id>.png`. Estado distinto entre ambas
(informe de T2): `trade` (Flash con el PNJ Ronsha, nuestra entre jugadores), `house` (otra casa), `dialogs`
(otro objeto), `guild` (desde otro personaje), `guild-invite` (desde `Dctres`), kamas y nivel de `Dcuno`. En esas
no se comparan valores.

#### dialog
Resumen: 2 diferencias (1 diseño, 1 extra).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Retrato grande en marco con placa de nombre y respuestas en tarjetas; el Flash pone el bocadillo con el nombre y viñetas. Mismo PNJ, misma pregunta y mismas dos respuestas con el mismo sentido | diseño (maqueta v11, `22-dialogo-*`) | - | - |
| Respuestas numeradas que se eligen con las teclas 1 a 9 (`NpcDialog.tsx:145`) | extra | - | - |

#### dialogs
Resumen: 2 diferencias (1 diseño, 1 error).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Destruir: el Flash pregunta «¿Destruir 1 Mos Kitano?» con Sí y No (y la cantidad antes si hay más de una); nosotros un único diálogo de peligro con cantidad (máximo 1 si solo hay una) y «Destruir» (`InventoryPanel.tsx:343-351`, 667-700). Mismo `OD` al servidor y misma confirmación | diseño (sprint 21, `Dialog` + `NumberInput`) | - | - |
| Visto en la captura, aunque es del chat: «Has perdido `<b>1000</b>` puntos de energía» sale con las etiquetas en crudo. `resolveInfo` sustituye `%1` en el texto del lang (`INFOS_34` lleva `<b>`) y no lo pasa por `sanitize` (`packages/game-core/src/chat/inline.ts:118-139`); el Flash lo pinta en negrita | error | P2 | E3 |

#### shop
Resumen: 3 diferencias (2 diseño, 1 hueco).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Pestañas Comprar y Vender con filas (icono, nombre, tipo, nivel, precio, cantidad, botón) en vez de dos listas con filtros por categoría y desplegable de tipo; el inventario del jugador va en «Vender» con su precio de venta | diseño (maqueta v14, `22-tienda-pnj`) | - | - |
| Precio como «4 K» y monedero en kamas, sin barra de pods del inventario | diseño (maqueta v14) | - | - |
| Ficha del artículo: el Flash enseña peso, categoría, descripción y las pestañas Efectos y Condiciones del objeto elegido. El servidor manda los efectos en el `EL` (`ShopEntry.effects`, `packages/protocol/src/packets/exchange.ts:109-113`, `NpcTemplate.java:273-279`), pero `NpcShop.tsx` no los usa ni enseña descripción o condiciones (el `ItemSlot` de la fila va `disabled`, sin ficha) | hueco | P2 | H59 |

#### trade
Resumen: 3 diferencias (2 diseño, 1 hueco). Estado distinto (T2): valores no comparables.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Trueque con PNJ (Ronsha, `ER2`): el Flash abre el intercambio desde «Échanger» del PNJ. Nosotros dejamos la acción 2 del lang `npc` deshabilitada («Disponible en breve»): `npcTrade` se describe en `selectNpcActions` (`packages/game-core/src/selectors/npcActions.ts:48`) pero no hay intención en `AVAILABLE_INTENTS`, y `npcMenu` la deshabilita (`selectors/actorMenu.ts:120-122`). El servidor lo soporta (`PlayerExchange.NpcExchange`, `GameClient.java:5815`) | hueco | P1 | H60 |
| Ventana única de tres columnas (Tú, el otro, Tu bolsa) con «Cancelar» y «Validar» en vez de inventario aparte con filtros de categoría, desplegable de tipo y barra de pods | diseño (maqueta v14, `22-intercambio`) | - | - |
| Línea de ayuda «Cuando los dos validéis, el intercambio se hace» | diseño (maqueta v14) | - | - |

#### storage
Resumen: 3 diferencias (2 diseño, 1 extra).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Ventana única Banco y Tu bolsa con búsqueda, desplegables y «Ordenar» en vez de dos ventanas con iconos de categoría y desplegable de tipo. Mismos datos: banco vacío con 0 kamas | diseño (maqueta v14, `22-banco`) | - | - |
| Sin barra de pods en el lado del jugador (los pods están en el HUD) | diseño (maqueta v14) | - | - |
| «Transferir todo» en los dos sentidos, nota del coste de abrir el banco y estado vacío con texto | extra | - | - |

#### friends
Resumen: 3 diferencias (2 diseño, 1 hueco).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Lista única con estado Conectado o Desconectado por fila, en vez de dos columnas «Connectés» (nombre y nivel) y «Non connectés» (seudónimo de cuenta) | diseño (maqueta v13, `23-amigos`) | - | - |
| Campo de alta dentro de cada pestaña en vez de «Ajouter un ami» encima de las pestañas; misma acción (`FA`) | diseño (maqueta v13) | - | - |
| Pestaña «Ignorados» deshabilitada («El servidor no tiene lista de ignorados», `FriendsPanel.tsx:11`, 421-425). En el Flash es una lista de la sesión que lleva el cliente (sin paquete); va con «Ignorar a este jugador» | hueco | P2 | H36 |

#### guild
Resumen: 6 diferencias (3 diseño, 2 hueco, 1 extra). Capturado desde `Dcuno` (el Flash, desde `Dcdos`).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Pestaña «Personnalisation» (mejoras del gremio: puntos, características y hechizos del recaudador, `gIB`, `gB`, `gb`) sin equivalente. El reducer guarda `guild.boosts` (`packages/game-core/src/reducers/guild.ts:204`) y `outRegistry.ts:161-162` tiene `gB`/`gb`, pero no hay intención ni pestaña, y `GuildPanel.tsx:244-251` no pide la sección `B` | hueco | P2 | H61 |
| Pestañas «Enclos» y «Maisons» (cercados y casas del gremio) | hueco | P2 | H37 |
| Pestaña «Informations» (texto del gremio editable) dentro de la cabecera como «Mensaje del gremio» con «Editar» | diseño (maqueta v13, `23-gremio`) | - | - |
| Emblema dibujado en el Flash; nosotros círculo con iniciales | diseño (decisión 3 del sprint 23, `GuildPanel.tsx:17`) | - | - |
| Sin «Niveau moyen des membres» ni casilla «Afficher les membres déconnectés»: enseñamos todos con punto de conexión y orden por columna. El nivel medio lo calcula el cliente y no es útil para jugar | diseño (maqueta v13) | - | - |
| Chips «N miembros · N conectados», «Tu rango», «Das el N % de tu XP», barra de XP con cifra y «Nota» | extra | - | - |

#### guild-invite
Resumen: 2 diferencias (1 diseño, 1 hueco).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Falta «Ignorer Dcuno pour cette session» bajo Sí y No (`GuildInviteDialog.tsx`, solo Aceptar y Rechazar) | hueco | P2 | H36 |
| Botones «Rechazar» y «Aceptar» en vez de «Oui» y «Non»; mismo sentido y mismos paquetes | diseño | - | - |

#### guild-rights
Resumen: 4 diferencias (2 diseño, 1 hueco, 1 extra).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| El Flash edita en la ficha del miembro el rango (desplegable) y el % de XP que da; nosotros solo los derechos: `setMemberProfile` reenvía `target.rank` y `target.xpPercent` sin cambiarlos (`GuildPanel.tsx:716-725`) | hueco | P2 | H37 |
| Derechos en la pestaña «Rangos y derechos» con desplegable de miembro, en vez de ventana propia del miembro abierta desde su fila | diseño (maqueta v13, desviación anotada en `GuildPanel.tsx:12-13`) | - | - |
| Cada casilla manda `gP` al marcarla; el Flash junta los cambios y los manda con «Sauvegarder» o los descarta con «Annuler». Mismo paquete y mismo resultado | diseño | - | - |
| Lista de rangos con el número de miembros de cada uno | extra | - | - |

#### party
Resumen: 4 diferencias (1 diseño, 2 hueco, 1 extra).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Menú del miembro sin «Que le groupe me suive», «Que le groupe le suive» ni sus «arrêter» (`PG+`/`PG-`, `PartyItem.as:191-220`). La intención `allFollow` existe (`packages/game-core/src/intents/party.ts:153-166`) pero `PartyFrames.tsx:202-243` no la ofrece | hueco | P2 | H62 |
| Botón «bloquear la pelea salvo al grupo» de la cabecera del grupo (`_btnBlockJoinerExceptParty`, opción `FightGroupAutoLock`) | hueco | P2 | H20 |
| Tarjetas a la izquierda con retrato de clase, nombre, barra de vida y nivel, en vez de columna de caras a la derecha con desplegar y plegar | diseño (sprint 23, T7) | - | - |
| Vida y nivel siempre visibles en la tarjeta (el Flash los da en la burbuja al pasar el ratón) | extra | - | - |

#### craft
Resumen: 3 diferencias (1 diseño, 1 hueco, 1 extra).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Fabricación de Demonis «Sac + Banque»: el Flash abre por defecto una ventana por recetas que usa ingredientes de la bolsa y del banco, con cantidad, «Signer (niv. 100)» y columnas Requis, Sac, Banque y Total; «Craft classique» vuelve a la de siempre. Paquete `YCF` (`YCF\|S`, `YCF\|C\|…`, `YCF\|X\|…`; `Demonis/02-game/src/feature/craft/BankCraftRuntime.java`, `GameClient.java:393`; Kotlin `server/game/src/feature/craft/BankCraftRuntime.kt`). No está en `docs/parity/protocol.md` ni en el cliente (`grep YCF` sin resultados). El servidor solo lo atiende con el fichero `craft-bank/enabled` | hueco | P2 | H58 |
| Nuestra ventana es la del craft clásico (casillas, «Repetir», «Máx.», «Vaciar», «Fabricar») con la bolsa filtrada a la derecha | diseño (maqueta v12, `24-taller-horno`) | - | - |
| Pestaña «Recetas (N)» del oficio dentro del taller | extra | - | - |

#### house
Resumen: 2 diferencias (1 diseño, 1 error). Otra casa (T2): el precio no se compara.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Comprando desde la puerta sale «Casa» en vez del nombre («Petite maison d'Astrub» en el Flash). `selectHouseView` busca el nombre por `H.m[mapa actual]`, que solo tiene los mapas interiores (`packages/game-core/src/selectors/house.ts:62-64`); en el mapa 7289 da `undefined`. El Flash usa `H.h[id]` con el id de `hP`/`hCK` (`House.as:181`, `DofusTranslator.as:188-235`), y el lang lo tiene: `H.h["662"].n` = «Casa pequeña de Astrub», `H.d["7289"].c246` = 662. Tampoco se enseña la descripción (`H.h[id].d`, «Maison» si está vacía) | error | P2 | E2 |
| Diálogo sin dibujo de la casa, con «Cerrar» y «Comprar» en vez de la aspa y «Acheter» | diseño (sprint 24, T10) | - | - |

#### quests
Resumen: 1 diferencia (1 diseño). Mismo estado: los dos sin misiones.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Pestañas «En curso» y «Terminadas» con contador en vez de casilla «Inclure les quêtes terminées»; la búsqueda por nombre y la paginación existen (`QuestJournalWindow.tsx:233-241`, 442) y salen con misiones en la lista | diseño (maqueta v13, `29-misiones`) | - | - |

#### zaap
Resumen: 2 diferencias (1 diseño, 1 extra). Mismos destinos, mismas coordenadas y mismos costes (90, 130, 100, 130, 240, 330, 120).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Columnas Territorio, Región, Coord. y Coste fundidas en una fila «Región (zona) [x, y] coste»; zaap guardado con icono de casa y «Aquí» en el actual, en vez de la marca verde y la flecha | diseño (sprint 24) | - | - |
| Búsqueda de destino y kamas propias en el pie | extra | - | - |

#### world-map
Resumen: 3 diferencias (1 diseño, 1 hueco, 1 extra).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Mapa esquemático por zonas dibujado en canvas en vez de las imágenes del mapa; zoom con rueda y botones en vez de los modos mover, lupa más y lupa menos | diseño (maqueta v13, `24-mapa-del-mundo`) | - | - |
| Sin iconos del mapa (zaaps, talleres, bancos… del lang `hints`, que existe en `assets-out/lang/es/hints.json`) ni los «Filtres» por categoría, y sin el botón de plano de mazmorra (`_btnDungeon`, `MapExplorer.as:576`). `WorldMapWindow.tsx` solo tiene las capas posición, misiones y nombres de zona | hueco | P2 | H63 |
| Panel lateral con «Estás en», lo que hay bajo el ratón, «Buscar coordenadas», «Ir a» con el Autopilot y «Centrar en mí» | extra | - | - |

#### mount
Resumen: 8 diferencias (3 diseño, 5 hueco). La captura en vivo de T2 es la ventana del cercado con la montura elegida; la ventana de montura propia (`panels/mount`, tecla D) no se abre desde el HUD, así que se compara con la réplica `sprint24-mount`. La raza sale vacía en los dos clientes: la montura de `Dcuno` tiene el color 2, que no está en `rides.RI` del lang (comprobado en la base y en `assets-out/lang/es/rides.json`).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| «Inventaire de la monture»: el Flash abre el inventario de la montura (`ER15`, `Mount.as:118-119`); nosotros no mandamos `ER15` ni interpretamos `ECK15`/`EL` de tipo 15 (`exchange.ts:121`). La maqueta v15 tampoco lo dibuja, pero es una acción con paquete | hueco | P1 | H64 |
| Sin botón de montura en la barra del HUD; solo tecla D. El Flash lo pone en la fila de menús tras «Gremio» (`Banner.as:2586-2604`), y ahí va | resuelto (sprint 51) | P2 | H32 |
| Castrar: el Flash lo ofrece siempre en el menú de acciones; nosotros solo si la montura es fecundable (`MountPanel.tsx:325`), y el Java castra cualquiera (`GameClient.java:9946-9953`) | hueco | P2 | H65 |
| «Sauvage», reproducciones (x/20) y horas desde la fecundación: llegan en `Rd`/`Re` y el selector los tiene (`selectors/mount.ts:71,197-199`), pero la ventana no los enseña | hueco | P2 | H66 |
| Árbol genealógico (lupa del visor) | hueco | P2 | H40 |
| Pestañas General, Estadísticas, Capacidades y Efectos: nosotros, todo en una vista | diseño | | |
| Reparto de XP con ventana de cantidad (0 a 90): nosotros, deslizador de 10 en 10 | diseño | | |
| Retrato: el Flash dibuja la montura; nosotros, muestra de colores de la raza (backlog del sprint 24, `RaceSwatch`) | diseño | | |

Diseño: maqueta v15 `24-montura` en las tres filas.

#### mount-certificate
Resumen: 2 diferencias (1 hueco, 1 noAplica). Sin captura en vivo (`Dcuno` no tiene certificado); se compara con el código.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| El Flash abre el visor de la montura de un certificado desde el inventario (`Rd<id>\|<tiempo>`, «Demande Description en Item», `GameClient.java:9773-9775,9861-9868`). Nosotros no tenemos esa vista y `describeMountIntent` rechaza cualquier id que no sea la equipada, el establo o el cercado (`intents/mount.ts:139-145`); en el cercado el certificado sale sin nivel ni sexo (backlog del sprint 24) | hueco | P2 | H67 |
| Aviso «il faut que tu possèdes une monture équipée» en el chat | noAplica | | |

noAplica: es un menú que el personaje del Flash no cumplía (trampa conocida del sprint).

#### park
Resumen: 5 diferencias (3 diseño, 1 error, 1 extra). Estados distintos: en el Flash, `Dcuno` no tenía montura equipada y sí un certificado; en vivo es al revés, así que las listas no se comparan.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Nombre de la montura invisible en la fila del establo cuando lleva dos insignias («equipada» y «fecundable»): `rowName` se recorta a cero y «♀ · nivel 5» se parte en tres líneas (`ParkWindow.tsx:90-109`, `ParkWindow.module.css:121-133`). El nombre solo se ve en el pie al elegirla | error | P2 | E4 |
| Filtro «Tous types» en establo y cercado | diseño | | |
| La montura equipada tiene recuadro propio en el Flash; nosotros, fila del establo con insignia «equipada» | diseño | | |
| Mover arrastrando entre listas: nosotros, flechas y botones del pie | diseño | | |
| Cabecera con tipo de cercado, tamaño y objetos de crianza, y texto de ayuda de los objetos | extra | | |

Diseño: maqueta v15 `24-establo-cercado` y sprint 24.

#### park-mount
Resumen: 2 diferencias (1 diseño, 1 hueco). Mismas acciones: Equipar, al cercado («Elever») y a certificado («Echanger»), más «Al establo»; «Equipar» sale deshabilitado en vivo porque `Dcuno` ya lleva una montura (estado distinto).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Al elegir una montura del establo o del cercado, el Flash enseña su visor completo (energía, experiencia, fatiga, fecundidad y pestañas). Nosotros, solo nombre, raza, sexo, nivel y fecundable, aunque la montura entera llega en `ECK16`/`Ee`/`Ef` (`parseMount`). Nota para el usuario (pregunta 3): la maqueta v15 lo quitó y es útil para criar | diseño | | |
| Capacidades de la montura elegida: el Flash (pestaña) y la maqueta v15 las ponen en el detalle; nuestro pie no (`ParkWindow.tsx:314-333`) | hueco | P2 | H68 |

#### gladiatrool
Resumen: 7 diferencias (5 diseño, 1 hueco, 1 extra). Los contadores coinciden (todo a 0). Estado distinto: el Flash tenía abierta la tienda de recompensas; en vivo no hay diálogo con Gladiatroc.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Pestaña «Récompenses» siempre visible (catálogo con precios y botones apagados); nosotros solo junto a Gladiatroc (`rewardShop`), aunque `rewards` y `legacyRewards` llegan siempre en `YGS` (`GladiaProtocol.java:35-37`) | diseño | | |
| Pestaña «Toniques» siempre visible; nosotros, «Tienda» solo en fase `SHOP` | diseño | | |
| Botón «Actualiser»: nosotros pedimos la vista solo tras 15 s sin confirmación | diseño | | |
| Pie «Karnage : 80 anciennes Médailles · parcours Valeureux verrouillé»: llegan `karnage` y `bouftea` en `YGS` (`gladiatrool.ts:346,362`) y no se enseñan en ningún sitio | hueco | P2 | H69 |
| Nombre del personaje en el título | diseño | | |
| Pie «Compte et serveur partagés…» | diseño | | |
| Encarnación elegida en la cabecera | extra | | |

Diseño: sprint 29, T10 (pestañas condicionadas, refresco solo en espera); no hay maqueta de Gladiatrool.

#### gladiatrool-partie
Resumen: 1 diferencia (1 diseño). Es la misma ventana que `gladiatrool`, pestaña «Mi partida» sin partida; las pestañas son las de arriba. Mismo estado (sin encarnación) y mismo mensaje: hay que elegir encarnación, botón «Lanzar una partida» deshabilitado.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| El Flash recuerda que hace falta una ficha de entrada salvo entrada libre y que se puede lanzar junto a Notend Less; nosotros no lo decimos (el servidor lo avisa al intentarlo; `canStart` no depende de la ficha, `GladiaRuntime.java:148-154`) | diseño | | |

#### fight-placement
Resumen: 4 diferencias (2 diseño, 1 hueco, 1 error). Estado distinto: dos Piou en el Flash, uno en vivo.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Botones de opciones de pelea (bloquear, solo grupo, pedir ayuda, sin espectadores) sobre «Prêt» | hueco | P1 | H20 |
| Al entrar en la pelea el chat pinta «Dcuno sale del estado Transportado/Portador» y «-1 sale del estado …»: el game manda `GA;950` antes del `GM` de los luchadores (`fixtures/golden/fight/pvm.jsonl:9-14`), `fighterName` cae al id (`selectors/fightNames.ts:67`) y `fightLog` escribe la línea (`selectors/fightLog.ts:148-152`). El Flash no las enseña: su secuencia busca el sprite (`GameActionsEx.as:389-400`) y en la captura no hay ninguna | error | P2 | E5 |
| Cuenta atrás de colocación y aviso «Colócate en una casilla azul» | diseño | | |
| Abandonar con la bandera en la propia barra | diseño | | |

Diseño: maqueta v10 `18-combate-colocacion`.

#### fight-turn
Resumen: 8 diferencias (3 diseño, 5 hueco). Estado distinto (un Piou, el hechizo sin lanzar), así que no se comparan PV, PA ni PM.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Reto del combate arriba a la izquierda con su bonus («+36 % XP, +36 % botín») durante toda la pelea. Nosotros lo enseñamos solo en la colocación (`ActiveFightHud.tsx:115`): tras ella no se ve el reto ni si se cumple o falla, aunque `GdOK`/`GdKO` se guardan (`fight/reducer.ts:357-375`) | hueco | P2 | H70 |
| Botones de opciones de pelea junto a la línea de turnos | hueco | P1 | H20 |
| Esquiva de PA y de PM del luchador señalado: llegan en `GM` (`actor.ts:305`) y el tooltip corta a 5 resistencias (`fighterData.ts:117-120`) | hueco | P2 | H71 |
| Botón «Etats» del luchador (sprint 50: conmutador «Estados» en la ficha del luchador) | resuelto | P2 | H42 |
| Barra de hechizos con iniciales | resuelto (sprint 51) | P2 | H32 |
| Ficha del luchador fija abajo a la derecha: nosotros, `FighterTooltip` al pasar el ratón con los mismos datos salvo la esquiva | diseño | | |
| Línea de turnos abajo a la derecha: nosotros, arriba a la derecha con retratos | diseño | | |
| Aviso «¡Te toca!», cuenta atrás, botón de arma y bandera de abandonar | diseño | | |

Diseño: maqueta v10 `18-combate-turno`.

#### fight-result
Resumen: 5 diferencias (2 diseño, 1 hueco, 1 error, 1 extra). Estado distinto: el Flash es una victoria y la captura en vivo una derrota (T2), así que no se comparan XP, kamas ni botín; la estructura sí coincide (ganadores y perdedores, nivel, XP con barra, kamas, botín, duración, bonus de estrellas, minimizar y cerrar).
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Columnas propias «Guilde» y «Monture»: nosotros las ponemos bajo la XP («Gremio +120») | diseño | | |
| «Nombre de tours» en el título: `GE` no lo trae (`packets/fight.ts:243-262`), lo cuenta el cliente y no es útil para jugar | diseño | | |
| «Bonus de challenges» con el reto cumplido; nosotros no enseñamos los retos tras la colocación | hueco | P2 | H70 |
| El chat dice «Has perdido <b>1000</b> puntos de energía.» con las etiquetas a la vista: `resolveInfo` sustituye `%n` sin quitar el HTML del lang (`chat/inline.ts:130-137`); 60 de los 579 textos `INFOS_`/`ERROR_`/`PVP_`/`GUILD_` de `lang-es` llevan etiquetas | error | P2 | E3 |
| «Repetir combate» y frase de derrota con energía perdida y vuelta al punto de guardado | extra | | |

Diseño: maqueta v10 `18-combate-victoria` y `18-combate-derrota`.

#### conquest
Resumen: 4 diferencias (2 noAplica, 2 hueco). Sin captura nuestra ni ventana: `Conquest` es `noAplica` en `panels-map.json` y todos los paquetes `C*` están excluidos en `exclusions.json` (firmados el 28-oct-2026). Se compara la captura del Flash con el código.
| Diferencia | Clase | Gravedad | Hueco |
|---|---|---|---|
| Ventana «Conquête et Traque»: pestañas Regiones y Defender, «Balance» (sale «NaN%» en el Flash) y modificadores en zonas alineadas | noAplica | | |
| Grado, puntos de honor y de deshonor: llegan en `As` (`packets/stats.ts:29,81-86`) y solo enseñamos el nombre de la alineación (`CharacteristicsPanel.tsx:383-388`) | hueco | P2 | H72 |
| Activar o desactivar el modo JcJ (`GP+`, `GP-`, `GP*`, `Game.as:83-90`; diferido en `exclusions.json`) | hueco | P2 | H51 |
| «Recherche de traque» y «Démarrer une recherche» (`GhA`, `Game.as:681-683`) | noAplica | | |

noAplica: el game no enseña prismas (`GameClient.java:7366`) y D §3.20 no cuenta la conquista; la búsqueda de traque manda `Gh`, y `parseGamePacket` no tiene caso `h` (`GameClient.java:6391-6487`).

## Protocolo

> Histórico del sprint 32. Estado vigente (`protocol.md` regenerado en la T5 del sprint 53): 309 ok, 48 sinGolden,
> 0 falta, 76 excluido y 0 desconocido sobre 433 filas; `exclusions.json` con 77 entradas citadas.

Cada fila `falta` o `desconocido` de `protocol.md` tiene gravedad o exclusión propuesta. Las exclusiones nuevas están en
`exclusions.json` con su motivo y `signedBy: null` (las firma el usuario en T7; respuesta a la pregunta 3 del sprint).

**Desconocido (13, P0):** `eL`, `ZS`, `al`, `YRC`, `GDD`, `EW` (H01 a H07) y `Gc`, `Gt`, `Oa`, `GDO`, `eUK` (H08 a H14), y `OC|`, `Gf` (H54, H55: añadidos por T4.3 tras la prueba de resistencia de T6).

**Falta (68):**

| Prefijo y sentido | Gravedad | Hueco |
|---|---|---|
| `HS` S→C y C→S | P1 | H15 |
| `dCK` S→C (fila nueva), `dV` C→S | P1 | H16 |
| `TC` S→C (fila nueva), `TV` C→S | P1 | H17 |
| `SF` S→C y C→S | P1 | H04 |
| `fL` S→C y C→S, `fD` S→C y C→S | P1 | H18 |
| `GA903` C→S | P1 | H19 |
| `fN`, `fP`, `fH`, `fS` C→S, `Go` S→C | P1 | H20 |
| `EP`, `EQ` C→S, `Eq` S→C y C→S | P1 | H21 |
| `AG` C→S | P1 | H12 |
| `eU` C→S | P1 | H24 |
| `BS` C→S, `cS` S→C | resuelto (sprint 51) | H34 |
| `BW`, `BYA`, `BYI`, `BaM` C→S, `BWK` S→C | P2 | H30 |
| `gA`, `gU` S→C, `gF`, `gT`, `gf`, `gh`, `hG` C→S | P2 | H37 |
| `Of`, `Os`, `Ox`, `Ol` C→S, `OCK` S→C | P2 | H38 |
| `EJ` S→C y C→S, `Ej` S→C, `EW` C→S | P2 | H39 |
| `Ew` S→C, `Ro` C→S | P2 | H40 |
| `Gd` C→S, `Gf` S→C y C→S | P2 | H43 |
| `Apc`, `Apk` C→S | P2 | H47 |
| `FJ` C→S | resuelto (sprint 47) | H50 |
| `GA507`, `GA618`, `GA619`, `GA906`, `GA909`, `GP`, `GF`, `AR`, `eD` C→S; `GDE`, `AC`, `OrM`, `eUE` S→C | P2 | H51 |

**Exclusiones propuestas (64 nuevas, 71 en total):**

- Conquista y prismas (23): `CA`, `CB`, `CD`, `CF`, `CI`, `CIJ`, `CIV`, `CP`, `CS`, `CW`, `Cb`, `Cp`, `aM`, `am`, `Wp`, `Ww`,
  `GA512`, `GA912`. El game no enseña prismas (`showPrismes` comentado en la entrada al mapa). `al` y `ZS` no se excluyen
  porque llegan en cada conexión.
- Panel `w*` heredado de 1.34 y sus respuestas (13): `w`, `wC`, `wG`, `wL`, `wa`, `wc`, `wg`, `wl`, `wmm`, `wn`, `bOC`,
  `bV`, `bn`. El loader no manda `w*` (salvo `wc` de la ruleta, que Demonis no abre).
- `X*` (17): bestiario antiguo, títulos `Xt`/`XT`, mercaderes `XM` y nombre `XS`; el loader no envía ningún `X*`.
- Sueltas (11): `ZC` (sin llamadas), `ÑJ` (solo tras un comando de MJ), `Ab` y `Ak` S→C (llamada comentada), `Ak` C→S
  (sin manejador), `Aps`, `Om`, `Ou`, `OS` y `GA034` (el loader no los manda), `AEc` y `AEi` (respuestas de ventanas que
  solo abre `AE*` S→C, que el Java no manda).

**Filas de una letra** (`h`, `K`, `M`, `w`, `I`): revisadas en `protocol.md`. `w` queda excluida; `h`, `K` y `M` están
`ok` por coincidencia laxa, pero los prefijos reales que manda el Java tienen parser (`hP`, `hL+`, `KCK`, `info.server` para `M`), así
que no esconden huecos; `I` sigue excluida por P §6.

**Candidatos del Java sin fila** (lista de T1): solo `YRC`, `dCK` y `TC` llegan en juego normal y ahora tienen fila. Los
demás son de MJ (`BAI`, `XM`), heroicos (`GO`), del intercambio entre servidores o subpaquetes de otros ya cubiertos
(`EF`, `EI`, `ErK`, `CK0`/`CK1`); no cambian la gravedad de nada.

**`pnpm parity` tras T4** seguirá en 1 por los 68 `falta` P1 y P2: sin implementarlos, solo los deja en verde que el
usuario acepte en T7 cuáles se excluyen como diferidos (pregunta 5 del sprint).

## Capturas del Flash que faltan (para el usuario)

Desde el sprint 53 hay captura del Flash de todas las pantallas de `pairs.json` salvo `queue` (solo sale con jugadores
esperando) y las ocho de «Pantallas sin captura en el sprint 53», cada una con su motivo. Ninguna esconde un hueco: sus
funciones están comparadas con el AS2 y el Java en la auditoría estática del sprint 53 y probadas contra el Docker
(teleférico, boda y minijuego en el sprint 52; trueque con PNJ y certificado en el 53).

## Plan de T4

> Histórico: las tres subtareas se hicieron en el sprint 32 (P0 H01 a H14, H54 y H55 resueltos).

Hay 11 P0, más de los 10 del paso 4. Con el usuario ausente se clasifica todo igualmente y se reparten así; el
orquestador lanza las dos subtareas (son independientes y tocan ficheros distintos salvo `registry.ts`, que se fusiona
conservando ambas partes) y el sprint queda `PARCIAL` por la escalada. Las dos parten de goldens que ya existen (las
líneas `unknown` vienen de `fixtures/golden/**` y `fixtures/scenarios/**`), así que no hace falta capturar nada.

### T4.1: paquetes de entrada al juego y al mapa (SONNET, parsers y reducers con spec cerrada)

- **Huecos:** H01, H02, H03, H05, H06, H07 (`eL`, `ZS`, `al`, `YRC`, `GDD`, `EW`).
- **Ficheros:** `packages/protocol/src/packets/{actor,demonis,map,job}.ts` (o los que ya agrupan esas familias),
  `packages/protocol/src/registry.ts`, `packages/protocol/test/packets/*.test.ts`; `packages/game-core/src/reducers/`
  solo para guardar lo mínimo: gestos conocidos (`eL`, máscara de bits), alineación (`ZS`), escudo rúnico (`YRC`, modo y
  activo), capacidades del mapa (`GDD`, entero) y artesanos públicos por actor (`EW`). `al` se parsea y se ignora con un
  kind propio (va con la conquista excluida). Cita `archivo:línea` del Java en cada parser (regla 4).
- **Test que fallará primero:** `world entry packets are never unknown` en `packages/protocol/test/golden/worldEntry.test.ts`:
  recorre las líneas `in` de `fixtures/golden/**` que empiezan por esos seis prefijos y espera un `kind` distinto de
  `unknown`. Hoy falla con las 4 líneas de `eL`, 4 de `ZS`, 4 de `al`, 23 de `YRC`, 35 de `GDD` y 76 de `EW`. Más un
  test de parser por prefijo con una línea real.
- **Check:** `pnpm parity` sin esos seis en `desconocido`; `pnpm check` en verde.

### T4.2: paquetes del mundo en pelea y con objetos (SONNET, parsers y reducers con spec cerrada)

- **Huecos:** H08, H09, H10, H13, H14 (`Gc`, `Gt`, `Oa`, `GDO`, `eUK`).
- **Ficheros:** `packages/protocol/src/packets/{fight,item,map,actor}.ts`, `registry.ts`, sus tests;
  `packages/game-core/src/reducers/` para guardar las peleas del mapa (`Gc+`/`Gc-` con sus equipos de `Gt`), los
  accesorios del actor (`Oa`, mismo formato que el campo de accesorios del `GM`), los objetos del suelo por celda
  (`GDO+`/`GDO-`) y el último gesto del actor (`eUK`). El dibujo en el mundo es H19, H25, H26 y H27 (backlog), no T4.
- **Test que fallará primero:** `map extras are never unknown` (mismo fichero de golden que T4.1, otra prueba) y
  `Oa replaces actor accessories` en `packages/game-core/test/reducers/`. Hoy fallan con la línea `Oa38|,,,,` y las de
  `Gc+38;4|…`, `Gt38|+38;Dcuno;9`, `GDO+299;289;0` y `eUK38|1`.
- **Check:** `pnpm parity` con 0 `desconocido`; `pnpm check` en verde.

### T4.3: `OC|` y `Gf` de la prueba de resistencia (SONNET)

- **Huecos:** H54, H55. Test: `OC| and Gf are never unknown` (`packages/protocol/test/golden/updateAndMark.test.ts`).
  Informe: `sprints/reports/sprint-32-t4c.md`.

Después de T4.1 y T4.2, T4 copia los P1 y P2 de la tabla «Huecos» a `docs/backlog.md` (sección «Sprint 32: huecos de
paridad»), cada uno con su número y gravedad.
