HECHO

# Sprint 15: sistema de diseño, shell y pantallas previas al juego

Estado: **HECHO** (21-oct-2026). Hechas T1 a T8 y la revisión final; los cuatro criterios de aceptación pasan. El cliente es multiplataforma (decisión del usuario del 21-oct-2026): las capturas aprobadas de Linux bastan y las de Windows y macOS se generan cuando se trabaje allí. Desde el 21-oct-2026 hay `assets-out` en esta máquina y las pantallas se ven con sus ilustraciones y muñecos (sección «Assets»).

**Dependencias.** 03, 04, 12 y 13 están en `PARCIAL` solo por la comparación con el cliente Flash y
por pasadas del pipeline o medidas con GPU; 06 y 07 en `HECHO`. El usuario aceptó empezar así el
20-oct-2026 («acepto seguir y que conste en el informe»). Nada de T1 a T5 usa lo que les falta.

| Tarea | Ejecutor | Rama y commit | Estado |
|---|---|---|---|
| T1 tokens, escala, base y comprobador | orquestador (Opus 5.5) | `main`, `client: sprint-15: T1 tokens, escala, base y check-tokens` | HECHO |
| T2 primitivas de formulario y medida | orquestador (Opus 5.5) | `main`, `client: sprint-15: T2 primitivas de formulario y medida` | HECHO (capturas en T4) |
| T3 ventanas, menús, listas y huecos | orquestador (Opus 5.5) | `main`, `client: sprint-15: T3 ventanas, menús, listas y huecos de objeto` | HECHO (capturas en T4) |
| T4 catálogo Ladle y capturas | orquestador (Opus 5.5) | `main`, `client: sprint-15: T4 catálogo Ladle y capturas del catálogo` | HECHO |
| T5 núcleo de las pantallas previas | `s15_t5` (Sonnet 5.5) | worktree `worktree-agent-a198f708cd194b734` (`6a03cf9`), traído a `main` con cherry-pick | HECHO |
| T6 shell, login, cola, apodo y servidores | orquestador (Opus 5.5) | `main`, `client: sprint-15: T6 shell, login, cola, apodo y servidores` | HECHO (capturas en modo réplica con T8) |
| T7 personajes, creación y borrado | orquestador (Opus 5.5) | `main`, `client: sprint-15: T7 personajes, creación y borrado con vista previa` | HECHO (capturas en modo réplica con T8) |
| T8 escenario de réplica y e2e | orquestador (Opus 5.5) | `main`, `client: sprint-15: T8 escenario de réplica, capturas y e2e` | HECHO (capturas `-linux`) |

## T1: tokens, escala, base y comprobador de tokens

Entregables: `packages/ui/src/{tokens.css,base.css,scale.ts}`, `packages/ui/scripts/check-tokens.ts`,
`docs/design-system.md`, tests `packages/ui/test/{scale,checkTokens}.test.ts` con fixtures en
`packages/ui/test/fixtures/check-tokens/{bad,good}/`.

1. **Tokens.** La paleta del sprint (con los tokens nuevos de la maqueta aprobada) más espacios,
   radios, bordes `--bw-1..3`, tipografía, alturas de control, sombras, capas y tiempos. Todas las
   medidas en unidades lógicas (`calc(N * var(--u))`). Añadidos que no estaban en la tabla y que
   piden las maquetas: `--c-wood-900` (centro del degradado de las pantallas previas, `#3A352B` de
   `#stage`), `--c-pods` (igual que la energía, como dice la tabla), `--c-hp-ring-light/dark` (el
   degradado del corazón), `--c-rarity-*` (D §3.15, para `ItemSlot` de T3), `--c-white`, brillos
   `--c-light-*`, sombras `--c-shade-*`, `--c-veil` (velo del `Dialog`), `--radius-pill`,
   `--shadow-raised` y `--bevel` (los relieves de los botones de la maqueta). `--c-xp` (`#5F8FBF`)
   es provisional: la maqueta del HUD (sprint 16) lo fija. Los colores de chat quedan reservados con
   el prefijo `--c-chat-*` (comentario en `tokens.css`).
2. **Escala.** `computeUiScale` (fórmula pura), `startUiScale(window)` (cálculo en `resize` con
   `requestAnimationFrame`, `setProperty` en `documentElement`), `setUiScale` (escala fija para el
   catálogo y los tests) y `useUiScale()` sobre `useSyncExternalStore`.
3. **Base.** `box-sizing`, márgenes a cero, `--font-ui`, `--c-text`, foco visible de `--bw-2` en
   `--c-accent`, scrollbars finas del tema y `prefers-reduced-motion` que anula transiciones y
   animaciones. Los `!important` de ese bloque llevan una supresión de Biome con motivo.
4. **Comprobador.** Recorre `packages/ui/src` y `apps/desktop/src/renderer`; falla con
   `fichero:línea` ante colores (`#hex`, `rgb(`, `hsl(` y el resto de funciones de color) en
   valores de declaración, y ante `px` o `rem` en cualquier parte. No confunde un selector `#id` con
   un color e ignora `url(...)` y los comentarios. Va en `pnpm check` justo después de Biome.

```
$ pnpm exec tsx packages/ui/scripts/check-tokens.ts packages/ui/test/fixtures/check-tokens/bad
packages/ui/test/fixtures/check-tokens/bad/Bad.module.css:3: color literal "#fff"; usa un token
packages/ui/test/fixtures/check-tokens/bad/Bad.module.css:4: medida en px/rem "4px"; usa un token
packages/ui/test/fixtures/check-tokens/bad/Bad.module.css:8: color literal "rgb("; usa un token
packages/ui/test/fixtures/check-tokens/bad/Bad.module.css:9: medida en px/rem "1.5rem"; usa un token
check-tokens: 4 infracciones en 1 ficheros
exit=1

$ pnpm exec vitest run --project ui
 ✓ |ui| test/checkTokens.test.ts (3 tests)
 ✓ |ui| test/smoke.test.ts (1 test)
 ✓ |ui| test/scale.test.ts (2 tests)

$ pnpm check
check-tokens: 0 módulos CSS sin colores ni px/rem literales
 Test Files  128 passed (128)
      Tests  815 passed (815)
```

