# Revisión de paridad por pantalla y decisión de huecos (sprint 32, T3)

> Nota (sprint 43): la revisión habla del cliente de escritorio (Electron), retirado en el sprint 43; el cliente actual es el web (`apps/web`).

Fecha: 28-oct-2026. Ejecutor: `s32_t3` (Opus). Documento escrito a mano (no lo genera ningún script); lo
firma el usuario en T7 junto con `exclusions.json`.

Fuentes: `panels-map.json` y `panels.md` (T2), `protocol.md` (T1, regenerado tras esta revisión), el AS2 del loader
(`.pipeline-cache/loader_as`, quién carga cada clase con `loadUIComponent` y qué paquetes manda con `send(`), el Java de
`Demonis/02-game/src`, las capturas de `Demonis/docs/screenshots/*.png`, las capturas aprobadas del modo réplica
(`apps/desktop/e2e/visual/*-snapshots`, `packages/ui/visual/__screenshots__`), las desviaciones de los informes de los
sprints 15 a 31 y `docs/backlog.md`.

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

Los 11 P0 son los 11 paquetes S→C que hoy acaban en `unknown`. Ninguno impide jugar por sí solo, pero seis llegan en
cada entrada al juego o al mapa (`eL`, `ZS`, `al`, `YRC`, `GDD`, `EW`) y el resto en situaciones corrientes con 8 héroes
(peleas en el mapa, equipar, objetos en el suelo, sentarse): con ellos `pnpm soak -- --heroes 8 --minutes 30` no puede
dar «0 unknown» ni `pnpm parity` salir en 0. Por eso cuentan como P0. La parte visible de esas funciones (espadas en el
mapa, objetos en el suelo, gestos) es P1 y va aparte.

## Resumen

| Qué | Antes (T1, T2) | Tras T3 |
|---|---|---|
| Clases del Flash | 57 parcial, 128 falta | 84 hecho, 19 parcial, 38 falta, 44 noAplica (185, ninguna sin revisar) |
| Protocolo | 131 falta, 10 desconocido, 6 excluido, 1 prefijo sin fila (`YRC`) | 68 falta, 11 desconocido, 71 excluido (64 propuestas nuevas, `signedBy: null`); filas nuevas `YRC`, `dCK` y `TC` |
| Huecos | - | 13 P0, 15 P1 y 27 P2 (tabla «Huecos») |

Hay 11 P0, uno más del límite del paso 4 de T3: el sprint queda `PARCIAL` por esta tarea y la sección «Plan de T4» los
reparte en dos subtareas de un agente cada una (ninguno necesita más de un día).

## Revisión por pantalla

Columnas de comprobación: **Estados** lista los que tienen captura o test de componente (V vacío, C cargando, E error,
N normal, D deshabilitado; `-` cuando el estado no existe en esa pantalla). **Teclado**: `Esc` cierra la ventana superior
(`useHudEscape`), `Enter` confirma los `Dialog` salvo los de peligro, y los atajos del registro del sprint 30. **Tooltips**:
`Tooltip` del sistema de diseño. **Español**: textos por `t()` con `es.json` completo (`check-i18n` en `pnpm check`) y
datos del lang `es` completado con el francés hasta la T8 de este sprint. **Héroe**: el host lee la sesión activa
(`useActiveSession`) y repinta al cambiar de héroe. Las capturas citadas son las de `fixtures/visual/parity/pairs.json`.

