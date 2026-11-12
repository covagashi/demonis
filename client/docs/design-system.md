# Sistema de diseño (`@dc/ui`)

Contrato visual de todos los paneles (sprints 15 a 30, C8). La referencia visual son las maquetas
aprobadas de `docs/maquetas/` (índice y decisiones globales en su `README.md`): el cliente Flash de
Dofus rehecho con sus assets, madera, pergamino y naranja, Verdana, PC primero. Si una maqueta y
este documento no coinciden, manda la maqueta y se corrige este documento.

## Reglas

1. **Ningún panel define colores ni tamaños fuera de los tokens** (C8). Los colores salen de
   `var(--c-*)`; las medidas, de `var(--space-*)`, `var(--radius-*)`, `var(--fs-*)`,
   `var(--h-control-*)`, `var(--bw-*)` o `calc(N * var(--u))`.
2. Los únicos ficheros con colores literales o `px` son `packages/ui/src/tokens.css` y
   `packages/ui/src/base.css`. `packages/ui/scripts/check-tokens.ts` falla en `pnpm check` si un
   `*.module.css` de `packages/ui/src` o `apps/web/src/renderer` contiene `#hex`, `rgb(`,
   `hsl(` (u otra función de color) o un número seguido de `px` o `rem`, con el fichero y la línea.
   Los colores se buscan en los valores de las declaraciones (un selector `#id` no cuenta); `px` y
   `rem`, en todo el fichero, también en `@media`.
3. Estilos con React + CSS Modules. Sin Tailwind ni CSS-in-JS. La prop `style` solo para valores
   que calcula el código (posición de una ventana, ancho de una barra), siempre en unidades lógicas
   (`calc(${n} * var(--u))`) o porcentajes.
4. Fuente: la pila del sistema `--font-ui` (`Verdana, Tahoma, "DejaVu Sans", sans-serif`); títulos
   en la misma pila en negrita (`--fw-bold`). No se extraen fuentes de los SWF (A §8.1) ni se cargan
   fuentes remotas (CSP `'self'`).
5. Textos de la interfaz en `packages/ui/src/i18n/es.json` (claves en inglés), nunca escritos en el
   componente.

## Escala

Lienzo lógico de 1280×800. `scale.ts` calcula
`--ui-scale = clamp(0.75, min(innerWidth / 1280, innerHeight / 800), 2)` al arrancar y en cada
`resize` (agrupado con `requestAnimationFrame`) y lo escribe en `documentElement` con
`style.setProperty` (CSSOM, compatible con la CSP). `--u` vale `calc(var(--ui-scale) * 1px)`: una
unidad lógica. Toda medida se escribe en unidades lógicas, por ejemplo `calc(12 * var(--u))`.

- `startUiScale(window)` lo pone en marcha (lo llama el shell de `apps/web`) y devuelve la
  función para pararlo.
- `useUiScale()` devuelve la escala actual para el código que mide en px reales (la lista
  virtualizada convierte su alto de fila con ella).
- `setUiScale(1)` la fija: catálogo, tests y capturas trabajan a escala 1.

## Tokens

### Color

