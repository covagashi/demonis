# Sprint 65: interfaz Cupertino sobre el HUD de la dirección B

**Estado:** HECHO (cerrado el 28-nov-2026; T0 aprobada, tokens Cupertino, Lucide, componentes base, pantallas previas, HUD B en PC/tableta/móvil sin barra inferior fuera de combate, combate en dos islas, `Window` Cupertino, hojas móviles, `pnpm check`, `pnpm build:web`, 121 historias de Ladle y 179 pruebas visuales/móviles de Playwright en verde; quedan en deuda de entorno real la pasada de `perf.mjs`/`first-load.mjs` con Docker y la prueba manual en Safari/macOS y móvil físico). Fase W13. **Depende de:** sprint 64 (`HECHO`,
25-nov-2026: paleta oscura de cristal, pantallas previas, `Window` y componentes base ya modernos).
**Ejecutor:** FABLE (modelo `fable`) para la maqueta de la T0 y las revisiones de criterio visual, por
decisión del usuario del 14-nov-2026 de llevar los temas de diseño a un agente con ese modelo, y se anota
en el informe; OPUS para los contratos que se propagan (tokens y materiales de la T1, HUD B de la T3,
combate de la T5); SONNET para las pantallas, ventanas, chat, diálogos y móvil siguiendo esos contratos
(T2, T4, T6 a T9); HAIKU para medir, regenerar capturas y el cierre (T10 y T11).

## Por qué

El sprint 64 dejó toda la interfaz en un cristal oscuro coherente, pero con dos deudas que el usuario
señaló el 27-nov-2026 al ver la partida entera:

1. **El HUD sigue tapando el mundo.** La columna vertical de botones a la derecha, la barra de 20
   casillas siempre visible abajo y el chat en caja ocupan tres bordes del lienzo aunque no haga falta
   nada de eso para pasear por Astrub. Las maquetas `hud65` (direcciones A y B) probaron dos formas de
   dejar el centro y el borde inferior libres fuera de combate; el usuario eligió la **B**.
2. **El envoltorio sigue siendo «cristal genérico».** Falta un lenguaje visual con reglas: materiales
   con jerarquía, radios, tipografía con pesos y tracking, controles reconocibles (segmentado,
   interruptor, lista agrupada, hoja modal), sombras y movimiento. El usuario pide que sea «más
   Cupertino»: el lenguaje de iOS y macOS (Human Interface Guidelines de Apple) aplicado a Pippop, en
   todas las pantallas y no solo en el HUD.

Este sprint cierra las dos: implanta el HUD B y define e implanta el estilo Cupertino en todo el
cliente, con una maqueta previa que el usuario aprueba antes de tocar código (como en los sprints 54 y
55). El comportamiento del juego no cambia: paridad funcional con el Flash (`docs/parity/review.md`) y
contratos de red, ARIA y atajos intactos.

## Decisiones del usuario (27-nov-2026, todas firmes)

Maqueta aprobada: `hud65.src.html` (copia en `~/pippop-maquetas/hud65/`, artifact
`https://claude.ai/artifact/StsqNnT9p8yYouHQvVhiWK`, versión 3), dirección **B · Raíl superior**, con
las capturas `hud65-B-calm.png`, `hud65-B-typing.png`, `hud65-B-window.png` y `hud65-B-fight.png`.

1. **HUD del mundo según la dirección B.**
   - Retrato pequeño de 72 arriba a la izquierda con el aro de experiencia (lila, naranja, dorado;
     dorado fijo en Prestigio, como firmó el 12-nov), el nivel en pastilla sobre el borde y el compañero
     como medalla; a su derecha el nombre con clase y % de experiencia, la vida en barra fina de 8 con
     la cifra «1 049 / 1 071», y PA y PM en pastillas (azul y verde). Los chips de estado (bonificaciones,
     Peleas del mapa, Autopilot, Fouiller, retos en pelea) debajo, en columna.
   - Raíl superior derecho de 44 de alto con el menú (7 botones: «+», Inventario, Hechizos, Ficha,
     Mapa del mundo, Misiones y Chat, con sus contadores) y el sistema (Opciones, Sonido, Salir), en una
     sola fila; el «+» despliega su menú **hacia abajo** desde el raíl. Desaparece la columna vertical.
   - **Borde inferior libre fuera de combate:** no hay barra de hechizos. Solo un botón redondo de
     objetos de 36 en la esquina inferior derecha (`Alt+O`) que despliega hacia su izquierda una isla
     de 10 casillas de objetos rápidos y se pliega sola al usar un objeto, al pulsar fuera o a los 6 s.
     Las teclas 1 a 0 siguen lanzando los accesos de la página actual aunque la barra no se vea.
   - **En combate**, la barra partida en dos islas de 10 casillas de 40 (50 de alto) con hueco central
     para poder pulsar la última fila del mapa; PA y PM grandes junto al retrato con el coste del camino
     («3 PM −2»); botón redondo de pasar turno de 92 con el anillo de tiempo; la línea de turnos arriba,
     desplazada un poco a la izquierda para no chocar con el raíl y sin tapar el centro; Abandonar y
     los botones de pelea sobre la isla izquierda; el registro de pelea como texto suelto.
   - **El chat siempre en modo tranquilo:** texto con sombra sobre el mundo, sin caja ni panel. Al
     escribir solo aparece una línea de entrada fina abajo a la izquierda y los canales como texto
     pequeño encima de ella (el activo en negrita con su contador); filtros, búsqueda, agrandar, hora,
     caritas y vaciar van en un menú pequeño junto a la entrada.
2. **El rediseño cubre todas las pantallas:** pantallas previas (Conexión, Registro, Apodo, Elige
   servidor, Tus personajes, Crea tu personaje, Carga, cola), ventanas del mundo (Inventario, Ficha,
   Hechizos, Oficios, Misiones, Logros, Mapa del mundo, Amigos, Gremio, Mercadillo, Tienda, Banco,
   Intercambio, Taller, Monturas, Casas, Zaap, Opciones, Héroes, Liga, Prestigio, Donaciones), diálogos
   de PNJ, menús contextuales, avisos, combate (colocación, turnos, fin de combate) y móvil (hojas
   táctiles del sprint 55).
3. **Estilo «más Cupertino»**, definido en la sección siguiente. Con dos límites: las licencias (SF Pro
   y SF Symbols no se redistribuyen) y que **Pippop sigue siendo un videojuego**: el usuario rechazó en
   octubre la estética de landing page o «web», así que el envoltorio Cupertino viste el arte de Dofus,
   no lo sustituye.

## Qué significa Cupertino aquí

Lo que se toma de las Human Interface Guidelines y cómo se traduce a Pippop. Cada punto tiene un token
o un componente en la tabla de más abajo; nada de esto se escribe suelto en un módulo CSS.

| Principio HIG | En Pippop |
|---|---|
| **Materiales** translúcidos con desenfoque y saturación (vibrancy), en capas | Tres materiales (`thin`, `regular`, `thick`) y uno opaco (`chrome`), cada uno con tinte, desenfoque y su equivalente sólido. El HUD usa `thin` (deja ver el mapa), las ventanas `regular`, las hojas modales y los diálogos `thick`, el raíl y las barras de pantallas previas `chrome`. Lo que hay debajo (el mapa, la ilustración de la clase) tiñe el material: por eso el juego se sigue viendo |
| **Jerarquía de texto por opacidad**, no por color | Cuatro niveles de etiqueta (`primary`, `secondary`, `tertiary`, `quaternary`) como opacidades del blanco; los grises fijos actuales (`--c-text-muted`, `--c-glass-muted`) pasan a alias de esos niveles |
| **Radios continuos grandes** | Escala de 6 a 28 con el radio proporcional al tamaño de la pieza (botón 8, control 10, tarjeta 12, popover 16, ventana 20, hoja 28). Donde el navegador lo admite, `corner-shape: superellipse(1.4)` detrás de `@supports` para la curva continua; sin soporte, el radio normal |
| **Tipografía del sistema** con jerarquía: títulos grandes, semibold, tracking ajustado | Pila `system-ui` (SF en Apple, Segoe UI en Windows, Cantarell, Noto Sans o DejaVu Sans en Linux); escala de 11 a 34 con los papeles de la HIG (caption, footnote, subhead, body, headline, title 3, title 1, large title); pesos 400, 500, 600 y 700; tracking negativo en títulos y positivo en versalitas; cifras tabulares en contadores y relojes |
| **Controles reconocibles** | Control segmentado en lugar de `Tabs` en ventanas y filtros; interruptor tipo iOS en lugar de `Checkbox` en Opciones y en el menú del chat (la casilla se queda solo en listas de selección múltiple); listas agrupadas con inserción (grupo con radio 12, filas de 44 y separador de 0,5 que no llega al borde izquierdo); campos con relleno terciario y sin borde salvo foco; botones «filled» (tinte), «tinted» (tinte al 18 %) y «plain» (solo texto) |
| **Ventanas** con barra de título integrada y botón de cierre discreto | `Window` con cabecera de 40 del mismo material que el cuerpo, título centrado en semibold, cierre como círculo gris de 22 a la izquierda (como macOS) con el aspa visible al pasar el ratón; sin línea dura entre cabecera y cuerpo, solo un separador de 0,5 |
| **Hojas modales** que suben desde abajo en móvil | `.sheet` del sprint 55 con radio superior 28, asa de arrastre, material `thick` y muelle de 420 ms; en tableta y PC los diálogos son tarjetas centradas de `thick` con escala de 0,96 a 1 |
| **Sombras suaves y difusas** | Cuatro niveles (`1` a `4`) de sombra negra muy difusa más un filo superior claro de 0,5; nunca sombras duras ni brillos de neón |
| **Separadores de 0,5 px** | Token `--bw-hair` (`0.5 * --u` con mínimo de 1 px de dispositivo) para separadores y bordes de material |
| **Acento como tinte** | `--c-tint` es el naranja de Pippop (`--c-accent`): selección, interruptores encendidos, botones principales, foco, enlaces. Nada más lleva color de marca. Azul PA, verde PM, rojo vida y lila experiencia se conservan como colores de dato |
| **Movimiento de muelle corto** | Curvas `linear()` de muelle (`--ease-spring`) de 240 a 420 ms para desplegar, abrir y cerrar; desvanecidos de 120 a 200 ms. `prefers-reduced-motion` ya anula todo en `base.css` y se respeta |
| **Iconografía de trazo uniforme** | Sin SF Symbols: `lucide-react` (licencia ISC, versión fijada, trazo 1,75 sobre rejilla de 24, `aria-hidden`) detrás de la API actual de `HudIcon` (`packages/ui/src/hud/RoundButton`), que pasa a `packages/ui/src/icons/`. Los iconos de hechizos, objetos, oficios y clases siguen siendo los assets de Dofus |