| Pantalla nuestra | Clases del Flash | Estado | Ref. Flash | Estados | Teclado | Tooltips | Español | Héroe | Huecos |
|---|---|---|---|---|---|---|---|---|---|
| `screens/LoginScreen` | Login, LoginNewsItem | hecho | `flash/login.png` | N C E | sí | - | sí | - (antes de héroes) | H35 |
| `screens/NicknameScreen` | ChooseNickName | hecho | `flash/nickname.png` | N E (test) | sí | - | sí | - | H52 |
| `screens/ServerSelectScreen` | ChooseServer, ServerList, ServerInformations, ChooseServerListItem | hecho | `flash/servers.png` | N C E D | sí | sí | sí | - | H35 |
| `screens/QueueScreen`, `LoadingScreen` | WaitingQueue, Waiting, WaitingMessage | hecho | pendiente | N | - | - | sí | - | H52 |
| `screens/CharacterSelectScreen`, `DeleteDialog` | ChooseCharacter, AskSecretAnswer | hecho | `flash/characters.png` | V N E | sí | sí | sí | - | H12 |
| `screens/CharacterCreateScreen` | CreateCharacter, HistoryViewerOnCreate | parcial | `classes-modernes.png` | N E | sí | sí | sí | - | H44 |
| `hud/Banner`, `hud/MapInfo` | Banner, BannerGauge, BannerCircleXtra, MapInfos, MovableContainerBar | hecho | `flash/hud.png` | V N D | sí | sí | sí | sí | H31, H32, H41 |
| `hud/Chat` | ChatReplacementPanelsManager, AskPrivateChat, Smileys | hecho | `flash/chat.png` | V N | sí | sí | sí | sí | H33, H34 |
| `components/Dialog`, `NumberInput` | AskYesNo, AskOk, AskOkWait, AskCancel, AskYesNoIgnore, PopupQuantity* | hecho (AskYesNoIgnore parcial) | `flash/dialogs.png` | N C D | sí | - | sí | sí | H36 |
| `panels/characteristics` | StatsJob | hecho | `flash/characteristics.png` | N | sí | sí | sí | sí | H47 |
| `panels/jobs` | StatsJob | hecho | `flash/jobs.png` | V N | sí | sí | sí | sí | H39 |
| `panels/spells` | Spells, SpellInfos, SpellsItem | hecho | `flash/spells.png` | V C N D | sí | sí | sí | sí | H04 |
| `panels/inventory`, `panels/quick-sets` | Inventory, InventorySearch, Container*, CustomSet, CustomSetEdit | hecho | `flash/inventory.png`, `flash/quick-sets.png` | V N D | sí | sí | sí | sí | H38 |
| `panels/dialog` | NpcDialog | parcial | `flash/dialog.png` | N | sí | - | sí | sí | H45 |
| `panels/shop` | NpcShop | hecho | `flash/shop.png` | N E D | sí | sí | sí | sí | - |
| `panels/trade` | Exchange | hecho | `flash/trade.png` | V N D | sí | sí | sí | sí | H36 |
| `panels/storage` | Storage | hecho | `flash/storage.png` | V N | sí | sí | sí | sí | - |
| `panels/friends` | Friends, FriendsConnectedItem, FriendsDisconnectedItem | hecho | `flash/friends.png` | V N E | sí | sí | sí | sí | H50 |
| `panels/guild` | Guild, GuildMemberInfos, PopupText | parcial | `flash/guild.png` | V N | sí | sí | sí | sí | H11, H37 |
| `panels/party` | Party, PartyItem | hecho | `flash/party.png` | N | sí | sí | sí | sí | - |
| `panels/craft` | Craft, Decraft | hecho (Decraft parcial) | `flash/craft.png` | V N E | sí | sí | sí | sí | H48 |
| `panels/house` | HouseIndoor, HouseSale, KeyCode | hecho | `flash/house.png` | N E | sí | sí | sí | sí | H49 |
| `panels/mount`, `panels/park` | Mount, MountViewer, MountStorage, MountParkSale | hecho | `flash/mount.png`, `flash/park.png` | V N E | sí | sí | sí | sí | H40 |
| `panels/zaap` | Waypoints, Subway | hecho | `flash/zaap.png` | N D | sí | sí | sí | sí | - |
| `panels/worldMap` | MapExplorer | hecho | `flash/world-map.png` | N | sí | sí | sí | sí | H51 |
| `panels/hdv` | BigStoreBuy, BigStoreSearch, BigStoreSell, bigstore.* | hecho | `hdv-moderne.png` | V C N E D | sí | sí | sí | sí | H53 |
| `panels/fm` | ForgemagusCraft | hecho | `forgemagie-moderne.png` | V N E D | sí | sí | sí | sí | - |
| `panels/encyclopedia` | KnownledgeBase, ItemViewer, ItemUtility | hecho (ItemViewer e ItemUtility parcial) | `encyclopedie.png` | V C N | sí | sí | sí | global | H48 |
| `panels/quests` | Quests, quests.* | hecho | `flash/quests.png` | V N | sí | sí | sí | sí | - |
| `panels/options` | Options, Shortcuts, AskCustomShortcut | hecho | `flash/options.png` | N E | sí | sí | sí | global | H46 |
| `fight/PlacementBar` | ChallengeMenu, FightChallenge | hecho (sprint 50: ficha del reto y «Ver el objetivo») | `flash/fight-placement.png` | N D | sí | sí | sí | sí | H43 |
| `fight/FightHud`, `TurnTimeline`, `FighterTooltip`, `FighterInfoWindow` | Timeline, Buff, BuffInfos, CenterText, PlayerInfos | hecho (sprint 50) | `flash/fight-turn.png` | N D | sí | sí | sí | sí | H42 |
| `fight/FightResultWindow`, `FightResultCompact` | GameResult, GameResultLight, gameresult.* | hecho | `flash/fight-result.png` | N | sí | sí | sí | sí | - |
| Logros, Doble clase, Prestigio, Gladiatrool, Héroes | (Demonis, sin clase AS2) | hecho | `succes.png`, `classes-secondaires.png`, `mode-heros.png` | V N E D | sí | sí | sí | sí | H53 |

