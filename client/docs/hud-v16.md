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
- Las ventanas (`--z-window`) se abren y se arrastran dentro de una zona segura sin la columna de botones (76 a la derecha) ni la
  barra (86 abajo); ver `fitWindowPosition` y `dragWindowPosition` en `packages/ui/src/components/Window/geometry.ts`.
- Unidades: siempre `calc(N * var(--u))` con N en px lógicos de la maqueta; colores, solo tokens.

## 2. Estilo

- Botones redondos de cristal (sprint 55, usuario 13-nov-2026; maqueta v17): `--crystal-shine` sobre
  `--c-crystal-tint`, `backdrop-filter: var(--crystal-filter)`, borde `--c-crystal-line` de 1, sombra
  `--shadow-crystal` e icono blanco con `--shadow-crystal-icon`; al pasar el ratón, `--c-crystal-tint-hover`;
  pulsado, `--c-crystal-accent`. El botón de turno es cristal teñido (`--c-crystal-accent`, `--c-crystal-ok`,
  `--c-crystal-tint-strong`). El grupo de sistema ya no lleva píldora clara.
- Madera plana translúcida para barras y paneles (`--c-hud-glass`, borde `--c-hud-line`, radio 12 a
  14); casillas en `--c-hud-slot` con borde `--c-hud-slot-line`, radio 10.
- Avisos y fichas en tarjeta clara (`--c-hud-pop`, texto `--c-text`, secundario `--c-text-muted`,
  radio 10, sombra suave) con flecha hacia lo señalado.
- Texto sobre el mundo sin caja: blanco con sombra (`--c-hud-text-shadow`).
- Verdana (`--font-ui`). Sin neón. `backdrop-filter` solo en los botones de cristal; sin él, el
  mismo tinte más opaco (`@supports`).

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

- **Teclas de atajo (sprint 63, T4).** Las teclas de las esquinas (columna, casillas 1 a 0 de la barra
  y `N` del nombre del mapa) ya no se ven siempre: el aviso del botón o de la casilla dice la tecla
  («Tecla I»), y las esquinas solo se pintan mientras se mantiene `Alt` (no es ningún atajo: el
  registro no admite un modificador suelto) o con el ajuste `display.keyLabels` (Opciones, Pantalla,
  apagado por defecto). Nunca en táctil. `useKeyHints` en `packages/ui/src/shortcuts/keyHints.ts`.

- **Retrato (T2).** (12-nov, usuario: el aro es la experiencia, de lila a naranja y a dorado; sin medalla de experiencia ni PV debajo.) Cara `artworks/faces/<gfx>.webp` (como `CharacterPanels.tsx`) dentro de un anillo de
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
- **Chat (T5, hecha).** Plegado por defecto (`display.chatFolded`, ajuste por cuenta, `true` al
  empezar; el contrato decía `hud.chat.folded`, pero los ajustes de pantalla viven en `display`).
  Plegado: los mensajes nuevos salen en `ChatFeed` (`left 12, bottom 86`, 440 de ancho, hasta 6 líneas,
  9 s cada una; no enseña lo que había al montarse ni los canales desmarcados; sin clics; con
  `prefers-reduced-motion` no hay animación y desaparece igual) y el botón del chat de la columna lleva
  el contador de no leídos (solo plegado; al abrir se marcan leídas todas las pestañas). Abierto:
  `ChatPanel` de 400 por 330 sobre `--c-hud-glass`, pestaña activa en `--c-accent`, con todo lo de
  antes (pestañas, filtros, búsqueda, privados, caritas, agrandar, autocompletar e historial); el
  registro suelto se oculta. El botón alterna plegado y abierto. Atajo nuevo `focusChat` (Intro, mundo):
  abre el chat si está plegado y enfoca la entrada (sin efecto con un menú abierto). Un susurro
  (`R`, «Mensaje privado») o un objeto (`Mayús+clic`) con el chat plegado lo despliegan y se entregan
  a la entrada al montarse (`hud/Chat/bus.ts`, `subscribeChatDemand`). En pelea el registro suelto va
  en `bottom 136`. Los colores de canal están pensados para pergamino: sobre el cristal oscuro se
  aclaran un 75 % hacia el blanco (`color-mix`).
