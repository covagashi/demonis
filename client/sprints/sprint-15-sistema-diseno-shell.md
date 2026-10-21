# Sprint 15: sistema de diseño, shell de la app y pantallas de login, servidor, personaje y creación

| Campo | Valor |
|---|---|
| Ejecutor principal | OPUS (el sistema de diseño es un contrato visual del que dependen todos los paneles de los sprints 16 a 30) |
| Revisión | OPUS final con las capturas aprobadas; las tareas de spec cerrada (T4, T5, T8) pasan directas si sus checks están en verde |
| Depende de | 03 (puente `window.dc`, `ElectronTransport`), 04 (máquina de login y entrada al mundo), 06 (lang en JSON), 07 (iconos SVG), 12 (montaje del mundo), 13 (actores para la vista previa) |
| Carril | Serie |
| Acerca al modo Héroes | Base: cada héroe se conecta por estas pantallas y el panel Héroes (sprint 19) se construye con estas primitivas |

## Objetivo

Al terminar existe `@dc/ui` con tokens, escala `--ui-scale` y nueve componentes base accesibles (Window, Button, Tabs, List virtualizada, Tooltip, Gauge, ItemSlot, ContextMenu, NumberInput) más los auxiliares que piden las pantallas (TextField, Checkbox, Dialog). Hay un catálogo Ladle con una historia por estado de cada componente y capturas aprobadas. La app Electron arranca en un shell que muestra, para la sesión activa, la pantalla que toca según `SessionState.phase`: login, cola, servidor, personaje con creación y borrado, carga y juego. Se comprueba con `pnpm check`, `pnpm --filter @dc/ui test:visual` y `pnpm test:ui -- sprint15`, que entra al mundo con `dctest1` desde la interfaz.

## Contexto mínimo

### Decisiones ya tomadas

- **React 19 + CSS Modules + tokens CSS.** Sin Tailwind, sin CSS-in-JS. Primitivas accesibles de `@base-ui/react` (MIT): `Dialog`, `Menu`, `ContextMenu`, `Popover`, `Tooltip`, `Tabs`, `Checkbox`, `NumberField`, `Select`, `Collapsible`. Lista virtualizada con `@tanstack/react-virtual` (MIT). Versiones exactas según la regla del sprint 00 (última estable con al menos 2 semanas), apuntadas en `docs/versions.md`.
- **Catálogo: Ladle** (basado en Vite, como electron-vite; arranca en segundos). Storybook queda descartado por peso. Las historias viven junto al componente: `packages/ui/src/components/<Nombre>/<Nombre>.stories.tsx`.
- **Escala.** Lienzo lógico de 1280×800 (C8). `--ui-scale = clamp(0.75, min(innerWidth/1280, innerHeight/800), 2)`, recalculada en `resize` y escrita con `document.documentElement.style.setProperty` (CSSOM, compatible con la CSP). Toda medida se escribe en unidades lógicas: `--u: calc(var(--ui-scale) * 1px)` y `calc(12 * var(--u))`. Ningún módulo CSS usa `px`, `rem` ni colores literales fuera de `tokens.css` (lo comprueba `check-tokens`, T1).
- **Fuentes.** No se extraen fuentes de los SWF (A §8.1: Verdana, Impact y Arial tienen licencia comercial). Pila del sistema: `Verdana, Tahoma, "DejaVu Sans", sans-serif` para todo; títulos en la misma pila en negrita. Nada de fuentes web remotas (la CSP de `apps/desktop` solo permite `'self'`).
- **Textos en español** con tildes en `packages/ui/src/i18n/es.json`, claves en inglés. Helper mínimo `t(key, params?)` con sustitución `{name}`. El sprint 30 lo amplía; aquí solo se crea.
- **La UI no construye paquetes** (C4): solo llama a `session.do(intent)` y lee con `useSession`/`useActiveSession` (C8).

### Maqueta aprobada (manda sobre el texto de T6 y T7)

El usuario aprobó del 17 al 20 de octubre de 2026 las maquetas de `docs/maquetas/` (índice y decisiones globales en `docs/maquetas/README.md`). En este sprint: creación v3, inicio de sesión v4, servidores v5 y personajes v6. Capturas: `docs/maquetas/capturas/15-*.webp`; medidas y comportamiento exactos en `docs/maquetas/fuente/template.html` (`#scr-login`, `#scr-srv`, `#scr-pj`, `#scr-crear`). Si el texto de una tarea y la maqueta no coinciden, manda la maqueta, salvo en datos de protocolo.

- **Marca:** el servidor se llama **Pippop**; el login muestra el logo de texto «Pippop» con el subtítulo «Servidor retro de Dofus».
- **Estilo:** el cliente Flash de Dofus rehecho con sus assets originales (madera, pergamino, naranja, Verdana), PC primero. Nada de estética web.
- **Assets nuevos que piden las pantallas** (tabla «Assets» del README de las maquetas): ilustraciones del carrusel (`loadingbanners/`), arte de cada servidor (`clips/artworks/servers/<id>.swf`), ilustración de clase (`clips/artworks/breeds/slide/<clase><sexo>.swf`, sprite `illu`, y `demonis/images/personnage/portraits/` para las modernas) y el muñeco teñible de cada clase (sprites del sprint 08 con zonas de color). Lo que el pipeline no produzca aún se pinta con el estado «sin assets» y se anota en `docs/backlog.md`.

### Paleta (muestreada de las capturas de Demonis, con ImageMagick sobre el original)

