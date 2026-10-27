# Sprint 30: audio, ajustes, atajos de teclado configurables e i18n

| Campo | Valor |
|---|---|
| Ejecutor principal | SONNET (ventana de ajustes y editor de atajos sobre el sistema de diseño; índice y motor de audio, almacén de ajustes, registro y despachador de atajos, motor i18n y comprobadores) + OPUS (ciclo día/noche en el renderer, que toca la escena del mundo) |
| Revisión | SONNET por tarea en T7 a T9; OPUS final del sprint. T1 a T6 (spec cerrada) pasan directas con sus checks en verde |
| Depende de | 07 (exportación de audio), 12 (renderer y `setGridVisible`), 13 (eventos `actorAnimEvent` de sonido), 15 (`t()`, escala, componentes), 16 (HUD, chat y barra de accesos), 19 (`routeAudio`, `audioGate`, `heroes.controls`), 24 (teclado de código), 26 (`MERGE_RUNE`) |
| Carril | Serie |
| Acerca al modo Héroes | Indirecto: la música sale solo de la principal y los efectos solo de la sesión visible (D §2.6), y los ajustes son únicos para todo el equipo (sprint 19, «Opciones compartidas») |

## Objetivo

Al terminar, la app suena: música por mapa con fundido, ambiente con ruidos aleatorios, efectos de los actores y sonidos de interfaz, en dos buses (música de la sesión principal, efectos de la sesión visible) con volúmenes y silencio por canal. Hay una ventana «Opciones» con pestañas General, Pantalla, Combate, Chat, Audio, Atajos e Idioma; cada opción se guarda en el almacén `settings` y se aplica en caliente a todas las sesiones. Todos los atajos del juego son configurables (principal y alternativo), se detectan conflictos con los de Héroes y se pueden restablecer. La interfaz está completa en español y existe la traducción al francés, conmutables sin reiniciar. El mundo exterior se oscurece según la hora del servidor si el ciclo día/noche está activo. Se comprueba con tests de tabla, `check-i18n`, capturas aprobadas y `pnpm test:ui -- sprint30`.

## Contexto mínimo

### Maqueta aprobada (manda sobre las maquetas de texto de este sprint)

Aprobada por el usuario en octubre de 2026 (índice y decisiones globales en `docs/maquetas/README.md`). Si el texto de una tarea y la maqueta no coinciden en lo visual, manda la maqueta; los datos y las reglas de protocolo siguen saliendo del Java de Demonis.

Opciones y atajos v13 (20-oct-2026). Captura `docs/maquetas/capturas/30-opciones.webp`; comportamiento en `docs/maquetas/fuente/menu/menus.js`.

- **Opciones (O):** navegación a la izquierda por secciones (General, Gráficos, Sonido, Chat, Interfaz, Atajos) y a la derecha filas de pergamino con interruptores, desplegables y deslizadores con su valor; pie con «Restablecer esta sección» y «Los cambios se aplican al momento».
- **Atajos:** tabla acción y tecla; pulsar la tecla de una fila la pone en «Pulsa una tecla…» y la siguiente pulsación la asigna (`Esc` cancela). Teclas por defecto de la maqueta: Ficha C, Inventario I, Hechizos S, Oficios J, Misiones Q, Mapa del mundo M, Amigos F, Gremio G, Opciones O, Montura D, Pasar turno Espacio, hechizos de la barra 1 a 0, responder al último privado R, cerrar ventana Esc.
- La opacidad del chat (sección Chat) cambia la capa flotante del sprint 16 al momento.

### Ampliaciones de contratos

- **Ampliación de C2**: la clave `settings` de `StoreKey` (ya existe) guarda `SettingsV1` (abajo). No se añade ninguna clave nueva: los atajos del juego viven en `settings.shortcuts`; los de Héroes siguen en `heroes.controls` (sprint 19).
- **Ampliación de C4**: `game-core/src/settings/` (`SettingsV1`, `parseSettings`, `DEFAULT_SETTINGS`), `game-core/src/shortcuts/` (registro, `canonicalKey`, `matchBinding`, `validateBindings`), `game-core/src/audio/` (`resolveSound`, `selectMusic`, `nextAmbientNoise`). Todo puro, sin DOM.
- **Ampliación de C6**: `assets-out/audio/index.json` (forma abajo). Si el sprint 07 ya la produjo con otra forma, T1 la adapta aquí y lo anota; las rutas `audio/fx/<id>.mp3` y `audio/music/<nombre>.mp3` de C6 no cambian.
- **Ampliación de C8**: `useSettings()`, `useSetting(path)`, `setSetting(path, value)`, `useShortcut(actionId, handler, opts)`, `t(key, params)` con plurales, `formatNumber`, `formatDate` y `setLanguage(lang)` exportados por `@dc/ui`.
- **Ampliación de C7**: `WorldView.setDaylight(level: number)` (0 = noche cerrada, 1 = día) que hace T8.
- La CSP del renderer (sprint 00) añade `media-src 'self' dca:` y `connect-src 'self' dca:` para cargar audio.

### Audio en lang (VERIFICADO, `lang/es/audio.json` del sprint 06 = familia `audio` v1141, A §5.2 y §8.2)

| Variable | Forma | Ejemplo real |
|---|---|---|
| `AUEC` | `{ "<NOMBRE>": idEfecto }`, 766 entradas | `"CLICK": 627`, `"ERROR": 532`, `"PAGES": 325`, `"TURN_START": 69` |
| `AUE` | `{ "<id>": { f, v, l, s, o } }`, 766 entradas | `"627": {"f":"fx_627.mp3","v":100,"l":false,"s":false,"o":0}` |
| `AUMC` | `{ "<NOMBRE>": idMúsica }`, 42 | `"PLACE_AMAKNA": 115`, `"FIGHT_AMAKNA": 32` |
| `AUM` | `{ "<id>": { f, v, l, s, o } }`, 42 | `"115": {"f":"loc_amakna.mp3","v":100,"l":true,"s":false,"o":0}` |
| `AUAC` | `{ "<NOMBRE>": idAmbiente }`, 20 | `"ENVIRONMENT_COUNTRYSIDE": 1` |
| `AUA` | `{ "<id>": { n:[idsRuido], bg:[idsFondo], mind, maxd } }`, 20 | `"1": {"n":[514,513,512,511,510],"bg":[515],"mind":15,"maxd":30}` |

