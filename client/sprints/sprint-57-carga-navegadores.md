# Sprint 57: visita en caliente, carga de sprites y Firefox y WebKit

**Estado:** HECHO (14-nov-2026; informe en `reports/sprint-57.md`: sin regresión en caliente, metas en un worker, tres motores en verde y el solape de pestañas de WebKit arreglado). **Depende de:** nada; recoge lo que dejaron sin sprint el 54
(Firefox y Safari), el 55 (visita en caliente) y el 56 (carga de sprites en el hilo principal).
**Ejecutor:** orquestador Opus, en directo. Abierto sin el usuario, por heurística (ver la memoria
«Decidir por heurística»): es deuda técnica de la fase W12, sin decisiones de producto.

## Por qué

- El 55 midió la visita en caliente en 2,7 s hasta la pantalla de login, frente a los 0,4 s del
  sprint 37 (con service worker, 0 MB). Algo dejó de salir de la caché o se añadió trabajo antes
  del primer pintado.
- El 56 vio que `gzipJson` y `JSON.parse` de las `meta.json.gz` de los sprites que entran se
  llevan un 7 % del hilo principal en Astrub con freno.
- El HUD del 54 no se ha probado en Firefox ni en WebKit (el motor de Safari). Playwright trae los
  dos en la Ally (`firefox-1543`, `webkit-2359`): la pasada a mano en un Mac sigue pendiente, pero
  la automática se puede hacer aquí.

## Tareas

- **T1. Medida de la visita en caliente.** `first-load.mjs --runs 2 --list` contra el Caddy local
  y el Docker; comparar las peticiones de la segunda pasada con las del 37 y encontrar qué cuesta
  los 2,3 s de más.
- **T2. Arreglo de la visita en caliente**, con la medida antes y después.
- **T3. Sprites en un worker:** descompresión y `JSON.parse` de las `meta.json.gz` fuera del hilo
  principal, si el A/B en Astrub (`perf.mjs --quality low --cpu 4`) lo justifica; si no, se anota.
- **T4. Firefox y WebKit:** `browsers.mjs` con los tres motores sobre el HUD flotante, `perf.mjs`
  y `first-load.mjs` con `--browser firefox` donde se pueda; arreglar lo que falle y anotar lo que
  solo se puede ver a mano.
- **T5. Limpieza:** la pastilla «En combate» de `MapTitle` que la app ya no usa (pendiente del 54).
- **T6. Cierre.** `pnpm check`, `pnpm test:ui`, informe `reports/sprint-57.md`.

## Comprobaciones

```bash
pnpm check
pnpm test:ui -- --trace off
node apps/web/scripts/first-load.mjs --target 127.0.0.1:8099 --profile <dir> --runs 2 [--list]
node apps/web/scripts/browsers.mjs --target http://127.0.0.1:5177 --shots <dir>
node apps/web/scripts/perf.mjs --quality low --cpu 4
```

Objetivo: visita en caliente por debajo de 1 s hasta el login (sprint 37: 0,4 s), los tres motores
en verde en `browsers.mjs`, y el mundo a 30 fps o más en el modo bajo también tras el worker.