| Token | Valor | Uso | Origen (captura, x,y en px originales) |
|---|---|---|---|
| `--c-wood-950` | `#282620` | Fondo exterior de pantallas de login y creación | `classes-modernes.png` 384,768 |
| `--c-wood-800` | `#4F4A3D` | Cabecera de ventana, pestaña activa, acordeón | `hdv-moderne.png` 2300,111 |
| `--c-wood-750` | `#4D4A3E` | Cabecera del panel Héroes | `mode-heros.png` 1920,28 |
| `--c-wood-600` | `#47382D` | Pestaña de título de la ventana de creación | `classes-modernes.png` 1290,160 |
| `--c-wood-500` | `#90866F` | Cabecera de tabla | `hdv-moderne.png` 1920,662 |
| `--c-wood-400` | `#89836B` | Separador oscuro del chat | `mode-heros.png` 384,600 |
| `--c-parch-50` | `#E7E2CD` | Marco claro (creación, diálogos) | `classes-modernes.png` 1280,1100 |
| `--c-parch-100` | `#E1D6A7` | Tarjeta destacada o activa | `mode-heros.png` 1920,420 |
| `--c-parch-200` | `#D2CEAE` | Cuerpo de ventana, fondo del chat | `hdv-moderne.png` 896,1000 |
| `--c-parch-250` | `#D2CDB0` | Fondo del panel lateral | `mode-heros.png` 1754,900 |
| `--c-parch-300` | `#C5BEA0` | Fila de lista | `hdv-moderne.png` 1300,400 |
| `--c-parch-400` | `#B1AB90` | Fila alterna, botón secundario | `hdv-moderne.png` 1300,433 |
| `--c-parch-450` | `#B3AE94` | Botón pequeño de tarjeta | `mode-heros.png` 1790,145 |
| `--c-line` | `#C3BCA3` | Bordes finos | `mode-heros.png` 1767,1120 |
| `--c-track` | `#A7A088` | Fondo vacío de barras | `mode-heros.png` 2100,347 |
| `--c-accent` | `#EF6B27` | Botón primario, botón cerrar | `hdv-moderne.png` 1664,1021 |
| `--c-accent-soft` | `#F29D38` | Fila seleccionada, resalte | `hdv-moderne.png` 1100,484 |
| `--c-accent-gold` | `#E09230` | Botón de confirmación grande (Validar) | `classes-modernes.png` 1820,1167 |
| `--c-hp` | `#B1664B` | Barra de vida | `mode-heros.png` 1920,268 |
| `--c-energy` | `#E19A48` | Barra de energía y de pods | `mode-heros.png` 1920,307 |
| `--c-text` | `#2E2A22` | Texto sobre pergamino | provisional |
| `--c-text-muted` | `#6B6352` | Texto secundario | provisional |
| `--c-text-inverse` | `#FCFEFF` | Texto sobre madera | `hdv-moderne.png` 1152,111 |
| `--c-danger` | `#9B2A1F` | Errores | provisional |
| `--c-ok` | `#3E9B3A` | Confirmaciones, en línea, objetivo hecho, insignia de PM | maqueta aprobada (sustituye al provisional `#3E7B27`) |
| `--c-ok-strong` | `#2C6B28` | Texto y borde sobre `--c-ok-bg` | maqueta aprobada |
| `--c-ok-bg` | `#E6F0D8` | Fondo de bloque correcto | maqueta aprobada |
| `--c-danger-bg` | `#F6DFD6` | Fondo de bloque erróneo | maqueta aprobada |
| `--c-field` | `#FFFDF3` | Fondo de campos de texto y números | maqueta aprobada |
| `--c-selected` | `#FFF6E0` | Fondo de fila o tarjeta seleccionada (borde `--c-accent`) | maqueta aprobada |
| `--c-info` | `#2F6DB0` | Marcadores, coordenadas de objetivo, sexo masculino | maqueta aprobada |
| `--c-female` | `#9A3F8F` | Sexo femenino | maqueta aprobada |
| `--c-hp-ring` | `#C8372B` | Anillo y corazón de vida del HUD (sprint 16); relleno de `#F0533F` a `#A32418` | maqueta aprobada |

`--c-text`, `--c-text-muted` y `--c-danger` quedan con los valores de la tabla, que son los de la maqueta aprobada; `docs/design-system.md` los apunta como definitivos.

### Datos de protocolo que necesitan las pantallas

Todo esto ya lo parsea el sprint 04; aquí se lista para que la pantalla muestre lo correcto.

- **Errores de login** (P §2.3, `01-login/src/.../AccountQueue.java`, `Password.java`, `Version.java`, `ChooseNickName.java`): `AlEf` cuenta o contraseña incorrectas; `AlEv<v>` versión incorrecta; `AlEb` cuenta baneada; `AlEk<d>|<h>|<m>` baneo temporal; `AlEd` acabas de desconectar a un personaje de esta cuenta; `AlEr` falta el apodo (pantalla de apodo); `AlEs` apodo ya usado o prohibido. Cualquier otro: «Error de conexión (<código>)».
- **Cola** `Af<pos>|<totalAbo>|<totalNoAbo>|<boton>|<-1>` (`AccountQueue.java:130`): si `pos > 0` se muestra «Posición en la cola: N».
- **Servidores** `AH<id>;<estado>;<completitud>;<puedeEntrar>|...` (`login/object/Server.java:40-45`): estado `0` apagado, `1` en línea, `2` arrancando (INFERIDO de 1.29, el login solo deja entrar con estado 1: `ServerSelected.java:22-55`). `AxK<msAbono>|<srvId>,<nPersonajes>|...` (`ServerList.java:11-28`). Nombre del servidor: lang `servers` → `SR[id].n` (ejemplo real: `SR["2"].n = "Demonis"`); si falta, «Servidor <id>». Errores de `AX`: `AXEr` servidor inexistente, `AXEd` servidor no disponible, `AXEf` lleno.
- **Personajes** `ALK<msAbono>|<n>|<id>;<nombre>;<nivel>;<gfx>;<c1hex>;<c2hex>;<c3hex>;<accesorios>;<mercader>;<serverId>;<muerto>[;<muertes>]...` (`SocketManager.java:150-162`, `Player.java:2336-2366`). Colores en hex o `-1`. Accesorios: 5 ids de plantilla en hex separados por `,` (arma, sombrero, capa, mascota, escudo). Máximo 5 personajes por cuenta (`GameClient.java:1921`).
- **Creación** C→S `AA<nombre>|<clase>|<sexo>|<c1>|<c2>|<c3>`, colores en **decimal** (`GameClient.java:1872-1931`). Sexo `0` masculino, `1` femenino. Respuestas: `AAK` + `ALK...`; `AAEa` nombre en uso **o inválido**; `AAEf` ya tienes 5; `AAEF` fallo de creación (`SocketManager.java:164-187`). Nombre aleatorio: C→S `AP` → `APK<nombre>` (`GameClient.java:1862-1868`).
- **Validación de nombre exacta del servidor** (`GameClient.java:1880-1919`), sobre el nombre en minúsculas: longitud 3 a 20; no contiene `modo`, `admin`, `putain`, `administrateur` ni `puta`; solo `a-z` y `-`; como máximo un `-`; sin tres letras iguales seguidas, contando solo letras (los guiones no cortan la racha: `aa-a` es inválido).
- **Clases**: 1 a 12 (lang `classes` → `G[id].n`, `G[id].sd` descripción corta) y las modernas de Demonis 21 Roublard, 22 Zobal, 23 Steamer, 24 Eliotrope, 25 Huppermage, 26 Ouginak, 27 Forgelance (`feature/modernclass/ModernClassRegistry.java:20-26`). Las modernas no están en lang: sus nombres y descripciones van en `packages/game-core/src/data/modernClasses.ts`. Ojo: el lang `es` trae textos en francés en muchas claves; los nombres en español de las clases modernas son una pregunta abierta (bajo).
- **Borrado** C→S `AD<id>|<respuestaSecreta>`; si el personaje tiene nivel ≥ 20 la respuesta debe coincidir con la secreta de la cuenta (espacios como `%20`); el cliente quita `|`, `\r`, `\n`, `\0` de la respuesta (P §3.3, `GameClient.java:1978-1992`). Éxito `ALK...`, error `ADE`. La pregunta secreta llega en el login como `AQ<texto>` (`AccountQueue.java:137`).