## T2: primitivas de formulario y medida

Dependencias nuevas (versión exacta, última estable con al menos 2 semanas el 20-oct-2026, apuntadas
en `docs/versions.md`): `@base-ui/react` 1.8.0, y para los tests `@testing-library/react` 16.3.3,
`@testing-library/dom` 10.4.2, `@testing-library/user-event` 14.6.7 y `jsdom` 30.1.2. El proyecto
`ui` de `vitest.workspace.ts` pasa a jsdom e incluye `*.test.tsx` (con `test/setup.ts`, que
desmonta entre tests).

Componentes en `packages/ui/src/components/<Nombre>/` (componente, `*.module.css`, `*.stories.tsx`,
`index.ts`), exportados por `@dc/ui`:

| Componente | Notas |
|---|---|
| `Button` | `primary`, `confirm` (pastilla de la maqueta, degradado `--c-accent-soft` a `--c-accent-gold`, borde de 3 `--c-wood-600`), `secondary`, `ghost`, `danger`; `s/m/l`; icono; `loading` (indicador, `aria-busy`); `disabled` con `aria-disabled` y sin quitarlo del orden de foco; `block` para el ancho completo de «Conectar» |
| `TextField` | etiqueta encima, fondo `--c-field` (la maqueta manda sobre «campo blanco»), error con `aria-invalid` y `aria-describedby`, contraseña con «Mostrar»/«Ocultar», contador y hueco `action` (el dado de T7) |
| `Checkbox` | Base UI; caja de 16 unidades, marca `--c-accent`, etiqueta clicable |
| `NumberInput` | Base UI `NumberField`; `largeStep = step × 10` para `Shift`; recorta al perder el foco; formato `fr-FR` (espacio fino U+202F: «1 176») |
| `Gauge` | barra (`hp`, `energy`, `pods`, `xp`) y `ring` (SVG con el texto en dos líneas); `role="meter"` con `aria-valuenow/min/max/text`; `max <= 0` pinta vacía |
| `Tooltip` | Base UI; abre a 120 ms y cierra a 180 ms en el disparador; fondo `--c-wood-800`, ancho máximo 320; `open` para fijarlo en el catálogo |
| `Tabs` | Base UI con `activateOnFocus`: las flechas cambian la pestaña activa; activa `--c-wood-800`, inactiva `--c-parch-400` |

También `i18n/{index.ts,es.json}` (`t(key, params)` con `{nombre}`; clave desconocida devuelve la clave)
y `format.ts` (`formatNumber`). Historias: una por estado; los estados de hover y pulsado de
`Button` se fuerzan en el catálogo con `data-hover` y `data-pressed`, que el CSS trata igual que
`:hover` y `:active`.

```
$ pnpm exec vitest run --project ui
 ✓ |ui| test/Button.test.tsx (1 test)       Button: does not fire onClick when disabled or loading
 ✓ |ui| test/NumberInput.test.tsx (3 tests) NumberInput: clamps to max on blur, shift+arrow steps by 10
 ✓ |ui| test/Gauge.test.tsx (3 tests)       Gauge: renders empty bar when max is 0, exposes meter role with values
 ✓ |ui| test/Tooltip.test.tsx (1 test)      Tooltip: opens after 120ms on hover (cerrado a 100 ms, abierto a 140 ms)
 ✓ |ui| test/Tabs.test.tsx (1 test)         Tabs: arrow keys move selection
 ✓ |ui| test/TextField.test.tsx (2 tests)   TextField: shows error text with aria-invalid
 ✓ |ui| test/Checkbox.test.tsx (1 test)
      Tests  18 passed (18)

$ pnpm check
check-tokens: 8 módulos CSS sin colores ni px/rem literales
 Test Files  135 passed (135)
      Tests  827 passed (827)
```

Nota: `Tabs: arrow keys move selection` usa `user-event`; con `fireEvent.keyDown` la navegación
compuesta de Base UI no se dispara en jsdom.

## T3: ventanas, menús, listas y huecos de objeto

Dependencia nueva: `@tanstack/react-virtual` 3.14.13 (14-sep-2026). Token nuevo `--shadow-panel`
(la sombra de `.gw` de la maqueta v9).

| Componente | Notas |
|---|---|
| `Window` | Firma de C8 más `width`, `height`, `footer`, `resizable`, `initialPosition` y `shortcut` (la tecla que la maqueta pinta en la cabecera). Se arrastra por la cabecera (eventos de puntero en `document`, delta dividido por la escala); `clampWindowPosition` deja la cabecera entera dentro por arriba y por abajo y al menos 40 unidades a los lados. `role="dialog"`, `aria-labelledby`, foco al primer control al abrir |
| `WindowManager` | Pila de ids; el `pointerdown` en una ventana la sube (`z-index: calc(var(--z-window) + n)`); `Esc` en `document` cierra solo la superior y no actúa si viene de un menú o de un modal; `closeTop()`; `ui.layout` se lee al montar y se escribe al soltar, en `window.dc.store` o, sin puente, en memoria (prop `store` para los tests) |
| `Dialog` | Base UI `Dialog` modal; velo `--c-veil` (`--c-wood-950` al 60 %); «Cancelar» `secondary` y acción `primary` o `danger` con `loading` y `disabled`; `children` para el campo de la respuesta secreta de T7 |
| `ContextMenu` | Base UI `Menu` con ancla virtual en un punto: `ContextMenuProvider` monta un único menú y `useContextMenu().openAt(x, y, items, título)` lo abre desde el canvas; `<ContextMenu items>` lo abre con clic derecho. Entradas con icono, separador, submenú y deshabilitadas con motivo |
| `List` | `useVirtualizer` con alto de fila `rowHeight × useUiScale()` y nueva medida al cambiar la escala (trampa del sprint); `listbox` con `aria-activedescendant`; flechas, `Inicio`, `Fin`, `AvPág`/`RePág`, `Espacio` (alterna en múltiple), `Intro` y doble clic activan; estados vacío, cargando (tres filas esqueleto) y error con «Reintentar» |
| `ItemSlot` | 32, 44 o 64 unidades; icono por URL; cantidad abajo a la derecha solo si es mayor que 1 (con espacio fino); marco de rareza con `--slot-rarity: var(--c-rarity-*)`; vacío, hover, seleccionado, deshabilitado, arrastrando y «encima»; arrastre con `application/x-dc-item` |