- `v` es el volumen en % (valores reales de 10 a **150**: puede pasar de 100). `l` = bucle. En los datos reales `s` y `o` valen siempre `false` y `0`; se conservan sin uso.
- `GAME_EVENT` (766) apunta a `f:"EVENT"`, que no es un `fx_*.mp3`: se ignora. A §8.2 cuenta 3 entradas de `AUE` sin export (`speakingItems_1..3`).
- Resolución de nombre (A §8.2, paso a mayúsculas INFERIDO): `SOMA.playSound("hit_defaut")` → `AUEC["HIT_DEFAUT"]` → `AUE[466]` → `fx_466.mp3`. Los eventos `sound` de los sprites (sprint 13, `actorAnimEvent` con `soundId`) traen ese nombre.
- Mapa: `MapState.musicId` y `MapState.ambianceId` (sprint 11, del `GDM` completo; A §4.2: `musicId` → `AUM`, `ambianceId` → `AUA`; 0 = ninguno).

Forma de `assets-out/audio/index.json` (ampliación de C6, JSON estable del sprint 05):

```json
{ "version": 1,
  "effects":   { "<id>": { "file": "fx/<id>.mp3", "volume": 100, "loop": false } },
  "effectNames": { "<NOMBRE>": <id> },
  "musics":    { "<id>": { "file": "music/<nombre sin .mp3>.mp3", "volume": 100, "loop": true } },
  "musicNames": { "<NOMBRE>": <id> },
  "ambiances": { "<id>": { "noises": [<idEfecto>], "backgrounds": [<idEfecto>], "minDelaySec": 15, "maxDelaySec": 30 } },
  "ambianceNames": { "<NOMBRE>": <id> },
  "missing": [<idEfecto sin fichero>] }
```

### Dos buses y Héroes (D §2.6; sprint 19 «Audio en dos buses»)

```
master ─┬─ musicBus  (gain = music/100)   ← solo sesión principal  (routeAudio bus "music")
        └─ fxBus ─┬─ sfx     (gain = sfx/100)     ← solo sesión activa (bus "sfx")
                  ├─ ambient (gain = ambient/100) ← solo sesión activa (bus "ambient")
                  └─ ui      (gain = ui/100)      ← sin filtro (no depende de sesión)
```

- Toda reproducción de sesión pasa por `audioGate(sessionId, bus)` (sprint 19). La interfaz (`ui`) no pasa por la puerta.
- La música de la principal sigue sonando al cambiar de héroe visible; el ambiente cambia al del mapa de la sesión visible.
- Ganancia final de un efecto = `master/100 × bus/100 × volume/100` (con `volume` hasta 150). Silenciar música o sonidos pone a 0 el bus correspondiente sin perder el valor del deslizador.

### `SettingsV1` (forma exacta; la valida `parseSettings`)

| Clave | Tipo y defecto | Texto en la UI | Equivalente Flash (lang `lang`) | Consumidor |
|---|---|---|---|---|
| `version` | `1` | | | |
| `general.language` | `"es" \| "fr"`, `"es"` | Idioma | | T5 |
| `general.confirmDropItem` | bool, `true` | Pedir confirmación al tirar un objeto al suelo | `OPTION_CONFIRM_DROPITEM` | sprint 21, `dropItem` |
| `general.confirmUnknownRecipe` | bool, `true` | Confirmar las recetas desconocidas | `OPTION_WRONG_CRAFT_CONFIRM` | sprint 24, `craft` |
| `general.ignoreFastClicks` | bool, `true` | Ignorar clics de movimiento muy seguidos (menos de 800 ms) | | sprint 14, pregunta 4 |
| `display.uiScale` | `"auto"` o número 0.75 a 2 (paso 0.05), `"auto"` | Tamaño de la interfaz | | sprint 15, `scale.ts` |
| `display.fpsCap` | `30 \| 60 \| 0` (0 = sin límite), `60` | Fotogramas por segundo | | sprint 12, ticker de Pixi |
| `display.showGrid` | bool, `false` | Mostrar la rejilla | `OPTION_GRID` | sprint 12, `setGridVisible` |
| `display.showCoords` | bool, `true` | Mostrar las coordenadas del mapa | `OPTION_MAPINFOS` | sprint 16, `MapInfo` |
| `display.transparentPlayers` | bool, `false` | Mostrar a los jugadores en transparencia | `OPTION_TRANSPARENCY` | sprint 13 |
| `display.showAllMonsters` | bool, `false` | Mostrar todos los monstruos de un grupo | `OPTION_VIEWALLMONSTERINGROUP` | sprint 13 |
| `display.dayNight` | bool, `true` | Ciclo día/noche en los mapas exteriores | `OPTION_NIGHT_MODE` | T8 |
| `combat.fightAnimations` | bool, `true` | Animaciones de combate | `OPTION_FIGHT_ANIMATIONS`, `FightAnimations` | sprint 18 |
| `combat.creaturesMode` | entero 0 a 64, `0` (0 = nunca) | Pasar a modo criaturas a partir de N luchadores | `OPTION_CREATURESMODE`, `DemonisFightCreatures` | sprint 18 |
| `combat.hideFightResult` | bool, `false` | Ocultar la ventana de fin de combate | `OPTION_SKIP_LOOT_PANEL`, `DemonisHideFightResult` | sprint 18 |
| `combat.lightEndFight` | bool, `false` | Resultado de combate compacto | `UseLightEndFightUI` | sprint 18 |
| `combat.hideLevelPopup` | bool, `false` | Ocultar la ventana de subida de nivel | `DemonisHideLevelPopup` | sprint 21 |
| `combat.showMoveRange` | bool, `true` | Mostrar el alcance de movimiento | `OPTION_SPRITEMOVE` | sprint 18 |
| `combat.highlightTargets` | bool, `true` | Resaltar las casillas alcanzables | `OPTION_LINEOFSIGHT` | sprint 18 |
| `combat.turnStartSound` | bool, `true` | Sonido al empezar mi turno | `OPTION_STARTTURNSOUND` | T2 (`TURN_START`) |
| `combat.chatFightInfo` | bool, `true` | Información de combate en el chat | `OPTION_CHATEFFECTS` | sprint 16/18 |
| `chat.timestamps` | bool, `false` | Hora de los mensajes | `OPTION_USE_CHATTIMESTAMP` | sprint 16 |
| `chat.censorship` | bool, `false` | Filtrar palabras ofensivas | `OPTION_CENSORSHIP_FILTER` | sprint 16 |
| `audio.master` / `music` / `sfx` / `ambient` / `ui` | enteros 0 a 100; `80`, `60`, `80`, `60`, `70` | General, Música, Efectos, Ambiente, Interfaz | `MUSICS`, `SOUNDS` | T2 |
| `audio.muteMusic` / `audio.muteSounds` | bool, `false` | Silenciar la música / los sonidos | `MUTE_MUSIC`, `MUTE_SOUNDS` | T2 |
| `audio.muteWhenUnfocused` | bool, `false` | Silenciar con la ventana en segundo plano | | T2 |
| `shortcuts` | `{ "<actionId>": { main: Binding \| null, alt: Binding \| null } }` | Pestaña Atajos | `SSK`/`SH` (lang `shortcuts`) | T4 |

