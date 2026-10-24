# Sprint 27, T8: menú «+» del banner

Estado: HECHO (captura `sprint27-plus-menu.png` generada en Linux, pendiente de aprobación del usuario).

## Qué se hizo

- `packages/ui/src/hud/PlusMenu/` (`PlusMenu.tsx`, `PlusMenu.module.css`, `index.ts`): botón redondo
  de 44 con `demonis/commands/buttons/plus.svg` a la derecha de los botones de menú; al pulsarlo se
  despliega hacia arriba una tarjeta de 220 con cuatro filas de 44 (icono de 32 y texto): Logros
  (`achievement.webp`, insignia con `claimable`), Enciclopedia (`bestiaire.webp`), Doble clase
  (`dualclass.webp`, deshabilitada, tooltip «Disponible en el sprint 28») y Comandos
  (`general.webp`, deshabilitada, tooltip «Pendiente (backlog)»). Estados: normal (con punto rojo
  sobre el «+» si hay reclamables), abierto (el «+» gira 45 grados) y oculto en combate. Se cierra
  al elegir una fila, con `Esc` o con un clic fuera. Props: `claimable`, `fighting`,
  `onOpenWindow(id)`, `assetsBaseUrl`.
- Los iconos ya estaban convertidos en `assets-out/demonis/commands/buttons/` (`plus.svg` y los
  `.webp`); no hizo falta ninguna etapa nueva del pipeline.
- `Banner` gana la prop opcional `plusMenu`; con ella (y fuera de combate) los botones de menú se
  apartan 52 unidades a la izquierda (`.menuShifted`) y el «+» ocupa el hueco de la derecha.
- `apps/desktop/src/renderer/panels/windowStore.ts`: almacén mínimo para abrir ventanas por id,
  mismo patrón que `panelStore` (cuyo tipo `PanelId` está atado a los botones de menú y a sus
  iconos, por eso no se amplió). `ActiveBanner` pasa `selectClaimableBadge(state)` y
  `onOpenWindow: openWindow`; `main.tsx` le pasa `assetsBaseUrl`.
- Textos `hud.plus*` en `packages/ui/src/i18n/es.json`; línea de Comandos en `docs/backlog.md`.

### Cómo abren T6 y T7 sus ventanas

```ts
import { setWindowOpen, useWindowOpen } from "../panels/windowStore";

const open = useWindowOpen("achievements"); // o "encyclopedia"
if (open) return <AchievementsWindow id="achievements" onClose={() => setWindowOpen("achievements", false)} … />;
```

El menú llama a `openWindow(id)`; también hay `toggleWindow` e `isWindowOpen`. El tipo
`AppWindowId` es `PlusWindowId` de `@dc/ui` (`"achievements" | "encyclopedia"`).

## Comandos y resultados

```
pnpm exec vitest run packages/ui/test/hud/PlusMenu.test.tsx packages/ui/test/hud/MenuButtons.test.tsx packages/ui/test/hud/Banner
  ✓ |ui| test/hud/PlusMenu.test.tsx (3 tests)   # PlusMenu shows claimable badge, PlusMenu hidden in fight, apertura por id
  Tests  11 passed (11)

pnpm check
  ✔ no dependency violations found
  Test Files  344 passed (344)
  Tests  2876 passed (2876)

cd apps/desktop && pnpm exec electron-vite build
xvfb-run -a pnpm exec playwright test --project=ui sprint27-plus-menu --update-snapshots   # escribe la captura
xvfb-run -a pnpm exec playwright test --project=ui sprint27-plus-menu
  ✓ sprint27: plus menu open with claimable badge   1 passed
```

La máquina no tenía `$DISPLAY` en esta sesión, así que Playwright se lanzó con `xvfb-run`.

## Capturas

- Nueva: `apps/desktop/e2e/visual/sprint27-plus-menu.spec.ts-snapshots/sprint27-plus-menu-ui-linux.png`
  (escenario `sprint27-achievements.jsonl`, insignia «11», tooltip de Doble clase visible). Revisada
  a ojo: botón «+» a la derecha de la fila de menú, tarjeta de 220 hacia arriba con las cuatro filas.
- Actualizadas porque el banner del mundo cambia (botones desplazados y el «+»): las 12 capturas
  Linux de `sprint21-*`, `sprint22-*` y `sprint23-*`. Antes del cambio pasaban (comprobado con
  `sprint21-inventory` sobre el código de `main`); con el «+» superaban el 1 % de píxeles.

## Desviaciones y dudas abiertas

- La maqueta habla de «8 botones»; el banner real tiene Héroes y nueve paneles, y el «+» va a la
  derecha de todos.
- Fallos de `pnpm test:ui` que no son de esta tarea (fallan igual sin el cambio, comprobado con el
  `ActiveHud` de `main`): `hud.spec` (4) y `fightHud.spec` (3), con diferencias en la fila de filtros
  y el contenido del chat; `heroes.spec` (4), con las mismas diferencias del chat más el «+»;
  `world-host` (4) y `world-perf` (1), por tamaño de ventana bajo Xvfb; y los e2e con servidor
  (`sprint15`, `sprint18-fight`, `sprint19`, `sprint20`), porque Docker no estaba en marcha. Las
  capturas de `hud` y `heroes` habrá que regenerarlas cuando se revise por qué cambió el chat.
