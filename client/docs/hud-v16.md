# Contrato del HUD flotante (maqueta v16b, sprint 54)

Referencia visual: `docs/maquetas/capturas/54-*.webp` y la fuente `docs/maquetas/fuente/hud-v16.html`
(medidas, colores y comportamientos exactos; es código de referencia, no se copia tal cual). Si este
documento y la maqueta no coinciden, manda la maqueta. Sustituye en lo visual al HUD v8 (sprint 16) y a
la UI de combate v10 (sprint 18). La paridad funcional con el Flash no cambia: cada dato y cada acción
del HUD v8 tiene sitio (tabla «Antes y después» de la maqueta).

Decisiones firmadas (`docs/decisions.md`, sprint 54): sin «HUD clásico»; chat y minimapa plegados la
primera vez y se recuerda lo que elija cada jugador; va antes del sprint 43; rueda de hechizos para
móvil y mando, opcional con ratón.

## 1. Lienzo y capas

- El mundo ocupa el lienzo lógico entero de 1280×800 (`GameLayout`, T1 hecha). Las franjas de arriba y
  abajo llevan la copia desenfocada del mapa (`packages/world/src/backdrop.ts`).
- Todo el HUD va en la capa `--z-hud` que deja pasar los clics salvo en sus piezas
  (`GameLayout.module.css`, `.overlay > * > * { pointer-events: auto }`). Ninguna pieza nueva puede ser
  un contenedor a pantalla completa que capture el ratón.
- Las ventanas (`--z-window`) no cambian de sitio.
- Unidades: siempre `calc(N * var(--u))` con N en px lógicos de la maqueta; colores, solo tokens.

## 2. Estilo

- Naranja Pippop (`--c-accent`) en botones redondos con icono blanco y borde blanco de 2; al pasar el
  ratón, `--c-accent-strong`.
- Madera plana translúcida para barras y paneles (`--c-hud-glass`, borde `--c-hud-line`, radio 12 a
  14); casillas en `--c-hud-slot` con borde `--c-hud-slot-line`, radio 10.
- Avisos y fichas en tarjeta clara (`--c-hud-pop`, texto `--c-text`, secundario `--c-text-muted`,
  radio 10, sombra suave) con flecha hacia lo señalado.
- Texto sobre el mundo sin caja: blanco con sombra (`--c-hud-text-shadow`).
- Verdana (`--font-ui`). Sin cristal ni neón: nada de `backdrop-filter`, brillos ni degradados de color
  salvo el anillo del turno.

### Tokens nuevos (`packages/ui/src/tokens.css` y `docs/design-system.md`)

| Token | Valor | Uso |
|---|---|---|
| `--c-hud-glass` | `rgba(40, 38, 32, 0.84)` | Barra de hechizos, chips, panel del chat |
| `--c-hud-glass-soft` | `rgba(0, 0, 0, 0.45)` | Sombra degradada detrás del registro de chat suelto |
| `--c-hud-line` | `rgba(225, 214, 167, 0.22)` | Borde de barra, chips y paneles |
| `--c-hud-slot` | `#4f4a3d` | Casilla vacía |
| `--c-hud-slot-filled` | `#5d5646` | Casilla con hechizo u objeto |
| `--c-hud-slot-line` | `rgba(225, 214, 167, 0.28)` | Borde de casilla vacía (llena: `--c-parch-100`) |
| `--c-hud-pop` | `#fbf7ea` | Tarjeta de aviso, ficha rápida, menú «+», etiquetas de botón |
| `--c-hud-sys` | `rgba(251, 247, 234, 0.92)` | Fondo del grupo Opciones / Sonido / Salir |
| `--c-accent-strong` | `#c4511a` | Botón naranja al pasar el ratón; kamas en la ficha rápida |
| `--c-xp-medal` | `#7a4fc7` | Medalla de experiencia |
| `--c-hud-text-shadow` | `rgba(0, 0, 0, 0.8)` | Sombra del texto sobre el mundo |

Se reutilizan `--c-ap` (PA), `--c-ok` (PM), `--c-hp-ring` y `--c-hp-ring-light` (vida),
`--c-team-own` y `--c-team-rival` (equipos), `--c-danger` («Abandonar», contadores).

## 3. Piezas del mundo (coordenadas lógicas de 1280×800)

