EN CURSO

# Sprint 15: sistema de diseño, shell y pantallas previas al juego

Estado: **EN CURSO**. Esta pasada (20-oct-2026) cubre T1 a T5; T6, T7 y T8 quedan para la siguiente.

**Dependencias.** 03, 04, 12 y 13 están en `PARCIAL` solo por la comparación con el cliente Flash y
por pasadas del pipeline o medidas con GPU; 06 y 07 en `HECHO`. El usuario aceptó empezar así el
20-oct-2026 («acepto seguir y que conste en el informe»). Nada de T1 a T5 usa lo que les falta.

| Tarea | Ejecutor | Rama y commit | Estado |
|---|---|---|---|
| T1 tokens, escala, base y comprobador | orquestador (Opus 5.5) | `main`, `client: sprint-15: T1 tokens, escala, base y check-tokens` | HECHO |
| T2 primitivas de formulario y medida | orquestador (Opus 5.5) | `main`, `client: sprint-15: T2 primitivas de formulario y medida` | HECHO (capturas en T4) |
| T3 ventanas, menús, listas y huecos | orquestador (Opus 5.5) | `main`, `client: sprint-15: T3 ventanas, menús, listas y huecos de objeto` | HECHO (capturas en T4) |
| T4 catálogo Ladle y capturas | orquestador (Opus 5.5; Devin no está en esta sesión) | `main`, `client: sprint-15: T4 catálogo Ladle y capturas del catálogo` | HECHO |
| T5 núcleo de las pantallas previas | `s15_t5` (Sonnet 5.5; Devin no está en esta sesión) | worktree `worktree-agent-a198f708cd194b734` (`6a03cf9`), traído a `main` con cherry-pick | HECHO |
| T6 shell, login, cola, apodo y servidores | | | pendiente |
| T7 personajes, creación y borrado | | | pendiente |
| T8 escenario de réplica y e2e | | | pendiente |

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

## Pendiente

- T6 (shell, login, cola, apodo y servidores), T7 (personajes, creación y borrado) y T8 (escenario de
  réplica y e2e). T6 añade a `es.json` las claves `login.error.*` que devuelve `selectLoginError`.
- Regrabar `fixtures/golden/account/create-ok.jsonl` con el bot contra el Docker (T8): hoy está
  construido a mano.
- Capturas del catálogo en Windows (`*-win32.png`) cuando se trabaje allí.
- Comparación con el Flash de las dependencias 03, 04, 12 y 13 (siguen en `PARCIAL` por eso; no afecta
  a T1 a T5).
