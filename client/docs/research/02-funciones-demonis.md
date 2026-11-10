# 02. Funciones propias de Demonis que el cliente nuevo debe soportar

> Investigación del 9-oct-2026 para los sprints del cliente nuevo (TypeScript + PixiJS v8 + React en Electron, TCP en el proceso principal).
> Fuentes leídas: `Demonis/02-game/src` (Java), `Demonis/03-retro/heroes/*` (wrapper Héroes), `loader.swf` (cadenas y desensamblado AS2 con las utilidades del scratchpad), `Demonis/docs/screenshots/*.png`, `04-Management/Web/public/docs/*.html` y `changelog/index.html` (ya están en español).
> No se ha tocado nada dentro de `Demonis/`.

## 0. Cómo leer este documento

- **VERIFICADO (archivo:línea)**: lo he leído en el código. Las rutas Java son relativas a `Demonis/02-game/src/`. Las de Héroes, a `Demonis/03-retro/heroes/`. Ojo: los `.cjs`/`.js` de Héroes están **minificados en pocas líneas**, así que cito el **nombre de la función o del método**, no la línea.
- **VERIFICADO (loader AS2)**: lo he visto en el desensamblado de `heroes/client/loader.swf` o de `resources/app/retroclient/loader.swf`.
- **VERIFICADO (doc)**: sale de la documentación web de Demonis (`04-Management/Web/public/docs/<archivo>.html`). Describe la intención; no prueba el código.
- **INFERIDO**: deducción razonable que no he comprobado línea a línea. **Hay que confirmarlo con el oráculo (proxy TCP sobre el cliente Flash) antes de programarlo.**
- Convenciones de paquete: `C→S` = del cliente al servidor; `S→C` = del servidor al cliente. Todos los paquetes son texto AKS terminado en `\0`. `<enc>` = `URLEncoder.encode(…, UTF-8)` de Java (los espacios a veces salen como `+` y a veces como `%20`; lo indico en cada caso).
- **Regla para los sprints**: el renderer y los paneles React **nunca** parsean texto AKS. Cada paquete de este documento tiene que tener en `@demonis/protocol` un parser tipado, un ejemplo real y un test dorado.

---

## 1. Mapa del protocolo propio de Demonis (tabla maestra)

Despachador principal: `game/GameClient.java:211-331` (`parsePacket`, `switch (packet.charAt(0))`). Antes del switch hay dos filtros:

- `GameClient.java:190-194`: **VERIFICADO**. Mientras una transacción de Gladiatrool espera confirmación, el servidor **solo acepta `YGA|view`**. A cualquier otro paquete responde `BN` y lo ignora. Consecuencia para el cliente: tras una acción de Gladiatrool, no hay que mandar nada más hasta recibir `YGS|…`.
- `GameClient.java:196-209`: eventos automáticos (`AUTO_EVENT`): pueden consumir paquetes antes del despacho normal.

| Prefijo | Sentido | Función | Handler (VERIFICADO) |
|---|---|---|---|
| `Y…` | C→S | Familia privada de Demonis | `GameClient.java:284-286` → `parseDemonisClientPacket` `:381-492` |
| `YFM\|` | C↔S | Forjamagia moderna | `GameClient.java:389` → `feature/maging/ModernFmRuntime.java:42-64` |
| `YCF\|` | C↔S | Fabricación con bolsa y banco (sprint 48, H58) | `GameClient.java:393` → `feature/craft/BankCraftRuntime.java:50-93` |
| `YPR\|OPEN` / `YPR\|STATE` | C→S | Prestigio | `:387` → `feature/prestige/PrestigeRuntime.java:45-48` |
| `ZPR\|S\|…` / `ZPR\|C\|…` | S→C | Prestigio (estado / catálogo) | `PrestigeRuntime.java:41-42` |
| `YGA\|…` / `YGS\|…` | C→S / S→C | Gladiatrool | `:388` → `feature/gladiatrool/GladiaProtocol.java:18-39` |
| `YHV\|` | C↔S | HDV «Mis ventas» | `:389` → `feature/hdv/HdvHistoryProtocol.java:15-33` |
| `YHM\|` | C↔S | HDV «Estadísticas» / ventas filtradas | `:390` → `feature/hdv/HdvMarketProtocol.java:47-71` |
| `YIS\|` | C↔S | Pestaña «Panoplia» de la ficha de objeto | `:391` → `object/ItemSetPreview.java:15-58` |
| `YHQE1` | C→S | Activa el modo Héroes en **esa** conexión | `:392` (pone `heroQuestClient=true`) |
| `YHT\|` | C↔S | Héroes: lectura del equipo y acciones dirigidas | `:393` → `feature/heroes/HeroTeamProtocol.java:18-38` (**ignorado si antes no llegó `YHQE1`**) |
| `YHQ\|` | C↔S | Héroes: sincronizar misiones de PNJ | `:394` → `feature/heroes/HeroQuestSync.java:115-166` (también exige `YHQE1`) |
| `YAC` | C→S | Cancelar el Autopilot | `:396-412` |
| `YAM\|<groupId>` | C→S | «Atacar» un grupo de monstruos concreto | `:414-435` |
| `YAM\|<id,id,…>` | S→C | Grupos con archimonstruo en el mapa | `feature/archimonster/ArchimonsterMarkerManager.java:34-48`; enviado en `common/SocketManager.java:361,567-586` |
| `YAP\|x\|y` | C→S | Autopilot a coordenadas (mapa M o minimapa) | `:437-453` |
| `YED\|<dir>` | C→S | Cruzar el borde del mapa (barras de navegación) | `:455-461` |
| `YEQ` / `YEM\|…` | C→S / S→C | Pedir las salidas de borde accesibles | `:463-466`, `:528-549` |
| `YDQ` / `YDS\|id` / `YDR` / `YDC\|…` | C→S / S→C | Doble clase | `:468-491`, `:498-522` |
| `ZHA\|…` | S→C | Logros (lista, detalle, recompensas, seguidos, contador) | `feature/achievements/AchievementRuntime.java:177-242` |
| `BM*\|.succes …\|` | C→S | Logros (comando de chat) | loader AS2 `'BM*\|.succes '`; servidor `AchievementRuntime.java:202-219` |
| `x?` | C→S | QuickSets 1.43.7 (`xE/xS/xL/xD`) | `GameClient.java:300-302` → `parseNativeRapidStuff` `:1362-1394` |
| `xC<n>\|<icon>\|<name>` | S→C | QuickSet guardado o borrado | `GameClient.java:1393,1403`; al entrar: `SocketManager.java:205-208` |
| `OrA/OrM/OrR` | C↔S | Barra de accesos rápidos de objetos (`inventory_shortcuts`) | `GameClient.java:8525-8597` |
| `X?` / `Z?` | C→S | Bestiario antiguo, QuickSets antiguos, títulos, mercaderes | `GameClient.java:290-299` → `parseMapPacket` `:970-1011` |
| `XE/XF/XR/Xr` | S→C | Bestiario **antiguo** por paquetes (el actual no los usa) | `GameClient.java:1662,1685,1718,1760` |
| `w?` | C→S | Panel de tienda/puntos heredado de Demonis 1.34 | `GameClient.java:287-289` → `parsePanel` `:588-…` |
| `Gm<id>` / `Gm<id>;<cell>` | C→S | Colocación: intercambiar posición / mover a un personaje controlado | `GameClient.java:6404-6433` → `fight/Fight.java:4235-4266` |
| `SC`, `AB…`, `AI<id>`, `Aa<id>`, `SL…`, `SLA…`, `XC…` | S→C | **Cambio de control** (OneWindows, invocación controlada, compañero) | `fight/Fight.java:1956-1986, 2030-2055`; `SocketManager.java:2950,3003,3037,3067,3127` |
| `HS` / `HS<ticket>` | C→S / S→C | Cambiar de personaje sin pasar otra vez por la contraseña | `GameClient.java:311-317, 567-586` |
| `k…`, `z…` | C→S | Koliseo / zonas-Almanax: **no-op** | `GameClient.java:303-308, 551-555` (métodos vacíos) |
| Rareza en objetos | S→C | Efecto ficticio `f186#<64..67>#0#0#0d0+0` y campo `~rarity` | `object/GameObject.java:867-883, 897-902` |

**INFERIDO**: el loader sabe parsear `YHV|`, `YHM|`, `YIS|`, `YGS|`, `ZHA|`, `ZPR|`, `YFM|`, `OrA`, `xE/xS/xL/xD` y `AI` (aparecen como cadenas en `loader.swf`). `XE/XF/XR/Xr/xC/XC/Aa` **no** aparecen como cadena completa; el AS2 despacha por letras, así que eso no prueba que no se usen. Hay que confirmarlo con el oráculo.

---

## 2. MODO HÉROES (objetivo principal)

### 2.1 Qué hace para el jugador

Se juegan **hasta 8 cuentas en una sola ventana**, contando la principal. Cada cuenta tiene su propio login, su conexión TCP, su mapa, su chat y su combate. Se pasa de un personaje a otro con atajos o con el panel. En combate, la vista salta sola al héroe al que le toca jugar. Hay además un panel de equipo: agrupar, nombrar maestro, botín al maestro, seguimiento a pie, equipos rápidos, consumibles, transferir objetos entre héroes, misiones, características y hechizos.

Captura: `Demonis/docs/screenshots/mode-heros.png`. A la izquierda, el chat; en el centro, el juego; a la derecha, un panel «Héros» de unos 820 px con una tarjeta por personaje. Cada tarjeta muestra:
- retrato, nombre, «Monde», clase, nivel y mapa;
- botones Afficher / Déconnecter / Retirer;
- la casilla «Sélection pour les actions» y las etiquetas «Compte principal · Personnage consulté · Maître prévu»;
- barras de PV, energía y pods, kamas y coordenadas;
- «Sans suivi» y «Hors combat»;
- botones Maître y Ouvrir….

**Límite de 8**: `app-main.cjs` crea `new HeroesSessions({limit:8,…})` y `profile-slots.json` tiene 8 claves (`primary-1`, `secondary-2` … `secondary-8`). **VERIFICADO.**

### 2.2 Cómo funciona hoy

**VERIFICADO**, leído en `app-main.cjs`, `game.js` y `session-manager.cjs`.

- Es un Electron 11 con PepperFlash. Hay una `BrowserWindow` y **un `BrowserView` por cuenta**. Cada vista carga `game.html` y `game.js`, que meten un `<object id="flashGame">` con `preloader.swf`. Ese preloader carga el `heroes/client/loader.swf` parcheado.
- **Cada cuenta es un Flash independiente con su propio socket TCP**. El TCP lo abre Flash, no Node. Cada cuenta tiene además su propio perfil Pepper (`session.fromPartition('persist:heroes-<profileKey>')`), así que logins, contraseñas recordadas y SharedObjects van separados por cuenta.
- El host **nunca lee ni manda paquetes de juego**. Se comunica con cada Flash por `ExternalInterface`:
  - de Flash al host: `window.demonisHeroesEvent(data)`, que llega por IPC a `heroes:event`;
  - del host a Flash: `executeJavaScript('document.getElementById("flashGame").heroesXxx(…)')`.
