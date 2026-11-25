# Sprint 64: rediseño moderno integral de pantallas, ventanas y componentes

**Estado:** HECHO (25-nov-2026; abierto y cerrado por petición directa del usuario). **Depende de:** sprint 63 (`HECHO`).

## Por qué

Los sprints 54 y 55 modernizaron el HUD del mundo y las hojas táctiles del móvil hacia un estilo limpio de cristal oscuro translúcido, bordes finos luminosos y acento naranja de Pippop. Sin embargo, todas las pantallas previas al juego (`Conexión`, `Registro`, `Apodo`, `Elige servidor`, `Tus personajes`, `Crea tu personaje`, `Carga`), el marco `Window` de escritorio, los diálogos (`Dialog`, `ContextMenu`, `UpdateNotice`), los avisos flotantes y los controles del sistema de diseño (`Button`, `Tabs`, `TextField`, `NumberInput`, `Select`, `Checkbox`, `Slider`, `Collapsible`, `List`, `ItemSlot`, `Gauge`) conservaban el aspecto antiguo de las maquetas v4 a v9: bloques opacos de pergamino amarillento con marcos gruesos de madera marrón de 3 px, pestañas salientes y biseles pesados.

El usuario pidió modernizar la interfaz de todas las pantallas actuales tomando capturas paso a paso para validar visualmente el resultado.

## Reglas del rediseño

1. **Paridad funcional y contratos intactos:** se mantienen todos los roles ARIA, etiquetas, `data-testid`, `data-state`, `data-hud`, atajos y flujos de red. Ningún test funcional cambia lo que espera.
2. ** Disciplina de tokens (`check-tokens.ts`):** cero colores literales ni unidades `px`/`rem` en los `*.module.css`; toda la paleta, sombras, desenfoques y radios viven en `packages/ui/src/tokens.css` (y `base.css`).
3. **Rendimiento:** `backdrop-filter` se desactiva automáticamente cuando `data-quality="low"` o sin soporte del navegador (`@supports`), usando superficies sólidas equivalentes para no penalizar equipos modestos.
4. **Revisión visual continua:** regenerar y abrir con `read_file` las capturas de cada bloque (componentes base, pantallas previas, ventanas y paneles del mundo, combate y móvil) antes de pasar al siguiente.

## Tareas

- **T1. Paleta moderna y componentes base (`@dc/ui`):**
  - Nuevos tokens semánticos de superficie oscura en capas, cristal translúcido, bordes finos de 1 px (`--c-mod-*`), tinta principal (`--c-heading`, `--c-text`, `--c-text-muted`, `--c-ink-light`) y colores de estado legibles sobre fondo oscuro (`--c-danger`, `--c-ok-text`, `--c-ok-strong`, `--c-info`, `--c-stat-*`).
  - Separación de los usos antiguos de `--c-wood-*` y `--c-parch-*` como color de texto frente a fondo o borde en los paneles para garantizar contraste alto en las 149 hojas de estilo.
  - Rediseño moderno de `Button`, `Tabs`, `TextField`, `NumberInput`, `Select`, `Checkbox`, `Slider`, `Collapsible`, `List`, `ItemSlot`, `Gauge`, `Tooltip`, `ContextMenu` y `Dialog`.
- **T2. Pantallas previas al juego (`apps/web/src/renderer/screens/`):**
  - `PreGameFrame` con fondo atmosférico oscuro, cristal flotante con cabecera integrada (sin la pestaña marrón saliente) y pie limpio.
  - `LoginScreen` y `RegisterForm`: escaparate de arte sin marco de madera, logotipo moderno de Pippop sin trazo marrón grueso, campos oscuros con anillo de foco naranja, indicadores de carrusel en píldora y estado en línea limpio.
  - `ServerSelectScreen`, `CharacterSelectScreen`, `CharacterCreateScreen`, `NicknameScreen` y `LoadingScreen`: tarjetas de cristal, pedestales con luz suave, filtros segmentados y botones modernos.
  - Regeneración e inspección visual de `preGame.spec.ts`, `sprint63-servers.spec.ts`, `sprint43-web.spec.ts` y `sprint53-ui.spec.ts` (creación).
- **T3. Ventanas del mundo, menús flotantes y paneles (`Window`, `PlusMenu`, `ContextHint`, `FighterTooltip`, `UpdateNotice` y ajustes puntuales en paneles):**
  - `Window` de escritorio en cristal oscuro translúcido con cabecera integrada de 1 px, sombra profunda suave y botón de cierre circular moderno, en armonía con el HUD flotante y con `.sheet` en móvil.
  - Popovers del HUD (`PlusMenu`, `ContextHint`, `FighterTooltip`, ficha rápida de `Portrait`) alineados con el cristal oscuro.
  - Revisión visual con capturas reales de Inventario, Ficha, Hechizos, Oficios, Logros, Mapa del mundo, Mercadillo (HDV), Gremio, Opciones, Héroes y Combate, corrigiendo cualquier detalle de contraste o espaciado.
- **T4. Cierre, catálogo completo y verificación:**
  - Regeneración de todas las capturas de Ladle (`@dc/ui`) y Playwright (`@dc/web`) afectadas, inspección en mosaicos y muestras clave, `pnpm check` en verde, informe en `reports/sprint-64.md`, actualización de `sprints/README.md`, `docs/hoja-de-ruta.md` y `docs/decisions.md`, commit y push con `[skip ci]`.