**Cómo se mantiene el carácter de juego.** El envoltorio es Cupertino; el contenido es Dofus:

- El mundo ocupa el lienzo entero y los materiales lo dejan ver (`thin` en el HUD); nunca hay un fondo
  plano de «página» detrás del juego. Las pantallas previas conservan el escaparate de arte, las
  ilustraciones de clase y los pedestales con el sprite del personaje; lo Cupertino es la tarjeta de
  conexión, los campos y los botones, no el fondo.
- Caras, artworks, iconos de hechizo y de objeto, sprites de monturas y monstruos, mapas del mundo y
  efectos del combate son los assets originales (`assets-out`), sin recolorear ni «aplanar».
- Prohibido lo que el usuario rechazó el 17-oct-2026: secciones de landing (hero, rejilla de
  características, texto de marketing), paneles con borde turquesa, neón, degradados de colores vivos y
  tipografía decorativa. Prohibido también lo que la HIG desaconseja: iconos de colores mezclados en
  un mismo grupo, sombras duras, bordes gruesos.
- El tono de los textos no cambia (`packages/ui/src/i18n/es.json`); las claves se conservan y solo se
  añaden las de las piezas nuevas (`hud.quickItems.*`, `chat.menu.*`, `hud.rail.*`).

**Licencias.** No se descarga ni se incrusta SF Pro, SF Compact, SF Mono ni SF Symbols; no se copia
ningún glifo de Apple a SVG. La pila `system-ui` usa la fuente que cada sistema tenga instalada y nada
viaja con el cliente (la CSP sigue en `'self'` sin `font-src` externo). Si la T0 concluye que Windows y
Linux necesitan una alternativa empaquetada, será Inter (SIL OFL 1.1) servida desde `assets-out`
(pregunta abierta 1). Los iconos salen de Lucide (ISC) con su aviso de licencia en `docs/versions.md`.

### Tokens nuevos propuestos (`packages/ui/src/tokens.css`)

La T1 los crea con estos nombres y valores de partida; la maqueta de la T0 puede ajustar los valores,
no los nombres. Los tokens del sprint 64 (`--c-mod-*`, `--c-crystal-*`, `--c-hud-*`) no se borran en
este sprint: pasan a alias de los nuevos para que los 149 módulos sigan compilando y se retiran en el
cierre si ya nadie los usa (`knip` no mira CSS; lo comprueba un `grep` en la T11).

| Grupo | Token | Valor de partida | Uso |
|---|---|---|---|
| Materiales | `--mat-thin` | `rgba(18, 21, 29, 0.46)` | HUD sobre el mundo: raíl, chips, islas, entrada del chat |
| | `--mat-regular` | `rgba(18, 21, 29, 0.72)` | Ventanas, popovers, menú «+», ficha del luchador |
| | `--mat-thick` | `rgba(16, 19, 26, 0.88)` | Hojas modales, diálogos, menú contextual, avisos |
| | `--mat-chrome` | `#151821` | Raíles opacos de pantallas previas, cabecera de hoja con teclado abierto |
| | `--mat-thin-solid`, `--mat-regular-solid`, `--mat-thick-solid` | `#1c2029`, `#171a23`, `#13161e` | Equivalentes sin desenfoque (`@supports` y `data-quality="low"`) |
| | `--mat-blur-thin`, `--mat-blur-regular`, `--mat-blur-thick` | `blur(10) saturate(1.6)`, `blur(20) saturate(1.8)`, `blur(30) saturate(1.8)` (en `--u`) | `backdrop-filter` de cada material; `none` en el modo bajo |
| | `--mat-shine` | `linear-gradient(180deg, rgba(255,255,255,0.08), transparent 40%)` | Reflejo superior de cualquier material |
| Etiquetas | `--c-label-primary` | `rgba(255, 255, 255, 0.96)` | Texto principal (`--c-text` y `--c-heading` pasan a alias) |
| | `--c-label-secondary` | `rgba(255, 255, 255, 0.62)` | Subtítulos, unidades (`--c-text-muted` pasa a alias) |
| | `--c-label-tertiary` | `rgba(255, 255, 255, 0.34)` | Placeholders, teclas, texto deshabilitado |
| | `--c-label-quaternary` | `rgba(255, 255, 255, 0.18)` | Separadores de texto, marcas de agua |
| Rellenos | `--c-fill-primary` a `--c-fill-quaternary` | blanco al 0,20, 0,16, 0,12 y 0,08 | Pistas de control, campos, botón «plain» al pasar el ratón, fila seleccionada sin tinte |
| | `--c-separator` | `rgba(255, 255, 255, 0.15)` | Separadores de 0,5 |
| | `--c-separator-opaque` | `#2c3140` | Separador sobre material opaco |
| Tinte | `--c-tint` | `var(--c-accent)` | Todo lo interactivo seleccionado o principal |
| | `--c-tint-fill` | `rgba(244, 109, 37, 0.18)` | Botón «tinted», fila seleccionada, pestaña activa del segmentado cuando se tiñe |
| | `--c-on-tint` | `#ffffff` | Texto sobre tinte |
| Bordes | `--bw-hair` | `max(0.5 * var(--u), 0.5px)` | Separadores y bordes de material (el `0.5px` literal solo vive en `tokens.css`) |
| Radios | `--radius-xs` | 6 | Teclas, contadores, chips pequeños |
| | `--radius-s` | 8 | Botones, casillas de 40 |
| | `--radius-m` | 12 | Controles, tarjetas, grupos de lista |
| | `--radius-l` | 16 | Popovers, menú «+», avisos |
| | `--radius-xl` | 20 | Ventanas |
| | `--radius-sheet` | 28 | Hojas modales (solo esquinas superiores en móvil) |
| | `--corner-continuous` | `superellipse(1.4)` | `corner-shape` detrás de `@supports (corner-shape: superellipse(1))` |
| Tipografía | `--font-ui` | `-apple-system, BlinkMacSystemFont, system-ui, "Segoe UI", Roboto, "Noto Sans", Cantarell, "DejaVu Sans", sans-serif` | Única pila; sin fuentes remotas |
| | `--fs-caption2`, `--fs-caption`, `--fs-footnote`, `--fs-subhead`, `--fs-body`, `--fs-headline`, `--fs-title3`, `--fs-title1`, `--fs-large` | 11, 12, 13, 15, 14, 16, 20, 28, 34 | Papeles de la HIG; `--fs-xs` a `--fs-xxl` pasan a alias (`body` se queda en 14 porque el lienzo es de 1280×800, no un iPhone) |
| | `--fw-regular`, `--fw-medium`, `--fw-semibold`, `--fw-bold` | 400, 500, 600, 700 | `--fw-bold` actual (650) pasa a `--fw-semibold` donde era título |
| | `--ls-title`, `--ls-caps` | `-0.02em`, `0.06em` | Tracking de títulos y de versalitas |
| | `--fv-tabular` | `tabular-nums` | `font-variant-numeric` en relojes, PA, PM, kamas, contadores |
| Sombras | `--shadow-1` | `0 1 2 rgba(0,0,0,0.30)` | Chips, pastillas |
| | `--shadow-2` | `0 4 12 rgba(0,0,0,0.36)` | Botones redondos, islas |
| | `--shadow-3` | `0 12 32 rgba(0,0,0,0.44)` | Popovers, menú «+», ventanas |
| | `--shadow-4` | `0 24 64 rgba(0,0,0,0.56)` | Hojas y diálogos |
| | `--edge-light` | `inset 0 var(--bw-hair) 0 rgba(255,255,255,0.14)` | Filo superior que se suma a cualquier sombra |
| Movimiento | `--ease-spring` | `linear(0, 0.006, 0.025 2.8%, 0.101 6.1%, 0.539 18.9%, 0.721 25.3%, 0.849 31.5%, 0.937 38.1%, 0.968 41.8%, 0.991 45.7%, 1.006 50.1%, 1.015 55%, 1.017 63.9%, 1.001)` | Desplegar, abrir y cerrar |
| | `--ease-out` | `cubic-bezier(0.2, 0.8, 0.2, 1)` | Desvanecidos y desplazamientos cortos |
| | `--t-spring`, `--t-sheet` | 320 ms, 420 ms | Muelles del HUD y de las hojas (`--t-fast` y `--t-med` siguen) |
| Controles | `--h-row` | 44 | Fila de lista agrupada y de menú |
| | `--h-seg`, `--seg-inset` | 32, 2 | Control segmentado y margen de su pieza móvil |
| | `--switch-w`, `--switch-h`, `--switch-knob` | 44, 26, 22 | Interruptor (51×31 de iOS a escala del lienzo) |
| | `--rail-h`, `--rail-btn` | 44, 36 | Raíl superior y sus botones |
| | `--portrait-s` | 72 | Retrato del HUD |
| | `--island-slot`, `--island-h` | 40, 50 | Casillas e islas de combate y de objetos |