**Desviaciones del texto de T3 por la maqueta aprobada** (manda la maqueta, `docs/maquetas/README.md`):

1. `Window` sigue la ventana v9 (`.gw`): cabecera de 38 unidades en `--c-wood-600` (no 36 en
   `--c-wood-800`), título de 15 en negrita, botón cerrar **redondo** de 28 en `--c-accent` con
   borde `--c-wood-950` (no cuadrado de 26), cuerpo en `--c-parch-50` con filete interior de 3
   `--c-parch-200`, borde de 3 `--c-wood-600` y radio 14 en las cuatro esquinas, relleno 12/14/14.
2. `ContextMenu` sigue `.ctx`: borde de 2 `--c-wood-600`, radio 10, título opcional con el nombre
   del objetivo, entrada activa en `--c-accent` con texto blanco (no `--c-accent-soft`) y el motivo
   de una entrada deshabilitada como texto pequeño bajo ella (no en tooltip).
3. `List`: la fila seleccionada usa `--c-selected` con borde `--c-accent` (tabla de tokens de la
   maqueta) en lugar de `--c-accent-soft`.

```
$ pnpm exec vitest run --project ui
 ✓ test/Window.test.tsx (5 tests)      Window: drag keeps header inside canvas, persists position under ui.layout;
                                       WindowManager: click brings window to top, Escape closes top window only
 ✓ test/ContextMenu.test.tsx (2 tests) ContextMenu: openAt renders items at position, disabled item does not fire
 ✓ test/List.test.tsx (4 tests)        List: renders only visible rows for 10000 items, keyboard selection with
                                       arrows and space, shows empty, loading and error states
 ✓ test/ItemSlot.test.tsx (3 tests)    ItemSlot: shows quantity only above 1, rarity frame uses token per tier
      Tests  32 passed (32)

$ pnpm check
check-tokens: 14 módulos CSS sin colores ni px/rem literales
 Test Files  139 passed (139)
      Tests  841 passed (841)
```

Notas de test: jsdom no maqueta, así que los tests de `List` fijan `offsetWidth`/`offsetHeight` del
prototipo (el virtualizador lee de ahí el tamaño); con 10 000 filas pinta entre 6 y 39. Floating UI
coloca el menú con `transform: translate(300px, 200px)`, que es lo que comprueba `openAt`.

## T5: núcleo de las pantallas previas al juego

Lo hizo el subagente `s15_t5` en un worktree aparte mientras el orquestador hacía T2 y T3 (carriles sin
ficheros en común); el orquestador revisó la regla del nombre contra `GameClient.java:1887-1922` y la
cita de `ModernClassRegistry.java:20-26` (correcta), y lo trajo a `main`.

**Del sprint 04 ya existían** y se usan sin duplicar: las intenciones `createCharacter` (con el límite
local de 5) y `selectCharacter`; los parsers `char.created` (`AAK`), `char.createError` (`AAE`),
`char.deleteError` (`ADE`) y `account.secretQuestion` (`AQ`) con su reducer
(`secretQuestion`, `lastCreateError`, `lastDeleteError`); los emisores `createCharacter` y
`deleteCharacter` (este ya quitaba `| \r \n \0` y pasaba los espacios a `%20`). Solo se renombró el
test a `createCharacter: refuses sixth character locally`.

**Nuevo:** parser `account.randomName` (`APK`, `GameClient.java:1862-1868`), emisor `AP`,
`validateCharacterName` (`rules/characterName.ts`), intenciones `deleteCharacter` y
`requestRandomName`, `AccountState.randomName`, selectores `selectServerList`,
`selectCharacterList` y `selectLoginError` (`selectors/preGame.ts`), `data/modernClasses.ts` con los
nombres provisionales de la pregunta 1 (Tymador, Zobal, Steamer, Selotrop, Hipermago, Uginak,
Forjalanza; descripciones cortas provisionales) y dos filas en el registro de `docs/CONTRACTS.md`.

Test primero (salida en rojo antes de implementar):

```
$ pnpm exec vitest run --project game-core --project protocol
 Test Files  5 failed | 40 passed (45)   Tests  6 failed | 416 passed (422)
 FAIL characterName.test.ts   Cannot find module '../src/rules/characterName'
 FAIL selectors/preGame.test.ts   Cannot find module '../../src/selectors/preGame'
 FAIL account.test.ts > deleteCharacter: strips separators and encodes spaces   (reason 'invalid': la intención no existía)
 FAIL account.test.ts > requestRandomName: emits AP in charPick only   'invalid' en lugar de ok
 FAIL protocol game.test.ts > emits requestRandomName   out.game.requestRandomName is not a function
 FAIL protocol login.test.ts > parses APK   {kind:'unknown', raw:'APKAeren'}
```

En verde, en `main` tras el cherry-pick:

```
 ✓ validateCharacterName: accepts "aeren" and "bou-ftou" / rejects "aa-a" as tripleLetter /
   rejects "ab" as length / rejects "superadmin" as forbiddenWord / rejects "a-b-c" as hyphens
 ✓ createCharacter: emits decimal colors / refuses sixth character locally
 ✓ deleteCharacter: strips separators and encodes spaces
 ✓ selectServerList: names from SR and fallback
 ✓ selectLoginError: maps AlEk with days hours minutes
 ✓ golden account/create-ok.jsonl (parse, prefijos registrados, snapshot, reemisión byte a byte)

$ pnpm check
 Test Files  141 passed (141)
      Tests  866 passed (866)
```