### Ampliaciones de contrato de este sprint

- **Ampliación de C4:** intenciones `createCharacter { name, classId, sex, colors: [number, number, number] }`, `deleteCharacter { characterId, secretAnswer }`, `requestRandomName {}` en `game-core/src/intents/account.ts` (si el sprint 04 ya las creó con otros nombres, se usan las suyas y se anota). Funciones puras `validateCharacterName(name): { ok: true } | { ok: false; reason: "length" | "forbiddenWord" | "charset" | "hyphens" | "tripleLetter" }` y selectores `selectServerList(state, lang)`, `selectCharacterList(state)`, `selectLoginError(state)`.
- **Ampliación de C7:** `mountActorPreview(parent: HTMLElement, look: ActorLook): { update(look: ActorLook): void; destroy(): void }` exportada por `@dc/world`, que reutiliza el render de actores del sprint 13 en un canvas pequeño. `@dc/ui` no la importa: la pantalla recibe un `renderPreview` por props y `apps/desktop` se lo pasa.
- **Ampliación de C8:** `useUiScale()` y `t()` exportados por `@dc/ui`.

## Entregables

| Ruta | Qué es |
|---|---|
| `packages/ui/src/tokens.css` | Tokens de color, espacio, radio, sombra, tipografía y capas (z-index) |
| `packages/ui/src/base.css` | Reset, fuente, foco visible, scrollbars del tema |
| `packages/ui/src/scale.ts` | Cálculo y publicación de `--ui-scale`, hook `useUiScale()` |
| `packages/ui/src/i18n/{index.ts,es.json}` | `t(key, params)` y textos de este sprint |
| `packages/ui/src/components/{Button,TextField,Checkbox,NumberInput,Gauge,Tooltip,Tabs,Window,Dialog,ContextMenu,List,ItemSlot}/` | Componente, `*.module.css`, `*.stories.tsx`, `index.ts` |
| `packages/ui/src/components/Window/WindowManager.tsx` | Orden z, ventana superior, `Esc`, posición persistida en `ui.layout` |
| `packages/ui/scripts/check-tokens.ts` | Falla si un `*.module.css` usa colores literales, `px` o `rem` |
| `packages/ui/.ladle/config.mjs` | Configuración del catálogo |
| `packages/ui/visual/catalog.spec.ts` | Playwright: una captura por historia |
| `packages/ui/test/*.test.tsx` | Tests de componente (Vitest + Testing Library) |
| `packages/game-core/src/intents/account.ts` | Intenciones de creación, borrado y nombre aleatorio |
| `packages/game-core/src/rules/characterName.ts` | `validateCharacterName` |
| `packages/game-core/src/selectors/preGame.ts` | Selectores de servidores, personajes y errores |
| `packages/game-core/src/data/modernClasses.ts` | Clases 21 a 27 (id, nombre, descripción corta) |
| `packages/world/src/preview/actorPreview.ts` | `mountActorPreview` |
| `apps/desktop/src/renderer/shell/` | `AppShell`, `PhaseRouter`, `GameLayout` (huecos para el mundo y el HUD) |
| `apps/desktop/src/renderer/screens/{Login,Queue,Nickname,ServerSelect,CharacterSelect,CharacterCreate,Loading}Screen.tsx` | Pantallas |
| `apps/desktop/e2e/visual/preGame.spec.ts` | Capturas de las pantallas en modo réplica |
| `apps/desktop/e2e/sprint15.spec.ts` | E2E de la app: login real hasta el mundo |
| `fixtures/scenarios/ui-pregame.jsonl` | Sesión grabada con el bot para el modo réplica |
| `docs/design-system.md` | Tokens, reglas de uso, inventario de componentes y estados |
| `sprints/reports/sprint-15.md` | Informe con capturas |

## Tareas

### T1: tokens, escala, base y comprobador de tokens (OPUS, fija el contrato visual que heredan todos los paneles)

- **Lectura:** `docs/CONTRACTS.md` §C8; este sprint, secciones «Maqueta aprobada» y «Paleta»; `docs/maquetas/README.md`; capturas `Demonis/docs/screenshots/hdv-moderne.png`, `mode-heros.png` y `classes-modernes.png`.
- **Pasos:**
  1. `tokens.css` en `:root`: la paleta de arriba; espacios `--space-1..8` = 4, 8, 12, 16, 24, 32, 48, 64 unidades lógicas; radios `--radius-s/m/l` = 3, 6, 12; tipografía `--font-ui`, tamaños `--fs-xs/s/m/l/xl/xxl` = 11, 12, 14, 16, 20, 28 y `--fw-bold: 700`; alturas de control `--h-control-s/m/l` = 24, 32, 44; sombras `--shadow-window` y `--shadow-popover`; capas `--z-world: 0`, `--z-hud: 10`, `--z-window: 100`, `--z-popover: 1000`, `--z-toast: 2000`; duraciones `--t-fast: 120ms`, `--t-med: 200ms`. Colores de canal de chat reservados para el sprint 16 con el prefijo `--c-chat-*`.
  2. `scale.ts`: calcula `--ui-scale` con la fórmula del contexto en `resize` (con `requestAnimationFrame`) y lo publica en `documentElement`. `useUiScale()` devuelve el valor actual.
  3. `base.css`: `box-sizing`, márgenes a cero, `font-family: var(--font-ui)`, `color: var(--c-text)`, foco visible con contorno de 2 unidades en `--c-accent`, scrollbars finas con `--c-parch-400` sobre `--c-parch-200`, `prefers-reduced-motion` anula transiciones.
  4. `check-tokens.ts`: recorre `packages/ui/src/**/*.module.css` y `apps/desktop/src/renderer/**/*.module.css` y falla con el fichero y la línea si encuentra `#hex`, `rgb(`, `hsl(` o un número seguido de `px`/`rem` fuera de `tokens.css` y `base.css`. Se añade a `pnpm check`.
  5. `docs/design-system.md`: tabla de tokens, reglas («ningún panel define colores ni tamaños fuera de los tokens», C8), estados obligatorios de todo componente interactivo (normal, hover, foco, pulsado, deshabilitado) y cómo añadir un token.
- **Checks nombrados:** `scale: computes 1 at 1280x800`, `scale: clamps to 0.75 and 2`, `check-tokens: rejects literal colors` (fixture con `color: #fff` que debe fallar) y `check-tokens: accepts token usage`.
- **Test primero:** no.

### T2: primitivas de formulario y medida (OPUS, criterio visual y accesibilidad que repetirán todos los paneles)

