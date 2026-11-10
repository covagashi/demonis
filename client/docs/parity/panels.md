# Paridad de pantallas con el Flash

Generado por `pnpm pipeline panels-map` desde `docs/parity/panels-map.json`; no se edita a mano
(las correcciones van en el JSON, que la etapa conserva al regenerar).

## Totales

| Estado | Clases |
|---|---|
| hecho | 84 |
| parcial | 19 |
| falta | 38 |
| noAplica | 44 |
| total | 185 |

## Clases

| Clase del Flash | Nuestro | Sprint | Estado | Captura | Nota |
|---|---|---|---|---|---|
| AskAlertServer | - | - | noAplica | - | Alerta del XML de configuración de Ankama en el login (`Login.as:580`); Demonis no la sirve. |
| AskCancel | components/Dialog | 15 | hecho | - | Diálogo genérico con «Cancelar» (`Kernel.as:344`): `Dialog` del sistema de diseño. |
| AskCustomShortcut | panels/options | 30 | hecho | - | Captura de tecla en la pestaña Atajos. |
| AskGameBegin | - | - | falta | - | Inicio de tutorial o minijuego (`TC`); va con `Tutorial` (P1). |
| AskLinkWarning | - | - | noAplica | - | Aviso antes de abrir un enlace externo del banner (`Banner.as`); el cliente no abre enlaces externos desde el juego. |
| AskMainMenu | - | - | falta | - | Confirmación de salir o desconectar del menú principal (P1, con `MainMenu`). |
| AskOk | components/Dialog | 15 | hecho | - | Avisos con «Aceptar» de cada ventana (errores de HDV, montura, intercambio). |
| AskOkWait | components/Dialog | 15 | hecho | - | Aviso modal de espera: `Dialog` sin botón y pantallas de carga. |
| AskPrivateChat | hud/Chat | 23 | hecho | - | Abrir privado por nombre: comando `/w` y menú de jugador. |
| AskReportMessage | - | - | noAplica | - | Reporte de mensaje a moderación: el servidor ignora `BR` (exclusión de P §6). |
| AskSecretAnswer | screens/DeleteDialog | 15 | hecho | - | Respuesta secreta al borrar personaje. |
| AskYesNo | components/Dialog | 15 | hecho | - | Confirmaciones (borrar, abandonar combate, castrar, expulsar). |
| AskYesNoIgnore | components/Dialog | 22 | parcial | - | Peticiones de intercambio, grupo, gremio y duelo sin la casilla «Ignorar a este jugador» (P2). |
| AskYesNoWithString | - | - | noAplica | - | Solo lo usa la administración de reportes (`NewModReportAdmin.as:490`). |
| AutomaticServer | - | - | noAplica | - | Elección automática de servidor de Ankama; Demonis tiene un solo game y la pantalla de servidores lo cubre. |
| Banner | hud/Banner | 16 | parcial | - | Barra inferior; huecos en `review.md` (iconos de la barra rápida, botón de montura). |
| BigStoreBuy | panels/hdv | 25 | hecho | Demonis/docs/screenshots/hdv-moderne.png | Comparado con `hdv-moderne.png` (par en `fixtures/visual/parity/`). |
| BigStoreSearch | panels/hdv | 25 | hecho | - | Buscador y filtros del HDV moderno. |
| BigStoreSell | panels/hdv | 25 | hecho | - | Modo venta (`sprint25-hdv-sell`). |
| Buff | fight/FightHud | 18 | parcial | - | Barra de estados del personaje: en pelea sí; sin conmutador `toggleBuffs` (P2). |
| BuffInfos | fight/FightHud | 18 | parcial | - | Detalle de un estado: tooltip del HUD de pelea. |
| CardsCollection | - | - | noAplica | - | Juego de cartas de Temporis (`Ttg.as`); Demonis no lo tiene. |
| CardsRecycler | - | - | noAplica | - | Juego de cartas de Temporis (`Ttg.as`). |
| CardsUpgrader | - | - | noAplica | - | Juego de cartas de Temporis (`Ttg.as`). |
| CenterInfo | - | - | noAplica | - | El loader no la carga en ningún sitio. |
| CenterText | fight/FightHud | 18 | parcial | - | Textos centrados de pelea («¡Te toca!»); los de documento y conexión no existen (P2). |
| ChallengeMenu | fight/PlacementBar | 18 | hecho | - | Menú de colocación y retos (`Game.as:171`). |
| CharactersMigration | - | - | noAplica | - | Migración de personajes entre servidores de Ankama (`AM`); no existe en Demonis. |
| ChooseCharacter | screens/CharacterSelectScreen | 15 | hecho | - | Capturas `pregame-characters*`. |
| ChooseFeed | - | - | falta | - | Alimentar objeto vivo (`Of`, P2). |
| ChooseItemSkin | - | - | falta | - | Apariencia de objeto vivo (`Os`, P2). |
| ChooseNickName | screens/NicknameScreen | 15 | hecho | - | Apodo de la cuenta; sin captura propia (P2). |
| ChooseReward | - | - | noAplica | - | Recompensas de Temporis (`aks/ChooseReward.as`). |
| ChooseServer | screens/ServerSelectScreen | 15 | hecho | - | Captura `pregame-servers`. |
| Cinematic | - | - | falta | - | Cinemáticas `GA;2` (molino del pueblo brigandino, `InteractiveObject.java:205`; P2, backlog del sprint 05). |
| Conquest | - | - | noAplica | - | Conquista y prismas: exclusiones propuestas en `exclusions.json`. |
| Craft | panels/craft | 24 | hecho | - | Taller y recetas (`sprint24-craft`). |
| CrafterCard | - | - | falta | - | Ficha de artesano del libro de oficios (`EJ`, P2). |
| CrafterList | - | - | falta | - | Libro de artesanos (`EJ`/`Ej`, P2). |
| CreateCharacter | screens/CharacterCreateScreen | 28 | parcial | Demonis/docs/screenshots/classes-modernes.png | Comparación con `classes-modernes.png` hecha; falta la vista de hechizos de la clase (P2). |
| CreateGuild | - | - | falta | - | Crear gremio con emblema (`gn`/`gC`): sin ventana (P1). |
| Debug | - | - | falta | - | Consola de MJ (`openConsole` sin consumidor, P2). |
| Decraft | panels/craft | 24 | parcial | - | Skill 181 abre el taller genérico, sin vista propia de rotura (P2). |
| DirectionChooser | - | - | falta | - | Elegir dirección para un gesto (`eD`, P2, con emotes). |
| DocumentBook | - | - | falta | - | Documento tipo libro (`dCK`, P1). |
| DocumentParchment | - | - | falta | - | Documento tipo pergamino (`dCK`, P1). |
| DocumentRoadSign | - | - | falta | - | Cartel de camino y pistas de caza (`dCK`, P1). |
| EditPlayer | - | - | noAplica | - | Solo se abre con `AE*` S→C, que el Java no manda. |
| Exchange | panels/trade | 22 | hecho | - | Intercambio entre jugadores (`sprint22-trade`). |
| FightChallenge | fight/PlacementBar | 18 | parcial | - | Retos visibles; sin «mostrar objetivo» (`Gdi`, P2). |
| FightOptionButtons | - | - | falta | - | Bloquear pelea, solo grupo, ayuda y espectadores (`fN`/`fP`/`fH`/`fS`, `Go`; P1). |
| FightsInfos | - | - | falta | - | Lista de peleas del mapa y espectar (`fL`/`fD`, P1). |
| FloatingTips | - | - | noAplica | - | Consejos de principiante del `TipsManager`, sin paquete; el cliente usa sus propios tooltips. |
| ForgemagusCraft | panels/fm | 26 | hecho | Demonis/docs/screenshots/forgemagie-moderne.png | Comparado con `forgemagie-moderne.png` (par en `fixtures/visual/parity/`). |
| Friends | panels/friends | 23 | hecho | - | Capturas `sprint23-friends*`. |
| GameOver | - | - | noAplica | - | Solo con el modo heroico (`Player.setGhost`, Player.java:6298); Demonis corre sin `HEROIC`. |
| GameResult | fight/FightResultWindow | 18 | hecho | - | Resultado completo de pelea. |
| GameResultLight | fight/FightResultCompact | 18 | hecho | - | Resultado compacto de Demonis. |
| Gifts | - | - | falta | - | Regalos de cuenta en la elección de personaje (`Ag`/`AG`, P1). |
| Guild | panels/guild | 23 | parcial | - | Sin casas, cercados, mejoras ni defensa de recaudadores (P2). |
| GuildHouseRights | - | - | falta | - | Derechos de casa de gremio (`hG`, P2). |
| GuildMemberInfos | panels/guild | 23 | parcial | - | Derechos del miembro sí; rango y % de XP sin control (P2). |
| HistoryViewerOnCreate | screens/CharacterCreateScreen | 15 | hecho | - | Historia de la clase en la creación. |
| HouseIndoor | panels/house | 24 | hecho | - | Menú de casa por dentro. |
| HouseSale | panels/house | 24 | hecho | - | Compra y venta de casa. |
| Indicator | - | - | noAplica | - | Flecha del `TipsManager` para principiantes, sin paquete. |
| Inventory | panels/inventory | 21 | hecho | - | Capturas `sprint21-inventory` y `sprint29-rarity-slots`. |
| InventorySearch | panels/inventory | 21 | hecho | - | Buscador del inventario. |
| ItemFound | - | - | noAplica | - | El loader no la carga en ningún sitio. |
| ItemSelector | - | - | falta | - | Herramienta de MJ (`AdminManager.as`, P2). |
| ItemSummoner | - | - | falta | - | Herramienta de MJ para crear objetos (`AdminManager.as:826`, P2). |
| ItemUtility | panels/encyclopedia | 27 | parcial | - | Usos de un objeto: la enciclopedia lo cubre, sin acceso desde el menú del objeto (P2). |
| ItemViewer | panels/encyclopedia | 27 | parcial | - | Ver un objeto desde el clic derecho: tooltip y ficha, sin ventana propia (P2). |
| JoinFriend | - | - | noAplica | - | Buscar el servidor de un amigo; Demonis tiene un solo game. |
| KeyCode | panels/house | 24 | hecho | - | Teclado de código de casas y cofres (`sprint24-codepad`). |
| KnownledgeBase | panels/encyclopedia | 27 | hecho | Demonis/docs/screenshots/encyclopedie.png | Comparado con `encyclopedie.png` (par en `fixtures/visual/parity/`). |
| Login | screens/LoginScreen | 15 | hecho | - | Capturas `pregame-login-*` (normal, cargando, error). |
| MainMenu | - | - | falta | - | Menú principal: desconectar, cambiar de personaje (`HS`) y salir (P1). |
| MakeMimibiote | - | - | noAplica | - | Solo se abre con `AEi` S→C, que el Java no manda. |
| MakeReport | - | - | noAplica | - | Reportes a moderación: el servidor ignora `BR`. |
| MapExplorer | panels/worldMap | 24 | hecho | - | Mapa del mundo (`sprint24-worldmap`). |
| MapInfos | hud/MapInfo | 16 | hecho | - | Nombre y coordenadas del mapa. |
| MonsterAndLookSelector | - | - | falta | - | Herramienta de MJ (`AdminManager.as`, P2). |
| Mount | panels/mount | 24 | hecho | - | Ficha de montura (`sprint24-mount`). |
| MountAncestorsViewer | - | - | falta | - | Árbol genealógico de la montura (P2). |
| MountParkSale | panels/park | 24 | hecho | - | Compra y venta de cercado. |
| MountStorage | panels/park | 24 | hecho | - | Establo y cercado (`sprint24-park`). |
| MountViewer | panels/mount | 24 | hecho | - | Vista de una montura ajena o de certificado. |
| MovableContainerBar | `hud/MovableBar` | - | hecho | - | Barra móvil de accesos rápidos (sprint 51, H31). |
| NpcDialog | panels/dialog | 22 | parcial | - | Sin etiquetas de respuesta (Fin, Oficio, Boda) porque el servidor no las manda (P2). |
| NpcShop | panels/shop | 22 | hecho | - | Tienda de PNJ (`sprint22-shop`). |
| Options | panels/options | 30 | parcial | - | Cuatro opciones ocultas sin consumidor (P2, backlog del sprint 30). |
| Party | panels/party | 23 | hecho | - | Marcos de grupo (`sprint23-party`). |
| PayZone | - | - | noAplica | - | Zona de pago de Ankama. |
| PayZoneDialog | - | - | noAplica | - | Zona de pago de Ankama. |
| PayZoneDialog2 | - | - | noAplica | - | Zona de pago de Ankama. |
| PlayerInfos | fight/FighterTooltip | 18 | parcial | - | Ficha de un luchador desde la línea de turnos; sin lista de efectos detallada (P2). |
| PlayerShop | - | - | falta | - | Comprar a un mercante (`ECK4`, `EL` sin interpretar; P1). |
| PlayerShopModifier | - | - | falta | - | Preparar la tienda de mercante y modo mercante (`EP`, `EQ`, `Eq`; P1). |
| PopupHexa | - | - | falta | - | Selector de color hexadecimal del emblema (P1, con `CreateGuild`). |
| PopupQuantity | components/NumberInput | 21 | hecho | - | Cantidades al tirar, destruir, ofrecer y retirar. |
| PopupQuantityWithDescription | components/NumberInput | 22 | hecho | - | Cantidad en tienda y banco. |
| PopupText | panels/guild | 23 | parcial | - | Texto libre del miembro de gremio; sin uso en la ventana (P2). |
| Quests | panels/quests | 29 | hecho | - | Diario (`sprint29-quests*`). |
| Register | - | - | noAplica | - | Alta de cuenta de Ankama; la web de Demonis la sustituye. |
| ReportPlayerToModeration | - | - | noAplica | - | Reportes a moderación: el servidor ignora `BR`. |
| SecureCraft | - | - | falta | - | Taller de artesano público con cliente (P1). |
| ServerInformations | screens/ServerSelectScreen | 15 | hecho | - | Datos del servidor en su tarjeta. |
| ServerList | screens/ServerSelectScreen | 15 | hecho | - | Lista de servidores. |
| ServersManagerRetry | - | - | noAplica | - | El loader no la carga en ningún sitio. |
| Shortcuts | panels/options | 30 | hecho | - | Pestaña Atajos (`sprint30-options-shortcuts`). |
| SpellForget | - | - | falta | - | Olvidar un hechizo con el Dopeul (`SF`, P1). |
| SpellInfos | panels/spells | 21 | hecho | - | Ficha del hechizo en el grimorio. |
| SpellViewerOnCreate | - | - | falta | - | Hechizos de la clase en la creación (P2). |
| Spells | panels/spells | 21 | hecho | - | Grimorio (`sprint21-spells`). |
| SpellsCollection | - | - | noAplica | - | Mazos de hechizos de Temporis (`Temporis.episodeTwo`). |
| StatsJob | panels/characteristics | 21 | hecho | - | Ficha y oficios (`sprint21-characteristics`, `sprint21-jobs`); reinicio `Apc`/`Apk` sin botón (P2). |
| Storage | panels/storage | 22 | hecho | - | Banco y cofres (`sprint22-bank`). |
| StringCourse | `fight/TurnIllustration` | - | hecho | - | Ilustración de quien empieza turno (sprint 51, resto de H50). |
| Subway | panels/zaap | 24 | hecho | - | Zaapis (`Wc`, `Wu`, `Wv`). |
| Survey | - | - | noAplica | - | Encuestas de Ankama (`z` no-op). |
| SurveyNotification | - | - | noAplica | - | Encuestas de Ankama. |
| SurveyQuestionItem | - | - | noAplica | - | Encuestas de Ankama. |
| TaxCollectorStorage | - | - | falta | - | Recoger el botín de un recaudador (`ECK8`, `EL` sin interpretar; P1). |
| Temporis | - | - | noAplica | - | Temporada Temporis de Ankama. |
| Timeline | fight/TurnTimeline | 18 | hecho | - | Línea de turnos; sin centrar la cámara al pulsar (P2). |
| Tips | - | - | noAplica | - | Consejos del `TipsManager`, sin paquete. |
| TitleDisplayer | - | - | noAplica | - | El loader no la carga; títulos (`Xt`) excluidos. |
| Tutorial | - | - | falta | - | Tutorial o minijuego del PNJ (`TC`/`TV`, P1: sin respuesta el personaje queda en estado de tutorial). |
| Waiting | screens/LoadingScreen | 15 | hecho | - | Espera de conexión. |
| WaitingMessage | screens/LoadingScreen | 15 | hecho | - | Mensaje de espera. |
| WaitingQueue | screens/QueueScreen | 15 | hecho | - | Cola de entrada; sin captura propia (P2). |
| Waypoints | panels/zaap | 24 | hecho | - | Zaaps (`sprint24-zaap`). |
| Zoom | - | - | noAplica | - | Lupa del Flash; el mundo hace zoom con su propia cámara (sprint 12). |
| banner.BannerCircleXtra | hud/Banner | 16 | parcial | - | Subcomponente de Banner. |
| banner.BannerGauge | hud/Banner | 16 | hecho | - | Barras de PV, PA y PM. |
| bigstore.BigStorePriceItem | panels/hdv | 25 | hecho | - | Filas de precio x1, x10 y x100. |
| bigstore.BigStorePricesGrid | panels/hdv | 25 | hecho | - | Rejilla de precios. |
| bigstore.BigStoreSellFilter | panels/hdv | 25 | hecho | - | Filtros del modo venta. |
| charactersmigration.CharactersMigrationItem | - | - | noAplica | - | Subcomponente de CharactersMigration. |
| chat.ChatReplacementPanelsManager | hud/Chat | 16 | parcial | - | Chat flotante; huecos en `review.md` (minimizar, historial de privados). |
| chooseserver.ChooseServerListItem | screens/ServerSelectScreen | 15 | hecho | - | Subcomponente de ChooseServer. |
| crafterlist.CrafterListItem | - | - | falta | - | Subcomponente de CrafterList (P2). |
| customset.CustomSet | panels/quick-sets | 28 | hecho | - | Conjuntos rápidos (`sprint28-quicksets`). |
| customset.CustomSetEdit | panels/quick-sets | 28 | hecho | - | Editar conjunto (`sprint28-quickset-dialog`). |
| fightsinfos.FightsInfosFightItem | - | - | falta | - | Subcomponente de FightsInfos (P1). |
| fightsinfos.FightsInfosPlayerItem | - | - | falta | - | Subcomponente de FightsInfos (P1). |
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
| gifts.GiftItem | - | - | falta | - | Subcomponente de Gifts (P1). |
| gifts.GiftsSprite | - | - | falta | - | Subcomponente de Gifts (P1). |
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
| playerinfos.PlayerInfosEffectsItem | fight/FighterTooltip | 18 | parcial | - | Efectos del luchador (P2). |
| quests.QuestsObjectiveItem | panels/quests | 29 | hecho | - | Subcomponente de Quests. |
| quests.QuestsQuestItem | panels/quests | 29 | hecho | - | Subcomponente de Quests. |
| quests.QuestsStepItem | panels/quests | 29 | hecho | - | Subcomponente de Quests. |
| quests.QuestsStepRewardItem | panels/quests | 29 | hecho | - | Subcomponente de Quests. |
| shortcuts.ShortcutsItem | panels/options | 30 | hecho | - | Subcomponente de Shortcuts. |
| spellforget.SpellForgetItem | - | - | falta | - | Subcomponente de SpellForget (P1). |
| spells.SpellsItem | panels/spells | 21 | hecho | - | Subcomponente de Spells. |
| spellscollection.SpellUnwrap | - | - | noAplica | - | Temporis. |
| spellscollection.SpellsCollectionItem | - | - | noAplica | - | Temporis. |
| subway.SubwayItem | panels/zaap | 24 | hecho | - | Subcomponente de Subway. |
| temporis2.Temporis2TowerStepItem | - | - | noAplica | - | Temporis. |
| temporis3.TemporisDungeonItem | - | - | noAplica | - | Temporis. |
| temporis3.TemporisInvadeAreaItem | - | - | noAplica | - | Temporis. |
| temporis3.TemporisInvadeRankItem | - | - | noAplica | - | Temporis. |
| waypoints.WaypointsItem | panels/zaap | 24 | hecho | - | Subcomponente de Waypoints. |