| Token | Valor | Uso | Origen |
|---|---|---|---|
| `--c-wood-950` | `#282620` | Fondo exterior de las pantallas previas al juego y del juego | `classes-modernes.png` 384,768 |
| `--c-wood-900` | `#3A352B` | Centro del degradado radial de las pantallas previas | maqueta (`#stage`) |
| `--c-wood-800` | `#4F4A3D` | Cabecera de ventana, pestaña activa, tooltip | `hdv-moderne.png` 2300,111 |
| `--c-wood-750` | `#4D4A3E` | Cabecera del panel Héroes | `mode-heros.png` 1920,28 |
| `--c-wood-600` | `#47382D` | Pestaña de título y marcos de las pantallas previas, placas de nombre | `classes-modernes.png` 1290,160 |
| `--c-wood-500` | `#90866F` | Cabecera de tabla, borde de medallones y de campos | `hdv-moderne.png` 1920,662 |
| `--c-wood-400` | `#89836B` | Separador oscuro del chat | `mode-heros.png` 384,600 |
| `--c-parch-50` | `#E7E2CD` | Marco claro (creación, diálogos), menú contextual | `classes-modernes.png` 1280,1100 |
| `--c-parch-100` | `#E1D6A7` | Tarjeta destacada o activa | `mode-heros.png` 1920,420 |
| `--c-parch-200` | `#D2CEAE` | Cuerpo de ventana, fondo del chat | `hdv-moderne.png` 896,1000 |
| `--c-parch-250` | `#D2CDB0` | Fondo del panel lateral | `mode-heros.png` 1754,900 |
| `--c-parch-300` | `#C5BEA0` | Fila de lista, hueco de objeto | `hdv-moderne.png` 1300,400 |
| `--c-parch-400` | `#B1AB90` | Fila alterna, botón secundario, pestaña inactiva | `hdv-moderne.png` 1300,433 |
| `--c-parch-450` | `#B3AE94` | Botón pequeño de tarjeta | `mode-heros.png` 1790,145 |
| `--c-line` | `#C3BCA3` | Bordes finos | `mode-heros.png` 1767,1120 |
| `--c-track` | `#A7A088` | Fondo vacío de barras | `mode-heros.png` 2100,347 |
| `--c-accent` | `#EF6B27` | Botón primario, botón cerrar, foco, selección con borde | `hdv-moderne.png` 1664,1021 |
| `--c-accent-soft` | `#F29D38` | Fila seleccionada, resalte, halo | `hdv-moderne.png` 1100,484 |
| `--c-accent-gold` | `#E09230` | Botón de confirmación grande, nombre de clase o servidor | `classes-modernes.png` 1820,1167 |
| `--c-hp` | `#B1664B` | Barra de vida | `mode-heros.png` 1920,268 |
| `--c-energy` | `#E19A48` | Barra de energía | `mode-heros.png` 1920,307 |
| `--c-pods` | `#E19A48` | Barra de pods (mismo color que la energía) | `mode-heros.png` 1920,307 |
| `--c-xp` | `#5F8FBF` | Barra de experiencia | provisional (sprint 16 lo fija con la maqueta del HUD) |
| `--c-hp-ring` | `#C8372B` | Anillo de vida del HUD | maqueta aprobada |
| `--c-hp-ring-light`, `--c-hp-ring-dark` | `#F0533F`, `#A32418` | Relleno del corazón de vida del HUD (degradado) | maqueta aprobada |
| `--c-hud-glass` | `rgba(40, 38, 32, 0.84)` | Barra de hechizos, chips, panel del chat (HUD flotante) | maqueta v16b |
| `--c-hud-glass-soft` | `rgba(0, 0, 0, 0.45)` | Sombra degradada detrás del registro de chat suelto | maqueta v16b |
| `--c-crystal-tint` | `rgba(30, 28, 24, 0.32)` | Tinte de los botones redondos de cristal (`--c-crystal-tint-hover` 0,12 al pasar el ratón, `--c-crystal-tint-strong` 0,55 sin desenfoque y turno ajeno) | maqueta v17 |
| `--c-crystal-accent` / `--c-crystal-ok` | `rgba(239, 107, 39, 0.6)` / `rgba(62, 155, 58, 0.65)` | Cristal teñido: botón pulsado y turno propio / «Listo» | maqueta v17 |
| `--c-crystal-line`, `--crystal-shine`, `--crystal-filter`, `--shadow-crystal`, `--shadow-crystal-icon` | borde blanco 0,55; reflejo en degradado; `blur(12) saturate(1.5)`; sombras | Resto del cristal | maqueta v17 |
| `--c-hud-line` | `rgba(225, 214, 167, 0.22)` | Borde de barra, chips y paneles del HUD flotante | maqueta v16b |
| `--c-hud-slot` | `#4F4A3D` | Casilla vacía de la barra | maqueta v16b |
| `--c-hud-slot-filled` | `#5D5646` | Casilla con hechizo u objeto | maqueta v16b |
| `--c-hud-slot-line` | `rgba(225, 214, 167, 0.28)` | Borde de casilla vacía (llena: `--c-parch-100`) | maqueta v16b |
| `--c-hud-pop` | `#FBF7EA` | Tarjeta de aviso, ficha rápida, menú «+», etiquetas de botón | maqueta v16b |
| `--c-accent-strong` | `#C4511A` | Botón naranja al pasar el ratón; kamas en la ficha rápida | maqueta v16b |
| `--c-xp-medal` | `#7A4FC7` | Medalla de experiencia del retrato | maqueta v16b |
| `--c-hud-text-shadow` | `rgba(0, 0, 0, 0.8)` | Sombra del texto sobre el mundo | maqueta v16b |
| `--c-text` | `#2E2A22` | Texto sobre pergamino | maqueta aprobada (definitivo) |
| `--c-text-muted` | `#6B6352` | Texto secundario | maqueta aprobada (definitivo) |
| `--c-text-inverse` | `#FCFEFF` | Texto sobre madera | `hdv-moderne.png` 1152,111 |
| `--c-danger` | `#9B2A1F` | Errores, botón de borrar, aspa de color original | maqueta aprobada (definitivo) |
| `--c-danger-bg` | `#F6DFD6` | Fondo de bloque erróneo | maqueta aprobada |
| `--c-ok` | `#3E9B3A` | En línea, confirmaciones, objetivo hecho, insignia de PM | maqueta aprobada |
| `--c-ok-strong` | `#2C6B28` | Texto y borde sobre `--c-ok-bg` | maqueta aprobada |
| `--c-ok-bg` | `#E6F0D8` | Fondo de bloque correcto | maqueta aprobada |
| `--c-field` | `#FFFDF3` | Fondo de campos de texto, números y búsquedas | maqueta aprobada |
| `--c-selected` | `#FFF6E0` | Fondo de fila o tarjeta seleccionada (con borde `--c-accent`) | maqueta aprobada |
| `--c-info` | `#2F6DB0` | Marcadores, coordenadas de objetivo, sexo masculino | maqueta aprobada |
| `--c-female` | `#9A3F8F` | Sexo femenino | maqueta aprobada |
| `--c-rarity-common` | `#FFFFFF` | Marco de objeto común | D §3.15 |
| `--c-rarity-rare` | `#0070DD` | Marco de objeto raro | D §3.15 |
| `--c-rarity-epic` | `#A335EE` | Marco de objeto épico | D §3.15 |
| `--c-rarity-legendary` | `#FF8000` | Marco de objeto legendario | D §3.15 |
| `--c-white` | `#FFFFFF` | Aspa del botón cerrar, texto sobre botones naranja | maqueta |
| `--c-light-15/35/55` | blanco al 15, 35 y 55 % | Brillo superior de biseles y botones redondos | maqueta |
| `--c-shade-15/20/30/45/65` | negro al 15, 20, 30, 45 y 65 % | Sombras de relieve, de ventana y de popover | maqueta |
| `--c-veil` | `--c-wood-950` al 60 % | Velo de los diálogos modales | sprint 15, T3 |

