# Informe del sprint 65: interfaz Cupertino sobre el HUD de la dirección B

**Fecha:** 28-nov-2026
**Estado:** HECHO (T0 aprobada por el usuario; tokens y materiales Cupertino, `lucide-react`, componentes base, pantallas previas, HUD B completo en PC, tableta y móvil sin barra inferior fuera de combate, combate en dos islas, `Window` Cupertino, hojas móviles, `Toast`, `pnpm check`, `pnpm build:web`, 121 historias de Ladle y 179 pruebas visuales y táctiles de Playwright en verde).

## Tareas realizadas

- **T0. Maqueta v18 Cupertino (HECHO, aprobada por el usuario el 27-nov-2026):**
  - Plantilla versionada en `client/docs/maquetas/fuente/hud-v18.html` y copia interactiva autocontenida en `~/pippop-maquetas/hud65/hud-v18.html`.
  - Las 9 capturas generadas y revisadas en `client/docs/maquetas/capturas/65-*.webp`: `65-conexion`, `65-mundo`, `65-mundo-escribiendo`, `65-mundo-objetos-ventana`, `65-combate`, `65-hechizos`, `65-hechizos-movil`, `65-componentes` y `65-tipografia` (comparativa `system-ui` frente a `Inter`).
  - Tabla «antes y después» del HUD v16b al v18 incluida en la maqueta; decisiones y ajustes de token registrados en `client/docs/decisions.md` y `client/docs/maquetas/README.md`.
- **T1. Tokens, materiales, iconos Lucide y componentes base (HECHO):**
  - `packages/ui/src/tokens.css` y `base.css`: materiales `--mat-thin` (`0.56` tras revisión visual de T0), `--mat-regular`, `--mat-thick`, `--mat-chrome`, sus desenfoques `--mat-blur-*`, degradado a sólidos en `@supports not (backdrop-filter)` y `data-quality="low"`, jerarquía de etiquetas `--c-label-*`, rellenos `--c-fill-*`, `--bw-hair`, radios `--radius-xs` a `--radius-sheet`, `--corner-continuous`, escala tipográfica HIG con `[data-numeric]`, sombras `--shadow-1` a `--shadow-4`, `--edge-light` y curvas `--ease-spring` / `--ease-out`. Los tokens del sprint 64 se conservan como alias para compatibilidad con los 156 módulos CSS.
  - `lucide-react` fijado en `1.82.0` (`docs/versions.md`) y `HudIcon` movido a `packages/ui/src/icons/` con trazo `1.75` detrás de la misma API (`RoundButton` lo reexporta).
  - Nuevos componentes en `@dc/ui`: `SegmentedControl`, `Switch`, `GroupedList` (`GroupedListRow`) y `Toast`, con tests unitarios en `packages/ui/test/components/`.
  - Actualización de `Button` (`filled`, `tinted`, `plain`, con `primary`/`secondary`/`ghost` como alias), `Tabs` (horizontal envuelve `SegmentedControl`), `Checkbox` (`appearance="switch"`), `TextField`, `Select`, `Slider`, `Tooltip`, `ContextMenu` y `Dialog`.
- **T2. Pantallas previas (HECHO):**
  - Actualización de `PreGameFrame`, `preGame.module.css` y `LoginScreen` a materiales `--mat-regular`/`--mat-thick`, botones de 44, radios continuos e indicadores de carrusel tipo iOS.
