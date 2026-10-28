# Revisión de paridad por pantalla y decisión de huecos (sprint 32, T3)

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
| `screens/LoginScreen` | Login, LoginNewsItem | hecho | pendiente | N C E | sí | - | sí | - (antes de héroes) | H35 |
| `screens/NicknameScreen` | ChooseNickName | hecho | pendiente | N E (test) | sí | - | sí | - | H52 |
| `screens/ServerSelectScreen` | ChooseServer, ServerList, ServerInformations, ChooseServerListItem | hecho | pendiente | N C E D | sí | sí | sí | - | H35 |
| `screens/QueueScreen`, `LoadingScreen` | WaitingQueue, Waiting, WaitingMessage | hecho | pendiente | N | - | - | sí | - | H52 |
| `screens/CharacterSelectScreen`, `DeleteDialog` | ChooseCharacter, AskSecretAnswer | hecho | pendiente | V N E | sí | sí | sí | - | H12 |
| `screens/CharacterCreateScreen` | CreateCharacter, HistoryViewerOnCreate | parcial | `classes-modernes.png` | N E | sí | sí | sí | - | H44 |
| `hud/Banner`, `hud/MapInfo` | Banner, BannerGauge, BannerCircleXtra, MapInfos | parcial | pendiente | V N D | sí | sí | sí | sí | H31, H32, H41 |
| `hud/Chat` | ChatReplacementPanelsManager, AskPrivateChat | parcial | pendiente | V N | sí | sí | sí | sí | H33, H34 |
| `components/Dialog`, `NumberInput` | AskYesNo, AskOk, AskOkWait, AskCancel, AskYesNoIgnore, PopupQuantity* | hecho (AskYesNoIgnore parcial) | pendiente | N C D | sí | - | sí | sí | H36 |
| `panels/characteristics` | StatsJob | hecho | pendiente | N | sí | sí | sí | sí | H47 |
| `panels/jobs` | StatsJob | hecho | pendiente | V N | sí | sí | sí | sí | H39 |
| `panels/spells` | Spells, SpellInfos, SpellsItem | hecho | pendiente | V C N D | sí | sí | sí | sí | H04 |
| `panels/inventory`, `panels/quick-sets` | Inventory, InventorySearch, Container*, CustomSet, CustomSetEdit | hecho | pendiente | V N D | sí | sí | sí | sí | H38 |
| `panels/dialog` | NpcDialog | parcial | pendiente | N | sí | - | sí | sí | H45 |
| `panels/shop` | NpcShop | hecho | pendiente | N E D | sí | sí | sí | sí | - |
| `panels/trade` | Exchange | hecho | pendiente | V N D | sí | sí | sí | sí | H36 |
| `panels/storage` | Storage | hecho | pendiente | V N | sí | sí | sí | sí | - |
| `panels/friends` | Friends, FriendsConnectedItem, FriendsDisconnectedItem | hecho | pendiente | V N E | sí | sí | sí | sí | H50 |
| `panels/guild` | Guild, GuildMemberInfos, PopupText | parcial | pendiente | V N | sí | sí | sí | sí | H11, H37 |
| `panels/party` | Party, PartyItem | hecho | pendiente | N | sí | sí | sí | sí | - |
| `panels/craft` | Craft, Decraft | hecho (Decraft parcial) | pendiente | V N E | sí | sí | sí | sí | H48 |
| `panels/house` | HouseIndoor, HouseSale, KeyCode | hecho | pendiente | N E | sí | sí | sí | sí | H49 |
| `panels/mount`, `panels/park` | Mount, MountViewer, MountStorage, MountParkSale | hecho | pendiente | V N E | sí | sí | sí | sí | H40 |
| `panels/zaap` | Waypoints, Subway | hecho | pendiente | N D | sí | sí | sí | sí | - |
| `panels/worldMap` | MapExplorer | hecho | pendiente | N | sí | sí | sí | sí | H51 |
| `panels/hdv` | BigStoreBuy, BigStoreSearch, BigStoreSell, bigstore.* | hecho | `hdv-moderne.png` | V C N E D | sí | sí | sí | sí | H53 |
| `panels/fm` | ForgemagusCraft | hecho | `forgemagie-moderne.png` | V N E D | sí | sí | sí | sí | - |
| `panels/encyclopedia` | KnownledgeBase, ItemViewer, ItemUtility | hecho (ItemViewer e ItemUtility parcial) | `encyclopedie.png` | V C N | sí | sí | sí | global | H48 |
| `panels/quests` | Quests, quests.* | hecho | pendiente | V N | sí | sí | sí | sí | - |
| `panels/options` | Options, Shortcuts, AskCustomShortcut | parcial | pendiente | N E | sí | sí | sí | global | H46 |
| `fight/PlacementBar` | ChallengeMenu, FightChallenge | hecho (FightChallenge parcial) | pendiente | N D | sí | sí | sí | sí | H43 |
| `fight/FightHud`, `TurnTimeline`, `FighterTooltip` | Timeline, Buff, BuffInfos, CenterText, PlayerInfos | parcial | pendiente | N D | sí | sí | sí | sí | H42 |
| `fight/FightResultWindow`, `FightResultCompact` | GameResult, GameResultLight, gameresult.* | hecho | pendiente | N | sí | sí | sí | sí | - |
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
| H02 | `ZS` S→C (entrada al juego) | Alineación sin parser (`GAME_SEND_ALIGNEMENT`, Player.java:2444) | P0 | T4.1 |
| H03 | `al` S→C (entrada al juego) | Estado de alineación de las subáreas sin parser (Player.java:2448); se guarda o se ignora con kind propio | P0 | T4.1 |
| H05 | `YRC` S→C (entrada al juego) | Escudo rúnico `YRC1|<modo>|<activo>` sin parser (Player.java:2418; backlog:267) | P0 | T4.1 |
| H06 | `GDD` S→C (cada mapa) | Capacidades del mapa sin parser (GameClient.java:7354) | P0 | T4.1 |
| H07 | `EW` S→C (cada mapa) | Artesanos públicos del mapa `EW+<id>|` / `EW-<id>` sin parser (`refreshCraftSecure`, GameClient.java:5922-5934) | P0 | T4.1 |
| H08 | `Gc` S→C | Espadas de pelea en el mapa (`Gc+` / `Gc-`, Fight.java:203) sin parser | P0 | T4.2 |
| H09 | `Gt` S→C | Miembros de los equipos de esas espadas (`Gt<equipo>|+<id>;<nombre>;<nivel>`) sin parser | P0 | T4.2 |
| H10 | `Oa` S→C | Accesorios de un actor tras equipar (`Oa<id>|<accesorios>`) sin parser: el aspecto de los demás no cambia | P0 | T4.2 |
| H13 | `GDO` S→C | Objetos en el suelo y del cercado (`GDO+<celda>;<objeto>;<n>`) sin parser | P0 | T4.2 |
| H14 | `eUK` S→C | Gesto de un actor (sentarse, saludar; `eUK<id>|<gesto>`) sin parser | P0 | T4.2 |
| H54 | `OC\|` S→C | Actualización de un objeto del inventario (`OC\|<objeto>`, `SocketManager.java:113-118`) sin parser; lo halló la prueba de resistencia de T6 (8 `unknown`) | P0 | T4.3 |
| H55 | `Gf` S→C | Casilla marcada en la pelea (`Gf<id>\|<celda>`, `SocketManager.java:1904-1921`) sin parser; lo halló la prueba de resistencia de T6 (3 `unknown`) | P0 | T4.3 |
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
| H12 | Gifts, `Ag`, `AG` | Regalos de cuenta en la elección de personaje (`GameClient.java:2036`) | P1 | backlog |
| H24 | Gestos, `eU`, sentarse | Usar gestos (sentarse duplica la regeneración); el menú de actor los tiene deshabilitados desde el sprint 16 | P1 | backlog |
| H25 | `GDO` en el mundo | Dibujar los objetos del suelo y los del cercado (tras H13) | P1 | backlog |
| H26 | `Oa` en el mundo | Repintar el actor con los accesorios nuevos (tras H10) | P1 | backlog |
| H27 | `eUK` en el mundo | Animación del gesto del actor (tras H14) | P2 | backlog |
| H28 | `EW` en el mundo | Icono de artesano público sobre el actor (tras H07) | P2 | backlog |
| H29 | Cinematic, `GA;2` | Cinemáticas (molino del pueblo brigandino) | P2 | backlog |
| H30 | Debug, ItemSummoner, ItemSelector, MonsterAndLookSelector, `BaM`, `BW`, `BWK`, `BYA`, `BYI` | Consola y herramientas de MJ, `whois`, ausente e invisible (el canal `@` del chat cubre parte) | P2 | backlog |
| H31 | MovableContainerBar | Barras de accesos móviles (`MOVABLEBAR*` sin registrar, sprint 30) | P2 | backlog |
| H32 | `hud/Banner` | Barra rápida con iniciales en vez de iconos de hechizo y objeto (backlog del sprint 21); sin botón de montura (solo tecla D) | P2 | backlog |
| H33 | `hud/Chat` | Minimizar y maximizar, historial de privados, autocompletar nombres (acciones sin consumidor del sprint 30) | P2 | backlog |
| H34 | Smileys, `BS`, `cS` | Caritas del chat sobre la cabeza del personaje | P2 | backlog |
| H35 | Login y servidores | Enlaces «Crear una cuenta» y «¿Has olvidado la contraseña?» sin web; doble clic en «Jugar» manda dos `AX` (backlog del sprint 15) | P2 | backlog |
| H36 | AskYesNoIgnore | Peticiones de intercambio, grupo, gremio y duelo sin «Ignorar a este jugador» | P2 | backlog |
| H37 | `panels/guild`, `gA`, `gU`, `gF`, `gT`, `gf`, `gh`, `hG`, GuildHouseRights | Casas y cercados del gremio, teletransporte a ellos, defensa y retirada de recaudadores, aviso de ataque, rango y % de XP del miembro | P2 | backlog |
| H38 | ChooseFeed, ChooseItemSkin, `Of`, `Os`, `Ox`, `Ol`, `OCK` | Objetos vivos: alimentar, apariencia, disociar, bloquear | P2 | backlog |
| H39 | CrafterList, CrafterCard, `EJ`, `Ej`, `EW` C→S | Libro de artesanos y activar el modo público desde el oficio | P2 | backlog |
| H40 | MountAncestorsViewer, `Ew`, `Ro` | Árbol genealógico, pods de la montura en el intercambio, quitar objetos del cercado | P2 | backlog |
| H41 | Ventana de subida de nivel | No existe (`combat.hideLevelPopup` sin consumidor, sprint 30); el chat avisa | P2 | backlog |
| H42 | `fight/*` | Línea de turnos sin centrar la cámara, sin conmutadores de estados, ilustración e información de sprites; detalle de efectos del luchador (PlayerInfos) | P2 | backlog |
| H43 | FightChallenge, `Gd`, `Gf` | Mostrar el objetivo de un reto y marcar una casilla al equipo | P2 | backlog |
| H44 | SpellViewerOnCreate | Hechizos de la clase en la creación de personaje | P2 | backlog |
| H45 | `panels/dialog` | Respuestas sin etiqueta (Fin, Oficio, Boda): el servidor no las manda | P2 | backlog |
| H46 | `panels/options` | Cuatro opciones ocultas sin consumidor (transparencia, animaciones de pelea, ventana de nivel, censura) | P2 | backlog |
| H47 | StatsJob, `Apc`, `Apk` | Reiniciar características desde la ficha | P2 | backlog |
| H48 | Decraft, ItemViewer, ItemUtility | Vista propia de rotura (skill 181) y ficha de objeto desde el clic derecho | P2 | backlog |
| H49 | `panels/house` | Etiqueta de dueño sobre la puerta sin montar (backlog del sprint 24) | P2 | backlog |
| H50 | `FJ`, StringCourse | Ir junto a la pareja; nombre del actor al pasar el ratón | P2 | backlog |
| H51 | Acciones menores del mundo | `GA507` (skill sin objeto), `GA618`/`GA619` (boda), `GA906` (agresión), `GA909` (atacar recaudador), `GP` (modo JcJ), `GF`, `GDE`, `AC` (cambio de clase), `AR`, `OrM` S→C, `eD`, `eUE`; capa de misiones del mapa del mundo vacía | P2 | backlog |
| H52 | Capturas propias | Sin captura en modo réplica de apodo, cola y carga | P2 | backlog |
| H53 | Comparación con el Flash | HDV sin botón «Cerrar» en el pie; iconos de categoría de logros distintos | P2 | backlog |

