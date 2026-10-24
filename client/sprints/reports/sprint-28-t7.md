# Sprint 28, T7: ventana Prestigio y barras de XP

Fecha: 24-oct-2026. Ejecutor: `s28_t7` (Sonnet). Estado: HECHO.

## Qué se hizo

- `packages/ui/src/panels/prestige/*`: `PrestigeWindow` (420×520, id `prestige`). Cabecera con «Prestigio <romano>» y «Rango r / máx»,
  barra de 380×16 en `--c-accent-gold` sobre `--c-track` con `xp / necesaria` y porcentaje con dos decimales (`25,00 %`), «Faltan … XP»,
  10 medallas de 32 seleccionables (conseguidas en dorado, la siguiente con borde `--c-accent`, el resto en `--c-track`) y dos tarjetas
  de 186×200 («Bonus actual» y «Bonus del rango <romano>») con las 6 filas. Estados: cargando (`prestige === null`), normal, nivel < 200
  («Disponible a partir del nivel 200», medallas y tarjetas visibles), máximo («Prestigio máximo alcanzado», barra llena) y desactivado
  (banda «El Prestigio está desactivado en este servidor», resto atenuado). La tarjeta del rango sale de `tiers`; sin catálogo y con el
  rango siguiente elegido usa `next`.
- `packages/ui/src/format.ts`: `toRoman` (exportado también desde `@dc/ui`). `0` se escribe «0» (rango 0: «Prestigio 0»).
- Corona en Características (`CharacteristicsPanel`): botón de 24 en la cabecera, solo con `onOpenPrestige` y nivel 200 o `rank > 0`
  (props nuevas `prestige` y `onOpenPrestige`). Barra de XP en modo Prestigio dorada, con `role="img"`, `data-mode` y tooltip
  «Prestigio <romano>: <xp> / <necesaria>».
- Banner: barra de XP con `role="img"`, `aria-label`, `data-mode`; en modo Prestigio, color `--c-accent-gold` liso y el mismo tooltip.
  `ActiveHud` pasa `current`/`max` del rango (`prestige.xp`/`needed`) en modo Prestigio.
- `apps/desktop/src/renderer/panels/PrestigeHost.tsx` (montado en `main.tsx`): `useWindowOpen("prestige")`, `prestigeOpen` al abrir (y al
  cambiar de héroe con la ventana abierta); un `ZPR|S` nunca abre la ventana. `windowStore.ts`: `AppWindowId = PlusWindowId | "prestige"`.
  `CharacterPanels` abre la ventana desde la corona.
- Textos en `packages/ui/src/i18n/es.json` (`panels.prestige.*`, `hud.xp.prestige`, `panels.character.prestige`/`xpPrestige`), solo añadidos.

## Tests (en verde)

- `packages/ui/test/panels/PrestigeWindow.test.tsx`: `PrestigeWindow shows roman rank and percent`,
  `PrestigeWindow selected medal shows tier bonus` y cuatro de estados (cargando, nivel < 200, máximo, desactivado).
- `packages/ui/test/hud/Banner.test.tsx`: `XpBar uses prestige mode at level 200` (`selectXpBar` + barra del banner en modo Prestigio y
  vuelta al modo nivel sin Prestigio).
- `packages/ui/test/panels/CharacteristicsPanel.test.tsx`: corona solo con nivel 200 o rango > 0, y tooltip de Prestigio en la ficha.
- `pnpm check`: 359 ficheros, 3020 tests en verde (biome, tokens, tsc, depcruise, knip incluidos).

## Capturas (`apps/desktop/e2e/visual/sprint28-prestige.spec.ts`, plataforma `linux`)

Generadas con `electron-vite build` y `xvfb-run -a pnpm exec playwright test --project=ui sprint28-prestige --update-snapshots` (PNG
borradas antes); repetido sin `--update-snapshots`: 3 en verde. Miradas una a una.

- `sprint28-prestige-ui-linux.png`: escenario real (`sprint28-classes.jsonl`, rango 0, 0,00 %, `ZPR|S` y `ZPR|C` reales), ventana abierta
  con `C` y la corona.
- `sprint28-prestige-rank3-ui-linux.png` (extra): copia derivada en el spec con todos los `ZPR|S` sustituidos por el ejemplo calculado del
  sprint (`ZPR|S|38|Dcuno|200|3|10|1851808000|7407232000|5555424000|2500|1|200,30,5,0,0,0|250,40,5,0,0,0`), medalla VII elegida.
- `sprint28-banner-prestige-xp-ui-linux.png`: recorte del banner con el mismo escenario derivado (rango 3, 25 %), porque con el real el
  relleno es 0 %.

## Desviaciones y notas

- Posición inicial de la ventana: `x: 388, y: 16`, a la **derecha** de Características (que ocupa 8..380). A su izquierda no hay sitio con la
  ficha en su posición por defecto; el usuario puede arrastrarla (la posición se guarda).
- La corona va en la cabecera de la ficha, alineada a la derecha, no literalmente «junto a Nivel 200».
- Rango 0 se muestra «Prestigio 0» y la barra es el progreso hacia el rango 1.
- Las medallas llevan `role="toolbar"` (Biome rechaza `role="group"` en un `div`).
- `hud.spec`, `fightHud.spec` (6 capturas) fallan en este entorno con diferencias solo en iconos del menú y del chat (assets), sin tocar la
  barra de XP; no son de esta tarea (el nivel es 1 y la barra no cambia de modo). No se regeneraron. `sprint21-character-panels` sigue
  en verde.
- Conflictos probables con T6 y T8: `windowStore.ts` (tipo `AppWindowId`), `main.tsx`, `es.json` (final del fichero), `packages/ui/src/index.ts`.

## Comandos

```
cd client && pnpm install
pnpm exec vitest run packages/ui/test/panels/PrestigeWindow.test.tsx packages/ui/test/hud/Banner.test.tsx packages/ui/test/panels/CharacteristicsPanel.test.tsx
cd apps/desktop && pnpm exec electron-vite build && xvfb-run -a pnpm exec playwright test --project=ui sprint28-prestige --update-snapshots
cd ../.. && pnpm check
```