Sprint 16 añade los 15 colores de canal del chat `--c-chat-*` (valores de `dofus.Constants`, tabla en
`sprints/sprint-16-hud.md`) y los del HUD: `--c-black`, `--c-hp-ring-stroke`, `--c-hp-ring-shadow`,
`--c-badge-ap-stroke`, `--c-badge-mp-stroke`, `--c-accent-glow` y las translúcidas `--c-line-soft`,
`--c-wood-600-20`, `--c-wood-950-80`, `--c-parch-50-55`, `--c-parch-50-92` (maqueta v8) y, en T5, `--c-parch-50-62`, `--c-wood-600-33` y `--c-light-80` (fondo, borde y halo del chat).

Sprint 18 (T5, UI de combate, maqueta v10) añade `--c-team-0` (`#E82C0C`) y `--c-team-1` (`#0C46E8`),
los `TEAMS_COLOR_LIFE_BAR` de `dofus/Constants.as` para el borde y la vida de la línea de turnos y la
ficha del luchador; `--c-elem-neutral` (`#8A8478`) y `--c-elem-earth` (`#8B5A2B`), puntos de
resistencia neutra y tierra de la ficha (fuego, agua y aire reutilizan `--c-hp-ring`, `--c-info` y
`--c-ok`); `--c-light-20` (borde de los botones de opciones y del reloj) y `--c-wood-950-70` (fondo de
la línea de turnos), los dos de la maqueta v10.