Comparación con las 8 referencias del Flash (pares en `fixtures/visual/parity/*.jpg`, Flash a la izquierda): misma
estructura, mismos bloques y mismo orden en HDV, forjamagia, enciclopedia, logros, clase secundaria, panel Héroes,
creación y Frigost. Diferencias vistas, todas P2: el HDV no tiene el botón «Cerrar» del pie (solo el aspa) y los
iconos de categoría de los logros son otros (backlog del sprint 27). La barra rápida enseña letras en vez de iconos
(H32), visible en todos los pares.

Clases `noAplica` (44): el motivo de cada una está en `panels-map.json`. Grupos: Temporis y su juego de cartas (13),
pagos, alta y encuestas de Ankama (7), moderación (6, el servidor ignora `BR`), ventanas que el loader no carga
(CenterInfo, ItemFound, ServersManagerRetry, TitleDisplayer), ventanas que solo abre `AE*` S→C, que el Java no manda
(EditPlayer, MakeMimibiote), ayudas del `TipsManager` sin paquete (Tips, FloatingTips, Indicator), migración y elección
automática de servidor de Ankama (AutomaticServer, JoinFriend, CharactersMigration*), alerta del XML de Ankama,
aviso de enlace externo, lupa del Flash, `GameOver` (solo con `HEROIC`) y `Conquest` (exclusión propuesta).

## Huecos

Una fila por hueco. «Destino»: subtarea de T4 para los P0; `backlog` para P1 y P2 (T4 los copia a `docs/backlog.md`
con su gravedad, paso de T4).

