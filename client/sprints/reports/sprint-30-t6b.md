# Sprint 30, T6b: acciones del registro de atajos conectadas a sus consumidores

Fecha: 27-oct-2026. Ejecutor: `s30_t6b` (Sonnet). Estado: HECHO (16 de las 64 acciones quedan sin consumidor y sin manejador, anotadas abajo).

## Qué se hizo

- **Mecanismo.** `useShortcut`/`registerShortcutHandler` aceptan manejadores que devuelven `false` (tecla no atendida: el despachador no hace `preventDefault`, así `Enter` sobre un botón enfocado sigue pulsándolo). Nuevo `useShortcuts(ids, handler)` para grupos (barra rápida, menús). El despachador ignora los `keydown` ya marcados con `preventDefault` (un campo o panel que ya los atendió) y conserva la guarda de grabación de T9.
- **Contexto.** `shortcutContext()` (`shell/settingsRuntime.ts`) sale del DOM: `chatInput` con el foco dentro del campo del chat (`data-shortcut-context`), `codePad`, `fm` y `dialog` con esa ventana abierta, `world` mientras exista `data-world-status` (el mundo visible). Orden de más a menos específico. La pelea no es un contexto (el tipo `Context` de `game-core` no tiene `fight`): las acciones de Combate usan `world` y su consumidor comprueba la pelea.
- **Mundo.** `WorldInput.keyDown` ya no atiende `A`, `Esc`, `F1` ni los dígitos: solo conserva el `Espacio` de pelea (paneo y «Pasar turno» al soltar). Nuevos `cancelMode()` y `showTriggers()` en el handle. `world/worldShortcuts.ts` registra `showTriggers`, `escape`, `passTurn` y `weaponAttack`. `passTurn` en la colocación hace «Listo» (`fightReady`), como pide el registro (`GR1`). El atajo de desarrollo `Ctrl+G` desaparece: lo sustituye `toggleGrid`.
- **HUD.** `ActiveBanner`: `quickSlot1..20` (en pelea elige el hechizo de la posición `n + 20·(página-1)` con `fightCommands.selectSpell`, solo con la pelea activa; fuera de pelea, en la pestaña Objetos equipa el conjunto rápido de ese hueco) y `quickBarSwap` (alterna Hechizos y Objetos fuera de pelea). `ActiveHudLeft`: `replyLastWhisper` pone `/w <nombre> ` en el chat (`hud/lastWhisper.ts`: el último `whisperFrom` más reciente).
- **Menús.** `InventoryPanels`, `CharacterPanels` (Ficha, Hechizos, Oficios, Amigos y Gremio), `QuestsHost`, `WorldMapHost` y `MountHost` (`openMount` y `mounting`) usan `useShortcut(s)`; se borraron sus `keydown` ad hoc y sus copias de `isEditable`. `fullscreen` (`Ctrl+F`) usa la API HTML de pantalla completa (`shell/fullscreen.ts`), sin IPC con el `BrowserWindow`.
- **Chat.** `ChatInput`: `chatSend`, `chatTeam` (canal `$`), `chatGuild` (canal `%`), `chatHistoryUp` y `chatHistoryDown`; el campo lleva `data-shortcut-context="chatInput"`. Solo queda el `Esc` propio del campo.
- **Ventanas.** `Dialog` registra `acceptDialog` mientras está abierto (el último abierto manda; deja `Enter` a un botón enfocado) y marca `data-shortcut-context="dialog"`. `CodePad`: `Enter` es `acceptDialog` (registrado tras el del `Dialog` para ganarle), `codeClear` vacía el visor; dígitos y Retroceso siguen siendo teclas propias del teclado de código. `FmWindow`: `mergeRune` sustituye al `Enter` del taller. `DeleteDialog` hace `preventDefault` en su `Enter` para no confirmar dos veces.
- **Opciones.** Las filas de pantalla y combate ya existían (T7); T6b solo aplica `HIDDEN_SETTINGS` también a `display.transparentPlayers`, `combat.fightAnimations` y `combat.hideLevelPopup` (hasta ahora se pintaban sin consumidor). No hay claves de i18n nuevas.

## Tabla de cableado

