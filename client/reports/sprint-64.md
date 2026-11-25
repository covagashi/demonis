# Informe del sprint 64: rediseño moderno integral de pantallas, ventanas y componentes

**Fecha:** 25-nov-2026
**Estado:** HECHO

## Resumen

Se ha modernizado la interfaz de todas las pantallas previas al juego, el marco de ventanas de escritorio (`Window`), los diálogos, menús flotantes y componentes base del sistema de diseño (`@dc/ui`) para alinearlos con el estilo de cristal oscuro translúcido, bordes finos de 1 px y acento naranja de Pippop introducido en el HUD flotante (sprint 54) y los paneles táctiles (sprint 55).

Todos los contratos funcionales, roles ARIA, `data-testid`, `data-state`, `data-hud`, atajos y flujos de red se han mantenido intactos.

## Tareas realizadas

- **T1. Paleta moderna y componentes base (`@dc/ui`):**
  - Definición de tokens semánticos en `packages/ui/src/tokens.css` y `base.css` para superficies oscuras en capas, cristal translúcido, bordes finos (`--c-mod-*`), jerarquía de tinta de alto contraste (`--c-heading`, `--c-text`, `--c-text-muted`, `--c-ink-light`) y colores de estado legibles sobre oscuro.
  - Separación de usos heredados de `--c-wood-*` y `--c-parch-*` en los módulos CSS de los paneles para mantener el contraste en los 149 módulos del cliente.
  - Rediseño de `Button`, `Tabs`, `TextField`, `NumberInput`, `Select`, `Checkbox`, `Slider`, `Collapsible`, `List`, `ItemSlot`, `Gauge`, `Tooltip`, `ContextMenu` y `Dialog`.
  - Degradado automático a superficies sólidas equivalentes cuando `data-quality="low"` o sin soporte de `backdrop-filter`.
- **T2. Pantallas previas al juego (`apps/web/src/renderer/screens/`):**
  - Actualización de `PreGameFrame`, `LoginScreen`, `RegisterForm`, `ServerSelectScreen`, `CharacterSelectScreen`, `CharacterCreateScreen`, `DeleteDialog`, `ClassSpells` y `LoadingScreen`, junto con `legal.css` y los avisos de actualización, donaciones, liga y render por software.
- **T3. Ventanas del mundo, menús flotantes y paneles:**
  - `Window` de escritorio en cristal oscuro translúcido con cabecera integrada y botón de cierre circular, alineado con el HUD flotante y las hojas táctiles.
  - Ajuste de popovers del HUD (`PlusMenu`, `ContextHint`, `FighterTooltip`, `Portrait`, `Chat`, `Minimap`, `QuickBar`, `SpellWheel`) y paneles del mundo (Inventario, Ficha, Hechizos, Oficios, Logros, Mapa del mundo, Mercadillo, Gremio, Héroes, Opciones, Combate, Banco, Casas, Monturas, Zaap, Tienda y Prestigio).
- **T4. Verificación, capturas y cierre:**
  - Regeneración de todas las capturas visuales afectadas en Playwright (`apps/web/e2e/visual/`) y Ladle (`packages/ui/visual/__screenshots__/`).
  - Revisión visual de muestras clave (pantallas previas, ventanas de mundo, opciones y HUD). Capturas aprobadas por delegación del usuario.
  - Actualización de `client/sprints/sprint-64-ui-moderna.md`, `client/sprints/README.md`, `docs/hoja-de-ruta.md` y `client/docs/decisions.md`.

## Verificación

Ejecutado en local (`cd client && pnpm check`):

- `biome check .`: 2153 archivos comprobados, 0 errores.
- `check-tokens.ts`: 149 módulos CSS sin colores ni `px`/`rem` literales.
- `check-i18n.ts`: ok (0 ficheros con literales JSX).
- `pnpm -r exec tsc --noEmit`: ok.
- `depcruise` y `knip`: ok.
- `vitest run`: 522 archivos de test pasados, 4438 tests pasados (0 fallos).
