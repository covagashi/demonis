# Sprint 30, T2: AudioManager con dos buses

Fecha: 27-oct-2026. Ejecutor: `s30_t2` (Sonnet). Estado: HECHO.

## Qué se hizo

- `apps/desktop/src/renderer/audio/types.ts`: `AudioSettings` (`master, music, sfx, ambient, ui`, `muteMusic, muteSounds, muteWhenUnfocused`
  y `turnStartSound`), `DEFAULT_AUDIO_SETTINGS` (80/60/80/60/70, resto como `SettingsV1`) y las costuras mínimas de Web Audio
  (`AudioContextLike`, `GainNodeLike`, `MediaElementLike`, `AudioClock`).
- `AudioManager.ts`: `createAudioManager({ context, fetchBuffer, createMediaElement, index, settings, gate, clock, random?, baseUrl? })`.
  Grafo `master → musicBus` y `master → fxBus → { sfx, ambient, ui }`; caché LRU de 64 búferes con cargas en vuelo compartidas;
  24 voces como máximo (se corta la más antigua); mismo efecto no antes de 50 ms; música por `HTMLAudioElement` en bucle con
  fundido cruzado de 1 500 ms y sin reinicio si es la misma; ambiente con fondos en bucle y ruidos con `nextAmbientNoise`, fundido
  de 800 ms. API: `playSfx`, `playUi`, `setMap`, `setSessions`, `applySettings`, `setFocused`, `stats()`, `dispose()`.
- `bridge.ts`: `createAudioBridge(deps)` con `dispose()`. Engancha `onActorAnimEvent` (solo `type: "sound"`, a la sesión visible),
  el mapa de cada sesión (`selectMapGrid`, solo si cambia `musicId`/`ambianceId`), el gestor de Héroes y `settings.audio`;
  `TURN_START` por `playUi` cuando `fight.turnSerial` sube y `fight.turn.actorId` es el personaje de esa sesión.
- `settingsSource.ts` (`setAudioSettingsSource`, `subscribeSettingsAudio`) y `webAudio.ts` (`createWebAudioDeps`: `AudioContext`,
  `fetch` + `decodeAudioData`, `new Audio`, reloj real) para que T6 solo tenga que montar.
- Electron: `autoplayPolicy: "no-user-gesture-required"` en `webPreferences`; CSP con `media-src 'self' dca:` en `T4_CSP`, `DEV_CSP`
  e `index.html` (`connect-src 'self' dca:` ya estaba); `csp.test.ts` comprueba `media-src` en las tres.
- `assetsPath.ts`: MIME `.mp3` = `audio/mpeg`. `index.ts` (protocolo `dca`): reenvía `Range` y devuelve `Accept-Ranges`, estado y
  `Content-Range` del origen, para que el `<audio>` pueda buscar al repetir en bucle.

## Comandos ejecutados

- `pnpm exec vitest run apps/desktop/test/audio apps/desktop/test/csp.test.ts`: 18 tests en verde, con los nueve checks nombrados
  (`AudioManager: music only follows primary map`, `...sfx from inactive session is dropped`, `...same music does not restart`,
  `...crossfade lasts 1500ms`, `...mute music keeps slider value`, `...volume 150 gives gain 1.5`, `...voice limit drops oldest`,
  `...unfocused mutes master when enabled`, `bridge: turn start sound respects setting`) más los de apoyo.
- `pnpm check`: salida 0, 395 ficheros y 3321 tests en verde (biome, tsc, depcruise, knip, vitest). Los avisos de biome y knip son previos.

## Desviaciones y decisiones

- La ganancia se compone en el grafo (nodos), no con una multiplicación explícita: voz = `volume/100`, y encima `bus/100` y `master/100`.
  `muteSounds` pone a 0 el nodo `fxBus` (cubre efectos, ambiente e interfaz) y `muteMusic` el `musicBus`; los deslizadores no se tocan.
- `playSfx` exige además que `sessionId` sea la activa que dio `setSessions` (con la puerta de Héroes apagada todo pasa por `audioGate`).
- `TURN_START` suena por el bus `ui` (sin puerta): el turno de un héroe no visible también avisa. Cambiarlo a `playSfx` es una línea.
- Ambiente sin ambiente en el mapa de la sesión visible (`ambianceId` 0): se apaga con el fundido de 800 ms. La música, en cambio, se
  mantiene (regla de `selectMusic`, T1).
- Ruidos aleatorios y fundidos van por el `clock` inyectado; `AudioContext.currentTime` solo se usa para programar las rampas.
- `playSfx` y `playUi` devuelven `Promise<boolean>` (útil para tests); `stats()` añade `dropped`, `throttled`, `cut`, `cachedBuffers`, `gains`.
- No se monta en `main.tsx`: el `WorldView` lo crea `WorldHost` (React) y el gestor `HeroesHost`; la fuente de ajustes sustituible está lista
  (`setAudioSettingsSource`), pero el montaje exige esos dos objetos y queda para T6.

## Dudas

- El reenvío de `Range` en el protocolo `dca` no se puede probar sin ventana de Electron (no hay prueba de integración): conviene
  oír la música en bucle en la primera ejecución real (T6 o la captura del sprint).

## Para T3 y T6

- Forma de ajustes que espera el motor (`apps/desktop/src/renderer/audio/types.ts`):
  `AudioSettings = { master, music, sfx, ambient, ui: number (0 a 100); muteMusic, muteSounds, muteWhenUnfocused, turnStartSound: boolean }`.
  T3 debe poder construirla desde `settings.audio` y `settings.combat.turnStartSound`.
- Inyección en el bridge (`AudioBridgeDeps`):
  - `audio`: el `AudioManager` (`createAudioManager({ ...createWebAudioDeps(), index, settings, gate: audioGate })`; el índice es `assets-out/audio/index.json`).
  - `subscribeSettingsAudio(cb)`: llama a `cb` de inmediato con el valor vigente y en cada cambio; hay una implementación sobre una fuente
    sustituible en `settingsSource.ts` (`setAudioSettingsSource({ get, subscribe })`).
  - `getHeroesSnapshot()` y `subscribeHeroes(cb)`: `manager.snapshot()` y `manager.on("change", cb)`; si `activeId` es `null` se usa la principal.
  - `worldView.onActorAnimEvent`: el `WorldView` activo (hoy lo crea `WorldHost`).
  - `sessions`: `{ ids, get, subscribe, activeId? }`; el `SessionRegistry` encaja (`get` devuelve `Session` con `getState` y `subscribe`).
- `setFocused` no está cableado: T6 llama a `audio.setFocused` desde los eventos `focus`/`blur` de la ventana.