| Acción | Consumidor | Test |
|---|---|---|
| `escape` | `world/worldShortcuts.ts` (`cancelMode`); la ventana superior y el chat siguen en `useHudEscape`, `WindowManager` y `ChatInput` | `WorldInput.fight.test.ts` «escape key leaves spell mode and lets other Esc pass» |
| `acceptDialog` | `ui/components/Dialog/Dialog.tsx`, `ui/panels/house/CodePad.tsx` | `ui/test/shortcuts/consumers.test.tsx` «acceptDialog key confirms the open dialog», «…leaves Enter to a focused button», «…does nothing with the dialog closed or the confirm disabled»; `House.test.tsx` «CodePad submits typed digits» |
| `showTriggers` | `world/WorldInput.ts` (`showTriggers`) + `worldShortcuts.ts` | `WorldInput.test.ts` «showTriggers key asks for the trigger cells and flashes them» |
| `mounting` | `panels/MountHost.tsx` | `shortcutConsumers.test.tsx` «mounting key sends toggleRide» |
| `fullscreen` | `shell/settingsRuntime.ts` + `shell/fullscreen.ts` | `shortcutContext.test.ts` «registers the fullscreen shortcut with the dispatcher», «requests fullscreen and leaves it again» |
| `chatSend` | `ui/hud/Chat/ChatInput.tsx` | `ChatInput.test.tsx` «ChatInput: enter sends via parseChatInput» y «…enter during IME composition does not send»; `ChatPanel.test.tsx`, `ChatTabs.test.tsx` |
| `chatTeam`, `chatGuild` | `ChatInput.tsx` | `ChatInput.test.tsx` «chatTeam and chatGuild keys send to the party and guild channels» |
| `chatHistoryUp`, `chatHistoryDown` | `ChatInput.tsx` | `ChatInput.test.tsx` (pruebas del historial de 20) |
| `replyLastWhisper` | `hud/ActiveHud.tsx` (`ActiveHudLeft`) + `hud/lastWhisper.ts` | `shortcutConsumers.test.tsx` «lastWhisperFrom picks the most recent incoming whisper», «replyLastWhisper key prefills the chat with /w <name>» |
| `toggleGrid` | `world/WorldHost.tsx` | `worldSettings.test.tsx` «toggleGrid key flips display.showGrid in the store» |
| `toggleCoords` | `world/WorldHost.tsx` | `worldSettings.test.tsx` «toggleCoords key flips display.showCoords in the store» |
| `quickSlot1`..`quickSlot20` | `hud/ActiveHud.tsx` (`ActiveBanner`) | `shortcutConsumers.test.tsx` «quickSlot3 key triggers slot 3» (incluye `quickSlot13` y hueco vacío), «quickSlot key equips the quick set of that slot outside fights», «quickSlot key ignores placement phase» |
| `quickBarSwap` | `ActiveBanner` | `shortcutConsumers.test.tsx` «quickBarSwap key switches between spells and items» |
| `openInventory` | `panels/InventoryPanels.tsx` | `shortcutConsumers.test.tsx` «openInventory key opens inventory» |
| `openCharacteristics`, `openSpells`, `openJobs`, `openFriends`, `openGuild` | `panels/CharacterPanels.tsx` | `shortcutConsumers.test.tsx` «openCharacteristics, openSpells, openJobs, openFriends and openGuild keys toggle their panels» |
| `openQuests` | `panels/QuestsHost.tsx` | `shortcutConsumers.test.tsx` «openQuests key toggles the quest journal» |
| `openWorldMap` | `panels/WorldMapHost.tsx` | `shortcutConsumers.test.tsx` «openWorldMap key toggles the world map» |
| `openMount` | `panels/MountHost.tsx` | `shortcutConsumers.test.tsx` «openMount key opens and closes the mount window» |
| `openOptions` | `panels/OptionsHost.tsx` (T7) | `options` y `OptionsWindow` de T7 |
| `passTurn` | `world/worldShortcuts.ts` → `fightCommands.passTurn` → `WorldInput` | `WorldInput.fight.test.ts` «passTurn key sends pass in own turn» (incluye `Espacio` que se deja pasar) y «passTurn key in placement toggles ready (GR1)» |
| `weaponAttack` | `worldShortcuts.ts` → `fightCommands.toggleWeapon` | `WorldInput.fight.test.ts` «weaponAttack key toggles weapon mode» |
| `codeClear` | `ui/panels/house/CodePad.tsx` | `House.test.tsx` «CodePad submits typed digits» (vacía el visor) |
| `mergeRune` | `ui/panels/fm/FmWindow.tsx` | `FmWindow.test.tsx` «FmWindow mergeRune key merges once and escape closes» |

Más pruebas del mecanismo: `ShortcutDispatcher.test.ts` («handler returning false keeps the default action», «ignores keys already handled»), `shortcutContext.test.ts` (cuatro de contexto), `consumers.test.tsx` («useShortcuts registers one handler per action…») y `OptionsWindow.test.tsx` («Gráficos and Combate show the wired rows and hide the ones without consumer»). Los tres checks pedidos: `quickSlot3 key triggers slot 3`, `openInventory key opens inventory` y `passTurn key sends pass in own turn` (el último con el nombre exacto, sin prefijo).

## Acciones sin consumidor (sin manejador; también en `docs/backlog.md`)