- `Binding = { key: string, ctrl: boolean, shift: boolean, alt: boolean }` (ver «Teclas»).
- Reglas de `parseSettings(raw)`: devuelve `{ settings, errors: [{ path, reason }] }`; claves desconocidas se descartan; valor fuera de rango o de tipo erróneo → defecto y error; sin `version` se trata como v1; `shortcuts` solo conserva acciones del registro y pasa por `validateBindings`. Nunca lanza.
- Guardado: `setSetting` actualiza en memoria al momento y escribe en `window.dc.store.set("settings", …)` con un retardo de 300 ms (agrupa cambios). Un fichero corrupto (sprint 03: `set` rechaza `"corrupt"`) deja la app con los valores por defecto y un aviso en la pestaña General; no se sobrescribe.
- Los ajustes son **globales** (sprint 19): ninguno se guarda por sesión.

### Teclas (lang `shortcuts` v1147, VERIFICADO con el JSON convertido; decisión de este sprint para Electron)

- Lang: `SH[acción] = { s, k, c, d }` (74 acciones; `c` = categoría `SSC`: 1 Otros, 2 Chat, 3 Barra rápida, 4 Interfaz, 5 Menús, 6 Combate, 7 Código de puerta, 8 Barra desplazable); `SSK["<distribución>|<acción>"] = { s, c, k, o [, s2, c2, k2, o2] }` con distribuciones `SST` 1 (francés), 3 (inglés EE. UU.), etc. `c` modificador (0 ninguno, 1 Ctrl, 2 Mayús), `k` keyCode Flash, `s` texto, `s2/c2/k2/o2` atajo alternativo. `o: true` aparece en letras y dígitos y `o: false` en `Enter`, `F1`, `Esc`, flechas del chat y combinaciones con `Ctrl`: **INFERIDO** que `o` significa «desactivado mientras se escribe en un campo».
- Electron: `canonicalKey(e: KeyboardEvent)`: si `e.code` es `KeyA`..`KeyZ` y `e.key` es una sola letra latina, la tecla es esa letra en mayúscula (`"I"`; así `I` abre el inventario en QWERTY, AZERTY y QWERTZ, como decidió el sprint 14 para `A`); si no, `e.code` tal cual (`Digit1`, `F1`, `Enter`, `Escape`, `Space`, `ArrowUp`, `PageUp`, `Delete`, `Backquote`, `IntlBackslash`, `NumpadAdd`, `NumpadSubtract`…). Los dígitos van por posición física (`Digit1` aunque en AZERTY se escriba `&`).
- Etiqueta visible: letras tal cual; para códigos físicos, `navigator.keyboard.getLayoutMap()` si existe (Chromium), con respaldo al nombre del código en español (`Retroceso`, `Supr`, `Re Pág`, `Av Pág`, `Flecha arriba`…).
- Precedencia: (1) atajos de Héroes en fase de captura (sprint 19, no se tocan); (2) contexto activo (`codePad`, `fm`, `dialog`, `chatInput`); (3) contexto `world`. Con el foco en un campo de texto solo disparan los atajos con `whileTyping: true`.

Registro de acciones (ids en inglés; defectos tomados de la distribución 3 de `SSK` y traducidos con la regla anterior; «fija» = no editable):