- **Lectura:** `docs/design-system.md` (T1); documentación de Base UI para `Checkbox`, `NumberField`, `Tooltip` y `Tabs`.
- **Pasos:** cada componente con sus estados, historias en Ladle (una por estado) y tests.
  1. `Button`: variantes `primary` (fondo `--c-accent`, texto `--c-text-inverse`, negrita), `confirm` (fondo `--c-accent-gold`, pastilla con radio `--radius-l`, como «Valider» de `classes-modernes.png`), `secondary` (fondo `--c-parch-400`, borde `--c-line`), `ghost` y `danger`; tamaños `s/m/l` con las alturas de control; icono opcional a la izquierda; `loading` muestra un indicador y bloquea clics; `disabled` con opacidad 0,5 y `aria-disabled`.
  2. `TextField`: etiqueta encima, campo blanco con borde `--c-line`, texto de ayuda o de error debajo en `--c-danger`, `type="password"` con botón de mostrar; `maxLength` y contador opcional.
  3. `Checkbox`: Base UI, caja de 16 unidades con marca en `--c-accent`, etiqueta clicable.
  4. `NumberInput`: Base UI `NumberField`, botones `−`/`+`, `min`, `max`, `step`, `Shift+flecha` = paso ×10, formato con separador de miles de espacio fino (`1 176`), nunca acepta valores fuera de rango (los recorta al perder el foco).
  5. `Gauge`: barra horizontal con `value`, `max`, color por token (`hp`, `energy`, `pods`, `xp`), icono opcional y etiqueta «PV 1 176 / 1 176»; variante `ring` circular (la usará el corazón del HUD del sprint 16) con el texto en dos líneas; `max = 0` pinta la barra vacía sin dividir por cero; rol `meter` con `aria-valuenow/min/max`.
  6. `Tooltip`: Base UI, retraso de apertura 120 ms y de cierre 180 ms (los de los retos de D §3.18), fondo `--c-wood-800`, texto `--c-text-inverse`, ancho máximo 320 unidades, admite contenido rico.
  7. `Tabs`: Base UI, pestaña activa en `--c-wood-800` con texto claro y pestaña inactiva en `--c-parch-400` (como «Effets / Conditions / Panoplie» de `hdv-moderne.png`), navegación con flechas.
- **Checks nombrados (Vitest + Testing Library):** `Button: does not fire onClick when disabled or loading`, `NumberInput: clamps to max on blur`, `NumberInput: shift+arrow steps by 10`, `Gauge: renders empty bar when max is 0`, `Gauge: exposes meter role with values`, `Tooltip: opens after 120ms on hover`, `Tabs: arrow keys move selection`, `TextField: shows error text with aria-invalid`.
- **Test primero:** no.

### T3: ventanas, menús, listas y huecos de objeto (OPUS, contrato de `<Window>` que usan todos los paneles, C8)

- **Lectura:** `docs/CONTRACTS.md` §C2 (`StoreKey "ui.layout"`) y §C8; documentación de Base UI `Dialog`, `ContextMenu`, `Menu`; documentación de `@tanstack/react-virtual`.
- **Pasos:**
  1. `Window` con la firma de C8 `<Window id title onClose>` más `width`, `height`, `footer?`, `resizable?` (por defecto no) y `initialPosition?` (por defecto centrada). Maqueta: cabecera de 36 unidades en `--c-wood-800`, título en negrita `--fs-l` y `--c-text-inverse`, botón cerrar cuadrado de 26 unidades en `--c-accent` con una X blanca, a 8 unidades del borde derecho (como `hdv-moderne.png`). Cuerpo en `--c-parch-200` con relleno `--space-4`; borde exterior de 2 unidades `--c-parch-50` y radio `--radius-l` en las esquinas superiores; sombra `--shadow-window`. Pie opcional con botones alineados a la derecha separados `--space-3`.
  2. Comportamiento: se arrastra por la cabecera y no puede salir del lienzo (al menos 40 unidades de cabecera visibles); la posición se guarda por `id` en `window.dc.store` con la clave `ui.layout` (si el puente no existe, por ejemplo en Ladle, se guarda en memoria); `role="dialog"`, `aria-labelledby` al título; al abrir, el foco va al primer control; `Esc` cierra la ventana superior.
  3. `WindowManager` (contexto React): pila de ventanas abiertas, la que recibe un clic pasa arriba (z a partir de `--z-window`), `closeTop()` para `Esc`.
  4. `Dialog` modal (Base UI) para confirmaciones: título, texto, botones «Cancelar» (`secondary`) y acción (`primary` o `danger`); bloquea el fondo con velo `--c-wood-950` al 60 %.
  5. `ContextMenu` (Base UI `ContextMenu`/`Menu`): se abre con clic derecho o por API (`openAt(x, y, items)` para usarlo desde el canvas del mundo); entradas con icono, separador, submenú, deshabilitadas con motivo en tooltip; navegación con teclado; fondo `--c-parch-50`, entrada activa `--c-accent-soft`.
  6. `List` virtualizada (`@tanstack/react-virtual`): `items`, `rowHeight` fijo en unidades lógicas (se convierte con `useUiScale()`), `renderRow`, selección simple o múltiple con teclado (flechas, `Inicio`, `Fin`, `Espacio`), filas alternas `--c-parch-300`/`--c-parch-400`, seleccionada `--c-accent-soft`; estados `empty` (texto centrado `--c-text-muted`), `loading` (tres filas esqueleto) y `error` (texto `--c-danger` con botón «Reintentar»). Debe aguantar 10 000 filas sin perder fluidez.
  7. `ItemSlot`: casilla cuadrada de 44 unidades (tamaño `s` 32, `l` 64), fondo `--c-parch-300`, borde interior `--c-line`; muestra icono (URL que recibe por props), cantidad abajo a la derecha si es mayor que 1, marco de rareza con los colores de D §3.15 (Común `#FFFFFF`, Raro `#0070DD`, Épico `#A335EE`, Legendario `#FF8000`, como tokens `--c-rarity-*`), estados vacío, hover, seleccionado, deshabilitado y «arrastrando»; admite `draggable` con `onDragStart/onDrop` (datos en `application/x-dc-item`).
- **Checks nombrados:** `Window: drag keeps header inside canvas`, `Window: persists position under ui.layout`, `WindowManager: click brings window to top`, `WindowManager: Escape closes top window only`, `ContextMenu: openAt renders items at position`, `ContextMenu: disabled item does not fire`, `List: renders only visible rows for 10000 items`, `List: keyboard selection with arrows and space`, `List: shows empty, loading and error states`, `ItemSlot: shows quantity only above 1`, `ItemSlot: rarity frame uses token per tier`.
- **Test primero:** no.