**Desviaciones y notas de T5:**

1. `fixtures/golden/account/create-ok.jsonl` está **construido a mano** a partir del Java
   (`GameClient.java:1862-1950`, `SocketManager.java:150-189`), no grabado: no había Demonis en marcha.
   Cubre `AQ`, `ALK`, `AP`/`APK`, `AA`/`AAK`/`ALK`, `AA` con `aa-a` y `AAEa`, y `AD` con `ADE`.
   Queda pendiente regrabarlo con el bot (T8). `fixtures/golden/INDEX.md` no se tocó (lo genera
   `oracle-proxy index`).
2. Se actualizaron dos snapshots: `bot-enter.test.ts.snap` (campo nuevo `randomName: null`) y el del
   golden nuevo (primera escritura).
3. Un test del sprint 04 usaba `"x".repeat(20)` como nombre válido; con la regla real del servidor es
   `tripleLetter` (`GameClient.java:1910-1913`). Se cambió a `"xy".repeat(10)`: el test contradecía el
   Java.
4. `deleteCharacter` no comprueba el nivel 20 en local: manda siempre la respuesta y decide el servidor.
   Rechaza con `notFound` si el id no está en `ALK`.
5. `selectCharacterList().accessories` conserva los 5 huecos (arma, sombrero, capa, mascota, escudo)
   con `0` para «vacío».
6. `selectLoginError` devuelve las claves `login.error.{badCredentials, badVersion, banned,
   bannedTemp, justDisconnected, nicknameRequired, nicknameTaken, connection}`; sus textos se añaden a
   `packages/ui/src/i18n/es.json` en T6, con las pantallas.

## T4: catálogo Ladle y harness de capturas

Dependencias nuevas en `@dc/ui`: `@ladle/react` 5.1.1 (4-nov-2025; última estable antes del corte) y
`@playwright/test` 1.63.0 (la misma que `apps/desktop`). Ladle avisa de un *peer* de React 16 a 18 en
una dependencia suya; con React 19 construye y sirve sin errores.

- Scripts de `packages/ui`: `catalog` (`ladle serve`), `catalog:build` (`ladle build`) y
  `test:visual` (build, `ladle preview` como servidor estático y Playwright). La raíz encadena
  `test:visual` de `@dc/ui` antes de `test:ui` de `@dc/desktop`.
- `.ladle/config.mjs` (historias, puertos 61000/61001, complementos) y `.ladle/components.tsx`, que es
  donde Ladle busca el `Provider` global: importa `tokens.css` y `base.css`, fija la escala a 1 y monta
  `WindowManager` y `ContextMenuProvider`. Fondo del catálogo en `--c-wood-950`.
- `visual/catalog.spec.ts` lee `build/meta.json` y abre cada historia a 1280×800 con
  `?mode=preview`, `reducedMotion: "reduce"`, espera a que desaparezca el anillo de carga de Ladle,
  `networkidle` y `document.fonts.ready`, y compara con `maxDiffPixelRatio: 0.002`. Capturas en
  `packages/ui/visual/__screenshots__/` (48, una por historia).
- `packages/ui/build/` va en `.gitignore` y fuera de dependency-cruiser.

Revisión a ojo de las 48 capturas: en la primera tanda las historias de ancho fijo encogían los campos,
las barras y las listas (el contenedor de las historias no estiraba a sus hijos) y el anillo vacío pintaba
un punto. Se corrigieron antes de aprobar (`Stage` con ancho fijo estira; `Gauge` ocupa el ancho; el
anillo no dibuja relleno con `ratio = 0`). Además, `reuseExistingServer` llegó a servir un build viejo
desde un `ladle preview` que seguía abierto: el harness ya no reutiliza servidores.

```
$ pnpm --filter @dc/ui catalog:build
✓  Meta.json successfully created.
⏱️  Ladle finished the production build in 3s producing 1.42 MiB of assets.

$ pnpm --filter @dc/ui test:visual
  48 passed (6.8s)

# Prueba de fallo: background de .primary cambiado de --c-accent a --c-info en Button.module.css
$ pnpm --filter @dc/ui test:visual
  ✘ componentes--button--{focus,normal,variants,hover,sizes,pressed,loading} ...
    Error: expect(page).toHaveScreenshot(expected) failed
      2222 pixels (ratio 0.01 of all image pixels) are different.
# Deshecho el cambio:
  48 passed (6.7s)
```

**Plataforma de las capturas.** El sprint pide fijar Windows; esta máquina es Linux (Bazzite), así que las
capturas aprobadas son `*-linux.png`, hechas con Chrome Headless Shell 153.0.8010.12 (Playwright 1.63,
`chromium-headless-shell` v1243, versión de reserva para ubuntu24.04-x64 que descargó
`playwright install`). En Windows hará falta generar las `*-win32.png` con `--update-snapshots` y
revisarlas.

## T6: shell, login, cola, apodo y servidores

**Shell** (`apps/desktop/src/renderer/shell/`): `AppShell` arranca `startUiScale`, centra el lienzo
de 1280×800 y monta `ShellProvider`, `SessionProvider` (C8), `WindowManager` y
`ContextMenuProvider`. `PhaseRouter` elige la pantalla con `screenFor(state)`: `idle`, `login` y
`closed` al login (en `login`, conectando), `needsNickname` al apodo, `queue` a la cola,
`serverPick` a servidores, `charPick` a personajes, `entering` a la carga o, si ya llegó el mapa, al
juego, y `world` al juego. `GameLayout` deja el mundo de 1280×650, la banda `hud-bottom` de 1280×150 y
las zonas `hud-left` y `hud-right` en una capa que no captura clics. `main.tsx` crea la sesión `h1`
en `idle` (el puente solo admite `h1` a `h8`) salvo en modo réplica, carga además las familias de
lang `servers` y `classes`, y monta `AppShell` con `ActiveWorld` (el `WorldHost` de la sesión
activa). `App.tsx` desaparece.

