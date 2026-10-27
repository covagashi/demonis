# Sprint 30, T6a: ajustes conectados a sus consumidores

Fecha: 27-oct-2026. Ejecutor: `s30_t6a` (Sonnet). Estado: HECHO (las acciones del registro de atajos son de T6b).

## Qué se hizo

- Cada fila de `SettingsV1` lee el almacén (`useSetting`, `useSettings` o `getSettings` en código no React) y se aplica en caliente. Ningún ajuste pide
  reiniciar salvo los datos del juego por idioma (ver desviaciones).
- `hud/chatSettings.ts` y `hud/fightSettings.ts` borrados con sus lectores (`ActiveHud`, `FightResultHost`, `FightOptionsButton`, `WorldHost`,
  `testHooks`, `main.tsx`). `readFightSettings` y `DEFAULT_FIGHT_SETTINGS` salen de `game-core`; `FightSettings` queda como tipo y nace
  `deriveFightSettings(combat, fighterCount?)` (`fight/viewSettings.ts`) con la regla pedida. Nuevo hook de la app `settings/useFightSettings.ts`.
- `@dc/ui`: `getSettings()` y `subscribeSettings()` (acceso sin React), `resolveUiScale`, `HIDDEN_SETTINGS` (`settings/uiSchema.ts`), `showCoords` en
  `MapInfo`, `useSetting` en `InventoryPanel` y `CraftWindow`, variable CSS `--chat-opacity` en `ChatPanel.module.css`. `useSyncExternalStore` de los hooks
  de ajustes con `getServerSnapshot` (el test de `WorldHost` renderiza en servidor).
- `@dc/world`: `WorldView.setFpsCap(cap)` (`ticker.maxFPS`; 0 = sin límite; se conserva si se llama antes de `mount`).
- `game-core`: `MoveToIntent.allowFast` (omite el descarte de clics a menos de 800 ms); `WorldInput` lo pone cuando `general.ignoreFastClicks` es `false`.
- Audio: `audio/startAudio.ts` monta el `AudioManager` real (`createWebAudioDeps`, índice `audio/index.json`), `setAudioSettingsSource` con `settings.audio` +
  `combat.turnStartSound`, `createAudioBridge` con el registro de sesiones, el gestor de Héroes (o un snapshot vacío) y el `WorldView` activo, y
  `setFocused` desde los eventos `focus`/`blur` de la ventana. `WorldHost` registra su vista con `setAudioWorldView`. Se arranca desde `main.tsx`.
- Idioma: `LoginScreen` manda `language: general.language` en la intención `login` (`1.43.7e|<idioma>`, solo conexiones nuevas). `main.tsx` ahora espera a
  `bootSettings` (T7) antes de `loadLang` y pide los datos en el idioma guardado.
- `OptionsWindow` (T7): la fila `censorship` usa `hidden` según `HIDDEN_SETTINGS`.
- `FightOptionsButton`: «Modo criaturas» escribe `combat.creaturesMode` (1 al activar, 0 al apagar); «Resultado compacto» escribe `combat.lightEndFight`.
- `hud/fightLog.ts`: `fightLogOf`/`useFightLog` con `eventsToo`; con `combat.chatFightInfo` apagado el chat conserva solo los avisos de rechazo.

## Tabla de cableado

| Ajuste | Consumidor | Test |
|---|---|---|
| `general.language` | `screens/LoginScreen.tsx` (`login.language`), `main.tsx` (`loadLang`) | `LoginScreen.test.tsx` «general.language goes to the login intent…» |
| `general.confirmDropItem` | `ui/panels/inventory/InventoryPanel.tsx` | `InventoryPanel.test.tsx` «confirmDropItem asks before OD» y «…off drops a single item without asking» |
| `general.confirmUnknownRecipe` | `ui/panels/craft/CraftWindow.tsx` | `CraftWindow.test.tsx` «confirmUnknownRecipe asks…» y «…off crafts…at once» |
| `general.ignoreFastClicks` | `world/WorldInput.ts` + `MoveToIntent.allowFast` (`game-core/intents/move.ts`) | `WorldInput.test.ts` «ignoreFastClicks off lets moveTo skip the 800 ms guard»; `movement.test.ts` «ignoreFastClicks off: allowFast sends GA001 under 800 ms» |
| `display.uiScale` | `ui/scale.ts` (`startUiScale` + `resolveUiScale`) | `scale.test.ts` «uiScale overrides auto scale» y «uiScale setting changes --ui-scale in place» |
| `display.fpsCap` | `world/WorldView.ts` `setFpsCap`, `WorldHost.tsx` | `worldSettings.test.tsx` «fpsCap 30 sets ticker max fps» |
| `display.showGrid` | `WorldHost.tsx` (`setGridVisible`; Ctrl+G escribe el ajuste) | `worldSettings.test.tsx` «showGrid setting toggles world grid» y «Ctrl+G flips display.showGrid in the store» |
| `display.showCoords` | `ui/hud/MapInfo`, `hud/ActiveHud.tsx` | `MapInfo.test.tsx` «showCoords hides MapInfo»; `hudSettings.test.tsx` «showCoords setting reaches MapInfo» |
| `display.transparentPlayers` | oculta (sin función en el renderer) | `uiSchema.test.ts` |
| `display.showAllMonsters` | `WorldHost.tsx` (`setActorOptions({ viewAllMonstersInGroup })`) | `worldSettings.test.tsx` «showAllMonsters setting sets viewAllMonstersInGroup» |
| `display.dayNight` | `world/ActiveWorld.tsx` (prop `dayNight` de `WorldHost`) | `activeWorldDayNight.test.tsx` |
| `combat.fightAnimations` | oculta (sin consumidor) | `uiSchema.test.ts` |
| `combat.creaturesMode` | `settings/useFightSettings.ts` + `WorldHost.tsx` (con `fighters.size`), `FightOptionsButton.tsx` | `viewSettings.test.ts` «creatures needs creaturesMode > 0 and at least that many fighters» |
| `combat.hideFightResult` | `fight/FightResultHost.tsx` | `panels.test.tsx` «hideFightResult setting keeps the result closed on GE» |
| `combat.lightEndFight` | `useFightSettings` (`resultMode`): `FightResultHost`, `ActiveHud` | `panels.test.tsx` (modo compacto), `viewSettings.test.ts` |
| `combat.hideLevelPopup` | oculta (no hay ventana de subida de nivel) | `uiSchema.test.ts` |
| `combat.showMoveRange` | `world/WorldInput.ts` (`moveReach`) | `WorldInput.fight.test.ts` «showMoveRange setting paints or hides the move reach» |
| `combat.highlightTargets` | `useFightSettings` (`advancedLos`) → `WorldInput.ts` | `viewSettings.test.ts` |
| `combat.turnStartSound` | `audio/startAudio.ts` (`audioSettingsFromStore`) → bridge | `startAudio.test.ts` «audio settings follow the store, turn sound included» |
| `combat.chatFightInfo` | `hud/ActiveHud.tsx` + `hud/fightLog.ts` | `fightLog.test.ts` «chatFightInfo off leaves only the rejection notices» |
| `combat.selfCastKey` | `hud/ActiveHud.tsx` (`ActiveBanner`) vía `useFightSettings` | `viewSettings.test.ts` |
| `chat.timestamps` | `hud/ActiveHud.tsx` (`showTime`) | `hudSettings.test.tsx` «chat.timestamps feeds showTime…» |
| `chat.generalWarned` | `hud/ActiveHud.tsx` (lee y escribe) | `hudSettings.test.tsx` «chat.generalWarned is read and written…» |
| `chat.censorship` | oculta (no hay filtro); fila de `OptionsWindow` con `hidden` | `uiSchema.test.ts` |
| `chat.opacity` | `hud/ActiveHud.tsx` (`--chat-opacity`) + `ChatPanel.module.css` | `hudSettings.test.tsx` «chat.opacity sets --chat-opacity…» |
| `audio.*` | `audio/startAudio.ts` (`setAudioSettingsSource`, `createAudioBridge`, `setFocused`) | `startAudio.test.ts` (4 tests) |

