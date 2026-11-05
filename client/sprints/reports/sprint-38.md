# Informe del sprint 38: equipos modestos

**Estado:** HECHO (5-nov-2026). Ejecutor: Opus 5.5 (orquestador, sin subagentes).

## Qué se hizo

- **T1. Medida:** `apps/web/scripts/perf.mjs` entra con la UI del build web, pone la CPU a 4x
  (`Emulation.setCPUThrottlingRate`) y mide 10 s en Astrub (7411), en un mapa cargado (10000 con
  sus grupos de monstruos) y en un combate contra un grupo débil. Saca los fotogramas que dibuja
  Pixi (`__dcTest.renders()`, nuevo), los del navegador (`requestAnimationFrame`), la memoria de
  texturas (y la parte que retiene la escena) y el montón de JS. Con `--gpu software` deja a
  Chromium sin GPU (SwiftShader), que es lo que ve un equipo sin aceleración.
- **T2. Opciones gráficas:** `display.quality` (Automática, Baja, Media, Alta, Personalizada) y los
  ajustes sueltos `display.renderScale` (50, 75 y 100 %), `display.decorAnimations`,
  `combat.spellEffects` y `display.textureMemory`, junto a los que ya había (`fpsCap`, `dayNight`).
  Los valores de cada nivel están en `game-core/src/settings/graphics.ts`; aplicar un nivel y pasar
  a «Personalizada» al tocar uno suelto, en `ui/src/settings/graphicsQuality.ts`. Con «Automática»,
  `world/qualityProbe.ts` cuenta fotogramas 5 s con el primer mapa dibujado y elige el nivel (50 o
  más, alto; de 30 a 50, medio; menos, bajo). La vista aplica la resolución (`setRenderScale`
  cambia la del renderer sin cambiar el tamaño en pantalla), para el decorado
  (`setDecorAnimations`) y salta los efectos de hechizo (`setSpellEffects`: el secuenciador libera
  el turno en el acto y los números y estados siguen).
- **T3. WebGL por software:** `world/renderInfo.ts` lee `UNMASKED_RENDERER_WEBGL` y reconoce
  SwiftShader, llvmpipe, softpipe, lavapipe y «Microsoft Basic Render Driver». Si dibuja sin GPU,
  `SoftwareRenderNotice` explica que active la aceleración por hardware o pruebe otro navegador;
  «Entendido» lo guarda en `display.softwareWarned`.
- **T4. Segundo plano:** con la pestaña oculta la vista para el ticker de Pixi (`setPaused`, por
  `visibilitychange`). Los temporizadores de las sesiones (`GKK`, `Gt` diferido, reintentos) van
  ahora en un worker (`session/workerClock.ts`), porque el navegador recorta los `setTimeout` de una
  pestaña oculta a uno por segundo o por minuto. Si no se puede crear el worker, `systemClock`.
- **T5. Presupuesto de texturas:** `setCacheBudget` en `TileLibrary` y `SpriteLibrary` cambia el
  techo en caliente y descarga en el acto lo más antiguo sin dueño; el `WorldHost` lo fija con
  `display.textureMemory` (los sprites, la mitad).

## Medida (Ally, Chromium 1248 sin ventana, CPU 4x, 1280x800, cuenta `dctest1`)

`perf.jsonl` tiene las 18 filas. «Mundo» son los fotogramas que dibuja Pixi; «navegador», los de
`requestAnimationFrame` (lo que responde la página). El nivel alto equivale a la configuración de
antes del sprint (60 fps, resolución completa, todo encendido), salvo el techo de texturas (512 MB
frente a 256).

| GPU | Nivel | Astrub (mundo / navegador) | Mapa cargado | Combate | p95 en combate |
|---|---|---|---|---|---|
| AMD (Vulkan) | alto (antes) | 58,6 / 60 | 58,5 / 59,9 | 55,8 / 56,9 | 16,8 ms |
| AMD (Vulkan) | medio | 58,7 / 60 | 58,5 / 59,9 | 56,4 / 57,6 | 16,8 ms |
| AMD (Vulkan) | bajo | 29,5 / 60 | 29,4 / 59,9 | 28,7 / 56,5 | 16,8 ms |
| SwiftShader | alto (antes) | 14,5 / 14,5 | 14,9 / 14,9 | 15,1 / 15,1 | 100 ms |
| SwiftShader | medio | 23,8 / 23,8 | 24,6 / 24,6 | 22,7 / 22,7 | 66,7 ms |
| SwiftShader | bajo | 29,4 / 59,8 | 29,5 / 59,7 | 27,6 / 51,8 | 33,4 ms |

Sin GPU, el nivel bajo deja el mundo en su tope de 30 fps y la página responde a 60 (antes, 15 fps y
un fotograma de 67 ms de mediana); el nivel automático lo elige solo: con los ajustes de fábrica y
SwiftShader, la primera medida guarda `display.quality` = `low` a los pocos segundos de entrar. Memoria de texturas: 203,5 MB en alto y medio, 189,4 MB en bajo; el mapa visible retiene
150,5 MB en Astrub y 74,9 MB en el mapa 10000, que el techo no descarga (decisión 3). El montón de JS
va de 53 a 81 MB en todos los casos.

Capturas en `sprint-38/`: `opciones-graficos.png`, `opciones-combate.png`,
`aviso-webgl-software.png` (SwiftShader) y `medida/high-software-astrub.png` frente a
`medida/low-software-astrub.png` (50 % de resolución).

## Comandos

```
pnpm check                                   exit 0; 472 ficheros, 3.825 tests
pnpm build:web                               built in 6 s
node apps/web/scripts/perf.mjs --quality high|medium|low --gpu hardware|software --shots ...
  renderer ANGLE (AMD, Vulkan 1.4.354 (AMD Ryzen Z1 Extreme (RADV PHOENIX)), radv)
  renderer ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)
  18 filas, sin fallos
entrada sin ajustes con SwiftShader          al entrar (sin guardar); tras la medida low
```

## Desviaciones y decisiones

- Decisiones 1 a 3 del sprint 38 en `docs/decisions.md` (valores de los niveles, pestaña oculta y
  alcance del techo de texturas).
- Dcuno estaba muerto en el servidor de pruebas (`deadInformation` = `1,...` desde una medida
  anterior que abandonó la pelea), y un muerto no puede pelear: ni los duelos ni el PvM arrancaban,
  también en `tools/bot/e2e/sprint17-fight.e2e.ts`. Se resucitó en la base de datos de pruebas
  (`deadInformation` = `0,0,0,0`) con el game parado. Por eso la medida ya no abandona el combate:
  pasa turno durante la medida y después lo acaba con el arma.
- No se midió en un equipo modesto real (backlog).

## Pendiente

- Medir en un portátil con gráfica integrada (backlog, «Sprint 38»).
- El bundle de 2,5 MB que el sprint 37 dejaba para este no era una de sus tareas: sigue en el backlog.