### T4: catálogo Ladle y harness de capturas (SONNET, herramienta mecánica con salida verificable; sin criterio visual)

- **Lectura:** `docs/TESTING.md` (fila «Visual»); documentación de Ladle (configuración y `ladle build`); documentación de Playwright (`toHaveScreenshot`).
- **Pasos:**
  1. Añadir `@ladle/react` con versión exacta. Scripts en `packages/ui/package.json`: `catalog` (`ladle serve`), `catalog:build` (`ladle build`), `test:visual` (build del catálogo, servidor estático y `playwright test -c visual/playwright.config.ts`).
  2. `.ladle/config.mjs`: importa `tokens.css` y `base.css` en un `Provider` global que fija `--ui-scale` a 1 y monta `WindowManager`.
  3. `visual/catalog.spec.ts`: lee la lista de historias de `meta.json` que genera `ladle build`, abre cada una a 1280×800 con `?mode=preview`, espera `document.fonts.ready` y la ausencia de animaciones (`prefers-reduced-motion: reduce`) y hace `toHaveScreenshot("<historia>.png", { maxDiffPixelRatio: 0.002 })`.
  4. Las capturas aprobadas van a `packages/ui/visual/__screenshots__/`. Solo se actualizan con `--update-snapshots` y justificación en el informe (TESTING, «Reglas para los tests»).
  5. Añadir `test:visual` de `@dc/ui` a la tarea `test:ui` de la raíz.
- **Checks nombrados:** `pnpm --filter @dc/ui catalog:build` termina con código 0; `pnpm --filter @dc/ui test:visual` lista una prueba por historia y pasa; una historia de prueba con un color cambiado a propósito hace fallar el test (se deshace y se pega la salida en el informe).
- **Test primero:** no.

### T5: núcleo de las pantallas previas al juego (SONNET, intenciones y reglas con formato exacto)

- **Lectura:** este sprint, «Datos de protocolo que necesitan las pantallas»; `docs/CONTRACTS.md` §C3 y §C4; `packages/game-core/src/intents/` (lo que dejó el sprint 04); `docs/research/01-protocolo.md` §3.2 y §3.3.
- **Pasos:**
  1. `validateCharacterName(name)` con las reglas exactas del servidor (`GameClient.java:1880-1919`), aplicada al nombre en minúsculas. Devuelve el primer motivo que falle en este orden: `length`, `forbiddenWord`, `charset`, `hyphens`, `tripleLetter`.
  2. Intenciones en `intents/account.ts` (si el sprint 04 ya las tiene, solo se añaden los tests que falten):
     - `createCharacter { name, classId, sex, colors }` emite `AA<nombre>|<clase>|<sexo>|<c1>|<c2>|<c3>` con colores **decimales** y `-1` para «sin color». Rechaza localmente (`IntentResult { ok:false }`) si el nombre no pasa `validateCharacterName`, si `classId` no está en `1..12 ∪ 21..27`, si `sex ∉ {0,1}` o si ya hay 5 personajes en `ALK`.
     - `deleteCharacter { characterId, secretAnswer }` emite `AD<id>|<respuesta>`, con la respuesta sin `|`, `\r`, `\n`, `\0` y los espacios como `%20`.
     - `requestRandomName {}` emite `AP`.
  3. Parsers que falten (comprobar antes en `PACKET_TABLE` con `grep -n '"AAE\|"APK\|"ADE\|"AQ' packages/protocol/src`): `char.created` (`AAK`), `char.createError` (`AAE<c>` con `c ∈ a f F n`), `account.randomName` (`APK<nombre>`), `char.deleteError` (`ADE`), `account.secretQuestion` (`AQ<texto>`). Cada uno con su línea Java en comentario (C3) y su caso golden.
  4. Reducer: guarda `account.secretQuestion`, `account.lastCreateError`, `account.randomName`.
  5. Selectores en `selectors/preGame.ts`: `selectServerList(state, lang)` devuelve `{ id, name, state: "offline"|"online"|"starting", canEnter, characters }[]` ordenada por «tiene personajes» y luego por nombre; `selectCharacterList(state)` devuelve `{ id, name, level, gfx, colors: [n|null, n|null, n|null], accessories: number[], merchant, serverId, dead }[]` con colores ya pasados de hex a número; `selectLoginError(state)` devuelve `{ code, i18nKey, params }` para todos los códigos de la tabla del contexto.
  6. `data/modernClasses.ts` con los ids 21 a 27 y nombres provisionales (ver «Preguntas abiertas»).
- **Checks nombrados:** `validateCharacterName: accepts "aeren" and "bou-ftou"`, `validateCharacterName: rejects "aa-a" as tripleLetter`, `validateCharacterName: rejects "ab" as length`, `validateCharacterName: rejects "superadmin" as forbiddenWord`, `validateCharacterName: rejects "a-b-c" as hyphens`, `createCharacter: emits decimal colors`, `createCharacter: refuses sixth character locally`, `deleteCharacter: strips separators and encodes spaces`, `selectServerList: names from SR and fallback`, `selectLoginError: maps AlEk with days hours minutes`, golden `account/create-ok.jsonl`.
- **Test primero:** sí (interpreta reglas del servidor).

### T6: shell, login, cola, apodo y servidores (OPUS, primer uso real del sistema de diseño; fija la estética de las pantallas)

