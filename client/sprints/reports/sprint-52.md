# Informe del sprint 52: mundo y contenido

**Estado:** HECHO (11-nov-2026). Ejecutor: Opus 5.5 (orquestador e implementación de las cinco tareas). Un subagente
de solo lectura (`s52_t4`, Sonnet 5.5) hizo la investigación de los nueve paquetes de la T4 en el Java, el Kotlin y el
AS2; el resto, sin subagentes, porque casi todo toca a la vez `game-core`, el mundo, el i18n y `main.tsx`.

## Qué se hizo

- **T1. Minijuego del PNJ de pago (H17).** Etapa `tutorials` (`tools/pipeline/src/data/tutorials.ts`): los 114 guiones de
  `data/tutorials/*.swf` a `assets-out/data/tutorials.json` (bloques de acción, espera y condición de
  `dofus/datacenter/Tutorial.as`). Motor en `packages/game-core/src/tutorial/` que reproduce `TutorialManager`: las
  acciones que usan los minijuegos de la tabla `tutoriel` (21 a 31; actores, movimiento sin diagonales, animaciones,
  dirección, posición, bocadillos, variables, condiciones, `CenterText`, la cuenta atrás del banner e `INTERAC_SET`), las
  esperas con `TIMEOUT`, `DEFAULT` y los clics en celdas, actores y objetos, y `END` con
  `TV<lista>|<celda>|<dir>`. `TC` (parser) y `TV` (emisor). Reloj por sesión (`attachTutorialDriver`) y carga del guion con
  los textos del lang `scripts` (`apps/web/src/renderer/session/tutorialDrivers.ts`). Capa `TutorialOverlay` con el texto
  centrado, la cuenta atrás y «Salir del modo guía». Durante el minijuego un clic en una celda manda `YAC` y no anda.
  La respuesta 1273 contestaba «Sin dev» porque la ruleta no tiene acción de inicio; con permiso de la regla 3 el
  servidor la arranca igual y un premio vacío ya no lanza (decisión 52-1, `docs/server-issues.md`). Los ids eran los de
  `tutoriel`, no 100 a 108.
- **T2. Cinemáticas (H29).** Etapa `cinematics` (`tools/pipeline/src/data/cinematics.ts`, fuera de `all`): ffdec saca los
  fotogramas de `clips/cinematics/3.swf` y `4.swf` (las que manda el servidor, el teleférico del pueblo brigandino) y
  ffmpeg los codifica en MP4 H.264 a 20 fps, la velocidad de `loader.swf`. `GA;2;<id>;<n>` abre `world.cinematic` y
  `CinematicOverlay` la reproduce sobre la zona del mapa, con «Pasar la animación», que pregunta antes; al acabar,
  `cinematicEnd`.
- **T3. Lugares del mapa del mundo (H63) y capa de misiones (H51).** Iconos de `clips/maps/hints.swf` en
  `icons/hints/<gfx>.svg` (94, por `shapes-icons`). `selectWorldMapHints` (lang `hints`, superárea 0), una casilla por
  categoría con lugares, el nombre del lugar al pasar el ratón, el plano de la mazmorra
  (`selectWorldMapDungeon`, lang `dungeons`) y los objetivos con coordenadas de las misiones en curso
  (`selectWorldMapQuests`). Familias `hints` y `dungeons` en el lang de la sesión.
- **T4. Acciones menores (resto de H51).** Boda: `GA;617` abre «Matrimonio» y «Sí» o «No» mandan `GA618`/`GA619`.
  «Cambiar su orientación» en el menú propio abre las flechas (`DirectionChooser`) y manda `eD<dir>` (solo diagonales sin
  el bit de todas las direcciones). «Liberar mi alma» (`GF`) en la tumba. «Reiniciar» (`AR<id>`) en un personaje muerto
  de la lista, con confirmación. `GDE` se guarda por celda y `AC` se parsea y se ignora, como el Flash. `GA507`, `OrM` S→C
  y `eUE` quedan fuera con la cita de que el servidor no los dispara (decisión 52-6).
- **T5. Herramientas de MJ (H30).** Ventana «Herramientas de MJ» (Ctrl + º, solo MJ) con la consola (respuestas `BAT`,
  historial de comandos), invocar objetos (`ITEM <id> <n>`), invocar monstruos (`SPAWN <id>,<g>,<g>`) y la apariencia
  (`MORPH <gfx>`). `whois` con «Informaciones» en el menú de otro jugador, `/whois` y `/whoami` (`BW`, la respuesta
  `BWK` en el chat con el área), `/away` e `/invisible` (`BYA`, `BYI`), y `BaM` con Ctrl + doble clic en el mapa del
  mundo (decisión 52-8).