| Acción | Categoría | Defecto principal | Alternativo | Contexto | `whileTyping` | Flash (`SH`) | Consumidor |
|---|---|---|---|---|---|---|---|
| `escape` | Otros | `Escape` (fija) | | todos | sí | `ESCAPE` | sprint 16 |
| `acceptDialog` | Otros | `Enter` (fija) | | `dialog` | sí | `ACCEPT_CURRENT_DIALOG` | sprint 15 `Dialog` |
| `showTriggers` | Otros | `A` | | `world` | no | `SHOWTRIGGERS` | sprint 14 |
| `monsterTooltips` | Otros | `Z` (mantener) | | `world` | no | `SHOWMONSTERSTOOLTIP` | sprint 13 |
| `hideSprites` | Otros | `E` (mantener) | | `world` | no | `HIDESPRITES` | sprint 13 |
| `mounting` | Otros | `Shift+D` | | `world` | no | `MOUNTING` | sprint 24 |
| `fullscreen` | Otros | `Ctrl+F` | | todos | sí | `FULLSCREEN` | T6 (`BrowserWindow.setFullScreen`) |
| `chatSend` | Chat | `Enter` (fija) | | `chatInput` | sí | `SEND_CHAT_MSG` | sprint 16 |
| `chatTeam` | Chat | `Shift+Enter` | | `chatInput` | sí | `TEAM_MESSAGE` | sprint 16 |
| `chatGuild` | Chat | `Ctrl+Enter` | | `chatInput` | sí | `GUILD_MESSAGE` | sprint 16 |
| `chatHistoryUp` / `chatHistoryDown` | Chat | `ArrowUp` / `ArrowDown` | | `chatInput` | sí | `HISTORY_UP/DOWN` | sprint 16 |
| `whisperHistoryUp` / `whisperHistoryDown` | Chat | `Shift+ArrowUp` / `Shift+ArrowDown` | `PageUp` / `PageDown` | `chatInput` | sí | `WHISPER_HISTORY_UP/DOWN` | sprint 16 |
| `autocomplete` | Chat | `Ctrl+ArrowRight` | | `chatInput` | sí | `AUTOCOMPLETE` | sprint 16 |
| `chatMinimize` / `chatMaximize` | Interfaz | `NumpadSubtract` / `NumpadAdd` | | `world` | no | `MINI` / `MAXI` | sprint 16 |
| `quickSlot1`..`quickSlot10` | Barra rápida | `Digit1`..`Digit9`, `Digit0` | | `world` | no | `SH1`..`SH7` (ampliado) | sprint 16/18 |
| `quickSlot11`..`quickSlot20` | Barra rápida | `Ctrl+Digit1`..`Ctrl+Digit0` | | `world` | no | `SH8`..`SH14` (ampliado) | sprint 16/18 |
| `quickBarSwap` | Barra rápida | `IntlBackslash` | | `world` | no | `SWAP` | sprint 16 |
| `toggleGrid` | Interfaz | `Shift+Digit5` | | `world` | no | `GRID` | sprint 12 |
| `toggleCoords` | Interfaz | `Shift+Digit7` | | `world` | no | `COORDS` | sprint 16 |
| `toggleTransparency` | Interfaz | `Shift+Digit2` | | `world` | no | `TRANSPARENCY` | sprint 13 |
| `toggleBuffs` | Interfaz | `Shift+Digit6` | | `world` | no | `BUFF` | sprint 18 |
| `toggleTurnIllustration` | Interfaz | `Shift+Digit1` | | `world` | no | `STRINGCOURSE` | sprint 18 |
| `toggleSpriteInfos` | Interfaz | `Shift+Digit3` | | `world` | no | `SPRITEINFOS` | sprint 18 |
| `toggleFightInfos` | Interfaz | `Ctrl+I` | | todos | sí | `TOGGLE_FIGHT_INFOS` | sprint 16 |
| `openInventory` | Menús | `I` | | `world` | no | `INVENTORY` | sprint 21 |
| `openCharacteristics` | Menús | `C` | | `world` | no | `CHARAC` | sprint 21 |
| `openSpells` | Menús | `S` | | `world` | no | `SPELLS` | sprint 21 |
| `openQuests` | Menús | `Q` | | `world` | no | `QUESTS` | sprint 29 |
| `openWorldMap` | Menús | `M` | | `world` | no | `MAP` | sprint 16 (minimapa) |
| `openFriends` | Menús | `F` | | `world` | no | `FRIENDS` | sprint 23 |
| `openGuild` | Menús | `G` | | `world` | no | `GUILD` | sprint 23 |
| `openMount` | Menús | `D` | | `world` | no | `MOUNT` | sprint 24 |
| `openConsole` | Menús | `Ctrl+Backquote` | | todos | sí | `CONSOLE` | sprint 16 (consola admin) |
| `openOptions` | Menús | `Ctrl+O` | | todos | sí | | T7 |
| `passTurn` | Combate | `F1` | | `world` en pelea | sí | `NEXTTURN` | sprint 18 (`passTurn` o `GR1` en colocación) |
| `weaponAttack` | Combate | `Backquote` | | `world` en pelea | no | `SH0` | sprint 18 |
| `showCell` | Combate | ninguno | | `world` en pelea | no | `SHOW_CELL` | sprint 18 |
| `codeNext` / `codePrevious` | Código | `ArrowRight` / `ArrowLeft` | | `codePad` | sí | `CODE_NEXT/PREVIOUS` | sprint 24 |
| `codeClear` | Código | `Space` | `Delete` | `codePad` | sí | `CODE_CLEAR` | sprint 24 |
| `mergeRune` | Forjamagia | ninguno | | `fm` | no | `MERGE_RUNE` | sprint 26 |

- No se registran las acciones de la barra desplazable (`MOVABLEBAR*`), `ALLOWSCALE` ni `CONSOLESIZE`: el cliente no tiene esas piezas. Se anota en el informe.
- `validateBindings(shortcuts, heroesControls)`: devuelve los conflictos `{ a, b, binding }` cuando dos acciones con contextos que se solapan (`todos` solapa con cualquiera) comparten combinación, y los choques con cualquier atajo de `heroes.controls` o con `Alt+H` (reservado). Las acciones «fija» no se pueden cambiar ni dejar vacías.

### Ciclo día/noche

- **INFERIDO**: el cliente Flash tiene `dofus.managers.NightManager` y la opción `NightMode` (cadenas `NightManager`, `_btnNightMode`, `OPTION_NIGHT_MODE` en `loader.swf`); la hora viene de `BT<msEpoch+3600000>` (P §5.5) y solo afecta a mapas con `outdoor` (A §4.2 `bOutdoor`). La curva exacta (horas, colores, transiciones) no está documentada: T8 la extrae del AS2 descompilado con FFDec (`tools/pipeline/vendor`, sprint 05) antes de programar.

### i18n (sprint 15 creó `t(key, params)` y `packages/ui/src/i18n/es.json`)

- Idiomas: `es` (completo, referencia) y `fr`. Claves en inglés con puntos (`fm.history.title`).
- Plurales: claves con sufijo `_one` / `_other` elegidas con `Intl.PluralRules(lang)`; `t("hdv.items", { count })`.
- Números con separador de miles de espacio fino (U+202F), como `NumberInput` del sprint 15; fechas con `Intl.DateTimeFormat(lang)`.
- Datos de juego (lang de Ankama): `assets-out/lang/<idioma>/` (A §5.3). Si una familia falta en `es`, se usa `fr` (A §5.3, INFERIDO). Cambiar el idioma recarga `LangData` y vuelve a pintar; los paquetes ya recibidos no se piden de nuevo. El idioma que el login manda al servidor (`1.43.7|<idioma>`, P §6) solo cambia en las conexiones nuevas.
- El lang `es` trae muchos textos en francés (A §5.2). Este sprint añade `packages/ui/src/i18n/lang-overrides/es.json` con traducciones al español de los textos `lang` más frecuentes (`Im`, `INFOS_*`, `ERROR_*`), que se fusionan por encima de la familia `lang` al cargarla (pregunta abierta 4 del sprint 16).

## Entregables