- **Lectura:** `docs/design-system.md`; `docs/ARCHITECTURE.md` §«Flujo de datos de una sesión»; `docs/CONTRACTS.md` §C4 (`phase`) y §C8; este sprint, «Maqueta aprobada» y «Datos de protocolo»; capturas `docs/maquetas/capturas/15-login-*.webp` y `15-servidores-*.webp`; CSS de `#scr-login` y `#scr-srv` en `docs/maquetas/fuente/template.html`.
- **Pasos:**
  1. `AppShell`: monta `WindowManager`, aplica la escala y renderiza `PhaseRouter` para la sesión activa (`useActiveSession(s => s.phase)`). `idle`/`login`/`closed` → `LoginScreen`; `queue` → `QueueScreen`; nickname pendiente (`AlEr`) → `NicknameScreen`; `serverPick` → `ServerSelectScreen`; `charPick` → `CharacterSelectScreen`; `entering` → `LoadingScreen`; `world` → `GameLayout`. El shell no conoce paquetes.
  2. `GameLayout` (solo estructura, según el HUD v8 aprobado de `docs/maquetas/`): el canvas del mundo arriba a todo el ancho, 1280×650 unidades (lo monta `apps/desktop` con `WorldView.mount`, C7), y el hueco `hud-bottom` de 1280×150 debajo; sobre el canvas, una capa superpuesta que deja pasar los clics al mundo salvo donde haya un panel, con dos zonas con nombre: `hud-left` (abajo a la izquierda, para el chat flotante del sprint 16) y `hud-right` (lado derecho, para el panel Héroes del sprint 19). Las ventanas (`WindowManager`) van encima de esa capa. Sin contenido visual propio salvo el fondo `--c-wood-950`.
  3. Maqueta común de las pantallas previas (lienzo 1280×800): fondo `--c-wood-950` con un degradado radial más claro en el centro y una rueda dentada decorativa de 900 unidades al 8 % de opacidad que gira (240 s por vuelta; quieta con `prefers-reduced-motion`). Ventana a 40 unidades de los lados, 58 arriba y 34 abajo, fondo `--c-parch-50`, borde de 3 unidades `--c-wood-600`, radio 18, filete interior de 4 unidades `--c-parch-200` y sombra `--shadow-window`. Pestaña de título centrada que sobresale 30 unidades por arriba: alto 46, relleno lateral 46, fondo `--c-wood-600`, texto de 19 en negrita `--c-text-inverse` («Conexión», «Elige servidor», «Tus personajes», «Crea tu personaje»). Botones del pie en pastilla: secundario (`--c-parch-400`, borde 3 `--c-wood-600`, alto 50) y principal grande (degradado de `--c-accent-soft` a `--c-accent-gold`, texto blanco de 21, alto 58). Versión del cliente (`window.dc.version`) en `--c-text-muted` bajo la ventana.
  4. `LoginScreen` (capturas `15-login-*`): a la izquierda, carrusel de 760 unidades de ancho con las ilustraciones de `loadingbanners/` (marco de 5 unidades `--c-wood-600`, flechas redondas a los lados, puntos de página abajo, paso automático que se para al pasar el ratón); a la derecha, columna con el logo de texto «Pippop» (66 unidades, `--c-accent-soft` con contorno `--c-wood-600`) y el subtítulo «Servidor retro de Dofus»; bajo él, la tarjeta «Conéctate» con `TextField` «Cuenta» (regex del servidor `[a-zA-Z0-9_@.-]`, mínimo 3, `P §2.1`), `TextField` «Contraseña» con botón de mostrar (máximo 32 caracteres: el cifrado `#1` indexa la clave de 32, P §2.2), `Checkbox` «Recordar la cuenta» (solo guarda el nombre en `settings`; la contraseña la guarda el sprint 19 con `safeStorage`) y botón principal «Conectar» de ancho completo. Debajo, los enlaces «Crear una cuenta» y «¿Has olvidado la contraseña?» (abren la web del servidor si está configurada; si no, un aviso). Abajo del todo, una línea de estado del servidor de login con su punto (`--c-ok` en línea, `--c-danger` sin respuesta) y la dirección (`127.0.0.1:1135`). Estados: **normal**; **conectando** (botón en `loading`, campos deshabilitados); **error** (banda `--c-danger` dentro de la tarjeta, sobre los campos, con el texto de `selectLoginError`; el foco vuelve a la contraseña); **cuenta baneada** (misma banda con el texto de `AlEb` o `AlEk`); **cola** (la tarjeta pasa a «En la cola»: «Posición en la cola» con el número grande, barra de progreso, «Entrarás en cuanto quede un hueco en el servidor» y botón «Cancelar»); **servidor caído** (`LinkStatus "error"` antes de `HC`: banda «No se puede conectar con el servidor de login (127.0.0.1:1135)», línea de estado en rojo y el botón cambia a «Reintentar»); **deshabilitado** (botón inactivo si cuenta o contraseña tienen menos de 3 caracteres). `Enter` envía.
  5. `QueueScreen`: es el estado «cola» de la tarjeta del login (paso 4), no una pantalla aparte; el componente existe para el `PhaseRouter` y reutiliza la misma ventana.
  6. `NicknameScreen`: explicación breve, `TextField` «Apodo», botón «Aceptar»; errores `AlEr` («El apodo no puede ser igual al nombre de cuenta») y `AlEs` («Apodo ya usado o no permitido»).
  7. `ServerSelectScreen` (capturas `15-servidores-*`): arriba, filtros en pastilla «Todos N» y «Con personajes N» y, a la derecha, «Cuenta <nombre>». Una fila de cartas de 176×352 unidades con 18 de separación: arte del servidor (`clips/artworks/servers/<id>.swf`, alto 222, marco `--c-wood-600`) con su nombre en una placa `--c-wood-600` que lo pisa; debajo, el estado con punto (`--c-ok` en línea, `--c-accent-gold` parpadeante arrancando, `--c-danger` apagado), la población en pastilla (de `completitud`: «Recomendado», «Media», «Elevado», «Completo») y «N personajes». Un servidor apagado o lleno se pinta en gris con una franja «Apagado»/«Completo»/«Arrancando…» sobre el arte y no se puede elegir (motivo en tooltip). La elegida sube 6 unidades con borde `--c-accent` y halo `--c-accent-soft`. Bajo la fila, detalle del servidor elegido: nombre en `--c-accent-gold`, insignias y descripción (texto de lang `servers`), y a la derecha «Tus personajes aquí» con un retrato redondo, nombre y nivel de cada uno. Pie: «Desconectar» (secundario), pista «Doble clic o Intro sobre un servidor para entrar» y «Jugar» (principal). Si solo hay un servidor en línea con personajes, se preselecciona (no se entra solo: el sprint 19 decide el auto-avance de los héroes). Estados vacío (cuenta nueva: Pippop preseleccionado y «Aún no tienes personajes»), cargando y error (`AXEr`, `AXEd`, `AXEf`). Pippop usa el arte del servidor 2.
  8. Tests de componente con un `SessionState` de prueba y capturas en modo réplica (T8 deja el escenario): `pregame-login-normal.png`, `pregame-login-error.png`, `pregame-login-loading.png`, `pregame-servers.png`.
- **Checks nombrados:** `PhaseRouter: renders screen for each phase`, `LoginScreen: disables submit under 3 chars`, `LoginScreen: shows AlEf message and focuses password`, `LoginScreen: Enter submits`, `LoginScreen: queue state shows position and cancel`, `ServerSelectScreen: disabled card shows reason tooltip`, capturas aprobadas en `apps/desktop/e2e/visual/__screenshots__/`, comparadas a ojo con `docs/maquetas/capturas/15-login-*` y `15-servidores-*` (diferencias aceptadas en el informe).
- **Test primero:** no.

### T7: selección, creación y borrado de personaje con vista previa (OPUS, pantalla con más estados y maqueta aprobada `docs/maquetas/capturas/15-creacion.webp`)