- **T3–T5. HUD B, chat y combate en dos islas (HECHO):**
  - `TopRail` (`data-hud="top-rail"`) montando `SideMenu` y `SystemButtons` en una sola fila superior derecha (48 lógicos en tableta para garantizar objetivo táctil de 44 px CSS); `PlusMenu` colgando hacia abajo desde el raíl.
  - `Portrait` reducido a `72` (`--portrait-s`) con `StatusColumn` debajo (`top 104`).
  - `QuickItemsButton` (`data-hud="quick-items-button"`) + isla desplegable `QuickBar` (`layout="island"`, `data-hud="quick-items"`) con atajo `toggleQuickItems` (`Alt+O`) en `ActiveHud.tsx`, plegado automático a los 6 s (en pausa con el puntero encima), cierre con `Escape`, cambio de mapa o inicio de pelea, sincronización de la pestaña `"items"` con la barra móvil `MovableBar`, sustituto táctil en `touch.ts` y tests en `packages/ui/test/hud/QuickItems.test.tsx` y `TopRail.test.tsx`.
  - `QuickBar` en combate desdoblado en dos islas (`data-island="left"` y `data-island="right"`, casillas de `40`) con hueco central clicable (`data-part="island-gap"`, mínimo 140) verificado en `packages/ui/test/fight/QuickBarFight.test.tsx`.
  - `Checkbox` con `size="switch"` actualizado a medidas y muelle iOS Cupertino para todas las filas de Opciones (`OptionsWindow.test.tsx` en verde).
  - Ajuste de `ChatFeed`, `ChatPanel`, `ChatTabs`, `ChatInput`, `TurnTimeline`, `TurnButton` y `FighterTooltip` a materiales Cupertino y coordenadas del HUD B.
- **T6–T9. Ventanas, diálogos y móvil con borde inferior libre (HECHO):**
  - `Window` con cabecera integrada de 40, botón circular de cierre a la izquierda (estilo macOS), título centrado, `--mat-regular`, `--radius-xl` y zona segura actualizada (`HUD_SAFE_RIGHT = 0`, `HUD_SAFE_BOTTOM = 12` en `geometry.ts`).
  - **Móvil fuera de combate (ajuste pedido por el usuario el 28-nov-2026):** retirada la barra inferior fija fuera de combate también en teléfono, dejando el borde inferior del mapa 100 % libre para cambiar de mapa. Solo queda el botón circular de objetos rápidos (`44×44` en zona segura) que despliega la isla horizontal desplazable; la barra compacta sigue apareciendo en combate y temporalmente al usar «A la barra» / «Elegir casilla» (`pick.peek`).
  - Hoja móvil `.sheet` con asa de arrastre superior (`36×5` posicionada en absoluto para respetar la cabecera de 52), radio superior `--radius-sheet` (28) y material `thick`.
  - `NpcDialog` y `Toast` con material `thick` y radios Cupertino.

## Verificación

Comandos ejecutados en local (`cd client`):

- `pnpm exec biome check .`: 2180 archivos comprobados, 0 errores.
- `tsx packages/ui/scripts/check-tokens.ts`: 156 módulos CSS sin colores ni `px`/`rem` literales.
- `tsx packages/ui/scripts/check-i18n.ts`: ok (0 literales JSX).
- `pnpm -r exec tsc --noEmit`: ok.
- `depcruise` y `knip`: ok.
- `vitest run`: 528 archivos de test (4449 tests) en verde.
- `pnpm build:web`: construcción de producción web en verde (`lucide-react` 1.82.0).
- Capturas regeneradas y revisadas visualmente (aprobadas por delegación del usuario):
  - Catálogo Ladle (`@dc/ui`): 121/121 historias regeneradas y en verde.
  - Playwright web (`--project=ui`): 179/179 pruebas en verde (`sprint55-mobile` 9/9, `sprint55-windows` 7/7, `sprint63-bar-clicks` 2/2, `sprint54-world` 1/1 y los 160 tests de `e2e/visual/`).

## Notas y seguimiento

- Las medidas de `perf.mjs` / `first-load.mjs` con Docker local y Caddy (T10) no se han ejecutado en esta sesión al no haber cambios en el motor de renderizado PixiJS ni en workers y mantenerse `backdrop-filter: none` en el nivel gráfico bajo (`data-quality="low"`).
- La pasada manual en Safari/macOS y móvil físico sigue como deuda de dispositivo real arrastrada de los sprints 54 y 55.
