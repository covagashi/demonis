# Sprint 56: fps del combate en el modo bajo

**Estado:** PARCIAL (14-nov-2026; T1 a T6 hechas y segunda pasada, informe en `reports/sprint-56.md`; sin freno todo va al tope; con `--cpu 4` faltan el mundo a 25 fps en combate y Astrub). **Depende de:** nada; recoge la deuda de fps del 54 que midió el
55 (C4). **Ejecutor:** orquestador Opus, todo en directo (la API rechaza a los subagentes desde el 13-nov).

## Por qué

El 55 midió en el modo bajo (`perf.mjs --quality low --cpu 4`) unos 10 fps en combate frente a los
28,7 del sprint 38, también en el PC. Repetido el 13-nov con la máquina tranquila: entre 7 y 15 fps.
El perfil de CPU (`Profiler` de CDP) y una sonda del gancho de DevTools de React dan:

- El 55 % del hilo principal es React y el 10 % Pixi. En 10 s hay unos 80 commits; unos 60 son
  estados nuevos de la sesión y el resto, temporizadores del HUD.
- Unas 40 «Host» de `GameLayout` leen el estado entero (`useActiveSession(selectState)`) y se
  vuelven a pintar con cada estado, junto con el HUD flotante, que no tiene nada memoizado.
- Un 9 %: `selectSpellBar` llama a `spellName`, que construía la ficha completa con `spellInfo`
  (efectos de los seis grados formateados) solo para el nombre, por hechizo y por estado.
- Más del 10 %: unos veinte `Tooltip` (Base UI `Root`, `Trigger` y `Portal`) que se vuelven a pintar
  enteros en cada commit, porque `children` es JSX nuevo cada vez.

El React Compiler queda descartado: `TurnTimeline`, `TurnControls`, `ChallengeList` y otros calculan
la cuenta atrás con `now()` durante el render y el compilador congelaría esos valores.

## Tareas

- **T1. Medida.** `perf.mjs` con `--profile <fichero>` (perfil de CPU del combate) y `--react`
  (commits de React y componentes renderizados por commit, por el gancho de DevTools). Comparación A/B
  alternando el build de `main` y el de la rama, porque el servidor de juego carga la máquina.
- **T2. `spellName` sin formatear efectos** (`spellNameOf` en `game-core`), con test en rojo antes.
- **T3. `spellInfo` en caché** por `lang` y catálogo (son inmutables): la barra lo pide por casilla.
- **T4. `Tooltip` memoizado** por la forma del hijo y del contenido; las funciones del disparador pasan
  por proxies estables que llaman a la última versión. Test: manejador nuevo y contenido que cambia.
- **T5. Hosts con selectores estrechos** si T2 a T4 no bastan: que una ventana cerrada no se vuelva a
  pintar con cada estado del combate.
- **T6. Cierre.** `pnpm check`, `test:ui`, informe `reports/sprint-56.md` con el A/B.

## Comprobaciones

```bash
pnpm check
pnpm test:ui
node apps/web/scripts/perf.mjs --quality low --cpu 4 [--profile combate.cpuprofile] [--react]
```

Objetivo: volver a unos 25 fps en combate en el modo bajo con `--cpu 4` (sprint 38: 28,7).