- **Lectura:** capturas `docs/maquetas/capturas/15-personajes-*.webp` y `15-creacion.webp`; CSS y script de `#scr-pj` y `#scr-crear` en `docs/maquetas/fuente/template.html` (paletas `PAL`, tinte de `pjDraw`); `docs/design-system.md`; este sprint, «Maqueta aprobada» y «Datos de protocolo»; API de actores del sprint 13 (`packages/world/src/actors/`, informe `sprints/reports/sprint-13.md`).
- **Pasos:**
  1. `mountActorPreview(parent, look)` en `@dc/world`: crea un `Application` Pixi pequeño (fondo transparente), dibuja el actor con el render del sprint 13 mirando a la dirección 1 (sureste) en animación estática, centrado y escalado para ocupar el 80 % de la altura; `update(look)` cambia colores y accesorios sin recrear la aplicación; `destroy()` libera la GPU. Si los assets del gfx no existen, dibuja la silueta del gfx 10 (feca) gris y no lanza.
  2. `CharacterSelectScreen` (capturas `15-personajes-*`): arriba, la pastilla del servidor (retrato, nombre «Pippop» y «servidor») y a la derecha «N / 5 personajes». Fila de 5 ranuras de 204×470 unidades con 20 de separación. Cada ranura: el muñeco del personaje con sus colores y accesorios (`mountActorPreview`, 290 de alto, sobre una sombra elíptica; el elegido flota arriba y abajo), placa del nombre en `--c-wood-600`, «Nivel N» y el nombre de la clase. Insignias arriba a la izquierda: «Mercante» (`--c-accent-gold`) si `merchant` y «Muerto» (`--c-wood-950`) si `dead`, con el muñeco en gris. Seleccionada: sube 6 unidades, borde `--c-accent`, fondo `--c-parch-100` y halo. Las ranuras libres son una tarjeta punteada con un `+` naranja y «Crear personaje». Pie: «Cambiar de servidor» (secundario), pista «Doble clic en un personaje para jugar», «Borrar» (`danger`) y «Jugar» (principal, deshabilitado sin selección o con personaje muerto). Estados: vacío (cuenta nueva: 5 ranuras «Crear personaje», la primera resaltada), cargando (esqueletos en las ranuras) y error (`ASE`: «Ese personaje no pertenece a la cuenta»).
  3. Borrado: `Dialog` «¿Borrar a <nombre>?»; si el nivel es ≥ 20 muestra la pregunta secreta recibida en `AQ` y un `TextField` para la respuesta; botón `danger` «Borrar». Error `ADE`: «Respuesta incorrecta».
  4. `CharacterCreateScreen` (captura `15-creacion`; aprobada 10/10, sin elementos de otros juegos): ventana común con la pestaña «Crea tu personaje» y botón de cerrar redondo de 40 unidades en `--c-accent` en la esquina superior derecha (vuelve a personajes). **Izquierda** (330 de ancho): dos botones de sexo redondos de 54 unidades (`--c-info` masculino, `--c-female` femenino; el elegido crece y lleva aro `--c-accent`); grupo «Clases de Dofus» con los medallones de las 12 clases y grupo «Clases de Demonis» con las 7 modernas, en rejilla de 5 columnas; cada medallón es un círculo con borde `--c-wood-500`, la cara de la clase y su nombre en tooltip; el elegido con borde `--c-accent` y halo. **Centro** (470 de ancho): el muñeco teñible de la clase y sexo elegidos a 400 unidades de alto, con `mountActorPreview`, sobre un pedestal elíptico; flechas redondas de 46 unidades a los lados para girarlo por las 8 direcciones, con 8 puntos que marcan la actual; debajo, el nombre de la clase en 30 negrita `--c-wood-600`. El centro de la pantalla es el muñeco, no la ilustración. **Derecha** (360 de ancho): tarjeta de la clase con su nombre en `--c-accent-gold`, la etiqueta de origen («Dofus» o «Demonis»), el rol, la descripción corta (lang `G[id].sd` o `modernClasses.ts`), la dificultad en tres rombos y la ilustración de la clase recortada a la derecha con un degradado de máscara; debajo, la tarjeta «Colores»: tres filas («Color 1», «Color 2», «Color 3»), cada una con un botón de color original (aspa `--c-danger`, vale `-1`), 8 muestras fijas de 22 unidades (las paletas `PAL` de la maqueta) y un botón redondo de reinicio; nota «El aspa roja deja el color original de la clase. Cada clase reparte sus tres zonas a su manera: pruébalas sobre el personaje.». Cambiar un color repinta el muñeco al momento con el tinte por zonas (`pixel = k + (w_z - k) * color_z / 255`). **Pie:** «Volver» (secundario), campo «Nombre del personaje» con la etiqueta encima y un botón de dado que envía `requestRandomName`, y «Crear» (principal). El selector HSV queda fuera de este sprint (ver «Preguntas abiertas»).
  5. Estados de la creación: **normal**; **nombre inválido** (texto de error bajo el campo según el motivo de `validateCharacterName`, «Validar» deshabilitado); **enviando** («Validar» en `loading`); **error del servidor** (`AAEa` «Nombre ya usado o no válido», `AAEf` «Ya tienes 5 personajes», `AAEF` «No se ha podido crear el personaje»); **sin assets de clase** (retrato con la inicial de la clase sobre `--c-wood-600`).
  6. Retratos de clase: `assets-out/demonis/classes/<id>.webp` vía `@dc/assets-runtime` (A §5, «classes/ 19 JPG»). Si el pipeline aún no los produce, se usa el estado «sin assets» y se anota en `docs/backlog.md`.
  7. Capturas: `pregame-characters.png`, `pregame-characters-empty.png`, `pregame-create.png`, `pregame-create-error.png`, `pregame-delete-dialog.png`, comparadas a ojo con `docs/maquetas/capturas/15-personajes-*` y `15-creacion` (diferencias aceptadas anotadas en el informe).
- **Checks nombrados:** `CharacterSelectScreen: play disabled for dead character`, `CharacterSelectScreen: double click plays`, `DeleteDialog: asks secret answer from level 20`, `CharacterCreateScreen: validate disabled while name invalid`, `CharacterCreateScreen: reset color sets -1`, `CharacterCreateScreen: random name fills field from APK`, `actorPreview: update does not recreate application`, `actorPreview: missing gfx draws placeholder`, capturas aprobadas.
- **Test primero:** no.

### T8: escenario de réplica y e2e de la app (SONNET, grabación y test sin criterio visual)