- Los parches AS2 del loader (`team-bridge.as`, `quest-bridge.as`, `team-refinements.as` y otros solo compilados) añaden los callbacks: `heroesWorld`, `heroesTeam`, `heroesTeamBag`, `heroesTeamLabels`, `heroesQuestSync`, `heroesProgress`, `heroesSheet`, `heroesInventory`, `heroesTransfer`, `heroesPortrait`, `heroesVisualDiagnostic`, `heroesItemIcons`, `heroesTeamCommand`, `heroesAudio`, `heroesPreferences`, `heroesResume`, `heroesDisconnect`, `heroesViewState` y `heroesChat*`. **VERIFICADO (lista blanca de `adapter.rpc` en `app-main.cjs::makeContext` y cadenas del loader).**
- El panel Héroes es HTML (`panel.html`/`panel.js`) en otro `BrowserView` encima del juego, a la derecha (`Math.min(820,width)`). Ocupa toda la ventana en el modo «Progression». Habla con el host por `ipcMain.handle('heroes:command')`.

**Consecuencia para el cliente nuevo.** Con TypeScript + TCP en el proceso principal desaparece toda la capa `ExternalInterface`. Cada `HeroSession` es un socket con su estado ya parseado. Los «eventos» que hoy saca Flash se derivan **directamente de los paquetes** (ver 2.4). Lo que hay que conservar es la **lógica del host**: gestor de sesiones, cola de turnos, atajos, planes de equipo, seguimiento y transferencias.

### 2.3 Modelo de sesiones (`session-manager.cjs`, clase `HeroesSessions`): VERIFICADO

**Fila por sesión**: `{id, profileKey, label, primary, adapter, epoch, sequence, status:'disconnected'|'connecting'|'connected', character:{id,name,classId,level,prestige,portraitId,map}|null, fight:boolean, turn:{actorId,sequence}|null}`.

**Estado global**: `enabled` (modo Héroes activo), `autoSwitch` (por defecto `true`), `locked` (bloquear la vista), `activeId` (sesión visible), `lastConsultedId`, `servingId` (sesión cuyo turno se está mostrando) y `queue` (sesiones con turno pendiente).

| Método | Regla exacta |
|---|---|
| `attachPrimary` | Sesión principal: epoch 1 y `connecting`. Pasa a ser `activeId`. |
| `add(label)` | Requiere `enabled`, `size < limit`. **Añadir no conecta.** |
| `connect(id,{resume,background,expectedCharacter})` | Solo si está `disconnected`. Sube `epoch`. Si `background` es falso, la selecciona. Si hay error: vuelve a `disconnected`, sube `epoch` y emite el aviso `connection-error`. **No reintenta.** |
| `select(id)` | Muestra esa sesión y oculta y silencia las demás. Guarda `lastConsultedId`. Si la sesión tiene turno, `servingId = id`. |
| `receive(id,epoch,event)` | Descarta el evento si el `epoch` no coincide o si `sequence <= row.sequence`. Tipos aceptados: `character`, `prestige`, `world`, `fight-start`, `fight-end`, `turn-start`, `turn-end`, `disconnect`. |
| `turn-start` | Primero limpia el turno anterior de esa sesión. Si `controllable===true`, guarda `row.turn={actorId}`, mete la sesión en `queue` y emite el aviso `turn-active`. |
| `turn-end` | Si el `actorId` coincide, limpia el turno: lo saca de `queue` y anula `servingId` si era esa sesión. |
| `fight-end` | `fight=false`, limpia el turno y pone `returnPrimaryPending=true`. |
| `_dispatch()` | (1) Si `returnPrimaryPending`, no está `locked` y **ninguna** sesión conectada sigue en combate → selecciona la principal. (2) Si `enabled && autoSwitch && !locked && !servingId` → selecciona la primera sesión viva de `queue`. |
| `disconnect` / `remove` / `disable` | `disable` desconecta todas las secundarias y conserva el equipo. `remove` no admite la principal. |
| `snapshot().sessions[].state` | `Déconnecté`, `Tour actif` (su turno y es la que se muestra), `Tour en attente`, `Combat`, `En attente` o `Monde`. |

Avisos del host (`app-main.cjs`, `manager.on('notice')`):
- `turn-active` → «À vous de jouer: <nombre>»; cambia el título de la ventana y la hace parpadear (`flashFrame`) si no tiene el foco.
- `fight-start`, `fight-end`, `disconnected`, `connection-error`. Se guardan los últimos 5.

### 2.4 De qué paquetes salen los eventos de sesión

Así lo hace hoy el parche AS2. **VERIFICADO (loader AS2)**, desensamblado de `heroes/client/loader.swf`, bloque `root/f0`, que envuelve los prototipos de `dofus.aks.Game` y `dofus.aks.extend.GameIn`.

| Evento | Hoy (AS2) | En el cliente nuevo: derivar de |
|---|---|---|
| `character` | `DemonisHeroes.character(api)` al entrar al juego. Datos: `characterId, name, classId, level, prestige, portraitId, map` | Selección de personaje + primer `As…` (stats) + primer mapa (`GDM`). Prestigio: `ZPR\|S` |
| `world` `{map}` | Se envuelve `Game.onMapLoaded`; emite si `Basics.inGame` | Mapa cargado (`GDM` + `GDK`) |
| `fight-start` | `Game.onJoin` | `GJK…` |
| `turn-start` `{actorId, controllable}` | `Game.onTurnStart`. `actorId = Game.currentPlayerID`; `controllable = Player.isCurrentPlayer && !Game.isSpectator` | `GTS<id>\|…`: `controllable = (id === miIdDeLuchador) && !espectador`. **INFERIDO**: si el servidor acaba de pasarme el control de una invocación (`AI<id>`/`Aa`, ver §3.17), ese id también debe contar como mío |
| `turn-end` `{actorId}` | `Game.onTurnFinish(data)` | `GTF<id>` |
| `fight-end` | `GameIn.onEnd` | `GE…` |
| `prestige` | Al recibir `ZPR\|S` | `ZPR\|S` (§3.13) |
| `disconnect` | El renderer muere o la conexión se cierra | Socket cerrado |

### 2.5 Atajos de teclado

**VERIFICADO (`comfort-settings.cjs`, `defaults`, `clean`, `match`).**

| Acción | Atajo por defecto | Notas |
|---|---|---|
| Personaje siguiente / anterior | `Alt+Right` / `Alt+Left` | Recorre solo las sesiones vivas (`cycle`) |
| Último consultado | `Alt+Up` | Va a `lastConsultedId` |
| Volver al maestro | `Alt+Down` | `worldFollow.consultLeader()`: el maestro confirmado; si no hay, el previsto; si tampoco, la principal |
| Hueco 1…8 | `Alt+1` … `Alt+8` | Hueco vacío o desconectado = no hace nada |
| Consultar desde un retrato del grupo | `Ctrl` + clic en el retrato | Configurable: `Ctrl`, `Alt`, `Shift` o `disabled`. El clic normal sigue abriendo el menú nativo |
| Abrir el panel Héroes | `Alt+H` (reservado, no editable) | `Esc` cierra el panel |

Validación de un atajo: expresión regular `^(?:(?:Ctrl|Alt|Shift)\+)+(?:[A-Z0-9]|F1..F12|Left|Right|Up|Down|PageUp|PageDown|Home|End)$`. No se admiten duplicados (comparación canónica, sin distinguir mayúsculas). Una cadena vacía desactiva el atajo. Se guarda en `heroes-controls.json`. Los atajos solo funcionan cuando la ventana tiene el foco, **también desde el chat**. Las teclas que no son de Héroes siguen yendo al juego.

### 2.6 Audio, foco y opciones compartidas: VERIFICADO

- **Audio**: la música sale **solo de la principal** y sigue sonando al cambiar de vista. Los efectos y el ambiente salen de la sesión visible. Hoy se hace con `webContents.setAudioMuted(!primary && value)` más `heroesAudio(primary,selected)` en Flash. En el cliente nuevo: un único `AudioManager` con dos buses (música = principal, SFX = activa).
- **Foco**: al cambiar de sesión, el foco del teclado va al juego sin simular ningún clic (`view-lifecycle.cjs::focusGameView`).
- **Opciones y atajos del juego compartidos**: lo que se cambia en la sesión visible se aplica a todas y se guarda en `shared-preferences.json`. Solo pasan las claves de una lista blanca, `OPTION_KEYS` en `shared-preferences.cjs`, que incluye las propias `DemonisHideFightResult`, `DemonisHideLevelPopup`, `DemonisFightCreatures` y `FightAnimations`. Los atajos nativos se validan como `/^[A-Z0-9_]{1,80}_(MAIN|ALT)$/` con forma `{s,a,k,c,i}`. **Nunca** se comparten cuentas, contraseñas, servidor ni personaje.

### 2.7 Persistencia en disco del host: VERIFICADO

| Archivo | Contenido | Límites |
|---|---|---|
| `saved-team.json` | `{version:1, schemaRevision:2, slots:[{profileKey,label}], compositions:[…]}` | `roster-store.cjs`: hasta 20 composiciones, 8 miembros, 16 asociaciones QuickSets y 16 subgrupos |
| Composición | `{name≤60, members:[{profileKey,character,label}], master, quickSets:[{label,sets:[{profileKey,character,label,name}]}], groups:[{name≤40,members}], loot:boolean, autoSwitch:boolean}` | La principal tiene que estar incluida (`team-compositions.cjs::save`) |
| `team-preferences.json` | `{version:1, selected:[{profile,character}], master, groups, loot, follow:{enabled,resume,formation,graphics,members:[{profile,character,enabled}]}}` | `formation ∈ compact\|circle\|spread\|line\|cross`; `graphics ∈ complete\|light\|performance\|legacy` |
| `heroes-controls.json` | Atajos (§2.5) | (ninguno) |
| `shared-preferences.json` | Opciones y atajos nativos compartidos | Lista blanca |

**Credenciales**: Héroes **no** guarda contraseñas. Las recuerda el login nativo de cada perfil Flash. En el cliente nuevo hay que decidir dónde guardarlas (recomendado: `safeStorage` de Electron, una entrada por `profileKey`). Es una **duda abierta** (§6).

### 2.8 Panel Héroes (UI actual): VERIFICADO (`panel.html`, `*-panel.js`) + captura

Pestañas: **Equipo · Inventarios · Características · Hechizos · Atajos**, más una paginación de fichas.

1. **Equipo**:
   - *Conexiones y ajustes* (plegable): «Activar modo héroes», «Añadir una cuenta», casilla «Cambiar solo al empezar mi turno» (= `autoSwitch`) y casilla «Bloquear un rato el personaje que se ve» (= `locked`).
   - *Listo para salir*: desplegable Maestro, casilla «Botín al maestro» y botón **«Preparar la selección»**, con su mensaje y la lista de resultados por personaje.
   - Lista de tarjetas (`#sessions`): ver la captura.
   - *Herramientas* (plegable): composiciones, subgrupos, plan dirigido, QuickSets, consumibles, sacos y diario.
   - *Navegación y seguimiento* (`world-panel.js`): formación ilustrada, modo gráfico, reanudar, «Reunir a pie», «Agrupar en este mapa».
   - *Diagnóstico*.
2. **Inventarios**: selectores «Quién da» / «Quién recibe» / «La invitación la manda» (Quien recibe o Quien da), botón Actualizar, búsqueda, categoría y orden (nombre, nivel, cantidad o rareza; ascendente o descendente). Rejilla paginada con casillas y cantidades; «Marcar todo (filtro)» / «Quitar la marca»; botón «Enviar lo marcado». Además hay una búsqueda cruzada en todos los sacos (`team-bags-panel.js`).
3. **Características / Hechizos** (`progression-panel.js`): hasta 4 fichas de características o 2 listas de hechizos por página, según el ancho.
   - En características, `+` (con `Shift+clic` se pide una cantidad de 1 a 10 000) y reset que conserva o reinicia todo.
   - En hechizos, búsqueda, filtro de origen (todos, clase principal, secundaria o comunes), filtro de nivel (todos, se pueden subir, ya subidos, al máximo) y botones `+`/`−` por hechizo, ordenados por el nivel en que se desbloquean.