## Comandos y salida

```
cd client
pnpm exec vitest run apps/desktop packages/ui packages/game-core/test/fight packages/game-core/test/movement   # en verde
pnpm check   # exit 0: biome, check-tokens, check-i18n (fr: 174/2018), tsc, depcruise, knip, vitest: 416 ficheros, 3436 tests
```

`git merge main` (T7 ya fusionada) dio conflicto en `main.tsx` y `ActiveHud.tsx`; resuelto conservando ambas partes (`bootSettings` antes de `loadLang`).

## Desviaciones y decisiones

- **`confirmDropItem` apagado**: solo salta el diálogo si el objeto es de una unidad; con más unidades sigue pidiendo la cantidad (hace falta para `OD`).
- **`confirmUnknownRecipe`**: antes «Fabricar» estaba desactivado con una combinación desconocida; ahora se puede pulsar: con el ajuste activo pide confirmación y
  con él apagado fabrica directo (el núcleo ya admitía `craft` sin receta detectada).
- **`display.uiScale`**: lo aplica `startUiScale`, no `AppShell` (evita tocar el fichero de T7). Con `fixedScale` (tests y capturas) no se usa.
- **Modo criaturas**: `creaturesMode > 0 && luchadores >= creaturesMode` en `WorldHost` (que tiene la pelea); en los demás consumidores solo se usa `resultMode`,
  `advancedLos`, `selfCastKey`, que no dependen del número de luchadores. El botón de pelea fija 1 o 0 y pierde el umbral fino si lo había.
- **`fpsCap`**: no hay test de `WorldView` real (necesita WebGL); lo prueba `WorldHost` con una vista falsa y la línea `ticker.maxFPS` es de una instrucción.
- **`chatFightInfo` apagado** oculta los mensajes de eventos del combate pero deja los avisos de rechazo («No es tu turno»…), que son respuesta a una acción.
- **Idioma de los datos**: no se recargan `LangData` en caliente; las sesiones y los hosts reciben `lang` una vez. El texto de la interfaz sí cambia en caliente (T5/T7)
  y los datos del juego toman el idioma guardado en el siguiente arranque. Los héroes extra (`game-core/heroes/launcher.ts`) conectan con `es`.
- `Ctrl+G` (atajo de desarrollo) ahora escribe `display.showGrid` en el almacén; el atajo configurable `toggleGrid` es de T6b.
- Los dobles de `WorldView` de `HeroesHost.test.tsx` y `GameLayout.test.tsx` ganan `setFpsCap`, `setActorOptions` y `onActorAnimEvent`.

## Opciones ocultas (también en `docs/backlog.md`)

`display.transparentPlayers`, `combat.fightAnimations`, `combat.hideLevelPopup`, `chat.censorship`. Lista en `HIDDEN_SETTINGS` (`@dc/ui`); T7 ya filtra la fila
`censorship`. Para T7/T9: la ventana «Opciones» no tiene filas para `showGrid`, `showCoords`, `showAllMonsters`, `dayNight` ni los interruptores de combate;
sus consumidores ya funcionan, solo falta la fila.

## Dudas

1. ¿Se quiere recargar `LangData` en caliente al cambiar de idioma? Exige que las sesiones acepten un `lang` nuevo (hoy se fija en `createSession`).
2. ¿Fila de «Opciones» para los ajustes de pantalla y combate sin control (lista arriba), en T7 o en T9?