`monsterTooltips`, `hideSprites` (no hay tooltip ni ocultar sprites), `chatMinimize`, `chatMaximize` (el chat no tiene esos estados), `whisperHistoryUp`, `whisperHistoryDown`, `autocomplete` (el campo no recorre destinatarios ni completa nombres), `toggleTransparency` (sin transparencia de jugadores), `toggleBuffs`, `toggleTurnIllustration`, `toggleSpriteInfos`, `toggleFightInfos` (la UI de pelea no tiene esos conmutadores), `openConsole` (no hay consola de administración), `showCell`, `codeNext` y `codePrevious` (el teclado de código es secuencial, sin cursor). Total: 16 de 64; las 48 restantes tienen manejador (la barra rápida cuenta 20).

## Comandos y salida

```
pnpm exec vitest run apps/desktop packages/ui                          # en verde (126 ficheros al inicio)
pnpm check                                                              # exit 0: biome, check-tokens, check-i18n (fr 2030/2030), tsc, depcruise,
                                                                        # knip y vitest: 420 ficheros, 3476 tests en verde
pnpm --filter @dc/desktop exec electron-vite build
cd apps/desktop && xvfb-run -a pnpm exec playwright test --project=ui sprint30-options   # combate falla (esperado), se regenera solo ese:
xvfb-run -a pnpm exec playwright test --project=ui sprint30-options -g "options combat" --update-snapshots
xvfb-run -a pnpm exec playwright test --project=ui sprint30-options                       # 4 passed
```

Captura `sprint30-options-combat-ui-linux.png` revisada con Read: ya no salen «Animaciones de combate» ni «Ocultar la ventana de subida de nivel»; la lista empieza por el modo criaturas y sigue con fin de combate, compacto, alcance, casillas alcanzables, sonido de turno, información en el chat y tecla de autolanzamiento. General, sonido y atajos no cambian.

`git merge main` (T9 ya fusionada) fue un avance rápido; el único conflicto al reaplicar mis cambios fue `ShortcutDispatcher.ts` (guarda de grabación de T9 y guarda de `defaultPrevented`), resuelto conservando ambas.

## Desviaciones y decisiones

- **`escape` no sustituye al orden del sprint 16**: la ventana superior se cierra en captura (`useHudEscape`, `WindowManager`), el chat quita el foco con su `Esc` y el menú contextual se cierra solo. Esas rutas dependen de la fase de captura y de los manejadores del propio elemento, así que se conservan tal cual (`escape` es fija, no se puede reasignar). El manejador de `escape` solo cubre salir del modo hechizo o arma, y llega únicamente si nadie atendió la tecla.
- **`Espacio` alternativo de `passTurn`**: el manejador devuelve `false` para `Espacio` en `keydown` y lo trata `WorldInput` al soltar (paneo del sprint 12). Quitar el alternativo en la pestaña Atajos no desactiva ese gesto (backlog).
- **`mergeRune` sin tecla por defecto**: el `Enter` del taller ya no fusiona hasta que el jugador asigne una tecla (el registro de T4 lo fija así).
- **`Enter` en cualquier `Dialog`** confirma ahora (antes solo en los que lo tenían a mano): es `ACCEPT_CURRENT_DIALOG` del Flash. `DeleteDialog`, `HouseSaleDialog` y `ParkSaleDialog` ya hacen `preventDefault` en su `Enter` para no duplicar.
- **Posiciones de la barra**: `quickSlotN` = hueco `N` de la página visible (`N + 20·(página-1)`). Antes el cableado de pelea solo cubría 1 a 10 con `Ctrl`/`Mayús` ignorados.
- **Filas de Opciones**: T7 ya las había creado, por lo que el paso 3 se redujo a ocultar las de `HIDDEN_SETTINGS` (cambia la captura de combate).
- `passTurn` en colocación manda `fightReady` (toggle), no `passTurn`.
- Con `Ctrl+G` retirado, `toggleGrid` es la única vía de teclado a la rejilla (`Mayús+5` por defecto).
- Los tests de `ChatInput`, `ChatPanel`, `ChatTabs`, `FmWindow`, `CodePad` y `WorldInput` ya no teclean: llaman al manejador vigente (`pressShortcut` en `packages/ui/test/shortcuts/press.ts`), igual que el despachador. La captura de un `keydown` real hasta el manejador queda cubierta por `ShortcutDispatcher.test.ts` y `shortcutContext.test.ts`, sin e2e con teclado en Electron.

## Dudas

1. `whisperHistoryUp/Down` y `autocomplete` podrían hacerse con `chat.privates` (recorrer destinatarios) y la lista de jugadores del mapa; ¿se quiere en T9 o en un sprint de chat?
2. ¿Se mueve el `Espacio` de paneo en pelea a una acción propia del registro para que el alternativo de `passTurn` sea de verdad configurable?
3. `Enter` confirma cualquier `Dialog`: si algún diálogo destructivo (abandonar combate, tirar objeto) no debe aceptar con `Enter`, hace falta una prop `acceptOnEnter={false}` en `Dialog`.
