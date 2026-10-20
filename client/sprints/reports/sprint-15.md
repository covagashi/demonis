EN CURSO

# Sprint 15: sistema de diseño, shell y pantallas previas al juego

Estado: **EN CURSO**. Esta pasada (20-oct-2026) cubre T1 a T5; T6, T7 y T8 quedan para la siguiente.

**Dependencias.** 03, 04, 12 y 13 están en `PARCIAL` solo por la comparación con el cliente Flash y
por pasadas del pipeline o medidas con GPU; 06 y 07 en `HECHO`. El usuario aceptó empezar así el
20-oct-2026 («acepto seguir y que conste en el informe»). Nada de T1 a T5 usa lo que les falta.

| Tarea | Ejecutor | Rama y commit | Estado |
|---|---|---|---|
| T1 tokens, escala, base y comprobador | orquestador (Opus 5.5) | `main`, `client: sprint-15: T1 tokens, escala, base y check-tokens` | HECHO |
| T2 primitivas de formulario y medida | | | pendiente |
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

## Pendiente

- T6, T7 y T8 (siguiente pasada).