4. **Atajos**: los campos de §2.5 y la nota sobre el audio.

### 2.9 Equipo: lectura y acciones dirigidas: protocolo `YHT` y `YHQ`

**Requisito previo**: cada conexión Héroes manda **`YHQE1`** una vez al entrar al juego (`quest-bridge.as`: `h.character` → `api.network.send("YHQE1")`). Sin él, el servidor ignora `YHT|` y `YHQ|` (`GameClient.java:397-399`). **VERIFICADO.**

**C→S**: **VERIFICADO**: `team-bridge.as`, `team-refinements.as` y `HeroTeamProtocol.java:18-38`.

```
YHT|<uuid36>|read                                   → foto del estado (como mucho una cada 400 ms; si va más rápido, se ignora sin respuesta)
YHT|<uuid36>|quests|<token>|<page>                  → diario de misiones paginado (token vacío en la página 0)
YHT|<uuid36>|sets                                   → QuickSets del personaje
YHT|<uuid36>|consumables                            → consumibles permitidos
YHT|<uuid36>|<accion>|<seq>|<arg1>[|<arg2>]         → acción; seq crece por conexión; args con escape() de AS2 y URLDecoder en el servidor
   accion ∈ grant | group | follow | travel | unfollow | loot-on | loot-off | quickset | consume | world-follow
```

Límites:
- En el cliente: `packet.length ≤ 2048`; como mucho 16 peticiones pendientes; caducan a los 10 s; las acciones no se mandan en combate (`Game.isFight`).
- En el servidor: `packet.length ≤ 2048` y uuid `[0-9a-f-]{36}`.

**S→C**: `YHT|<uuid36>|<json>`. `<json>` va **sin codificar** (Jackson `writeValueAsString`). El parche AS2 (`team-bridge.as`) separa la respuesta en el **primer `|` después de `YHT|`** y guarda el resto tal cual. Respuesta máxima: 65 536 caracteres. Si algo falla: `{"error":"…"}`.

Foto `read`: **VERIFICADO**, `HeroTeamProtocol.java:45-77`:
```json
{"character":"123","name":"Mully","level":133,"observedAt":1759999999999,"hp":1176,"hpMax":1176,
 "energy":7466,"energyMax":10000,"pods":10235,"podsMax":11191,"kamas":"3042378","job":null,
 "map":{"id":7438,"x":6,"y":-24},"group":[101,102],"chief":101,"master":101,
 "worldManaged":true,"worldFollowing":true,"cell":284,"worldBusy":null,
 "fight":null,"pa":null,"pm":null}
```
En combate, `fight` vale `{id:<uuid por combate>, state, actor, next, spectator, dead, actorInfo:{id,name,summon,dead}, nextInfo, disconnected, carried, carrying}`, y `hp`, `hpMax`, `pa` y `pm` pasan a ser los del luchador.

Resultado de una acción: `HeroTeamActions.java:28,36-65`: `{"character":"123","status":"confirmed|already|refused|uncertain|partial","message":"…"}`.
- `grant` añade `"grant":"<uuid>"`.
- `sets` añade `"sets":[{"number":0..9,"name":"…","fingerprint":"<sha256 hex>"}]` (`HeroTeamActions.java:120-123`).
- `consumables` añade `"items":[{"id":"guid","template":468|580,"name":"…","quantity":n}]`.
- `consume` añade `consumed`, `hp` y `energy` (`GameClient.java:1307-1318`).
- `quickset` devuelve el balance de los 17 huecos (`GameClient.java:1268-1298`).

**Protocolo de autorización** (`HeroTeamActions.java:66-119`). Así se evita que la misma IP baste para controlar a otro:
1. El **maestro** manda `YHT|<uuid>|grant|<seq>|<accion>|<id1,id2,…>`, con `accion ∈ group|follow|travel|unfollow|loot-on|loot-off` y entre 1 y 8 ids. Recibe un `grant` que **vale 30 s**.
2. **Cada destinatario**, desde **su propio socket**, manda `YHT|<uuid>|<accion>|<seq>|<grant>`. El servidor comprueba: grant vigente, misma acción, que el destinatario esté en el grant (se consume), que el maestro esté disponible, **misma IP**, y el mismo grupo (salvo para `group`).
3. Qué hace cada acción:
   - `group`: crea el grupo o se une a él. Manda `PCK/PL/PM` a los dos.
   - `travel`: `teleport` al mapa y la celda del maestro, solo si ninguno tiene `cantTP`, no está en mazmorra y la celda es transitable.
   - `unfollow`: quita al personaje del maestro anterior.
   - `follow`: mismo mapa obligatorio; el personaje pasa a esclavo del maestro (`setSlaveLeader` + `addSlave`).
   - `loot-on` / `loot-off`: botín redirigido al maestro.

Flujo «Preparar la selección» (`team-actions.cjs::run`). Las etapas son `['group','travel','unfollow','follow', loot ? 'loot-on' : 'loot-off']`. En cada etapa, primero el `grant` del maestro y después la acción de cada destinatario. El plan caduca a los 60 s. **No se repite nada automáticamente.** Un resultado `uncertain` bloquea a ese personaje.

Alternativa más antigua: el botón llamaba a `heroesTeamCommand`, que manda los comandos de chat `.groupe` → `.tp` → `.maitre` (y `.ipdrop` si se pide), con 1 s entre uno y otro. **VERIFICADO**: `team-preparation.cjs` y el loader (`api.network.Chat.send(cmd,"*",{items:[]})`, es decir, un `BM*|<cmd>|` nativo). Sigue disponible.

**Sincronizar misiones de PNJ** (`HeroQuestSync.java`, `quest-sync.cjs`):
- S→C `YHQ|<charIdOrigen>|<ticket uuid>` llega a la **principal** cuando un diálogo con un PNJ inicia, avanza o termina una misión (`perform`, `:115-140`).
- El host lo reenvía a las secundarias conectadas que no están en combate. Cada una manda C→S `YHQ|<charIdOrigen>|<ticket>`.
- El servidor (`replay`, `:141-166`) exige: misma IP, mismo mapa, el PNJ presente, el personaje libre, ticket de menos de 30 s y un solo uso por personaje. Entonces repite el diálogo del secundario con **sus propios** requisitos y recompensas.

### 2.10 Seguimiento en el mundo (1.8.59): VERIFICADO (`world-follow.cjs`, `HeroTeamActions.java:50-56`)

- Preferencia por conexión: `YHT|…|world-follow|<seq>|1|0|legacy` (`setHeroWorldFollowing` y `setHeroWorldLegacyFollowing`, `client/Player.java:380-387`).
- Con `1` (seguimiento gestionado), **el cliente de cada seguidor camina por sí mismo**. Cuando el maestro anuncia una ruta (`heroes-world` con `kind:'route'`), el host pide a cada seguidor `heroesWorld('move', {map, anchor:cellDestinoMaestro, slot:index, formation, reserved:[celdas ocupadas], exit, start})`.
- El parche Flash elige una celda libre según la formación, calcula el camino nativo y manda **su propio `GA001`**. Los seguidores salen con 45 ms de diferencia. Si no hay confirmación en 20 s, el seguidor queda en «Suspendido: resultado incierto».
- Con `0` o `legacy`, el servidor sigue arrastrando a los esclavos con teletransporte al cambiar de mapa: `other/Action.java:331-351` y `:868-880` (se saltan los esclavos con `usesHeroWorldFollowing()`).
- Cuándo se suspende un seguidor: combate o espectador, muerte, intercambio, banco, diálogo, interfaz incompatible, acción nativa en curso. Si `follow.resume=true`, se reanuda cuando acaba la ocupación. **Nunca** se repite un rechazo.
- Modos gráficos (solo afectan a lo que se ve):
  - `complete`: caminar o correr de forma nativa;
  - `light`: los seguidores siempre corren;
  - `performance`: en la vista del observador solo se ve la posición final;
  - `legacy`: sin caminar en el mismo mapa.
- **Para el cliente nuevo** es más sencillo que hoy: el host tiene directamente el estado de todas las sesiones. El pathfinding de la formación se hace en TypeScript y cada sesión manda su `GA001` y su `GKK`.

### 2.11 Transferir objetos entre héroes: VERIFICADO (`inventory-transfer.cjs::runBatch`)

Requisitos: los dos en el mismo mapa, fuera de combate y sin intercambio abierto. Objetos no equipados (`position === -1`) e intercambiables; sin kamas.

Secuencia, con espera activa cada 200 ms y como mucho 40 intentos por etapa:
1. `reset-error` en los dos.
2. Invitación desde el donante o el receptor (elección del usuario). Hace falta porque el servidor impide invitar a miembros del staff.
3. Esperar a que ambos tengan `exchange.peer` igual al otro.
4. `accept` desde el otro lado y esperar a que el intercambio esté `open` en los dos.
5. Por cada pila: `add` y esperar a que el contenido coincida exactamente en los dos lados.
6. `ready` del donante, esperar, y `ready` del receptor.
7. Esperar el cierre con `success` en los dos.
8. Si algo falla: `cancel` en los dos y se guarda `heroes/inventory-diagnostic.json`.

**INFERIDO**: en paquetes nativos esto es `ER1|<id>` (petición), `EA` (aceptar), `EMO+<guid>|<qty>` (añadir), `EK` (listo) y `EV` (cancelar). El despacho está en `GameClient.java:3192-3236`, pero no he comprobado el formato exacto de cada uno.

### 2.12 Soporte del servidor para multicuenta (comandos y modelo maestro-esclavo)

| Comando (chat `BM*\|.cmd\|`) | Qué hace | Archivo:línea (`command/CommandPlayer.java`) |
|---|---|---|
| `.groupe` | Invita y agrupa a todos los personajes conectados **con la misma IP** (hasta 8) | `:992-1050` |
| `.tp` | Teletransporta al grupo con la misma IP al mapa y la celda propios (falla con `cantTP`, en mazmorra o si alguno está en combate) | `:1052-1098` |
| `.maitre` | Necesita grupo; quien lo usa no puede ser esclavo. Los miembros con la misma IP, en el mismo mapa y sin combate pasan a esclavos: `setSlaveLeader`, `PlayerList1.add` y `teleport` | `:1336-1403` |
| `.multi` | `.groupe` + `.tp` + `.maitre` + **activa `oneWindows`** | `:177-364` |
| `.onewindows` | Activa o desactiva el control de los turnos de los esclavos desde la ventana del maestro (solo fuera de combate) | `:816-835` |
| `.ipdrop` | El maestro recibe el botín de los esclavos (activa o desactiva) | `:800-815` |
| `.noitems` / `.noblackitems` | Sin drops / sin drops fuera de panoplia (maestro o solo) | `:836-866` |
| `.getmaster` / `.getslave` / `.resetmaitre` | Disuelve los esclavos (`disposeSlavery`) | `:868-902` |
| `.pass` / `.slavepass` | Pasar turno automático (propio o de los esclavos) | `:1405-1415`, `:1427-1444` |
| `.controlinvo` | Controlar las invocaciones propias | `:1416-1426` |