## Comprobaciones

```
pnpm pipeline tutorials        tutorials: 114 guiones, 0 errores
pnpm pipeline cinematics       cinematics: 2 vídeos, 0 errores (3.mp4 y 4.mp4, h264 742×432 a 20/1)
pnpm pipeline shapes-icons --only clips/maps/hints.swf   94 SVG, 0 errores
pnpm exec tsx tools/bot/scripts/record-sprint52.ts
  TC30|7001010000: guion 30_7001010000 en marcha
  partida completa (30_7001010000): TV0|213|7
  anda tras el premio: GA0;1;38;advddJ
  hablar durante el minijuego: ERES
  abandono: TV0|213|7
  anda tras el abandono: GA1;1;38;advddJ
pnpm exec tsx tools/bot/scripts/record-sprint52-gm.ts
  whois Dcdos: BWKDctest2|1|Dcdos|-1 · whoami: BWKDctest1|1|Dcuno|45 · Dcdos ve el giro: eD38|3
  away: Im037, Im038 · invisible: Im050, Im051 · BaM: mapa 10298 -> 10297
pnpm exec tsx tools/bot/scripts/record-sprint52-cinematic.ts
  mapa 6844: objeto del teleférico en 282 · cinemática: GA;2;38;4 · world.cinematic = {"id":4,"seq":1}
  mapa tras la cinemática: 6848
pnpm check            exit 0; Test Files 484 passed, Tests 4068 passed
pnpm test:golden      Tests 11 passed
pnpm exec vitest run --project pipeline-rc tutorials cinematics   5 passed
pnpm parity           432 filas; 299 ok, 50 sinGolden, 0 falta, 83 excluido, 0 desconocido
pnpm test:ui -- sprint52   4 passed
```

La partida completa termina en `TV0`: el premio gordo es la ruleta 31, una vez de cada 200 (`Action.kt:1304-1310`), y no
tiene premio en la base. Su `END [1]` está en el test del motor (`sprint52-tutorial.test.ts`).

Goldens nuevos: `fixtures/golden/tutorial/roulette.jsonl` (`TC`, `TV`, `ERES`), `basic/gm-tools.jsonl` (`BW`, `BWK`,
`eD`, `BYA`, `BYI`, `BaM`) y `game/cinematic.jsonl` (`GA;2`). Tests nuevos: `packages/game-core/test/state/sprint52-tutorial.test.ts`
(7), `sprint52-minor.test.ts` (6), `sprint52-gm.test.ts` (5), `test/selectors/worldMapPlaces.test.ts` (3),
`packages/protocol/test/packets/sprint52.test.ts` (5), `packages/ui/test/hud/Sprint52.test.tsx` (6),
`packages/ui/test/panels/WorldMapWindow.test.tsx` (2 más) y `tools/pipeline/test/rc/tutorials.rc.test.ts` (3) y
`cinematics.rc.test.ts` (2).

## Capturas (`apps/web/e2e/visual/sprint52-world.spec.ts-snapshots/`)

`sprint52-tutorial` (Tofu smash: el maestro del juego en el mapa, «Tofu smash» y «Salir del modo guía», que sale por ser
MJ), `sprint52-places` (iconos de lugares en el continente, las categorías y «Zaap» bajo el ratón en Astrub),
`sprint52-gm-console`, `sprint52-direction` y `sprint52-cinematic`. Revisadas una a una: la consola enseñaba el HTML de
`BAT` (`<u>`), que ahora se quita, y el vídeo se salía de la zona del mapa y tapaba el banner (en el Flash el SWF mide lo
que el mapa y el banner queda visible). Se regeneró `sprint24-worldmap` (la ventana tiene ahora la capa de lugares); el resto de la tanda completa
(`pnpm test:ui`, 149 más el catálogo) pasó sin cambios.

## Desviaciones

- El minijuego no tiene ventana propia: se juega sobre el mapa, como en el Flash (decisión 52-2).
- No hay `CELL_OVER` ni `CELL_OUT` para los guiones (decisión 52-3).
- Sin capturas reales de boda, `GF`, `AR`, `AC` ni `GDE` (decisión 52-7); quedan `sinGolden`.
- `whois`, ausente e invisible son para todos, como en el Flash; el sprint los ponía solo para MJ (decisión 52-8).

## Pendiente

Nada del sprint. Sigue el 53 (cierre de la paridad).