**Pantallas** (`apps/desktop/src/renderer/screens/`), sobre `PreGameFrame` (fondo con la rueda dentada
de 12 dientes que gira en 240 s, ventana, pestaña y versión) y `preGame.module.css` (botones en
pastilla, tarjeta, banda de error, flecha redonda, aviso):

- `LoginScreen`: carrusel de 760 (flechas, puntos, paso cada 6,5 s que se para con el ratón y con
  movimiento reducido; una ilustración que no carga se salta), logo «Pippop», tarjeta «Conéctate» con
  los campos grandes, «Recordar la cuenta» (solo el nombre en `settings`), «Conectar» de ancho
  completo, enlaces y línea de estado. Estados: normal, conectando, error y cuenta baneada (texto de
  `selectLoginError`, foco a la contraseña con el texto seleccionado; escribir quita la banda), cola
  (posición grande, barra de progreso contra la posición más alta vista y «Cancelar», que manda
  `disconnect`), servidor caído (sesión cerrada por error del enlace de login sin datos de cuenta:
  banda, punto rojo y «Reintentar») y deshabilitado. `Enter` envía.
- `QueueScreen` es el login en estado cola. `NicknameScreen` enseña solo los errores que llegan tras
  enviar (el `AlEr` que abre la pantalla no cuenta).
- `ServerSelectScreen`: filtros con número, «Cuenta <nombre>», cartas de 176×352 (arte, placa,
  estado con punto, población, personajes), franja y gris para apagado, arrancando y completo con el
  motivo en tooltip, elegida con borde naranja y halo, flechas e `Intro`, doble clic, detalle y pie.
  Preselección: el único servidor en línea con personajes; si no, Pippop. Errores `AXEr`, `AXEd` y
  `AXEf` en banda.
- `LoadingScreen` y una `CharacterSelectScreen` provisional (lista y «Jugar») para que el flujo
  llegue al mundo hasta T7.

`@dc/ui` gana `TextField appearance="large"` (el `.field` de la maqueta: 52 de alto, etiqueta sobre el
borde, ojo) y `Checkbox size="l"` (`.chk`), con sus historias y capturas (51 en total), y los textos de
las pantallas en `es.json`, incluidas las claves `login.error.*` de T5.

**Desviaciones y decisiones provisionales** (preguntas 7 y 8 nuevas, impacto bajo):

1. Población: Demonis manda siempre completitud `110`; los valores 0 a 4 se toman tal cual y el resto
   es «Recomendado» (pregunta 7). Etiquetas de la maqueta: «Elevada» (no «Elevado»).
2. Marca: el servidor 2 se llama «Pippop» con el texto de la maqueta aunque el lang diga «Demonis»
   (pregunta 8).
3. «Tus personajes aquí» no puede enseñar nombres ni niveles: en esa fase el protocolo solo da el
   número (`AxK`). Se pintan huecos redondos y «Tienes N personajes en Pippop. Los verás al entrar.»
   (backlog).
4. Sin assets del carrusel ni del arte de servidores en el pipeline: fondo de madera y la inicial del
   servidor (backlog, con las rutas `ui/loadingbanners/<n>.webp` y `ui/servers/<id>.webp`).
5. Los enlaces de la web enseñan un aviso: no hay URL configurada ni API del puente para abrir el
   navegador (backlog).
6. La dirección de la línea de estado es la de `createSession` por defecto (`127.0.0.1:1135`); el
   renderer no conoce los `--login-endpoint` del `main`.

**e2e existentes adaptados:** `smoke.spec.ts` espera la pestaña «Conexión» y «Versión <v>»;
`world-host: empty state` pasa a `world-host: no world before entering` (login visible y sin
`.world-host`) y se borra `world-host-empty-ui-win32.png`. Los casos `loading` y `error` de
`world-host` pasan su lógica en Linux y solo fallan por no tener captura `-linux`; sus `-win32` hay
que rehacerlas en Windows porque el mundo mide ahora 1280×650 (backlog). Los de los mapas 7411 y de
actores necesitan `assets-out`, que no hay en esta máquina.

**Prueba en la app real contra el Docker** (Electron con Playwright, Demonis en podman): contraseña
mala, `AlEf`, banda «Cuenta o contraseña incorrectas.» y foco en la contraseña; contraseña buena,
lista de servidores con Pippop y «1 personaje»; «Jugar», personajes; «Jugar», mundo. El Docker
traía `dctest1` sin personajes: se ejecutó `pnpm bot setup` (paso documentado en `docs/TESTING.md`) y
se paró el Docker al acabar.

![Login con AlEf](sprint-15/t6-login-error.webp)
![Elección de servidor](sprint-15/t6-servidores.webp)

Comparación con `docs/maquetas/capturas/15-login-*` y `15-servidores-*`: medidas, colores, tipografía y
estados coinciden. Diferencias aceptadas: el carrusel y el arte en «sin assets», los huecos sin nombre
en «Tus personajes aquí», y la fila de botones de prueba de la maqueta, que no existe en la app.

```
$ pnpm exec vitest run --project desktop test/renderer/shell
 ✓ PhaseRouter: renders screen for each phase
 ✓ LoginScreen: disables submit under 3 chars
 ✓ LoginScreen: Enter submits
 ✓ LoginScreen: shows AlEf message and focuses password
 ✓ LoginScreen: queue state shows position and cancel
 ✓ LoginScreen: server down offers Reintentar
 ✓ ServerSelectScreen: disabled card shows reason tooltip
 ✓ ServerSelectScreen: preselects Pippop and enters with Jugar
 ✓ servers: population and initial choice
      Tests  9 passed (9)

$ pnpm exec playwright test --project=ui e2e/smoke.spec.ts e2e/world-host.spec.ts
  ✓ desktop window shows the login screen
  ✓ world-host: no world before entering

$ pnpm --filter @dc/ui test:visual
  51 passed (8.5s)

$ pnpm check
check-tokens: 23 módulos CSS sin colores ni px/rem literales
 Test Files  144 passed (144)
      Tests  875 passed (875)
```