## Reglas

1. **Paridad funcional y contratos intactos.** Se mantienen roles ARIA, etiquetas, `data-testid`,
   `data-state`, `data-hud`, `data-fight`, atajos y flujos de red. Ningún test funcional cambia lo que
   espera salvo los que dependen de la disposición del HUD, listados en la sección siguiente, y solo
   en lo que la disposición obliga.
2. **Disciplina de tokens.** `packages/ui/scripts/check-tokens.ts` sigue en verde: ningún color ni
   `px`/`rem` literal en los `*.module.css`; todo en `tokens.css` y `base.css`. Las sombras, los
   desenfoques, los radios y las curvas de movimiento también son tokens.
3. **Rendimiento.** `backdrop-filter` apagado con `data-quality="low"` o sin soporte (`@supports`),
   con las superficies sólidas `--mat-*-solid`. Como mucho **una** capa con `backdrop-filter` por
   zona de pantalla (una ventana no apila material sobre material: sus grupos de lista usan rellenos
   `--c-fill-*`, sin desenfoque propio). Objetivo de 30 a 60 fps en equipos modestos (sprints 56 a 61)
   sin regresión: se mide en la T10 con `apps/web/scripts/perf.mjs --quality low` y con
   `first-load.mjs --gpu hardware`, con la máquina tranquila.
4. **Capturas por tarea.** Cada tarea regenera y revisa (abriendo los PNG) las capturas que toca
   antes de cerrarse; nada se deja para el final (lección del sprint 54). Las capturas de `test:ui`
   son por plataforma y las genera Chromium; la T10 pasa Firefox y WebKit.
5. **Navegadores y dispositivos.** Chromium, Firefox y Safari recientes; PC primero (1280×800) y
   móvil y tableta en horizontal con las emulaciones del sprint 55. Nada que exista solo en un
   navegador sin alternativa: `corner-shape`, `linear()` y `color-mix` van detrás de `@supports` o
   con valor de reserva.
6. **Maqueta primero.** Hasta que el usuario apruebe la T0, las tareas T1 a T11 están bloqueadas. La
   maqueta aprobada manda sobre este documento; lo que cambie se anota en `docs/decisions.md`.
7. **Un escritor por árbol.** T2, T6, T7, T8 y T9 pueden ir en paralelo en worktrees distintos una vez
   cerrada la T1; T3, T4 y T5 son secuenciales (comparten `FloatingHud`, `ActiveHud.tsx` y
   `GameLayout`). Antes de unir una rama se revisa su diff por si toca `assets-out` o enlaces
   (lección del 29-oct).

## Tests que dependen de la disposición del HUD

Solo estos pueden cambiar lo que esperan, y solo por la disposición nueva:

| Test | Qué cambia |
|---|---|
| `apps/web/e2e/sprint63-bar-clicks.spec.ts` | Fuera de combate ya no hay barra: los dos casos pasan a comprobar que la última fila y el sol inferior reciben el clic con el botón de objetos plegado **y** con la isla desplegada (salvo sobre sus casillas) |
| `apps/web/e2e/visual/hud.spec.ts` | «hud: empty quick bar» pasa a «hud: quick items folded» y «hud: quick items unfolded»; las otras tres solo cambian de captura |
| `apps/web/e2e/visual/sprint51-hud.spec.ts` | «banner, movable bar and chat»: la barra móvil (`toggleMovableBar`, H31) sigue existiendo, pero la captura cambia por el HUD B |
| `apps/web/e2e/visual/sprint23-chat.spec.ts` | Las tres pruebas localizan pestañas (`role="tab"`) en el panel; pasan a localizarlas en la fila de canales sobre la entrada (misma `role`, mismos nombres) |
| `apps/web/e2e/visual/fightHud.spec.ts` y `visual/sprint50-fight.spec.ts` | Solo capturas (islas, raíl y línea de turnos desplazada) |
| `apps/web/e2e/visual/sprint27-plus-menu.spec.ts` | El menú «+» cuelga del raíl: cambia la posición esperada y la captura |
| `apps/web/e2e/sprint63-portrait.spec.ts` | Retrato de 72: cambian las capturas, no las comprobaciones de la cara |
| `apps/web/e2e/sprint55-windows.spec.ts` | «'Elegir casilla' and tap a quick bar slot»: «Elegir casilla» despliega la isla de objetos o, en hechizos, las islas de combate en modo edición; el flujo de dos toques no cambia |
| `apps/web/e2e/sprint55-mobile.spec.ts` | Según la pregunta abierta 2: si el móvil conserva su disposición del 55 solo cambian capturas |
| `packages/ui/test/Window.test.tsx` y `windowSheet.test.tsx` | Zona segura de `geometry.ts`: ya no hay columna de 76 a la derecha ni barra de 86 abajo fuera de combate; queda el raíl de 56 arriba a la derecha (ancho del raíl) y, en pelea, 86 abajo |
| `packages/ui/test/hud/SideMenu.test.tsx`, `FloatingHud.test.tsx`, `Portrait.test.tsx`, `KeyHints.test.tsx`, `PlusMenu.test.tsx` | `SideMenu` pasa a ser el grupo de menú del raíl (mismo `data-hud="side-menu"`, mismos botones y teclas); cambian las medidas y el orden de lectura, no los nombres accesibles |
| `packages/ui/test/hud/QuickBar.test.tsx`, `Sprint54QuickBar.test.tsx`, `fight/QuickBarFight.test.tsx`, `fight/TurnControls.test.tsx` | `QuickBar` gana la variante de dos islas y la de isla de objetos; las pruebas de arrastrar, páginas y arma siguen; se añaden las del plegado |
| `packages/ui/test/hud/ChatPanel.test.tsx`, `ChatTabs.test.tsx`, `ChatFilters.test.tsx`, `ChatInput.test.tsx` | El panel se sustituye por la línea de entrada con canales y menú; los nombres accesibles de pestañas, filtros, búsqueda, agrandar y caritas se conservan |

Cualquier otro test que falle es una regresión y se arregla en el código, no en el test.

## Tareas

### T0. Maqueta v18: Cupertino sobre la dirección B (FABLE)

Antes de tocar el cliente. En el mismo artifact de la `hud65` (pestaña nueva «v18 Cupertino») y con
copia en `~/pippop-maquetas/hud65/`, tres pantallas con los datos de ejemplo de la v16b y el render
real del mapa 7411:

1. **Una pantalla previa:** Conexión (con la variante «En la cola» y el estado de error en línea).
2. **El HUD B del mundo:** estados tranquilo, escribiendo, con la isla de objetos y una ventana
   abierta, y combate en mi turno; es la `hud65-B` con los materiales, radios, tipografía, sombras y
   controles de la tabla de tokens.
3. **Una ventana:** Hechizos, con control segmentado (Clase, Comunes, Puntos), lista agrupada y botones
   «filled» y «tinted»; y la misma ventana como hoja de móvil a 844×390 con el asa y el radio de 28.

Además: una lámina de componentes (botones en sus tres estilos, segmentado, interruptor, campo, lista
agrupada, menú contextual, aviso, diálogo) y una lámina de tipografía con los papeles de la HIG sobre
material. Todo sin SF Pro ni SF Symbols: la pila del sistema de la máquina y los iconos de Lucide.