Modelo: **VERIFICADO**:
- `Player.PlayerList1` = esclavos y `getSlaveLeader()` = maestro (`client/Player.java:405-436`).
- Los esclavos entran solos en la pelea del maestro: `area/map/GameMap.java:1787-1810` y `game/GameClient.java:7069-7092`.
- `Party.isWithTheMaster` (`client/other/Party.java:106-109`) solo se usa en código **comentado**. El seguimiento de grupo de StarLoco que repetía las acciones del maestro está **desactivado** (`GameClient.java:6472-6481`).

**OneWindows**: **VERIFICADO**, `fight/Fight.java:1956-1986`. Si `master.oneWindows` está activo y le toca a un esclavo, el servidor manda **al socket del maestro**: `SC`, `AB…` (identidad del esclavo), `AI<fighterId>`, las stats del esclavo, `GM` del luchador, objetos de clase, `Aa<playerId>`, `SL…` y `XC…`. Al terminar, `ResetOneWindow` (`:1984-2010`) restaura al maestro. Las acciones del maestro durante ese turno se mandan al luchador controlado (`GameClient.java:6588-6607`).

**La doc de Héroes manda NO usar `.onewindows` con Héroes** (`docs/heroes.html`, «Heroes no necesita .onewindows»): **VERIFICADO (doc)**.

**Recomendación para el cliente nuevo**:
- **v1**: un socket por héroe, y cada héroe juega su turno desde su propio socket. Cambio de vista automático con la cola de §2.3, como hoy.
- **El protocolo de «cambio de control» hay que implementarlo igual** (§3.17), porque lo usan las invocaciones controladas y los compañeros.
- OneWindows queda como opción avanzada para más adelante.

### 2.13 Dificultad y reparto (Héroes)

| Pieza | Lógica | Dificultad | Quién |
|---|---|---|---|
| `SessionHost` en main (N sockets, epoch, reconexión sin bucles) | Cliente (host) | Media | SWE-2 con tests de contrato |
| `HeroesSessions` (cola de turnos, autoSwitch, lock, volver a la principal) | Cliente, puro | Media. Es lógica pura, así que es ideal para tests unitarios | SWE-2; portar las reglas de §2.3 con tests tabla por tabla |
| Atajos y foco | Cliente | Baja | SWE-2 |
| Panel Héroes (tarjetas, pestañas, React) | Cliente: solo pinta y manda comandos | **Alta en UI** (muchos estados) | **Opus/Sonnet** |
| `YHT` / `YHQ` (parsers, planes con grant, reintentos prohibidos) | Servidor manda; el cliente orquesta | Media | SWE-2 el protocolo; Opus la orquestación de los planes |
| Seguimiento a pie con formaciones | Cliente (pathfinding) | Alta | Opus |
| Transferencia de inventario (máquina de estados del intercambio) | Servidor manda | Media-alta | Opus |
| Audio en dos buses | Cliente | Baja | SWE-2 |

---

## 3. Ficha por función

Formato fijo de cada ficha: **Qué hace · Captura · Paquetes · UI actual · Assets · Lógica · Dificultad · Reparto.**

### 3.1 Doble clase (clase secundaria)

- **Qué hace**: elegir una segunda clase (histórica o moderna) cuyos hechizos se añaden al grimorio. Al quitarla se devuelven los puntos de hechizo. Solo fuera de combate.
- **Captura**: `classes-secondaires.png`. Ventana «Classe secondaire»:
  - banda «Principale: … / Secondaire: …»;
  - pestañas Historiques/Modernes con la lista de clases a la izquierda;
  - a la derecha, ficha con retrato, «Spécialité», botones Présentation / Sorts y lista de hechizos paginada de 3 en 3 («Rang 1 · Niv. 1», con la descripción al pasar el ratón);
  - pie «Secondaire actuelle» y botón «Retirer la classe secondaire» (pide confirmación).
- **Paquetes**: **VERIFICADO**, `GameClient.java:473-535`:
  - C→S `YDQ` → S→C `YDC|<clasePrincipal>|<claseSecundaria 0=ninguna>|<ids permitidos separados por coma>`. Ejemplo: `YDC|9|0|1,2,3,4,5,6,7,8,10,11,12,21,22,23,24,25,26,27`. La lista está vacía si `DUAL_CLASS_ENABLED=false`. Excluye pares prohibidos (`DUAL_CLASS_FORBIDDEN_PAIRS`, `DualClassManager.java:233-248`) y la propia clase.
  - C→S `YDS|<classId>` → `chooseSecondaryClass` (`DualClassManager.java:43-65`) → `SL…` (lista de hechizos), mensaje en el chat y `YDC|…`.
  - C→S `YDR` → `removeSecondaryClass` (`:71-102`) → `SL…`, `As…` (stats), mensaje y `YDC|…`.
  - También por chat: `.dualclass [id]` (`CommandPlayer.java:125-140`).
  - Ids de clase: 1-12 Retro y 21-27 modernas (`feature/modernclass/ModernClassRegistry.java:20-26`).
- **UI actual**: AS2 del `loader.swf` (cadenas `demonisDualClass*`, `DEMONIS_DUAL_OPEN_1559`). Se abre desde el menú unificado «+». El grimorio nativo tiene un filtro de clase secundaria y un botón `−` (`bouton_moins`) para bajar de nivel un hechizo.
- **Assets**: `demonis/classes/*.jpg` (19 retratos), `demonis/images/personnage/{logos,portraits,portraits-carousel}/*`, `demonis/commands/buttons/dualclass.png` y `demonis/ui/bouton_{precedent,suivant,moins}.*`.
- **Lógica**: en el servidor. El cliente pinta y pide confirmación. Los hechizos de cada clase salen de la lista de hechizos y del catálogo del cliente (**INFERIDO**: `spells_xx.swf` de lang más un registro moderno).
- **Dificultad**: media en UI, baja en protocolo. **Reparto**: el protocolo y el store a SWE-2; el panel a Opus/Sonnet.

### 3.2 Clases modernas (Roublard 21, Zobal 22, Steamer 23, Eliotrope 24, Huppermage 25, Ouginak 26, Forgelance 27)

- **Qué hace**: siete clases nuevas, jugables como principal o secundaria, con 22 hechizos cada una (154 en total) y mecánicas propias:
  - Roublard: bombas, muros, Roublabot;
  - Zobal: 3 máscaras;
  - Steamer: 3 torretas;
  - Eliotrope: red de 4 portales;
  - Huppermage: estados y runas;
  - Ouginak: Proie, Rage y Roquet;
  - Forgelance: lanza.
  
  Fuente: **VERIFICADO (doc)** `utilisation.html` y `classes-modernes-1857.html`.
- **Captura**: `classes-modernes.png`. Pantalla nativa «Crée ton personnage» con carrusel de ilustraciones, sexo, descripción, botones «Histoire» y «Sorts», vista previa del sprite con 3 colores y campo de nombre.
- **Paquetes**:
  - Creación con el `AA<nombre>|<clase>|<sexo>|<c1>|<c2>|<c3>` nativo (**INFERIDO** que el formato es el estándar; `GameClient.java:1885` `addCharacter`). Clase 21-27 aceptada.
  - Gfx de cada clase: **VERIFICADO** (`ModernClassVisualRegistry.java:12-78`): Roublard 31405/31407, Zobal 31437/31438, Steamer 31663/31664, Eliotrope 33179/33180, Huppermage 33285/33286, Ouginak 33498/33499, Forgelance 33221/33633.
  - Entidades especiales: bombas 31561-31563 y 32865; máscara Grimace 34754; torretas 31926/31928/31930; portal 33092; runas 33405-33408; Roquet 33907; lanza 37139. El muro de bombas usa `GDC` con la piel de celda `Haaaaaaaaa3005;`.
  - En combate son los paquetes nativos `GA` con efectos. Los hechizos modernos llevan ids propios (`ModernSpellRegistry`).
- **UI actual**: carrusel de creación parcheado en el loader; grimorio nativo con zonas extra (`!EFFECT_SHAPE_TYPE_C!`, L, O, P, T, X).
- **Assets**: `clips/sprites/{31405..37139}.swf` (25 SWF modernos verificados en disco), `demonis/images/sorts/{roublard,zobal,steamer,eliotrope,huppermage,ouginak,forgelance,compagnons,technical}/*.png` (360 PNG), `demonis/images/personnage/*` y los efectos de hechizo (207 integrados según la doc).
- **Lógica**: en el servidor (runtimes en `feature/modernclass/*`). El cliente necesita sprites, animaciones e iconos, y saber pintar los efectos especiales (bombas como luchadores, portales, runas en celdas).
- **Dificultad**: **alta en assets** (cabezas 2.68 montadas por capas, escala 0,8, animaciones). En UI, baja: es la creación de personaje existente con más clases. **Reparto**: el pipeline de assets a Opus; añadir ids y catálogos a SWE-2.

### 3.3 HDV modernizado (búsqueda, filtros, «Mis ventas», «Estadísticas», «Panoplia»)

- **Qué hace**:
  - búsqueda dinámica por nombre (sin mayúsculas ni acentos);
  - nivel mínimo y máximo (por defecto 1-200);
  - filtros acumulables con Y lógico por características principales y secundarias, daños, resistencias y panoplia;
  - historial «Mis ventas» y estadísticas por objeto (volúmenes, periodos, origen jugador o automático).
  
  Los filtros se aplican a los **rangos de referencia del modelo**, no a las tiradas de cada oferta. **VERIFICADO (doc)** `fm-hdv-1855.html`.
- **Captura**: `hdv-moderne.png`. Ventana «Hôtel de vente (Niveau maximum : 2000)»:
  - a la izquierda: «Objets en vente», «Niv. 1 à 200», desplegable de categoría, lista de modelos con icono, campo de búsqueda con botones reset y plegar, y secciones plegables «+ Caractéristiques principales / secondaires / Dommages / Résistances / Panoplies»;
  - a la derecha: ficha del modelo con nivel, pods, pestañas Effets / Conditions / Panoplie, tabla de ofertas x1/x10/x100 con «Acheter» y «Prix moyen»;
  - abajo: «Porte monnaie», Mode vente, **Statistiques** y Fermer.
