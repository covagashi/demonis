# Informe del sprint 56: fps del combate en el modo bajo

**Estado:** PARCIAL (13-nov-2026). El combate pasa de 17,5 a 36,4 fps en el navegador y de 12,5 a 22,5
en el mundo; el objetivo de unos 25 en el mundo y Astrub (20,5 frente a 29,5 del sprint 38) quedan
pendientes. Hecho por el orquestador en directo (la API rechaza a los subagentes).

## Diagnóstico

Medido con `perf.mjs --quality low --cpu 4`, perfil de CPU de CDP, una traza de la línea de tiempo y el
gancho de DevTools de React (build de perfilado para `actualDuration`):

- El hilo principal iba saturado en combate: 11,7 s de tareas en unos 12 s; 7,2 s de JS fuera del rAF.
- El 55 % era React: unos 80 commits en 10 s (unos 60 estados de la sesión y el resto temporizadores).
  `useActiveSession` va por `useSyncExternalStore`, que pinta cada estado de forma síncrona: unos 40
  hosts que leen el estado entero y el HUD flotante, sin nada memoizado, bloqueaban el hilo en cada
  estado y Pixi no llegaba a pintar.
- Un 9 %: `spellName` construía la ficha entera del hechizo (efectos de los seis grados formateados)
  solo para el nombre, por hechizo y por estado, desde `selectSpellBar`; y la barra pedía `spellInfo`
  por casilla.
- Más del 10 %: unos veinte `Tooltip` de Base UI que se volvían a pintar enteros en cada commit.

La sonda de commits cuenta un fiber como renderizado si tiene `PerformedWork` y no es el mismo objeto
del commit anterior: los subárboles que React se salta conservan la marca de su último render, y la
primera versión de la sonda contaba de más por eso.

## Qué se hizo

| Tarea | Commit | Qué |
|---|---|---|
| T1 | `37d176ee` | `perf.mjs --profile <fichero>` (perfil de CPU del combate) y `--react` (commits y componentes por commit) |
| T2 | `37d176ee` | `spellNameOf` en `game-core`: el nombre sin formatear efectos. Test en rojo antes (4 lecturas de `lang.effects`, ver abajo) |
| T3 | `37d176ee` | `spellInfo` en caché por `lang` y catálogo (inmutables; nadie modifica un `lang` ya creado) |
| T4 | `37d176ee` | `Tooltip` memoizado por la forma del hijo y del contenido, con proxies estables para las funciones del disparador; `Dialog` sin `Root` de Base UI hasta la primera apertura. `TooltipBody` baja de 1336 a 311 renders en 10 s |
| T5 | `37d176ee`, `9da75ec8` | Estado diferido (`withDeferredSession`, `useDeferredValue`) en el HUD flotante, la barra móvil, el HUD de la izquierda, el de combate, los hosts de combate, el del grupo y los de ventanas: su render pasa a segundo plano, troceado, y Pixi pinta entre medias. El mundo sigue síncrono |

Descartados: el React Compiler (congelaría las cuentas atrás que llaman a `now()` en el render) y
montar el `Tooltip` de forma perezosa (el disparador se volvía a montar al armarse; 17 tests de `ui`
guardan el nodo antes del paso del ratón). Decisiones en `../../docs/decisions.md` (56).

Test en rojo de la T2, antes del cambio:

```
× spellInfo > spellName resolves the same name without formatting effects
  → expected 4 to be +0 // Object.is equality
```

## Medidas

A/B alternando el build de `main` (`31f96658`) y el de la rama, porque el servidor de juego (TRACE de
cada paquete) carga la máquina y una pasada suelta varía de 7 a 25 fps. Mediana de 4 pares,
`--quality low --cpu 4`, escritorio:

| Escenario | `main` navegador / mundo | Rama navegador / mundo | Fotogramas largos |
|---|---|---|---|
| Astrub | 40,4 / 20,7 | 39,5 / 20,5 | 23 / 26 |
| Mapa cargado | 56,3 / 28,7 | 58,3 / 29,4 | 10 / 6 |
| Combate | 17,5 / 12,5 | 36,4 / 22,5 | 64 / 65 |

El p95 del fotograma en combate baja de 233 a 83 ms. Pasos intermedios: solo T2 a T4, 12,7 a 20 fps
(mediana de 3); con el HUD diferido, 10,3 a 33,2 (mediana de 4).

## Comandos y salida resumida

```bash
pnpm vitest run --project game-core           # 1634 en verde
pnpm vitest run --project web                 # 305; el único fallo, un tiempo agotado bajo carga, pasa solo
pnpm check                                    # knip igual que en main (sus hallazgos ya estaban); los fallos de
                                              # vitest son tiempos agotados de 5 s que pasan por separado
node apps/web/scripts/perf.mjs --quality low --cpu 4 --react --profile combate.cpuprofile
pnpm test:ui -- --trace off                  # 122 y 188 en verde (52,8 min), sin capturas cambiadas
```

## Pendiente

- Mundo en combate a 22,5 frente a 25 (objetivo) y 28,7 (sprint 38). Lo que queda en el perfil: el tick
  de Pixi (un 21 %), trabajo nativo de estilos y pintado (un 33 % en «(program)») y el render síncrono
  del mundo (`ActiveWorld`, `WorldHost` y sus capas).
- Astrub (20,5 frente a 29,5 del sprint 38) no depende de React: por mirar en Pixi.
- La visita en caliente (2,7 s frente a 0,4 s del sprint 37), del informe del 55.