- **Lectura:** `hud65.src.html` (dirección B); `docs/hud-v16.md` §2 y §3 (qué dato va en cada
  pieza); `docs/maquetas/README.md` (formato de capturas a 1248×780 y decisiones globales);
  `packages/ui/src/tokens.css`; las capturas `hud65-B-*.png` y `docs/maquetas/capturas/54-*.webp`.
- **Entregables:** `docs/maquetas/fuente/hud-v18.html` (y `.src.html` si usa plantilla), capturas
  `docs/maquetas/capturas/65-conexion.webp`, `65-mundo.webp`, `65-mundo-escribiendo.webp`,
  `65-mundo-objetos-ventana.webp`, `65-combate.webp`, `65-hechizos.webp`, `65-hechizos-movil.webp`,
  `65-componentes.webp` y `65-tipografia.webp`; la tabla «antes y después» del HUD v16b al B (cada
  dato y acción con su sitio nuevo: pods, energía y kamas en la ficha rápida del retrato; minimapa y
  nombre del mapa centrados arriba; las dos páginas y la pestaña Hechizos/Objetos; los 11 botones del
  menú y los 3 del sistema; pestañas, filtros, búsqueda, privados, caritas y agrandar del chat;
  bonificaciones; Autopilot; Peleas del mapa; Fouiller; compañero; barra móvil; rueda de hechizos); y
  la fila de `docs/decisions.md` con la aprobación del usuario y los valores de token que la maqueta
  ajuste.
- **Checks:** aprobación explícita del usuario de las tres pantallas (el artifact se le enseña con
  AskUserQuestion, una pregunta por pantalla); la tabla «antes y después» sin ninguna pieza perdida;
  `uv run` del script de capturas sin diferencias con el artifact publicado.
- **Capturas a regenerar:** ninguna del cliente (no se toca código).

### T1. Tokens, materiales e iconos (OPUS para los tokens y el contrato; SONNET para los componentes)

Crea los tokens de la tabla, convierte los del sprint 64 en alias, cambia `base.css` (foco con anillo
de tinte de 2 y desplazamiento 2 ya existe; añade `font-variant-numeric` en `[data-numeric]`, el
`corner-shape` tras `@supports` y los bloques de `@supports not (backdrop-filter)` y
`data-quality="low"` para `--mat-*`), añade `lucide-react` (versión exacta) y mueve `HudIcon` a
`packages/ui/src/icons/` con la misma API (`name`) y un mapa de nombres a iconos de Lucide. Después,
los componentes base con el lenguaje nuevo:

- `Button` (`variant="filled" | "tinted" | "plain"`, además de `danger`; `primary` y `secondary`
  actuales pasan a alias de `filled` y `tinted` para no tocar llamadas).
- `SegmentedControl` (nuevo, `role="tablist"` con la misma API de `Tabs`; `Tabs` pasa a envolverlo
  con `data-testid` y nombres intactos, así que ningún panel cambia su código).
- `Switch` (nuevo, `role="switch"`; `Checkbox` lo usa cuando recibe `appearance="switch"`, que ponen
  Opciones y el menú del chat; en listas de selección múltiple sigue la casilla).
- `GroupedList` (nuevo: envuelve `List` con `inset`, cabecera de grupo en versalitas secundarias y
  separadores que no llegan al borde).
- `TextField`, `NumberInput`, `Select` (relleno terciario, sin borde salvo foco, altura 32 o 44 en
  táctil), `Slider` (pista de 4 con tinte y pomo blanco de 22 con `--shadow-1`), `Collapsible`
  (chevron de Lucide con giro de muelle), `ItemSlot` y `Gauge` (radios y rellenos nuevos; los iconos
  de objeto se quedan como están), `Tooltip` (`thick`, radio 12, flecha de 0,5 de borde), `ContextMenu`
  y `Dialog` (`thick`, radio 16 y 20, filas de 44 con icono de Lucide opcional, muelle de 320 ms).

- **Lectura:** esta sección de tokens y la maqueta v18 aprobada; `packages/ui/src/tokens.css` y
  `base.css`; `docs/design-system.md` (§Reglas, §Tokens, §Cómo añadir un token);
  `packages/ui/src/components/Tabs/`, `Checkbox/` y `Button/` (API que se conserva);
  `packages/ui/scripts/check-tokens.ts`.
- **Entregables:** `tokens.css`, `base.css`, `packages/ui/src/icons/` (con `index.ts` y el mapa),
  los componentes nuevos con su `*.stories.tsx` y test en `packages/ui/test/components/`, los
  componentes retocados, `docs/design-system.md` reescrito (reglas de materiales: una capa con
  desenfoque por zona; tabla de tokens; papeles tipográficos; qué control va en cada caso), y la
  entrada de Lucide en `docs/versions.md`.
- **Checks:** `pnpm check` (incluye `check-tokens`, `knip` con la dependencia nueva usada y
  `dependency-cruiser`); `pnpm --filter @dc/ui test` con `components/SegmentedControl.test.tsx`,
  `components/Switch.test.tsx`, `components/GroupedList.test.tsx` y los tests de `Tabs`, `Checkbox`
  y `Button` sin cambios de expectativa; `pnpm exec playwright test -c packages/ui/visual` para el
  catálogo de Ladle.
- **Capturas a regenerar:** `packages/ui/visual/__screenshots__/componentes--*` (todas las de los
  componentes base) y las historias nuevas; se abren y se revisan una a una contra la lámina
  `65-componentes.webp`.

### T2. Pantallas previas (SONNET)

Conexión (con Registro, Apodo, la cola y el error en línea), Elige servidor, Tus personajes, Crea tu
personaje, Carga. `PreGameFrame` con la tarjeta en material `regular` sobre el escaparate de arte,
título en `title1` semibold con tracking, campos y botones de la T1, indicadores del carrusel como
puntos de 6 con el activo alargado (como el page control de iOS), filtros de servidor y de clase como
control segmentado, tarjetas de personaje en lista agrupada horizontal con el pedestal y el sprite
real, botón principal «filled» de 44 abajo a la derecha, pie legal en `footnote` terciaria. La
pantalla de carga conserva la ilustración y pone la barra de 4 con tinte y el consejo en `subhead`.

- **Lectura:** maqueta v18 (Conexión) y `65-componentes.webp`; `apps/web/src/renderer/screens/`
  (`PreGameFrame.tsx`, `LoginScreen.tsx`, `CharacterSelectScreen.tsx`, `CharacterCreateScreen.tsx`);
  `apps/web/e2e/visual/preGame.spec.ts` y `sprint63-servers.spec.ts` (qué se captura);
  `docs/design-system.md` (tras la T1); `packages/ui/src/icons/index.ts`.
- **Entregables:** los `*.module.css` y `*.tsx` de `screens/` retocados (sin cambiar `data-testid`,
  roles ni el flujo de `PhaseRouter`), `legal.css` y los avisos de actualización, donaciones, liga y
  render por software con los tokens nuevos.
- **Checks:** `pnpm check`; `pnpm test:ui -- preGame sprint63-servers sprint43-web sprint53-pregame sprint53-ui`
  (Playwright filtra por nombre de fichero) en verde con capturas nuevas;
  `apps/web/e2e/sprint43-register-live.spec.ts` (registro real contra el Docker) sin cambios de
  expectativa.
- **Capturas a regenerar:** `preGame.spec.ts-snapshots`, `sprint63-servers.spec.ts-snapshots`,
  `sprint43-web.spec.ts-snapshots`, `sprint53-pregame.spec.ts-snapshots` y las de creación de
  `sprint53-ui.spec.ts-snapshots`; cada una abierta y comparada con `65-conexion.webp`.

### T3. HUD B del mundo: retrato, raíl superior y objetos a demanda (OPUS)

El contrato del HUD pasa de la v16b a la v18 y se escribe en `docs/hud-v18.md` (sustituye a
`hud-v16.md`, que se conserva como historia). Piezas, en coordenadas lógicas de 1280×800:

