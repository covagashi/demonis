# Informe del sprint 65: interfaz Cupertino sobre el HUD de la dirección B

**Fecha:** 27-nov-2026
**Estado:** PARCIAL (T0 aprobada por el usuario; base Cupertino, `lucide-react`, componentes base, pantallas previas, `TopRail`, `QuickItemsButton`, `Window` Cupertino, hojas móviles y `Toast` implementados y verificados con `pnpm check` y `pnpm build:web` en verde; queda pendiente la regeneración de capturas de Playwright/Ladle, el desdoblamiento en dos islas de `QuickBar` en combate, el chat sin panel, la retirada de alias del sprint 64 y las medidas de fps de la T10).

## Tareas realizadas

- **T0. Maqueta v18 Cupertino (HECHO, aprobada por el usuario el 27-nov-2026):**
  - Plantilla versionada en `client/docs/maquetas/fuente/hud-v18.html` y copia interactiva autocontenida en `~/pippop-maquetas/hud65/hud-v18.html`.
  - Las 9 capturas generadas y revisadas en `client/docs/maquetas/capturas/65-*.webp`: `65-conexion`, `65-mundo`, `65-mundo-escribiendo`, `65-mundo-objetos-ventana`, `65-combate`, `65-hechizos`, `65-hechizos-movil`, `65-componentes` y `65-tipografia` (comparativa `system-ui` frente a `Inter`).
  - Tabla «antes y después» del HUD v16b al v18 incluida en la maqueta; decisiones y ajustes de token registrados en `client/docs/decisions.md` y `client/docs/maquetas/README.md`.
- **T1. Tokens, materiales, iconos Lucide y componentes base (HECHO):**
  - `packages/ui/src/tokens.css` y `base.css`: materiales `--mat-thin` (`0.56` tras revisión visual de T0), `--mat-regular`, `--mat-thick`, `--mat-chrome`, sus desenfoques `--mat-blur-*`, degradado a sólidos en `@supports not (backdrop-filter)` y `data-quality="low"`, jerarquía de etiquetas `--c-label-*`, rellenos `--c-fill-*`, `--bw-hair`, radios `--radius-xs` a `--radius-sheet`, `--corner-continuous`, escala tipográfica HIG con `[data-numeric]`, sombras `--shadow-1` a `--shadow-4`, `--edge-light` y curvas `--ease-spring` / `--ease-out`. Los tokens del sprint 64 se mantienen como alias para no romper módulos existentes.
  - `lucide-react` fijado en `1.82.0` (`docs/versions.md`) y `HudIcon` movido a `packages/ui/src/icons/` con trazo `1.75` detrás de la misma API (`RoundButton` lo reexporta).
  - Nuevos componentes en `@dc/ui`: `SegmentedControl`, `Switch`, `GroupedList` (`GroupedListRow`) y `Toast`, con tests unitarios en `packages/ui/test/components/`.
  - Actualización de `Button` (`filled`, `tinted`, `plain`, con `primary`/`secondary`/`ghost` como alias), `Tabs` (horizontal envuelve `SegmentedControl`), `Checkbox` (`appearance="switch"`), `TextField`, `Select`, `Slider`, `Tooltip`, `ContextMenu` y `Dialog`.
- **T2. Pantallas previas (HECHO):**
  - Actualización de `PreGameFrame`, `preGame.module.css` y `LoginScreen` a materiales `--mat-regular`/`--mat-thick`, botones de 44, radios continuos e indicadores de carrusel tipo iOS.
- **T3–T5. HUD B y combate (islas y retrato compacto aplicados):**
  - `TopRail` (`data-hud="top-rail"`) montando `SideMenu` y `SystemButtons` en una sola fila superior derecha; `PlusMenu` colgando hacia abajo desde el raíl.
  - `Portrait` reducido a `72` (`--portrait-s`) con `StatusColumn` debajo (`top 104`).
  - `QuickItemsButton` (`data-hud="quick-items-button"`) + isla desplegable `QuickBar` (`layout="island"`, `data-hud="quick-items"`) con atajo `toggleQuickItems` (`Alt+O`) en `ActiveHud.tsx`, plegado automático a los 6 s (en pausa con el puntero encima), cierre con `Escape`, cambio de mapa o inicio de pelea, sustituto táctil en `touch.ts` y tests en `packages/ui/test/hud/QuickItems.test.tsx` y `TopRail.test.tsx`.
  - `QuickBar` en combate desdoblado en dos islas (`data-island="left"` y `data-island="right"`) con hueco central clicable (`data-part="island-gap"`, mínimo 140) verificado en `packages/ui/test/fight/QuickBarFight.test.tsx`.
  - `Checkbox` con `size="switch"` actualizado a medidas y muelle iOS Cupertino para todas las filas de Opciones (`OptionsWindow.test.tsx` en verde).
  - Ajuste de `ChatFeed`, `ChatPanel`, `TurnTimeline`, `TurnButton` y `FighterTooltip` a materiales Cupertino y coordenadas del HUD B.
- **T6, T8 y T9. Marco de ventanas, diálogos y hojas móviles (aplicado):**
  - `Window` con cabecera integrada de 40, botón circular de cierre a la izquierda (estilo macOS), título centrado, `--mat-regular`, `--radius-xl` y zona segura actualizada (`HUD_SAFE_RIGHT = 0`, `HUD_SAFE_BOTTOM = 12` en `geometry.ts`).
  - Hoja móvil `.sheet` con asa de arrastre superior (`36×5`), radio superior `--radius-sheet` (28) y material `thick`.
  - `NpcDialog` y `Toast` con material `thick` y radios Cupertino.

## Verificación

Comandos ejecutados en local (`cd client`):

- `pnpm exec biome check .`: 2179 archivos comprobados, 0 errores.
- `tsx packages/ui/scripts/check-tokens.ts`: 156 módulos CSS sin colores ni `px`/`rem` literales.
- `tsx packages/ui/scripts/check-i18n.ts`: ok (0 literales JSX).
- `pnpm -r exec tsc --noEmit`: ok.
- `depcruise` y `knip`: ok.
- `vitest run`: 527 archivos de test (4446 tests) tras corregir `touch.ts` y `Window.test.tsx`.
- `pnpm build:web`: construcción de producción web en verde con `lucide-react` 1.82.0.
- Capturas regeneradas y revisadas visualmente (aprobadas por delegación del usuario):
  - Catálogo Ladle (`@dc/ui`): 121 historias regeneradas y en verde.
  - Playwright web (`--project=ui`): `preGame`, `visual/hud`, `fightHud` (10/10 tras ajustar casillas de las islas a `40` y posicionar `.grab` en absoluto), `sprint21-character-panels`, `sprint22-dialog`, `sprint23-chat`, `sprint27-plus-menu`, `sprint30-options` y `sprint55-windows` (7/7 en verde).

## Pendiente

- Ajustar los 4 tests restantes de `sprint55-mobile` (iPhone full screen, iPad, combate 2 toques y teclado) y regenerar el resto de specs secundarios de comercio/lugares (`sprint22-bank`, `sprint24-*`, `sprint25-hdv`).
- Retirar `ChatPanel` en favor de `ChatInputBar` sin caja y limpiar los alias `--c-mod-*`, `--c-crystal-*` y `--c-hud-*` restantes.
- Medidas de fps en modo bajo/alto (`perf.mjs`, `first-load.mjs`) y pasada de los 26 e2e del bot con Docker.
- Pasada manual en Safari/macOS y móvil real (deuda arrastrada de los sprints 54 y 55).