Las capturas `pregame-login-*` y `pregame-servers` en modo réplica las toma `preGame.spec.ts` de T8.

## T7: selección, creación y borrado de personaje con vista previa

**Vista previa** (`packages/world/src/preview/actorPreview.ts`): `mountActorPreview(parent, look, opts)`
crea un `Application` de Pixi pequeño y transparente (sin bucle propio: dibuja al cargar y al cambiar),
monta un `ActorView` del sprint 13 en la dirección 1 y su frame estático, lo escala para ocupar el
80 % de la altura y lo centra con los pies a un 6 % del borde. `update(look)` crea otro `ActorView`
en la misma aplicación (la vista anterior suelta lo suyo cuando la nueva ya retiene lo compartido),
`setDirection` gira y `destroy` libera la aplicación y la biblioteca. Si el gfx no tiene assets,
`ActorView` dibuja la silueta gris del gfx 10. En la app, `ShellServices.mountPreview` usa una
`SpriteLibrary` por ventana y `ActorPreviewCanvas` es el componente React.

**Núcleo** (`packages/game-core/src/data/classLook.ts`): `classGfx` (clásicas `clase × 10 + sexo`,
modernas de `ModernClassVisualRegistry.java:11-66`), `classOfGfx`, `CLASS_IDS`, `creationLook` y
`characterLook` (accesorios de `ALK` resueltos con el lang de objetos).

**Pantallas** (`apps/desktop/src/renderer/screens/`):

- `CharacterSelectScreen`: pastilla del servidor, «N / 5 personajes», cinco ranuras de 204×470 con el
  muñeco (290 de alto, sombra elíptica, el elegido flota), placa del nombre, nivel y clase (de su gfx),
  insignias «Mercante» y «Muerto» (muñeco en gris), ranuras libres punteadas con el «+» (la primera
  resaltada en una cuenta nueva), flechas e `Intro`, doble clic, esqueletos al cargar y banda `ASE`.
  «Jugar» se apaga sin selección o con un personaje muerto.
- `DeleteDialog` (Base UI `Dialog`): título «Borrar personaje», confirmación con clase y nivel y,
  desde el nivel 20, la pregunta de `AQ` con el campo «Respuesta secreta»; `ADE` da la banda
  «Respuesta incorrecta»; la `ALK` sin el personaje cierra el diálogo.
- `CharacterCreateScreen`: botón de cerrar redondo; sexo; medallones de las 12 clases de Dofus y las 7
  de Demonis en rejilla de 5 con tooltip y flechas; muñeco de 400 sobre el pedestal con flechas de giro
  y los 8 puntos; tarjeta de clase (nombre, origen, rol, descripción, dificultad y busto con máscara);
  tarjeta de colores con el aspa del color original, las 8 muestras de `PAL` y el reinicio; pie con
  «Volver», el nombre con el dado (`requestRandomName`, se rellena con `APK`) y «Crear». Estados:
  nombre inválido (motivo de `validateCharacterName` bajo el campo, «Crear» apagado), enviando, error
  del servidor (`AAEa`, `AAEf`, `AAEF`) y sin assets (inicial de la clase). La `ALK` con un personaje
  más vuelve a la lista.
- `SafeImage`: imagen de assets con reserva; mira también `complete` y `naturalWidth` porque un fallo
  ya en caché llega antes que el oyente de `error` (se vio en la pastilla del servidor).

**Fallo del núcleo encontrado con el Docker:** `reduce` no enrutaba `account.randomName` al reducer de
cuenta (T5 lo probó solo en el reducer). Test en rojo y luego en verde:

```
 × randomName > reduce: APK stores the random name in charPick
   → expected null to be 'Lasricda'
 ✓ |game-core| test/randomName.test.ts (1 test)
```

**Desviaciones** (detalle en el backlog):

1. Textos de las clases (rol, dificultad, descripción) de la maqueta aprobada en español
   (`screens/classes.ts`), porque el lang `es` trae muchos en francés; el nombre sale del lang
   (`G[id].n`) o de `MODERN_CLASSES`.
2. El diálogo de borrado usa el `Dialog` del sistema de diseño (título en la tarjeta), no la pestaña de
   la maqueta.
3. «Cambiar de servidor» desconecta y vuelve al login.
4. Muestras de color de 21 con 4 de separación para que quepan en la tarjeta.
5. Sin ilustraciones de clase ni sprites en esta máquina: iniciales en los medallones y muñecos vacíos.

**Prueba en la app real contra el Docker:** `dctest1` entra en personajes (Dcuno, Yopuka de nivel 1);
el diálogo de borrado de nivel 1 no pide respuesta; en la creación, Sadida femenina con el color 1
`#e8c35a`, el dado trae un nombre del servidor (`APKBlugohgotealdalda`), «Crear» y la lista pasa a
2 / 5; después se borra y vuelve a 1 / 5 (la cuenta queda como estaba). Docker parado al acabar.

![Personajes](sprint-15/t7-characters.webp)
![Creación](sprint-15/t7-create.webp)
![Borrado](sprint-15/t7-delete.webp)
![Tras crear](sprint-15/t7-after-create.webp)

Comparación con `15-personajes-*` y `15-creacion`: disposición, medidas, colores y estados coinciden;
las diferencias son las de la lista de desviaciones.