| Pieza | Componente (`@dc/ui`) | Sitio | Tarea |
|---|---|---|---|
| Retrato con medallas | `hud/Portrait` (nuevo) | `left 18, top 14`, 112×112 | T2 |
| PV bajo el retrato | dentro de `Portrait` | `top 128`, centrado en el retrato | T2 |
| Ficha rápida | dentro de `Portrait` (tooltip al pasar el ratón) | a la derecha del retrato, `left 140, top 20`, 250 de ancho | T2 |
| Bonificaciones y avisos | `hud/StatusColumn` (nuevo): `BuffBar`, `AutopilotChip`, `MapFightsButton`, `FrigostSearchButton` | `left 18, top 150`, columna con hueco 6 | T2 y T6 |
| Compañero | `CompanionBadge` como medalla | borde derecho del retrato (`right -14, top 42`), 32×32 | T2 |
| Nombre del mapa | `hud/MapTitle` (sustituye a `MapInfo`) | centrado arriba, `top 10`; texto con sombra, sin caja | T6 |
| Minimapa | `Minimap`, plegable | bajo el nombre (`top 58`), 200×150, abierto con clic en el nombre o `N` | T6 |
| Grupo de sistema | `hud/SystemButtons` (nuevo): Opciones, Sonido, Salir | `right 14, top 12`, botones de 40 | T4 |
| Columna de menú | `hud/SideMenu` (sustituye a `MenuButtons`): «+», Inventario I, Hechizos S, Ficha C, Mapa del mundo M, Misiones Q, Chat (Intro) | `right 16, top 76`, botones de 46, hueco 12 | T4 |
| Menú «+» | `PlusMenu` en tarjeta clara | a la izquierda de la columna (`right 76, top 76`), 220 de ancho | T4 |
| Barra de hechizos | `QuickBar` en una fila | `left 12, right 12, bottom 10`, alto 66; 20 casillas de 48 con hueco 6; al final «Hechizos / Objetos» y las páginas | T3 |
| Registro del chat suelto | `hud/ChatFeed` (nuevo) | `left 12, bottom 86`, 440 de ancho, hasta 6 líneas, cada una se desvanece a los 9 s | T5 |
| Chat abierto | `ChatPanel` | `left 12, bottom 86`, 400×330, panel `--c-hud-glass` | T5 |
| Aviso contextual | `hud/ContextHint` (nuevo) | sobre lo señalado (actor, PNJ, grupo de monstruos, objeto interactivo), flecha hacia abajo | T5 (mundo) y T7 (combate) |
| Rueda de hechizos | `hud/SpellWheel` (nueva) | centrada en el mundo, 240 de diámetro, 8 casillas | T3 |

Detalles:

- **Retrato (T2).** Cara `artworks/faces/<gfx>.webp` (como `CharacterPanels.tsx`) dentro de un anillo de
  vida naranja de 6 sobre fondo `--c-wood-900`, con borde blanco fino. Medallas: corazón rojo con la
  vida en % (arriba a la izquierda), experiencia en % (morada, arriba a la derecha), PA (azul) y PM
  (verde) en el borde izquierdo, nivel («Nv 7») abajo a la derecha y compañero a la derecha. En
  Prestigio, la medalla de experiencia usa `--c-accent-gold` y el % del rango. La ficha rápida muestra
  nombre, clase y nivel, y barras de vida, experiencia, pods y energía con cifras, kamas y «Clic: Ficha
  del personaje (C)». Clic en el retrato abre la Ficha. En pelea las medallas de PA y PM muestran los
  que quedan y el coste en PM del camino (`mpCost`) en naranja junto a la medalla de PM.
- **Barra (T3).** Una fila de 20 casillas (antes dos de 10): mismas páginas, pestañas, arrastrar y
  soltar, barras móviles (sprint 51, H31), coste en PA (pastilla azul abajo a la derecha), recarga
  (velo oscuro con los turnos), cantidad en objetos y tecla de acceso arriba a la izquierda (1 a 0 en
  las 10 primeras). En pelea la primera casilla es el arma (`fight.controls.weapon`) y la barra deja
  libre la derecha para «Pasar turno» (`right 136`). La rueda abre los 8 primeros hechizos de la
  página con el nombre y el coste en el centro; con ratón se abre con un ajuste de Opciones
  (`display.spellWheel`, apagado por defecto; sin tecla por defecto en `toggleSpellWheel`, porque `W` es de Amigos) y la tecla que elija el jugador; el sprint 55 la lleva a
  móvil y mando.
