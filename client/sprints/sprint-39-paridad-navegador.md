# Sprint 39: lo que cambia en el navegador

**Estado:** HECHO (5-nov-2026, informe en `reports/sprint-39.md`). Fase W5. **Depende de:** sprint 36.
**Ejecutor:** SONNET.

## Objetivo

Que nada de lo que funcionaba en el exe se rompa o moleste en el navegador, y pasar las pruebas
de interfaz de Electron a navegador.

## Lectura

- `../docs/TESTING.md` y `../apps/desktop/playwright.config.ts`.
- `../apps/desktop/e2e/harness.ts` y `worldHarness.ts`.
- Atajos: `useShortcut` de `@dc/ui`.

## Tareas

- **T1. Atajos.** Revisar los que el navegador se queda (Ctrl+W, Ctrl+T, Ctrl+N, F5, Ctrl+R,
  F11) y cambiar los del juego que choquen. Confirmación al cerrar o recargar la pestaña con una
  partida abierta.
- **T2. Audio**: arranca tras el primer clic o tecla (política de reproducción automática).
- **T3. Pantalla completa** con la API del navegador, desde las opciones y con un atajo.
- **T4. Portapapeles, menús contextuales y selección de texto**: que el clic derecho del juego no
  abra el menú del navegador y que copiar del chat siga funcionando.
- **T5. Pruebas de interfaz.** El proyecto `ui` de Playwright lanza el build web en Chromium en
  lugar de Electron, con el modo réplica (`--replay`) pasado por la URL. Las capturas aprobadas se
  regeneran y se revisan.
- **T6. Navegadores admitidos**: Chromium, Firefox y Safari recientes. Pase manual en los tres y
  lista de diferencias en el informe.

## Comprobaciones

- `pnpm check` y `pnpm test:ui` (ya sobre navegador) en verde.
- Informe con el pase en los tres navegadores.