```
$ pnpm exec vitest run --project desktop test/renderer/shell/CharacterScreens.test.tsx
 ✓ CharacterSelectScreen: play disabled for dead character
 ✓ CharacterSelectScreen: double click plays
 ✓ CharacterSelectScreen: empty, loading and ASE error
 ✓ DeleteDialog: asks secret answer from level 20
 ✓ CharacterCreateScreen: validate disabled while name invalid
 ✓ CharacterCreateScreen: reset color sets -1
 ✓ CharacterCreateScreen: random name fills field from APK
$ pnpm exec vitest run --project world test/actorPreview.test.ts
 ✓ actorPreview: update does not recreate application
 ✓ actorPreview: missing gfx draws placeholder
$ pnpm check
check-tokens: 25 módulos CSS sin colores ni px/rem literales
 Test Files  148 passed (148)
      Tests  888 passed (888)
```

## T8: escenario de réplica y e2e de la app

1. **Grabación** con el bot contra el Docker: `pnpm bot enter --account dctest1 --character Dcuno
   --record fixtures/scenarios/ui-pregame.jsonl` (97 líneas, de `HC` a la llegada al mapa 10298; la
   contraseña ya sale como `#1<REDACTED>`, C9).
2. **Variantes derivadas a mano** (`fixtures/scenarios/`), con su origen:
   - `ui-pregame-badpass.jsonl`: las 5 primeras líneas de `ui-pregame` (`HC`, versión, cuenta, `#1` y
     `Af`) y después `AlEf` en lugar de `Af0|0|0|1|-1` (en `t` = 30).
   - `ui-pregame-empty.jsonl`: `ui-pregame` hasta `AV0` (línea 22) y `ALK86400000|0` en lugar de la
     `ALK` de Dcuno (línea 23); sin `AS`.
   - `ui-pregame-create-error.jsonl`: `ui-pregame-empty` más un `out` `AAAeren|8|0|-1|-1|-1` y un `in`
     `AAEa` (`SocketManager.java:180-187`).
3. **Modo réplica interactivo** (`--replay-interactive`, `apps/desktop/src/main/args.ts` e `index.ts`):
   el modo réplica de antes lleva la sesión sola al mundo si el escenario elige personaje, así que no
   deja ver las pantallas previas. Con la bandera, el renderer abre su sesión `h1` en el login y el
   `ReplayTransport` usa su puerta (`gate`): tras cada `out` grabado espera a que la interfaz mande lo
   mismo. Test `args: --replay-interactive turns on the UI-driven replay`.
4. **`apps/desktop/e2e/visual/preGame.spec.ts`**: nueve capturas a 1280×800 (`maxDiffPixelRatio`
   0,002, animaciones paradas, sin cursor, almacén en una carpeta temporal con `--dc-user-data`):
   `pregame-login-normal`, `-login-loading` (réplica a velocidad 0,0001: el `HC` no llega),
   `-login-error`, `-servers`, `-characters`, `-delete-dialog`, `-characters-empty`, `-create` y
   `-create-error`. Para que sean estables: el carrusel ya no avanza si no hay ilustraciones, el
   test insiste hasta que la ventana mide 1280×800 (el gestor de ventanas la dejó una vez en 1280×763)
   y el login enseña el error en cuanto llega el `AlE*` (la réplica no cierra el enlace como el
   servidor). Pasadas tres veces seguidas sin cambios.
5. **`apps/desktop/e2e/sprint15.spec.ts`** contra el Docker: cuenta y contraseña de `dctest1` en el
   login, Pippop preseleccionado, «Jugar», doble clic en Dcuno y `data-phase="world"` en el shell
   (`PhaseRouter` publica ahora `data-phase`). Después cierra la app y devuelve a Dcuno a su sitio con
   `resetCharacter()` del bot.
6. **`pnpm test:ui -- <filtro>`** no filtraba (Playwright ignora lo que va tras `--`, que pnpm reenvía;
   ya pasaba antes del sprint). La raíz llama ahora a `apps/desktop/scripts/test-ui.mjs`: catálogo de
   `@dc/ui`, build de Electron y Playwright con el filtro.

Las capturas están en `apps/desktop/e2e/visual/preGame.spec.ts-snapshots/` (ruta por defecto de
Playwright, no `e2e/visual/__screenshots__/` como dice el sprint: un `snapshotPathTemplate` propio
movería también las de `world-host`).

```
$ pnpm test:ui -- sprint15
  51 passed (7.4s)                                   # catálogo de @dc/ui
  ✓ [ui] › e2e/sprint15.spec.ts › sprint15 login to world (2.0s)
  1 passed (2.4s)

$ pnpm test:ui -- preGame
  51 passed (7.4s)
  ✓ preGame: login normal, loading and error (4.3s)
  ✓ preGame: servers, characters and delete dialog (3.3s)
  ✓ preGame: empty account, creation and AAEa (3.7s)
  3 passed (11.7s)

$ pnpm --filter @dc/ui test:visual
  51 passed

$ pnpm check
check-tokens: 25 módulos CSS sin colores ni px/rem literales
 Test Files  148 passed (148)
      Tests  889 passed (889)
```

Sin filtro, `pnpm test:ui` da 16 passed y 5 failed en esta máquina: los cinco necesitan
`assets-out` (`world-host` de los mapas 7411 y de actores, y los tres `world-perf`) y fallan en
`requireAssets`. Los casos `loading` y `error` de `world-host` pasan su lógica pero no tienen captura
`-linux` (solo `-win32`, que hay que rehacer en Windows: el mundo mide ahora 1280×650).

Electron 44.4.5 (Chromium de Electron) en Linux (Bazzite, Wayland) para las capturas de
`preGame`; Chrome Headless Shell 153.0.8010.12 para las del catálogo.

## Revisión final (`s15_final`, Opus 5.5)

Ronda 1, sobre todo el diff del sprint: los 48 tests nombrados existen con su nombre exacto y prueban
lo que dicen; `validateCharacterName`, `classGfx` y el umbral de nivel 20 coinciden con el Java.
Tres hallazgos de corrección, corregidos con test en rojo antes:

1. Creación: un error del servidor igual al anterior (dos `AAEa` seguidos) no se enseñaba y «Crear» se
   quedaba cargando. `submit` reinicia el error de referencia. Test
   `CharacterCreateScreen: the same server error twice is shown twice`
   (rojo: `Unable to find an element with the text: Nombre ya usado o no válido.`).
2. Vista previa: destruirla antes de que acabe `init` llamaba dos veces a `Application.destroy`, que
   en Pixi 8.21 lanza (pasa siempre con `StrictMode` en desarrollo). `destroyApp` idempotente. Test
   `actorPreview: destroy before init ends destroys the application once` (rojo: `expected 2 to be 1`).
3. Vista previa: el búfer no seguía al hueco al cambiar `--ui-scale` (actor desplazado y cortado al
   maximizar). `draw()` redimensiona y un `ResizeObserver` vuelve a dibujar. Test
   `actorPreview: follows the size of its slot` (rojo: `expected undefined to deeply equal [ 635, 635 ]`).

Además, `DeleteDialog` no reenvía con `Enter` durante el envío y enseña la banda de `ADE` también por
debajo del nivel 20. Las demás mejoras opcionales van al backlog («Sprint 15: revisión final»).
Ronda 2: los tres quedan resueltos, sin fallos nuevos. `pnpm check` con 892 tests y
`pnpm test:ui -- preGame` en verde.

## Assets (21-oct-2026)

Pasada completa del pipeline en la Ally (`pnpm pipeline all --jobs 2`, unas 4 h 20 min) sobre el
retrocliente del pack 1.8.102, tras instalar PHP 8.5 y Composer (brew) y JPEXS (`pnpm pipeline vendor`).
Arreglos del pipeline que pidió el pack (commits `a5ba2e4` y `cbefe75`, detalle en `docs/backlog.md`):
lang español con los `*_es_*` (decisión del usuario), `ToString`/`ToNumber` en el evaluador AVM1,
3.374 mapas nuevos sin campos opcionales y exclusión de las 1.789 SWF nuevas de `modern-context` y
`modern-world` (decisión del usuario: integrarlas después).

| Etapa | Resultado |
|---|---|
| census | 31.575 SWF, 2.810 excluidos |
| data | lang es y fr de 38 familias; 16.119 mapas (tras repetir `data-maps` con el arreglo), 0 errores |
| shapes | tiles, fondos, objetos, 1.350 artworks, iconos, audio y Demonis con 0 errores; código 1 por 35 avisos de tiles nuevos del pack sin explicar (backlog) |
| sprites | 1.220 sprites, 86 jinetes, 1.530 accesorios, 0 errores |
| spells, tiles-programs, tiles-composed | código 0 |
| publish | 35.285 ficheros |
| verify | 9.1 cobertura OK (0 ausentes); 9.4 FALLO por 19 orígenes de tiles nuevos; 9.7 FALLO por recuentos de referencia del cliente anterior (backlog) |

Etapa nueva `ui-art` (`tools/pipeline/src/ui/art.ts`, dentro de `shapes`): las 17 ilustraciones de
`loadingbanners/` y el arte de los 99 servidores recortado a su contenido (`ui/servers/<id>.webp`; el
frame 1 trae mucho margen transparente). La app lee el arte de clase de `artworks/breeds/slide/`, los
retratos modernos de `demonis/images/personnage/portraits/` y el nombre de clase de `G[id].sn`.

Con assets, contra el Docker: carrusel, arte de Pippop, Dcuno teñido en su ranura, creación con las
ilustraciones y el muñeco teñido (Zobal femenina en azul) y el mundo con mapa y actores.

![Login con el carrusel](sprint-15/assets-login.webp)
![Servidores con el arte](sprint-15/assets-servers.webp)
![Personajes con el muñeco](sprint-15/assets-characters.webp)
![Creación con muñeco teñido](sprint-15/assets-create-zobal.webp)
![Mundo](sprint-15/assets-world.webp)

e2e que necesitan assets, en verde: `world-host` (5, con capturas `-linux` nuevas de cargando y
error) y `world-perf` (3: 120 fps con 40 actores, igual que la app vacía; memoria de vídeo acotada al
viajar). Para que `world-perf` tenga su referencia, con `DC_PERF=1` el contador de fps sale también en
las pantallas previas (`AppShell` `perf`). Las capturas `preGame` se rehicieron con assets y ahora
exigen `assets-out` (`requireAssets`), como `world-host`; tres pasadas seguidas sin cambios.

## Ajustes del 21-oct-2026

- **Pastilla del servidor** (el recuadro «Pippop · servidor» de «Tus personajes») en la cuenta vacía: salía con la inicial porque la captura aprobada era de antes de los assets. `--update-snapshots` solo rehace las capturas que fallan y la pastilla (36 px) cabe en el umbral de 0,002. Rehechas todas con `--update-snapshots=all` (también la del diálogo de borrado) y anotada la regla en `docs/TESTING.md`. De paso, `SafeImage` pregunta a `img.decode()` en lugar de mirar `complete` y `naturalWidth`, que podía dar una imagen por rota mientras cargaba.
- **Lang español completado con el francés** (decisión del usuario): las 14.187 claves que solo trae el francés (contenido de Demonis) entran en francés; la traducción con Haiku es la T8 del sprint 32.

## Pendiente

- Capturas de Windows y macOS (`-win32`, `-darwin`) del catálogo, de `preGame` y de `world-host`, cuando se trabaje en esas plataformas (no bloquean: el cliente es multiplataforma y bastan las de Linux).
- `fixtures/golden/account/create-ok.jsonl` sigue construido a mano: el bot no tiene orden de crear
  personaje. Se grabó crear y borrar con la app real (T7), pero la app no graba; queda para cuando el
  bot sepa crear (`AA`) o el oráculo grabe la app.
- Comparación con el Flash de las dependencias 03, 04, 12 y 13 (siguen en `PARCIAL` por eso).
