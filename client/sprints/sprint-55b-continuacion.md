# Sprint 55b: continuación de la interfaz para móvil

**Estado:** HECHO (13-nov-2026; C1 a C5, informe en `reports/sprint-55.md`). Traspaso del sprint 55 al cerrar la sesión por contexto. **Depende de:**
lo hecho del 55 (`sprint-55-ui-movil.md`). **Ejecutor:** orquestador Opus; T2 y T3 OPUS, el resto SONNET
como en el 55.

## Dónde estamos

- Hecho y empujado a `origin/main` (último `0b7c4130`):
  - T0: maqueta v17 en el artifact de la v16b (https://claude.ai/artifact/R79wPiPEbeCVPzM7zEGS87), fuente en
    `../docs/maquetas/fuente/hud-v17.html`. Preguntas del sprint sin respuesta: opción propuesta en
    `../docs/decisions.md` (solo horizontal, móvil y tableta, PWA, pasada a mano pendiente).
  - Botones redondos de cristal en todas las plataformas (`d3e0cf20`, decisión del usuario).
  - T1: detección `desktop | tablet | phone` (`packages/ui/src/device.ts`), lienzo por modo, HUD del móvil y de
    la tableta, `PhoneMenu`, `RotateNotice`, spec `apps/web/e2e/sprint55-mobile.spec.ts` (`8c3eebf9`,
    `e37f7843`, `a67536fd`). Regla de escala en `../docs/decisions.md`.
  - T7: manifest, iconos, pantalla completa al entrar y audio con el primer toque (`0b7c4130`).
- **v17b sin pasar al repo:** el usuario pidió (13-nov) que en táctil los modales sean de cristal: menú de
  mantener pulsado, tarjetas de moverse y de hechizo, fichas, chat y hojas de ventanas. Publicada en el
  artifact (versión 5). La fuente nueva está fuera del repo en `~/pippop-maquetas/hud16/template-v17.html`:
  copiarla a `../docs/maquetas/fuente/hud-v17.html` y anotar la decisión en `../docs/decisions.md`.
  Tokens comunes acordados (después de `--shadow-crystal-icon` en `packages/ui/src/tokens.css`):
  `--c-crystal-panel` 0,62, `--c-crystal-panel-line`, `--c-crystal-panel-item`, `--c-crystal-panel-item-line`,
  `--crystal-panel-filter: blur(18) saturate(1.4)`.
- **En curso al cerrar** (tres agentes; puede que terminen o que se corten con la sesión):
  - T2 y T3 en el árbol principal (`main`, commits `sprint-55: T2/T3 ...` sin push y quizá cambios sin
    commit). Mirar `git log origin/main..main` y `git status`.
  - T4 (ventanas como hojas, elegir y soltar) en el worktree `.claude/worktrees/agent-a530be8eb96c6e1e9`,
    rama `worktree-agent-a530be8eb96c6e1e9`.
  - T5 y T6 (chat con `visualViewport`, atajos sin teclado, «Consola» de MJ, fila `display.device` en
    Opciones) en `.claude/worktrees/agent-ab53c17b3a125d17b`, rama `worktree-agent-ab53c17b3a125d17b`.
  - Los tres recibieron la orden de los modales de cristal con los tokens de arriba.
  - El worktree `agent-a0b012625f180b5b8` (T7) ya está unido: se puede borrar (`git worktree remove -f -f`).

## Tareas

- **C1. Recoger lo de los agentes.** Por cada rama: `git diff --stat main...<rama>` y comprobar que no trae
  `assets-out`, `Demonis` ni enlaces (los worktrees tienen un enlace `client/assets-out` ignorado); unir con
  `git merge` o `cherry-pick`; resolver `tokens.css` e `i18n` si chocan. Lo que no esté terminado se rehace
  según la tarea del sprint 55 y el mensaje de cristal de arriba.
- **C2. Cristal de los modales táctiles** donde falte tras C1 (lista de arriba), contra la v17b.
- **C3. Capturas del PC por el cristal de los botones.** `d3e0cf20` cambia un 2 % de las capturas del HUD:
  regenerar `pnpm test:ui` entero (catálogo de Ladle y Playwright) y revisar en hojas de miniaturas, no una
  a una a pantalla completa. Comprobar que T1 no cambió el PC (su informe midió 0 píxeles en 7 capturas).
- **C4. T8 rendimiento emulado.** `apps/web/scripts/first-load.mjs` con la emulación del iPhone y del Pixel
  y limitación de CPU (Chromium `Emulation.setCPUThrottlingRate` 4) y red 4G; memoria de texturas y fps
  en Astrub y en una pelea en el modo bajo. La medida en un móvil real queda pendiente (pregunta 3).
- **C5. Cierre.** `pnpm check` en verde (los tiempos agotados bajo carga se repiten solos), `sprint55*`
  de Playwright en verde, regla 10 de `../AGENTS.md` ampliada con Safari de iOS y Chrome de Android,
  informe `reports/sprint-55.md` (hecho, comandos, capturas, desviaciones, pendiente: pasada a mano en
  iPhone y Android, medida en móvil real, Firefox y Safari de escritorio del 54), estado del 55 en
  `sprint-55-ui-movil.md` y en `README.md` (PARCIAL mientras falte la pasada a mano), push a `origin/main`
  con `[skip ci]` y aviso al usuario.

## Pendiente de otros sprints que no se toca aquí

- Sprint 54: fps en el modo bajo y Firefox y Safari a mano.
- Sprints 42 y 43: parados hasta la VPS de enero.