Sprint 21 (T7, paneles Características y Hechizos, maqueta v9) añade `--c-stat-str`, `--c-stat-vit`,
`--c-stat-wis`, `--c-stat-cha`, `--c-stat-agi` y `--c-stat-int` (puntos de color de las seis
características), `--c-ok-text` (`#3E7B27`, bonus del equipo en verde) y `--c-ap` (`#0066FF`, icono de PA).

### Medidas, tipografía, capas y tiempos

| Grupo | Tokens | Valores (unidades lógicas) |
|---|---|---|
| Unidad | `--u` | `calc(var(--ui-scale) * 1px)` |
| Espacios | `--space-1` a `--space-8` | 4, 8, 12, 16, 24, 32, 48, 64 |
| Radios | `--radius-s`, `--radius-m`, `--radius-l`, `--radius-pill` | 3, 6, 12, 999 |
| Bordes | `--bw-1`, `--bw-2`, `--bw-3` | 1, 2, 3 |
| Fuente | `--font-ui`, `--fw-bold` | `Verdana, Tahoma, "DejaVu Sans", sans-serif`; 700 |
| Tamaños de letra | `--fs-xs`, `--fs-s`, `--fs-m`, `--fs-l`, `--fs-xl`, `--fs-xxl` | 11, 12, 14, 16, 20, 28 |
| Alturas de control | `--h-control-s`, `--h-control-m`, `--h-control-l` | 24, 32, 44 |
| Sombras | `--shadow-window` | anillo de 6 al 20 % y caída `0 20 50` al 65 % (maqueta `.win`) |
| | `--shadow-window-soft` | marco fino de `Window`: `0 2 6` al 30 % y `0 10 28` al 45 % |
| | `--c-window-line` | borde de 1 de `Window` sobre pergamino, `--c-wood-800` al 60 % |
| | `--shadow-popover` | `0 6 18` al 45 % |
| | `--shadow-raised` | `0 3 0` al 20 % (botones y medallones que se levantan) |
| | `--bevel` | bisel interior: sombra abajo de 3 al 20 % y brillo arriba de 2 al 35 % |
| Capas | `--z-world`, `--z-hud`, `--z-window`, `--z-popover`, `--z-toast` | 0, 10, 100, 1000, 2000 |
| Tiempos | `--t-fast`, `--t-med` | 120 ms, 200 ms |

## Estados obligatorios

Todo componente interactivo pinta y prueba estos estados (una historia de Ladle por estado):

| Estado | Cómo se ve |
|---|---|
| Normal | Colores de su variante |
| Hover | Un paso más claro o con brillo (`filter: brightness(1.06)` o el token siguiente) |
| Foco | Contorno de `--bw-2` en `--c-accent` con separación `--bw-2` (`:focus-visible`, de `base.css`) |
| Pulsado | Baja `--bw-2` (sin la sombra de relieve) |
| Deshabilitado | Opacidad 0,5, `aria-disabled="true"`, sin hover ni clic |

