# Sprint 59: montaje del HUD al entrar al mundo

**Estado:** HECHO (15-nov-2026; informe en `reports/sprint-59.md`: páginas a la GPU al llegar, tarea más larga de la entrada al mundo de 203-227 a 87-105 ms con GPU y CPU 4x; HUD diferido descartado). **Depende de:** el 58 (lo que quedó en la tarea más larga de la
entrada al mundo). **Ejecutor:** orquestador Opus, en directo, tras el «continua» del usuario.

## Por qué

Tras el 58, la tarea más larga de la entrada al mundo (410 a 490 ms con la CPU a 4x) es React: el
perfil con mapas de fuente (`vite build --sourcemap`, `first-load.mjs --cpu-profile`) da unos 160 ms
de render síncrono (`flushSyncWorkAcrossRoots`, por `useSyncExternalStore`) en la ventana de 500 ms
más ocupada, más los paquetes de entrada (`parseServer`, `reduce`) y el índice de mapas del minimapa
(`buildMapsIndex`, 16 ms una vez por `lang`).

## Tareas

- **T1. HUD en segundo plano:** `PhaseRouter` monta el mundo en cuanto la fase pasa a juego y los
  huecos del HUD con `useDeferredValue(screen)`: React los monta en una pasada troceada. (Descartada:
  ver el informe.)
- **T2. Páginas a la GPU al llegar** (añadida al ver el perfil con GPU): cada página de atlas se sube
  en cuanto sale del worker, no todas en el primer fotograma. `first-load.mjs --gpu hardware` para medir.
- **T3. Cierre.** `pnpm check`, `pnpm test:ui`, informe `reports/sprint-59.md`.

## Comprobaciones

```bash
pnpm check
pnpm test:ui -- --trace off
node apps/web/scripts/first-load.mjs --target 127.0.0.1:8099 --profile <dir> --runs 3 --cpu 4
```
