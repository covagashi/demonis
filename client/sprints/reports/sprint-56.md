# Informe del sprint 56: fps del combate en el modo bajo

**Estado:** HECHO (14-nov-2026): con el tope del modo bajo a 60, el mundo va a 58 fps en Astrub, el mapa
cargado y el combate con freno x4, x6 y en 2 núcleos, y a 46,6 en combate con la máquina cargada
(objetivo: mínimo 30, ideal 60; ver la tercera pasada). Primera pasada (13-nov, PARCIAL): el combate
pasa de 17,5 a 36,4 fps en el navegador y de 12,5 a 22,5 en el mundo. Hecho por el orquestador en directo (la API rechaza a los subagentes).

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
| T1 | `951e38ff` | `perf.mjs --profile <fichero>` (perfil de CPU del combate) y `--react` (commits y componentes por commit) |
| T2 | `951e38ff` | `spellNameOf` en `game-core`: el nombre sin formatear efectos. Test en rojo antes (4 lecturas de `lang.effects`, ver abajo) |
| T3 | `951e38ff` | `spellInfo` en caché por `lang` y catálogo (inmutables; nadie modifica un `lang` ya creado) |
| T4 | `951e38ff` | `Tooltip` memoizado por la forma del hijo y del contenido, con proxies estables para las funciones del disparador; `Dialog` sin `Root` de Base UI hasta la primera apertura. `TooltipBody` baja de 1336 a 311 renders en 10 s |
| T5 | `951e38ff`, `bd9e37ac` | Estado diferido (`withDeferredSession`, `useDeferredValue`) en el HUD flotante, la barra móvil, el HUD de la izquierda, el de combate, los hosts de combate, el del grupo y los de ventanas: su render pasa a segundo plano, troceado, y Pixi pinta entre medias. El mundo sigue síncrono |

Descartados: el React Compiler (congelaría las cuentas atrás que llaman a `now()` en el render) y
montar el `Tooltip` de forma perezosa (el disparador se volvía a montar al armarse; 17 tests de `ui`
guardan el nodo antes del paso del ratón). Decisiones en `../../docs/decisions.md` (56).

Test en rojo de la T2, antes del cambio:

```
× spellInfo > spellName resolves the same name without formatting effects
  → expected 4 to be +0 // Object.is equality
```

## Medidas