| Ruta | Qué es |
|---|---|
| `tools/pipeline/src/stages/audio-index.ts` | Solo si el sprint 07 no dejó `audio/index.json` con la forma de arriba |
| `packages/game-core/src/audio/{sounds,music,ambient}.ts` | `resolveSound`, `selectMusic`, `nextAmbientNoise` |
| `apps/desktop/src/renderer/audio/{AudioManager,bridge}.ts` | Motor WebAudio y enganche con mundo, sesiones y ajustes |
| `packages/game-core/src/settings/{schema,parse}.ts` | `SettingsV1`, `DEFAULT_SETTINGS`, `parseSettings` |
| `packages/game-core/src/shortcuts/{registry,keys,match,validate}.ts` | Registro, `canonicalKey`, `matchBinding`, `validateBindings` |
| `packages/ui/src/settings/{store,useSettings}.ts`, `packages/ui/src/shortcuts/useShortcut.ts` | Hooks de ajustes y atajos |
| `apps/desktop/src/renderer/shortcuts/ShortcutDispatcher.ts` | Un `keydown` por ventana con contextos |
| `packages/ui/src/i18n/{index.ts,es.json,fr.json,format.ts}`, `packages/ui/src/i18n/lang-overrides/es.json` | Motor, textos y traducciones del lang |
| `packages/ui/scripts/check-i18n.ts` | Comprobador de claves y de texto literal en JSX |
| `packages/world/src/daylight/*` | Ciclo día/noche (T8) |
| `packages/ui/src/panels/options/*` | Ventana «Opciones» y pestaña Atajos |
| `packages/ui/test/{settings,shortcuts,options}/*.test.tsx`, `apps/desktop/e2e/visual/sprint30-*.spec.ts`, `apps/desktop/e2e/sprint30.spec.ts` | Tests y capturas |
| `sprints/reports/sprint-30.md` | Informe |

## Tareas

### T1: índice de audio y funciones puras de sonido (SONNET, datos y reglas con salida determinista)

- **Lectura:** este sprint, «Audio en lang» y forma de `index.json`; A §8.2; `tools/pipeline` (etapa de audio del sprint 07, si existe); `lang/es/audio.json` del sprint 06.
- **Pasos:**
  1. Si `assets-out/audio/index.json` existe, test de forma (`audio index matches C6 shape`); si no existe o no cuadra, etapa `audio-index` que lo genera desde `lang/<idioma>/audio.json` (`AUE`, `AUM`, `AUA` y sus `*C`) y el listado real de `assets-out/audio/` (`missing` = efectos sin fichero). JSON estable, orden por id.
  2. `resolveSound(nameOrId, index)`: número o texto numérico → ese id; texto → `effectNames[nombre.toUpperCase()]`; devuelve `{ id, file, volume, loop } | null` (`null` si no existe o está en `missing`; se cuenta en `audioStats.unknown`).
  3. `selectMusic(state, index)`: `MapState.musicId > 0` y presente en `musics` → esa música; si es 0, `null` (se mantiene la que suena: lo decide T2). `selectAmbiance(state, index)` igual con `ambianceId`.
  4. `nextAmbientNoise(ambiance, rng, now)` → `{ effectId, at }` con `at = now + (minDelaySec + rng() × (maxDelaySec - minDelaySec)) × 1000` y `effectId = noises[floor(rng() × noises.length)]`; `rng` inyectado.
- **Checks nombrados:** `audio index matches C6 shape`, `audio-index: same output twice` (si se crea la etapa), `resolveSound: hit_defaut resolves via uppercase`, `resolveSound: numeric id`, `resolveSound: GAME_EVENT is null`, `selectMusic: zero keeps none`, `nextAmbientNoise: delay within min max`, `nextAmbientNoise: deterministic with seeded rng`.
- **Test primero:** no.

### T2: `AudioManager` con dos buses (SONNET, motor con reglas cerradas y tests con un `AudioContext` falso)

- **Lectura:** este sprint, «Dos buses y Héroes»; sprint 19, `audio.ts` y `audioGate`; T1; documentación de Web Audio (`GainNode`, `MediaElementAudioSourceNode`).
- **Pasos:**
  1. `createAudioManager({ context, fetchBuffer, createMediaElement, index, settings, gate, clock })` con el grafo del contexto. Efectos: `fetch(dca://assets/audio/<file>)` + `decodeAudioData`, caché LRU de 64 búferes; como mucho 24 voces simultáneas (la más antigua se corta) y el mismo efecto no se repite antes de 50 ms. Música: `HTMLAudioElement` en bucle conectado al `musicBus`, fundido cruzado de 1 500 ms al cambiar; misma música = no se reinicia. Ambiente: `backgrounds` en bucle y ruidos con `nextAmbientNoise`; al cambiar de ambiente, fundido de 800 ms.
  2. API: `playSfx(sessionId, nameOrId)`, `playUi(nameOrId)`, `setMap(sessionId, { musicId, ambianceId })`, `setSessions({ primaryId, activeId })`, `applySettings(audio)`, `setFocused(bool)`, `stats()`.
  3. Reglas: `playSfx` y el ambiente pasan por `gate(sessionId, "sfx" | "ambient")`; la música solo sigue a `setMap` de la principal; `setSessions` con nueva activa cambia el ambiente al mapa de esa sesión; `muteMusic`/`muteSounds` ponen a 0 sus buses; `muteWhenUnfocused` pone a 0 el `master` con `setFocused(false)`.
  4. `bridge.ts`: se suscribe a `actorAnimEvent` de `WorldView` (sonidos `sound` de la sesión visible), a los cambios de `MapState` de cada sesión, al `HeroesManager` (principal y activa) y a `settings.audio`; con `combat.turnStartSound` toca `TURN_START` al empezar el turno propio (sprint 18).
  5. `apps/desktop/src/main`: `webPreferences.autoplayPolicy = "no-user-gesture-required"`; CSP con `media-src` y `connect-src` de `dca:`.
- **Checks nombrados:** `AudioManager: music only follows primary map`, `AudioManager: sfx from inactive session is dropped`, `AudioManager: same music does not restart`, `AudioManager: crossfade lasts 1500ms`, `AudioManager: mute music keeps slider value`, `AudioManager: volume 150 gives gain 1.5`, `AudioManager: voice limit drops oldest`, `AudioManager: unfocused mutes master when enabled`, `bridge: turn start sound respects setting`.
- **Test primero:** no.

### T3: almacén de ajustes y hooks (SONNET, validación con límites exactos)