- **Avisos contextuales (T5, hecha).** Al pasar el ratón sobre un jugador, PNJ, grupo de monstruos u
  objeto interactivo fuera de pelea: nombre, una línea de detalle (clase y nivel, nº de monstruos) y las
  acciones del clic y del clic derecho. Ajuste `display.contextHints` (`true`; Opciones, Pantalla).
  Las etiquetas «Clic» (`hud.hint.click`, la misma del retrato) y «Clic der.» van en claves de i18n (el
  sprint 55 las cambia por «Toca» y «Mantén pulsado»). Decisiones:
  - El mundo ya pintaba al pasar el ratón el nombre del actor (`ActorLabel`, paridad con el Flash: para
    los grupos, la lista con niveles). Para no duplicarlo, con el ajuste activo el aviso **sustituye** a
    esa etiqueta fuera de pelea (`setActorOptions({ hoverLabel: false })`, `showAllNames` sigue mandando)
    y conserva su contenido: jugador con su gremio, PNJ, grupo con su lista de monstruos, nivel total y
    bonus; el resto de actores con etiqueta (comerciantes, recaudadores, monturas) salen sin acciones.
    En pelea el aviso no sale y la etiqueta vuelve. Se pierde el color por alineación del texto.
  - Acciones reales, no las supuestas: el clic izquierdo en un jugador no hace nada (`WorldInput.onActor`),
    así que el jugador solo lleva «Clic der.: Intercambiar, desafiar, mensaje privado...» (`WorldPopupMenu`
    de actor, sin cambios); el PNJ, «Clic: Hablar» (abre su menú, el doble clic habla) y «Clic der.:
    Más opciones»; el grupo de monstruos, «Clic: Atacar»; el objeto, «Clic: Usar» (menú de habilidades)
    y «Clic der.: Acción rápida» (la primera habilidad).
  - Posición: sobre la cabeza del actor (`WorldView.actorHeadToScreen`, la misma cuenta que los
    bocadillos), medida cada 100 ms mientras está señalado; sobre el puntero en un objeto (evento nuevo
    `objectHover`, que sigue la regla «el actor gana al objeto»). Un clic o un menú abierto lo retiran.
    Vive en `apps/web/src/renderer/world/ContextHintLayer.tsx`.
- **Mapa (T6, hecha).** `MapTitle` (sustituye a `MapInfo`, borrado): nombre de la zona con la subárea
  entre paréntesis (negrita 15) y coordenadas (12) debajo, más la tecla del atajo (`N`, la que tenga
  `toggleMinimap`); `display.showCoords` lo oculta. Un clic en el nombre alterna el minimapa. Atajo
  nuevo `toggleMinimap` (`N`). Minimapa plegado por defecto (`display.minimapOpen`, `false`; el contrato
  decía `hud.minimap.open`), `top 58`, centrado, 200 por 150 en `--c-hud-glass`. En pelea el nombre se
  oculta (la línea de turnos ocupa ese sitio) y el minimapa no se pinta; la T6 dejaba solo la pastilla «En
  combate» (la que tenía `MapInfo`) y la T7 la quita: la línea de turnos ya dice que estás en pelea. Autopilot (con «Cancelar» en pastilla naranja), «Peleas del mapa» (con el
  contador rojo) y Fouiller (solo en Frigost) son chips de la `StatusColumn` (`left 18, top 150`, hueco
  6; `--c-hud-glass`, borde `--c-hud-line`, radio 16, texto `--c-parch-50`), sin cambiar su
  comportamiento (`autopilotCancel`, abrir la lista de peleas, `.fouiller`).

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

`docs/fight-ui.md` se actualiza con esto (§13, T7 hecha). La lógica de `apps/web/src/renderer/fight/` no cambia.
Decisiones de la T7: «Ronda N» se cuenta en la app (el protocolo no la manda; «Combate» si no se vio el
primer turno); los retos y los efectos del jugado van como chips arriba de la `StatusColumn`; la ficha del
luchador sale siempre fija en `right 76, top 76`; el aviso de la colocación enseña la tecla de `passTurn`
(F1) y no Intro, que es del chat; el daño del aviso de hechizo son los efectos del grado del lang.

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
