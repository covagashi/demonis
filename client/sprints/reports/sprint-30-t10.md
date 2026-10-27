# Sprint 30, T10: e2e de la app

Fecha: 28-oct-2026. Ejecutor: `s30_t10` (Sonnet). Estado: HECHO.

## Qué se hizo

- `apps/desktop/e2e/sprint30.spec.ts` con los cinco casos de T10:
  1. `music volume survives a restart`: en Opciones, pestaña Sonido, el deslizador «Música» baja a 10 (teclado: `Home` y diez `ArrowRight`); se cierra la app y se
     abre otra vez con el mismo `--dc-user-data`; sigue en 10.
  2. `I opens the inventory, in chat it types an i`: con el mundo enfocado `I` abre y cierra el inventario; con el foco en el chat escribe «i» y no abre nada.
  3. `openInventory reassigned to Shift+I`: en la pestaña Atajos se graba `Shift+I` para «Inventario, Principal»; con `I` no se abre, con `Shift+I` sí.
  4. `music follows the primary, ambience the visible hero`: con `dctest1` (principal) y `dctest2` (`h2`), `stats()` da música 115 y ambiente 1 con `h1` visible;
     con `h2` visible (`Alt+Right`) da música 115 (sin cambio) y ambiente 3; al volver a `h1`, ambiente 1.
  5. `language switches to French without restart`: «Idioma» a «Français» y el diálogo pasa a llamarse «Options» sin recargar (el mapa sigue dibujado).
- Gancho de prueba nuevo: `window.__dcAudio = { stats }` en `audio/startAudio.ts`, solo con `test: true` (`boot.test === true`, es decir `NODE_ENV=test`), igual que
  `__dcTest` y `__dcHeroes`; se retira en `stop()`. `main.tsx` pasa `test: boot.test === true`.

## Comandos y salida

```
cd client/apps/desktop && xvfb-run -a pnpm exec playwright test --project=ui sprint30      # ejecución 1: 11 passed (54.4s)
cd client/apps/desktop && xvfb-run -a pnpm exec playwright test --project=ui sprint30      # ejecución 2: 11 passed (50.1s)
cd client && pnpm check                                                                      # exit 0, 420 ficheros, 3476 tests
```

Las 11 pruebas son las cinco de `sprint30.spec.ts`, las dos de `sprint30-daylight` y las cuatro de `sprint30-options` (capturas sin cambios). Tras las ejecuciones,
`Dcuno` y `Dcdos` están otra vez en el mapa 10298, celda 314.

## Desviaciones y decisiones

- **`pnpm test:ui -- sprint30` falla antes de llegar a Playwright de Electron**: su primer paso, `@dc/ui test:visual` (capturas del catálogo con Ladle), falla en 8 historias
  `hud--chat--*` con una diferencia de 0,01 de píxeles (los 85 restantes pasan). No lo causa T10 (no toca `packages/ui`); coincide con la opacidad del chat de T6a
  (`--chat-opacity`). No se han regenerado las baselines (fuera de alcance de T10). Los dos resultados de arriba se obtuvieron lanzando la parte de Electron como lo hace
  el script (`electron-vite build` y `playwright test --project=ui sprint30`).
- Los casos 1, 2, 3 y 5 corren en modo réplica (`sprint29-frigost.jsonl`, sin servidor) con carpeta de datos temporal; el 4 usa el Docker de `server/`.
- **Mapas del caso 4**: las dos cuentas empiezan en el mismo mapa (10298, sin música ni ambiente). Se las separa con `TP` por `adminCommand` de `h1` (como el sprint 20):
  `Dcuno` a 7411 (música 115, ambiente 1) y `Dcdos` a 8618 (música 0, ambiente 3), elegidos por SQL en `demonis_game.maps`. Al terminar se devuelven a 10298 celda 314.
- Sin bugs del cliente ni del servidor que arreglar o documentar.

## Dudas

- Conviene regenerar las baselines de `hud--chat--*` del catálogo (diferencia de 0,01 desde T6a) o revisar si el cambio de opacidad es el esperado; lo decide el orquestador.