- **Lectura:** este sprint, «`SettingsV1`»; C2 (`store`); sprint 03, T6 (rechazos de `store`); sprint 19, «Opciones compartidas».
- **Pasos:**
  1. `schema.ts` con `SettingsV1` y `DEFAULT_SETTINGS` (tabla del contexto, atajos del registro de T4). `parse.ts` con `parseSettings` y sus reglas.
  2. `packages/ui/src/settings/store.ts`: `createSettingsStore(bridge, clock)` → carga una vez, `get()`, `subscribe()`, `set(path, value)` (valida con `parseSettings` el objeto resultante; si el valor no es válido, no cambia nada y devuelve el error), escritura con retardo de 300 ms, `reset(section?)`.
  3. Hooks `useSettings()`, `useSetting(path)` sobre `useSyncExternalStore`; `setSetting(path, value)`.
  4. Un test vigila que ningún ajuste depende de `sessionId` (no hay claves por sesión ni lecturas con `sessionId`).
- **Checks nombrados:** `parseSettings: unknown keys dropped`, `parseSettings: out of range falls back with error`, `parseSettings: never throws on garbage`, `settings store debounces writes 300ms`, `settings store keeps defaults on corrupt file`, `settings are global not per session`.
- **Test primero:** no.

### T4: registro, teclas y despachador de atajos (SONNET, reglas de coincidencia con tabla de casos)

- **Lectura:** este sprint, «Teclas» y la tabla del registro; sprint 19, «Atajos» y `controls.ts`; sprint 16, T6 (orden de `Esc`).
- **Pasos:**
  1. `registry.ts`: la tabla del contexto como datos (`{ id, category, defaults:{ main, alt }, context, whileTyping, fixed, flashId }`). Test que compara los defectos con `lang/es/shortcuts.json` (`SSK["3|<flashId>"]`, `c` y `k`) para las filas con `flashId`, salvo las marcadas «ampliado».
  2. `keys.ts`: `canonicalKey(event)` con la regla del contexto y `formatBinding(binding, layoutMap?)` en español.
  3. `match.ts`: `matchBinding(event, binding)` (los tres modificadores exactos; `Meta` nunca coincide) y `resolveAction(event, ctx: { active: Context[], typing: boolean }, shortcuts)` con la precedencia del contexto.
  4. `validate.ts`: `validateBindings` del contexto.
  5. `ShortcutDispatcher.ts`: un `keydown` en fase de burbuja sobre `window` (los de Héroes van en captura, sprint 19); si una acción coincide, `preventDefault` y llama al manejador registrado con `useShortcut(actionId, handler, { context })`. Acciones de «mantener» (`monsterTooltips`, `hideSprites`) reciben también `keyup`. Sin manejador registrado, la tecla sigue su curso.
- **Checks nombrados:** `canonicalKey: KeyQ with key a gives A`, `canonicalKey: Digit1 on AZERTY stays Digit1`, `matchBinding: requires exact modifiers`, `resolveAction: chat context wins over world`, `resolveAction: typing blocks letters but not F1`, `validateBindings: detects clash with heroes Alt+2`, `validateBindings: Alt+H reserved`, `validateBindings: fixed action cannot be emptied`, `registry defaults match lang SSK layout 3`, `dispatcher: hold action gets keyup`.
- **Test primero:** sí (interpreta las reglas de coincidencia y precedencia del cliente original).

### T5: motor i18n, francés y comprobador (SONNET, mecánico con checks por comando)

- **Lectura:** este sprint, «i18n»; `packages/ui/src/i18n/index.ts` (sprint 15); A §5.3.
- **Pasos:**
  1. `index.ts`: `t(key, params)` con plurales (`_one`/`_other`), respaldo a `es` si falta la clave en `fr` y a la propia clave si falta en `es` (con aviso en desarrollo); `setLanguage(lang)` notifica a los suscriptores; `formatNumber`, `formatDate` en `format.ts`.
  2. Carga de `LangData` por idioma con la regla de respaldo `es` → `fr` por familia y la fusión de `lang-overrides/<idioma>.json` sobre la familia `lang`.
  3. `check-i18n.ts` (se añade a `pnpm check`): (a) toda clave usada en `t("…")` literal existe en `es.json`; (b) no hay claves sin uso en `es.json`; (c) las claves de `fr.json` son un subconjunto de `es.json`; (d) ningún nodo de texto JSX con letras fuera de `t()` en `packages/ui/src` y `apps/desktop/src/renderer` (AST de TypeScript; se permiten números y signos); (e) informe de cobertura `fr` (`fr: N/M claves`). Falla en (a) a (d); (e) solo informa.
  4. Script `pnpm --filter @dc/ui i18n:freq` que cuenta en `fixtures/golden` y `fixtures/scenarios` los `Im<tipo><id>` recibidos y lista las 60 claves `lang` más frecuentes (entrada de T9).
- **Checks nombrados:** `t: plural one and other in es`, `t: falls back to es when fr misses`, `formatNumber: thin space thousands`, `lang loader falls back to fr family`, `lang overrides replace lang keys`, `check-i18n: flags literal JSX text` (fichero de prueba), `pnpm check` en verde con `check-i18n`.
- **Test primero:** no.

### T6: aplicar los ajustes a sus consumidores (SONNET, cableado sin maquetación)

- **Lectura:** este sprint, columna «Consumidor» de `SettingsV1` y del registro; `useSetting` y `useShortcut` (T3 y T4); ficheros de cada consumidor que nombra la tabla.
- **Pasos:**
  1. Para cada fila de `SettingsV1` y del registro de atajos, conecta el consumidor: lee el ajuste con `useSetting` (o con el store en código no React) y registra el atajo con `useShortcut`. Cambios en caliente: ningún ajuste pide reiniciar salvo `general.language` para el login (anotado).
  2. Si un consumidor no existe en el código (por ejemplo, una opción del sprint 18 que no se hizo), la opción se marca `hidden` en el esquema de la UI, se anota en `docs/backlog.md` y en el informe; no se inventa la función.
  3. Tabla en el informe: ajuste o acción, consumidor, test que lo prueba.
  4. Para respetar el límite de lectura, la tarea se ejecuta en dos pasadas con contexto propio: T6a (filas de `SettingsV1`) y T6b (acciones del registro); cada pasada lee solo los consumidores de sus filas.