| # | Pantalla o paquete | Hueco | Gravedad | Destino |
|---|---|---|---|---|
| H01 | `eL` S→C (entrada al juego) | Lista de gestos conocidos sin parser: `unknown` en cada conexión | P0 | T4.1 |
| H02 | `ZS` S→C (entrada al juego) | Alineación sin parser (`GAME_SEND_ALIGNEMENT`, Player.java:2445) | P0 | T4.1 |
| H03 | `al` S→C (entrada al juego) | Estado de alineación de las subáreas sin parser (Player.java:2449); se guarda o se ignora con kind propio | P0 | T4.1 |
| H05 | `YRC` S→C (entrada al juego) | Escudo rúnico `YRC1\|<modo>\|<activo>` sin parser (Player.java:2419; backlog:267) | P0 | T4.1 |
| H06 | `GDD` S→C (cada mapa) | Capacidades del mapa sin parser (GameClient.java:7354 en la 1.8.102; la 1.14.8 ya no lo envía) | P0 | T4.1 |
| H07 | `EW` S→C (cada mapa) | Artesanos públicos del mapa `EW+<id>\|` / `EW-<id>` sin parser (`refreshCraftSecure`, GameClient.java:5939-5951) | P0 | T4.1 |
| H08 | `Gc` S→C | Espadas de pelea en el mapa (`Gc+` / `Gc-`, Fight.java:203) sin parser | P0 | T4.2 |
| H09 | `Gt` S→C | Miembros de los equipos de esas espadas (`Gt<equipo>\|+<id>;<nombre>;<nivel>`) sin parser | P0 | T4.2 |
| H10 | `Oa` S→C | Accesorios de un actor tras equipar (`Oa<id>\|<accesorios>`) sin parser: el aspecto de los demás no cambia | P0 | T4.2 |
| H13 | `GDO` S→C | Objetos en el suelo y del cercado (`GDO+<celda>;<objeto>;<n>`) sin parser | P0 | T4.2 |
| H14 | `eUK` S→C | Gesto de un actor (sentarse, saludar; `eUK<id>\|<gesto>`) sin parser | P0 | T4.2 |
| H54 | `OC\|` S→C | Actualización de un objeto del inventario (`OC\|<objeto>`, `SocketManager.java:113-118`) sin parser; lo halló la prueba de resistencia de T6 (8 `unknown`) | P0 | T4.3 |
| H55 | `Gf` S→C | Casilla marcada en la pelea (`Gf<id>\|<celda>`, `SocketManager.java:1904-1921`) sin parser; lo halló la prueba de resistencia de T6 (3 `unknown`) | P0 | T4.3 |
| H56 | servers, characters | El Flash enseña el apodo de la cuenta (`Ad<apodo>`, `01-login/.../login/packet/AccountQueue.java:131`; `Basics.dofusPseudo` en `ChooseServer.as:76` y en la pestaña de `ChooseCharacter`). Nosotros lo parseamos (`packages/protocol/src/packets/account.ts:80`) y lo guardamos (`packages/game-core/src/reducers/account.ts:163-166`, `AccountState.nickname`), pero `ServerSelectScreen.tsx:168` enseña el nombre de cuenta tecleado y `CharacterSelectScreen.tsx` ninguno | P2 | backlog |
| H57 | chat, hud | Bocadillo con el texto sobre el personaje que habla en el canal del mapa (`dofus/aks/Chat.as:354-384`, `api.gfx.addSpriteBubble`, también el de «pensar»). `cMK` trae el id del emisor (`packages/protocol/src/packets/chat.ts:11,81`), y el mundo ya sabe dibujar bocadillos (`packages/world/src/WorldView.ts:299`, `fight/Bubbles.ts`), pero solo se generan para fallos críticos (`packages/game-core/src/selectors/fightFx.ts:149`). La maqueta v13 tiene la opción «Bocadillos sobre los personajes» activada | P2 | RESUELTO (10-nov-2026, sprint 51) |
| H58 | craft | El Flash de Demonis abre por defecto la fabricación por recetas con ingredientes de bolsa y banco, cantidad y firma (`YCF\|S` pide el estado, `YCF\|C\|<sesión>\|<seq>\|<plantilla>\|<n>\|<firma>` fabrica, `YCF\|X\|<sesión>` cierra; S→C `YCF\|<json>`). Falta en `protocol.md` y en el cliente. Java: `Demonis/02-game/src/feature/craft/BankCraftRuntime.java:50-93`, `game/GameClient.java:393`. Solo activo con `craft-bank/enabled`; el craft clásico sigue funcionando | P2 | backlog |
| H59 | shop | El Flash enseña la ficha del artículo de la tienda (peso, categoría, descripción, Efectos, Condiciones). El servidor manda los efectos en `EL` (`NpcTemplate.java:273-279`; parser `packages/protocol/src/packets/exchange.ts:329-345`), pero `packages/ui/src/panels/shop/NpcShop.tsx` no los enseña | P2 | backlog |
| H60 | trade | Trueque con PNJ (`ER2\|<id>`): acción 2 del lang `npc` deshabilitada. `npcTrade` está en `packages/game-core/src/selectors/npcActions.ts:21-28, 48` sin intención en `AVAILABLE_INTENTS` (`intents/index.ts:589`). Servidor: `GameClient.java:5815` (`PlayerExchange.NpcExchange`) | P1 | backlog |
| H61 | guild | Mejoras del gremio («Personnalisation»): puntos, características del recaudador (`gB` con `w`, `p`, `x`, `c`) y hechizos (`gb`), lista por `gIB`. Parser y reducer existen (`packages/protocol/src/packets/guild.ts:141`, `packages/game-core/src/reducers/guild.ts:204`), pero no hay intención ni pestaña. AS2: `GuildBoostsViewer.as:104-150`; Java `GameClient.java:7627` | P2 | backlog |
| H62 | party | «Que el grupo me siga» y «Que el grupo le siga» (`PG+<id>`/`PG-<id>`, `PartyItem.as:191-220`, `GameClient.java:9623-9665`): la intención `allFollow` existe (`packages/game-core/src/intents/party.ts:153`) y nadie la usa | P2 | backlog |
| H63 | world-map | Iconos del mapa del mundo del lang `hints` (zaaps, talleres, bancos, etc.) con filtros por categoría y plano de mazmorra (`MapExplorer.as:576`). Sin paquete: sale del lang y es útil para orientarse. `packages/ui/src/panels/worldMap/WorldMapWindow.tsx` y `draw.ts` no lo dibujan | P2 | backlog |
| H64 | mount | El Flash abre el inventario de la montura con `ER15` (`Mount.as:118-119`; el Java responde `ECK15`, `EL` de la montura y `Ew` de pods, `GameClient.java:5668-5678`). El cliente no tiene intención que mande `ER15` (`intents/exchange.ts`) y guarda `EL` de tipo 15 sin interpretar (`reducers/exchange.ts:121`). H40 solo cubría los pods (`Ew`) | P1 | backlog |
| H65 | mount | Castrar solo aparece con la montura fecundable (`MountPanel.tsx:325`); el Flash lo ofrece siempre (`Mount.as:125`) y el Java castra cualquier montura (`GameClient.java:9946-9953`) | P2 | backlog |
| H66 | mount | «Salvaje», reproducciones (x/20) y horas desde la fecundación llegan en `Rd`/`Re` (`packets/mount.ts:38-52`) y están en `selectMountView` (`selectors/mount.ts:71,197-199`), pero la ventana no los pinta | P2 | backlog |
| H67 | mount-certificate | El Flash enseña la montura de un certificado con `Rd<id>\|<tiempo>` (`GameClient.java:9773-9775,9861-9868`). `describeMountIntent` rechaza ids que no sean la equipada, el establo o el cercado (`intents/mount.ts:139-145`) y no hay vista desde el inventario; en el cercado el certificado sale sin nivel ni sexo (backlog del sprint 24) | P2 | backlog |
| H68 | park-mount | Las capacidades de la montura elegida en el cercado no se ven: el Flash las tiene en su pestaña y la maqueta v15 `24-establo-cercado` en el detalle; `ParkWindow.tsx:314-333` solo pone nombre, raza, sexo, nivel y fecundable (la montura entera ya está en el estado) | P2 | backlog |
| H69 | gladiatrool | El Flash dice si Karnage está desbloqueado y si el recorrido Valeroso está cerrado; `karnage` y `bouftea` llegan en `YGS` (`GladiaProtocol.java:29,37`; `packets/demonis/gladiatrool.ts:346,362`) y no se enseñan | P2 | backlog |
| H70 | fight-turn, fight-result | Los retos solo se ven en la colocación (`ActiveFightHud.tsx:115`, `PlacementBar.tsx:112-152`): en el turno no hay icono ni bonus, y ni el resultado ni el chat dicen si se cumplieron (`GdOK`/`GdKO` se guardan en `fight/reducer.ts:357-375`). El Flash los tiene arriba a la izquierda y en «Bonus de challenges» | P2 | backlog |
| H71 | fight-turn | La esquiva de PA y PM del luchador llega en `GM` (campos 22 y 23, `packets/actor.ts:305`), pero `fighterTooltipData` corta a 5 resistencias (`apps/desktop/src/renderer/fight/fighterData.ts:117-120`); el Flash las enseña en la ficha del luchador | P2 | backlog |
| H72 | conquest | Grado de alineación, puntos de honor y de deshonor llegan en `As` (`packets/stats.ts:29,81-86`) y solo se ve el nombre de la alineación (`CharacteristicsPanel.tsx:383-388`); el Flash los enseña en «Conquête et Traque» | P2 | backlog |
| H15 | MainMenu, AskMainMenu, `HS` | Sin menú de juego para desconectar, cambiar de personaje (`HS`, D §3.20 «Necesario») o salir; solo cerrando la ventana | P1 | backlog |
| H16 | DocumentBook, DocumentParchment, DocumentRoadSign, `dCK`, `dV` | Carteles, libros y pistas de caza (`InteractiveObject.java:240-305`) no se abren | P1 | backlog |
| H17 | Tutorial, AskGameBegin, `TC`, `TV` | El minijuego del PNJ de pago (respuesta 1273, acción 36) deja al personaje en `IN_TUTORIAL` y ausente hasta reconectar, porque nadie contesta `TV` | P1 | backlog |
| H04 | SpellForget, `SF` | Olvidar un hechizo en el Dopeul (`Dopeul.java:97`): sin ventana; el personaje queda en `FORGETTING_SPELL` hasta reconectar | P1 | backlog |
| H18 | FightsInfos, `fL`, `fD` | Lista de peleas del mapa y espectar | P1 | backlog |
| H19 | `GA903`, espadas en el mapa | Unirse a la pelea de otro jugador pulsando sus espadas (dibujar `Gc`/`Gt` y mandar `GA903`) | P1 | backlog |
| H20 | FightOptionButtons, `fN`, `fP`, `fH`, `fS`, `Go` | Bloquear la pelea, solo grupo, pedir ayuda y espectadores | P1 | backlog |
| H21 | PlayerShop, PlayerShopModifier, `EP`, `EQ`, `Eq` | Comprar a un mercante, preparar la tienda y el modo mercante (`EL` de tipo 4 y 6 sin interpretar) | P1 | backlog |
| H22 | TaxCollectorStorage | Recoger el botín de un recaudador (`ECK8`, `EL` sin interpretar) | P1 | backlog |
| H23 | SecureCraft | Taller del artesano público con un cliente | P1 | backlog |
| H11 | CreateGuild, PopupHexa | Crear gremio y su emblema: el estado ya reduce `guild.createOpen`, pero no hay ventana | P1 | backlog |
| H12 | Gifts, `Ag`, `AG` | Regalos de cuenta en la elección de personaje (`GameClient.java:2049`) | P1 | backlog |
| H24 | Gestos, `eU`, sentarse | Usar gestos (sentarse duplica la regeneración); el menú de actor los tiene deshabilitados desde el sprint 16 | P1 | backlog |
| H25 | `GDO` en el mundo | Dibujar los objetos del suelo y los del cercado (tras H13) | P1 | backlog |
| H26 | `Oa` en el mundo | Repintar el actor con los accesorios nuevos (tras H10) | P1 | backlog |
| H27 | `eUK` en el mundo | Animación del gesto del actor (tras H14) | P2 | RESUELTO (10-nov-2026, sprint 51) |
| H28 | `EW` en el mundo | Icono de artesano público sobre el actor (tras H07) | P2 | backlog |
| H29 | Cinematic, `GA;2` | Cinemáticas (molino del pueblo brigandino) | P2 | backlog |
| H30 | Debug, ItemSummoner, ItemSelector, MonsterAndLookSelector, `BaM`, `BW`, `BWK`, `BYA`, `BYI` | Consola y herramientas de MJ, `whois`, ausente e invisible (el canal `@` del chat cubre parte) | P2 | backlog |
| H31 | MovableContainerBar | Barras de accesos móviles (`MOVABLEBAR*` sin registrar, sprint 30) | P2 | RESUELTO (10-nov-2026, sprint 51) |
| H32 | `hud/Banner` | Barra rápida con iniciales en vez de iconos de hechizo y objeto (backlog del sprint 21); sin botón de montura (solo tecla D) | P2 | RESUELTO (10-nov-2026, sprint 51) |
| H33 | `hud/Chat` | Minimizar y maximizar, historial de privados, autocompletar nombres (acciones sin consumidor del sprint 30) | P2 | RESUELTO (10-nov-2026, sprint 51) |
| H34 | Smileys, `BS`, `cS` | Caritas del chat sobre la cabeza del personaje | P2 | RESUELTO (10-nov-2026, sprint 51) |
| H35 | Login y servidores | Enlaces «Crear una cuenta» y «¿Has olvidado la contraseña?» sin web; doble clic en «Jugar» manda dos `AX` (backlog del sprint 15) | P2 | backlog |
| H36 | AskYesNoIgnore | Peticiones de intercambio, grupo, gremio y duelo sin «Ignorar a este jugador» | P2 | backlog |
| H37 | `panels/guild`, `gA`, `gU`, `gF`, `gT`, `gf`, `gh`, `hG`, GuildHouseRights | Casas y cercados del gremio, teletransporte a ellos, defensa y retirada de recaudadores, aviso de ataque, rango y % de XP del miembro | P2 | backlog |
| H38 | ChooseFeed, ChooseItemSkin, `Of`, `Os`, `Ox`, `Ol`, `OCK` | Objetos vivos: alimentar, apariencia, disociar, bloquear | P2 | backlog |
| H39 | CrafterList, CrafterCard, `EJ`, `Ej`, `EW` C→S | Libro de artesanos y activar el modo público desde el oficio | P2 | backlog |
| H40 | MountAncestorsViewer, `Ew`, `Ro` | Árbol genealógico, pods de la montura en el intercambio, quitar objetos del cercado | P2 | backlog |
| H41 | Ventana de subida de nivel | No existe (`combat.hideLevelPopup` sin consumidor, sprint 30); el chat avisa | P2 | backlog |
| H42 | `fight/*` | Línea de turnos sin centrar la cámara, sin conmutadores de estados, ilustración e información de sprites; detalle de efectos del luchador (PlayerInfos) | P2 | resuelto (sprint 50) |
| H43 | FightChallenge, `Gd`, `Gf` | Mostrar el objetivo de un reto y marcar una casilla al equipo | P2 | backlog |
| H44 | SpellViewerOnCreate | Hechizos de la clase en la creación de personaje | P2 | backlog |
| H45 | `panels/dialog` | Respuestas sin etiqueta (Fin, Oficio, Boda): el servidor no las manda | P2 | backlog |
| H46 | `panels/options` | Cuatro opciones ocultas sin consumidor (transparencia, animaciones de pelea, ventana de nivel, censura) | P2 | RESUELTO (10-nov-2026, sprint 51) |
| H47 | StatsJob, `Apc`, `Apk` | Reiniciar características desde la ficha | P2 | backlog |
| H48 | Decraft, ItemViewer, ItemUtility | Vista propia de rotura (skill 181) y ficha de objeto desde el clic derecho | P2 | backlog |
| H49 | `panels/house` | Etiqueta de dueño sobre la puerta sin montar (backlog del sprint 24) | P2 | backlog |
| H50 | `FJ`, StringCourse | Ir junto a la pareja; nombre del actor al pasar el ratón | P2 | RESUELTO (10-nov-2026, sprint 51) |
| H51 | Acciones menores del mundo | `GA507` (skill sin objeto), `GA618`/`GA619` (boda), `GA906` (agresión), `GA909` (atacar recaudador), `GP` (modo JcJ), `GF`, `GDE`, `AC` (cambio de clase), `AR`, `OrM` S→C, `eD`, `eUE`; capa de misiones del mapa del mundo vacía | P2 | backlog |
| H52 | Capturas propias | Sin captura en modo réplica de apodo, cola y carga | P2 | backlog |
| H53 | Comparación con el Flash | HDV sin botón «Cerrar» en el pie; iconos de categoría de logros distintos | P2 | backlog |

Recuento: P0 13 (H01 a H03, H05 a H10, H13, H14, H54, H55), P1 17 (H04, H11, H12, H15 a H26, H60, H64) y P2 42 (H27 a H53, H56 a H59, H61 a H63, H65 a H72). H56 a H72 salen de la comparación con el Flash del sprint 33. Ninguno necesita
más de un día salvo los P1 de mercantes (H21) y el taller seguro (H23), que son ventanas nuevas.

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

Desde el sprint 33 hay captura del Flash de todas las pantallas de `pairs.json` salvo `queue`, que solo sale con
jugadores esperando (pregunta 1 del sprint 33: se cierra sin ella). La revisión está en «Comparación con el Flash
(sprint 33)».

## Plan de T4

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
