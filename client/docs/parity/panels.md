# Paridad de pantallas con el Flash

Generado por `pnpm pipeline panels-map` desde `docs/parity/panels-map.json`; no se edita a mano
(las correcciones van en el JSON, que la etapa conserva al regenerar).

## Totales

| Estado | Clases |
|---|---|
| hecho | 140 |
| parcial | 0 |
| falta | 0 |
| noAplica | 45 |
| total | 185 |

## Clases

| Clase del Flash | Nuestro | Sprint | Estado | Captura | Nota |
|---|---|---|---|---|---|
| AskAlertServer | - | - | noAplica | - | Alerta del XML de configuración de Ankama en el login (`Login.as:580`); Demonis no la sirve. |
| AskCancel | components/Dialog | 15 | hecho | - | Diálogo genérico con «Cancelar» (`Kernel.as:344`): `Dialog` del sistema de diseño. |
| AskCustomShortcut | panels/options | 30 | hecho | - | Captura de tecla en la pestaña Atajos. |
| AskGameBegin | panels/gameBegin | 53 | hecho | fixtures/visual/parity/game-begin.jpg | Bienvenida tras crear personaje (`TB`, H75): cinemática 8, ventana con los `POPUP_GAME_BEGINNING_*` y música 129; sin las ilustraciones del Flash (diseño). |
| AskLinkWarning | - | - | noAplica | - | Aviso antes de abrir un enlace externo del banner (`Banner.as`); el cliente no abre enlaces externos desde el juego. |
| AskMainMenu | panels/options | 47 | hecho | fixtures/visual/parity/main-menu.jpg | «Cambiar de personaje» y «Desconectar» en el pie de Opciones (H15); «Salir de Dofus» no aplica en el navegador. |
| AskOk | components/Dialog | 15 | hecho | - | Avisos con «Aceptar» de cada ventana (errores de HDV, montura, intercambio). |
| AskOkWait | components/Dialog | 15 | hecho | - | Aviso modal de espera: `Dialog` sin botón y pantallas de carga. |
| AskPrivateChat | hud/Chat | 23 | hecho | - | Abrir privado por nombre: comando `/w` y menú de jugador. |
| AskReportMessage | - | - | noAplica | - | Reporte de mensaje a moderación: el servidor ignora `BR` (exclusión de P §6). |
| AskSecretAnswer | screens/DeleteDialog | 15 | hecho | - | Respuesta secreta al borrar personaje. |
| AskYesNo | components/Dialog | 15 | hecho | - | Confirmaciones (borrar, abandonar combate, castrar, expulsar). |
| AskYesNoIgnore | components/Dialog | 47 | hecho | - | Casilla «Ignorar a este jugador» en intercambio, grupo, gremio y taller (H36); los duelos no existen desde el sprint 40. |
| AskYesNoWithString | - | - | noAplica | - | Solo lo usa la administración de reportes (`NewModReportAdmin.as:490`). |
| AutomaticServer | - | - | noAplica | - | Elección automática de servidor de Ankama; Demonis tiene un solo game y la pantalla de servidores lo cubre. |
| Banner | hud/Banner | 51 | hecho | - | Iconos de objeto en la barra rápida y botón «Montura» tras «Gremio» (H32, decisión 51-4). |
| BigStoreBuy | panels/hdv | 25 | hecho | Demonis/docs/screenshots/hdv-moderne.png | Comparado con `hdv-moderne.png` (par en `fixtures/visual/parity/`). |
| BigStoreSearch | panels/hdv | 25 | hecho | - | Buscador y filtros del HDV moderno. |
| BigStoreSell | panels/hdv | 25 | hecho | - | Modo venta (`sprint25-hdv-sell`). |
| Buff | hud/BuffBar | 53 | hecho | fixtures/visual/parity/buff-bar.jpg | Barra de objetos de bonificación (posiciones 20 a 27 y 66 a 74), opción `display.buffBar` y atajo `toggleBuffs` (H76). En el 32 estaba mal emparejada con los estados de pelea. |
| BuffInfos | hud/BuffBar | 53 | hecho | fixtures/visual/parity/buff-infos.jpg | Ficha del objeto de bonificación al pulsar la barra (`Buff.as:114-127`, H76): abre `ItemSheetWindow`. |
| CardsCollection | - | - | noAplica | - | Juego de cartas de Temporis (`Ttg.as`); Demonis no lo tiene. |
| CardsRecycler | - | - | noAplica | - | Juego de cartas de Temporis (`Ttg.as`). |
| CardsUpgrader | - | - | noAplica | - | Juego de cartas de Temporis (`Ttg.as`). |
| CenterInfo | - | - | noAplica | - | El loader no la carga en ningún sitio. |
| CenterText | fight/FightHud | 52 | hecho | - | «¡Que empiece el combate!», «¡Te toca!» y los textos de los minijuegos (`hud/TutorialOverlay`); el nombre de zona centrado es diseño (fijo en `MapInfo`). |
| ChallengeMenu | fight/PlacementBar | 18 | hecho | - | Menú de colocación y retos (`Game.as:171`). |
| CharactersMigration | - | - | noAplica | - | Migración de personajes entre servidores de Ankama (`AM`); no existe en Demonis. |
| ChooseCharacter | screens/CharacterSelectScreen | 15 | hecho | - | Capturas `pregame-characters*`. |
| ChooseFeed | panels/inventory | 47 | hecho | fixtures/visual/parity/living-feed.jpg | Alimentar objeto vivo (`Of`, H38). Lista sin filtro por tipo: E11 resuelto (sprint 53). |
| ChooseItemSkin | panels/inventory | 47 | hecho | fixtures/visual/parity/living-skin.jpg | Apariencia del objeto vivo (`Os`, H38). Ofrece 1 a 20 sin mirar el nivel: E11 resuelto (sprint 53). |
| ChooseNickName | screens/NicknameScreen | 15 | hecho | - | Apodo de la cuenta; sin captura propia (P2). |
| ChooseReward | - | - | noAplica | - | Recompensas de Temporis (`aks/ChooseReward.as`). |
| ChooseServer | screens/ServerSelectScreen | 15 | hecho | - | Captura `pregame-servers`. |
| Cinematic | hud/CinematicOverlay | 52 | hecho | fixtures/visual/parity/game-begin-cinematic.jpg | `GA;2` con las cinemáticas 3 y 4 en MP4 (H29) y la 8 de la bienvenida (H75); confirmación al saltar igual que el Flash (`Cinematic.as:118-123`). Subtítulos cortados en la 8: E13 resuelto (sprint 53). |
| Conquest | - | - | noAplica | - | Conquista y prismas: exclusiones propuestas en `exclusions.json`. |
| Craft | panels/craft | 24 | hecho | fixtures/visual/parity/bank-craft.jpg | Taller clásico y fabricación con bolsa y banco (`YCF`, H58; par `bank-craft`). La lista de recetas no se filtra por casillas: E7 resuelto (sprint 53). |
| CrafterCard | panels/crafters | 48 | hecho | fixtures/visual/parity/crafter-card.jpg | Ficha del artesano con «Mensaje privado» y «Localizar» (H39); sin retrato ni casillas de solo lectura (diseño). |
| CrafterList | panels/crafters | 48 | hecho | fixtures/visual/parity/crafter-book.jpg | Libro de artesanos (`EJ`, `Ej`, `EJF`; skill 170), mismas columnas que el Flash. |
| CreateCharacter | screens/CharacterCreateScreen | 53 | hecho | fixtures/visual/parity/create-spells.jpg | Creación completa; hechizos de la clase en rejilla con ficha compacta (H77, cierra H44). |
| CreateGuild | panels/guild | 47 | hecho | fixtures/visual/parity/guild-create.jpg | `GuildCreateWindow`: nombre, fondo y símbolo con sus colores, `gC` y `gV` (H11). |
| Debug | panels/gmTools | 52 | hecho | fixtures/visual/parity/gm-tools.jpg | Consola de MJ (Ctrl + º) con `BAT` e historial (H30). |
| Decraft | panels/craft | 48 | hecho | fixtures/visual/parity/decraft.jpg | `DecraftWindow`: triturador (skill 181) con mesa de 8 y runas del fragmento (H48). |
| DirectionChooser | apps/web/world/DirectionLayer | 52 | hecho | fixtures/visual/parity/direction.jpg | «Cambiar su orientación» del menú propio, `eD<dir>` (H51). |
| DocumentBook | panels/document | 47 | hecho | fixtures/visual/parity/document-book.jpg | Libro con páginas (`dCK`, `dV`, H16); sin la ilustración del libro abierto (diseño). |
| DocumentParchment | panels/document | 53 | hecho | fixtures/visual/parity/document-parchment.jpg | Pergamino con enlace de misión `GA034` como botón (H73); sin la ilustración `##swf##` (diseño). |
| DocumentRoadSign | panels/document | 47 | hecho | fixtures/visual/parity/document-sign.jpg | Carteles de camino y pistas (`dCK`, H16); sin el dibujo del cartel de madera (diseño). |
| EditPlayer | - | - | noAplica | - | Solo se abre con `AE*` S→C, que el Java no manda. |
| Exchange | panels/trade | 22 | hecho | - | Intercambio entre jugadores (`sprint22-trade`). |
| FightChallenge | fight/PlacementBar | 50 | hecho | fixtures/visual/parity/challenge.jpg | Ficha del reto con objetivo, bonus y «Ver el objetivo» (`Gdi`, H43). |
| FightOptionButtons | fight/PlacementBar | 53 | hecho | fixtures/visual/parity/fight-options-turn.jpg | Bloquear, solo grupo, ayuda y espectadores en la colocación (H20), «Enseñar una celda» (H43) y «Bloquear espectadores» en el turno (H74, `FightOptionsButton`). |
| FightsInfos | panels/fights | 53 | hecho | fixtures/visual/parity/fights.jpg | Lista de peleas del mapa, detalle `fD`, espectar y unirse (H18, H19); duración de la pelea en curso (H82, sprint 53). |
| FloatingTips | - | - | noAplica | - | Consejos de principiante del `TipsManager`, sin paquete; el cliente usa sus propios tooltips. |
| ForgemagusCraft | panels/fm | 26 | hecho | Demonis/docs/screenshots/forgemagie-moderne.png | Comparado con `forgemagie-moderne.png` (par en `fixtures/visual/parity/`). |
| Friends | panels/friends | 23 | hecho | - | Capturas `sprint23-friends*`. |
| GameOver | - | - | noAplica | - | Solo con el modo heroico (`Player.setGhost`, Player.java:6298); Demonis corre sin `HEROIC`. |
| GameResult | fight/FightResultWindow | 53 | hecho | fixtures/visual/parity/fight-result-challenges.jpg | Resultado completo con «Bonus de retos» (H79). |
| GameResultLight | fight/FightResultCompact | 53 | hecho | fixtures/visual/parity/fight-result-challenges.jpg | Resultado compacto de Demonis con «Bonus de retos» (H79). |
| Gifts | screens/CharacterSelectScreen | 47 | hecho | fixtures/visual/parity/gifts.jpg | Regalos de cuenta (`Ag`, `AG`, H12). El bloque queda tapado por las fichas de personaje: E8 resuelto (sprint 53). Caducidad: el servidor no la manda (noAplica). |
| Guild | panels/guild | 53 | hecho | fixtures/visual/parity/guild-houses.jpg | Casas, cercados, recaudadores, mejoras, notas y anuncio (H37, H61; pares `guild-houses`, `guild-farms`, `guild-collectors`, `guild-boosts`); «Poner un recaudador» con coste y confirmación (`gH`, H84, sprint 53; sin prueba real todavía). |
| GuildHouseRights | panels/house | 49 | hecho | - | `HouseGuildRights`: compartir la casa con el gremio y sus derechos (`hG`; decisión 49-5). Sin captura del Flash (sprint 53: casa compartida en BD). |
| GuildMemberInfos | panels/guild | 49 | hecho | fixtures/visual/parity/guild-member.jpg | `GuildMemberSheet`: rango, % de XP y derechos con un solo `gP` (H37). |
| HistoryViewerOnCreate | screens/CharacterCreateScreen | 15 | hecho | - | Historia de la clase en la creación. |
| HouseIndoor | panels/house | 24 | hecho | - | Menú de casa por dentro. |
| HouseSale | panels/house | 24 | hecho | - | Compra y venta de casa. |
| Indicator | - | - | noAplica | - | Flecha del `TipsManager` para principiantes, sin paquete. |
| Inventory | panels/inventory | 53 | hecho | - | Bolsa, equipo, objetos vivos y barra rápida (`sprint21-inventory`, `sprint29-rarity-slots`); ficha del objeto vivo con estado, nivel y XP (H81) y efectos sin «null» (E10, sprint 53). |
| InventorySearch | panels/inventory | 21 | hecho | - | Buscador del inventario. |
| ItemFound | - | - | noAplica | - | El loader no la carga en ningún sitio. |
| ItemSelector | panels/gmTools | 52 | hecho | fixtures/visual/parity/gm-tools.jpg | Selector de objeto de las herramientas de MJ (H30). |
| ItemSummoner | panels/gmTools | 52 | hecho | fixtures/visual/parity/gm-tools.jpg | Invocar objetos (`ITEM <id> <n>`, H30). |
| ItemUtility | panels/item-sheet | 48 | hecho | fixtures/visual/parity/item-sheet.jpg | Recetas que lo crean y que lo usan (pestaña «Recetas asociadas», H48). |
| ItemViewer | panels/item-sheet | 48 | hecho | fixtures/visual/parity/item-sheet.jpg | Ficha de objeto desde el clic derecho, el menú y el chat (H48). |
| JoinFriend | - | - | noAplica | - | Buscar el servidor de un amigo; Demonis tiene un solo game. |
| KeyCode | panels/house | 24 | hecho | - | Teclado de código de casas y cofres (`sprint24-codepad`). |
| KnownledgeBase | panels/encyclopedia | 27 | hecho | Demonis/docs/screenshots/encyclopedie.png | Comparado con `encyclopedie.png` (par en `fixtures/visual/parity/`). |
| Login | screens/LoginScreen | 15 | hecho | - | Capturas `pregame-login-*` (normal, cargando, error). |
| MainMenu | panels/options | 47 | hecho | fixtures/visual/parity/main-menu.jpg | Desconectar y cambiar de personaje en el pie de Opciones (`HS`, H15); sin menú propio (diseño). |
| MakeMimibiote | - | - | noAplica | - | Solo se abre con `AEi` S→C, que el Java no manda. |
| MakeReport | - | - | noAplica | - | Reportes a moderación: el servidor ignora `BR`. |
| MapExplorer | panels/worldMap | 24 | hecho | fixtures/visual/parity/world-map-places.jpg | Mapa del mundo (`sprint24-worldmap`). |
| MapInfos | hud/MapInfo | 16 | hecho | - | Nombre y coordenadas del mapa. |
| MonsterAndLookSelector | panels/gmTools | 52 | hecho | fixtures/visual/parity/gm-tools.jpg | Invocar monstruos (`SPAWN`) y apariencia (`MORPH`), H30. |
| Mount | panels/mount | 24 | hecho | - | Ficha de montura (`sprint24-mount`). |
| MountAncestorsViewer | panels/mount | 49 | hecho | fixtures/visual/parity/mount-ancestors.jpg | `MountAncestorsWindow`: árbol de 14 antepasados (H40). |
| MountParkSale | panels/park | 24 | hecho | - | Compra y venta de cercado. |
| MountStorage | panels/park | 24 | hecho | - | Establo y cercado (`sprint24-park`). |
| MountViewer | panels/mount | 24 | hecho | - | Vista de una montura ajena o de certificado. |
| MovableContainerBar | hud/MovableBar | 51 | hecho | fixtures/visual/parity/movable-bar.jpg | Huecos 15 y siguientes, imán, plegado y posición por personaje (H31). |
| NpcDialog | panels/dialog | 22 | hecho | - | Las etiquetas de respuesta no las manda el servidor (H45 no aplica). |
| NpcShop | panels/shop | 22 | hecho | - | Tienda de PNJ (`sprint22-shop`). |
| Options | panels/options | 51 | hecho | fixtures/visual/parity/options-comfort.jpg | Opciones con consumidor (H46); las de «Confort de jeu» de Demonis están en Combate. La captura nuestra es de otra pestaña. |
| Party | panels/party | 23 | hecho | - | Marcos de grupo (`sprint23-party`). |
| PayZone | - | - | noAplica | - | Zona de pago de Ankama. |
| PayZoneDialog | - | - | noAplica | - | Zona de pago de Ankama. |
| PayZoneDialog2 | - | - | noAplica | - | Zona de pago de Ankama. |
| PlayerInfos | fight/FighterInfoWindow | 50 | hecho | fixtures/visual/parity/fighter-info.jpg | Ficha del luchador con «Resistencias / Estados» y efectos (H42). |
| PlayerShop | panels/merchant | 53 | hecho | fixtures/visual/parity/merchant-buy.jpg | Comprar a un mercante (`ER4`, `EB`, H21); iconos y ficha del objeto elegido (H85) y «1 disponible» en singular (E14, sprint 53). |
| PlayerShopModifier | panels/merchant | 53 | hecho | fixtures/visual/parity/merchant-own.jpg | Tienda propia y modo mercante (`ER6`, `EMO±`, `Eq`, `EQ`); iconos y ficha del objeto elegido (H85, sprint 53). Sin «Modificar» porque el Java descarta `EMO+` con cantidad 0 (`game/GameClient.java:4063-4068`). |
| PopupHexa | panels/guild | 47 | hecho | fixtures/visual/parity/guild-create.jpg | El selector de color nativo cubre el código hexadecimal (diseño). |
| PopupQuantity | components/NumberInput | 21 | hecho | - | Cantidades al tirar, destruir, ofrecer y retirar. |
| PopupQuantityWithDescription | components/NumberInput | 22 | hecho | - | Cantidad en tienda y banco. |
| PopupText | - | - | noAplica | - | Solo la abre renombrar un rango (`GuildMemberInfos.as:356`, `gER`), que el Java ignora (`game/GameClient.java:8024-8034`). |
| Quests | panels/quests | 29 | hecho | - | Diario (`sprint29-quests*`). |
| Register | - | - | noAplica | - | Alta de cuenta de Ankama; la web de Demonis la sustituye. |
| ReportPlayerToModeration | - | - | noAplica | - | Reportes a moderación: el servidor ignora `BR`. |
| SecureCraft | panels/secure-craft | 53 | hecho | fixtures/visual/parity/secure-craft.jpg | Taller con cliente: ingredientes, pago y prima (`ER12`, `ER13`, `EP`, `ErK`; H23) y libro «Recetas» del oficio (H83, sprint 53). |
| ServerInformations | screens/ServerSelectScreen | 15 | hecho | - | Datos del servidor en su tarjeta. |
| ServerList | screens/ServerSelectScreen | 15 | hecho | - | Lista de servidores. |
| ServersManagerRetry | - | - | noAplica | - | El loader no la carga en ningún sitio. |
| Shortcuts | panels/options | 30 | hecho | - | Pestaña Atajos (`sprint30-options-shortcuts`). |
| SpellForget | panels/spells | 47 | hecho | fixtures/visual/parity/spell-forget.jpg | `ForgetSpellDialog`: hechizos de nivel 2 o más, `SF<id>` y `SF-1` (H04); un paso con tono de peligro (diseño). |
| SpellInfos | panels/spells | 21 | hecho | - | Ficha del hechizo en el grimorio. |
| SpellViewerOnCreate | screens/CharacterCreateScreen | 53 | hecho | fixtures/visual/parity/create-spells.jpg | `ClassSpells`: rejilla de iconos y ficha compacta de nivel 1 (H77). |
| Spells | panels/spells | 21 | hecho | - | Grimorio (`sprint21-spells`). |
| SpellsCollection | - | - | noAplica | - | Mazos de hechizos de Temporis (`Temporis.episodeTwo`). |
| StatsJob | panels/characteristics | 21 | hecho | - | Ficha y oficios (`sprint21-characteristics`, `sprint21-jobs`); reinicio `Apc`/`Apk` desde la ficha (H47, sprint 47). |
| Storage | panels/storage | 22 | hecho | - | Banco, cofre, montura y recaudador (`sprint22-bank`). Fuera del banco salen textos del banco: E6 resuelto (sprint 53). |
| StringCourse | fight/TurnIllustration | 51 | hecho | fixtures/visual/parity/turn-illustration.jpg | Ilustración de quien empieza turno (decisión 51-5). Imagen rota si faltan artwork y retrato: E12 resuelto (sprint 53). |
| Subway | panels/zaap | 24 | hecho | - | Zaapis (`Wc`, `Wu`, `Wv`). |
| Survey | - | - | noAplica | - | Encuestas de Ankama (`z` no-op). |
| SurveyNotification | - | - | noAplica | - | Encuestas de Ankama. |
| SurveyQuestionItem | - | - | noAplica | - | Encuestas de Ankama. |
| TaxCollectorStorage | panels/storage | 47 | hecho | fixtures/visual/parity/collector-loot.jpg | Botín del recaudador (`ECK8`, `EMO-`, H22). Textos del banco en la ventana: E6 resuelto (sprint 53). |
| Temporis | - | - | noAplica | - | Temporada Temporis de Ankama. |
| Timeline | fight/TurnTimeline | 18 | hecho | - | Línea de turnos; centrar la cámara y conmutadores resueltos en el sprint 50 (H42). |
| Tips | - | - | noAplica | - | Consejos del `TipsManager`, sin paquete. |
| TitleDisplayer | - | - | noAplica | - | El loader no la carga; títulos (`Xt`) excluidos. |
| Tutorial | hud/TutorialOverlay | 52 | hecho | - | Minijuego del PNJ de pago con el motor de guiones, `TC` y `TV` (H17, decisión 52-2). Sin captura del Flash (sprint 53). |
| Waiting | screens/LoadingScreen | 15 | hecho | - | Espera de conexión. |
| WaitingMessage | screens/LoadingScreen | 15 | hecho | - | Mensaje de espera. |
| WaitingQueue | screens/QueueScreen | 15 | hecho | - | Cola de entrada; sin captura propia (P2). |
| Waypoints | panels/zaap | 24 | hecho | - | Zaaps (`sprint24-zaap`). |
| Zoom | - | - | noAplica | - | Lupa del Flash; el mundo hace zoom con su propia cámara (sprint 12). |
| banner.BannerCircleXtra | hud/Banner | 51 | hecho | - | Subcomponente de Banner. |
| banner.BannerGauge | hud/Banner | 16 | hecho | - | Barras de PV, PA y PM. |
| bigstore.BigStorePriceItem | panels/hdv | 25 | hecho | - | Filas de precio x1, x10 y x100. |
| bigstore.BigStorePricesGrid | panels/hdv | 25 | hecho | - | Rejilla de precios. |
| bigstore.BigStoreSellFilter | panels/hdv | 25 | hecho | - | Filtros del modo venta. |
| charactersmigration.CharactersMigrationItem | - | - | noAplica | - | Subcomponente de CharactersMigration. |
| chat.ChatReplacementPanelsManager | hud/Chat | 51 | hecho | fixtures/visual/parity/chat-bubbles.jpg | Tres tamaños, historial de privados, autocompletado, caritas y bocadillos (H33, H34, H57). |
| chooseserver.ChooseServerListItem | screens/ServerSelectScreen | 15 | hecho | - | Subcomponente de ChooseServer. |
| crafterlist.CrafterListItem | panels/crafters | 48 | hecho | fixtures/visual/parity/crafter-book.jpg | Subcomponente de CrafterList. |
| customset.CustomSet | panels/quick-sets | 28 | hecho | - | Conjuntos rápidos (`sprint28-quicksets`). |
| customset.CustomSetEdit | panels/quick-sets | 28 | hecho | - | Editar conjunto (`sprint28-quickset-dialog`). |
| fightsinfos.FightsInfosFightItem | panels/fights | 53 | hecho | fixtures/visual/parity/fights.jpg | Subcomponente de FightsInfos (`fD`) que muestra la duración de la pelea en curso (H82, sprint 53). |
| fightsinfos.FightsInfosPlayerItem | panels/fights | 47 | hecho | fixtures/visual/parity/fights.jpg | Subcomponente de FightsInfos (`fD`). |
| friends.FriendsConnectedItem | panels/friends | 23 | hecho | - | Subcomponente de Friends. |
| friends.FriendsDisconnectedItem | panels/friends | 23 | hecho | - | Subcomponente de Friends. |
| gameresult.GameResultPlayer | fight/FightResultWindow | 18 | hecho | - | Subcomponente de GameResult. |
| gameresult.GameResultPlayerLight | fight/FightResultCompact | 18 | hecho | - | Subcomponente de GameResultLight. |
| gameresult.GameResultPlayerLightPVP | fight/FightResultCompact | 18 | hecho | - | Subcomponente de GameResultLight (honor de PvP). |
| gameresult.GameResultPlayerPVP | fight/FightResultWindow | 18 | hecho | - | Subcomponente de GameResult (honor de PvP). |
| gameresult.GameResultTeam | fight/FightResultWindow | 18 | hecho | - | Subcomponente de GameResult. |
| gameresult.GameResultTeamLight | fight/FightResultCompact | 18 | hecho | - | Subcomponente de GameResultLight. |
| gameresult.GameResultTeamLightPVP | fight/FightResultCompact | 18 | hecho | - | Subcomponente de GameResultLight. |
| gameresult.GameResultTeamPVP | fight/FightResultWindow | 18 | hecho | - | Subcomponente de GameResult. |
| gifts.GiftItem | screens/CharacterSelectScreen | 47 | hecho | fixtures/visual/parity/gifts.jpg | Subcomponente de Gifts. |
| gifts.GiftsSprite | screens/CharacterSelectScreen | 47 | hecho | fixtures/visual/parity/gifts.jpg | Subcomponente de Gifts (el personaje elegido recibe el regalo). |
| inventory.ContainerBackground | panels/inventory | 21 | hecho | - | Subcomponente de Inventory. |
| inventory.ContainerHighlight | panels/inventory | 21 | hecho | - | Subcomponente de Inventory. |
| knownledgebase.KnownledgeBaseCategoryItem | panels/encyclopedia | 27 | hecho | - | Subcomponente de KnownledgeBase. |
| knownledgebase.KnownledgeBaseItem | panels/encyclopedia | 27 | hecho | - | Subcomponente de KnownledgeBase. |
| login.LoginNewsItem | screens/LoginScreen | 15 | hecho | - | Carrusel del login. |
| mountstorage.MountStorageMountItem | panels/park | 24 | hecho | - | Subcomponente de MountStorage. |
| nmr.ModReportCategoryItem | - | - | noAplica | - | Reportes a moderación. |
| nmr.ModReportObjectItem | - | - | noAplica | - | Reportes a moderación. |
| nmr.NewModReportAdmin | - | - | noAplica | - | Reportes a moderación. |
| party.PartyItem | panels/party | 23 | hecho | - | Subcomponente de Party. |
| playerinfos.PlayerInfosEffectsItem | fight/FighterInfoWindow | 50 | hecho | fixtures/visual/parity/fighter-info.jpg | Efectos con icono, hechizo y turnos; sin «No desencantable», que Demonis no manda (decisión 50-5). |
| quests.QuestsObjectiveItem | panels/quests | 29 | hecho | - | Subcomponente de Quests. |
| quests.QuestsQuestItem | panels/quests | 29 | hecho | - | Subcomponente de Quests. |
| quests.QuestsStepItem | panels/quests | 29 | hecho | - | Subcomponente de Quests. |
| quests.QuestsStepRewardItem | panels/quests | 29 | hecho | - | Subcomponente de Quests. |
| shortcuts.ShortcutsItem | panels/options | 30 | hecho | - | Subcomponente de Shortcuts. |
| spellforget.SpellForgetItem | panels/spells | 47 | hecho | fixtures/visual/parity/spell-forget.jpg | Subcomponente de SpellForget. |
| spells.SpellsItem | panels/spells | 21 | hecho | - | Subcomponente de Spells. |
| spellscollection.SpellUnwrap | - | - | noAplica | - | Temporis. |
| spellscollection.SpellsCollectionItem | - | - | noAplica | - | Temporis. |
| subway.SubwayItem | panels/zaap | 24 | hecho | - | Subcomponente de Subway. |
| temporis2.Temporis2TowerStepItem | - | - | noAplica | - | Temporis. |
| temporis3.TemporisDungeonItem | - | - | noAplica | - | Temporis. |
| temporis3.TemporisInvadeAreaItem | - | - | noAplica | - | Temporis. |
| temporis3.TemporisInvadeRankItem | - | - | noAplica | - | Temporis. |
| waypoints.WaypointsItem | panels/zaap | 24 | hecho | - | Subcomponente de Waypoints. |