- **Lectura:** `docs/TESTING.md` (modo réplica y servidor de pruebas); `tools/bot` (sprints 03 y 04: comandos de grabación); `docs/CONTRACTS.md` §C9.
- **Pasos:**
  1. Grabar con el bot contra Demonis local `fixtures/scenarios/ui-pregame.jsonl`: login de `dctest1`, lista de servidores, lista con al menos un personaje, `AS` y llegada al mundo. Anonimizado según C9.
  2. Variantes derivadas a mano del mismo fichero (sin red), en `fixtures/scenarios/`: `ui-pregame-badpass.jsonl` (respuesta `AlEf`), `ui-pregame-empty.jsonl` (`ALK86400000|0`) y `ui-pregame-create-error.jsonl` (`AAEa`). Cada línea modificada lleva el comentario de su origen en el informe.
  3. `apps/desktop/e2e/visual/preGame.spec.ts`: arranca la app con `--replay <escenario>` y toma las capturas que piden T6 y T7 (umbral `maxDiffPixelRatio: 0.002`).
  4. `apps/desktop/e2e/sprint15.spec.ts` contra el servidor real: escribe cuenta y contraseña de `dctest1` en `LoginScreen`, elige el servidor, elige el personaje y espera `data-phase="world"` en el shell; después vuelve al estado inicial con `resetCharacter()` (sprint 04).
- **Checks nombrados:** `pnpm test:ui -- sprint15` con 1 passed; `preGame.spec.ts` con todas las capturas en verde; `pnpm check` en verde.
- **Test primero:** no.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| `scale: computes 1 at 1280x800` | `packages/ui/test/scale.test.ts` | Fórmula de escala |
| `check-tokens: rejects literal colors` | `packages/ui/test/checkTokens.test.ts` | Regla de tokens |
| Tests de componente de T2 y T3 | `packages/ui/test/*.test.tsx` | Comportamiento y accesibilidad |
| Capturas del catálogo | `packages/ui/visual/catalog.spec.ts` | Una por estado de componente |
| `validateCharacterName: *` | `packages/game-core/test/characterName.test.ts` | Reglas exactas del servidor |
| `createCharacter: *`, `deleteCharacter: *` | `packages/game-core/test/intents/account.test.ts` | Formato de `AA` y `AD` |
| Golden `account/*` | `packages/protocol/test/golden` | `AAK`, `AAE*`, `APK`, `ADE`, `AQ` |
| Capturas de pantallas | `apps/desktop/e2e/visual/preGame.spec.ts` | Login, servidores, personajes, creación, borrado |
| `sprint15 login to world` | `apps/desktop/e2e/sprint15.spec.ts` | Flujo real con Demonis |

## Criterios de aceptación

```bash
pnpm check                              # verde, incluye check-tokens
pnpm --filter @dc/ui test:visual        # una prueba por historia, todas en verde
pnpm test:ui -- preGame                 # capturas de pantallas aprobadas
pnpm test:ui -- sprint15                # 1 passed contra Demonis local
```

El informe incluye las capturas aprobadas de las pantallas y su comparación con las maquetas aprobadas de `docs/maquetas/capturas/15-*`.

## Fuera de alcance

- HUD, chat, minimapa y barras (sprint 16).
- Panel Héroes, varias cuentas y contraseñas recordadas con `safeStorage` (sprint 19).
- Cambio de personaje sin contraseña con `HS` (sprint 19, al cambiar la cuenta de un héroe; aquí «Cambiar de servidor» solo vuelve a la lista).
- Opciones, atajos generales e i18n completo (sprint 30).
- Arrastrar ventanas entre monitores o ventanas separadas del sistema operativo.

## Trampas conocidas

- **CSP y Vite en desarrollo:** Vite inyecta `<style>` en modo dev y la CSP `default-src 'self'` lo bloquea. Para `pnpm dev`, la CSP de desarrollo añade `style-src 'self' 'unsafe-inline'`; la de producción no. Los estilos que pone React con la prop `style` y `setProperty` no los bloquea la CSP.
- **Escala y virtualización:** `@tanstack/react-virtual` mide en px reales. Convertir `rowHeight` con `useUiScale()` y recalcular al cambiar la escala, o las filas se solapan tras redimensionar.
- **Colores de `ALK` en hex y de `AA` en decimal:** el mismo color viaja en dos bases distintas. `-1` significa «sin color» en ambos.
- **Nombre inválido devuelve `AAEa`**, el mismo código que «nombre en uso»: la validación local evita la mayoría de casos, pero el texto debe cubrir los dos.
- **El lang `es` trae textos en francés** en muchas claves (es el contenido real, A §5.2). Las pantallas usan `es.json` propio; del lang solo se toman nombres de servidor y de clase.
- **La contraseña no puede pasar de 32 caracteres** (el cifrado `#1` indexa la clave `HC` de 32). Limitar el campo, no truncar en silencio.
- Las capturas dependen de la fuente del sistema: son por plataforma (el cliente es multiplataforma; basta una para cerrar el sprint) y el informe anota la versión de Chromium de Electron.

## Preguntas abiertas

| # | Pregunta | Impacto (alto/bajo) | Opción provisional |
|---|---|---|---|
| 1 | Nombres en español de las clases modernas (Roublard, Zobal, Steamer, Eliotrope, Huppermage, Ouginak, Forgelance) | Bajo | Tymador, Zobal, Steamer, Selotrop, Hipermago, Uginak, Forjalanza; se cambian en `modernClasses.ts` |
| 2 | ¿Fuente propia (por ejemplo una OFL empaquetada en local) en vez de la pila del sistema? | Bajo | Pila del sistema `Verdana, Tahoma, "DejaVu Sans"` |
| 3 | Valores definitivos de `--c-text`, `--c-text-muted`, `--c-danger` y `--c-ok` (no salen de captura) | Firmada (usuario, 20-oct-2026) | Los de la maqueta aprobada: `#2E2A22`, `#6B6352`, `#9B2A1F` y `#3E9B3A`, más los tokens nuevos de la tabla «Paleta» |
| 4 | ¿Ladle o Storybook para el catálogo? | Bajo | Ladle |
| 5 | Estilo y maquetas de login, servidores, personajes y creación | Firmada (usuario, 17-oct-2026) | Las de `docs/maquetas/` (v3 a v6): cliente Flash de Dofus rehecho con sus assets, marca Pippop, muñeco teñible en el centro de la creación y paletas fijas de 8 colores por zona |
| 6 | ¿Selector HSV además de las paletas fijas en la creación? | Bajo | No en este sprint; las paletas fijas de la maqueta bastan. Si se pide, va al sprint 30 (ajustes) |
| 7 | Población de la pastilla de servidor: Demonis manda siempre completitud `110` en `AH` (`Server.java:40-45`), que no es ninguno de los niveles del Flash | Bajo | Valores 0 a 4 tal cual (3 cuenta como «Elevada», 4 es «Completo»); cualquier otro, «Recomendado» (`apps/desktop/src/renderer/screens/servers.ts`) |
| 8 | Nombre y texto del servidor 2: el lang dice «Demonis» y la marca es Pippop | Bajo | Sustitución de marca en la app (`SERVER_OVERRIDES` de `shell/services.ts`): «Pippop» y el texto de la maqueta; el resto de servidores, del lang `SR[id].n` y `SR[id].d` |