| Pieza | Componente | Sitio | Notas |
|---|---|---|---|
| Retrato | `hud/Portrait` | `left 16, top 14`, 72 | Aro de experiencia de 3 (cónico lila a naranja a dorado), cara dentro, nivel en pastilla `right -4, bottom -2`, compañero como medalla `left -6, bottom 2`. Clic abre la Ficha; la ficha rápida (pods, energía, kamas, barras con cifras) sale al pasar el ratón y en táctil al mantener pulsado |
| Vitales | dentro de `Portrait` (`data-hud="portrait"` se conserva) | `left 100, top 18`, ancho 190 | Nombre `subhead` semibold con sombra, clase y % de experiencia en `caption` secundaria; barra de vida de 8 en píldora con la cifra a la derecha; pastillas de PA (`--c-ap`) y PM (`--c-ok`) de 18; en pelea crecen a 22 con `headline` y el coste del camino en naranja |
| Chips de estado | `hud/StatusColumn` | `left 16, top 104`, hueco 6 | `--mat-thin`, altura 26, radio píldora, icono de Lucide o del buff; mismo contenido que hoy (`BuffBar`, `AutopilotChip`, `MapFightsButton`, `FrigostSearchButton`, `FightStatus`) |
| Nombre del mapa y minimapa | `hud/MapTitle`, `Minimap` | centrados arriba, `top 10` y `top 56` | Sin cambios de comportamiento; el minimapa en `--mat-regular`, radio 12, con «−» y «+» como botones «plain» |
| Raíl superior | `hud/TopRail` (nuevo contenedor, `data-hud="top-rail"`) que monta `SideMenu` (`data-hud="side-menu"`) y `SystemButtons` (`data-hud="system"`) | `right 12, top 10`, alto 44, radio píldora, `--mat-thin` | Botones de 36 con icono de 20; hueco 2 dentro del grupo y separador de 0,5 de 20 de alto entre menú y sistema; «+» con tinte `filled` y su contador de logros; contadores rojos de 16 en la esquina superior derecha del botón. Al pasar el ratón, `--c-fill-tertiary`; activo (ventana abierta), `--c-tint-fill` con el icono en tinte. Las teclas con `Alt` o `display.keyLabels` salen debajo del raíl en `caption2` terciaria |
| Menú «+» | `PlusMenu` | cuelga del raíl: `right 12, top 60`, ancho 224, `--mat-regular`, radio 16 | Lista agrupada de filas de 30 con icono de Lucide, nombre y tecla a la derecha; dos grupos (Amigos, Gremio, Oficios, Montura, Héroes; Logros, Enciclopedia, Doble clase, Kolizeum, Tienda, Apoyar, Comandos); muelle de 240 ms desde arriba; `Esc` o clic fuera lo cierran |
| Botón de objetos | `hud/QuickItemsButton` (nuevo, `data-hud="quick-items-button"`) | `right 16, bottom 14`, 36 redondo | `RoundButton` con el icono de bolsa; etiqueta «Objetos» en `caption` a su izquierda solo al pasar el ratón; atajo nuevo `toggleQuickItems` (`Alt+O`, contexto `world`, no mientras se escribe) en `packages/game-core/src/shortcuts/registry.ts` con su fila en Opciones y su entrada táctil en `touch.ts` |
| Isla de objetos | `QuickBar` en variante `island` (`data-hud="quick-items"`) | `right 60, bottom 10`, 10 casillas de 40 en isla de 50, `--mat-thin`, radio 12 | Enseña la página de objetos actual de la barra (mismas `slots` de `selectQuickBar(state, "items", page)`), con arrastrar y soltar, cantidad y recarga como hoy. Se despliega con muelle de 320 ms desde el botón; se pliega al usar un objeto, al pulsar fuera, con `Esc`, al cambiar de mapa o a los 6 s sin interacción (el contador se para mientras el puntero está encima o se arrastra). `data-state="open"` o `"closed"` en el botón |
| Teclas 1 a 0 | `ActiveHud.tsx` | sin pieza | Siguen lanzando los accesos de la página y pestaña actuales aunque la barra no se vea; con la pestaña en Objetos y la isla plegada, usar un objeto por tecla despliega la isla 1,2 s para dar realimentación (la casilla usada se ilumina con tinte) y se vuelve a plegar |
| Barra móvil | `MovableBar` (H31) | donde la deje el jugador | Sigue existiendo con `toggleMovableBar`; toma el material y el radio nuevos. No sustituye a la barra: es la del Flash |
| Rueda de hechizos | `SpellWheel` | centrada | Sin cambios de comportamiento; `--mat-regular` y tipografía nueva |

Ventanas: `geometry.ts` cambia la zona segura (nada a la derecha ni abajo fuera de combate; `top 56`
bajo el raíl en los 420 de la derecha; en pelea, `bottom 86`). `GameLayout` no cambia: la capa sigue
dejando pasar los clics salvo en las piezas; el raíl, el botón y la isla son piezas.

- **Lectura:** maqueta v18 aprobada (mundo) y `hud65.src.html`; `docs/hud-v16.md` §1, §3 y §6
  (lo que se hereda); `apps/web/src/renderer/hud/ActiveHud.tsx` (montaje, `useQuickBarBase`,
  atajos 1 a 0); `packages/ui/src/hud/FloatingHud/` y `QuickBar/`;
  `packages/game-core/src/shortcuts/registry.ts` y `touch.ts`;
  `packages/ui/src/components/Window/geometry.ts`.
- **Entregables:** `docs/hud-v18.md`; `TopRail`, `QuickItemsButton` y la variante `island` de
  `QuickBar` con historias y tests; `Portrait`, `StatusColumn`, `SideMenu`, `SystemButtons`,
  `PlusMenu`, `MapTitle`, `Minimap` y `FloatingHud` con el lenguaje nuevo; el atajo
  `toggleQuickItems` con claves de i18n (`shortcuts.toggleQuickItems`, `hud.quickItems.*`);
  `geometry.ts` y sus tests; `ActiveHud.tsx` con el plegado y las teclas; fila en `docs/decisions.md`
  por cada decisión provisional (plegado a los 6 s, pausa con el puntero encima, realimentación de
  1,2 s).
- **Checks (test primero en el plegado y en las teclas):** `packages/ui/test/hud/QuickItems.test.tsx`
  (despliega, pliega al usar, al pulsar fuera, con `Esc` y a los 6 s con temporizador falso; no pliega
  mientras se arrastra), `TopRail.test.tsx` (orden, teclas, contadores, `aria-disabled` de lo no
  disponible), `Portrait.test.tsx`, `Window.test.tsx` (zona segura nueva), `FloatingHud.test.tsx`;
  `pnpm check`; `pnpm test:ui -- visual/hud sprint63-bar-clicks sprint63-portrait sprint27-plus-menu sprint54-world`;
  bot contra el Docker: entrar al mundo, `Alt+O`, usar un pan con la tecla 1 con la isla plegada,
  abrir Hechizos desde el raíl y el menú «+».
- **Capturas a regenerar:** `hud.spec.ts-snapshots`, `sprint63-portrait.spec.ts-snapshots`,
  `sprint27-plus-menu.spec.ts-snapshots`, `sprint51-hud.spec.ts-snapshots` (solo la del banner),
  `sprint29-world-overlays`, `sprint23-party`, `sprint28-prestige` y `sprint27-achievements` (llevan
  el HUD de fondo) y las historias `HUD/*` del catálogo. Todas abiertas y comparadas con
  `65-mundo.webp` y `65-mundo-objetos-ventana.webp`.

### T4. Chat tranquilo (SONNET)

El chat deja de tener panel. Estados:

- **En reposo:** `ChatFeed` (`left 12, bottom 14`, ancho 460, hasta 6 líneas de `footnote` con sombra
  `--c-hud-text-shadow`, cada una se desvanece a los 9 s; en pelea, `bottom 136` sobre la isla). Igual
  que hoy, pero ya no hay botón de «abrir el panel»: el botón del chat del raíl enfoca la entrada
  (`focusChat`) y lleva el contador de no leídos.
- **Escribiendo (`focusChat`, Intro, `R` para el privado, `Mayús+clic` en un objeto):** aparece con
  muelle de 240 ms la **línea de entrada** (`hud/ChatInputBar`, nuevo contenedor,
  `data-hud="chat"` conservado): `left 12, bottom 12`, alto 36, ancho 440, `--mat-thin`, radio
  píldora, con la pastilla del canal a la izquierda («/s», «/g», «/p», «/b», o el nombre del privado),
  el campo con placeholder «Escribe aquí (Intro para enviar)», el botón de caritas y el botón del menú
  (engranaje). Encima, la **fila de canales** (`ChatTabs` con `role="tablist"`): texto `caption` con un
  punto de color por canal, el activo en `--c-label-primary` semibold y los demás en secundaria, con
  sus contadores; los privados abiertos también van ahí con su aspa al pasar el ratón. El registro
  pasa a enseñar hasta 12 líneas sin desvanecerse mientras se escribe (y las del historial reciente de
  la pestaña activa), con rueda de desplazamiento y la sombra degradada `--c-hud-glass-soft` detrás.
  `Esc` o Intro con el campo vacío vuelven al reposo; el borrador se conserva.
- **Menú del chat** (`ChatMenu`, nuevo, `--mat-thick`, radio 16, filas de 36, desde el engranaje):
  «Canales» (abre `ChatFilters` como submenú con casillas, «9 de 12»), «Buscar» (`Ctrl+F`, abre una
  segunda línea de búsqueda encima de la entrada con las flechas de coincidencias), «Agrandar»
  (alterna 12 y 24 líneas; sigue siendo `data-maximize`), interruptores «Hora en los mensajes» y
  «Caritas», y «Vaciar la pestaña». Las claves de i18n actuales de filtros, búsqueda y agrandar se
  reutilizan; las nuevas van en `chat.menu.*`.
