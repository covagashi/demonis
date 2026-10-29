# Sprint 33, T5: documentación de la referencia visual

Fecha: 29-oct-2026. Ejecutor: `s33_t5` (Sonnet). Estado: HECHO.

## Qué se hizo

- `docs/visual-capture.md`:
  - §6 (pelea): quitado el criterio de `pixelmatch` (`threshold 0.15`, como mucho 6 %) y la frase «`BLOQUEADO` hasta tener capturas».
    Ahora dice que no hay comparación por píxeles y que la comparación es la revisión funcional de T3 del sprint 33
    (`fight-placement`, `fight-turn`, `fight-result`).
  - §7 (pantallas): la referencia se declara funcional (qué enseña, qué permite, qué estados), sin `pixelmatch` ni SSIM; el paso 1 y el
    paso 3 apuntan a T1 del sprint 33 para rehacer los pares.
- Paso 2 (sprint 18): nota en `sprints/reports/sprint-18.md` («Nota del sprint 33»). El paso 8 de T4 queda cubierto por T3 del sprint 33.
  **No se ha marcado el sprint 18 como HECHO**: sigue `PARCIAL`. Pasa a `HECHO` si T3 no encuentra P0 en la pelea; lo cierra el
  orquestador tras T3.
- Pregunta 2 (opción provisional): borrados los 6 tests `sprint29-frigost <id>: SSIM contra el Flash` de
  `apps/desktop/e2e/visual/sprint29-frigost.spec.ts` (los 6 saltados del proyecto `ui`). Se conservan los 6 de regresión del renderer y el
  informativo contra `Demonis/docs/screenshots/frigost.png` (que no se salta si existe el fichero). Cabecera del spec actualizada.
  Fila de la pregunta 2 anotada en la tabla del sprint 33 y `docs/decisions.md` regenerado con `node sprints/_decisiones.cjs .`.

## Comandos ejecutados

- `node sprints/_decisiones.cjs .` y `--check`: «docs/decisions.md al día»; diff de una línea (la pregunta 2 del sprint 33).
- `git merge main`: «Ya está actualizado».
- `pnpm check`: Biome, tokens, i18n, tsc, dependency-cruiser y knip en verde (el knip no protesta por `ssimHarness`, que sigue en uso por el
  test informativo). Primera pasada: 2 tests con tiempo de espera de 5 s por la máquina cargada (`CraftWindow.test.tsx`
  «confirmUnknownRecipe…» y otro de `ui`); repetido suelto, `CraftWindow` 14/14. Segunda pasada completa: 459 ficheros, 3714 tests en verde.
- No se ejecutó el proyecto `ui` de Playwright (no cambia comportamiento más que quitar 6 casos).

## Desviaciones y decisiones

- La pregunta 2 se aplicó con su opción provisional, impacto bajo, sin cambiar la fila a «Resuelta»: sigue en la tabla de impacto bajo de
  `decisions.md` con el texto de aplicación.
- El test informativo contra Demonis no se borró: no es de los 6 saltados y no compara con las capturas de T1 sino con una existente.
- No hay `TODO` nuevos ni entradas de backlog.

## Dudas

Ninguna.

## Para las tareas siguientes

- T3: al cerrar la revisión de la pelea, informar al orquestador de si hay P0; si no, el sprint 18 pasa a `HECHO` (la nota ya está en su informe).
- `docs/visual-capture.md` §6 y §7 remiten a `docs/parity/review.md`, sección «Comparación con el Flash (sprint 33)»; esa sección debe existir.
- Si T1 reescribe el paso 3 de §7, conservar la declaración de referencia funcional.