- **Paquetes**:
  - **Nativos**: `EHT<cat>` (modelos de la categoría), `EHl<template>` (ofertas), `EHP<template>` (precio medio), `EHB<línea>|<cant>|<precio>` (compra), `EHm±`/`EHM±` (actualizaciones). Ver `GameClient.java:3547-3677`. **VERIFICADO.** Particularidades:
    - piedras de alma llenas: `EHl` va por `parseSouls` (`:3584-3588`);
    - `EHP<id>|0` si es un monstruo o el modelo no existe (`:3610-3614`);
    - HDV global con `HDV_GLOBAL` (`World.getHdv(-1)`).
  - **Mis ventas**: **VERIFICADO**, `HdvHistoryProtocol.java:15-33`:
    - C→S `YHV|<reqId 1-12 dígitos>|<page 0..10000>`;
    - S→C `YHV|<reqId>|<playerId>|<page>|ok|<desde ms>|<más 0/1>|<fila>!<fila>…`, con `fila = template~<nombre enc %20>~cantidad~importe~fecha`;
    - estados: `…|busy` (menos de 400 ms desde la anterior) o `…|unavailable`;
    - 12 filas por página según la doc.
  - **Estadísticas**: **VERIFICADO**, `HdvMarketProtocol.java:47-71`:
    - C→S `YHM|<reqId>|H|<page>|<days>|<type>|<search enc>` → S→C `YHM|<reqId>|<playerId>|H|ok|<desde>|<más>|<filas>|<sales>|<units>|<kamas>` (ventas propias filtradas);
    - C→S `YHM|<reqId>|M|<template>|<days>|<source 0..2>` → S→C `YHM|<reqId>|<playerId>|M|ok|<since>|<until>|<start>~<units>~<kamas>~<last>!…` (mercado del objeto agrupado en buckets);
    - errores: `|invalid`, `|busy` o `|unavailable`;
    - **INFERIDO**: `source` 0 = todos, 1 = jugador, 2 = automático.
  - **Panoplia**: **VERIFICADO**, `ItemSetPreview.java:15-58`:
    - C→S `YIS|<reqId>|<templateId>`;
    - S→C `YIS|<reqId>|<playerId>|<templateId>|ok|<panoPedida>|<panoEfectiva>|<piezasActivas>|<mixta 0/1>|2~<stats>!3~<stats>…|<condicionales>`, o `…|none`, `…|missing` o `…|busy` (menos de 200 ms);
    - las panoplias de clase 81-92 mezcladas usan la escala de Osamodas (84), hasta 5 piezas; la 166 añade condicionales `3~<PM>` y `6~<PA>`.
- **UI actual**: AS2 en el loader (cadenas `demonisHdv*`, `Hdv1850h`, `HdvHistory`, `YHV|`, `YHM|`). La búsqueda filtra **en el cliente** sobre un índice de los modelos de la categoría, construido con los datos lang (items + itemstats) y con una pequeña espera tras escribir. Tras filtrar, se ordena por nivel creciente y luego por nombre (1.8.55-h5). **VERIFICADO (doc).**
- **Assets**: los nativos del HDV. Los textos de efectos salen de `lang` (`itemstats_fr_1154.swf` según la doc). El selector de tipos reutiliza la lista beige y marrón de la enciclopedia.
- **Lógica**: compras y ventas en el servidor. **El filtrado y la búsqueda los hace el cliente**, y para eso necesita el catálogo de objetos y los rangos de efectos en JSON (pipeline de datos SWF→JSON).
- **Dificultad**: **alta en UI** (secciones plegables, «Añadir efecto» con mínimo y máximo, varias pestañas, estados vacíos). Media en lógica (índice y filtros). **Reparto**: parsers e índice de filtros a SWE-2 con tests dorados; la ventana a Opus/Sonnet.

### 3.4 HDV automático, tienda de Rachet & B(l)ank y piedras de alma

- **Qué hace**:
  - un bot del servidor repone el HDV (1 083 entradas, exóticos y mascotas);
  - el PNJ Rachet & B(l)ank en [2,-2] **compra** objetos al 20 % del precio medio (×10 en algunas recompras, según `utilisation.html`) y **vende** con una tienda de tres columnas;
  - los vendedores Runoga Gha y Runago Gho venden piedras vacías.
  
  **VERIFICADO (doc)** `hdv-automatique-1850.html`, `confort-1843.html` y `pierres-ames-1860.html`.
- **Paquetes**: de intercambio nativos con PNJ (`ECK`, `EL`, `EB`, `ES`). **INFERIDO**: hay campos de moneda especial y de reventa en la tienda (la doc lo menciona). Hay que grabarlo con el oráculo.
- **UI actual**: tienda nativa reorganizada en tres columnas (índice, artículos, detalle). Hay un panel «Ajustes» (Opciones → icono de llave) para HDV automático y SmartLoot, editable solo por admin.
- **Lógica**: en el servidor. **Dificultad**: media. **Reparto**: Opus para el layout de tres columnas; SWE-2 para el resto.

### 3.5 Forjamagia moderna (historial, Min/Max, runas de banco)

- **Qué hace**:
  - taller en tres zonas: historial de intentos, runas de inventario y banco, objeto con tabla Min/Max/Efectos/Modif/Rune/Pa/Ra;
  - «Fusionner une fois» y «Fusionner tout» en serie: espera a que se confirme cada intento antes de lanzar el siguiente y se detiene si hay rechazo, si se agota la runa o si el resultado es incierto;
  - «Composants spéciaux» vuelve a la FM nativa.
  
  Las runas se cogen **primero del inventario y luego del banco**.
- **Captura**: `forgemagie-moderne.png`.
  - «Forgemagie», botones «Composants spéciaux» y cerrar;
  - historial («SC · Rune Pa Cha», «+3 à la chance (11 → 14)», «Puits: 0 → 0 · Banque») con «Vider les logs»;
  - rejilla «Runes»;
  - objeto con «Magie résiduelle», ranuras Rune / Sign., botones Fusionner una vez / todo y la tabla «Min · Max · Effets · Modif · Rune · Pa · Ra»;
  - a la derecha, «Équipements» con solo los objetos admisibles.
- **Paquetes**: **VERIFICADO**, `ModernFmRuntime.java:42-143`:
  - C→S `YFM|S` abre o relee (como mucho uno cada 250 ms). Requiere un taller de FM abierto (`ExchangeAction` de tipo `JobAction` de forjamagia, que no esté en serie nativa).
  - C→S `YFM|C|<sessionToken>|<seq>|<guidObjeto>|<templateRuna>|<guidFirma o 0>` es un intento. `seq` tiene que valer el anterior + 1. Si se repite el mismo `seq`, el servidor reenvía la respuesta guardada. `packet.length ≤ 250`.
  - C→S `YFM|X|<sessionToken>` cierra la sesión moderna.
  - S→C `YFM|<JSON codificado; espacios=%20>`. JSON:
    `{"schema":1,"owner":<playerId>,"session":"<token>","seq":n,"status":"ready|confirmed|refused|uncertain","notice":"…","runes":[{"template":t,"inventory":n,"bank":n,"effect":<idEfecto>,"bonus":n}],"equipment":[{"guid":"…","puit":n,"rarity":"…"}]}`.
    En `confirmed` se añaden `object` y `before` (cada uno `{guid,template,quantity,stats,puit,rarity}`), `rune`, `effect`, `outcome` (SC/SN/EC) y `source` (`"bank"` o `"inventory"`).
  - Junto a la respuesta llegan los paquetes nativos que generó el intento (actualización del objeto, inventario y `JX` del oficio). Se mandan **después** del commit (`:129`).
  - Firma: plantilla 7508, solo con oficio ≥ 100 (`:74-83`).
- **UI actual**: AS2 en el loader (`YFM|S`, `YFM|C|`, `YFM|X|`).
- **Assets**: iconos de runas (nativos), colores SC/SN/EC e icono de banco.
- **Lógica**: **toda en el servidor** (azar, consumo, commit SQL). El cliente pinta, encadena la serie y lleva el historial de la sesión. Min/Max salen de las referencias del modelo en lang.
- **Dificultad**: alta en UI y media en protocolo. **Reparto**: el protocolo y la máquina de la serie a SWE-2 (con tests); la UI a Opus.

### 3.6 Logros (succès) y retos

- **Qué hace**:
  - 179 logros en categorías (Synthèse, Progression, Donjons/Boss, Monstres, Méta-succès, Métiers, Exploration, Demonis), con puntos;
  - cofre de recompensas: XP y kamas, recuperar una o todas;
  - búsqueda y 8 filtros de estado;
  - hasta 3 logros fijados («Suivis»).
  
  Los retos de combate se muestran en una ventana compacta al pasar el ratón.
- **Captura**: `succes.png`. «Succès · <personaje>», «Suivis (0/3)», cofre con contador, insignia de puntos (52), lista de categorías con porcentaje, búsqueda con OK, borrar y «État», y tarjetas ilustradas por categoría con barra de progreso.
- **Paquetes**:
  - C→S **comando de chat**: `BM*|.succes <args>|`. **VERIFICADO (loader AS2)**: `'BM*|.succes '` + args + `'|'` por `api.network.send`, con un antirrebote de 150 ms en el cliente y en el servidor (`AchievementRuntime.java:208`).

    | Args | Efecto |
    |---|---|
    | *(ninguno)* | Abre: `show(page 0, cat 0, filter 0)` |
    | `<page> <category> <filter> [<query enc>]` | Lista. `filter`: 0 todos; 1-4 = estado+1; 5 terminados o reclamados; 6 próximos (≥ 75 %); 7 de misión |
    | `voir <id>` | Detalle |
    | `recuperer <id>` | Reclamar uno (después reenvía la lista) |
    | `recompenses` | Lista de reclamables |
    | `lot <id,id,…>` | Reclamar en lote (hasta 256) |
    | `suivis <id,id,id>` | Datos de los fijados (hasta 3) |

  - S→C (`AchievementRuntime.java:177-242`). Estado: `NOT_STARTED=0`, `IN_PROGRESS=1`, `COMPLETED=2`, `CLAIMED=3` (`AchievementEngine.java:9`).
    - `ZHA|N|<charId>|<nº reclamables>`.
    - `ZHA|L2|<charId>|<page>|<pages>|<cat>|<filter>|<enc(líneas "cat~hechos~total~puntos" separadas por \n)>|<enc("x / y terminés")>|<puntos>|<enc(query)>|<id;enc(nombre);estado;hechos/total;nivel;puntos;sourceId;enc(desc);porcentaje>` × 7 por página.
    - `ZHA|D|<charId>|<id>|<enc nombre>|<estado>|<enc desc>|<enc objetivos "label : v / n" separados por \n>|<enc recompensa>|<enc alcance>|<enc condiciones>`.
    - `ZHA|R|<charId>|<enc resumen>|<id;enc nombre;enc recompensa>…`.
    - `ZHA|P|<charId>|<id;enc nombre;estado;enc líneas>…`.
    - Codificación: `URLEncoder` con `+`→`%20`.
  - Al desbloquear un logro se manda un mensaje de chat (`:72`).
- **UI actual**: AS2 (`DemonisAchievements`, `ach.button`, `ZHA|`).
- **Assets**: `demonis/achievements/*.swf` (233 iconos de logro, **SWF**: hay que convertirlos), `demonis/achievements/{artworks,categories,monsters}/*.png`, `demonis/commands/success/*.png` (iconos de categoría y `coffre_recompenses.png`), `demonis/commands/buttons/achievement.png`.
- **Lógica**: en el servidor (motor transaccional). El cliente solo pinta y pagina. Los «Suivis» se guardan **en local por servidor y personaje** (doc).
- **Dificultad**: media-alta en UI y baja en protocolo. **Reparto**: parsers a SWE-2; panel a Opus/Sonnet.

### 3.7 Enciclopedia / Bestiario

- **Qué hace**:
  - enciclopedia con pestañas Bestiaire / Équipements / Consommables / Ressources / Cosmétiques;
  - bestiario: 1 440 monstruos con búsqueda por nombre, región, zona o familia, nivel mínimo y máximo, tipo (Tous / Boss / Archimonstre / Autre monstre), grado con flechas y pestañas Statistiques / Résistances / Drops (nativo y SmartLoot por separado) / Localisation.