Con `prefers-reduced-motion: reduce`, `base.css` anula transiciones y animaciones (la rueda dentada
de las pantallas previas queda quieta).

## Componentes

| Componente | Base | Estados y variantes | Sprint |
|---|---|---|---|
| `Button` | `<button>` | `primary`, `confirm`, `secondary`, `ghost`, `danger`; tamaños `s/m/l`; icono; `loading`; `disabled` | 15 T2 |
| `TextField` | `<input>` | etiqueta, ayuda, error (`aria-invalid`), contraseña con mostrar, contador | 15 T2 |
| `Checkbox` | Base UI `Checkbox` | marcado, sin marcar, deshabilitado | 15 T2 |
| `NumberInput` | Base UI `NumberField` | `min`, `max`, `step`, `Shift` ×10, recorte al perder el foco | 15 T2 |
| `Gauge` | `role="meter"` | barra (`hp`, `energy`, `pods`, `xp`), anillo y `slim` (barra de 6 con icono y texto encima, tarjetas de Héroes, 19 T8); `max = 0` vacía | 15 T2 |
| `Tooltip` | Base UI `Tooltip` | abre a 120 ms, cierra a 180 ms | 15 T2 |
| `Tabs` | Base UI `Tabs` | activa, inactiva, flechas | 15 T2 |
| `Window` y `WindowManager` | propio | marco fino del sprint 54 T8 (borde de 1 en `--c-window-line`, radio 12, sombra `--shadow-window-soft`; cabecera plana de 32 en `--c-wood-800` con título `--c-text-inverse` en negrita; cerrar redondo de 22, translúcido y naranja al pasar el ratón; cuerpo `--c-parch-50` al 97 %); arrastre limitado al lienzo, posición en `ui.layout`, `Esc` | 15 T3 |
| `Dialog` | Base UI `Dialog` | confirmación con acción `primary` o `danger` | 15 T3 |
| `ContextMenu` | Base UI `Menu` | clic derecho u `openAt`, título, separador, submenú; activa en `--c-accent` con texto blanco; deshabilitada con el motivo en texto pequeño (maqueta `.ctx`) | 15 T3 |
| `List` | `@tanstack/react-virtual` | filas alternas `--c-parch-300`/`--c-parch-400`, seleccionada `--c-selected` con borde `--c-accent`; selección simple o múltiple, vacía, cargando, error | 15 T3 |
| `ItemSlot` | propio | vacío, hover, seleccionado, deshabilitado, arrastrando, rareza | 15 T3 |
| `FloatingHud`, `Portrait`, `StatusColumn`, `SystemButtons`, `SideMenu`, `PlusMenu`, `RoundButton`, `Minimap`, `QuickBar` (`src/hud/`) | propio | presentacionales: reciben los datos ya seleccionados con `selectors/hud` de `@dc/game-core`; normal, sin personaje, en pelea, barra vacía, pendiente (revierte a los 3 s), error de assets (iniciales). `FloatingHud` sustituye a `Banner`, `HeartGauge` y `MenuButtons` (sprint 54, T2 y T4) | 16 T4, 54 T2 y T4 |
| `ChatPanel`, `ChatFilters`, `ChatLog`, `ChatInput`, `ItemLink` (`src/hud/Chat/`) | propio, `@tanstack/react-virtual` | presentacionales; vacío, normal, filtrado, parcial, plegado, error de envío, sin conexión, búsqueda; fondo `--c-parch-50-62` con `backdrop-filter`; `chatInsertItem` con `Mayús+clic` | 16 T5 |
| `MapTitle` (`src/hud/`) | propio | nombre del mapa y coordenadas arriba en el centro, sin caja; un clic o `N` abren el minimapa; pastilla «En combate» en pelea (sustituye a `MapInfo`) | 54 T6 |
| `ChatFeed` (`src/hud/`) | propio | registro suelto del chat plegado: hasta 6 líneas que se desvanecen a los 9 s | 54 T5 |
| `ContextHint` (`src/hud/`) | propio | tarjeta clara con flecha sobre el actor u objeto señalado, con nombre, detalle y acciones del clic | 54 T5 |
| `Collapsible` | Base UI `Collapsible` | cabecera `--c-parch-400` con flecha, abierta y cerrada | 19 T8 |
| `Select` | Base UI `Select` | etiqueta encima y disparador como `TextField`, lista en pergamino con la activa en `--c-accent`; cerrado y deshabilitado | 19 T9 |
| `HeroesPanel`, `HeroCard`, `ConnectionsSection` (`src/heroes/`) | propio | presentacionales: `HeroesSnapshot`, tarjetas de `selectHeroCard`, preferencias y callbacks; panel 440×800 a la derecha; tarjeta 408 (consultada `--c-parch-100` con borde 2 `--c-accent-soft`, turno activo borde 3 `--c-accent`); desconectada, conectando, esperando al usuario, mundo, combate, turnos y error de conexión | 19 T8 |
| `ShortcutsTab`, `AccountDialog`, `CompositionsSection` (`src/heroes/`) | propio | presentacionales: atajos grabables con error de `cleanControls` bajo la fila; diálogo de cuenta de 420 (contraseña vacía conserva la guardada, recordar deshabilitado sin `secrets`); equipos guardados con `putComposition` | 19 T9 |
| `ReadySection`, `FollowSection`, `TurnQueueStrip` (`src/heroes/`) | propio | presentacionales (sprint 20 T11): plan vacío con motivo, plan preparado (diálogo de 420 con cuenta atrás), en marcha (barra de etapa y «Detener»), resultados con icono (confirmado `--c-ok`, ya hecho `--c-text-muted`, rechazado `--c-danger`, incierto y parcial `--c-accent-gold`: no hay `--c-success` ni `--c-warning`); formación en botones de 72 con la rejilla de 7×7 dibujada con `formationTarget`, elegida con borde 2 `--c-accent`; franja de turnos de 32 con retratos de 28, el que juega con borde 3 `--c-accent` y los demás al 70 % | 20 T11 |