- Autocompletar de nombres y comandos, historial con flechas, enlaces de objeto (`ItemLink`), colores
  de canal aclarados un 75 % hacia el blanco, el aviso de canal restringido y la censura no cambian
  (`hud/Chat/keyboard.ts`, `bus.ts`, `censor.ts`).
- El ajuste `display.chatFolded` deja de tener efecto visible (ya no hay panel): se conserva en el
  esquema por compatibilidad de los ajustes guardados y se oculta su fila de Opciones; se anota.

- **Lectura:** maqueta v18 (escribiendo) y `hud65-B-typing.png`; `docs/hud-v16.md` §3 «Chat (T5)»;
  `packages/ui/src/hud/Chat/` (`ChatPanel.tsx`, `ChatTabs.tsx`, `ChatInput.tsx`, `ChatFilters.tsx`,
  `keyboard.ts`, `bus.ts`); `packages/ui/test/hud/ChatPanel.test.tsx` y `ChatKeyboard.test.tsx`
  (comportamiento que se conserva); `apps/web/e2e/visual/sprint23-chat.spec.ts`.
- **Entregables:** `ChatInputBar`, `ChatMenu`, `ChatTabs` en fila de texto, `ChatFeed` con el modo
  «escribiendo»; `ChatPanel` se borra (y su historia) una vez nadie lo importe; `ActiveHud.tsx`
  adaptado; claves `chat.menu.*`; fila en `docs/decisions.md` por `display.chatFolded`.
- **Checks:** `pnpm check`; `packages/ui/test/hud/ChatInputBar.test.tsx` (abrir con `focusChat`,
  cerrar con `Esc`, conservar el borrador, privado con `R`, `Mayús+clic` de objeto), `ChatMenu.test.tsx`
  (interruptores, submenú de canales, búsqueda con `Ctrl+F`), `ChatTabs.test.tsx` y `ChatFeed.test.tsx`
  con expectativas adaptadas; `pnpm test:ui -- sprint23-chat visual/hud`;
  bot contra el Docker: Intro, escribir en General, `/g`, un privado con `R`, `Ctrl+F`, agrandar.
- **Capturas a regenerar:** `sprint23-chat.spec.ts-snapshots`, la de «hud: empty chat» y la historia
  `HUD/Chat`; comparadas con `65-mundo-escribiendo.webp`.

### T5. Combate: islas, PA y PM grandes, turnos y fin de combate (OPUS)

- **Islas:** `QuickBar` en variante `fight`: dos islas de 10 casillas de 40 (isla de 50 de alto,
  `--mat-thin`, radio 12) en `left 12, bottom 10` y `right 124, bottom 10`, con hueco central de al
  menos 140 que deja pasar los clics al mundo (regla del sprint 63, T5). El arma sigue siendo la
  primera casilla; la segunda isla lleva al final las páginas («1», flechas) y la pestaña
  Hechizos/Objetos como segmentado vertical pequeño. Coste en PA en pastilla azul, recarga con velo y
  turnos, teclas con `Alt`.
- **PA y PM grandes:** en `Portrait` (T3), pastillas de 22 en `headline` con `tabular-nums` y el coste
  del camino («−2») en naranja.
- **Línea de turnos:** `TurnTimeline` centrada en `left 50% − 60` (desplazada para no tocar el raíl),
  `top 14`; «Ronda N» en pastilla `--mat-thin`; retratos de 44 (56 el del turno, con el anillo de
  tiempo en tinte), anillo de vida en el color del equipo de 3, nombre `caption2` con sombra debajo,
  bonus y malus en pastillas de 14. Con más de 10 luchadores, flechas «plain».
- **Botón de turno:** `TurnButton` de 92 en `right 16, bottom 10`, material `thick` teñido (tinte en
  mi turno, `--c-ok` en «Listo», `--c-fill-secondary` en el turno ajeno), anillo de tiempo blanco de
  4, texto `headline` semibold; pastilla encima («Tu turno · 23 s») en `--mat-thin`. `role="timer"` y
  `data-seconds` como hoy.
- **Fila de acciones:** sobre la isla izquierda (`left 12, bottom 68`): «Abandonar» en botón
  `tinted` rojo de 28 y botones cuadrados de 28 (`--mat-thin`, radio 8) con icono de Lucide para
  Modo táctico, Rejilla, Información de los luchadores, Enseñar una celda y Opciones del combate; en
  la colocación, Bloquear, Solo grupo, Pedir ayuda y Espectadores (`PlacementBar`). Mismos
  `data-fight`.
- **Ficha del luchador:** `FighterTooltip` en `--mat-regular`, radio 16, bajo el raíl (`right 12,
  top 60`); resistencias en una lista agrupada de dos columnas.
- **Avisos de combate** (`ContextHint`, `FightHintLayer`): `--mat-thick`, radio 12, «Clic» y «Clic
  der.» en tinte y verde como la maqueta.
- **Registro de pelea:** `ChatFeed` en `bottom 136` (T4), con los nombres en semibold y las cifras en
  color de dato.
- **Fin de combate:** `FightResultWindow` como ventana de la T6 con la tabla de recompensas en lista
  agrupada y el botón «Cerrar» `filled`; `FightResultCompact` como tarjeta `thick` centrada con el
  mismo contenido; `DuelDialog` como diálogo de la T1. `TurnIllustration` y `TurnQueueStrip` (Héroes)
  solo toman materiales y radios.

- **Lectura:** maqueta v18 (combate) y `hud65-B-fight.png`; `docs/fight-ui.md` §1, §9 y §13;
  `packages/ui/src/fight/` (`FightHud`, `TurnTimeline`, `TurnButton`, `TurnControls`,
  `PlacementBar`, `FightActions`); `packages/ui/src/hud/QuickBar/QuickBar.tsx` (variantes tras la
  T3); `apps/web/src/renderer/fight/ActiveFightHud.tsx` y `FightOptionsButton.tsx`.
- **Entregables:** variante `fight` de `QuickBar`; los componentes de `fight/` con el lenguaje nuevo;
  `docs/fight-ui.md` §13 reescrito como §14 «Disposición del sprint 65» (la lógica de
  `apps/web/src/renderer/fight/` no cambia); historias `Fight/HUD` al día.
- **Checks (test primero en el hueco central):** `packages/ui/test/fight/QuickBarFight.test.tsx`
  (dos islas, hueco que deja pasar el ratón, arma primera, recorte en la colocación),
  `TurnControls.test.tsx`, `TurnTimeline.test.tsx` (desplazamiento, 10 a la vista, flechas);
  `pnpm check`; `pnpm test:ui -- fightHud sprint50-fight visual/fight.spec tactic sprint51-hud sprint34-tactic sprint18-fight`
  (los de `fight.spec` y `tactic` no deben cambiar de captura del mundo: solo el HUD); bot contra el
  Docker: una pelea entera con colocación, pasar turno, el temporizador, un hechizo desde la isla
  derecha con la tecla 6 y el resultado.
- **Capturas a regenerar:** `fightHud.spec.ts-snapshots`, `sprint50-fight.spec.ts-snapshots`, la de
  «sprint51: turn illustration», las de `fight.spec.ts` y `tactic.spec.ts` que lleven HUD encima, y
  las historias `Fight/HUD` y `Fin del combate`; comparadas con `65-combate.webp`.

### T6. Ventanas del personaje y del mundo (SONNET)

`Window` toma la cabecera integrada (40, título centrado `headline` semibold, cierre circular de 22 a
la izquierda con el aspa al pasar el ratón, los botones especiales de la cabecera a la derecha como
«plain», la tecla del atajo en `caption2` terciaria junto al título), material `regular`, radio 20,
`--shadow-3` y `--edge-light`, borde `--bw-hair` `--c-separator`; redimensionable y arrastrable como
hoy; apertura con escala de 0,96 a 1 y desvanecido de 200 ms. Después, con `Tabs` ya convertido en
segmentado y `List` con `inset` por la T1, se revisan uno a uno para que usen lista agrupada, botones
y campos nuevos y la tipografía de la tabla, sin cambiar sus `data-testid`:

Inventario, Ficha (características), Hechizos, Oficios, Misiones, Logros, Mapa del mundo (el mapa
sigue siendo las imágenes reales del sprint 63; cambian los controles de zoom y la cabecera), Amigos,
Gremio, Opciones (todas las filas de sí o no pasan a `Switch`; los atajos en lista agrupada), Héroes
(`HeroesPanel`, `HeroCard`, pestañas y secciones), Liga, Prestigio y Donaciones (Apoyar).

- **Lectura:** maqueta v18 (Hechizos) y `65-hechizos.webp`; `packages/ui/src/components/Window/`
  (`Window.tsx`, `Window.module.css`, `geometry.ts` tras la T3); `docs/design-system.md` (tras la
  T1: qué control va en cada caso); `packages/ui/src/panels/spells/` y `options/` como patrón;
  `apps/web/e2e/visual/sprint21-character-panels.spec.ts` y `sprint30-options.spec.ts`.