- **Menú (T4).** Cada botón enseña su nombre al pasar el ratón y su tecla en la esquina inferior
  izquierda. El «+» lleva primero Amigos F, Gremio G, Oficios J, Montura D y Héroes Alt+H con su tecla,
  una línea, y luego las entradas actuales de `PlusMenu` (Logros con su contador, Enciclopedia, Doble
  clase, Kolizeum, Tienda, Apoyar, Comandos). El contador del «+» es el de logros por reclamar. Opciones
  O, Sonido (silencio general, el mismo ajuste que Opciones) y Salir (el diálogo de salida actual)
  van en el grupo de sistema. Botones no disponibles: `aria-disabled` y el aviso del sprint, como hoy.
- **Chat (T5).** Plegado por defecto (`hud.chat.folded`, ajuste por cuenta, `true` al empezar). Plegado:
  los mensajes nuevos salen en `ChatFeed` como texto suelto (colores de canal actuales) y el botón del
  chat de la columna lleva el contador de no leídos. Abierto: `ChatPanel` con pestañas, filtros,
  búsqueda, privados, caritas, agrandar y autocompletar (sprint 51, H33); el registro suelto se oculta.
  Intro abre el chat y pone el foco en la entrada, como hoy.
- **Avisos contextuales (T5).** Al pasar el ratón sobre un jugador, PNJ, grupo de monstruos u objeto
  interactivo: nombre, una línea de detalle (nivel, nº de monstruos) y las acciones del clic y del clic
  derecho («Clic: hablar», «Clic der.: más opciones»). El menú contextual actual (`WorldPopupMenu`)
  sigue en el clic derecho. Las etiquetas «Clic» y «Clic der.» van en claves de i18n (el sprint 55 las
  cambia por «Toca» y «Mantén pulsado»).
- **Mapa (T6).** `MapTitle`: nombre (negrita 15) y coordenadas (12) debajo, más la tecla N. Atajo
  nuevo `toggleMinimap` en `packages/game-core/src/shortcuts/registry.ts` con tecla `N`. Minimapa
  plegado por defecto (`hud.minimap.open`, `false`). En pelea el nombre se oculta (la línea de turnos
  ocupa ese sitio).

## 4. Combate (T7)

| Pieza | Sitio |
|---|---|
| Línea de turnos | centrada arriba (`top 16`): «Ronda N» (o «Colocación») y retratos redondos de 54 (70 el del turno, con brillo naranja), anillo de vida en el color del equipo, nombre debajo y bonus/malus en pastillas |
| Ficha del luchador | al pasar el ratón por un retrato: tarjeta clara a la izquierda de la columna (`right 76, top 76`), con vida, PA, PM, esquivas y resistencias |
| «¡Te toca!» | pastilla naranja bajo la línea de turnos (`top 110`), 1,2 s |
| Pasar turno / Listo | botón redondo de 92 abajo a la derecha (`right 16, bottom 8`) con el tiempo como anillo blanco y una pastilla encima («Tu turno · 23 s», «Colocación · 28 s», «Larva Azul · 18 s»); naranja en mi turno, verde «Listo» en la colocación, gris «Esperando» en el turno ajeno |
| Abandonar y opciones | abajo a la izquierda sobre la barra (`left 12, bottom 86`): pastilla roja «Abandonar» y botones cuadrados de 36 (modo táctico, rejilla, información de los luchadores; en la colocación, Bloquear, Solo grupo, Pedir ayuda y Espectadores) |
| Registro de pelea | `ChatFeed` encima de esa fila (`bottom 136`) |
| Avisos | colocación («Clic: colocarte aquí / Intro: Listo») y objetivo del hechizo (nombre, PV, hechizo, coste, alcance, daño, «Clic: lanzar / Clic der.: cancelar») |

`docs/fight-ui.md` se actualiza con esto. La lógica de `apps/web/src/renderer/fight/` no cambia.

## 5. Ventanas (T8)

Mismo contenido; marco más fino: cabecera más baja (32 en lugar de la actual), borde de 1
`--c-hud-line` en lugar del grueso de madera, sombra suave y cuerpo de pergamino sin textura rugosa.
Solo `packages/ui/src/components/Window` y sus tokens; los paneles no se tocan uno a uno.

## 6. Pruebas

- Atributos estables para los tests: `data-hud="portrait|status|map-title|system|side-menu|spell-bar|chat-feed|context-hint|spell-wheel"`
  y los `data-fight` actuales en las piezas de pelea.
- Cada componente nuevo con su historia en Ladle (`*.stories.tsx`) y su test de vitest.
- `pnpm check` en verde en cada tarea. Las capturas de `test:ui` se regeneran y se revisan todas en la
  T9 (no antes, salvo las de la propia tarea si hace falta para verificarla).
