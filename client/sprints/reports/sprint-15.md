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
| T3 ventanas, menús, listas y huecos | | | pendiente |
| T4 catálogo Ladle y capturas | | | pendiente |
| T5 núcleo de las pantallas previas | | | pendiente |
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

## Pendiente

- T6, T7 y T8 (siguiente pasada).