- **Entregables:** `Window` nuevo con historias y tests; los `*.module.css` y `*.tsx` de los 14
  paneles listados; `rows.tsx` de Opciones con `appearance="switch"`.
- **Checks:** `pnpm check`; `packages/ui/test/Window.test.tsx` y los tests de cada panel sin cambios
  de expectativa (salvo `Window.test.tsx` por la zona segura de la T3);
  `pnpm test:ui -- sprint21 sprint46-modern-spells sprint63-spells sprint29-quests sprint27-achievements sprint24-worldmap sprint63-worldmap sprint23-friends sprint23-guild sprint49-guild sprint30-options heroes sprint28-prestige sprint65-windows`;
  bot contra el Docker: abrir y cerrar las 14 ventanas con su tecla, arrastrar una, redimensionar el
  inventario.
- **Capturas a regenerar:** las `*-snapshots` de esos specs y las historias de `Window` y de los
  paneles afectados en el catálogo; Liga y Donaciones (Apoyar) no tienen captura hoy, así que se crea
  `apps/web/e2e/visual/sprint65-windows.spec.ts` con una de cada; cada ventana abierta y comparada
  con `65-hechizos.webp` y la lámina de componentes.

### T7. Ventanas de comercio y de lugares (SONNET)

Mismo patrón que la T6 en Mercadillo (HDV, compra y venta), Tienda (puntos y cosméticos), Banco,
Intercambio (con jugador y con PNJ), Taller (artesanía, taller seguro, forjamagia, artesanos),
Monturas (montura, establo y cercado), Casas (y parque) y Zaap (y zaapi). Las rejillas de objetos
conservan `ItemSlot` con los iconos de Dofus; las tablas del HDV pasan a lista agrupada con cabecera
en versalitas y cifras tabulares; las dos mitades del intercambio llevan el estado «validado» con
`--c-ok-bg` y una marca de Lucide.

- **Lectura:** `65-hechizos.webp` y `65-componentes.webp`; `docs/design-system.md` (tras la T1);
  `packages/ui/src/panels/hdv/` y `trade/` como patrón; `apps/web/e2e/visual/sprint25-hdv.spec.ts` y
  `sprint22-trade.spec.ts`; `docs/maquetas/capturas/25-mercadillo.webp` y `24-taller-yunque.webp`
  (qué dato va en cada sitio, no el estilo).
- **Entregables:** los `*.module.css` y `*.tsx` de `hdv`, `points-shop`, `shop`, `storage`, `trade`,
  `merchant`, `craft`, `secure-craft`, `fm`, `crafters`, `mount`, `park`, `house` y `zaap`.
- **Checks:** `pnpm check`; tests de los paneles sin cambios de expectativa;
  `pnpm test:ui -- sprint22-bank sprint22-shop sprint22-trade sprint24-craft sprint24-house sprint24-mount sprint24-zaap sprint25-hdv sprint26-fm sprint48-crafts sprint29-gladiatrool`;
  bot contra el Docker: comprar en el HDV, un intercambio con PNJ, una receta en el taller.
- **Capturas a regenerar:** las `*-snapshots` de esos specs y sus historias; comparadas con la
  lámina de componentes.

### T8. Diálogos de PNJ, menús contextuales y avisos (SONNET)

- `NpcDialog`: tarjeta `thick` de 560 centrada abajo (`bottom 110`), radio 20, el retrato del PNJ
  (arte de Dofus) sobresaliendo por la izquierda, el texto en `body` con la animación de letras actual,
  las respuestas como lista agrupada de filas de 44 con el número de atajo en `caption2` terciaria y la
  elegida en `--c-tint-fill`.
- `ContextMenu` y `WorldPopupMenu` (clic derecho en el mundo, en el chat, en una casilla): `thick`,
  radio 16, filas de 36 con icono opcional, separadores de 0,5, submenús con chevron, muelle de 240 ms
  desde el punto de apertura.
- `Dialog` (confirmaciones, Salir, borrar personaje, duelo, invitaciones): tarjeta `thick` de 360,
  radio 20, título `headline` centrado, texto `subhead` secundaria, botones en fila con separador de
  0,5 encima (el destructivo en rojo, el principal en tinte y semibold).
- Avisos y toasts (`UpdateNotice`, subida de nivel, aviso de liga, aviso de Ko-fi, errores de red,
  `ErrorBand`, `RotateNotice`, `TutorialOverlay`): pastilla `thick` de 44 centrada arriba (`top 64`,
  bajo el raíl) con icono de Lucide, texto `subhead` y acción «plain» a la derecha; baja con muelle y
  se va a los 6 s salvo los que exigen acción. Los avisos del chat del servidor no cambian.
- `Tooltip` y `HudTip`: ya los dejó la T1; aquí solo se revisan flechas y posiciones.

- **Lectura:** `65-componentes.webp`; `packages/ui/src/panels/dialog/NpcDialog.tsx`;
  `packages/ui/src/components/ContextMenu/` y `Dialog/` (tras la T1);
  `apps/web/src/renderer/shell/UpdateNotice.tsx` y `apps/web/src/renderer/hud/LevelUpHost.tsx`;
  `apps/web/e2e/visual/sprint22-dialog.spec.ts` y la prueba «hud: right click on the other player».
- **Entregables:** los módulos de `NpcDialog`, `ContextMenu`, `Dialog`, `UpdateNotice`, `ErrorBand`,
  `RotateNotice`, `TutorialOverlay`, `LevelUpHost` y `DeleteDialog` con el lenguaje nuevo; `Toast`
  (nuevo en `components/`) si hoy cada aviso se pinta por su cuenta, con historia y test.
- **Checks:** `pnpm check`; `packages/ui/test/components/Toast.test.tsx` (cola, cierre a los 6 s,
  acción, `role="status"` o `"alert"` según el tono), tests de `NpcDialog`, `ContextMenu` y `Dialog`
  sin cambios de expectativa; `pnpm test:ui -- sprint22-dialog visual/hud sprint53-begin sprint29-companion sprint52-world`.
- **Capturas a regenerar:** `sprint22-dialog.spec.ts-snapshots`, la del menú contextual de
  `hud.spec.ts`, `sprint53-begin`, `sprint29-companion`, `sprint52-world` y las historias de
  `ContextMenu`, `Dialog`, `Toast` y `NpcDialog`.

### T9. Móvil y tableta: hojas táctiles (SONNET)

- `.sheet` de `Window` en el móvil: sube desde abajo con muelle de 420 ms, material `thick`, esquinas
  superiores de 28, asa de 36×5 en `--c-fill-primary`, cabecera de 48 con el título centrado y
  «Cerrar» como texto en tinte a la derecha (patrón de iOS); el modo «peek» (`data-peek`) del
  sprint 55 se conserva con el asa visible. En tableta, las ventanas son las del PC con los tamaños
  táctiles (botones de 44 CSS o más).
- `PhoneMenu` y su velo (`data-hud="phone-menu"`, `"phone-menu-veil"`): lista agrupada de filas de 48
  con icono de Lucide, grupos por tema (los mismos de hoy, incluida la fila de combate), en material
  `thick`.
- Tarjetas táctiles de combate (`TouchAimCard`, tarjeta de moverse, menú de mantener pulsado) y la
  rueda de hechizos: material `regular`, radio 16, tipografía nueva. La realimentación de mantener
  pulsado (`--shadow-touch-hold`) se conserva.
- El HUD del teléfono (`data-hud="phone-top"`): según la pregunta abierta 2. Provisionalmente conserva
  su disposición del sprint 55 (retrato y botones propios arriba, barra plegable abajo) y toma solo
  la piel: materiales, radios, tipografía y el botón de objetos en lugar de la barra siempre visible
  fuera de combate. La tableta usa el HUD B del PC con tamaños táctiles.
- El chat con el teclado del sistema (`visualViewport`): la línea de entrada de la T4 sube con el
  teclado y la fila de canales se queda encima; el retrato se oculta como hoy.

- **Lectura:** `65-hechizos-movil.webp`; `sprints/sprint-55-ui-movil.md` (T1, T4, T5 y T6) y
  `docs/maquetas/fuente/hud-v17.html` (medidas táctiles que se conservan);
  `packages/ui/src/components/Window/Window.module.css` (`.sheet`) y `windowSheet.test.tsx`;
  `packages/ui/src/hud/PhoneMenu/`; `apps/web/e2e/sprint55-mobile.spec.ts` y `sprint55-windows.spec.ts`.
- **Entregables:** `.sheet`, `PhoneMenu`, `TouchAimCard`, tarjetas táctiles y el HUD del teléfono
  con el lenguaje nuevo; fila en `docs/decisions.md` con la decisión provisional de la pregunta 2 si
  el usuario no ha respondido.
- **Checks:** `pnpm check`; `windowSheet.test.tsx` y `PhoneMenu.test.tsx` sin cambios de
  expectativa; `pnpm test:ui -- sprint55-mobile sprint55-windows` (iPhone 844×390, Safari 750×340, Pixel 863×360, iPad)
  con capturas nuevas; en los tres tamaños, toda pieza táctil mide 44 CSS o más (prueba existente).