- **Checks nombrados:** `showGrid setting toggles world grid`, `showCoords hides MapInfo`, `confirmDropItem asks before OD`, `uiScale overrides auto scale`, `fpsCap 30 sets ticker max fps`, `quickSlot3 key triggers slot 3`, `openInventory key opens inventory`, `passTurn key sends pass in own turn`, más un test por fila conectada (nombres en el informe).
- **Test primero:** no.

### T7: ventana «Opciones» (SONNET, panel denso con maqueta cerrada)

- **Lectura:** `docs/design-system.md`; este sprint, `SettingsV1`; hooks de T3; `NumberInput`, `Checkbox`, `Tabs` y `Window` del sprint 15.
- **Maqueta:** `<Window id="options" title="Opciones" width={720} height={560}>`. Columna izquierda de 160 con `Tabs` verticales (General, Pantalla, Combate, Chat, Audio, Atajos, Idioma; pestaña activa `--c-wood-800` con texto claro); contenido de 528 con scroll. Cada opción booleana: fila de 36 con `Checkbox` y su texto; numéricas con `NumberInput` de 96 a la derecha; enumeradas con `Select` de 160. Audio: cinco filas de 44 con etiqueta (120), `Slider` 0 a 100 (300; si no existe en `@dc/ui`, se crea con Base UI `Slider` siguiendo el sistema de diseño) y valor (40), y debajo las tres casillas de silencio; botón `secondary` «Probar sonido» (`CLICK` por el bus `ui`). Idioma: dos tarjetas de 240×64 (Español, Français) con la activa en `--c-accent-soft`. Pie: «Restablecer esta sección» (`secondary`) a la izquierda y «Cerrar» (`primary`) a la derecha.
- **Estados:** normal, opción oculta (no se pinta), fichero de ajustes corrupto (franja `--c-danger` en General: «No se pudieron leer tus ajustes; se usan los de por defecto y el fichero se conserva»), audio no disponible («No hay salida de audio»), deshabilitado en pelea para opciones que no se pueden cambiar en pelea (ninguna en v1; el estado existe para el futuro).
- **Interacciones:** cada cambio se aplica al momento; `openOptions` (`Ctrl+O`) y el botón de la barra de menús del sprint 16 abren la ventana; `Esc` la cierra.
- **Checks nombrados:** `OptionsWindow toggles setting immediately`, `OptionsWindow audio slider updates bus`, `OptionsWindow reset section restores defaults`, `OptionsWindow corrupt banner`; capturas `sprint30-options-general.png`, `sprint30-options-audio.png`, `sprint30-options-language.png` aprobadas (umbral 1 %).
- **Test primero:** no.

### T8: ciclo día/noche en el mundo (OPUS, toca la escena y una regla del cliente original)

- **Lectura:** este sprint, «Ciclo día/noche»; `packages/world/README.md` (capas, sprint 12); `tools/pipeline` (FFDec del sprint 05); P §5.5 (`BT`).
- **Pasos:**
  1. Descompila con FFDec `dofus.managers.NightManager` y la opción `NightMode` de `loader.swf` y copia en `docs/daynight.md` la regla exacta: horas, niveles, colores o matriz de color, transición y a qué capas afecta (con el nombre de la función del AS2). Si el AS2 usa una tabla, se copia tal cual.
  2. Tests primero con esa tabla (`daylightAt(serverMs)` → nivel o color) y salida en rojo en el informe.
  3. `game-core`: hora del servidor a partir de `BT` y del `Clock` (desfase guardado al recibir `BT`). `world`: `setDaylight(level)` aplica el filtro (o la matriz) solo a las capas de mapa y actores de mapas `outdoor`, nunca a la UI ni a los nombres; se actualiza una vez por minuto o al cambiar de mapa. Con `display.dayNight = false`, nivel 1.
- **Checks nombrados:** `daylightAt matches NightManager table`, `daylight ignored indoors`, `daylight disabled by setting`; capturas `sprint30-night-outdoor.png` y `sprint30-night-indoor.png` aprobadas, con la hora fijada por reloj falso.
- **Test primero:** sí (interpreta una regla del cliente original).

### T9: pestaña Atajos y traducciones (SONNET, formulario con maqueta cerrada y revisión de textos)

- **Lectura:** `docs/design-system.md`; este sprint, «Teclas» y tabla del registro; `validateBindings` y `formatBinding` (T4); `ShortcutsTab` del sprint 19 (mismo patrón de grabación); salida de `i18n:freq` (T5).
- **Pasos:**
  1. **Pestaña «Atajos»** dentro de «Opciones»: buscador de 240 arriba; lista agrupada por categoría (cabeceras de 28 en `--c-parch-400`); filas de 36 con el nombre de la acción (resto), botón «Principal» (140) y botón «Alternativo» (140) que muestran `formatBinding`; las «fija» con candado y deshabilitadas. Al pulsar un botón: modo grabación («Pulsa una combinación…», `Esc` cancela, `Retroceso` borra); si `validateBindings` da conflicto, aviso en la fila en `--c-danger` con la acción que choca y botones «Reemplazar» (quita el atajo a la otra) y «Cancelar». Al final, una sección de solo lectura «Héroes» con los atajos de `heroes.controls` y el enlace «Editar en el panel Héroes». Pie: «Restablecer atajos».
  2. **Traducciones**: revisa `es.json` (ortografía, tildes, tono, sin muletillas); escribe `fr.json` completo; escribe `lang-overrides/es.json` con las 60 claves de `i18n:freq` traducidas al español respetando los parámetros (`%1`, `#1`…) tal cual.
- **Checks nombrados:** `ShortcutsTab records binding and saves`, `ShortcutsTab shows clash and replaces`, `ShortcutsTab fixed action locked`, `ShortcutsTab heroes section read only`, `check-i18n` con `fr` al 100 %; captura `sprint30-options-shortcuts.png` aprobada.
- **Test primero:** no.

### T10: e2e de la app (SONNET, flujos reales sin criterio visual)