A/B alternando el build de `main` (`e702bd3c`) y el de la rama, porque el servidor de juego (TRACE de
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

## Segunda pasada (14-nov-2026)

### Qué es «(program)» y qué mide `--cpu 4`

La traza de la línea de tiempo (`perf.mjs --trace`) del combate da 1,5 s de estilos, maquetación y
pintado en 17 s; el resto del «(program)» del perfil (un 57 %) es el propio freno de CDP, que duerme el
hilo dentro de `V8.InvokeApiInterruptCallbacks`. No hay trabajo nativo de estilos que recortar. Sin freno
(`--cpu 1`), en la Ally todo llega al tope: 29,4 a 29,6 fps en el modo bajo (tope 30) y 56,6 a 58,5 en el
alto (tope 60), combate incluido.

Con el freno x4, el modo alto dibuja el mundo más deprisa que el bajo (Astrub 30,3 frente a 20,2; combate
32,3 frente a 19,7), y con `--set fpsCap=60` el bajo sube a 32. Es una interacción del freno de CDP con el
tope de 30: con Chromium en uno o dos núcleos (`taskset`, sin freno de CDP) el tope a 60 no ayuda, y en
dos núcleos el combate ya va a 27 a 29 fps de mundo. Un limitador de fps propio en lugar del `maxFPS` de
Pixi se probó y medía peor; descartado.

### Escena rehecha en cada fotograma

Con un gancho temporal sobre `structureDidChange` del grupo de render: en Astrub, Pixi rehacía las
instrucciones de toda la escena en 144 de 144 fotogramas, siempre desde `TimelineNode.layout`, que
vaciaba y volvía a llenar sus hijos en cada cambio de pose de cualquier actor. Ahora solo los cambia si
la pose nueva no deja los mismos en el mismo orden: 0 de 148 fotogramas. Test en rojo antes:

```
× PartsClip: a new pose with the same pieces keeps the children
  → expected 4 to be +0 // Object.is equality
```

Descartados: el `gfx` de cada actor como `RenderGroup` (mejoraba algo más, pero
`sprint28-modern-preview` falló 2 de 3 veces con piezas de la pose anterior; sin el cambio, 3 de 3 en
verde) y el suelo y la capa 1 como grupos (sin mejora medible).

A/B, mediana de 4 pares, `--quality low --cpu 4`, build sin minificar en los dos lados:

| Escenario | `main` navegador / mundo | Rama navegador / mundo | p95 | Fotogramas largos |
|---|---|---|---|---|
| Astrub | 39,2 / 20,5 | 41,2 / 20,9 | 33 → 17 ms | 17 → 13 |
| Mapa cargado | 58,1 / 28,8 | 58,2 / 28,9 | 16,8 → 16,8 ms | 1,5 → 4 |
| Combate | 34,3 / 21,6 | 38,4 / 22,5 | 92 → 83 ms | 67 → 49 |

### Herramientas

`perf.mjs` gana `--trace <fichero>` (traza de la línea de tiempo), `--at <escenario>` (dónde se toman
perfil, traza y commits de React), `--set clave=valor` (cambia un ajuste del nivel) y la columna
`requests` (peticiones durante la medida: en Astrub, 13 en 10 s, sin descargas en bucle).

### Comprobaciones

`pnpm check`: biome, tsc, depcruise y knip como en `main`; 6 fallos de `ui` por tiempos agotados de 5 s
bajo carga, que pasan sueltos (48 de 48). `pnpm test:ui -- --trace off`: 122 y 187 de 188 en verde
(57 min); el que falla, `sprint53-pregame` (un `toBeVisible`), pasa 2 de 2 suelto. Sin capturas cambiadas.

## Tercera pasada (14-nov-2026, tarde): objetivo nuevo y tope del modo bajo

Objetivo del usuario: como mínimo 30 fps de mundo y lo ideal 60; solo web, nunca instalador.

Lo que más pesaba en las medidas de las dos primeras pasadas era el estado de la máquina: otras sesiones
con Godot, Java y emuladores de Android la tenían con carga de 30 o más. Tras un reinicio, con la máquina
tranquila (perfil `performance`), el freno de CDP comprobado (un bucle de JS tarda 55, 217 y 329 ms con
x1, x4 y x6) y el modo bajo con su tope de 30, el mundo da 29,4 en todo: el tope era lo único que lo
frenaba. Con el tope a 60, el mundo en el modo bajo:

| Caso | Astrub | Mapa cargado | Combate |
|---|---|---|---|
| Freno x4 | 58,7 | 58,6 | 58,4 |
| 2 núcleos sin freno de CDP | 58,7 | 58,7 | 58,6 |
| Freno x4 y 2 núcleos | 58,6 | 58,6 | 58,6 |
| Freno x6 | 58,7 | 58,6 | 58,0 |
| Freno x4 con los 16 hilos ocupados por otros procesos | 58,6 | 58,0 | 46,6 |

Medio y alto, con freno x4 y en 2 núcleos: de 58,6 a 58,7 en los tres escenarios. Con la máquina cargada,
el alto da 43,9 en combate. Con la carga de anoche, el tope a 60 daba 32 donde el de 30 daba 20.

Decisión: el modo bajo pasa a 60 fps de tope, como el medio y el alto (`GRAPHICS_PRESETS`, tests en rojo
antes; `docs/decisions.md`, 56). Donde el equipo no da para 60 el tope no frena nada, y 30 sigue en las
opciones para ahorrar batería.

Capturas con la máquina rápida. Dos tests visuales fallaban también sin los cambios del sprint, por
tiempos, y se arreglan en el test:

- `sprint28-modern-preview`: tres referencias guardaban el muñeco de la clase anterior (Eliotrope hombre
  era Steamer mujer; Huppermage hombre, Eliotrope mujer; Forgelance hombre, Ouginak mujer) porque el test
  esperaba 1,5 s fijos. `ActorPreviewCanvas` marca el hueco con `data-preview-state` (`loading` hasta que
  se dibuja el último aspecto pedido, `ready` después) y el test espera a `ready`. Las tres referencias
  se regeneran y revisan a ojo: cada hombre lleva el traje de su clase, como la mujer.
- `sprint53 H79` (resultado compacto): la captura llegaba antes de que se fueran las líneas del combate
  del chat flotante (duran 9 s); el test espera a `data-empty`.

Comprobaciones de esta pasada: `pnpm check` en verde (513 ficheros, 4399 tests) y `pnpm test:ui --
--trace off` con 122 y 188 de 188 (20,9 min).

Fuera del objetivo: Chromium entero en un solo núcleo (GPU incluida) se queda en unos 11 en combate.
Hoy no hay equipos así entre los que abren el juego en un navegador moderno.

## Pendiente

Nada del objetivo. Mejoras posibles, sin sprint:

- La carga de sprites que entran (`gzipJson` y `JSON.parse` de las `meta.json.gz`, un 7 % del perfil de
  Astrub con freno) en un worker.
- La visita en caliente (2,7 s frente a 0,4 s del sprint 37), del informe del 55.