- **Captura**: `encyclopedie.png` (ficha de Glourséleste: Boss #4159, GFX 2630, grado 1/5, nivel 212, rejilla de 14 estadísticas con iconos).
- **Paquetes**: **ninguno**. «El cliente lee únicamente `demonis/bestiary/index.xml` y una ficha XML por monstruo, cargada a petición» (**VERIFICADO (doc)** `utilisation.html`, sección Bestiario 1.6.6).
  - Formato **VERIFICADO** (leído en disco):
    - `bestiary/index.xml` → `<bestiary schema="1" generated="…" count="1440"><monster id name min max type family areas zones/>…`;
    - `bestiary/monsters/<id>.xml` → `<monster id name gfx type family portrait><locations><location kind name/></locations><context enabled multiplier prospecting pity/><grade index level><stat name value icon/>…<resistance name value icon/>…<drop id name source="Classique|SmartLoot" rate pp quantity/>…</grade>…`.
  - `encyclopedia/drops.xml` → lista `<item id/>` para Equipos, Consumibles, etc. (**INFERIDO**: las otras pestañas usan los datos lang de objetos filtrados por esa lista).
  - **Bestiario antiguo** por paquetes, que sigue en el servidor (**VERIFICADO**, `GameClient.java:983-1024, 1470-1749`):
    - C→S `XE<monsterId>` → S→C `XE<id>|<kamasMin>-<kamasMax>|<itemId>,<condición>#<pct>#<cantidad>;…|<pdv>~<pa>~<pm>~<nivel>,<resis>~<spellId@lvl,…>~<xp>|…` (un bloque por grado);
    - `Xe<id>` → bandera de mapa (`GAME_SEND_FLAG_PACKET`) y mensaje de chat;
    - `XN` → `XF<id,id,…>` (monstruos posibles en el mapa);
    - `XV<texto≥3>` → `XR<ids>`; `Xv<texto≥3>` → `Xr<ids>`.
    - **INFERIDO**: el loader actual ya no los usa. No hay que implementarlos en v1 salvo que el oráculo diga otra cosa.
- **Assets**: `demonis/bestiary/` (71 MB: 1 441 XML, 673 retratos PNG y `stats/*.png`, los iconos de estadística `pv`, `pa`, `pm`, `ii`, `fo`…), `demonis/encyclopedia/drops.xml` y `commands/buttons/bestiaire.png`.
- **Lógica**: **toda en el cliente** (datos estáticos). En el cliente nuevo: convertir los XML a JSON en el pipeline y cargar cada ficha bajo demanda.
- **Dificultad**: media en UI (muchas pestañas y una rejilla) y baja en datos. **Reparto**: la conversión XML→JSON y el store a SWE-2; el panel a Sonnet. Es un buen panel «plantilla» para fijar el estilo.

### 3.8 Frigost (mapas, misiones, mazmorras) y `.fouiller`

- **Qué hace**:
  - isla Frigost jugable: zaap de La Bourgade en [-78,-41] (mapa 20605);
  - mapa M y minimapa ampliados a 1 010 posiciones;
  - 14 recorridos de mazmorra de 5 salas con jefes y mecánicas propias;
  - 207 misiones y 1 174 objetivos, 201 PNJ, Kamas de glace personales, libros y 4 compañeros.
  
  Captura: `frigost.png`.
- **Paquetes**:
  - Los de misiones nativos (`QL`, `QS`… del diario 1.43.7) y los diálogos nativos (`DC/DQ/DR/DV`). **INFERIDO**: no hay prefijos nuevos para misiones; `feature/frigost/quests/*` solo usa `SocketManager.GAME_SEND_*` nativos y `send("dCK…")` / `send("DI…")` (grep).
  - **Búsqueda**: comando de chat `.fouiller` (`CommandPlayer.java:54` → `FrigostQuestRuntime.search`).
  - Jefes: efectos y hechizos con `GA` nativos (`feature/frigost/*Mechanic.java`).
- **UI actual**:
  - diálogo de PNJ con texto desplazable y lista de respuestas con su propio scroll (1.8.42);
  - diario «Tes quêtes» modernizado con búsqueda y paginación;
  - marcas de Frigost en el mapa M.
- **Assets**: **los más pesados**: mapas y decorados de Frigost 1.43.7 (los 896 mapas proyectados, fondos HD 1247×881 y SWF de salas), sprites de monstruos y PNJ, e iconos de los objetos nuevos. Los proyectos 1.29 no los tienen.
- **Lógica**: en el servidor. El cliente solo necesita los mapas y datos lang actualizados.
- **Dificultad**: **alta en assets**, baja en UI (reutiliza el diálogo y el diario nativos). **Reparto**: el pipeline a Opus; la verificación de mapas con capturas a SWE-2.

### 3.9 Compañeros (Frigost)

- **Qué hace**: 4 compañeros (Inferno, Styx, Mandrin, Will Killson) que se consiguen con misiones. Se activa uno con su **signo** desde el inventario (usar el signo activo lo desactiva). En PvM, el compañero es **un luchador controlado por su dueño** con 6 hechizos propios. **VERIFICADO (doc)** `frigost-quetes.html`.
- **Paquetes**:
  - Activar: uso de objeto nativo (`OU…`).
  - En combate: el **protocolo de cambio de control** de §3.17 (`Player.setCurrentCompagnon` y `QuestCompanion*`).
  - Pasar turno con un controlado: `Gt` se aplica al compañero si es su turno (`GameClient.java:6406-6415`).
- **Assets**: `demonis/images/sorts/compagnons/27242..27265.png` (24 iconos). El sprite de combate reutiliza Mini Nuit.
- **Lógica**: en el servidor. **Dificultad**: media (depende de §3.17). **Reparto**: Opus junto con §3.17.

### 3.10 SmartLoot

- **Qué hace**: un sistema de botín añadido sobre los drops nativos (871 entradas y 442 asociaciones Frigost). Se ajusta en el panel Ajustes (solo admin). **VERIFICADO (doc)** y `game/world/SmartLootEngine.java` (usado en `Fight.java`).
- **Paquetes**: ninguno propio. Los objetos llegan en el resultado nativo del combate (`GE`).
- **UI**: solo aparece en el bestiario (drops «SmartLoot») y en el panel de Ajustes de admin.
- **Lógica**: en el servidor. **Dificultad**: ninguna en el cliente. Hay que pintar `source="SmartLoot"` en el bestiario.

### 3.11 Gladiatrool

- **Qué hace**: un modo nuevo para 1 o 2 jugadores, desde nivel 50, con 12 encarnaciones de clases clásicas (15 hechizos por kit) y 10 salas. Tiene una tienda de Tónicos (características, hechizos y pasivo; 4 huecos más 1 pasivo; fusión hasta III), monedas propias (Pièces, Gladiatons, anciennes Médailles, Valeureuses), misiones (Los Doce, Marathon, Sacheur), recompensas (Karnage, Bouftea…) y recibos transaccionales. **VERIFICADO (doc)** `gladiatrool-1854.html`.
- **Paquetes**: **VERIFICADO**, `GladiaProtocol.java:18-39` y `GladiaRuntime.java:528-545`:
  - C→S `YGA|view` (como mucho uno cada 250 ms) y `YGA|exit`.
  - C→S `YGA|<acción>|<requestId [A-Za-z0-9_-]{8,80}>|<revision>|<arg ≤120>|<slot -2..3>`, con `acción ∈ start | wallet | reward | next | buy | replace | reroll | sell | merge`. `packet.length ≤ 600`.
  - S→C `YGS|<JSON codificado; %20>`. JSON:
    `{"schema":1,"revision","owner","gladiatons","medals","valiant","karnage","entries","incarnation","run":{id,incarnation,room,phase,coins,unconfirmedGains,shop,slots,passive,spells},"server","actions","canStart","quests":[{id,cycle,active,incarnation,objectives,completed,counts,quotas,expiresAt}],"rewards","legacyRewards","rewardShop","bouftea"}`. Máximo 40 000 caracteres.
  - Mientras hay una transacción pendiente, cualquier paquete que no sea `YGA|view` recibe `BN` (`GameClient.java:190-194`).
  - Errores: mensaje de chat «Gladiatrool : …».
- **UI actual**: AS2 en el loader (cadenas `YGA|`, `YGA|view`, `YGA|exit`, `YGS|`, `wallet`, `DemonisGladiaReward*`). «Mi partida» → «Lanzar una partida», tienda en tres subpestañas con paginación, PNJ Notend y Gladiatroc. Durante la partida, el grimorio solo muestra los 15 hechizos de la encarnación.
- **Assets**: `02-game/gladiatrool/client-{enemies,rewards,spells}.json` (catálogos que el servidor publica para el cliente; **INFERIDO** que el loader los tiene incrustados) e iconos de tónicos y armas (**INFERIDO**).
- **Lógica**: en el servidor (revisión optimista y recibos). **Dificultad**: **alta** (UI grande y muchos estados). **Prioridad baja** para el objetivo Héroes (Gladiatrool no admite entrada ni teletransporte colectivo de Héroes). **Reparto**: Opus, en una fase tardía.

### 3.12 Prestigio

- **Qué hace**: a partir del nivel 200, la XP llena una barra de Prestigio de I a X. Cada rango da bonus totales (vitalidad, atributos, daños, %daños, %res, PO). Hay un acceso con una corona junto a «Nivel 200» en Características. **VERIFICADO (doc)** `prestige-1858.html`.
- **Paquetes**: **VERIFICADO**, `PrestigeRuntime.java:36-48`:
  - C→S `YPR|OPEN` (estado y catálogo) y `YPR|STATE` (solo estado). Antirrebote de 300 ms.
  - S→C `ZPR|S|<charId>|<enc nombre (+ para espacios)>|<nivel>|<rango>|<máx>|<xp>|<necesaria>|<restante>|<porcentaje 0..10000>|<activo 0/1>|<bonus>|<siguiente>`, con `bonus` y `siguiente` en formato `vita,atributos,daño,%daño,%res,po` (`PrestigePolicy.java:16`).
  - S→C `ZPR|C|<charId>|<rango>;<xpNecesaria>;<bonus>;<enc clave cosmética>…`.
  - **`ZPR|S` llega también con cada `GAME_SEND_STATS_PACKET`** (`SocketManager.java:196-202`). El store tiene que admitirlo en cualquier momento.
- **UI**: ventana a la izquierda de la ficha con barra redondeada, 10 medallas de colores y dos tarjetas (bonus actual y bonus del rango elegido). En el nivel 200, las barras de XP (ficha y fin de combate) muestran el progreso de Prestigio. Héroes muestra «Pn» en la vista compacta.
- **Dificultad**: media en UI, baja en protocolo. **Reparto**: SWE-2 el protocolo; Sonnet la UI.

### 3.13 Equipos rápidos (QuickSets) y barra de accesos rápidos (`inventory_shortcuts`)

- **Qué hace**: hasta 10 conjuntos de equipo (0-9) con nombre e icono (1-30), que se equipan con un clic. Un conjunto se puede arrastrar a la barra de objetos (huecos 1-30), donde ocupa los ids negativos −1…−10.
- **Paquetes**: **VERIFICADO**:
  - C→S `xE<n>|<icon>|<nombre 3-20, sin \r\n\0*<>>`: crea o renombra (`xE` sobre uno existente **solo renombra**; mantiene los objetos).
  - C→S `xS<n>`: guarda el equipo actual en el conjunto existente (huecos 0..16).
  - C→S `xL<n>`: equipar. Bloqueado en el mapa 12277 y en Gladiatrool (`GameClient.java:1322-1325`).
  - C→S `xD<n>`: borra el conjunto y quita sus accesos rápidos (`OrR<pos>`).
  - S→C `xC<n>|<icon>|<nombre>` tras guardar, o `xC<n>|0|` tras borrar. Al entrar llega uno por conjunto (`SocketManager.java:205-208`).
  - Se rechaza si el personaje no está disponible: combate, intercambio, muerto… (`HeroTeamActions.unavailable`). Ver `GameClient.java:1375-1407`.
  - Barra de objetos (`GameClient.java:8525-8597`):
    - C→S `OrA<pos 1-30>;<guid>` → S→C `OrA<pos>;<templateId>;<efectos>`;
    - C→S `OrA<pos>;<-n>` (conjunto) → S→C `OrA<pos>;<-n>;QS`;
    - C→S `OrM<old>;<new>` → S→C `OrR<old>` + `OrA<new>;…`;
    - C→S `OrR<pos>` → S→C `OrR<pos>`.
    - Al entrar, un `OrA…` por entrada (`client/Player.java:223-247, 2592-2597`).
  - Formato antiguo de Demonis, que el servidor todavía acepta: `XSC<n>|<name>|<icon>|<guid,pos;…>`, `XSU<n>` y `XSB<n>` (`GameClient.java:1465-1481`). **INFERIDO**: no lo usa el loader actual.
- **UI**: los QuickSets nativos de 1.43.7 en el inventario. Desde 1.8.53 se pueden arrastrar a la barra de objetos (`combat-ux-1853.html`).
- **Dificultad**: media (arrastrar y soltar más la barra). **Reparto**: SWE-2 el protocolo; Sonnet el arrastrar y soltar.

### 3.14 Navegación: Autopilot, barras de borde, «Atacar» y archimonstruos

- **Autopilot**: doble clic en una coordenada del mapa M o del minimapa → C→S `YAP|<x>|<y>` (`GameClient.java:442-458`). Con **Ctrl** pulsado, el cliente no manda `YAP` sino el teletransporte de MJ nativo (`Basics.autorisedMoveCommand`; **INFERIDO** el paquete exacto, `BaM…`).
  - El servidor calcula la ruta y **mueve al personaje mandando `GA0;1;<id>;a<celda><camino>` al mapa** (`GameClient.java` `startAutopilotMovement`). El cliente tiene que animarlo y responder `GKK<actionId>` como en cualquier movimiento.
  - Cualquier `GA001` del jugador cancela el Autopilot. C→S `YAC` lo cancela de forma explícita.
  - Comandos: `.autopilot <mapId>|cancel`, `.edge <dir>` y `.navinfo` (`CommandPlayer.java:61-115`).
- **Barras de cambio de mapa** (bordes): al cargar un mapa fuera de combate, el cliente manda C→S `YEQ` → S→C `YEM|<mapId>|<dir>:<celda>,…`, con `dir ∈ gauche|droite|haut|bas` (`GameClient.java:541-562`, `WorldNavigation.java:667-692`). Ejemplo: `YEM|7438|gauche:15,haut:3`.
  - El cliente pinta zonas en los bordes y marcadores con forma de sol.
  - Clic en una zona → C→S `YED|<dir>` (se aceptan `left/right/top/bottom` y equivalentes en francés).
  - Se ocultan en combate y en modo espectador, y no se recrean si llega tarde una respuesta de mapa (1.8.26).
- **Atacar un grupo concreto**: menú contextual del grupo → C→S `YAM|<groupId>` y después el cliente camina hasta él. El servidor recuerda el objetivo y arranca el combate cuando el personaje llega adyacente (`GameClient.java:346-382, 414-435`).
- **Archimonstruos**: S→C `YAM|<groupId,groupId,…>` (vacío = ninguno) llega **después de cada `GM` de grupos de monstruos** (`SocketManager.java:356-361, 565-590`). El cliente dibuja `demonis/archimonstre.png` encima del grupo. El logo sigue al grupo y se oculta con algunas ventanas y en combate.
  - Ojo: **`YAM|` va en los dos sentidos con significados distintos.**
- **Dificultad**: media (zonas de borde, marcadores y ruta animada). **Reparto**: SWE-2 con tests de protocolo. Las zonas de borde en Pixi tienen una dificultad visual baja y media.

### 3.15 Rareza de objetos

- **Qué hace**: los sombreros, capas, cinturones y botas que caen en PvM pueden salir Común (85 %), Raro (12 %, +5 %), Épico (2,7 %, +10 %) o Legendario (0,3 %, +15 %). Colores `#FFFFFF`, `#0070DD`, `#A335EE` y `#FF8000`. **VERIFICADO**, `feature/rarity/ItemRarity.java`.
- **Transporte**: **VERIFICADO**:
  - En los efectos del objeto se añade un pseudo-efecto **`f186#<hex 64..67>#0#0#0d0+0`** (64 = Común, 65 = Raro, 66 = Épico, 67 = Legendario) en los tipos 10, 11, 16 y 17 (`GameObject.java:897-902`).
  - Las serializaciones `parseItem` y `parseItemNormal` acaban en `~<rarity>` (`:867-883`).
- **UI**: color del nombre y del marco del objeto; orden por rareza en los inventarios de Héroes.
- **Dificultad**: baja. **Reparto**: SWE-2. Hay que **filtrar `f186`** para no pintarlo como un efecto normal.

### 3.16 Oficios ampliados (33 profesiones)

- **Qué hace**: los 22 oficios y las 11 especialidades de FM se tienen a la vez, todos desde el nivel 1, sin herramienta obligatoria. **VERIFICADO (doc)** `metiers-1852.html`.
- **Paquetes**: los nativos de oficios (`JS`, `JX`, `JN`…). **INFERIDO**: `JS` trae 33 entradas.
- **UI**: un botón «Oficios» en la ficha del personaje sustituye a las 6 casillas. Abre un selector paginado (icono, nivel, XP y barra) y cada fila abre la ficha nativa del oficio.
- **Dificultad**: baja-media. **Reparto**: SWE-2 la lista; reutiliza la ficha nativa.

### 3.17 Cambio de control en combate (invocaciones controladas, compañeros, OneWindows)

- **Qué hace**: cuando le toca a una entidad que controla el jugador (Roublabot, Roquet, compañero, o el turno de un esclavo con OneWindows), el cliente **cambia de identidad**: barra de hechizos, PA y PM, y acciones de esa entidad.
- **Paquetes S→C**: **VERIFICADO**, `Fight.java:2035-2060` y `SocketManager.java`:
  1. `SC`. **INFERIDO**: limpia la barra de hechizos.
  2. `AB<id>|<nombre>|<nivel>|<clase>|<sexo>|<gfx>|<c1>|<c2>|<c3>|…`: identidad (`SEND_AB_LEADER_OPTI`, `:3067`).
  3. Para invocaciones obligatorias: el `GM` del luchador.
  4. `AI<fighterId>`: cambia el id controlado (`:2950`).
  5. `Ow…` + `As…`: stats de la entidad (`GAME_SEND_STATS_PACKET_TO_LEADER`, `:216-221`).
  6. Efectos de los objetos de clase (`:3092`).
  7. `SL<lista>` + `SLA<id>,<spell>,<celda>,<cooldown>` (`:3003-3018`).
  8. `Aa<playerId>`: «entidad jugada» (`:3037`). Sin este paquete, el cliente 1.43.7 se queda pilotando al dueño.
  9. `SL…` otra vez.
  10. `XC<nInvoc>,<nInvocMax>|<id;id;…>`: invocaciones controlables (`:3127-3140`).
  
  Al terminar: `ResetOneWindow` (`Fight.java:1989-2015`) y `AI<idPropio>` + `Aa<idPropio>` (`:4712-4720`).
- **C→S**: las acciones normales (`GA300`, `GA001`, `Gt`). El servidor las aplica al luchador controlado (`GameClient.java:6588-6607`, `getControlledInvocationForCurrentTurn`).
- **Dificultad**: **alta** (estado de combate muy delicado). Es necesaria para jugar Roublard, Ouginak y los compañeros. **Reparto**: Opus, con golden tests grabados por el oráculo.

### 3.18 UX de combate: colocación, resultado compacto, modo Criaturas, resistencias con color, lanzar sobre uno mismo, retos

- **Colocación**: **VERIFICADO**, `GameClient.java:6404-6433` y `Fight.java:4235-4266`:
  - C→S `Gm<fighterId>`: intercambiar posición con ese aliado;
  - C→S `Gm<fighterId>;<cell>`: mover a un personaje que controlo (mismo grupo, misma IP, sin estar listo, celda de inicio);
  - UI: arrastrar y soltar, y clic derecho sobre un aliado.
- **Resultado compacto o completo** (`−`/`+`), **ocultar el botín** y **ocultar la ventana de subida de nivel**: opciones del cliente (`DemonisHideFightResult`, `DemonisHideLevelPopup` y `UseLightEndFightUI` en la lista blanca de Héroes).
- **Modo Criaturas**: al ocultar a los luchadores se cambia su sprite por uno de criatura (`clips/sprites/demonis-creatures`, clases 12-122.swf, modernas 1537/1538/1886/3087/3372/3941/7251, monstruos 1747/1748). Es solo del cliente (`DemonisFightCreatures`).
- **Resistencias con color**: positivas en rojo, debilidades en verde (cliente).
- **Lanzar sobre uno mismo**: una tecla configurable más clic en el hechizo (cliente; `GA300<spell>;<celdaPropia>` nativo).
- **Retos**: ventana nativa al pasar el ratón (120 ms para abrir, 180 ms para cerrar) con los bonus de XP y botín.
- **Dificultad**: media en conjunto. **Reparto**: SWE-2 la colocación y las opciones; Sonnet el resultado compacto.

### 3.19 Comandos de jugador y paneles de comandos

Todos se mandan como chat nativo `BM*|.<comando> [args]|`. Despacho en `CommandPlayer.java:53-1455`. Ojo: `command()` compara **por prefijo** (`:1457-1459`) y el orden importa: `.commandemulti` va antes que `.commande`.

| Grupo | Comandos (línea) |
|---|---|
| Demonis | `.fouiller` (54), `.succes`/`.succès` (AchievementRuntime 184), `.autopilot` (61), `.edge` (94), `.navinfo` (104), `.botinfo` (116), `.dualclass` (125) |
| Multicuenta | `.multi` (177), `.groupe` (992), `.tp` (1052), `.maitre` (1336), `.onewindows` (816), `.ipdrop` (800), `.noitems` (836), `.noblackitems` (852), `.getmaster` (868), `.getslave` (879), `.resetmaitre` (890), `.pass` (1405), `.slavepass` (1427), `.controlinvo` (1416), `.commandemulti` (169) |
| Generales | `.all` (141), `.noall` (486), `.noxp` (496), `.commande` (369), `.commandevip` (173), `.commandebuy` (365), `.fightdeblo` (373), `.deblo` (904), `.demorph` (429), `.sellitem` (438), `.openfragment`/`.ofrag` (506), `.difficulty0-3`/`.diff0-3` (547-578), `.staff` (588), `.shop`/`.boutique` (605), `.parcho` (624), `.mapXP` (724), `.hdv` (738), `.points` (760), `.transfertpoints` (777), `.astrub` (918), `.xpoffi` (929), `.incarnam` (954), `.save` (965), `.infos` (971), `.banque` (1100), `.refreshMobs`/`.rmobs` (1115), `.zaap` (1146), `.spellboost` (1165), `.vip` (1198), `.transfert` (1240), `.kolizeum` (1284, solo si `TEAM_MATCH`), `.deathmatch` (1321, solo si `DEATH_MATCH`), `.event` (1445) |

- **UI actual**: «menú unificado», un botón «+» naranja vectorial que se despliega hacia arriba, 3 funciones por página: Comandos 1 (General), Comandos 2 (Multi), Doble clase, Enciclopedia y Logros. Se oculta en combate. **VERIFICADO (doc)** changelog 1.8.17 y 1.8.22. Los paneles de comandos son rejillas de botones con iconos.
- **Assets**: `demonis/commands/general/cmd_*.png` (16), `demonis/commands/multi/cmd_*.png` (11), `demonis/commands/buttons/*.png` (5, más `plus.svg`).
- **Dificultad**: baja. **Reparto**: SWE-2. La rejilla es sencilla, pero conviene una plantilla de Opus para el estilo.

### 3.20 Otras funciones menores o heredadas

| Función | Paquetes (VERIFICADO salvo que diga otra cosa) | Nota para el cliente nuevo |
|---|---|---|
| Cambiar de personaje sin contraseña | C→S `HS` → S→C `HS<ticket>` y el game cierra. Después, al login, `#S\n<ticket>` (`GameClient.java:311-317, 557-586`) | Necesario. «Cambiar de personaje» en Héroes también lo usa (**INFERIDO**) |
| Títulos | C→S `Xt` → lista `id,T;` o `id,precio;` (`:1184-1200`); C→S `XT<id>;…` (`:1054`) | **INFERIDO**: heredado de 1.34; confirmar con el oráculo si el loader lo usa |
| Navegar entre mercaderes | C→S `XM<nombre>;<atrás true/false>` → `ECK4…` + lista (`:1014-1052`) | Heredado; baja prioridad |
| Panel de tienda, puntos, colores y nombre | C→S `wa`, `wc`, `wg`, `wn`… → `wEa;<precio>`… (`:588-760`) | Heredado de 1.34. **INFERIDO**: no está en la UI actual |
| Cambiar el nombre | C→S `XSN…` (`:1455-1457`); S→C `AlEr` (`Player.java:1675`) | Rara |
| Almanax, Ornamentos, Koliseo, Ladder, tienda dentro del juego | `z…`/`k…` ignorados (`GameClient.java:303-308, 551-555`) | **No existen en Demonis.** No hay que implementarlos |
| Bots del «mundo vivo» | Solo en el servidor (`feature/bot/WorldBotManager.java`); `.botinfo` | **INFERIDO**: se ven como jugadores normales (`GM`) |
| Estrellas de los grupos | Solo en el servidor (`feature/stars/StarPersistenceManager.java`) | Se ven en el `GM` nativo de los grupos |
| Diálogos de PNJ largos con scroll | Nativos | UI: texto desplazable y lista de respuestas con su propio scroll |
| Ordenar el inventario y «Transferir todo» (banco, cofre, intercambio) | Movimientos nativos `EM…` | Cliente: botones en las ventanas de almacenamiento |
| Chat «moderno» (HTML D1Chat) | Nativo | Es solo diseño. El cliente nuevo hace su propio chat |

---

## 4. Resumen de dificultad y reparto (para escribir los sprints)

| # | Función | Lógica | UI | Protocolo | Prioridad (acerca a Héroes) | Reparto propuesto |
|---|---|---|---|---|---|---|
| 1 | **Héroes: SessionHost + HeroesSessions + atajos + audio** | Cliente | Media | Baja | **P0** | SWE-2 con tests de tabla (§2.3) |
| 2 | Héroes: panel Equipo (tarjetas y estados) | Cliente pinta | **Alta** | `YHT read` | **P0** | Opus/Sonnet; parser `YHT` a SWE-2 |
| 3 | Héroes: «Preparar la selección» (grant y etapas) | Servidor manda | Media | Media | P1 | Opus (orquestación) + SWE-2 (parsers) |
| 4 | Cambio de control en combate (§3.17) | Servidor | Media | **Alta** | P1 (Roublard y compañeros) | Opus |
| 5 | Héroes: transferir inventario | Servidor | Media | Media | P1 | Opus |
| 6 | Héroes: misiones sincronizadas `YHQ` | Servidor | Baja | Baja | P2 | SWE-2 |
| 7 | Héroes: seguimiento a pie y formaciones | Cliente | Media | Media | P2 | Opus |
| 8 | Héroes: características y hechizos del equipo | Servidor | Alta | Nativo | P2 | Sonnet |
| 9 | Héroes: composiciones guardadas y lanzar equipo | Cliente | Media | (ninguno) | P2 | SWE-2 (store) + Sonnet (UI) |
| 10 | Rareza `f186` | Cliente pinta | Baja | Baja | P1 (afecta a todos los inventarios) | SWE-2 |
| 11 | Navegación: `YEQ/YEM/YED`, `YAP/YAC`, `YAM` | Servidor | Media | Baja | P1 | SWE-2 |
| 12 | QuickSets `x*` + barra `Or*` | Servidor | Media | Baja | P1 (el plan `quickset` de Héroes depende de esto) | SWE-2 + Sonnet |
| 13 | Colocación `Gm` | Servidor | Media | Baja | P1 | SWE-2 |
| 14 | Doble clase `YD*` | Servidor | Media | Baja | P2 | SWE-2 + Sonnet |
| 15 | Clases modernas (assets) | Servidor | Baja | Nativo | P2 | Opus (pipeline) |
| 16 | Bestiario y enciclopedia (XML local) | Cliente | Media | Ninguno | P3 | SWE-2 (datos) + Sonnet (panel) |
| 17 | Logros `ZHA` + `.succes` | Servidor | Media-alta | Bajo | P3 | SWE-2 + Sonnet |
| 18 | Prestigio `YPR/ZPR` | Servidor | Media | Bajo | P3 | SWE-2 + Sonnet |
| 19 | HDV moderno (filtros en el cliente, `YHV`, `YHM`, `YIS`) | Mixta | **Alta** | Medio | P3 | Opus (UI) + SWE-2 (índice y parsers) |
| 20 | FM moderna `YFM` | Servidor | **Alta** | Medio | P3 | Opus (UI) + SWE-2 (serie) |
| 21 | Oficios (33) | Servidor | Baja | Nativo | P3 | SWE-2 |
| 22 | Frigost (mapas y assets) | Servidor | Baja | Nativo | P3 | Opus (pipeline) |
| 23 | Gladiatrool `YGA/YGS` | Servidor | **Alta** | Medio | P4 | Opus |
| 24 | UX de combate (resultado compacto, criaturas, colores) | Cliente | Media | (ninguno) | P3 | Sonnet |
| 25 | Comandos y menú «+» | Servidor | Baja | Chat | P2 | SWE-2 |

Idea general para los sprints:
- **SWE-2 sirve para**: parsers y emisores con golden tests, stores tipados, la máquina de sesiones de Héroes, la conversión de datos (XML a JSON), atajos y listas sencillas.
- **Opus/Sonnet para**: los paneles densos (Equipo de Héroes, HDV, FM, Gladiatrool, logros), las máquinas de estado multisesión (planes con grant, transferencias, seguimiento) y el cambio de control en combate.

Cada sprint de UI para SWE-2 tiene que llevar una **maqueta exacta** (medidas y estados) sacada de las capturas de `docs/screenshots`, porque SWE-2 falla mucho en GUI.

---

## 5. Assets propios de Demonis (`resources/app/retroclient/demonis/`, verificados en disco)

| Carpeta | Contenido | Tamaño | Conversión |
|---|---|---|---|
| `bestiary/` | `index.xml`, 1 440 `monsters/*.xml`, 673 `portraits/*.png`, `stats/*.png` | 71 MB | XML a JSON; PNG a atlas WebP |
| `achievements/` | 233 `*.swf` (iconos de logro) + `artworks/`, `categories/`, `monsters/` (PNG) | 1,6 MB | **SWF a PNG** con el pipeline |
| `images/` | `personnage/{logos,portraits,portraits-carousel}`, `sorts/{7 clases,compagnons,technical}` (364 PNG) | 38 MB | Atlas WebP |
| `commands/` | `buttons/` (5 PNG + `plus.svg`), `general/` (16), `multi/` (11), `success/` (8 + cofre) | 16 MB | Atlas WebP |
| `classes/` | 19 JPG (retratos de clase) | 1,3 MB | WebP |
| `ui/` | `bouton_{fermer,moins,plus,precedent,suivant}` en PNG, SVG y SWF | 5 MB | Usar los **SVG** directamente en React |
| `encyclopedia/drops.xml` | Lista de ids de objeto | 84 KB | JSON |
| `archimonstre.png` | Marcador de archimonstruo | 1 MB | WebP |
| `clips/sprites/{31405..37139}.swf`, `clips/sprites/demonis-creatures/` | Clases modernas, entidades y criaturas | (ninguno) | Pipeline de sprites (zonas de color) |
| `heroes/ui/*.svg`, `heroes/panel.css` | Iconos del panel Héroes (`world-gather.svg`, botones) | (ninguno) | Reutilizables como referencia de diseño (son de Demonis, no de Ankama) |

---

## 6. Dudas abiertas (resolver con el oráculo TCP o con el usuario)

1. **Credenciales en Héroes**: hoy las recuerda el login de cada perfil Flash. En el cliente nuevo, ¿`safeStorage` por `profileKey` o pedirlas siempre? Afecta a «Conectar y preparar este equipo».
2. **`controllable` del evento `turn-start`** cuando el turno es de una invocación o compañero controlado (`AI`/`Aa`): ¿tiene que meter la sesión en la cola de autoSwitch? Hoy el AS2 usa `Player.isCurrentPlayer`; hay que confirmar si 1.43.7 lo pone a `true` tras `AI`.
3. **Formato exacto de los paquetes de intercambio** que usa la transferencia de Héroes (`ER`, `EA`, `EMO+`, `EK`, `EV`) en el dialecto 1.43.7: hay que grabarlos.
4. **Bestiario antiguo `XE/XF/XR/Xr`, títulos `Xt/XT`, mercaderes `XM` y panel `w*`**: ¿los usa el loader actual? Las cadenas no aparecen enteras. Hay que confirmarlo con el oráculo antes de dedicarles sprints.
5. **HDV**: el filtro por características necesita los rangos de referencia de cada modelo (`itemstats_fr_1154.swf` según la doc). Hay que comprobar que el pipeline de datos SWF→JSON los extrae, incluidas las 144 referencias de Frigost.
6. **`source` de `YHM|…|M`** (0/1/2): el significado está deducido, no verificado.
7. **Tienda de Rachet y vendedores de piedras**: la doc habla de campos de «moneda especial, reventa y solo venta» en el catálogo de la tienda. No he encontrado el formato; hay que grabarlo.
8. **OneWindows**: ¿se soporta en v1? La recomendación es no (Héroes no lo necesita), pero el protocolo de §3.17 hace falta igualmente.
9. **Seguimiento a pie**: el AS2 elige las celdas de formación (`compact/circle/spread/line/cross`). No he desensamblado ese algoritmo; habrá que leerlo (`heroesWorld` en `heroes/client/loader.swf`) o rediseñarlo.
10. **Gladiatrool**: ¿el loader lleva incrustados los `client-*.json` del servidor o los carga? Afecta al pipeline de datos.
11. **Repositorio de Hetwan**: no tiene nada de multicuenta ni de Héroes. Su `packages/dofus1-registry` está **vacío en el clon** (submódulo sin inicializar), así que no se ha podido revisar.