- **Capturas a regenerar:** `sprint55-mobile.spec.ts-snapshots` y `sprint55-windows.spec.ts-snapshots`;
  comparadas con `65-hechizos-movil.webp`.

### T10. Rendimiento, navegadores y accesibilidad (HAIKU; SONNET si hay que corregir)

- **Fps:** `node apps/web/scripts/perf.mjs --quality low` y `--quality high`, con la máquina tranquila,
  en el mundo y en una pelea con las islas desplegadas y el chat escribiendo; se compara con las
  cifras del sprint 56 (`sprints/reports/sprint-56.md`: mundo a 58 fps en el modo bajo) y no puede bajar de
  30 en el modo bajo ni perder más de 2 fps respecto al 64 en el alto. `first-load.mjs --gpu hardware`
  para la entrada al mundo (sprints 58 y 59) sin tareas largas nuevas. Si algo baja, se busca primero
  una capa de `backdrop-filter` de más (regla 3) o una animación que pinte en cada fotograma.
- **Modo bajo y sin soporte:** captura del mundo, de una ventana y de una hoja con
  `data-quality="low"` y con `backdrop-filter` desactivado en Playwright: superficies sólidas,
  contraste igual.
- **Firefox y WebKit:** la pasada de los tres motores del sprint 57 sobre `test:ui` (mundo, combate,
  chat, dos ventanas, una hoja); se anotan las diferencias de `corner-shape` (solo Chromium) y de
  `linear()`; Safari real en un Mac sigue como deuda del sprint 54.
- **Accesibilidad:** contraste de `--c-label-secondary` sobre `--mat-thin` con el mapa más claro
  (Astrub de día) de al menos 4,5:1 (si no llega, se sube la opacidad del material o del texto en
  `tokens.css`, no en un módulo); foco visible en raíl, isla, segmentado e interruptor con el
  teclado; `prefers-reduced-motion` (muelles a 0, la isla y el menú aparecen sin animación y se
  pliegan igual); `forced-colors: active` no rompe los interruptores ni el segmentado (borde de
  reserva).

- **Lectura:** `sprints/reports/sprint-56.md` y `sprints/reports/sprint-57.md` (cómo se midió); `docs/qa-release.md`;
  `apps/web/scripts/perf.mjs` y `first-load.mjs`; `packages/ui/src/tokens.css` (bloques de
  `@supports` y `data-quality`).
- **Entregables:** sección «Medidas» del informe con las cifras y los comandos; correcciones de
  tokens si hacen falta; capturas del modo bajo en `reports/sprint-65/`.
- **Checks:** las cifras dentro de los límites de arriba; `pnpm check`; `pnpm test:ui` completo en
  verde en Chromium; la pasada de Firefox y WebKit sin fallos funcionales.
- **Capturas a regenerar:** ninguna nueva; se revisan las del modo bajo.

### T11. Cierre (HAIKU; SONNET para el informe)

- Retirar los alias del sprint 64 que ya no use ningún módulo (`grep -rn "c-mod-\|c-crystal-\|c-hud-" --include=*.css`),
  y `ChatPanel`, `hud-v16.md` como historia y las historias huérfanas.
- Informe en `client/reports/sprint-65.md` (ruta pedida por el usuario; `sprints/reports/` guarda los
  informes hasta el 63 y una copia del 64: ahí se deja solo un enlace de una línea para no duplicar):
  qué se hizo por tarea, comandos y salida resumida,
  tabla de capturas regeneradas con su revisión, las medidas de la T10, desviaciones del contrato,
  decisiones provisionales y dudas abiertas; sección «Pendiente» con lo que quede (Safari real,
  móviles reales).
- `sprints/README.md` (fila del 65), `../docs/hoja-de-ruta.md` (fila W13 con el 65),
  `client/docs/decisions.md` (todas las filas del sprint), `docs/design-system.md` y `docs/hud-v18.md`
  al día, `docs/backlog.md` por cada `TODO` nuevo.
- `pnpm check` final, `pnpm test:ui` completo, los 26 e2e del bot del sprint 62 en verde seguidos,
  commit `sprint-65: HECHO: ...` con `[skip ci]`, push a `origin main`, Docker parado y notificación
  de fin de sprint.

- **Lectura:** `reports/sprint-64.md` (formato); `sprints/README.md`; `../docs/hoja-de-ruta.md`;
  `sprints/reports/sprint-62.md` (los 26 e2e del bot y cómo se dejan en verde seguidos);
  `docs/decisions.md`; la Definición de HECHO de `AGENTS.md`.
- **Entregables:** los documentos listados y el commit.
- **Checks:** Definición de HECHO completa; ningún `c-mod-*`, `c-crystal-*` ni `c-hud-*` sin uso;
  `git diff --stat` sin tocar `assets-out` ni enlaces.
- **Capturas a regenerar:** ninguna (todas se regeneraron en su tarea); solo se comprueba que no
  queda ninguna `*-snapshots` obsoleta (`pnpm test:ui` sin «unused snapshots»).

## Riesgos

- **Rendimiento del desenfoque.** Tres materiales invitan a apilar `backdrop-filter`; en un portátil
  sin GPU dedicada cada capa cuesta. La regla 3 (una capa por zona) y la medida de la T10 lo acotan;
  si aun así baja, el material `thin` del HUD pierde el desenfoque antes que el de las ventanas.
- **Fuentes distintas por sistema.** Con `system-ui`, Windows (Segoe UI) y Linux (Cantarell, Noto,
  DejaVu) no miden igual que SF: una pastilla que cabe en macOS puede cortar en Linux. Las capturas
  de `test:ui` se generan en Linux, así que lo que se aprueba es lo peor de los tres; se evita el
  texto a ancho fijo y se usan `min-width` y elipsis.
- **Objetos sin barra visible.** Un jugador nuevo puede no descubrir `Alt+O` ni las teclas 1 a 0. El
  botón de la esquina lleva la etiqueta «Objetos» al pasar el ratón, el tutorial de la primera partida
  (`TutorialOverlay`) lo señala y la realimentación de 1,2 s al usar una tecla enseña dónde está.
- **Hueco central de las islas.** Si en algún tamaño de tableta las dos islas y el botón de turno no
  caben con 140 de hueco, las islas se reducen a 8 casillas visibles con desplazamiento antes que
  cerrar el hueco (los clics a la última fila mandan, sprint 63).
- **Volumen.** Son 149 módulos CSS y más de 120 capturas de Playwright y 121 de Ladle. La regla 4
  (capturas por tarea) y el reparto en worktrees lo hacen abordable, pero cada unión de rama debe
  revisarse por conflictos en `tokens.css` y `ActiveHud.tsx`.
- **Novedades de CSS.** `corner-shape` solo existe en Chromium reciente y `linear()` falta en
  navegadores de 2023; ambos van detrás de `@supports` o con reserva, pero las capturas de Firefox y
  WebKit no serán idénticas a las de Chromium y hay que aceptarlo a mano.
- **Alias del 64.** Dejar los tokens antiguos como alias evita romper 149 módulos de golpe, pero si
  la T11 no los retira quedan dos vocabularios. El `grep` del cierre es obligatorio.

## Preguntas abiertas

Solo las que no cierran ni el usuario ni este documento. Si el usuario está ausente, se aplica la
opción provisional y se anota en `docs/decisions.md` (impacto bajo) o se bloquea la tarea (impacto
alto).

1. **Fuente en Windows y Linux (impacto bajo, T0 y T1).** ¿Se queda la pila del sistema (Segoe UI,
   Cantarell, Noto Sans, DejaVu Sans; cero bytes, fiel a la HIG, pero cada sistema se ve algo
   distinto) o se empaqueta Inter (SIL OFL, unos 300 KB en `assets-out`, igual en los tres sistemas y
   más parecida a SF)? Provisional: la pila del sistema; la T0 enseña la maqueta con las dos y el
   usuario elige.
2. **HUD del teléfono (impacto medio, T9).** ¿El móvil adopta también el raíl superior y el botón de
   objetos de la dirección B, o conserva la disposición propia del sprint 55 (retrato y botones
   arriba, barra plegable abajo, menú de teléfono) con la piel Cupertino? En 844×390 un raíl de 10
   botones de 44 CSS ocupa 440 de los 844 de ancho. Provisional: conserva la disposición del 55 con la
   piel nueva y el botón de objetos; la tableta usa el HUD B del PC. La T9 no se cierra sin anotarlo.
3. **Solo tema oscuro (impacto bajo, T1).** Los materiales de la HIG existen en claro y en oscuro;
   todo Pippop desde el sprint 54 es oscuro y las pantallas previas del 64 también. ¿Se define un
   tema claro para las pantallas previas (sobre el arte, como la pantalla de inicio de iOS) o todo
   sigue oscuro? Provisional: solo oscuro; los tokens se nombran de forma que un tema claro quepa
   después (`--mat-*`, `--c-label-*`) sin renombrar nada.