Recuento: P0 13 (H01 a H03, H05 a H10, H13, H14, H54, H55), P1 15 (H04, H11, H12, H15 a H26) y P2 27 (H27 a H53). Ninguno necesita
más de un día salvo los P1 de mercantes (H21) y el taller seguro (H23), que son ventanas nuevas.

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
| `BS` C→S, `cS` S→C | P2 | H34 |
| `BW`, `BYA`, `BYI`, `BaM` C→S, `BWK` S→C | P2 | H30 |
| `gA`, `gU` S→C, `gF`, `gT`, `gf`, `gh`, `hG` C→S | P2 | H37 |
| `Of`, `Os`, `Ox`, `Ol` C→S, `OCK` S→C | P2 | H38 |
| `EJ` S→C y C→S, `Ej` S→C, `EW` C→S | P2 | H39 |
| `Ew` S→C, `Ro` C→S | P2 | H40 |
| `Gd` C→S, `Gf` S→C y C→S | P2 | H43 |
| `Apc`, `Apk` C→S | P2 | H47 |
| `FJ` C→S | P2 | H50 |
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

En esta máquina no hay cliente Flash. Las 33 pantallas `hecho` o `parcial` sin referencia tienen su fichero esperado en
`flashPending` de `fixtures/visual/parity/pairs.json` (`fixtures/visual/flash/panels/<id>.png`); el guion está en
`docs/visual-capture.md` §7. Ninguna bloquea T4: la comparación visual queda pendiente como en los sprints 15 a 31.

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