## Cifras

Los miles se separan con espacio fino (U+202F) mediante `formatNumber` (`packages/ui/src/format.ts`),
como «1 176» en la ficha del Flash. Vale también donde un sprint escriba «10.000»: se muestra
«10 000». Los tests esperan el literal con ese carácter, no `formatNumber`.

## Catálogo y capturas

`pnpm --filter @dc/ui catalog` abre el catálogo Ladle (historias en
`packages/ui/src/components/<Nombre>/<Nombre>.stories.tsx`, una por estado). `.ladle/components.tsx`
monta en todas `tokens.css`, `base.css`, escala 1, `WindowManager` y `ContextMenuProvider`.
`pnpm --filter @dc/ui test:visual` construye el catálogo y hace una captura por historia a 1280×800
con Playwright (`maxDiffPixelRatio: 0.002`); las aprobadas están en
`packages/ui/visual/__screenshots__/` y solo se rehacen con `--update-snapshots` y justificación en el
informe. Los estados que no salen de props (hover y pulsado de `Button`) se fuerzan con
`data-hover` y `data-pressed`.

## Cómo añadir un token

1. Comprobar que no sirve uno existente (un color nuevo casi nunca hace falta: mirar la tabla).
2. Añadirlo a `packages/ui/src/tokens.css` en su grupo, con el prefijo del grupo (`--c-`, `--space-`,
   `--fs-`…) y el valor en minúsculas.
3. Añadir su fila a la tabla de este documento con el uso y el origen (captura y coordenadas, o la
   maqueta aprobada que lo pide).
4. Si cambia el aspecto de un componente existente, actualizar sus capturas del catálogo con
   `--update-snapshots` y justificarlo en el informe del sprint.