- **Lectura:** `docs/TESTING.md`; `apps/desktop/e2e` (sprints 15, 16 y 19); hooks de prueba de T2 (`stats()`).
- **Pasos:** `apps/desktop/e2e/sprint30.spec.ts` con `--dc-user-data` temporal y dos cuentas (`dctest1` principal, `dctest2`): (1) bajar «Música» a 10, reiniciar la app y comprobar que sigue en 10; (2) pulsar `I` con el mundo enfocado abre el inventario; con el foco en el chat, `I` escribe una «i»; (3) reasignar `openInventory` a `Shift+I`, comprobar que `I` ya no abre y `Shift+I` sí; (4) con las dos sesiones, `AudioManager.stats()` muestra la música del mapa de la principal y, al cambiar a `h2` en otro mapa, el ambiente del mapa de `h2` sin cambiar la música; (5) cambiar a francés y comprobar el título «Options» de la ventana sin reiniciar.
- **Checks nombrados:** `pnpm test:ui -- sprint30` con todos los casos en verde.
- **Test primero:** no.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| Checks de T1 | `packages/game-core/test/audio/*.test.ts` | Resolución y ambiente |
| `AudioManager: *`, `bridge: *` | `apps/desktop/test/audio/*.test.ts` | Buses y Héroes |
| `parseSettings: *`, `settings store *` | `packages/game-core/test/settings/*.test.ts`, `packages/ui/test/settings/*.test.ts` | Ajustes |
| `canonicalKey: *`, `matchBinding: *`, `resolveAction: *`, `validateBindings: *`, `registry defaults *` | `packages/game-core/test/shortcuts/*.test.ts` | Atajos |
| Checks de T5 y `check-i18n` | `packages/ui/test/i18n/*.test.ts`, `pnpm check` | i18n |
| Checks de T6 | Junto a cada consumidor | Cableado |
| `daylightAt *` | `packages/world/test/daylight/*.test.ts` | Día y noche |
| Componentes y capturas `sprint30-*.png` | `packages/ui/test/options`, `apps/desktop/e2e/visual` | UI |
| `sprint30` | `apps/desktop/e2e/sprint30.spec.ts` | Flujos reales |

## Criterios de aceptación

```bash
pnpm check                      # incluye check-i18n: "fr: M/M claves"
pnpm test:ui -- sprint30        # e2e en verde y 6 capturas aprobadas
```

El informe incluye la tabla de cableado de T6, la regla de `docs/daynight.md` con la salida en rojo de T8 y la salida en rojo de T4.

## Fuera de alcance

- Más idiomas (de, en, it, nl, pt): la estructura los admite; backlog.
- Cinemáticas con sonido (A §8.3): backlog.
- Sonidos de hechizos y de combate que no emita ya el sprint 18: se conectan si existen eventos; si no, backlog.
- Mando o gamepad: backlog.
- Los atajos de Héroes y su edición: sprint 19 (aquí solo se muestran).

## Trampas conocidas

- **Autoplay de Chromium**: sin `autoplayPolicy` el `AudioContext` nace suspendido y la música no suena hasta el primer clic.
- **CSP**: sin `media-src dca:` y `connect-src dca:` el audio falla en silencio.
- **Música de 110 MB**: no decodificar las músicas con `decodeAudioData`; van por `HTMLAudioElement` en streaming.
- **`v` hasta 150**: la ganancia puede pasar de 1; no recortar a 1.
- **`AUEC` en mayúsculas** y los sprites llaman en minúsculas.
- **`Digit` frente a letra**: los dígitos van por posición física y las letras por carácter; mezclar las dos reglas rompe AZERTY.
- **`Esc`**: el orden del sprint 16 (menú contextual, ventana superior, foco del chat) se conserva; `escape` es una acción «fija».
- **Alt en Windows**: `Alt` solo abre el menú de la ventana si existe; `autoHideMenuBar` y sin menú de aplicación (sprint 00) lo evitan.
- **Idioma del login**: cambiarlo no reconecta; afecta a la siguiente conexión.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | ¿Qué música suena en combate? `AUMC` tiene `FIGHT_*` por zona, pero la regla del Flash no está documentada | Bajo | Se mantiene la del mapa, aplicada (T2, 27-oct-2026): la música no cambia al entrar en pelea. T8 encontró la regla del AS2 (al empezar la pelea, una música al azar de la lista `m` de la subárea, `AudioEvents.onGameStart`; al terminar vuelve la del mapa) y no se implementó; queda en `docs/backlog.md` («Sprint 30, revisión final») |
| 2 | Sonido de mensaje de gremio (`OPTION_GUILDMESSAGESOUND`): no se sabe qué efecto usa | Bajo | La opción no se ofrece hasta encontrar el nombre, aplicada (T3 y T7, 27-oct-2026): `SettingsV1` no la tiene; backlog |
| 3 | Defectos de atajos: distribución 3 (EE. UU.) del lang traducida a teclas físicas, también para teclados españoles | Bajo | Sí, aplicada (T4, 27-oct-2026), con las ampliaciones del orquestador (`openOptions` `O`, `openJobs` `J`, `replyLastWhisper` `R`, `passTurn` con `Espacio` alternativo) y `mergeRune` `Enter` (revisión final, el lang no trae tecla) |
| 4 | Significado de `o` en `SSK` («desactivado mientras se escribe») | Bajo | Se aplica como `whileTyping = !o`, aplicada (T4, 27-oct-2026): lo fija el test `derives whileTyping from the lang (!o) except where the sprint fixes it`; salvo `toggleFightInfos`, `codeNext`, `codePrevious` y `codeClear`, que el sprint fija en «sí». Además, con el foco en un campo ninguna combinación que escriba un carácter dispara |
| 5 | Volúmenes por defecto (80, 60, 80, 60, 70) | Bajo | Esos, aplicada (T3, 27-oct-2026); se ajustan con el usuario tras el e2e |
| 6 | ¿`Enter` (`acceptDialog`) confirma también los diálogos destructivos? | Bajo | No (revisión final, 27-oct-2026): `Dialog` acepta con `Enter` salvo con `tone="danger"` (prop `acceptOnEnter`); borrar personaje, abandonar el combate, liberar o castrar una montura, expulsar o dejar el gremio y quitar héroes o equipos solo se confirman con el botón |
| 7 | Opacidad del chat por defecto (`chat.opacity`) | Bajo | 70 %, la de la maqueta aprobada (`menus.js`), aplicada (T3 y T6a): el fondo del chat pasa del 62 % fijo del sprint 16 al 70 %; las historias `hud--chat--*` del catálogo se regeneraron en la revisión final |
